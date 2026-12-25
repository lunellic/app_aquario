/*
 * Registrar e Jornal no iPhone.
 *
 * O celular e onde o Lucas mais registra, entao os formularios daqui tem os mesmos campos do
 * tablet (ui/Registrar.kt): teste com hora e observacao; TPA com salinidade, temperatura, metodo e
 * data; dose e nota com data. O mesmo formulario serve para registrar (dentro da aba) e para
 * corrigir (numa folha, aberta pelo Jornal ou pelos ultimos registros do Painel).
 */
'use strict';

const NOTA_TIPOS = [['observacao', 'Observação'], ['problema', 'Problema'], ['equipamento', 'Equipamento'], ['alimentacao', 'Alimentação'], ['outro', 'Outro']];
const TPA_METODOS = ['Balde', 'Bomba', 'Sifão', 'Gotejamento'];
const R_ABAS = [['teste', 'Teste'], ['tpa', 'TPA'], ['alimentar', 'Comida'], ['dose', 'Dose'], ['nota', 'Nota'], ['animal', 'Animal']];
let rBuscaAnimal = ''; // o que esta digitado na busca de animais da aba Registrar

let rAba = 'teste';
let rForm = null; // { aba, atualizar } do formulario montado na aba Registrar

const paraCampoData = (iso) => {
  const d = new Date(iso);
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
};

/**
 * Campo "Quando". Registro novo comeca em "agora" (a hora e lida no momento de salvar, e nao a de
 * quando a tela abriu) e um toque troca para data e hora escolhidas. Na edicao ja vem com a data
 * do registro. Devolve { valor() } com o ISO, ou null se a data digitada for invalida.
 */
function campoQuando(c, inicialIso) {
  const caixa = el('div', 'campo quando');
  caixa.appendChild(el('span', 'campo-rot', 'Quando'));
  const linha = el('div', 'quando-linha');
  const dt = document.createElement('input');
  dt.type = 'datetime-local';
  dt.className = 'quando-data';
  dt.setAttribute('aria-label', 'Data e hora');
  const agora = el('span', 'quando-agora', 'Agora');
  const b = el('button', 'mini', 'Outra data ou hora');
  b.type = 'button';
  let escolhido = !!inicialIso;
  const pinta = () => {
    linha.innerHTML = '';
    if (escolhido) {
      linha.appendChild(dt);
      if (!inicialIso) { b.textContent = 'Agora'; linha.appendChild(b); }
    } else {
      b.textContent = 'Outra data ou hora';
      linha.appendChild(agora);
      linha.appendChild(b);
    }
  };
  b.onclick = () => {
    escolhido = !escolhido;
    if (escolhido) dt.value = paraCampoData(new Date().toISOString());
    pinta();
  };
  if (inicialIso) dt.value = paraCampoData(inicialIso);
  pinta();
  caixa.appendChild(linha);
  c.appendChild(caixa);
  return {
    valor: () => {
      if (!escolhido) return new Date().toISOString();
      const d = dt.value ? new Date(dt.value) : null;
      return d && !isNaN(d) ? d.toISOString() : null;
    },
  };
}

function campoArea(c, rotulo, valor, dica, linhas) {
  const l = el('label', 'campo');
  l.appendChild(el('span', 'campo-rot', rotulo));
  const t = document.createElement('textarea');
  t.rows = linhas || 2;
  t.value = valor || '';
  if (dica) t.placeholder = dica;
  l.appendChild(t);
  c.appendChild(l);
  return t;
}

function caixaDuvidosa(c, marcada) {
  const lb = el('label', 'linha-chave');
  const i = document.createElement('input');
  i.type = 'checkbox';
  i.checked = !!marcada;
  lb.appendChild(i);
  lb.appendChild(el('span', null, 'Leitura duvidosa (não entra nos alertas)'));
  c.appendChild(lb);
  return i;
}

/** Roda uma gravacao com o aviso de ocupado e o toast; devolve true se deu certo. */
async function gravar(fn, msg) {
  ocupado(true);
  try {
    await fn();
    await recarregar();
    toast(msg);
    return true;
  } catch (e) {
    // o registro entrou e so a data da rotina nao: a folha fecha, senao salvar de novo duplicaria
    if (e.parcial) { await recarregar().catch(() => {}); toast(e.message, 'parcial'); return true; }
    toast(`Não salvou: ${e.message}`, true);
    return false;
  } finally {
    ocupado(false);
  }
}

