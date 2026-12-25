/*
 * Ajustes no iPhone: dados do aquario (nome, volume de dosagem, sal), faixas dos parametros,
 * exportacao dos dados e sair da conta. O que e so do tablet (descanso, modo noite, quiosque, som)
 * nao aparece aqui.
 */
'use strict';

const ROTULOS_FAIXA = { ...ROTULOS, temperatura: 'Temperatura' };
const CASAS_FAIXA = { ...CASAS, temperatura: 1 };
const fFaixa = (p, v) => Number(v).toFixed(CASAS_FAIXA[p] ?? 2).replace('.', ',');
const ORDEM_FAIXA = ['kh', 'ca', 'mg', 'salinidade', 'no3', 'po4', 'temperatura'];

const EXPORTAVEIS = [
  ['water_tests', 'Testes de água', 'medido_em', 'testes'],
  ['water_changes', 'TPAs', 'feita_em', 'tpas'],
  ['dosings', 'Doses', 'dosado_em', 'doses'],
  ['events', 'Notas', 'ocorrido_em', 'notas'],
  ['finance_entries', 'Finanças', 'lancado_em', 'financas'],
  ['livestock', 'Habitantes', 'nome_popular', 'habitantes'],
  ['routines', 'Rotinas', 'titulo', 'rotinas'],
  ['products', 'Produtos', 'nome', 'produtos'],
];

function desenharAjustes(caixa) {
  // avisos no iPhone sairam do menu: sao ajuste, nao funcao
  caixa.appendChild(el('h3', null, 'Avisos no iPhone'));
  desenharAvisos(caixa);
  // ---- o que o Cleanerson anotou (carrega sozinho, sem travar o resto da tela)
  const notas = el('div', 'pilha');
  caixa.appendChild(notas);
  desenharNotasCleanerson(notas);
  // ---- aquario
  caixa.appendChild(el('h3', null, 'Aquário'));
  const t = dados.tanque;
  const la = el('div', 'lista');
  const ia = el('div', 'item clicavel');
  ia.appendChild(selo('tpa', AREA.tpa, 30));
  const ca = el('div', 'corpo');
  ca.appendChild(el('div', 'titulo', t ? t.nome : 'Aquário'));
  ca.appendChild(el('div', 'sub', t ? `${String(t.volume_dosagem_l).replace('.', ',')} L para dosagem · sal ${t.sal_atual || 'não informado'}` : 'sem cadastro'));
  ia.appendChild(ca);
  ia.appendChild(el('span', 'medicao-seta', '›'));
  ia.onclick = folhaTanque;
  la.appendChild(ia);
  const is = el('div', 'item clicavel');
  is.appendChild(selo('teste', AREA.teste, 30));
  const cs = el('div', 'corpo');
  cs.appendChild(el('div', 'titulo', 'Referência do sal'));
  cs.appendChild(el('div', 'sub', `a 1,025: ${salRef().map(([p, v]) => `${ROTULOS[p]} ${formatar(p, v)}`).join(' · ')}`));
  is.appendChild(cs);
  is.appendChild(el('span', 'medicao-seta', '›'));
  is.onclick = folhaSalRef;
  la.appendChild(is);
  caixa.appendChild(la);

  // ---- faixas
  caixa.appendChild(el('h3', null, 'Faixas dos parâmetros'));
  const faixas = ORDEM_FAIXA.map((p) => dados.ranges[p]).filter(Boolean);
  if (!faixas.length) caixa.appendChild(el('div', 'vazio', 'Faixas ainda não cadastradas.'));
  else {
    const lf = el('div', 'lista');
    faixas.forEach((r) => {
      const p = r.parametro;
      const it = el('div', 'item clicavel');
      const c = el('div', 'corpo');
      c.appendChild(el('div', 'titulo', ROTULOS_FAIXA[p] || p));
      c.appendChild(el('div', 'sub', `ideal ${fFaixa(p, r.ideal_min)} a ${fFaixa(p, r.ideal_max)} ${r.unidade || ''} · alerta abaixo de ${fFaixa(p, r.alerta_min)} ou acima de ${fFaixa(p, r.alerta_max)}`));
      it.appendChild(c);
      it.appendChild(el('span', 'medicao-seta', '›'));
      it.onclick = () => folhaFaixa(r);
      lf.appendChild(it);
    });
    caixa.appendChild(lf);
  }

  // ---- exportar
  caixa.appendChild(el('h3', null, 'Exportar dados'));
  const ex = el('div', 'card');
  ex.appendChild(el('div', 'sub', 'Cópia completa de tudo (testes, TPAs, rotinas, produtos, aquário, saúde e finanças) num arquivo, enviada para o e-mail da conta. O mesmo arquivo já chega sozinho todo dia às 3h: é o backup.'));
  const be = el('button', 'primary', 'Enviar tudo para o meu e-mail');
  be.onclick = async () => {
    ocupado(true);
    try { const r = await funcao('export'); toast(r.message || 'Enviado.'); }
    catch (e) { toast(`Não enviou: ${e.message}`, true); } finally { ocupado(false); }
  };
  ex.appendChild(be);
  ex.appendChild(el('div', 'sub', 'Ou uma planilha (CSV, abre no Excel e no Numbers) de uma parte só:'));
  const ce = el('div', 'chips');
  EXPORTAVEIS.forEach(([tabela, rotulo, ordem, nome]) => {
    const b = el('button', 'chip', rotulo);
    b.onclick = () => exportarCsv(tabela, ordem, nome);
    ce.appendChild(b);
  });
  ex.appendChild(ce);
  caixa.appendChild(ex);

  // ---- conta
  caixa.appendChild(el('h3', null, 'Conta'));
  const sair = el('button', 'perigo', 'Sair da conta neste celular');
  sair.onclick = async () => {
    if (!await perguntar('Sair da conta?', 'Para voltar é só entrar com e-mail e senha.', { sim: 'Sim, sair' })) return;
    gravarSessao(null);
    mostrarApp(false);
  };
  caixa.appendChild(sair);
  // a versao e a do cache do sw.js (luluco-casca-vNN), a mesma que sobe a cada publicacao
  const ver = el('div', 'sub', 'Versão do app: ...');
  ver.id = 'versao-app';
  caixa.appendChild(ver);
  if (window.caches) caches.keys().then((ks) => { const v = ks.filter((k) => k.startsWith('luluco-casca-')).map((k) => k.slice(13)).sort().pop(); ver.textContent = `Versão do app: ${v || 'sem cache (abra de novo com internet)'}`; }).catch(() => {});
}

