/*
 * Luluco Reef no iPhone.
 *
 * Fala direto com a API REST do Supabase, com fetch e sem biblioteca: o RLS do banco ja garante que
 * cada usuario so ve as proprias linhas, e sem dependencia externa o app abre rapido e continua
 * funcionando offline (ver sw.js). O celular e o aparelho que o Lucas mais usa para registrar,
 * entao tudo que o tablet faz com os dados existe aqui tambem. So fica fora o que e do aparelho
 * que mora no aquario: descanso, modo noite, quiosque e som.
 */
'use strict';

const PARAMS = ['kh', 'ca', 'mg', 'salinidade', 'no3', 'po4'];
const ROTULOS = { kh: 'KH', ca: 'Cálcio', mg: 'Magnésio', salinidade: 'Salinidade', no3: 'NO3', po4: 'PO4' };
// nos cards do Inicio: a sigla que todo aquarista conhece, para nunca cortar no meio ("MAGNÉ...")
const SIGLAS = { kh: 'KH', ca: 'Ca', mg: 'Mg', salinidade: 'SG', no3: 'NO3', po4: 'PO4' };
const UNIDADES = { kh: 'dKH', ca: 'ppm', mg: 'ppm', salinidade: '', no3: 'ppm', po4: 'ppm' };
const CASAS = { kh: 2, ca: 0, mg: 0, salinidade: 3, no3: 1, po4: 2 };
const DIA_MS = 86400000;

// ---------------------------------------------------------------- sessao

const SESSAO = 'luluco_sessao';
let sessao = null;

function lerSessao() {
  try { return JSON.parse(localStorage.getItem(SESSAO) || 'null'); } catch (_) { return null; }
}
function gravarSessao(s) {
  sessao = s;
  if (s) localStorage.setItem(SESSAO, JSON.stringify(s));
  else localStorage.removeItem(SESSAO);
}

async function entrar(email, senha) {
  const r = await fetch(`${CONFIG.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: senha }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'Não deu para entrar.');
  gravarSessao({ access: j.access_token, refresh: j.refresh_token, expira: Date.now() + (j.expires_in || 3600) * 1000 });
}

/** Troca o refresh_token por um access_token novo. Se o refresh morreu, cai para a tela de login. */
async function renovar() {
  if (!sessao || !sessao.refresh) return false;
  const r = await fetch(`${CONFIG.url}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { apikey: CONFIG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: sessao.refresh }),
  });
  if (!r.ok) { gravarSessao(null); return false; }
  const j = await r.json();
  gravarSessao({ access: j.access_token, refresh: j.refresh_token, expira: Date.now() + (j.expires_in || 3600) * 1000 });
  return true;
}

// ---------------------------------------------------------------- api

/** Chamada a Edge Function notifier com o token do usuario (avisos no iPhone). */
async function funcao(mode, extra = {}, repetir = true) {
  if (sessao && sessao.expira && Date.now() > sessao.expira - 60000) await renovar();
  if (!sessao) throw new Error('sem sessão');
  const r = await fetch(`${CONFIG.url}/functions/v1/notifier`, {
    method: 'POST',
    headers: { apikey: CONFIG.key, Authorization: `Bearer ${sessao.access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, ...extra }),
  });
  if (r.status === 401 && repetir && await renovar()) return funcao(mode, extra, false);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `erro ${r.status}`);
  return j;
}

/** Chamada ao REST com o token. Em 401 renova uma vez e repete; nunca repete duas. */
async function api(caminho, opcoes = {}, repetir = true) {
  if (sessao && sessao.expira && Date.now() > sessao.expira - 60000) await renovar();
  if (!sessao) throw new Error('sem sessão');
  const r = await fetch(`${CONFIG.url}/rest/v1/${caminho}`, {
    ...opcoes,
    headers: {
      apikey: CONFIG.key,
      Authorization: `Bearer ${sessao.access}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(opcoes.headers || {}),
    },
  });
  if (r.status === 401 && repetir) {
    if (await renovar()) return api(caminho, opcoes, false);
    throw new Error('sessão expirada');
  }
  if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 140)}`);
  return r.status === 204 ? null : r.json();
}

const buscar = (tabela, query) => api(`${tabela}?${query}`).then((r) => { progresso(true); return r; });
// toda gravacao e anotada com o valor de antes: e o que o Desfazer do aviso devolve (movimento.js)
const inserir = async (tabela, linha) => { const r = await api(tabela, { method: 'POST', body: JSON.stringify(linha) }); anota('novo', tabela, r); return r; };
/** PATCH por id. `updated_at` vai junto porque a sincronizacao do app resolve conflito por ele. */
const atualizar = async (tabela, id, campos) => {
  const antes = antesDe(tabela, id, campos);
  const r = await api(`${tabela}?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ ...campos, updated_at: new Date().toISOString() }) });
  anota('muda', tabela, r, antes);
  return r;
};
const apagar = (tabela, id) => atualizar(tabela, id, { deleted_at: new Date().toISOString() });

// ---------------------------------------------------------------- regras (espelho do app do tablet)

// a regra de zona mora em ui.js (zonaDe); aqui so o apelido antigo, para nao reescrever a tela toda
const statusDe = (valor, r) => zonaDe(valor, r);

function formatar(p, v) {
  if (v == null) return '-';
  return Number(v).toFixed(CASAS[p] ?? 2).replace('.', ',');
}

/** Dose da bula recalculada para o volume do aquario (igual a doseFor do app). */
function doseDe(produto, litros) {
  if (!produto || produto.dose_quantidade == null) return null;
  const base = produto.dose_base_litros;
  return base && base > 0 ? (produto.dose_quantidade * litros) / base : produto.dose_quantidade;
}

const diaDe = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d; };
// O dia da AGENDA vira as 6h, e nao a meia-noite: de madrugada a lista ainda e a do dia anterior,
// porque as tarefas da noite muitas vezes sao feitas depois da meia-noite. Igual ao tablet.
const VIRADA_H = 6;
const diaDaAgenda = (ms) => diaDe(ms - VIRADA_H * 3600 * 1000);
const iso = (d) => d.toISOString();

/** 1 = segunda ... 7 = domingo (o getDay do JS e 0 = domingo). */
const isoDia = (d) => ((d.getDay() + 6) % 7) + 1;

function vencimento(rotina, dia) {
  if (!rotina.ativa || rotina.deleted_at) return null;
  const [h, m] = (rotina.horario || '20:00').split(':').map(Number);
  const at = (d) => { const x = new Date(d); x.setHours(h || 0, m || 0, 0, 0); return x.getTime(); };
  if (rotina.recorrencia === 'diaria') return at(dia);
  if (rotina.recorrencia === 'dias_da_semana') return (rotina.dias_semana || []).includes(isoDia(dia)) ? at(dia) : null;
  // intervalo e uma vez so: usam proxima_em como ancora e seguem cobrando depois dela
  if (!rotina.proxima_em) return null;
  const ancora = new Date(rotina.proxima_em);
  return diaDe(ancora.getTime()) <= diaDe(dia.getTime()) ? ancora.getTime() : null;
}