function botaoApagar(c, rotulo, tabela, id) {
  botaoSegurar(c, rotulo, null, async () => { if (await gravar(() => apagar(tabela, id), 'Apagado.')) fecharFolha(); });
}

// ---------------------------------------------------------------- teste

/** Teste novo: todos os parametros de uma vez, com o guia dos kits, hora e observacao. */
function formTeste(c, aoSalvar) {
  const campos = el('div', 'campos');
  const entradas = {};
  const roletas = {};
  PARAMS.forEach((p) => {
    const l = el('label', 'com-roleta');
    l.appendChild(el('span', null, `${SIGLAS[p]}${UNIDADES[p] ? ` (${UNIDADES[p]})` : ''}`));
    const i = document.createElement('input');
    i.type = 'text';
    i.inputMode = 'decimal';
    i.id = `teste-${p}`;
    l.appendChild(i);
    // roleta no lugar de digitar, como no tablet: comeca no ultimo valor, apagada; girar marca
    const u = ultimas(p)[0];
    const r = roletaDoParametro(p, i, u ? Number(u.valor) : null);
    l.appendChild(r.el);
    roletas[p] = r;
    campos.appendChild(l);
    entradas[p] = i;
  });
  c.appendChild(campos);

  const guias = el('div', 'guias-kit');
  const chipsKit = el('div', 'chips');
  const corpo = el('div');
  let kitAtual = 'kh';
  const pintaGuia = () => {
    chips(chipsKit, [['kh', 'Guia KH'], ['ca', 'Cálcio'], ['mg', 'Magnésio'], ['no3', 'NO3'], ['po4', 'PO4']], kitAtual, (v) => { kitAtual = v; pintaGuia(); });
    corpo.innerHTML = '';
    const caDigitado = numero(entradas.ca.value);
    guiaKit(corpo, kitAtual, caDigitado != null ? caDigitado : ultimoCalcio(), (v) => { roletas[kitAtual].ir(v); entradas[kitAtual].value = String(v).replace('.', ','); });
  };
  guias.appendChild(chipsKit);
  guias.appendChild(corpo);
  c.appendChild(guias);
  pintaGuia();

  const quando = campoQuando(c, null);
  const obs = campo(c, 'Observação (opcional)', '', 'text', 'ex.: depois da TPA');
  const baixa = caixaDuvidosa(c, false);
  const s = el('button', 'primary', 'Salvar teste');
  s.id = 'salvar-teste';
  s.onclick = async () => {
    const em = quando.valor();
    if (!em) { toast('Data inválida.', true); return; }
    const linhas = [];
    let ruim = null;
    PARAMS.forEach((p) => {
      if (!entradas[p].value.trim()) return;
      let v = numero(entradas[p].value);
      if (v == null || v < 0) { ruim = p; return; }
      if (p === 'salinidade') v = salinidade(v);
      linhas.push({ medido_em: em, parametro: p, valor: v, unidade: UNIDADES[p] || '', kit: KIT_DE[p] || null, baixa_confianca: baixa.checked, observacao: texto(obs) });
    });
    if (ruim) { toast(`${ROTULOS[ruim]}: valor inválido.`, true); return; }
    if (!linhas.length) { toast('Preencha pelo menos um parâmetro.', true); return; }
    const n = linhas.length;
    let fechou = 0;
    const ok = await gravar(async () => { await inserir('water_tests', linhas); await recarregar(); fechou = await fecharTestesFeitos(); }, `${n} ${n > 1 ? 'medições salvas' : 'medição salva'}.`);
    if (ok && fechou) toast(`${n} ${n > 1 ? 'medições salvas' : 'medição salva'}. Kit de testes de hoje marcado como feito.`);
    if (ok) { aoSalvar(); iaAposTeste(); }
  };
  c.appendChild(s);

  const dicas = () => {
    PARAMS.forEach((p) => {
      const u = ultimas(p)[0];
      entradas[p].placeholder = u ? `último ${formatar(p, Number(u.valor))}` : '';
    });
  };
  dicas();
  return { atualizar: dicas };
}

