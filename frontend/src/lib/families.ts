// The seven families of the study (docs/experiments/README.md, "Portfolios: the seven families A-G") and the
// portfolios of each one. The list is the published table itself: nothing is added or combined here.
import { PORTFOLIOS } from "../views/portfolioData.ts";
import { MULTIPLES } from "../engine/catalog.ts";
import { ALL, POLICY, base, type Multiple, type Benchmark, type PMeta, type Policy, type Spec, type StudyPortfolio } from "./portfolios.ts";

export type FamilyId = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type Kind = "strategy" | "management" | "analysis";
export interface Family { id: FamilyId; name: string; kind: Kind; line: string; how: string; use: string }
export const KINDS: Record<Kind, { title: string; what: string }> = {
  strategy: { title: "Estrategias de inversión", what: "Qué señal decide si una empresa está barata o cara." },
  management: { title: "Políticas de gestión", what: "Con la misma señal, cuándo comprar y vender." },
  analysis: { title: "Análisis complementarios", what: "Cuánto fiarse de la señal y por qué valora así." },
};
export const FAMILIES: Family[] = [
  { id: "A", name: "ML Value", kind: "strategy", line: "Valoración mediante IA, con el modelo del artículo.", how: "Un solo modelo, el GBM de Geertsema y Lu (2023), estima el múltiplo que debería tener cada empresa. Cada mes se compra el 20 % más barato frente a esa estimación y se vende en corto el 20 % más caro.", use: "Es la referencia académica." },
  { id: "B", name: "Traditional Value", kind: "strategy", line: "Referencia sin inteligencia artificial.", how: "El múltiplo justo es la mediana del mercado de cada mes: una empresa es barata si cotiza por debajo. Todo lo demás es igual que en las carteras de IA.", use: "Es el benchmark financiero: lo que la IA tiene que superar." },
  { id: "C", name: "Multi-Multiple Value", kind: "strategy", line: "Combinación de los tres múltiplos.", how: "Junta las señales de P/VC, EV/Activos y EV/Ventas: cada empresa recibe la media de sus tres puestos. Así una cartera no depende de una sola medida de lo barato.", use: "En el estudio se aplicó junto con el conjunto de modelos, así que comparte sus carteras con ML Ensemble." },
  { id: "D", name: "ML Ensemble", kind: "strategy", line: "Consenso entre varios modelos de IA.", how: "Promedia las valoraciones de cuatro modelos (o seis) antes de ordenar las empresas. La señal cambia menos de un mes a otro y se opera menos.", use: "Es la señal principal del estudio, con cuatro modelos y tres múltiplos." },
  { id: "E", name: "Low Turnover", kind: "management", line: "Menor rotación y menos costes.", how: "La misma señal del conjunto de modelos, con reglas que mantienen más tiempo las posiciones: trimestral, solapada, banda 20/40, por valoración y por valoración con revisión anual.", use: "Las alternativas principales son la banda 20/40 y la gestión por valoración." },
  { id: "F", name: "ML Confidence", kind: "analysis", line: "Filtro por desacuerdo entre modelos.", how: "Mide cuánto se separan las valoraciones de los modelos y no compra el tercio en el que más discrepan. Lo demás es la gestión por valoración.", use: "El filtro descarta sobre todo empresas pequeñas y con pérdidas, así que no es una medida pura de confianza." },
  { id: "G", name: "Explainable ML", kind: "analysis", line: "Interpretación de las decisiones mediante SHAP.", how: "Separa cuánto pesa en cada posición pagar un múltiplo bajo y cuánto que el modelo estime uno alto, y qué variables mueven esa estimación.", use: "No es una cartera: se aplica a cualquiera de ellas. Solo el GBM del artículo tiene valores SHAP guardados." },
];

