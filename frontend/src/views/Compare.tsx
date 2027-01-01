// Several portfolios at once, over the same months and with the same definitions.
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { api, useLoad } from "../lib/api.ts";
import { month, num, pct, spct } from "../lib/format.ts";
import { distinct, fullName, modelName } from "../lib/naming.ts";
import { applied, type Period } from "../lib/period.ts";
import { ALL, MODEL, POLICY, POLICY_ORDER, REF, TERMS, base, revive, type Compared, type Comparison, type Multiple, type PMeta, type Policy, type RefKey, type Spec } from "../lib/portfolios.ts";
import { Columns, Dots, Heat, Intervals, Legend, LineChart } from "../ui/charts.tsx";
import { PALETTE, falling, plus, trailing, wealth } from "../ui/finance.ts";
import { Loading, Panel, Problem, Seg, Tip, download } from "../ui/parts.tsx";
import { Setup } from "../ui/setup.tsx";
import { CostInput } from "./Filters.tsx";
import type { SavedPortfolio } from "./Carteras.tsx";
import { tidy } from "./Simulator.tsx";

export interface Entry { c: number; name?: string; spec: Spec } // c: its colour, which stays with it when others go
const MAX = 6;
const entries = (specs: Partial<Spec>[], pm: PMeta): Entry[] => specs.map((s, c) => ({ c, spec: tidy({ ...base(pm), ...s }, pm) }));
const ia = (models: string[], multiples: Multiple[] = ALL): Spec["signal"] => ({ kind: "ia", models, multiples });
export const startList = (pm: PMeta) => entries([{ signal: ia(pm.four) }, { signal: { kind: "tv", models: [], multiples: ALL } }, { policy: "C" }, { policy: "D" }], pm);
const TEMPLATES: { t: string; what: string; set: (pm: PMeta) => Partial<Spec>[] }[] = [
  { t: "Por familia", what: "ML Ensemble Value, ML Value, Traditional Value, Low Turnover y ML Confidence", set: (pm) => [{ signal: ia(pm.four) }, { signal: ia(["paper"], ["m2b"]) }, { signal: { kind: "tv", models: [], multiples: ALL } }, { policy: "C" }, { policy: "DK" }] },
  { t: "IA frente a Traditional Value", what: "Con tres políticas de gestión", set: (pm) => (["A", "C", "D"] as Policy[]).flatMap((policy) => [{ policy, signal: ia(pm.four) }, { policy, signal: { kind: "tv" as const, models: [], multiples: ALL } }]) },
  { t: "Modelos", what: "Cada modelo por separado y el ensemble", set: (pm) => [{ signal: ia(pm.four) }, ...pm.four.map((m) => ({ signal: ia([m]) }))] },
  { t: "Múltiplos", what: "Cada múltiplo por separado y los tres combinados", set: (pm) => [{ signal: ia(pm.four) }, ...ALL.map((k) => ({ signal: ia(pm.four, [k]) }))] },
  { t: "Políticas de gestión", what: "La misma señal con distinta gestión", set: () => (["A", "Q", "B", "C", "D", "D12"] as Policy[]).map((policy) => ({ policy })) },
];

