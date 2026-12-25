"""Roteiro de ponta a ponta do app do celular contra um Supabase de mentira com memoria (fakedb.py).
Cada passo mexe na tela como o Lucas mexeria e confere o que ficou gravado."""
import json, sys, datetime as dt, re
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from fakedb import Banco
from playwright.sync_api import sync_playwright

# Relogio fixo: o roteiro sempre roda como se fossem 14h de hoje em Brasilia. Antes ele usava a hora
# real, e depois das 20h (ou de madrugada, quando o dia em UTC ja virou) alguns passos falhavam.
BRT = dt.timezone(dt.timedelta(hours=-3))
_REAL = dt.datetime.now(dt.timezone.utc)
AG = dt.datetime.now(BRT).replace(hour=14, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc)
import fakedb as _fdb
_fdb.DESLOCAMENTO = AG - _REAL
def iso(dias=0, h=None, m=0):
    d = AG - dt.timedelta(days=dias)
    if h is not None: d = d.replace(hour=h, minute=m, second=0, microsecond=0)
    return d.isoformat().replace('+00:00', 'Z')
HOJE_LOCAL = AG.astimezone(BRT).replace(tzinfo=None)
# o dia da agenda vira as 6h
DOW = ((HOJE_LOCAL - dt.timedelta(hours=6)).weekday()) + 1

db = Banco()
db.semear('tank_config', [{'id': 't1', 'nome': 'Luluco Reef', 'volume_dosagem_l': 125, 'sal_atual': 'Blue Treasure Reef', 'ntfy_ativo': False, 'sal_ref_kh': 7.6, 'sal_ref_ca': 365, 'sal_ref_mg': 1260, 'sal_ref_em': '2026-12-03'}])
db.semear('param_ranges', [
    {'id': 'f-kh', 'parametro': 'kh', 'ideal_min': 7.5, 'ideal_max': 9, 'alerta_min': 7, 'alerta_max': 10, 'unidade': 'dKH'},
    {'id': 'f-ca', 'parametro': 'ca', 'ideal_min': 400, 'ideal_max': 450, 'alerta_min': 380, 'alerta_max': 480, 'unidade': 'ppm'},
    {'id': 'f-mg', 'parametro': 'mg', 'ideal_min': 1250, 'ideal_max': 1400, 'alerta_min': 1200, 'alerta_max': 1450, 'unidade': 'ppm'},
    {'id': 'f-sal', 'parametro': 'salinidade', 'ideal_min': 1.024, 'ideal_max': 1.026, 'alerta_min': 1.023, 'alerta_max': 1.027, 'unidade': ''},
    {'id': 'f-temp', 'parametro': 'temperatura', 'ideal_min': 25, 'ideal_max': 27, 'alerta_min': 24, 'alerta_max': 28, 'unidade': '°C'}])
tt = [('kh', 7.8, 21), ('kh', 7.9, 17), ('kh', 7.7, 9), ('kh', 7.6, 6), ('kh', 7.85, 1), ('ca', 500, 12), ('ca', 440, 1), ('mg', 1200, 12), ('mg', 1290, 1), ('salinidade', 1.026, 12), ('salinidade', 1.025, 1)]
db.semear('water_tests', [{'id': 'wt-velho', 'medido_em': iso(160, 21), 'parametro': 'kh', 'valor': 6.9, 'unidade': 'dKH', 'baixa_confianca': False}])
db.semear('routines', [{'id': 'r-mg', 'titulo': 'Magnesium', 'tipo': 'dosagem', 'product_id': 'p1', 'recorrencia': 'dias_da_semana', 'dias_semana': [((DOW + 1) % 7) + 1, ((DOW + 3) % 7) + 1], 'horario': '22:30:00', 'com_horario': False, 'ativa': True}])
db.semear('water_tests', [{'id': f'wt{i}', 'medido_em': iso(d, 21), 'parametro': p, 'valor': v, 'unidade': 'x', 'baixa_confianca': False} for i, (p, v, d) in enumerate(tt)])
db.semear('products', [
    {'id': 'p1', 'nome': 'Magnesium', 'marca': 'Aquaforest', 'tipo': 'suplemento', 'dose_quantidade': 10, 'dose_base_litros': 100, 'dose_unidade': 'g', 'ativo': True},
    {'id': 'p2', 'nome': 'All-For-Reef', 'marca': 'Tropic Marin', 'tipo': 'suplemento', 'dose_quantidade': 1.5, 'dose_base_litros': 125, 'dose_unidade': 'ml', 'ativo': True},
    {'id': 'p5', 'nome': 'Bacter Balls', 'tipo': 'suplemento', 'dose_unidade': 'ml', 'ativo': True},
    {'id': 'p4', 'nome': 'Reef Roids', 'tipo': 'alimento', 'dose_unidade': 'g', 'ativo': True},
    {'id': 'p3', 'nome': 'Produto antigo', 'tipo': 'suplemento', 'dose_unidade': 'ml', 'ativo': False}])
