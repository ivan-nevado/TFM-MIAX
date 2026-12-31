// The seven families of the study and every portfolio of each one, ready to open or compare. The figures are the
// published ones (1990-2019): they need no licensed data, so the catalogue is open even when the simulator is not.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { COLS, GROUPS, PRESET, pts, sure, versus } from "../lib/columns.ts";
import { num, pct, spct } from "../lib/format.ts";
import { BENCH, BENCH_RULE, FAMILIES, KINDS, LEGS, ROLES, VARIANTS, WEIGHT, WEIGHTS, WHAT, WHO, fullName, headline, inFamily, isReference, roleOf, variantName, type Family, type FamilyId, type Kind, type RoleKey, type Variant } from "../lib/families.ts";
import { POLICY, POLICY_ORDER, TERMS, recall, remember, type Benchmark, type Policy } from "../lib/portfolios.ts";
import { Loading, Panel, Seg, Tip } from "../ui/parts.tsx";
import type { Exploratory } from "./exploratoryData.ts";
import { PORTFOLIOS } from "./portfolioData.ts";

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
interface Shared { act: CatalogActions | null; tray: string[]; flip: (code: string) => void }
const MAX = 6, FIRST = 12, REFS = VARIANTS.filter(isReference).length;
const EARLIER = PORTFOLIOS.catalog.reduce((s, c) => s + c.n, 0);
const count = (id: FamilyId) => inFamily(id).length;
const tally = (f: Family) => (f.id === "G" ? "Análisis para cualquier cartera" : f.id === "C" ? `${count("C")} configuraciones, compartidas con ML Ensemble` : `${count(f.id)} configuraciones`);

