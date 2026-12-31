import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, VARIANTS, headline, inFamily, isReference, roleOf, specOf, type FamilyId } from "../src/lib/families.ts";
import { COLS, PRESET } from "../src/lib/columns.ts";
import { applied, lasting, moveEnd, shift, whole, wholeYear, type Period } from "../src/lib/period.ts";
import { COMPARABLE, CONTEXT, REF, REASONS, agreement, base, betaText, reason, type PMeta } from "../src/lib/portfolios.ts";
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
  assert.deepEqual([agreement(null), agreement(0.2), agreement(0.5), agreement(0.9)], [null, "alto", "medio", "bajo"]);
});

test("what comes first is chosen by its role in the study, never by its result", () => {
  const codes = (id: FamilyId) => headline(id).map((v) => v.code).sort();
  const pairs = (...x: string[]) => x.flatMap((c) => [`${c}|ew|ls`, `${c}|vw|ls`]).sort();
  assert.deepEqual(codes("A"), pairs("gbm|m2b|A", "gbm|v2a|A", "gbm|v2s|A"));
  assert.deepEqual(codes("B"), pairs("tv|all|A", "tv|m2b|A", "tv|v2a|A", "tv|v2s|A"));
  assert.deepEqual(codes("C"), pairs("four|all|A"));
  assert.deepEqual(codes("D"), pairs("four|all|A"));
  assert.deepEqual(codes("E"), pairs("four|all|C", "four|all|D"));
  assert.deepEqual(codes("F"), pairs("four|all|DK")); // a test fixed in writing, not a reference
  assert.ok(headline("F").every((v) => !isReference(v)));
  assert.deepEqual(codes("G"), []);
  assert.equal(VARIANTS.filter(isReference).length, 20);
  const before = VARIANTS.map(roleOf);
  const turned = VARIANTS.map((v) => roleOf({ ...v, study: { ...v.study, net: -v.study.net, t: -v.study.t, cagr: -v.study.cagr } }));
  assert.deepEqual(turned, before);
});

test("every portfolio has its measures and the benchmark that its rules ask for", () => {
  for (const v of VARIANTS) {
    const s = v.study, want = v.legs === "long" ? "universe" : v.policy === "DK" ? "D" : v.who === "tv" ? "hml" : "tv";
    assert.equal(s.benchmark, want, v.code);
    assert.ok(s.refs[s.benchmark] && s.refs.market && s.refs.bills, v.code);
    assert.ok(COLS.every((c) => Number.isFinite(c.f(v)) && c.s(c.f(v)) !== "–"), v.code);
    assert.ok(s.costs > 0 && s.drawdown < 0 && s.lo < s.net && s.net < s.hi, v.code);
    assert.equal(s.p < 0.05, Math.abs(s.t) >= 1.96, v.code);
  }
  const d = VARIANTS.find((v) => v.code === "four|all|D|vw|ls")!.study, k = VARIANTS.find((v) => v.code === "four|all|DK|vw|ls")!.study;
  assert.equal(k.refs.D![0], d.cagr);
  assert.ok(PRESET.every((p) => p.ids.every((id) => COLS.some((c) => c.id === id))));
  assert.equal(new Set(COLS.map((c) => c.id)).size, COLS.length);
});

test("a beta is told with its uncertainty and never as neutrality", () => {
  assert.match(betaText(-0.04, -0.7), /no se distingue de cero/);
  assert.match(betaText(-0.3, -4), /en contra del mercado/);
  assert.match(betaText(0.9, 20), /con el mercado$/);
  assert.equal(betaText(undefined, undefined), "");
});
