// Several portfolios at once, over the same months and with the same definitions.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { api, useLoad } from "../lib/api.ts";
import { month, num, pct, spct } from "../lib/format.ts";
import { ALL, MODEL, POLICY, POLICY_ORDER, base, pack, recall, remember, revive, specName, unpack, type Compared, type Comparison, type Multiple, type PMeta, type Policy, type Spec } from "../lib/portfolios.ts";
import { Dots, Intervals, Legend, LineChart } from "../ui/charts.tsx";
import { PALETTE, falling, grow, plus } from "../ui/finance.ts";
import { Loading, Panel, Problem, Range2, Seg, Tip, download } from "../ui/parts.tsx";
import { CostInput } from "./Filters.tsx";
import { tidy, type SavedPortfolio } from "./Simulator.tsx";

interface Entry { c: number; name?: string; spec: Spec } // c: its colour, which stays with it when others go
const MAX = 6;
const entries = (specs: Partial<Spec>[], pm: PMeta): Entry[] => specs.map((s, c) => ({ c, spec: tidy({ ...base(pm), ...s }, pm) }));
const ia = (models: string[], multiples: Multiple[] = ALL): Spec["signal"] => ({ kind: "ia", models, multiples });
const TEMPLATES: { t: string; what: string; set: (pm: PMeta) => Partial<Spec>[] }[] = [
  { t: "IA frente a tradicional", what: "Con tres formas de gestionar", set: (pm) => (["A", "C", "D"] as Policy[]).flatMap((policy) => [{ policy, signal: ia(pm.four) }, { policy, signal: { kind: "tv" as const, models: [], multiples: ALL } }]) },
  { t: "Modelos", what: "Cada uno solo y todos juntos", set: (pm) => [{ signal: ia(pm.four) }, ...pm.four.map((m) => ({ signal: ia([m]) }))] },
  { t: "Múltiplos", what: "Cada señal sola y las tres", set: (pm) => [{ signal: ia(pm.four) }, ...ALL.map((k) => ({ signal: ia(pm.four, [k]) }))] },
  { t: "Formas de gestionar", what: "La misma señal, otra rotación", set: () => (["A", "Q", "B", "C", "D", "D12"] as Policy[]).map((policy) => ({ policy })) },
];