export function Catalog({ act, closed, onEvidence }: { act: CatalogActions | null; closed?: string; onEvidence: () => void }) {
  const [pick, setPick] = useState<FamilyId | "all">(() => { const v = recall("familia"); return v === "all" || FAMILIES.some((f) => f.id === v) ? (v as FamilyId | "all") : "D"; });
  const [tray, setTray] = useState<string[]>([]);
  useEffect(() => remember({ familia: pick }), [pick]);
  const flip = (code: string) => setTray((o) => (o.includes(code) ? o.filter((x) => x !== code) : o.length >= MAX ? o : [...o, code]));
  const family = FAMILIES.find((f) => f.id === pick), shared: Shared = { act, tray, flip };
  const choose = (id: FamilyId | "all") => { setPick(id); requestAnimationFrame(() => document.getElementById("familia")?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  return (
    <>
      <Conventions />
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
      <div className="inline all-of"><button type="button" className="ghost" aria-pressed={pick === "all"} onClick={() => choose("all")}>Ver todas las familias juntas</button><span className="quiet">{VARIANTS.length} configuraciones, {REFS} de ellas de referencia.</span></div>
      <div id="familia" className="anchor">
        {closed && <p className="notice"><b>Las carteras no se pueden abrir ahora.</b> {closed}{closed.endsWith(".") ? "" : "."} Las cifras del estudio sí están disponibles.</p>}
        {family ? <Detail key={family.id} f={family} {...shared} onEvidence={onEvidence} />
          : <><Panel title="Todas las familias" note={`Se muestran las ${REFS} de referencia. Quita el filtro de papel para ver las ${VARIANTS.length}.`}><Table list={VARIANTS} {...shared} families /></Panel><Earlier id="all" /></>}
      </div>
      {tray.length > 0 && (
        <div className="tray" role="region" aria-label="Carteras para comparar">
          <strong>{tray.length} de {MAX}</strong>
          <div className="chips tight">{tray.map((c) => { const name = fullName(VARIANTS.find((x) => x.code === c)!); return <span key={c} className="chip with-x">{name}<button type="button" aria-label={`Quitar ${name}`} onClick={() => flip(c)}>×</button></span>; })}</div>
          <button type="button" className="primary" disabled={!act || tray.length < 2} onClick={() => act?.compare(tray)}>{tray.length < 2 ? "Marca otra" : "Comparar"}</button>
        </div>
      )}
    </>
  );
}

/** What every figure of the page shares, and the three questions that must not be mixed. */
function Conventions() {
  const facts = [["Periodo", "Feb 1990 a dic 2019", "359 meses"], ["Costes", "0,25 % por dólar negociado", "sin préstamo de acciones ni impuestos"], ["Capital", "Rinde la letra a 1 mes", "incluida en la rentabilidad"], ["Alfa", "Seis factores de Fama y French", "Newey-West, 3 retardos"], ["Estado", "Preliminar", "casi sin empresas que quebraran"]];
  return (
    <section className="conventions">
      <dl>{facts.map(([t, v, n]) => <div key={t}><dt>{t}</dt><dd>{v}<small>{n}</small></dd></div>)}</dl>
      <details><summary>Cómo leer las cifras</summary>
        <div className="prose reads">
          <div><h3>¿Cuánto ganó? Rentabilidad absoluta</h3><p>La rentabilidad anualizada, la volatilidad y el máximo drawdown son de toda la cuenta. Una cartera Long-Only gana en buena parte porque la bolsa subió: por eso no se compara con una Long-Short.</p></div>
          <div><h3>¿Fue por la estrategia? Alfa</h3><p>Es lo que queda después de descontar el mercado y otros cinco factores conocidos. Una cartera puede ganar mucho sin tener alfa.</p></div>
          <div><h3>¿Pudo ser azar? Significación</h3><p>El estadístico t compara el alfa con su margen de error. Con {VARIANTS.length} carteras, unas {num(VARIANTS.length * 0.05)} pasarían de 1,96 en valor absoluto solo por azar si fueran independientes. Las pruebas corregidas están en Evidencia.</p></div>
        </div>
        <p className="quiet"><b>Benchmark.</b> {BENCH_RULE} La diferencia es la resta de las dos rentabilidades anualizadas, en puntos porcentuales (pp). El universo, el mercado y los factores no pagan costes; las carteras de Valor tradicional sí.</p>
        <p className="quiet"><b>Impacto de costes.</b> Rentabilidad anualizada antes de costes menos la de después.</p>
      </details>
    </section>
  );
}

function Detail({ f, act, tray, flip, onEvidence }: { f: Family; onEvidence: () => void } & Shared) {
  const list = inFamily(f.id), top = headline(f.id);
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
      ) : (
        <>
          <References list={top} act={act} tray={tray} flip={flip} />
          <Panel title="Todas las configuraciones" note={f.id === "C" ? "Son las mismas que en ML Ensemble: varios modelos a la vez que varios múltiplos." : `Las ${list.length} de la familia, con sus cifras del estudio después de costes.`}><Table list={list} act={act} tray={tray} flip={flip} /></Panel>
          <Earlier id={f.id} />
        </>
      )}
    </>
  );
}

// ---- the strategies that come first, one card each -------------------------------------------------------
function References({ list, ...shared }: { list: Variant[] } & Shared) {
  const [w, setW] = useState<"ew" | "vw">("ew"), shown = list.filter((v) => v.w === w), test = !list.some(isReference);
  return (
    <section className="references">
      <header><div><h2>{test ? "Contraste fijado por escrito" : shown.length === 1 ? "Estrategia de referencia" : "Estrategias de referencia"}</h2><p>{test ? "Esta familia no tiene cartera de referencia. El estudio fijó una comparación: la gestión por valoración con filtro y sin él." : "Por su papel en el estudio, no por su resultado. Ese papel se fijó cuando ya se conocían los resultados anteriores."}</p></div>
        <Seg label="Ponderación" value={w} onChange={setW} options={[{ v: "ew", t: WEIGHTS.ew }, { v: "vw", t: WEIGHTS.vw }]} /></header>
      <div className={`cards n${Math.min(4, shown.length)}`}>{shown.map((v) => <Card key={v.code} v={v} {...shared} />)}</div>
    </section>
  );
}

