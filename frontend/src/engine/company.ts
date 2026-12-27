// One company on the workbench: where its inputs come from, what the user has changed, and the
// valuation that follows. Pure functions; everything runs in the browser.
import { TARGETS, baseValue, inMultiples, predict, shap, type Trees } from "./model.ts";
import { ITEMS, fillBlanks, ratios, scales, type Accounts, type Item } from "./ratios.ts";
import { TWIN, twinsOf } from "./catalog.ts";
import { LEVERS, applyLever, type Lever } from "./levers.ts";

export interface Company {
  source: "base" | "sec" | "propia";
  id?: string; name: string; sector: number; industry: number; financial: boolean;
  month: number; // month of the models, yyyymm
  period: string; // date of the accounts, yyyy-mm-dd or a year typed by the user
  now: Accounts; before: Accounts;
  x: number[]; // the 97 inputs as the model saw them
  scale: { B: number; A: number; S: number; D: number };
  market: number; // market capitalisation, NaN if unknown
  models: Trees[][]; // per multiple: the model that never saw the firm, or the five of the month
}
/** `levers` holds the value each decision takes (a margin, a growth, millions, a share), not its
 * position, so that a saved valuation does not depend on the peers of the day. */
export interface Edits { vars: Record<string, number>; items: Partial<Record<Item, number>>; levers?: Partial<Record<Lever, number>> }
export const NO_EDITS: Edits = { vars: {}, items: {} };
export const countEdits = (e: Edits) => Object.keys(e.vars).length + Object.keys(e.items).length + Object.keys(e.levers ?? {}).length;

/** The accounts of now and of a year before, with the blanks that can be derived filled in. */
export function accountsOf(c: Company, items: Edits["items"] = {}): [Accounts, Accounts | null] {
  const fill = c.source === "base" ? (a: Accounts) => a : fillBlanks;
  return [fill({ ...c.now, ...items }), Object.keys(c.before).length ? fill(c.before) : null];
}

export const toAccounts = (row: (number | null)[]): Accounts => {
  const a: Accounts = {};
  ITEMS.forEach((k, i) => { if (row[i] != null) a[k] = row[i]!; });
  return a;
};

/** Inputs of a company described by its accounts (typed, uploaded or from the SEC). */
export function inputsFrom(features: string[], now: Accounts, before: Accounts, industry: number, financial: boolean, beta: number): number[] {
  const hasBefore = Object.keys(before).length > 0;
  const r = ratios(fillBlanks(now), hasBefore ? fillBlanks(before) : null, financial);
  return features.map((f) => (f === "industry" ? (industry > 0 ? industry : NaN) : f === "CAPMbeta" ? beta : r[f]));
}

/** The model's inputs after the user's changes. Changing an account moves every ratio that uses it;
 * changing a variable moves only that variable (and its exact duplicate). */
export function editedInputs(c: Company, features: string[], e: Edits): { x: number[]; scale: Company["scale"]; moved: string[] } {
  const x = c.x.slice();
  let scale = c.scale;
  const moved: string[] = [];
  if (Object.keys(e.items).length || Object.keys(e.levers ?? {}).length) {
    const [now, prev] = accountsOf(c), [typed] = accountsOf(c, e.items);
    let after = typed;
    for (const l of LEVERS) if (e.levers?.[l] !== undefined) after = applyLever(after, l, e.levers[l]!, typed, prev ?? {});
    const r0 = ratios(now, prev, c.financial), r1 = ratios(after, prev, c.financial);
    features.forEach((f, i) => {
      if (!(f in r1) || Object.is(r0[f], r1[f]) || Math.abs(r0[f] - r1[f]) < 1e-12) return;
      x[i] = r1[f];
      if (!TWIN[f]) moved.push(f);
    });
    const s0 = scales(now), s1 = scales(after);
    scale = { ...c.scale };
    for (const k of ["B", "A", "S", "D"] as const) if (s0[k] !== s1[k] && Number.isFinite(s1[k])) scale[k] = s1[k];
  }
  for (const [f, v] of Object.entries(e.vars)) for (const t of twinsOf(f)) x[features.indexOf(t)] = v;
  return { x, scale, moved };
}

