// The portfolio simulator: rules on the left, answer on the right, from the headline to the single trade.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { api, newKey, remove, save, useLoad, type Saved } from "../lib/api.ts";
import { month, num, parse, pct, spct } from "../lib/format.ts";
import { ALL, DRIFTING, MODEL, POLICY, POLICY_ORDER, PRESETS, base, departures, pack, recall, remember, revive, signalName, specName, unpack, type PMeta, type Policy, type Result, type Spec } from "../lib/portfolios.ts";
import { Loading, Panel, Problem, Range2, Seg, Stat, Tip, download, toast } from "../ui/parts.tsx";
import { CostInput } from "./Filters.tsx";
import { Composition, Costs, Overview, Returns, Risk } from "./SimulatorResults.tsx";
import { PORTFOLIOS } from "./portfolioData.ts";
import { Explanation, Explorer, FirmDialog, Trades, type Look } from "./Positions.tsx";
import { SaveDialog } from "./Workbench.tsx";

export type SavedPortfolio = Saved<{ spec: Spec; capital: number }>;
const VIEWS = [["resumen", "Resumen"], ["rentabilidad", "Rentabilidad"], ["riesgo", "Riesgo y factores"], ["costes", "Costes y rotación"], ["composicion", "Composición"], ["posiciones", "Posiciones"], ["operaciones", "Operaciones"], ["explicacion", "Por qué"]] as const;
type View = (typeof VIEWS)[number][0];
interface Place { spec: Partial<Spec>; capital: number; look?: Look }

export function Simulator({ pm, head, mine, onSaved }: { pm: PMeta; head: ReactNode; mine: SavedPortfolio[]; onSaved: () => void }) {
  const start = useMemo(() => unpack<Place>(recall("cartera")), []);
  const [spec, setSpec] = useState<Spec>(() => revive(start?.spec ?? null, pm));
  const [capital, setCapital] = useState(start?.capital ?? 100_000);
  const [look, setLook] = useState<Look>(start?.look ?? {});
  const [view, setView] = useState<View>(() => (VIEWS.find(([k]) => k === recall("ver"))?.[0] ?? "resumen"));
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const r = useLoad(JSON.stringify(spec), (signal) => api<Result>("/portfolios/run", { body: spec, signal }), 350);
  useEffect(() => remember({ cartera: pack({ spec, capital, look }), ver: view }), [spec, capital, look, view]);
  const set = (p: Partial<Spec>) => setSpec((o) => tidy({ ...o, ...p }, pm));
  const load = (s: Spec, c = capital) => { setSpec(tidy(s, pm)); setCapital(c); };
  const d = r.data;
  // the months on screen may belong to the previous simulation until the next arrives
  const inside = (m?: number) => (m && d && m >= d.formed[0] && m <= d.formed[d.formed.length - 1] ? m : undefined);
  return (
    <div className="split">
      <aside className={`side ${open ? "open" : ""}`}>
        <button type="button" className="ghost side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Ocultar las reglas" : "Cambiar las reglas"}</button>
        <Panel title="Tu cartera"><Config pm={pm} s={spec} set={set} capital={capital} setCapital={setCapital} /></Panel>
      </aside>
      <div className="main-col">
        {head}
        <div className="presets small">
          {PRESETS.map((p) => <button key={p.id} type="button" onClick={() => load({ ...spec, ...p.set(spec, pm) })}><em>{p.family}</em><strong>{p.name}</strong><span>{p.what}</span></button>)}
        </div>
        {mine.length > 0 && <div className="chips saved-strats"><span>Guardadas:</span>{mine.map((x) => <span key={x.key} className="chip with-x"><button type="button" onClick={() => load(revive(x.data.spec, pm), x.data.capital)}>{x.name}</button><button type="button" aria-label={`Borrar ${x.name}`} onClick={() => remove(x.key).then(() => { onSaved(); toast("Cartera borrada"); }, (e: Error) => toast(e.message))}>×</button></span>)}</div>}
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Simulando la cartera mes a mes" />}
        {d && (
          <div className={r.loading || r.error ? "stale" : ""}>
            <Verdict d={d} pm={pm} capital={capital} onSave={() => setSaving(true)} />
            <Kpis d={d} />
            <nav className="subtabs" aria-label="Análisis de la cartera">{VIEWS.map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{t}</button>)}</nav>
            {view === "resumen" && <Overview d={d} pm={pm} capital={capital} onView={(v) => setView(v as View)} />}
            {view === "rentabilidad" && <Returns d={d} />}
            {view === "riesgo" && <Risk d={d} />}
            {view === "costes" && <Costs d={d} capital={capital} />}
            {view === "composicion" && <Composition d={d} pm={pm} onFirm={(id) => setLook({ ...look, firm: id })} />}
            {view === "posiciones" && <Explorer key={`${d.formed[0]}`} d={d} pm={pm} capital={capital} look={{ ...look, month: inside(look.month), a: inside(look.a), b: inside(look.b) }} setLook={(p) => setLook((o) => ({ ...o, ...p }))} />}
            {view === "operaciones" && <Trades d={d} pm={pm} capital={capital} look={{ ...look, a: inside(look.a), b: inside(look.b) }} setLook={(p) => setLook((o) => ({ ...o, ...p }))} />}
            {view === "explicacion" && <Explanation d={d} pm={pm} />}
            {look.firm && <FirmDialog d={d} pm={pm} id={look.firm} month={inside(look.month) ?? d.formed[d.formed.length - 1]} onClose={() => setLook((o) => ({ ...o, firm: undefined }))} />}
          </div>
        )}
      </div>
      {saving && <SaveDialog name={specName(spec, pm)} onClose={() => setSaving(false)} onSave={async (name) => { await save(newKey("cartera"), "cartera", name, { spec, capital }); onSaved(); toast("Cartera guardada"); }} />}
    </div>
  );
}

