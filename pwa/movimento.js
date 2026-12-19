/*
 * Movimento com funcao, no iPhone.
 *
 * Nada aqui e enfeite solto: cada peca responde a uma pergunta de quem esta usando. Gravou? (certo
 * desenhado) Errei, da para voltar? (aviso com Desfazer) Para onde foi a linha? (ela dobra) Quanto
 * falta? (o botao vira a barra, com progresso de verdade). Quem pediu para reduzir movimento nos
 * Ajustes do iPhone recebe a troca simples.
 *
 * Carrega por ultimo: as telas continuam nos proprios arquivos e chamam as funcoes daqui na hora.
 */
'use strict';

const semMov = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const svgHtml = (txt, cls) => { const s = el('span', cls); s.innerHTML = txt; s.setAttribute('aria-hidden', 'true'); return s; };

// ---------------------------------------------------------------- o certo que se desenha

const CERTO = '<svg viewBox="0 0 24 24"><circle class="c" pathLength="1" cx="12" cy="12" r="10"/><path class="s" pathLength="1" d="m7.4 12.5 3.2 3.1 6-6.7"/></svg>';
const ERRO = '<svg viewBox="0 0 24 24"><path class="s" pathLength="1" d="M12 3.8 2.8 19.6h18.4z"/><path class="s" pathLength="1" d="M12 10v4.2M12 16.9v.1"/></svg>';
/** Simbolo de certo (circulo que fecha e traco) ou de erro (triangulo: nunca o mesmo desenho so com outra cor). */
const simbolo = (erro) => svgHtml(erro ? ERRO : CERTO, `cks${erro ? ' er' : ''} des`);

// ---------------------------------------------------------------- gravacoes com volta

/**
 * Tudo que o app grava entre ocupado(true) e o aviso vira um grupo, com o valor de antes. O Desfazer
 * daquele aviso devolve so aquele grupo. Apagar no app e sempre logico (deleted_at), entao da para
 * voltar de verdade, e o tablet recebe a volta pela sincronizacao como qualquer mudanca.
 */
const ONDE = {
  water_tests: () => dados.testes, water_changes: () => dados.tpas, dosings: () => dados.doses, events: () => dados.notas,
  finance_entries: () => dados.financas, shopping_items: () => dados.compras, health_cases: () => dados.casos, health_entries: () => dados.entradas,
  species_info: () => dados.fichas, livestock: () => dados.habitantes, equipment: () => dados.equipamentos, products: () => dados.produtosTodos,
  routines: () => dados.rotinasTodas, routine_logs: () => dados.logs, param_ranges: () => Object.values(dados.ranges),
  tank_config: () => (dados.tanque ? [dados.tanque] : []), alarms: () => dados.alarmes,
};
let grupo = null;
let gravando = false; // desfazendo: as gravacoes da volta nao viram outro grupo
const historico = [];
const novoGrupo = () => ({ ops: [], leitura: false, pos: (dados.rotinasTodas || []).filter((r) => r.depois_da_tpa).map((r) => [r.id, r.proxima_em, r.ativa]) });
const acha = (tabela, id) => { const l = ONDE[tabela] && ONDE[tabela](); return l && l.find((x) => x.id === id); };

/** Valor de antes dos campos que vao mudar. null = nao da para voltar (ex.: timer). */
function antesDe(tabela, id, campos) {
  const linha = acha(tabela, id);
  if (!linha || 'parar_toque_em' in campos) return null;
  return Object.fromEntries(Object.keys(campos).map((k) => [k, linha[k] === undefined ? null : linha[k]]));
}
function anota(tipo, tabela, linhas, antes) {
  escritas += 1;
  if (!grupo || gravando) return;
  (Array.isArray(linhas) ? linhas : [linhas]).filter(Boolean).forEach((linha) => grupo.ops.push({ tipo, tabela, id: linha.id, linha, antes }));
  progresso();
}
const temVolta = (g) => !!g && g.ops.length > 0 && g.ops.every((o) => o.id && ONDE[o.tabela] && (o.tipo === 'novo' || o.antes));
/** Se o mesmo registro mudou depois, desfazer este apagaria a mudanca mais nova: o botao sai. */
function aindaVale(g) {
  const i = historico.indexOf(g);
  return i >= 0 && !g.desfeito && !historico.slice(i + 1).some((h) => !h.desfeito && h.ops.some((o) => g.ops.some((p) => p.tabela === o.tabela && p.id === o.id)));
}
/** Poe nos dados da tela o que o banco acabou de devolver, sem esperar a leitura de tudo. */
function juntaLocal() {
  (grupo ? grupo.ops : []).forEach((o) => {
    const l = ONDE[o.tabela] && ONDE[o.tabela]();
    if (!l) return;
    const ja = l.find((x) => x.id === o.id);
    if (ja) Object.assign(ja, o.linha); else l.unshift(o.linha);
  });
}

async function desfazer(g) {
  if (!aindaVale(g) || g.voltando || ocN) return;
  g.voltando = true;
  ocupado(true);
  gravando = true;
  try {
    for (const o of g.ops.slice().reverse()) await atualizar(o.tabela, o.id, o.tipo === 'novo' ? { deleted_at: new Date().toISOString() } : o.antes);
    await recarregar();
    // marcar uma TPA faz o banco empurrar os testes do dia seguinte; a volta traz a data junto
    if (g.ops.some((o) => o.tabela === 'routine_logs' || o.tabela === 'water_changes')) {
      const depois = historico.slice(historico.indexOf(g) + 1);
      let mexeu = false;
      for (const [id, em, ativa] of g.pos) {
        const r = acha('routines', id);
        if (!r || r.proxima_em === em || depois.some((h) => h.ops.some((o) => o.id === id || o.tabela === 'water_changes' || (o.tabela === 'routine_logs' && o.linha.status === 'feito' && (acha('routines', o.linha.routine_id) || {}).tipo === 'tpa')))) continue;
        await atualizar('routines', id, { proxima_em: em, ativa });
        mexeu = true;
      }
      if (mexeu) await recarregar();
    }
    g.desfeito = true;
    gravando = false;
    toast('Desfeito.');
    if (folhaRefaz && folhaAberta()) folhaRefaz();
  } catch (e) {
    gravando = false;
    toast(`Não desfez: ${e.message}`, true);
  } finally {
    gravando = false;
    g.voltando = false;
    ocupado(false);
    avPinta();
  }
}

// ---------------------------------------------------------------- avisos em pilha

const av = { l: [], g: [], ab: false, T: 0, ate: 0 };
const folhaAberta = () => !$('#folha').classList.contains('hidden');

/** Gravando, lendo, com menu aberto ou com um Desfazer na tela: hora ruim para trocar de versao. */
const ocupadoAgora = () => ocN > 0 || !!mn.b || av.l.some((a) => a.bt && !a.bt.hidden);

