// The seven families of the study (docs/experiments/README.md, "Portfolios: the seven families A-G") and the
// portfolios of each one. The list is the published table itself: nothing is added or combined here.
import { PORTFOLIOS } from "../views/portfolioData.ts";
import { MULTIPLES } from "../engine/catalog.ts";
import { ALL, base, type Multiple, type Benchmark, type PMeta, type Policy, type Spec, type StudyPortfolio } from "./portfolios.ts";

export type FamilyId = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type Kind = "strategy" | "management" | "analysis";
export interface Family { id: FamilyId; name: string; kind: Kind; line: string; how: string; use: string }
export const KINDS: Record<Kind, { title: string; what: string }> = {
  strategy: { title: "Estrategias de inversión", what: "Con qué señal se valora cada empresa." },
  management: { title: "Políticas de gestión", what: "Con la misma señal, cuándo se abren y se cierran las posiciones." },
  analysis: { title: "Análisis complementarios", what: "Acuerdo entre modelos e interpretación de la señal." },
};
export const FAMILIES: Family[] = [
  { id: "A", name: "ML Value", kind: "strategy", line: "Un modelo de machine learning, el del artículo de referencia.", how: "Un solo modelo, el GBM de Geertsema y Lu (2023), estima el múltiplo que correspondería a cada empresa. Cada mes se compra el 20 % más infravalorado frente a esa estimación y se vende en corto el 20 % más sobrevalorado.", use: "Es la referencia académica." },
  { id: "B", name: "Traditional Value", kind: "strategy", line: "Referencia sin IA: la mediana del mercado.", how: "El múltiplo estimado es la mediana del mercado de cada mes: una empresa está infravalorada si cotiza por debajo. El resto de las reglas son las mismas que en las carteras con IA.", use: "Es el benchmark financiero de las carteras con IA." },
  { id: "C", name: "Multi-Multiple Value", kind: "strategy", line: "P/B, EV/Assets y EV/Sales en una sola señal.", how: "Combina las señales de P/B, EV/Assets y EV/Sales: a cada empresa le corresponde la media de sus tres percentiles. La selección no depende así de un único múltiplo.", use: "En el estudio se aplicó junto con el ensemble de modelos, por lo que comparte sus carteras con ML Ensemble Value." },
  { id: "D", name: "ML Ensemble Value", kind: "strategy", line: "Media de varios modelos de machine learning.", how: "Promedia las valoraciones de cuatro modelos (o seis) antes de ordenar las empresas. En el estudio, promediar las estimaciones se asocia a una señal más estable y una rotación menor.", use: "Es la señal principal del estudio, con cuatro modelos y tres múltiplos." },
  { id: "E", name: "Low Turnover", kind: "management", line: "Reglas de gestión con menos rotación.", how: "La misma señal del ensemble de modelos, con reglas que mantienen más tiempo las posiciones: trimestral, solapada, banda 20/40, por valoración y por valoración con revisión anual.", use: "Las alternativas principales son la banda 20/40 y la gestión por valoración." },
  { id: "F", name: "ML Confidence", kind: "analysis", line: "Filtro por desacuerdo entre modelos.", how: "Mide la dispersión entre las valoraciones de los modelos y excluye de las nuevas posiciones el tercio de empresas con más desacuerdo. El resto es la gestión por valoración.", use: "El filtro descarta sobre todo empresas pequeñas y con pérdidas, por lo que no mide solo la confianza en la valoración." },
  { id: "G", name: "Explainable ML", kind: "analysis", line: "Interpretación de la señal con valores SHAP.", how: "Descompone la señal de cada posición en el múltiplo observado y el estimado, y muestra qué variables contribuyen a esa estimación.", use: "No es una cartera: se aplica a cualquiera de ellas. Solo el GBM del artículo tiene valores SHAP guardados." },
];

export interface Variant { code: string; who: "four" | "six" | "tv" | "gbm"; what: "all" | Multiple; policy: Policy; w: "ew" | "vw"; legs: "ls" | "long"; home: FamilyId; also?: FamilyId; auxiliary: boolean; study: StudyPortfolio }
/** Models behind each signal of the study (ml/configs/portfolios_v3/spec.yaml), to name them without the simulator. */
export const STUDY_MODELS: Record<Variant["who"], string[]> = { four: ["paper", "l1", "rf", "cat"], six: ["paper", "l1", "rf", "cat", "tuned", "lasso"], gbm: ["paper"], tv: [] };
/** The family the study gives to each portfolio, and the one a portfolio of the reader resembles. The ensemble on three
 *  multiples belongs to C and D at once; one model on several multiples, only to C. */
export function familyOf(x: { models: number; multiples: number; policy: Policy; filter?: boolean }): { home: FamilyId; also?: FamilyId } {
  if (!x.models) return { home: "B" };
  if (x.policy === "DK" || x.filter) return { home: "F" };
  if (x.models === 1) return { home: x.multiples === 1 ? "A" : "C" };
  if (x.multiples < 3) return { home: "D" };
  return x.policy === "A" ? { home: "D", also: "C" } : { home: "E" };
}
export const VARIANTS: Variant[] = Object.entries(PORTFOLIOS.official).map(([code, study]) => {
  const [who, what, policy, w, legs] = code.split("|") as [Variant["who"], Variant["what"], Policy, "ew" | "vw", "ls" | "long"];
  return { code, who, what, policy, w, legs, ...familyOf({ models: STUDY_MODELS[who].length, multiples: what === "all" ? 3 : 1, policy }), auxiliary: policy === "A_N" || policy === "D_R", study };
});
export const inFamily = (id: FamilyId) => VARIANTS.filter((v) => v.home === id || v.also === id);

