// The seven families of the study and every portfolio of each one, ready to open or compare. The figures are the
// published ones (1990-2019): they need no licensed data, so the catalogue is open even when the simulator is not.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { num, pct, spct } from "../lib/format.ts";
import { FAMILIES, KINDS, LEGS, VARIANTS, WEIGHTS, WHAT, WHO, inFamily, variantName, type Family, type FamilyId, type Kind, type Variant } from "../lib/families.ts";
import { POLICY, POLICY_ORDER, recall, remember, type Policy } from "../lib/portfolios.ts";
import { Loading, Panel, Seg, Tip } from "../ui/parts.tsx";
import type { Exploratory } from "./exploratoryData.ts";

const ICON: Record<FamilyId, ReactNode> = {
  A: <><circle cx="6" cy="6" r="2.2" /><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="12" r="2.6" /><path d="M8 7l7.6 4M8 17l7.6-4" /></>,
  B: <><path d="M12 4v16M7 20h10M5 7h14" /><path d="M5 7l-2.6 6a2.8 2.8 0 0 0 5.2 0zM19 7l-2.6 6a2.8 2.8 0 0 0 5.2 0z" /></>,
  C: <><path d="M12 4l9 4.5-9 4.5-9-4.5z" /><path d="M3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" /></>,
  D: <><circle cx="12" cy="5" r="2.4" /><circle cx="5" cy="19" r="2.4" /><circle cx="12" cy="19" r="2.4" /><circle cx="19" cy="19" r="2.4" /><path d="M12 7.4v9.2M12 11.5H5v5M12 11.5h7v5" /></>,
  E: <><path d="M20 11a8 8 0 0 0-14.3-4L4 9M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.3 4L20 15M20 20v-5h-5" /></>,
  F: <><path d="M12 3l8 3v6c0 4.6-3.3 7.7-8 9-4.7-1.3-8-4.4-8-9V6z" /><path d="M8.6 12l2.4 2.4 4.4-4.6" /></>,
  G: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l5 5M8 13v-2M11 13V8M14 13v-3" /></>,
};
export const FamilyIcon = ({ id }: { id: FamilyId }) => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON[id]}</svg>;

export interface CatalogActions { open: (v: Variant, tab: "simulador" | "composicion" | "operaciones") => void; compare: (codes: string[]) => void; explain: () => void }
const MAX = 6;
const count = (id: FamilyId) => inFamily(id).length;
const tally = (f: Family) => (f.id === "G" ? "Análisis para cualquier cartera" : f.id === "C" ? `${count("C")} carteras, compartidas con ML Ensemble` : `${count(f.id)} carteras`);

export function Catalog({ act, closed, onEvidence }: { act: CatalogActions | null; closed?: string; onEvidence: () => void }) {
  const [pick, setPick] = useState<FamilyId | "all">(() => { const v = recall("familia"); return v === "all" || FAMILIES.some((f) => f.id === v) ? (v as FamilyId | "all") : "D"; });
  const [tray, setTray] = useState<string[]>([]);
  useEffect(() => remember({ familia: pick }), [pick]);
  const flip = (code: string) => setTray((o) => (o.includes(code) ? o.filter((x) => x !== code) : o.length >= MAX ? o : [...o, code]));
  const family = FAMILIES.find((f) => f.id === pick);
  const choose = (id: FamilyId | "all") => { setPick(id); requestAnimationFrame(() => document.getElementById("familia")?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  return (
    <>
      <div className="kinds">
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <section key={k} className={`kind ${k}`}>
            <h2>{KINDS[k].title}</h2><p>{KINDS[k].what}</p>
            <div>{FAMILIES.filter((f) => f.kind === k).map((f) => (
              <button key={f.id} type="button" className="family" aria-pressed={pick === f.id} onClick={() => choose(f.id)}>
                <span className="f-icon"><FamilyIcon id={f.id} /><b>{f.id}</b></span><strong>{f.name}</strong><span>{f.line}</span><small>{tally(f)}</small>
              </button>
            ))}</div>
          </section>
        ))}
      </div>
      <div className="inline all-of"><button type="button" className="ghost" aria-pressed={pick === "all"} onClick={() => choose("all")}>Ver las {VARIANTS.length} carteras del estudio</button><span className="quiet">Se abren con un clic, con sus reglas exactas. Marca hasta {MAX} para compararlas, de una o de varias familias.</span></div>
      <div id="familia" className="anchor">
        {closed && <p className="notice"><b>Las carteras no se pueden abrir ahora.</b> {closed}{closed.endsWith(".") ? "" : "."} Las cifras del estudio sí están disponibles.</p>}
        {family ? <Detail f={family} act={act} tray={tray} flip={flip} onEvidence={onEvidence} /> : <Panel title={`Las ${VARIANTS.length} carteras del estudio`} note="Todas las familias juntas, con sus cifras publicadas de 1990 a 2019."><Table key="all" list={VARIANTS} act={act} tray={tray} flip={flip} families /></Panel>}
      </div>
      {tray.length > 0 && (
        <div className="tray" role="region" aria-label="Carteras para comparar">
          <strong>{tray.length} de {MAX}</strong>
          <div className="chips tight">{tray.map((c) => { const v = VARIANTS.find((x) => x.code === c)!; return <span key={c} className="chip with-x">{variantName(v)}{v.w === "vw" ? " · por capitalización" : ""}{v.legs === "long" ? " · solo compra" : ""}<button type="button" aria-label={`Quitar ${variantName(v)}`} onClick={() => flip(c)}>×</button></span>; })}</div>
          <button type="button" className="primary" disabled={!act || tray.length < 2} onClick={() => act?.compare(tray)}>{tray.length < 2 ? "Marca otra" : "Comparar"}</button>
        </div>
      )}
    </>
  );
}