/** Aviso rapido. Sucesso leva o Desfazer do que acabou de ser gravado; erro diz o que falhou. */
function toast(msg, erro) {
  let txt = String(msg == null ? '' : msg);
  const g = grupo && grupo.ops.length ? grupo : null;
  if (g) {
    historico.push(g);
    if (historico.length > 40) historico.shift();
    grupo = novoGrupo();
    if (erro) {
      // gravou e so a leitura falhou: dizer "nao salvou" faria a pessoa gravar de novo
      if (g.leitura) { erro = false; txt = 'Gravado, mas a tela não atualizou. Toque em recarregar.'; }
      else if (erro !== 'parcial') txt += ' Uma parte foi gravada.';
      if (!g.leitura) recarregar().catch(() => {});
    }
  }
  const ult = av.l[0];
  if (!g && !erro && ult && !ult.erro && performance.now() - ult.em < 80) { ult.tx.textContent = txt; ult.txt = txt; avPinta(); return; }
  const igual = av.l.find((a) => a.txt === txt && !a.g && !g);
  if (igual) avTira(igual, true);
  const a = { txt, erro: !!erro, g: temVolta(g) ? g : null, em: performance.now() };
  a.resta = a.g ? 8000 : erro ? 5200 : 2000 + txt.length * 28;
  const e = el('div', `av${erro ? ' er' : ''}`);
  e.setAttribute('role', erro ? 'alert' : 'status');
  e.appendChild(simbolo(erro));
  a.tx = el('span', 'av-tx', txt);
  e.appendChild(a.tx);
  if (a.g) {
    a.bt = el('button', 'av-d', 'Desfazer');
    a.bt.type = 'button';
    a.bt.onclick = (ev) => { ev.stopPropagation(); trabalhaEm(a.bt); desfazer(a.g).then(() => { if (a.g.desfeito) avTira(a); }); };
    e.appendChild(a.bt);
  }
  const x = el('button', 'av-x', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Fechar aviso');
  x.onclick = (ev) => { ev.stopPropagation(); avTira(a); };
  e.appendChild(x);
  a.el = e;
  $('#toast').appendChild(e);
  av.l.unshift(a);
  while (av.l.length > 5) avTira([...av.l].reverse().find((y, i, t) => i < t.length - 1 && !y.g) || av.l[av.l.length - 1]);
  avPinta();
  if (!av.T) av.T = setInterval(avTique, 200);
}
function avTira(a, seco) {
  av.g = av.g.filter((y) => y !== a);
  const i = av.l.indexOf(a);
  if (i < 0) return;
  av.l.splice(i, 1);
  if (seco || semMov()) a.el.remove();
  else { a.el.classList.add('sai'); setTimeout(() => a.el.remove(), 240); }
  if (av.l.length < 2) av.ab = false;
  avPinta();
}
/** O que esta atras nao conta o tempo, senao um Desfazer sumiria sem ninguem ter visto. */
function avTique() {
  if (!av.l.length) { clearInterval(av.T); av.T = 0; return; }
  if (document.hidden) return;
  if (av.ab) { if (Date.now() > av.ate) { av.ab = false; avPinta(); } return; }
  av.l.filter((a, i) => i === 0 || !a.g).forEach((a) => { if (!(a.g && a.g.voltando)) a.resta -= 200; });
  av.l.filter((a) => a.resta <= 0).forEach((a) => avTira(a));
}
function avPinta() {
  const cx = $('#toast');
  const alto = folhaAberta();
  cx.className = `avs${alto ? ' alto' : ''}${av.ab ? ' ab' : ''}`;
  const s = alto ? 1 : -1;
  let y = 0;
  av.l.forEach((a, i) => {
    if (a.bt) a.bt.hidden = !aindaVale(a.g) && !a.g.voltando;
    const h = a.el.offsetHeight;
    a.el.style.zIndex = 10 - i;
    a.el.style.setProperty('--y', `${av.ab ? s * y : s * Math.min(i, 3) * 9}px`);
    a.el.style.setProperty('--s', av.ab ? 1 : 1 - Math.min(i, 3) * 0.05);
    a.el.style.setProperty('--o', av.ab || i < 3 ? 1 : 0);
    a.el.classList.toggle('tras', !av.ab && i > 0);
    a.el.inert = !av.ab && i > 0;
    y += h + 8;
  });
  const n = $('#av-n');
  n.hidden = av.l.length < 2 || av.ab;
  n.textContent = `${av.l.length} avisos`;
  n.className = alto ? 'alto' : '';
  if (av.l[0]) n.style.setProperty('--h', `${av.l[0].el.offsetHeight + Math.min(av.l.length - 1, 2) * 9 + 8}px`);
}
const avAbre = () => { if (av.l.length > 1) { av.ab = true; av.ate = Date.now() + 7000; avPinta(); } };
/** Formulario aberto: o aviso com volta espera, para nao desfazer por baixo do que se esta editando. */
function avGuarda() {
  av.l.filter((a) => a.g).forEach((a) => { av.l.splice(av.l.indexOf(a), 1); a.el.remove(); av.g.push(a); });
  avPinta();
}
function avVolta() {
  // so os dois mais novos, e por pouco tempo: aviso antigo voltando a cada folha fechada so atrapalha
  const l = av.g.filter((a) => aindaVale(a.g) && performance.now() - a.em < 45000).sort((a, b) => b.em - a.em).slice(0, 2);
  av.g = [];
  l.forEach((a) => { a.resta = Math.max(a.resta, 5000); av.l.push(a); $('#toast').appendChild(a.el); });
  avPinta();
  if (av.l.length && !av.T) av.T = setInterval(avTique, 200);
}

// ---------------------------------------------------------------- folha (abrir e fechar)

let folhaRefaz = null; // telas de consulta (caso de saude) se redesenham depois de um Desfazer
function folhaMudou(aberta) {
  folhaRefaz = null;
  if (!aberta) { avVolta(); return; }
  avPinta();
  setTimeout(() => { if (folhaAberta() && !folhaRefaz) avGuarda(); }, 0);
}

// ---------------------------------------------------------------- o botao vira a barra de progresso

let ocN = 0;
let alvoOc = null; // { el, html } do botao que esta trabalhando
let ultClique = null;
let ultT = 0;
const prog = { feitas: 0, conta: false, real: 0, t0: 0, tic: null };
/** De onde partiu a acao, quando o botao tocado some (menu, linha deslizada, segurar). */
function trabalhaEm(b) { ultClique = b; ultT = Date.now(); }

/**
 * Antes uma cortina cobria a tela inteira a cada gravacao. Agora trabalha so o botao tocado, e o
 * resto continua rolando. Um segundo toque em gravar e ignorado ate terminar (ver o clique la embaixo).
 */
function ocupado(on) {
  if (on) {
    ocN += 1;
    if (ocN > 1) return;
    grupo = novoGrupo();
    prog.feitas = 0;
    const b = ultClique && ultClique.isConnected && Date.now() - ultT < 20000 && !ultClique.closest('#abas') ? ultClique : $('#fio');
    ultClique = null;
    b.style.removeProperty('--p');
    b.classList.add('trab0');
    void b.offsetWidth; // o recorte parte do botao inteiro
    b.classList.add('trab');
    b.setAttribute('aria-busy', 'true');
    alvoOc = b;
    document.body.classList.add('ocupado');
    // A barra anda sozinha, devagar, enquanto espera (ate ~90%); o progresso real so a empurra
    // para frente. Antes ela so mexia quando uma leitura terminava e parecia travada.
    prog.real = 0;
    prog.t0 = performance.now();
    clearInterval(prog.tic);
    prog.tic = setInterval(pintarProgresso, 90);
    pintarProgresso();
    return;
  }
  ocN = Math.max(0, ocN - 1);
  if (ocN) return;
  if (grupo && grupo.ops.length) historico.push(grupo);
  grupo = null;
  document.body.classList.remove('ocupado');
  clearInterval(prog.tic);
  prog.tic = null;
  const b = alvoOc;
  alvoOc = null;
  if (!b) return;
  b.removeAttribute('aria-busy');
  if (b.style.getPropertyValue('--p')) b.style.setProperty('--p', 1);
  setTimeout(() => {
    if (alvoOc === b) return;
    b.classList.remove('trab');
    b.style.removeProperty('--p');
    setTimeout(() => { if (alvoOc !== b) b.classList.remove('trab0'); }, 380);
  }, semMov() ? 0 : 180);
}
/** Progresso real: o que ja foi gravado mais as leituras que ja chegaram, sobre o total. */
function progresso(leitura) {
  if (!alvoOc) return;
  if (leitura) { if (!prog.conta) return; prog.feitas += 1; }
  const ops = grupo ? grupo.ops.length : 0;
  prog.real = Math.min(1, (ops + prog.feitas) / (ops + LEITURAS));
  pintarProgresso();
}
function pintarProgresso() {
  if (!alvoOc) return;
  const t = (performance.now() - prog.t0) / 1000;
  const sozinha = 0.9 * (1 - Math.exp(-t / 1.6));
  alvoOc.style.setProperty('--p', Math.max(prog.real, sozinha).toFixed(3));
}
const LEITURAS = 16;

/** Gravou no meio de uma leitura? O que ela trouxe ja esta velho: a linha marcada voltaria a aparecer aberta. */
let escritas = 0;
const leituraVelha = (v) => v !== escritas;

/** Uma leitura por vez: quem pede no meio de outra espera uma nova, que ja traz a propria gravacao. */
let lendo = null;
let proxLeitura = null;
function umaLeitura(fazer) {
  const roda = () => { prog.conta = ocN > 0; prog.feitas = 0; lendo = fazer().finally(() => { lendo = null; }); return lendo; };
  if (!lendo) return roda();
  if (!proxLeitura) proxLeitura = lendo.catch(() => {}).then(() => { proxLeitura = null; return roda(); });
  return proxLeitura;
}

// ---------------------------------------------------------------- linhas que dobram e abrem

/*
 * As telas se redesenham inteiras. Em volta do desenho tira-se uma foto das linhas (data-k): a que
 * sumiu fica como fantasma e dobra, a que chegou abre, a que virou "feito" desenha o certo. Se a tela
 * mudou de assunto (outra aba, outro filtro, outro dia), nada disso roda.
 */
const ln = { n: 0, tela: '', fan: new Map(), abre: new Map(), certo: new Map(), pend: false, T: 0 };
const CURVA = 'cubic-bezier(.2,.8,.2,1)';
const abaAtual = () => (document.querySelector('#abas button.ativo') || { dataset: {} }).dataset.aba;
const telaAgora = () => JSON.stringify([abaAtual(), deslocDia, rAba, fAba, fMesOffset, fDetalhe, mAba, jFiltro, jBusca, habHistorico, habClasse, habOrdem, habBusca, agMes, agDia, rBuscaAnimal]);
function listaDe(e) {
  const ul = e.parentElement;
  if (ul.dataset.l || ul.id) return ul.dataset.l || ul.id;
  let p = ul.previousElementSibling;
  while (p && p.tagName !== 'H3') p = p.previousElementSibling;
  return p ? p.textContent.split(' · ')[0] : '';
}
function fotoLinhas() {
  const m = new Map();
  const ant = new Map();
  document.querySelectorAll(`#aba-${abaAtual()} .item[data-k]`).forEach((e) => {
    if (e.closest('.fan')) return;
    const l = listaDe(e);
    const k = `${l}|${e.dataset.k}`;
    m.set(k, { el: e, l, h: e.offsetHeight, y: e.getBoundingClientRect().top, st: e.dataset.st, ant: ant.get(l) || null });
    ant.set(l, k);
  });
  return m;
}
const perto = (y) => y > -300 && y < window.innerHeight + 200;
/** Ha gesto, menu ou busca no meio? Um dado que chega sozinho espera, senao fecharia na cara. */
const ocupadoComGesto = () => !!(ds || dsG || mn.b || segN || (document.activeElement && document.activeElement.type === 'search'));
function emVolta(nome) {
  const orig = window[nome];
  window[nome] = function desenho(...args) {
    if (nome === 'desenharTudo' && !grupo && !gravando && ocupadoComGesto()) {
      ln.pend = true;
      if (!ln.T) ln.T = setInterval(() => { if (!ocupadoComGesto()) { clearInterval(ln.T); ln.T = 0; ln.pend = false; window.desenharTudo(); } }, 250);
      return undefined;
    }
    ln.n += 1;
    const antes = ln.n === 1 ? fotoLinhas() : null;
    try { if (antes) dsTira(); return orig.apply(this, args); } finally {
      ln.n -= 1;
      if (antes) { const t = telaAgora(); const mesma = t === ln.tela; ln.tela = t; depoisLinhas(antes, mesma); }
    }
  };
}
function limpaLinhas() { ln.fan.forEach((f) => { f.a.cancel(); f.w.remove(); }); ln.fan.clear(); ln.abre.clear(); ln.certo.clear(); }

function poeFantasma(k, f, agora) {
  let p = f.ant;
  let alvo = null;
  while (p && !alvo) { const q = agora.get(p); const z = ln.fan.get(p); alvo = q ? q.el : z && z.w.isConnected ? z.w : null; p = q || !z ? (f.volta.get(p) || {}).ant : z.ant; }
  if (alvo) { alvo.after(f.w); return true; }
  const ul = [...document.querySelectorAll(`#aba-${abaAtual()} .lista`)].find((u) => { const c = u.firstElementChild; return c ? listaDe(c) === f.l : u.id === f.l; });
  if (!ul) return false;
  ul.prepend(f.w);
  return true;
}
function depoisLinhas(antes, mesma) {
  if (!mesma) { limpaLinhas(); return; }
  const agora = fotoLinhas();
  const sairam = [...antes].filter(([k]) => !agora.has(k));
  const entraram = [...agora].filter(([k]) => !antes.has(k));
  const muito = sairam.length > 12 || entraram.length > 12;
  // os fantasmas que o redesenho tirou do lugar voltam, no ponto em que estavam
  ln.fan.forEach((f, k) => { if (agora.has(k)) return; if (!f.w.isConnected && !poeFantasma(k, f, agora)) { f.a.cancel(); ln.fan.delete(k); } });
  sairam.forEach(([k, f]) => {
    if (muito || ln.fan.has(k) || !perto(f.y)) return;
    const w = el('div', 'fan');
    w.setAttribute('aria-hidden', 'true');
    w.inert = true;
    f.el.style.cssText = '';
    w.appendChild(f.el);
    const g = { w, l: f.l, ant: f.ant, volta: antes };
    if (!poeFantasma(k, g, agora)) return;
    const dur = semMov() ? 140 : 420;
    g.a = w.animate([{ height: `${f.h}px`, opacity: 1 }, { opacity: 0.25, offset: 0.65 }, { height: 0, opacity: 0 }], { duration: dur, easing: CURVA, fill: 'forwards' });
    if (!semMov()) f.el.animate([{ transform: 'none' }, { transform: 'perspective(700px) rotateX(-62deg)' }], { duration: dur, easing: CURVA, fill: 'forwards' });
    ln.fan.set(k, g);
    const vz = w.parentElement.querySelector(':scope > .vazio');
    if (vz) vz.animate([{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: dur + 160, easing: CURVA });
    g.a.onfinish = () => { w.remove(); ln.fan.delete(k); };
  });
  entraram.forEach(([k, n]) => {
    const f = ln.fan.get(k);
    let de = 0;
    if (f) { de = f.w.offsetHeight; f.a.cancel(); f.w.remove(); ln.fan.delete(k); }
    if (muito || !perto(n.y) || antes.size === 0) return;
    ln.abre.set(k, { t: performance.now(), de });
  });
  agora.forEach((n, k) => {
    const a = antes.get(k);
    if (a && Math.abs(a.h - n.h) > 2 && a.st !== n.st && !ln.abre.has(k)) ln.abre.set(k, { t: performance.now(), de: a.h });
    if (a && a.st === 'aberto' && n.st === 'feito') ln.certo.set(k, performance.now());
    const b = ln.abre.get(k);
    if (b) abreLinha(k, n, b);
    const c = ln.certo.get(k);
    if (c) certoNaLinha(k, n.el, performance.now() - c);
  });
}
function abreLinha(k, n, b) {
  const dur = semMov() ? 140 : 380;
  const ja = performance.now() - b.t;
  if (ja >= dur) { ln.abre.delete(k); return; }
  n.el.style.overflow = 'hidden';
  const de = b.de ? { height: `${b.de}px` } : { height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0 };
  const a = n.el.animate([de, { height: `${n.h}px` }], { duration: dur, easing: CURVA });
  a.currentTime = ja;
  a.onfinish = () => { n.el.style.overflow = ''; if (ln.abre.get(k) === b) ln.abre.delete(k); };
}
/** O certo se desenha em cima do icone da linha e depois devolve o icone. */
function certoNaLinha(k, e, ja) {
  const dur = semMov() ? 500 : 1500;
  const s = e.querySelector('.selo-icone');
  if (!s || ja >= dur) { ln.certo.delete(k); return; }
  const c = simbolo(false);
  c.classList.add('na-linha');
  c.style.setProperty('--ja', `${-ja}ms`);
  s.appendChild(c);
  setTimeout(() => { c.classList.add('vai'); setTimeout(() => c.remove(), 260); ln.certo.delete(k); }, dur - ja);
}

// ---------------------------------------------------------------- pilula que desliza esticando

const segMem = new Map();
const segVe = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((x) => segPoe(x.target, true))) : null;
/**
 * Controle segmentado: as opcoes dentro de uma capsula, a escolhida preenchida. A pilula e uma copia
 * dos rotulos, escura sobre clara, recortada: assim a letra muda de cor exatamente onde a borda passa.
 */
function segmentado(alvo, opcoes, selecionado, aoEscolher) {
  const sig = opcoes.map((o) => o.join(':')).join('|');
  alvo.classList.add('seg');
  if (alvo.dataset.sig !== sig || !alvo.querySelector('.seg-tr')) {
    alvo.dataset.sig = sig;
    alvo.innerHTML = '';
    const tr = el('div', 'seg-tr');
    const cop = el('div', 'seg-cop');
    cop.setAttribute('aria-hidden', 'true');
    opcoes.forEach(([, rotulo]) => { const b = el('button', 'seg-item', rotulo); b.type = 'button'; tr.appendChild(b); cop.appendChild(el('span', null, rotulo)); });
    tr.appendChild(cop);
    alvo.appendChild(tr);
    if (segVe) segVe.observe(alvo);
    const m = segMem.get(sig.replace(/ · \d+/g, ''));
    if (m) { cop.classList.add('seco'); cop.style.setProperty('--l', m.l); cop.style.setProperty('--r', m.r); }
  }
  [...alvo.querySelectorAll('.seg-item')].forEach((b, i) => {
    const on = opcoes[i][0] === selecionado;
    b.classList.toggle('ativo', on);
    b.setAttribute('aria-pressed', String(on));
    b.onclick = () => aoEscolher(opcoes[i][0]);
  });
  if (alvo.isConnected) segPoe(alvo); else requestAnimationFrame(() => segPoe(alvo));
  return alvo;
}
function segPoe(alvo, seco) {
  const tr = alvo.querySelector('.seg-tr');
  const b = alvo.querySelector('.seg-item.ativo');
  if (!tr || !b || !tr.offsetWidth) return;
  const cop = alvo.querySelector('.seg-cop');
  [...alvo.querySelectorAll('.seg-item')].forEach((x, i) => { const c = cop.children[i].style; c.left = `${x.offsetLeft}px`; c.width = `${x.offsetWidth}px`; });
  const l = b.offsetLeft;
  const r = tr.offsetWidth - b.offsetLeft - b.offsetWidth;
  const de = parseFloat(cop.style.getPropertyValue('--l'));
  if (cop.classList.contains('seco')) { void getComputedStyle(cop).clipPath; cop.classList.remove('seco'); }
  if ((seco && alvo.dataset.w !== String(tr.offsetWidth)) || Number.isNaN(de)) cop.classList.add('seco');
  alvo.dataset.w = tr.offsetWidth;
  cop.classList.toggle('dir', l > de);
  cop.style.setProperty('--l', `${l}px`);
  cop.style.setProperty('--r', `${r}px`);
  segMem.set((alvo.dataset.sig || '').replace(/ · \d+/g, ''), { l: `${l}px`, r: `${r}px` });
  if (cop.classList.contains('seco')) { void getComputedStyle(cop).clipPath; cop.classList.remove('seco'); }
  if (alvo.scrollWidth > alvo.clientWidth + 2) alvo.scrollTo({ left: l - (alvo.clientWidth - b.offsetWidth) / 2, behavior: semMov() || seco ? 'auto' : 'smooth' });
}

/** A pilula do rodape: a borda do lado do destino parte antes e a outra alcanca, e ela estica no caminho. */
function moverPilula() {
  const b = document.querySelector('#abas button.ativo');
  const pil = $('#pilula');
  if (!b || !pil || !b.offsetWidth) return;
  const l = b.offsetLeft + 5;
  const de = parseFloat(pil.style.left);
  pil.classList.toggle('dir', l > de);
  pil.style.left = `${l}px`;
  pil.style.right = `${b.parentElement.clientWidth - b.offsetLeft - b.offsetWidth + 5}px`;
}

// ---------------------------------------------------------------- menu que nasce do botao

const mn = { b: null, y: 0, fechou: null, em: 0 };
/** itens: [rotulo, detalhe, acao, 'perigo'|'sep'?]. O menu cresce do botao e volta para ele. */
function menuDe(b, rotulo, itens) {
  if (mn.fechou === b && performance.now() - mn.em < 400) { mn.fechou = null; return; }
  const m = $('#menu');
  mn.b = b;
  mn.y = window.scrollY;
  m.innerHTML = '';
  m.setAttribute('aria-label', rotulo);
  itens.forEach(([r, sub, acao, cls], i) => {
    const x = el('button', cls || '');
    x.type = 'button';
    x.setAttribute('role', 'menuitem');
    x.style.setProperty('--i', i);
    x.appendChild(el('span', null, r));
    if (sub) x.appendChild(el('small', null, sub));
    x.onclick = () => { menuFecha(true); trabalhaEm(b); acao(); };
    m.appendChild(x);
  });
  m.hidden = false;
  const q = b.getBoundingClientRect();
  const w = m.offsetWidth;
  const h = m.offsetHeight;
  const l = Math.max(10, Math.min(q.right - w, window.innerWidth - w - 10));
  const piso = window.innerHeight - $('#abas').offsetHeight - 8;
  const baixo = q.bottom + 6 + h <= piso || q.top - 6 - h < 8;
  const t = baixo ? Math.min(q.bottom + 6, Math.max(8, piso - h)) : q.top - 6 - h;
  m.style.left = `${l}px`;
  m.style.top = `${t}px`;
  m.style.transformOrigin = `${Math.round(q.left + q.width / 2 - l)}px ${Math.round(q.top + q.height / 2 - t)}px`;
  b.setAttribute('aria-expanded', 'true');
  m.classList.add('on');
  m.querySelector('button').focus({ preventScroll: true });
}
function menuFecha(volta) {
  if (!mn.b) return;
  const b = mn.b;
  mn.b = null;
  mn.fechou = b;
  mn.em = performance.now();
  b.setAttribute('aria-expanded', 'false');
  const m = $('#menu');
  m.classList.remove('on');
  setTimeout(() => { if (!mn.b) m.hidden = true; }, semMov() ? 0 : 190);
  if (volta && b.isConnected) b.focus({ preventScroll: true });
}

/** Adiar sem sair da lista: os atalhos de sempre, outra data (a folha completa) e pular, separado. */
function menuAdiar(b, o) {
  const comHora = o.rotina.com_horario !== false;
  const quando = (ms) => { const d = new Date(ms); const dia = diaDe(ms).getTime() === diaDe(Date.now()).getTime() ? 'hoje' : d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', ''); return comHora ? `${dia}, ${hhmm(ms)}` : dia; };
  menuDe(b, `Adiar ${o.rotina.titulo}`, [
    ...atalhosDeAdiar(o).map(([r, ms]) => [r, quando(ms), () => adiarPara(o, ms)]),
    ['Outra data', comHora ? 'escolher dia e hora' : 'escolher o dia', () => folhaAdiar(o)],
    ['Pular esta vez', 'não vou fazer', async () => { if (await marcar(o, 'pulado') && folhaAberta()) fecharFolha(); }, 'sep'],
  ]);
}

// ---------------------------------------------------------------- segurar para apagar

let segN = 0;
/**
 * Botao de apagar: so dispara com o dedo ainda nele no fim. Soltar, sair ou rolar esvazia e nada
 * acontece. Quem nao consegue segurar confirma em dois passos, pelo aviso que aparece embaixo.
 */
function botaoSegurar(c, rotulo, explica, acao, mini) {
  const cx = el('div', `seguro${mini ? ' mini' : ''}`);
  const b = el('button', 'segura');
  b.type = 'button';
  const n = el('span', 'sg-n', rotulo);
  const f = el('span', 'sg-f', rotulo);
  f.setAttribute('aria-hidden', 'true');
  b.append(n, f);
  const base = explica || (mini ? '' : 'Segure para apagar.');
  const dica = el('div', 'sub sg-d', base);
  dica.setAttribute('role', 'status');
  cx.append(b, dica);
  c.appendChild(cx);
  let p = 0; let on = false; let raf = 0; let ult = 0; let fim = false; let pid = null; let toque = 0;
  const pinta = () => b.style.setProperty('--h', p.toFixed(4));
  const texto = (t) => { n.textContent = t; f.textContent = t; };
  const faz = () => { fim = true; trabalhaEm(b); Promise.resolve(acao()).finally(() => { if (b.isConnected) { fim = false; p = 0; pinta(); texto(rotulo); dica.textContent = base; } }); };
  const passo = (t) => {
    raf = 0;
    if (fim || !b.isConnected) { if (on) { on = false; segN -= 1; } return; }
    const dt = Math.max(0, Math.min(100, t - ult));
    ult = t;
    p = on ? Math.min(1, p + dt / 1200) : Math.max(0, p - dt / 330);
    pinta();
    if (on && p >= 1) { on = false; segN -= 1; b.classList.remove('aperta'); if (navigator.vibrate) navigator.vibrate(12); faz(); return; }
    if (on || p > 0) raf = requestAnimationFrame(passo); else texto(rotulo);
  };
  const vai = () => {
    if (fim || on || ocN) return;
    on = true; segN += 1; toque = Date.now();
    b.style.minWidth = `${b.offsetWidth}px`;
    b.classList.add('aperta');
    texto(mini ? 'segurando' : 'Segurando…');
    if (!raf) { ult = performance.now(); raf = requestAnimationFrame(passo); }
  };
  const avisa = () => {
    dica.textContent = 'Nada foi apagado. Segure por pouco mais de 1 segundo ou ';
    const d2 = el('button', 'linkado', 'confirme em dois passos');
    d2.type = 'button';
    d2.onclick = () => {
      dica.textContent = 'Apagar mesmo? ';
      const s = el('button', 'linkado perigo', 'Sim, apagar');
      const v = el('button', 'linkado', 'Não');
      s.type = 'button'; v.type = 'button';
      s.onclick = faz;
      v.onclick = () => { dica.textContent = base; b.focus(); };
      dica.append(s, ' ', v);
      v.focus();
    };
    dica.append(d2, '.');
  };
  const solta = () => { if (!on) return; on = false; segN -= 1; toque = Date.now(); pid = null; b.classList.remove('aperta'); avisa(); };
  b.addEventListener('pointerdown', (e) => { if (e.button !== 0 || pid !== null) return; pid = e.pointerId; try { b.setPointerCapture(pid); } catch (_) { /* ok */ } vai(); });
  b.addEventListener('pointermove', (e) => { if (!on || e.pointerId !== pid) return; const r = b.getBoundingClientRect(); if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) solta(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, (e) => { toque = Date.now(); if (pid === null || e.pointerId === pid) { pid = null; solta(); } }));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) vai(); });
  b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); solta(); } });
  b.addEventListener('blur', solta);
  // leitor de tela manda um clique sem toque: cai no caminho de dois passos
  b.addEventListener('click', (e) => { e.preventDefault(); if (!fim && Date.now() - toque > 700) avisa(); });
  const some = () => { if (!b.isConnected) { document.removeEventListener('visibilitychange', some); return; } solta(); };
  document.addEventListener('visibilitychange', some);
  return b;
}