function Card({ v, act, tray, flip }: { v: Variant } & Shared) {
  const s = v.study, b = BENCH[s.benchmark], on = tray.includes(v.code), role = roleOf(v), gap = versus(v);
  const line = (t: string, value: string, help?: string, tone?: string) => <div key={t}><dt>{t}{help && <Tip text={help} />}</dt><dd className={tone}>{value}</dd></div>;
  return (
    <article className="strategy-card">
      <header><span className={`role ${role}`} title={ROLES[role].what}>{ROLES[role].name}</span><h3>{WHO[v.who]}</h3><p>{v.what === "all" ? "Tres múltiplos" : WHAT[v.what]} · {POLICY[v.policy].name} · {LEGS[v.legs]}</p></header>
      <section><h4>Rentabilidad absoluta y riesgo</h4><p className="lead"><strong>{spct(s.cagr)}</strong> al año<Tip text={TERMS.cagr} /></p>
        <dl>{line("Volatilidad", pct(s.vol), TERMS.vol)}{line("Máx. drawdown", pct(s.drawdown), TERMS.drawdown)}{line("Sharpe", num(s.sharpe, 2), TERMS.sharpe)}</dl></section>
      <section><h4>Frente a su benchmark</h4><dl>{line(b.name, spct(s.refs[s.benchmark]![0]), b.what)}{line("Diferencia", pts(gap), "Resta de las dos rentabilidades anualizadas. No indica si es significativa: está en la ficha de la tabla.", gap >= 0 ? "up" : "down")}</dl></section>
      <section><h4>Alfa y significación</h4><dl>{line("Alfa anual", spct(s.net), TERMS.alpha, s.net >= 0 ? "up" : "down")}{line("Estadístico t", num(s.t, 2), TERMS.t)}</dl><p className={`sig ${sure(v) ? "yes" : ""}`}>{sure(v) ? "Distinto de cero al 5 %, sin corregir" : "No se distingue de cero"}</p></section>
      <section><h4>Costes</h4><dl>{line("Impacto anual", pts(-s.costs), "Rentabilidad anualizada que se pierde por operar, a 0,25 % por dólar negociado.")}{line("Rotación anual", pct(s.turnover, 0), TERMS.rotation)}</dl></section>
      <footer><button type="button" className="primary" disabled={!act} onClick={() => act?.open(v, "simulador")}>Simulador</button><button type="button" className="ghost" disabled={!act} onClick={() => act?.open(v, "composicion")}>Composición</button><button type="button" className="ghost" disabled={!act} onClick={() => act?.open(v, "operaciones")}>Operaciones</button><button type="button" className="ghost" aria-pressed={on} disabled={!act || (!on && tray.length >= MAX)} onClick={() => flip(v.code)}>{on ? "En el comparador" : "Comparar"}</button></footer>
    </article>
  );
}

// ---- every configuration ---------------------------------------------------------------------------------
type Facet = "w" | "legs" | "policy" | "who" | "what" | "role";
const FACETS: { k: Facet; t: string; more?: boolean; get: (v: Variant) => string; name: (v: string) => string }[] = [
  { k: "w", t: "Ponderación", get: (v) => v.w, name: (v) => WEIGHTS[v as Variant["w"]] }, { k: "legs", t: "Exposición", get: (v) => v.legs, name: (v) => LEGS[v as Variant["legs"]] }, { k: "policy", t: "Gestión", get: (v) => v.policy, name: (v) => POLICY[v as Policy].name },
  { k: "who", t: "Señal", more: true, get: (v) => v.who, name: (v) => WHO[v as Variant["who"]] }, { k: "what", t: "Múltiplos", more: true, get: (v) => v.what, name: (v) => WHAT[v as Variant["what"]] },
  { k: "role", t: "Papel", more: true, get: roleOf, name: (v) => (v === "reference" ? "De referencia" : ROLES[v as RoleKey].name) },
];
const PLACES = [["simulador", "Simulador", <path key="a" d="M4 19V5M4 19h16M7.5 15l4-4.5 3 2.5L20 7" />], ["composicion", "Composición histórica", <path key="b" d="M12 3a9 9 0 1 0 9 9h-9z M15 3.5A9 9 0 0 1 20.5 9H15z" />], ["operaciones", "Operaciones", <path key="c" d="M7 4v14m0 0l-3.5-3.5M7 18l3.5-3.5M17 20V6m0 0l-3.5 3.5M17 6l3.5 3.5" />]] as const;
/** The order of the study: its role, then signal, multiples, management, exposure and weighting. Never the result. */
const rank = (v: Variant) => Object.keys(ROLES).indexOf(roleOf(v)) * 1e5 + ["four", "gbm", "tv", "six"].indexOf(v.who) * 1e4 + ["all", "m2b", "v2a", "v2s"].indexOf(v.what) * 1e3 + POLICY_ORDER.indexOf(v.policy) * 10 + (v.legs === "ls" ? 0 : 2) + (v.w === "ew" ? 0 : 1);

