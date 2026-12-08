/*
 * Calculadoras que so existiam no tablet (ui/Calculadoras.kt): referencia do sal, correcao de KH,
 * Ca e Mg por produto, e quanto o All-For-Reef sobe. A de mistura de sal mora em aquario.js.
 * Os valores digitados ficam em `calcEstado`, porque a tela e redesenhada toda vez que o app
 * recarrega (ao voltar do bolso) e nao pode apagar o que estava sendo calculado.
 */
'use strict';

/** Rotulos dos fabricantes: [quantidade] [unidade] em [litros] L sobe [sobe]; maxDia e o teto por dia. */
const BUFFERS = [
  ['Seachem', 'Reef Carbonate', 'kh', 5, 'ml', 80, 0.7, 2.8],
  ['Seachem', 'Reef Builder', 'kh', 3, 'g', 150, 0.7, 2.8],
  ['Seachem', 'Marine Buffer', 'kh', 5, 'g', 80, 2.8, null, 'Também leva o pH a 8,3. Não passe de pH 8,3.'],
  ['Red Sea', 'Foundation B (líquido)', 'kh', 1, 'ml', 100, 0.1, 1.4],
  ['Red Sea', 'Foundation B (pó)', 'kh', 1, 'g', 100, 0.33, 1.4],
  ['ReeFlowers', 'kH Blend', 'kh', 10, 'ml', 100, 1, 1],
  ['ReeFlowers', 'Pure kH (A)', 'kh', 2.5, 'g', 100, 1, 1],
  ['Aquaforest', 'KH Plus', 'kh', 10, 'ml', 100, 0.5, 0.5],
  ['Aquaforest', 'KH Buffer', 'kh', 10, 'g', 100, 3.3, 0.5],
  ['Seachem', 'Reef Complete', 'ca', 5, 'ml', 80, 10, 25],
  ['Seachem', 'Reef Advantage Calcium', 'ca', 5, 'g', 150, 12, 24],
  ['Red Sea', 'Foundation A (líquido)', 'ca', 1, 'ml', 100, 2, 20],
  ['Red Sea', 'Foundation A (pó)', 'ca', 1, 'g', 100, 1.82, 20],
  ['ReeFlowers', 'Pure Calcium (B)', 'ca', 1, 'g', 100, 3, 30],
  ['Aquaforest', 'Calcium', 'ca', 10, 'g', 100, 35.5, 20],
  ['Seachem', 'Reef Advantage Magnesium', 'mg', 5, 'g', 80, 5, 25, 'Dissolva em pelo menos 250 mL de água doce.'],
  ['Red Sea', 'Foundation C (líquido)', 'mg', 1, 'ml', 100, 1, 10],
  ['Red Sea', 'Foundation C (pó)', 'mg', 1, 'g', 100, 1.67, 10],
  ['ReeFlowers', 'Pure Magnesium (C), solução 400 g/L', 'mg', 10, 'ml', 100, 8.5, 17],
  ['Aquaforest', 'Magnesium', 'mg', 10, 'g', 100, 12, 50],
].map(([marca, nome, param, quantidade, unidade, litros, sobe, maxDia, nota]) => ({ id: `${marca} ${nome}`, marca, nome, param, quantidade, unidade, litros, sobe, maxDia, nota }));

// Referencia do sal a 1,025. Vale o que esta no cadastro do aquario (editavel aqui e no tablet);
// estes numeros sao so a reserva para quando o cadastro ainda nao tem.
const SAL_REF_PADRAO = { kh: 7.6, ca: 365, mg: 1260 };
function salRef() {
  const t = dados.tanque || {};
  const v = (k) => (t[`sal_ref_${k}`] != null ? Number(t[`sal_ref_${k}`]) : SAL_REF_PADRAO[k]);
  return [['kh', v('kh')], ['ca', v('ca')], ['mg', v('mg')]];
}

