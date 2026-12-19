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
    ['ia', 'Cleanerson', 'ia', () => 'seu amigo aquarista'],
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
  // Cleanerson nao tem tela propria: abre a janelinha flutuante
  if (id === 'ia') { clAbrir(); return; }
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
      // o Cleanerson aparece com o rostinho dele
      b.appendChild(id === 'ia' ? clAvatar(34) : selo(ic, cor, 34));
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

/*
 * v1.1: a leitura automatica depois de cada teste saiu. O Lucas nao quer comentario a cada teste: o
 * Cleanerson olha os dados todo dia e fala quando algo muda de padrao. As chamadas ficam como no-op
 * para nao mexer em registrar.js e testkits.js.
 */
function iaAposTeste() {}
function desenharIaUltima() { const c = $('#ia-ultima'); if (c) c.innerHTML = ''; }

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

// ---------------------------------------------------------------- v1.1: Cleanerson
/*
 * O assistente com personalidade (spec no projeto: aquario-assistente-spec). Bolinha com o rostinho
 * dele no canto, balao quando ele tem algo a dizer e conversa no estilo WhatsApp. A conversa fica no
 * banco (assistant_messages), entao vale em qualquer aparelho e ele lembra do que ja falou.
 * Ele so grava no aquario o que o Lucas confirmar com um toque; anotacoes dele (assistant_notes) ele
 * faz sozinho, e o Lucas ve e apaga em Ajustes.
 */
const CL_NOME = 'Cleanerson';
const CL_FOTO = './cleanerson.jpg';
let clMsgs = null;          // mensagens carregadas do banco (mais antigas primeiro)
let clDigitando = false;
let clPendente = null;      // mensagem espontanea ainda nao lida
let clUltimaVisita = 0;
let clConversas = null;     // conversas (abas e historico), mais recentes primeiro
let clAtual = null;         // id da conversa aberta na janela; null = conversa nova, ainda sem mensagem
let clHistorico = false;    // mostrando a lista de conversas no lugar das mensagens
let clEditando = null;      // id da conversa com o titulo em edicao

function clAvatar(tam) {
  const i = document.createElement('img');
  i.src = CL_FOTO; i.alt = ''; i.className = 'cl-avatar';
  i.width = tam; i.height = tam;
  return i;
}

/** PATCH sem passar pelo Desfazer (marcar lida, guardar resposta de proposta). */
const clPatch = (id, campos) => api(`assistant_messages?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ ...campos, updated_at: new Date().toISOString() }) });

const clPatchConv = (id, campos) => api(`assistant_conversations?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ ...campos, updated_at: new Date().toISOString() }) });

async function clCarregarConversas() {
  clConversas = await buscar('assistant_conversations', 'deleted_at=is.null&order=updated_at.desc&limit=200') || [];
}
async function clCarregar() {
  if (!clAtual) { clMsgs = []; return; }
  const r = await buscar('assistant_messages', `deleted_at=is.null&conversa_id=eq.${clAtual}&order=created_at.desc&limit=80`);
  clMsgs = (r || []).reverse();
}
const clAbas = () => (clConversas || []).filter((c) => c.aberta);
const clTitulo = (c) => (c && c.titulo) || 'Conversa nova';

/** Troca a conversa mostrada na janela. */
async function clIrPara(id) {
  clAtual = id;
  clHistorico = false;
  clEditando = null;
  clMsgs = id ? null : [];
  clRender(true);
  if (!id) return;
  const c = (clConversas || []).find((x) => x.id === id);
  if (c && !c.aberta) { c.aberta = true; clPatchConv(id, { aberta: true }).catch(() => {}); }
  try { await clCarregar(); } catch (e) { clMsgs = []; toast(`Não carregou a conversa: ${e.message}`, true); }
  if (clAtual === id) clRender(true);
}
function clNova() { clIrPara(null); setTimeout(() => { const t = $('#ia-pergunta'); if (t) t.focus(); }, 80); }

