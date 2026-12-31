// Why a multiple changes between two months: the split of analysis A (`pilots.decompose`) for any period.
// g(t, a, b) = mean log multiple of the firms of month b, valued by the model of month a.
import { month } from "./format.ts";

export interface Cross { months: number[]; firms: number[]; observed: number[][]; g: (t: number, a: number, b: number) => number }
export interface Effect { log: number; turns: number; points: number; ways: [number, number] }
export interface Split {
  start: number; end: number; log: number; turns: number; points: number; // points: over the initial multiple
  firms: Effect; valuation: Effect; share: number | null; // share of the valuation effect, only if both push the same way
  cells: { before: number; onlyFirms: number; onlyModel: number; after: number };
}

/** The four numbers in logs -> the two effects. In logs they add up; the logarithmic mean of both ends turns them into
 *  turns of the multiple (x) keeping their signs and shares, and they still add up exactly. */
export function splitOf(before: number, onlyFirms: number, onlyModel: number, after: number): Split {
  const start = Math.exp(before), end = Math.exp(after), log = after - before;
  const k = Math.abs(log) < 1e-9 ? start : (end - start) / log;
  const effect = (one: number, two: number): Effect => { const v = (one + two) / 2; return { log: v, turns: v * k, points: (v * k) / start, ways: [one, two] }; };
  const firms = effect(onlyFirms - before, after - onlyModel), valuation = effect(onlyModel - before, after - onlyFirms);
  return {
    start, end, log, turns: end - start, points: end / start - 1, firms, valuation,
    share: firms.log * valuation.log > 0 ? valuation.log / log : null,
    cells: { before: start, onlyFirms: Math.exp(onlyFirms), onlyModel: Math.exp(onlyModel), after: end },
  };
}
export const split = (c: Cross, t: number, s: number, e: number): Split => splitOf(c.g(t, s, s), c.g(t, s, e), c.g(t, e, s), c.g(t, e, e));

/** The same period starting up to `by` months earlier or later: how much each effect depends on the first month. */
export function nearby(c: Cross, t: number, s: number, e: number, by = 6): { from: number; to: number; valuation: [number, number]; firms: [number, number]; leads: boolean } | null {
  if (e - s < 24) return null;
  const a = Math.max(0, s - by), b = s + by, all = Array.from({ length: b - a + 1 }, (_, i) => split(c, t, a + i, e));
  const range = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)], first = (x: Split) => Math.abs(x.valuation.log) >= Math.abs(x.firms.log);
  return { from: c.months[a], to: c.months[b], valuation: range(all.map((x) => x.valuation.points)), firms: range(all.map((x) => x.firms.points)), leads: all.every((x) => first(x) === first(all[0])) };
}

/** An example without data, with round numbers: the same formula gives 0.45x and 0.55x. */
export const EXAMPLE = splitOf(Math.log(2), Math.log(2.4), Math.log(2.5), Math.log(3));

/** 3 multiples × month of the model × month of the firms, log × 10,000 in 16 bits (little endian). */
export function readCross(buffer: ArrayBuffer, about: { months: readonly number[]; firms: readonly number[]; observed: readonly (readonly number[])[] }): Cross {
  const n = about.months.length, v = new DataView(buffer);
  if (buffer.byteLength !== 3 * n * n * 2) throw new Error("cross-month table of another size");
  return { months: [...about.months], firms: [...about.firms], observed: about.observed.map((o) => [...o]), g: (t, a, b) => v.getInt16(((t * n + a) * n + b) * 2, true) / 10_000 };
}

export const FLAT = 0.05, TINY = 0.02; // in logs: changes read as "hardly any"
export const FEW = 700; // firms
export interface Reading { title: string; text: string; warnings: string[] }