export interface Variant { code: string; who: "four" | "six" | "tv" | "gbm"; what: "all" | Multiple; policy: Policy; w: "ew" | "vw"; legs: "ls" | "long"; home: FamilyId; also?: FamilyId; auxiliary: boolean; study: StudyPortfolio }
/** The family the study gives to each portfolio. The ensemble on three multiples belongs to C and D at once. */
function place(who: Variant["who"], what: Variant["what"], policy: Policy): { home: FamilyId; also?: FamilyId } {
  if (who === "tv") return { home: "B" };
  if (who === "gbm") return { home: "A" };
  if (policy === "DK") return { home: "F" };
  if (what !== "all") return { home: "D" };
  return policy === "A" ? { home: "D", also: "C" } : { home: "E" };
}
export const VARIANTS: Variant[] = Object.entries(PORTFOLIOS.official).map(([code, study]) => {
  const [who, what, policy, w, legs] = code.split("|") as [Variant["who"], Variant["what"], Policy, "ew" | "vw", "ls" | "long"];
  return { code, who, what, policy, w, legs, ...place(who, what, policy), auxiliary: policy === "A_N" || policy === "D_R", study };
});
export const inFamily = (id: FamilyId) => VARIANTS.filter((v) => v.home === id || v.also === id);

export const WHO: Record<Variant["who"], string> = { four: "IA, 4 modelos", six: "IA, 6 modelos", tv: "Valor tradicional", gbm: "GBM del artículo" };
export const WHAT: Record<Variant["what"], string> = { all: "Los tres múltiplos", m2b: MULTIPLES[0].name, v2a: MULTIPLES[1].name, v2s: MULTIPLES[2].name };

export type RoleKey = "principal" | "alternativa" | "academica" | "benchmark" | "desglose" | "exploratoria" | "auxiliar";
export const ROLES: Record<RoleKey, { name: string; what: string }> = {
  principal: { name: "Principal", what: "Señal principal del estudio con la gestión de referencia, la mensual." },
  alternativa: { name: "Principal, gestión alternativa", what: "Señal principal del estudio con una de las dos gestiones alternativas fijadas por el equipo." },
  academica: { name: "Referencia académica", what: "Reproduce la estrategia del artículo de Geertsema y Lu (2023), múltiplo a múltiplo." },
  benchmark: { name: "Benchmark financiero", what: "Valor tradicional, sin IA: lo que la IA tiene que superar." },
  desglose: { name: "Desglose por múltiplo", what: "La señal principal con un solo múltiplo, para saber qué aporta cada uno." },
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
  tv: { name: "Mismas reglas sin IA", short: "Sin IA", what: "La cartera de Valor tradicional con los mismos múltiplos, gestión, ponderación, exposición y costes." },
  D: { name: "Mismas reglas sin el filtro", short: "Sin filtro", what: "La gestión por valoración sin descartar empresas: es la comparación que el estudio fijó por escrito para el filtro." },
  universe: { name: "Universo elegible", short: "Universo", what: "Todas las empresas que podía comprar, con la misma ponderación. Sin costes." },
  market: { name: "Mercado EE. UU. (Fama-French)", short: "Mercado", what: "Factor de mercado de Fama y French más la letra a un mes. Sin costes. No es el S&P 500." },
  hml: { name: "Factor valor (HML) + letras", short: "HML", what: "El factor valor de Fama y French, también Long-Short, más la letra a un mes. Sin costes." },
  bills: { name: "Letras del Tesoro a 1 mes", short: "Letras", what: "Lo que rinde el dinero sin riesgo." },
};
export const BENCH_RULE = "Se fija por las reglas, no por el resultado. Long-Only: el universo elegible con la misma ponderación. Long-Short con IA: las mismas reglas sin IA. Valor tradicional Long-Short: el factor valor (HML). Con filtro: las mismas reglas sin él.";

export const WEIGHTS = { ew: "Equiponderada (EW)", vw: "Ponderada por capitalización (VW)" }, WEIGHT = { ew: "EW", vw: "VW" }, LEGS = { ls: "Long-Short", long: "Long-Only" };
export const variantName = (v: Variant) => `${WHO[v.who]} · ${v.what === "all" ? "tres múltiplos" : WHAT[v.what]} · ${POLICY[v.policy].short}`;
/** With weighting and exposure: what tells it apart from the other three with the same signal and management. */
export const fullName = (v: Variant) => `${variantName(v)} · ${LEGS[v.legs]} · ${WEIGHT[v.w]}`;

/** The exact specification of a portfolio of the study, ready to simulate. */
export function specOf(v: Variant, pm: PMeta): Spec {
  const multiples = v.what === "all" ? ALL : [v.what];
  const models = v.who === "tv" ? [] : v.who === "gbm" ? ["paper"] : pm[v.who];
  return { ...base(pm), signal: { kind: v.who === "tv" ? "tv" : "ia", models, multiples }, policy: v.policy, weighting: v.w, legs: v.legs };
}
