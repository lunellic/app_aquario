/*
 * Kits Aquaforest TestPro de KH, Ca e Mg (mesmos dados do tablet, domain/TestKits.kt), para o
 * Lucas nao depender dos papeis da caixa: leitura da seringa -> valor, passo a passo, cores, a
 * tabela inteira e a regra de quando passa do fim da escala.
 */
'use strict';

const KIT_TOL = 'Repetindo o teste, o resultado pode variar uma linha da tabela para cima ou para baixo.';
const KIT_GOTAS_AMG = [['540 ou mais', 7], ['470 a 530', 6], ['380 a 460', 5], ['300 a 370', 4], ['220 a 290', 3], ['130 a 210', 2], ['120 ou menos', 1]];
const gotasAMg = (ca) => (ca >= 535 ? 7 : ca >= 465 ? 6 : ca >= 375 ? 5 : ca >= 295 ? 4 : ca >= 215 ? 3 : ca >= 125 ? 2 : 1);

const KITS = {
  kh: {
    nome: 'KH · Aquaforest TestPro', amostra: 3, maximo: 14,
    passos: [
      'Com a seringa de 3 mL, coloque 3 mL da água do aquário no frasco. Sem bolhas de ar.',
      'Agite o reagente A-KH e pingue 3 gotas direto na água, sem encostar na parede do frasco. Misture uns 5 s.',
      'Ponha a ponta na seringa de 1 mL, enxágue no B-KH (puxa e solta) e puxe até a base do pistão preto marcar 1,0 mL. Sem bolhas; o ar embaixo do pistão não atrapalha.',
      'Pingue o B-KH gota a gota, misturando a cada gota. A cor passa de verde para cinza e violeta e termina em rosa forte: pare no rosa.',
      'Vire a seringa com a ponta para cima e leia o valor no topo do pistão preto.',
    ],
    cores: [['verde (início)', '#3E9C8C'], ['cinza / violeta', '#7D7A9C'], ['rosa forte (fim)', '#E0457B']],
    tabela: [[1, 0], [0.98, 0.3], [0.96, 0.6], [0.94, 0.8], [0.92, 1.1], [0.9, 1.4], [0.88, 1.7], [0.86, 2], [0.84, 2.2], [0.82, 2.5],
      [0.8, 2.8], [0.78, 3.1], [0.76, 3.4], [0.74, 3.6], [0.72, 3.9], [0.7, 4.2], [0.68, 4.5], [0.66, 4.8], [0.64, 5], [0.62, 5.3],
      [0.6, 5.6], [0.58, 5.9], [0.56, 6.2], [0.54, 6.4], [0.52, 6.7], [0.5, 7], [0.48, 7.3], [0.46, 7.6], [0.44, 7.8], [0.42, 8],
      [0.4, 8.4], [0.38, 8.7], [0.36, 9], [0.34, 9.3], [0.32, 9.5], [0.3, 9.8], [0.28, 10.1], [0.26, 10.4], [0.24, 10.7], [0.22, 10.9],
      [0.2, 11.2], [0.18, 11.5], [0.16, 11.8], [0.14, 12.1], [0.12, 12.3], [0.1, 12.6], [0.08, 12.9], [0.06, 13.2], [0.04, 13.5],
      [0.02, 13.7], [0, 14]],
    acima: 'Se o 1 mL de B-KH acabar e a água não ficar rosa (KH acima de 14 dKH), recarregue a seringa como no passo 3 e continue. O KH é 14 somado ao valor da segunda leitura. Ex.: 14 + 2,0 (seringa em 0,86 mL) = 16,0 dKH.',
  },
  ca: {
    nome: 'Cálcio · Aquaforest TestPro', amostra: 2, maximo: 500,
    passos: [
      'Com a seringa de 3 mL, coloque 2 mL da água do aquário no frasco. Sem bolhas de ar.',
      'Adicione 1 colher medida do reagente A-Ca. Não misture.',
      'Com a seringa de 1 mL, pegue 0,4 mL do B-Ca e adicione. Misture até o pó dissolver (uns 10 s): a água fica rosa.',
      'Ponha a ponta na outra seringa de 1 mL, enxágue no C-Ca (enche e esvazia dentro do frasco) e puxe 1,0 mL. Ar embaixo do êmbolo não atrapalha.',
      'Pingue o C-Ca gota a gota, agitando a cada gota. A cor vai de rosa para roxo e de roxo para azul.',
      'Quando ficar roxo, espere uns 10 s e misture. Se não mudar, mais uma gota. Azul é o fim.',
      'Vire a seringa de cabeça para baixo e leia a escala no topo do êmbolo.',
    ],
    cores: [['rosa (início)', '#E0709E'], ['roxo', '#7B4FA0'], ['azul (fim)', '#3D6FC4']],
    // a tabela da caixa e exatamente 500 x (1 - leitura): de 0,02 em 0,02, e de 0,01 em 0,01 entre 0,24 e 0,08
    tabela: (() => {
      const rs = new Set();
      for (let i = 0; i <= 100; i += 2) rs.add(i);
      for (let i = 9; i <= 23; i++) rs.add(i);
      return [...rs].sort((a, b) => b - a).map((i) => [i / 100, Math.round(500 * (1 - i / 100))]);
    })(),
    acima: 'Se o C-Ca da seringa não bastar e a água não ficar azul (cálcio acima de 500 mg/L), recarregue o C-Ca como no passo 4 e continue. O cálcio é 500 somado ao valor da segunda leitura. Ex.: 500 + 30 (seringa em 0,94 mL) = 530 mg/L.',
  },
  mg: {
    nome: 'Magnésio · Aquaforest TestPro', amostra: 2, maximo: 1500,
    passos: [
      'Com a seringa de 3 mL, coloque 2 mL da água do aquário no frasco. Sem bolhas de ar.',
      'Pingue o A-Mg conforme o cálcio (meça o cálcio antes): veja a tabela de gotas abaixo. Frasco de cabeça para baixo, gotas direto na água, sem misturar. Gota com ar não vale: descarte e refaça.',
      'Adicione 3 gotas do B-Mg e misture uns 5 s.',
      'Adicione 1 colher do C-Mg e misture até dissolver (uns 10 s): a água fica rosa escuro.',
      'Ponha a ponta na seringa de 1 mL, enxágue no D-Mg e puxe até a base do pistão preto marcar 1,0 mL. Sem bolhas.',
      'Pingue o D-Mg gota a gota, misturando a cada gota. A cor vai de rosa escuro para violeta e azul. Pare no azul.',
      'Vire a seringa com a ponta para cima e leia no topo do pistão preto.',
    ],
    cores: [['rosa escuro (início)', '#B8336A'], ['violeta', '#7A4FA8'], ['azul (fim)', '#3F7FD0']],
    tabela: (() => {
      const t = [];
      for (let i = 0; i <= 40; i++) t.push([(100 - 2 * i) / 100, 30 * i]);
      return t.concat([[0.19, 1220], [0.18, 1230], [0.17, 1250], [0.16, 1260], [0.15, 1280], [0.14, 1290], [0.13, 1310], [0.12, 1320],
        [0.11, 1340], [0.1, 1350], [0.09, 1370], [0.08, 1380], [0.07, 1400], [0.06, 1410], [0.04, 1440], [0.02, 1470], [0, 1500]]);
    })(),
    acima: 'Se o D-Mg da seringa não bastar e a água não ficar azul (magnésio acima de 1500 mg/L), recarregue o D-Mg como no passo 5 e continue. O magnésio é 1500 somado ao valor da segunda leitura. Ex.: 1500 + 30 (seringa em 0,98 mL) = 1530 mg/L.',
  },
};

