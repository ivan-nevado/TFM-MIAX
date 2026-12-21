// Business decisions that move several accounts at once, coherently. Port of
// relval/explain/levers.py and counterfactual.py (docs/experiments/explainability.md, section 2);
// checked against Python in test/. A lever's position s goes from -1 to 1: the share of its
// plausible range, taken from the firm's industry in the month.
import type { Accounts, Item } from "./ratios.ts";

export const LEVERS = ["sales", "margin", "deleverage", "working_capital"] as const; // applied in this order
export type Lever = (typeof LEVERS)[number];
export type Positions = Partial<Record<Lever, number>>;
export interface LeverRange { current: number; low: number; high: number }

/** Quantiles of the reference group (industry of the month, or the whole month when it is small). */
export interface PeerStats {
  margin: [number, number]; growth: [number, number]; // P10, P90
  cash: number; debt: number; // P25 of cash / assets, P90 of debt / assets
  receivables: [number, number]; inventory: [number, number]; // P25, P75 over sales
  n: number; industry: boolean;
}

const nz = (x: number | undefined) => (x === undefined || Number.isNaN(x) ? 0 : x);
const f = (x: number | undefined) => x ?? NaN;
const ok = Number.isFinite;

export const valueAt = (r: LeverRange, s: number) => (s >= 0 ? r.current + (r.high - r.current) * s : r.current + (r.current - r.low) * s);
export const positionOf = (r: LeverRange, v: number) => (v >= r.current ? (r.high > r.current ? (v - r.current) / (r.high - r.current) : 0) : r.current > r.low ? (v - r.current) / (r.current - r.low) : 0);

function taxRate(a: Accounts): number {
  const pi = f(a.pi), txt = f(a.txt);
  return pi > 0 && ok(txt) && txt / pi >= 0 && txt / pi <= 0.5 ? txt / pi : 0.25;
}
function interestRate(a: Accounts): number {
  const debt = nz(a.dltt) + nz(a.dlc), x = f(a.xint);
  return debt > 0 && ok(x) && x / debt >= 0 && x / debt <= 0.2 ? x / debt : 0.05;
}

export function leverRanges(a: Accounts, before: Accounts, p: PeerStats): Record<Lever, LeverRange> {
  const sale = f(a.sale), ebit = f(a.ebit), at = f(a.at), lSale = f(before.sale);
  const m0 = sale > 0 && ok(ebit) ? ebit / sale : NaN;
  const margin = { current: m0, low: ok(p.margin[0]) ? Math.max(Math.min(m0, p.margin[0]), m0 - 0.1) : m0 - 0.1, high: ok(p.margin[1]) ? Math.min(Math.max(m0, p.margin[1]), m0 + 0.1) : m0 + 0.1 };
  const g0 = lSale > 0 && sale > 0 ? sale / lSale - 1 : NaN;
  let sales: LeverRange = { current: 0, low: -0.25, high: 0.25 };
  if (ok(g0)) {
    const lo = (sale * 0.75) / lSale - 1, hi = (sale * 1.25) / lSale - 1;
    sales = { current: g0, low: ok(p.growth[0]) ? Math.max(Math.min(g0, p.growth[0]), lo) : lo, high: ok(p.growth[1]) ? Math.min(Math.max(g0, p.growth[1]), hi) : hi };
  }
  const debt = nz(a.dltt) + nz(a.dlc), minCash = (ok(p.cash) ? p.cash : 0) * at;
  const repay = Math.max(0, Math.min(debt, nz(a.che) - minCash));
  const borrow = ok(p.debt) && p.debt < 1 ? Math.max(0, p.debt * at - debt) / (1 - p.debt) : 0;
  const wc = nz(a.rect) + nz(a.invt);
  let cut = 0, grow = 0;
  if (sale > 0 && wc > 0) {
    const lean = (nz(p.receivables[0]) + nz(p.inventory[0])) * sale, heavy = (nz(p.receivables[1]) + nz(p.inventory[1])) * sale;
    cut = Math.min(0.5, Math.max(0, 1 - lean / wc));
    grow = Math.min(0.5, Math.max(0, heavy / wc - 1));
  }
  return { margin, sales, deleverage: { current: 0, low: ok(borrow) ? -borrow : 0, high: ok(repay) ? repay : 0 }, working_capital: { current: 0, low: -grow, high: cut } };
}
export const usable = (r: LeverRange) => ok(r.current) && (r.high > r.current || r.low < r.current);

