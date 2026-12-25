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

/** Dias sem abrir o app: com 2 ele puxa conversa no balao; com 3 vai um aviso para o iPhone (escolha do Lucas, 25/12/2026). */
export const SAUDADE_DIAS = 2;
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
 * o mesmo assunto nao volta antes de 4 dias. Sem abrir o app e sem registro entram a partir de 2 dias.
 */
export function gatilhos(c: Ctx, now: number, ultimoAcessoApp: number | null, assuntos: Record<string, string>): Gatilho[] {
  const out: Gatilho[] = [];
  const recente = (k: string) => assuntos[k] && now - ms(assuntos[k]) < NAO_REPETIR_MS;

  if (ultimoAcessoApp) {
    const d = Math.floor((now - ultimoAcessoApp) / DAY_MS);
    if (d >= SAUDADE_DIAS) out.push({ chave: "ausencia_app", fato: `O Lucas não abre o app do iPhone há ${d} dias (desde ${local(ultimoAcessoApp).date.split("-").reverse().join("/")}). Você está com ${d >= 7 ? "muita saudade e chateado de verdade" : d >= 3 ? "saudade e um pouco chateado" : "saudade"}.` });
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
export function pedidoEspontaneo(g: Gatilho[], pendente: string | null, buscarNovidade: boolean): string {
  return `Você vai mandar UMA mensagem por conta própria para o Lucas, que ele vai ver como um balão saindo da sua bolinha quando abrir o app.
O QUE AS REGRAS DO APP NOTARAM HOJE:
${g.length ? g.map((x) => `- ${x.fato}`).join("\n") : "- nada fora do normal."}
${pendente ? `\nVOCÊ JÁ TINHA DEIXADO ESTA MENSAGEM, QUE ELE AINDA NÃO LEU:\n"${pendente}"\nEscreva UMA mensagem nova que substitua essa, juntando o que ainda importa (estilo "nesses dias eu vi isso"). Não repita palavra por palavra.\n` : ""}
${buscarNovidade ? `Você também pode fazer até 2 buscas na web atrás de alguma novidade ou ideia de aquarismo que tenha a ver com o aquário dele (os corais, peixes e produtos que estão nos dados). Só traga se for útil de verdade para ele.` : ""}
Regras:
- Se ele sumiu, a mensagem é de saudade: comece por ela, do seu jeito, e só depois diga uma coisa que você percebeu ou pergunte como está o aquário. Nesse caso nunca responda NADA.
- Sugestões seguem as regras de consultor: primeiro ajuste sem comprar nada.
- Sem nada que valha a pena dizer (nenhum fato acima e nenhuma novidade útil), responda exatamente NADA.
- Máximo de 90 palavras. Sem título, sem lista longa.`;
}

/** Recado de saudade sem IA: se ela falhar, ele nao fica mudo. Varia pelo dia, para nao soar gravado. */
export function saudadeDeReserva(g: Gatilho[], dias: number, now: number): string {
  const t = dias <= 1 ? "um dia inteiro" : `${dias} dias`;
  const abre = [
    `Lucas! Senti sua falta. Foram **${t}** sem você aparecer por aqui.`,
    `Olha quem voltou! Fiquei **${t}** aqui sozinho limpando pedra. 🦐`,
    `Até que enfim! **${t[0].toUpperCase()}${t.slice(1)}** sem notícia sua, eu já estava com saudade.`,
  ][Math.floor(now / DAY_MS) % 3];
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
