/*
 * Aba "Mais", parte do aquario: habitantes, equipamentos, produtos e a calculadora de sal.
 *
 * Mesmas tabelas e mesmos valores permitidos do tablet (CHECKs do schema), para que o que se
 * cadastra no celular apareca igual la. No celular a vantagem e o teclado: cadastrar um peixe com
 * nome cientifico e origem e muito mais rapido digitando no iPhone do que no Fire.
 */
'use strict';

const TIPOS_HAB = [['coral', 'Coral'], ['peixe', 'Peixe'], ['invertebrado', 'Invertebrado'], ['anemona', 'Anêmona'], ['alga', 'Alga']];
const TIPOS_HAB_PLURAL = { coral: 'Corais', peixe: 'Peixes', invertebrado: 'Invertebrados', anemona: 'Anêmonas', alga: 'Algas' };
const CATEGORIAS = [['LPS', 'LPS'], ['SPS', 'SPS'], ['mole', 'Soft'], ['zoa', 'Zoa/Paly'], ['outro', 'Outro']];
const TIPOS_EQUIP = [
  ['skimmer', 'Skimmer'], ['bomba_circulacao', 'Circulação'], ['bomba_retorno', 'Retorno'], ['luminaria', 'Luminária'],
  ['termostato', 'Termostato'], ['osmose', 'Osmose'], ['outro', 'Outro'],
];
const TIPOS_PROD = [['suplemento', 'Suplemento'], ['aditivo', 'Aditivo'], ['tratamento', 'Tratamento'], ['midia_filtrante', 'Mídia'], ['outro', 'Outro']];
const UNIDADES_DOSE = [['gotas', 'gotas'], ['ml', 'ml'], ['g', 'g'], ['colher', 'colher'], ['outra', 'outra']];
const rotuloDe = (lista, v) => (lista.find((x) => x[0] === v) || [v, v])[1];

/** Campo de texto ou numero, com rotulo em cima. Devolve o input. */
function campo(c, rotulo, valor, tipo, dica) {
  const l = el('label', 'campo');
  l.appendChild(el('span', 'campo-rot', rotulo));
  const i = document.createElement('input');
  i.type = tipo === 'numero' ? 'text' : (tipo || 'text');
  if (tipo === 'numero') i.inputMode = 'decimal';
  i.value = valor == null ? '' : String(valor);
  if (dica) i.placeholder = dica;
  l.appendChild(i);
  c.appendChild(l);
  return i;
}
const texto = (i) => i.value.trim() || null;
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dataCurta = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') + '/' + iso.slice(2, 4) : '');

async function salvarLinha(tabela, existente, linha, msg) {
  ocupado(true);
  try {
    if (existente && existente.id) await atualizar(tabela, existente.id, linha);
    else await inserir(tabela, linha);
    await recarregar();
    fecharFolha();
    toast(msg || 'Salvo.');
    return true;
  } catch (err) { toast(`Não salvou: ${err.message}`, true); return false; } finally { ocupado(false); }
}

// ---------------------------------------------------------------- habitantes

let habHistorico = false;
let habBusca = ''; // o que esta digitado na lupa do Aquario
// filtro e ordem ficam guardados neste iPhone
const habPref = (k, padrao) => { try { return localStorage.getItem(k) || padrao; } catch (_) { return padrao; } };
const habGuardar = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* ok */ } };
let habClasse = habPref('hab_classe', 'todos');
let habOrdem = habPref('hab_ordem', 'nome');
const HAB_CLASSES = [['todos', 'Todos'], ['LPS', 'LPS'], ['SPS', 'SPS'], ['mole', 'Soft'], ['zoa', 'Zoa/Paly'], ['peixe', 'Peixes'], ['outros', 'Outros']];
const HAB_ORDENS = [['nome', 'Nome'], ['novos', 'Mais novos'], ['antigos', 'Mais antigos'], ['quantidade', 'Quantidade']];

/** Mesmo filtro do tablet: Soft inclui zoanthus e palythoa; Zoa/Paly mostra so eles. */
function habFiltro(h) {
  if (habClasse === 'todos') return true;
  if (habClasse === 'peixe') return h.tipo === 'peixe';
  if (h.tipo === 'peixe') return false;
  if (habClasse === 'mole') return h.categoria === 'mole' || h.categoria === 'zoa';
  if (habClasse === 'outros') return !['LPS', 'SPS', 'mole', 'zoa'].includes(h.categoria);
  return h.categoria === habClasse;
}

