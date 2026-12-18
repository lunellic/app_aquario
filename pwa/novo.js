/*
 * v1.0 (18/12/2026): o que o redesign trouxe de novo, num arquivo so.
 *
 * - Gaveta: o menu de tudo que nao cabe na barra de baixo (Inicio, Registrar e Financas).
 * - Folha que fecha arrastando para baixo.
 * - Roleta: escolher numero girando, igual ao tablet, no lugar de digitar.
 * - Alimentacao: um toque em "Alimentei", com a racao escolhida na roleta. Vira registro do Jornal
 *   (events, tipo alimentacao), que o tablet ja sincroniza: nada mudou no banco.
 * - Icone por tipo de animal e foto opcional.
 * - Assistente: analise depois do teste e conversa, pela Edge Function `assistant`.
 */
'use strict';

// ---------------------------------------------------------------- icones novos

Object.assign(ICONES, {
  certo: 'M5 12.5l4.5 4.5L19 7.5',
  menu: 'M4 7h16M4 12h16M4 17h11',
  rotinas: 'M9.5 6.5h10M9.5 12h10M9.5 17.5h10M4 6.5l1.2 1.2 2.1-2.2M4 12l1.2 1.2 2.1-2.2M4.5 17.5h1.6',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  calc: 'M6 3.5h12v17H6zM8.5 6.5h7v3h-7zM9 13h.01M12 13h.01M15 13h.01M9 16.5h.01M12 16.5h.01M15 16.5h.01',
  produtos: 'M10 3.5h4M10.5 3.5v3L8 9v10.5h8V9l-2.5-2.5v-3M8 13h8',
  alimentar: 'M7.5 9h9l-1.2 11h-6.6zM9 9l.8-3.5h4.4L15 9M11 3.5h2M10.5 13.5h.01M13.5 15h.01M11.5 17h.01',
  ia: 'M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
  compartilhar: 'M12 3.5v11M8 7.5l4-4 4 4M5.5 11.5v8h13v-8',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  // animais: um desenho por tipo, no lugar da estrela igual para todos
  lps: 'M12 20.5V14M12 14 8.5 10.5M12 14l3.5-3.5M12 14V7.5M5.5 10.5c.9-1.6 3.1-1.6 4 0M14.5 10.5c.9-1.6 3.1-1.6 4 0M9.8 7.5c.9-1.8 3.5-1.8 4.4 0',
  sps: 'M12 20.5V13M12 13 8 9V4.5M12 13l4-5V4.5M8 9 5 7M16 8l3-2M12 16.5l-3-2',
  mole: 'M12 20.5v-4.5M12 16c-1.5-1-2-3-3.5-3.5S6 11 5.5 9M12 16c1.5-1 2-3 3.5-3.5S18 11 18.5 9M12 16c-.6-2-1.6-3.5-1.1-6s1.6-3 1.1-5M12 16c.6-1.8 1.8-3 1.6-5.2',
  zoa: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 9.5V4.5M12 14.5v5M9.5 12h-5M14.5 12h5M10.2 10.2 6.8 6.8M13.8 13.8l3.4 3.4M13.8 10.2l3.4-3.4M10.2 13.8l-3.4 3.4',
  peixe: 'M3.5 12c2.5-3.8 6.5-5.5 10.5-4 2.2.8 3.8 2.3 4.5 4-.7 1.7-2.3 3.2-4.5 4-4 1.5-8-.2-10.5-4zM18.5 12l2.5-3v6zM7.5 11.3h.01',
  invertebrado: 'M18.5 6c-4-1-8.5 1-9.5 5-.7 2.8 1 5.5 4 6l-1.5 2.5M9 11 5 9.5M9.5 9 6 6.5M13 17l3.5 1.5M18.5 6l1.5-2M18.5 6l2.5.5',
  anemona: 'M7 20h10M8 20c0-3 1-5 4-5s4 2 4 5M12 15V9.5M9 15c-2-1-3.5-3-3.5-5.5M15 15c2-1 3.5-3 3.5-5.5M10.3 15c-1-2-1.5-4-1-6M13.7 15c1-2 1.5-4 1-6M12 9.5c-.8-2-.8-4 0-5.5',
});

// ---------------------------------------------------------------- gaveta