/** Corrigir ou apagar um teste ja salvo: valor, parametro errado, data, observacao e "duvidosa". */
function folhaEditarTeste(t) {
  abrirFolha(`Editar ${ROTULOS[t.parametro] || t.parametro}`, (c) => {
    let param = t.parametro;
    const cp = el('div', 'chips');
    c.appendChild(el('div', 'eyebrow', 'Parâmetro'));
    c.appendChild(cp);
    const pinta = () => chips(cp, PARAMS.map((k) => [k, ROTULOS[k]]), param, (v) => { param = v; pinta(); });
    pinta();
    const i = campo(c, 'Valor', formatar(t.parametro, Number(t.valor)), 'numero');
    const quando = campoQuando(c, t.medido_em);
    const obs = campo(c, 'Observação (opcional)', t.observacao, 'text');
    const baixa = caixaDuvidosa(c, t.baixa_confianca);
    const s = el('button', 'primary', 'Salvar correção');
    s.onclick = async () => {
      let v = numero(i.value);
      if (v == null || v < 0) { toast('Qual o valor?', true); return; }
      if (param === 'salinidade') v = salinidade(v);
      const em = quando.valor();
      if (!em) { toast('Data inválida.', true); return; }
      const ok = await gravar(() => atualizar('water_tests', t.id, {
        parametro: param, valor: v, unidade: UNIDADES[param] || '', medido_em: em, baixa_confianca: baixa.checked, observacao: texto(obs),
      }), 'Teste corrigido.');
      if (ok) fecharFolha();
    };
    c.appendChild(s);
    botaoApagar(c, 'Apagar este teste', 'water_tests', t.id);
  });
}

// ---------------------------------------------------------------- TPA

function formTpa(c, t, aoSalvar) {
  const litros = campo(c, 'Litros trocados', t ? String(t.litros).replace('.', ',') : '', 'numero', 'ex.: 12');
  litros.id = 'tpa-litros';
  const cubo = cuboDaTpa();
  c.appendChild(cubo.el);
  litros.oninput = () => cubo.poe(numero(litros.value));
  requestAnimationFrame(() => cubo.poe(numero(litros.value)));
  const sal = campo(c, 'Salinidade da água nova (opcional)', t && t.salinidade_nova_agua != null ? formatar('salinidade', Number(t.salinidade_nova_agua)) : '', 'numero', 'ex.: 25 ou 1,025');
  const temp = campo(c, 'Temperatura da água nova, °C (opcional)', t && t.temperatura_nova_agua != null ? String(t.temperatura_nova_agua).replace('.', ',') : '', 'numero', 'ex.: 26');
  const marca = campo(c, 'Sal', t ? t.sal : (dados.tanque && dados.tanque.sal_atual), 'text', 'marca do sal');
  let metodo = t ? (t.metodo || '') : '';
  c.appendChild(el('div', 'campo-rot', 'Método (opcional)'));
  const cm = el('div', 'chips');
  const pinta = () => chips(cm, TPA_METODOS.map((m) => [m, m]), metodo, (v) => { metodo = metodo === v ? '' : v; pinta(); });
  pinta();
  c.appendChild(cm);
  const quando = campoQuando(c, t ? t.feita_em : null);
  const obs = campo(c, 'Observação (opcional)', t && t.observacao, 'text');
  const s = el('button', 'primary', t ? 'Salvar correção' : 'Salvar TPA');
  s.id = 'salvar-tpa';
  s.onclick = async () => {
    const l = numero(litros.value);
    if (l == null || l <= 0) { toast('Quantos litros?', true); return; }
    let sg = null;
    if (sal.value.trim()) {
      sg = salinidade(numero(sal.value));
      if (sg == null || sg < 1 || sg > 1.05) { toast('Salinidade inválida.', true); return; }
    }
    let tc = null;
    if (temp.value.trim()) {
      tc = numero(temp.value);
      if (tc == null || tc < 5 || tc > 45) { toast('Temperatura inválida.', true); return; }
    }
    const em = quando.valor();
    if (!em) { toast('Data inválida.', true); return; }
    if (l > volume() * 0.5 && !await perguntar(`Trocar ${String(l).replace('.', ',')} L?`, 'É mais da metade do aquário.', { sim: 'Sim, registrar' })) return;
    const linha = { feita_em: em, litros: l, sal: texto(marca), salinidade_nova_agua: sg, temperatura_nova_agua: tc, metodo: metodo || null, observacao: texto(obs) };
    const ok = await gravar(async () => {
      if (t) { await atualizar('water_changes', t.id, linha); return; }
      await inserir('water_changes', linha);
      // TPA de hoje registrada por aqui fecha a TPA que estiver cobrando (do dia ou arrastada), como no tablet
      if (diaDaAgenda(new Date(em).getTime()).getTime() !== diaDaAgenda(Date.now()).getTime()) return;
      const aberta = ocorrenciasDeHoje(dados.rotinas, dados.logs, Date.now())
        .find((o) => o.rotina.tipo === 'tpa' && !/baiac/i.test(o.rotina.titulo || '') && (!o.log || o.log.status === 'adiado'));
      if (aberta) await registrarRotina(aberta, 'feito', em);
    }, t ? 'TPA corrigida.' : 'TPA salva.');
    if (ok) aoSalvar();
  };
  c.appendChild(s);
  return { atualizar: () => {} };
}