export interface Valuation {
  log: number; multiple: number; base: number; phi: Float64Array; units: Float64Array;
  equity: number; // value of the shares implied by the multiple, USD millions
  spread: [number, number]; // lowest and highest of the month's models
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const bases = new WeakMap<Trees, number>();
const baseOf = (t: Trees) => { let b = bases.get(t); if (b === undefined) bases.set(t, (b = baseValue(t))); return b; };

export function equityOf(multiple: number, target: number, s: Company["scale"]): number {
  return target === 0 ? multiple * s.B : multiple * (target === 1 ? s.A : s.S) - s.D;
}
export function value(models: Trees[], x: number[], target: number, s: Company["scale"]): Valuation {
  const logs = models.map((m) => predict(m, x));
  const log = mean(logs), base = mean(models.map(baseOf));
  const phi = new Float64Array(x.length);
  for (const m of models) shap(m, x, x.length).forEach((v, i) => { phi[i] += v / models.length; });
  const multiple = Math.exp(log);
  return { log, multiple, base: Math.exp(base), phi, units: inMultiples(phi, base), equity: equityOf(multiple, target, s), spread: [Math.exp(Math.min(...logs)), Math.exp(Math.max(...logs))] };
}
export const valueAll = (c: Company, x: number[], s: Company["scale"]) => TARGETS.map((_, j) => value(c.models[j], x, j, s));

/** The multiple along the whole range of one variable, the rest unchanged. */
export function curve(models: Trees[], x: number[], features: string[], id: string, at: number[]): number[] {
  const y = x.slice(), idx = twinsOf(id).map((t) => features.indexOf(t));
  return at.map((v) => {
    for (const i of idx) y[i] = v;
    return Math.exp(mean(models.map((m) => predict(m, y))));
  });
}
/** Only the value of the shares, without the explanation: for searches that try thousands of cases. */
export function quickEquity(c: Company, features: string[], e: Edits, target: number): number {
  const { x, scale } = editedInputs(c, features, e);
  return equityOf(Math.exp(mean(c.models[target].map((m) => predict(m, x)))), target, scale);
}
/** What the market pays, as a multiple. */
export function marketMultiple(c: Company, target: number, s = c.scale): number {
  if (!Number.isFinite(c.market)) return NaN;
  return target === 0 ? c.market / s.B : (c.market + s.D) / (target === 1 ? s.A : s.S);
}
/** Slider range of a variable: its sector's 5th to 95th percentile, stretched to hold the company's value. */
export function rangeOf(ref: (number | null)[], grid: number[], ...values: number[]): [number, number] | null {
  const lo = ref[grid.indexOf(5)], hi = ref[grid.indexOf(95)];
  const v = values.filter(Number.isFinite);
  if (lo == null || hi == null) return v.length ? [Math.min(0, ...v), Math.max(1, ...v) * 1.5] : null;
  let a = Math.min(lo, ...v), b = Math.max(hi, ...v);
  // room beyond an extreme company, so that it can also be moved further out
  if (v.length && b > hi) b += (b - a) * 0.15;
  if (v.length && a < lo) a -= (b - a) * 0.15;
  if (a === b) { a -= Math.abs(a) * 0.5 || 0.5; b += Math.abs(b) * 0.5 || 0.5; }
  return [a, b];
}
/** Percentile of a value given the percentiles of a grid. */
export function percentile(v: number, ref: (number | null)[], grid: number[]): number | null {
  const pts = grid.map((g, i) => [ref[i], g] as const).filter((p): p is [number, number] => p[0] != null);
  if (!pts.length || !Number.isFinite(v)) return null;
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [b, gb] = pts[i], [a, ga] = pts[i - 1];
    if (v <= b) return b === a ? gb : ga + ((v - a) / (b - a)) * (gb - ga);
  }
  return pts[pts.length - 1][1];
}
