import assert from "node:assert/strict";
const assertEquals = (a: unknown, b: unknown) => assert.deepStrictEqual(a, b);
import { localToMs } from "../../supabase/functions/_shared/rules.ts";
import { eventosDesejados, idDoEvento } from "./eventos.ts";

const AGORA = localToMs("2026-12-04", "13:30"); // sexta
const criada = "2026-11-01T12:00:00Z";
const mg = { id: "r-mg", titulo: "Magnesium", tipo: "dosagem", product_id: "p1", recorrencia: "dias_da_semana", dias_semana: [1, 4], horario: "20:00:00", com_horario: true, ativa: true, created_at: criada };
const tpa = { id: "r-tpa", titulo: "TPA", tipo: "tpa", recorrencia: "dias_da_semana", dias_semana: [4], horario: "19:00:00", com_horario: false, ativa: true, created_at: criada, instrucao: "10 a 12 L" };
const carvao = { id: "r-c", titulo: "Troca do carvão", tipo: "manutencao", recorrencia: "a_cada_n_semanas", intervalo_n: 4, horario: "19:00:00", com_horario: false, ativa: true, proxima_em: "2026-12-10T22:00:00Z", created_at: criada };
const calcio = { id: "r-ca", titulo: "Refazer o teste de cálcio da água nova", tipo: "outro", recorrencia: "unica", horario: "19:00:00", com_horario: false, ativa: true, proxima_em: "2026-12-10T22:00:00Z", created_at: "2026-12-03T23:00:00Z" };
const desligada = { ...mg, id: "r-off", ativa: false };
const prod = [{ id: "p1", nome: "Magnesium", dose_quantidade: 10, dose_base_litros: 100, dose_unidade: "g" }];
const logs = [
  { id: "l1", routine_id: "r-mg", previsto_para: "2026-12-03T23:00:00Z", status: "pulado", observacao: "Adiada para 05/12 10:00", updated_at: "2026-12-03T23:10:00Z" },
  { id: "l2", routine_id: "r-tpa", previsto_para: "2026-12-03T22:00:00Z", status: "feito", feito_em: "2026-12-03T22:40:00Z", updated_at: "2026-12-03T22:40:00Z" },
  { id: "l3", routine_id: "r-c", previsto_para: "2026-11-12T22:00:00Z", status: "feito", feito_em: "2026-11-12T23:00:00Z", updated_at: "2026-11-12T23:00:00Z" },
];

Deno.test("eventos da agenda", async () => {
  const ev = await eventosDesejados([mg, tpa, carvao, calcio, desligada], logs, prod, 125, AGORA);
  const p = (e: any) => e.corpo.extendedProperties.private;
  const de = (rid: string, data: string) => ev.find((e) => p(e).rotina_id === rid && p(e).data === data);

  // janela: 20/11 a 02/02. Magnesio seg e qui; TPA qui; carvao a cada 4 semanas a partir de 10/12
  assert(!ev.some((e) => p(e).rotina_id === "r-off"), "rotina desligada nao entra");
  const mg03 = de("r-mg", "2026-12-03")!;
  assertEquals([mg03.corpo.summary, p(mg03).status, mg03.corpo.colorId], ["↷ Magnesium: ~13 g", "adiada", "8"]);
  assertEquals(mg03.corpo.start, { dateTime: "2026-12-03T20:00:00-03:00", timeZone: "America/Sao_Paulo" });
  assertEquals(p(de("r-mg", "2026-11-30")!).status, "atrasada");
  assertEquals(p(de("r-mg", "2026-12-07")!).status, "pendente");
  assertEquals(p(mg03).dose, "~13 g");

  const tpa03 = de("r-tpa", "2026-12-03")!;
  assertEquals([tpa03.corpo.summary, p(tpa03).status, tpa03.corpo.colorId], ["✓ TPA", "feito", "2"]);
  assertEquals(tpa03.corpo.start, { date: "2026-12-03" });
  assertEquals(tpa03.corpo.end, { date: "2026-12-04" });
  assert(tpa03.corpo.description.includes("Feito em 03/12/2026 às 19:40."));
  assert(tpa03.corpo.description.startsWith("TPA · 1× por semana (qui)\n10 a 12 L"));

  // carvao: o que foi feito fica no dia, a proxima data e as seguintes a cada 4 semanas
  assertEquals(ev.filter((e) => p(e).rotina_id === "r-c").map((e) => `${p(e).data} ${p(e).status}`),
    ["2026-12-10 pendente", "2027-01-07 pendente"]);
  assertEquals(p(de("r-ca", "2026-12-10")!).recorrencia, "unica");
  // feito 12/11 esta fora da janela de 14 dias para tras
  assert(!de("r-c", "2026-11-12"));

  // nada antes da janela nem depois
  assert(ev.every((e) => p(e).data >= "2026-11-20" && p(e).data <= "2027-02-02"));
  // ids estaveis, so caracteres aceitos pelo Google, e um por rotina + dia
  assertEquals(mg03.id, await idDoEvento("r-mg", "2026-12-03"));
  assert(ev.every((e) => /^[0-9a-v]{5,1024}$/.test(e.id)));
  assertEquals(new Set(ev.map((e) => e.id)).size, ev.length);
  // mesmo conteudo, mesmo resumo (nao reescreve); mudou o estado, muda o resumo
  const de_novo = await eventosDesejados([mg, tpa, carvao, calcio], logs, prod, 125, AGORA);
  assertEquals(p(de_novo.find((e) => e.id === mg03.id)!).h, p(mg03).h);
  const depois = await eventosDesejados([mg, tpa, carvao, calcio], logs.slice(1), prod, 125, AGORA);
  assert(p(depois.find((e) => e.id === mg03.id)!).h !== p(mg03).h);
});
