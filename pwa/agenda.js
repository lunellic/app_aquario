/*
 * Agenda: o mes em grade, o que esta marcado em cada dia e o que vem pela frente.
 *
 * Diferente do "Hoje" do Painel, aqui a rotina aparece so no dia em que esta marcada: a grade e o
 * calendario, nao a lista de pendencia. A pendencia arrastada continua no Painel, que e onde ela
 * tem que cobrar.
 *
 * Da para marcar atividade em qualquer dia, inclusive nos proximos. Ela entra como rotina de uma
 * vez so (recorrencia "unica", com a data em proxima_em), exatamente como o tablet faz.
 */
'use strict';

const DIAS_CAB = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const TIPOS_ATIV = [
  ['manutencao', 'Manutenção'], ['tpa', 'TPA'], ['teste', 'Teste'], ['dosagem', 'Dosagem'], ['outro', 'Outro'],
];

let agMes = null;
let agDia = null;

const chaveDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mesmoDia = (a, b) => a && b && chaveDia(a) === chaveDia(b);

/**
 * O que esta marcado em `dia`. Rotina com data (intervalo ou uma vez so) aparece so no dia marcado;
 * diaria e dias da semana, no dia que cair. Mesma regra do agendaOn do tablet.
 */
function agendaDoDia(dia) {
  const logs = {};
  dados.logs.filter((l) => !l.deleted_at).forEach((l) => {
    const k = `${l.routine_id}|${new Date(l.previsto_para).getTime()}`;
    if (!logs[k] || new Date(l.updated_at) > new Date(logs[k].updated_at)) logs[k] = l;
  });
  return dados.rotinas
    .map((r) => {
      if (!r.ativa || r.deleted_at) return null;
      let due;
      if (r.recorrencia === 'diaria' || r.recorrencia === 'dias_da_semana') due = vencimento(r, dia);
      else if (r.proxima_em && mesmoDia(new Date(r.proxima_em), dia)) due = new Date(r.proxima_em).getTime();
      if (due == null) return null;
      return { rotina: r, due, log: logs[`${r.id}|${due}`] || null };
    })
    .filter(Boolean)
    .sort((a, b) => a.due - b.due);
}

