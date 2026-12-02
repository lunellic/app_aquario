/*
 * Saude e quarentena no iPhone: casos (observacao, tratamento, quarentena), entradas de cada caso,
 * os quatro protocolos de quarentena com o dia a dia lancado na agenda, e o protocolo de entrada
 * de coral. Mesmos dados e mesmas regras do tablet (ui/Saude.kt, ui/Quarentena.kt, ui/Aquario.kt),
 * inclusive as marcas "#protocolo:.. #litros:.. #inicio:.." na observacao do caso e "[q:<id>]" na
 * instrucao dos lembretes, que e como os dois aparelhos reconhecem a mesma quarentena.
 */
'use strict';

const CASO_TIPOS = [['observacao', 'Observação'], ['quarentena', 'Quarentena'], ['tratamento', 'Tratamento']];
const DESFECHOS = [['recuperado', 'Recuperado'], ['morreu', 'Morreu'], ['transferido', 'Transferido'], ['sem_alteracao', 'Sem alteração']];

const qNum = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const qGotas = (l, porLitros, gotas) => Math.round((l / porLitros) * gotas);
const qPasso = (dia, titulo, texto, lembrete) => ({ dia, titulo, texto, lembrete: lembrete !== false });
const qFaixa = (de, ate, fn) => { const o = []; for (let d = de; d <= ate; d++) o.push(fn(d)); return o; };