function Detail({ f, act, tray, flip, onEvidence }: { f: Family; act: CatalogActions | null; tray: string[]; flip: (c: string) => void; onEvidence: () => void }) {
  const list = inFamily(f.id), main = list.filter((v) => !v.auxiliary), aux = list.filter((v) => v.auxiliary);
  return (
    <>
      <section className="panel family-head">
        <span className="f-icon"><FamilyIcon id={f.id} /><b>{f.id}</b></span>
        <div><h2>{f.name}</h2><p>{f.how}</p><p className="quiet">{f.use}</p></div>
        {f.id === "G" ? <button type="button" className="primary" disabled={!act} onClick={() => act?.explain()}>Ver por qué elige la cartera</button> : f.id === "F" && <button type="button" className="ghost" onClick={onEvidence}>Qué mide el filtro</button>}
      </section>
      {f.id === "G" ? (
        <Panel title="Dónde se usa">
          <div className="prose"><div><h3>En una cartera</h3><p>Composición, «Por qué las elige»: cuánto se debe a un precio bajo y cuánto a la estimación, y qué variables la mueven.</p></div><div><h3>En una empresa</h3><p>Pulsa cualquier empresa de una cartera: verás la explicación de su valoración ese mes, y desde ahí la abres en Valorar.</p></div><div><h3>Hasta dónde llega</h3><p>Los valores SHAP son del GBM del artículo. En las carteras de varios modelos son una aproximación, y en Valor tradicional no explican la señal.</p></div></div>
        </Panel>
      ) : <Panel title={aux.length ? `${main.length} carteras, y ${aux.length} auxiliares más abajo` : `Sus ${main.length} carteras`} note={f.id === "C" ? "Son las mismas que en ML Ensemble: varios modelos a la vez que varios múltiplos." : "Cifras publicadas del estudio, de 1990 a 2019 y después de costes. Pulsa una para simularla."}><Table key={f.id} list={main} act={act} tray={tray} flip={flip} /></Panel>}
      {aux.length > 0 && <details className="fold"><summary>{aux.length} carteras auxiliares</summary><p className="quiet aux">Sirven para separar mecanismos, no son propuestas: mensual con tantas empresas como la gestión por valoración, y por valoración con los pesos igualados cada mes.</p><Table list={aux} act={act} tray={tray} flip={flip} /></details>}
      <Earlier id={f.id} />
    </>
  );
}

type Facet = "who" | "what" | "policy" | "w" | "legs";
const FACETS: { k: Facet; t: string; name: (v: string) => string }[] = [
  { k: "who", t: "Señal", name: (v) => WHO[v as Variant["who"]] }, { k: "what", t: "Múltiplos", name: (v) => WHAT[v as Variant["what"]] }, { k: "policy", t: "Gestión", name: (v) => POLICY[v as Policy].name },
  { k: "w", t: "Reparto", name: (v) => WEIGHTS[v as Variant["w"]] }, { k: "legs", t: "Exposición", name: (v) => LEGS[v as Variant["legs"]] },
];
const COLS: { t: string; f: (v: Variant) => number; s: (v: number) => string; help?: string }[] = [
  { t: "Alfa anual", f: (v) => v.study.net, s: spct, help: "Descontados los seis factores de Fama y French y un coste del 0,25 % por dólar operado." }, { t: "t", f: (v) => v.study.t, s: (x) => num(x, 2), help: "Sin corregir por el número de carteras probadas: no sirve para elegir la mejor." },
  { t: "Sharpe", f: (v) => v.study.sharpe, s: (x) => num(x, 2) }, { t: "Rotación", f: (v) => v.study.turnover, s: (x) => pct(x, 0), help: "Parte de la cartera que se renueva al año." },
];