function habOrdenar(lista) {
  const nome = (a, b) => a.nome_popular.localeCompare(b.nome_popular, 'pt-BR');
  const semData = (a, b) => (!a.adicionado_em) - (!b.adicionado_em);
  return [...lista].sort((a, b) => {
    if (habOrdem === 'novos') return semData(a, b) || (b.adicionado_em || '').localeCompare(a.adicionado_em || '') || nome(a, b);
    if (habOrdem === 'antigos') return semData(a, b) || (a.adicionado_em || '').localeCompare(b.adicionado_em || '') || nome(a, b);
    if (habOrdem === 'quantidade') return (b.quantidade || 0) - (a.quantidade || 0) || nome(a, b);
    return nome(a, b);
  });
}

function desenharAquario(caixa) {
  const ativos = dados.habitantes.filter((h) => h.status === 'ativo');
  const saiu = dados.habitantes.filter((h) => h.status !== 'ativo');

  // resumo em mosaico: quantos de cada, contando a quantidade e nao a linha
  const g = el('div', 'grid');
  const soma = (t) => ativos.filter((h) => h.tipo === t).reduce((a, h) => a + (h.quantidade || 0), 0);
  // cada tipo com o seu desenho e a sua cor (antes os dois tinham a mesma estrela)
  [['coral', 'Corais', 'lps', '#F0A267'], ['peixe', 'Peixes', 'peixe', '#6AA8FF']].forEach(([t, r, ic, cor]) => g.appendChild(mosaico(ic, cor, String(soma(t)), null, r)));
  caixa.appendChild(g);
  const outros = ativos.filter((h) => !['coral', 'peixe'].includes(h.tipo)).reduce((a, h) => a + (h.quantidade || 0), 0);
  if (outros) caixa.appendChild(el('div', 'sub', `e mais ${outros} entre invertebrados, anêmonas e algas`));

  const topo = el('div', 'linha-botoes');
  const novo = el('button', 'primary fab', 'Adicionar habitante');
  novo.onclick = () => folhaHabitante(null);
  topo.appendChild(novo);
  caixa.appendChild(topo);

  const seg = el('div', 'chips');
  segmentado(seg, [['ativos', `No aquário · ${ativos.length}`], ['historico', `Saíram · ${saiu.length}`]], habHistorico ? 'historico' : 'ativos',
    (v) => { habHistorico = v === 'historico'; desenharMais(); });
  caixa.appendChild(seg);

  const filtro = el('div', 'chips');
  chips(filtro, HAB_CLASSES, habClasse, (v) => { habClasse = v; habGuardar('hab_classe', v); desenharMais(); });
  caixa.appendChild(filtro);
  const ordem = el('div', 'chips');
  ordem.appendChild(el('span', 'sub rotulo-chips', 'Ordenar:'));
  const oc = el('div', 'chips');
  chips(oc, HAB_ORDENS, habOrdem, (v) => { habOrdem = v; habGuardar('hab_ordem', v); desenharMais(); });
  [...oc.childNodes].forEach((b) => ordem.appendChild(b));
  caixa.appendChild(ordem);

  const onde = el('div', 'pilha');
  caixa.appendChild(onde);
  const pinta = () => { onde.innerHTML = ''; habLista(onde, (habHistorico ? saiu : ativos).filter(habFiltro).filter((h) => casaBusca(habBusca, h.nome_popular, h.nome_cientifico, h.local_no_aquario, h.categoria && rotuloDe(CATEGORIAS, h.categoria)))); };
  pinta();
  buscaQueAbre($('#m-abas'), 'Buscar no aquário', habBusca, (v) => { habBusca = v; pinta(); });
}

