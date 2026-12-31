// The portfolio simulator: what can be asked, what comes back and how it is named. The rules live in the
// engine of the study (ml/src/relval/portfolios_v3), which the API runs; nothing is decided here.
import { MULTIPLES } from "../engine/catalog.ts";
import { month, num } from "./format.ts";
import type { Stats } from "./api.ts";

export type Multiple = "m2b" | "v2a" | "v2s";
export type Leg = "long" | "short";
export type Policy = "A" | "Q" | "B" | "C" | "D" | "D12" | "DK" | "A_N" | "D_R";
export interface Spec {
  signal: { kind: "ia" | "tv"; models: string[]; multiples: Multiple[] };
  policy: Policy; weighting: "ew" | "vw"; legs: "ls" | "long"; from: number; to: number; cost: number;
  months: number; reset: boolean; filter: boolean; cap: number; floor: number; sectors: number[]; minCap: number;
}
type N = number | null;
type ByLeg<T> = Partial<Record<Leg, T>>;

export interface PMeta {
  models: { id: string; name: string; pointInTime: boolean }[]; four: string[]; six: string[]; firms: number; firmMonths: number; universe: "survivors" | "delisted"; label: string;
  market: number[]; costBp: number; exported: string; study: string | null; check?: { portfolios: number; maxDiff: number }; shap: boolean; sectors: string[]; held: number[]; formed: number[]; categories: string[];
}
/** Nothing is annualised under 12 months and there is no alpha under 24: those come empty. */
export interface PStats extends Omit<Stats, "cagr" | "vol" | "mean" | "t"> {
  cagr: N; vol: N; mean: N; t: N; total: number; excess: number; sortino: N; calmar: N; var95: N; cvar95: N; alphaP?: number; alphaLo?: number; alphaHi?: number; info?: N; r2?: number; marketBeta?: number; marketBetaT?: number;
}
export type RefKey = "tv" | "universe" | "market" | "hml" | "bills";
export interface Ref { net: number[]; stats: PStats; diff: PStats }
export type Decade = PStats & { decade: number; grossMean: N };
export interface FirmId { id: string; name: string; ticker: string; sector: number; retired: number | null; twin: string | null }
export interface FirmRow extends FirmId { side: Leg }
/** One side as an account of its own: its positions plus the capital in bills. ``basket``: what the shares returned. */
export interface Side { net: number[]; stats: PStats; basket: PStats; gross: number; cost: number }
export interface Result {
  spec: Spec; official: string | null; formed: number[]; held: number[]; simulated: [number, number]; startEquity: number; net: number[]; gross: number[]; rf: number[];
  stats: PStats; statsGross: PStats; refs: Partial<Record<RefKey, Ref>>; premia: number[];
  rotation: N; rotationTv: N; turnover: number[]; causes: Record<Cause, number[]>; breakEvenCost: N; breakEvenBorrow: N;
  n: ByLeg<number[]>; flows: ByLeg<{ in: number[]; out: number[] }>; exposure: ByLeg<number[]>; effective: ByLeg<number>; maxWeight: ByLeg<number>; missing: ByLeg<number>;
  falls: { from: number; low: number; to: N; depth: number; months: number }[]; rolling: Rolling;
  decades: Decade[]; decadesTv: Decade[] | null; byYear: ({ year: number; months: number; net: number; long: number; short?: number; cost: number } & Partial<Record<`ref_${RefKey}`, number>>)[];
  sectors: ByLeg<number[][]>; sectorsUniverse: number[];
  legs: ByLeg<Side>; dollars: { start: number; bills: number; legs: ByLeg<number>; cost: number; end: number };
  contribution: { legs: ByLeg<number>; leaving: number; sectors: ByLeg<number[]>; cost: number; net: number; best: Contributor[]; worst: Contributor[]; top10: number; firms: number; months: number };
}
export interface Rolling { short: number; long: number; ret: N[]; vol: N[]; sharpe: N[]; alpha: N[]; beta: N[] }
export interface Contributor extends FirmRow { contribution: number; months: number; w: number }
export type Cause = "entry" | "exit" | "reset" | "exposure" | "cap";
export interface Diff { mean: N; t: N; alpha?: number; alphaT?: number; alphaP?: number; alphaLo?: number; alphaHi?: number; pHolm?: number }
export interface Compared { spec: Spec; official: string | null; net: number[]; stats: PStats; grossAlpha: N; rotation: N; turnover: number[]; cost: number[]; rolling: Rolling; names: ByLeg<number>; decades: Decade[]; diff: Diff | null }
export interface Comparison { formed: number[]; held: number[]; rf: number[]; refs: Partial<Record<RefKey, Omit<Ref, "diff">>>; rows: Compared[]; corr: N[][] }
export interface Paged<T> { total: number; page: number; rows: T[] }
export interface Valuation { observed: N[]; estimated: N[]; gap: N[]; score: N; quintile: N; agree: [number, number, number]; models: [number, number, number] | null; doubt: N; cap: N }
export interface Position extends FirmRow, Valuation { w: number; before: number; change: number; kind: Kind; reason: string; stay: string; votes: N; months: number; since: N; ret: N; noReturn: boolean; contribution: N; cost: number }
export type Kind = "entrada" | "salida" | "aumento" | "reducción" | "sin cambios";
export interface Totals { n: number; weight: number; new: number; out: number; bought: number; sold: number; contribution: number; cost: number; top10: number; maxWeight: number }
export interface Positions extends Paged<Position> { formed: number; held: number; capital: number; net: number; rf: number; market: number; totals: ByLeg<Totals>; sectors: ByLeg<number[]> }
export type Situation = "siguen" | "entraron" | "salieron" | "pasaron";
export interface Holding2 extends FirmRow {
  months: number; w: number; maxW: number; entries: number; first: number; last: number; start: number; end: number; situation: Situation; contribution: number; cost: number; stock: number;
  runs: [number, number][]; before: boolean; in: Valuation; out: Valuation; reason: string; kind: "salida" | "entrada" | "sin cambios"; gone: boolean;
}
export interface Ends { start: number; end: number; both: number; firms: number; bought: number; sold: number; exposureStart: number; exposureEnd: number }
export interface Holdings extends Paged<Holding2> { a: number; b: number; net: number; leaving: number; ends: ByLeg<Ends>; counts: Record<Situation, number>; capital: [number, number, number] }
export interface Trade extends FirmRow { formed: number; kind: Kind; before: number; w: number; change: number; cost: number; capital: number; reason: string }
export interface Investment { side: Leg; start: number; end: N; months: number; contribution: number; stock: number; entry: string; exit: string }
export type InvestmentRow = Investment & FirmRow & { w: number };
export interface Life { n: number; median: N; mean: N; won: N; hist: number[]; gain: number[] }
export interface FirmDetail extends FirmId {
  month: number; formed: number[]; weights: ByLeg<number[]>; observed: (N[] | null)[]; estimated: (N[] | null)[]; score: N[];
  events: { formed: number; side: Leg; kind: Kind; reason: string }[]; now: Valuation; why: ({ estimate: number; average: number; categories: number[]; base: number } | null)[] | null;
  categories: string[]; contribution: number; contributionWindow: number; capital: number; reason: ByLeg<string>; investments: Investment[]; months: number[];
  models: { id: string; estimated: N[]; cheap: boolean | null; dear: boolean | null }[];
}
export interface Explained { multiple: Multiple; categories: string[]; covered: ByLeg<number>; groups: Record<string, { names: number; low: number; categories: number[]; base: number }> }

