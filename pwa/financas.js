/*
 * Financas no iPhone: mesmas regras do tablet.
 *
 * Caixinha: entram deposito e venda; saem gasto no Pix e retirada. Cartao nao mexe na caixinha,
 * por isso ele tem a propria conta de "a pagar".
 *
 * Ciclo da fatura: do dia escolhido (padrao 16) ate a vespera do mesmo dia do mes seguinte, e o
 * ciclo leva o nome do mes em que termina.
 */
'use strict';

const CAT_DESPESA = [
  ['corais_peixes', 'Corais e peixes'], ['sal_suplementos', 'Sal e suplementos'], ['equipamentos', 'Equipamentos'],
  ['manutencao', 'Manutenção'], ['alimentacao', 'Alimentação'], ['outros', 'Outros'],
];
const CAT_RECEITA = [['venda_corais', 'Venda de corais e mudas'], ['venda_outros', 'Venda de outros itens'], ['outros', 'Outros']];
const AQUARIOS = [['marinho', 'Marinho'], ['doce', 'Água doce'], ['ambos', 'Ambos']];
const F_ABAS = [['resumo', 'Resumo do ciclo'], ['caixinha', 'Caixinha'], ['compras', 'Lista de compras']];

let fAba = 'resumo';
let fMesOffset = 0;
// pagina aberta ao tocar num numero do resumo (gastos, vendas, saldo); null = o resumo
let fDetalhe = null;
// categorias abertas em "Para onde foi"
const fAbertas = new Set();
/** Dia em que o ciclo vira. No tablet fica em Ajustes; aqui e local, com o mesmo padrao. */
const CICLO_DIA = Number(localStorage.getItem('luluco_ciclo_dia') || 16);