// ---------------------------------------------------------------- dose

function formDose(c, d, aoSalvar) {
  const l = el('label', 'campo');
  l.appendChild(el('span', 'campo-rot', 'Produto'));
  const sel = document.createElement('select');
  sel.id = 'dose-produto';
  l.appendChild(sel);
  c.appendChild(l);
  const qtd = campo(c, 'Quantidade', d && d.quantidade != null ? String(d.quantidade).replace('.', ',') : '', 'numero');
  qtd.id = 'dose-qtd';
  const un = el('div', 'sub');
  c.appendChild(un);
  const quando = campoQuando(c, d ? d.dosado_em : null);
  const obs = campo(c, 'Observação (opcional)', d && d.observacao, 'text');

  const lista = () => {
    // na edicao o produto do registro entra mesmo se ja foi desativado
    const todos = dados.produtosTodos || dados.produtos;
    return todos.filter((p) => p.ativo || (d && p.id === d.product_id));
  };
  const padrao = () => {
    const p = lista().find((x) => x.id === sel.value);
    const q = doseDe(p, volume());
    qtd.placeholder = q == null ? 'quantidade' : `${String(Math.round(q * 100) / 100).replace('.', ',')} (dose para ${String(volume()).replace('.', ',')} L)`;
    un.textContent = p ? `Unidade: ${(d && d.product_id === p.id && d.unidade) || p.dose_unidade || 'não informada'}${!d && q != null ? '. Em branco, salva a dose calculada.' : ''}` : '';
  };
  const atualizarLista = () => {
    const antes = sel.value || (d && d.product_id) || '';
    sel.innerHTML = '';
    lista().forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.nome;
      sel.appendChild(o);
    });
    if (antes) sel.value = antes;
    padrao();
  };
  sel.onchange = padrao;
  atualizarLista();

  const s = el('button', 'primary', d ? 'Salvar correção' : 'Salvar dose');
  s.id = 'salvar-dose';
  s.onclick = async () => {
    const p = lista().find((x) => x.id === sel.value);
    if (!p) { toast('Escolha o produto.', true); return; }
    let q = numero(qtd.value);
    if (qtd.value.trim() && (q == null || q < 0)) { toast('Quantidade inválida.', true); return; }
    if (q == null) q = d ? null : doseDe(p, volume());
    if (q == null) { toast('Qual a quantidade?', true); return; }
    const em = quando.valor();
    if (!em) { toast('Data inválida.', true); return; }
    const unidade = (d && d.product_id === p.id && d.unidade) || p.dose_unidade || '';
    const linha = { dosado_em: em, product_id: p.id, quantidade: q, unidade, observacao: texto(obs) };
    const ok = await gravar(() => (d ? atualizar('dosings', d.id, linha) : inserir('dosings', linha)), d ? 'Dose corrigida.' : 'Dose salva.');
    if (ok) aoSalvar();
  };
  c.appendChild(s);
  return { atualizar: atualizarLista };
}

// ---------------------------------------------------------------- nota