function desenharAgenda(caixa) {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  if (!agMes) agMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  if (!agDia) agDia = new Date(hoje);

  // cabecalho do mes
  const topo = el('div', 'nav-mes');
  const ant = el('button', 'mini', '‹');
  ant.onclick = () => { agMes = new Date(agMes.getFullYear(), agMes.getMonth() - 1, 1); desenharMais(); };
  const dep = el('button', 'mini', '›');
  dep.onclick = () => { agMes = new Date(agMes.getFullYear(), agMes.getMonth() + 1, 1); desenharMais(); };
  const t = el('div', 'nav-mes-txt');
  const nomeMes = agMes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const bt = el('button', 'mes-pilula', nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1));
  bt.onclick = () => { agMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1); agDia = new Date(hoje); desenharMais(); };
  t.appendChild(bt);
  topo.appendChild(ant);
  topo.appendChild(t);
  topo.appendChild(dep);
  caixa.appendChild(topo);

  // grade
  const grade = el('div', 'mes');
  DIAS_CAB.forEach((d, i) => {
    const c = el('div', 'mes-cab', d);
    if (i === 0 || i === 6) c.style.color = 'var(--fraco)';
    grade.appendChild(c);
  });
  const primeiro = new Date(agMes.getFullYear(), agMes.getMonth(), 1);
  const inicio = new Date(primeiro);
  inicio.setDate(1 - primeiro.getDay()); // domingo antes do dia 1
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    const foraDoMes = d.getMonth() !== agMes.getMonth();
    const cel = el('button', `mes-dia${foraDoMes ? ' fora' : ''}${mesmoDia(d, agDia) ? ' escolhido' : ''}${mesmoDia(d, hoje) ? ' hoje' : ''}`);
    cel.dataset.dia = chaveDia(d);
    cel.appendChild(el('span', 'mes-num', String(d.getDate())));
    const pontos = el('span', 'mes-pontos');
    const tipos = [...new Set(agendaDoDia(d).map((o) => o.rotina.tipo))].slice(0, 4);
    tipos.forEach((tp) => {
      const pt = el('span', 'mes-ponto');
      pt.style.background = areaDaRotina(tp)[1];
      pontos.appendChild(pt);
    });
    cel.appendChild(pontos);
    cel.onclick = () => { agDia = d; if (foraDoMes) agMes = new Date(d.getFullYear(), d.getMonth(), 1); desenharMais(); };
    grade.appendChild(cel);
  }
  caixa.appendChild(grade);

  // o dia escolhido
  const rotulo = agDia.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const h = el('h3', null, mesmoDia(agDia, hoje) ? 'Hoje' : rotulo.charAt(0).toUpperCase() + rotulo.slice(1));
  caixa.appendChild(h);

  const itens = agendaDoDia(agDia);
  const lista = el('div', 'lista');
  if (!itens.length) lista.appendChild(el('div', 'vazio', 'Nada marcado neste dia.'));
  itens.forEach((o) => lista.appendChild(linhaDoDia(o)));
  caixa.appendChild(lista);

  const b = el('button', 'primary fab', 'Marcar atividade neste dia');
  b.onclick = () => folhaAtividade(agDia);
  caixa.appendChild(b);

  // o que vem pela frente, para nao precisar abrir dia por dia
  caixa.appendChild(el('h3', null, 'Próximos 14 dias'));
  const prox = el('div', 'lista');
  const vistos = [];
  for (let i = 1; i <= 14; i++) {
    const d = new Date(hoje);
    d.setDate(hoje.getDate() + i);
    agendaDoDia(d).forEach((o) => vistos.push({ d, o }));
  }
  if (!vistos.length) prox.appendChild(el('div', 'vazio', 'Nada marcado nos próximos 14 dias.'));
  vistos.slice(0, 30).forEach(({ d, o }) => {
    const i = el('div', 'item');
    const [ic, cor] = areaDaRotina(o.rotina.tipo);
    i.appendChild(selo(ic, cor, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', o.rotina.titulo));
    const quando = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    c.appendChild(el('div', 'sub', `${quando} · ${hhmm(o.due)}`));
    i.appendChild(c);
    if (!o.log || !['feito', 'pulado'].includes(o.log.status)) i.appendChild(acoesAdiar(o));
    prox.appendChild(i);
  });
  caixa.appendChild(prox);
}

/**
 * Atividade de uma vez so num dia: vira rotina com recorrencia "unica", como no tablet. Comeca sem
 * horario (vale o dia todo); horario so se ele ligar. `depois` roda apos salvar.
 */
function folhaAtividade(dia, depois) {
  const rotulo = dia.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  abrirFolha(`Nova atividade: ${rotulo}`, (c) => {
    let tipo = 'manutencao';
    const titulo = campo(c, 'O que fazer', '', 'text', 'ex.: limpar o skimmer');
    titulo.id = 'ativ-titulo';
    const lt = el('div', 'chips');
    const pinta = () => chips(lt, TIPOS_ATIV, tipo, (v) => { tipo = v; pinta(); });
    pinta();
    c.appendChild(lt);
    const lh = el('label', 'linha-chave');
    const comH = document.createElement('input');
    comH.type = 'checkbox';
    comH.id = 'ativ-com-hora';
    lh.appendChild(comH);
    lh.appendChild(el('span', null, 'Com horário'));
    c.appendChild(lh);
    const hora = document.createElement('input');
    hora.type = 'time';
    hora.id = 'ativ-hora';
    hora.value = '19:00';
    hora.style.display = 'none';
    c.appendChild(hora);
    const dica = el('div', 'sub', 'Sem horário: vale o dia todo e só atrasa depois da meia-noite.');
    c.appendChild(dica);
    comH.onchange = () => { hora.style.display = comH.checked ? '' : 'none'; dica.style.display = comH.checked ? 'none' : ''; };
    const instr = campo(c, 'Observação (opcional)', '', 'text');

    const b = el('button', 'primary', 'Marcar');
    b.id = 'ativ-salvar';
    b.onclick = async () => {
      if (!titulo.value.trim()) { toast('O que fazer?', true); return; }
      // sem horario, a hora so compoe a data interna (o dia e o que vale)
      const [hh, mm] = (comH.checked && hora.value ? hora.value : '19:00').split(':').map(Number);
      const quando = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hh || 0, mm || 0);
      const ok = await gravar(() => inserir('routines', {
        titulo: titulo.value.trim(), tipo, recorrencia: 'unica',
        horario: `${String(hh || 0).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`,
        com_horario: comH.checked, proxima_em: quando.toISOString(),
        instrucao: instr.value.trim() || null, ativa: true,
      }), 'Marcado.');
      if (ok) (depois || fecharFolha)();
    };
    c.appendChild(b);
  });
}

/** Linha de uma ocorrencia do dia: tocar abre a rotina para mexer. */
/** Adiar (e pular, la dentro) numa atividade em aberto do calendario, como na lista de hoje. */
function acoesAdiar(o) {
  const acoes = el('div', 'acoes-rotina');
  const ad = el('button', 'mini ghost', 'Adiar');
  ad.setAttribute('aria-haspopup', 'menu');
  ad.onclick = (e) => { e.stopPropagation(); menuAdiar(ad, o); };
  acoes.appendChild(ad);
  return acoes;
}