const catRotulo = (c) => (CAT_DESPESA.concat(CAT_RECEITA).find((x) => x[0] === c) || [c, c])[1];
const aquarioRotulo = (a) => (AQUARIOS.find((x) => x[0] === a) || [a, a])[1];
const dinheiro = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Em que ciclo cai uma data: antes do dia de virada ainda e o ciclo deste mes. */
function cicloDe(ms) {
  const d = new Date(ms);
  let ano = d.getFullYear();
  let mes = d.getMonth();
  if (d.getDate() >= CICLO_DIA) mes += 1;
  if (mes > 11) { mes -= 12; ano += 1; }
  return `${ano}-${String(mes + 1).padStart(2, '0')}`;
}
function cicloRotulo(chave) {
  const [a, m] = chave.split('-').map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function cicloAtual(offset) {
  const hoje = new Date();
  const base = cicloDe(hoje.getTime()).split('-').map(Number);
  const d = new Date(base[0], base[1] - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function caixaDelta(e) {
  if (e.tipo === 'aporte' || e.tipo === 'receita') return Number(e.valor);
  if (e.tipo === 'retirada') return -Number(e.valor);
  if (e.tipo === 'despesa' && e.forma === 'pix') return -Number(e.valor);
  return 0;
}
const emAberto = (e) => e.tipo === 'despesa' && e.forma === 'cartao' && !e.pago;
const podeQuitar = (e) => e.tipo === 'despesa' && e.forma === 'cartao';
const parcelaTexto = (e) => (e.parcela && e.parcelas > 1 ? `parcela ${e.parcela}/${e.parcelas}` : null);
// "Pagou com", igual ao tablet. Pix da conta principal e para quando a caixinha acabou: conta como
// gasto do ciclo, mas nao tira da caixinha nem fica "a pagar".
const FORMAS = [['pix', 'Pix caixinha'], ['pix_conta', 'Pix conta principal'], ['cartao', 'Crédito']];
const formaTexto = (e) => (e.tipo === 'aporte' ? 'Depósito' : e.tipo === 'retirada' ? 'Retirada'
  : (FORMAS.find((f) => f[0] === e.forma) || FORMAS[0])[1]);

function desenharFinancas() {
  segmentado($('#f-abas'), F_ABAS, fAba, (v) => { fAba = v; fDetalhe = null; desenharFinancas(); });
  const caixa = $('#financas');
  caixa.innerHTML = '';
  if (fAba === 'resumo' && fDetalhe) detalheDoCiclo(caixa);
  else if (fAba === 'resumo') resumoDoCiclo(caixa);
  else if (fAba === 'caixinha') aCaixinha(caixa);
  else aListaDeCompras(caixa);
}

function numeroGrande(alvo, rotulo, valor, cor, nota, abrir) {
  const c = el('div', `num${abrir ? ' clicavel' : ''}`);
  c.appendChild(el('div', 'eyebrow', rotulo + (abrir ? '  ›' : '')));
  if (abrir) c.onclick = abrir;
  const v = el('div', 'num-valor', dinheiro(valor));
  if (cor) v.style.color = cor;
  c.appendChild(v);
  if (nota) c.appendChild(el('div', 'num-nota', nota));
  alvo.appendChild(c);
  return c;
}

function resumoDoCiclo(caixa) {
  const chave = cicloAtual(fMesOffset);
  const doCiclo = dados.financas.filter((e) => cicloDe(new Date(e.lancado_em).getTime()) === chave);
  const gastos = doCiclo.filter((e) => e.tipo === 'despesa').reduce((a, e) => a + Number(e.valor), 0);
  const vendas = doCiclo.filter((e) => e.tipo === 'receita').reduce((a, e) => a + Number(e.valor), 0);
  const cartao = doCiclo.filter((e) => e.tipo === 'despesa' && e.forma === 'cartao').reduce((a, e) => a + Number(e.valor), 0);
  const aPagarTudo = dados.financas.filter(emAberto).reduce((a, e) => a + Number(e.valor), 0);
  const caixinha = dados.financas.reduce((a, e) => a + caixaDelta(e), 0);

  // navegacao de ciclo
  const nav = el('div', 'nav-mes');
  const antes = el('button', 'mini', '‹');
  antes.onclick = () => { fMesOffset -= 1; desenharFinancas(); };
  const dep = el('button', 'mini', '›');
  dep.onclick = () => { fMesOffset += 1; desenharFinancas(); };
  nav.appendChild(antes);
  const t = el('div', 'nav-mes-txt');
  t.appendChild(el('strong', null, 'Fatura de ' + cicloRotulo(chave)));
  t.appendChild(el('div', 'muted', `ciclo do dia ${CICLO_DIA}`));
  nav.appendChild(t);
  nav.appendChild(dep);
  caixa.appendChild(nav);

  // Os mesmos quatro do tablet, na mesma ordem. "No cartao" e "a pagar" viraram a linha fina
  // embaixo de Gastos: os dois sao recorte de Gastos, e com cinco numeros do mesmo peso nenhum
  // deles se le primeiro. Caixinha vem na frente porque e o unico que responde "posso comprar
  // isso?", que e a pergunta que leva alguem a abrir Financas.
  const recortes = [];
  if (cartao > 0) recortes.push(`${dinheiro(cartao)} no cartão`);
  if (aPagarTudo > 0) recortes.push(`${dinheiro(aPagarTudo)} a pagar`);
  const g = el('div', 'grid');
  numeroGrande(g, 'Caixinha hoje', caixinha, caixinha < 0 ? 'var(--critico)' : 'var(--ok)',
    dados.financas.every((e) => caixaDelta(e) === 0) ? 'nenhum depósito ainda' : 'saldo atual, não é do mês',
    () => { fAba = 'caixinha'; desenharFinancas(); window.scrollTo(0, 0); });
  const abrir = (t) => () => { fDetalhe = t; desenharFinancas(); window.scrollTo(0, 0); };
  numeroGrande(g, 'Gastos do ciclo', gastos, null, recortes.join(' · ') || null, abrir('gastos'));
  caixa.appendChild(g);
  const g2 = el('div', 'grid');
  numeroGrande(g2, 'Saldo do mês', vendas - gastos, vendas - gastos >= 0 ? 'var(--ok)' : 'var(--aviso)', null, abrir('saldo'));
  numeroGrande(g2, 'Vendas', vendas, vendas > 0 ? 'var(--ok)' : null, null, abrir('vendas'));
  caixa.appendChild(g2);

  const novo = el('button', 'primary cheio', 'Novo lançamento');
  novo.onclick = () => folhaLancamento(null);
  caixa.appendChild(novo);

  // para onde foi o dinheiro
  const porCat = {};
  doCiclo.filter((e) => e.tipo === 'despesa').forEach((e) => { porCat[e.categoria] = (porCat[e.categoria] || 0) + Number(e.valor); });
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  if (cats.length) {
    caixa.appendChild(el('h3', null, 'Para onde foi'));
    const lista = el('div', 'lista');
    cats.forEach(([c, v]) => {
      // tocar abre ali mesmo os gastos da categoria (o que, quando, quanto)
      const aberta = fAbertas.has(c);
      const doCat = doCiclo.filter((e) => e.tipo === 'despesa' && e.categoria === c).sort((a, b) => new Date(b.lancado_em) - new Date(a.lancado_em));
      const i = el('div', 'item coluna clicavel');
      const linha = el('div', 'linha-cheia');
      linha.appendChild(el('span', null, `${aberta ? '▾' : '▸'} ${catRotulo(c)}`));
      linha.appendChild(el('span', 'muted', doCat.length === 1 ? '1 gasto' : `${doCat.length} gastos`));
      linha.appendChild(el('strong', null, dinheiro(v)));
      i.appendChild(linha);
      const barra = el('div', 'barra');
      const dentro = el('div', 'barra-dentro');
      dentro.style.width = `${Math.max(2, (v / gastos) * 100)}%`;
      barra.appendChild(dentro);
      i.appendChild(barra);
      i.onclick = () => { if (aberta) fAbertas.delete(c); else fAbertas.add(c); desenharFinancas(); };
      lista.appendChild(i);
      if (aberta) {
        const sub = el('div', 'lista sublista');
        sub.dataset.l = `sub:${c}`;
        doCat.forEach((e) => sub.appendChild(linhaLancamento(e)));
        lista.appendChild(sub);
      }
    });
    caixa.appendChild(lista);
  }

  caixa.appendChild(el('h3', null, 'Lançamentos'));
  const lista = el('div', 'lista');
  if (!doCiclo.length) lista.appendChild(el('div', 'vazio', 'Nada lançado neste ciclo.'));
  doCiclo.sort((a, b) => new Date(b.lancado_em) - new Date(a.lancado_em)).forEach((e) => lista.appendChild(linhaLancamento(e)));
  caixa.appendChild(lista);
}

/** Pagina de um numero do resumo: gastos e vendas do ciclo, ou entradas e saidas (saldo). */
function detalheDoCiclo(caixa) {
  const chave = cicloAtual(fMesOffset);
  const doCiclo = dados.financas.filter((e) => cicloDe(new Date(e.lancado_em).getTime()) === chave)
    .sort((a, b) => new Date(b.lancado_em) - new Date(a.lancado_em));
  const voltar = el('button', 'mini', '‹ Voltar ao resumo');
  voltar.onclick = () => { fDetalhe = null; desenharFinancas(); };
  caixa.appendChild(voltar);
  const titulo = { gastos: 'Gastos do ciclo', vendas: 'Vendas', saldo: 'Entradas e saídas' }[fDetalhe];
  caixa.appendChild(el('h2', 'titulo-pagina', titulo));
  caixa.appendChild(el('div', 'muted', 'Fatura de ' + cicloRotulo(chave)));
  const soma = (l) => l.reduce((a, e) => a + Number(e.valor), 0);
  const bloco = (nome, l, porCat) => {
    const cab = el('div', 'linha-cheia');
    cab.appendChild(el('h3', null, nome));
    cab.appendChild(el('strong', null, dinheiro(soma(l))));
    caixa.appendChild(cab);
    if (!l.length) { caixa.appendChild(el('div', 'vazio', 'Nada neste ciclo.')); return; }
    if (porCat) {
      const pc = {};
      l.forEach((e) => { pc[e.categoria] = (pc[e.categoria] || 0) + Number(e.valor); });
      caixa.appendChild(el('div', 'muted', Object.entries(pc).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${catRotulo(c)} ${dinheiro(v)}`).join(' · ')));
    }
    const lista = el('div', 'lista');
    l.forEach((e) => lista.appendChild(linhaLancamento(e)));
    caixa.appendChild(lista);
  };
  const desp = doCiclo.filter((e) => e.tipo === 'despesa');
  const rec = doCiclo.filter((e) => e.tipo === 'receita');
  if (fDetalhe === 'gastos') bloco('Gastos', desp, true);
  else if (fDetalhe === 'vendas') bloco('Vendas', rec, true);
  else {
    const sd = soma(rec) - soma(desp);
    const v = el('div', 'num-valor', `Saldo ${dinheiro(sd)}`);
    v.style.color = sd >= 0 ? 'var(--ok)' : 'var(--aviso)';
    caixa.appendChild(v);
    bloco('Entradas', rec, false);
    bloco('Saídas', desp, true);
  }
}

function linhaLancamento(e) {
  const quitado = podeQuitar(e) && e.pago;
  const i = el('div', 'item');
  i.dataset.k = e.id;
  i.dataset.st = quitado ? 'feito' : emAberto(e) ? 'aberto' : '';
  const entrada = e.tipo === 'receita' || e.tipo === 'aporte';
  i.appendChild(selo(entrada ? 'financas' : 'dose', quitado ? '#5B6573' : entrada ? AREA.financas : AREA.calc, 30));
  // data, estado e forma vao todos para a linha de baixo: na largura do iPhone o titulo quebrava
  // em tres linhas quando cada um queria a propria coluna
  const c = el('div', 'corpo');
  c.appendChild(el('div', `titulo${quitado ? ' feito' : ''}`, e.descricao || catRotulo(e.categoria)));
  const sub = el('div', 'sub');
  sub.appendChild(el('span', null, [ddmm(new Date(e.lancado_em).getTime()), formaTexto(e), parcelaTexto(e)].filter(Boolean).join(' · ')));
  c.appendChild(sub);
  // o estado sai do meio do texto e vira pilula, como no Gluco
  if (quitado) c.appendChild(pilula('paga', ZONA.ideal));
  else if (emAberto(e)) c.appendChild(pilula('a pagar', ZONA.atencao));
  i.appendChild(c);
  const v = el('div', 'valor-linha', (entrada ? '+ ' : '- ') + dinheiro(e.valor));
  if (entrada) v.style.color = 'var(--ok)';
  else if (quitado) v.style.color = 'var(--fraco)';
  i.appendChild(v);
  i.onclick = () => (podeQuitar(e) ? folhaQuitar(e) : folhaLancamento(e));
  if (emAberto(e)) deslizavel(i, [['Já paguei', 'certo', 'bom', () => gravar(() => atualizar('finance_entries', e.id, { pago: true }), `${e.descricao || catRotulo(e.categoria)}: paga.`)], ['Editar', 'editar', '', () => folhaLancamento(e)]]);
  return i;
}

/** Quitar uma parcela ou a compra inteira. Nao muda o gasto do ciclo: muda o "a pagar". */
function folhaQuitar(e) {
  abrirFolha(e.descricao || catRotulo(e.categoria), (c) => {
    c.appendChild(el('p', 'muted', [dinheiro(e.valor), parcelaTexto(e), 'Cartão'].filter(Boolean).join(' · ')));
    c.appendChild(el('p', 'muted', e.pago
      ? 'Esta parcela está marcada como paga.'
      : 'Marcar como paga só tira do "a pagar". O gasto continua contando no ciclo em que foi lançado.'));
    const irmas = e.grupo ? dados.financas.filter((x) => x.grupo === e.grupo && emAberto(x)) : [];
    if (irmas.length > 1) c.appendChild(el('p', 'muted', `Esta compra tem ${irmas.length} parcelas em aberto.`));

    const acao = async (ids, pago) => {
      ocupado(true);
      try {
        for (const id of ids) await atualizar('finance_entries', id, { pago });
        await recarregar();
        fecharFolha();
        toast(pago ? 'Quitada.' : 'Desmarcada.');
      } catch (err) { toast(`Não salvou: ${err.message}`, true); } finally { ocupado(false); }
    };

    if (e.pago) {
      const b = el('button', null, 'Desmarcar');
      b.onclick = () => acao([e.id], false);
      c.appendChild(b);
    } else {
      const b = el('button', 'primary', 'Já paguei esta');
      b.onclick = () => acao([e.id], true);
      c.appendChild(b);
      if (irmas.length > 1) {
        const b2 = el('button', null, `Quitar as ${irmas.length} em aberto`);
        b2.onclick = () => acao(irmas.map((x) => x.id), true);
        c.appendChild(b2);
      }
    }
    const ed = el('button', null, 'Editar');
    ed.onclick = () => folhaLancamento(e);
    c.appendChild(ed);
  });
}

/** Novo lancamento ou edicao. Parcelado cria uma entrada por fatura, como no tablet. */
/** Mesma regra do tablet (MainViewModel.darBaixaPorVenda): tira a quantidade; zerou, sai como vendido. */
async function darBaixaPorVenda(h, n, valor) {
  const q = Math.min(Math.max(1, Math.round(n)), h.quantidade || 1);
  const hoje = new Date();
  const dm = `${String(hoje.getDate()).padStart(2, '0')}/${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  const resto = (h.quantidade || 1) - q;
  const nota = resto > 0 ? `Vendidas ${q} un. em ${dm} por ${dinheiro(valor)}.` : `Vendido em ${dm} por ${dinheiro(valor)}.`;
  const obs = [h.observacao, nota].filter(Boolean).join('\n');
  await atualizar('livestock', h.id, resto > 0 ? { quantidade: resto, observacao: obs }
    : { status: 'vendido', removido_em: hojeIso(), observacao: obs });
}

function folhaLancamento(existente) {
  // "existente" serve para duas coisas: pre-preencher a folha e dizer se e edicao. Depositar e
  // Retirar passam um objeto so para pre-preencher o tipo, com id null. Como o teste era so
  // "existe objeto?", o deposito entrava no caminho da edicao e mandava um PATCH para id=null,
  // que o banco recusa ("invalid input syntax for type uuid"). Edicao e quem tem id.
  const editando = Boolean(existente && existente.id);
  const titulo = editando ? 'Editar lançamento'
    : existente && existente.tipo === 'aporte' ? 'Depositar na caixinha'
    : existente && existente.tipo === 'retirada' ? 'Retirar da caixinha'
    : 'Novo lançamento';
  abrirFolha(titulo, (c) => {
    let tipo = existente ? existente.tipo : 'despesa';
    let categoria = existente ? existente.categoria : 'outros';
    let aquario = existente ? existente.aquario : 'marinho';
    let forma = existente ? existente.forma : 'pix';
    let parcelas = existente && existente.parcelas ? existente.parcelas : 1;

    const linhaTipo = el('div', 'chips');
    const linhaCat = el('div', 'chips');
    const linhaAq = el('div', 'chips');
    const linhaForma = el('div', 'chips');
    const linhaParc = el('label');
    // venda de algo do aquario: procura o habitante e, ao salvar, da baixa nele
    const caixaHab = el('div', 'venda-hab');
    let vendido = null;
    let baixa = true;

    const desc = document.createElement('input');
    desc.type = 'text';
    desc.placeholder = 'Descrição';
    desc.value = existente ? existente.descricao || '' : '';
    const valor = document.createElement('input');
    valor.type = 'number';
    valor.inputMode = 'decimal';
    valor.step = '0.01';
    valor.placeholder = 'Valor';
    valor.value = existente ? existente.valor : '';
    const obs = document.createElement('input');
    obs.type = 'text';
    obs.placeholder = 'Observação (opcional)';
    obs.value = existente ? existente.observacao || '' : '';

    const redesenhar = () => {
      chips(linhaTipo, [['despesa', 'Gasto'], ['receita', 'Venda'], ['aporte', 'Depósito'], ['retirada', 'Retirada']], tipo, (v) => { tipo = v; redesenhar(); });
      const caixaTipo = tipo === 'aporte' || tipo === 'retirada';
      linhaCat.classList.toggle('hidden', caixaTipo);
      linhaAq.classList.toggle('hidden', caixaTipo);
      linhaForma.classList.toggle('hidden', tipo !== 'despesa');
      linhaParc.classList.toggle('hidden', !(tipo === 'despesa' && forma === 'cartao') || !!existente);
      if (!caixaTipo) {
        chips(linhaCat, tipo === 'receita' ? CAT_RECEITA : CAT_DESPESA, categoria, (v) => { categoria = v; redesenhar(); });
        chips(linhaAq, AQUARIOS, aquario, (v) => { aquario = v; redesenhar(); });
      }
      if (tipo === 'despesa') {
        chips(linhaForma, FORMAS, forma, (v) => { forma = v; redesenhar(); });
        linhaForma.prepend(el('div', 'campo-rot rot-chips', 'Pagou com'));
      }
      desenharVendaHab();
    };

    const busca = document.createElement('input');
    busca.type = 'search';
    busca.placeholder = 'Procurar no aquário (ex.: hammer)';
    const achados = el('div', 'lista');
    const qtd = document.createElement('input');
    qtd.type = 'number';
    qtd.inputMode = 'numeric';
    qtd.min = '1';
    qtd.value = '1';
    const pintaAchados = () => {
      achados.innerHTML = '';
      const q = busca.value.trim().toLowerCase();
      if (!q) return;
      const l = dados.habitantes.filter((h) => h.status === 'ativo' && !h.deleted_at
        && ((h.nome_popular || '').toLowerCase().includes(q) || (h.nome_cientifico || '').toLowerCase().includes(q))).slice(0, 6);
      if (!l.length) { achados.appendChild(el('div', 'muted', 'Nada com esse nome no aquário. Pode lançar a venda assim mesmo.')); return; }
      l.forEach((h) => {
        const it = el('div', 'item clicavel');
        const corpo = el('div', 'corpo');
        corpo.appendChild(el('div', 'titulo', h.nome_popular));
        corpo.appendChild(el('div', 'sub', [h.categoria, h.local_no_aquario, h.quantidade > 1 ? `${h.quantidade} un.` : null].filter(Boolean).join(' · ')));
        it.appendChild(corpo);
        it.onclick = () => {
          vendido = h; baixa = true; qtd.value = '1';
          if (!desc.value.trim()) desc.value = h.nome_popular;
          if (h.tipo === 'coral') categoria = 'venda_corais';
          redesenhar();
        };
        achados.appendChild(it);
      });
    };
    busca.oninput = pintaAchados;
    function desenharVendaHab() {
      caixaHab.innerHTML = '';
      if (tipo !== 'receita' || editando) return;
      caixaHab.appendChild(el('div', 'campo-rot', 'Do aquário (opcional)'));
      if (!vendido) { caixaHab.appendChild(busca); caixaHab.appendChild(achados); pintaAchados(); return; }
      const card = el('div', 'card');
      const topo = el('div', 'linha-cheia');
      topo.appendChild(el('strong', null, vendido.nome_popular));
      const trocar = el('button', 'mini', 'Trocar');
      trocar.onclick = () => { vendido = null; redesenhar(); };
      topo.appendChild(trocar);
      card.appendChild(topo);
      const lb = el('label', 'linha-chave');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = baixa;
      cb.onchange = () => { baixa = cb.checked; redesenhar(); };
      lb.appendChild(cb);
      lb.appendChild(el('span', null, baixa ? 'Dar baixa no aquário' : 'Não dar baixa (ex.: vendi uma muda e a colônia fica)'));
      card.appendChild(lb);
      if (baixa && vendido.quantidade > 1) {
        const lq = el('label');
        lq.appendChild(el('span', null, `Quantos saíram (de ${vendido.quantidade}; se sair tudo, vai para Vendidos)`));
        lq.appendChild(qtd);
        card.appendChild(lq);
      }
      caixaHab.appendChild(card);
    }

    linhaParc.appendChild(el('span', null, 'Em quantas parcelas'));
    const selParc = document.createElement('select');
    for (let i = 1; i <= 24; i++) {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = i === 1 ? 'à vista' : `${i}x`;
      selParc.appendChild(o);
    }
    selParc.value = String(parcelas);
    selParc.onchange = () => { parcelas = Number(selParc.value); };
    linhaParc.appendChild(selParc);

    [linhaTipo, caixaHab, desc, valor, linhaCat, linhaAq, linhaForma, linhaParc, obs].forEach((x) => c.appendChild(x));
    redesenhar();

    const salvar = el('button', 'primary', 'Salvar');
    salvar.onclick = async () => {
      const v = parseFloat(String(valor.value).replace(',', '.'));
      if (!Number.isFinite(v) || v <= 0) { toast('Qual o valor?', true); return; }
      ocupado(true);
      try {
        const base = {
          tipo, categoria: tipo === 'aporte' || tipo === 'retirada' ? 'outros' : categoria,
          descricao: desc.value.trim(), aquario, forma: tipo === 'despesa' ? forma : 'pix',
          observacao: obs.value.trim() || null,
        };
        if (editando) {
          await atualizar('finance_entries', existente.id, { ...base, valor: v });
        } else if (tipo === 'despesa' && forma === 'cartao' && parcelas > 1) {
          // parcelas iguais e a sobra dos centavos na ultima, como o cartao faz
          const grupo = crypto.randomUUID();
          const parte = Math.floor((v / parcelas) * 100) / 100;
          const linhas = [];
          const hoje = new Date();
          for (let i = 0; i < parcelas; i++) {
            const quando = new Date(hoje.getFullYear(), hoje.getMonth() + i, hoje.getDate(), hoje.getHours(), hoje.getMinutes());
            linhas.push({
              ...base, valor: i === parcelas - 1 ? Math.round((v - parte * (parcelas - 1)) * 100) / 100 : parte,
              lancado_em: quando.toISOString(), parcela: i + 1, parcelas, grupo,
            });
          }
          await inserir('finance_entries', linhas);
        } else {
          await inserir('finance_entries', { ...base, valor: v, lancado_em: new Date().toISOString() });
          if (tipo === 'receita' && vendido && baixa) await darBaixaPorVenda(vendido, Number(qtd.value) || 1, v);
        }
        await recarregar();
        fecharFolha();
        toast('Salvo.');
      } catch (err) { toast(`Não salvou: ${err.message}`, true); } finally { ocupado(false); }
    };
    c.appendChild(salvar);

    if (editando) {
      botaoSegurar(c, 'Apagar lançamento', existente.parcelas > 1 ? `Segure para apagar. Sai só a parcela ${existente.parcela} de ${existente.parcelas}.` : 'Segure para apagar. Ele sai do balanço e da caixinha.',
        async () => { if (await gravar(() => apagar('finance_entries', existente.id), 'Apagado.')) fecharFolha(); });
    }
  });
}

function aCaixinha(caixa) {
  const movs = dados.financas.filter((e) => caixaDelta(e) !== 0).sort((a, b) => new Date(a.lancado_em) - new Date(b.lancado_em));
  let acc = 0;
  const linhas = movs.map((e) => { acc += caixaDelta(e); return [e, acc]; }).reverse();

  const g = el('div', 'grid');
  numeroGrande(g, 'Saldo da caixinha', acc, acc < 0 ? 'var(--critico)' : null);
  caixa.appendChild(g);
  caixa.appendChild(el('p', 'muted', 'Entram depósitos e vendas. Saem gastos no Pix e retiradas. Compra no cartão não mexe na caixinha: ela tem a conta "a pagar" própria.'));

  const bot = el('div', 'linha-botoes');
  const dep = el('button', 'primary', 'Depositar');
  dep.onclick = () => folhaLancamento({ tipo: 'aporte', categoria: 'outros', aquario: 'marinho', forma: 'pix', valor: '', descricao: '', id: null });
  const ret = el('button', null, 'Retirar');
  ret.onclick = () => folhaLancamento({ tipo: 'retirada', categoria: 'outros', aquario: 'marinho', forma: 'pix', valor: '', descricao: '', id: null });
  bot.appendChild(dep);
  bot.appendChild(ret);
  caixa.appendChild(bot);

  caixa.appendChild(el('h3', null, 'Histórico'));
  const lista = el('div', 'lista');
  if (!linhas.length) lista.appendChild(el('div', 'vazio', 'Nenhum movimento ainda.'));
  linhas.slice(0, 80).forEach(([e, saldo]) => {
    const d = caixaDelta(e);
    const i = el('div', 'item');
    i.dataset.k = e.id;
    i.appendChild(selo('financas', d > 0 ? AREA.financas : AREA.calc, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', e.descricao || formaTexto(e)));
    c.appendChild(el('div', 'sub', `${ddmm(new Date(e.lancado_em).getTime())} · saldo depois: ${dinheiro(saldo)}`));
    i.appendChild(c);
    const v = el('div', 'valor-linha', (d > 0 ? '+ ' : '- ') + dinheiro(Math.abs(d)));
    v.style.color = d > 0 ? 'var(--ok)' : 'var(--creme)';
    i.appendChild(v);
    lista.appendChild(i);
  });
  caixa.appendChild(lista);
}

function aListaDeCompras(caixa) {
  const abertos = dados.compras.filter((i) => !i.comprado_em);
  const comprados = dados.compras.filter((i) => i.comprado_em).slice(0, 20);

  const novo = el('button', 'primary cheio', 'Novo item');
  novo.onclick = () => folhaItem(null);
  caixa.appendChild(novo);

  caixa.appendChild(el('h3', null, 'Para comprar'));
  const lista = el('div', 'lista');
  if (!abertos.length) lista.appendChild(el('div', 'vazio', 'Lista vazia.'));
  abertos.forEach((it) => {
    const i = el('div', 'item');
    i.appendChild(selo('mais', AREA.equip, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', it.nome));
    c.appendChild(el('div', 'sub', [catRotulo(it.categoria), aquarioRotulo(it.aquario), it.valor_medio ? `~${dinheiro(it.valor_medio)}` : null].filter(Boolean).join(' · ')));
    i.appendChild(c);
    const b = el('button', 'mini', 'Comprei');
    b.onclick = (ev) => { ev.stopPropagation(); folhaComprei(it); };
    i.appendChild(b);
    i.onclick = () => folhaItem(it);
    i.dataset.k = it.id;
    deslizavel(i, [['Comprei', 'comprar', 'bom', () => folhaComprei(it)], ['Apagar', 'apagar', 'mau', () => gravar(() => apagar('shopping_items', it.id), `${it.nome}: apagado.`)]]);
    lista.appendChild(i);
  });
  caixa.appendChild(lista);

  if (comprados.length) {
    caixa.appendChild(el('h3', null, 'Comprados'));
    const l2 = el('div', 'lista');
    comprados.forEach((it) => {
      const i = el('div', 'item');
      i.appendChild(el('div', 'hora', ddmm(new Date(it.comprado_em).getTime())));
      const c = el('div', 'corpo');
      c.appendChild(el('div', 'titulo feito', it.nome));
      i.appendChild(c);
      if (it.valor_pago) i.appendChild(el('div', 'valor-linha', dinheiro(it.valor_pago)));
      // Comprado tambem abre: era a unica lista do app onde a linha nao tinha volta.
      i.onclick = () => folhaItem(it);
      i.dataset.k = it.id;
      l2.appendChild(i);
    });
    caixa.appendChild(l2);
  }
}

function folhaItem(existente) {
  abrirFolha(existente ? 'Editar item' : 'Novo item', (c) => {
    let categoria = existente ? existente.categoria : 'outros';
    let aquario = existente ? existente.aquario : 'marinho';
    const nome = document.createElement('input');
    nome.type = 'text';
    nome.placeholder = 'O que falta comprar';
    nome.value = existente ? existente.nome : '';
    const preco = document.createElement('input');
    preco.type = 'number';
    preco.inputMode = 'decimal';
    preco.step = '0.01';
    preco.placeholder = 'Valor estimado (opcional)';
    preco.value = existente && existente.valor_medio ? existente.valor_medio : '';
    const lc = el('div', 'chips');
    const la = el('div', 'chips');
    const pintaCat = () => chips(lc, CAT_DESPESA, categoria, (v) => { categoria = v; pintaCat(); });
    const pintaAq = () => chips(la, AQUARIOS, aquario, (v) => { aquario = v; pintaAq(); });
    pintaCat();
    pintaAq();
    [nome, preco, lc, la].forEach((x) => c.appendChild(x));

    const b = el('button', 'primary', 'Salvar');
    b.onclick = async () => {
      if (!nome.value.trim()) { toast('Qual item?', true); return; }
      ocupado(true);
      try {
        const linha = { nome: nome.value.trim(), categoria, aquario, valor_medio: parseFloat(String(preco.value).replace(',', '.')) || null };
        if (existente) await atualizar('shopping_items', existente.id, linha);
        else await inserir('shopping_items', linha);
        await recarregar();
        fecharFolha();
        toast('Salvo.');
      } catch (err) { toast(err.message, true); } finally { ocupado(false); }
    };
    c.appendChild(b);

    // Apagar item da lista. Existia no tablet e nao existia aqui: no celular so dava para
    // editar ou marcar como comprado, e marcar algo que nunca foi comprado como comprado
    // sujaria o historico de gasto so para tirar a linha da tela.
    if (existente) {
      botaoSegurar(c, 'Apagar item', null, async () => { if (await gravar(() => apagar('shopping_items', existente.id), 'Apagado.')) fecharFolha(); });
    }
  });
}

/** "Comprei": marca o item e lanca o gasto, como no tablet. */
function folhaComprei(item) {
  abrirFolha(`Comprei: ${item.nome}`, (c) => {
    let forma = 'pix';
    let parcelas = 1;
    const valor = document.createElement('input');
    valor.type = 'number';
    valor.inputMode = 'decimal';
    valor.step = '0.01';
    valor.placeholder = 'Quanto pagou';
    if (item.valor_medio) valor.value = item.valor_medio;
    const lf = el('div', 'chips');
    const lp = el('label');
    lp.appendChild(el('span', null, 'Em quantas parcelas'));
    const sel = document.createElement('select');
    for (let i = 1; i <= 24; i++) {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = i === 1 ? 'à vista' : `${i}x`;
      sel.appendChild(o);
    }
    sel.onchange = () => { parcelas = Number(sel.value); };
    lp.appendChild(sel);
    const atualiza = () => {
      chips(lf, FORMAS, forma, (v) => { forma = v; atualiza(); });
      lf.prepend(el('div', 'campo-rot rot-chips', 'Pagou com'));
      lp.classList.toggle('hidden', forma !== 'cartao');
    };
    atualiza();
    [valor, lf, lp].forEach((x) => c.appendChild(x));

    const b = el('button', 'primary', 'Confirmar compra');
    b.onclick = async () => {
      const v = parseFloat(String(valor.value).replace(',', '.'));
      if (!Number.isFinite(v) || v <= 0) { toast('Quanto custou?', true); return; }
      ocupado(true);
      try {
        const base = { tipo: 'despesa', categoria: item.categoria, descricao: item.nome, aquario: item.aquario, forma, shopping_item_id: item.id };
        if (forma === 'cartao' && parcelas > 1) {
          const grupo = crypto.randomUUID();
          const parte = Math.floor((v / parcelas) * 100) / 100;
          const hoje = new Date();
          const linhas = [];
          for (let i = 0; i < parcelas; i++) {
            const quando = new Date(hoje.getFullYear(), hoje.getMonth() + i, hoje.getDate(), hoje.getHours(), hoje.getMinutes());
            linhas.push({ ...base, valor: i === parcelas - 1 ? Math.round((v - parte * (parcelas - 1)) * 100) / 100 : parte, lancado_em: quando.toISOString(), parcela: i + 1, parcelas, grupo });
          }
          await inserir('finance_entries', linhas);
        } else {
          await inserir('finance_entries', { ...base, valor: v, lancado_em: new Date().toISOString() });
        }
        await atualizar('shopping_items', item.id, { comprado_em: new Date().toISOString(), valor_pago: v });
        await recarregar();
        fecharFolha();
        toast('Compra lançada.');
      } catch (err) { toast(`Não salvou: ${err.message}`, true); } finally { ocupado(false); }
    };
    c.appendChild(b);
  });
}