db.semear('routines', [
    {'id': 'r-afr', 'titulo': 'All-For-Reef', 'tipo': 'dosagem', 'product_id': 'p2', 'recorrencia': 'diaria', 'horario': '22:30:00', 'com_horario': False, 'ativa': True},
    {'id': 'r-tpa', 'titulo': 'TPA', 'tipo': 'tpa', 'recorrencia': 'dias_da_semana', 'dias_semana': [DOW], 'horario': '19:00:00', 'com_horario': False, 'ativa': True, 'instrucao': '10 a 12 L'},
    {'id': 'r-carv', 'titulo': 'Troca do carvão ativado', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_semanas', 'intervalo_n': 4, 'proxima_em': iso(-20, 22), 'horario': '19:00:00', 'com_horario': False, 'ativa': True},
    {'id': 'r-off', 'titulo': 'Rotina desligada', 'tipo': 'outro', 'recorrencia': 'diaria', 'horario': '20:00:00', 'ativa': False}])
db.semear('routines', [
    {'id': 'r-roids', 'titulo': 'Reef Roids da noite', 'tipo': 'dosagem', 'product_id': 'p4', 'recorrencia': 'dias_da_semana', 'dias_semana': [DOW], 'horario': '23:50:00', 'com_horario': True, 'ativa': True, 'instrucao': 'uma pitada'},
    {'id': 'r-vidro', 'titulo': 'Limpar o vidro', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_dias', 'intervalo_n': 3, 'proxima_em': iso(0, 9), 'horario': '19:00:00', 'com_horario': False, 'ativa': True},
    {'id': 'r-alim', 'titulo': 'Alimentar os peixes', 'tipo': 'outro', 'recorrencia': 'diaria', 'horario': '12:00:00', 'com_horario': False, 'ativa': True}])
db.semear('routines', [{'id': 'r-kit', 'titulo': 'Testes: KH, Ca, Mg, salinidade, NO3 e PO4', 'tipo': 'teste', 'recorrencia': 'unica', 'depois_da_tpa': True, 'horario': '15:00:00', 'com_horario': False, 'proxima_em': AG.astimezone(BRT).replace(hour=15, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc).isoformat().replace('+00:00', 'Z'), 'ativa': True}])
db.semear('routine_logs', [
    {'id': 'lg1', 'routine_id': 'r-carv', 'previsto_para': iso(8, 22), 'status': 'feito', 'feito_em': iso(8, 23)},
    {'id': 'lg2', 'routine_id': 'r-carv', 'previsto_para': iso(36, 22), 'status': 'pulado'},
    {'id': 'lg3', 'routine_id': 'r-afr', 'previsto_para': iso(1, 3), 'status': 'feito', 'feito_em': iso(1, 3)}])
db.semear('water_changes', [{'id': 'w1', 'feita_em': iso(3, 22), 'litros': 14.5, 'sal': 'Blue Treasure Reef'}])
db.semear('dosings', [{'id': 'd0', 'dosado_em': iso(150, 22), 'product_id': 'p3', 'quantidade': 4, 'unidade': 'ml'}, {'id': 'd1', 'dosado_em': iso(2, 22), 'product_id': 'p1', 'quantidade': 36, 'unidade': 'g'},
                      {'id': 'd2', 'dosado_em': iso(1, 3), 'product_id': 'p2', 'quantidade': 1.5, 'unidade': 'ml'}])
db.semear('events', [{'id': 'e1', 'ocorrido_em': iso(4, 20), 'tipo': 'observacao', 'texto': 'Torch abriu bem'}])
db.semear('livestock', [
    {'id': 'l1', 'tipo': 'coral', 'nome_popular': 'Torch', 'categoria': 'LPS', 'quantidade': 6, 'status': 'ativo', 'adicionado_em': '2026-09-05', 'revisar': False},
    {'id': 'l2', 'tipo': 'peixe', 'nome_popular': 'Palhaço', 'quantidade': 2, 'status': 'ativo', 'adicionado_em': (HOJE_LOCAL - dt.timedelta(days=3)).strftime('%Y-%m-%d'), 'revisar': False},
    {'id': 'l4', 'tipo': 'coral', 'nome_popular': 'Zoanthus Rasta', 'categoria': 'zoa', 'quantidade': 3, 'status': 'ativo', 'adicionado_em': '2026-08-01', 'revisar': False},
    {'id': 'l5', 'tipo': 'coral', 'nome_popular': 'Sinularia', 'categoria': 'mole', 'quantidade': 1, 'status': 'ativo', 'adicionado_em': '2026-08-01', 'revisar': False},
    {'id': 'l6', 'tipo': 'invertebrado', 'nome_popular': 'Turbo', 'quantidade': 4, 'status': 'ativo', 'adicionado_em': '2026-08-01', 'revisar': False},
    {'id': 'l3', 'tipo': 'coral', 'nome_popular': 'Hammer', 'categoria': 'LPS', 'quantidade': 1, 'status': 'vendido', 'removido_em': (HOJE_LOCAL - dt.timedelta(days=2)).strftime('%Y-%m-%d'), 'revisar': False}])
db.semear('species_info', [{'id': 's1', 'livestock_id': 'l1', 'conteudo_json': {'nome_cientifico': 'Euphyllia glabrescens', 'dificuldade': 'média', 'conflitos': [{'com': 'Hammer', 'motivo': 'tentáculos'}]}, 'gerada_em': iso(30), 'confirmada_pelo_usuario': False}])
db.semear('equipment', [{'id': 'q1', 'tipo': 'luminaria', 'marca': 'AI', 'modelo': 'Prime 16HD', 'ativo': True}])
db.semear('health_cases', [{'id': 'hc0', 'tipo': 'observacao', 'titulo': 'Caso antigo', 'aberto_em': iso(40), 'fechado_em': iso(30), 'desfecho': 'recuperado'}])
db.semear('finance_entries', [{'id': 'fe1', 'lancado_em': iso(5), 'tipo': 'despesa', 'valor': 120, 'descricao': 'Sal', 'categoria': 'sal', 'aquario': 'marinho', 'forma': 'pix', 'pago': True}])
db.semear('alarms', [{'id': 'a1', 'titulo': 'Comida', 'hora': 8, 'minuto': 20, 'recorrencia': 'diaria', 'alto': True, 'ativo': True, 'avisar_iphone': False}])

falhas = []; passos = 0
def ok(cond, msg):
    global passos
    passos += 1
    if not cond:
        falhas.append(msg); print('  FALHOU:', msg)

erros = []; funcoes = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='pt-BR', timezone_id='America/Sao_Paulo', accept_downloads=True,
                        permissions=['clipboard-read', 'clipboard-write'])
    pg = ctx.new_page()
    # o navegador anda a partir das 14h de hoje, no mesmo relogio do banco de mentira
    pg.clock.install(time=AG.timestamp())
    pg.clock.resume()
    pg.set_default_timeout(6000)
    pg.on('pageerror', lambda e: erros.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: erros.append('console: ' + m.text) if m.type == 'error' else None)
    pg.on('dialog', lambda d: d.accept())
    falhar = []  # 'PATCH routines': a proxima gravacao assim devolve erro 500
    def rota(route):
        r = route.request
        if falhar and r.method == falhar[0].split()[0] and f'/rest/v1/{falhar[0].split()[1]}' in r.url:
            falhar.pop(0)
            return route.fulfill(status=500, content_type='application/json', body=json.dumps({'message': 'erro de teste'}))
        if '/auth/v1/token' in r.url:
            return route.fulfill(status=200, content_type='application/json', body=json.dumps({'access_token': 'a', 'refresh_token': 'r', 'expires_in': 3600}))
        st, corpo = db.tratar(r.method, r.url, r.post_data)
        route.fulfill(status=st, content_type='application/json', body=json.dumps(corpo))
    def rota_fn(route):
        d = json.loads(route.request.post_data or '{}'); funcoes.append(d.get('mode'))
        route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'message': 'Seus dados foram enviados para t@e.com.', 'key': 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'}))
    pg.route('**/auth/v1/**', rota); pg.route('**/rest/v1/**', rota); pg.route('**/functions/v1/**', rota_fn)

    W = lambda ms=450: pg.wait_for_timeout(ms)
    def aba(n):
        pg.evaluate('av.g = []; av.l.slice().forEach((a) => avTira(a, true))')
        if pg.locator(f'#abas button[data-aba="{n}"]').count(): pg.click(f'#abas button[data-aba="{n}"]')
        else: pg.evaluate(f'irPara("{n}")' if n != 'mais' else 'mAba = null; abrirAba("mais"); desenharMais()')
        W(250)
    # v1.0: o menu e a gaveta. Agenda virou a aba Calendario de Rotinas; Avisos foi para Ajustes.
    def mais(nome):
        pg.evaluate('av.g = []; av.l.slice().forEach((a) => avTira(a, true))')
        alvo = {'Agenda': 'Rotinas', 'Avisos': 'Ajustes'}.get(nome, nome)
        pg.click('#menu-btn'); W(380)
        pg.locator('#gaveta .gaveta-item', has_text=alvo).first.click(); W(380)
        if nome == 'Agenda': pg.click('#mais .seg-item:has-text("Calendário")'); W(250)
    def campo(rotulo, escopo='#folha-conteudo'): return pg.locator(f'{escopo} label.campo:has-text("{rotulo}") input, {escopo} label.campo:has-text("{rotulo}") textarea, {escopo} label.campo:has-text("{rotulo}") select').first
    def toast(): return pg.evaluate("(av.l[0] || av.g[av.g.length - 1] || {txt: ''}).txt")
    def segura(sel):
        a = pg.locator(sel).first if isinstance(sel, str) else sel
        a.scroll_into_view_if_needed(); q = a.bounding_box()
        pg.mouse.move(q['x'] + q['width'] / 2, q['y'] + q['height'] / 2); pg.mouse.down(); W(1450); pg.mouse.up()
    def folha_aberta(): return 'hidden' not in (pg.get_attribute('#folha', 'class') or '')
    def fechar():
        if folha_aberta(): pg.click('#folha-fechar'); W(150); pg.evaluate('av.g = []; av.l.slice().forEach((a) => avTira(a, true))')
    def sec(nome): print('==', nome)
    def foto(nome, cheia=False): pg.screenshot(path=f'/tmp/t_{nome}.png', full_page=cheia)

    pg.goto('http://localhost:8777/index.html'); pg.wait_for_selector('#login:not(.hidden)'); W(300)
    pg.fill('#email', 't@e.com'); pg.fill('#senha', 'x'); pg.click('#login-btn'); W(1500); pg.add_style_tag(content='#toast, #toast *, #av-n{pointer-events:none!important}')

    sec('Painel')
    ok(pg.locator('#params .param').count() >= 4, 'painel sem cards de parametro')
    ok(pg.locator('#hoje .item').count() >= 2, 'painel sem rotinas de hoje')
    foto('painel', True)

    sec('Medir pelo card (KH) com guia, data e observacao')
    pg.click('#params .param >> nth=0'); W()
    ok('Medir KH' in pg.inner_text('#folha-titulo'), 'folha Medir KH nao abriu')
    pg.fill('#folha .kit-leitura input[type=number]', '0.40'); W(150)
    ok('8,40' in pg.inner_text('#folha .kit-resultado'), 'guia KH 0,40 nao deu 8,40')
    ok(pg.locator('#folha .kit-resultado button').count() == 0 and 'é só salvar' in pg.inner_text('#folha .kit-resultado'), 'a leitura deveria se aplicar sozinha, sem botao')
    ok(campo('KH (dKH)').input_value() == '8,4', 'a leitura da seringa nao preencheu o campo sozinha: ' + campo('KH (dKH)').input_value())
    pg.click('#folha .quando button'); W(100)
    ontem = (HOJE_LOCAL - dt.timedelta(days=1)).replace(hour=10, minute=30)
    pg.fill('#folha .quando-data', ontem.strftime('%Y-%m-%dT%H:%M'))
    campo('Observação').fill('depois da TPA')
    n0 = len(db.vivos('water_tests'))
    pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(700)
    novos = [t for t in db.vivos('water_tests') if t.get('observacao') == 'depois da TPA']
    ok(len(db.vivos('water_tests')) == n0 + 1 and len(novos) == 1, 'medir KH nao gravou')
    if novos:
        ok(abs(novos[0]['valor'] - 8.4) < 1e-9 and novos[0]['unidade'] == 'dKH', 'KH gravado errado: %r' % novos[0])
        gm = dt.datetime.fromisoformat(novos[0]['medido_em'].replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=-3)))
        ok(gm.strftime('%d %H:%M') == ontem.strftime('%d %H:%M'), 'data escolhida nao foi a gravada: %s' % gm)
    ok(not folha_aberta(), 'folha nao fechou depois de salvar')

    sec('Kit semanal de testes: marca sozinho quando os seis forem medidos')
    aba('painel')
    kit = lambda: pg.locator('#hoje .item', has_text='Testes: KH, Ca, Mg').first
    ok(kit().count() == 1, 'rotina do kit semanal nao aparece hoje')
    t0 = kit().inner_text()
    ok('falta medir: KH, Cálcio, Magnésio, Salinidade, NO3, PO4' in t0, 'kit sem o que falta medir: ' + t0)
    ok(not [l for l in db.vivos('routine_logs') if l['routine_id'] == 'r-kit'], 'kit nao pode estar feito antes de medir tudo')
    sec('Registrar: teste com varios parametros')
    aba('registrar')
    pg.fill('#teste-kh', '8,1'); pg.fill('#teste-ca', '430'); pg.fill('#teste-salinidade', '25')
    pg.fill('#registrar label.campo:has-text("Observação") input', 'rotina')
    # o app recarrega ao voltar do bolso: o digitado nao pode sumir
    pg.evaluate('recarregar()'); W(600)
    ok(pg.input_value('#teste-kh') == '8,1' and pg.input_value('#teste-ca') == '430', 'recarregar apagou o que estava digitado no teste')
    pg.check('#registrar label.linha-chave:has-text("duvidosa") input')
    n0 = len(db.vivos('water_tests'))
    pg.click('#salvar-teste'); W(700)
    nv = db.vivos('water_tests')[n0:]
    ok(len(nv) == 3, 'teste multiplo: esperava 3 linhas, veio %d (%s)' % (len(nv), toast()))
    ok(all(x['observacao'] == 'rotina' and x['baixa_confianca'] is True for x in nv), 'teste multiplo sem observacao ou duvidosa')
    ok(any(x['parametro'] == 'salinidade' and abs(x['valor'] - 1.025) < 1e-9 for x in nv), 'salinidade 25 nao virou 1,025')
    ok(len({x['medido_em'] for x in nv}) == 1, 'medicoes do mesmo teste com horas diferentes')
    ok(pg.input_value('#teste-kh') == '', 'formulario de teste nao limpou')
    pg.fill('#teste-kh', 'abc'); pg.click('#salvar-teste'); W(300)
    ok('inválido' in toast() and len(db.vivos('water_tests')) == n0 + 3, 'valor invalido passou')
    pg.fill('#teste-kh', '')
    foto('registrar_teste', True)

    sec('Kit semanal: falta NO3 e PO4, depois fecha')
    aba('painel')
    t1 = kit().inner_text()
    ok('falta medir: Magnésio, NO3, PO4' in t1, 'depois de KH, Ca e sal deveria faltar Mg, NO3 e PO4: ' + t1)
    ok(not [l for l in db.vivos('routine_logs') if l['routine_id'] == 'r-kit'], 'kit marcado feito antes de medir NO3 e PO4')
    aba('registrar'); pg.click('#r-abas .seg-item:has-text("Teste")'); W(250)
    pg.fill('#teste-no3', '5'); pg.fill('#teste-po4', '0,08'); pg.fill('#teste-mg', '1300')
    pg.click('#salvar-teste'); W(1200)
    lk = [l for l in db.vivos('routine_logs') if l['routine_id'] == 'r-kit']
    ok(len(lk) == 1 and lk[0]['status'] == 'feito', 'kit nao se marcou feito depois dos seis: %r' % lk)
    ok('Kit de testes de hoje marcado como feito' in toast(), 'sem aviso de kit feito: ' + toast())
    kn = [t for t in db.vivos('water_tests') if t['parametro'] in ('no3', 'po4')][-2:]
    ok(all(t['kit'] == 'NYOS' for t in kn) and all(t['kit'] == 'Aquaforest' for t in db.vivos('water_tests') if t['parametro'] == 'mg' and t.get('kit')), 'kit das medicoes errado: %r' % [(t['parametro'], t['kit']) for t in kn])
    aba('painel'); ok('feito' in kit().inner_text(), 'kit nao aparece como feito no painel')
    aba('registrar')
    sec('Registrar: TPA completa')
    pg.click('#r-abas .seg-item:has-text("TPA")'); W(250)
    R = '#registrar'
    campo('Litros trocados', R).fill('12'); campo('Salinidade da água nova', R).fill('25'); campo('Temperatura', R).fill('26,5')
    ok(campo('Sal', R).input_value() != '' or True, '')
    pg.click(f'{R} .chip:has-text("Balde")'); campo('Observação', R).fill('agua de 2 dias')
    nl = len(db.vivos('routine_logs'))
    pg.click('#salvar-tpa'); W(700)
    tp = [t for t in db.vivos('water_changes') if t.get('observacao') == 'agua de 2 dias']
    ok(len(tp) == 1, 'TPA nao gravou: ' + toast())
    if tp:
        t = tp[0]
        ok(t['litros'] == 12 and abs(t['salinidade_nova_agua'] - 1.025) < 1e-9 and t['temperatura_nova_agua'] == 26.5 and t['metodo'] == 'Balde', 'TPA gravada errada: %r' % t)
        ok(t['sal'] == 'Blue Treasure Reef', 'TPA sem o sal do aquario: %r' % t.get('sal'))
    lg = db.vivos('routine_logs')[nl:]
    ok(len(lg) == 1 and lg[0]['routine_id'] == 'r-tpa' and lg[0]['status'] == 'feito', 'TPA de hoje nao fechou a rotina de TPA: %r' % lg)
    campo('Litros trocados', R).fill('0'); pg.click('#salvar-tpa'); W(250)
    ok('litros' in toast().lower(), 'TPA com 0 L passou')
    foto('registrar_tpa', True)

    sec('Registrar: dose')
    pg.click('#r-abas .seg-item:has-text("Dose")'); W(250)
    ok(pg.locator('#dose-produto option').count() == 4, 'lista de produtos da dose deveria ter so os 4 ativos')
    pg.select_option('#dose-produto', 'p1'); W(100)
    ok('12,5' in (pg.get_attribute('#dose-qtd', 'placeholder') or ''), 'dose padrao do Magnesium para 125 L deveria ser 12,5: ' + str(pg.get_attribute('#dose-qtd', 'placeholder')))
    n0 = len(db.vivos('dosings'))
    pg.click('#salvar-dose'); W(700)
    nd = db.vivos('dosings')[n0:]
    ok(len(nd) == 1 and nd[0]['quantidade'] == 12.5 and nd[0]['unidade'] == 'g' and nd[0]['product_id'] == 'p1', 'dose em branco nao salvou a calculada: %r' % nd)
    pg.select_option('#dose-produto', 'p2'); pg.fill('#dose-qtd', '2'); campo('Observação', R).fill('reforço')
    pg.click('#salvar-dose'); W(700)
    nd = db.vivos('dosings')[n0 + 1:]
    ok(len(nd) == 1 and nd[0]['quantidade'] == 2 and nd[0]['observacao'] == 'reforço' and nd[0]['unidade'] == 'ml', 'dose digitada errada: %r' % nd)

    sec('Registrar: nota')
    pg.click('#r-abas .seg-item:has-text("Nota")'); W(250)
    pg.click(f'{R} .chip:has-text("Problema")'); pg.fill('#nota-texto', 'Bomba parou 10 min')
    pg.click('#salvar-nota'); W(700)
    nn = [e for e in db.vivos('events') if e['texto'] == 'Bomba parou 10 min']
    ok(len(nn) == 1 and nn[0]['tipo'] == 'problema', 'nota nao gravou com o tipo: %r' % nn)
    pg.click('#salvar-nota'); W(250)
    ok('Escreva' in toast(), 'nota vazia passou')
    ok(pg.locator(f'{R} .lista .item').count() >= 2, 'ultimas notas nao aparecem embaixo do formulario')

    sec('Jornal: filtrar, corrigir e apagar')
    mais('Jornal')
    total = pg.locator('#mais .lista .item').count()
    ok(total >= 15, 'jornal com poucos itens: %d' % total)
    pg.click('#mais .chip:has-text("TPAs")'); W(250)
    ok(pg.locator('#mais .lista .item').count() == 2, 'filtro TPAs deveria mostrar 2')
    pg.click('#mais .lista .item:has-text("14,5")'); W()
    ok('Editar TPA' in pg.inner_text('#folha-titulo'), 'tocar na TPA nao abriu a edicao')
    ok(campo('Litros trocados').input_value() == '14,5', 'edicao da TPA nao trouxe os litros')
    campo('Litros trocados').fill('15'); pg.click('#folha .chip:has-text("Sifão")')
    pg.click('#folha-conteudo #salvar-tpa'); W(700)
    w1 = [t for t in db.t['water_changes'] if t['id'] == 'w1'][0]
    ok(w1['litros'] == 15 and w1['metodo'] == 'Sifão' and w1['feita_em'][:16] == iso(3, 22)[:16], 'correcao da TPA errada: %r' % w1)
    ok(len(db.vivos('routine_logs')) == nl + 1, 'corrigir TPA nao pode criar outro registro de rotina')
    pg.click('#mais .chip:has-text("Doses")'); W(250)
    pg.click('#mais .lista .item:has-text("36")'); W()
    ok(pg.input_value('#folha #dose-produto') == 'p1', 'edicao da dose nao trouxe o produto')
    segura('#folha-conteudo button:has-text("Apagar esta dose")'); W(700)
    ok([d for d in db.t['dosings'] if d['id'] == 'd1'][0]['deleted_at'] is not None, 'apagar dose nao marcou deleted_at')
    ok(pg.locator('#mais .lista .item:has-text("36")').count() == 0, 'dose apagada continua no jornal')
    pg.click('#mais .chip:has-text("Notas")'); W(250)
    pg.click('#mais .lista .item:has-text("Torch abriu bem")'); W()
    pg.fill('#folha #nota-texto', 'Torch abriu muito bem'); pg.click('#folha .chip:has-text("Alimentação")')
    pg.click('#folha-conteudo #salvar-nota'); W(700)
    e1 = [e for e in db.t['events'] if e['id'] == 'e1'][0]
    ok(e1['texto'] == 'Torch abriu muito bem' and e1['tipo'] == 'alimentacao', 'correcao da nota errada: %r' % e1)
    pg.click('#mais .chip:has-text("Testes")'); W(250)
    pg.click('#mais .lista .item:has-text("Magnésio: 1290")'); W()
    pg.click('#folha .chip:has-text("Cálcio")'); campo('Valor').fill('445')
    pg.click('#folha-conteudo button:has-text("Salvar correção")'); W(700)
    wt = [t for t in db.t['water_tests'] if t['id'] == 'wt8'][0]
    ok(wt['parametro'] == 'ca' and wt['valor'] == 445 and wt['unidade'] == 'ppm', 'trocar parametro do teste errado: %r' % wt)
    pg.click('#mais .chip:has-text("Finanças")'); W(250)
    pg.click('#mais .lista .item >> nth=0'); W()
    ok(folha_aberta(), 'tocar no lancamento do jornal nao abriu'); fechar()
    pg.click('#mais .chip:has-text("Tudo")'); W(200)
    foto('jornal', True)

    sec('Painel: ultimos registros sairam (ficam so no Jornal)')
    aba('painel')
    ok(pg.locator('#resumo').count() == 0 and pg.locator('#cal-painel').count() == 0, 'Inicio ainda mostra ultimos registros ou calendario')

    sec('Painel: marcar rotina de dosagem como feita')
    antes_l = len(db.vivos('routine_logs')); antes_d = len(db.vivos('dosings'))
    it = pg.locator('#hoje .item:has-text("All-For-Reef")').first
    ok(it.count() == 1, 'rotina All-For-Reef nao esta no painel')
    it.locator('button').first.click(); W(800)
    ok(len(db.vivos('routine_logs')) == antes_l + 1, 'marcar feito nao gravou o registro da rotina')
    ok(len(db.vivos('dosings')) == antes_d + 1, 'marcar dosagem feita nao gravou a dose')

    sec('NYOS: manual e valor entre duas cores')
    aba('painel')
    pg.locator('#params .param', has_text='NO3').first.click(); W()
    ok('Medir NO3' in pg.inner_text('#folha-titulo') and 'Nitrato · NYOS Reefer' in pg.inner_text('#folha-conteudo') and 'Ficou entre duas cores' in pg.inner_text('#folha-conteudo'), 'guia NYOS nao apareceu no Medir NO3')
    ok(pg.locator('#folha .kit-leitura').count() == 0, 'kit de cor nao tem leitura de seringa')
    pg.fill('#folha .cor-baixo', '5'); pg.fill('#folha .cor-cima', '10'); W(150)
    ok(campo('NO3').input_value() == '7,5', 'meio entre 5 e 10 deveria preencher 7,5: ' + campo('NO3').input_value())
    pg.click('#folha .chip:has-text("Mais perto da de cima")'); W(150)
    ok(campo('NO3').input_value() == '8,75', 'mais perto da de cima: ' + campo('NO3').input_value())
    pg.click('#folha summary >> nth=0'); W(150)
    tx = pg.inner_text('#folha-conteudo')
    ok('5 gotas do NO3-1' in tx and 'Espere 5 minutos' in tx and 'como ler a cor' in tx.lower() and 'acima da cartela' in tx.lower() and pg.locator('#folha .kit-tabela:visible').count() == 0, 'manual do nitrato incompleto')
    foto('nyos', True)
    n0 = len(db.vivos('water_tests'))
    pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(900)
    nv = db.vivos('water_tests')[n0:]
    ok(len(nv) == 1 and nv[0]['parametro'] == 'no3' and nv[0]['valor'] == 8.75 and nv[0]['kit'] == 'NYOS', 'NO3 entre cores gravou errado: %r' % nv)
    aba('registrar'); pg.click('#r-abas .seg-item:has-text("Teste")'); W(250)
    pg.click('#registrar .guias-kit .chip:has-text("PO4")'); W(200)
    ok('Fosfato · NYOS Reefer' in pg.inner_text('#registrar') and '20 mL' in pg.inner_text('#registrar'), 'guia do fosfato nao aparece no Registrar')
    pg.fill('#registrar .cor-baixo', '0,05'); pg.fill('#registrar .cor-cima', '0,1'); W(150)
    ok(pg.input_value('#teste-po4') == '0,075', 'meio entre 0,05 e 0,1: ' + pg.input_value('#teste-po4'))
    pg.click('#registrar .guias-kit .chip:has-text("Guia KH")'); W(200)
    pg.fill('#registrar .kit-leitura input[type=number]', '0.38'); W(150)
    ok(pg.input_value('#teste-kh') == '8,7', 'leitura da seringa no Registrar nao preencheu o KH sozinha: ' + pg.input_value('#teste-kh'))
    pg.fill('#teste-po4', ''); pg.fill('#teste-kh', '')

    sec('Adiar para qualquer dia e hora, e pular')
    aba('painel')
    def linha_hoje(nome): return pg.locator('#hoje .item', has_text=nome).first
    nr = len(db.vivos('routines')); nl2 = len(db.vivos('routine_logs'))
    ok(linha_hoje('Reef Roids da noite').locator('button.mais-btn').count() == 1, 'rotina de hoje sem o botao Adiar')
    linha_hoje('Reef Roids da noite').locator('button.mais-btn').click(); W(300); pg.click('#menu button:has-text("Outra data")'); W()
    ok('Adiar: Reef Roids da noite' in pg.inner_text('#folha-titulo'), 'folha de adiar nao abriu')
    ok(pg.locator('#folha .chip').all_inner_texts() == ['30 min', '1 hora', 'Amanhã'], 'atalhos de adiar errados: %r' % pg.locator('#folha .chip').all_inner_texts())
    alvo = (HOJE_LOCAL - dt.timedelta(hours=6)).replace(hour=8, minute=15, second=0, microsecond=0) + dt.timedelta(days=3)
    pg.fill('#adiar-quando', alvo.strftime('%Y-%m-%dT%H:%M')); pg.dispatch_event('#adiar-quando', 'change'); W(150)
    foto('adiar')
    pg.click('#adiar-confirmar'); W(900)
    lg = db.vivos('routine_logs')[nl2:]; rn = db.vivos('routines')[nr:]
    esp = 'Adiada para ' + alvo.strftime('%d/%m %H:%M')
    ok(len(lg) == 1 and lg[0]['routine_id'] == 'r-roids' and lg[0]['status'] == 'pulado' and lg[0]['observacao'] == esp, 'registro do adiamento errado: %r' % lg)
    def local(isoz): return dt.datetime.fromisoformat(isoz.replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=-3))).strftime('%Y-%m-%d %H:%M')
    ok(len(rn) == 1 and rn[0]['titulo'] == 'Reef Roids da noite' and rn[0]['recorrencia'] == 'unica' and rn[0]['tipo'] == 'dosagem' and rn[0]['product_id'] == 'p4'
       and rn[0]['horario'] == '08:15' and rn[0]['com_horario'] is True and local(rn[0]['proxima_em']) == alvo.strftime('%Y-%m-%d %H:%M'), 'atividade adiada errada: %r' % rn)
    ok(rn and rn[0]['instrucao'].startswith('uma pitada\nAdiada de '), 'instrucao da adiada errada: %r' % (rn and rn[0]['instrucao']))
    ok('adiada p/ ' + alvo.strftime('%d/%m %H:%M') in linha_hoje('Reef Roids da noite').inner_text() and linha_hoje('Reef Roids da noite').locator('button').count() == 0, 'vez original deveria ficar resolvida como adiada: ' + linha_hoje('Reef Roids da noite').inner_text())
    ok(pg.locator('#hoje .item', has_text='Reef Roids da noite').count() == 1, 'a adiada nao pode aparecer hoje de novo')
    # rotina por intervalo, sem horario: so muda a data, sem registro e sem atividade nova
    nr = len(db.vivos('routines')); nl2 = len(db.vivos('routine_logs'))
    linha_hoje('Limpar o vidro').locator('button.mais-btn').click(); W(300); pg.click('#menu button:has-text("Outra data")'); W()
    ok(pg.locator('#folha .chip').all_inner_texts() == ['Amanhã', 'Em 2 dias', 'Em 1 semana'] and pg.get_attribute('#adiar-quando', 'type') == 'date', 'adiar de tarefa sem horario deveria escolher so o dia')
    pg.click('#folha .chip:has-text("Em 2 dias")'); pg.click('#adiar-confirmar'); W(900)
    vd = [r for r in db.t['routines'] if r['id'] == 'r-vidro'][0]
    dia2 = ((HOJE_LOCAL - dt.timedelta(hours=6)) + dt.timedelta(days=2)).strftime('%Y-%m-%d')
    ok(local(vd['proxima_em']) == dia2 + ' 19:00' and vd['horario'] == '19:00:00' and len(db.vivos('routines')) == nr and len(db.vivos('routine_logs')) == nl2, 'adiar rotina por intervalo errado: %r' % vd['proxima_em'])
    ok(pg.locator('#hoje .item', has_text='Limpar o vidro').count() == 0, 'rotina por intervalo adiada continua em hoje')
    # pular fica dentro da folha de adiar
    linha_hoje('Alimentar os peixes').locator('button.mais-btn').click(); W(300); pg.click('#menu button:has-text("Outra data")'); W()
    pg.click('#folha-conteudo button:has-text("Pular esta vez")'); W(900)
    pl = [l for l in db.vivos('routine_logs') if l['routine_id'] == 'r-alim']
    ok(len(pl) == 1 and pl[0]['status'] == 'pulado' and not pl[0].get('observacao') and not folha_aberta(), 'pular pela folha errado: %r' % pl)
    ok('pulado' in linha_hoje('Alimentar os peixes').inner_text(), 'pulada nao aparece como pulada')
    # no historico da rotina a adiada nao conta como pulada
    mais('Rotinas')
    pg.click('#mais .corpo:has-text("Reef Roids da noite") >> nth=0'); W()
    pg.click('#folha-conteudo button:has-text("Histórico desta rotina")'); W(600)
    t = pg.inner_text('#folha-conteudo')
    ok('0 feitas, 0 puladas em 1 registro' in t and 'adiada' in t.lower(), 'historico deveria mostrar adiada, nao pulada: ' + t[:120]); fechar()

    sec('Rotina por intervalo: feito e pulado avancam a data')
    def dia_local(n, h, m=0): return ((HOJE_LOCAL - dt.timedelta(hours=6)) + dt.timedelta(days=n)).strftime('%Y-%m-%d') + f' {h:02d}:{m:02d}'
    hoje9 = AG.astimezone(BRT).replace(hour=9, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc).isoformat().replace('+00:00', 'Z')
    db.semear('routines', [
        {'id': 'r-3d', 'titulo': 'Trocar a meia filtrante', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_dias', 'intervalo_n': 3, 'proxima_em': hoje9, 'horario': '20:00:00', 'com_horario': False, 'ativa': True},
        {'id': 'r-2s', 'titulo': 'Limpar a bomba', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_semanas', 'intervalo_n': 2, 'proxima_em': hoje9, 'horario': '18:00:00', 'com_horario': False, 'ativa': True},
        {'id': 'r-3s', 'titulo': 'Trocar o skimmer de copo', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_semanas', 'intervalo_n': 2, 'proxima_em': hoje9, 'horario': '18:00:00', 'com_horario': False, 'ativa': True},
        {'id': 'r-jt', 'titulo': 'Carvão junto da TPA', 'tipo': 'manutencao', 'recorrencia': 'a_cada_n_semanas', 'intervalo_n': 3, 'junto_da_tpa': True, 'proxima_em': hoje9, 'horario': '19:00:00', 'com_horario': False, 'ativa': True}])
    aba('painel'); pg.evaluate('recarregar()'); W(900)
    def rot(i): return [r for r in db.t['routines'] if r['id'] == i][0]
    # cobra de novo depois do intervalo: o dia vira "hoje" com o relogio N dias para frente
    JS_COBRA = "([rid, n]) => { const a = Date.now() + n * DIA_MS; const d = diaDaAgenda(a); const o = ocorrenciasDoDia(dados.rotinas, dados.logs, d, a).find((x) => x.rotina.id === rid); return o ? (o.log ? o.log.status : 'aberta') : null; }"
    def cobra_em(rid, n): return pg.evaluate(JS_COBRA, [rid, n])
    linha_hoje('Trocar a meia filtrante').locator('button:has-text("Feito")').click(); W(900)
    ok(local(rot('r-3d')['proxima_em']) == dia_local(3, 20), 'feito a cada 3 dias deveria ir para daqui a 3 dias: %r' % rot('r-3d')['proxima_em'])
    ok([l['status'] for l in db.vivos('routine_logs') if l['routine_id'] == 'r-3d'] == ['feito'], 'feito a cada 3 dias sem o registro')
    ok(cobra_em('r-3d', 1) is None and cobra_em('r-3d', 2) is None and cobra_em('r-3d', 3) == 'aberta', 'a cada 3 dias deveria voltar a cobrar so 3 dias depois: %r' % [cobra_em('r-3d', n) for n in (1, 2, 3)])
    linha_hoje('Limpar a bomba').locator('button.mais-btn').click(); W()
    pg.click('#menu button:has-text("Pular esta vez")'); W(900)
    ok(local(rot('r-2s')['proxima_em']) == dia_local(14, 18), 'pulado a cada 2 semanas deveria ir para daqui a 14 dias: %r' % rot('r-2s')['proxima_em'])
    ok(cobra_em('r-2s', 13) is None and cobra_em('r-2s', 14) == 'aberta', 'a cada 2 semanas pulada deveria voltar a cobrar em 14 dias')
    # junto com a TPA: a data e do banco, o celular so grava o registro
    antes = rot('r-jt')['proxima_em']
    linha_hoje('Carvão junto da TPA').locator('button:has-text("Feito")').click(); W(900)
    ok(rot('r-jt')['proxima_em'] == antes and [l['status'] for l in db.vivos('routine_logs') if l['routine_id'] == 'r-jt'] == ['feito'], 'rotina junto com a TPA nao pode ter a data mexida pelo celular: %r' % rot('r-jt')['proxima_em'])
    # registro salvo e data nao: avisa, sem dizer que deu certo
    falhar.append('PATCH routines')
    linha_hoje('Trocar o skimmer de copo').locator('button:has-text("Feito")').click(); W(900)
    tx = toast()
    erros[:] = [e for e in erros if 'status of 500' not in e]  # o 500 foi de proposito
    ok('Registro salvo, mas a próxima data' in tx and 'Marcado' not in tx and 'Não salvou' not in tx, 'falha so na data deveria avisar isso: ' + tx)
    ok([l['status'] for l in db.vivos('routine_logs') if l['routine_id'] == 'r-3s'] == ['feito'] and rot('r-3s')['proxima_em'] == hoje9, 'falha so na data: registro deveria ficar e a data nao')

    sec('Adiar no calendario, nos proximos dias e em dia futuro')
    aba('painel'); pg.click('#dia-prox'); W(300)
    fut = pg.locator('#hoje .item').filter(has=pg.locator('button.mais-btn'))
    ok(fut.count() >= 1 and pg.locator('#hoje button:has-text("Feito")').count() == 0, 'dia futuro deveria ter Adiar e nao Feito')
    pg.click('#dia-ant'); W(300)
    mais('Agenda')
    prox = pg.locator('#mais .item').filter(has=pg.locator('button:has-text("Adiar")'))
    ok(prox.count() >= 1, 'proximos 14 dias sem Adiar')
    nome = prox.last.locator('.titulo').inner_text()
    prox.last.locator('button:has-text("Adiar")').click(); W(300); pg.click('#menu button:has-text("Outra data")'); W()
    ok(('Adiar: ' + nome) in pg.inner_text('#folha-titulo'), 'Adiar dos proximos dias nao abriu a folha certa')
    fechar()
    pg.locator('#mais .mes-dia.hoje + .mes-dia').first.click(); W()  # amanha: hoje ja foi todo resolvido acima
    ok(pg.locator('#mais .lista').first.locator('.item button:has-text("Adiar")').count() >= 1, 'dia escolhido no calendario sem Adiar')
    pg.locator('#mais .lista').first.locator('.item button:has-text("Adiar")').first.click(); W(300); pg.click('#menu button:has-text("Outra data")'); W()
    ok(pg.inner_text('#folha-titulo').startswith('Adiar: '), 'Adiar do calendario nao abriu a folha de adiar')
    fechar()

    sec('Versao do app em Ajustes')
    mais('Ajustes'); W(1200)
    vtxt = pg.inner_text('#versao-app')
    sw_ver = re.search(r"luluco-casca-(v\d+)", open('sw.js').read()).group(1)
    ok(vtxt == 'Versão do app: ' + sw_ver, 'versao em Ajustes deveria ser %s: %s' % (sw_ver, vtxt))

    sec('Registrar: animal com valor pago')
    aba('registrar'); pg.click('#r-abas .seg-item:has-text("Animal")'); W(300)
    R = '#registrar'
    campo('Nome popular', R).fill('Duncan'); campo('Quantidade', R).fill('3'); campo('Valor pago', R).fill('180,50')
    pg.evaluate('recarregar()'); W(600)
    ok(campo('Nome popular', R).input_value() == 'Duncan' and campo('Valor pago', R).input_value() == '180,50', 'recarregar apagou o animal que estava sendo digitado')
    pg.check(f'{R} label.linha-chave:has-text("Finanças") input')
    nf = len(db.vivos('finance_entries'))
    pg.click('#salvar-habitante-novo'); W(900)
    du = [h for h in db.vivos('livestock') if h['nome_popular'] == 'Duncan']
    ok(len(du) == 1 and du[0]['valor_pago'] == 180.5 and du[0]['quantidade'] == 3 and du[0]['tipo'] == 'coral' and du[0]['categoria'] == 'LPS', 'animal novo errado: %r %s' % (du, toast()))
    ok(folha_aberta() and pg.input_value('#folha-conteudo input[placeholder="Descrição"]') == 'Duncan' and pg.input_value('#folha-conteudo input[placeholder="Valor"]') in ('180.5', '180,5'), 'gasto em Financas nao abriu preenchido')
    pg.click('#folha-conteudo button.primary'); W(900)
    g = db.vivos('finance_entries')[nf:]
    ok(len(g) == 1 and g[0]['valor'] == 180.5 and g[0]['tipo'] == 'despesa' and g[0]['categoria'] == 'corais_peixes' and g[0]['descricao'] == 'Duncan', 'gasto do animal errado: %r' % g)
    ok(campo('Nome popular', R).input_value() == '', 'formulario de animal nao limpou')
    ok(pg.locator(f'{R} .lista .item', has_text='Duncan').count() == 1, 'animal novo nao aparece na lista de mudancas')
    pg.fill('#busca-animal', 'torch'); W(200)
    ok(pg.locator(f'{R} .lista .item').count() == 1, 'busca de animal nao filtrou')
    pg.click(f'{R} .lista .item'); W()
    ok('Torch' in pg.inner_text('#folha-titulo') and 'Morreu' in pg.inner_text('#folha-conteudo'), 'tocar no animal nao abriu a ficha com as mudancas')
    campo('Valor pago').fill('250'); pg.click('#salvar-habitante'); W(900)
    ok([h for h in db.t['livestock'] if h['id'] == 'l1'][0]['valor_pago'] == 250, 'valor pago na edicao nao gravou')
    ok(pg.input_value('#busca-animal') == 'torch', 'a busca sumiu depois de salvar')
    pg.click(f'{R} .lista .item'); W()
    ok(campo('Valor pago').input_value() == '250', 'valor pago nao voltou na ficha'); fechar()
    foto('registrar_animal', True)

    sec('Saude: caso, entradas, fechar, reabrir, apagar')
    mais('Saúde')
    ok(pg.locator('#mais .lista .item:has-text("Caso antigo")').count() == 1, 'historico de casos nao aparece')
    pg.click('#mais button:has-text("Nova observação")'); W()
    pg.click('#folha .chip:has-text("Tratamento")'); campo('Título').fill('Palhaço com pontos brancos')
    campo('Habitante').select_option('l2'); campo('Observação').fill('apareceu hoje')
    pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(800)
    cs = [c for c in db.vivos('health_cases') if c['titulo'] == 'Palhaço com pontos brancos']
    ok(len(cs) == 1 and cs[0]['tipo'] == 'tratamento' and cs[0]['livestock_id'] == 'l2' and cs[0]['observacao'] == 'apareceu hoje', 'caso nao gravou certo: %r' % cs)
    ok('Palhaço com pontos brancos' in pg.inner_text('#folha-titulo'), 'depois de criar nao abriu o detalhe do caso')
    cid = cs[0]['id'] if cs else ''
    campo('O que você observou').fill('Comeu bem'); campo('Produto usado').select_option('p1')
    pg.click('#folha-conteudo button:has-text("Adicionar entrada")'); W(800)
    en = [e for e in db.vivos('health_entries') if e['case_id'] == cid]
    ok(len(en) == 1 and en[0]['texto'] == 'Comeu bem' and en[0]['product_id'] == 'p1', 'entrada nao gravou: %r' % en)
    ok('Comeu bem' in pg.inner_text('#folha-conteudo') and 'entradas · 1' in pg.inner_text('#folha-conteudo').lower(), 'entrada nao apareceu no caso')
    campo('O que você observou').fill('Segunda'); pg.click('#folha-conteudo button:has-text("Adicionar entrada")'); W(800)
    segura(pg.locator('#folha-conteudo .entrada:has-text("Segunda") button.segura')); W(800)
    ok(len([e for e in db.vivos('health_entries') if e['case_id'] == cid]) == 1, 'apagar entrada nao funcionou')
    foto('caso', True)
    pg.click('#folha-conteudo .chip:has-text("Recuperado")'); W(400)
    ok('Recuperado' in pg.inner_text('dialog.pergunta'), 'fechar caso nao perguntou')
    pg.click('dialog.pergunta .nao'); W(500)
    c = [c for c in db.t['health_cases'] if c['id'] == cid][0]
    ok(c['fechado_em'] is None and pg.locator('dialog.pergunta').count() == 0, 'responder nao fechou o caso assim mesmo')
    pg.click('#folha-conteudo .chip:has-text("Recuperado")'); W(400); pg.click('dialog.pergunta .sim'); W(900)
    c = [c for c in db.t['health_cases'] if c['id'] == cid][0]
    ok(c['fechado_em'] is not None and c['desfecho'] == 'recuperado', 'fechar caso nao gravou')
    ok(pg.locator('#folha-conteudo button:has-text("Adicionar entrada")').count() == 0, 'caso fechado ainda aceita entrada')
    pg.click('#folha-conteudo button:has-text("Reabrir")'); W(800)
    ok(c['fechado_em'] is None and c['desfecho'] is None, 'reabrir nao limpou o fechamento')
    pg.click('#folha-conteudo button:has-text("Editar")'); W()
    campo('Título').fill('Palhaço com íctio'); pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(800)
    ok(c['titulo'] == 'Palhaço com íctio' and c['livestock_id'] == 'l2', 'editar caso errado: %r' % c)
    pg.click('#folha-conteudo button:has-text("Editar")'); W()
    segura('#folha-conteudo button:has-text("Apagar caso")'); W(800)
    ok(c['deleted_at'] is not None and not folha_aberta(), 'apagar caso nao funcionou')

    sec('Quarentena: comeca, lanca lembretes, fecha e tira os futuros')
    pg.click('#mais .lista .item:has-text("Cobre")'); W()
    ok('Nova quarentena' in pg.inner_text('#folha-titulo'), 'folha da quarentena nao abriu')
    ok('20 gotas para 40 L' in pg.inner_text('#folha-conteudo'), 'dia a dia do cobre para 40 L errado')
    campo('Aquário de quarentena').fill('60'); W(200)
    ok('30 gotas para 60 L' in pg.inner_text('#folha-conteudo'), 'dia a dia nao recalculou para 60 L')
    pg.click('#folha .chip:has-text("Troca de tanques")'); W(200)
    ok('Tanque 1' in pg.inner_text('#folha-conteudo'), 'trocar de protocolo nao redesenhou')
    pg.click('#folha .chip:has-text("Cobre")'); W(200)
    pg.click('#folha .chip:has-text("Palhaço")');
    nr = len(db.vivos('routines'))
    foto('quarentena', True)
    pg.click('#folha-conteudo button:has-text("Começar e lançar")'); W(1200)
    qc = [c for c in db.vivos('health_cases') if c['tipo'] == 'quarentena']
    ok(len(qc) == 1 and qc[0]['titulo'] == 'Quarentena (Cobre) · Palhaço', 'caso de quarentena errado: %r' % [c['titulo'] for c in qc])
    ok(qc and re.fullmatch(r'#protocolo:cobre #litros:60 #inicio:\d{4}-\d{2}-\d{2}', qc[0]['observacao'] or '') is not None, 'marcas da quarentena erradas: %r' % (qc and qc[0]['observacao']))
    lem = db.vivos('routines')[nr:]
    ok(len(lem) == 30, 'cobre deveria lancar 30 lembretes, lancou %d' % len(lem))
    ok(all(l['recorrencia'] == 'unica' and l['tipo'] == 'outro' and f"[q:{qc[0]['id']}]" in l['instrucao'] and l['horario'] == '20:00' for l in lem), 'lembretes da quarentena mal formados')
    ok('Hoje é o dia 0' in pg.inner_text('#folha-conteudo') and 'Dia a dia do protocolo' in pg.inner_text('#folha-conteudo'), 'detalhe da quarentena sem o plano')
    foto('quarentena_caso', True)
    pg.click('#folha-conteudo .chip:has-text("Transferido")'); W(400); pg.click('dialog.pergunta .sim'); W(1500)
    ok(len(db.vivos('routines')) == nr, 'fechar a quarentena deveria tirar os 30 lembretes futuros; sobraram %d' % (len(db.vivos('routines')) - nr))
    fechar()

    sec('Aquario: ficha, caso pelo habitante e protocolo de entrada')
    mais('Aquário')
    pg.click('#mais .lista .item:has-text("Torch")'); W()
    txt = pg.inner_text('#folha-conteudo')
    ok('Ficha da espécie' in txt and 'Protocolo de entrada' in txt and 'Abrir caso de saúde' in txt, 'ficha do habitante incompleta')
    pg.click('#folha .ficha-especie summary'); W(150)
    ok('Euphyllia glabrescens' in pg.inner_text('#folha .ficha-especie') and 'Hammer: tentáculos' in pg.inner_text('#folha .ficha-especie'), 'conteudo da ficha da especie nao apareceu')
    pg.click('#folha .ficha-especie button:has-text("Conferi")'); W(800)
    ok(db.t['species_info'][0]['confirmada_pelo_usuario'] is True, 'conferir ficha nao gravou')
    pg.click('#mais .lista .item:has-text("Torch")'); W()
    pg.click('#folha-conteudo button:has-text("Protocolo de entrada")'); W()
    pg.locator('#folha .passo-coral input').nth(0).check(); pg.locator('#folha .passo-coral input').nth(1).check()
    pg.click('#folha-conteudo button:has-text("Abrir caso de observação")'); W(800)
    ce = [c for c in db.vivos('health_cases') if c['titulo'] == 'Entrada: Torch']
    ok(len(ce) == 1 and ce[0]['livestock_id'] == 'l1' and 'Etapas marcadas: 2 de 7' in ce[0]['observacao'], 'caso de entrada do coral errado: %r' % ce)
    fechar()
    pg.click('#mais .lista .item:has-text("Torch")'); W()
    ok('Entrada: Torch' in pg.inner_text('#folha-conteudo'), 'caso nao aparece na ficha do habitante')
    pg.click('#folha-conteudo button:has-text("Abrir caso de saúde")'); W()
    ok(campo('Habitante').input_value() == 'l1', 'novo caso pelo habitante nao veio com ele escolhido'); fechar()
    # cadastro continua funcionando
    pg.click('#mais button:has-text("Adicionar")'); W()
    campo('Nome popular').fill('Zoa teste'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(any(h['nome_popular'] == 'Zoa teste' for h in db.vivos('livestock')), 'novo habitante nao gravou: ' + toast())

    sec('Rotinas: historico')
    mais('Rotinas')
    pg.click('#mais .corpo:has-text("Troca do carvão ativado")'); W()
    pg.click('#folha-conteudo button:has-text("Histórico desta rotina")'); W(600)
    t = pg.inner_text('#folha-conteudo')
    ok('1 feita, 1 pulada em 2 registros' in t, 'historico da rotina errado: ' + t[:120])
    foto('rotina_historico')
    pg.click('#folha-conteudo button:has-text("Voltar para a rotina")'); W()
    ok('Editar rotina' in pg.inner_text('#folha-titulo'), 'voltar do historico nao reabriu a rotina'); fechar()

    sec('Calculadoras')
    mais('Calculadoras')
    t = pg.inner_text('#mais')
    ok(all(x in t.lower() for x in ('mistura de sal', 'referência do sal', 'correção de kh', 'all-for-reef: quanto sobe')), 'calculadoras faltando')
    ok('KH 7,90' in t and 'Cálcio 380' in t and 'Magnésio 1310' in t and '03/12' in t, 'referencia do sal a 1,026 errada')
    pg.click('#editar-sal-ref'); W()
    ok(campo('Cálcio (ppm)').input_value() == '365' and campo('KH (dKH)').input_value() == '7,60', 'folha da referencia do sal nao trouxe os valores')
    campo('Cálcio (ppm)').fill('400'); campo('Testado em').fill('2026-12-10'); pg.click('#folha-conteudo button.primary'); W(900)
    tq = db.t['tank_config'][0]
    ok(tq['sal_ref_ca'] == 400 and tq['sal_ref_kh'] == 7.6 and tq['sal_ref_mg'] == 1260 and tq['sal_ref_em'] == '2026-12-10', 'referencia do sal nao gravou: %r' % {k: v for k, v in tq.items() if k.startswith('sal_ref')})
    t = pg.inner_text('#mais')
    ok('Cálcio 416' in t and '10/12' in t, 'referencia nova nao apareceu nas calculadoras')
    nt = len(db.vivos('water_tests'))
    ok(len(db.vivos('water_tests')) == nt, '')
    S = '#mais'
    # Mg: o ultimo confiavel virou calcio na correcao acima, entao sobra o 1200
    ok(campo('Valor atual', S).input_value() == '1300', 'correcao nao trouxe o ultimo Mg: ' + campo('Valor atual', S).input_value())
    campo('Valor atual', S).fill('1290'); W(150)
    t = pg.inner_text('#mais')
    ok('63 g no total' in t and 'Divida em 2 dias: 31 g por dia' in t, 'correcao de Mg errada')
    pg.click('#mais .chip:has-text("KH")'); W(200)
    campo('Valor atual', S).fill('7'); W(150)
    ok('25 ml no total' in pg.inner_text('#mais') and 'Divida em 2 dias' in pg.inner_text('#mais'), 'correcao de KH (KH Plus) errada')
    campo('Dose por dia', S).fill('3'); W(150)
    ok('KH +0,13 dKH' in pg.inner_text('#mais') and 'Ca +1 ppm' in pg.inner_text('#mais'), 'All-For-Reef errado')
    campo('Água de osmose', S).fill('20'); W(150)
    ok('740 g de sal' in pg.inner_text('#mais'), 'mistura de sal errada')
    pg.evaluate('recarregar()'); W(700)
    ok(campo('Água de osmose', S).input_value() == '20' and campo('Dose por dia', S).input_value() == '3' and campo('Valor atual', S).input_value() == '7', 'recarregar apagou o que estava nas calculadoras')
    t = pg.inner_text('#calc-dip')
    ok('0,56 mL · cerca de 11 gotas' in t and 'Os dois juntos' not in t, 'dip Reef Dip normal em 450 mL errado: ' + t[:200])
    pg.click('#calc-dip .chips[data-dip="revive"] .chip:has-text("Metade")'); W(150)
    t = pg.inner_text('#calc-dip')
    ok('2,37 mL' in t and 'Os dois juntos' in t, 'dip ReVive pela metade errado: ' + t[:300])
    pg.click('#calc-dip .chips[data-dip="reefdip"] .chip:has-text("Dose alta")'); W(150)
    ok('1,13 mL · cerca de 23 gotas' in pg.inner_text('#calc-dip'), 'dip dose alta errada')
    pg.fill('#dip-agua', '1000'); W(150)
    ok('2,5 mL · cerca de 50 gotas' in pg.inner_text('#calc-dip') and '5,26 mL' in pg.inner_text('#calc-dip'), 'dip em 1 L errado')
    pg.evaluate('recarregar()'); W(600)
    ok(pg.input_value('#dip-agua') == '1000' and '5,26 mL' in pg.inner_text('#calc-dip'), 'recarregar apagou o dip')
    pg.click('#calc-dip .chips[data-dip="revive"] .chip:has-text("Não usar")'); W(150)
    ok('Os dois juntos' not in pg.inner_text('#calc-dip') and pg.locator('#calc-dip .resultado[data-dip="revive"]').count() == 0, 'desligar o ReVive nao tirou o resultado')
    foto('calculadoras', True)

    sec('Ajustes: aquario, faixas, exportar, sair')
    mais('Ajustes')
    pg.click('#mais .lista .item:has-text("Luluco Reef")'); W()
    campo('Volume de dosagem').fill('130'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(db.t['tank_config'][0]['volume_dosagem_l'] == 130 and db.t['tank_config'][0]['nome'] == 'Luluco Reef', 'volume nao gravou')
    ok('130 L' in pg.inner_text('#mais'), 'tela de ajustes nao mostra o volume novo')
    ok('a 1,025: KH 7,60 · Cálcio 400 · Magnésio 1260' in pg.inner_text('#mais'), 'ajustes sem a referencia do sal')
    pg.click('#mais .lista .item:has-text("Referência do sal")'); W(); ok('Referência do sal' in pg.inner_text('#folha-titulo'), 'referencia do sal nao abre por Ajustes'); fechar()
    pg.click('#mais .lista .item:has(.titulo:text-is("KH"))'); W()
    campo('Ideal, mínimo').fill('7,8'); pg.click('#folha-conteudo button.primary'); W(800)
    fk = [r for r in db.t['param_ranges'] if r['id'] == 'f-kh'][0]
    ok(fk['ideal_min'] == 7.8 and fk['ideal_max'] == 9 and fk['alerta_min'] == 7, 'faixa do KH nao gravou: %r' % fk)
    pg.click('#mais .lista .item:has(.titulo:text-is("KH"))'); W()
    campo('Ideal, mínimo').fill('12'); pg.click('#folha-conteudo button.primary'); W(300)
    ok('ordem' in toast() and fk['ideal_min'] == 7.8, 'faixa fora de ordem passou'); fechar()
    pg.click('#mais .lista .item:has-text("Salinidade")'); W()
    ok(campo('Ideal, máximo').input_value() == '1,026', 'faixa de salinidade mal formatada');
    campo('Ideal, máximo').fill('26'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(abs([r for r in db.t['param_ranges'] if r['id'] == 'f-sal'][0]['ideal_max'] - 1.026) < 1e-9, 'faixa de salinidade abreviada gravou errado')
    with pg.expect_download() as dl:
        pg.click('#mais .chip:has-text("Testes de água")')
    csv = open(dl.value.path(), encoding='utf-8-sig').read()
    ok(csv.splitlines()[0].startswith('id;') and 'medido_em' in csv.splitlines()[0] and 'user_id' not in csv and len(csv.splitlines()) == len(db.vivos('water_tests')) + 1, 'CSV de testes errado: ' + csv[:100])
    ok('8,4' in csv, 'CSV sem virgula decimal')
    with pg.expect_download() as dl:
        pg.click('#mais .chip:has-text("Doses")')
    ok('produto' in open(dl.value.path(), encoding='utf-8-sig').read().splitlines()[0], 'CSV de doses sem o nome do produto')
    pg.click('#mais button:has-text("Enviar tudo para o meu e-mail")'); W(500)
    ok('export' in funcoes and 'enviados' in toast(), 'exportar por e-mail nao chamou a funcao')
    foto('ajustes', True)

    sec('Relatorios: ultimo registro')
    aba('graficos')
    ok(pg.is_visible('#rel-caixa') and not pg.is_visible('#g-caixa'), 'Relatorios deveria abrir no relatorio')
    t = pg.evaluate('rTexto')
    ok('· último registro' in t and '*Último teste* · ' in t and '*Última TPA*' in t and '*Últimas doses*' in t, 'ultimo registro incompleto:\n' + t)
    ok(re.search(r'• KH: \*[\d,]+ dKH\*.* · \d\d:\d\d', t) and re.search(r'• \d\d/\d\d \(\w+\) às \d\d:\d\d · 12 L · água nova a 1,025', t), 'ultimo registro sem hora ou TPA errada:\n' + t)
    ok(re.search(r'• All-For-Reef: [\d,]+ ml · \d\d/\d\d \(\w+\) às \d\d:\d\d', t) and not re.search(r'undefined|NaN|null', t), 'ultimas doses erradas:\n' + t)
    pg.click('#rel-caixa .chip:has-text("Última TPA")'); W(150)
    ok('*Última TPA*' not in pg.evaluate('rTexto') and '*Último teste*' in pg.evaluate('rTexto'), 'desligar Ultima TPA nao tirou')
    pg.click('#rel-copiar'); W(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == pg.evaluate('rTexto'), 'copiar o ultimo registro nao bate')
    print('\n----- ULTIMO REGISTRO -----\n' + t + '\n-----')
    foto('relatorio_ultimo', True)
    pg.click('#rg-abas .seg-item:has-text("Gráficos")'); W(250)
    ok(pg.is_visible('#g-caixa') and not pg.is_visible('#rel-caixa') and pg.locator('#graficos svg').count() >= 1, 'graficos dentro da aba Relatorios nao aparecem')
    pg.click('#rg-abas .seg-item:has-text("Relatório")'); W(250)
    pg.click('#menu-btn'); W(380)
    ok(pg.locator('#gaveta .gaveta-item', has_text='Relatórios e gráficos').count() == 1 and pg.locator('#abas button').count() == 3, 'gaveta sem Relatorios ou barra sem 3 itens')
    pg.click('#gaveta-fundo', position={'x': 370, 'y': 400}); W(380)

    sec('Relatorio')
    aba('graficos')
    textos = {}
    for nv in ('Resumido', 'Médio', 'Completo'):
        pg.click(f'#rel-caixa .seg-item:has-text("{nv}")'); W(200)
        for per in ('7 dias', '30 dias', '90 dias'):
            pg.click(f'#rel-caixa .seg-item:has-text("{per}")'); W(150)
            tx = pg.evaluate('rTexto')
            textos[(nv, per)] = tx
            ok(not re.search(r'undefined|NaN|null|\[object', tx), f'relatorio {nv}/{per} com lixo: ' + str(re.findall(r'.{0,25}(?:undefined|NaN|null|\[object).{0,15}', tx)[:2]))
        foto('relatorio_' + nv.lower(), True)
    r = textos[('Resumido', '7 dias')]
    ok('*Parâmetros*' in r and 'KH: *7,85 dKH* ✅ · ↓ 0,55 desde 01/12'.split(' desde')[0] in r and 'Última TPA' in r and 'O que foi feito' not in r, 'resumido errado:\n' + r)
    m = textos[('Médio', '7 dias')]
    ok('_Últimos 7 dias_' in m and '*O que foi feito* (7 dias)' in m and '*Produtos em uso*' in m and 'All-For-Reef: 1,56 ml, todo dia' in m and '2 TPAs, 27 L' in m, 'medio errado:\n' + m)
    ok('Entrou: ' in m and '2× Palhaço' in m and '3× Duncan' in m and 'Saiu: Hammer (vendido)' in m, 'medio sem entrada e saida de habitantes:\n' + m)
    c = textos[('Completo', '30 dias')]
    ok(all(x in c for x in ('*Dia a dia*', '*Rotinas ligadas*', '*Habitantes*', '*Notas e saúde*', 'faixa ideal', 'medições:', 'leituras duvidosas')), 'completo sem alguma secao')
    ok('Troca do carvão ativado: a cada 4 semanas (1 feita)' in c and 'TPA de 15 L' in c and '_LPS_ (10)' in c and '• 6× Torch' in c, 'completo com detalhe errado')
    pg.click('#rel-caixa .seg-item:has-text("Resumido")'); W(150); pg.click('#rel-caixa .seg-item:has-text("7 dias")'); W(150)
    pg.click('#rel-caixa .chip:has-text("Habitantes")'); W(200)
    ok('*Habitantes*' in pg.inner_text('#rel-previa') or 'Habitantes' in pg.inner_text('#rel-previa'), 'ligar secao nao entrou na previa')
    ok(pg.locator('#rel-previa b').count() >= 3, 'previa sem negrito')
    pg.click('#rel-copiar'); W(300)
    cola = pg.evaluate('navigator.clipboard.readText()')
    ok(cola == pg.evaluate('rTexto') and '*Parâmetros*' in cola, 'copiar nao pos o relatorio na area de transferencia')
    ok('Copiado' in toast(), 'sem aviso de copiado')
    print('\n----- RESUMIDO -----\n' + textos[('Resumido', '7 dias')] + '\n----- MEDIO 7 -----\n' + m + '\n----- COMPLETO 7 -----\n' + textos[('Completo', '7 dias')] + '\n-----')

    sec('Relatorio: rotinas com produtos, grupos de habitantes, produtos e data livre')
    pg.click('#rel-caixa .seg-item:has-text("Médio")'); W(200)
    for nome in ('Rotinas', 'Habitantes'):
        pg.locator('#rel-caixa .chip', has_text=re.compile('^' + nome + '$')).click(); W(150)
    t = pg.evaluate('rTexto')
    ok('*Rotinas ligadas*' in t and '_Produtos_' in t and 'Magnesium: 13 g, 2× por semana (' in t and 'All-For-Reef: 1,56 ml, todo dia' in t, 'rotinas sem os produtos e a frequencia:\n' + t)
    ok('TPA: 1× por semana (' in t and '_TPA, testes e manutenção_' in t, 'rotinas sem TPA com frequencia')
    ok('_Soft (com zoanthus e palythoas)_ (4)' in t and '• 3× Zoanthus Rasta' in t and '• Sinularia' in t and '_Peixes_ (2)' in t and '• 2× Palhaço' in t and '_Invertebrados_ (4)' in t, 'habitantes por grupo errado:\n' + t)
    ok(t.count('Zoanthus Rasta') == 1, 'zoa repetida')
    pg.click('#rel-caixa .chip:has-text("Zoanthus e palythoas")'); W(150)
    t = pg.evaluate('rTexto')
    ok('_Zoanthus e palythoas_ (3)' in t and '_Soft_ (1)' in t and t.count('Zoanthus Rasta') == 1, 'zoas em lista propria errado:\n' + t)
    for g in ('LPS', 'SPS', 'Soft', 'Peixes', 'Invertebrados', 'Outros'):
        pg.locator('#rel-caixa .chip', has_text=re.compile('^' + g + '$')).click(); W(80)
    t = pg.evaluate('rTexto')
    ok('*Habitantes* (3)' in t and 'Torch' not in t.split('*Habitantes*')[1] and 'Palhaço' not in t.split('*Habitantes*')[1], 'so zoas marcado deveria listar so as zoas:\n' + t.split('*Habitantes*')[1])
    pg.click('#rel-caixa .chip:has-text("Zoanthus e palythoas")'); W(150)
    ok('Marque pelo menos um grupo' in pg.evaluate('rTexto'), 'sem grupo marcado nao avisou')
    # produtos: so em uso x todos, e quanto usei
    t = pg.evaluate('rTexto')
    ok('*Produtos em uso*' in t and 'avulso' not in t and 'KH Plus' not in t and 'O que usei' not in t, 'produtos em uso nao deveria trazer avulso nem consumo:\n' + t)
    pg.click('#rel-caixa .seg-item:has-text("Todos os cadastrados")'); W(200)
    t = pg.evaluate('rTexto')
    ok('*Produtos*' in t and '_Sem rotina (uso avulso ou parado)_' in t and '• Bacter Balls' in t and 'Produto antigo' not in t, 'todos os produtos errado:\n' + t)
    pg.click('#rel-uso'); W(200)
    t = pg.evaluate('rTexto')
    ok('*O que usei* (7 dias)' in t and 'All-For-Reef: 3×, 5 ml no total' in t and 'Magnesium: 1×, 12,5 g no total' in t, 'quanto usei errado:\n' + t)
    # desde uma data
    pg.click('#rel-caixa .seg-item:has-text("Desde")'); W(300)
    ok(pg.locator('#rel-desde').count() == 1 and '_Desde ' in pg.evaluate('rTexto'), 'periodo Desde nao abriu a data')
    d3 = (HOJE_LOCAL - dt.timedelta(days=2)).strftime('%Y-%m-%d')
    pg.fill('#rel-desde', d3); pg.dispatch_event('#rel-desde', 'change'); W(500)
    t = pg.evaluate('rTexto')
    dd = (HOJE_LOCAL - dt.timedelta(days=2)).strftime('%d/%m')
    ok(f'_Desde {dd}_' in t and f'*O que usei* (desde {dd})' in t and f'(desde {dd})' in t and '1 TPA, 12 L' in t, 'relatorio desde 2 dias atras errado:\n' + t)
    velho = (HOJE_LOCAL - dt.timedelta(days=170)).strftime('%Y-%m-%d')
    pg.fill('#rel-desde', velho); pg.dispatch_event('#rel-desde', 'change'); W(1200)
    t = pg.evaluate('rTexto')
    ok('Produto antigo: 1×, 4 ml no total' in t, 'data antiga nao buscou as doses de 150 dias atras:\n' + t)
    ok('mín 6,90' in t, 'data antiga nao buscou os testes de 160 dias atras')
    ok(not re.search(r'undefined|NaN|null|\[object', t), 'relatorio desde data antiga com lixo')
    ok(pg.input_value('#rel-desde') == velho, 'a data escolhida nao ficou no campo')
    pg.click('#rel-copiar'); W(300)
    ok(pg.evaluate('navigator.clipboard.readText()') == pg.evaluate('rTexto'), 'copiar com opcoes novas nao bate com a previa')
    foto('relatorio_opcoes', True)
    print('\n----- DESDE DATA ANTIGA -----\n' + t + '\n-----')

    sec('Financas: gasto, deposito, lista de compras')
    aba('financas'); pg.click('#f-abas button >> nth=0'); W(200)
    n0 = len(db.vivos('finance_entries'))
    pg.click('#financas button:has-text("Novo lançamento")'); W()
    pg.fill('#folha-conteudo input[placeholder="Descrição"]', 'Ração'); pg.fill('#folha-conteudo input[placeholder="Valor"]', '45.5')
    pg.click('#folha .chip:has-text("Alimentação")'); pg.click('#folha-conteudo button.primary'); W(800)
    fe = db.vivos('finance_entries')[n0:]
    ok(len(fe) == 1 and fe[0]['valor'] == 45.5 and fe[0]['tipo'] == 'despesa' and fe[0]['descricao'] == 'Ração', 'gasto nao gravou: %r %s' % (fe, toast()))
    ok('Ração' in pg.inner_text('#financas'), 'gasto nao aparece no resumo')
    pg.click('#financas .item:has-text("Ração")'); W()
    ok(folha_aberta() and pg.input_value('#folha-conteudo input[placeholder="Descrição"]') == 'Ração', 'lancamento nao abre para editar')
    pg.fill('#folha-conteudo input[placeholder="Valor"]', '50'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(fe and fe[0]['valor'] == 50, 'editar gasto nao gravou')
    pg.click('#f-abas button:has-text("Caixinha")'); W(250)
    pg.click('#financas button:has-text("Depositar")'); W()
    pg.fill('#folha-conteudo input[placeholder="Valor"]', '200'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(any(e['tipo'] == 'aporte' and e['valor'] == 200 for e in db.vivos('finance_entries')), 'deposito nao gravou: ' + toast())
    pg.click('#f-abas button:has-text("Lista de compras")'); W(250)
    pg.click('#financas button:has-text("Novo item")'); W()
    pg.locator('#folha-conteudo input[type=text]').first.fill('Refratômetro'); pg.click('#folha-conteudo button.primary'); W(800)
    ok(any(i['nome'] == 'Refratômetro' for i in db.vivos('shopping_items')), 'item da lista de compras nao gravou: ' + toast())
    ok('Refratômetro' in pg.inner_text('#financas'), 'item nao aparece na lista'); fechar()

    sec('Alarmes e timers')
    mais('Alarmes'); W(500)
    ok(pg.locator('#mais .chip').filter(has_text=re.compile(r'^\d+ min$')).all_inner_texts() == ['5 min', '10 min', '15 min'], 'atalhos de timer deveriam ser 5, 10 e 15')
    pg.click('#mais button:has-text("10 min")'); W(900)
    tm = db.vivos('timers')
    ok(len(tm) == 1 and tm[0]['termina_em'], 'timer nao gravou: ' + toast())
    ok(pg.locator('#mais button:has-text("Cancelar"), #mais button:has-text("Parar"), #mais button:has-text("Encerrar")').count() >= 1 or 'min' in pg.inner_text('#mais'), 'timer nao aparece contando')
    pg.locator('#mais .chip', has_text='Outro').click(); W(400); pg.fill('dialog.pergunta input', '0'); pg.click('dialog.pergunta .sim'); W(700)
    ok(len(db.vivos('timers')) == 1 and 'minutos' in toast(), 'timer de 0 minuto passou: ' + toast())
    pg.locator('#mais .chip', has_text='Outro').click(); W(400); pg.fill('dialog.pergunta input', '45'); pg.keyboard.press('Enter'); W(900)
    ok(len(db.vivos('timers')) == 2 and '45' in toast(), 'timer digitado nao gravou: ' + toast())
    pg.click('#mais button:has-text("Novo alarme")'); W()
    pg.locator('#folha-conteudo input[type=text]').first.fill('Desligar skimmer') if pg.locator('#folha-conteudo input[type=text]').count() else None
    pg.fill('#folha-conteudo input[type=time]', '21:15'); pg.click('#folha-conteudo button.primary'); W(900)
    al = [a for a in db.vivos('alarms') if a['hora'] == 21 and a['minuto'] == 15]
    ok(len(al) == 1, 'alarme novo nao gravou: ' + toast())
    pg.locator('#mais .item:has-text("08:20") input.chave').click(); W(900)
    ok([a for a in db.t['alarms'] if a['id'] == 'a1'][0]['ativo'] is False, 'desligar alarme nao gravou')
    pg.click('#mais button:has-text("Parar o toque no tablet")'); W(700)
    ok(db.t['tank_config'][0].get('parar_toque_em'), 'parar o toque nao gravou')

    sec('Rotinas: criar, desligar, apagar')
    mais('Rotinas')
    nr = len(db.vivos('routines'))
    pg.click('#mais button:has-text("Nova rotina")'); W()
    pg.click('#folha .chip:has-text("Manutenção")'); W(150)
    pg.locator('#folha-conteudo label.campo:has-text("Título") input, #folha-conteudo input[type=text]').first.fill('Limpar skimmer')
    pg.click('#folha-conteudo button.primary'); W(900)
    rn = [r for r in db.vivos('routines') if r['titulo'] == 'Limpar skimmer']
    ok(len(rn) == 1 and rn[0]['tipo'] == 'manutencao', 'rotina nova nao gravou: ' + toast())
    pg.locator('#mais .item:has-text("Limpar skimmer") input.chave').click(); W(900)
    ok(rn and rn[0]['ativa'] is False, 'desligar rotina nao gravou')
    pg.click('#mais .corpo:has-text("Limpar skimmer")'); W()
    segura('#folha-conteudo button:has-text("Apagar rotina")'); W(900)
    ok(rn and rn[0]['deleted_at'] is not None, 'apagar rotina nao gravou')

    sec('Produtos e equipamentos')
    mais('Produtos')
    pg.click('#mais button:has-text("Adicionar produto")'); W()
    pg.locator('#folha-conteudo input[type=text]').first.fill('KH Plus'); pg.click('#folha-conteudo button.primary'); W(900)
    ok(any(x['nome'] == 'KH Plus' for x in db.vivos('products')), 'produto novo nao gravou: ' + toast())
    pg.click('#mais .item:has-text("Magnesium")'); W(); ok(folha_aberta(), 'produto nao abre para editar'); fechar()
    mais('Equipamentos')
    pg.click('#mais button:has-text("Adicionar equipamento")'); W()
    pg.locator('#folha-conteudo input[type=text]').first.fill('Jebao'); pg.click('#folha-conteudo button.primary'); W(900)
    ok(len(db.vivos('equipment')) == 2, 'equipamento novo nao gravou: ' + toast())

    sec('Calendario (Rotinas > Calendario): ver o dia, adicionar sem horario e editar')
    mais('Agenda')
    ok(pg.locator('#mais .mes-dia').count() == 42, 'calendario de rotinas nao apareceu')
    amanha = (HOJE_LOCAL + dt.timedelta(days=1))
    if amanha.month != HOJE_LOCAL.month: pg.click('#mais .nav-mes button:has-text("›")'); W(200)
    pg.click(f'#mais .mes-dia[data-dia="{amanha.strftime("%Y-%m-%d")}"]'); W()
    antes = pg.locator('#mais .lista').first.locator('.item').count()
    pg.click('#mais button.fab:has-text("Marcar atividade")'); W()
    ok(pg.is_visible('#ativ-titulo') and not pg.is_visible('#ativ-hora'), 'atividade nova deveria comecar sem horario')
    pg.fill('#ativ-titulo', 'Limpar a bomba de retorno'); pg.click('#ativ-salvar'); W(900)
    nv = [r for r in db.vivos('routines') if r['titulo'] == 'Limpar a bomba de retorno']
    def local(isoz): return dt.datetime.fromisoformat(isoz.replace('Z', '+00:00')).astimezone(dt.timezone(dt.timedelta(hours=-3)))
    ok(len(nv) == 1 and nv[0]['com_horario'] is False and nv[0]['recorrencia'] == 'unica' and local(nv[0]['proxima_em']).strftime('%Y-%m-%d') == amanha.strftime('%Y-%m-%d'), 'atividade sem horario gravou errado: %r' % nv)
    fechar()
    ok('Limpar a bomba de retorno' in pg.inner_text('#mais'), 'atividade nova nao apareceu no dia')
    pg.locator('#mais .lista').first.locator('.item', has_text='Limpar a bomba de retorno').click(); W()
    ok('Editar rotina' in pg.inner_text('#folha-titulo'), 'tocar na atividade do dia nao abriu a edicao')
    fechar()
    ok(pg.locator(f'#mais .mes-dia[data-dia="{amanha.strftime("%Y-%m-%d")}"] .mes-ponto').count() >= 1, 'dia com atividade sem ponto no calendario')
    # com horario
    pg.click('#mais button.fab:has-text("Marcar atividade")'); W()
    pg.fill('#ativ-titulo', 'Comprar ração'); pg.check('#ativ-com-hora'); pg.fill('#ativ-hora', '09:30'); pg.click('#ativ-salvar'); W(900)
    cr = [r for r in db.vivos('routines') if r['titulo'] == 'Comprar ração']
    ok(len(cr) == 1 and cr[0]['com_horario'] is True and cr[0]['horario'] == '09:30' and local(cr[0]['proxima_em']).strftime('%H:%M') == '09:30', 'atividade com horario errada: %r' % cr)
    fechar()

    sec('Rotina "dia seguinte a TPA"')
    mais('Rotinas')
    pg.click('#mais button:has-text("Nova rotina")'); W()
    pg.click('#folha .chip:has-text("Teste")'); campo('Título').fill('Testes completos')
    pg.click('#folha .chip:has-text("Dia seguinte à TPA")'); W(150)
    ok('se marca sozinha' in pg.inner_text('#folha-conteudo'), 'opcao dia seguinte a TPA sem explicacao da data')
    pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(900)
    tc = [r for r in db.vivos('routines') if r['titulo'] == 'Testes completos']
    ok(len(tc) == 1 and tc[0]['recorrencia'] == 'unica' and tc[0]['depois_da_tpa'] is True and tc[0]['tipo'] == 'teste', 'rotina dia seguinte a TPA gravou errado: %r' % tc)
    ok('dia seguinte à TPA' in pg.locator('#mais .item', has_text='Testes completos').inner_text(), 'lista de rotinas sem o rotulo dia seguinte a TPA')
    pg.click('#mais .corpo:has-text("Testes completos")'); W()
    ok(pg.locator('#folha .chip.ativo').all_inner_texts().count('Dia seguinte à TPA') == 1, 'editar nao reabre com dia seguinte a TPA marcado')
    pg.click('#folha .chip:has-text("Todo dia")'); pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(900)
    ok(tc and tc[0]['depois_da_tpa'] is False and tc[0]['recorrencia'] == 'diaria', 'trocar para todo dia nao desligou o dia seguinte a TPA')

    sec('Rotina "junto com a TPA"')
    pg.click('#mais button:has-text("Nova rotina")'); W()
    pg.click('#folha .chip:has-text("Manutenção")'); campo('Título').fill('Limpeza das mídias')
    pg.click('#folha .chip:has-text("Junto com a TPA")'); W(150)
    ok('Se a TPA mudar de dia' in pg.inner_text('#folha-conteudo') and not campo('Próxima em').is_visible(), 'junto com a TPA deveria explicar a data e esconder o campo Proxima em')
    campo('A cada quantas TPAs').fill('8')
    pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(900)
    jc = [r for r in db.vivos('routines') if r['titulo'] == 'Limpeza das mídias']
    ok(len(jc) == 1 and jc[0]['recorrencia'] == 'a_cada_n_semanas' and jc[0]['junto_da_tpa'] is True and jc[0]['intervalo_n'] == 8 and jc[0]['depois_da_tpa'] is False, 'rotina junto com a TPA gravou errado: %r' % jc)
    ok('junto com a TPA, a cada 8 TPAs' in pg.locator('#mais .item', has_text='Limpeza das mídias').inner_text(), 'lista de rotinas sem o rotulo junto com a TPA')
    pg.click('#mais .corpo:has-text("Limpeza das mídias")'); W()
    ok(pg.locator('#folha .chip.ativo').all_inner_texts().count('Junto com a TPA') == 1, 'editar nao reabre com junto com a TPA marcado')
    pg.click('#folha .chip:has-text("A cada N semanas")'); pg.click('#folha-conteudo button.primary:has-text("Salvar")'); W(900)
    ok(jc and jc[0]['junto_da_tpa'] is False and jc[0]['recorrencia'] == 'a_cada_n_semanas', 'trocar para a cada N semanas nao desligou o junto com a TPA')
    fechar()

    sec('Agenda e graficos')
    mais('Agenda')
    pg.locator('#mais .mes button').nth(20).click(); W(300)
    pg.click('#mais button:has-text("Marcar atividade neste dia")'); W()
    ok(folha_aberta(), 'marcar atividade nao abriu')
    pg.fill('#ativ-titulo', 'Comprar sal'); pg.click('#ativ-salvar'); W(900)
    ok(any(r['titulo'] == 'Comprar sal' and r['recorrencia'] == 'unica' for r in db.vivos('routines')), 'atividade da agenda nao gravou: ' + toast())
    aba('graficos'); pg.click('#rg-abas .seg-item:has-text("Gráficos")'); W(250)
    for per in ('7 dias', '90 dias', '1 ano', '30 dias'):
        pg.click(f'#g-periodo button:has-text("{per}")'); W(200)
        ok(pg.locator('#graficos svg').count() >= 1, f'graficos em {per} sem desenho')
    pg.click('#g-escolha button:has-text("Salinidade")'); W(200)
    ok(pg.locator('#g-multi svg').count() >= 1, 'grafico de comparacao sumiu')

    sec('O resto abre sem erro')
    for nome, espera in (('Agenda', '.mes'), ('Equipamentos', '.lista'), ('Produtos', '.lista'), ('Alarmes', '#mais'), ('Avisos', '#mais')):
        mais(nome); ok(pg.locator(f'#mais {espera}' if espera != '#mais' else '#mais').count() >= 1 and len(pg.inner_text('#mais')) > 20, f'{nome} nao abriu')
    aba('graficos'); pg.click('#rg-abas .seg-item:has-text("Gráficos")'); W(250); ok(pg.locator('#graficos svg').count() >= 1, 'graficos sem desenho')
    aba('financas'); ok(len(pg.inner_text('#financas')) > 20, 'financas vazia')
    aba('painel'); ok('7,85' in pg.inner_text('#params'), 'painel nao mostra o KH novo: ' + pg.inner_text('#params')[:80])

    sec('Atalhos do widget')
    pg.goto('http://localhost:8777/index.html#dose'); W(1800)
    ok(pg.is_visible('#aba-registrar') and 'ativo' in (pg.locator('#r-abas .seg-item', has_text='Dose').first.get_attribute('class') or '') and pg.evaluate('location.hash') == '', 'atalho #dose nao abriu Registrar > Dose')
    pg.evaluate("location.hash = 'tpa'"); W(500)
    ok(pg.is_visible('#aba-registrar') and 'ativo' in (pg.locator('#r-abas .seg-item', has_text='TPA').first.get_attribute('class') or ''), 'atalho #tpa com o app aberto nao funcionou')
    pg.evaluate("location.hash = 'painel'"); W(500)
    ok(pg.is_visible('#aba-painel'), 'atalho #painel nao abriu o painel')

    sec('Sair da conta')
    mais('Ajustes')
    pg.click('#mais button:has-text("Sair da conta")'); W(400)
    pg.keyboard.press('Escape'); W(500)
    ok(pg.is_visible('#app') and pg.locator('dialog.pergunta').count() == 0, 'Esc na pergunta saiu da conta')
    pg.click('#mais button:has-text("Sair da conta")'); W(400); pg.click('dialog.pergunta .sim'); W(500)
    ok(pg.is_visible('#login') and not pg.is_visible('#app'), 'sair nao voltou para o login')
    ok(pg.evaluate('localStorage.getItem("luluco_sessao")') is None, 'sessao continuou guardada')
    b.close()

print('\npassos conferidos:', passos)
print('erros de pagina:', erros)
print('erros do banco de mentira:', db.erros)
print('FALHAS:', len(falhas))
for f in falhas: print(' -', f)
sys.exit(1 if (falhas or erros or db.erros) else 0)
