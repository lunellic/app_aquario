// Evento "Saúde do aquário" na agenda AQUÁRIO: a nota de saúde e os parâmetros, para o widget do
// iPhone.
//
// O widget do Claude no iPhone não enxerga o banco do app (precisaria de login), mas lê a agenda
// AQUÁRIO pelo Google Agenda da conta do Lucas. Então esta sincronização, que já roda de 15 em 15
// minutos com acesso ao banco, grava um evento de dia inteiro, só hoje, com a nota e as últimas
// medições. A última linha da descrição é um JSON que o widget lê (ver WIDGET). Um evento por dia:
// o de ontem sai na mesma rodada, como qualquer evento que não é mais desejado.
//
// A nota é a mesma healthScore() do servidor e do tablet (supabase/functions/_shared/rules.ts).
import { addDays, healthScore, LABEL, local, ms, statusOf, type Row } from "../../supabase/functions/_shared/rules.ts";
import { APP, type Evento, idDoEvento } from "./eventos.ts";

export const PARAMS = ["kh", "ca", "mg", "no3", "po4"];
export const WIDGET = "widget:";
const PONTOS = 10; // medições por parâmetro no JSON, para o minigráfico

const UNIDADE: Record<string, string> = { kh: "dKH", ca: "ppm", mg: "ppm", no3: "ppm", po4: "ppm" };
const CASAS: Record<string, number> = { kh: 2, ca: 0, mg: 0, no3: 2, po4: 3 };
// zero a direita so depois da virgula: 440 continua 440, 8,70 vira 8,7
const num = (p: string, v: number) => {
  const c = CASAS[p] ?? 2, t = Number(v).toFixed(c);
  return (c ? t.replace(/0+$/, "").replace(/\.$/, "") : t).replace(".", ",");
};

/** O evento do dia, ou nenhum se nunca houve medição nem TPA. */
export async function eventoDaSaude(
  testes: Row[], faixas: Row[], tpas: Row[], rotinas: Row[], logs: Row[], casos: Row[], agora: number,
): Promise<Evento | null> {
  // leitura marcada como pouco confiável não conta, como no app
  const bons = testes.filter((t) => !t.deleted_at && !t.baixa_confianca);
  const vivas = (rs: Row[]) => rs.filter((r) => !r.deleted_at);
  if (!bons.length && !vivas(tpas).length) return null;
  const h = healthScore(bons, vivas(faixas), vivas(tpas), vivas(rotinas).filter((r) => r.ativa), vivas(logs), vivas(casos), agora);
  const hoje = local(agora).date;

  const params: Row = {};
  const linhas: string[] = [];
  for (const p of PARAMS) {
    const serie = bons.filter((t) => t.parametro === p).sort((a, b) => ms(b.medido_em) - ms(a.medido_em));
    const f = faixas.find((r) => r.parametro === p && !r.deleted_at);
    const ult = serie[0];
    params[p] = {
      u: UNIDADE[p],
      f: f ? [Number(f.ideal_min), Number(f.ideal_max), Number(f.alerta_min), Number(f.alerta_max)] : null,
      // [quando (ms), valor], do mais novo para o mais velho
      s: serie.slice(0, PONTOS).map((t) => [ms(t.medido_em), Number(t.valor)]),
    };
    linhas.push(ult
      ? `${LABEL[p]}: ${num(p, ult.valor)} ${UNIDADE[p]}${f ? ` (${statusOf(Number(ult.valor), f) === "ideal" ? "na faixa" : statusOf(Number(ult.valor), f) === "atencao" ? "atenção" : "crítico"})` : ""}, ${local(ms(ult.medido_em)).date.split("-").reverse().join("/")}`
      : `${LABEL[p]}: sem medição`);
  }
  const critico = h.items.some((i) => / crítico/.test(i.label));
  const tpa = vivas(tpas).reduce((m, c) => Math.max(m, ms(c.feita_em)), 0) || null;
  const dados = {
    v: 1,
    nota: h.score,
    critico,
    falta: h.missing,
    // o que mais desconta primeiro
    itens: [...h.items].sort((a, b) => a.points - b.points).slice(0, 4).map((i) => [i.label, i.points]),
    tpa,
    p: params,
  };

  const corpo: Row = {
    summary: `Saúde do aquário: ${h.score ?? "sem nota"}`,
    description: [
      h.score == null ? `Sem nota enquanto faltar: ${h.missing.join(", ")}.` : `Nota ${h.score} de 100.`,
      ...h.items.map((i) => `${i.points} ${i.label}`),
      "",
      ...linhas,
      "",
      "Criado pelo app Luluco Reef para o widget do iPhone. Atualiza sozinho; o que for editado aqui volta na próxima sincronização.",
      WIDGET + JSON.stringify(dados),
    ].join("\n"),
    start: { date: hoje },
    end: { date: addDays(hoje, 1) },
    transparency: "transparent",
    reminders: { useDefault: false, overrides: [] },
    extendedProperties: { private: { app: APP, tipo: "saude", data: hoje } },
  };
  const b = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(corpo))));
  corpo.extendedProperties.private.h = Array.from(b.slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("");
  return { id: await idDoEvento("saude", hoje), corpo };
}