// ---- evidence of the study (views/portfolioData.ts) ------------------------------------------------
export interface StudyTest { block: "reglas" | "ia"; family: string; test: string; policy?: string; w: "ew" | "vw"; a: number; t: number; lo: number; hi: number; p: number; adj: number; adj60: number }
export type Benchmark = RefKey | "D";
/** After costs, a year. ``cagr``, ``vol`` and ``drawdown`` are of the whole account, with the bills; the rest, over the bills. */
export interface StudyPortfolio {
  role: string; gross: number; net: number; t: number; sharpe: number; turnover: number;
  cagr: number; vol: number; drawdown: number; sortino: number; beta: number; costs: number; lo: number; hi: number; p: number; benchmark: Benchmark;
  refs: Partial<Record<Benchmark, [cagr: number, vol: number, drawdown: number, sharpe: number | null, mean: number, t: number]>>;
}
export interface PortfolioStudy {
  tests: StudyTest[]; official: Record<string, StudyPortfolio>;
  catalog: { family: string; w: string; n: number; lo: number; mid: number; hi: number; gross: number; significant: number }[];
  robustness: { variant: string; w: string; a: number; t: number; lo: number; hi: number }[];
  split: { policy: string; w: string; effect: string; a: number; t: number | null }[];
  ladder: { level: string; w: string; turnover: number; gross: number; net: number; t: number }[];
  confidence: { error: number; cap: number; losses: number; closed: number }[];
  weights: { reset: string; w: string; a: number; t: number }[];
}

