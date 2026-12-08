// Agenda "Aquario" no Google Agenda: o que cada rotina do app vira de evento.
//
// Uma ocorrencia de rotina = um evento, com id fixo (rotina + dia). Assim a sincronizacao de hora
// em hora so mexe no que mudou: marcou feito no celular, o evento ganha o ✓; adiou, o original vira
// "adiada" e a atividade nova aparece no dia escolhido; apagou a rotina, os eventos dela somem.
//
// O painel pessoal do Lucas le essa agenda. Para ele nao depender do texto, cada evento leva os
// dados em extendedProperties.private (ver `privado`): app, rotina_id, tipo, recorrencia, status,
// data, produto e dose. As regras de "quando vence" e "o que conta como feito" sao as mesmas do
// servidor e do tablet (supabase/functions/_shared/rules.ts).
import { addDays, DAY_MS, doseFor, dueOn, formatDose, local, localToMs, ms, registroDe, type Row } from "../../supabase/functions/_shared/rules.ts";

export const APP = "luluco-reef";
export const DIAS_ANTES = 14;
export const DIAS_DEPOIS = 60;
const DURACAO_MIN = 30;

export type Status = "pendente" | "atrasada" | "feito" | "pulado" | "adiada";

export interface Evento {
  id: string;
  corpo: Row; // o recurso do evento como a API do Google Agenda recebe
}