// ---------------------------------------------------------------- deslizar a linha

const DS_IC = {
  certo: 'm5 12.8 4.6 4.5L19 7', editar: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', apagar: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.500 7M10 10.500v5.500M14 10.500v5.500',
  comprar: 'M3 4.500h2.500l2.200 10.500h9.600l2-7.500H6.500M9.500 19.500v.1M16 19.500v.1',
};
let ds = null; // linha aberta ou se movendo
let dsG = null; // gesto no meio
let dsSem = 0;
/** acoes: [[rotulo, icone, classe, funcao]]. So responde ao toque; tudo que esta aqui existe tambem tocando na linha. */
function deslizavel(item, acoes) { item.classList.add('desl'); item.acoes = acoes; return item; }
function dsComeca(li) {
  dsTira();
  const acts = li.acoes;
  if (!acts || !acts.length) return false;
  menuFecha();
  const c = el('div', 'ds-a');
  c.setAttribute('role', 'group');
  c.setAttribute('aria-label', 'Ações da linha');
  acts.forEach(([r, ic, cls, fn], i) => {
    const b = el('button', cls || '');
    b.type = 'button';
    b.style.setProperty('--at', (0.16 + 0.16 * (acts.length - 1 - i)).toFixed(2));
    const s = el('span');
    s.append(svgHtml(`<svg viewBox="0 0 24 24"><path d="${DS_IC[ic]}"/></svg>`), r);
    b.appendChild(s);
    b.onclick = (e) => { e.stopPropagation(); if (!ds || ds.foi) return; ds.foi = true; const l = ds.li; dsMola(0); setTimeout(() => { trabalhaEm(l.isConnected ? l : null); fn(); }, semMov() ? 0 : 200); };
    c.appendChild(b);
  });
  c.style.top = `${li.offsetTop}px`;
  c.style.height = `${li.offsetHeight}px`;
  li.parentElement.appendChild(c);
  ds = { li, c, W: acts.length * 80, x: 0, v: 0, alvo: 0, raf: 0 };
  return true;
}
function dsPoe(x) { if (!ds) return; ds.x = x; ds.li.style.transform = x ? `translateX(${-x}px)` : ''; ds.c.style.width = `${Math.max(0, x)}px`; ds.c.style.setProperty('--sp', Math.max(0, x / ds.W)); }
function dsMola(alvo, v) {
  if (!ds) return;
  const s = ds;
  s.alvo = alvo; s.v = v || 0;
  cancelAnimationFrame(s.raf);
  if (semMov()) { if (alvo) dsPoe(alvo); else dsTira(); return; }
  let t0 = performance.now();
  const p = (t) => {
    if (ds !== s) return;
    const dt = Math.min(0.032, Math.max(0.001, (t - t0) / 1000));
    t0 = t;
    for (let i = 0; i < 4; i++) { const h = dt / 4; s.v += (-430 * (s.x - alvo) - 35 * s.v) * h; s.x += s.v * h; }
    if (Math.abs(s.x - alvo) < 0.4 && Math.abs(s.v) < 12) { if (alvo) dsPoe(alvo); else dsTira(); return; }
    dsPoe(alvo ? s.x : Math.max(0, s.x));
    s.raf = requestAnimationFrame(p);
  };
  s.raf = requestAnimationFrame(p);
}
function dsTira() { if (!ds) return; const s = ds; ds = null; cancelAnimationFrame(s.raf); s.li.style.transform = ''; s.c.remove(); }
const dsFecha = () => { if (ds && !dsG && (ds.alvo !== 0 || ds.x)) dsMola(0); };
function ligaDeslizar() {
  const m = document.querySelector('main');
  const fim = (e, canc) => {
    if (!dsG || (e.pointerId !== undefined && e.pointerId !== dsG.id)) return;
    const q = dsG;
    dsG = null;
    if (!q.lado || !ds) return;
    dsSem = Date.now() + 400;
    const v = performance.now() - q.t > 90 ? 0 : q.v;
    dsMola(!canc && (ds.x > ds.W * 0.4 ? v > -350 : v > 450) ? ds.W : 0, v);
  };
  document.addEventListener('click', (e) => {
    if (Date.now() < dsSem && !e.target.closest('.ds-a') && e.target.closest('main')) { dsSem = 0; e.preventDefault(); e.stopImmediatePropagation(); dsFecha(); }
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!ds) dsSem = 0; // toque novo, sem linha aberta: vale
    if (ds && !dsG && !ds.c.contains(e.target)) { if (!ds.li.contains(e.target)) dsFecha(); dsSem = Date.now() + 600; }
  }, true);
  m.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || dsG || !e.isPrimary || e.pointerType === 'mouse' || e.target.closest('.ds-a, button, input')) return;
    const li = e.target.closest('.desl');
    // perto da borda esquerda o gesto e do proprio iPhone (voltar)
    if (!li || li.closest('.fan') || e.clientX < 22) return;
    dsG = { li, id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, t: performance.now(), v: 0, x0: ds && ds.li === li ? ds.x : 0 };
  });
  window.addEventListener('pointermove', (e) => {
    const q = dsG;
    if (!q || e.pointerId !== q.id) return;
    const dx = e.clientX - q.x; const dy = e.clientY - q.y; const t = performance.now();
    if (q.lado) {
      const dt = t - q.t;
      if (dt > 0) q.v = q.v * 0.6 + ((q.px - e.clientX) / dt) * 400;
      q.px = e.clientX; q.t = t;
      if (ds) { let x = q.x0 - (e.clientX - q.xl); x = x < 0 ? 0 : x > ds.W ? ds.W + (x - ds.W) * 0.22 : x; dsPoe(x); }
      return;
    }
    if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { dsG = null; dsFecha(); return; }
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if ((dx > 0 && !q.x0) || (!q.x0 && !dsComeca(q.li)) || !ds) { dsG = null; return; }
      cancelAnimationFrame(ds.raf);
      q.lado = true; q.xl = e.clientX; q.px = e.clientX; q.t = t;
    }
  });
  window.addEventListener('pointerup', (e) => fim(e, false));
  window.addEventListener('pointercancel', (e) => fim(e, true));
  m.addEventListener('touchmove', (e) => { if (dsG && dsG.lado && e.cancelable) e.preventDefault(); }, { passive: false });
  window.addEventListener('scroll', () => { if (!dsG) dsFecha(); if (mn.b && Math.abs(window.scrollY - mn.y) > 24) menuFecha(); }, { passive: true });
  // dentro da folha do dia quem rola e a folha, e o menu ficaria solto
  document.addEventListener('scroll', (e) => { if (mn.b && e.target !== document && !e.target.closest('#menu')) menuFecha(); }, { capture: true, passive: true });
}