/** Os habitantes filtrados, agrupados por tipo. */
function habLista(caixa, lista) {
  if (!lista.length) { caixa.appendChild(el('div', 'vazio', habBusca.trim() ? `Ninguém com "${habBusca.trim()}" nesse filtro.` : habHistorico ? 'Ninguém saiu do aquário com esse filtro.' : 'Nenhum habitante com esse filtro.')); return; }
  const porData = habOrdem === 'novos' || habOrdem === 'antigos';

  TIPOS_HAB.forEach(([tipo]) => {
    const grupo = habOrdenar(lista.filter((h) => h.tipo === tipo));
    if (!grupo.length) return;
    caixa.appendChild(el('h3', null, `${TIPOS_HAB_PLURAL[tipo]} · ${grupo.reduce((a, h) => a + (h.quantidade || 0), 0)}`));
    const l = el('div', 'lista');
    grupo.forEach((h) => {
      const item = el('div', 'item clicavel');
      item.dataset.k = h.id;
      item.appendChild(seloAnimal(h, 36));
      const c = el('div', 'corpo');
      c.appendChild(el('div', 'titulo', (h.quantidade > 1 ? `${h.quantidade}× ` : '') + h.nome_popular));
      const entrada = porData ? (h.adicionado_em ? `entrou ${dataCurta(h.adicionado_em)}` : 'sem data de entrada') : null;
      const sub = [entrada, h.nome_cientifico, h.categoria && rotuloDe(CATEGORIAS, h.categoria), h.local_no_aquario].filter(Boolean).join(' · ');
      if (sub) c.appendChild(el('div', 'sub', sub));
      if (h.status !== 'ativo') c.appendChild(pilula(h.status === 'morto' ? `morreu ${dataCurta(h.removido_em)}` : h.status === 'vendido' ? `vendido ${dataCurta(h.removido_em)}` : `saiu ${dataCurta(h.removido_em)}`, '#A7B6CC'));
      else if (h.revisar) c.appendChild(pilula('confirmar dados', ZONA.atencao));
      item.appendChild(c);
      item.onclick = () => folhaHabitante(h);
      l.appendChild(item);
    });
    caixa.appendChild(l);
  });
}

/**
 * Formulario do habitante, usado na folha (novo ou edicao) e dentro da aba Registrar.
 * `aoSalvar` roda depois de gravar e recarregar.
 */
function formHabitante(c, h, aoSalvar) {
  let tipo = h ? h.tipo : 'coral';
  let categoria = h ? h.categoria : 'LPS';
  const linhaTipo = el('div', 'chips');
  const linhaCat = el('div', 'chips');
  c.appendChild(linhaTipo);
  c.appendChild(linhaCat);
  const redesenhar = () => {
    chips(linhaTipo, TIPOS_HAB, tipo, (v) => { tipo = v; redesenhar(); });
    linhaCat.style.display = tipo === 'coral' ? '' : 'none';
    chips(linhaCat, CATEGORIAS, categoria, (v) => { categoria = v; redesenhar(); });
  };
  redesenhar();

  const nome = campo(c, 'Nome popular', h && h.nome_popular, 'text', 'ex.: Torch verde');
  const qtd = campo(c, 'Quantidade', h ? h.quantidade : 1, 'numero');
  const valor = campo(c, 'Valor pago, R$ (opcional)', h && h.valor_pago != null ? String(h.valor_pago).replace('.', ',') : '', 'numero', 'ex.: 150');
  const data = campo(c, 'Entrou no aquário em', h ? h.adicionado_em : hojeIso(), 'date');
  const origem = campo(c, 'Origem (opcional)', h && h.origem, 'text', 'loja, amigo, frag...');
  const cient = campo(c, 'Nome científico (opcional)', h && h.nome_cientifico, 'text', 'ex.: Euphyllia glabrescens');
  const local = campo(c, 'Local no aquário (opcional)', h && h.local_no_aquario, 'text', 'ex.: rocha da esquerda, meia altura');
  const obs = campo(c, 'Observação (opcional)', h && h.observacao, 'text');
  // so no cadastro novo: o valor pago fica no habitante; o gasto em Financas e outro registro, e
  // quem ja lancou a compra la nao pode ganhar um segundo gasto sem querer
  let lancar = null;
  if (!h) {
    const lb = el('label', 'linha-chave');
    lancar = document.createElement('input');
    lancar.type = 'checkbox';
    lb.appendChild(lancar);
    lb.appendChild(el('span', null, 'Depois de salvar, abrir o gasto em Finanças'));
    c.appendChild(lb);
  }

  const salvar = el('button', 'primary', h && h.revisar ? 'Salvar e confirmar' : h ? 'Salvar' : 'Adicionar ao aquário');
  salvar.id = h ? 'salvar-habitante' : 'salvar-habitante-novo';
  salvar.onclick = async () => {
    const q = parseInt(qtd.value, 10);
    if (!texto(nome)) { toast('Falta o nome.', true); return; }
    if (!Number.isFinite(q) || q < 0) { toast('Quantidade inválida.', true); return; }
    let v = null;
    if (valor.value.trim()) {
      v = numero(valor.value);
      if (v == null || v < 0) { toast('Valor inválido.', true); return; }
    }
    const linha = {
      tipo, nome_popular: texto(nome), quantidade: q,
      categoria: tipo === 'coral' ? categoria : null,
      nome_cientifico: texto(cient), local_no_aquario: texto(local), origem: texto(origem),
      adicionado_em: data.value || null, observacao: texto(obs), valor_pago: v || null,
      revisar: false, // editar pelo Lucas confirma o item, como no tablet
    };
    const abrirGasto = lancar && lancar.checked && v;
    const ok = await gravar(() => (h ? atualizar('livestock', h.id, linha) : inserir('livestock', linha)), h ? 'Atualizado.' : 'Adicionado ao aquário.');
    if (!ok) return;
    aoSalvar();
    if (abrirGasto) folhaLancamento({ tipo: 'despesa', categoria: 'corais_peixes', aquario: 'marinho', forma: 'pix', valor: v, descricao: linha.nome_popular, id: null });
  };
  c.appendChild(salvar);
}