export function Compare({ pm, head, mine, onOpen }: { pm: PMeta; head: ReactNode; mine: SavedPortfolio[]; onOpen: (s: Spec) => void }) {
  const [list, setList] = useState<Entry[]>(() => unpack<Entry[]>(recall("comparar"))?.map((e) => ({ ...e, spec: revive(e.spec, pm) })) ?? entries([{ signal: ia(pm.four) }, { signal: { kind: "tv", models: [], multiples: ALL } }, { policy: "C" }, { policy: "D" }], pm));
  useEffect(() => remember({ comparar: pack(list) }), [list]);
  const specs = list.map((e) => e.spec);
  const r = useLoad(list.length ? JSON.stringify(specs) : null, (signal) => api<Comparison>("/portfolios/compare", { body: { specs }, signal }), 350);
  const d = r.data && r.data.rows.length === list.length ? r.data : null;
  const names = useMemo(() => list.map((e) => e.name ?? shortName(e.spec, pm)), [list, pm]);
  const add = (spec: Spec, name?: string) => setList((o) => { const free = PALETTE.findIndex((_, i) => !o.some((e) => e.c === i)); return o.length >= MAX || free < 0 ? o : [...o, { c: free, spec: tidy(spec, pm), name }]; });
  const every = (p: Partial<Spec>) => setList((o) => o.map((e) => ({ ...e, spec: tidy({ ...e.spec, ...p }, pm) })));
  const s0 = list[0]?.spec ?? base(pm), last = pm.held.length - 1, at = (m: number, none: number) => { const i = pm.held.indexOf(m); return i < 0 ? none : i; };
  return (
    <div className="split">
      <div className="main-col">
        {head}
        <div className="presets">{TEMPLATES.map((t) => <button key={t.t} type="button" onClick={() => setList(entries(t.set(pm).map((x) => ({ ...x, from: s0.from, to: s0.to, cost: s0.cost, weighting: s0.weighting, legs: s0.legs })), pm))}><strong>{t.t}</strong><span>{t.what}</span></button>)}</div>
        <Panel title="Qué carteras" note={`Hasta ${MAX}. La primera es la referencia de las diferencias.`}>
          <ul className="picked">{list.map((e, i) => (
            <li key={e.c}><i style={{ background: PALETTE[e.c] }} /><span><b>{names[i]}</b>{i === 0 && <span className="verdict-chip yes">Referencia</span>}{d && !d.rows[i].official && <span className="verdict-chip no" title="Se aparta de las carteras del estudio">Tuya</span>}</span>
              <span className="acts">{i > 0 && <button type="button" className="text" onClick={() => setList((o) => [o[i], ...o.filter((_, k) => k !== i)])}>Usar de referencia</button>}<button type="button" className="text" onClick={() => onOpen(e.spec)}>Abrir en el simulador</button><button type="button" className="icon" aria-label={`Quitar ${names[i]}`} disabled={list.length === 1} onClick={() => setList((o) => o.filter((_, k) => k !== i))}>×</button></span></li>
          ))}</ul>
          {list.length < MAX && <Adder pm={pm} like={s0} onAdd={add} mine={mine} />}
          <div className="common">
            <div><span className="label">Exposición de todas</span><Seg label="Exposición" value={s0.legs} onChange={(legs) => every({ legs })} options={[{ v: "ls", t: "Compra y corto" }, { v: "long", t: "Solo compra" }]} /></div>
            <div><span className="label">Reparto del dinero</span><Seg label="Reparto" value={s0.weighting} onChange={(weighting) => every({ weighting })} options={[{ v: "ew", t: "Igual" }, { v: "vw", t: "Por capitalización" }]} /></div>
            <div><label htmlFor="cost">Coste, en % <Tip text="Por cada dólar comprado o vendido. El estudio usa un 0,25 %." /></label><CostInput value={s0.cost} onChange={(cost) => every({ cost })} /></div>
            <div className="grow"><span className="label">Periodo</span><Range2 label="Periodo" min={0} max={last} value={[at(s0.from, 0), at(s0.to, last)]} format={(i) => month(pm.held[i])} onChange={([a, b]) => { if (b - a >= 11) every({ from: pm.held[a], to: pm.held[b] }); }} /></div>
          </div>
        </Panel>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Simulando las carteras" />}
        {d && <div className={r.loading || r.error ? "stale" : ""}><Answer d={d} list={list} names={names} /></div>}
      </div>
    </div>
  );
}

/** Without what all of them share, so that the names fit. */
const shortName = (s: Spec, pm: PMeta) => specName({ ...s, weighting: "ew", legs: "ls" }, pm);