/**
 * Registro que vale para a ocorrencia (mesma regra do tablet, domain/Routines.kt registroDe): o feito
 * ou pulado desde o dia seguinte a vez anterior da rotina ate o dia dela, nao so o da hora exata.
 * Mudar horario ou dia da rotina nao faz voltar o que ja foi feito. Sem resolvido, o do proprio dia.
 */
function registroDe(r, due, logsDaRotina) {
  if (!logsDaRotina || !logsDaRotina.length) return null;
  const dia = diaDe(due).getTime();
  let desde = dia - DIA_MS;
  if (r.recorrencia === 'dias_da_semana') {
    for (let i = 1; i <= 7; i++) {
      const d = new Date(dia); d.setDate(d.getDate() - i);
      if (vencimento(r, d) != null) { desde = diaDe(d.getTime()).getTime(); break; }
    }
  }
  let resolvido = null;
  let doDia = null;
  logsDaRotina.forEach((l) => {
    const d = diaDe(new Date(l.previsto_para).getTime()).getTime();
    if (d > dia || d <= desde) return;
    const novo = (x) => !x || new Date(l.updated_at) > new Date(x.updated_at);
    if ((l.status === 'feito' || l.status === 'pulado') && novo(resolvido)) resolvido = l;
    if (d === dia && novo(doDia)) doDia = l;
  });
  return resolvido || doDia;
}

function logsPorRotina(logs) {
  const m = {};
  logs.filter((l) => !l.deleted_at).forEach((l) => { (m[l.routine_id] = m[l.routine_id] || []).push(l); });
  return m;
}

/**
 * Quantas rotinas venceram nos ultimos `dias` dias e quantas foram feitas. Mesma conta do
 * compliance() do tablet, linha por linha, para a nota de saude dar o mesmo numero nos dois:
 * cada (rotina, horario) conta uma vez so, nada do futuro entra, e atividade de uma vez so que ja
 * foi resolvida conta apenas no dia em que foi resolvida.
 */
function cumprimento(rotinas, logs, agora, dias = 7) {
  const porRotina = logsPorRotina(logs);
  let feito = 0;
  let esperado = 0;
  const visto = new Set();
  for (let i = 0; i < dias; i++) {
    const dia = diaDe(agora);
    dia.setDate(dia.getDate() - i);
    rotinas.forEach((r) => {
      const due = vencimento(r, dia);
      if (due == null || due > agora) return;
      const k = `${r.id}|${due}`;
      const log = registroDe(r, due, porRotina[r.id]);
      const aberto = !log || log.status === 'pendente' || log.status === 'adiado';
      if (r.recorrencia === 'unica' && !aberto) {
        const resolvido = new Date(log.feito_em || log.updated_at).getTime();
        if (diaDe(resolvido).getTime() !== dia.getTime()) return;
      }
      if (visto.has(k)) return;
      visto.add(k);
      esperado++;
      if (log && log.status === 'feito') feito++;
    });
  }
  return { feito, esperado };
}

/**
 * Ocorrencias de hoje, arrastando as pendencias dos dias anteriores.
 *
 * Mesma regra do app do tablet: rotina por dias da semana que nao foi feita nem pulada continua
 * cobrando nos dias seguintes (uma por rotina, a mais recente) e so quando nao vence hoje tambem.
 * Sem isso a TPA de sexta desaparecia no sabado.
 */
function ocorrenciasDeHoje(rotinas, logs, agora) {
  const hoje = diaDaAgenda(agora);
  const porRotina = logsPorRotina(logs);
  const achar = (r, due) => registroDe(r, due, porRotina[r.id]);
  const aberto = (log) => !log || log.status === 'adiado';

  const lista = [];
  const noDia = new Set();
  rotinas.forEach((r) => {
    const due = vencimento(r, hoje);
    if (due == null) return;
    const log = achar(r, due);
    // atividade de uma vez ja feita ou pulada: aparece so no dia em que foi resolvida (igual ao
    // occurrencesOn do tablet). Sem isso, toda tarefa avulsa antiga voltava todo dia como feita.
    if (r.recorrencia === 'unica' && log && (log.status === 'feito' || log.status === 'pulado')) {
      const resolvido = new Date(log.feito_em || log.updated_at).getTime();
      if (diaDe(resolvido).getTime() !== hoje.getTime()) return;
    }
    noDia.add(r.id);
    lista.push({ rotina: r, due, log, arrastada: false });
  });
  rotinas.forEach((r) => {
    if (r.recorrencia !== 'dias_da_semana' || noDia.has(r.id) || !r.ativa || r.deleted_at) return;
    // dosagem nao arrasta: dose tem janela, e dobrar suplemento depois faz mal ao aquario
    if (r.tipo === 'dosagem') return;
    for (let i = 1; i <= 30; i++) {
      const d = new Date(hoje); d.setDate(d.getDate() - i);
      const due = vencimento(r, d);
      if (due == null) continue;
      // para na mais recente: se ela foi resolvida, as anteriores sao historico
      const log = achar(r, due);
      if (aberto(log)) lista.push({ rotina: r, due, log, arrastada: true });
      return;
    }
  });
  return lista.sort((a, b) => a.due - b.due);
}

/**
 * Ocorrencias de um dia qualquer, para navegar pelas setas do Painel.
 *
 * Hoje continua usando a regra de cima, com as atrasadas arrastadas. Os outros dias mostram so
 * o que venceu NAQUELE dia, sem arrastar nada: no passado a pergunta e "o que eu fiz e o que
 * deixei de fazer em tal dia", e repetir a mesma TPA atrasada em todos os dias seguintes
 * esconderia a resposta; no futuro nada esta atrasado ainda.
 *
 * Rotina por intervalo ou de uma vez so tem uma data unica (proxima_em). Fora de hoje ela so
 * aparece nesse dia exato; senao, uma troca de carvao marcada para quinta apareceria em todos os
 * dias depois de quinta. No passado entram tambem os registros que caem no dia, para que uma
 * rotina por intervalo ja feita continue aparecendo no dia em que foi feita.
 */
function ocorrenciasDoDia(rotinas, logs, dia, agora) {
  if (diaDe(dia.getTime()).getTime() === diaDaAgenda(agora).getTime()) return ocorrenciasDeHoje(rotinas, logs, agora);
  const alvo = diaDe(dia.getTime());
  const fimDoDia = alvo.getTime() + DIA_MS;
  const porRotina = logsPorRotina(logs);
  const porChave = {};
  logs.filter((l) => !l.deleted_at).forEach((l) => {
    const k = `${l.routine_id}|${new Date(l.previsto_para).getTime()}`;
    if (!porChave[k] || new Date(l.updated_at) > new Date(porChave[k].updated_at)) porChave[k] = l;
  });
  const lista = [];
  const visto = new Set();
  rotinas.forEach((r) => {
    if (!r.ativa || r.deleted_at) return;
    // rotina criada depois desse dia nao tinha como ter sido feita nele
    if (r.created_at && new Date(r.created_at).getTime() >= fimDoDia) return;
    let due = null;
    if (r.recorrencia === 'diaria' || r.recorrencia === 'dias_da_semana') due = vencimento(r, alvo);
    else if (r.proxima_em) {
      const t = new Date(r.proxima_em).getTime();
      if (t >= alvo.getTime() && t < fimDoDia) due = t;
    }
    if (due == null) return;
    const log = registroDe(r, due, porRotina[r.id]);
    visto.add(`${r.id}|${due}`);
    if (log) visto.add(`${r.id}|${new Date(log.previsto_para).getTime()}`);
    lista.push({ rotina: r, due, log, arrastada: false });
  });
  const porId = {};
  rotinas.forEach((r) => { porId[r.id] = r; });
  Object.values(porChave).forEach((l) => {
    const due = new Date(l.previsto_para).getTime();
    if (due < alvo.getTime() || due >= fimDoDia || visto.has(`${l.routine_id}|${due}`)) return;
    const r = porId[l.routine_id];
    if (r) lista.push({ rotina: r, due, log: l, arrastada: false });
  });
  return lista.sort((a, b) => a.due - b.due);
}