// ---- names ----------------------------------------------------------------------------------------
export const MODEL: Record<string, { name: string; what: string }> = {
  paper: { name: "GBM del artículo", what: "Árboles de decisión sumados, con los ajustes de Geertsema y Lu (2023)." },
  l1: { name: "GBM con pérdida L1", what: "El mismo método, entrenado para que pesen menos los valores extremos." },
  rf: { name: "Random forest", what: "La media de muchos árboles independientes." },
  cat: { name: "CatBoost", what: "Otra forma de sumar árboles, con sus ajustes de fábrica." },
  tuned: { name: "GBM ajustado", what: "El que usan Valorar y Explorar. Sus hiperparámetros se eligieron con meses de todo el periodo." },
  lasso: { name: "GBM + LASSO", what: "Mezcla con un modelo lineal; el peso de la mezcla usó todo el periodo." },
};
export const POLICY: Record<Policy, { name: string; short: string; what: string }> = {
  A: { name: "Mensual", short: "mensual", what: "Cada mes se vende lo que sale del 20 % extremo y se iguala el peso de todo." },
  Q: { name: "Trimestral", short: "trimestral", what: "Se revisa en enero, abril, julio y octubre. Entre medias los pesos flotan." },
  B: { name: "Solapada", short: "solapada", what: "Cada mes se renueva solo una parte: cada tramo se mantiene unos meses fijos." },
  C: { name: "Banda 20/40", short: "banda 20/40", what: "Compra el 20 % más barato y no vende hasta que sale del 40 %." },
  D: { name: "Por valoración", short: "por valoración", what: "Vende cuando la empresa deja de estar infravalorada en la mayoría de los múltiplos." },
  D12: { name: "Por valoración, con revisión anual", short: "valoración + revisión", what: "Como la gestión por valoración, y cada 12 meses la empresa tiene que seguir en el 20 % extremo." },
  DK: { name: "Por valoración, con filtro de confianza", short: "valoración + confianza", what: "Como la gestión por valoración, y no compra el tercio en el que más discrepan los modelos." },
  A_N: { name: "Mensual, con más empresas", short: "mensual, más empresas", what: "Auxiliar del estudio: mensual con tantas empresas como la gestión por valoración." },
  D_R: { name: "Por valoración, pesos igualados", short: "valoración, pesos iguales", what: "Auxiliar del estudio: por valoración, igualando los pesos cada mes." },
};
export const POLICY_ORDER: Policy[] = ["A", "Q", "B", "C", "D", "D12", "DK", "A_N", "D_R"];
export const DRIFTING: Policy[] = ["C", "D", "D12", "DK"];
export const LEG: Record<Leg, string> = { long: "Larga", short: "Corta" };

