// node --test test/   (needs data/interim/engine_fixture.json: scripts/app_engine_fixture.py)
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { baseValue, inMultiples, predict, shap } from "../src/engine/model.ts";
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
