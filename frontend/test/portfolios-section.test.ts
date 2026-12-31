import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, VARIANTS, inFamily, specOf } from "../src/lib/families.ts";
import { applied, lasting, moveEnd, shift, whole, wholeYear, type Period } from "../src/lib/period.ts";
import { COMPARABLE, CONTEXT, REF, REASONS, base, confidence, reason, type PMeta } from "../src/lib/portfolios.ts";
import { EXPLORATORY } from "../src/views/exploratoryData.ts";
import { PORTFOLIOS } from "../src/views/portfolioData.ts";

const months = (a: number, n: number) => Array.from({ length: n }, (_, i) => (a + Math.floor(i / 12)) * 100 + (i % 12) + 1);
const all = months(1990, 360), pm = { four: ["paper", "l1", "rf", "cat"], six: ["paper", "l1", "rf", "cat", "tuned", "lasso"], held: all.slice(1), formed: all.slice(0, -1), costBp: 25 } as unknown as PMeta;

test("the catalogue has the 124 portfolios of the study, each in its family", () => {
  assert.equal(VARIANTS.length, 124);
  assert.equal(Object.keys(PORTFOLIOS.official).length, 124);
  assert.deepEqual(FAMILIES.map((f) => f.id), ["A", "B", "C", "D", "E", "F", "G"]);
  const n = Object.fromEntries(FAMILIES.map((f) => [f.id, inFamily(f.id).length]));
  assert.deepEqual(n, { A: 6, B: 44, C: 8, D: 26, E: 44, F: 4, G: 0 });
  assert.equal(VARIANTS.filter((v) => v.home).length, 124); // C shares its eight with D
});

test("every portfolio of the catalogue is asked with exactly the rules of the study", () => {
  const seen = new Set<string>();
  for (const v of VARIANTS) {
    const s = specOf(v, pm), who = s.signal.kind === "tv" ? "tv" : s.signal.models.length === 6 ? "six" : s.signal.models.length === 4 ? "four" : "gbm";
    assert.equal(`${who}|${s.signal.multiples.length === 3 ? "all" : s.signal.multiples[0]}|${s.policy}|${s.weighting}|${s.legs}`, v.code);
    assert.deepEqual({ ...s, signal: 0, policy: 0, weighting: 0, legs: 0 }, { ...base(pm), signal: 0, policy: 0, weighting: 0, legs: 0 });
    seen.add(JSON.stringify(s));
  }
  assert.equal(seen.size, 124);
});

test("the earlier variants are listed by family and only as results", () => {
  assert.equal(EXPLORATORY.length, 660);
  assert.deepEqual([...new Set(EXPLORATORY.map((r) => r[0]))].sort(), ["A", "B", "C", "D", "E"]);
});

test("the period: lengths, moves and ends", () => {
  const p = whole(pm), year = lasting(p, pm, 12);
  assert.deepEqual([year.from, year.to], [201901, 201912]);
  assert.deepEqual([shift(year, pm, -12).from, shift(year, pm, -12).to], [201801, 201812]);
  assert.deepEqual(shift(year, pm, 12), year); // nothing after 2019
  const fresh: Period = { mode: "nueva", from: 200501, to: 201912 };
  assert.deepEqual(lasting(fresh, pm, 1), { mode: "nueva", from: 200501, to: 200501 });
  assert.deepEqual(lasting({ ...fresh, from: 201906 }, pm, 36), { mode: "nueva", from: 201701, to: 201912 });
  assert.deepEqual(moveEnd(year, pm, "to", 199006), { ...year, from: 199002, to: 199006 });
  assert.deepEqual([wholeYear(p, pm, 1990).from, wholeYear(p, pm, 1990).to], [199002, 199012]);
});

test("a stretch reads the running portfolio; a new one changes the simulation", () => {
  const s = base(pm), cut = applied(s, { mode: "tramo", from: 200501, to: 200503 }, pm), fresh = applied(s, { mode: "nueva", from: 200501, to: 200503 }, pm);
  assert.deepEqual([cut.spec.from, cut.spec.to, cut.a, cut.b], [199002, 201912, 200412, 200502]); // formed the month before
  assert.deepEqual([fresh.spec.from, fresh.spec.to, fresh.a], [200501, 200503, undefined]);
  assert.deepEqual(applied(s, whole(pm), pm), { spec: s });
});

test("benchmarks and reasons have a name; nobody calls the market the stock exchange", () => {
  assert.deepEqual([...COMPARABLE.ls, ...CONTEXT.ls].sort(), Object.keys(REF).sort());
  assert.deepEqual([...COMPARABLE.long, ...CONTEXT.long].sort(), Object.keys(REF).filter((r) => r !== "hml").sort()); // a long-short factor is no yardstick for long-only
  assert.match(REF.market.name, /Fama-French/);
  for (const code of ["sigue_quintil", "sigue_ranking", "sigue_banda", "sigue_valoracion", "plazo", "renovada", "espera", "congelada"]) assert.ok(!reason(code, "long", "sin cambios").startsWith("Sin operación"), code);
  assert.ok(REASONS.objetivo);
  assert.deepEqual([confidence(null), confidence(0.2), confidence(0.5), confidence(0.9)], [null, "alta", "media", "baja"]);
});