export function Compare({ pm, list, setList, period, mine, onOpen, onCatalog }: { pm: PMeta; list: Entry[]; setList: Dispatch<SetStateAction<Entry[]>>; period: Period; mine: SavedPortfolio[]; onOpen: (s: Spec) => void; onCatalog: () => void }) {
  const body = useMemo(() => { const all = list.map((e) => applied(e.spec, period, pm)); return { specs: all.map((x) => x.spec), a: all[0]?.a, b: all[0]?.b }; }, [list, period, pm]);
  const r = useLoad(list.length ? JSON.stringify(body) : null, (signal) => api<Comparison>("/portfolios/compare", { body, signal }), 350);
  const d = r.data && r.data.rows.length === list.length ? r.data : null;
  const names = useMemo(() => { const auto = distinct(list.map((e) => e.spec)); return list.map((e, i) => e.name ?? auto[i]); }, [list]);
  const add = (spec: Spec, name?: string) => setList((o) => { const free = PALETTE.findIndex((_, i) => !o.some((e) => e.c === i)); return o.length >= MAX || free < 0 ? o : [...o, { c: free, spec: tidy(spec, pm), name }]; });
  const every = (p: Partial<Spec>) => setList((o) => o.map((e) => ({ ...e, spec: tidy({ ...e.spec, ...p }, pm) })));
  const s0 = list[0]?.spec ?? base(pm), shared = <T,>(f: (s: Spec) => T): T | "" => (list.every((e) => f(e.spec) === f(s0)) ? f(s0) : "");
  return (
    <>
        <div className="compare-with"><span>Comparaciones predefinidas</span>{TEMPLATES.map((t) => <button key={t.t} type="button" className="chip" title={t.what} onClick={() => setList(entries(t.set(pm).map((x) => ({ ...x, cost: s0.cost, weighting: s0.weighting, legs: s0.legs })), pm))}>{t.t}</button>)}</div>
        <Panel title="Carteras comparadas" note={`${list.length} de ${MAX}. Las diferencias se calculan respecto a la de referencia.`} action={<button type="button" className="ghost" onClick={onCatalog}>Elegir en el catálogo</button>}>
          <ul className="picked">{list.map((e, i) => (
            <li key={e.c}><i style={{ background: PALETTE[e.c] }} /><span><b title={fullName(e.spec)}>{names[i]}</b>{i === 0 && <span className="verdict-chip yes">Referencia</span>}{d && !d.rows[i].official && <span className="verdict-chip no" title="No forma parte de las carteras del estudio">Personalizada</span>}<Setup r={e.spec} /></span>
              <span className="acts">{i > 0 && <button type="button" className="text" onClick={() => setList((o) => [o[i], ...o.filter((_, k) => k !== i)])}>Usar como referencia</button>}<button type="button" className="text" onClick={() => onOpen(e.spec)}>Abrir</button><button type="button" className="icon" aria-label={`Quitar ${names[i]}`} disabled={list.length === 1} onClick={() => setList((o) => o.filter((_, k) => k !== i))}>×</button></span></li>
          ))}</ul>
          <div className="folds">
          {list.length < MAX && <details className="inner"><summary>Añadir cartera</summary><Adder pm={pm} like={s0} onAdd={add} mine={mine} /></details>}
          <details className="inner"><summary>Condiciones comunes: exposición, ponderación y costes</summary><div className="common">
            <div><span className="label">Exposición de todas</span><Seg label="Exposición" value={shared((s) => s.legs) as Spec["legs"]} onChange={(legs) => every({ legs })} options={[{ v: "ls", t: "Long-Short" }, { v: "long", t: "Long-Only" }]} /></div>
            <div><span className="label">Ponderación <Tip text={TERMS.weighting} /></span><Seg label="Ponderación" value={shared((s) => s.weighting) as Spec["weighting"]} onChange={(weighting) => every({ weighting })} options={[{ v: "ew", t: "Equiponderada (EW)" }, { v: "vw", t: "Por capitalización (VW)" }]} /></div>
            <div><label htmlFor="cost">Coste, en % <Tip text="Por cada dólar comprado o vendido. El estudio usa un 0,25 %." /></label><CostInput value={s0.cost} onChange={(cost) => every({ cost })} /></div>
          </div></details></div>
        </Panel>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Simulando las carteras" />}
        {d && <div className={r.loading || r.error ? "stale" : ""}><Answer d={d} list={list} names={names} /></div>}
    </>
  );
}

