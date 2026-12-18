/*
 * Aba "Mais": o menu de blocos e o relatorio.
 *
 * O relatorio do celular e feito para colar no WhatsApp: negrito com asteriscos, linhas curtas e
 * nada de tabela. Tem tres tamanhos (resumido, medio e completo) e o foco e nos parametros, que e
 * o que o Lucas costuma mandar. Estatistica e variacao ignoram leitura marcada como duvidosa.
 */
'use strict';

let avisosTexto = '...';
const M_CORES = {
  agenda: AREA.painel, aquario: AREA.animal, jornal: AREA.jornal, relatorio: AREA.relatorio, equipamentos: AREA.equip, produtos: AREA.dose,
  sal: AREA.calc, avisos: AREA.ajustes, relogios: AREA.tpa, rotinas: AREA.painel, saude: AREA.saude, ajustes: AREA.ajustes, ia: '#B2A3FF',
};
/** Rotinas ligadas de verdade: a de uma vez so ja feita ou pulada nao conta (estava dando 20 com 9 na tela). */
const rotinasLigadas = () => { const f = dados.unicasFeitas || {}; return dados.rotinas.filter((r) => !f[r.id]).length; };
const M_ITENS = [
  ['jornal', 'Jornal', 'nota', () => 'ver, corrigir e apagar registros'],
  ['aquario', 'Aquário', 'animal', () => { const n = dados.habitantes.filter((h) => h.status === 'ativo').reduce((a, h) => a + (h.quantidade || 0), 0); return `${n} habitante${n === 1 ? '' : 's'}`; }],
  ['saude', 'Saúde e quarentena', 'saude', () => { const n = dados.casos.filter((c) => !c.fechado_em).length; return n ? `${n} caso${n === 1 ? '' : 's'} em aberto` : 'nenhum caso aberto'; }],
  ['rotinas', 'Rotinas', 'rotinas', () => `${rotinasLigadas()} ligadas · lista e calendário`],
  ['produtos', 'Produtos', 'dose', () => `${dados.produtos.length} na lista`],
  ['equipamentos', 'Equipamentos', 'manutencao', () => `${dados.equipamentos.filter((e) => e.ativo).length} em uso`],
  ['sal', 'Calculadoras', 'tpa', () => 'sal, correção e All-For-Reef'],
  ['relogios', 'Alarmes e timers', 'timer', () => 'tocam no tablet'],
  ['ia', 'Assistente', 'ia', () => 'pergunte sobre o aquário'],
  ['ajustes', 'Ajustes', 'ajustes', () => 'faixas, avisos, volume e exportar'],
];
// titulos das telas que nao estao no menu (atalhos antigos continuam abrindo)
const M_TITULOS_EXTRA = { agenda: 'Rotinas', avisos: 'Avisos no iPhone' };