function linhaDoDia(o) {
  const st = o.log ? o.log.status : 'pendente';
  const resolvido = st === 'feito' || st === 'pulado';
  const i = el('div', 'item clicavel');
  const [ic, cor] = areaDaRotina(o.rotina.tipo);
  i.appendChild(selo(ic, resolvido ? '#7F91AD' : cor, 30));
  const c = el('div', 'corpo');
  c.appendChild(el('div', `titulo${resolvido ? ' feito' : ''}`, o.rotina.titulo));
  const partes = [o.rotina.com_horario === false ? 'sem horário' : hhmm(o.due)];
  if (resolvido) partes.push(foiAdiada(o.log) ? o.log.observacao.toLowerCase() : st === 'feito' ? 'feito' : 'pulado');
  if (o.rotina.recorrencia !== 'unica' || o.rotina.depois_da_tpa) partes.push(rotQuando(o.rotina).split(' · ')[0]);
  if (o.rotina.instrucao) partes.push(o.rotina.instrucao);
  c.appendChild(el('div', 'sub', partes.join(' · ')));
  i.appendChild(c);
  if (!resolvido) i.appendChild(acoesAdiar(o));
  i.appendChild(el('span', 'medicao-seta', '›'));
  i.onclick = () => folhaRotina(o.rotina);
  return i;
}

/** Um dia em folha: o que esta marcado nele (tocar edita) e o botao de marcar atividade. */
function folhaDia(dia) {
  const rotulo = dia.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  abrirFolha(rotulo.charAt(0).toUpperCase() + rotulo.slice(1), (c) => {
    const itens = agendaDoDia(dia);
    const lista = el('div', 'lista');
    if (!itens.length) lista.appendChild(el('div', 'vazio', 'Nada marcado neste dia.'));
    itens.forEach((o) => lista.appendChild(linhaDoDia(o)));
    c.appendChild(lista);
    const b = el('button', 'primary', 'Adicionar atividade neste dia');
    b.id = 'dia-adicionar';
    b.onclick = () => folhaAtividade(dia, () => folhaDia(dia));
    c.appendChild(b);
  });
}

let calPainelMes = null;

/** Calendario do mes no Painel, embaixo da rotina: tocar num dia abre a folha do dia. */
function desenharCalPainel() {
  const caixa = $('#cal-painel');
  if (!caixa) return;
  caixa.innerHTML = '';
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  if (!calPainelMes) calPainelMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const topo = el('div', 'nav-mes');
  const ant = el('button', 'mini', '‹');
  ant.onclick = () => { calPainelMes = new Date(calPainelMes.getFullYear(), calPainelMes.getMonth() - 1, 1); desenharCalPainel(); };
  const dep = el('button', 'mini', '›');
  dep.onclick = () => { calPainelMes = new Date(calPainelMes.getFullYear(), calPainelMes.getMonth() + 1, 1); desenharCalPainel(); };
  const nome = calPainelMes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const t = el('div', 'nav-mes-txt');
  const bt = el('button', 'mes-pilula', nome.charAt(0).toUpperCase() + nome.slice(1));
  bt.onclick = () => { calPainelMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1); desenharCalPainel(); };
  t.appendChild(bt);
  topo.appendChild(ant);
  topo.appendChild(t);
  topo.appendChild(dep);
  caixa.appendChild(topo);
  const grade = el('div', 'mes compacto');
  DIAS_CAB.forEach((d) => grade.appendChild(el('div', 'mes-cab', d.charAt(0))));
  const primeiro = new Date(calPainelMes.getFullYear(), calPainelMes.getMonth(), 1);
  const inicio = new Date(primeiro);
  inicio.setDate(1 - primeiro.getDay());
  // so as semanas que o mes ocupa (5 ou 6), para nao ocupar tela a toa
  const semanas = Math.ceil((primeiro.getDay() + new Date(calPainelMes.getFullYear(), calPainelMes.getMonth() + 1, 0).getDate()) / 7);
  for (let i = 0; i < semanas * 7; i++) {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    const fora = d.getMonth() !== calPainelMes.getMonth();
    const cel = el('button', `mes-dia${fora ? ' fora' : ''}${mesmoDia(d, hoje) ? ' hoje' : ''}`);
    cel.dataset.dia = chaveDia(d);
    cel.appendChild(el('span', 'mes-num', String(d.getDate())));
    const pontos = el('span', 'mes-pontos');
    [...new Set(agendaDoDia(d).map((o) => o.rotina.tipo))].slice(0, 4).forEach((tp) => {
      const pt = el('span', 'mes-ponto');
      pt.style.background = areaDaRotina(tp)[1];
      pontos.appendChild(pt);
    });
    cel.appendChild(pontos);
    cel.onclick = () => folhaDia(d);
    grade.appendChild(cel);
  }
  caixa.appendChild(grade);
}
