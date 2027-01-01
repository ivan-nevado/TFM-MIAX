import assert from "node:assert/strict";
import test from "node:test";
import { timeMarks } from "../src/lib/axis.ts";
import { FAMILIES, VARIANTS, specOf } from "../src/lib/families.ts";
import { distinct, familyName, fullName, rulesOf, saveName } from "../src/lib/naming.ts";
import { EFFECT, PRESETS, base, orderOf, type Kind, type Leg, type PMeta, type Policy } from "../src/lib/portfolios.ts";

const list = (from: number, n: number) => Array.from({ length: n }, (_, i) => { const k = Math.floor(from / 100) * 12 + (from % 100) - 1 + i; return Math.floor(k / 12) * 100 + (k % 12) + 1; });
const pm = { four: ["paper", "l1", "rf", "cat"], six: ["paper", "l1", "rf", "cat", "tuned", "lasso"], held: list(199002, 359), costBp: 25 } as unknown as PMeta;
const on = (months: number[], w: number) => timeMarks(months, (i) => (months.length < 2 ? w / 2 : (i / (months.length - 1)) * w), 0, w);

test("a portfolio has the same name in the catalogue and in the simulator", () => {
  for (const v of VARIANTS) {
    assert.equal(familyName(rulesOf(v)), FAMILIES.find((f) => f.id === v.home)!.name, v.code);
    assert.equal(fullName(rulesOf(v)), fullName(specOf(v, pm)), v.code);
    assert.ok(saveName(rulesOf(v)).length <= 80, v.code); // the box where it is saved takes no more
  }
  assert.equal(new Set(VARIANTS.map((v) => fullName(rulesOf(v)))).size, VARIANTS.length);
  for (const p of PRESETS) assert.equal(familyName({ ...base(pm), ...p.set(base(pm), pm) }), p.name, p.id);
});

test("names on a chart are never repeated and say only what differs", () => {
  const s = (p: object) => ({ ...base(pm), ...p });
  assert.deepEqual(distinct([s({}), s({ policy: "C" as Policy }), s({ policy: "D" as Policy })]), ["ML Ensemble Value", "Low Turnover · Banda 20/40", "Low Turnover · Por valoración"]);
  assert.deepEqual(distinct([s({}), s({ weighting: "vw" })]), ["ML Ensemble Value · EW", "ML Ensemble Value · VW"]);
  assert.deepEqual(distinct([s({}), s({ cost: 0 })]), ["ML Ensemble Value", "ML Ensemble Value (2)"]);
  for (let i = 0; i < VARIANTS.length; i += 6) { const n = distinct(VARIANTS.slice(i, i + 6).map(rulesOf)); assert.equal(new Set(n).size, n.length); }
});

test("long periods are marked every five years, short ones by year or month", () => {
  const t = (m: number[], w: number) => on(m, w).map((x) => x.t);
  const five = ["1990", "1995", "2000", "2005", "2010", "2015"];
  assert.deepEqual(t(pm.held, 1300), five);
  assert.deepEqual(t(pm.held, 300), five);
  assert.deepEqual(t(list(201501, 60), 900), ["2015", "2016", "2017", "2018", "2019"]);
  assert.deepEqual(t(list(201901, 12), 320), ["ene 2019", "abr 2019", "jul 2019", "oct 2019"]);
  assert.deepEqual(t(list(201901, 12), 1200), ["ene 2019", "mar 2019", "may 2019", "jul 2019", "sep 2019", "nov 2019"]);
  assert.equal(t(list(201901, 6), 900).length, 6);
  assert.deepEqual(t([200803], 600), ["mar 2008"]);
  assert.deepEqual(t(Array.from({ length: 30 }, (_, i) => (1990 + i) * 100 + 1), 1300), five); // one bar a year
});

test("labels never touch, never leave the chart and never mix years with months", () => {
  for (const w of [150, 220, 300, 390, 700, 1300]) for (let n = 1; n <= 360; n++) for (const from of [199002, 200407, 200812]) {
    const m = list(from, n), v = on(m, w), long = v[0]?.t.includes(" "), wide = long ? 52 : 29;
    assert.ok(v.length, `${w} ${n}`);
    for (const [k, x] of v.entries()) {
      assert.equal(x.t.includes(" "), long);
      assert.ok(/^(\d{4}|[a-z]{3} \d{4})$/.test(x.t));
      assert.ok(x.x >= wide / 2 - 0.01 && x.x <= w - wide / 2 + 0.01);
      if (k) assert.ok(x.x - v[k - 1].x >= wide + 5, `${w} ${n} ${from}`);
    }
  }
});

test("every order says what it does to a Long or a Short position", () => {
  const all = (side: Leg) => (["entrada", "aumento", "reducción", "salida", "sin cambios"] as Kind[]).map((k) => [orderOf(side, k), EFFECT[k]].join(": "));
  assert.deepEqual(all("long"), ["Compra: Apertura", "Compra: Aumento", "Venta: Reducción", "Venta: Cierre", ": –"]);
  assert.deepEqual(all("short"), ["Venta en corto: Apertura", "Venta en corto: Aumento", "Recompra de cortos: Reducción", "Recompra de cortos: Cierre", ": –"]);
});
