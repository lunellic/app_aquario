/*
 * Rotinas pelo iPhone (aba Mais): ver todas, ligar e desligar, criar, editar e apagar.
 * Mesmos campos e regras do formulario do tablet (ui/Rotinas.kt). A mudanca chega ao tablet na
 * sincronizacao seguinte (ate 15 minutos, ou ao abrir o app la).
 */
'use strict';

const ROT_TIPOS = [['dosagem', 'Dosagem'], ['tpa', 'TPA'], ['teste', 'Teste'], ['manutencao', 'Manutenção'], ['outro', 'Outro']];
// 'depois_tpa' nao e uma recorrencia do banco: grava 'unica' com depois_da_tpa, e o banco marca a
// data sozinho no dia seguinte a cada TPA feita (migration 18). 'junto_tpa' tambem nao: grava
// 'a_cada_n_semanas' com junto_da_tpa, onde intervalo_n conta TPAs (4 = na quarta TPA depois da
// ultima vez), e o banco poe a data, acompanhando a TPA se ela mudar de dia (migrations 19 e 20)
const ROT_RECS = [['diaria', 'Todo dia'], ['dias_da_semana', 'Dias da semana'], ['a_cada_n_dias', 'A cada N dias'], ['a_cada_n_semanas', 'A cada N semanas'], ['junto_tpa', 'Junto com a TPA'], ['depois_tpa', 'Dia seguinte à TPA'], ['unica', 'Uma vez só']];
const ROT_DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

const rotHora = (h) => (h || '20:00').slice(0, 5);
const rotDia = (ms) => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const rotIsoDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function rotQuando(r) {
  let q;
  if (r.recorrencia === 'diaria') q = 'todo dia';
  else if (r.recorrencia === 'dias_da_semana') q = (r.dias_semana || []).map((d) => ROT_DIAS[d - 1]).join(', ') || 'sem dia';
  else if (r.recorrencia === 'a_cada_n_dias') q = `a cada ${r.intervalo_n} dia${r.intervalo_n === 1 ? '' : 's'}`;
  else if (r.junto_da_tpa) q = r.intervalo_n === 1 ? 'em toda TPA' : `junto com a TPA, a cada ${r.intervalo_n} TPAs`;
  else if (r.recorrencia === 'a_cada_n_semanas') q = `a cada ${r.intervalo_n} semana${r.intervalo_n === 1 ? '' : 's'}`;
  else if (r.depois_da_tpa) q = 'dia seguinte à TPA';
  else q = 'uma vez';
  if (r.proxima_em && r.recorrencia !== 'diaria' && r.recorrencia !== 'dias_da_semana') q += ` · próxima ${rotDia(new Date(r.proxima_em).getTime())}`;
  q += r.com_horario === false ? ' · sem horário' : ` · ${rotHora(r.horario)}`;
  return q;
}

function rotDose(r) {
  if (r.tipo !== 'dosagem') return null;
  const p = (dados.produtosTodos || dados.produtos).find((x) => x.id === r.product_id);
  if (!p) return 'sem produto';
  const q = doseDe(p, volume());
  return q == null ? `${p.nome}: sem dose` : `${(Math.round(q * 100) / 100).toString().replace('.', ',')} ${p.dose_unidade || ''}`.trim();
}