const estado = (o) => (o.log ? o.log.status : 'pendente');

// Dia mostrado no Painel, em dias a partir de hoje (0 = hoje, -1 = ontem, 1 = amanha).
// O historico carregado cobre 45 dias, entao a navegacao para em 30 para tras.
let deslocDia = 0;
const DIAS_ATRAS = 30;
const DIAS_FRENTE = 30;

// ---------------------------------------------------------------- dados

let dados = {
  ranges: {}, testes: [], rotinas: [], logs: [], produtos: [], tanque: null, habitantes: [], equipamentos: [],
  tpas: [], doses: [], notas: [], financas: [], compras: [], casos: [], entradas: [], fichas: [],
};

async function carregar() {
  const v = escritas;
  const desde = iso(new Date(Date.now() - 120 * DIA_MS));
  const [tanque, ranges, testes, rotinas, logs, produtos, tpas, doses, notas, financas, compras, casos, entradas, fichas, habitantes, equipamentos] = await Promise.all([
    buscar('tank_config', 'deleted_at=is.null&limit=1'),
    buscar('param_ranges', 'deleted_at=is.null'),
    buscar('water_tests', `deleted_at=is.null&medido_em=gte.${desde}&order=medido_em.desc&limit=400`),
    buscar('routines', 'deleted_at=is.null'),
    buscar('routine_logs', `deleted_at=is.null&previsto_para=gte.${iso(new Date(Date.now() - 100 * DIA_MS))}&order=previsto_para.desc&limit=5000`),
    buscar('products', 'deleted_at=is.null&order=nome'),
    buscar('water_changes', `deleted_at=is.null&order=feita_em.desc&limit=200`),
    buscar('dosings', `deleted_at=is.null&order=dosado_em.desc&limit=600`),
    buscar('events', `deleted_at=is.null&order=ocorrido_em.desc&limit=200`),
    buscar('finance_entries', 'deleted_at=is.null&order=lancado_em.desc&limit=500'),
    buscar('shopping_items', 'deleted_at=is.null&order=created_at.desc&limit=200'),
    buscar('health_cases', 'deleted_at=is.null&order=aberto_em.desc&limit=100'),
    buscar('health_entries', 'deleted_at=is.null&order=registrado_em.desc&limit=600'),
    buscar('species_info', 'deleted_at=is.null&limit=500'),
    buscar('livestock', 'deleted_at=is.null&order=nome_popular&limit=500'),
    buscar('equipment', 'deleted_at=is.null&order=tipo&limit=200'),
  ]);
  if (leituraVelha(v)) return carregar();
  dados.tanque = (tanque || [])[0] || null;
  dados.ranges = {};
  (ranges || []).forEach((r) => { dados.ranges[r.parametro] = r; });
  dados.testes = testes || [];
  // todas para a tela de rotinas; o resto do app trabalha so com as ligadas
  dados.rotinasTodas = rotinas || [];
  dados.rotinas = dados.rotinasTodas.filter((r) => r.ativa);
  dados.logs = logs || [];
  // "uma vez so" ja feita ou pulada, sem limite de data: a tela de rotinas tira das ligadas
  const unicas = dados.rotinasTodas.filter((r) => r.recorrencia === 'unica').map((r) => r.id);
  dados.unicasFeitas = {};
  if (unicas.length) {
    try {
      const fl = await buscar('routine_logs', `deleted_at=is.null&status=in.(feito,pulado)&routine_id=in.(${unicas.join(',')})&select=routine_id,status,feito_em,updated_at`);
      (fl || []).forEach((l) => {
        const a = dados.unicasFeitas[l.routine_id];
        if (!a || new Date(l.updated_at) > new Date(a.updated_at)) dados.unicasFeitas[l.routine_id] = l;
      });
    } catch (_) { /* sem a lista, a rotina so aparece como ligada */ }
  }
  dados.produtosTodos = produtos || [];
  dados.produtos = dados.produtosTodos.filter((p) => p.ativo);
  dados.tpas = tpas || [];
  dados.doses = doses || [];
  dados.notas = notas || [];
  dados.financas = financas || [];
  dados.compras = compras || [];
  dados.casos = casos || [];
  dados.entradas = entradas || [];
  dados.fichas = fichas || [];
  dados.habitantes = habitantes || [];
  dados.equipamentos = equipamentos || [];
}

const volume = () => (dados.tanque && dados.tanque.volume_dosagem_l) || 100;

/** Ultima leitura confiavel de um parametro, e a anterior, para a variacao. */
function ultimas(p) {
  const l = dados.testes
    .filter((t) => t.parametro === p && !t.baixa_confianca)
    .sort((a, b) => new Date(b.medido_em) - new Date(a.medido_em));
  return [l[0] || null, l[1] || null];
}

// ---------------------------------------------------------------- tela

const $ = (s) => document.querySelector(s);
const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };

/** Linha de chips de escolha unica. Devolve o container, ja preenchido. */
function chips(alvo, opcoes, selecionado, aoEscolher) {
  alvo.innerHTML = '';
  opcoes.forEach(([valor, rotulo]) => {
    const b = el('button', `chip${valor === selecionado ? ' ativo' : ''}`, rotulo);
    b.onclick = () => aoEscolher(valor);
    alvo.appendChild(b);
  });
  return alvo;
}

/**
 * Folha que sobe de baixo, para formularios. No celular isso funciona melhor que uma tela nova:
 * o fundo continua visivel, e fechar e um toque fora ou no X.
 */
let folhaTimer = null;
function abrirFolha(titulo, construir) {
  clearTimeout(folhaTimer);
  $('#folha-titulo').textContent = titulo;
  const c = $('#folha-conteudo');
  c.innerHTML = '';
  construir(c);
  const f = $('#folha');
  f.style.removeProperty('--arrasto');
  $('#folha-corpo').scrollTop = 0;
  const jaAberta = f.classList.contains('aberta');
  f.classList.remove('hidden');
  // sobe de baixo: um quadro com ela fora da tela, depois a transicao
  if (!jaAberta) { void f.offsetHeight; requestAnimationFrame(() => f.classList.add('aberta')); }
  folhaMudou(true);
}
function fecharFolha() {
  const f = $('#folha');
  if (f.classList.contains('hidden')) return;
  f.classList.remove('aberta', 'arrastando');
  f.style.removeProperty('--arrasto');
  // some de verdade depois de descer; enquanto isso ja nao recebe toque
  f.classList.add('hidden');
  f.classList.add('descendo');
  clearTimeout(folhaTimer);
  folhaTimer = setTimeout(() => f.classList.remove('descendo'), 380);
  folhaMudou(false);
}