const GAVETA = [
  [null, [
    ['painel', 'Início', 'painel', () => 'parâmetros e tarefas de hoje'],
    ['registrar', 'Registrar', 'registrar', () => 'teste, TPA, dose, alimentação'],
    ['financas', 'Finanças', 'financas', () => 'caixinha, gastos e compras'],
  ]],
  ['Aquário', [
    ['jornal', 'Jornal', 'nota', () => 'tudo que foi registrado'],
    ['rotinas', 'Rotinas', 'rotinas', () => `${typeof rotinasLigadas === 'function' ? rotinasLigadas() : dados.rotinas.length} ligadas · lista e calendário`],
    ['graficos', 'Relatórios e gráficos', 'graficos', () => 'para mandar e para entender'],
    ['aquario', 'Aquário', 'animal', () => { const n = dados.habitantes.filter((h) => h.status === 'ativo').reduce((a, h) => a + (h.quantidade || 0), 0); return `${n} habitante${n === 1 ? '' : 's'}`; }],
    ['saude', 'Saúde e quarentena', 'saude', () => { const n = dados.casos.filter((c) => !c.fechado_em).length; return n ? `${n} caso${n === 1 ? '' : 's'} em aberto` : 'nenhum caso aberto'; }],
  ]],
  ['Ferramentas', [
    ['ia', 'Assistente', 'ia', () => 'pergunte sobre o aquário'],
    ['sal', 'Calculadoras', 'calc', () => 'sal, correção e dip'],
    ['relogios', 'Alarmes e timers', 'timer', () => 'tocam no tablet'],
    ['produtos', 'Produtos', 'produtos', () => `${dados.produtos.length} na lista`],
    ['equipamentos', 'Equipamentos', 'manutencao', () => `${dados.equipamentos.filter((e) => e.ativo).length} em uso`],
    ['ajustes', 'Ajustes', 'ajustes', () => 'faixas, avisos, volume e exportar'],
  ]],
];
const CORES_GAVETA = { painel: AREA.painel, registrar: '#B2A3FF', financas: AREA.financas, graficos: AREA.relatorio, calc: AREA.calc, ia: '#B2A3FF', produtos: AREA.dose, ajustes: AREA.ajustes, rotinas: AREA.painel };

/** Onde a pessoa esta agora, no vocabulario da gaveta. */
function lugarAtual() {
  const a = abaAtual();
  return a === 'mais' ? (mAba || 'mais') : a;
}

/** Vai para um destino da gaveta (ou de um atalho). */
function irPara(id) {
  fecharGaveta();
  if (['painel', 'registrar', 'financas', 'graficos'].includes(id)) { abrirAba(id); return; }
  if (id === 'rotinas') rotVista = 'lista';
  mAba = id;
  abrirAba('mais');
  desenharMais();
}

function pintarGaveta() {
  const g = $('#gaveta-corpo');
  if (!g) return;
  g.innerHTML = '';
  const cab = el('div', 'gaveta-cab');
  const img = document.createElement('img');
  img.src = 'icon-192.png';
  img.alt = '';
  cab.appendChild(img);
  const t = el('div');
  t.appendChild(el('div', 'gaveta-nome', (dados.tanque && dados.tanque.nome) || 'Luluco Reef'));
  t.appendChild(el('div', 'sub', new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })));
  cab.appendChild(t);
  g.appendChild(cab);
  const onde = lugarAtual();
  GAVETA.forEach(([grupo, itens]) => {
    if (grupo) g.appendChild(el('div', 'gaveta-grupo', grupo));
    itens.forEach(([id, nome, ic, sub]) => {
      const b = el('button', `gaveta-item${onde === id ? ' ativo' : ''}`);
      b.dataset.dest = id;
      const cor = CORES_GAVETA[ic] || M_CORES[id] || AREA.ajustes;
      b.appendChild(selo(ic, cor, 34));
      const tx = el('span');
      tx.appendChild(document.createTextNode(nome));
      let resumo = '';
      try { resumo = sub(); } catch (_) { /* dado ainda nao carregou */ }
      tx.appendChild(el('small', null, resumo));
      b.appendChild(tx);
      b.onclick = () => irPara(id);
      g.appendChild(b);
    });
  });
}

function abrirGaveta() {
  pintarGaveta();
  const g = $('#gaveta');
  g.setAttribute('aria-hidden', 'false');
  g.classList.add('aberta');
}
function fecharGaveta() {
  const g = $('#gaveta');
  if (!g) return;
  g.classList.remove('aberta');
  g.setAttribute('aria-hidden', 'true');
}