/** Protocolos de quarentena. Os textos sao montados com a litragem do aquario de quarentena. */
const PROTOCOLOS = [
  {
    id: 'cobre', nome: 'Cobre (Cupramine) + Prazipro', contra: 'Íctio e oodinium; Prazipro para vermes', duracao: 'cerca de 6 semanas',
    equipamento: ['Caixa ou aquário simples, filtro HOB e aquecedor', 'Mídia biológica já colonizada (não volta para o aquário principal depois do cobre)',
      'Tubos de PVC como esconderijo, sem substrato', 'Ammonia Alert (o cobre atrapalha os testes comuns de amônia)', 'Teste de cobre: Sera ou Hanna Copper HR'],
    cuidados: ['Mantenha o cobre entre 0,30 e 0,60 ppm. Meça todo dia.', 'Depois de TPA, reponha o cobre na proporção da água nova.',
      'Retire sobras de ração logo depois de alimentar.', 'Nunca use cobre com invertebrados ou corais.'],
    passos: (l) => [
      qPasso(0, 'Chegada', 'Aclimate igualando temperatura e salinidade. Evite gotejamento longo (a amônia do saco fica mais tóxica com pH alto). Observe e alimente pouco.', false),
      qPasso(3, 'Cupramine: 1ª dose', `Depois de 2 a 4 dias de observação, comece o cobre: ${qGotas(l, 40, 20)} gotas para ${qNum(l)} L (20 gotas a cada 40 L).`),
      qPasso(5, 'Cupramine: reforço', `48 h depois, repita: ${qGotas(l, 40, 20)} gotas. Meça: alvo 0,30 a 0,60 ppm.`),
      ...qFaixa(6, 30, (d) => qPasso(d, 'Medir cobre', `Meça o cobre (alvo 0,30 a 0,60 ppm) e ajuste. Dia ${d - 2} de cobre: o mínimo é 14, o ideal é 21 a 28.`)),
      qPasso(31, 'Fim do cobre', '28 dias de cobre completos. Tire o cobre com TPAs e carvão ativado.'),
      qPasso(32, 'Prazipro: início', `1 colher de chá (5 mL) a cada 80 L: ${qNum((l / 80) * 5)} mL para ${qNum(l)} L. Mantenha por 5 a 7 dias.`),
      qPasso(38, 'Fim do Prazipro', 'Fim do tratamento. Observe comportamento e alimentação antes de levar ao aquário principal.'),
    ],
  },
  {
    id: 'cloroquina', nome: 'Cloroquina (hidroxicloroquina)', contra: 'Íctio, oodinium, uronema e brooklynella', duracao: '14 dias',
    equipamento: ['Aquário sem mídia, rocha ou substrato colonizado (o biofilme degrada o remédio)', 'Sulfato de hidroxicloroquina (ex.: Requinol, 400 mg por comprimido)', 'Recipiente com um pouco de água RODI para dissolver'],
    cuidados: ['Dose de 10 a 20 mg por litro. Não existe teste acessível para medir na água.', 'Nas TPAs, reponha a dose na proporção da água nova.',
      'Alimente com moderação, de preferência no dia anterior às TPAs.', 'Cuidado com peixe-leão e alguns bodiões (wrasses), que são sensíveis.', 'Sem biologia no aquário: fique de olho na amônia.'],
    passos: (l) => [
      qPasso(0, 'Dose inicial', `Dissolva em água RODI à parte: ${Math.round(l * 10)} a ${Math.round(l * 20)} mg para ${qNum(l)} L. Com 15 mg/L dá ${Math.round(l * 15)} mg (${qNum((l * 15) / 400)} comprimido de 400 mg).`),
      qPasso(5, 'TPA + repor dose', 'Faça a TPA e reponha 15 mg por litro de água nova.'),
      qPasso(10, 'TPA + repor dose', 'Faça a TPA e reponha 15 mg por litro de água nova.'),
      qPasso(14, 'Fim do tratamento', '14 dias completos. Observe antes de levar ao aquário principal.'),
    ],
  },
  {
    id: 'hipo', nome: 'Hiposalinidade', contra: 'Só íctio (não pega oodinium)', duracao: 'cerca de 27 dias (+7 de Prazipro, opcional)',
    equipamento: ['Refratômetro', 'Água de osmose (RO/DI) para baixar a salinidade', 'Sal para subir no final', 'Reposição automática sempre cheia'],
    cuidados: ['Não serve para invertebrados: camarões, corais e equipe de limpeza não sobrevivem.', 'Reposição cheia: a evaporação sobe a salinidade.', 'Retire sobras de ração.'],
    passos: (l) => [
      qPasso(0, 'Baixar para 1,016', `Troque ${qNum(l * (1 - 0.016 / 0.025))} L por água de osmose (de 1,025 para 1,016 em ${qNum(l)} L).`),
      qPasso(1, 'Baixar para 1,009', `Troque ${qNum(l * (1 - 0.009 / 0.016))} L por água de osmose (de 1,016 para 1,009). Mantenha 1,009 por 20 dias.`),
      ...qFaixa(2, 20, (d) => qPasso(d, 'Conferir 1,009', `Meça a salinidade e mantenha 1,009. Dia ${d - 1} de 20.`)),
      qPasso(21, 'Subir para 1,012', 'Comece a subir uns 3 pontos por dia.'),
      qPasso(22, 'Subir para 1,015', 'Mais 3 pontos.'),
      qPasso(23, 'Subir para 1,018', 'Mais 3 pontos.'),
      qPasso(24, 'Subir para 1,021', 'Mais 3 pontos.'),
      qPasso(25, 'Subir para 1,025', 'Salinidade normal.'),
      qPasso(26, 'Prazipro (opcional)', 'Uma semana de Prazipro: 1 colher de chá (5 mL) a cada 80 L.'),
      qPasso(33, 'Fim', 'Observe antes de levar ao aquário principal.'),
    ],
  },
  {
    id: 'ttm', nome: 'Troca de tanques (TTM)', contra: 'Íctio e oodinium (corta o ciclo do parasita)', duracao: '9 dias (+5 de Prazipro, opcional)',
    equipamento: ['2 ou mais caixas, baldes ou aquários com aquecedor e oxigenação', 'Água sanitária para desinfetar entre as trocas', 'Teste de amônia'],
    cuidados: ['A cada troca, deixe o tanque anterior e os equipamentos 24 h em 1 parte de água sanitária para 5 a 10 de água, lave, seque e deixe no sol.',
      'Sem biologia: teste amônia e alimente com cuidado.', 'Use água nova nas mesmas salinidade e temperatura.'],
    passos: () => [
      qPasso(0, 'Tanque 1', 'Peixe entra no primeiro tanque limpo.', false),
      qPasso(3, 'Troca 1', 'Passe o peixe para um tanque limpo e desinfete o anterior.'),
      qPasso(6, 'Troca 2', 'Passe o peixe para um tanque limpo e desinfete o anterior.'),
      qPasso(9, 'Troca 3', 'Última troca. Daqui em diante, observação.'),
      qPasso(10, 'Prazipro (opcional)', '5 dias de Prazipro: 1 colher de chá (5 mL) a cada 80 L.'),
      qPasso(15, 'Fim', 'Observe antes de levar ao aquário principal.'),
    ],
  },
];

