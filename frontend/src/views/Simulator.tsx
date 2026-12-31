// The portfolio simulator: rules on the left, answer on the right, from the headline to the detail.
import { useEffect, useState } from "react";
import { MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { month, num, parse, pct, spct } from "../lib/format.ts";
import { ALL, COMPARABLE, DRIFTING, MODEL, POLICY, POLICY_ORDER, REF, TERMS, base, betaText, recall, remember, signalName, type PMeta, type Policy, type Result, type Spec } from "../lib/portfolios.ts";
import { Loading, Panel, Problem, Seg, Stat, Tip, download } from "../ui/parts.tsx";
import { CostInput } from "./Filters.tsx";
import { Costs, Overview, Returns, Risk, inPeriod } from "./SimulatorResults.tsx";
import type { Look } from "./Positions.tsx";

const VIEWS = [["resumen", "Resumen"], ["rentabilidad", "Rentabilidad"], ["riesgo", "Riesgo y factores"], ["costes", "Costes y rotación"]] as const;
type View = (typeof VIEWS)[number][0];
interface Run { data?: Result; error?: string; loading: boolean; retry: () => void }

export function Simulator({ pm, spec, set, capital, setCapital, run: r, onBook, onFirm }: { pm: PMeta; spec: Spec; set: (p: Partial<Spec>) => void; capital: number; setCapital: (v: number) => void; run: Run; onBook: (p: Partial<Look>) => void; onFirm: (id: string) => void }) {
  const [view, setView] = useState<View>(() => (VIEWS.find(([k]) => k === recall("ver"))?.[0] ?? "resumen"));
  const [open, setOpen] = useState(false);
  useEffect(() => remember({ ver: view }), [view]);
  const d = r.data;
  return (
    <div className="split">
      <aside className={`side ${open ? "open" : ""}`}>
        <button type="button" className="ghost side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Ocultar las reglas" : "Cambiar las reglas"}</button>
        <Panel title="Reglas"><Config pm={pm} s={spec} set={set} capital={capital} setCapital={setCapital} /></Panel>
      </aside>
      <div className="main-col">
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Simulando la cartera mes a mes" />}
        {d && (
          <div className={r.loading || r.error ? "stale" : ""}>
            <Verdict d={d} pm={pm} capital={capital} />
            <Kpis d={d} />
            <nav className="subtabs" aria-label="Análisis de la cartera">{VIEWS.map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{t}</button>)}</nav>
            {view === "resumen" && <Overview d={d} pm={pm} capital={capital} onView={(v) => setView(v as View)} onBook={onBook} onFirm={onFirm} />}
            {view === "rentabilidad" && <Returns d={d} />}
            {view === "riesgo" && <Risk d={d} />}
            {view === "costes" && <Costs d={d} capital={capital} />}
          </div>
        )}
      </div>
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
  const sig = s.signal, alone = sig.kind === "tv" || sig.models.length < 2;
  const flip = <T extends string>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
  return (
    <div className="config">
      <div className="f-block">
        <h3>Quién valora las empresas</h3>
        <Seg label="Señal" value={sig.kind} onChange={(kind) => set({ signal: { ...sig, kind, models: sig.models.length ? sig.models : pm.four } })} options={[{ v: "ia", t: "Modelos de IA" }, { v: "tv", t: "Valor tradicional" }]} />
        {sig.kind === "ia" ? (
          <>
            {pm.models.map((m) => (
              <label key={m.id} className="check model"><input type="checkbox" checked={sig.models.includes(m.id)} disabled={sig.models.length === 1 && sig.models[0] === m.id} onChange={() => set({ signal: { ...sig, models: flip(sig.models, m.id) } })} />
                <span>{MODEL[m.id]?.name ?? m.name} <Tip text={`${MODEL[m.id]?.what ?? ""}${m.pointInTime ? "" : " Sus ajustes se eligieron mirando años posteriores a muchos de los meses simulados: sus resultados pueden salir mejor de lo debido."}`} />{!m.pointInTime && <small>ajustado con todo el periodo</small>}</span></label>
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
        <Seg label="Exposición" value={s.legs} onChange={(legs) => set({ legs })} options={[{ v: "ls", t: "Long-Short" }, { v: "long", t: "Long-Only" }]} />
        <p className="quiet">{s.legs === "ls" ? "Compra las baratas y vende en corto las caras, por el mismo importe." : "Solo compra las baratas."}</p>
        <label htmlFor="wei">Ponderación <Tip text={TERMS.weighting} /></label>
        <select id="wei" value={s.weighting} onChange={(e) => set({ weighting: e.target.value as Spec["weighting"] })}><option value="ew">Equiponderada (EW)</option><option value="vw">Ponderada por capitalización (VW)</option></select>
      </div>
      <div className="f-block">
        <h3>Dinero y costes</h3>
        <label htmlFor="cap">Capital inicial, en dólares</label>
        <CapitalInput value={capital} onChange={setCapital} />
        <label htmlFor="cost">Coste por dólar negociado, en % <Tip text="Comisión y horquilla de cada compra y de cada venta. El estudio usa un 0,25 %." /></label>
        <CostInput value={s.cost} onChange={(cost) => set({ cost })} />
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

function Verdict({ d, pm, capital }: { d: Result; pm: PMeta; capital: number }) {
  const a = d.stats, from = capital * d.startEquity, to = from * (1 + a.total), n = d.held.length, fresh = d.held[0] === d.simulated[0];
  const refs = [...COMPARABLE[d.spec.legs], "market" as const].filter((k, i, v) => d.refs[k] && v.indexOf(k) === i);
  const csv = () => download("cartera.csv", [["Mes", "Cartera, después de costes", "Cartera, antes de costes", ...refs.map((k) => REF[k].name), "Negociado sobre el capital", "Posiciones largas", "Posiciones cortas", "Exposición larga", "Exposición corta"],
    ...d.held.map((m, i) => [String(m), d.net[i] + d.rf[i], d.gross[i] + d.rf[i], ...refs.map((k) => d.refs[k]!.net[i] + d.rf[i]), d.turnover[i], d.n.long?.[i] ?? null, d.n.short?.[i] ?? null, d.exposure.long?.[i] ?? null, d.exposure.short?.[i] ?? null])]);
  const when = n === 1 ? `en ${month(d.held[0], true)}` : `de ${month(d.held[0], true)} a ${month(d.held[n - 1], true)}`;
  return (
    <section className="bt-verdict">
      <div>
        <h2>{fresh ? `${num(from)} $ se habrían convertido en ${num(to)} $` : `La cartera habría pasado de ${num(from)} $ a ${num(to)} $`}</h2>
        <p>{signalName(d.spec.signal, pm)}, gestión {POLICY[d.spec.policy].name.charAt(0).toLowerCase() + POLICY[d.spec.policy].name.slice(1)}, {when}: {a.cagr == null ? `un ${spct(a.total)} en total` : `un ${spct(a.cagr)} al año`}, después de costes. {d.spec.legs === "ls"
          ? `Tiene el mismo importe largo que corto, y el capital en letras del Tesoro. Eso no la hace neutral al mercado. ${betaText(a.marketBeta, a.marketBetaT)}${a.marketBeta == null ? "" : "."}`
          : `Tiene todo el dinero en acciones, así que se mide contra el universo que podía comprar y contra el mercado. ${betaText(a.marketBeta, a.marketBetaT)}${a.marketBeta == null ? "" : "."}`}</p>
      </div>
      <div className="bench-actions"><button type="button" className="on-violet" onClick={csv}>Exportar</button></div>
    </section>
  );
}

function Kpis({ d }: { d: Result }) {
  const a = d.stats, ref = d.spec.legs === "long" ? "universe" as const : d.refs.tv ? "tv" as const : "hml" as const, b = d.refs[ref]!.stats, who = { universe: "Universo", tv: "Sin IA", hml: "Factor valor" }[ref];
  const names = [d.n.long, d.n.short].filter((x): x is number[] => !!x).map((x) => num(x.reduce((s, v) => s + v, 0) / x.length)), year = a.cagr != null, main = d.refs[COMPARABLE[d.spec.legs][0]] ?? d.refs.hml!;
  const traded = d.turnover.slice(d.held[0] === d.simulated[0] ? 1 : 0).reduce((s, v) => s + v, 0) / 2, cost = d.contribution.cost, sure = a.alpha != null && Math.abs(a.alphaT!) >= 1.96;
  const excess = year ? a.mean! : a.excess, over = year ? main.diff.mean! : main.diff.excess;
  return (
    <>
      <div className="stats three ways">
        <Stat label="Rentabilidad absoluta" value={year ? `${spct(a.cagr)} al año` : spct(a.total)} tone={(a.cagr ?? a.total) >= 0 ? "up" : "down"} note={`${year ? `${spct(a.total, 0)} en total. ` : ""}Incluye las letras del Tesoro, que dieron un ${pct(d.refs.bills!.stats[year ? "cagr" : "total"])}${year ? " al año" : ""}.`} help={TERMS.cagr} />
        <Stat label="Exceso de rentabilidad" value={`${spct(excess)}${year ? " al año" : ""}`} tone={excess >= 0 ? "up" : "down"} note={`Sobre las letras del Tesoro. Frente a ${d.spec.legs === "long" ? "todo el universo elegible" : d.refs.tv ? "las mismas reglas sin IA" : "el factor valor"}, ${spct(over)}.`} help="Lo que gana por encima de no arriesgar. Es una media de los meses, sin componer, así que no se resta de la rentabilidad anual." />
        <Stat label="Alfa ajustado al riesgo" value={a.alpha == null ? "–" : `${spct(a.alpha)} al año`} tone={a.alpha == null ? undefined : a.alpha >= 0 ? "up" : "down"} note={a.alpha == null ? "Hacen falta al menos 24 meses." : `${sure ? "Distinto de cero" : "No se distingue de cero"}: estadístico t = ${num(a.alphaT!, 2)}, intervalo del 95 % de ${spct(a.alphaLo)} a ${spct(a.alphaHi)}. ${d.official && d.held[0] === d.simulated[0] && d.held[d.held.length - 1] === d.simulated[1] ? "Cifra del estudio, sin corregir por el número de pruebas." : "Exploratorio."}`} help="Lo que queda del exceso tras descontar los seis factores de Fama y French: mercado, tamaño, valor, rentabilidad, inversión y momento. Estadístico t de Newey-West con 3 retardos." />
      </div>
      <div className="stats six">
        <Stat label="Volatilidad anual" value={pct(a.vol)} note={a.vol == null ? "Hacen falta 6 meses" : `${who}, ${pct(b.vol)}`} help={TERMS.vol} />
        <Stat label="Ratio de Sharpe" value={a.sharpe == null ? "–" : num(a.sharpe, 2)} note={a.sharpe == null ? "Hacen falta 12 meses" : `${who}, ${num(b.sharpe ?? NaN, 2)}`} help={TERMS.sharpe} />
        <Stat label="Ratio de Sortino" value={a.sortino == null ? "–" : num(a.sortino, 2)} note={a.sortino == null ? "Hacen falta 12 meses" : `${who}, ${num(b.sortino ?? NaN, 2)}`} help={TERMS.sortino} />
        <Stat label="Máx. drawdown" value={pct(a.maxDrawdown)} note={`${who}, ${pct(b.maxDrawdown)}`} help={TERMS.drawdown} />
        <Stat label={year ? "Rotación anual" : "Rotación"} value={pct(year ? d.rotation : traded, 0)} note={`Los costes restan un ${pct(year ? (cost * 12) / d.held.length : cost)}${inPeriod(d)}`} help={`${TERMS.rotation} No cuenta la primera compra.`} />
        <Stat label="Empresas por mes" value={names.join(" / ")} note={d.n.short ? "largas / cortas" : "largas"} />
      </div>
    </>
  );
}