function ligarGaveta() {
  ligarBolhaIa();
  const b = $('#menu-btn');
  b.appendChild(icone('menu', 'currentColor', 22));
  b.onclick = () => ($('#gaveta').classList.contains('aberta') ? fecharGaveta() : abrirGaveta());
  $('#gaveta-fundo').onclick = fecharGaveta;
  // arrastar a gaveta para a esquerda fecha
  const corpo = $('#gaveta-corpo');
  let x0 = null;
  corpo.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  corpo.addEventListener('touchend', (e) => { if (x0 != null && e.changedTouches[0].clientX - x0 < -60) fecharGaveta(); x0 = null; }, { passive: true });
  // e puxar da borda esquerda da tela abre
  let borda = null;
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; borda = t.clientX < 18 && !folhaAberta() ? t.clientX : null; }, { passive: true });
  document.addEventListener('touchend', (e) => { if (borda != null && e.changedTouches[0].clientX - borda > 70) abrirGaveta(); borda = null; }, { passive: true });
}

// ---------------------------------------------------------------- folha: fechar arrastando

function ligarArrastoDaFolha() {
  const f = $('#folha');
  const corpo = $('#folha-corpo');
  let y0 = null;
  let dy = 0;
  let t0 = 0;
  const pega = (e) => {
    // so pela alca e pelo titulo: arrastar no meio do formulario e rolar o formulario
    if (!e.target.closest('.folha-alca, .folha-topo') || e.target.closest('button')) return;
    y0 = e.clientY; dy = 0; t0 = performance.now();
    f.classList.add('arrastando');
    corpo.setPointerCapture && corpo.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.clientY - y0);
    f.style.setProperty('--arrasto', `${dy}px`);
  };
  const solta = () => {
    if (y0 == null) return;
    const vel = dy / Math.max(1, performance.now() - t0);
    y0 = null;
    f.classList.remove('arrastando');
    if (dy > 110 || vel > 0.6) fecharFolha();
    else f.style.removeProperty('--arrasto');
  };
  corpo.addEventListener('pointerdown', pega);
  corpo.addEventListener('pointermove', move);
  corpo.addEventListener('pointerup', solta);
  corpo.addEventListener('pointercancel', solta);
}

// ---------------------------------------------------------------- roleta

/**
 * Roleta vertical: gira, encaixa no do meio. `rotulos` e o texto de cada posicao.
 * Devolve { el, ir(i), indice() }. `aoMudar(i)` e chamado quando para num valor novo.
 * `ativa` = false comeca apagada (ainda nao escolhido): o primeiro toque ou giro ativa.
 */
function roleta(rotulos, inicial, aoMudar, opcoes = {}) {
  const ROLETA_H = opcoes.compacta ? 32 : 44;
  const cx = el('div', `roleta${opcoes.compacta ? ' compacta' : ''}`);
  const lista = el('div', 'roleta-lista');
  cx.appendChild(lista);
  if (opcoes.unidade) cx.appendChild(el('span', 'roleta-un', opcoes.unidade));
  let atual = Math.max(0, Math.min(rotulos.length - 1, inicial));
  let ativa = opcoes.ativa !== false;
  if (!ativa) cx.classList.add('apagada');
  // so desenha uma janela em volta do atual quando a lista e enorme (a de magnesio tem 200 itens)
  rotulos.forEach((r, i) => {
    const it = el('div', 'roleta-item', r);
    it.onclick = () => { ativar(); vaiPara(i, true); };
    lista.appendChild(it);
  });
  const pinta = () => {
    const filhos = lista.children;
    for (let i = Math.max(0, atual - 4); i < Math.min(filhos.length, atual + 5); i++) filhos[i].classList.toggle('meio', i === atual);
  };
  const ativar = (calado) => {
    if (ativa) return;
    ativa = true;
    cx.classList.remove('apagada');
    if (aoMudar && !calado) aoMudar(atual);
  };
  // posicao mudada pelo codigo (o "Usar" do guia do kit): o valor exato fica no campo, a roleta so
  // vai para o mais perto, sem trocar o valor pelo degrau dela
  let peloCodigo = false;
  const vaiPara = (i, suave) => {
    lista.scrollTo({ top: i * ROLETA_H, behavior: suave && !semMov() ? 'smooth' : 'auto' });
  };
  let fim = null;
  // ate a posicao inicial ser aplicada, o encaixe do navegador rola sozinho para o primeiro item:
  // esses eventos nao sao o dedo do Lucas e nao podem trocar o valor
  let posicionada = false;
  lista.addEventListener('scroll', () => {
    if (!posicionada) return;
    const i = Math.max(0, Math.min(rotulos.length - 1, Math.round(lista.scrollTop / ROLETA_H)));
    if (i !== atual) {
      const antes = lista.children[atual];
      if (antes) antes.classList.remove('meio');
      atual = i;
      pinta();
    }
    clearTimeout(fim);
    fim = setTimeout(() => { if (peloCodigo) { peloCodigo = false; return; } if (ativa && aoMudar) aoMudar(atual); }, 90);
  }, { passive: true });
  lista.addEventListener('pointerdown', () => { peloCodigo = false; ativar(); });
  lista.addEventListener('touchstart', () => { peloCodigo = false; ativar(); }, { passive: true });
  // A posicao inicial so vale com a roleta visivel: escondida (folha ainda fechada, aba de tras) o
  // navegador ignora o scrollTop e ela abria no zero. Espera ela ganhar altura.
  pinta();
  const posiciona = () => { lista.scrollTop = atual * ROLETA_H; pinta(); setTimeout(() => { posicionada = true; }, 60); };
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { if (lista.clientHeight > 0) { ro.disconnect(); posiciona(); } });
    ro.observe(lista);
  } else requestAnimationFrame(posiciona);
  return {
    el: cx,
    ir(i) {
      const novo = Math.max(0, Math.min(rotulos.length - 1, i));
      ativar(true);
      if (posicionada && Math.round(lista.scrollTop / ROLETA_H) !== novo) peloCodigo = true;
      atual = novo;
      lista.scrollTop = atual * ROLETA_H;
      pinta();
    },
    indice: () => atual,
    ativa: () => ativa,
    apagar() { ativa = false; cx.classList.add('apagada'); },
  };
}