function formNota(c, n, aoSalvar) {
  let tipo = n ? n.tipo : 'observacao';
  const ct = el('div', 'chips');
  const pinta = () => chips(ct, NOTA_TIPOS, tipo, (v) => { tipo = v; pinta(); });
  pinta();
  c.appendChild(ct);
  const txt = campoArea(c, 'O que aconteceu', n && n.texto, 'Ex.: torch abriu bem hoje', 4);
  txt.id = 'nota-texto';
  const quando = campoQuando(c, n ? n.ocorrido_em : null);
  const s = el('button', 'primary', n ? 'Salvar correção' : 'Salvar nota');
  s.id = 'salvar-nota';
  s.onclick = async () => {
    const t = txt.value.trim();
    if (!t) { toast('Escreva a nota.', true); return; }
    const em = quando.valor();
    if (!em) { toast('Data inválida.', true); return; }
    const linha = { ocorrido_em: em, tipo, texto: t };
    const ok = await gravar(() => (n ? atualizar('events', n.id, linha) : inserir('events', linha)), n ? 'Nota corrigida.' : 'Nota salva.');
    if (ok) aoSalvar();
  };
  c.appendChild(s);
  return { atualizar: () => {} };
}

// ---------------------------------------------------------------- folhas de edicao

function folhaTpa(t) {
  abrirFolha('Editar TPA', (c) => {
    formTpa(c, t, fecharFolha);
    botaoApagar(c, 'Apagar esta TPA', 'water_changes', t.id);
  });
}
function folhaDose(d) {
  abrirFolha('Editar dose', (c) => {
    formDose(c, d, fecharFolha);
    botaoApagar(c, 'Apagar esta dose', 'dosings', d.id);
  });
}
function folhaNota(n) {
  abrirFolha('Editar nota', (c) => {
    formNota(c, n, fecharFolha);
    botaoApagar(c, 'Apagar esta nota', 'events', n.id);
  });
}

// ---------------------------------------------------------------- aba Registrar

/**
 * Monta o formulario da aba uma vez so. Nas recargas seguintes (o app recarrega sempre que volta
 * do bolso) so atualiza dicas e a lista de produtos: reconstruir apagaria o que ja foi digitado.
 */
function desenharRegistrar(forcar) {
  const abas = $('#r-abas');
  segmentado(abas, R_ABAS, rAba, (v) => { rAba = v; desenharRegistrar(true); });
  const caixa = $('#registrar');
  if (rForm && rForm.aba === rAba && !forcar) { rForm.atualizar(); rForm.embaixo(); return; }
  caixa.innerHTML = '';
  const card = el('div', 'card');
  const refazer = () => desenharRegistrar(true);
  let f;
  if (rAba === 'teste') f = formTeste(card, refazer);
  else if (rAba === 'tpa') f = formTpa(card, null, refazer);
  else if (rAba === 'dose') f = formDose(card, null, refazer);
  else if (rAba === 'nota') f = formNota(card, null, refazer);
  else if (rAba === 'alimentar') { card.classList.remove('card'); cartaoAlimentacao(card); f = { atualizar: () => { card.innerHTML = ''; cartaoAlimentacao(card); } }; }
  else { formHabitante(card, null, refazer); f = { atualizar: () => {} }; }
  caixa.appendChild(card);
  // Embaixo do formulario: os ultimos registros daquele tipo (tocar corrige) ou, na aba Animal,
  // os habitantes para registrar uma mudanca. Esta parte se redesenha a cada recarga, porque
  // nao tem nada digitado nela alem da busca, que fica guardada.
  const ult = el('div', 'pilha');
  caixa.appendChild(ult);
  const embaixo = () => {
    ult.innerHTML = '';
    if (rAba === 'animal') { animaisParaMudar(ult); return; }
    const itens = rAba === 'alimentar' ? itensDoJornal().filter((i) => i.alim).slice(0, 6) : itensDoJornal().filter((i) => i.tipo === rAba && !i.alim).slice(0, 6);
    if (itens.length) {
      ult.appendChild(el('h3', null, 'Últimos · toque para corrigir'));
      ult.appendChild(listaDoJornal(itens));
    }
  };
  rForm = { aba: rAba, atualizar: f.atualizar, embaixo };
  embaixo();
}