// ---- what a portfolio is measured against ------------------------------------------------------------
export const REF: Record<RefKey, { name: string; short: string; color: string; what: string }> = {
  tv: { name: "Las mismas reglas sin IA", short: "Valor tradicional equivalente", color: "#c77700", what: "Traditional Value equivalente: mismos múltiplos, gestión, ponderación, exposición y costes, pero la empresa es barata si su múltiplo está por debajo de la mediana del mes." },
  universe: { name: "Universo elegible", short: "Universo elegible", color: "#149a6b", what: "Todas las empresas que la cartera podía comprar cada mes, con la misma ponderación y sin costes. Tiene el mismo problema que la cartera: casi no incluye empresas que quebraran." },
  market: { name: "Mercado EE. UU. (Fama-French)", short: "Mercado EE. UU. (Fama-French)", color: "#0e9fd0", what: "Todas las acciones ordinarias de empresas de EE. UU. de la NYSE, la AMEX y el NASDAQ según CRSP, ponderadas por capitalización y con dividendos: el factor de mercado de la biblioteca de Kenneth French más la letra a un mes. No es el S&P 500. Sí incluye las que quebraron." },
  hml: { name: "Factor valor (HML) + letras", short: "Factor valor HML", color: "#d64fb6", what: "El factor de valor de Fama y French: compra empresas baratas por valor contable y vende caras, sin costes. Se le suma la letra del Tesoro, como a la cartera, porque el capital está en efectivo." },
  bills: { name: "Letras del Tesoro a 1 mes", short: "Letras del Tesoro", color: "#7d8aa3", what: "Lo que da el dinero sin riesgo. Es lo que gana el capital de una cartera Long-Short antes de abrir ninguna posición." },
};
/** Benchmarks with the same kind of exposure come first; the rest are only context. */
export const COMPARABLE: Record<Spec["legs"], RefKey[]> = { ls: ["tv", "hml", "bills"], long: ["universe", "tv", "market"] };
export const CONTEXT: Record<Spec["legs"], RefKey[]> = { ls: ["market", "universe"], long: ["bills"] };

/** Agreement of the models on the value of a firm: its third of the disagreement of the month. Only the cut at 2/3 has a
 *  use in the study (the filter does not buy above it); the other just halves the rest. It is a position in a list. */
export const agreement = (doubt: number | null) => (doubt == null ? null : doubt > 2 / 3 ? "bajo" : doubt > 1 / 3 ? "medio" : "alto");
export const CONSENSUS = "Cuántos modelos de la cartera, cada uno por su cuenta, estiman un valor mayor que el precio (en una posición larga) o menor (en una corta) en la mayoría de los múltiplos: en 2 de 3, en los 2 si solo hay dos, o en el único. Es un recuento, no una probabilidad de acierto.";
export const AGREEMENT = "Para cada múltiplo se mide cuánto se separan las estimaciones de los modelos (desviación típica de su logaritmo) y se ordenan las empresas del mes. La media de esos puestos, ordenada de nuevo, da el percentil de desacuerdo. Bajo: por encima de 2/3, el tercio que el filtro del estudio no compra. Medio y alto reparten el resto en dos mitades, solo para leerlo. No es una probabilidad de éxito.";
/** The valuation gap: where the engine sees a firm cheap or dear. Relative to other firms of that month, never a forecast. */
export const GAP = "Diferencia entre el valor que da el múltiplo estimado y el de mercado, en % del de mercado. Es una valoración relativa: compara la empresa con las demás de ese mes. No es una previsión de lo que va a rendir la acción.";
export const NAMES = "Los nombres, los tickers y los sectores son los actuales, no los de entonces: la fuente no guarda los históricos. La posición se identifica por el código de LSEG, así que la rentabilidad es la de esa acción aunque la empresa haya cambiado de nombre.";
export const TIMING = "Cada mes la señal usa precios de ese día y cuentas con tres meses de desfase. No es una simulación point-in-time estricta: las cuentas incluyen correcciones publicadas después y casi todas las empresas son de las que siguen cotizando hoy.";