export const WHO: Record<Variant["who"], string> = { four: "Ensemble de 4 modelos", six: "Ensemble de 6 modelos", tv: "Mediana del mercado (sin IA)", gbm: "GBM del artículo" };
export const WHAT: Record<Variant["what"], string> = { all: "Los tres múltiplos", m2b: MULTIPLES[0].name, v2a: MULTIPLES[1].name, v2s: MULTIPLES[2].name };

export type RoleKey = "principal" | "alternativa" | "academica" | "benchmark" | "desglose" | "exploratoria" | "auxiliar";
export const ROLES: Record<RoleKey, { name: string; what: string }> = {
  principal: { name: "Principal", what: "Señal principal del estudio con la gestión de referencia, la mensual." },
  alternativa: { name: "Principal, gestión alternativa", what: "Señal principal del estudio con una de las dos gestiones alternativas fijadas por el equipo." },
  academica: { name: "Referencia académica", what: "Reproduce la estrategia del artículo de Geertsema y Lu (2023), múltiplo a múltiplo." },
  benchmark: { name: "Benchmark financiero", what: "Traditional Value, sin IA: la referencia con la que se comparan las carteras con IA." },
  desglose: { name: "Desglose por múltiplo", what: "La señal principal con un solo múltiplo, para estudiar cada uno por separado." },
  exploratoria: { name: "Exploratoria", what: "Otra combinación de reglas del estudio, sin un papel principal en él." },
  auxiliar: { name: "Auxiliar", what: "Sirve para separar mecanismos; no es una propuesta de inversión." },
};
/** The role written in the study's table (docs/experiments/README.md, "Roles"), never the result. */
export function roleOf(v: Variant): RoleKey {
  const r = v.study.role;
  return r === "principal, gestión de referencia" ? "principal" : r.startsWith("principal") ? "alternativa" : r.startsWith("referencia académica") ? "academica" : r.startsWith("benchmark") ? "benchmark" : r.startsWith("desglose") ? "desglose" : r === "auxiliar" ? "auxiliar" : "exploratoria";
}
/** Portfolios with a place of their own in the study: its main signal under the three managements chosen by the team, and
 *  the academic and financial yardsticks under the reference one. */
export const isReference = (v: Variant) => { const r = roleOf(v); return r === "principal" || r === "alternativa" || r === "academica" || (r === "benchmark" && v.study.role.endsWith("gestión de referencia")); };
/** What each family puts first, by role: pairs of the same strategy, equal and value weighted. The filter has no reference
 *  portfolio: what the study fixed in writing is its long-short test against the same rules without it. */
export function headline(id: FamilyId): Variant[] {
  const list = inFamily(id), refs = list.filter(isReference);
  return refs.length ? refs : list.filter((v) => v.policy === "DK" && v.who === "four" && v.legs === "ls");
}
export const BENCH: Record<Benchmark, { name: string; short: string; what: string }> = {
  tv: { name: "Traditional Value equivalente", short: "Traditional Value", what: "La cartera sin IA con los mismos múltiplos, gestión, ponderación, exposición y costes." },
  D: { name: "Low Turnover, sin el filtro", short: "Low Turnover", what: "La gestión por valoración sin descartar empresas: es la comparación que el estudio fijó por escrito para el filtro." },
  universe: { name: "Universo elegible", short: "Universo", what: "Todas las empresas en las que la cartera puede invertir, con la misma ponderación. Sin costes." },
  market: { name: "Mercado EE. UU. (Fama-French)", short: "Mercado", what: "Factor de mercado de Fama y French más la letra a un mes. Sin costes. No es el S&P 500." },
  hml: { name: "Factor valor (HML) + letras", short: "HML", what: "El factor valor de Fama y French, también Long-Short, más la letra a un mes. Sin costes." },
  bills: { name: "Letras del Tesoro a 1 mes", short: "Letras", what: "Rentabilidad del activo sin riesgo." },
};
export const BENCH_RULE = "Se fija por las reglas, no por el resultado. Long-Only: el universo elegible con la misma ponderación. Long-Short con IA: la cartera Traditional Value equivalente, con las mismas reglas. Traditional Value Long-Short: el factor valor (HML). ML Confidence: las mismas reglas sin el filtro.";

export const WEIGHTS = { ew: "Equiponderada (EW)", vw: "Ponderada por capitalización (VW)" }, WEIGHT = { ew: "EW", vw: "VW" }, LEGS = { ls: "Long-Short", long: "Long-Only" };

/** The exact specification of a portfolio of the study, ready to simulate. */
export function specOf(v: Variant, pm: PMeta): Spec {
  const multiples = v.what === "all" ? ALL : [v.what];
  const models = v.who === "tv" ? [] : v.who === "gbm" ? ["paper"] : pm[v.who];
  return { ...base(pm), signal: { kind: v.who === "tv" ? "tv" : "ia", models, multiples }, policy: v.policy, weighting: v.w, legs: v.legs };
}