function Table({ list, act, tray, flip, families }: { list: Variant[]; act: CatalogActions | null; tray: string[]; flip: (c: string) => void; families?: boolean }) {
  const [on, setOn] = useState<Partial<Record<Facet, string>>>({});
  const [sort, setSort] = useState<{ k: number; asc: boolean } | null>(null);
  const rank = (v: Variant) => ["four", "gbm", "tv", "six"].indexOf(v.who) * 1000 + ["all", "m2b", "v2a", "v2s"].indexOf(v.what) * 100 + POLICY_ORDER.indexOf(v.policy) * 4 + (v.legs === "ls" ? 0 : 2) + (v.w === "ew" ? 0 : 1);
  const shown = list.filter((v) => FACETS.every(({ k }) => !on[k] || v[k] === on[k])).sort((a, b) => (sort ? (COLS[sort.k].f(a) - COLS[sort.k].f(b)) * (sort.asc ? 1 : -1) : rank(a) - rank(b)));
  const facets = FACETS.map((f) => ({ ...f, values: [...new Set(list.map((v) => v[f.k] as string))] })).filter((f) => f.values.length > 1);
  return (
    <>
      {facets.length > 0 && <div className="narrow facets">{facets.map((f) => f.values.length <= 2 && f.k !== "who"
        ? <Seg key={f.k} label={f.t} value={on[f.k] ?? ""} onChange={(v) => setOn({ ...on, [f.k]: v || undefined })} options={[{ v: "", t: "Todas" }, ...f.values.map((v) => ({ v, t: f.name(v) }))]} />
        : <select key={f.k} aria-label={f.t} value={on[f.k] ?? ""} onChange={(e) => setOn({ ...on, [f.k]: e.target.value || undefined })}><option value="">{f.t}: todo</option>{f.values.map((v) => <option key={v} value={v}>{f.name(v)}</option>)}</select>)}
        <span className="quiet">{shown.length} de {list.length}</span></div>}
      <div className="scroll"><table className="data tight catalog">
        <thead><tr><th scope="col"><span className="sr">Comparar</span></th><th scope="col">Cartera</th>{families && <th scope="col">Familia</th>}<th scope="col">Reparto</th><th scope="col">Exposición</th>{COLS.map((c, k) => <th key={c.t} scope="col" className="n" aria-sort={sort?.k === k ? (sort.asc ? "ascending" : "descending") : undefined}><button type="button" onClick={() => setSort((o) => ({ k, asc: o?.k === k ? !o.asc : false }))}>{c.t}{sort?.k === k ? (sort.asc ? " ↑" : " ↓") : ""}</button>{c.help && <Tip text={c.help} />}</th>)}<th scope="col">Abrir en</th></tr></thead>
        <tbody>{shown.map((v) => (
          <tr key={v.code} className={v.study.role.startsWith("principal, gestión de") ? "main" : undefined}>
            <td><input type="checkbox" aria-label={`Comparar ${variantName(v)}`} checked={tray.includes(v.code)} disabled={!tray.includes(v.code) && tray.length >= MAX} onChange={() => flip(v.code)} /></td>
            <td><button type="button" className="text" disabled={!act} onClick={() => act?.open(v, "simulador")}>{variantName(v)}</button>{v.study.role !== "exploratoria" && <small>{v.study.role.charAt(0).toUpperCase() + v.study.role.slice(1)}</small>}</td>
            {families && <td className="fam">{[v.home, v.also].filter(Boolean).sort().map((id) => FAMILIES.find((f) => f.id === id)!.name).join(" y ")}</td>}
            <td className="how">{WEIGHTS[v.w]}</td><td className="how">{LEGS[v.legs]}</td>{COLS.map((c) => <td key={c.t} className="n" data-t={c.t}>{c.s(c.f(v))}</td>)}
            <td className="go"><button type="button" className="text" disabled={!act} onClick={() => act?.open(v, "simulador")}>Simulador</button><button type="button" className="text" disabled={!act} onClick={() => act?.open(v, "composicion")}>Composición</button><button type="button" className="text" disabled={!act} onClick={() => act?.open(v, "operaciones")}>Operaciones</button></td>
          </tr>
        ))}</tbody>
      </table></div>
      {!shown.length && <p className="empty">Ninguna cartera del estudio tiene esa combinación.</p>}
    </>
  );
}

