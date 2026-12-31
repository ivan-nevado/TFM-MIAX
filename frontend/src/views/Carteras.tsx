// Carteras: the catalogue, one portfolio seen from its rules to each trade, several compared, and the evidence.
// One portfolio and one period, shared by every tab.
import { useEffect, useMemo, useState } from "react";
import { api, cached, items, newKey, remove, save, useLoad, type Meta, type Saved } from "../lib/api.ts";
import { num } from "../lib/format.ts";
import { VARIANTS, WEIGHTS, LEGS, specOf } from "../lib/families.ts";
import { applied, whole, type Period } from "../lib/period.ts";
import { ALL, PRESETS, departures, pack, recall, remember, revive, specName, unpack, type PMeta, type Result, type Spec } from "../lib/portfolios.ts";
import { PeriodBar } from "../ui/Period.tsx";
import { PALETTE } from "../ui/finance.ts";
import { ModelTag, Loading, Panel, Problem, toast } from "../ui/parts.tsx";
import { Strategies } from "./Backtest.tsx";
import { Catalog, type CatalogActions } from "./Catalog.tsx";
import { Compare, startList, type Entry } from "./Compare.tsx";
import { Evidence } from "./Evidence.tsx";
import { PORTFOLIOS } from "./portfolioData.ts";
import { Book, FirmDialog, Trades, type Look } from "./Positions.tsx";
import { Simulator, tidy } from "./Simulator.tsx";
import { SaveDialog } from "./Workbench.tsx";

export type SavedPortfolio = Saved<{ spec: Spec; capital: number; period?: Period }>;
type Tab = "catalogo" | "simulador" | "composicion" | "operaciones" | "comparar" | "evidencia" | "one" | "mix";
const TABS: { v: Tab; t: string; what: string }[] = [
  { v: "catalogo", t: "Catálogo", what: "Las siete familias del estudio, sus estrategias de referencia y todas sus configuraciones." },
  { v: "simulador", t: "Simulador", what: "Cómo habría ido la cartera, mes a mes, con las reglas del estudio o con las tuyas." },
  { v: "composicion", t: "Composición", what: "Qué empresas tenía, cuánto pesaban, por qué estaban y qué aportaron." },
  { v: "operaciones", t: "Operaciones", what: "Cada entrada, salida y ajuste, con la regla que lo provocó y su coste." },
  { v: "comparar", t: "Comparador", what: "Varias carteras a la vez, en los mismos meses y con las mismas medidas." },
  { v: "evidencia", t: "Evidencia", what: "Qué ha probado el estudio de las carteras y qué no." },
];
const MORE: { v: "one" | "mix"; t: string; what: string }[] = [
  { v: "one", t: "Una estrategia", what: "Una estrategia a medida con el modelo de Valorar y filtros de cuentas. Es para explorar: no forma parte del estudio de carteras." },
  { v: "mix", t: "Combinar varias", what: "Reparte el dinero entre varias de tus estrategias." },
];
interface Place { spec: Partial<Spec>; capital: number; look?: Look & { span?: boolean }; period?: Period }
/** Addresses of the first version of the simulator, where composition and trades were inside it. */
const OLD: Record<string, [Tab, Partial<Look>]> = { composicion: ["composicion", { book: "sectores" }], posiciones: ["composicion", { book: "mes" }], explicacion: ["composicion", { book: "razones" }], operaciones: ["operaciones", {}] };