function Adder({ pm, like, onAdd, mine }: { pm: PMeta; like: Spec; onAdd: (s: Spec, name?: string) => void; mine: SavedPortfolio[] }) {
  const [who, setWho] = useState("four"), [what, setWhat] = useState("all"), [policy, setPolicy] = useState<Policy>("A");
  const multiples = what === "all" ? ALL : [what as Multiple];
  const signal: Spec["signal"] = who === "tv" ? { kind: "tv", models: [], multiples } : ia(who === "four" ? pm.four : who === "six" ? pm.six : [who], multiples);
  const common = { from: like.from, to: like.to, cost: like.cost, weighting: like.weighting, legs: like.legs };
  return (
    <div className="adder">
      <div><label htmlFor="ad-w">Señal</label><select id="ad-w" value={who} onChange={(e) => setWho(e.target.value)}><option value="four">IA, 4 modelos</option><option value="six">IA, 6 modelos</option><option value="tv">Valor tradicional</option>{pm.models.map((m) => <option key={m.id} value={m.id}>{MODEL[m.id]?.name ?? m.name}{m.pointInTime ? "" : " (con ajustes posteriores)"}</option>)}</select></div>
      <div><label htmlFor="ad-m">Múltiplos</label><select id="ad-m" value={what} onChange={(e) => setWhat(e.target.value)}><option value="all">Los tres</option>{ALL.map((k, i) => <option key={k} value={k}>Solo {MULTIPLES[i].name}</option>)}</select></div>
      <div><label htmlFor="ad-p">Gestión</label><select id="ad-p" value={policy} onChange={(e) => setPolicy(e.target.value as Policy)}>{POLICY_ORDER.map((p) => <option key={p} value={p}>{POLICY[p].name}</option>)}</select></div>
      <button type="button" className="ghost" onClick={() => onAdd({ ...base(pm), ...common, signal, policy })}>Añadir</button>
      {mine.length > 0 && <div><label htmlFor="ad-s">O una guardada</label><select id="ad-s" value="" onChange={(e) => { const x = mine.find((y) => y.key === e.target.value); if (x) onAdd(revive(x.data.spec, pm), x.name); }}><option value="">Elegir</option>{mine.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></div>}
    </div>
  );
}

function Answer({ d, list, names }: { d: Comparison; list: Entry[]; names: string[] }) {
  const [log, setLog] = useState(true), [market, setMarket] = useState(true);
  const [sort, setSort] = useState<{ k: number; asc: boolean } | null>(null);
  const color = (i: number) => PALETTE[list[i].c];
  const series = [...d.rows.map((r, i) => ({ name: names[i], color: color(i), values: plus(r.net, d.rf), width: i === 0 ? 3 : 2 })), ...(market ? [{ name: "Bolsa de EE. UU.", color: "#9fb0c8", values: plus(d.market, d.rf), width: 1.8 }] : [])];
  const cols: { t: string; f: (r: Compared) => number | null | undefined; s: (v: number) => string; help?: string }[] = [
    { t: "Anual", f: (r) => r.stats.cagr, s: spct }, { t: "Volatilidad", f: (r) => r.stats.vol, s: pct }, { t: "Sharpe", f: (r) => r.stats.sharpe, s: (v) => num(v, 2) }, { t: "Sortino", f: (r) => r.stats.sortino, s: (v) => num(v, 2) }, { t: "Peor caída", f: (r) => r.stats.maxDrawdown, s: pct },
    { t: "Alfa antes de costes", f: (r) => r.grossAlpha, s: spct }, { t: "Alfa", f: (r) => r.stats.alpha, s: spct, help: "Descontados los seis factores y los costes." }, { t: "t", f: (r) => r.stats.alphaT, s: (v) => num(v, 2) }, { t: "Rotación", f: (r) => r.rotation, s: (v) => pct(v, 0) }, { t: "Empresas", f: (r) => r.names.long, s: (v) => num(v), help: "Compradas, de media cada mes." },
  ];
  const order = d.rows.map((_, i) => i);
  if (sort) order.sort((a, b) => ((cols[sort.k].f(d.rows[a]) ?? -Infinity) - (cols[sort.k].f(d.rows[b]) ?? -Infinity)) * (sort.asc ? 1 : -1));
  const diffs = d.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.diff?.alpha != null);
  const csv = () => download("comparacion.csv", [["Mes", ...names, "Bolsa"], ...d.held.map((m, t) => [String(m), ...d.rows.map((r) => r.net[t] + d.rf[t]), d.market[t] + d.rf[t]])]);
  return (
    <>
      <Panel title="Un dólar invertido" note={`Después de costes, de ${month(d.held[0], true)} a ${month(d.held[d.held.length - 1], true)}.`} action={<div className="inline"><label className="check"><input type="checkbox" checked={market} onChange={(e) => setMarket(e.target.checked)} />Bolsa</label><Seg label="Escala" value={log ? 1 : 0} onChange={(x) => setLog(x === 1)} options={[{ v: 1, t: "Proporcional" }, { v: 0, t: "Lineal" }]} /><button type="button" className="ghost" onClick={csv}>Exportar</button></div>}>
        <Legend series={series} />
        <LineChart x={d.held} log={log} height={330} format={(x) => `${num(x, x < 10 ? 2 : 0)} $`} label="Crecimiento de un dólar" series={series.map((s) => ({ ...s, values: grow(s.values) }))} />
        <h3 className="sub">Caída desde el máximo</h3>
        <LineChart x={d.held} zero height={160} format={(x) => pct(x, 0)} label="Caída desde el máximo" series={series.map((s) => ({ ...s, values: falling(s.values), width: 1.5 }))} />
      </Panel>
      <Panel title="Las mismas medidas para todas" note="Pulsa una columna para ordenar.">
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Cartera</th>{cols.map((c, k) => <th key={c.t} scope="col" className="n" aria-sort={sort?.k === k ? (sort.asc ? "ascending" : "descending") : undefined}><button type="button" onClick={() => setSort((o) => ({ k, asc: o?.k === k ? !o.asc : false }))}>{c.t}{sort?.k === k ? (sort.asc ? " ↑" : " ↓") : ""}</button>{c.help && <Tip text={c.help} />}</th>)}</tr></thead>
          <tbody>{order.map((i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{cols.map((c) => { const v = c.f(d.rows[i]); return <td key={c.t} className="n">{v == null ? "–" : c.s(v)}</td>; })}</tr>)}
            <tr className="ref"><td><i className="key" style={{ background: "#9fb0c8" }} />Bolsa de EE. UU.</td>{[spct(d.statsMarket.cagr), pct(d.statsMarket.vol), num(d.statsMarket.sharpe ?? NaN, 2), num(d.statsMarket.sortino ?? NaN, 2), pct(d.statsMarket.maxDrawdown), "", "", "", "", ""].map((v, k) => <td key={k} className="n">{v}</td>)}</tr></tbody></table></div>
      </Panel>
      {d.rows.length > 1 && (
        <div className="cards-2">
          <Panel title={`Diferencia con «${names[0]}»`} note="Alfa anual de tener cada cartera en lugar de la referencia, con su intervalo del 95 %.">
            {diffs.length ? <Intervals rows={diffs.map(({ r, i }) => ({ label: names[i], value: r.diff!.alpha!, lo: r.diff!.alphaLo!, hi: r.diff!.alphaHi!, color: color(i), note: `t = ${num(r.diff!.alphaT!, 2)}; p corregido, ${num(r.diff!.pHolm!, 2)}` }))} format={(v) => pct(v)} label="Diferencias de alfa" /> : <p className="quiet">Hacen falta al menos 24 meses.</p>}
            <p className="quiet">{diffs.some(({ r }) => r.diff!.pHolm! < 0.05) ? "Alguna diferencia supera la corrección por lo que hay en pantalla, pero no por todo lo que hayas probado antes: tómala como una pista." : "Ninguna diferencia se distingue de cero tras corregir por las que hay en pantalla."} Es un análisis exploratorio; la prueba del estudio está en Evidencia.</p>
          </Panel>
          <Panel title="¿Compensa operar más?" note="Alfa después de costes, según cuánto se renueva cada cartera al año."><Dots dots={d.rows.map((r, i) => ({ label: names[i], x: r.rotation, y: r.stats.alpha ?? 0, color: color(i), note: `antes de costes, ${spct(r.grossAlpha)}` }))} formatX={(v) => pct(v, 0)} formatY={(v) => pct(v)} titleX="Rotación anual" titleY="Alfa anual" height={280} label="Rotación y alfa" /><Legend series={d.rows.map((_, i) => ({ name: names[i], color: color(i) }))} /></Panel>
        </div>
      )}
      <div className="cards-2">
        <Panel title="Alfa de cada década" note="Una ventaja que solo aparece en una década no es estable.">
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Cartera</th>{d.rows[0].decades.map((x) => <th key={x.decade} scope="col" className="n">{x.decade}-{x.decade + 9}</th>)}</tr></thead><tbody>{d.rows.map((r, i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{r.decades.map((x) => <td key={x.decade} className={`n ${(x.alpha ?? 0) >= 0 ? "up" : "down"}`}>{spct(x.alpha)}<small>t = {num(x.alphaT ?? NaN, 1)}</small></td>)}</tr>)}</tbody></table></div>
        </Panel>
        {d.rows.length > 1 && <Panel title="¿Se mueven juntas?" note="Correlación entre sus rentabilidades mensuales."><div className="scroll"><table className="data tight corr"><thead><tr><th />{d.rows.map((_, i) => <th key={i} scope="col" className="n"><i style={{ background: color(i) }} title={names[i]} /></th>)}</tr></thead><tbody>{d.corr.map((row, i) => <tr key={i}><td><i className="key" style={{ background: color(i) }} />{names[i]}</td>{row.map((c, j) => <td key={j} className="n" style={{ background: i === j || c == null ? undefined : c >= 0 ? `rgba(67,121,255,${c * 0.5})` : `rgba(246,164,236,${-c * 0.9})` }}>{i === j ? "–" : num(c ?? NaN, 2)}</td>)}</tr>)}</tbody></table></div></Panel>}
      </div>
    </>
  );
}
