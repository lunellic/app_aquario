import assert from "node:assert/strict";
import { localToMs } from "../../supabase/functions/_shared/rules.ts";
import { eventoDaSaude, WIDGET } from "./saude.ts";

const AGORA = localToMs("2026-12-15", "10:00");
const faixa = (parametro: string, a: number, b: number, c: number, d: number) => ({ parametro, ideal_min: a, ideal_max: b, alerta_min: c, alerta_max: d });
const faixas = [faixa("kh", 7.5, 9, 7, 11), faixa("ca", 400, 450, 380, 480), faixa("mg", 1250, 1400, 1150, 1500),
  faixa("salinidade", 1.024, 1.026, 1.022, 1.028), faixa("no3", 2, 10, 0.5, 25), faixa("po4", 0.02, 0.1, 0.01, 0.2)];
const t = (parametro: string, valor: number, dia: string, extra = {}) => ({ parametro, valor, medido_em: new Date(localToMs(dia, "09:00")).toISOString(), ...extra });

Deno.test("evento da saude para o widget", async () => {
  const testes = [
    t("kh", 8.7, "2026-12-14"), t("kh", 9.2, "2026-12-10"), t("kh", 6, "2026-12-14", { baixa_confianca: true }),
    t("ca", 365, "2026-12-14"), t("mg", 1300, "2026-12-14"), t("salinidade", 1.025, "2026-12-14"),
    t("no3", 8.75, "2026-12-14"), t("po4", 0.03, "2026-12-14"),
  ];
  const tpas = [{ feita_em: new Date(localToMs("2026-12-11", "18:00")).toISOString() }];
  const ev = (await eventoDaSaude(testes, faixas, tpas, [], [], [], AGORA))!;
  const c = ev.corpo;
  // calcio 365: abaixo do alerta (380), critico: -15
  assert.equal(c.summary, "Saúde do aquário: 85");
  assert.deepEqual(c.start, { date: "2026-12-15" });
  assert.equal(c.extendedProperties.private.tipo, "saude");
  const json = JSON.parse(c.description.split("\n").find((l: string) => l.startsWith(WIDGET)).slice(WIDGET.length));
  assert.equal(json.nota, 85);
  assert.equal(json.critico, true);
  // a leitura pouco confiavel de KH 6 nao entra: a ultima boa e 8,7
  assert.deepEqual(json.p.kh.s.map((x: number[]) => x[1]), [8.7, 9.2]);
  assert.deepEqual(json.p.ca.f, [400, 450, 380, 480]);
  assert.match(c.description, /Cálcio: 365 ppm \(crítico\), 14\/12/);
  assert.match(c.description, /NO3: 8,75 ppm \(na faixa\)/);
  assert.match(c.description, /Magnésio: 1300 ppm \(na faixa\)/);
  assert.match(c.description, /KH: 8,7 dKH/);
  // o mesmo dia da o mesmo evento: a sincronizacao nao reescreve a toa
  const de_novo = (await eventoDaSaude(testes, faixas, tpas, [], [], [], AGORA + 60_000))!;
  assert.equal(de_novo.id, ev.id);
  assert.equal(de_novo.corpo.extendedProperties.private.h, c.extendedProperties.private.h);
});

Deno.test("sem medicao: sem nota, e sem evento quando nao ha nada", async () => {
  assert.equal(await eventoDaSaude([], faixas, [], [], [], [], AGORA), null);
  const ev = (await eventoDaSaude([t("kh", 8, "2026-12-14")], faixas, [], [], [], [], AGORA))!;
  assert.equal(ev.corpo.summary, "Saúde do aquário: sem nota");
});
