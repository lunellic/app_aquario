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

// NYOS Reefer (nitrato e fosfato): kits de comparar cor, pela bula do fabricante. Nao tem seringa
// nem tabela: o valor sai da cartela, que precisa estar a mao. Mesmos textos do tablet (TestKits.kt).
const DICAS_NYOS = [
  'Olhe os dois vidros de cima, com o comparador sobre a cartela, e deslize até as duas cores ficarem iguais.',
  'Leia em luz branca ou do dia, nunca sob a luz azul do aquário, e sempre com a mesma luz: o que importa é comparar uma semana com a outra.',
  'Leia no tempo certo. A cor continua mudando depois, e ler atrasado dá valor errado.',
  'Ficou entre duas cores? A bula manda estimar. O jeito mais usado é ficar com o meio entre os dois valores; se estiver bem mais perto de uma das cores, puxe para ela.',
  'A cartela não dá mais precisão que isso: 7 ou 8 é a mesma leitura. Não vale a pena cravar casa decimal.',
];
KITS.no3 = {
  nome: 'Nitrato · NYOS Reefer', amostra: 5, maximo: 160, porCor: true,
  passos: [
    'Enxágue os dois vidros algumas vezes com água do aquário.',
    'Com a seringa, coloque 5 mL de água do aquário em cada vidro.',
    'Em um dos vidros, pingue 5 gotas do NO3-1. Feche e agite.',
    'No mesmo vidro, coloque 1 colher medida do NO3-2. Feche e agite forte por 1 minuto, na hora.',
    'Espere 5 minutos e tire as tampas.',
    'Ponha os dois vidros no comparador (o de água pura fica sobre a cor da cartela) e deslize sobre a cartela até as cores baterem, olhando de cima. Leia o valor em mg/L.',
  ],
  cores: [['amarelo claro (baixo)', '#F3E08A'], ['laranja', '#F0A24A'], ['vermelho (alto)', '#D9483B']],
  tabela: [],
  acima: 'Mais escuro que a última cor (acima de 160 mg/L): misture metade água do aquário e metade água de osmose, refaça o teste e multiplique o resultado por 2.',
  tol: 'Meta em aquário marinho, pela bula: abaixo de 20 mg/L.',
  dicas: DICAS_NYOS,
};
KITS.po4 = {
  nome: 'Fosfato · NYOS Reefer', amostra: 20, maximo: 1, porCor: true,
  passos: [
    'Enxágue os dois vidros algumas vezes com água do aquário.',
    'Com a seringa, coloque 20 mL de água do aquário em cada vidro.',
    'Em um dos vidros, pingue 10 gotas do PO4-1, uma por segundo, com o frasco bem na vertical. Feche e gire de leve para misturar. Cuidado: o PO4-1 é ácido forte, não deixe encostar na pele.',
    'Abra o mesmo vidro e coloque 1 colher medida do PO4-2. Feche e agite por uns 15 segundos.',
    'Espere 10 minutos e tire as tampas.',
    'Ponha os dois vidros no comparador e deslize sobre a cartela até as cores baterem, olhando de cima. Leia o valor em mg/L.',
  ],
  cores: [['quase incolor (baixo)', '#E4EEF6'], ['azul claro', '#9CC3E6'], ['azul (alto)', '#3F7FD0']],
  tabela: [],
  acima: 'Mais escuro que a última cor (acima de 1 mg/L): misture metade água do aquário e metade água de osmose, refaça o teste e multiplique o resultado por 2.',
  tol: 'Meta em aquário marinho, pela bula: abaixo de 0,1 mg/L. Entre 0 e 0,1 as cores são muito parecidas: ali a leitura é aproximada mesmo.',
  dicas: DICAS_NYOS,
};

/**
 * Kit de comparar cor: quando a cor cai entre duas da cartela, ele informa os dois valores e para
 * que lado puxa, e o app faz a conta. O resultado vai sozinho para o campo do teste.
 */