function folhaHabitante(h) {
  abrirFolha(h ? h.nome_popular : 'Novo habitante', (c) => {
    formHabitante(c, h, fecharFolha);

    if (!h) return;
    fotoNaFicha(c, h);
    fichaDoHabitante(c, h);
    // Saida e morte mudam o status e guardam a data: o habitante sai da lista mas fica no
    // historico, como no tablet. Apagar e so para cadastro errado.
    const linha = el('div', 'linha-botoes');
    if (h.status === 'ativo') {
      [['removido', 'Saiu do aquário'], ['morto', 'Morreu']].forEach(([st, rot]) => {
        const b = el('button', null, rot);
        b.onclick = async () => {
          if (!await perguntar(`${h.nome_popular}: ${rot.toLowerCase()} hoje?`, 'Sai da lista e fica no histórico.')) return;
          salvarLinha('livestock', h, { status: st, removido_em: hojeIso() }, 'Movido para o histórico.');
        };
        linha.appendChild(b);
      });
    } else {
      const b = el('button', null, 'Voltar para o aquário');
      b.onclick = () => salvarLinha('livestock', h, { status: 'ativo', removido_em: null }, 'De volta ao aquário.');
      linha.appendChild(b);
    }
    c.appendChild(linha);
    botaoSegurar(c, 'Apagar cadastro', 'Só se foi engano. Para saída ou morte, use os botões de cima, que guardam o histórico.',
      async () => { if (await gravar(() => apagar('livestock', h.id), 'Apagado.')) fecharFolha(); });
  });
}