/** Editar a referencia do sal: o teste da agua nova, que nao entra como teste do aquario. */
function folhaSalRef() {
  const t = dados.tanque;
  if (!t) { toast('Aquário ainda sem cadastro. Abra o app do tablet uma vez.', true); return; }
  abrirFolha('Referência do sal', (c) => {
    c.appendChild(el('div', 'sub', 'Resultado do teste da água nova, com o sal batido a 1,025. Não entra como teste do aquário.'));
    const ref = salRef();
    const kh = campo(c, 'KH (dKH)', formatar('kh', ref[0][1]), 'numero');
    const ca = campo(c, 'Cálcio (ppm)', formatar('ca', ref[1][1]), 'numero');
    const mg = campo(c, 'Magnésio (ppm)', formatar('mg', ref[2][1]), 'numero');
    const dia = campo(c, 'Testado em', hojeIso(), 'date');
    const sal = campo(c, 'Sal', t.sal_atual, 'text', 'marca do sal');
    const s = el('button', 'primary', 'Salvar referência');
    s.onclick = () => {
      const v = [kh, ca, mg].map((i) => numero(i.value));
      if (v.some((x) => x == null || x <= 0)) { toast('Preencha KH, cálcio e magnésio.', true); return; }
      salvarLinha('tank_config', t, { sal_ref_kh: v[0], sal_ref_ca: v[1], sal_ref_mg: v[2], sal_ref_em: dia.value || null, sal_atual: texto(sal) }, 'Referência do sal atualizada.');
    };
    c.appendChild(s);
  });
}
// Tropic Marin All-For-Reef, rotulo: 500 mL = 2.800 dKH, 20.000 mg de Ca e 950 mg de Mg
const AFR = { khPorMlL: 5.6, caMgPorMl: 40, mgMgPorMl: 1.9 };

const calcEstado = { corrParam: 'mg', corrProd: {}, corrAtual: {}, corrAlvo: { kh: '8', ca: '430', mg: '1350' }, corrLitros: null, afrMl: '1,5', afrDias: '1', afrLitros: null };
const cNum = (v, casas) => String(Math.round(v * 10 ** casas) / 10 ** casas).replace('.', ',');
const cQtd = (x) => (x >= 10 ? String(Math.round(x)) : cNum(x, 1));

function calcResultado(alvo, grande, linhas) {
  alvo.innerHTML = '';
  if (!grande) return;
  alvo.appendChild(el('div', 'resultado-grande', grande));
  (linhas || []).filter(Boolean).forEach((t) => alvo.appendChild(el('div', 'sub', t)));
}

