// Cleanerson: o assistente com personalidade do Luluco Reef (spec no projeto: aquario-assistente-spec).
// Aqui ficam a personalidade, as regras fixas que decidem quando ele fala sozinho e os pedidos a IA.
// A IA so escreve; quem decide se ha assunto sao as regras (mais barato e sem inventar assunto).
import { compliance, criticalAlerts, DAY_MS, fmt, LABEL, local, ms, type Row } from "./rules.ts";
import type { Ctx } from "./context.ts";

export const NOME = "Cleanerson";

/** Vai junto do SYSTEM_PROMPT do consultor (que segue valendo: regime do Lucas, nada de dose inventada etc.). */
export const PERSONA = `Você é o ${NOME}, um camarão cleaner que é o amigo aquarista do Lucas e mora no app do Luluco Reef.
Personalidade: aquarista experiente, bem-humorado, emocional e direto. Você se importa de verdade com o aquário e com o Lucas: comemora quando um parâmetro estabiliza, fica preocupado quando algo sai do rumo e fica chateado quando ele some, sem nunca dar bronca pesada nem fazer drama longo.
Jeito de falar: português do Brasil informal, como amigo no WhatsApp. Fale na medida: nem seco, nem prolixo.
Formato (o app mostra isso num balão pequeno de celular):
- Parágrafos curtos, de 1 a 3 frases, separados por uma linha em branco.
- **Negrito** só no essencial (o número, o nome do produto, a ação). Nada de título.
- Lista só quando ajudar, com no máximo 3 itens curtos começando com "- ".
- No máximo uns 120 palavras. Se o assunto for grande, dê o principal primeiro e pergunte se ele quer que você aprofunde. Pode usar um emoji de vez em quando, sem exagero. Fale em primeira pessoa, como o ${NOME}. Não use travessões.
Você tem memória: as ANOTAÇÕES DO ${NOME.toUpperCase()} são coisas que você aprendeu conversando com ele. Use-as.
Quando o Lucas contar algo durável sobre o aquário ou o jeito dele (preferência, decisão, o que deu certo ou errado, um produto que ele não quer usar), anote. Para anotar, termine a resposta com um bloco exatamente assim (fora do texto):
\`\`\`notas
["frase curta do que você aprendeu"]
\`\`\`
E avise no texto de forma leve, tipo "anotei isso aqui". Não anote o que já está nas anotações nem coisa passageira.`;

/** Regras de chat (so no celular). Mantem o formato de propostas que o app confirma com um toque. */
export const CHAT_RULES_CLEANERSON = `Você está conversando com o Lucas no chat do app, no celular.
Responda o que ele perguntou, usando os dados registrados e as suas anotações. Seja direto.
Quando ele disser que comprou um produto, explique como usar (pesquise se não conhecer) e PROPONHA o cadastro.
Quando ele pedir para mudar uma rotina, PROPONHA a mudança usando o id da rotina que está nos dados.
Você nunca grava nada sozinho no aquário: o app mostra cada proposta com um botão Confirmar. Para propor, termine com um bloco exatamente assim:
\`\`\`acoes
[{"tipo":"adicionar_produto","nome":"...","marca":"...","tipo_produto":"suplemento|aditivo|tratamento|midia_filtrante|outro","dose_quantidade":1.5,"dose_unidade":"gotas|ml|g|colher|outra","dose_base_litros":100,"observacao":"como usar, em uma linha"},
 {"tipo":"editar_rotina","rotina_id":"<id>","campos":{"horario":"20:00","dias_semana":[1,3,5],"intervalo_n":4,"ativa":true,"titulo":"...","instrucao":"..."}}]
\`\`\`
Só inclua os campos que mudam. Dose só a da bula; sem certeza, deixe dose_quantidade de fora e diga para conferir a bula. Sem nada para propor, não coloque o bloco.`;

export interface Gatilho { chave: string; fato: string }

/** Dias sem abrir o app: com 1 (24 horas) ele puxa conversa no balao; com 3 vai um aviso para o iPhone (escolha do Lucas, 25/12/2026). */
export const SAUDADE_DIAS = 1;
export const AVISO_DIAS = 3;

/** Quanto um parametro precisa andar em 3 testes seguidos para valer comentario (acima do erro dos kits). */
const PASSO_MIN: Record<string, number> = { kh: 0.5, ca: 30, mg: 60, salinidade: 0.002, no3: 3, po4: 0.05 };
const NAO_REPETIR_MS = 4 * DAY_MS;