/** Aba Animal: achar um habitante e abrir a ficha dele (editar, saiu, morreu, caso de saude). */
function animaisParaMudar(caixa) {
  caixa.appendChild(el('h3', null, 'Mudança em um animal'));
  caixa.appendChild(el('div', 'sub', 'Toque para editar, registrar que saiu ou morreu, ou abrir um caso de saúde. Venda se lança em Finanças.'));
  const busca = document.createElement('input');
  busca.type = 'search';
  busca.id = 'busca-animal';
  busca.placeholder = 'Buscar pelo nome';
  busca.value = rBuscaAnimal;
  caixa.appendChild(busca);
  const lista = el('div', 'lista');
  caixa.appendChild(lista);
  const pinta = () => {
    lista.innerHTML = '';
    const q = rBuscaAnimal.trim().toLowerCase();
    const todos = dados.habitantes.filter((h) => h.status === 'ativo' && (!q || (h.nome_popular || '').toLowerCase().includes(q) || (h.nome_cientifico || '').toLowerCase().includes(q)))
      .sort((a, b) => a.nome_popular.localeCompare(b.nome_popular, 'pt-BR'));
    if (!todos.length) { lista.appendChild(el('div', 'vazio', q ? 'Nenhum habitante com esse nome.' : 'Nenhum habitante cadastrado.')); return; }
    todos.slice(0, q ? 30 : 12).forEach((h) => {
      const it = el('div', 'item clicavel');
      it.appendChild(seloAnimal(h, 30));
      const c = el('div', 'corpo');
      c.appendChild(el('div', 'titulo', (h.quantidade > 1 ? `${h.quantidade}× ` : '') + h.nome_popular));
      c.appendChild(el('div', 'sub', [rotuloDe(TIPOS_HAB, h.tipo), h.tipo === 'coral' ? rotuloDe(CATEGORIAS, h.categoria) : null].filter(Boolean).join(' · ')));
      it.appendChild(c);
      it.appendChild(el('span', 'medicao-seta', '›'));
      it.onclick = () => folhaHabitante(h);
      lista.appendChild(it);
    });
    if (!q && todos.length > 12) lista.appendChild(el('div', 'sub', `e mais ${todos.length - 12}. Use a busca.`));
  };
  busca.oninput = () => { rBuscaAnimal = busca.value; pinta(); };
  pinta();
}

// ---------------------------------------------------------------- jornal

const J_FILTROS = [['todos', 'Tudo'], ['teste', 'Testes'], ['tpa', 'TPAs'], ['dose', 'Doses'], ['nota', 'Notas'], ['financas', 'Finanças'], ['saude', 'Saúde']];
let jFiltro = 'todos';
let jBusca = ''; // o que esta digitado na lupa do Jornal