/**
 * Pergunta do proprio app, no lugar da caixa cinza do navegador. Devolve uma promessa: true no sim,
 * false no nao, no toque fora e no Esc. Com `campo` (valor inicial), o sim devolve o que foi digitado.
 */
function perguntar(titulo, detalhe, { sim = 'Sim', nao = 'Não', perigo = false, campo = null } = {}) {
  return new Promise((pronto) => {
    const d = el('dialog', 'pergunta');
    d.setAttribute('aria-label', titulo);
    d.appendChild(el('div', 'pergunta-titulo', titulo));
    if (detalhe) d.appendChild(el('div', 'sub', detalhe));
    let i = null;
    if (campo != null) {
      i = el('input');
      i.type = 'number';
      i.inputMode = 'numeric';
      i.value = campo;
      i.setAttribute('aria-label', titulo);
      d.appendChild(i);
    }
    let acabou = false;
    const fim = (sinal) => {
      if (acabou) return;
      acabou = true;
      d.classList.add('sai');
      setTimeout(() => { d.close(); d.remove(); }, 180);
      pronto(sinal ? (i ? i.value : true) : false);
    };
    const l = el('div', 'linha-botoes');
    const n = el('button', 'nao', nao);
    const s = el('button', perigo ? 'sim perigo' : 'sim primary', sim);
    n.onclick = () => fim(false);
    s.onclick = () => fim(true);
    l.appendChild(n);
    l.appendChild(s);
    d.appendChild(l);
    d.addEventListener('cancel', (e) => { e.preventDefault(); fim(false); });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); if (i && e.key === 'Enter' && e.target === i) { e.preventDefault(); fim(true); } });
    d.addEventListener('click', (e) => { if (e.target === d) fim(false); });
    document.body.appendChild(d);
    d.showModal();
    (i || s).focus({ preventScroll: true });
    if (i) i.select();
  });
}