/** What the beta says and no more: equal money on both sides does not make it zero. */
export function betaText(beta?: number, t?: number): string {
  if (beta == null || t == null) return "";
  const v = `Su beta con el mercado es ${num(beta, 2)} (t = ${num(t, 1)})`;
  return Math.abs(t) < 1.96 ? `${v}: en este periodo no se distingue de cero` : beta < 0 ? `${v}: tiende a moverse en contra del mercado` : `${v}: tiende a moverse con el mercado`;
}

/** Help for the terms every table repeats. */
export const TERMS = {
  cagr: "Rentabilidad anualizada y compuesta de toda la cuenta, después de costes. Incluye el interés de la letra del Tesoro a un mes. No descuenta el riesgo.",
  vol: "Desviación típica de la rentabilidad mensual, anualizada.",
  drawdown: "Mayor pérdida desde un máximo del capital hasta el mínimo siguiente.",
  sharpe: "Exceso medio sobre la letra del Tesoro por unidad de volatilidad.",
  sortino: "Como el Sharpe, pero solo cuenta como riesgo los meses por debajo de la letra.",
  alpha: "Rentabilidad media anual que no explican los seis factores de Fama y French (mercado, tamaño, valor, rentabilidad, inversión y momento). Después de costes.",
  t: "Alfa dividido entre su error estándar (Newey-West, 3 retardos). A partir de 1,96 en valor absoluto se distingue de cero al 5 %, si fuera la única prueba. Aquí no está corregido por el número de carteras.",
  rotation: "Parte de la cartera que se renueva en un año: la mitad de lo negociado sobre el capital. Un 100 % es cambiarla entera una vez.",
  beta: "Cuánto se mueve la cartera, de media, cuando el mercado se mueve un 1 %. Tener el mismo importe largo y corto no la hace cero: depende de la beta de las acciones de cada lado.",
  weighting: "EW, equiponderada: el mismo importe en cada empresa. VW, ponderada por capitalización: más dinero en las empresas más grandes.",
  exposure: "Long-Short: compra las baratas y vende en corto las caras, por el mismo importe. Long-Only: solo compra las baratas.",
};