export function CarterasView({ meta }: { meta: Meta }) {
  const pm = useLoad("portfolios", () => cached<PMeta>("/portfolios"));
  const saved = useLoad("strategies", items);
  const moved = recall("vista") === "simulador" ? OLD[recall("ver") ?? ""] : undefined;
  const [tab, setTab] = useState<Tab>(() => moved?.[0] ?? [...TABS, ...MORE].find((x) => x.v === recall("vista"))?.v ?? (recall("cartera") ? "simulador" : "catalogo"));
  const here = [...TABS, ...MORE].find((x) => x.v === tab)!;
  const open = (v: Tab) => { remember({ vista: v }); setTab(v); window.scrollTo(0, 0); };
  const closed = !pm.data && !pm.loading ? pm.error ?? "" : undefined;
  return (
    <>
      <header className="page-head section-head"><div><h1>Carteras</h1><p>{here.what}</p>{(tab === "one" || tab === "mix") && <ModelTag id={meta.model} />}</div></header>
      <nav className="subtabs section-tabs" aria-label="Carteras">
        {TABS.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} onClick={() => open(x.v)}>{x.t}</button>)}
        <span className="more-tools">Reglas libres:{MORE.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} onClick={() => open(x.v)}>{x.t}</button>)}</span>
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
  const [saving, setSaving] = useState(false);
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
  return (
    <>
      {tab === "catalogo" ? <Catalog act={act} onEvidence={() => open("evidencia")} /> : <PeriodBar pm={pm} value={period} onChange={setPeriod} capital={`${num(capital)} $`} />}
      {tab === "comparar" && <Compare pm={pm} list={list} setList={setList} period={period} mine={mine} onCatalog={() => open("catalogo")} onOpen={(s) => { load(s); open("simulador"); }} />}
      {one && (
        <>
          <Line pm={pm} spec={ask} tab={tab} mine={mine} onLoad={load} open={open} onSave={() => setSaving(true)} onSaved={onSaved}
            onCompare={() => { const free = PALETTE.findIndex((_, i) => !list.some((e) => e.c === i)); if (list.some((e) => JSON.stringify(e.spec) === JSON.stringify(spec))) { open("comparar"); return; } if (free < 0) { toast("El comparador ya tiene seis carteras: quita una"); return; } setList([...list, { c: free, spec }]); open("comparar"); }} />
          {tab === "simulador" ? <Simulator pm={pm} spec={spec} set={set} capital={capital} setCapital={setCapital} run={r} onBook={(p) => { see(p); open("composicion"); }} onFirm={(firm) => see({ firm })} />
            : (
              <>
                {r.error && <Problem text={r.error} retry={r.retry} />}
                {!d && r.loading && <Loading text="Simulando la cartera mes a mes" />}
                {props && <div className={r.loading || r.error ? "stale" : ""}>{tab === "composicion" ? <Book {...props} /> : <Trades {...props} />}</div>}
              </>
            )}
          {d && look.firm && <FirmDialog d={d} pm={pm} capital={capital} id={look.firm} month={inside(look.month) ?? d.formed[d.formed.length - 1]} onClose={() => see({ firm: undefined })} />}
        </>
      )}
      {saving && <SaveDialog name={specName(spec, pm)} onClose={() => setSaving(false)} onSave={async (name) => { await save(newKey("cartera"), "cartera", name, { spec, capital, period }); onSaved(); toast("Cartera guardada"); }} />}
    </>
  );
}

/** A portfolio saved before the period had its own control carries it in its rules. */
export function periodOf(s: Spec, pm: PMeta): Period {
  const all = whole(pm);
  return s.from === all.from && s.to === all.to ? all : { mode: "nueva", from: s.from, to: s.to };
}

/** Which portfolio is on screen, in every tab that shows one, and how to take another. */
function Line({ pm, spec, tab, mine, onLoad, open, onSave, onSaved, onCompare }: { pm: PMeta; spec: Spec; tab: Tab; mine: SavedPortfolio[]; onLoad: (s: Spec, c?: number, p?: Period) => void; open: (t: Tab) => void; onSave: () => void; onSaved: () => void; onCompare: () => void }) {
  const code = codeOf(spec, pm), role = code && PORTFOLIOS.official[code]?.role, own = !role;
  const [more, setMore] = useState(false);
  return (
    <section className="which">
      <div>
        <p className="tags">{own ? <span className="verdict-chip no">Simulación tuya</span> : <span className="verdict-chip yes">Cartera del estudio</span>}<strong>{specName(spec, pm)}</strong></p>
        <p className="quiet">{own ? `Se aparta del estudio en: ${departures(spec, pm).join(", ")}.` : `${role!.charAt(0).toUpperCase()}${role!.slice(1)}. ${WEIGHTS[spec.weighting]}, ${LEGS[spec.legs]}.`}</p>
      </div>
      <div className="inline">
        <button type="button" className="ghost" onClick={() => open("catalogo")}>Elegir otra</button>
        <button type="button" className="ghost" aria-expanded={more} onClick={() => setMore(!more)}>Accesos rápidos</button>
        {tab !== "simulador" && <button type="button" className="ghost" onClick={() => open("simulador")}>Cambiar reglas</button>}
        <button type="button" className="ghost" onClick={onCompare}>Comparar</button><button type="button" className="ghost" onClick={onSave}>Guardar</button>
      </div>
      {more && (
        <div className="shortcuts">
          <div className="presets small">{PRESETS.map((p) => <button key={p.id} type="button" onClick={() => onLoad({ ...spec, ...p.set(spec, pm) })}><em>{p.family}</em><strong>{p.name}</strong><span>{p.what}</span></button>)}</div>
          {mine.length > 0 && <div className="chips saved-strats"><span>Guardadas:</span>{mine.map((x) => <span key={x.key} className="chip with-x"><button type="button" onClick={() => { const s = revive(x.data.spec, pm); onLoad(s, x.data.capital, x.data.period ?? periodOf(s, pm)); }}>{x.name}</button><button type="button" aria-label={`Borrar ${x.name}`} onClick={() => remove(x.key).then(() => { onSaved(); toast("Cartera borrada"); }, (e: Error) => toast(e.message))}>×</button></span>)}</div>}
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