// ---------------------------------------------------------------- o cubo que enche (TPA)

/**
 * Quanto do aquario a TPA troca: o nivel sobe ate litros / volume de dosagem. So aparece no
 * formulario da TPA. No Painel pareceria o nivel real da agua, que o app nao mede.
 */
function cuboDaTpa() {
  const W = 92; const H = 92; const B = 8; const A = H - 16;
  const cx = el('div', 'cubo');
  const id = `cb${Math.random().toString(36).slice(2, 7)}`;
  const d = svgHtml(`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><clipPath id="${id}"><path d="M9 9h74v68a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7z"/></clipPath></defs>`
    + `<g clip-path="url(#${id})"><path class="o2"/><path class="o1"/></g><path class="vd" d="M6 8h80M9 8v69a7 7 0 0 0 7 7h60a7 7 0 0 0 7-7V8"/><path class="bl" d="M17 17v36"/><path class="mk" d="M74 46.5h9M77 27.500h6M77 65.500h6"/></svg>`, 'cubo-d');
  const t = el('div', 'cubo-t');
  const num = el('div', 'cubo-n', '0%');
  const leg = el('div', 'sub', '');
  t.append(num, leg);
  cx.append(d, t);
  const o1 = d.querySelector('.o1'); const o2 = d.querySelector('.o2');
  let nivel = 0; let alvo = 0; let v = 0; let amp = 0; let fase = 0; let raf = 0; let ult = 0;
  const onda = (a, f, k) => {
    const y = H - B - nivel * A;
    let p = `M0 ${H}V${y.toFixed(2)}`;
    for (let x = 0; x <= W; x += 4) p += `L${x} ${(y + Math.sin(x / k + f) * a + Math.sin(x / (k * 0.53) - f * 1.3) * a * 0.35).toFixed(2)}`;
    return `${p}V${H}Z`;
  };
  const pinta = () => { const a = nivel < 0.004 ? 0 : Math.min(amp, 1 + nivel * A * 0.4); o1.setAttribute('d', nivel < 0.004 ? '' : onda(a, fase, 11)); o2.setAttribute('d', nivel < 0.004 ? '' : onda(a * 1.25, fase * -0.8 + 2, 14)); };
  const passo = (q) => {
    raf = 0;
    if (!cx.isConnected) return;
    const dt = Math.min(0.033, Math.max(0.001, (q - ult) / 1000));
    ult = q;
    for (let i = 0; i < 3; i++) { const h = dt / 3; v += (-46 * (nivel - alvo) - 9.5 * v) * h; nivel += v * h; }
    nivel = Math.max(0, nivel);
    amp += (Math.min(6.5, Math.abs(v) * 13) - amp) * (Math.abs(v) * 13 > amp ? 0.25 : 1 - Math.exp(-dt * 1.9));
    fase += dt * 7.5;
    pinta();
    if (Math.abs(nivel - alvo) < 0.0008 && Math.abs(v) < 0.004 && amp < 0.12) { nivel = alvo; amp = 0; pinta(); return; }
    raf = requestAnimationFrame(passo);
  };
  return {
    el: cx,
    poe(litros) {
      const vol = volume();
      const f = litros > 0 ? litros / vol : 0;
      const n = f * 100;
      num.textContent = `${f ? (n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)) : 0}%`;
      leg.textContent = !f ? `Digite os litros. O cubo mostra quanto dos ${numCurto(vol)} L vai ser trocado.` : f > 1 ? `Mais que os ${numCurto(vol)} L do aquário. Confira os litros.` : f > 0.5 ? `dos ${numCurto(vol)} L do aquário. É mais da metade.` : `dos ${numCurto(vol)} L do aquário`;
      cx.classList.toggle('muito', f > 0.5);
      alvo = Math.min(1, f);
      if (semMov()) { nivel = alvo; amp = 0; pinta(); return; }
      if (!raf) { ult = performance.now(); raf = requestAnimationFrame(passo); }
    },
  };
}

