"""Supabase REST de mentira, com memoria e com o esquema lido das migrations: coluna que nao existe,
valor fora do check ou NOT NULL faltando voltam erro 400, como o PostgREST faria."""
import os, re, glob, json, uuid, datetime as dt
from urllib.parse import urlparse, parse_qsl

MIG = sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'supabase', 'migrations', '*.sql')))

class Esquema:
    def __init__(self):
        self.cols = {}      # tabela -> {col: {'nn': bool, 'default': bool}}
        self.checks = {}    # tabela -> {col: set(valores)}
        for f in MIG:
            self._ler(open(f).read())

    def _col(self, t, linha):
        linha = linha.strip().rstrip(',')
        m = re.match(r'^"?([a-z_0-9]+)"?\s+(.*)$', linha)
        if not m or m.group(1) in ('primary', 'unique', 'constraint', 'check', 'foreign'):
            return
        nome, resto = m.group(1), m.group(2)
        self.cols.setdefault(t, {})[nome] = {'nn': 'not null' in resto, 'default': 'default' in resto or 'primary key' in resto}
        c = re.search(r"check\s*\(\s*%s\s+in\s*\(([^)]*)\)" % nome, resto)
        if c:
            self.checks.setdefault(t, {})[nome] = set(re.findall(r"'([^']*)'", c.group(1)))

    def _ler(self, sql):
        sql = re.sub(r'--[^\n]*', '', sql)
        for m in re.finditer(r'create table if not exists public\.([a-z_]+)\s*\((.*?)\n\);', sql, re.S):
            for linha in m.group(2).split('\n'):
                if linha.strip():
                    self._col(m.group(1), linha)
        for m in re.finditer(r'alter table public\.([a-z_]+)\s+add column if not exists\s+([^;]+);', sql):
            self._col(m.group(1), m.group(2))
        for m in re.finditer(r"alter table public\.([a-z_]+)\s+add constraint\s+\w+\s+check\s*\(\s*([a-z_]+)\s+in\s*\(([^)]*)\)", sql, re.S):
            self.checks.setdefault(m.group(1), {})[m.group(2)] = set(re.findall(r"'([^']*)'", m.group(3)))

E = Esquema()

# o roteiro congela o relogio numa hora fixa do dia (ver teste_pwa.py); o banco anda junto
DESLOCAMENTO = dt.timedelta(0)

def agora():
    return (dt.datetime.now(dt.timezone.utc) + DESLOCAMENTO).isoformat().replace('+00:00', 'Z')