const R_NIVEIS = [['ultimo', 'Último registro'], ['resumido', 'Resumido'], ['medio', 'Médio'], ['completo', 'Completo']];
const R_ULTIMO = [['params', 'Último teste'], ['feito', 'Última TPA'], ['produtos', 'Últimas doses']];
const R_PERIODOS = [['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['desde', 'Desde...']];
const R_GRUPOS = [['LPS', 'LPS'], ['SPS', 'SPS'], ['mole', 'Soft'], ['zoa', 'Zoanthus e palythoas'], ['peixe', 'Peixes'], ['invertebrado', 'Invertebrados'], ['outros', 'Outros']];
const R_SECOES = [['params', 'Parâmetros'], ['feito', 'O que foi feito'], ['produtos', 'Produtos em uso'], ['rotinas', 'Rotinas'], ['habitantes', 'Habitantes'], ['notas', 'Notas e saúde']];
const R_PADRAO = { ultimo: ['params', 'feito', 'produtos'], resumido: ['params'], medio: ['params', 'feito', 'produtos'], completo: R_SECOES.map((x) => x[0]) };

let mAba = null; // null = o menu
let rNivel = 'ultimo';
let rPeriodo = '7';
let rSecoes = R_PADRAO.ultimo.slice();
let rDesde = null;            // 'AAAA-MM-DD' do periodo "Desde..."
let rProdutos = 'uso';        // 'uso' = so os que estao em rotina ligada; 'todos' = todos os cadastrados
let rUsoNoPeriodo = false;    // lista quanto de cada produto foi usado no periodo
let rGrupos = ['LPS', 'SPS', 'mole', 'peixe', 'invertebrado', 'outros']; // Soft ja inclui zoas e palys
let rTexto = '';              // o ultimo relatorio montado (o que Copiar e Enviar usam)
let rExtra = null;            // dados buscados para um "Desde" mais antigo do que o app carrega

function desenharMais() {
  const topo = $('#m-abas');
  const caixa = $('#mais');
  if (mAba === 'relogios' && caixa.dataset.aba === 'relogios') { desenharRelogios(caixa); return; }
  caixa.dataset.aba = mAba || '';
  topo.innerHTML = '';
  caixa.innerHTML = '';
  if (!mAba) {
    if (typeof avisosResumo === 'function') avisosResumo().then((t) => { if (t !== avisosTexto) { avisosTexto = t; if (!mAba) desenharMais(); } });
    const g = el('div', 'menu-mais');
    M_ITENS.forEach(([id, nome, ic, resumo]) => {
      const b = el('button', 'bloco-mais');
      b.appendChild(selo(ic, M_CORES[id], 36));
      b.appendChild(el('div', 'bloco-nome', nome));
      b.appendChild(el('div', 'bloco-sub', resumo()));
      b.onclick = () => { mAba = id; desenharMais(); window.scrollTo(0, 0); };
      g.appendChild(b);
    });
    caixa.appendChild(g);
    return;
  }
  // sem "voltar": o menu agora e a gaveta, que abre pelo botao do topo de qualquer tela
  topo.appendChild(el('h2', 'titulo-mais', (M_ITENS.find((i) => i[0] === mAba) || [, M_TITULOS_EXTRA[mAba] || ''])[1]));
  if (mAba === 'agenda') { rotVista = 'calendario'; mAba = 'rotinas'; desenharRotinas(caixa); }
  else if (mAba === 'ia') desenharAssistente(caixa);
  else if (mAba === 'jornal') oJornal(caixa);
  else if (mAba === 'aquario') desenharAquario(caixa);
  else if (mAba === 'equipamentos') desenharEquipamentos(caixa);
  else if (mAba === 'produtos') desenharProdutos(caixa);
  else if (mAba === 'sal') desenharSal(caixa);
  else if (mAba === 'avisos') desenharAvisos(caixa);
  else if (mAba === 'relogios') desenharRelogios(caixa);
  else if (mAba === 'saude') desenharSaude(caixa);
  else if (mAba === 'ajustes') desenharAjustes(caixa);
  else if (mAba === 'rotinas') desenharRotinas(caixa);
  else { mAba = null; desenharMais(); }
}


// ---------------------------------------------------------------- relatorio

let rgAba = 'relatorio';

/** Aba "Relatorios" do rodape: o relatorio para o WhatsApp e os graficos, lado a lado num seletor. */
function desenharRelTab() {
  segmentado($('#rg-abas'), [['relatorio', 'Relatório'], ['graficos', 'Gráficos']], rgAba, (v) => { rgAba = v; desenharRelTab(); });
  const rel = $('#rel-caixa');
  $('#g-caixa').classList.toggle('hidden', rgAba !== 'graficos');
  rel.classList.toggle('hidden', rgAba !== 'relatorio');
  if (rgAba === 'relatorio') { rel.innerHTML = ''; oRelatorio(rel); }
}

function oRelatorio(caixa) {
  caixa.appendChild(el('h3', null, 'Tamanho'));
  const nivel = el('div', 'chips');
  segmentado(nivel, R_NIVEIS, rNivel, (v) => { rNivel = v; rSecoes = R_PADRAO[v].slice(); desenharRelTab(); });
  caixa.appendChild(nivel);
  if (rNivel === 'ultimo') { oUltimoRegistro(caixa); return; }
  caixa.appendChild(el('div', 'sub', rNivel === 'resumido' ? 'Como o aquário está agora, em poucas linhas.'
    : rNivel === 'medio' ? 'O que mudou no período e o que foi feito.' : 'Tudo do período, dia por dia.'));

  caixa.appendChild(el('h3', null, 'Período'));
  const periodo = el('div', 'chips');
  segmentado(periodo, R_PERIODOS, rPeriodo, (v) => {
    rPeriodo = v;
    if (v === 'desde' && !rDesde) rDesde = isoDiaLocal(new Date(Date.now() - 30 * DIA_MS));
    desenharRelTab();
    if (v === 'desde') rBuscarDesde();
  });
  caixa.appendChild(periodo);
  if (rPeriodo === 'desde') {
    const l = el('label', 'campo');
    l.appendChild(el('span', 'campo-rot', 'Desde o dia'));
    const d = document.createElement('input');
    d.type = 'date';
    d.id = 'rel-desde';
    d.value = rDesde;
    d.max = isoDiaLocal(new Date());
    d.onchange = () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.value) || d.value > d.max) { d.value = rDesde; return; }
      rDesde = d.value;
      desenharRelTab();
      rBuscarDesde();
    };
    l.appendChild(d);
    caixa.appendChild(l);
  }

  caixa.appendChild(el('h3', null, 'O que entra'));
  const secoes = el('div', 'chips');
  R_SECOES.forEach(([id, rotulo]) => {
    const b = el('button', `chip${rSecoes.includes(id) ? ' ativo' : ''}`, rotulo);
    b.onclick = () => {
      rSecoes = rSecoes.includes(id) ? rSecoes.filter((x) => x !== id) : [...rSecoes, id];
      desenharRelTab();
    };
    secoes.appendChild(b);
  });
  caixa.appendChild(secoes);

  if (rSecoes.includes('produtos')) {
    caixa.appendChild(el('h3', null, 'Produtos: quais mostrar'));
    const qp = el('div', 'chips');
    segmentado(qp, [['uso', 'Só os em uso agora'], ['todos', 'Todos os cadastrados']], rProdutos, (v) => { rProdutos = v; desenharRelTab(); });
    caixa.appendChild(qp);
    const cu = el('div', 'chips');
    const bu = el('button', `chip${rUsoNoPeriodo ? ' ativo' : ''}`, 'Mostrar quanto usei no período');
    bu.id = 'rel-uso';
    bu.onclick = () => { rUsoNoPeriodo = !rUsoNoPeriodo; desenharRelTab(); };
    cu.appendChild(bu);
    caixa.appendChild(cu);
  }
  if (rSecoes.includes('habitantes')) {
    caixa.appendChild(el('h3', null, 'Habitantes: quais grupos'));
    const cg = el('div', 'chips');
    R_GRUPOS.forEach(([id, rotulo]) => {
      const b = el('button', `chip${rGrupos.includes(id) ? ' ativo' : ''}`, rotulo);
      b.onclick = () => { rGrupos = rGrupos.includes(id) ? rGrupos.filter((x) => x !== id) : [...rGrupos, id]; desenharRelTab(); };
      cg.appendChild(b);
    });
    caixa.appendChild(cg);
    caixa.appendChild(el('div', 'sub', 'Soft inclui zoanthus e palythoas. Marcando os dois, eles saem numa lista própria.'));
  }

  const desde = rPeriodo === 'desde' ? rDesde : null;
  const diasPer = desde ? Math.max(1, Math.ceil((Date.now() - qDia(desde, 0).getTime()) / DIA_MS)) : Number(rPeriodo);
  const texto = montarRelatorio(rNivel, diasPer, rSecoes, { desde, produtos: rProdutos, uso: rUsoNoPeriodo, grupos: rGrupos });
  rTexto = texto;
  rSaida(caixa, texto);
}