// Rotinas e Agenda viraram uma tela so: a lista (ligar, desligar, editar) e o calendario.
let rotVista = 'lista';
function desenharRotinas(caixa) {
  const seg = el('div');
  segmentado(seg, [['lista', 'Lista'], ['calendario', 'Calendário']], rotVista, (v) => { rotVista = v; desenharMais(); });
  caixa.appendChild(seg);
  if (rotVista === 'calendario') { desenharAgenda(caixa); return; }
  const topo = el('div', 'linha-botoes');
  const novo = el('button', 'primary fab', 'Nova rotina');
  novo.onclick = () => folhaRotina(null);
  topo.appendChild(novo);
  caixa.appendChild(topo);
  caixa.appendChild(el('div', 'sub', 'O tablet pega as mudanças na próxima sincronização (até 15 min, ou na hora se abrir o app lá).'));

  const todas = dados.rotinasTodas || dados.rotinas;
  const ordem = (a, b) => (ROT_TIPOS.findIndex((t) => t[0] === a.tipo) - ROT_TIPOS.findIndex((t) => t[0] === b.tipo)) || a.titulo.localeCompare(b.titulo, 'pt-BR');
  // uma vez so ja feita ou pulada: vai para Concluidas (continua ativa para o calendario mostrar o dia)
  const feitas = dados.unicasFeitas || {};
  const concl = todas.filter((r) => feitas[r.id]).sort(ordem);
  const resto = todas.filter((r) => !feitas[r.id]);
  [['Ligadas', resto.filter((r) => r.ativa).sort(ordem)], ['Desligadas', resto.filter((r) => !r.ativa).sort(ordem)]].forEach(([nome, lista]) => {
    if (!lista.length) return;
    caixa.appendChild(el('h3', null, `${nome} · ${lista.length}`));
    const l = el('div', 'lista');
    lista.forEach((r) => {
      const it = el('div', 'item');
      const c = el('div', 'corpo clicavel');
      c.appendChild(el('div', 'titulo', r.titulo));
      c.appendChild(el('div', 'sub', [rotuloDe(ROT_TIPOS, r.tipo), rotDose(r), rotQuando(r)].filter(Boolean).join(' · ')));
      c.onclick = () => folhaRotina(r);
      it.appendChild(c);
      it.dataset.k = r.id;
      const b = document.createElement('input');
      b.type = 'checkbox';
      b.className = 'chave';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-label', `${r.titulo} ligada`);
      b.checked = r.ativa;
      b.onchange = async () => { if (!await salvarLinha('routines', r, { ativa: !r.ativa }, `${r.titulo}: ${r.ativa ? 'desligada' : 'ligada'}.`) && b.isConnected) b.checked = r.ativa; };
      it.appendChild(b);
      l.appendChild(it);
    });
    caixa.appendChild(l);
  });
  if (concl.length) {
    caixa.appendChild(el('h3', null, `Concluídas (uma vez só) · ${concl.length}`));
    const l = el('div', 'lista');
    concl.forEach((r) => {
      const f = feitas[r.id];
      const it = el('div', 'item clicavel');
      const c = el('div', 'corpo');
      c.appendChild(el('div', 'titulo feito', r.titulo));
      const quando = f.feito_em || f.updated_at;
      c.appendChild(el('div', 'sub', `${f.status === 'feito' ? 'feita' : 'pulada'} em ${rotDia(new Date(quando).getTime())}`));
      it.appendChild(c);
      it.onclick = () => folhaRotina(r);
      l.appendChild(it);
    });
    caixa.appendChild(l);
  }
  if (!todas.length) caixa.appendChild(el('div', 'vazio', 'Nenhuma rotina.'));
}