/** Faixa e passo de cada parametro: os mesmos da roleta do tablet (Wheel.kt). */
function valoresDaRoleta(p) {
  const [lo, hi, passo] = { kh: [0, 15, 0.05], ca: [0, 800, 5], mg: [0, 2000, 10], salinidade: [1.0, 1.035, 0.001], no3: [0, 50, 0.5], po4: [0, 1, 0.01] }[p] || [0, 100, 1];
  const n = Math.round((hi - lo) / passo);
  return Array.from({ length: n + 1 }, (_, i) => Math.round((lo + i * passo) * 10000) / 10000);
}

/**
 * Roleta de um parametro, ligada ao campo de texto que o resto do codigo ja usa para salvar. Comeca
 * no ultimo valor medido, apagada: girar marca como medido, e so entao o campo ganha valor.
 */
function roletaDoParametro(p, campoTexto, inicial) {
  const vals = valoresDaRoleta(p);
  const perto = (v) => vals.reduce((m, x, i) => (Math.abs(x - v) < Math.abs(vals[m] - v) ? i : m), 0);
  const ini = inicial != null ? perto(inicial) : Math.floor(vals.length / 2);
  const cx = el('div');
  const cab = el('div', 'roleta-cab');
  const dica = el('span', 'dica-roleta', 'gire para marcar');
  const limpar = el('button', 'limpar-roleta hidden', 'limpar');
  limpar.type = 'button';
  cab.append(dica, limpar);
  const marcada = (sim) => { dica.classList.toggle('hidden', sim); limpar.classList.toggle('hidden', !sim); };
  const r = roleta(vals.map((v) => formatar(p, v)), ini, (i) => {
    campoTexto.value = String(vals[i]).replace('.', ',');
    campoTexto.dispatchEvent(new Event('input', { bubbles: true }));
    marcada(true);
  }, { unidade: UNIDADES[p] || (p === 'salinidade' ? 'SG' : ''), ativa: false });
  limpar.onclick = (e) => { e.preventDefault(); campoTexto.value = ''; r.apagar(); marcada(false); };
  cx.append(cab, r.el);
  // valor que ja estava no campo (recarga com algo escolhido): a roleta mostra ele marcado
  if (campoTexto.value) { const v = numero(campoTexto.value); if (v != null) { r.ir(perto(p === 'salinidade' ? salinidade(v) : v)); marcada(true); } }
  return { el: cx, ir: (v) => { r.ir(perto(v)); marcada(true); }, roleta: r };
}

// ---------------------------------------------------------------- alimentacao

const RACOES = ['Vitalis flocos', 'Vitalis grãos', 'TDO Extra Small', 'Artêmia'];
const QTDS = [['padrao', 'Padrão'], ['menos', 'Menos'], ['mais', 'Mais']];
const ALIM_RE = /^Alimentei: (.+?)(?: \((mais|menos)\))?$/;

/** Alimentacoes registradas (mais novas primeiro): { em, racao, qtd, nota }. */
function alimentacoes() {
  return (dados.notas || [])
    .filter((n) => n.tipo === 'alimentacao' && !n.deleted_at)
    .map((n) => { const m = ALIM_RE.exec(String(n.texto || '')); return { em: new Date(n.ocorrido_em).getTime(), racao: m ? m[1] : n.texto, qtd: m ? (m[2] || 'padrao') : 'padrao', nota: n }; })
    .sort((a, b) => b.em - a.em);
}