/** Valor da leitura da seringa (interpola entre linhas); `recarregou` soma o maximo da escala. */
function kitValor(kit, r, recarregou) {
  if (!(r >= 0 && r <= 1)) return null;
  const t = [...kit.tabela].sort((a, b) => b[0] - a[0]);
  const exata = t.find((x) => Math.abs(x[0] - r) < 1e-6);
  let v;
  if (exata) v = exata[1];
  else {
    const i = t.findIndex((x) => x[0] < r);
    if (i <= 0) return null;
    const [r1, v1] = t[i - 1]; const [r2, v2] = t[i];
    v = v1 + (v2 - v1) * (r1 - r) / (r1 - r2);
  }
  return v + (recarregou ? kit.maximo : 0);
}

function kitVizinhas(kit, r) {
  const t = [...kit.tabela].sort((a, b) => b[0] - a[0]);
  const i = t.findIndex((x) => x[0] <= r + 1e-6);
  if (i < 0) return null;
  return [t[Math.min(i + 1, t.length - 1)][1], t[Math.max(i - 1, 0)][1]];
}

/**
 * Guia do kit dentro de `caixa`. `calcio` (numero ou null) da as gotas de A-Mg; `aoUsar(valor)`
 * recebe o valor calculado da leitura da seringa.
 */