// ---- the 660 earlier specifications: results only -----------------------------------------------------
const MODELS: Record<string, string> = { "GBM paper (L2)": "GBM del artículo", "GBM tuned (M6a)": "GBM ajustado", benchmark: "Referencia del artículo", "GBM L1": "GBM con pérdida L1", consensus_rank: "Consenso por puesto", consensus_votes: "Consenso por votos" };
const MULT: Record<string, string> = { lnm2b: WHAT.m2b, lnv2a: WHAT.v2a, lnv2s: WHAT.v2s, combined: "Los tres", BL_m2b: `${WHAT.m2b}, regresión BL`, BL_v2a: `${WHAT.v2a}, regresión BL`, BL_v2s: `${WHAT.v2s}, regresión BL`, IND_m2b: `${WHAT.m2b}, media del sector`, IND_v2a: `${WHAT.v2a}, media del sector`, IND_v2s: `${WHAT.v2s}, media del sector`, RRV: "Regresión RRV" };
const DESIGN: [RegExp, string][] = [[/^Q5-Q1( benchmark)?$/, "Quintiles extremos"], [/long-only Q5/, "Solo las baratas"], [/long-only Q1/, "Solo las caras"], [/^terciles.*/, "Terciles extremos"], [/^deciles.*/, "Deciles extremos"], [/^top-k minus bottom-k k=(\d+)/, "Las $1 más baratas y más caras"],
  [/^sector-neutral (\w+)/, "Neutral por sector ($1)"], [/^by sector (\w+) sector=(.*)/, "Solo un sector ($1: $2)"], [/^size x eps size_group=(\d)/, "Tercio de tamaño $1"], [/^value \+ quality Q5-Q1/, "Valor y calidad"], [/^value \+ quality /, "Valor y calidad, "], [/^horizon hold=(\d+)/, "Mantener $1 meses"], [/^rebalancing quarterly/, "Revisión trimestral"], [/^rebalancing annual/, "Revisión anual"]];
const design = (t: string) => DESIGN.reduce((s, [a, b]) => s.replace(a, b), t);

function Earlier({ id }: { id: FamilyId }) {
  const [open, setOpen] = useState(false), [rows, setRows] = useState<Exploratory[] | null>(null), [page, setPage] = useState(0), [text, setText] = useState("");
  useEffect(() => { if (open && !rows) void import("./exploratoryData.ts").then((m) => setRows(m.EXPLORATORY)); }, [open, rows]);
  useEffect(() => setPage(0), [id, text]);
  const mine = useMemo(() => (rows ?? []).filter((r) => r[0] === id).map((r) => ({ r, name: design(r[1]), who: MODELS[r[2]] ?? r[2], what: MULT[r[3]] ?? r[3] })), [rows, id]);
  if (id === "F" || id === "G") return null;
  const hit = mine.filter((x) => `${x.name} ${x.who} ${x.what}`.toLowerCase().includes(text.trim().toLowerCase())), size = 15;
  return (
    <details className="fold" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Variantes exploratorias anteriores, solo resultados</summary>
      <p className="quiet aux">Son del catálogo congelado, que se calculó con otro motor y otras reglas. Aquí se consultan sus cifras publicadas; no se pueden simular ni tienen posiciones guardadas en la web. No elijas por ellas: con tantas probadas, alguna sale bien por azar.</p>
      {open && !rows && <Loading />}
      {rows && (
        <>
          <div className="narrow"><input aria-label="Buscar variante" placeholder="Modelo, múltiplo o diseño" value={text} onChange={(e) => setText(e.target.value)} /><span className="quiet">{hit.length} variantes</span></div>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Diseño</th><th scope="col">Señal</th><th scope="col">Múltiplo</th><th scope="col">Reparto</th><th scope="col">Exposición</th><th scope="col" className="n">Alfa antes de costes</th><th scope="col" className="n">Alfa</th><th scope="col" className="n">t</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Rotación</th></tr></thead>
            <tbody>{hit.slice(page * size, (page + 1) * size).map(({ r, name, who, what }, i) => <tr key={i}><td>{name}</td><td>{who}</td><td>{what}</td><td>{WEIGHTS[r[4] as "ew"]}</td><td>{{ "largo-corto": "Compra y corto", "solo largo": "Solo compra", "solo caras": "Solo las caras" }[r[5]] ?? r[5]}</td><td className="n">{spct(r[6])}</td><td className="n">{spct(r[7])}</td><td className="n">{num(r[8], 2)}</td><td className="n">{num(r[9], 2)}</td><td className="n">{pct(r[10], 0)}</td></tr>)}</tbody></table></div>
          {hit.length > size && <div className="pager"><button type="button" className="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button><span>{page * size + 1} a {Math.min(hit.length, (page + 1) * size)} de {hit.length}</span><button type="button" className="ghost" disabled={(page + 1) * size >= hit.length} onClick={() => setPage(page + 1)}>Siguiente</button></div>}
        </>
      )}
    </details>
  );
}