function entreCoresKit(g, kit, p, un, aoUsar) {
  g.appendChild(el('div', 'titulo', 'Ficou entre duas cores da cartela?'));
  const lin = el('div', 'kit-entre');
  const mk = (rot, id) => {
    const l = el('label');
    l.appendChild(el('span', null, `${rot} (${un})`));
    const i = document.createElement('input');
    i.type = 'text';
    i.inputMode = 'decimal';
    i.className = id;
    l.appendChild(i);
    lin.appendChild(l);
    return i;
  };
  const baixo = mk('Cor de baixo', 'cor-baixo');
  const cima = mk('Cor de cima', 'cor-cima');
  g.appendChild(lin);
  let pos = '0.5';
  const cp = el('div', 'chips');
  g.appendChild(cp);
  const res = el('div', 'kit-resultado');
  g.appendChild(res);
  const conta = () => {
    chips(cp, [['0.25', 'Mais perto da de baixo'], ['0.5', 'No meio'], ['0.75', 'Mais perto da de cima']], pos, (v) => { pos = v; conta(); });
    res.innerHTML = '';
    const a = numero(baixo.value);
    const b = numero(cima.value);
    if (a == null || b == null) { res.appendChild(el('div', 'sub', 'Se a cor bateu certinho com uma da cartela, é só digitar o valor no campo.')); return; }
    if (!(b > a && a >= 0)) { res.appendChild(el('div', 'sub', 'A cor de cima tem que ser maior que a de baixo.')); return; }
    const casas = p === 'po4' ? 1000 : 100;
    const v = Math.round((a + (b - a) * Number(pos)) * casas) / casas;
    res.appendChild(el('div', 'resultado-grande', `${String(v).replace('.', ',')} ${un}`));
    if (aoUsar) { aoUsar(v); res.appendChild(el('div', 'sub kit-ok', 'Já está no campo: é só salvar.')); }
  };
  baixo.oninput = conta;
  cima.oninput = conta;
  conta();
}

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
  t.appendChild(el('div', 'sub', kit.porCor ? `Amostra de ${kit.amostra} mL em cada vidro · leitura pela cartela` : `Amostra de ${kit.amostra} mL · fim: ${kit.cores[kit.cores.length - 1][0].replace(/ \(.*\)/, '')}`));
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

  if (kit.porCor) entreCoresKit(g, kit, p, un, aoUsar);
  else {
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
    // A leitura ja vale: o valor vai sozinho para o campo e o Salvar grava. Antes era preciso
    // tocar em "Usar esse valor", e quem digitava a leitura e salvava nao gravava nada.
    if (aoUsar) { aoUsar(Math.round(v * 100) / 100); res.appendChild(el('div', 'sub kit-ok', 'Já está no campo: é só salvar.')); }
  };
  inp.oninput = conta;
  rec.onchange = conta;
  }

  const det = document.createElement('details');
  det.appendChild(el('summary', null, kit.porCor ? 'Como fazer o teste (passo a passo e dicas de leitura)' : 'Como fazer o teste (passo a passo, cores e tabela)'));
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
  if (kit.dicas) {
    det.appendChild(el('div', 'eyebrow', 'Como ler a cor'));
    kit.dicas.forEach((x) => det.appendChild(el('div', 'sub', `· ${x}`)));
  }
  det.appendChild(el('div', 'eyebrow', kit.porCor ? 'Acima da cartela' : 'Acima da tabela'));
  det.appendChild(el('div', 'sub', kit.acima));
  det.appendChild(el('div', 'sub', kit.tol || KIT_TOL));
  const tb = document.createElement('details');
  if (kit.porCor) tb.style.display = 'none';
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
    const ult = ultimas(p)[0];
    const i = campo(c, `${ROTULOS[p]}${UNIDADES[p] ? ` (${UNIDADES[p]})` : ''}`, '', 'numero', ult ? `último: ${formatar(p, Number(ult.valor))}` : '');
    // roleta no lugar de digitar (o campo continua por baixo: e ele que o salvar le)
    const l = i.closest('label');
    l.classList.add('com-roleta');
    const r = roletaDoParametro(p, i, ult ? Number(ult.valor) : null);
    l.appendChild(r.el);
    guiaKit(c, p, ultimoCalcio(), (v) => { r.ir(v); i.value = String(v).replace('.', ','); });
    const quando = campoQuando(c, null);
    const obs = campo(c, 'Observação (opcional)', '', 'text');
    const baixa = caixaDuvidosa(c, false);
    const s = el('button', 'primary', 'Salvar');
    s.onclick = async () => {
      let v = numero(i.value);
      if (v == null || v < 0) { toast('Gire a roleta até o valor medido.', true); return; }
      if (p === 'salinidade') v = salinidade(v);
      const em = quando.valor();
      if (!em) { toast('Data inválida.', true); return; }
      let fechou = 0;
      const ok = await gravar(async () => { await inserir('water_tests', [{ medido_em: em, parametro: p, valor: v, unidade: UNIDADES[p] || '', kit: KIT_DE[p] || null, baixa_confianca: baixa.checked, observacao: texto(obs) }]); await recarregar(); fechou = await fecharTestesFeitos(); }, `${ROTULOS[p]} salvo.`);
      if (ok && fechou) toast(`${ROTULOS[p]} salvo. Kit de testes de hoje marcado como feito.`);
      if (ok) { fecharFolha(); iaAposTeste(); }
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