/** The conclusion for what is on screen, and only for that. */
export function reading(x: Split, name: string, from: number, to: number, firms: [number, number], apart: number, leads: boolean, show: { x: (v: number) => string; dx: (v: number) => string; dp: (v: number) => string; p: (v: number) => string }): Reading {
  const { firms: f, valuation: v } = x, up = x.log > 0, sube = up ? "sube" : "baja";
  const lead = Math.abs(v.log) >= Math.abs(f.log) ? "valoración" : "fundamentales", main = lead === "valoración" ? v : f, other = lead === "valoración" ? f : v, second = lead === "valoración" ? "fundamentales" : "valoración";
  const flat = Math.abs(x.log) < FLAT, opposed = f.log * v.log < 0 && Math.abs(other.log) >= TINY;
  let title: string, mean: string;
  if (flat && Math.abs(main.log) < FLAT) {
    title = `El ${name} apenas cambia en este periodo`;
    mean = "Los dos efectos son pequeños: ni el perfil de las empresas ni la forma de valorarlas mueven mucho el múltiplo.";
  } else if (flat) {
    title = `El ${name} apenas cambia, pero porque los dos efectos se compensan`;
    mean = `El efecto ${lead} ${main.log > 0 ? "lo empuja al alza" : "lo empuja a la baja"} y el efecto ${second} va en sentido contrario. Mirando solo el múltiplo no se vería.`;
  } else {
    const share = x.share == null ? null : Math.max(x.share, 1 - x.share);
    title = opposed ? `El ${name} ${sube} por el efecto ${lead}, aunque el efecto ${second} va en contra`
      : Math.abs(other.log) < TINY ? `El ${name} ${sube} casi por completo por el efecto ${lead}`
      : share != null && share < 0.6 ? `El ${name} ${sube} por los dos efectos, en partes parecidas`
      : `El ${name} ${sube} sobre todo por el efecto ${lead}`;
    const same = !opposed && share != null && share < 0.6 && Math.abs(other.log) >= TINY;
    mean = same ? `Las empresas tienen un perfil al que corresponde un múltiplo ${up ? "más alto" : "más bajo"} y, además, a un mismo perfil se le asigna un múltiplo ${up ? "mayor" : "menor"} que al principio.`
      : lead === "valoración" ? `A empresas con las mismas características, el modelo del final les asigna de media un múltiplo ${up ? "más alto" : "más bajo"} que el del principio.`
      : `Las empresas del final tienen características a las que corresponde de media un múltiplo ${up ? "más alto" : "más bajo"}, aunque no cambie la forma de valorarlas.`;
  }
  const parts = `el efecto valoración aporta ${show.dx(v.turns)} y el efecto fundamentales, ${show.dx(f.turns)}`;
  const share = x.share == null || flat ? "" : ` Es decir, el ${show.p(x.share)} del cambio es efecto valoración y el ${show.p(1 - x.share)}, efecto fundamentales.`;
  const warnings: string[] = [];
  const turn = ([one, two]: [number, number]) => one * two < 0 && Math.max(Math.abs(one), Math.abs(two)) >= TINY;
  if (turn(f.ways) || turn(v.ways)) warnings.push(`El signo del efecto ${turn(f.ways) ? "fundamentales" : "valoración"} cambia según qué se cambie primero, las empresas o el modelo. Aquí el reparto es solo orientativo.`);
  if (!leads) warnings.push("El mes de partida importa: empezando unos meses antes o después, el efecto que más pesa sería el otro.");
  if (apart < 12) warnings.push("El periodo es corto: en pocos meses, parte de la diferencia entre dos modelos es ruido de estimación.");
  const few = firms.findIndex((n) => n < FEW);
  if (few >= 0) warnings.push(`En ${month(few ? to : from, true)} la muestra solo tiene ${firms[few]} empresas, así que ese modelo es menos estable.`);
  return { title, text: `Entre ${month(from, true)} y ${month(to, true)}, el ${name} típico pasa de ${show.x(x.start)} a ${show.x(x.end)} (${show.dp(x.points)}). De esos ${show.dx(x.turns)}, ${parts}.${share} ${mean}`, warnings };
}