/** Fecha a aba (a conversa continua no historico). */
async function clFecharAba(id) {
  const c = (clConversas || []).find((x) => x.id === id);
  if (!c) return;
  c.aberta = false;
  clPatchConv(id, { aberta: false }).catch(() => {});
  if (clAtual === id) { const prox = clAbas()[0]; await clIrPara(prox ? prox.id : null); } else clRender();
}
async function clApagarConversa(id) {
  if (!confirm('Apagar esta conversa? O que o Cleanerson anotou continua guardado.')) return;
  try {
    await clPatchConv(id, { deleted_at: new Date().toISOString(), aberta: false });
    clConversas = (clConversas || []).filter((x) => x.id !== id);
    if (clAtual === id) clAtual = (clAbas()[0] || {}).id || null;
    clRender();
  } catch (e) { toast(e.message, true); }
}
async function clRenomear(id, titulo) {
  const t = titulo.replace(/\s+/g, ' ').trim().slice(0, 60);
  clEditando = null;
  const c = (clConversas || []).find((x) => x.id === id);
  if (!c || !t || t === c.titulo) { clRender(); return; }
  c.titulo = t;
  clRender();
  try { await clPatchConv(id, { titulo: t }); } catch (e) { toast(`Não renomeou: ${e.message}`, true); }
}
/** Campo para renomear, no lugar do titulo. Enter ou sair do campo salva; Esc cancela. */
function clCampoTitulo(c) {
  const i = document.createElement('input');
  i.className = 'cl-renomear';
  i.value = c.titulo || '';
  i.maxLength = 60;
  i.setAttribute('enterkeyhint', 'done');
  let feito = false;
  const salvar = () => { if (feito) return; feito = true; clRenomear(c.id, i.value); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } if (e.key === 'Escape') { feito = true; clEditando = null; clRender(); } });
  i.addEventListener('blur', salvar);
  i.addEventListener('click', (e) => e.stopPropagation());
  setTimeout(() => { i.focus(); i.select(); }, 30);
  return i;
}

function clHora(isoTxt) {
  const d = new Date(isoTxt);
  const hoje = diaDe(Date.now()).getTime() === diaDe(d.getTime()).getTime();
  return hoje ? hhmm(d.getTime()) : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hhmm(d.getTime())}`;
}

/*
 * v1.1.1: a conversa e uma janelinha flutuante que sai da bolinha, e nao mais uma folha de tela
 * inteira (o Lucas achou ruim de mexer e de fechar). Fecha pela seta grande no topo, tocando de novo
 * na bolinha ou arrastando o topo para baixo. So as mensagens rolam; a caixa de escrever fica fixa
 * no pe e sobe junto com o teclado do iPhone.
 */
const clAberta = () => { const j = $('#cl-janela'); return !!j && !j.classList.contains('hidden'); };

function clMontarJanela() {
  if ($('#cl-janela')) return $('#cl-janela');
  const j = el('div');
  j.id = 'cl-janela';
  j.className = 'hidden';
  j.setAttribute('role', 'dialog');
  j.setAttribute('aria-label', `Conversa com o ${CL_NOME}`);

  const cab = el('div', 'cl-j-cab');
  cab.appendChild(clAvatar(38));
  const tx = el('div', 'cl-j-titulo');
  tx.appendChild(el('b', null, CL_NOME));
  const st = el('span', null, 'seu amigo aquarista');
  st.id = 'cl-status';
  tx.appendChild(st);
  cab.appendChild(tx);
  const hist = el('button', 'cl-j-fechar cl-j-hist');
  hist.id = 'cl-hist-btn';
  hist.setAttribute('aria-label', 'Conversas anteriores');
  hist.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  hist.onclick = () => { clHistorico = !clHistorico; clEditando = null; clRender(); };
  cab.appendChild(hist);
  const x = el('button', 'cl-j-fechar');
  x.setAttribute('aria-label', 'Fechar conversa');
  x.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  x.onclick = clFechar;
  cab.appendChild(x);
  // arrastar o topo para baixo fecha
  let y0 = null;
  cab.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; cab.setPointerCapture(e.pointerId); });
  cab.addEventListener('pointermove', (e) => { if (y0 == null) return; const dy = Math.max(0, e.clientY - y0); j.style.transform = `translateY(${dy}px)`; });
  const solta = (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; j.style.transform = ''; if (dy > 70) clFechar(); };
  cab.addEventListener('pointerup', solta);
  cab.addEventListener('pointercancel', solta);
  j.appendChild(cab);

  const abas = el('div', 'cl-abas');
  abas.id = 'cl-abas';
  j.appendChild(abas);

  const corpo = el('div', 'cl-j-corpo');
  corpo.id = 'cl-corpo';
  j.appendChild(corpo);

  const pe = el('div', 'cl-j-pe');
  const t = document.createElement('textarea');
  t.id = 'ia-pergunta';
  t.rows = 1;
  t.placeholder = 'Mensagem';
  t.setAttribute('enterkeyhint', 'send');
  t.addEventListener('input', () => { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 110)}px`; });
  t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); clEnviar(t); } });
  const b = el('button', 'cl-enviar');
  b.setAttribute('aria-label', 'Enviar');
  b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none"><path d="M5 12h13M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.onclick = () => clEnviar(t);
  pe.append(t, b);
  pe.id = 'cl-pe';
  j.appendChild(pe);
  document.body.appendChild(j);

  // Teclado do iPhone: em vez de empurrar a pagina inteira (e a barra de baixo junto), a janela
  // ocupa exatamente o espaco que sobra acima do teclado, como no WhatsApp.
  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', clAjustarTeclado);
    vv.addEventListener('scroll', clAjustarTeclado);
  }
  window.addEventListener('resize', clAjustarTeclado);
  t.addEventListener('focus', () => { clAjustarTeclado(); setTimeout(clAjustarTeclado, 80); setTimeout(clAjustarTeclado, 400); });
  // teclado fechou: a pagina volta exatamente para onde estava (antes sobrava uma faixa escura embaixo)
  t.addEventListener('blur', () => { [60, 300].forEach((ms) => setTimeout(() => { clAjustarTeclado(); if (document.documentElement.classList.contains('cl-preso')) window.scrollTo(0, 0); }, ms)); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && clAberta()) clFechar(); });
  return j;
}