function guiaKit(caixa, p, calcio, aoUsar) {
  const kit = KITS[p];
  if (!kit) return;
  const un = UNIDADES[p] || '';
  const g = el('div', 'card guia-kit');
  const topo = el('div', 'linha-cheia');
  const t = el('div');
  t.appendChild(el('div', 'titulo', kit.nome));
  t.appendChild(el('div', 'sub', `Amostra de ${kit.amostra} mL · fim: ${kit.cores[kit.cores.length - 1][0].replace(/ \(.*\)/, '')}`));
  topo.appendChild(t);
  const cs = el('div', 'kit-cores');
  kit.cores.forEach(([rot, cor], i) => {
    if (i) cs.appendChild(el('span', 'kit-seta', '›'));
    const b = el('span', `kit-cor${i === kit.cores.length - 1 ? ' fim' : ''}`);
    b.style.background = cor;
    b.title = rot;
    cs.appendChild(b);
  });
  topo.appendChild(cs);
  g.appendChild(topo);
  if (p === 'mg') {
    g.appendChild(el('div', 'kit-destaque', calcio != null
      ? `Cálcio ${formatar('ca', calcio)}: ${gotasAMg(calcio)} gotas de A-Mg`
      : 'Meça o cálcio antes: as gotas de A-Mg dependem dele'));
  }

  const lin = el('div', 'kit-leitura');
  const l = el('label');
  l.appendChild(el('span', null, 'Leitura da seringa (mL)'));
  const inp = document.createElement('input');
  inp.type = 'number';
  inp.inputMode = 'decimal';
  inp.step = '0.01';
  inp.placeholder = '0,40';
  l.appendChild(inp);
  lin.appendChild(l);
  const lr = el('label', 'linha-chave');
  const rec = document.createElement('input');
  rec.type = 'checkbox';
  lr.appendChild(rec);
  lr.appendChild(el('span', null, `Recarreguei a seringa (+${formatar(p, kit.maximo)})`));
  lin.appendChild(lr);
  g.appendChild(lin);
  const res = el('div', 'kit-resultado');
  g.appendChild(res);
  const conta = () => {
    res.innerHTML = '';
    const r = numero(inp.value);
    if (r == null) return;
    const v = kitValor(kit, r, rec.checked);
    if (v == null) { res.appendChild(el('div', 'sub', 'A seringa vai de 1,00 a 0,00 mL.')); return; }
    res.appendChild(el('div', 'resultado-grande', `${formatar(p, v)} ${un}`));
    const viz = kitVizinhas(kit, r);
    if (viz) {
      const s = rec.checked ? kit.maximo : 0;
      res.appendChild(el('div', 'sub', `pode variar entre ${formatar(p, Math.min(...viz) + s)} e ${formatar(p, Math.max(...viz) + s)}`));
    }
    if (aoUsar) {
      const b = el('button', 'primary', 'Usar esse valor');
      b.onclick = () => aoUsar(Math.round(v * 100) / 100);
      res.appendChild(b);
    }
  };
  inp.oninput = conta;
  rec.onchange = conta;

  const det = document.createElement('details');
  det.appendChild(el('summary', null, 'Como fazer o teste (passo a passo, cores e tabela)'));
  const ol = document.createElement('ol');
  ol.className = 'kit-passos';
  kit.passos.forEach((x) => { const li = document.createElement('li'); li.textContent = x; ol.appendChild(li); });
  det.appendChild(ol);
  if (p === 'mg') {
    det.appendChild(el('div', 'eyebrow', 'Gotas de A-Mg pelo cálcio (mg/L)'));
    KIT_GOTAS_AMG.forEach(([f, n]) => det.appendChild(el('div', 'sub', `${f}: ${n} gota${n > 1 ? 's' : ''}`)));
  }
  const cl = el('div', 'kit-cores-lista');
  kit.cores.forEach(([rot, cor]) => {
    const c = el('span', 'kit-cor-rot');
    const b = el('span', 'kit-cor');
    b.style.background = cor;
    c.appendChild(b);
    c.appendChild(document.createTextNode(` ${rot}`));
    cl.appendChild(c);
  });
  det.appendChild(cl);
  det.appendChild(el('div', 'eyebrow', 'Acima da tabela'));
  det.appendChild(el('div', 'sub', kit.acima));
  det.appendChild(el('div', 'sub', KIT_TOL));
  const tb = document.createElement('details');
  tb.appendChild(el('summary', null, 'Tabela da caixa'));
  const grade = el('div', 'kit-tabela');
  [...kit.tabela].sort((a, b) => b[0] - a[0]).forEach(([r, v]) => {
    grade.appendChild(el('span', 'kit-r', r.toFixed(2).replace('.', ',')));
    grade.appendChild(el('span', 'kit-v', formatar(p, v)));
  });
  tb.appendChild(grade);
  det.appendChild(tb);
  g.appendChild(det);
  caixa.appendChild(g);
}

