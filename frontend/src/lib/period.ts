// The period on screen, in months of return. "tramo": a stretch of the portfolio that started in 1990, with the
// positions it carried. "nueva": a portfolio that starts from cash in the first month.
import type { PMeta, Spec } from "./portfolios.ts";

export interface Period { mode: "tramo" | "nueva"; from: number; to: number }
export const LENGTHS: [number, string][] = [[1, "1 mes"], [3, "3 meses"], [6, "6 meses"], [12, "1 año"], [36, "3 años"], [60, "5 años"]];

export const whole = (pm: PMeta): Period => ({ mode: "tramo", from: pm.held[0], to: pm.held[pm.held.length - 1] });
export const isWhole = (p: Period, pm: PMeta) => p.from === pm.held[0] && p.to === pm.held[pm.held.length - 1];
/** Position of a month in the list, or of the nearest one inside it. */
export const at = (months: number[], m: number) => { const i = months.findIndex((x) => x >= m); return i < 0 ? months.length - 1 : i; };
export const span = (p: Period, pm: PMeta): [number, number] => [at(pm.held, p.from), at(pm.held, p.to)];
const put = (p: Period, pm: PMeta, a: number, b: number): Period => ({ ...p, from: pm.held[a], to: pm.held[b] });

/** `n` months: up to the end on screen or, for a new portfolio, from its start; moved if they do not fit. */
export function lasting(p: Period, pm: PMeta, n: number): Period {
  const [a, b] = span(p, pm), last = pm.held.length - 1, k = Math.min(n, last + 1) - 1;
  const from = p.mode === "nueva" ? Math.min(a, last - k) : Math.max(0, b - k);
  return put(p, pm, from, from + k);
}
/** The same length, `by` months later (or earlier), without leaving the data. */
export function shift(p: Period, pm: PMeta, by: number): Period {
  const [a, b] = span(p, pm), last = pm.held.length - 1, d = Math.max(-a, Math.min(last - b, by));
  return put(p, pm, a + d, b + d);
}
/** A new first or last month. If they cross, the other end follows with the same length. */
export function moveEnd(p: Period, pm: PMeta, which: "from" | "to", m: number): Period {
  const [a, b] = span(p, pm), i = at(pm.held, m), last = pm.held.length - 1;
  if (which === "from") return i <= b ? put(p, pm, i, b) : put(p, pm, i, Math.min(last, i + b - a));
  return i >= a ? put(p, pm, a, i) : put(p, pm, Math.max(0, i - (b - a)), i);
}
export const wholeYear = (p: Period, pm: PMeta, y: number): Period => put(p, pm, at(pm.held, y * 100 + 1), at(pm.held, y * 100 + 12));

/** What the API is asked: a new portfolio changes the simulation; a stretch only what is read of it. */
export function applied(spec: Spec, p: Period, pm: PMeta): { spec: Spec; a?: number; b?: number } {
  if (p.mode === "nueva") return { spec: { ...spec, from: p.from, to: p.to } };
  const all = { ...spec, from: pm.held[0], to: pm.held[pm.held.length - 1] };
  if (isWhole(p, pm)) return { spec: all };
  const [a, b] = span(p, pm);
  return { spec: all, a: pm.formed[a], b: pm.formed[b] };
}