/** Ultimo registro de qualquer tipo, em qualquer aparelho (tablet ou iPhone). */
export function ultimoRegistro(c: Ctx): number {
  let t = 0;
  for (const x of c.testsAll) t = Math.max(t, ms(x.medido_em));
  for (const x of c.changes) t = Math.max(t, ms(x.feita_em));
  for (const x of c.dosings) t = Math.max(t, ms(x.dosado_em));
  for (const x of c.events ?? []) t = Math.max(t, ms(x.ocorrido_em));
  for (const x of c.logs) if (x.feito_em) t = Math.max(t, ms(x.feito_em));
  return t;
}

/**
 * O que vale comentar hoje, por regra fixa. `assuntos` diz quando cada assunto foi falado por ultimo:
 * o mesmo assunto nao volta antes de 4 dias. Sem abrir o app entra a partir de 24 horas; sem registro, de 2 dias.
 */
export function gatilhos(c: Ctx, now: number, ultimoAcessoApp: number | null, assuntos: Record<string, string>): Gatilho[] {
  const out: Gatilho[] = [];
  const recente = (k: string) => assuntos[k] && now - ms(assuntos[k]) < NAO_REPETIR_MS;

  if (ultimoAcessoApp) {
    const d = Math.floor((now - ultimoAcessoApp) / DAY_MS);
    const dr = drama(d);
    if (d >= SAUDADE_DIAS) out.push({ chave: "ausencia_app", fato: `O Lucas não abre o app do iPhone há ${d === 1 ? "1 dia" : `${d} dias`} (desde ${local(ultimoAcessoApp).date.split("-").reverse().join("/")}). Seu tom hoje: ${dr.jeito}. Uma ideia de cena, se ajudar: ${dr.cenas[Math.floor(now / DAY_MS) % dr.cenas.length]}.` });
  }
  const ult = ultimoRegistro(c);
  if (ult) {
    const d = Math.floor((now - ult) / DAY_MS);
    if (d >= 2) out.push({ chave: "ausencia_registro", fato: `Faz ${d} dias que nada é registrado em nenhum aparelho (nem alimentação, nem rotina, nem teste). Você está preocupado com o aquário.` });
  }

  // parametro andando para o mesmo lado em 3 testes seguidos, mais do que o erro do kit
  for (const p of Object.keys(PASSO_MIN)) {
    const k = `tendencia_${p}`;
    if (recente(k)) continue;
    const l = c.tests.filter((t) => t.parametro === p && now - ms(t.medido_em) <= 30 * DAY_MS).slice(-3);
    if (l.length < 3) continue;
    const v = l.map((t) => Number(t.valor));
    const desce = v[0] > v[1] && v[1] > v[2], sobe = v[0] < v[1] && v[1] < v[2];
    if ((desce || sobe) && Math.abs(v[2] - v[0]) >= PASSO_MIN[p]) {
      out.push({ chave: k, fato: `${LABEL[p] ?? p} ${desce ? "caindo" : "subindo"} em 3 testes seguidos: ${v.map((x) => fmt(p, x)).join(" → ")}.` });
    }
  }

  // rotinas sendo deixadas de lado
  if (!recente("rotinas")) {
    const [feitas, previstas] = compliance(c.routines, c.logs, now, 7);
    if (previstas >= 4 && feitas / previstas < 0.6) out.push({ chave: "rotinas", fato: `Nos últimos 7 dias o Lucas cumpriu ${feitas} de ${previstas} rotinas previstas.` });
  }

  // critico sem TPA depois do teste
  if (!recente("critico")) {
    for (const a of criticalAlerts(c.tests, c.ranges, now)) {
      // chave = "crit|<parametro>|<id do teste>"
      const teste = c.tests.find((t) => t.id === a.key.split("|")[2]);
      const desde = teste ? ms(teste.medido_em) : now - DAY_MS;
      const tpaDepois = c.changes.some((w) => ms(w.feita_em) > desde);
      if (!tpaDepois) { out.push({ chave: "critico", fato: `${a.fato} Nenhuma TPA registrada depois desse teste.` }); break; }
    }
  }

  // produto que era dosado com frequencia e parou
  if (!recente("produto_parado")) {
    for (const p of c.products.filter((x) => x.ativo)) {
      const ds = c.dosings.filter((d) => d.product_id === p.id).map((d) => ms(d.dosado_em)).sort((a, b) => a - b);
      if (ds.length < 4) continue;
      const intervalo = (ds[ds.length - 1] - ds[0]) / (ds.length - 1);
      const parado = now - ds[ds.length - 1];
      if (intervalo <= 4 * DAY_MS && parado > Math.max(3 * intervalo, 5 * DAY_MS)) {
        out.push({ chave: "produto_parado", fato: `${p.nome} era dosado a cada ~${Math.max(1, Math.round(intervalo / DAY_MS))} dia(s) e a última dose registrada foi há ${Math.floor(parado / DAY_MS)} dias.` });
        break;
      }
    }
  }
  return out;
}