function Adder({ pm, like, onAdd, mine }: { pm: PMeta; like: Spec; onAdd: (s: Spec, name?: string) => void; mine: SavedPortfolio[] }) {
  const [who, setWho] = useState("four"), [what, setWhat] = useState("all"), [policy, setPolicy] = useState<Policy>("A");
  const multiples = what === "all" ? ALL : [what as Multiple];
  const signal: Spec["signal"] = who === "tv" ? { kind: "tv", models: [], multiples } : ia(who === "four" ? pm.four : who === "six" ? pm.six : [who], multiples);
  const common = { cost: like.cost, weighting: like.weighting, legs: like.legs };
  return (
    <div className="adder">
      <div><label htmlFor="ad-w">Señal</label><select id="ad-w" value={who} onChange={(e) => setWho(e.target.value)}><option value="four">Ensemble de 4 modelos</option><option value="six">Ensemble de 6 modelos</option><option value="tv">Traditional Value (sin IA)</option>{pm.models.map((m) => <option key={m.id} value={m.id}>{MODEL[m.id]?.name ?? m.name}{m.pointInTime ? "" : " (ajustado con todo el periodo)"}</option>)}</select></div>
      <div><label htmlFor="ad-m">Múltiplos</label><select id="ad-m" value={what} onChange={(e) => setWhat(e.target.value)}><option value="all">Los tres</option>{ALL.map((k, i) => <option key={k} value={k}>Solo {MULTIPLES[i].name}</option>)}</select></div>
      <div><label htmlFor="ad-p">Gestión</label><select id="ad-p" value={policy} onChange={(e) => setPolicy(e.target.value as Policy)}>{POLICY_ORDER.map((p) => <option key={p} value={p}>{POLICY[p].name}</option>)}</select></div>
      <button type="button" className="ghost" onClick={() => onAdd({ ...base(pm), ...common, signal, policy })}>Añadir</button>
      {signal.models.length > 1 && <p className="quiet wide-note">Modelos del ensemble: {signal.models.map(modelName).join(", ")}.</p>}
      {mine.length > 0 && <div><label htmlFor="ad-s">O una guardada</label><select id="ad-s" value="" onChange={(e) => { const x = mine.find((y) => y.key === e.target.value); if (x) onAdd(revive(x.data.spec, pm), x.name); }}><option value="">Elegir</option>{mine.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></div>}
    </div>
  );
}

const MEASURES = [["capital", "Capital"], ["rentabilidad", "Rentabilidad"], ["riesgo", "Riesgo"], ["caida", "Drawdown"], ["alfa", "Alfa"], ["costes", "Costes"], ["rotacion", "Rotación anual"]] as const;
type Measure = (typeof MEASURES)[number][0];
const running = (v: number[]) => { let s = 0; return v.map((x) => (s += x)); };

/** One measure over time for every portfolio, always with the same colours. */
function Over({ d, names, color }: { d: Comparison; names: string[]; color: (i: number) => string }) {
  const [m, setM] = useState<Measure>("capital"), [log, setLog] = useState(true), [on, setOn] = useState<RefKey[]>(["market"]);
  const n = d.held.length, roll = d.rows[0].rolling, x0 = [d.formed[0], ...d.held], against = m === "capital" || m === "caida";
  const lines = [...d.rows.map((r, i) => ({ name: names[i], color: color(i), r: plus(r.net, d.rf), width: i === 0 ? 3 : 2 })), ...(against ? on.filter((k) => d.refs[k]).map((k) => ({ name: REF[k].name, color: "#9fb0c8", r: plus(d.refs[k]!.net, d.rf), width: 1.8, dash: { market: "5 4", universe: "2 3", hml: "8 3", bills: "1 3", tv: "" }[k] })) : [])];
  const each = (f: (r: Compared) => (number | null)[]) => d.rows.map((r, i) => ({ name: names[i], color: color(i), values: f(r), width: i === 0 ? 3 : 2 }));
  const need = m === "alfa" ? roll.long : m === "riesgo" ? roll.short : m === "rotacion" ? 12 : 1, short = n < need;
  const years = [...new Set(d.held.map((x) => Math.floor(x / 100)))], yearly = d.rows.map((r, i) => ({ name: names[i], values: years.map((y) => d.held.reduce((w, h, t) => (Math.floor(h / 100) === y ? w * (1 + r.net[t] + d.rf[t]) : w), 1) - 1) }));
  const bars = d.rows.map((r, i) => ({ label: String.fromCharCode(65 + i), value: m === "alfa" ? r.stats.alpha ?? null : m === "riesgo" ? r.stats.vol : m === "rotacion" ? r.turnover.reduce((s, v) => s + v, 0) / 2 : r.stats.cagr ?? r.stats.total, color: color(i), note: names[i] }));
  const note: Record<Measure, string> = {
    capital: "Un dólar invertido, después de costes.", rentabilidad: n > 12 ? "Rentabilidad de cada año, después de costes." : "Rentabilidad total del periodo, después de costes.", riesgo: `Volatilidad anual, ventana móvil de ${roll.short} meses.`, caida: "Pérdida desde el máximo anterior.",
    alfa: `Alfa anual de seis factores después de costes, ventana móvil de ${roll.long} meses.`, costes: "Costes acumulados, en % del capital de cada mes.", rotacion: "Rotación anual, media móvil de 12 meses.",
  };
  return (
    <Panel title={{ capital: "Evolución del capital", rentabilidad: "Rentabilidad", riesgo: "Volatilidad", caida: "Drawdown", alfa: "Alfa móvil", costes: "Costes acumulados", rotacion: "Rotación anual" }[m]} note={note[m]} action={m === "capital" ? <Seg label="Escala" value={log ? 1 : 0} onChange={(v) => setLog(v === 1)} options={[{ v: 1, t: "Logarítmica" }, { v: 0, t: "Lineal" }]} /> : undefined}>
      <div className="seg-scroll measure"><Seg label="Qué comparar" value={m} onChange={setM} options={MEASURES.map(([v, t]) => ({ v, t }))} /></div>
      {against && <div className="compare-with"><span>Añadir</span>{(["market", "universe", "hml", "bills"] as RefKey[]).map((k) => <button key={k} type="button" className="chip" title={REF[k].what} aria-pressed={on.includes(k)} onClick={() => setOn(on.includes(k) ? on.filter((v) => v !== k) : [...on, k])}>{REF[k].short}</button>)}</div>}
      <Legend series={lines.map((l) => ({ name: l.name, color: l.color }))} />
      {m === "capital" ? <LineChart x={x0} log={log} height={340} format={(v) => `${num(v, v < 10 ? 2 : 0)} $`} label="Crecimiento de un dólar" series={lines.map((s) => ({ ...s, values: wealth(s.r) }))} />
        : m === "caida" ? <LineChart x={x0} zero height={300} format={(v) => pct(v)} label="Drawdown" series={lines.map((s) => ({ ...s, values: [0, ...falling(s.r)] }))} />
          : m === "costes" ? <LineChart x={d.held} zero height={300} format={(v) => pct(v)} label="Costes acumulados" series={each((r) => running(r.cost))} />
            : m === "rentabilidad" && n > 12 ? <Heat rows={yearly} cols={years.map(String)} format={(v) => spct(v)} top={0.3} label="Rentabilidad de cada año" time={years.map((y) => y * 100 + 1)} />
              : short || m === "rentabilidad" ? <><Columns bars={bars} format={(v) => pct(v)} height={220} label={m} /><p className="quiet">{bars.map((b) => `${b.label}: ${b.note}`).join(" · ")}. {short && `La medida móvil requiere ${need} meses: se muestra la cifra del periodo${m === "alfa" && n < 24 ? ", y el alfa necesita al menos 24" : ""}.`}</p></>
                : <LineChart x={d.held} zero height={300} format={(v) => pct(v, m === "rotacion" ? 0 : 1)} label={m} series={each((r) => (m === "riesgo" ? r.rolling.vol : m === "alfa" ? r.rolling.alpha : trailing(r.turnover, 12).map((v) => (v == null ? null : v * 6))))} />}
    </Panel>
  );
}

function Answer({ d, list, names }: { d: Comparison; list: Entry[]; names: string[] }) {
  const [view, setView] = useState<"medidas" | "contraste">("medidas"), [sort, setSort] = useState<{ k: number; asc: boolean } | null>(null);
  const color = (i: number) => PALETTE[list[i].c], year = d.held.length >= 12, refs = (["universe", "market", "hml", "bills"] as RefKey[]).filter((k) => d.refs[k]);
  const cols: { t: string; f: (r: Compared) => number | null | undefined; s: (v: number) => string; help?: string }[] = [
    { t: "Total", f: (r) => r.stats.total, s: (v) => spct(v, 0) }, { t: "Rentabilidad anualizada", f: (r) => r.stats.cagr, s: spct, help: TERMS.cagr }, { t: "Volatilidad", f: (r) => r.stats.vol, s: pct, help: TERMS.vol }, { t: "Sharpe", f: (r) => r.stats.sharpe, s: (v) => num(v, 2), help: TERMS.sharpe }, { t: "Sortino", f: (r) => r.stats.sortino, s: (v) => num(v, 2), help: TERMS.sortino }, { t: "Máx. drawdown", f: (r) => r.stats.maxDrawdown, s: pct, help: TERMS.drawdown }, { t: "Beta de mercado", f: (r) => r.stats.marketBeta, s: (v) => num(v, 2), help: TERMS.beta },
    { t: "Alfa antes de costes", f: (r) => r.grossAlpha, s: spct }, { t: "Alfa anual", f: (r) => r.stats.alpha, s: spct, help: TERMS.alpha }, { t: "Estadístico t", f: (r) => r.stats.alphaT, s: (v) => num(v, 2), help: TERMS.t }, { t: "Rotación anual", f: (r) => r.rotation, s: (v) => pct(v, 0), help: TERMS.rotation }, { t: "Empresas", f: (r) => r.names.long, s: (v) => num(v), help: "Número medio de posiciones Long por mes." },
  ];
  const order = d.rows.map((_, i) => i);
  if (sort) order.sort((a, b) => ((cols[sort.k].f(d.rows[a]) ?? -Infinity) - (cols[sort.k].f(d.rows[b]) ?? -Infinity)) * (sort.asc ? 1 : -1));
  const diffs = d.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.diff?.alpha != null);
  const csv = () => download("comparacion.csv", [["Mes", ...names, ...refs.map((k) => REF[k].name)], ...d.held.map((m, t) => [String(m), ...d.rows.map((r) => r.net[t] + d.rf[t]), ...refs.map((k) => d.refs[k]!.net[t] + d.rf[t])])]);
  return (
    <>
      <nav className="subtabs" aria-label="Resultados de la comparación">{([["medidas", "Evolución y medidas"], ["contraste", "Significación y estabilidad"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{t}</button>)}</nav>
      {view === "medidas" && <><Over d={d} names={names} color={color} />
      <Panel title="Medidas comparadas" note={`De ${month(d.held[0], true)} a ${month(d.held[d.held.length - 1], true)}, después de costes.${year ? "" : " Con menos de 12 meses no se anualizan."}`} action={<button type="button" className="ghost" onClick={csv}>Exportar</button>}>
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Cartera</th>{cols.map((c, k) => <th key={c.t} scope="col" className="n" aria-sort={sort?.k === k ? (sort.asc ? "ascending" : "descending") : undefined}><button type="button" onClick={() => setSort((o) => ({ k, asc: o?.k === k ? !o.asc : false }))}>{c.t}{sort?.k === k ? (sort.asc ? " ↑" : " ↓") : ""}</button>{c.help && <Tip text={c.help} />}</th>)}</tr></thead>
          <tbody>{order.map((i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{cols.map((c) => { const v = c.f(d.rows[i]); return <td key={c.t} className="n">{v == null ? "–" : c.s(v)}</td>; })}</tr>)}
            {refs.map((k) => { const v = d.refs[k]!.stats; return <tr key={k} className="ref"><td><i className="key" style={{ background: "#9fb0c8" }} />{REF[k].name}<Tip text={REF[k].what} /></td>{[spct(v.total, 0), spct(v.cagr), pct(v.vol), num(v.sharpe ?? NaN, 2), num(v.sortino ?? NaN, 2), pct(v.maxDrawdown), num(v.marketBeta ?? NaN, 2), "", "", "", "", ""].map((t, i) => <td key={i} className="n">{t}</td>)}</tr>; })}</tbody></table></div>
      </Panel>
      </>}
      {view === "contraste" && <>
      {d.rows.length > 1 && diffs.length > 0 && (
        <div className="cards-2">
          <Panel title={`Diferencia de alfa con ${names[0]}`} note="Alfa anual de la diferencia de rentabilidad con la referencia e intervalo del 95 %.">
            <Intervals rows={diffs.map(({ r, i }) => ({ label: names[i], value: r.diff!.alpha!, lo: r.diff!.alphaLo!, hi: r.diff!.alphaHi!, color: color(i), note: `t = ${num(r.diff!.alphaT!, 2)}; p corregido, ${num(r.diff!.pHolm!, 2)}` }))} format={(v) => pct(v)} label="Diferencias de alfa" />
            <p className="quiet">{diffs.some(({ r }) => r.diff!.pHolm! < 0.05) ? "Alguna diferencia es significativa al 5 % tras corregir por las mostradas, aunque no por otras comparaciones realizadas antes." : "Ninguna diferencia es significativa al 5 % tras corregir por las mostradas."} Análisis exploratorio; los contrastes del estudio están en Evidencia.</p>
          </Panel>
          <Panel title="Rotación y alfa" note="Alfa anual después de costes."><Dots dots={d.rows.map((r, i) => ({ label: names[i], x: r.rotation ?? 0, y: r.stats.alpha ?? 0, color: color(i), note: `antes de costes, ${spct(r.grossAlpha)}` }))} formatX={(v) => pct(v, 0)} formatY={(v) => pct(v)} titleX="Rotación anual" titleY="Alfa anual" height={280} label="Rotación y alfa" /><Legend series={d.rows.map((_, i) => ({ name: names[i], color: color(i) }))} /></Panel>
        </div>
      )}
      {d.held.length < 24 && <p className="notice">Con menos de 24 meses no se calculan el alfa ni las diferencias entre carteras.</p>}
      {year && <div className="cards-2">
        {d.rows[0].decades.length > 0 && <Panel title="Alfa por década">
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Cartera</th>{d.rows[0].decades.map((x) => <th key={x.decade} scope="col" className="n">{x.decade}-{x.decade + 9}</th>)}</tr></thead><tbody>{d.rows.map((r, i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{r.decades.map((x) => <td key={x.decade} className={`n ${(x.alpha ?? 0) >= 0 ? "up" : "down"}`}>{spct(x.alpha)}<small>t = {num(x.alphaT ?? NaN, 1)}</small></td>)}</tr>)}</tbody></table></div>
        </Panel>}
        {d.corr.length > 1 && <Panel title="Correlación de rentabilidades" note="Rentabilidades mensuales."><div className="scroll"><table className="data tight corr"><thead><tr><th />{d.rows.map((_, i) => <th key={i} scope="col" className="n"><i style={{ background: color(i) }} title={names[i]} /></th>)}</tr></thead><tbody>{d.corr.map((row, i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{row.map((c, j) => <td key={j} className="n" style={{ background: i === j || c == null ? undefined : c >= 0 ? `rgba(67,121,255,${c * 0.5})` : `rgba(246,164,236,${-c * 0.9})` }}>{i === j ? "–" : num(c ?? NaN, 2)}</td>)}</tr>)}</tbody></table></div></Panel>}
      </div>}
      </>}
    </>
  );
}