/** The accounts after one decision. `value` in the lever's own units; `base` = the unedited accounts. */
export function applyLever(rec: Accounts, lever: Lever, value: number, base: Accounts, before: Accounts): Accounts {
  const r: Accounts = { ...rec };
  const add = (k: Item, d: number) => { if (r[k] !== undefined && !Number.isNaN(r[k])) r[k] = r[k]! + d; };
  const tau = taxRate(base);
  const profit = (d: number) => { add("pi", d); add("txt", tau * d); add("ib", (1 - tau) * d); add("ibadj", (1 - tau) * d); add("ocf", (1 - tau) * d); };
  if (lever === "margin") {
    const d = value * f(r.sale) - f(r.ebit), cogs = nz(base.cogs), xsga = nz(base.xsga), share = cogs + xsga > 0 ? cogs / (cogs + xsga) : 1;
    add("cogs", -share * d); add("xsga", -(1 - share) * d); add("ebit", d); add("oibdp", d); profit(d);
  } else if (lever === "sales") {
    const l = f(before.sale), s0 = f(base.sale);
    const k = (l > 0 && s0 > 0 ? (1 + value) * l : s0 * (1 + value)) / f(r.sale) - 1, d = k * f(r.ebit);
    for (const c of ["sale", "cogs", "xsga", "xrd"] as Item[]) if (r[c] !== undefined) r[c] = r[c]! * (1 + k);
    add("ebit", d); add("oibdp", d); profit(d);
  } else if (lever === "deleverage") {
    const lt = nz(base.dltt), st = nz(base.dlc), w = lt + st > 0 ? lt / (lt + st) : 1;
    const dLt = value > 0 ? -value * w : -value, dSt = value > 0 ? -value * (1 - w) : 0, dInt = interestRate(base) * (dLt + dSt);
    r.dltt = nz(r.dltt) + dLt; r.dlc = nz(r.dlc) + dSt;
    for (const c of ["che", "act", "at", "lt"] as Item[]) add(c, -value);
    add("lct", dSt); add("xint", dInt); profit(-dInt);
  } else {
    const freed = value * (nz(base.rect) + nz(base.invt));
    if (r.rect !== undefined) r.rect *= 1 - value;
    if (r.invt !== undefined) r.invt *= 1 - value;
    add("che", freed); add("ocf", freed);
  }
  return r;
}
export function applyLevers(a: Accounts, before: Accounts, ranges: Record<Lever, LeverRange>, s: Positions): Accounts {
  let r = a;
  for (const l of LEVERS) if (s[l]) r = applyLever(r, l, valueAt(ranges[l], s[l]!), a, before);
  return r;
}

export interface Answer { closes: boolean; positions: Positions; equity: number; closed: number }
/** The least change of the accounts that takes the model's value to `target`; if none does, the
 * closest. Levers move only the way that helps. `value` gives the equity for some positions. */
export function search(ranges: Record<Lever, LeverRange>, value: (s: Positions) => number, target: number): Answer | null {
  const v0 = value({}), dir = v0 < target ? 1 : -1, gap0 = Math.abs(v0 - target);
  const active = LEVERS.filter((l) => usable(ranges[l]) && (dir > 0 ? ranges[l].high : ranges[l].low) !== ranges[l].current);
  if (!active.length || !ok(v0) || gap0 === 0) return null;
  const side = Math.sign(v0 - target);
  let best: { closes: boolean; key: number; s: Positions; v: number } | null = null;
  const offer = (s: Positions, v: number) => {
    const closes = Math.sign(v - target) !== side, key = closes ? Math.hypot(...Object.values(s)) : Math.abs(v - target);
    if (!best || (closes && !best.closes) || (closes === best.closes && key < best.key)) best = { closes, key, s, v };
  };
  // one lever: walk out until it crosses, then bisect on the model
  for (const l of active) {
    let prev = 0;
    for (let i = 1; i <= 20; i++) {
      const s = (dir * i) / 20, v = value({ [l]: s });
      if (Math.sign(v - target) !== side) {
        let a = prev, b = s;
        for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (Math.sign(value({ [l]: m }) - target) === side) a = m; else b = m; }
        offer({ [l]: b }, value({ [l]: b }));
        break;
      }
      offer({ [l]: s }, v);
      prev = s;
    }
  }
  const grid = (ls: Lever[], n: number, i = 0, s: Positions = {}) => {
    if (i === ls.length) { if (Object.values(s).some((x) => x !== 0)) offer(s, value(s)); return; }
    for (let k = 0; k < n; k++) grid(ls, n, i + 1, { ...s, [ls[i]]: (dir * k) / (n - 1) });
  };
  active.forEach((a, i) => active.slice(i + 1).forEach((b) => grid([a, b], 21)));
  if (active.length > 2) grid([...active], 7);
  const b = best! as { closes: boolean; s: Positions; v: number };
  return { closes: b.closes, positions: Object.fromEntries(Object.entries(b.s).filter(([, x]) => x !== 0)), equity: b.v, closed: b.closes ? 1 : Math.max(0, 1 - Math.abs(b.v - target) / gap0) };
}