/** O que o tablet mostra na pagina do habitante: saude, ficha da especie e protocolo de entrada. */
function fichaDoHabitante(c, h) {
  const meus = dados.casos.filter((x) => x.livestock_id === h.id);
  c.appendChild(el('div', 'eyebrow', 'Saúde'));
  meus.forEach((cs) => {
    const it = el('button', 'medicao');
    it.appendChild(el('span', 'medicao-valor', cs.titulo));
    it.appendChild(el('span', 'medicao-data largo', cs.fechado_em ? 'fechado' : 'em aberto'));
    it.appendChild(el('span', 'medicao-seta', '›'));
    it.onclick = () => folhaCaso(cs.id);
    c.appendChild(it);
  });
  const linha = el('div', 'linha-botoes');
  const novo = el('button', null, 'Abrir caso de saúde');
  novo.onclick = () => folhaCasoForm(null, h.id);
  linha.appendChild(novo);
  if (h.tipo === 'coral' && h.status === 'ativo') {
    const pr = el('button', null, 'Protocolo de entrada');
    pr.onclick = () => folhaProtocoloCoral(h);
    linha.appendChild(pr);
  }
  c.appendChild(linha);

  const ficha = (dados.fichas || []).filter((f) => f.livestock_id === h.id).sort((a, b) => new Date(b.gerada_em) - new Date(a.gerada_em))[0];
  if (!ficha) return;
  let o = ficha.conteudo_json;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (_) { o = null; } }
  if (!o) return;
  const det = document.createElement('details');
  det.className = 'ficha-especie';
  det.appendChild(el('summary', null, `Ficha da espécie (${ficha.confirmada_pelo_usuario ? 'conferida por você' : 'gerada por IA, confira'})`));
  const campoF = (rot, v) => { if (v != null && String(v).trim()) det.appendChild(el('div', 'sub', `${rot}: ${v}`)); };
  campoF('Nome científico provável', o.nome_cientifico);
  campoF('Tipo', o.tipo);
  campoF('Dificuldade', o.dificuldade);
  campoF('Agressividade', o.agressividade);
  campoF('Alcance de tentáculos/pólipos', o.alcance_tentaculos);
  campoF('Distância recomendada', o.distancia_recomendada);
  if (o.volume_minimo_l != null) campoF('Volume mínimo', `${Math.round(Number(o.volume_minimo_l))} L`);
  campoF('Parâmetros', o.parametros);
  campoF('Iluminação', o.iluminacao);
  campoF('Fluxo', o.fluxo);
  campoF('Compatibilidade', o.compatibilidade);
  if (Array.isArray(o.conflitos) && o.conflitos.length) {
    det.appendChild(el('div', 'sub aviso-txt', 'Conflitos com o inventário:'));
    o.conflitos.forEach((x) => { if (x) det.appendChild(el('div', 'sub', `· ${x.com || ''}: ${x.motivo || ''}`)); });
  }
  campoF('Observações', o.observacoes);
  if (!ficha.confirmada_pelo_usuario) {
    const ok = el('button', 'mini', 'Conferi, está certa');
    ok.onclick = async () => { if (await gravar(() => atualizar('species_info', ficha.id, { confirmada_pelo_usuario: true }), 'Ficha conferida.')) fecharFolha(); };
    det.appendChild(ok);
  }
  c.appendChild(det);
}

// ---------------------------------------------------------------- equipamentos