/** Botoes de copiar e enviar, e a previa no formato do WhatsApp. */
function rSaida(caixa, texto) {
  const bot = el('div', 'linha-botoes');
  const copiar = el('button', 'primary', 'Copiar');
  copiar.id = 'rel-copiar';
  copiar.onclick = async () => {
    if (await copiarTexto(texto)) toast('Copiado. É só colar no WhatsApp.');
    else toast('Não deu para copiar. Segure o dedo no texto e copie.', true);
  };
  const enviar = el('button', null, 'Enviar');
  enviar.onclick = async () => {
    // navigator.share abre a folha do iPhone, que tem o WhatsApp; sem ela, abre o WhatsApp direto
    if (navigator.share) { try { await navigator.share({ text: texto }); } catch (_) { /* cancelou */ } return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
  };
  bot.appendChild(copiar);
  bot.appendChild(enviar);
  caixa.appendChild(bot);

  caixa.appendChild(el('h3', null, 'Como vai aparecer'));
  const bolha = el('div', 'bolha-zap');
  bolha.id = 'rel-previa';
  bolha.innerHTML = zapParaHtml(texto);
  caixa.appendChild(bolha);
}

/** "Ultimo registro": o ultimo teste, a ultima TPA e as ultimas doses, com dia e hora. */
function oUltimoRegistro(caixa) {
  caixa.appendChild(el('div', 'sub', 'O último de cada coisa, com dia e hora: pronto para mandar.'));
  caixa.appendChild(el('h3', null, 'O que entra'));
  const secoes = el('div', 'chips');
  R_ULTIMO.forEach(([id, rotulo]) => {
    const b = el('button', `chip${rSecoes.includes(id) ? ' ativo' : ''}`, rotulo);
    b.onclick = () => { rSecoes = rSecoes.includes(id) ? rSecoes.filter((x) => x !== id) : [...rSecoes, id]; desenharRelTab(); };
    secoes.appendChild(b);
  });
  caixa.appendChild(secoes);
  const texto = montarUltimoRegistro(rSecoes);
  rTexto = texto;
  rSaida(caixa, texto);
}

function montarUltimoRegistro(secoes) {
  const agora = Date.now();
  const hm = (ms) => hhmm(ms);
  const quando = (ms) => `${rDia(ms)} (${rSemana(ms)}) às ${hm(ms)}`;
  const B = [`🪸 *${(dados.tanque && dados.tanque.nome) || 'Luluco Reef'}* · último registro`];
  if (secoes.includes('params')) {
    const ult = PARAMS.map((p) => dados.testes.filter((t) => t.parametro === p && new Date(t.medido_em).getTime() <= agora)
      .sort((a, b) => new Date(b.medido_em) - new Date(a.medido_em))[0]).filter(Boolean);
    const L = [];
    if (!ult.length) L.push('*Último teste*', 'Nenhuma medição ainda.');
    else {
      // o dia do teste mais recente e o "ultimo teste"; parametro medido em outro dia leva a data
      const ref = diaDe(Math.max(...ult.map((t) => new Date(t.medido_em).getTime()))).getTime();
      L.push(`*Último teste* · ${rDia(ref)} (${rSemana(ref)})`);
      ult.forEach((t) => {
        const ms = new Date(t.medido_em).getTime();
        const p = t.parametro;
        const zona = t.baixa_confianca ? '' : R_ZONA[zonaDe(Number(t.valor), dados.ranges[p])];
        L.push(`• ${ROTULOS[p]}: *${rVal(p, Number(t.valor))}*${zona ? ` ${zona}` : ''}${t.baixa_confianca ? ' (leitura duvidosa)' : ''} · ${diaDe(ms).getTime() === ref ? hm(ms) : `medido em ${rDia(ms)} às ${hm(ms)}`}`);
      });
    }
    B.push(L.join('\n'));
  }
  if (secoes.includes('feito')) {
    const t = dados.tpas.filter((x) => new Date(x.feita_em).getTime() <= agora).sort((a, b) => new Date(b.feita_em) - new Date(a.feita_em))[0];
    B.push(`*Última TPA*\n${t ? `• ${quando(new Date(t.feita_em).getTime())} · ${numCurto(Number(t.litros))} L${t.salinidade_nova_agua ? ` · água nova a ${formatar('salinidade', Number(t.salinidade_nova_agua))}` : ''}${t.observacao ? ` · ${t.observacao}` : ''}` : 'Nenhuma registrada.'}`);
  }
  if (secoes.includes('produtos')) {
    const nomes = {};
    (dados.produtosTodos || dados.produtos).forEach((p) => { nomes[p.id] = p.nome; });
    const porProduto = {};
    dados.doses.filter((d) => new Date(d.dosado_em).getTime() <= agora).forEach((d) => {
      const a = porProduto[d.product_id];
      if (!a || new Date(d.dosado_em) > new Date(a.dosado_em)) porProduto[d.product_id] = d;
    });
    const ult = Object.values(porProduto).sort((a, b) => new Date(b.dosado_em) - new Date(a.dosado_em));
    B.push(`*Últimas doses*\n${ult.length ? ult.map((d) => `• ${nomes[d.product_id] || 'Produto'}${d.quantidade != null ? `: ${`${numCurto(Number(d.quantidade))} ${d.unidade || ''}`.trim()}` : ''} · ${quando(new Date(d.dosado_em).getTime())}`).join('\n') : 'Nenhuma registrada.'}`);
  }
  if (B.length === 1) B.push('Marque pelo menos um item.');
  return B.join('\n\n');
}

async function rBuscarDesde() {
  const desde = rDesde;
  if (!desde || (rExtra && rExtra.desde <= desde)) return;
  const de = qDia(desde, 0);
  if (Date.now() - de.getTime() <= 95 * DIA_MS) return;
  const isoDe = de.toISOString();
  const tudo = async (tabela, col) => {
    const out = [];
    for (let pag = 0; pag < 8; pag++) {
      const parte = await buscar(tabela, `deleted_at=is.null&${col}=gte.${isoDe}&order=${col}.desc&limit=1000&offset=${pag * 1000}`);
      out.push(...(parte || []));
      if (!parte || parte.length < 1000) break;
    }
    return out;
  };
  ocupado(true);
  try {
    const [testes, tpas, doses, notas, logs] = await Promise.all([
      tudo('water_tests', 'medido_em'), tudo('water_changes', 'feita_em'), tudo('dosings', 'dosado_em'), tudo('events', 'ocorrido_em'), tudo('routine_logs', 'previsto_para'),
    ]);
    rExtra = { desde, testes, tpas, doses, notas, logs };
    desenharRelTab();
  } catch (e) {
    toast(`Não carregou o período todo: ${e.message}`, true);
  } finally {
    ocupado(false);
  }
}

async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch (_) { /* tenta o jeito antigo */ }
  try {
    const t = document.createElement('textarea');
    t.value = texto;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  } catch (_) { return false; }
}