/** Tudo que aconteceu, do mais novo para o mais velho, com o que abre ao tocar. */
function itensDoJornal() {
  const itens = [];
  const nomes = {};
  (dados.produtosTodos || dados.produtos).forEach((p) => { nomes[p.id] = p.nome; });
  dados.testes.forEach((t) => itens.push({
    tipo: 'teste', tab: 'water_tests', id: t.id, em: new Date(t.medido_em).getTime(),
    titulo: `${ROTULOS[t.parametro] || t.parametro}: ${formatar(t.parametro, Number(t.valor))} ${UNIDADES[t.parametro] || ''}`.trim(),
    sub: ['teste de água', t.baixa_confianca ? 'leitura duvidosa' : null, t.observacao].filter(Boolean).join(' · '),
    cor: AREA.teste, ic: 'teste', abrir: () => folhaEditarTeste(t),
  }));
  dados.tpas.forEach((t) => itens.push({
    tipo: 'tpa', tab: 'water_changes', id: t.id, em: new Date(t.feita_em).getTime(), titulo: `TPA de ${String(t.litros).replace('.', ',')} L`,
    sub: [t.salinidade_nova_agua ? `água nova a ${formatar('salinidade', Number(t.salinidade_nova_agua))}` : null, t.metodo, t.observacao].filter(Boolean).join(' · ') || 'troca de água',
    cor: AREA.tpa, ic: 'tpa', abrir: () => folhaTpa(t),
  }));
  dados.doses.forEach((d) => itens.push({
    tipo: 'dose', tab: 'dosings', id: d.id, em: new Date(d.dosado_em).getTime(),
    titulo: `${nomes[d.product_id] || 'Dose'}: ${d.quantidade == null ? '' : String(d.quantidade).replace('.', ',')} ${d.unidade || ''}`.trim(),
    sub: ['dosagem', d.observacao].filter(Boolean).join(' · '), cor: AREA.dose, ic: 'dose', abrir: () => folhaDose(d),
  }));
  dados.notas.forEach((n) => itens.push({
    tipo: 'nota', tab: 'events', id: n.id, em: new Date(n.ocorrido_em).getTime(), titulo: n.texto || 'Nota',
    alim: n.tipo === 'alimentacao',
    sub: rotuloDe(NOTA_TIPOS, n.tipo).toLowerCase(), cor: n.tipo === 'alimentacao' ? AREA.animal : AREA.jornal, ic: n.tipo === 'alimentacao' ? 'alimentar' : 'nota', abrir: () => folhaNota(n),
  }));
  dados.financas.forEach((e) => itens.push({
    tipo: 'financas', tab: 'finance_entries', id: e.id, em: new Date(e.lancado_em).getTime(),
    titulo: `${e.descricao || catRotulo(e.categoria)}: ${dinheiro(e.valor)}`,
    sub: ['finanças', formaTexto(e), parcelaTexto(e)].filter(Boolean).join(' · '),
    cor: AREA.financas, ic: 'financas', abrir: () => folhaLancamento(e),
  }));
  dados.casos.forEach((cs) => itens.push({
    tipo: 'saude', tab: 'health_cases', id: cs.id, em: new Date(cs.aberto_em).getTime(), titulo: cs.titulo,
    sub: `saúde · ${rotuloDe(CASO_TIPOS, cs.tipo).toLowerCase()}${cs.fechado_em ? ' · fechado' : ' · em aberto'}`,
    cor: AREA.saude, ic: 'saude', abrir: () => folhaCaso(cs.id),
  }));
  // o jornal e o que ja aconteceu: parcela de cartao com data futura nao entra
  const agora = Date.now();
  return itens.filter((i) => i.em <= agora).sort((a, b) => b.em - a.em);
}

function listaDoJornal(itens) {
  const lista = el('div', 'lista');
  itens.forEach((i) => {
    const item = el('div', 'item clicavel');
    item.appendChild(selo(i.ic || 'nota', i.cor, 30));
    item.appendChild(el('div', 'hora', ddmm(i.em)));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', i.titulo));
    c.appendChild(el('div', 'sub', `${i.sub} · ${hhmm(i.em)}`));
    item.appendChild(c);
    item.appendChild(el('span', 'medicao-seta', '›'));
    item.onclick = i.abrir;
    item.dataset.k = `${i.tab}|${i.id}`;
    // caso de saude tem lembretes ligados a ele: apagar so por dentro
    deslizavel(item, [['Corrigir', 'editar', '', i.abrir]].concat(i.tipo === 'saude' ? [] : [['Apagar', 'apagar', 'mau', () => gravar(() => apagar(i.tab, i.id), 'Apagado.')]]));
    lista.appendChild(item);
  });
  return lista;
}

function oJornal(caixa) {
  const f = el('div', 'chips');
  chips(f, J_FILTROS, jFiltro, (v) => { jFiltro = v; desenharMais(); });
  caixa.appendChild(f);
  caixa.appendChild(el('div', 'sub', 'Toque num registro para corrigir ou apagar.'));
  const onde = el('div', 'pilha');
  caixa.appendChild(onde);
  const pinta = () => {
    onde.innerHTML = '';
    const itens = itensDoJornal().filter((i) => (jFiltro === 'todos' || i.tipo === jFiltro) && casaBusca(jBusca, i.titulo, i.sub, ddmm(i.em)));
    if (!itens.length) { onde.appendChild(el('div', 'vazio', jBusca.trim() ? `Nada com "${jBusca.trim()}".` : 'Nada registrado ainda.')); return; }
    onde.appendChild(listaDoJornal(itens.slice(0, 250)));
  };
  pinta();
  buscaQueAbre($('#m-abas'), 'Buscar no Jornal', jBusca, (v) => { jBusca = v; pinta(); });
}
