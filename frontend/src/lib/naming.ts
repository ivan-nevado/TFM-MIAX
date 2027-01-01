// How a portfolio is called everywhere: the official name of its family and, under it, what it is made of.
import { MULTIPLES } from "../engine/catalog.ts";
import { FAMILIES, LEGS, STUDY_MODELS, WEIGHT, WEIGHTS, familyOf, type Variant } from "./families.ts";
import { ALL, MODEL, POLICY, type Spec } from "./portfolios.ts";

/** The rules that identify a portfolio, whether it comes from the catalogue or from the simulator. */
export type Rules = Pick<Spec, "signal" | "policy" | "weighting" | "legs" | "months" | "filter">;
export const rulesOf = (v: Variant): Rules => ({ signal: { kind: v.who === "tv" ? "tv" : "ia", models: STUDY_MODELS[v.who], multiples: v.what === "all" ? ALL : [v.what] }, policy: v.policy, weighting: v.w, legs: v.legs, months: 3, filter: false });

export const familyName = (r: Rules) => FAMILIES.find((f) => f.id === familyOf({ models: r.signal.kind === "tv" ? 0 : r.signal.models.length, multiples: r.signal.multiples.length, policy: r.policy, filter: r.filter }).home)!.name;
export const modelName = (id: string) => MODEL[id]?.name ?? id;
export const modelsText = (r: Rules) => (r.signal.kind === "tv" ? "Mediana del mercado (sin IA)" : r.signal.models.length === 1 ? modelName(r.signal.models[0]) : `Ensemble de ${r.signal.models.length} modelos`);
export const multiplesText = (r: Rules) => ALL.filter((k) => r.signal.multiples.includes(k)).map((k) => MULTIPLES[ALL.indexOf(k)].name).join(", ").replace(/, ([^,]*)$/, " y $1");
export const policyText = (r: Rules) => `${r.policy === "B" ? `Solapada, ${r.months} meses` : POLICY[r.policy].name}${r.filter ? ", con filtro de confianza" : ""}`;

export const setupOf = (r: Rules): { t: string; short: string; full: string }[] => [
  { t: "Señal", short: modelsText(r), full: r.signal.kind === "ia" && r.signal.models.length > 1 ? `${modelsText(r)}: ${r.signal.models.map(modelName).join(", ")}` : modelsText(r) },
  { t: "Múltiplos", short: multiplesText(r), full: multiplesText(r) },
  { t: "Gestión", short: policyText(r), full: policyText(r) },
  { t: "Ponderación", short: WEIGHT[r.weighting], full: WEIGHTS[r.weighting] },
  { t: "Exposición", short: LEGS[r.legs], full: LEGS[r.legs] },
];
/** Everything in one line, for what has no room for a second one: labels for screen readers and tooltips. */
export const fullName = (r: Rules) => [familyName(r), ...setupOf(r).map((x) => x.short)].join(" · ");
/** What a saved portfolio is called if nobody writes another name. */
export const saveName = (r: Rules) => [familyName(r), policyText(r), LEGS[r.legs], WEIGHT[r.weighting]].join(" · ");

/** Names for a chart with several portfolios: the family and only what tells it apart from the others on screen. */
export function distinct(list: Rules[]): string[] {
  const names = list.map((r) => {
    const mine = familyName(r), peers = list.filter((x) => familyName(x) === mine), mix = (x: Rules) => `${x.signal.kind}${[...x.signal.models].sort()}`;
    const vary = (f: (x: Rules) => string, among: Rules[]) => among.some((x) => f(x) !== f(r));
    return [mine, ...(vary(mix, peers) ? [modelsText(r)] : []), ...(vary(multiplesText, peers) ? [r.signal.multiples.length === 3 ? "tres múltiplos" : multiplesText(r)] : []), ...(vary(policyText, peers) ? [policyText(r)] : []),
      ...(vary((x) => x.legs, list) ? [LEGS[r.legs]] : []), ...(vary((x) => x.weighting, list) ? [WEIGHT[r.weighting]] : [])].join(" · ");
  });
  return names.map((n, i) => { const k = names.slice(0, i).filter((x) => x === n).length; return k ? `${n} (${k + 1})` : n; });
}
