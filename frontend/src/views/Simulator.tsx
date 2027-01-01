// The portfolio simulator: the summary first, then one tab for each question. The rules open beside it when asked for.
import { useEffect, useState } from "react";
import { MULTIPLES, MULTIPLES_HELP, SECTOR_ES } from "../engine/catalog.ts";
import { month, num, parse, pct, spct } from "../lib/format.ts";
import { ALL, COMPARABLE, DRIFTING, MODEL, POLICY, POLICY_ORDER, REF, TERMS, base, recall, remember, type PMeta, type Policy, type Result, type Spec } from "../lib/portfolios.ts";
import { pts } from "../lib/columns.ts";
import { BENCH } from "../lib/families.ts";
import { familyName } from "../lib/naming.ts";
import { Loading, Panel, Problem, Seg, Stat, Tip, download, useActiveTab } from "../ui/parts.tsx";
import { CostInput } from "./Filters.tsx";
import { Costs, Funding, Overview, Returns, Risk } from "./SimulatorResults.tsx";

const VIEWS = [["resumen", "Resumen"], ["rentabilidad", "Rentabilidad"], ["riesgo", "Riesgo"], ["exposicion", "Exposición y financiación"], ["costes", "Costes y rotación"]] as const;
type View = (typeof VIEWS)[number][0];
interface Run { data?: Result; error?: string; loading: boolean; retry: () => void }