function desenharCalcExtras(caixa) {
  // ---- referencia do sal
  caixa.appendChild(el('h3', null, 'Referência do sal'));
  const ref = el('div', 'card');
  const tq = dados.tanque || {};
  ref.appendChild(el('div', 'titulo', tq.sal_atual || 'Sal em uso'));
  ref.appendChild(el('div', 'sub', `Amostra da água nova testada${tq.sal_ref_em ? ` em ${qDiaTexto(qDia(tq.sal_ref_em, 0))}` : ''}, a 1,025. É o que a TPA leva para o aquário.`));
  [1.025, 1.026].forEach((d) => {
    const f = (d - 1) / 0.025;
    ref.appendChild(el('div', 'linha-ref', `${d.toFixed(3).replace('.', ',')}:  ${salRef().map(([p, v]) => `${ROTULOS[p]} ${formatar(p, v * f)}`).join(' · ')}`));
  });
  ref.appendChild(el('div', 'sub', 'Se o aquário está acima disso, a TPA puxa para baixo; abaixo, puxa para cima.'));
  const ed = el('button', null, 'Editar referência do sal');
  ed.id = 'editar-sal-ref';
  ed.onclick = folhaSalRef;
  ref.appendChild(ed);
  caixa.appendChild(ref);

  // ---- correcao de KH, Ca e Mg
  caixa.appendChild(el('h3', null, 'Correção de KH, Ca e Mg'));
  const cor = el('div', 'card');
  caixa.appendChild(cor);
  const pintaCorrecao = () => {
    cor.innerHTML = '';
    const p = calcEstado.corrParam;
    const un = UNIDADES[p];
    const cp = el('div', 'chips');
    chips(cp, [['mg', 'Magnésio'], ['ca', 'Cálcio'], ['kh', 'KH']], p, (v) => { calcEstado.corrParam = v; pintaCorrecao(); });
    cor.appendChild(cp);
    const opcoes = BUFFERS.filter((b) => b.param === p);
    const prod = opcoes.find((b) => b.id === calcEstado.corrProd[p]) || opcoes.find((b) => b.marca === 'Aquaforest') || opcoes[0];
    const l = el('label', 'campo');
    l.appendChild(el('span', 'campo-rot', 'Produto'));
    const sel = document.createElement('select');
    opcoes.forEach((b) => { const o = document.createElement('option'); o.value = b.id; o.textContent = `${b.marca} · ${b.nome}`; sel.appendChild(o); });
    sel.value = prod.id;
    sel.onchange = () => { calcEstado.corrProd[p] = sel.value; pintaCorrecao(); };
    l.appendChild(sel);
    cor.appendChild(l);
    cor.appendChild(el('div', 'sub', `Rótulo: ${cNum(prod.quantidade, 2)} ${prod.unidade} em ${cNum(prod.litros, 0)} L sobe ${formatar(p, prod.sobe)} ${un}${prod.maxDia ? ` · máximo ${formatar(p, prod.maxDia)} ${un} por dia` : ''}`));
    if (prod.nota) cor.appendChild(el('div', 'sub', prod.nota));
    const u = ultimas(p)[0];
    if (calcEstado.corrAtual[p] == null) calcEstado.corrAtual[p] = u ? formatar(p, Number(u.valor)) : '';
    if (calcEstado.corrLitros == null) calcEstado.corrLitros = String(volume()).replace('.', ',');
    const atual = campo(cor, `Valor atual (${un})`, calcEstado.corrAtual[p], 'numero');
    const alvo = campo(cor, `Alvo (${un})`, calcEstado.corrAlvo[p], 'numero');
    const litros = campo(cor, 'Litragem real (L)', calcEstado.corrLitros, 'numero');
    cor.appendChild(el('div', 'sub', 'Use a litragem real: desconte rochas, areia e equipamentos.'));
    const r = el('div', 'resultado');
    cor.appendChild(r);
    const conta = () => {
      calcEstado.corrAtual[p] = atual.value;
      calcEstado.corrAlvo[p] = alvo.value;
      calcEstado.corrLitros = litros.value;
      const a = numero(atual.value);
      const t = numero(alvo.value);
      const v = numero(litros.value);
      if (a == null || t == null || !v || v <= 0) { calcResultado(r, null); return; }
      const delta = t - a;
      if (delta <= 0) { calcResultado(r, 'Já está no alvo ou acima', ['Não precisa corrigir. Para baixar, só com TPA ou esperando o consumo.']); return; }
      const total = (delta / prod.sobe) * prod.quantidade * (v / prod.litros);
      const dias = prod.maxDia ? Math.max(1, Math.ceil(delta / prod.maxDia - 1e-9)) : 1;
      calcResultado(r, `${cQtd(total)} ${prod.unidade} no total`, [
        `Para subir ${formatar(p, delta)} ${un} em ${cNum(v, 1)} L.`,
        dias > 1 ? `Divida em ${dias} dias: ${cQtd(total / dias)} ${prod.unidade} por dia (sobe cerca de ${formatar(p, delta / dias)} ${un} por dia).` : null,
        'Ordem: magnésio primeiro, depois cálcio e por último KH. Nunca misture no mesmo copo e espere 15 a 30 min entre um e outro, num ponto de boa circulação.',
      ]);
    };
    [atual, alvo, litros].forEach((i) => { i.oninput = conta; });
    conta();
  };
  pintaCorrecao();

  // ---- All-For-Reef
  caixa.appendChild(el('h3', null, 'All-For-Reef: quanto sobe'));
  const afr = el('div', 'card');
  if (calcEstado.afrLitros == null) calcEstado.afrLitros = String(volume()).replace('.', ',');
  const ml = campo(afr, 'Dose por dia (mL)', calcEstado.afrMl, 'numero');
  const dias = campo(afr, 'Dias', calcEstado.afrDias, 'numero');
  const lit = campo(afr, 'Litragem real (L)', calcEstado.afrLitros, 'numero');
  const ra = el('div', 'resultado');
  afr.appendChild(ra);
  afr.appendChild(el('div', 'sub', 'Fonte: rótulo da Tropic Marin (500 mL = 2.800 dKH, 20.000 mg Ca, 950 mg Mg). Máximo do fabricante: 25 mL por 100 L por dia.'));
  const contaAfr = () => {
    calcEstado.afrMl = ml.value;
    calcEstado.afrDias = dias.value;
    calcEstado.afrLitros = lit.value;
    const m = numero(ml.value);
    const d = numero(dias.value);
    const v = numero(lit.value);
    if (m == null || d == null || !v || v <= 0 || m < 0 || d <= 0) { calcResultado(ra, null); return; }
    const total = m * d;
    calcResultado(ra, `KH +${cNum((total * AFR.khPorMlL) / v, 2)} dKH`, [
      `Ca +${cNum((total * AFR.caMgPorMl) / v, 1)} ppm · Mg +${cNum((total * AFR.mgMgPorMl) / v, 2)} ppm · ${cNum(total, 2)} mL em ${cNum(v, 1)} L`,
      'Sem contar o consumo dos corais: é o máximo que a dose consegue subir. Se o KH subiu mais que isso, a causa é outra.',
      `Para subir 0,1 dKH em ${cNum(v, 1)} L: ${cNum((0.1 * v) / AFR.khPorMlL, 1)} mL.`,
    ]);
  };
  [ml, dias, lit].forEach((i) => { i.oninput = contaAfr; });
  contaAfr();
  caixa.appendChild(afr);
  desenharDip(caixa);
}