const PICK = { long: "el 20 % más barato", short: "el 20 % más caro" };
/** Why a position is opened, closed or changed: the rule of the engine that decided it, in words. */
export function reason(code: string, side: Leg, kind: Kind): string {
  const enters = kind === "entrada";
  switch (code) {
    case "quintil": return enters ? `Entra en ${PICK[side]} según la señal` : `Sale d${PICK[side]}`;
    case "ranking": return enters ? "Entra entre las primeras de la señal" : "Deja de estar entre las primeras";
    case "banda": return side === "long" ? "Sale del 40 % más barato" : "Sale del 40 % más caro";
    case "valoracion": return side === "long" ? "Ya no está infravalorada en la mayoría de los múltiplos" : "Ya no está sobrevalorada en la mayoría de los múltiplos";
    case "revision": return "Revisión anual: ya no está en el 20 % extremo";
    case "vencimiento": return "Termina su plazo y no vuelve a ser elegida";
    case "tamano": return "Baja del tamaño mínimo";
    case "confianza": return "Está en el tercio con más desacuerdo entre los modelos";
    case "sin_valoracion": return "El modelo deja de valorarla (sale de la muestra o del universo elegido)";
    case "sin_datos": return "Más de tres meses sin rentabilidad publicada";
    case "objetivo": return "Se devuelve al peso objetivo del mes";
    case "tramo": return "Se renueva un tramo de la cartera";
    case "exposicion": return "Ajuste para mantener el lado cerca del 100 % del capital";
    case "tope": return "Tope de peso por empresa";
    case "sigue_quintil": return `Sigue en ${PICK[side]}`;
    case "sigue_ranking": return "Sigue entre las primeras de la señal";
    case "sigue_banda": return side === "long" ? "Ya no está en el 20 % más barato, pero sí en el 40 %" : "Ya no está en el 20 % más caro, pero sí en el 40 %";
    case "sigue_valoracion": return side === "long" ? "Sigue infravalorada en la mayoría de los múltiplos" : "Sigue sobrevalorada en la mayoría de los múltiplos";
    case "plazo": return "Su plazo no ha terminado";
    case "renovada": return "Vuelve a ser elegida al renovar";
    case "espera": return "Falta un dato este mes: se espera hasta tres antes de vender";
    case "congelada": return "Este mes no se puede operar: sus datos no cuadran o faltan";
    default: return "Sin operación: el peso cambia solo con el precio";
  }
}
export const REASONS: Record<string, string> = {
  quintil: "Entra o sale del 20 % extremo", ranking: "Puesto en la señal", banda: "Sale del 40 %", valoracion: "Se cierra la diferencia de valoración", revision: "Revisión anual",
  vencimiento: "Fin de plazo", tamano: "Tamaño mínimo", confianza: "Filtro de confianza", sin_valoracion: "Sin valoración", sin_datos: "Sin rentabilidad publicada",
  objetivo: "Vuelta al peso objetivo", tramo: "Renovación de un tramo", exposicion: "Ajuste de exposición", tope: "Tope de peso",
};
export const CAUSE: Record<Cause, string> = { entry: "Entradas", exit: "Salidas", reset: "Igualar pesos", exposure: "Mantener la exposición", cap: "Tope por empresa" };

// ---- specifications -------------------------------------------------------------------------------
export const ALL: Multiple[] = ["m2b", "v2a", "v2s"];
export const base = (m: PMeta): Spec => ({
  signal: { kind: "ia", models: m.four, multiples: ALL }, policy: "A", weighting: "ew", legs: "ls", from: m.held[0], to: m.held[m.held.length - 1], cost: m.costBp,
  months: 3, reset: false, filter: false, cap: 0.05, floor: 0.2, sectors: [], minCap: 0,
});
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function signalName(s: Spec["signal"], m: PMeta): string {
  if (s.kind === "tv") return "Valor tradicional";
  if (same(s.models, m.four)) return "IA, 4 modelos";
  if (same(s.models, m.six)) return "IA, 6 modelos";
  return s.models.length === 1 ? MODEL[s.models[0]].name : `IA, ${s.models.length} modelos`;
}
export function specName(s: Spec, m: PMeta): string {
  const mult = s.signal.multiples.length === 3 ? [] : [s.signal.multiples.map((k) => MULTIPLES[ALL.indexOf(k)].name).join(" + ")];
  return [signalName(s.signal, m), ...mult, s.policy === "B" ? `solapada ${s.months} meses` : POLICY[s.policy].short, ...(s.filter ? ["filtro de confianza"] : []), ...(s.weighting === "vw" ? ["VW"] : []), ...(s.legs === "long" ? ["Long-Only"] : [])].join(" · ");
}
/** Rules that differ from those of the study, in words. Empty = the study tested or described this portfolio. */
export function departures(s: Spec, m: PMeta): string[] {
  const out: string[] = [];
  if (s.from !== m.held[0] || s.to !== m.held[m.held.length - 1]) out.push(s.from === s.to ? `solo ${month(s.from, true)}` : `periodo de ${month(s.from, true)} a ${month(s.to, true)}`);
  if (s.cost !== m.costBp) out.push(`coste del ${num(s.cost / 100, 2)} %`);
  if (s.policy === "B" && s.months !== 3) out.push(`plazo de ${s.months} meses`);
  if (s.reset) out.push("pesos igualados cada mes");
  if (s.filter) out.push("filtro de confianza");
  if (s.cap !== 0.05) out.push(s.cap ? `tope del ${num(s.cap * 100)} % por empresa` : "sin tope por empresa");
  if (s.weighting === "ew" && s.floor !== 0.2) out.push("otro tamaño mínimo");
  if (s.sectors.length) out.push(`${s.sectors.length} ${s.sectors.length === 1 ? "sector" : "sectores"}`);
  if (s.minCap) out.push(`más de ${num(s.minCap)} M$`);
  return out.length ? out : ["una combinación de señal y gestión que las carteras finales no incluyen"];
}

