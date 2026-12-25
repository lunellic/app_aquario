import assert from "node:assert/strict";
import { drama, gatilhos, saudadeDeReserva, textoDoAviso, separarNotas, ultimoRegistro } from "./cleanerson.ts";
import type { Ctx } from "./context.ts";

const DIA = 86_400_000;
const now = Date.parse("2026-12-19T20:00:00Z");
const iso = (diasAtras: number) => new Date(now - diasAtras * DIA).toISOString();
const vazio = (): Ctx => ({ tank: null, ranges: [], tests: [], testsAll: [], changes: [], products: [], dosings: [], routines: [], logs: [], livestock: [], cases: [], entries: [], equipment: [], events: [] });
const chaves = (c: Ctx, acesso: number | null, assuntos: Record<string, string> = {}) => gatilhos(c, now, acesso, assuntos).map((g) => g.chave);

Deno.test("ausencia: 24 horas sem abrir o app, 2 dias sem registro", () => {
  const c = vazio();
  c.events = [{ tipo: "alimentacao", texto: "Alimentei: Vitalis flocos", ocorrido_em: iso(3) }];
  assert.deepEqual(chaves(c, now - 2.5 * DIA), ["ausencia_app", "ausencia_registro"]);
  assert.deepEqual(chaves(c, now - 0.9 * DIA), ["ausencia_registro"]);
  c.events.push({ tipo: "alimentacao", texto: "Alimentei: TDO", ocorrido_em: iso(0.2) });
  assert.deepEqual(chaves(c, now - 1.1 * DIA), ["ausencia_app"]);
  assert.deepEqual(chaves(c, now - 0.9 * DIA), []);
  for (let i = 0; i < 3; i++) for (const d of [1, 5]) assert.match(saudadeDeReserva([], d, now + i * DIA), d === 1 ? /um dia inteiro/i : /5 dias/);
  assert.equal(ultimoRegistro(c), now - 0.2 * DIA);
});

Deno.test("tendencia: 3 testes seguidos acima do erro do kit", () => {
  const c = vazio();
  c.events = [{ tipo: "alimentacao", ocorrido_em: iso(0) }];
  c.tests = [8.4, 8.0, 7.6].map((v, i) => ({ id: `k${i}`, parametro: "kh", valor: v, medido_em: iso(6 - i * 2) }));
  assert.deepEqual(chaves(c, now), ["tendencia_kh"]);
  // ja falou ha 2 dias: nao repete
  assert.deepEqual(chaves(c, now, { tendencia_kh: iso(2) }), []);
  // variacao pequena (erro de kit) nao conta
  c.tests = [8.4, 8.3, 8.2].map((v, i) => ({ id: `k${i}`, parametro: "kh", valor: v, medido_em: iso(6 - i * 2) }));
  assert.deepEqual(chaves(c, now), []);
});

Deno.test("produto que parou de ser dosado", () => {
  const c = vazio();
  c.events = [{ tipo: "alimentacao", ocorrido_em: iso(0) }];
  c.products = [{ id: "a", nome: "Amino Coral", ativo: true }];
  c.dosings = [20, 18, 16, 14, 12].map((d) => ({ product_id: "a", dosado_em: iso(d) }));
  assert.deepEqual(chaves(c, now), ["produto_parado"]);
});

Deno.test("separa o bloco de notas", () => {
  const r = separarNotas('Boa! Anotei aqui.\n```notas\n["prefere TPA antes de dosar"]\n```');
  assert.equal(r.texto, "Boa! Anotei aqui.");
  assert.deepEqual(r.notas, ["prefere TPA antes de dosar"]);
  assert.deepEqual(separarNotas("sem bloco").notas, []);
});

Deno.test("aviso no iPhone: usa o recado que espera, sem cortar no meio da frase", () => {
  assert.match(textoDoAviso(null, 3), /3 dias/);
  assert.equal(textoDoAviso("Lucas! **Sumiu**, hein?", 3), "Lucas! Sumiu, hein?");
  const longo = textoDoAviso("Lucas, senti sua falta por aqui esses dias, de verdade mesmo. O fosfato continua alto e eu queria falar disso com você. " + "palavra ".repeat(30), 4);
  assert.ok(longo.length <= 171 && longo.endsWith("com você."));
});

Deno.test("drama sobe com o sumico e a frase muda de um dia para o outro", () => {
  const humores = [1, 2, 3, 4, 6, 10, 30].map((d) => drama(d).humor);
  assert.deepEqual(humores, ["com saudade", "carente", "magoado", "magoado", "em cena de novela", "inconsolável", "lenda do recife"]);
  for (const d of [1, 2, 4, 6, 10, 30]) {
    const f = [0, 1, 2].map((i) => saudadeDeReserva([], d, now + i * DIA));
    assert.equal(new Set(f).size, 3);
    for (const x of f) { assert.match(x, d === 1 ? /um dia inteiro/i : new RegExp(`${d} dias`)); assert.ok(!x.includes("{t}")); }
  }
  const fato = (d: number) => gatilhos(vazio(), now, now - d * DIA, {})[0].fato;
  assert.notEqual(fato(1), fato(10));
});