function folhaRotina(r) {
  abrirFolha(r ? 'Editar rotina' : 'Nova rotina', (c) => {
    let tipo = r ? r.tipo : 'dosagem';
    let rec = r ? (r.depois_da_tpa ? 'depois_tpa' : r.junto_da_tpa ? 'junto_tpa' : r.recorrencia) : 'diaria';
    let dias = r && r.dias_semana ? [...r.dias_semana] : [];
    let produto = r ? r.product_id : null;
    let equip = r ? r.equipment_id : null;

    const titulo = campo(c, 'Título', r && r.titulo, 'text', 'ex.: Supreme Goni');
    const lTipo = el('div', 'chips');
    c.appendChild(lTipo);
    const caixaProd = el('div');
    c.appendChild(caixaProd);
    const lRec = el('div', 'chips');
    c.appendChild(lRec);
    const lDias = el('div', 'chips');
    c.appendChild(lDias);
    const caixaInt = el('div');
    c.appendChild(caixaInt);
    const n = campo(caixaInt, 'A cada quantos', r && r.intervalo_n ? r.intervalo_n : 1, 'numero');
    const dicaJunto = el('div', 'sub', 'Conta as TPAs depois da última vez feita: 4 quer dizer na quarta TPA. TPA pulada não conta. Se a TPA mudar de dia ou for adiada, esta vai junto.');
    caixaInt.appendChild(dicaJunto);
    const proxima = campo(caixaInt, 'Próxima em (ou o dia, se for uma vez só)', r && r.proxima_em ? rotIsoDia(new Date(r.proxima_em).getTime()) : hojeIso(), 'date');

    const lHora = el('label', 'linha-chave');
    const comH = document.createElement('input');
    comH.type = 'checkbox';
    comH.checked = r ? r.com_horario !== false : false;
    lHora.appendChild(comH);
    lHora.appendChild(el('span', null, 'Com horário (toca alarme e atrasa depois da hora)'));
    c.appendChild(lHora);
    const hora = document.createElement('input');
    hora.type = 'time';
    hora.value = rotHora(r && r.horario);
    c.appendChild(hora);
    const dicaHora = el('div', 'sub', 'Sem horário: vale o dia todo e só atrasa depois da meia-noite.');
    c.appendChild(dicaHora);

    const instr = campo(c, 'Instrução (opcional)', r && r.instrucao, 'text');
    const lAtiva = el('label', 'linha-chave');
    const ativa = document.createElement('input');
    ativa.type = 'checkbox';
    ativa.checked = r ? r.ativa : true;
    lAtiva.appendChild(ativa);
    lAtiva.appendChild(el('span', null, 'Ligada'));
    c.appendChild(lAtiva);

    const seletor = (rotulo, opcoes, valor, aoMudar) => {
      const l = el('label', 'campo');
      l.appendChild(el('span', 'campo-rot', rotulo));
      const s = document.createElement('select');
      s.appendChild(new Option('Escolha...', ''));
      opcoes.forEach(([v, t]) => s.appendChild(new Option(t, v)));
      s.value = valor || '';
      s.onchange = () => aoMudar(s.value || null);
      l.appendChild(s);
      return l;
    };

    const pinta = () => {
      chips(lTipo, ROT_TIPOS, tipo, (v) => { tipo = v; pinta(); });
      caixaProd.innerHTML = '';
      if (tipo === 'dosagem') {
        const prods = (dados.produtosTodos || dados.produtos).filter((p) => p.ativo || p.id === produto);
        caixaProd.appendChild(seletor('Produto', prods.map((p) => [p.id, p.nome]), produto, (v) => {
          produto = v;
          const p = prods.find((x) => x.id === v);
          if (p && !titulo.value.trim()) titulo.value = p.nome;
          pinta();
        }));
        const d = produto ? rotDose({ tipo, product_id: produto }) : null;
        if (d) caixaProd.appendChild(el('div', 'sub', `Dose para ${volume()} L: ${d}`));
      } else if (tipo === 'manutencao' && dados.equipamentos.length) {
        caixaProd.appendChild(seletor('Equipamento (opcional)', dados.equipamentos.map((e) => [e.id, e.nome || e.modelo || rotuloDe(TIPOS_EQUIP, e.tipo)]), equip, (v) => { equip = v; }));
      }
      chips(lRec, ROT_RECS, rec, (v) => { rec = v; pinta(); });
      lDias.innerHTML = '';
      if (rec === 'dias_da_semana') {
        ROT_DIAS.forEach((nome, i) => {
          const d = i + 1;
          const b = el('button', `chip${dias.includes(d) ? ' ativo' : ''}`, nome);
          b.onclick = () => { dias = dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d].sort(); pinta(); };
          lDias.appendChild(b);
        });
      }
      const intervalo = rec === 'a_cada_n_dias' || rec === 'a_cada_n_semanas' || rec === 'junto_tpa';
      caixaInt.style.display = intervalo || rec === 'unica' || rec === 'depois_tpa' ? '' : 'none';
      n.parentNode.style.display = intervalo ? '' : 'none';
      // junto com a TPA: a data e do banco (a primeira TPA depois do intervalo, contado da ultima vez feita)
      proxima.parentNode.style.display = rec === 'junto_tpa' ? 'none' : '';
      dicaJunto.style.display = rec === 'junto_tpa' ? '' : 'none';
      proxima.parentNode.firstChild.textContent = rec === 'depois_tpa' ? 'Próxima vez (depois, a data se marca sozinha a cada TPA feita)' : 'Próxima em (ou o dia, se for uma vez só)';
      n.parentNode.firstChild.textContent = rec === 'junto_tpa' ? 'A cada quantas TPAs' : rec === 'a_cada_n_semanas' ? 'A cada quantas semanas' : 'A cada quantos dias';
      hora.style.display = comH.checked ? '' : 'none';
      dicaHora.style.display = comH.checked ? 'none' : '';
    };
    comH.onchange = pinta;
    pinta();

    const salvar = el('button', 'primary', 'Salvar');
    salvar.onclick = () => {
      const t = texto(titulo);
      const intervalo = rec === 'a_cada_n_dias' || rec === 'a_cada_n_semanas' || rec === 'junto_tpa';
      const juntoTpa = rec === 'junto_tpa';
      const nn = parseInt(n.value, 10);
      if (!t) { toast('Falta o título.', true); return; }
      if (tipo === 'dosagem' && !produto) { toast('Escolha o produto da dosagem.', true); return; }
      if (rec === 'dias_da_semana' && !dias.length) { toast('Escolha pelo menos um dia.', true); return; }
      if (intervalo && !(nn > 0)) { toast('Intervalo inválido.', true); return; }
      const depoisTpa = rec === 'depois_tpa';
      if (((intervalo && !juntoTpa) || rec === 'unica') && !proxima.value) { toast('Falta a data.', true); return; }
      const h = hora.value || rotHora(r && r.horario);
      const [hh, mm] = h.split(':').map(Number);
      let ancora = null;
      if ((intervalo || rec === 'unica' || depoisTpa) && proxima.value) {
        const [y, mo, d] = proxima.value.split('-').map(Number);
        ancora = new Date(y, mo - 1, d, hh, mm).toISOString();
      }
      salvarLinha('routines', r, {
        titulo: t, tipo, recorrencia: depoisTpa ? 'unica' : juntoTpa ? 'a_cada_n_semanas' : rec, depois_da_tpa: depoisTpa, junto_da_tpa: juntoTpa,
        product_id: tipo === 'dosagem' ? produto : null,
        equipment_id: tipo === 'manutencao' ? equip : null,
        dias_semana: rec === 'dias_da_semana' ? dias : null,
        intervalo_n: intervalo ? nn : null,
        horario: h, com_horario: comH.checked, proxima_em: ancora,
        instrucao: texto(instr), ativa: ativa.checked,
      }, r ? 'Rotina atualizada.' : 'Rotina criada.');
    };
    c.appendChild(salvar);
    if (r) {
      const hist = el('button', null, 'Histórico desta rotina');
      hist.onclick = () => folhaHistoricoRotina(r);
      c.appendChild(hist);
      botaoSegurar(c, 'Apagar rotina', 'Segure para apagar. O histórico de cumprimento dela deixa de aparecer. Se só parou de usar, prefira desligar.',
        () => salvarLinha('routines', r, { deleted_at: new Date().toISOString() }, 'Rotina apagada.'));
    }
  });
}