export interface Preset { id: string; family: string; name: string; what: string; set: (s: Spec, m: PMeta) => Partial<Spec> }
const ia = (m: PMeta, multiples: Multiple[] = ALL): Partial<Spec> => ({ signal: { kind: "ia", models: m.four, multiples }, policy: "A", weighting: "ew", legs: "ls", months: 3, reset: false, filter: false });
export const PRESETS: Preset[] = [
  { id: "conjunto", family: "Principal", name: "Conjunto de modelos", what: "La media de cuatro modelos de IA en los tres múltiplos", set: (_s, m) => ia(m) },
  { id: "tradicional", family: "Referencia", name: "Valor tradicional", what: "Sin IA: barato frente a la mediana del mercado", set: (_s, m) => ({ ...ia(m), signal: { kind: "tv", models: [], multiples: ALL } }) },
  { id: "articulo", family: "Académica", name: "Modelo del artículo", what: "El GBM de Geertsema y Lu, solo con el P/VC", set: (_s, m) => ({ ...ia(m), signal: { kind: "ia", models: ["paper"], multiples: ["m2b"] } }) },
  { id: "multi", family: "Multi-múltiplo", name: "Un modelo, tres múltiplos", what: "El GBM del artículo con las tres señales a la vez", set: (_s, m) => ({ ...ia(m), signal: { kind: "ia", models: ["paper"], multiples: ALL } }) },
  { id: "banda", family: "Baja rotación", name: "Banda 20/40", what: "Compra el 20 % más barato y aguanta hasta el 40 %", set: (_s, m) => ({ ...ia(m), policy: "C" }) },
  { id: "valoracion", family: "Baja rotación", name: "Hasta que deje de ser barata", what: "Vende cuando se cierra la diferencia de valoración", set: (_s, m) => ({ ...ia(m), policy: "D" }) },
  { id: "confianza", family: "Confianza", name: "Solo si los modelos coinciden", what: "No compra donde más discrepan", set: (_s, m) => ({ ...ia(m), policy: "DK" }) },
  { id: "compras", family: "Long-Only", name: "Sin posiciones cortas", what: "Las más baratas, ponderadas por capitalización", set: (_s, m) => ({ ...ia(m), policy: "C", legs: "long", weighting: "vw" }) },
];

// ---- the address keeps what is on screen: going back from a company returns to the same place -------
export const pack = (x: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(x)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function unpack<T>(s: string | null): T | null {
  if (!s) return null;
  try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))) as T; } catch { return null; }
}
const memory = new Map<string, string>(); // the menu links carry no address: the last place of this visit
export function remember(values: Record<string, string | null>) {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(values)) { if (v === null) memory.delete(k); else memory.set(k, v); }
  for (const [k, v] of Object.entries(values)) { if (v === null) q.delete(k); else q.set(k, v); }
  const url = `${location.pathname}?${q}`;
  if (url !== location.pathname + location.search) history.replaceState(null, "", url);
}
export const recall = (k: string) => new URLSearchParams(location.search).get(k) ?? memory.get(k) ?? null;
/** Defaults first: an old link or a saved portfolio may lack a newer rule. */
export const revive = (s: Partial<Spec> | null, m: PMeta): Spec => ({ ...base(m), ...(s ?? {}) });