function folhaTanque() {
  const t = dados.tanque;
  if (!t) { toast('Aquário ainda sem cadastro. Abra o app do tablet uma vez.', true); return; }
  abrirFolha('Aquário', (c) => {
    const nome = campo(c, 'Nome', t.nome, 'text');
    const vol = campo(c, 'Volume de dosagem (L)', String(t.volume_dosagem_l).replace('.', ','), 'numero');
    c.appendChild(el('div', 'sub', 'É o volume real de água. As doses dos produtos são calculadas com ele.'));
    const sal = campo(c, 'Sal em uso', t.sal_atual, 'text', 'marca do sal');
    const s = el('button', 'primary', 'Salvar');
    s.onclick = () => {
      const v = numero(vol.value);
      if (!texto(nome)) { toast('Falta o nome.', true); return; }
      if (v == null || v <= 0) { toast('Volume inválido.', true); return; }
      salvarLinha('tank_config', t, { nome: texto(nome), volume_dosagem_l: v, sal_atual: texto(sal) }, 'Aquário atualizado.');
    };
    c.appendChild(s);
  });
}

function folhaFaixa(r) {
  const p = r.parametro;
  abrirFolha(`Faixa de ${ROTULOS_FAIXA[p] || p}`, (c) => {
    c.appendChild(el('div', 'sub', 'Dentro do ideal fica verde. Entre o ideal e o alerta, amarelo. Fora do alerta, vermelho e gera aviso.'));
    const v = (x) => fFaixa(p, x);
    const amin = campo(c, 'Alerta abaixo de', v(r.alerta_min), 'numero');
    const imin = campo(c, 'Ideal, mínimo', v(r.ideal_min), 'numero');
    const imax = campo(c, 'Ideal, máximo', v(r.ideal_max), 'numero');
    const amax = campo(c, 'Alerta acima de', v(r.alerta_max), 'numero');
    const s = el('button', 'primary', 'Salvar faixa');
    s.onclick = () => {
      const ler = (i) => (p === 'salinidade' ? salinidade(numero(i.value)) : numero(i.value));
      const [a, b, d, e] = [amin, imin, imax, amax].map(ler);
      if ([a, b, d, e].some((x) => x == null)) { toast('Preencha os quatro valores.', true); return; }
      if (!(a <= b && b < d && d <= e)) { toast('A ordem tem que ser: alerta mínimo, ideal mínimo, ideal máximo, alerta máximo.', true); return; }
      salvarLinha('param_ranges', r, { alerta_min: a, ideal_min: b, ideal_max: d, alerta_max: e }, 'Faixa atualizada.');
    };
    c.appendChild(s);
  });
}

// ---------------------------------------------------------------- CSV

function csvCelula(v) {
  if (v == null) return '';
  let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (typeof v === 'number') s = s.replace('.', ',');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Linhas -> CSV com ponto e virgula e BOM, que e o que o Excel em portugues abre direto. */
function montarCsv(linhas) {
  if (!linhas.length) return '';
  const fora = ['user_id', 'deleted_at'];
  const cols = Object.keys(linhas[0]).filter((k) => !fora.includes(k));
  const corpo = linhas.map((l) => cols.map((k) => csvCelula(l[k])).join(';'));
  return `﻿${cols.join(';')}\r\n${corpo.join('\r\n')}\r\n`;
}

async function exportarCsv(tabela, ordem, nome) {
  ocupado(true);
  try {
    const linhas = [];
    // em paginas, para nao bater no limite de linhas por resposta
    for (let pag = 0; pag < 20; pag++) {
      const parte = await buscar(tabela, `deleted_at=is.null&order=${ordem}.asc&limit=1000&offset=${pag * 1000}`);
      linhas.push(...(parte || []));
      if (!parte || parte.length < 1000) break;
    }
    if (!linhas.length) { toast('Nada para exportar.', true); return; }
    if (tabela === 'dosings') {
      const nomes = {};
      (dados.produtosTodos || []).forEach((p) => { nomes[p.id] = p.nome; });
      linhas.forEach((l) => { l.produto = nomes[l.product_id] || ''; });
    }
    const arquivo = `luluco-${nome}-${hojeIso()}.csv`;
    const blob = new Blob([montarCsv(linhas)], { type: 'text/csv' });
    const file = typeof File === 'function' ? new File([blob], arquivo, { type: 'text/csv' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      // o iPhone so abre a folha de compartilhar logo depois do toque; se a busca demorou e ele
      // recusar, cai para o download comum
      try { await navigator.share({ files: [file], title: arquivo }); }
      catch (err) { if (!err || err.name !== 'AbortError') baixarBlob(blob, arquivo); }
    } else baixarBlob(blob, arquivo);
    toast(`${linhas.length} linhas exportadas.`);
  } catch (e) {
    toast(`Não exportou: ${e.message}`, true);
  } finally {
    ocupado(false);
  }
}

function baixarBlob(blob, arquivo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = arquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