/** Quando a rotina foi feita, pulada ou adiada (como a tela de historico do tablet). */
async function folhaHistoricoRotina(r) {
  ocupado(true);
  let logs = [];
  try { logs = await buscar('routine_logs', `deleted_at=is.null&routine_id=eq.${r.id}&order=previsto_para.desc&limit=120`) || []; }
  catch (e) { toast(`Não carregou: ${e.message}`, true); ocupado(false); return; }
  ocupado(false);
  abrirFolha(`Histórico: ${r.titulo}`, (c) => {
    const f = logs.filter((l) => l.status === 'feito').length;
    const p = logs.filter((l) => l.status === 'pulado' && !foiAdiada(l)).length;
    c.appendChild(el('div', 'sub', `${f} feita${f === 1 ? '' : 's'}, ${p} pulada${p === 1 ? '' : 's'} em ${logs.length} registro${logs.length === 1 ? '' : 's'}.`));
    if (!logs.length) c.appendChild(el('div', 'vazio', 'Nenhum registro ainda.'));
    const rot = { feito: 'feita', pulado: 'pulada', adiado: 'adiada' };
    const cor = { feito: ZONA.ideal, pulado: '#A7B6CC', adiado: AREA.tpa };
    logs.forEach((l) => {
      const lin = el('div', 'medicao');
      const prev = new Date(l.previsto_para).getTime();
      lin.appendChild(el('span', 'medicao-data', `${rotDia(prev)}${r.com_horario === false ? '' : ` ${hhmm(prev)}`}`));
      lin.appendChild(el('span', 'medicao-valor fino', l.feito_em ? `feita ${rotDia(new Date(l.feito_em).getTime())} ${hhmm(new Date(l.feito_em).getTime())}` : ''));
      lin.appendChild(foiAdiada(l) ? pilula('adiada', AREA.tpa) : pilula(rot[l.status] || l.status, cor[l.status] || '#A7B6CC'));
      c.appendChild(lin);
    });
    const volta = el('button', null, 'Voltar para a rotina');
    volta.onclick = () => folhaRotina(r);
    c.appendChild(volta);
  });
}