const TIPO: Record<string, string> = {
  dosagem: "Dosagem", tpa: "TPA", teste: "Teste de água", manutencao: "Manutenção", alimentacao: "Alimentação", outro: "Atividade",
};
const SEMANA = ["", "seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

const ancorada = (r: Row) => ["a_cada_n_dias", "a_cada_n_semanas", "unica"].includes(r.recorrencia);
const passo = (r: Row) => (r.recorrencia === "a_cada_n_semanas" ? 7 : 1) * Math.max(1, Number(r.intervalo_n) || 1);
const semHora = (r: Row) => r.com_horario === false;
const adiada = (l: Row | null) => !!l && l.status === "pulado" && String(l.observacao ?? "").startsWith("Adiada para");

/** Id do evento: so 0-9 e a-v sao aceitos; hex de SHA-1 serve e e sempre o mesmo para rotina + dia. */
export async function idDoEvento(rotinaId: string, data: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${APP}|${rotinaId}|${data}`)));
  return "lr" + Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function frequencia(r: Row): string {
  if (r.recorrencia === "diaria") return "todo dia";
  if (r.recorrencia === "dias_da_semana") {
    const d = [...(r.dias_semana ?? [])].sort();
    return d.length === 7 ? "todo dia" : `${d.length}× por semana (${d.map((x: number) => SEMANA[x]).join(", ")})`;
  }
  if (r.recorrencia === "a_cada_n_dias") return Number(r.intervalo_n) === 1 ? "todo dia" : `a cada ${r.intervalo_n} dias`;
  if (r.recorrencia === "a_cada_n_semanas") return Number(r.intervalo_n) === 1 ? "toda semana" : `a cada ${r.intervalo_n} semanas`;
  if (r.depois_da_tpa) return "no dia seguinte à TPA";
  return "uma vez";
}

interface Ocorrencia { r: Row; data: string; vence: number; log: Row | null }

/** Ocorrencias das rotinas ligadas entre `de` e `ate` (datas locais, inclusive). */
export function ocorrencias(rotinas: Row[], logs: Row[], de: string, ate: string, hoje: string): Ocorrencia[] {
  const out = new Map<string, Ocorrencia>();
  const por = (r: Row, data: string, vence: number, log: Row | null) => out.set(`${r.id}|${data}`, { r, data, vence, log });
  for (const r of rotinas) {
    if (r.deleted_at || !r.ativa) continue;
    // o que aconteceu antes de a rotina existir nao e pendencia dela
    const criada = r.created_at ? local(ms(r.created_at)).date : de;
    if (!ancorada(r)) {
      for (let d = de; d <= ate; d = addDays(d, 1)) {
        if (d < criada) continue;
        const vence = dueOn(r, d);
        if (vence != null) por(r, d, vence, registroDe(r, d, logs));
      }
      continue;
    }
    // por intervalo e de uma vez: o que ja foi feito ou pulado fica no dia em que estava previsto,
    // a data atual (proxima_em) aparece com o estado dela e, se repete, as proximas vezes seguem dali
    for (const l of logs) {
      if (l.deleted_at || l.routine_id !== r.id || (l.status !== "feito" && l.status !== "pulado")) continue;
      const d = local(ms(l.previsto_para)).date;
      if (d >= de && d <= ate) por(r, d, ms(l.previsto_para), l);
    }
    if (!r.proxima_em) continue;
    const ancora = ms(r.proxima_em);
    const dAncora = local(ancora).date;
    if (dAncora <= ate && dAncora >= de) por(r, dAncora, ancora, registroDe(r, dAncora, logs));
    if (r.recorrencia === "unica") continue;
    for (let k = 1; ; k++) {
      const d = addDays(dAncora, k * passo(r));
      if (d > ate) break;
      if (d < hoje || d < de) continue;
      por(r, d, ancora + k * passo(r) * DAY_MS, null);
    }
  }
  return [...out.values()].sort((a, b) => a.vence - b.vence);
}

export function statusDe(o: Ocorrencia, agora: number): Status {
  const l = o.log;
  if (l?.status === "feito") return "feito";
  if (adiada(l)) return "adiada";
  if (l?.status === "pulado") return "pulado";
  const hoje = local(agora).date;
  const passou = semHora(o.r) ? o.data < hoje : o.vence < agora;
  return passou ? "atrasada" : "pendente";
}

/** Tudo que a agenda deveria ter agora. `produtos` e `volume` dao a dose das dosagens. */
export async function eventosDesejados(rotinas: Row[], logs: Row[], produtos: Row[], volume: number, agora: number): Promise<Evento[]> {
  const hoje = local(agora).date;
  const de = addDays(hoje, -DIAS_ANTES), ate = addDays(hoje, DIAS_DEPOIS);
  const prod = new Map(produtos.map((p) => [p.id, p]));
  const out: Evento[] = [];
  for (const o of ocorrencias(rotinas, logs, de, ate, hoje)) {
    const r = o.r;
    const st = statusDe(o, agora);
    const p = r.product_id ? prod.get(r.product_id) : null;
    const dose = r.tipo === "dosagem" && p ? formatDose(doseFor(p, volume), p.dose_unidade) : null;
    const titulo = r.titulo + (dose ? `: ${dose}` : "");
    const marca = st === "feito" ? "✓ " : st === "pulado" ? "✗ " : st === "adiada" ? "↷ " : "";
    const linhas = [
      `${TIPO[r.tipo] ?? "Atividade"} · ${frequencia(r)}`,
      p ? `Produto: ${p.nome}${dose ? ` (${dose} para ${String(volume).replace(".", ",")} L)` : ""}` : null,
      r.instrucao ? String(r.instrucao).trim() : null,
      st === "feito" && o.log?.feito_em ? `Feito em ${local(ms(o.log.feito_em)).date.split("-").reverse().join("/")} às ${String(local(ms(o.log.feito_em)).hour).padStart(2, "0")}:${String(local(ms(o.log.feito_em)).minute).padStart(2, "0")}.` : null,
      st === "adiada" ? `${o.log!.observacao}.` : st === "pulado" ? "Pulada." : st === "atrasada" ? "Ainda não marcada como feita." : null,
      "",
      "Criado pelo app Luluco Reef. Para mudar, mude no app: o que for editado aqui volta na próxima sincronização.",
    ].filter((x) => x != null);
    const quando = semHora(r)
      ? { start: { date: o.data }, end: { date: addDays(o.data, 1) } }
      : {
        start: { dateTime: isoLocal(o.vence), timeZone: "America/Sao_Paulo" },
        end: { dateTime: isoLocal(o.vence + DURACAO_MIN * 60_000), timeZone: "America/Sao_Paulo" },
      };
    const privado: Record<string, string> = {
      app: APP, rotina_id: String(r.id), tipo: String(r.tipo ?? "outro"), recorrencia: String(r.recorrencia), status: st, data: o.data,
      com_horario: semHora(r) ? "nao" : "sim",
      ...(p ? { produto: String(p.nome) } : {}), ...(dose ? { dose } : {}),
    };
    const corpo: Row = {
      summary: marca + titulo,
      description: linhas.join("\n"),
      ...quando,
      // feito em verde, pulado e adiado em cinza; pendente fica na cor da agenda
      ...(st === "feito" ? { colorId: "2" } : st === "pulado" || st === "adiada" ? { colorId: "8" } : {}),
      transparency: "transparent", // tarefa do aquario nao ocupa o horario na agenda
      reminders: { useDefault: false, overrides: [] }, // quem avisa e o app; aviso aqui seria repetido
      extendedProperties: { private: privado },
    };
    corpo.extendedProperties.private.h = await resumo(corpo);
    out.push({ id: await idDoEvento(String(r.id), o.data), corpo });
  }
  return out;
}

/** Data e hora locais com o fuso: 2026-12-04T19:00:00-03:00 */
function isoLocal(t: number): string {
  const l = local(t);
  return `${l.date}T${String(l.hour).padStart(2, "0")}:${String(l.minute).padStart(2, "0")}:00-03:00`;
}

/** Resumo do conteudo, guardado no proprio evento: igual ao desejado, nao precisa reescrever. */
async function resumo(corpo: Row): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(corpo))));
  return Array.from(b.slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("");
}

export { localToMs };