export function Simulator({ pm, spec, set, capital, setCapital, run: r, rules, onClose }: { pm: PMeta; spec: Spec; set: (p: Partial<Spec>) => void; capital: number; setCapital: (v: number) => void; run: Run; rules: boolean; onClose: () => void }) {
  const [view, setView] = useState<View>(() => (VIEWS.find(([k]) => k === recall("ver"))?.[0] ?? "resumen"));
  useEffect(() => remember({ ver: view }), [view]);
  const d = r.data;
  useActiveTab(`${view}${!d}`);
  return (
    <div className="split">
      {rules && <aside className="side open"><Panel title="Reglas de la cartera" action={<button type="button" className="icon" aria-label="Ocultar las reglas" onClick={onClose}>×</button>}><Config pm={pm} s={spec} set={set} capital={capital} setCapital={setCapital} /><button type="button" className="primary wide-button small-only" onClick={onClose}>Ver los resultados</button></Panel></aside>}
      <div className="main-col">
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Simulando la cartera" />}
        {d && (
          <div className={r.loading || r.error ? "stale" : ""}>
            <nav className="subtabs" aria-label="Análisis de la cartera">{VIEWS.map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{t}</button>)}</nav>
            {view === "resumen" && <><Headline d={d} capital={capital} /><Overview d={d} pm={pm} capital={capital} /></>}
            {view === "rentabilidad" && <Returns d={d} capital={capital} />}
            {view === "riesgo" && <Risk d={d} />}
            {view === "exposicion" && <Funding d={d} capital={capital} />}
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
        <h3>Señal de valoración</h3>
        <Seg label="Señal" value={sig.kind} onChange={(kind) => set({ signal: { ...sig, kind, models: sig.models.length ? sig.models : pm.four } })} options={[{ v: "ia", t: "Modelos de IA" }, { v: "tv", t: "Traditional Value" }]} />
        {sig.kind === "ia" ? (
          <>
            {pm.models.map((m) => (
              <label key={m.id} className="check model"><input type="checkbox" checked={sig.models.includes(m.id)} disabled={sig.models.length === 1 && sig.models[0] === m.id} onChange={() => set({ signal: { ...sig, models: flip(sig.models, m.id) } })} />
                <span>{MODEL[m.id]?.name ?? m.name} <Tip text={`${MODEL[m.id]?.what ?? ""}${m.pointInTime ? "" : " Sus hiperparámetros se eligieron con datos posteriores a muchos de los meses simulados, lo que puede favorecer sus resultados."}`} />{!m.pointInTime && <small>ajustado con todo el periodo</small>}</span></label>
            ))}
            <p className="quiet">Con varios modelos, la señal es la media de sus valoraciones.</p>
          </>
        ) : <p className="quiet">Sin IA: una empresa está infravalorada si su múltiplo está por debajo de la mediana del mes.</p>}
        <span className="label">Múltiplos <Tip text={MULTIPLES_HELP} /></span>
        <div className="chips">{ALL.map((k, i) => <button key={k} type="button" className="chip" title={MULTIPLES[i].long} aria-pressed={sig.multiples.includes(k)} disabled={sig.multiples.length === 1 && sig.multiples[0] === k} onClick={() => set({ signal: { ...sig, multiples: ALL.filter((x) => flip(sig.multiples, k).includes(x)) } })}>{MULTIPLES[i].name}</button>)}</div>
      </div>
      <div className="f-block">
        <h3>Política de gestión</h3>
        <label htmlFor="pol">Apertura y cierre de posiciones</label>
        <select id="pol" value={s.policy} onChange={(e) => set({ policy: e.target.value as Policy })}>{POLICY_ORDER.map((p) => <option key={p} value={p} disabled={p === "DK" && alone}>{POLICY[p].name}</option>)}</select>
        <p className="quiet">{POLICY[s.policy].what}</p>
        {s.policy === "B" && <><label htmlFor="mon">Meses que se mantiene cada tramo</label><select id="mon" value={s.months} onChange={(e) => set({ months: +e.target.value })}>{[2, 3, 4, 6, 9, 12, 18, 24].map((n) => <option key={n} value={n}>{n} meses{n === 3 ? " (la del estudio)" : ""}</option>)}</select></>}
        {DRIFTING.includes(s.policy) && <label className="check"><input type="checkbox" checked={s.reset} onChange={(e) => set({ reset: e.target.checked })} /><span>Reajustar los pesos cada mes <Tip text="Sin marcar, el peso de cada posición varía con su precio y la rotación es menor." /></span></label>}
        <span className="label">Exposición</span>
        <Seg label="Exposición" value={s.legs} onChange={(legs) => set({ legs })} options={[{ v: "ls", t: "Long-Short" }, { v: "long", t: "Long-Only" }]} />
        <p className="quiet">{s.legs === "ls" ? "Long en infravaloradas y Short en sobrevaloradas, por el mismo importe." : "Solo posiciones Long en infravaloradas."}</p>
        <label htmlFor="wei">Ponderación <Tip text={TERMS.weighting} /></label>
        <select id="wei" value={s.weighting} onChange={(e) => set({ weighting: e.target.value as Spec["weighting"] })}><option value="ew">Equiponderada (EW)</option><option value="vw">Ponderada por capitalización (VW)</option></select>
      </div>
      <div className="f-block">
        <h3>Capital y costes</h3>
        <label htmlFor="cap">Capital inicial, en dólares</label>
        <CapitalInput value={capital} onChange={setCapital} />
        <label htmlFor="cost">Coste por dólar negociado, en % <Tip text="Comisión y horquilla de cada compra y de cada venta. El estudio usa un 0,25 %." /></label>
        <CostInput value={s.cost} onChange={(cost) => set({ cost })} />
      </div>
      <details className="f-block more">
        <summary>Reglas avanzadas</summary>
        {s.policy !== "DK" && <label className="check"><input type="checkbox" checked={s.filter} disabled={alone} onChange={(e) => set({ filter: e.target.checked })} /><span>Filtro de confianza <Tip text="Excluye de las nuevas posiciones el tercio de empresas con más desacuerdo entre las valoraciones. Necesita al menos dos modelos." /></span></label>}
        <label htmlFor="mx">Peso máximo de una empresa</label>
        <select id="mx" value={s.cap} onChange={(e) => set({ cap: +e.target.value })}>{[[0.01, "1 %"], [0.02, "2 %"], [0.05, "5 % (el del estudio)"], [0.1, "10 %"], [0, "Sin tope"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        {s.weighting === "ew" && <><label htmlFor="fl">Filtro de tamaño</label><select id="fl" value={s.floor} onChange={(e) => set({ floor: +e.target.value })}>{[[0, "Incluir todas"], [0.2, "Sin el 20 % menor (la del estudio)"], [0.5, "Sin la mitad menor"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></>}
        <label htmlFor="mc">Capitalización mínima</label>
        <select id="mc" value={s.minCap} onChange={(e) => set({ minCap: +e.target.value })}>{[0, 100, 300, 1000, 5000, 10000].map((v) => <option key={v} value={v}>{v ? (v >= 1000 ? `${num(v / 1000)} mil M$` : `${v} M$`) : "Sin mínimo"}</option>)}</select>
        <span className="label">Sectores</span>
        <div className="chips">{pm.sectors.map((x, i) => <button key={x} type="button" className="chip" aria-pressed={s.sectors.includes(i)} onClick={() => set({ sectors: s.sectors.includes(i) ? s.sectors.filter((v) => v !== i) : [...s.sectors, i].sort((a, b) => a - b) })}>{SECTOR_ES[x] ?? x}</button>)}</div>
      </details>
      <button type="button" className="text" onClick={() => set(base(pm))}>Restablecer la cartera principal</button>
    </div>
  );
}

function CapitalInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null);
  const done = () => { if (t !== null) { const v = parse(t); if (v > 0) onChange(Math.min(1e12, Math.max(1, v))); setT(null); } };
  return <input id="cap" inputMode="decimal" value={t ?? num(value)} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />;
}

/** The answer in one look: the capital, and six figures against the benchmark of the portfolio. */
/** A figure never leaves its unit alone on the next line. */
const tight = (t: string) => t.replace(/ (?=(%|pp)$)/, "\u00a0");

function Headline({ d, capital }: { d: Result; capital: number }) {
  const a = d.stats, from = capital * d.startEquity, to = from * (1 + a.total), n = d.held.length, year = a.cagr != null;
  const key = COMPARABLE[d.spec.legs].find((k) => d.refs[k])!, b = d.refs[key]!, who = BENCH[key].short, gap = year ? a.cagr! - b.stats.cagr! : a.total - b.stats.total;
  const refs = [...COMPARABLE[d.spec.legs], "market" as const].filter((k, i, v) => d.refs[k] && v.indexOf(k) === i);
  const csv = () => download("cartera.csv", [["Mes", `${familyName(d.spec)}, después de costes`, `${familyName(d.spec)}, antes de costes`, ...refs.map((k) => REF[k].name), "Negociado sobre el capital", "Posiciones Long", "Posiciones Short", "Exposición Long", "Exposición Short"],
    ...d.held.map((m, i) => [String(m), d.net[i] + d.rf[i], d.gross[i] + d.rf[i], ...refs.map((k) => d.refs[k]!.net[i] + d.rf[i]), d.turnover[i], d.n.long?.[i] ?? null, d.n.short?.[i] ?? null, d.exposure.long?.[i] ?? null, d.exposure.short?.[i] ?? null])]);
  const t = b.diff.t == null ? "" : ` La diferencia media mensual tiene un estadístico t de ${num(b.diff.t, 2)}.`;
  return (
    <>
      <section className="bt-verdict slim">
        <div><h2>{num(from)} $ <span aria-label="a">→</span> {num(to)} $</h2><p>Capital inicial y final, {n === 1 ? month(d.held[0], true) : `de ${month(d.held[0], true)} a ${month(d.held[n - 1], true)}`}. Simulación histórica, después de costes.</p></div>
        <div className="bench-actions"><button type="button" className="on-violet" onClick={csv}>Exportar</button></div>
      </section>
      <div className="stats six">
        <Stat label={year ? "Rentabilidad anualizada" : "Rentabilidad"} value={spct(a.cagr ?? a.total)} tone={(a.cagr ?? a.total) >= 0 ? "up" : "down"} note={year ? `${spct(a.total, 0)} acumulada` : "En el periodo"} help={TERMS.cagr} />
        <Stat label="Frente al benchmark" value={pts(gap)} tone={gap >= 0 ? "up" : "down"} note={tight(`${who}: ${spct(year ? b.stats.cagr : b.stats.total)}`)} help={`${BENCH[key].what} Resta de las dos rentabilidades${year ? " anualizadas" : ""}, en puntos porcentuales.${t}`} />
        <Stat label="Alfa anual" value={a.alpha == null ? "–" : spct(a.alpha)} tone={a.alpha == null ? undefined : a.alpha >= 0 ? "up" : "down"} note={a.alpha == null ? "Requiere 24 meses" : `t = ${num(a.alphaT!, 2)}${Math.abs(a.alphaT!) >= 1.96 ? "" : ", no significativo"}`} help={`${TERMS.alpha}${a.alpha == null ? "" : ` Intervalo del 95 %: de ${spct(a.alphaLo)} a ${spct(a.alphaHi)}.`} ${TERMS.t}`} />
        <Stat label="Volatilidad anual" value={pct(a.vol)} note={a.vol == null ? "Requiere 6 meses" : tight(`${who}: ${pct(b.stats.vol)}`)} help={TERMS.vol} />
        <Stat label="Ratio de Sharpe" value={a.sharpe == null ? "–" : num(a.sharpe, 2)} note={a.sharpe == null ? "Requiere 12 meses" : tight(`${who}: ${num(b.stats.sharpe ?? NaN, 2)}`)} help={TERMS.sharpe} />
        <Stat label="Máx. drawdown" value={pct(a.maxDrawdown)} note={tight(`${who}: ${pct(b.stats.maxDrawdown)}`)} help={TERMS.drawdown} />
      </div>
    </>
  );
}