let clSafeTop = null;
function clAjustarTeclado() {
  const j = $('#cl-janela');
  const vv = window.visualViewport;
  if (!j || !vv || !clAberta()) return;
  if (clSafeTop == null) {
    const sonda = el('div');
    sonda.style.cssText = 'position:fixed;top:0;height:var(--safe-t);width:1px;visibility:hidden';
    document.body.appendChild(sonda);
    clSafeTop = sonda.offsetHeight || 0;
    sonda.remove();
  }
  // Teclado aberto = a caixa de escrever esta com o foco. Nao da para medir pela altura: no iOS
  // recente a tela inteira encolhe junto com o teclado, e a diferenca de altura some.
  const foco = document.activeElement;
  const teclado = !!foco && /^(TEXTAREA|INPUT)$/.test(foco.tagName) && !!foco.closest('#cl-janela') && matchMedia('(pointer: coarse)').matches;
  document.documentElement.classList.toggle('cl-teclado', !!teclado);
  if (teclado) {
    const topo = vv.offsetTop + Math.max(clSafeTop, 8) + 4;
    j.style.top = `${topo}px`;
    j.style.bottom = 'auto';
    j.style.height = `${vv.height - (topo - vv.offsetTop) - 8}px`;
  } else {
    j.style.top = ''; j.style.bottom = ''; j.style.height = '';
  }
  const c = $('#cl-corpo'); if (c) c.scrollTop = c.scrollHeight;
}

// Com a janela aberta a pagina de tras fica parada: nao rola nem sobe com o teclado, e os campos
// dela saem da navegacao do teclado (as setinhas ^ v do iPhone ficam sem para onde ir).
let clScrollGuardado = 0;
function clPrenderPagina(prender) {
  const app = $('#app');
  const html = document.documentElement;
  if (prender) {
    if (html.classList.contains('cl-preso')) return;
    clScrollGuardado = window.scrollY;
    html.classList.add('cl-preso');
    document.body.style.top = `-${clScrollGuardado}px`;
    if (app) app.inert = true;
  } else {
    if (!html.classList.contains('cl-preso')) return;
    html.classList.remove('cl-preso', 'cl-teclado');
    document.body.style.top = '';
    if (app) app.inert = false;
    window.scrollTo(0, clScrollGuardado);
  }
}

