// Carteras: the catalogue, one portfolio seen from its rules to each trade, several compared, and the evidence.
// One portfolio and one period, shared by every tab.
import { useEffect, useMemo, useState } from "react";
import { api, cached, items, newKey, remove, save, useLoad, type Meta, type Saved } from "../lib/api.ts";
import { num } from "../lib/format.ts";
import { ROLES, VARIANTS, roleOf, specOf } from "../lib/families.ts";
import { familyName, saveName } from "../lib/naming.ts";
import { applied, whole, type Period } from "../lib/period.ts";
import { ALL, PRESETS, departures, pack, recall, remember, revive, unpack, type PMeta, type Result, type Spec } from "../lib/portfolios.ts";
import { PeriodBar } from "../ui/Period.tsx";
import { PALETTE } from "../ui/finance.ts";
import { Setup } from "../ui/setup.tsx";
import { ModelTag, Loading, Panel, Problem, toast, useActiveTab } from "../ui/parts.tsx";
import { Strategies } from "./Backtest.tsx";
import { Catalog, type CatalogActions } from "./Catalog.tsx";
import { Compare, startList, type Entry } from "./Compare.tsx";
import { Evidence } from "./Evidence.tsx";
import { Book, FirmDialog, Trades, type Look } from "./Positions.tsx";
import { Simulator, tidy } from "./Simulator.tsx";
import { SaveDialog } from "./Workbench.tsx";

export type SavedPortfolio = Saved<{ spec: Spec; capital: number; period?: Period }>;
type Tab = "catalogo" | "simulador" | "composicion" | "operaciones" | "comparar" | "evidencia" | "one" | "mix";
const TABS: { v: Tab; t: string; what: string }[] = [
  { v: "catalogo", t: "Catálogo", what: "Las siete familias de estrategias del estudio y sus configuraciones." },
  { v: "simulador", t: "Simulador", what: "Simulación histórica de una cartera: rentabilidad, riesgo, exposición y costes." },
  { v: "composicion", t: "Composición", what: "Posiciones de la cartera, pesos, sectores, contribución y explicación de la señal." },
  { v: "operaciones", t: "Operaciones", what: "Compras, ventas, ventas en corto y recompras, con su motivo y su coste." },
  { v: "comparar", t: "Comparador", what: "Hasta seis carteras en el mismo periodo y con las mismas medidas." },
  { v: "evidencia", t: "Evidencia", what: "Conclusiones del estudio, contrastes estadísticos y limitaciones." },
];
const MORE: { v: "one" | "mix"; t: string; what: string }[] = [
  { v: "one", t: "Estrategia propia", what: "Estrategia a medida con el modelo de Valorar y filtros contables. Es exploratoria: no forma parte del estudio de carteras." },
  { v: "mix", t: "Combinar estrategias", what: "Reparto del capital entre varias estrategias propias." },
];
interface Place { spec: Partial<Spec>; capital: number; look?: Look & { span?: boolean }; period?: Period }
/** Addresses of the first version of the simulator, where composition and trades were inside it. */
const OLD: Record<string, [Tab, Partial<Look>]> = { composicion: ["composicion", { book: "sectores" }], posiciones: ["composicion", { book: "mes" }], explicacion: ["composicion", { book: "razones" }], operaciones: ["operaciones", {}] };

export function CarterasView({ meta }: { meta: Meta }) {
  const pm = useLoad("portfolios", () => cached<PMeta>("/portfolios"));
  const saved = useLoad("strategies", items);
  const moved = recall("vista") === "simulador" ? OLD[recall("ver") ?? ""] : undefined;
  const [tab, setTab] = useState<Tab>(() => moved?.[0] ?? [...TABS, ...MORE].find((x) => x.v === recall("vista"))?.v ?? (recall("cartera") ? "simulador" : "catalogo"));
  useActiveTab(tab);
  const here = [...TABS, ...MORE].find((x) => x.v === tab)!;
  const open = (v: Tab) => { remember({ vista: v }); setTab(v); window.scrollTo(0, 0); };
  const closed = !pm.data && !pm.loading ? pm.error ?? "" : undefined;
  return (
    <>
      <header className="page-head section-head"><div><h1>Carteras</h1><p>{here.what}</p>{(tab === "one" || tab === "mix") && <ModelTag id={meta.model} />}</div></header>
      <nav className="subtabs section-tabs" aria-label="Carteras">
        {TABS.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} onClick={() => open(x.v)}>{x.t}</button>)}
        <span className="more-tools">Exploración:{MORE.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} onClick={() => open(x.v)}>{x.t}</button>)}</span>
      </nav>
      {tab === "evidencia" ? <Evidence />
        : tab === "one" || tab === "mix" ? <Strategies meta={meta} tab={tab} saved={saved.data ?? []} refresh={saved.retry} />
          : pm.data ? <Workspace pm={pm.data} tab={tab} open={open} start={moved?.[1]} mine={(saved.data ?? []).filter((x): x is SavedPortfolio => x.kind === "cartera")} onSaved={saved.retry} />
            : pm.loading ? <Loading text="Preparando las carteras" />
              : tab === "catalogo" ? <Catalog act={null} closed={closed} onEvidence={() => open("evidencia")} />
                : <Panel title="El simulador de carteras no está disponible" note={`${closed}${closed?.endsWith(".") ? "" : "."} El catálogo y las conclusiones del estudio sí se pueden consultar.`}><div className="inline"><button type="button" className="primary" onClick={() => open("catalogo")}>Ver el catálogo</button><button type="button" className="ghost" onClick={() => open("evidencia")}>Ver la evidencia</button><button type="button" className="ghost" onClick={pm.retry}>Reintentar</button></div></Panel>}
    </>
  );
}

