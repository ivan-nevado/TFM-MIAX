// Small arithmetic of a return series for drawing. The measures shown as results come from the server.
export const PALETTE = ["#5433ff", "#0e9fd0", "#c77700", "#d64fb6", "#149a6b", "#e0533d"];
export const TONE = { portfolio: "var(--violet)", tv: "#c77700", long: "#5433ff", short: "#d64fb6" };

export const plus = (a: number[], b: number[]) => a.map((v, i) => v + b[i]);
/** Capital month by month, starting from `capital` the month before the first return. */
export const grow = (r: number[], capital = 1) => { let w = capital; return r.map((v) => (w *= 1 + v)); };
/** The same with the starting point: one value more than returns. */
export const wealth = (r: number[], capital = 1) => [capital, ...grow(r, capital)];
export const falling = (r: number[]) => { let w = 1, top = 1; return r.map((v) => { w *= 1 + v; top = Math.max(top, w); return w / top - 1; }); };
/** Trailing mean, null until the window is full. */
export const trailing = (v: number[], n: number): (number | null)[] => { let s = 0; return v.map((x, i) => { s += x - (i >= n ? v[i - n] : 0); return i >= n - 1 ? s / n : null; }); };
/** How many months fall in every step of `width`; the ends collect the rest. */
export function spread(v: number[], width: number, from: number, to: number) {
  const n = Math.round((to - from) / width), out = Array.from({ length: n }, (_, i) => ({ lo: from + i * width, hi: from + (i + 1) * width, n: 0 }));
  for (const x of v) out[Math.max(0, Math.min(n - 1, Math.floor((x - from) / width)))].n++;
  return out;
}