class Banco:
    def __init__(self):
        self.t = {}
        self.log = []      # (metodo, tabela, corpo)
        self.erros = []

    def semear(self, tabela, linhas):
        for l in linhas:
            l.setdefault('id', str(uuid.uuid4()))
            l.setdefault('created_at', agora()); l.setdefault('updated_at', agora()); l.setdefault('deleted_at', None)
            self.t.setdefault(tabela, []).append(l)

    def vivos(self, tabela):
        return [l for l in self.t.get(tabela, []) if not l.get('deleted_at')]

    def _validar(self, tabela, linha, inserindo):
        cols = E.cols.get(tabela)
        if cols is None:
            return f'tabela {tabela} nao existe'
        for k, v in linha.items():
            if k not in cols:
                return f'coluna {tabela}.{k} nao existe'
            ch = E.checks.get(tabela, {}).get(k)
            if ch and v is not None and v not in ch:
                return f'check {tabela}.{k}: {v!r} fora de {sorted(ch)}'
            if v is None and cols[k]['nn']:
                return f'{tabela}.{k} nao pode ser nulo'
        if inserindo:
            for k, c in cols.items():
                if c['nn'] and not c['default'] and linha.get(k) is None:
                    return f'{tabela}.{k} obrigatorio e nao veio'
        return None

    def tratar(self, metodo, url, corpo):
        u = urlparse(url)
        tabela = u.path.split('/rest/v1/')[1]
        q = parse_qsl(u.query)
        if metodo == 'GET':
            if tabela not in E.cols:
                self.erros.append(f'GET tabela desconhecida {tabela}'); return 404, {'message': 'nao existe'}
            return 200, self._filtrar(tabela, q)
        dados = json.loads(corpo) if corpo else None
        self.log.append((metodo, tabela, dados, u.query))
        if metodo == 'POST':
            linhas = dados if isinstance(dados, list) else [dados]
            for l in linhas:
                err = self._validar(tabela, l, True)
                if err:
                    self.erros.append(err); return 400, {'message': err}
            out = []
            for l in linhas:
                n = dict(l); n.setdefault('id', str(uuid.uuid4()))
                n.setdefault('created_at', agora()); n.setdefault('updated_at', agora()); n.setdefault('deleted_at', None)
                for k, c in E.cols[tabela].items():
                    n.setdefault(k, None)
                if tabela == 'routines' and n.get('com_horario') is None: n['com_horario'] = True
                if tabela == 'routines' and n.get('ativa') is None: n['ativa'] = True
                if tabela == 'water_tests' and n.get('baixa_confianca') is None: n['baixa_confianca'] = False
                if tabela == 'livestock' and n.get('status') is None: n['status'] = 'ativo'
                self.t.setdefault(tabela, []).append(n); out.append(n)
            return 201, out
        if metodo == 'PATCH':
            err = self._validar(tabela, dados, False)
            if err:
                self.erros.append(err); return 400, {'message': err}
            alvo = self._filtrar(tabela, [x for x in q], incluir_apagados=True)
            if not alvo:
                self.erros.append(f'PATCH {tabela} sem linha: {u.query}')
            for l in alvo:
                l.update(dados)
            return 200, alvo
        self.erros.append(f'metodo {metodo}'); return 405, {}

    def _filtrar(self, tabela, q, incluir_apagados=False):
        linhas = list(self.t.get(tabela, []))
        ordem = None; limite = None; offset = 0
        for k, v in q:
            if k == 'order': ordem = v
            elif k == 'limit': limite = int(v)
            elif k == 'offset': offset = int(v)
            elif k == 'select': pass
            else:
                if k not in E.cols[tabela]:
                    self.erros.append(f'filtro em coluna inexistente {tabela}.{k}'); continue
                op, _, val = v.partition('.')
                if op == 'is' and val == 'null': linhas = [l for l in linhas if l.get(k) is None]
                elif op == 'eq': linhas = [l for l in linhas if str(l.get(k)) == val]
                elif op == 'gte': linhas = [l for l in linhas if l.get(k) is not None and str(l.get(k)) >= val]
                elif op == 'gt': linhas = [l for l in linhas if l.get(k) is not None and str(l.get(k)) > val]
                elif op == 'lt': linhas = [l for l in linhas if l.get(k) is not None and str(l.get(k)) < val]
                elif op == 'lte': linhas = [l for l in linhas if l.get(k) is not None and str(l.get(k)) <= val]
                elif op == 'in':
                    vals = val.strip('()').split(','); linhas = [l for l in linhas if str(l.get(k)) in vals]
                else: self.erros.append(f'filtro nao tratado {k}={v}')
        if ordem:
            col, _, sent = ordem.partition('.')
            if col not in E.cols[tabela]: self.erros.append(f'order em coluna inexistente {tabela}.{col}')
            linhas.sort(key=lambda l: (l.get(col) is None, str(l.get(col) or '')), reverse=(sent == 'desc'))
        linhas = linhas[offset:]
        if limite is not None: linhas = linhas[:min(limite, 1000)]
        return linhas

if __name__ == '__main__':
    for t in ('water_tests', 'water_changes', 'routines', 'health_cases', 'health_entries', 'param_ranges', 'tank_config', 'species_info', 'livestock', 'finance_entries', 'alarms', 'timers'):
        print(t, sorted(E.cols.get(t, {}).keys()), E.checks.get(t))