// ---------------------------------------------------------------- busca que se abre

/**
 * A lupa vira o campo, por cima do titulo da tela. O foco sai no proprio toque e o campo nunca fica
 * transparente: no iPhone, sem isso o teclado nao sobe (ou cobre o campo). Fechar limpa a busca.
 */
function buscaQueAbre(topo, rotulo, valor, aoMudar) {
  const cx = el('div', `busca${valor ? ' on' : ''}`);
  const b = el('button', 'busca-b');
  b.type = 'button';
  b.setAttribute('aria-label', rotulo);
  b.appendChild(svgHtml('<svg viewBox="0 0 24 24"><path d="M10.800 17.600a6.800 6.800 0 1 0 0-13.600 6.800 6.800 0 0 0 0 13.600zM16 16l4.200 4.200"/></svg>'));
  const i = document.createElement('input');
  i.type = 'search';
  i.placeholder = rotulo;
  i.setAttribute('aria-label', rotulo);
  i.enterKeyHint = 'search';
  i.autocomplete = 'off';
  i.value = valor;
  const x = el('button', 'busca-x', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'Fechar a busca');
  const abre = () => { cx.classList.add('on'); i.tabIndex = 0; i.focus(); };
  const fecha = () => { const tinha = i.value; i.value = ''; i.blur(); i.tabIndex = -1; cx.classList.remove('on'); if (tinha) aoMudar(''); };
  b.onclick = () => { if (cx.classList.contains('on')) i.focus(); else abre(); };
  x.onclick = () => { fecha(); b.focus({ preventScroll: true }); };
  i.tabIndex = valor ? 0 : -1;
  i.oninput = () => aoMudar(i.value);
  i.onkeydown = (e) => { if (e.key === 'Escape') { fecha(); b.focus(); } else if (e.key === 'Enter') i.blur(); };
  i.onblur = () => { if (!i.value.trim()) { cx.classList.remove('on'); i.tabIndex = -1; } };
  cx.append(i, b, x);
  topo.appendChild(cx);
  return cx;
}
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Todas as palavras digitadas precisam aparecer, em qualquer ordem e sem ligar para acento. */
const casaBusca = (q, ...partes) => { const t = semAcento(partes.filter(Boolean).join(' ')); return semAcento(q).split(/\s+/).filter(Boolean).every((p) => t.includes(p)); };