function Workspace({ pm, tab, open, start, mine, onSaved }: { pm: PMeta; tab: Tab; open: (t: Tab) => void; start?: Partial<Look>; mine: SavedPortfolio[]; onSaved: () => void }) {
  const first = useMemo(() => unpack<Place>(recall("cartera")), []);
  const [spec, setSpec] = useState<Spec>(() => tidy(revive(first?.spec ?? null, pm), pm));
  const [capital, setCapital] = useState(first?.capital ?? 100_000);
  const [period, setPeriod] = useState<Period>(() => first?.period ?? periodOf(revive(first?.spec ?? null, pm), pm));
  const [look, setLook] = useState<Look>(() => ({ ...first?.look, ...start }));
  const [list, setList] = useState<Entry[]>(() => unpack<Entry[]>(recall("comparar"))?.map((e) => ({ ...e, spec: revive(e.spec, pm) })) ?? startList(pm));
  const [saving, setSaving] = useState(false), [rules, setRules] = useState(false);
  useEffect(() => remember({ cartera: pack({ spec, capital, look, period }), comparar: pack(list) }), [spec, capital, look, period, list]);
  const one = tab === "simulador" || tab === "composicion" || tab === "operaciones";
  const ask = useMemo(() => { const { spec: s, ...cut } = applied(spec, period, pm); return { ...s, ...cut }; }, [spec, period, pm]);
  const r = useLoad(one ? JSON.stringify(ask) : null, (signal) => api<Result>("/portfolios/run", { body: ask, signal }), 350);
  const d = r.data, see = (p: Partial<Look>) => setLook((o) => ({ ...o, ...p }));
  const set = (p: Partial<Spec>) => setSpec((o) => tidy({ ...o, ...p }, pm));
  const load = (s: Spec, c = capital, p?: Period) => { setSpec(tidy(s, pm)); setCapital(c); if (p) setPeriod(p); };
  const act: CatalogActions = {
    open: (v, to) => { setSpec(specOf(v, pm)); see({ firm: undefined }); open(to); },
    compare: (codes) => { setList(codes.map((c, i) => ({ c: i, spec: specOf(VARIANTS.find((v) => v.code === c)!, pm) }))); open("comparar"); },
    explain: () => { see({ book: "razones" }); open("composicion"); },
  };
  // the months on screen may belong to the previous period until the next arrives
  const inside = (m?: number) => (m && d && m >= d.formed[0] && m <= d.formed[d.formed.length - 1] ? m : undefined);
  const props = d && { d, pm, capital, look: { ...look, month: inside(look.month) }, setLook: see };
  const bar = <PeriodBar pm={pm} value={period} onChange={setPeriod} capital={`${num(capital)} $`} />;
  return (
    <>
      {tab === "catalogo" && <Catalog act={act} onEvidence={() => open("evidencia")} />}
      {tab === "comparar" && bar}
      {tab === "comparar" && <Compare pm={pm} list={list} setList={setList} period={period} mine={mine} onCatalog={() => open("catalogo")} onOpen={(s) => { load(s); open("simulador"); }} />}
      {one && (
        <>
          <Line pm={pm} spec={ask} editing={tab === "simulador" && rules} mine={mine} onLoad={load} onCatalog={() => open("catalogo")} onSave={() => setSaving(true)} onSaved={onSaved}
            onEdit={() => { if (tab === "simulador") { setRules(!rules); return; } setRules(true); open("simulador"); }}
            onCompare={() => { const free = PALETTE.findIndex((_, i) => !list.some((e) => e.c === i)); if (list.some((e) => JSON.stringify(e.spec) === JSON.stringify(spec))) { open("comparar"); return; } if (free < 0) { toast("El comparador ya tiene seis carteras: quita una"); return; } setList([...list, { c: free, spec }]); open("comparar"); }} />
          {bar}
          {tab === "simulador" ? <Simulator pm={pm} spec={spec} set={set} capital={capital} setCapital={setCapital} run={r} rules={rules} onClose={() => setRules(false)} />
            : (
              <>
                {r.error && <Problem text={r.error} retry={r.retry} />}
                {!d && r.loading && <Loading text="Simulando la cartera" />}
                {props && <div className={r.loading || r.error ? "stale" : ""}>{tab === "composicion" ? <Book {...props} /> : <Trades {...props} />}</div>}
              </>
            )}
          {d && look.firm && <FirmDialog d={d} pm={pm} capital={capital} id={look.firm} month={inside(look.month) ?? d.formed[d.formed.length - 1]} onClose={() => see({ firm: undefined })} />}
        </>
      )}
      {saving && <SaveDialog name={saveName(spec)} onClose={() => setSaving(false)} onSave={async (name) => { await save(newKey("cartera"), "cartera", name, { spec, capital, period }); onSaved(); toast("Cartera guardada"); }} />}
    </>
  );
}