/** Mostra o texto como o WhatsApp mostra: *negrito* e _italico_. O resto e escapado. */
function zapParaHtml(texto) {
  const esc = texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,;:!?])/gm, '$1<i>$2</i>');
}

const numCurto = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const rDia = (ms) => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const rSemana = (ms) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(ms).getDay()];
const rVal = (p, v) => `${formatar(p, v)}${UNIDADES[p] ? ` ${UNIDADES[p]}` : ''}`;
const R_ZONA = { ideal: '✅', atencao: '⚠️', critico: '🔴', semDado: '' };
function rSeta(p, delta) {
  const casas = CASAS[p] ?? 2;
  if (Math.abs(delta) < 0.5 / 10 ** casas) return 'igual';
  return `${delta > 0 ? '↑' : '↓'} ${formatar(p, Math.abs(delta))}`;
}

/** Frequencia de uma rotina em palavras, sem a hora: "3× por semana (seg, qua, sex)". */
function rFrequencia(r) {
  const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  if (r.recorrencia === 'diaria') return 'todo dia';
  if (r.recorrencia === 'dias_da_semana') {
    const ds = (r.dias_semana || []).slice().sort();
    if (!ds.length) return 'sem dia marcado';
    if (ds.length === 7) return 'todo dia';
    return `${ds.length}× por semana (${ds.map((d) => dias[d - 1]).join(', ')})`;
  }
  if (r.recorrencia === 'a_cada_n_dias') return r.intervalo_n === 1 ? 'todo dia' : `a cada ${r.intervalo_n} dias`;
  if (r.junto_da_tpa) return r.intervalo_n === 1 ? 'em toda TPA' : `junto com a TPA, a cada ${r.intervalo_n} TPAs`;
  if (r.recorrencia === 'a_cada_n_semanas') return r.intervalo_n === 1 ? '1× por semana' : `a cada ${r.intervalo_n} semanas`;
  if (r.depois_da_tpa) return 'no dia seguinte à TPA';
  return r.proxima_em ? `uma vez, em ${rDia(new Date(r.proxima_em).getTime())}` : 'uma vez';
}