let alimRacao = null;
let alimQtd = 'padrao';
function lembraRacao() {
  if (alimRacao) return alimRacao;
  try { alimRacao = localStorage.getItem('luluco_racao'); } catch (_) { /* ok */ }
  if (!RACOES.includes(alimRacao)) alimRacao = (alimentacoes()[0] || {}).racao;
  if (!RACOES.includes(alimRacao)) alimRacao = RACOES[0];
  return alimRacao;
}

/** O cartao de alimentacao: hoje, a roleta das racoes, padrao/mais/menos e o botao. */
function cartaoAlimentacao(caixa) {
  const card = el('div', 'card card-alim');
  const topo = el('div', 'alim-topo');
  topo.appendChild(selo('alimentar', AREA.animal, 36));
  const tx = el('div');
  tx.appendChild(el('div', 'titulo', 'Alimentação'));
  const hoje = diaDe(Date.now()).getTime();
  const deHoje = alimentacoes().filter((a) => diaDe(a.em).getTime() === hoje).reverse();
  // ja alimentou: a linha fica verde, para bater o olho e saber (cinza nao dizia nada)
  tx.appendChild(el('div', deHoje.length ? 'alim-hoje feita' : 'alim-hoje', deHoje.length
    ? `Hoje: ${deHoje.map((a) => `${hhmm(a.em)} ${a.racao}${a.qtd !== 'padrao' ? ` (${a.qtd})` : ''}`).join(' · ')}`
    : 'Ainda não alimentou hoje.'));
  topo.appendChild(tx);
  card.appendChild(topo);

  const linha = el('div', 'alim-linha');
  const r = roleta(RACOES, RACOES.indexOf(lembraRacao()), (i) => { alimRacao = RACOES[i]; try { localStorage.setItem('luluco_racao', alimRacao); } catch (_) { /* ok */ } }, { compacta: true });
  linha.appendChild(r.el);
  const b = el('button', 'alimentei', 'Alimentei');
  b.id = 'alimentei';
  b.prepend(icone('certo', 'currentColor', 24));
  b.onclick = () => alimentar(RACOES[r.indice()], alimQtd);
  linha.appendChild(b);
  card.appendChild(linha);

  const q = el('div');
  segmentado(q, QTDS, alimQtd, (v) => { alimQtd = v; desenharAlim(); });
  card.appendChild(q);
  caixa.appendChild(card);
}

async function alimentar(racao, qtd) {
  const texto = `Alimentei: ${racao}${qtd !== 'padrao' ? ` (${qtd})` : ''}`;
  ocupado(true);
  try {
    await inserir('events', { ocorrido_em: new Date().toISOString(), tipo: 'alimentacao', texto });
    alimQtd = 'padrao';
    await recarregar();
    toast(`Alimentação registrada: ${racao}.`);
  } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
}

function desenharAlim() {
  const c = $('#alim');
  if (!c) return;
  c.innerHTML = '';
  cartaoAlimentacao(c);
}

// ---------------------------------------------------------------- compartilhar os parametros