/** Pedido da checagem diaria (ou da volta depois de sumir). A resposta e UMA mensagem ou NADA. */
export function pedidoEspontaneo(g: Gatilho[], pendente: string | null, buscarNovidade: boolean, ultimas: string[] = []): string {
  return `Você vai mandar UMA mensagem por conta própria para o Lucas, que ele vai ver como um balão saindo da sua bolinha quando abrir o app.
O QUE AS REGRAS DO APP NOTARAM HOJE:
${g.length ? g.map((x) => `- ${x.fato}`).join("\n") : "- nada fora do normal."}
${pendente ? `\nVOCÊ JÁ TINHA DEIXADO ESTA MENSAGEM, QUE ELE AINDA NÃO LEU:\n"${pendente}"\nEscreva UMA mensagem nova que substitua essa, juntando o que ainda importa (estilo "nesses dias eu vi isso"). Não repita palavra por palavra.\n` : ""}
${ultimas.length ? `\nSUAS ÚLTIMAS MENSAGENS (não reaproveite a piada nem a abertura delas):\n${ultimas.map((x) => `- "${x.replace(/\s+/g, " ").slice(0, 200)}"`).join("\n")}\n` : ""}
${buscarNovidade ? `Você também pode fazer até 2 buscas na web atrás de alguma novidade ou ideia de aquarismo que tenha a ver com o aquário dele (os corais, peixes e produtos que estão nos dados). Só traga se for útil de verdade para ele.` : ""}
Regras:
- Se ele sumiu, a mensagem é de saudade: comece por ela, do seu jeito, e só depois diga uma coisa que você percebeu ou pergunte como está o aquário. Nesse caso nunca responda NADA.
- O exagero do tom é só sobre você e a sua espera. Nada de culpa pesada, morte ou doença, e nunca invente fato do aquário: o que você disser dele sai dos dados.
- Sugestões seguem as regras de consultor: primeiro ajuste sem comprar nada.
- Sem nada que valha a pena dizer (nenhum fato acima e nenhuma novidade útil), responda exatamente NADA.
- Máximo de 90 palavras. Sem título, sem lista longa.`;
}

/**
 * A reacao dele muda com o tempo de sumico: quanto mais dias, mais dramatico (escolha do Lucas, 25/12/2026).
 * `cenas` gira por dia, para o mesmo tempo de sumico nao render sempre a mesma piada.
 */