// ---------------------------------------------------------------- balao do grafico

/** O balao pende para tras conforme a velocidade do dedo e volta ao prumo. O valor nunca atrasa. */
function pendulo(bolha) {
  let g = 0; let v = 0; let alvo = 0; let raf = 0; let ult = 0; let px = null; let pt = 0;
  const passo = (t) => {
    raf = 0;
    if (!bolha.isConnected || bolha.classList.contains('hidden')) { g = 0; v = 0; alvo = 0; px = null; bolha.style.rotate = ''; return; }
    const dt = Math.min(0.033, Math.max(0.001, (t - ult) / 1000));
    ult = t;
    if (t - pt > 60) alvo = 0;
    for (let i = 0; i < 3; i++) { const h = dt / 3; v += (-260 * (g - alvo) - 13 * v) * h; g += v * h; }
    g = Math.max(-18, Math.min(18, g));
    bolha.style.rotate = `${g.toFixed(2)}deg`;
    if (Math.abs(g) < 0.05 && Math.abs(v) < 0.4 && !alvo) { bolha.style.rotate = ''; return; }
    raf = requestAnimationFrame(passo);
  };
  return (x) => {
    if (semMov()) return;
    const t = performance.now();
    if (px != null && t > pt) alvo = Math.max(-16, Math.min(16, (alvo * 0.5) - ((x - px) / (t - pt)) * 9));
    px = x; pt = t;
    if (!raf) { ult = t; raf = requestAnimationFrame(passo); }
  };
}