function clAbrir() {
  fecharBalao();
  const j = clMontarJanela();
  j.classList.remove('hidden', 'saindo');
  clPrenderPagina(true);
  const b = $('#ia-bolha');
  if (b) b.classList.add('janela-aberta');
  clHistorico = false;
  clRender(true);
  (async () => {
    await clCarregarConversas();
    // recado novo: abre a conversa dele; senao fica na que estava, ou na aba mais recente
    const existe = (id) => id && clConversas.some((c) => c.id === id);
    if (clPendente && existe(clPendente.conversa_id)) clAtual = clPendente.conversa_id;
    else if (!existe(clAtual)) clAtual = (clAbas()[0] || {}).id || null;
    await clCarregar();
    clMarcarLida();
    clRender(true);
  })().catch((e) => { if (clMsgs === null) clMsgs = []; toast(`Não carregou a conversa: ${e.message}`, true); clRender(); });
}
function clFechar() {
  const j = $('#cl-janela');
  if (!j || j.classList.contains('hidden')) return;
  const t = $('#ia-pergunta'); if (t) t.blur();
  j.classList.add('saindo');
  const b = $('#ia-bolha');
  if (b) b.classList.remove('janela-aberta');
  setTimeout(() => { j.classList.add('hidden'); j.classList.remove('saindo'); j.style.top = ''; j.style.bottom = ''; j.style.height = ''; clPrenderPagina(false); }, 200);
}
const abrirAssistente = () => (clAberta() ? clFechar() : clAbrir());
// a tela "Cleanerson" da gaveta tambem so abre a janelinha
function desenharAssistente(caixa) {
  caixa.appendChild(el('div', 'sub', `A conversa com o ${CL_NOME} abre na bolinha do canto.`));
  setTimeout(clAbrir, 50);
}