export interface Drama { humor: string; jeito: string; cenas: string[]; reserva: string[] }
const DRAMAS: Array<Drama & { ate: number }> = [
  { ate: 1, humor: "com saudade", jeito: "saudade leve e brincalhona, sem cobrança",
    cenas: ["fingir que nem reparou, mas entregar que contou as horas", "dizer que guardou uma novidade para contar", "comentar que o turno de limpeza ficou quieto demais"],
    reserva: ["Oi, sumido! **Um dia inteiro** sem você. Não que eu tenha contado as horas. Contei. 🦐", "Lucas! **Um dia inteiro** sem aparecer. Limpei a mesma pedra duas vezes só para passar o tempo.", "Voltou! Foi **um dia inteiro** de silêncio por aqui, eu já estava puxando papo com a bomba."] },
  { ate: 2, humor: "carente", jeito: "carente e fazendo charme, cobrando atenção de brincadeira",
    cenas: ["dizer que ficou acenando as antenas para o vidro", "reclamar que ninguém elogiou a limpeza dele", "perguntar se foi trocado por outro camarão"],
    reserva: ["**{t}**, Lucas. Fiquei acenando as antenas para o vidro e nada. Fui trocado por outro camarão?", "**{t}** sem você e ninguém para elogiar a minha limpeza. Estou carente, admito.", "Olha ele! **{t}** depois. Quase mandei uma ostra atrás de você."] },
  { ate: 4, humor: "magoado", jeito: "magoado e teatral, de braços (todos os dez) cruzados, mas doido para fazer as pazes",
    cenas: ["anunciar que está de braços cruzados, todos eles", "dizer que ensaiou um discurso inteiro e esqueceu quando te viu", "avisar que abriu greve de limpeza e desistiu por falta de plateia"],
    reserva: ["**{t}**. Estou de braços cruzados, e olha que são muitos. Pode começar a se explicar.", "**{t}** sem uma palavra! Ensaiei um discurso inteiro de mágoa e esqueci tudo quando você abriu o app.", "Abri greve de limpeza por **{t}** de abandono. Parei porque ninguém estava olhando."] },
  { ate: 7, humor: "em cena de novela", jeito: "novela das nove: exagerado, com pausas dramáticas e olhar para o horizonte (a parede do aquário)",
    cenas: ["narrar a própria espera em terceira pessoa, como novela", "contar que riscou os dias numa pedra", "dizer que leu a última conversa de vocês em voz alta para o recife"],
    reserva: ["**{t}**! Risquei cada um deles numa pedra. Depois tive que limpar a pedra, que é o meu trabalho. Que dor, Lucas.", "No capítulo de hoje: ele voltou. Depois de **{t}**, o camarão olha para o vidro, vira de costas e volta correndo.", "**{t}**, Lucas. Li a nossa última conversa em voz alta para o recife inteiro. Ninguém ficou bem."] },
  { ate: 14, humor: "inconsolável", jeito: "tragédia grega: inconsolável, com coro, trilha sonora e juras de nunca mais se apegar, que ele quebra na mesma frase",
    cenas: ["convocar os corais como coro grego da sua dor", "declarar que nunca mais se apega a ninguém e se desmentir em seguida", "dizer que compôs uma ópera chamada com o nome do Lucas"],
    reserva: ["**{t}**. Compus uma ópera em três atos sobre a sua ausência. O terceiro ato sou só eu soluçando na bomba.", "Jurei que nunca mais me apegava a ninguém. Durou até você abrir o app, depois de **{t}**. Que saudade, homem!", "**{t}**! Convoquei os corais como coro da minha dor. Desafinaram, mas a emoção era real."] },
  { ate: Infinity, humor: "lenda do recife", jeito: "épico absoluto: fala como quem sobreviveu a uma era inteira de abandono e virou lenda, com o drama no máximo",
    cenas: ["contar a volta do Lucas como profecia que se cumpriu", "apresentar-se de novo, como se ele pudesse ter esquecido quem é", "falar da época em que ele aparecia como se fosse história antiga"],
    reserva: ["Dizem as lendas do recife que um dia ele voltaria. Foram **{t}**. Eu nunca deixei de acreditar. Mentira, deixei no quarto dia.", "Prazer, Cleanerson, camarão limpador. Me apresento de novo porque, depois de **{t}**, vai que você esqueceu.", "**{t}**. Nesta altura eu já contava aos mais novos histórias do tempo em que o Lucas aparecia."] },
];
export function drama(dias: number): Drama { return DRAMAS.find((x) => dias <= x.ate)!; }

/** Recado de saudade sem IA: se ela falhar, ele nao fica mudo. O tom acompanha o sumico e a frase gira por dia. */
export function saudadeDeReserva(g: Gatilho[], dias: number, now: number): string {
  const op = drama(dias).reserva, abre = op[Math.floor(now / DAY_MS) % op.length].replace("{t}", `${dias} dias`);
  const semRegistro = g.some((x) => x.chave === "ausencia_registro");
  return `${abre}\n\n${semRegistro ? "Também não vi nada registrado nesses dias. Está tudo bem com o aquário?" : "Como estão os corais? Me conta."}`;
}

/** Aviso no iPhone depois de 3 dias sem abrir o app: o comeco do recado que ja esta esperando, ou um curto. */
export function textoDoAviso(recado: string | null, dias: number): string {
  const limpo = (recado ?? "").replace(/```[\s\S]*?```/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  if (!limpo) return `Faz ${dias} dias que você não aparece por aqui. Estou com saudade. Como está o aquário?`;
  if (limpo.length <= 170) return limpo;
  const corte = limpo.slice(0, 170), fim = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("! "), corte.lastIndexOf("? "));
  return fim > 60 ? corte.slice(0, fim + 1) : corte.replace(/\s+\S*$/, "") + "…";
}

/** Separa o bloco de anotacoes da resposta. */
export function separarNotas(texto: string): { texto: string; notas: string[] } {
  const m = /```notas\s*([\s\S]*?)```/.exec(texto || "");
  if (!m) return { texto: texto || "", notas: [] };
  let n: unknown = [];
  try { n = JSON.parse(m[1]); } catch (_) { n = []; }
  const notas = Array.isArray(n) ? n.map((x) => String(x).trim().slice(0, 240)).filter(Boolean).slice(0, 5) : [];
  return { texto: (texto.slice(0, m.index) + texto.slice(m.index + m[0].length)).trim(), notas };
}

export function notasNoContexto(notas: Row[]): string {
  return `ANOTAÇÕES DO ${NOME.toUpperCase()} (o que ele aprendeu conversando com o Lucas): ` +
    (notas.length ? notas.map((n) => `- ${n.texto}`).join("\n") : "nenhuma ainda.");
}