function hhmm(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function ddmm(ms) {
  const d = new Date(ms);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function haQuanto(ms) {
  const d = Date.now() - new Date(ms).getTime();
  if (d < 3600000) return 'agora';
  if (d < DIA_MS) return `${Math.floor(d / 3600000)} h`;
  if (d < 60 * DIA_MS) return `${Math.floor(d / DIA_MS)} d`;
  return ddmm(ms);
}

/** Cabecalho do Painel: anel da nota, saudacao e o que mais pesa contra a nota agora. */
function desenharCabecalho() {
  const caixa = $('#saude');
  caixa.innerHTML = '';
  const { nota, itens, falta, critico } = notaDeSaude();
  const card = el('div', 'card-saude');
  card.appendChild(anelSaude(nota, null, critico));
  const lado = el('div', 'saude-lado');
  const h = new Date().getHours();
  lado.appendChild(el('div', 'saude-ola', h < 12 ? 'Bom dia, Lucas' : h < 18 ? 'Boa tarde, Lucas' : 'Boa noite, Lucas'));
  const piores = itens.slice().sort((a, b) => a.pts - b.pts).slice(0, 2);
  if (falta.length) lado.appendChild(el('div', 'saude-sub', `Sem nota enquanto faltar: ${falta.join(', ')}.`));
  else if (!piores.length) lado.appendChild(el('div', 'saude-sub', 'Nada descontando a nota agora.'));
  else piores.forEach((i) => {
    const l = el('div', 'saude-linha');
    const pt = el('span', 'ponto');
    pt.style.background = i.pts <= -12 ? 'var(--critico)' : 'var(--aviso)';
    l.appendChild(pt);
    l.appendChild(el('span', null, `${i.txt} (${i.pts})`));
    lado.appendChild(l);
  });
  card.appendChild(lado);
  caixa.appendChild(card);
}

function desenharParams() {
  const caixa = $('#params');
  caixa.innerHTML = '';
  const mostrar = PARAMS.filter((p) => dados.ranges[p] || ultimas(p)[0]);
  if (!mostrar.length) { caixa.appendChild(el('div', 'vazio', 'Nenhuma medição ainda.')); return; }
  mostrar.forEach((p) => {
    const [ult, ant] = ultimas(p);
    const r = dados.ranges[p];
    const st = statusDe(ult ? Number(ult.valor) : null, r);
    const c = el('div', 'param clicavel');
    // tocar no card mede aquele parametro, como no tablet
    c.onclick = () => folhaMedir(p);

    const topo = el('div', 'topo');
    const rot = el('span', 'eyebrow', SIGLAS[p]);
    rot.title = ROTULOS[p];
    topo.appendChild(rot);
    topo.appendChild(el('span', 'espaco'));
    // a zona vira pilula tingida, no lugar do pontinho que so quem sabia entendia
    topo.appendChild(pilula(ROTULO_ZONA[st], ZONA[st]));
    c.appendChild(topo);

    const v = el('div', 'valor');
    v.textContent = formatar(p, ult ? Number(ult.valor) : null);
    if (UNIDADES[p]) { const u = el('small'); u.textContent = ` ${UNIDADES[p]}`; v.appendChild(u); }
    c.appendChild(v);

    const pe = el('div', 'pe');
    pe.appendChild(el('span', null, ult ? haQuanto(ult.medido_em) : 'sem medição'));
    if (ult && ant) {
      const d = Number(ult.valor) - Number(ant.valor);
      pe.appendChild(pilulaDelta(formatar(p, Math.abs(d)), d));
    }
    c.appendChild(pe);

    // minigrafico: o detalhe que mostra sem ler numero que o parametro andou fora da faixa
    const serie = dados.testes
      .filter((t) => t.parametro === p)
      .map((t) => ({ em: new Date(t.medido_em).getTime(), v: Number(t.valor), duvida: !!t.baixa_confianca }))
      .sort((a, b) => a.em - b.em)
      .slice(-12);
    if (serie.length >= 2) c.appendChild(minigrafico(serie, r));

    if (r) {
      const pad = (Number(r.alerta_max) - Number(r.alerta_min)) * 0.25;
      const lo = Number(r.alerta_min) - pad;
      const hi = Number(r.alerta_max) + pad;
      const fr = (x) => Math.max(0, Math.min(1, (x - lo) / (hi - lo))) * 100;
      const faixa = el('div', 'faixa');
      const za = el('div', 'aviso-zona');
      za.style.left = `${fr(Number(r.alerta_min))}%`;
      za.style.width = `${fr(Number(r.alerta_max)) - fr(Number(r.alerta_min))}%`;
      faixa.appendChild(za);
      const zi = el('div', 'ideal-zona');
      zi.style.left = `${fr(Number(r.ideal_min))}%`;
      zi.style.width = `${fr(Number(r.ideal_max)) - fr(Number(r.ideal_min))}%`;
      faixa.appendChild(zi);
      if (ult) {
        const m = el('div', 'marca');
        m.style.left = `${fr(Number(ult.valor))}%`;
        m.style.background = ZONA[st];
        faixa.appendChild(m);
      }
      c.appendChild(faixa);
    }
    caixa.appendChild(c);
  });
}

function rotuloDoDia(desloc, dia) {
  if (desloc === 0) {
    // de madrugada, "Hoje" com as tarefas do dia anterior confundiria: o relogio ja virou
    if (diaDaAgenda(Date.now()).getTime() !== diaDe(Date.now()).getTime()) {
      return 'Ainda ' + dia.toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0];
    }
    return 'Hoje';
  }
  if (desloc === -1) return 'Ontem';
  if (desloc === 1) return 'Amanhã';
  if (desloc === -2) return 'Anteontem';
  return dia.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
}

function desenharHoje() {
  const caixa = $('#hoje');
  caixa.innerHTML = '';
  const agora = Date.now();
  const dia = diaDaAgenda(agora); dia.setDate(dia.getDate() + deslocDia);
  const passado = deslocDia < 0;
  const futuro = deslocDia > 0;

  const rot = $('#dia-rotulo');
  rot.textContent = rotuloDoDia(deslocDia, dia);
  rot.classList.toggle('fora', deslocDia !== 0);
  $('#dia-ant').disabled = deslocDia <= -DIAS_ATRAS;
  $('#dia-prox').disabled = deslocDia >= DIAS_FRENTE;

  const lista = ocorrenciasDoDia(dados.rotinas, dados.logs, dia, agora);
  if (!lista.length) {
    caixa.appendChild(el('div', 'vazio', passado ? 'Nada estava marcado para esse dia.' : futuro ? 'Nada marcado para esse dia.' : 'Nada para hoje.'));
    return;
  }
  // No passado, um resumo de uma linha em cima: e a pergunta que trouxe a pessoa ate aqui.
  if (passado) {
    const feitos = lista.filter((o) => estado(o) === 'feito').length;
    const faltou = lista.filter((o) => estado(o) === 'pendente' || estado(o) === 'adiado').length;
    caixa.appendChild(el('div', 'sub resumo-dia',
      faltou ? `${feitos} de ${lista.length} feitas · ${faltou} ficaram sem fazer` : `Tudo feito: ${feitos} de ${lista.length}`));
  }
  const porId = {};
  dados.produtos.forEach((p) => { porId[p.id] = p; });
  // o que falta fica em cima; o que ja foi feito desce para o fim, para nao precisar rolar atras
  const fechado = (o) => (estado(o) === 'feito' || estado(o) === 'pulado' ? 1 : 0);
  lista.sort((a, b) => fechado(a) - fechado(b) || a.due - b.due);

  lista.forEach((o) => {
    const st = estado(o);
    const resolvido = st === 'feito' || st === 'pulado';
    // sem horario ("faco quando der") so atrasa quando o dia vira, a meia-noite
    const semHora = o.rotina.com_horario === false;
    const atrasada = !resolvido && agora >= (semHora ? diaDe(o.due).getTime() + DIA_MS : o.due);
    const item = el('div', 'item');
    item.dataset.k = `${o.rotina.id}|${o.due}`;
    item.dataset.st = resolvido ? st : 'aberto';
    const [ic, cor] = areaDaRotina(o.rotina.tipo);
    item.appendChild(selo(ic, resolvido ? '#7F91AD' : cor));

    // Numa tela de 390 px nao cabe icone, coluna de hora, titulo, selo e botao: o titulo quebrava
    // em duas linhas. A hora e o estado descem para a linha de baixo, que ja existe.
    const corpo = el('div', 'corpo');
    corpo.appendChild(el('div', `titulo${resolvido ? ' feito' : ''}`, o.rotina.titulo));
    const partes = semHora ? [] : [hhmm(o.due)];
    if (o.rotina.tipo === 'tpa' && dados.tpas && dados.tpas.length) {
      const d = Math.round((diaDe(agora).getTime() - diaDe(new Date(dados.tpas[0].feita_em).getTime()).getTime()) / DIA_MS);
      partes.push(`última TPA ${d === 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`}`);
    }
    const prod = o.rotina.product_id ? porId[o.rotina.product_id] : null;
    if (o.rotina.tipo === 'dosagem' && prod) {
      const q = doseDe(prod, volume());
      if (q != null) partes.push(`${(Math.round(q * 100) / 100).toString().replace('.', ',')} ${prod.dose_unidade || ''}`.trim());
    } else if (o.rotina.tipo === 'teste' && !resolvido) {
      // o kit da semana: o que ainda falta medir hoje (medindo tudo, ela se marca sozinha)
      const medidos = medidosHoje();
      const falta = pedidosPeloTeste(o.rotina.titulo).filter((p) => !medidos.has(p));
      partes.push(falta.length ? `falta medir: ${falta.map((p) => ROTULOS[p]).join(', ')}` : 'tudo medido');
    }
    if (partes.length) corpo.appendChild(el('div', 'sub', partes.join(' · ')));
    // a instrucao inteira (as vezes 4 linhas) so aparece ao tocar na tarefa
    const instr = o.rotina.instrucao && o.rotina.instrucao.trim();
    if (instr) {
      item.classList.add('abre-detalhe');
      item.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) return;
        const d = item.querySelector('.detalhe');
        if (d) { d.remove(); return; }
        corpo.appendChild(el('div', 'detalhe', instr));
      });
    }
    // o estado sai do texto e vira pilula
    if (st === 'feito') corpo.appendChild(pilula(passado && o.log && o.log.feito_em ? `feito ${ddmm(new Date(o.log.feito_em).getTime())} ${hhmm(new Date(o.log.feito_em).getTime())}` : 'feito', ZONA.ideal));
    else if (st === 'pulado') corpo.appendChild(foiAdiada(o.log) ? pilula(o.log.observacao.replace(ADIADA_PARA, 'adiada p/'), AREA.tpa) : pilula('pulado', '#A7B6CC'));
    else if (passado) corpo.appendChild(pilula('não foi feito', ZONA.atencao));
    else if (futuro) corpo.appendChild(pilula('previsto', '#A7B6CC'));
    // pendente continua avisando, mas sem cara de cobranca: diz desde quando, em tom neutro
    else if (o.arrastada) corpo.appendChild(pilula(`desde ${ddmm(o.due)}`, '#B2A3FF'));
    else if (atrasada) corpo.appendChild(pilula(semHora ? 'desde ontem' : `desde ${hhmm(o.due)}`, '#B2A3FF'));
    item.appendChild(corpo);

    // Dia passado tambem tem botao: o caso comum e ter feito e esquecido de marcar. No futuro
    // nao, porque marcar como feito algo que ainda nao aconteceu e inventar registro.
    if (!resolvido) {
      const acoes = el('div', 'acoes-rotina');
      const b = el('button', 'mini feito-btn', passado ? 'Fiz' : 'Feito');
      b.onclick = () => marcar(o, 'feito', passado);
      if (!futuro) acoes.appendChild(b);
      // tres pontinhos: Adiar e Pular. Um toque, sem segurar (no tablet a mao esta molhada)
      const ad = el('button', 'mini mais-btn', '•••');
      ad.setAttribute('aria-label', 'Adiar ou pular');
      ad.setAttribute('aria-haspopup', 'menu');
      ad.onclick = () => menuAdiar(ad, o);
      acoes.appendChild(ad);
      item.appendChild(acoes);
    }
    caixa.appendChild(item);
  });
}

// ---------------------------------------------------------------- adiar

const ADIADA_PARA = 'Adiada para';
const ADIADA_DE = 'Adiada de';
const foiAdiada = (log) => !!log && log.status === 'pulado' && String(log.observacao || '').startsWith(ADIADA_PARA);
const dois = (n) => String(n).padStart(2, '0');

/**
 * O que gravar para adiar a ocorrencia `o` para `paraMs`. Mesma regra do tablet (domain/Routines.kt,
 * `adiar`): rotina que anda por data (por intervalo ou de uma vez) muda de data; rotina de calendario
 * fixo tem a vez original resolvida com "Adiada para ..." e ganha uma atividade de uma vez so na data
 * escolhida, com o mesmo titulo, tipo e produto. Sem horario, so o dia muda.
 */
function planoDeAdiar(o, paraMs) {
  const r = o.rotina;
  const comHora = r.com_horario !== false;
  const alvo = new Date(paraMs);
  const [hh, mm] = String(r.horario || '20:00').split(':').map(Number);
  const quando = comHora ? alvo : new Date(alvo.getFullYear(), alvo.getMonth(), alvo.getDate(), hh, mm);
  const horario = comHora ? `${dois(alvo.getHours())}:${dois(alvo.getMinutes())}` : r.horario;
  if (['a_cada_n_dias', 'a_cada_n_semanas', 'unica'].includes(r.recorrencia) && !r.junto_da_tpa) {
    return { rotina: { proxima_em: quando.toISOString(), horario } };
  }
  const dm = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
  const texto = `${ADIADA_PARA} ${dm(alvo)}${comHora ? ` ${horario}` : ''}`;
  return {
    log: { routine_id: r.id, previsto_para: new Date(o.due).toISOString(), status: 'pulado', feito_em: null, observacao: texto },
    nova: {
      titulo: r.titulo, tipo: r.tipo, product_id: r.product_id || null, equipment_id: r.equipment_id || null, recorrencia: 'unica',
      horario, com_horario: comHora, proxima_em: quando.toISOString(), ativa: true,
      instrucao: [r.instrucao && r.instrucao.trim() ? r.instrucao : null, `${ADIADA_DE} ${dm(new Date(o.due))}.`].filter(Boolean).join('\n'),
    },
  };
}

/** Atalhos de adiar, iguais no menu e na folha. Sem horario, so o dia muda. */
function atalhosDeAdiar(o) {
  const comHora = o.rotina.com_horario !== false;
  const agora = Date.now();
  const base = Math.max(agora, o.due);
  const h = new Date(o.due);
  const hoje = diaDaAgenda(agora);
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1, h.getHours(), h.getMinutes()).getTime();
  // atividade de um dia que ainda vem: "amanha" cairia nela mesma ou antes dela. Conta do dia dela
  const frente = amanha <= o.due;
  const dia1 = frente ? new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1, h.getHours(), h.getMinutes()).getTime() : amanha;
  const r1 = frente ? 'Dia seguinte' : 'Amanhã';
  return comHora ? [['30 min', base + 30 * 60000], ['1 hora', base + 60 * 60000], [r1, dia1]]
    : [[r1, dia1], [frente ? '2 dias depois' : 'Em 2 dias', dia1 + DIA_MS], [frente ? '1 semana depois' : 'Em 1 semana', dia1 + 6 * DIA_MS]];
}

/** Grava o adiamento de `o` para `quando` (ms). Devolve true se deu certo. */
async function adiarPara(o, quando) {
  const comHora = o.rotina.com_horario !== false;
  if (comHora && quando <= Date.now()) { toast('Escolha um horário daqui para a frente.', true); return false; }
  if (!comHora && diaDe(quando).getTime() < diaDaAgenda(Date.now()).getTime()) { toast('Escolha um dia de hoje em diante.', true); return false; }
  const p = planoDeAdiar(o, quando);
  ocupado(true);
  try {
    if (p.rotina) await atualizar('routines', o.rotina.id, p.rotina);
    else {
      // ja existe registro aberto da vez (adiamento antigo de 30 min)? aproveita o mesmo
      if (o.log && o.log.id && o.log.status === 'adiado') await atualizar('routine_logs', o.log.id, { status: 'pulado', feito_em: null, observacao: p.log.observacao });
      else await inserir('routine_logs', p.log);
      await inserir('routines', p.nova);
    }
    await recarregar();
    fecharFolha();
    toast(`Adiada para ${new Date(quando).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}${comHora ? ` às ${hhmm(quando)}` : ''}.`);
    return true;
  } catch (e) { toast(`Não salvou: ${e.message}`, true); return false; } finally { ocupado(false); }
}

function folhaAdiar(o) {
  abrirFolha(`Adiar: ${o.rotina.titulo}`, (c) => {
    const comHora = o.rotina.com_horario !== false;
    const h = new Date(o.due);
    const atalhos = atalhosDeAdiar(o);
    let quando = comHora ? atalhos[1][1] : atalhos[0][1];
    const ca = el('div', 'chips');
    c.appendChild(ca);
    const l = el('label', 'campo');
    l.appendChild(el('span', 'campo-rot', comHora ? 'Ou escolha o dia e a hora' : 'Ou escolha o dia'));
    const dt = document.createElement('input');
    dt.type = comHora ? 'datetime-local' : 'date';
    dt.id = 'adiar-quando';
    l.appendChild(dt);
    c.appendChild(l);
    const paraCampo = (ms) => { const d = new Date(ms); const dia = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; return comHora ? `${dia}T${dois(d.getHours())}:${dois(d.getMinutes())}` : dia; };
    const pinta = () => {
      chips(ca, atalhos.map(([r, ms]) => [String(ms), r]), String(quando), (v) => { quando = Number(v); pinta(); });
      dt.value = paraCampo(quando);
    };
    dt.onchange = () => {
      if (!dt.value) return;
      const d = comHora ? new Date(dt.value) : new Date(`${dt.value}T${dois(h.getHours())}:${dois(h.getMinutes())}`);
      if (!isNaN(d)) { quando = d.getTime(); pinta(); }
    };
    pinta();
    c.appendChild(el('div', 'sub', 'Ela sai de hoje e volta a aparecer e avisar na data escolhida.'));
    const s = el('button', 'primary', 'Adiar');
    s.id = 'adiar-confirmar';
    s.onclick = () => adiarPara(o, quando);
    c.appendChild(s);
    const pular = el('button', 'ghost texto', 'Pular esta vez (não vou fazer)');
    pular.onclick = async () => { if (await marcar(o, 'pulado')) fecharFolha(); };
    c.appendChild(pular);
  });
}

// ---------------------------------------------------------------- kit de testes

const KIT_DE = { kh: 'Aquaforest', ca: 'Aquaforest', mg: 'Aquaforest', no3: 'NYOS', po4: 'NYOS' };

/**
 * Parametros que uma rotina de teste pede, pelo titulo ("Testes: KH, Ca, Mg, salinidade, NO3 e
 * PO4" pede os seis; sem nenhum, KH, Ca e Mg). Mesma regra do tablet (Params.pedidosPeloTeste).
 */
function pedidosPeloTeste(titulo) {
  const t = String(titulo || '').toLowerCase();
  const p = [
    /\bkh\b/.test(t) && 'kh', /\bca\b|cálcio|calcio/.test(t) && 'ca', /\bmg\b|magn/.test(t) && 'mg',
    t.includes('salin') && 'salinidade', /\bno3\b|nitrato/.test(t) && 'no3', /\bpo4\b|fosfato/.test(t) && 'po4',
  ].filter(Boolean);
  return p.length ? p : ['kh', 'ca', 'mg'];
}

/** Parametros medidos no dia de hoje (qualquer leitura, inclusive a duvidosa: o teste foi feito). */
function medidosHoje() {
  const hoje = diaDe(Date.now()).getTime();
  return new Set(dados.testes.filter((t) => diaDe(new Date(t.medido_em).getTime()).getTime() === hoje).map((t) => t.parametro));
}

/**
 * Depois de salvar medicoes: a rotina de teste aberta hoje cujos parametros ja foram todos medidos
 * hoje vira "feito" sozinha, como no tablet. Devolve quantas fechou.
 */
async function fecharTestesFeitos() {
  const medidos = medidosHoje();
  const abertas = ocorrenciasDeHoje(dados.rotinas, dados.logs, Date.now())
    .filter((o) => o.rotina.tipo === 'teste' && (!o.log || o.log.status === 'adiado') && pedidosPeloTeste(o.rotina.titulo).every((p) => medidos.has(p)));
  for (const o of abertas) {
    await registrarRotina(o, 'feito', new Date().toISOString());
  }
  if (abertas.length) await recarregar();
  return abertas.length;
}

/**
 * Rotina por intervalo depois de feita (conta de hoje) ou pulada (da data prevista, ate passar de
 * hoje): a nova data. Mesma regra do tablet (domain/Routines.kt, nextAnchor). Fora do intervalo, ou
 * junto com a TPA (o banco calcula, migration 19), devolve null e nada muda.
 */
function proximaAncora(r, feito, agora = Date.now()) {
  const passo = r.junto_da_tpa ? 0 : r.recorrencia === 'a_cada_n_dias' ? (r.intervalo_n || 1) : r.recorrencia === 'a_cada_n_semanas' ? 7 * (r.intervalo_n || 1) : 0;
  if (!passo) return null;
  const hoje = diaDe(agora);
  const d = feito ? new Date(hoje) : diaDe(r.proxima_em ? new Date(r.proxima_em).getTime() : agora);
  do d.setDate(d.getDate() + passo); while (d <= hoje);
  const [h, m] = (r.horario || '20:00').split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.toISOString();
}

/** Grava o registro e avanca a data da rotina por intervalo. Se so a data falhar, diz isso. */
async function registrarRotina(o, status, feitoEm) {
  await inserir('routine_logs', { routine_id: o.rotina.id, previsto_para: new Date(o.due).toISOString(), status, feito_em: feitoEm });
  const prox = proximaAncora(o.rotina, status === 'feito');
  if (!prox) return;
  try { await atualizar('routines', o.rotina.id, { proxima_em: prox }); }
  catch (e) { throw Object.assign(new Error(`Registro salvo, mas a próxima data de "${o.rotina.titulo}" não (${e.message}). Abra a rotina e ajuste a data.`), { parcial: true }); }
}

async function marcar(o, status, retroativo = false) {
  // Marcando um dia passado, o feito e a dose ficam com o horario previsto, e nao com o de
  // agora. Uma dose de anteontem gravada como de hoje bagunca o historico e o grafico de
  // consumo, que e justamente onde se olha para entender um parametro que mexeu.
  const quando = retroativo ? new Date(o.due).toISOString() : new Date().toISOString();
  ocupado(true);
  try {
    let parcial = null;
    try { await registrarRotina(o, status, quando); } catch (e) { if (!e.parcial) throw e; parcial = e; }
    // dosagem marcada como feita tambem lanca a dose, como no tablet
    const prod = dados.produtos.find((p) => p.id === o.rotina.product_id);
    if (status === 'feito' && o.rotina.tipo === 'dosagem' && prod) {
      const q = doseDe(prod, volume());
      if (q != null) {
        await inserir('dosings', {
          dosado_em: quando,
          product_id: prod.id,
          quantidade: q,
          unidade: prod.dose_unidade || '',
        });
      }
    }
    // a linha muda na hora com o que o banco devolveu; a leitura de tudo vem por tras
    juntaLocal();
    desenharTudo();
    if (parcial) toast(parcial.message, 'parcial'); else toast(`${o.rotina.titulo}: ${status === 'feito' ? 'feito' : 'pulado'}.`);
    recarregar().catch(() => {});
    return true;
  } catch (e) {
    toast(`Não salvou: ${e.message}`, true);
    return false;
  } finally {
    ocupado(false);
  }
}

function desenharResumo() {
  const caixa = $('#resumo');
  caixa.innerHTML = '';
  const tpa = dados.tpas[0];
  const linha = (titulo, sub, ic, cor, abrir) => {
    const i = el('div', abrir ? 'item clicavel' : 'item');
    if (abrir) i.onclick = abrir;
    if (ic) i.appendChild(selo(ic, cor, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', titulo));
    if (sub) c.appendChild(el('div', 'sub', sub));
    i.appendChild(c);
    caixa.appendChild(i);
  };
  if (tpa) {
    const dias = Math.floor((Date.now() - new Date(tpa.feita_em)) / DIA_MS);
    linha(`Última TPA há ${dias} dia${dias === 1 ? '' : 's'}`, `${String(tpa.litros).replace('.', ',')} L · ${ddmm(tpa.feita_em)} · toque para corrigir`, 'tpa', AREA.tpa, () => folhaTpa(tpa));
  } else linha('Nenhuma TPA registrada', null, 'tpa', AREA.tpa);
  const d = dados.doses[0];
  if (d) {
    const p = (dados.produtosTodos || dados.produtos).find((x) => x.id === d.product_id);
    linha(`Última dose: ${p ? p.nome : 'produto'}`, `${d.quantidade == null ? '' : String(d.quantidade).replace('.', ',')} ${d.unidade || ''} · ${haQuanto(d.dosado_em)}`, 'dose', AREA.dose, () => folhaDose(d));
  }
  const n = dados.notas[0];
  if (n) {
    linha(n.texto, `nota · ${haQuanto(n.ocorrido_em)}`, 'nota', AREA.jornal, () => folhaNota(n));
  }
}

function desenharTudo() {
  const d = new Date();
  $('#hoje-data').textContent = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#tanque').textContent = (dados.tanque && dados.tanque.nome) || 'Luluco Reef';
  desenharCabecalho();
  desenharParams();
  desenharHoje();
  desenharAlim();
  desenharIaUltima();
  desenharRegistrar();
  // as outras abas vivem nos proprios arquivos (graficos.js, financas.js, relatorios.js)
  desenharGraficos();
  desenharRelTab();
  desenharFinancas();
  desenharMais();
}

function recarregar() {
  return umaLeitura(async () => {
    try { await carregar(); } catch (e) { if (grupo) grupo.leitura = true; throw e; }
    desenharTudo();
  });
}

// ---------------------------------------------------------------- salvar

const numero = (s) => {
  const v = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

/** Salinidade abreviada, como no tablet: 25 ou 1025 viram 1,025. */
function salinidade(v) {
  if (v == null) return null;
  if (v > 1.5 && v < 100) return 1 + v / 1000;
  if (v >= 100) return v / 1000;
  return v;
}

// ---------------------------------------------------------------- ligacao

function mostrarApp(logado) {
  $('#login').classList.toggle('hidden', logado);
  $('#app').classList.toggle('hidden', !logado);
  // o Cleanerson fica sabendo que o app abriu (e manda o recado, se tiver)
  if (logado) setTimeout(() => clVisita().catch(() => {}), 800);
}

const ABAS = ['painel', 'registrar', 'graficos', 'financas', 'mais'];

function abrirAba(nome) {
  ABAS.forEach((a) => {
    $(`#aba-${a}`).classList.toggle('hidden', a !== nome);
  });
  document.querySelectorAll('#abas button').forEach((b) => b.classList.toggle('ativo', b.dataset.aba === nome));
  // telas da gaveta nao tem botao na barra: a pilula some
  $('#pilula').style.opacity = document.querySelector('#abas button.ativo') ? '' : '0';
  moverPilula();
  if (typeof pintarGaveta === 'function') pintarGaveta();
  window.scrollTo(0, 0);
}

async function iniciar() {
  sessao = lerSessao();
  if (sessao && !(await renovar())) sessao = null;
  if (!sessao) { mostrarApp(false); return; }
  mostrarApp(true);
  esqueletoMostra();
  try {
    await recarregar();
    esqueletoTira(true);
    esqueletoMede();
    avisosRenovar();
    abrirAtalho();
  } catch (e) {
    if (String(e.message).includes('sessão')) { esqueletoTira(false); gravarSessao(null); mostrarApp(false); toast('Entre de novo para continuar.', true); } else esqueletoErro(e.message);
  }
}

function ligarDias() {
  // Um dia com menos tarefas encurta a pagina, e com ela rolada ate embaixo as setas fugiam do dedo.
  // A lista guarda a altura que falta para a barra do dia ficar parada no lugar.
  const mudar = (n) => {
    const barra = $('#dia-prox').parentElement, lista = $('#hoje'), y = barra.getBoundingClientRect().top;
    lista.style.minHeight = '';
    deslocDia = Math.max(-DIAS_ATRAS, Math.min(DIAS_FRENTE, n)); desenharHoje();
    const falta = barra.getBoundingClientRect().top - y;
    if (falta > 1) { lista.style.minHeight = `${lista.offsetHeight + falta}px`; window.scrollBy({ top: falta, behavior: 'instant' }); }
  };
  $('#dia-ant').onclick = () => mudar(deslocDia - 1);
  $('#dia-prox').onclick = () => mudar(deslocDia + 1);
  $('#dia-rotulo').onclick = () => mudar(0);
}

function ligar() {
  ligarDias();
  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('#login-erro').textContent = '';
    $('#login-btn').disabled = true;
    try {
      await entrar($('#email').value.trim(), $('#senha').value);
      $('#senha').value = '';
      await iniciar();
    } catch (e) {
      $('#login-erro').textContent = e.message;
    } finally {
      $('#login-btn').disabled = false;
    }
  });

  document.querySelectorAll('#abas button').forEach((b) => {
    const nome = b.dataset.aba;
    const rotulo = b.textContent;
    b.textContent = '';
    if (nome === 'registrar') {
      // o do meio e o botao grande: registrar e o que mais se faz no app
      const bola = el('span', 'registrar-bola');
      bola.appendChild(icone('registrar', 'currentColor', 26));
      b.appendChild(bola);
    } else b.appendChild(icone(nome, 'currentColor', 21));
    b.appendChild(el('span', null, rotulo));
    b.onclick = () => { fecharGaveta(); abrirAba(nome); };
  });
  ligarGaveta();
  $('#compartilhar-params').prepend(icone('compartilhar', 'currentColor', 15));
  $('#compartilhar-params').onclick = compartilharParams;
  ligarArrastoDaFolha();
  // o topo encolhe quando a pagina rola
  const cab = document.querySelector('header');
  window.addEventListener('scroll', () => cab.classList.toggle('rolou', window.scrollY > 24), { passive: true });
  $('#recarregar').textContent = '';
  $('#recarregar').appendChild(icone('recarregar', 'currentColor', 20));
  $('#recarregar').onclick = async () => { ocupado(true); try { await recarregar(); toast('Atualizado.'); } catch (e) { toast(e.message, true); } finally { ocupado(false); } };
  $('#folha-fechar').onclick = fecharFolha;
  $('#folha-fundo').onclick = fecharFolha;

  // volta do bolso: atualiza para nao mostrar dado de horas atras
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && sessao) { recarregar().catch(() => {}); clVisita().catch(() => {}); }
  });

  // a pilula so sabe onde parar depois que a barra tem largura
  requestAnimationFrame(moverPilula);
  window.addEventListener('resize', moverPilula);
  window.addEventListener('orientationchange', () => setTimeout(moverPilula, 120));

  // Versao nova: o iPhone deixa o app da Tela de Inicio dias na memoria sem recarregar. Ao abrir e
  // ao voltar do segundo plano procura sw.js novo; quando ele assume, recarrega, mas nunca com algo
  // digitado (folha aberta ou campo preenchido no Registrar): espera a proxima volta ou ficar livre.
  if ('serviceWorker' in navigator) {
    const tinha = !!navigator.serviceWorker.controller;
    let pendente = false;
    const digitando = () => !$('#folha').classList.contains('hidden')
      || [...document.querySelectorAll('#aba-registrar input[type=number], #aba-registrar input[type=text], #aba-registrar textarea')].some((i) => i.value);
    const recarregarSePuder = () => { if (pendente && !digitando() && !ocupadoAgora()) location.reload(); };
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) { pendente = true; setTimeout(recarregarSePuder, 400); } });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      recarregarSePuder();
      navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    });
    setInterval(recarregarSePuder, 30000);
  }
  iniciar();
}

/*
 * Atalhos por endereco (os botoes do widget do iPhone): #relogios, #painel, #teste, #tpa, #dose,
 * #nota. Abre a tela certa e limpa o endereco, para um recarregar nao repetir o atalho.
 */
function abrirAtalho() {
  const h = location.hash.slice(1);
  if (!h || !sessao) return;
  history.replaceState(null, '', location.pathname);
  if (h === 'relogios') { abrirRelogios(); return; }
  if (h === 'painel') { abrirAba('painel'); return; }
  // aviso de saudade no iPhone: abre direto a conversa que ele comecou
  if (h === 'cleanerson') { clVisita().catch(() => {}).then(() => { if (!clAberta()) clAbrir(); }); return; }
  if (['teste', 'tpa', 'dose', 'nota'].includes(h)) { rAba = h; abrirAba('registrar'); desenharRegistrar(true); }
}
window.addEventListener('hashchange', abrirAtalho);

/** Chamado pelo index depois que todos os scripts carregaram. */
function iniciarApp() {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar);
  else ligar();
}