/** Gera o "ultimo teste" no formato do WhatsApp e abre o compartilhar do iPhone (ou copia). */
async function compartilharParams() {
  const txt = montarUltimoRegistro(['params']);
  if (!txt) { toast('Nenhuma medição para mandar.', true); return; }
  if (navigator.share) {
    try { await navigator.share({ text: txt }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  await copiarTexto(txt);
}

// ---------------------------------------------------------------- animais: icone por tipo e foto

const ANIMAL_TIPO = {
  LPS: ['lps', '#F0A267'], SPS: ['sps', '#5FD1E8'], mole: ['mole', '#C9A2F5'], zoa: ['zoa', '#F27FB6'],
  peixe: ['peixe', '#6AA8FF'], invertebrado: ['invertebrado', '#F2C14E'], anemona: ['anemona', '#E9798A'], alga: ['mole', '#8FD14F'],
};
function tipoDoAnimal(h) {
  if (h.tipo === 'coral') return ANIMAL_TIPO[h.categoria] || ANIMAL_TIPO.LPS;
  return ANIMAL_TIPO[h.tipo] || ['animal', AREA.animal];
}

/** Quadradinho do habitante: a foto dele, se tiver; senao o desenho do tipo, na cor do tipo. */
function seloAnimal(h, tamanho = 40) {
  const [ic, cor] = tipoDoAnimal(h);
  const b = el('span', 'selo-animal');
  b.style.width = `${tamanho}px`;
  b.style.height = `${tamanho}px`;
  b.style.background = `${cor}1F`;
  b.style.border = `1px solid ${cor}40`;
  b.appendChild(icone(ic, cor, Math.round(tamanho * 0.62)));
  if (h.foto_path) fotoUrl(h.foto_path).then((u) => { if (!u) return; const img = document.createElement('img'); img.src = u; img.alt = ''; b.innerHTML = ''; b.appendChild(img); }).catch(() => {});
  return b;
}

const fotosCache = new Map();
/** URL local de uma foto do bucket privado (baixa com o token do usuario). */
function fotoUrl(path) {
  if (!fotosCache.has(path)) {
    fotosCache.set(path, (async () => {
      if (!sessao) return null;
      const r = await fetch(`${CONFIG.url}/storage/v1/object/authenticated/fotos/${path}`, { headers: { apikey: CONFIG.key, Authorization: `Bearer ${sessao.access}` } });
      if (!r.ok) return null;
      return URL.createObjectURL(await r.blob());
    })().catch(() => null));
  }
  return fotosCache.get(path);
}

function meuId() {
  try { return JSON.parse(atob(sessao.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub || null; } catch (_) { return null; }
}

/** Reduz a foto no proprio celular (lado maior 1280 px, JPEG) antes de subir. */
function reduzirFoto(arquivo) {
  return new Promise((ok, falha) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => (b ? ok(b) : falha(new Error('não deu para ler a foto'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('não deu para ler a foto')); };
    img.src = url;
  });
}

/** Escolher ou tirar foto do habitante: sobe para fotos/<usuario>/<id>.jpg e grava o caminho. */
function escolherFoto(h) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const uid = meuId();
    if (!uid) { toast('Entre de novo para mandar foto.', true); return; }
    ocupado(true);
    try {
      const blob = await reduzirFoto(f);
      const id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now());
      const path = `${uid}/${id}.jpg`;
      const r = await fetch(`${CONFIG.url}/storage/v1/object/fotos/${path}`, {
        method: 'POST',
        headers: { apikey: CONFIG.key, Authorization: `Bearer ${sessao.access}`, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
        body: blob,
      });
      if (!r.ok) throw new Error(`foto: ${r.status}`);
      fotosCache.set(path, Promise.resolve(URL.createObjectURL(blob)));
      await atualizar('livestock', h.id, { foto_path: path });
      await recarregar();
      fecharFolha();
      toast('Foto salva.');
    } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
  };
  inp.click();
}

/** Foto no alto da ficha do habitante, e o botao de por ou trocar. */
function fotoNaFicha(c, h) {
  if (h.foto_path) {
    const img = document.createElement('img');
    img.className = 'foto-ficha';
    img.alt = h.nome_popular || '';
    fotoUrl(h.foto_path).then((u) => { if (u) img.src = u; else img.remove(); });
    c.prepend(img);
  }
  const b = el('button', 'ghost texto', h.foto_path ? 'Trocar a foto' : 'Adicionar foto (opcional)');
  b.prepend(icone('camera', 'currentColor', 18));
  b.style.display = 'inline-flex';
  b.style.gap = '8px';
  b.style.justifyContent = 'center';
  b.onclick = () => escolherFoto(h);
  c.appendChild(b);
}

// ---------------------------------------------------------------- assistente

let iaChat = [];          // [{ de: 'eu'|'ia', texto, propostas }]
let iaUltima = null;      // { texto, em } da ultima analise depois de um teste
let iaOcupado = false;

/** Chamada a Edge Function `assistant`, com o token do usuario. */
async function ia(action, extra = {}, repetir = true) {
  if (sessao && sessao.expira && Date.now() > sessao.expira - 60000) await renovar();
  if (!sessao) throw new Error('sem sessão');
  const r = await fetch(`${CONFIG.url}/functions/v1/assistant`, {
    method: 'POST',
    headers: { apikey: CONFIG.key, Authorization: `Bearer ${sessao.access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...extra }),
  });
  if (r.status === 401 && repetir && await renovar()) return ia(action, extra, false);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `erro ${r.status}`);
  return j;
}

/** Sem a chave da Anthropic configurada a funcao responde isso: o app nao insiste nem incomoda. */
const semChave = (m) => /ANTHROPIC_API_KEY/.test(String(m || ''));

/** Depois de salvar teste: pede a leitura do consultor. Nunca trava o salvar. */
function iaAposTeste() {
  if (iaOcupado) return;
  iaOcupado = true;
  iaUltima = { texto: null, em: Date.now(), carregando: true };
  desenharIaUltima();
  ia('consultor').then((j) => {
    iaUltima = j && j.texto ? { texto: j.texto, em: Date.now() } : null;
  }).catch((e) => {
    iaUltima = semChave(e.message) ? null : { erro: e.message, em: Date.now() };
  }).finally(() => { iaOcupado = false; desenharIaUltima(); });
}

function desenharIaUltima() {
  const c = $('#ia-ultima');
  if (!c) return;
  c.innerHTML = '';
  if (!iaUltima) return;
  const card = el('div', 'card ia-card');
  const cab = el('div', 'linha-cheia');
  const rot = el('span', 'ia-rotulo');
  rot.appendChild(icone('ia', 'currentColor', 14));
  rot.appendChild(document.createTextNode('Leitura do assistente'));
  cab.appendChild(rot);
  const x = el('button', 'ghost', '×');
  x.setAttribute('aria-label', 'Dispensar');
  x.onclick = () => { iaUltima = null; desenharIaUltima(); };
  cab.appendChild(x);
  card.appendChild(cab);
  if (iaUltima.carregando) card.appendChild(el('div', 'esq-linha'));
  else if (iaUltima.erro) card.appendChild(el('div', 'sub', `Não deu para analisar agora: ${iaUltima.erro}`));
  else {
    card.appendChild(el('div', 'ia-texto', iaUltima.texto));
    const b = el('button', 'mini', 'Conversar sobre isso');
    b.onclick = () => { iaChat.push({ de: 'ia', texto: iaUltima.texto }); irPara('ia'); };
    card.appendChild(b);
  }
  c.appendChild(card);
}

/**
 * Propostas que vieram na resposta, num bloco ```acoes [...]```. O assistente nunca grava sozinho:
 * cada proposta vira um cartao com Confirmar, e so o toque do Lucas grava.
 */
function separarPropostas(texto) {
  const m = /```acoes\s*([\s\S]*?)```/.exec(texto || '');
  if (!m) return { texto: texto || '', propostas: [] };
  let p = [];
  try { p = JSON.parse(m[1]); } catch (_) { p = []; }
  return { texto: (texto.slice(0, m.index) + texto.slice(m.index + m[0].length)).trim(), propostas: Array.isArray(p) ? p : [] };
}

const PROD_TIPOS = ['suplemento', 'aditivo', 'tratamento', 'midia_filtrante', 'outro'];
const PROD_UN = ['gotas', 'ml', 'g', 'colher', 'outra'];

/** Descreve e aplica uma proposta. Devolve [descricao, aplicar] ou null se nao der para aplicar. */
function planoDaProposta(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.tipo === 'adicionar_produto' && p.nome) {
    const linha = {
      nome: String(p.nome).slice(0, 80), marca: p.marca ? String(p.marca).slice(0, 60) : null,
      tipo: PROD_TIPOS.includes(p.tipo_produto) ? p.tipo_produto : 'suplemento',
      dose_quantidade: Number.isFinite(Number(p.dose_quantidade)) ? Number(p.dose_quantidade) : null,
      dose_unidade: PROD_UN.includes(p.dose_unidade) ? p.dose_unidade : null,
      dose_base_litros: Number(p.dose_base_litros) > 0 ? Number(p.dose_base_litros) : null,
      observacao: p.observacao ? String(p.observacao).slice(0, 400) : null, ativo: true,
    };
    const dose = linha.dose_quantidade != null ? ` · dose da bula ${String(linha.dose_quantidade).replace('.', ',')} ${linha.dose_unidade || ''}${linha.dose_base_litros ? ` para ${linha.dose_base_litros} L` : ''}` : ' · sem dose (confira na bula)';
    return [`Adicionar o produto ${linha.nome}${linha.marca ? ` (${linha.marca})` : ''}${dose}`, () => inserir('products', linha)];
  }
  if (p.tipo === 'editar_rotina' && p.rotina_id && p.campos && typeof p.campos === 'object') {
    const r = (dados.rotinasTodas || dados.rotinas).find((x) => x.id === p.rotina_id);
    if (!r) return null;
    const ok = ['titulo', 'horario', 'dias_semana', 'intervalo_n', 'ativa', 'instrucao', 'com_horario'];
    const campos = {};
    Object.keys(p.campos).forEach((k) => { if (ok.includes(k)) campos[k] = p.campos[k]; });
    if (!Object.keys(campos).length) return null;
    const desc = Object.entries(campos).map(([k, v]) => `${k.replace('_', ' ')}: ${Array.isArray(v) ? v.join(',') : v}`).join('; ');
    return [`Mudar a rotina "${r.titulo}": ${desc}`, () => atualizar('routines', r.id, campos)];
  }
  return null;
}

function desenharAssistente(caixa) {
  caixa.appendChild(el('div', 'sub', 'Ele lê os últimos 30 dias de testes, doses, TPAs, alimentação e rotinas. Primeiro sugere ajustar o que você já faz; comprar algo só se isso não resolver. Nada é gravado sem você confirmar.'));
  const chat = el('div', 'chat');
  if (!iaChat.length) chat.appendChild(el('div', 'msg ia', 'Pode perguntar. Ex.: "comprei o Red Sea Coral Pro, como uso?" ou "muda a troca do perlon para a cada 4 dias".'));
  iaChat.forEach((m, i) => {
    chat.appendChild(el('div', `msg ${m.de}`, m.texto));
    (m.propostas || []).forEach((p, j) => {
      const plano = planoDaProposta(p);
      if (!plano) return;
      const cx = el('div', 'proposta');
      cx.appendChild(el('div', null, plano[0]));
      if (m.feitas && m.feitas[j]) cx.appendChild(pilula(m.feitas[j], ZONA.ideal));
      else {
        const linha = el('div', 'linha-botoes');
        const sim = el('button', 'primary', 'Confirmar');
        sim.onclick = async () => {
          ocupado(true);
          try { await plano[1](); m.feitas = { ...(m.feitas || {}), [j]: 'feito' }; await recarregar(); iaRedesenhar(); toast('Feito.'); } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
        };
        const nao = el('button', null, 'Não');
        nao.onclick = () => { m.feitas = { ...(m.feitas || {}), [j]: 'recusado' }; iaRedesenhar(); };
        linha.append(sim, nao);
        cx.appendChild(linha);
      }
      chat.appendChild(cx);
    });
    if (i === iaChat.length - 1 && iaOcupado) chat.appendChild(el('div', 'esq-linha'));
  });
  caixa.appendChild(chat);
  const ent = el('div', 'chat-entrada');
  const t = document.createElement('textarea');
  t.id = 'ia-pergunta';
  t.rows = 1;
  t.placeholder = 'Escreva sua pergunta';
  const b = el('button', 'primary', 'Enviar');
  b.onclick = async () => {
    const q = t.value.trim();
    if (!q || iaOcupado) return;
    iaChat.push({ de: 'eu', texto: q });
    t.value = '';
    iaOcupado = true;
    iaRedesenhar();
    try {
      const historico = iaChat.slice(-10).map((m) => ({ de: m.de, texto: m.texto }));
      const j = await ia('chat', { historico });
      const { texto, propostas } = separarPropostas(j.texto || '');
      iaChat.push({ de: 'ia', texto: texto || 'Sem resposta.', propostas });
    } catch (e) {
      iaChat.push({ de: 'ia', texto: semChave(e.message) ? 'O assistente ainda não está ligado: falta a chave da API do Claude (veja o passo a passo que mandei no chat).' : `Não deu para responder: ${e.message}` });
    } finally { iaOcupado = false; iaRedesenhar(true); }
  };
  ent.append(t, b);
  caixa.appendChild(ent);
}


// ---------------------------------------------------------------- v1.0.1: bolinha do assistente
/*
 * Pedido do Lucas: o assistente com acesso facil, numa bolinha no canto como a do Financeiro e a da
 * Agenda. Ela abre a conversa numa folha que sobe de baixo, em qualquer tela; a tela "Assistente" da
 * gaveta continua existindo.
 */
function assistenteNaFolha() {
  const f = $('#folha');
  return f && !f.classList.contains('hidden') && $('#folha-titulo').textContent === 'Assistente';
}
function iaRedesenhar(rolarAoFim) {
  if (assistenteNaFolha()) {
    const c = $('#folha-conteudo');
    c.innerHTML = '';
    desenharAssistente(c);
    const corpo = $('#folha-corpo');
    if (rolarAoFim) corpo.scrollTop = corpo.scrollHeight;
    return;
  }
  desenharMais();
  if (rolarAoFim) window.scrollTo(0, document.body.scrollHeight);
}
function abrirAssistente() {
  abrirFolha('Assistente', desenharAssistente);
  const corpo = $('#folha-corpo');
  corpo.scrollTop = corpo.scrollHeight;
  setTimeout(() => { const t = $('#ia-pergunta'); if (t) t.focus(); }, 350);
}
function ligarBolhaIa() {
  if ($('#ia-bolha')) return;
  const b = el('button');
  b.id = 'ia-bolha';
  b.setAttribute('aria-label', 'Assistente');
  b.appendChild(icone('ia', 'currentColor', 26));
  b.onclick = abrirAssistente;
  document.body.appendChild(b);
}