/** A portfolio saved before the period had its own control carries it in its rules. */
export function periodOf(s: Spec, pm: PMeta): Period {
  const all = whole(pm);
  return s.from === all.from && s.to === all.to ? all : { mode: "nueva", from: s.from, to: s.to };
}

/** Which portfolio is on screen, in every tab that shows one, and what can be done with it. */
function Line({ pm, spec, editing, mine, onLoad, onEdit, onCatalog, onSave, onSaved, onCompare }: { pm: PMeta; spec: Spec; editing: boolean; mine: SavedPortfolio[]; onLoad: (s: Spec, c?: number, p?: Period) => void; onEdit: () => void; onCatalog: () => void; onSave: () => void; onSaved: () => void; onCompare: () => void }) {
  const code = codeOf(spec, pm), role = code ? ROLES[roleOf(VARIANTS.find((v) => v.code === code)!)] : null;
  const [more, setMore] = useState(false);
  const take = (s: Spec, c?: number, p?: Period) => { onLoad(s, c, p); setMore(false); };
  return (
    <section className="which">
      <div>
        <p className="tags"><strong>{familyName(spec)}</strong>{role ? <span className="verdict-chip yes" title={role.what}>Cartera del estudio · {role.name}</span> : <span className="verdict-chip no">Configuración personalizada</span>}</p>
        <Setup r={spec} full />
        {!role && <p className="quiet">Diferencias con el estudio: {departures(spec, pm).join(", ")}.</p>}
      </div>
      <div className="inline">
        <button type="button" className="primary" aria-expanded={editing} onClick={onEdit}>{editing ? "Ocultar reglas" : "Editar reglas"}</button>
        <button type="button" className="ghost" aria-expanded={more} onClick={() => setMore(!more)}>Cambiar cartera</button>
        <button type="button" className="ghost" onClick={onCompare}>Comparar</button><button type="button" className="ghost" onClick={onSave}>Guardar</button>
      </div>
      {more && (
        <div className="shortcuts">
          <div className="presets small">{PRESETS.map((p) => <button key={p.id} type="button" onClick={() => take({ ...spec, ...p.set(spec, pm) })}><em>{p.family}</em><strong>{p.name}</strong><span>{p.what}</span></button>)}</div>
          {mine.length > 0 && <div className="chips saved-strats"><span>Guardadas:</span>{mine.map((x) => <span key={x.key} className="chip with-x"><button type="button" onClick={() => { const s = revive(x.data.spec, pm); take(s, x.data.capital, x.data.period ?? periodOf(s, pm)); }}>{x.name}</button><button type="button" aria-label={`Borrar ${x.name}`} onClick={() => remove(x.key).then(() => { onSaved(); toast("Cartera borrada"); }, (e: Error) => toast(e.message))}>×</button></span>)}</div>}
          <button type="button" className="text" onClick={onCatalog}>Ver el catálogo completo</button>
        </div>
      )}
    </section>
  );
}

/** The study's portfolio with exactly these rules, if there is one. The server says the same; this answers before it. */
export function codeOf(s: Spec, pm: PMeta): string | null {
  const rules = (x: Spec) => JSON.stringify([x.signal.kind, [...x.signal.models].sort(), ALL.filter((m) => x.signal.multiples.includes(m)), x.policy, x.weighting, x.legs, x.from, x.to, x.cost, x.policy === "B" ? x.months : 3, x.reset, x.filter, x.cap, x.floor, x.sectors, x.minCap]);
  const mine = rules(s);
  return VARIANTS.find((v) => rules(specOf(v, pm)) === mine)?.code ?? null;
}