// ---------------------------------------------------------------- abertura

/*
 * Enquanto a primeira leitura nao chega, blocos no lugar do que vem (o tamanho e o da ultima vez). A
 * mesma luz que passa por eles entrega a tela pronta. Guarda so quantidades, nunca medicao.
 */
const esq = { t: 0, d: null };
function esqueletoMostra() {
  const m = document.querySelector('main');
  esqueletoTira(false);
  m.classList.add('abrindo');
  $('#hoje-data').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  esq.t = setTimeout(() => {
    let g = { p: 4, r: 4 };
    try { g = { ...g, ...JSON.parse(localStorage.getItem('luluco_esq') || '{}') }; } catch (_) { /* sem armazenamento */ }
    const d = el('div');
    d.id = 'esq';
    d.setAttribute('aria-hidden', 'true');
    const bl = (cls) => { const b = el('div', `esq-b ${cls}`); d.appendChild(b); return b; };
    if (abaAtual() === 'painel') {
      const s = bl('s'); s.append(el('i', 'o'), el('i', 'l'), el('i', 'l c'));
      const gr = el('div', 'grid');
      for (let i = 0; i < Math.min(6, g.p); i++) { const b = el('div', 'esq-b p'); b.append(el('i', 'l c'), el('i', 'n'), el('i', 'l')); gr.appendChild(b); }
      d.appendChild(gr);
      bl('n');
      for (let i = 0; i < Math.min(6, g.r); i++) bl('r').append(el('i', 'q'), el('i', 'l'));
    } else { bl('n'); for (let i = 0; i < 4; i++) bl('p').append(el('i', 'l c'), el('i', 'n'), el('i', 'l')); }
    m.appendChild(d);
    esq.d = d;
  }, 160);
}
function esqueletoTira(revela) {
  clearTimeout(esq.t);
  const m = document.querySelector('main');
  const d = esq.d;
  esq.d = null;
  m.classList.remove('abrindo');
  document.querySelectorAll('#esq-erro').forEach((x) => x.remove());
  if (!d) return;
  if (!revela) { d.remove(); return; }
  const a = document.querySelector('.aba:not(.hidden)');
  if (semMov()) { d.animate([{ opacity: 1 }, { opacity: 0 }], 160).onfinish = () => d.remove(); return; }
  const o = { duration: 560, easing: 'cubic-bezier(.45,.1,.3,1)' };
  const luz = el('div', 'esq-luz');
  m.appendChild(luz);
  luz.animate([{ left: '-110px' }, { left: '100%' }], o);
  a.animate([{ clipPath: 'inset(-20px 100% 0 -20px)' }, { clipPath: 'inset(-20px -20px 0 -20px)' }], o);
  d.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { ...o, fill: 'forwards' }).onfinish = () => { d.remove(); luz.remove(); };
}
/** Sem rede, os blocos nao podem ficar brilhando para sempre: param e dao o botao de tentar. */
function esqueletoErro(msg) {
  esqueletoTira(false);
  const c = el('div', 'card');
  c.id = 'esq-erro';
  c.appendChild(el('div', 'titulo', 'Não deu para carregar'));
  c.appendChild(el('div', 'sub', msg));
  const b = el('button', 'primary', 'Tentar de novo');
  b.onclick = () => iniciar();
  c.appendChild(b);
  document.querySelector('main').prepend(c);
}
function esqueletoMede() {
  try { localStorage.setItem('luluco_esq', JSON.stringify({ p: document.querySelectorAll('#params .param').length, r: document.querySelectorAll('#hoje .item').length })); } catch (_) { /* ok */ }
}