/** Linha de uma rotina de dosagem: produto, dose para o volume do aquario e frequencia. */
function rLinhaDose(r) {
  const p = (dados.produtosTodos || dados.produtos).find((x) => x.id === r.product_id);
  const q = p ? doseDe(p, volume()) : null;
  return `• ${p ? p.nome : r.titulo}: ${q != null ? `${`${numCurto(q)} ${p.dose_unidade || ''}`.trim()}, ` : ''}${rFrequencia(r)}`;
}

/** Leituras confiaveis de um parametro, da mais velha para a mais nova. */
function rLeituras(p, testes) {
  return (testes || dados.testes).filter((t) => t.parametro === p && !t.baixa_confianca)
    .map((t) => ({ em: new Date(t.medido_em).getTime(), v: Number(t.valor) })).sort((a, b) => a.em - b.em);
}

/**
 * Texto do relatorio para o WhatsApp.
 * nivel: resumido (como esta agora), medio (o que mudou e o que foi feito) ou completo (tudo, dia a dia).
 */
function montarRelatorio(nivel, dias, secoes, op) {
  op = op || {};
  const agora = Date.now();
  const de = op.desde ? qDia(op.desde, 0).getTime() : agora - dias * DIA_MS;
  // "Desde" mais antigo do que o app carrega usa o que foi buscado so para o relatorio
  const src = op.desde && rExtra && rExtra.desde <= op.desde ? rExtra : dados;
  const per = op.desde ? `desde ${rDia(de)}` : `${dias} dias`;
  const dentro = (ms) => ms >= de && ms <= agora;
  const tem = (s) => secoes.includes(s);
  const nomes = {};
  (dados.produtosTodos || dados.produtos).forEach((p) => { nomes[p.id] = p.nome; });
  const B = []; // blocos, separados por linha em branco

  const cab = [`🪸 *${(dados.tanque && dados.tanque.nome) || 'Luluco Reef'}* · ${rDia(agora)}`];
  if (op.desde) cab.push(`_Desde ${rDia(de)}_`);
  else if (nivel !== 'resumido') cab.push(`_Últimos ${dias} dias_`);
  B.push(cab.join('\n'));

  const tpas = src.tpas.filter((t) => dentro(new Date(t.feita_em).getTime())).sort((a, b) => new Date(a.feita_em) - new Date(b.feita_em));
  const doses = src.doses.filter((d) => dentro(new Date(d.dosado_em).getTime())).sort((a, b) => new Date(a.dosado_em) - new Date(b.dosado_em));
  const notas = src.notas.filter((n) => dentro(new Date(n.ocorrido_em).getTime())).sort((a, b) => new Date(a.ocorrido_em) - new Date(b.ocorrido_em));
  const rotPorId = {};
  (dados.rotinasTodas || dados.rotinas).forEach((r) => { rotPorId[r.id] = r; });
  const logs = src.logs.filter((l) => !l.deleted_at && rotPorId[l.routine_id] && dentro(new Date(l.feito_em || l.previsto_para).getTime()));

  // ---- parametros
  if (tem('params')) {
    const L = [nivel === 'resumido' ? '*Parâmetros*' : `*Parâmetros* (${per})`];
    let algum = false;
    PARAMS.forEach((p) => {
      const todas = rLeituras(p, src.testes);
      if (!todas.length) return;
      algum = true;
      const ult = todas[todas.length - 1];
      const zona = R_ZONA[zonaDe(ult.v, dados.ranges[p])];
      const velha = agora - ult.em > 2 * DIA_MS ? ` (medido ${rDia(ult.em)})` : '';
      if (nivel === 'resumido') {
        const ant = todas[todas.length - 2];
        const var_ = ant ? ` · ${rSeta(p, ult.v - ant.v)} desde ${rDia(ant.em)}` : '';
        L.push(`• ${ROTULOS[p]}: *${rVal(p, ult.v)}* ${zona}${var_}${velha}`.replace(/ {2,}/g, ' '));
        return;
      }
      L.push(`• ${ROTULOS[p]}: *${rVal(p, ult.v)}* ${zona}${velha}`.replace(/ {2,}/g, ' ').trimEnd());
      const noPeriodo = todas.filter((x) => x.em >= de);
      // ponto de partida: a ultima leitura antes do periodo; sem ela, a primeira dentro dele
      const antes = todas.filter((x) => x.em < de).pop();
      const partida = antes && de - antes.em <= 30 * DIA_MS ? antes : noPeriodo[0];
      if (partida && partida !== ult) L.push(`   ${rDia(partida.em)}: ${formatar(p, partida.v)} → agora ${formatar(p, ult.v)} (${rSeta(p, ult.v - partida.v)})`);
      if (noPeriodo.length >= 2) {
        const vs = noPeriodo.map((x) => x.v);
        L.push(`   mín ${formatar(p, Math.min(...vs))} · máx ${formatar(p, Math.max(...vs))} · ${noPeriodo.length} medições`);
      } else if (!noPeriodo.length) L.push('   sem medição no período');
      if (nivel === 'completo') {
        const r = dados.ranges[p];
        if (r) L.push(`   faixa ideal: ${formatar(p, Number(r.ideal_min))} a ${formatar(p, Number(r.ideal_max))}`);
        if (noPeriodo.length) L.push(`   medições: ${noPeriodo.map((x) => `${rDia(x.em)} ${formatar(p, x.v)}`).join(' · ')}`);
        const duvidosas = src.testes.filter((t) => t.parametro === p && t.baixa_confianca && dentro(new Date(t.medido_em).getTime()));
        if (duvidosas.length) L.push(`   leituras duvidosas (fora da conta): ${duvidosas.map((t) => `${rDia(new Date(t.medido_em).getTime())} ${formatar(p, Number(t.valor))}`).join(' · ')}`);
      }
    });
    if (!algum) L.push('Nenhuma medição ainda.');
    if (nivel === 'resumido') {
      const t = dados.tpas[0];
      if (t) L.push(`• Última TPA: ${rDia(new Date(t.feita_em).getTime())}, ${numCurto(Number(t.litros))} L`);
    }
    B.push(L.join('\n'));
  }

  // ---- o que foi feito
  if (tem('feito')) {
    if (nivel === 'completo') {
      // linha do tempo: o que foi medido e feito em cada dia, para ver o que veio depois do que
      const porDia = {};
      const dia = (ms) => { const k = diaDe(ms).getTime(); return (porDia[k] = porDia[k] || { med: [], linhas: [], rot: [] }); };
      src.testes.filter((t) => dentro(new Date(t.medido_em).getTime())).sort((a, b) => new Date(a.medido_em) - new Date(b.medido_em))
        .forEach((t) => dia(new Date(t.medido_em).getTime()).med.push(`${ROTULOS[t.parametro] || t.parametro} ${formatar(t.parametro, Number(t.valor))}${t.baixa_confianca ? ' (duvidosa)' : ''}`));
      tpas.forEach((t) => dia(new Date(t.feita_em).getTime()).linhas.push(`TPA de ${numCurto(Number(t.litros))} L${t.salinidade_nova_agua ? `, água nova a ${formatar('salinidade', Number(t.salinidade_nova_agua))}` : ''}${t.observacao ? ` (${t.observacao})` : ''}`));
      doses.forEach((d) => dia(new Date(d.dosado_em).getTime()).linhas.push(`Dose: ${nomes[d.product_id] || 'produto'}${d.quantidade != null ? ` ${numCurto(Number(d.quantidade))} ${d.unidade || ''}` : ''}`.trimEnd()));
      notas.forEach((n) => dia(new Date(n.ocorrido_em).getTime()).linhas.push(`Nota: ${n.texto}`));
      // rotina de dosagem feita ja gera uma dose, que esta na lista acima: aqui so as outras
      logs.filter((l) => l.status === 'feito' && rotPorId[l.routine_id].tipo !== 'dosagem')
        .forEach((l) => dia(new Date(l.feito_em || l.previsto_para).getTime()).rot.push(rotPorId[l.routine_id].titulo));
      dados.habitantes.forEach((h) => {
        if (h.adicionado_em) { const ms = qDia(h.adicionado_em, 0).getTime(); if (dentro(ms)) dia(ms).linhas.push(`Entrou: ${h.quantidade > 1 ? `${h.quantidade}× ` : ''}${h.nome_popular}`); }
        if (h.removido_em && h.status !== 'ativo') { const ms = qDia(h.removido_em, 0).getTime(); if (dentro(ms)) dia(ms).linhas.push(`${h.status === 'morto' ? 'Morreu' : h.status === 'vendido' ? 'Vendido' : 'Saiu'}: ${h.nome_popular}`); }
      });
      const L = ['*Dia a dia*'];
      const chaves = Object.keys(porDia).map(Number).sort((a, b) => a - b);
      if (!chaves.length) L.push('Nada registrado no período.');
      chaves.forEach((k) => {
        const d = porDia[k];
        L.push(`_${rDia(k)} (${rSemana(k)})_`);
        if (d.med.length) L.push(`• Mediu: ${d.med.join(' · ')}`);
        d.linhas.forEach((x) => L.push(`• ${x}`));
        if (d.rot.length) L.push(`• Feito: ${[...new Set(d.rot)].join(', ')}`);
      });
      B.push(L.join('\n'));
    } else {
      const L = [`*O que foi feito* (${per})`];
      if (tpas.length) L.push(`• ${tpas.length} TPA${tpas.length > 1 ? 's' : ''}, ${numCurto(tpas.reduce((a, t) => a + Number(t.litros), 0))} L no total (${tpas.map((t) => rDia(new Date(t.feita_em).getTime())).join(', ')})`);
      else L.push('• Nenhuma TPA');
      const porProduto = {};
      doses.forEach((d) => { (porProduto[d.product_id] = porProduto[d.product_id] || []).push(d); });
      Object.entries(porProduto).sort((a, b) => b[1].length - a[1].length).forEach(([id, lista]) => {
        const total = lista.reduce((a, d) => a + Number(d.quantidade || 0), 0);
        const un = (lista.find((d) => d.unidade) || {}).unidade || '';
        L.push(`• ${nomes[id] || 'Produto'}: ${lista.length}×${total > 0 ? `, ${numCurto(total)} ${un} no total` : ''}`.trimEnd());
      });
      const manut = logs.filter((l) => l.status === 'feito' && !['dosagem', 'tpa', 'teste'].includes(rotPorId[l.routine_id].tipo));
      if (manut.length) L.push(`• Manutenção: ${[...new Set(manut.map((l) => rotPorId[l.routine_id].titulo))].join(', ')}`);
      const entrou = dados.habitantes.filter((h) => h.adicionado_em && dentro(qDia(h.adicionado_em, 0).getTime()));
      if (entrou.length) L.push(`• Entrou: ${entrou.map((h) => `${h.quantidade > 1 ? `${h.quantidade}× ` : ''}${h.nome_popular}`).join(', ')}`);
      const saiu = dados.habitantes.filter((h) => h.status !== 'ativo' && h.removido_em && dentro(qDia(h.removido_em, 0).getTime()));
      if (saiu.length) L.push(`• Saiu: ${saiu.map((h) => `${h.nome_popular} (${h.status})`).join(', ')}`);
      B.push(L.join('\n'));
    }
  }

  // ---- produtos
  const rotDose = dados.rotinas.filter((r) => r.tipo === 'dosagem' && r.recorrencia !== 'unica').sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  if (tem('produtos')) {
    const L = [op.produtos === 'todos' ? '*Produtos*' : '*Produtos em uso*'];
    rotDose.forEach((r) => L.push(rLinhaDose(r)));
    if (!rotDose.length) L.push('Nenhum produto em rotina ligada.');
    if (dados.tanque && dados.tanque.sal_atual) L.push(`• Sal: ${dados.tanque.sal_atual}`);
    if (op.produtos === 'todos') {
      const emRotina = new Set(rotDose.map((r) => r.product_id));
      const resto = dados.produtos.filter((p) => !emRotina.has(p.id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      if (resto.length) {
        L.push('_Sem rotina (uso avulso ou parado)_');
        resto.forEach((p) => {
          const q = doseDe(p, volume());
          L.push(`• ${p.nome}${q != null ? `: ${`${numCurto(q)} ${p.dose_unidade || ''}`.trim()} por dose` : ''}`);
        });
      }
    }
    B.push(L.join('\n'));

    if (op.uso) {
      const U = [`*O que usei* (${per})`];
      const porProduto = {};
      doses.forEach((d) => { (porProduto[d.product_id] = porProduto[d.product_id] || []).push(d); });
      Object.entries(porProduto).sort((a, b) => (nomes[a[0]] || '').localeCompare(nomes[b[0]] || '', 'pt-BR')).forEach(([id, lista]) => {
        const total = lista.reduce((a, d) => a + Number(d.quantidade || 0), 0);
        const un = (lista.find((d) => d.unidade) || {}).unidade || '';
        const ini = rDia(new Date(lista[0].dosado_em).getTime());
        const fim = rDia(new Date(lista[lista.length - 1].dosado_em).getTime());
        U.push(`• ${nomes[id] || 'Produto'}: ${lista.length}×${total > 0 ? `, ${`${numCurto(total)} ${un}`.trim()} no total` : ''} (${ini === fim ? ini : `${ini} a ${fim}`})`);
        if (nivel === 'completo') U.push(`   ${lista.map((d) => `${rDia(new Date(d.dosado_em).getTime())}${d.quantidade != null ? ` ${numCurto(Number(d.quantidade))}` : ''}`).join(' · ')}`);
      });
      if (U.length === 1) U.push('Nenhuma dose registrada no período.');
      B.push(U.join('\n'));
    }
  }

  // ---- rotinas: tudo que esta ligado, com a frequencia
  if (tem('rotinas')) {
    const L = ['*Rotinas ligadas*'];
    const feitas = (r) => {
      if (nivel !== 'completo') return '';
      const meus = logs.filter((l) => l.routine_id === r.id);
      const f = meus.filter((l) => l.status === 'feito').length;
      const pu = meus.filter((l) => l.status === 'pulado' && !foiAdiada(l)).length;
      return f || pu ? ` (${f} feita${f === 1 ? '' : 's'}${pu ? `, ${pu} pulada${pu === 1 ? '' : 's'}` : ''})` : '';
    };
    if (rotDose.length) {
      L.push('_Produtos_');
      rotDose.forEach((r) => L.push(rLinhaDose(r) + feitas(r)));
    }
    const lista = dados.rotinas.filter((r) => r.tipo !== 'dosagem' && r.recorrencia !== 'unica').sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
    if (lista.length) {
      L.push('_TPA, testes e manutenção_');
      lista.forEach((r) => L.push(`• ${r.titulo}: ${rFrequencia(r)}${feitas(r)}`));
    }
    if (L.length === 1) L.push('Nenhuma rotina ligada.');
    B.push(L.join('\n'));
  }

  // ---- habitantes: os grupos marcados, com todos os nomes
  if (tem('habitantes')) {
    const ativos = dados.habitantes.filter((h) => h.status === 'ativo');
    const grupos = op.grupos || R_GRUPOS.map((g) => g[0]);
    const zoaSeparado = grupos.includes('zoa');
    const doGrupo = (g, h) => {
      const cat = h.tipo === 'coral' ? h.categoria : null;
      if (g === 'LPS' || g === 'SPS' || g === 'zoa') return cat === g;
      // Soft inclui zoanthus e palythoas, a nao ser que eles tenham a lista propria marcada
      if (g === 'mole') return cat === 'mole' || (cat === 'zoa' && !zoaSeparado);
      if (g === 'peixe' || g === 'invertebrado') return h.tipo === g;
      return !['peixe', 'invertebrado'].includes(h.tipo) && !['LPS', 'SPS', 'mole', 'zoa'].includes(cat);
    };
    const qtd = (l) => l.reduce((a, h) => a + (h.quantidade || 0), 0);
    const L = [];
    let total = 0;
    R_GRUPOS.filter(([g]) => grupos.includes(g)).forEach(([g, rot]) => {
      const l = ativos.filter((h) => doGrupo(g, h)).sort((a, b) => a.nome_popular.localeCompare(b.nome_popular, 'pt-BR'));
      if (!l.length) return;
      total += qtd(l);
      const nome = g === 'mole' && !zoaSeparado ? 'Soft (com zoanthus e palythoas)' : rot;
      L.push(`_${nome}_ (${qtd(l)})`);
      l.forEach((h) => L.push(`• ${h.quantidade > 1 ? `${h.quantidade}× ` : ''}${h.nome_popular}`));
    });
    L.unshift(`*Habitantes* (${total})`);
    if (L.length === 1) L.push(grupos.length ? 'Nenhum habitante nesses grupos.' : 'Marque pelo menos um grupo.');
    B.push(L.join('\n'));
  }

  // ---- notas e saude
  if (tem('notas')) {
    const L = ['*Notas e saúde*'];
    notas.forEach((n) => L.push(`• ${rDia(new Date(n.ocorrido_em).getTime())}: ${n.texto}`));
    dados.casos.filter((c) => !c.fechado_em).forEach((c) => L.push(`• Caso aberto: ${c.titulo} (desde ${rDia(new Date(c.aberto_em).getTime())})`));
    if (L.length === 1) L.push('Nada anotado no período.');
    B.push(L.join('\n'));
  }

  return B.join('\n\n');
}