function desenharEquipamentos(caixa) {
  const topo = el('div', 'linha-botoes');
  const novo = el('button', 'primary fab', 'Adicionar equipamento');
  novo.onclick = () => folhaEquipamento(null);
  topo.appendChild(novo);
  caixa.appendChild(topo);
  const ativos = dados.equipamentos.filter((e) => e.ativo);
  if (!ativos.length) { caixa.appendChild(el('div', 'vazio', 'Nenhum equipamento cadastrado.')); return; }
  const l = el('div', 'lista');
  ativos.sort((a, b) => TIPOS_EQUIP.findIndex((t) => t[0] === a.tipo) - TIPOS_EQUIP.findIndex((t) => t[0] === b.tipo)).forEach((e) => {
    const item = el('div', 'item clicavel');
    item.dataset.k = e.id;
    item.appendChild(selo('manutencao', AREA.equip, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', [e.marca, e.modelo].filter(Boolean).join(' ') || rotuloDe(TIPOS_EQUIP, e.tipo)));
    c.appendChild(el('div', 'sub', [rotuloDe(TIPOS_EQUIP, e.tipo), e.instalado_em && `desde ${dataCurta(e.instalado_em)}`].filter(Boolean).join(' · ')));
    if (e.configuracao) c.appendChild(el('div', 'sub', e.configuracao));
    item.appendChild(c);
    item.onclick = () => folhaEquipamento(e);
    l.appendChild(item);
  });
  caixa.appendChild(l);
}

function folhaEquipamento(e) {
  abrirFolha(e ? 'Editar equipamento' : 'Novo equipamento', (c) => {
    let tipo = e ? e.tipo : 'outro';
    const linhaTipo = el('div', 'chips');
    c.appendChild(linhaTipo);
    const r = () => chips(linhaTipo, TIPOS_EQUIP, tipo, (v) => { tipo = v; r(); });
    r();
    const marca = campo(c, 'Marca', e && e.marca);
    const modelo = campo(c, 'Modelo', e && e.modelo);
    const desde = campo(c, 'Instalado em', e && e.instalado_em, 'date');
    const conf = campo(c, 'Configuração (opcional)', e && e.configuracao, 'text', 'ex.: 60% branco, 100% azul, 10h às 20h');
    const obs = campo(c, 'Observação (opcional)', e && e.observacao);
    const s = el('button', 'primary', 'Salvar');
    s.onclick = () => salvarLinha('equipment', e, {
      tipo, marca: texto(marca), modelo: texto(modelo), instalado_em: desde.value || null,
      configuracao: texto(conf), observacao: texto(obs),
    });
    c.appendChild(s);
    if (e) {
      const tirar = el('button', 'ghost perigo', 'Tirar de uso');
      tirar.onclick = () => salvarLinha('equipment', e, { ativo: false }, 'Fora de uso.');
      c.appendChild(tirar);
    }
  });
}

// ---------------------------------------------------------------- produtos

function desenharProdutos(caixa) {
  const topo = el('div', 'linha-botoes');
  const novo = el('button', 'primary fab', 'Adicionar produto');
  novo.onclick = () => folhaProduto(null);
  topo.appendChild(novo);
  caixa.appendChild(topo);
  caixa.appendChild(el('div', 'sub', `Doses calculadas para ${numeroCurto(volume())} L, a litragem de dosagem do aquário.`));
  if (!dados.produtos.length) { caixa.appendChild(el('div', 'vazio', 'Nenhum produto cadastrado.')); return; }
  const l = el('div', 'lista');
  dados.produtos.forEach((p) => {
    const item = el('div', 'item clicavel');
    item.dataset.k = p.id;
    item.appendChild(selo('dose', AREA.dose, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', p.nome));
    c.appendChild(el('div', 'sub', [p.marca, rotuloDe(TIPOS_PROD, p.tipo)].filter(Boolean).join(' · ')));
    item.appendChild(c);
    // a dose para o volume do aquario, que e o numero que se usa na hora
    if (p.dose_quantidade != null && p.dose_base_litros) {
      const q = Number(p.dose_quantidade) * volume() / Number(p.dose_base_litros);
      item.appendChild(el('div', 'valor-linha', `${numeroCurto(q)} ${p.dose_unidade || ''}`.trim()));
    }
    item.onclick = () => folhaProduto(p);
    l.appendChild(item);
  });
  caixa.appendChild(l);
}

const numeroCurto = (v) => (Math.round(v * 100) / 100).toLocaleString('pt-BR');

function folhaProduto(p) {
  abrirFolha(p ? 'Editar produto' : 'Novo produto', (c) => {
    let tipo = p ? p.tipo : 'suplemento';
    let unidade = p ? p.dose_unidade || 'ml' : 'ml';
    const linhaTipo = el('div', 'chips');
    c.appendChild(linhaTipo);
    const nome = campo(c, 'Nome', p && p.nome, 'text', 'ex.: Supreme Goni');
    const marca = campo(c, 'Marca', p && p.marca, 'text', 'ex.: Chasque');
    c.appendChild(el('div', 'campo-rot', 'Dose do rótulo'));
    const qtd = campo(c, 'Quantidade', p && p.dose_quantidade != null ? String(p.dose_quantidade).replace('.', ',') : '', 'numero');
    const linhaUn = el('div', 'chips');
    c.appendChild(linhaUn);
    const base = campo(c, 'Para quantos litros', p && p.dose_base_litros != null ? String(p.dose_base_litros).replace('.', ',') : '', 'numero', 'ex.: 100');
    const obs = campo(c, 'Observação (opcional)', p && p.observacao);
    const r = () => {
      chips(linhaTipo, TIPOS_PROD, tipo, (v) => { tipo = v; r(); });
      chips(linhaUn, UNIDADES_DOSE, unidade, (v) => { unidade = v; r(); });
    };
    r();
    const s = el('button', 'primary', 'Salvar');
    s.onclick = () => {
      if (!texto(nome)) { toast('Falta o nome.', true); return; }
      const q = numero(qtd.value);
      const b = numero(base.value);
      if (b != null && b <= 0) { toast('Os litros da dose têm que ser maiores que zero.', true); return; }
      salvarLinha('products', p, {
        nome: texto(nome), marca: texto(marca), tipo, dose_quantidade: q, dose_unidade: q != null ? unidade : null,
        dose_base_litros: b, observacao: texto(obs),
      });
    };
    c.appendChild(s);
    if (p) {
      const tirar = el('button', 'ghost perigo', 'Parei de usar');
      tirar.onclick = () => salvarLinha('products', p, { ativo: false }, 'Fora da lista.');
      c.appendChild(tirar);
    }
  });
}

// ---------------------------------------------------------------- calculadora de sal

/*
 * Mesmas contas do tablet (Calculadoras.kt), lineares em (densidade - 1):
 *   agua nova:  gramas = litros x g/L x (alvo - 1) / 0,025
 *   balde fraco: gramas = litros x g/L x (alvo - medido) / 0,025
 *   balde forte: agua de osmose = litros x ((medido - 1) / (alvo - 1) - 1)
 * O "g/L do seu sal" fica guardado neste aparelho.
 */
// o digitado sobrevive a tela ser redesenhada (o app recarrega ao voltar do bolso)
const salEstado = { litros: '15', alvo: '1,025', vol: '15', med: '', quer: '1,025' };

function desenharSal(caixa) {
  caixa.appendChild(el('h3', null, 'Mistura de sal'));
  let gpl = 37;
  try { gpl = Number(localStorage.getItem('sal_gpl')) || 37; } catch (_) { /* navegador sem armazenamento */ }

  const cfg = el('div', 'card');
  const g = campo(cfg, 'Seu sal para 1,025 (g/L)', String(gpl).replace('.', ','), 'numero');
  cfg.appendChild(el('div', 'sub', 'Fica salvo no celular. Para o seu sal, 35 a 39 g por litro de água de osmose.'));
  caixa.appendChild(cfg);

  const nova = el('div', 'card');
  nova.appendChild(el('div', 'eyebrow', 'Preparar água nova'));
  const litros = campo(nova, 'Água de osmose (L)', salEstado.litros, 'numero');
  const alvo = campo(nova, 'Salinidade alvo', salEstado.alvo, 'numero');
  const r1 = el('div', 'resultado');
  nova.appendChild(r1);
  caixa.appendChild(nova);

  const balde = el('div', 'card');
  balde.appendChild(el('div', 'eyebrow', 'Corrigir balde pronto'));
  const vol = campo(balde, 'Volume no balde (L)', salEstado.vol, 'numero');
  const med = campo(balde, 'Mediu', salEstado.med, 'numero', 'ex.: 22 ou 1,022');
  const quer = campo(balde, 'Quer', salEstado.quer, 'numero');
  balde.appendChild(el('div', 'sub', 'Pode digitar só o final: 22 vira 1,022.'));
  const r2 = el('div', 'resultado');
  balde.appendChild(r2);
  caixa.appendChild(balde);

  const res = (alvoEl, grande, pequeno) => {
    alvoEl.innerHTML = '';
    if (!grande) return;
    alvoEl.appendChild(el('div', 'resultado-grande', grande));
    if (pequeno) alvoEl.appendChild(el('div', 'sub', pequeno));
  };
  const fmt3 = (v) => v.toFixed(3).replace('.', ',');

  const calcular = () => {
    Object.assign(salEstado, { litros: litros.value, alvo: alvo.value, vol: vol.value, med: med.value, quer: quer.value });
    const gv = numero(g.value);
    if (gv != null && gv >= 20 && gv <= 50) { try { localStorage.setItem('sal_gpl', String(gv)); } catch (_) { /* sem armazenamento */ } }
    const l = numero(litros.value);
    const t = salinidade(numero(alvo.value));
    if (gv && l && t && t > 1) res(r1, `${Math.round(l * gv * (t - 1) / 0.025)} g de sal`, `${numeroCurto(l)} L a ${numeroCurto(gv)} g/L para ${fmt3(t)}`);
    else res(r1, null);

    const v = numero(vol.value);
    const m = salinidade(numero(med.value));
    const q = salinidade(numero(quer.value));
    if (!(gv && v && m && q && m > 1 && q > 1)) { res(r2, null); return; }
    if (Math.abs(m - q) < 0.0005) res(r2, 'Já está no ponto', 'Diferença menor que 0,0005.');
    else if (m < q) res(r2, `Adicione ${Math.round(v * gv * (q - m) / 0.025)} g de sal`, 'Misture bem e meça de novo depois de uns 30 min.');
    else res(r2, `Adicione ${numeroCurto(v * ((m - 1) / (q - 1) - 1))} L de água de osmose`, `O balde vai ficar com ${numeroCurto(v * (m - 1) / (q - 1))} L.`);
  };
  [g, litros, alvo, vol, med, quer].forEach((i) => { i.oninput = calcular; });
  calcular();
  desenharCalcExtras(caixa);
}