/** Ultimo calcio confiavel, para as gotas de A-Mg. */
function ultimoCalcio() {
  const t = dados.testes.filter((x) => x.parametro === 'ca' && !x.baixa_confianca).sort((a, b) => new Date(b.medido_em) - new Date(a.medido_em))[0];
  return t ? Number(t.valor) : null;
}

/** Medir um parametro direto do card do Painel (como no tablet): valor, guia do kit e salvar. */
function folhaMedir(p) {
  abrirFolha(`Medir ${ROTULOS[p]}`, (c) => {
    const l = el('label');
    l.appendChild(el('span', null, `${ROTULOS[p]}${UNIDADES[p] ? ` (${UNIDADES[p]})` : ''}`));
    const i = document.createElement('input');
    i.type = 'number';
    i.inputMode = 'decimal';
    i.step = p === 'salinidade' ? '0.001' : p === 'kh' ? '0.05' : '1';
    const ult = ultimas(p)[0];
    i.placeholder = ult ? `último: ${formatar(p, Number(ult.valor))}` : '';
    l.appendChild(i);
    c.appendChild(l);
    guiaKit(c, p, ultimoCalcio(), (v) => { i.value = String(v); i.focus(); });
    const lb = el('label', 'linha-chave');
    const baixa = document.createElement('input');
    baixa.type = 'checkbox';
    lb.appendChild(baixa);
    lb.appendChild(el('span', null, 'Leitura duvidosa (não entra nos alertas)'));
    c.appendChild(lb);
    const s = el('button', 'primary', 'Salvar');
    s.onclick = async () => {
      let v = numero(i.value);
      if (v == null) { toast('Qual o valor?', true); return; }
      if (p === 'salinidade') v = salinidade(v);
      ocupado(true);
      try {
        await inserir('water_tests', [{ medido_em: new Date().toISOString(), parametro: p, valor: v, unidade: UNIDADES[p] || '', baixa_confianca: baixa.checked }]);
        await recarregar();
        fecharFolha();
        toast(`${ROTULOS[p]} salvo.`);
      } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
    };
    c.appendChild(s);
    ultimasMedicoes(c, p);
  });
}

