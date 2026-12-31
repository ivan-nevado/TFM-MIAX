import type { Unit } from "../engine/catalog.ts";

const nf = (d: number) => new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" as never });
const F = [nf(0), nf(1), nf(2), nf(3)];
export const num = (v: number, d = 0) => (Number.isFinite(v) ? F[d].format(v).replace(/^-(?=[0,]+$)/, "").replace("-", "−") : "–");
export const pct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : `${num(v * 100, d)} %`);
export const signed = (s: string, v: number) => (v > 0 ? `+${s}` : s);
export const spct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : signed(pct(v, d), Number((v * 100).toFixed(d))));
export const mult = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "–" : `${num(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)}x`);
export const smult = (v: number) => signed(mult(v), Math.abs(v) < 0.005 ? 0 : v);
/** Amounts come in USD millions. From a thousand up they are shown in billions (Spanish "mil M$"). */
export const usd = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  return a >= 1000 ? `${num(v / 1000, a >= 100_000 ? 0 : 1)} mil M$` : `${num(v, a < 10 ? 1 : 0)} M$`;
};
export const unit = (v: number, u: Unit) =>
  !Number.isFinite(v) ? "Sin dato" : u === "pct" ? pct(v) : u === "x" ? mult(v) : u === "days" ? `${num(v)} días` : u === "usd" ? usd(v) : num(v, 2);

const SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const month = (m: number, long = false) =>
  long ? `${LONG[(m % 100) - 1]} de ${Math.floor(m / 100)}` : `${SHORT[(m % 100) - 1]} ${Math.floor(m / 100)}`;
export const day = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${LONG[m - 1]} de ${y}`;
};

/** A typed or pasted number: 1.234,5 / 1,234.5 / 1234.5 / (300). NaN when it is not one. */
export function parse(text: string): number {
  let t = text.trim().replace(/[\s$€]/g, "").replace("−", "-");
  if (!t || t === "-") return NaN;
  const neg = /^\(.*\)$/.test(t);
  if (neg) t = t.slice(1, -1);
  const c = t.lastIndexOf(","), p = t.lastIndexOf(".");
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (c >= 0) t = t.match(/,/g)!.length > 1 ? t.replace(/,/g, "") : t.replace(",", ".");
  // "1.234" is a thousand and something for a Spanish reader; "0.123" can only be a decimal
  else if (p >= 0 && (t.match(/\./g)!.length > 1 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(t))) t = t.replace(/\./g, "");
  const v = Number(t);
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
}
