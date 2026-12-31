// The columns of the catalogue: what each figure is and in which group it goes. After costs, from the published study.
import { num, pct, signed, spct } from "./format.ts";
import { BENCH_RULE, type Variant } from "./families.ts";
import { TERMS } from "./portfolios.ts";

/** Percentage points. */
export const pts = (v: number | null | undefined) => (v == null ? "–" : signed(`${num(v * 100, 1)} pp`, Number((v * 100).toFixed(1))));
export const sure = (v: Variant) => Math.abs(v.study.t) >= 1.96;
/** Annualised return minus that of its benchmark. */
export const versus = (v: Variant) => v.study.cagr - v.study.refs[v.study.benchmark]![0];

export type Group = "Rentabilidad y riesgo" | "Benchmark" | "Alfa y significación" | "Costes";
export interface Col { id: string; g: Group; t: string; f: (v: Variant) => number; s: (v: number) => string; help: string; tone?: boolean }
export const COLS: Col[] = [
  { id: "cagr", g: "Rentabilidad y riesgo", t: "Rentabilidad anualizada", f: (v) => v.study.cagr, s: spct, help: TERMS.cagr },
  { id: "vol", g: "Rentabilidad y riesgo", t: "Volatilidad", f: (v) => v.study.vol, s: pct, help: TERMS.vol },
  { id: "dd", g: "Rentabilidad y riesgo", t: "Máx. drawdown", f: (v) => v.study.drawdown, s: pct, help: TERMS.drawdown },
  { id: "sharpe", g: "Rentabilidad y riesgo", t: "Sharpe", f: (v) => v.study.sharpe, s: (x) => num(x, 2), help: TERMS.sharpe },
  { id: "sortino", g: "Rentabilidad y riesgo", t: "Sortino", f: (v) => v.study.sortino, s: (x) => num(x, 2), help: TERMS.sortino },
  { id: "beta", g: "Rentabilidad y riesgo", t: "Beta de mercado", f: (v) => v.study.beta, s: (x) => num(x, 2), help: TERMS.beta },
  { id: "bench", g: "Benchmark", t: "Benchmark", f: (v) => v.study.refs[v.study.benchmark]![0], s: spct, help: `Rentabilidad anualizada del benchmark de cada cartera. ${BENCH_RULE}` },
  { id: "diff", g: "Benchmark", t: "Diferencia", f: versus, s: pts, help: "Rentabilidad anualizada de la cartera menos la de su benchmark, en puntos porcentuales.", tone: true },
  { id: "difft", g: "Benchmark", t: "t de la diferencia", f: (v) => v.study.refs[v.study.benchmark]![5], s: (x) => num(x, 2), help: "Estadístico t de la diferencia media mensual con el benchmark (Newey-West, 3 retardos). Sin corregir." },
  { id: "gross", g: "Alfa y significación", t: "Alfa antes de costes", f: (v) => v.study.gross, s: spct, help: "El mismo alfa sin descontar los costes de operar." },
  { id: "alpha", g: "Alfa y significación", t: "Alfa anual", f: (v) => v.study.net, s: spct, help: TERMS.alpha, tone: true },
  { id: "t", g: "Alfa y significación", t: "Estadístico t", f: (v) => v.study.t, s: (x) => num(x, 2), help: TERMS.t },
  { id: "p", g: "Alfa y significación", t: "Valor p", f: (v) => v.study.p, s: (x) => num(x, 3), help: "Probabilidad de ver un alfa así de alejada de cero, o más, si en realidad fuera cero. Sin corregir por el número de carteras." },
  { id: "costs", g: "Costes", t: "Impacto de costes", f: (v) => -v.study.costs, s: pts, help: "Rentabilidad anualizada que se pierde por operar: después de costes menos antes. A 0,25 % por dólar negociado." },
  { id: "rotation", g: "Costes", t: "Rotación anual", f: (v) => v.study.turnover, s: (x) => pct(x, 0), help: TERMS.rotation },
];
export const GROUPS: Group[] = ["Rentabilidad y riesgo", "Benchmark", "Alfa y significación", "Costes"];
export const PRESET: { t: string; ids: string[] }[] = [
  { t: "Resumen", ids: ["cagr", "vol", "dd", "sharpe", "diff", "alpha", "t", "costs"] }, { t: "Rentabilidad y riesgo", ids: ["cagr", "vol", "dd", "sharpe", "sortino", "beta"] }, { t: "Benchmark", ids: ["cagr", "bench", "diff", "difft"] },
  { t: "Alfa y significación", ids: ["gross", "alpha", "t", "p"] }, { t: "Costes", ids: ["cagr", "gross", "alpha", "costs", "rotation"] },
];