/** Ultimas medicoes do parametro; tocar numa abre para corrigir ou apagar (sem ir ao Jornal). */
function ultimasMedicoes(c, p) {
  const l = dados.testes.filter((t) => t.parametro === p).sort((a, b) => new Date(b.medido_em) - new Date(a.medido_em)).slice(0, 8);
  if (!l.length) return;
  c.appendChild(el('div', 'eyebrow', 'Últimas medições · toque para corrigir ou apagar'));
  l.forEach((t) => {
    const d = new Date(t.medido_em);
    const lin = el('button', 'medicao');
    lin.appendChild(el('span', 'medicao-data', `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`));
    lin.appendChild(el('span', `medicao-valor${t.baixa_confianca ? ' duvidosa' : ''}`, `${formatar(p, Number(t.valor))}${t.baixa_confianca ? ' (duvidosa)' : ''}`));
    lin.appendChild(el('span', 'medicao-seta', '›'));
    lin.onclick = () => folhaEditarTeste(t);
    c.appendChild(lin);
  });
}

const paraCampoData = (iso) => {
  const d = new Date(iso);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};

/** Corrigir ou apagar um teste ja salvo: valor, parametro errado, data e "duvidosa". */
function folhaEditarTeste(t) {
  abrirFolha(`Editar ${ROTULOS[t.parametro] || t.parametro}`, (c) => {
    let param = t.parametro;
    const cp = el('div', 'chips');
    c.appendChild(el('div', 'eyebrow', 'Parâmetro'));
    c.appendChild(cp);
    const pinta = () => chips(cp, Object.keys(ROTULOS).map((k) => [k, ROTULOS[k]]), param, (v) => { param = v; pinta(); });
    pinta();
    const l = el('label');
    l.appendChild(el('span', null, 'Valor'));
    const i = document.createElement('input');
    i.type = 'number';
    i.inputMode = 'decimal';
    i.step = 'any';
    i.value = String(Number(t.valor));
    l.appendChild(i);
    c.appendChild(l);
    const ld = el('label');
    ld.appendChild(el('span', null, 'Quando'));
    const dt = document.createElement('input');
    dt.type = 'datetime-local';
    dt.value = paraCampoData(t.medido_em);
    ld.appendChild(dt);
    c.appendChild(ld);
    const lb = el('label', 'linha-chave');
    const baixa = document.createElement('input');
    baixa.type = 'checkbox';
    baixa.checked = !!t.baixa_confianca;
    lb.appendChild(baixa);
    lb.appendChild(el('span', null, 'Leitura duvidosa (não entra nos alertas)'));
    c.appendChild(lb);
    const s = el('button', 'primary', 'Salvar correção');
    s.onclick = async () => {
      let v = numero(i.value);
      if (v == null) { toast('Qual o valor?', true); return; }
      if (param === 'salinidade') v = salinidade(v);
      const quando = dt.value ? new Date(dt.value) : new Date(t.medido_em);
      if (isNaN(quando)) { toast('Data inválida', true); return; }
      ocupado(true);
      try {
        await atualizar('water_tests', t.id, { parametro: param, valor: v, unidade: UNIDADES[param] || '', medido_em: quando.toISOString(), baixa_confianca: baixa.checked });
        await recarregar();
        fecharFolha();
        toast('Teste corrigido.');
      } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
    };
    c.appendChild(s);
    const ap = el('button', null, 'Apagar este teste');
    ap.onclick = async () => {
      if (!confirm(`Apagar ${ROTULOS[t.parametro]} ${formatar(t.parametro, Number(t.valor))}?`)) return;
      ocupado(true);
      try {
        await apagar('water_tests', t.id);
        await recarregar();
        fecharFolha();
        toast('Teste apagado.');
      } catch (e) { toast(`Não apagou: ${e.message}`, true); } finally { ocupado(false); }
    };
    c.appendChild(ap);
  });
}