/** Banhos de coral pelos rotulos. Mesma tabela do tablet (domain/Dips.kt). */
const DIPS = [
  { id: 'reefdip', nome: 'Seachem Reef Dip', mlBase: 5, litrosBase: 4, fatorAlto: 2, tempo: '15 a 30 min', base: 'iodo', gotasPorMl: 20 },
  { id: 'revive', nome: 'Two Little Fishies ReVive', mlBase: 40, litrosBase: 3.8, fatorAlto: null, tempo: 'alguns minutos, menos de 15 (descartar a mistura depois de 1 h)', base: 'extratos de plantas', gotasPorMl: null },
];
const mlDoDip = (d, aguaMl, fator) => d.mlBase * (aguaMl / 1000) / d.litrosBase * fator;
const dipEstado = { agua: '450', forca: { reefdip: '1', revive: '0' } };

function desenharDip(caixa) {
  caixa.appendChild(el('h3', null, 'Dip de corais'));
  const card = el('div', 'card');
  card.id = 'calc-dip';
  caixa.appendChild(card);
  const pinta = () => {
    card.innerHTML = '';
    const agua = campo(card, 'Água do pote (mL)', dipEstado.agua, 'numero');
    agua.id = 'dip-agua';
    const corpo = el('div');
    card.appendChild(corpo);
    const conta = () => {
      dipEstado.agua = agua.value;
      corpo.innerHTML = '';
      const a = numero(agua.value);
      DIPS.forEach((d) => {
        corpo.appendChild(el('div', 'titulo', d.nome));
        const op = [['0', 'Não usar'], ['0.5', 'Metade'], ['1', 'Dose normal']].concat(d.fatorAlto ? [[String(d.fatorAlto), 'Dose alta (caso severo)']] : []);
        const c = el('div', 'chips');
        c.dataset.dip = d.id;
        chips(c, op, dipEstado.forca[d.id], (v) => { dipEstado.forca[d.id] = v; conta(); });
        corpo.appendChild(c);
        const f = Number(dipEstado.forca[d.id]) || 0;
        if (a && a > 0 && f > 0) {
          const ml = mlDoDip(d, a, f);
          const r = el('div', 'resultado');
          r.dataset.dip = d.id;
          r.appendChild(el('div', 'resultado-grande', `${cNum(ml, 2)} mL${d.gotasPorMl ? ` · cerca de ${Math.round(ml * d.gotasPorMl)} gotas` : ''}`));
          r.appendChild(el('div', 'sub', `Tempo do rótulo: ${d.tempo}. Base: ${d.base}.`));
          corpo.appendChild(r);
        }
        corpo.appendChild(el('div', 'sub', `Rótulo: ${cNum(d.mlBase, 1)} mL para ${cNum(d.litrosBase, 1)} L de água do aquário${d.fatorAlto ? `, até ${cNum(d.mlBase * d.fatorAlto, 1)} mL em caso severo` : ''}.`));
      });
      if (Number(dipEstado.forca.reefdip) > 0 && Number(dipEstado.forca.revive) > 0) {
        corpo.appendChild(el('div', 'sub aviso-txt', 'Os dois juntos: nenhum fabricante prevê a mistura. Faça curto (5 a 10 min), mexendo a água, e tire antes se o coral recolher muito ou soltar muco. Mais seguro: um depois do outro, em potes separados.'));
      }
      corpo.appendChild(el('div', 'sub', 'Use água do próprio aquário, num pote separado. No fim, enxágue o coral em água limpa do aquário e jogue a mistura fora: nunca no aquário.'));
    };
    agua.oninput = conta;
    conta();
  };
  pinta();
}