function clRenderAbas() {
  const faixa = $('#cl-abas');
  if (!faixa) return;
  faixa.innerHTML = '';
  faixa.classList.toggle('hidden', clHistorico);
  const abas = clAbas();
  // a conversa nova (sem mensagem ainda) aparece como aba provisoria
  if (!clAtual) abas.unshift({ id: null, titulo: 'Conversa nova', aberta: true });
  abas.forEach((c) => {
    const ativa = c.id === clAtual;
    const aba = el('div', `cl-aba${ativa ? ' ativa' : ''}`);
    if (c.id && clEditando === c.id) aba.appendChild(clCampoTitulo(c));
    else {
      const nome = el('button', 'cl-aba-nome', clTitulo(c));
      // toque na aba ativa renomeia; nas outras, troca de conversa
      nome.onclick = () => { if (!c.id) return; if (ativa) { clEditando = c.id; clRenderAbas(); } else clIrPara(c.id); };
      aba.appendChild(nome);
      if (c.id) {
        const x = el('button', 'cl-aba-x', '×');
        x.setAttribute('aria-label', `Fechar a aba ${clTitulo(c)}`);
        x.onclick = (e) => { e.stopPropagation(); clFecharAba(c.id); };
        aba.appendChild(x);
      }
    }
    faixa.appendChild(aba);
  });
  if (clAtual || abas.length > 1) {
    const mais = el('button', 'cl-aba-nova', '+');
    mais.setAttribute('aria-label', 'Nova conversa');
    mais.onclick = clNova;
    faixa.appendChild(mais);
  }
  const at = faixa.querySelector('.cl-aba.ativa');
  if (at) at.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function clRenderHistorico(corpo) {
  const topo = el('div', 'cl-hist-topo');
  topo.appendChild(el('b', null, 'Conversas'));
  const nova = el('button', 'mini', '+ Nova conversa');
  nova.onclick = clNova;
  topo.appendChild(nova);
  corpo.appendChild(topo);
  if (clConversas === null) { corpo.appendChild(el('div', 'esq-linha')); return; }
  if (!clConversas.length) { corpo.appendChild(el('div', 'sub', 'Nenhuma conversa ainda.')); return; }
  clConversas.forEach((c) => {
    const linha = el('div', `cl-hist-linha${c.id === clAtual ? ' ativa' : ''}`);
    const tx = el('div', 'cl-hist-tx');
    if (clEditando === c.id) tx.appendChild(clCampoTitulo(c));
    else {
      tx.appendChild(el('div', 'cl-hist-nome', clTitulo(c)));
      tx.appendChild(el('div', 'sub', `${clHora(c.updated_at)}${c.aberta ? ' · aba aberta' : ''}`));
      tx.onclick = () => clIrPara(c.id);
    }
    linha.appendChild(tx);
    const ren = el('button', 'cl-hist-acao', '✎');
    ren.setAttribute('aria-label', 'Renomear');
    ren.onclick = () => { clEditando = c.id; clRender(); };
    const del = el('button', 'cl-hist-acao', '×');
    del.setAttribute('aria-label', 'Apagar conversa');
    del.onclick = () => clApagarConversa(c.id);
    linha.append(ren, del);
    corpo.appendChild(linha);
  });
}

function clRender(rolarAoFim) {
  const corpo = $('#cl-corpo');
  if (!corpo) return;
  const st = $('#cl-status');
  if (st) st.textContent = clDigitando ? 'digitando…' : 'seu amigo aquarista';
  const hb = $('#cl-hist-btn'); if (hb) hb.classList.toggle('ligado', clHistorico);
  const pe = $('#cl-pe'); if (pe) pe.classList.toggle('hidden', clHistorico);
  clRenderAbas();
  corpo.innerHTML = '';
  if (clHistorico) { clRenderHistorico(corpo); return; }
  if (clMsgs === null) { for (let i = 0; i < 3; i++) corpo.appendChild(el('div', 'esq-linha')); return; }
  if (!clMsgs.length) {
    const primeira = !(clConversas || []).length;
    corpo.appendChild(clBalaoMsg({ de: 'cleanerson', texto: primeira ? 'E aí, Lucas! Sou o Cleanerson. Fico de olho no aquário com você: pode me perguntar qualquer coisa, me contar o que comprou ou pedir para mudar uma rotina.' : 'Conversa nova! Manda aí 🦐', created_at: new Date().toISOString() }));
  }
  clMsgs.forEach((m) => {
    const sep = separarPropostas(m.texto);
    corpo.appendChild(clBalaoMsg({ ...m, texto: sep.texto }));
    sep.propostas.forEach((p, j) => {
      const plano = planoDaProposta(p);
      if (!plano) return;
      const cx = el('div', 'proposta');
      cx.appendChild(el('div', null, plano[0]));
      const feitas = m.acoes_feitas || {};
      if (feitas[j]) cx.appendChild(pilula(feitas[j] === 'feito' ? 'feito' : 'recusado', feitas[j] === 'feito' ? ZONA.ideal : '#7F91AD'));
      else {
        const linha = el('div', 'linha-botoes');
        const sim = el('button', 'primary', 'Confirmar');
        sim.onclick = async () => {
          ocupado(true);
          try {
            await plano[1]();
            m.acoes_feitas = { ...feitas, [j]: 'feito' };
            await clPatch(m.id, { acoes_feitas: m.acoes_feitas });
            await recarregar(); clRender(); toast('Feito.');
          } catch (e) { toast(`Não salvou: ${e.message}`, true); } finally { ocupado(false); }
        };
        const nao = el('button', null, 'Não');
        nao.onclick = () => { m.acoes_feitas = { ...feitas, [j]: 'recusado' }; clPatch(m.id, { acoes_feitas: m.acoes_feitas }).catch(() => {}); clRender(); };
        linha.append(sim, nao);
        cx.appendChild(linha);
      }
      corpo.appendChild(cx);
    });
  });
  if (clDigitando) {
    const d = el('div', 'cl-linha cl-dele');
    d.appendChild(clAvatar(26));
    const b = el('div', 'cl-msg cl-digitando');
    for (let i = 0; i < 3; i++) b.appendChild(el('span'));
    d.appendChild(b);
    corpo.appendChild(d);
  }
  if (rolarAoFim) corpo.scrollTop = corpo.scrollHeight;
}
const iaRedesenhar = (rolarAoFim) => clRender(rolarAoFim);
const assistenteNaFolha = clAberta;

function clBalaoMsg(m) {
  const dele = m.de !== 'lucas';
  const linha = el('div', `cl-linha ${dele ? 'cl-dele' : 'cl-meu'}`);
  if (dele) linha.appendChild(clAvatar(26));
  const b = el('div', 'cl-msg');
  b.appendChild(dele ? clFormatar(m.texto) : el('div', 'cl-texto', m.texto));
  b.appendChild(el('div', 'cl-hora', clHora(m.created_at)));
  linha.appendChild(b);
  return linha;
}

/**
 * Resposta dele em paragrafos, com **negrito** e listas curtas ("- item"). O texto e escapado antes:
 * so esses tres formatos viram HTML.
 */
function clFormatar(texto) {
  const caixa = el('div', 'cl-texto cl-fmt');
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(?!\s)(.+?)\*(?=\s|$|[.,!?])/g, '$1<i>$2</i>');
  String(texto || '').replace(/\r/g, '').split(/\n{2,}/).forEach((bloco) => {
    const linhas = bloco.split('\n').filter((l) => l.trim());
    if (!linhas.length) return;
    let ul = null;
    let p = null;
    linhas.forEach((l) => {
      const item = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/.exec(l);
      if (item) {
        if (!ul) { ul = document.createElement('ul'); caixa.appendChild(ul); p = null; }
        const li = document.createElement('li');
        li.innerHTML = inline(item[1]);
        ul.appendChild(li);
      } else {
        ul = null;
        const limpa = l.replace(/^#+\s*/, '');
        if (!p) { p = document.createElement('p'); caixa.appendChild(p); p.innerHTML = inline(limpa); }
        else p.innerHTML += `<br>${inline(limpa)}`;
      }
    });
  });
  return caixa;
}

async function clEnviar(t) {
  const q = t.value.trim();
  if (!q || clDigitando) return;
  t.value = '';
  t.style.height = '';
  (clMsgs = clMsgs || []).push({ de: 'lucas', texto: q, created_at: new Date().toISOString() });
  clDigitando = true;
  clMarcarLida();
  clRender(true);
  try {
    const daConversa = clAtual;
    const j = await ia('conversa', { texto: q, conversa_id: clAtual });
    if (j.conversa) {
      clConversas = [j.conversa, ...(clConversas || []).filter((c) => c.id !== j.conversa.id)];
      if (clAtual === daConversa) clAtual = j.conversa.id;
    }
    if (j.mensagem && clAtual === (j.conversa ? j.conversa.id : daConversa)) clMsgs.push(j.mensagem);
    if (j.notas && j.notas.length) toast(`${CL_NOME} anotou: ${j.notas[0]}${j.notas.length > 1 ? ` (+${j.notas.length - 1})` : ''}`);
  } catch (e) {
    clMsgs.push({ de: 'cleanerson', texto: semChave(e.message) ? 'Ainda não estou ligado: falta a chave da API do Claude.' : `Ops, travei aqui (${e.message}). Tenta de novo?`, created_at: new Date().toISOString() });
  } finally { clDigitando = false; clRender(true); }
}

/** Abriu a conversa: o recado pendente conta como lido. */
function clMarcarLida() {
  if (!clPendente) return;
  const id = clPendente.id;
  clPendente = null;
  clPintarBolha();
  fecharBalao();
  clPatch(id, { lida_em: new Date().toISOString() }).catch(() => {});
}

// ---------------------------------------------------------------- bolinha e balao

function ligarBolhaIa() {
  if ($('#ia-bolha')) return;
  const b = el('button');
  b.id = 'ia-bolha';
  b.setAttribute('aria-label', CL_NOME);
  b.appendChild(clAvatar(54));
  // com a janela aberta, a bolinha vira a seta de fechar
  const seta = el('span', 'cl-seta');
  seta.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  b.appendChild(seta);
  b.appendChild(el('span', 'cl-ponto'));
  b.onclick = abrirAssistente;
  document.body.appendChild(b);
}

function clPintarBolha() {
  const b = $('#ia-bolha');
  if (b) b.classList.toggle('tem-recado', !!clPendente);
}

function fecharBalao() {
  const v = $('#cl-balao');
  if (!v) return;
  v.classList.add('saindo');
  setTimeout(() => v.remove(), 220);
}
/** Balao saindo da bolinha. `texto` null = tres pontinhos (ele esta escrevendo). */
function mostrarBalao(texto) {
  let v = $('#cl-balao');
  if (!v) {
    v = el('div');
    v.id = 'cl-balao';
    document.body.appendChild(v);
  }
  v.className = '';
  v.innerHTML = '';
  const cab = el('div', 'cl-balao-cab');
  cab.appendChild(el('b', null, CL_NOME));
  const x = el('button', 'ghost', '×');
  x.setAttribute('aria-label', 'Fechar');
  x.onclick = (e) => { e.stopPropagation(); fecharBalao(); };
  cab.appendChild(x);
  v.appendChild(cab);
  if (texto == null) {
    const d = el('div', 'cl-digitando');
    for (let i = 0; i < 3; i++) d.appendChild(el('span'));
    v.appendChild(d);
  } else {
    const limpo = separarPropostas(texto).texto.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\n{2,}/g, ' ');
    v.appendChild(el('div', 'cl-balao-texto', limpo));
    v.appendChild(el('div', 'cl-balao-acao', 'Toque para responder'));
  }
  v.onclick = abrirAssistente;
}