function Table({ list, act, tray, flip, families }: { list: Variant[]; families?: boolean } & Shared) {
  const first = families ? REFS : FIRST;
  const [on, setOn] = useState<Partial<Record<Facet, string>>>(families ? { role: "reference" } : {});
  const [ids, setIds] = useState<string[]>(() => { const v = (recall("columnas") ?? "").split(".").filter((k) => COLS.some((c) => c.id === k)); return v.length ? v : PRESET[0].ids; });
  const [sort, setSort] = useState<{ id: string; asc: boolean } | null>(null), [aux, setAux] = useState(false), [every, setEvery] = useState(false), [open, setOpen] = useState<string | null>(null);
  useEffect(() => remember({ columnas: ids.join(".") === PRESET[0].ids.join(".") ? null : ids.join(".") }), [ids]);
  const cols = COLS.filter((c) => ids.includes(c.id)), by = COLS.find((c) => c.id === sort?.id), hidden = list.filter((v) => v.auxiliary).length;
  const pool = list.filter((v) => aux || !v.auxiliary), fits = (v: Variant, f: (typeof FACETS)[number]) => !on[f.k] || (on[f.k] === "reference" ? isReference(v) : f.get(v) === on[f.k]);
  const found = pool.filter((v) => FACETS.every((f) => fits(v, f))).sort((a, b) => (sort && by ? (by.f(a) - by.f(b)) * (sort.asc ? 1 : -1) : rank(a) - rank(b)));
  const shown = every || found.length <= first + 2 ? found : found.slice(0, first);
  const facets = FACETS.map((f) => ({ ...f, values: [...(f.k === "role" && pool.some(isReference) ? ["reference"] : []), ...new Set(pool.map(f.get))] })).filter((f) => f.values.length > (f.k === "role" ? 2 : 1));
  const select = (f: (typeof facets)[number]) => <select key={f.k} aria-label={f.t} value={on[f.k] ?? ""} onChange={(e) => setOn({ ...on, [f.k]: e.target.value || undefined })}><option value="">{f.t}: {f.k === "legs" || f.k === "w" ? "todas" : f.k === "policy" || f.k === "who" ? "cualquiera" : "todos"}</option>{f.values.map((v) => <option key={v} value={v}>{f.name(v)}</option>)}</select>;
  const extra = facets.filter((f) => f.more), used = extra.some((f) => on[f.k]) || aux, spans = GROUPS.map((g) => ({ g, n: cols.filter((c) => c.g === g).length })).filter((x) => x.n);
  const reset = () => { setOn({}); setAux(false); };
  return (
    <>
      <div className="narrow facets">{facets.filter((f) => !f.more).map(select)}{(FACETS.some((f) => on[f.k]) || aux) && <button type="button" className="text" onClick={reset}>Quitar filtros</button>}<span className="quiet">{found.length} de {list.length}</span></div>
      {(extra.length > 0 || hidden > 0) && <details className="inner more-facets" open={used || undefined}><summary>Más filtros</summary><div className="narrow">{extra.map(select)}{hidden > 0 && <label className="check"><input type="checkbox" checked={aux} onChange={(e) => setAux(e.target.checked)} /><span>Incluir {hidden} auxiliares <Tip text="Separan mecanismos, no son propuestas: mensual con tantas empresas como la gestión por valoración, y por valoración con los pesos igualados cada mes." /></span></label>}</div></details>}
      <div className="columns"><span className="quiet">Columnas</span><div className="seg-scroll"><Seg label="Columnas" value={PRESET.findIndex((p) => p.ids.join() === ids.join())} onChange={(k) => setIds(PRESET[k].ids)} options={PRESET.map((p, v) => ({ v, t: p.t }))} /></div>
        <details className="picker"><summary className="ghost">Personalizar</summary><div>{GROUPS.map((g) => <fieldset key={g}><legend>{g}</legend>{COLS.filter((c) => c.g === g).map((c) => <label key={c.id} className="check"><input type="checkbox" checked={ids.includes(c.id)} disabled={ids.length === 1 && ids[0] === c.id} onChange={() => setIds(COLS.filter((x) => (x.id === c.id ? !ids.includes(c.id) : ids.includes(x.id))).map((x) => x.id))} /><span>{c.t}</span></label>)}</fieldset>)}</div></details>
        <select className="small-only" aria-label="Ordenar" value={sort?.id ?? ""} onChange={(e) => setSort(e.target.value ? { id: e.target.value, asc: false } : null)}><option value="">Orden del estudio</option>{cols.map((c) => <option key={c.id} value={c.id}>{c.t}, de mayor a menor</option>)}</select></div>
      {sort && by && <p className="quiet sorted">Ordenadas por {by.t.toLowerCase()}. Sirve para consultar, no para elegir: la primera de una lista larga lo es en parte por azar. <button type="button" className="text" onClick={() => setSort(null)}>Volver al orden del estudio</button></p>}
      <div className="scroll"><table className="data tight catalog">
        <thead><tr className="groups"><td colSpan={families ? 5 : 4} />{spans.map((x) => <th key={x.g} scope="colgroup" colSpan={x.n}>{x.g}</th>)}<td /></tr>
          <tr><th scope="col"><span className="sr">Comparar</span></th><th scope="col">Cartera</th>{families && <th scope="col">Familia</th>}<th scope="col">Pond.<Tip text={TERMS.weighting} /></th><th scope="col">Exposición<Tip text={TERMS.exposure} /></th>{cols.map((c) => <th key={c.id} scope="col" className="n" aria-sort={sort?.id === c.id ? (sort.asc ? "ascending" : "descending") : undefined}><button type="button" onClick={() => setSort((o) => ({ id: c.id, asc: o?.id === c.id ? !o.asc : false }))}>{c.t}{sort?.id === c.id ? (sort.asc ? " ↑" : " ↓") : ""}</button><Tip text={c.help} /></th>)}<th scope="col">Abrir</th></tr></thead>
        <tbody>{shown.map((v) => { const role = roleOf(v), name = variantName(v); return (
          <Fragment key={v.code}>
            <tr className={isReference(v) ? "main" : undefined}>
              <td className="tick"><input type="checkbox" aria-label={`Comparar ${fullName(v)}`} checked={tray.includes(v.code)} disabled={!act || (!tray.includes(v.code) && tray.length >= MAX)} onChange={() => flip(v.code)} /></td>
              <td className="what"><button type="button" className="text" aria-expanded={open === v.code} title="Ver la ficha" onClick={() => setOpen(open === v.code ? null : v.code)}>{name}<i aria-hidden="true">{open === v.code ? "−" : "+"}</i></button>{role !== "exploratoria" && <small title={ROLES[role].what}>{ROLES[role].name}</small>}</td>
              {families && <td className="fam">{[v.home, v.also].filter(Boolean).sort().map((id) => FAMILIES.find((f) => f.id === id)!.name).join(" y ")}</td>}
              <td className="how" title={WEIGHTS[v.w]}>{WEIGHT[v.w]}</td><td className="how">{LEGS[v.legs]}</td>
              {cols.map((c) => { const x = c.f(v); return <td key={c.id} className={`n ${c.tone ? (x >= 0 ? "up" : "down") : ""}`} data-t={c.t}>{c.id === "t" && sure(v) ? <b>{c.s(x)}</b> : c.s(x)}{c.id === "bench" && <small>{BENCH[v.study.benchmark].short}</small>}</td>; })}
              <td className="go">{PLACES.map(([to, t, icon]) => <button key={to} type="button" className="icon" aria-label={`${t}: ${fullName(v)}`} title={t} disabled={!act} onClick={() => act?.open(v, to)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg></button>)}</td>
            </tr>
            {open === v.code && <tr className="detail"><td colSpan={cols.length + (families ? 6 : 5)}><Sheet v={v} act={act} /></td></tr>}
          </Fragment>
        ); })}</tbody>
      </table></div>
      {!found.length && <p className="empty">Ninguna cartera del estudio tiene esa combinación.</p>}
      {found.length > shown.length && <button type="button" className="ghost wide-button" onClick={() => setEvery(true)}>Ver las {found.length}</button>}
      <p className="quiet">En negrita, los estadísticos t de 1,96 o más en valor absoluto, sin corregir. Pulsa un nombre para ver su ficha.</p>
    </>
  );
}

/** One configuration against everything it can be measured with. */
function Sheet({ v, act }: { v: Variant; act: CatalogActions | null }) {
  const s = v.study, order = (Object.keys(s.refs) as Benchmark[]).sort((a, b) => Number(b === s.benchmark) - Number(a === s.benchmark));
  const same = order.map((k) => (k === "tv" ? v.code.replace(/^[^|]+/, "tv") : k === "D" ? v.code.replace("|DK|", "|D|") : "")).find((c) => c && c !== v.code && VARIANTS.some((x) => x.code === c));
  return (
    <div className="detail-body">
      <div><p>{POLICY[v.policy].what} {ROLES[roleOf(v)].what}</p>
        <p><b>Alfa anual {spct(s.net)}</b>, con intervalo del 95 % de {spct(s.lo)} a {spct(s.hi)} (t = {num(s.t, 2)}, p = {num(s.p, 3)}, sin corregir). Antes de costes, {spct(s.gross)}. Beta de mercado, {num(s.beta, 2)}.</p>
        <div className="inline"><button type="button" className="primary" disabled={!act} onClick={() => act?.open(v, "simulador")}>Abrir en el simulador</button>{same && <button type="button" className="ghost" disabled={!act} onClick={() => act?.compare([v.code, same])}>Comparar con su equivalente {same.startsWith("tv") ? "sin IA" : "sin filtro"}</button>}</div></div>
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Referencia</th><th scope="col" className="n">Rentabilidad anualizada</th><th scope="col" className="n">Volatilidad</th><th scope="col" className="n">Máx. drawdown</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Diferencia</th><th scope="col" className="n">Diferencia media<Tip text="Media mensual de la diferencia, por doce y sin componer. El estadístico t es el de esta media." /></th><th scope="col" className="n">t</th></tr></thead>
        <tbody>{order.map((k) => { const [cagr, vol, dd, sharpe, mean, t] = s.refs[k]!; return <tr key={k}><td>{BENCH[k].name}<Tip text={BENCH[k].what} />{k === s.benchmark && <small>Su benchmark</small>}</td><td className="n">{spct(cagr)}</td><td className="n">{pct(vol)}</td><td className="n">{pct(dd)}</td><td className="n">{sharpe == null ? "–" : num(sharpe, 2)}</td><td className="n">{pts(s.cagr - cagr)}</td><td className="n">{pts(mean)}</td><td className="n">{num(t, 2)}</td></tr>; })}</tbody></table></div>
    </div>
  );
}

// ---- the 660 earlier specifications: results only -----------------------------------------------------
const MODELS: Record<string, string> = { "GBM paper (L2)": "GBM del artículo", "GBM tuned (M6a)": "GBM ajustado", benchmark: "Referencia del artículo", "GBM L1": "GBM con pérdida L1", consensus_rank: "Consenso por puesto", consensus_votes: "Consenso por votos" };
const MULT: Record<string, string> = { lnm2b: WHAT.m2b, lnv2a: WHAT.v2a, lnv2s: WHAT.v2s, combined: "Los tres", BL_m2b: `${WHAT.m2b}, regresión BL`, BL_v2a: `${WHAT.v2a}, regresión BL`, BL_v2s: `${WHAT.v2s}, regresión BL`, IND_m2b: `${WHAT.m2b}, media del sector`, IND_v2a: `${WHAT.v2a}, media del sector`, IND_v2s: `${WHAT.v2s}, media del sector`, RRV: "Regresión RRV" };
const DESIGN: [RegExp, string][] = [[/^Q5-Q1( benchmark)?$/, "Quintiles extremos"], [/long-only Q5/, "Solo las baratas"], [/long-only Q1/, "Solo las caras"], [/^terciles.*/, "Terciles extremos"], [/^deciles.*/, "Deciles extremos"], [/^top-k minus bottom-k k=(\d+)/, "Las $1 más baratas y más caras"],
  [/^sector-neutral (\w+)/, "Neutral por sector ($1)"], [/^by sector (\w+) sector=(.*)/, "Solo un sector ($1: $2)"], [/^size x eps size_group=(\d)/, "Tercio de tamaño $1"], [/^value \+ quality Q5-Q1/, "Valor y calidad"], [/^value \+ quality /, "Valor y calidad, "], [/^horizon hold=(\d+)/, "Mantener $1 meses"], [/^rebalancing quarterly/, "Revisión trimestral"], [/^rebalancing annual/, "Revisión anual"]];
const design = (t: string) => DESIGN.reduce((s, [a, b]) => s.replace(a, b), t);

/** Kept apart from the portfolios the tool can rebuild: another engine, other rules, results only. */
function Earlier({ id }: { id: FamilyId | "all" }) {
  const [open, setOpen] = useState(false), [rows, setRows] = useState<Exploratory[] | null>(null), [page, setPage] = useState(0), [text, setText] = useState("");
  useEffect(() => { if (open && !rows) void import("./exploratoryData.ts").then((m) => setRows(m.EXPLORATORY)); }, [open, rows]);
  useEffect(() => setPage(0), [id, text]);
  const mine = useMemo(() => (rows ?? []).filter((r) => id === "all" || r[0] === id).map((r) => ({ r, name: design(r[1]), who: MODELS[r[2]] ?? r[2], what: MULT[r[3]] ?? r[3] })), [rows, id]);
  const n = PORTFOLIOS.catalog.filter((c) => id === "all" || c.family[0] === id).reduce((s, c) => s + c.n, 0);
  if (!n) return null;
  const hit = mine.filter((x) => `${x.name} ${x.who} ${x.what}`.toLowerCase().includes(text.trim().toLowerCase())), size = 15;
  return (
    <details className="fold archive" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Archivo exploratorio: {num(n)} variantes anteriores <span className="role auxiliar">No reproducibles con el motor v3</span></summary>
      <p className="quiet aux">Son {id === "all" ? "las" : `parte de las ${num(EARLIER)}`} del catálogo congelado, calculado con otro motor y otras reglas de costes, falta de datos y topes de peso. No se comparan una a una con las de arriba. Aquí se consultan sus cifras publicadas: no se pueden simular ni tienen composición. No elijas por ellas: con tantas probadas, alguna sale bien por azar.</p>
      {open && !rows && <Loading />}
      {rows && (
        <>
          <div className="narrow"><input aria-label="Buscar variante" placeholder="Modelo, múltiplo o diseño" value={text} onChange={(e) => setText(e.target.value)} /><span className="quiet">{hit.length} variantes</span></div>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Diseño</th><th scope="col">Señal</th><th scope="col">Múltiplo</th><th scope="col">Pond.<Tip text={TERMS.weighting} /></th><th scope="col">Exposición</th><th scope="col" className="n">Alfa antes de costes</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Estadístico t</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Rotación anual</th></tr></thead>
            <tbody>{hit.slice(page * size, (page + 1) * size).map(({ r, name, who, what }, i) => <tr key={i}><td>{name}</td><td>{who}</td><td>{what}</td><td title={WEIGHTS[r[4] as "ew"]}>{WEIGHT[r[4] as "ew"]}</td><td>{{ "largo-corto": LEGS.ls, "solo largo": LEGS.long, "solo caras": "Solo las caras" }[r[5]] ?? r[5]}</td><td className="n">{spct(r[6])}</td><td className="n">{spct(r[7])}</td><td className="n">{num(r[8], 2)}</td><td className="n">{num(r[9], 2)}</td><td className="n">{pct(r[10], 0)}</td></tr>)}</tbody></table></div>
          {hit.length > size && <div className="pager"><button type="button" className="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button><span>{page * size + 1} a {Math.min(hit.length, (page + 1) * size)} de {hit.length}</span><button type="button" className="ghost" disabled={(page + 1) * size >= hit.length} onClick={() => setPage(page + 1)}>Siguiente</button></div>}
        </>
      )}
    </details>
  );
}
