// node --test test/   (needs data/interim/engine_fixture.json: scripts/app_engine_fixture.py)
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { baseValue, inMultiples, predict, shap } from "../src/engine/model.ts";
import { LEVERS, applyLever, leverRanges, search, valueAt } from "../src/engine/levers.ts";
import { ratios } from "../src/engine/ratios.ts";

const file = new URL("../../data/interim/engine_fixture.json", import.meta.url);
const skip = !existsSync(file);
const fx = skip ? null : JSON.parse(readFileSync(file, "utf8"));
const nan = (a: (number | null)[]) => a.map((v) => v ?? NaN);
const close = (a: number, b: number, tol: number, what: string) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)) || (Number.isNaN(a) && Number.isNaN(b)), `${what}: ${a} vs ${b}`);

test("predictions, SHAP values and units match LightGBM and Python", { skip }, () => {
  for (const m of fx.models) {
    const base = baseValue(m.trees);
    m.X.forEach((row: (number | null)[], i: number) => {
      const x = nan(row), phi = shap(m.trees, x, 97), u = inMultiples(m.shap[i], m.base[i]);
      close(predict(m.trees, x), m.yhat[i], 1e-9, "yhat");
      close(base, m.base[i], 1e-6, "base");
      for (let j = 0; j < 97; j++) { close(phi[j], m.shap[i][j], 1e-6, `shap ${j}`); close(u[j], m.units[i][j], 1e-9, `unit ${j}`); }
      close(base + phi.reduce((a, b) => a + b, 0), m.yhat[i], 1e-6, "additivity");
    });
  }
});

test("the 95 ratios match Python on 300 records, gaps included", { skip }, () => {
  fx.now.forEach((_: unknown, i: number) => {
    const rec = (a: (number | null)[]) => Object.fromEntries(fx.items.map((k: string, j: number) => [k, a[j] ?? NaN]));
    const r = ratios(rec(fx.now[i]), rec(fx.before[i]), fx.fin[i]);
    fx.names.forEach((n: string, j: number) => close(r[n], fx.ratios[i][j] ?? NaN, 1e-7, `row ${i} ${n}`));
  });
});

test("decisions move the accounts exactly as in Python", { skip }, () => {
  const rec = (a: (number | null)[]) => Object.fromEntries(fx.items.map((k: string, j: number) => [k, a[j] ?? NaN]));
  for (const c of fx.levers) {
    const now = rec(fx.now[c.row]), before = rec(fx.before[c.row]), r = leverRanges(now, before, c.stats);
    for (const l of LEVERS) {
      [r[l].current, r[l].low, r[l].high].forEach((v, i) => close(v, c.ranges[l][i] ?? NaN, 1e-9, `row ${c.row} ${l} range ${i}`));
      for (const s of [-0.7, 0.4]) {
        const after = applyLever(now, l, valueAt(r[l], s), now, before) as Record<string, number>;
        fx.items.forEach((k: string, j: number) => close(after[k], c.after[`${l}|${s}`][j] ?? NaN, 1e-9, `row ${c.row} ${l} ${s} ${k}`));
      }
    }
  }
});

test("the search finds the smallest change that reaches the target, or the closest", () => {
  const range = { current: 0, low: -1, high: 1 }, none = { current: 0, low: 0, high: 0 };
  const ranges = { sales: range, margin: range, deleverage: none, working_capital: none };
  const value = (s: { sales?: number; margin?: number }) => 100 + 10 * (s.sales ?? 0) + 40 * (s.margin ?? 0);
  const a = search(ranges, value, 120)!;
  assert.ok(a.closes && value(a.positions) >= 120 - 1e-6);
  const effort = Math.hypot(...Object.values(a.positions) as number[]); // the least possible is 20 / |(10, 40)|
  assert.ok(effort <= 0.5 && effort >= 20 / Math.hypot(10, 40) - 1e-9);
  const b = search(ranges, value, 200)!;
  assert.ok(!b.closes && b.positions.margin === 1 && b.positions.sales === 1 && Math.abs(b.closed - 0.5) < 1e-9);
  assert.ok(Object.values(search(ranges, value, 70)!.positions).every((s) => s! < 0));
});