/**
 * Visita: avisa o servidor que o app abriu (e o que o Cleanerson usa para saber se o Lucas sumiu).
 * Se ele tiver recado, o balao sobe. Sumido ha 2 dias ou mais, os tres pontinhos aparecem enquanto
 * ele escreve. No maximo uma visita a cada 20 minutos.
 */
async function clVisita() {
  if (!sessao || Date.now() - clUltimaVisita < 20 * 60_000) return;
  clUltimaVisita = Date.now();
  let antes = 0;
  try { antes = Number(localStorage.getItem('cl_visita') || 0); localStorage.setItem('cl_visita', String(Date.now())); } catch (_) { /* sem storage: sem pontinhos */ }
  const sumiu = antes && Date.now() - antes >= 2 * DIA_MS;
  let respondeu = false;
  if (sumiu) setTimeout(() => { if (!respondeu && !assistenteNaFolha()) mostrarBalao(null); }, 900);
  try {
    const j = await ia('abrir');
    clPendente = j && j.mensagem && !j.mensagem.lida_em ? j.mensagem : null;
  } catch (_) { clPendente = null; }
  respondeu = true;
  clPintarBolha();
  if (clPendente && !assistenteNaFolha()) setTimeout(() => mostrarBalao(clPendente.texto), sumiu ? 0 : 1200);
  else if (sumiu) fecharBalao();
}