// ---------------------------------------------------------------- ligacao

function ligarMovimento() {
  const abre = window.abrirAba;
  window.abrirAba = function abrirAba(nome) { abre(nome); dsTira(); menuFecha(); limpaLinhas(); ln.tela = telaAgora(); };
  ['desenharTudo', 'desenharHoje', 'desenharFinancas', 'desenharMais', 'desenharRegistrar', 'montarRelogios'].forEach(emVolta);
  // enquanto grava: rolar e trocar de aba pode, gravar de novo nao
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, .clicavel, .item, label, #folha-fundo');
    if (ocN && b && !b.closest('#abas, #toast, .navdia')) { e.preventDefault(); e.stopPropagation(); return; }
    const bt = e.target.closest('button');
    if (bt) trabalhaEm(bt);
  }, true);
  ligaDeslizar();
  const t = $('#toast');
  // o dedo que acabou de segurar o Apagar solta em cima do aviso recem-chegado: esse toque nao conta
  let desceu = false;
  document.addEventListener('pointerdown', (e) => { desceu = t.contains(e.target); }, true);
  t.addEventListener('click', () => { if (!desceu) return; desceu = false; if (av.ab) av.ate = Date.now() + 7000; else if (av.l.length > 1) avAbre(); else if (av.l[0]) avTira(av.l[0]); });
  t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') avAbre(); });
  $('#av-n').onclick = avAbre;
  document.addEventListener('pointerdown', (e) => {
    if (av.ab && !e.target.closest('#toast')) { av.ab = false; avPinta(); }
    if (mn.b && !e.target.closest('#menu')) { const b = e.target.closest('button'); const era = mn.b; menuFecha(); if (b !== era) mn.fechou = null; }
  }, true);
  $('#menu').addEventListener('keydown', (e) => {
    const bs = [...$('#menu').querySelectorAll('button')];
    const i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); menuFecha(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ds) dsFecha(); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(moverPilula).observe($('#abas'));
}
ligarMovimento();