/** Rules that need each other: the confidence filter compares models, so it needs two or more. */
export function tidy(s: Spec, pm: PMeta): Spec {
  const sig = s.signal.kind === "ia" && !s.signal.models.length ? { ...s.signal, models: pm.four } : s.signal;
  const alone = sig.kind === "tv" || sig.models.length < 2;
  return { ...s, signal: sig, policy: alone && s.policy === "DK" ? "D" : s.policy, filter: s.filter && !alone && s.policy !== "DK", reset: s.reset && DRIFTING.includes(s.policy) };
}

function Config({ pm, s, set, capital, setCapital }: { pm: PMeta; s: Spec; set: (p: Partial<Spec>) => void; capital: number; setCapital: (v: number) => void }) {
  const sig = s.signal, last = pm.held.length - 1, alone = sig.kind === "tv" || sig.models.length < 2;
  const flip = <T extends string>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
  const at = (m: number, none: number) => { const i = pm.held.indexOf(m); return i < 0 ? none : i; };
  const range: [number, number] = [at(s.from, 0), at(s.to, last)];
  const spans: [string, number, number][] = [["Todo", pm.held[0], pm.held[last]], ["Años 90", pm.held[0], 199912], ["2000-2009", 200001, 200912], ["2010-2019", 201001, 201912]];
  return (
    <div className="config">
      <div className="f-block">
        <h3>Quién valora las empresas</h3>
        <Seg label="Señal" value={sig.kind} onChange={(kind) => set({ signal: { ...sig, kind, models: sig.models.length ? sig.models : pm.four } })} options={[{ v: "ia", t: "Modelos de IA" }, { v: "tv", t: "Valor tradicional" }]} />
        {sig.kind === "ia" ? (
          <>
            {pm.models.map((m) => (
              <label key={m.id} className="check model"><input type="checkbox" checked={sig.models.includes(m.id)} disabled={sig.models.length === 1 && sig.models[0] === m.id} onChange={() => set({ signal: { ...sig, models: flip(sig.models, m.id) } })} />
                <span>{MODEL[m.id]?.name ?? m.name} <Tip text={`${MODEL[m.id]?.what ?? ""}${m.pointInTime ? "" : " No se podía haber elegido así en su momento: sus resultados pueden salir mejor de lo debido."}`} />{!m.pointInTime && <small>con ajustes posteriores</small>}</span></label>
            ))}
            <p className="quiet">Con varios, la valoración es la media de todos.</p>
          </>
        ) : <p className="quiet">Sin IA: una empresa es barata si su múltiplo está por debajo de la mediana del mes.</p>}
        <span className="label">Múltiplos</span>
        <div className="chips">{ALL.map((k, i) => <button key={k} type="button" className="chip" title={MULTIPLES[i].long} aria-pressed={sig.multiples.includes(k)} disabled={sig.multiples.length === 1 && sig.multiples[0] === k} onClick={() => set({ signal: { ...sig, multiples: ALL.filter((x) => flip(sig.multiples, k).includes(x)) } })}>{MULTIPLES[i].name}</button>)}</div>
      </div>
      <div className="f-block">
        <h3>Cómo se gestiona</h3>
        <label htmlFor="pol">Cuándo se compra y se vende</label>
        <select id="pol" value={s.policy} onChange={(e) => set({ policy: e.target.value as Policy })}>{POLICY_ORDER.map((p) => <option key={p} value={p} disabled={p === "DK" && alone}>{POLICY[p].name}</option>)}</select>
        <p className="quiet">{POLICY[s.policy].what}</p>
        {s.policy === "B" && <><label htmlFor="mon">Meses que se mantiene cada tramo</label><select id="mon" value={s.months} onChange={(e) => set({ months: +e.target.value })}>{[2, 3, 4, 6, 9, 12, 18, 24].map((n) => <option key={n} value={n}>{n} meses{n === 3 ? " (la del estudio)" : ""}</option>)}</select></>}
        {DRIFTING.includes(s.policy) && <label className="check"><input type="checkbox" checked={s.reset} onChange={(e) => set({ reset: e.target.checked })} /><span>Volver a igualar los pesos cada mes <Tip text="Sin marcar, cada posición pesa más o menos según suba o baje su precio, y se opera menos." /></span></label>}
        <span className="label">Exposición</span>
        <Seg label="Exposición" value={s.legs} onChange={(legs) => set({ legs })} options={[{ v: "ls", t: "Compra y corto" }, { v: "long", t: "Solo compra" }]} />
        <label htmlFor="wei">Cómo se reparte el dinero</label>
        <select id="wei" value={s.weighting} onChange={(e) => set({ weighting: e.target.value as Spec["weighting"] })}><option value="ew">Lo mismo en cada empresa</option><option value="vw">Según su capitalización</option></select>
      </div>
      <div className="f-block">
        <h3>Dinero, costes y periodo</h3>
        <label htmlFor="cap">Capital inicial, en dólares</label>
        <CapitalInput value={capital} onChange={setCapital} />
        <label htmlFor="cost">Coste por dólar operado, en % <Tip text="Comisión y horquilla de cada compra y de cada venta. El estudio usa un 0,25 %." /></label>
        <CostInput value={s.cost} onChange={(cost) => set({ cost })} />
        <span className="label">Periodo</span>
        <Range2 label="Periodo" min={0} max={last} value={range} format={(i) => month(pm.held[i])} onChange={([a, b]) => { if (b - a >= 11) set({ from: pm.held[a], to: pm.held[b] }); }} />
        <div className="chips tight">{spans.map(([t, from, to]) => <button key={t} type="button" className="chip" aria-pressed={s.from === from && s.to === to} onClick={() => set({ from, to })}>{t}</button>)}</div>
      </div>
      <details className="f-block more">
        <summary>Más reglas</summary>
        {s.policy !== "DK" && <label className="check"><input type="checkbox" checked={s.filter} disabled={alone} onChange={(e) => set({ filter: e.target.checked })} /><span>No comprar donde los modelos discrepan <Tip text="Descarta el tercio de empresas en el que más se separan las valoraciones de los modelos. Necesita al menos dos modelos." /></span></label>}
        <label htmlFor="mx">Peso máximo de una empresa</label>
        <select id="mx" value={s.cap} onChange={(e) => set({ cap: +e.target.value })}>{[[0.01, "1 %"], [0.02, "2 %"], [0.05, "5 % (el del estudio)"], [0.1, "10 %"], [0, "Sin tope"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {s.weighting === "ew" && <><label htmlFor="fl">Empresas pequeñas</label><select id="fl" value={s.floor} onChange={(e) => set({ floor: +e.target.value })}>{[[0, "Incluir todas"], [0.2, "Sin el 20 % menor (el estudio)"], [0.5, "Sin la mitad menor"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></>}
        <label htmlFor="mc">Capitalización mínima</label>
        <select id="mc" value={s.minCap} onChange={(e) => set({ minCap: +e.target.value })}>{[0, 100, 300, 1000, 5000, 10000].map((v) => <option key={v} value={v}>{v ? (v >= 1000 ? `${num(v / 1000)} mil M$` : `${v} M$`) : "Sin mínimo"}</option>)}</select>
        <span className="label">Sectores</span>
        <div className="chips">{pm.sectors.map((x, i) => <button key={x} type="button" className="chip" aria-pressed={s.sectors.includes(i)} onClick={() => set({ sectors: s.sectors.includes(i) ? s.sectors.filter((v) => v !== i) : [...s.sectors, i].sort((a, b) => a - b) })}>{SECTOR_ES[x] ?? x}</button>)}</div>
      </details>
      <button type="button" className="text" onClick={() => set(base(pm))}>Volver a la cartera principal</button>
    </div>
  );
}

function CapitalInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null);
  const done = () => { if (t !== null) { const v = parse(t); if (v > 0) onChange(Math.min(1e12, Math.max(1, v))); setT(null); } };
  return <input id="cap" inputMode="decimal" value={t ?? num(value)} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />;
}

const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Verdict({ d, pm, capital, onSave }: { d: Result; pm: PMeta; capital: number; onSave: () => void }) {
  const a = d.stats, role = d.official ? PORTFOLIOS.official[d.official]?.role : null;
  const end = capital * (1 + a.total), al = a.alpha, sure = al != null && Math.abs(a.alphaT!) >= 1.96;
  const csv = () => download("cartera.csv", [["Mes", "Cartera, después de costes", "Cartera, antes de costes", "Bolsa de EE. UU.", "Valor tradicional", "Letra del Tesoro", "Rotación", "Empresas compradas", "Empresas en corto"],
    ...d.held.map((m, i) => [String(m), d.net[i] + d.rf[i], d.gross[i] + d.rf[i], d.market[i] + d.rf[i], d.tv ? d.tv[i] + d.rf[i] : null, d.rf[i], d.turnover[i], d.n.long?.[i] ?? null, d.n.short?.[i] ?? null])]);
  return (
    <section className="bt-verdict">
      <div>
        <p className="tags">{d.official
          ? <><span className="verdict-chip yes">Cartera del estudio</span><span>{upper(role ?? "")}</span></>
          : <><span className="verdict-chip no">Simulación tuya</span><span>Se aparta del estudio en: {departures(d.spec, pm).join(", ")}.</span></>}</p>
        <h2>{num(capital)} $ se habrían convertido en {num(end)} $</h2>
        <p>{signalName(d.spec.signal, pm)}, gestión {POLICY[d.spec.policy].name.charAt(0).toLowerCase() + POLICY[d.spec.policy].name.slice(1)}, de {month(d.held[0], true)} a {month(d.held[d.held.length - 1], true)}: un {pct(a.cagr)} al año después de costes, frente al {pct(d.statsMarket.cagr)} de la bolsa y al {pct((d.rf.reduce((s, v) => s + v, 0) / d.rf.length) * 12)} de las letras del Tesoro.{" "}
          {al == null ? "Hacen falta al menos 24 meses para descontar los factores de riesgo." : sure
            ? `Descontados los factores de riesgo conocidos queda un ${spct(al)} al año (t = ${num(a.alphaT!, 2)}). ${d.official ? "Es una cifra suelta: el estudio la corrige por el número de carteras probadas." : "Es una prueba exploratoria: entre muchas configuraciones, alguna sale así por azar."}`
            : `Descontados los factores de riesgo conocidos queda un ${spct(al)} al año, que no se distingue de cero (t = ${num(a.alphaT!, 2)}).`}</p>
      </div>
      <div className="bench-actions"><button type="button" className="on-violet" onClick={csv}>Exportar</button><button type="button" className="on-violet" onClick={onSave}>Guardar</button></div>
    </section>
  );
}

function Kpis({ d }: { d: Result }) {
  const a = d.stats, names = [d.n.long, d.n.short].filter((x): x is number[] => !!x).map((x) => num(x.reduce((s, v) => s + v, 0) / x.length));
  return (
    <div className="stats">
      <Stat label="Rentabilidad anual" value={spct(a.cagr)} tone={a.cagr >= 0 ? "up" : "down"} note={`Antes de costes, ${spct(d.statsGross.cagr)}`} help="Ritmo al que habría crecido todo el dinero, con los intereses de la parte que no está invertida y después de costes." />
      <Stat label="Volatilidad anual" value={pct(a.vol)} note={`La bolsa, ${pct(d.statsMarket.vol)}`} help="Cuánto oscila la rentabilidad de un año a otro." />
      <Stat label="Ratio de Sharpe" value={a.sharpe == null ? "–" : num(a.sharpe, 2)} note={`La bolsa, ${num(d.statsMarket.sharpe ?? NaN, 2)}`} help="Lo que gana por encima de las letras del Tesoro por cada unidad de riesgo." />
      <Stat label="Ratio de Sortino" value={a.sortino == null ? "–" : num(a.sortino, 2)} note={`La bolsa, ${num(d.statsMarket.sortino ?? NaN, 2)}`} help="Como el de Sharpe, pero solo cuenta como riesgo los meses malos." />
      <Stat label="Peor caída" value={pct(a.maxDrawdown)} note={`La bolsa, ${pct(d.statsMarket.maxDrawdown)}`} help="Mayor pérdida desde un máximo hasta el mínimo siguiente." />
      <Stat label="Alfa anual" value={spct(a.alpha)} tone={(a.alpha ?? 0) >= 0 ? "up" : "down"} note={a.alpha == null ? "Hacen falta 24 meses" : `t = ${num(a.alphaT!, 2)}; intervalo, ${spct(a.alphaLo)} a ${spct(a.alphaHi)}`} help="Lo que queda tras descontar seis factores conocidos: mercado, tamaño, valor, rentabilidad, inversión y momento. El intervalo es del 95 %." />
      <Stat label="Rotación anual" value={pct(d.rotation, 0)} note={`Cuesta un ${pct(d.costYear)} al año`} help="Qué parte de la cartera se renueva en un año. Un 100 % es cambiarla entera una vez." />
      <Stat label="Empresas por mes" value={names.join(" / ")} note={d.n.short ? "compradas / en corto" : "compradas"} />
    </div>
  );
}