// ---------------------------------------------------------------- anotacoes (em Ajustes)

async function desenharNotasCleanerson(caixa) {
  caixa.appendChild(el('h3', null, `O que o ${CL_NOME} anotou`));
  caixa.appendChild(el('div', 'sub', 'Ele anota sozinho o que aprende conversando. Apague o que estiver errado.'));
  const lista = el('div', 'card');
  lista.appendChild(el('div', 'esq-linha'));
  caixa.appendChild(lista);
  let notas = [];
  try { notas = await buscar('assistant_notes', 'deleted_at=is.null&order=created_at.desc&limit=200') || []; } catch (e) { lista.innerHTML = ''; lista.appendChild(el('div', 'sub', `Não carregou: ${e.message}`)); return; }
  lista.innerHTML = '';
  if (!notas.length) { lista.appendChild(el('div', 'sub', 'Nada anotado ainda.')); return; }
  const apagar = async (ids) => {
    const agora = new Date().toISOString();
    await api(`assistant_notes?id=in.(${ids.join(',')})`, { method: 'PATCH', body: JSON.stringify({ deleted_at: agora, updated_at: agora }) });
  };
  notas.forEach((n) => {
    const l = el('div', 'linha-cheia cl-nota');
    l.appendChild(el('div', null, n.texto));
    const x = el('button', 'ghost', '×');
    x.setAttribute('aria-label', 'Apagar anotação');
    x.onclick = async () => { try { await apagar([n.id]); l.remove(); } catch (e) { toast(e.message, true); } };
    l.appendChild(x);
    lista.appendChild(l);
  });
  const tudo = el('button', 'mini', 'Limpar tudo');
  tudo.onclick = async () => {
    if (!confirm(`Apagar todas as anotações do ${CL_NOME}?`)) return;
    try { await apagar(notas.map((n) => n.id)); lista.innerHTML = ''; lista.appendChild(el('div', 'sub', 'Nada anotado ainda.')); } catch (e) { toast(e.message, true); }
  };
  caixa.appendChild(tudo);
}