/** Junta etapas repetidas em sequencia ("Medir cobre" dias 6 a 30) para o tutorial ficar curto. */
function qCompacto(passos) {
  const out = [];
  let i = 0;
  while (i < passos.length) {
    let j = i;
    while (j + 1 < passos.length && passos[j + 1].titulo === passos[i].titulo && passos[j + 1].dia === passos[j].dia + 1) j++;
    out.push([passos[i], j > i ? passos[j].dia : null]);
    i = j + 1;
  }
  return out;
}

const qMeta = (caso) => {
  const m = {};
  String(caso.observacao || '').replace(/#(\w+):([^\s#]+)/g, (_, k, v) => { m[k] = v; return ''; });
  return m;
};
const qSemMarcas = (obs) => String(obs || '').replace(/#\w+:[^\s#]+/g, '').trim();
const qDia = (isoDia, mais) => { const [y, m, d] = isoDia.split('-').map(Number); return new Date(y, m - 1, d + (mais || 0)); };
const qDiaTexto = (d) => d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
const isoDiaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function tabelaDoProtocolo(p, litros, inicioIso, diaAtual) {
  const t = el('div', 'lista');
  qCompacto(p.passos(litros)).forEach(([s, ate]) => {
    const fim = ate == null ? s.dia : ate;
    const agora = diaAtual != null && diaAtual >= s.dia && diaAtual <= fim;
    const passou = diaAtual != null && diaAtual > fim;
    const it = el('div', `item passo-q${agora ? ' agora' : ''}${passou ? ' passou' : ''}`);
    const esq = el('div', 'passo-dia');
    esq.appendChild(el('div', 'titulo', ate != null ? `Dias ${s.dia} a ${ate}` : `Dia ${s.dia}`));
    esq.appendChild(el('div', 'sub', qDiaTexto(qDia(inicioIso, s.dia))));
    it.appendChild(esq);
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', s.titulo + (agora ? ' · agora' : '')));
    c.appendChild(el('div', 'sub', s.texto));
    it.appendChild(c);
    t.appendChild(it);
  });
  return t;
}

// ---------------------------------------------------------------- tela

function desenharSaude(caixa) {
  const topo = el('div', 'linha-botoes');
  const novo = el('button', 'primary', 'Nova observação ou tratamento');
  novo.onclick = () => folhaCasoForm(null, null);
  topo.appendChild(novo);
  caixa.appendChild(topo);

  const nomes = {};
  dados.habitantes.forEach((h) => { nomes[h.id] = h.nome_popular; });
  const linhaCaso = (cs) => {
    const ent = dados.entradas.filter((e) => e.case_id === cs.id);
    const ultima = ent.reduce((a, e) => Math.max(a, new Date(e.registrado_em).getTime()), new Date(cs.aberto_em).getTime());
    const parado = !cs.fechado_em && Date.now() - ultima > 7 * DIA_MS;
    const it = el('div', 'item clicavel');
    it.appendChild(selo('saude', AREA.saude, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', cs.titulo));
    c.appendChild(el('div', 'sub', [rotuloDe(CASO_TIPOS, cs.tipo), nomes[cs.livestock_id] || 'Aquário todo', `aberto em ${ddmm(cs.aberto_em)}`, `${ent.length} entrada${ent.length === 1 ? '' : 's'}`].join(' · ')));
    if (parado) c.appendChild(pilula(`sem nova entrada há ${Math.floor((Date.now() - ultima) / DIA_MS)} dias`, ZONA.atencao));
    if (cs.fechado_em) c.appendChild(pilula(rotuloDe(DESFECHOS, cs.desfecho) || 'fechado', '#8B95A3'));
    it.appendChild(c);
    it.onclick = () => folhaCaso(cs.id);
    return it;
  };

  const abertos = dados.casos.filter((c) => !c.fechado_em);
  const fechados = dados.casos.filter((c) => c.fechado_em);
  caixa.appendChild(el('h3', null, `Casos abertos · ${abertos.length}`));
  if (!abertos.length) caixa.appendChild(el('div', 'vazio', 'Nenhum caso aberto.'));
  else { const l = el('div', 'lista'); abertos.forEach((c) => l.appendChild(linhaCaso(c))); caixa.appendChild(l); }

  caixa.appendChild(el('h3', null, 'Começar uma quarentena'));
  const lq = el('div', 'lista');
  PROTOCOLOS.forEach((p) => {
    const it = el('div', 'item clicavel');
    it.appendChild(selo('saude', AREA.saude, 30));
    const c = el('div', 'corpo');
    c.appendChild(el('div', 'titulo', p.nome));
    c.appendChild(el('div', 'sub', `${p.contra} · ${p.duracao}`));
    it.appendChild(c);
    it.appendChild(el('span', 'medicao-seta', '›'));
    it.onclick = () => folhaQuarentena(p.id);
    lq.appendChild(it);
  });
  caixa.appendChild(lq);

  if (fechados.length) {
    caixa.appendChild(el('h3', null, `Histórico de casos · ${fechados.length}`));
    const l = el('div', 'lista');
    fechados.forEach((c) => l.appendChild(linhaCaso(c)));
    caixa.appendChild(l);
  }
}

// ---------------------------------------------------------------- caso

function folhaCasoForm(caso, habitanteId) {
  abrirFolha(caso ? 'Editar caso' : 'Novo caso de saúde', (c) => {
    let tipo = caso ? caso.tipo : 'observacao';
    const ct = el('div', 'chips');
    const pinta = () => chips(ct, CASO_TIPOS, tipo, (v) => { tipo = v; pinta(); });
    pinta();
    c.appendChild(ct);
    const titulo = campo(c, 'Título', caso && caso.titulo, 'text', 'ex.: Duncan fechado');
    const l = el('label', 'campo');
    l.appendChild(el('span', 'campo-rot', 'Habitante'));
    const sel = document.createElement('select');
    const atual = caso ? caso.livestock_id : habitanteId;
    [['', 'Aquário todo']].concat(dados.habitantes.filter((h) => h.status === 'ativo' || h.id === atual).map((h) => [h.id, h.nome_popular])).forEach(([v, r]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = r;
      sel.appendChild(o);
    });
    sel.value = atual || '';
    l.appendChild(sel);
    c.appendChild(l);
    const quando = campoQuando(c, caso ? caso.aberto_em : null);
    // as marcas da quarentena (#protocolo: etc.) ficam guardadas e nao aparecem para editar
    const marcas = caso ? (String(caso.observacao || '').match(/#\w+:[^\s#]+/g) || []).join(' ') : '';
    const obs = campoArea(c, 'Observação', caso ? qSemMarcas(caso.observacao) : '', 'o que você notou', 3);
    const s = el('button', 'primary', 'Salvar');
    s.onclick = async () => {
      const t = titulo.value.trim();
      if (!t) { toast('Falta o título.', true); return; }
      const em = quando.valor();
      if (!em) { toast('Data inválida.', true); return; }
      const id = caso ? caso.id : crypto.randomUUID();
      const linha = { tipo, titulo: t, livestock_id: sel.value || null, aberto_em: em, observacao: [obs.value.trim(), marcas].filter(Boolean).join(' ') || null };
      const ok = await gravar(() => (caso ? atualizar('health_cases', id, linha) : inserir('health_cases', { id, ...linha })), caso ? 'Caso atualizado.' : 'Caso aberto.');
      if (ok) folhaCaso(id);
    };
    c.appendChild(s);
    if (caso) {
      const ap = el('button', 'ghost perigo', 'Apagar caso');
      ap.onclick = async () => {
        if (!confirm('Apagar este caso? Ele e as entradas deixam de aparecer.')) return;
        const ok = await gravar(async () => { await apagar('health_cases', caso.id); await tirarLembretesDaQuarentena(caso.id); }, 'Caso apagado.');
        if (ok) fecharFolha();
      };
      c.appendChild(ap);
    }
  });
}

/** Fechou ou apagou a quarentena: os lembretes que ainda nao chegaram saem da agenda. */
async function tirarLembretesDaQuarentena(casoId) {
  const agora = Date.now();
  const alvos = (dados.rotinasTodas || []).filter((r) => String(r.instrucao || '').includes(`[q:${casoId}]`) && r.proxima_em && new Date(r.proxima_em).getTime() > agora);
  for (const r of alvos) await apagar('routines', r.id);
}

function folhaCaso(id) {
  const cs = dados.casos.find((x) => x.id === id);
  if (!cs) { fecharFolha(); return; }
  abrirFolha(cs.titulo, (c) => {
    const hab = dados.habitantes.find((h) => h.id === cs.livestock_id);
    const card = el('div', 'card');
    card.appendChild(el('div', 'titulo', [rotuloDe(CASO_TIPOS, cs.tipo), hab ? hab.nome_popular : 'Aquário todo'].join(' · ')));
    card.appendChild(el('div', 'sub', `Aberto em ${ddmm(cs.aberto_em)} ${hhmm(cs.aberto_em)}${cs.fechado_em ? ` · fechado em ${ddmm(cs.fechado_em)} (${rotuloDe(DESFECHOS, cs.desfecho) || '-'})` : ''}`));
    const obsLimpa = qSemMarcas(cs.observacao);
    if (obsLimpa) card.appendChild(el('div', null, obsLimpa));
    const bots = el('div', 'linha-botoes');
    const ed = el('button', null, 'Editar');
    ed.onclick = () => folhaCasoForm(cs, null);
    bots.appendChild(ed);
    if (cs.fechado_em) {
      const re = el('button', null, 'Reabrir');
      re.onclick = async () => { if (await gravar(() => atualizar('health_cases', cs.id, { fechado_em: null, desfecho: null }), 'Caso reaberto.')) folhaCaso(id); };
      bots.appendChild(re);
    }
    card.appendChild(bots);
    c.appendChild(card);

    if (!cs.fechado_em) {
      const fe = el('div', 'card');
      fe.appendChild(el('div', 'eyebrow', 'Fechar caso: qual foi o desfecho?'));
      const cd = el('div', 'chips');
      DESFECHOS.forEach(([v, r]) => {
        const b = el('button', 'chip', r);
        b.onclick = async () => {
          if (!confirm(`Fechar o caso como "${r}"?`)) return;
          const ok = await gravar(async () => {
            await atualizar('health_cases', cs.id, { fechado_em: new Date().toISOString(), desfecho: v });
            await tirarLembretesDaQuarentena(cs.id);
          }, 'Caso fechado.');
          if (ok) folhaCaso(id);
        };
        cd.appendChild(b);
      });
      fe.appendChild(cd);
      c.appendChild(fe);
    }

    // plano da quarentena, com o dia de hoje marcado
    const meta = qMeta(cs);
    const prot = cs.tipo === 'quarentena' && PROTOCOLOS.find((p) => p.id === meta.protocolo);
    if (prot) {
      const litros = numero(meta.litros) || 40;
      const inicio = /^\d{4}-\d{2}-\d{2}$/.test(meta.inicio || '') ? meta.inicio : isoDiaLocal(new Date(cs.aberto_em));
      const diaAtual = Math.round((diaDe(Date.now()) - qDia(inicio, 0)) / DIA_MS);
      const pl = el('div', 'card');
      pl.appendChild(el('div', 'titulo', `${prot.nome} · ${qNum(litros)} L`));
      pl.appendChild(el('div', 'sub', diaAtual >= 0 ? `Hoje é o dia ${diaAtual}.` : `Começa em ${qDiaTexto(qDia(inicio, 0))}.`));
      prot.cuidados.forEach((x) => pl.appendChild(el('div', 'sub', `· ${x}`)));
      c.appendChild(pl);
      const det = document.createElement('details');
      det.open = !cs.fechado_em;
      det.appendChild(el('summary', null, 'Dia a dia do protocolo'));
      det.appendChild(tabelaDoProtocolo(prot, litros, inicio, cs.fechado_em ? null : diaAtual));
      c.appendChild(det);
    }

    if (!cs.fechado_em) {
      const ne = el('div', 'card');
      ne.appendChild(el('div', 'eyebrow', 'Nova entrada'));
      const txt = campoArea(ne, 'O que você observou ou fez?', '', '', 3);
      const l = el('label', 'campo');
      l.appendChild(el('span', 'campo-rot', 'Produto usado (opcional)'));
      const sel = document.createElement('select');
      [['', 'nenhum']].concat(dados.produtos.map((p) => [p.id, p.nome])).forEach(([v, r]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = r;
        sel.appendChild(o);
      });
      l.appendChild(sel);
      ne.appendChild(l);
      const add = el('button', 'primary', 'Adicionar entrada');
      add.onclick = async () => {
        const t = txt.value.trim();
        if (!t) { toast('Escreva a entrada.', true); return; }
        const ok = await gravar(() => inserir('health_entries', { case_id: cs.id, registrado_em: new Date().toISOString(), texto: t, product_id: sel.value || null }), 'Entrada adicionada.');
        if (ok) folhaCaso(id);
      };
      ne.appendChild(add);
      c.appendChild(ne);
    }

    const ent = dados.entradas.filter((e) => e.case_id === cs.id).sort((a, b) => new Date(b.registrado_em) - new Date(a.registrado_em));
    c.appendChild(el('div', 'eyebrow', `Entradas · ${ent.length}`));
    if (!ent.length) c.appendChild(el('div', 'vazio', 'Nenhuma entrada ainda.'));
    const nomesP = {};
    (dados.produtosTodos || dados.produtos).forEach((p) => { nomesP[p.id] = p.nome; });
    ent.forEach((e) => {
      const it = el('div', 'card entrada');
      it.appendChild(el('div', 'sub', `${ddmm(e.registrado_em)} ${hhmm(e.registrado_em)}${e.product_id ? ` · ${nomesP[e.product_id] || 'produto'}` : ''}${e.foto_path ? ' · tem foto (aparece no tablet)' : ''}`));
      if (e.texto) it.appendChild(el('div', null, e.texto));
      const ap = el('button', 'mini ghost perigo', 'apagar');
      ap.onclick = async () => {
        if (!confirm('Apagar esta entrada?')) return;
        if (await gravar(() => apagar('health_entries', e.id), 'Entrada apagada.')) folhaCaso(id);
      };
      it.appendChild(ap);
      c.appendChild(it);
    });
  });
}

// ---------------------------------------------------------------- quarentena

function folhaQuarentena(pidInicial) {
  abrirFolha('Nova quarentena', (c) => {
    let pid = pidInicial;
    const cp = el('div', 'chips');
    c.appendChild(cp);
    const resumo = el('div', 'sub');
    c.appendChild(resumo);
    const quem = campo(c, 'Quem (opcional)', '', 'text', 'ex.: Palhaço novo');
    const peixes = dados.habitantes.filter((h) => h.tipo === 'peixe' && h.status === 'ativo');
    if (peixes.length) {
      const cq = el('div', 'chips');
      peixes.forEach((h) => { const b = el('button', 'chip', h.nome_popular); b.onclick = () => { quem.value = h.nome_popular; }; cq.appendChild(b); });
      c.appendChild(cq);
    }
    const litros = campo(c, 'Aquário de quarentena (L)', '40', 'numero');
    const li = el('label', 'campo');
    li.appendChild(el('span', 'campo-rot', 'Começa em (os lembretes ficam nesse horário)'));
    const dt = document.createElement('input');
    dt.type = 'datetime-local';
    const hoje = new Date();
    hoje.setHours(20, 0, 0, 0);
    dt.value = paraCampoData(hoje.toISOString());
    li.appendChild(dt);
    c.appendChild(li);
    const info = el('div', 'card');
    c.appendChild(info);
    c.appendChild(el('div', 'eyebrow', 'Dia a dia'));
    const plano = el('div');
    c.appendChild(plano);

    const lerInicio = () => { const d = dt.value ? new Date(dt.value) : null; return d && !isNaN(d) ? d : null; };
    const pinta = () => {
      const p = PROTOCOLOS.find((x) => x.id === pid);
      chips(cp, PROTOCOLOS.map((x) => [x.id, x.nome]), pid, (v) => { pid = v; pinta(); });
      resumo.textContent = `${p.contra} · ${p.duracao}`;
      info.innerHTML = '';
      info.appendChild(el('div', 'eyebrow', 'Você vai precisar'));
      p.equipamento.forEach((x) => info.appendChild(el('div', 'sub', `· ${x}`)));
      info.appendChild(el('div', 'eyebrow', 'Cuidados'));
      p.cuidados.forEach((x) => info.appendChild(el('div', 'sub', `· ${x}`)));
      plano.innerHTML = '';
      const l = numero(litros.value);
      const ini = lerInicio();
      if (l && l > 0 && ini) plano.appendChild(tabelaDoProtocolo(p, l, isoDiaLocal(ini), null));
      else plano.appendChild(el('div', 'vazio', 'Informe a litragem e a data para ver o dia a dia.'));
    };
    litros.oninput = pinta;
    dt.onchange = pinta;
    pinta();

    const s = el('button', 'primary', 'Começar e lançar na agenda');
    s.onclick = async () => {
      const p = PROTOCOLOS.find((x) => x.id === pid);
      const l = numero(litros.value);
      const ini = lerInicio();
      if (!l || l <= 0) { toast('Qual a litragem?', true); return; }
      if (!ini) { toast('Data inválida.', true); return; }
      const id = crypto.randomUUID();
      const hora = `${String(ini.getHours()).padStart(2, '0')}:${String(ini.getMinutes()).padStart(2, '0')}`;
      const diaIni = isoDiaLocal(ini);
      const q = quem.value.trim();
      const caso = {
        id, tipo: 'quarentena', titulo: `Quarentena (${p.nome.split(' (')[0]})${q ? ` · ${q}` : ''}`, aberto_em: ini.toISOString(),
        observacao: `#protocolo:${p.id} #litros:${qNum(l)} #inicio:${diaIni}`,
      };
      const lembretes = p.passos(l).filter((x) => x.lembrete).map((x) => {
        const em = qDia(diaIni, x.dia);
        em.setHours(ini.getHours(), ini.getMinutes(), 0, 0);
        return { titulo: `Quarentena: ${x.titulo}`, tipo: 'outro', recorrencia: 'unica', horario: hora, com_horario: true, proxima_em: em.toISOString(), instrucao: `${x.texto}\n[q:${id}]`, ativa: true };
      });
      const ok = await gravar(async () => {
        await inserir('health_cases', caso);
        if (lembretes.length) await inserir('routines', lembretes);
      }, `Quarentena aberta, ${lembretes.length} lembretes na agenda.`);
      if (ok) folhaCaso(id);
    };
    c.appendChild(s);
  });
}

// ---------------------------------------------------------------- entrada de coral

const PASSOS_CORAL = [
  'Separar um pote limpo com água do próprio aquário (meça quantos litros).',
  'Supreme Dip (Shask): 10 gotas por litro de água no pote.',
  'Banho de 3 a 5 minutos, agitando a água de leve o tempo todo.',
  'Olhar o fundo do pote: pragas soltas (planárias, nudibrânquios, caramujos)? Anote se houver.',
  'Enxaguar o coral em água limpa do aquário e descartar a água do banho. Nunca devolver ao aquário.',
  'Aclimatação: começar em local de luz e fluxo mais baixos e subir aos poucos ao longo dos dias.',
  'Manter distância dos vizinhos, pensando no alcance dos tentáculos à noite.',
];

function folhaProtocoloCoral(h) {
  abrirFolha(`Protocolo de entrada: ${h.nome_popular}`, (c) => {
    const marcados = new Set();
    PASSOS_CORAL.forEach((t, i) => {
      const lb = el('label', 'linha-chave passo-coral');
      const ck = document.createElement('input');
      ck.type = 'checkbox';
      ck.onchange = () => { if (ck.checked) marcados.add(i); else marcados.delete(i); };
      lb.appendChild(ck);
      lb.appendChild(el('span', null, t));
      c.appendChild(lb);
    });
    c.appendChild(el('div', 'eyebrow', 'Acompanhar nos primeiros dias?'));
    const bots = el('div', 'linha-botoes');
    [['observacao', 'Abrir caso de observação'], ['quarentena', 'Abrir caso de quarentena']].forEach(([tipo, rot]) => {
      const b = el('button', null, rot);
      b.onclick = async () => {
        const id = crypto.randomUUID();
        const ok = await gravar(() => inserir('health_cases', {
          id, titulo: `Entrada: ${h.nome_popular}`, aberto_em: new Date().toISOString(), livestock_id: h.id, tipo,
          observacao: `Aberto no protocolo de entrada. Etapas marcadas: ${marcados.size} de ${PASSOS_CORAL.length}.`,
        }), 'Caso aberto.');
        if (ok) folhaCaso(id);
      };
      bots.appendChild(b);
    });
    c.appendChild(bots);
    const fim = el('button', 'primary', 'Concluir');
    fim.onclick = fecharFolha;
    c.appendChild(fim);
  });
}
