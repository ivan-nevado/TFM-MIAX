import assert from "node:assert/strict";
import test from "node:test";
import { DRIFTING, POLICY, POLICY_ORDER, PRESETS, REASONS, base, departures, pack, reason, revive, unpack, type PMeta } from "../src/lib/portfolios.ts";
import { PORTFOLIOS } from "../src/views/portfolioData.ts";

const pm = { four: ["paper", "l1", "rf", "cat"], six: ["paper", "l1", "rf", "cat", "tuned", "lasso"], held: [199002, 199003, 201912], costBp: 25 } as unknown as PMeta;

test("a portfolio survives the trip through the address", () => {
  const s = { ...base(pm), policy: "D" as const, cap: 0.02 };
  const place = { spec: s, capital: 1000, name: "Añadir ñ €" };
  assert.deepEqual(unpack(pack(place)), place);
  assert.equal(unpack("not a portfolio"), null);
  assert.deepEqual(revive({ policy: "C" }, pm), { ...base(pm), policy: "C" });
});

test("what departs from the study is said in words", () => {
  assert.deepEqual(departures({ ...base(pm), cost: 10, sectors: [1, 2] }, pm), ["coste del 0,10 %", "2 sectores"]);
});

test("every rule and every reason of the engine has a text", () => {
  for (const p of [...POLICY_ORDER, ...DRIFTING]) assert.ok(POLICY[p].what);
  for (const code of ["quintil", "ranking", "banda", "valoracion", "revision", "vencimiento", "tamano", "confianza", "sin_valoracion", "sin_datos", "objetivo", "tramo", "exposicion", "tope"]) {
    assert.ok(REASONS[code], code);
    for (const side of ["long", "short"] as const) assert.ok(!reason(code, side, "salida").startsWith("Sin operación"), code);
  }
});

test("the presets are portfolios of the study", () => {
  for (const p of PRESETS) {
    const s = { ...base(pm), ...p.set(base(pm), pm) }, m = s.signal.multiples;
    const who = s.signal.kind === "tv" ? "tv" : s.signal.models.length === 4 ? "four" : "gbm";
    const code = `${who}|${m.length === 3 ? "all" : m[0]}|${s.policy}|${s.weighting}|${s.legs}`;
    if (p.id !== "multi") assert.ok(PORTFOLIOS.official[code], code);
  }
});
