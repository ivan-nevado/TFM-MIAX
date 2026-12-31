import { useMemo, useState, type ReactNode } from "react";
import { CATEGORY, MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { api, cached, items, newKey, remove, save, useLoad, type Backtest, type Holding, type Meta, type Saved, type Stats } from "../lib/api.ts";
import { month, num, pct, spct, usd } from "../lib/format.ts";
import { Columns, Legend, LineChart, MonthGrid, type Series } from "../ui/charts.tsx";
import { Loading, Panel, Problem, Range2, Seg, Stat, Tip, download, go, toast } from "../ui/parts.tsx";
import { CostInput, EVERYTHING, Filters, countFilters, toQuery, type Universe } from "./Filters.tsx";
import { pack, recall, remember, type PMeta } from "../lib/portfolios.ts";
import { Compare } from "./Compare.tsx";
import { Evidence } from "./Evidence.tsx";
import { Simulator, type SavedPortfolio } from "./Simulator.tsx";
import { SaveDialog } from "./Workbench.tsx";

export interface Strategy {
  signal: { m2b: number; v2a: number; v2s: number }; side: "ls" | "long" | "short"; pick: "group" | "top"; quantiles: number; top: number; weighting: "equal" | "value" | "signal";
  hold: number; neutral: boolean; breakpoints: "all" | "nyse"; cost: number; from: number; to: number; universe: Universe;
}
const base = (meta: Meta): Strategy => ({ signal: { m2b: 1, v2a: 1, v2s: 1 }, side: "ls", pick: "group", quantiles: 5, top: 50, weighting: "equal", hold: 1, neutral: false, breakpoints: "all", cost: 25, from: meta.months[0], to: meta.months[meta.months.length - 1], universe: EVERYTHING });
const query = (s: Strategy) => { const { universe, pick, top, ...r } = s; return { ...r, ...(pick === "top" ? { top } : {}), ...toQuery(universe) }; };
const SIDE = { ls: "Comprar baratas y vender caras", long: "Solo comprar baratas", short: "Solo vender caras" };

const PRESETS: { name: string; what: string; set: (s: Strategy) => Strategy }[] = [
  { name: "La del artículo", what: "Compra el 20 % más barato y vende el 20 % más caro, según capitalización", set: (s) => ({ ...s, signal: { m2b: 1, v2a: 0, v2s: 0 }, weighting: "value", breakpoints: "nyse" }) },
  { name: "Solo compras, grandes", what: "Las 50 más baratas de más de 5 mil M$, un año en cartera", set: (s) => ({ ...s, side: "long", pick: "top", hold: 12, universe: { ...EVERYTHING, minCap: 5000 } }) },
  { name: "Baratas y rentables", what: "Entre el 30 % con mayor ROE, las más baratas", set: (s) => ({ ...s, side: "long", hold: 3, universe: { ...EVERYTHING, filters: [{ var: "roe_wr", mode: "pct", min: 70, max: null }] } }) },
  { name: "Sin apuestas de sector", what: "Barato y caro dentro de cada sector", set: (s) => ({ ...s, neutral: true, hold: 3 }) },
];

/** Growth of 1 dollar, starting at 1 the month before the first return. */
export const grow = (r: (number | null)[]) => { let w = 1; return r.map((v) => (w *= 1 + (v ?? 0))); };
const dd = (r: (number | null)[]) => { let w = 1, top = 1; return r.map((v) => { w *= 1 + (v ?? 0); top = Math.max(top, w); return w / top - 1; }); };

type Tab = "simulador" | "comparar" | "evidencia" | "one" | "mix";
const TABS: { v: Tab; t: string; what: string }[] = [
  { v: "simulador", t: "Simulador", what: "¿Cómo habría ido tu cartera con estos modelos? Cada mes se decide solo con lo que se sabía entonces." },
  { v: "comparar", t: "Comparar", what: "Varias carteras a la vez, en los mismos meses y con las mismas medidas." },
  { v: "evidencia", t: "Evidencia", what: "Qué ha probado el estudio de las carteras y qué no." },
  { v: "one", t: "Una estrategia", what: "Una estrategia a medida con el modelo de Valorar y filtros de cuentas. Es para explorar: no forma parte del estudio de carteras." },
  { v: "mix", t: "Combinar varias", what: "Reparte el dinero entre varias de tus estrategias." },
];

export function BacktestView({ meta }: { meta: Meta }) {
  const pm = useLoad("portfolios", () => cached<PMeta>("/portfolios"));
  const [chosen, setChosen] = useState<Tab | null>(() => TABS.find((x) => x.v === recall("vista"))?.v ?? null);
  const saved = useLoad("strategies", items);
  // without the private data of the simulator, the page opens where it always did
  const tab = chosen ?? (pm.error ? "one" : "simulador"), here = TABS.find((x) => x.v === tab)!;
  const open = (v: Tab) => { remember({ vista: v }); setChosen(v); };
  const portfolios = (saved.data ?? []).filter((x): x is SavedPortfolio => x.kind === "cartera");
  const head = (
    <header className="page-head">
      <div><h1>Backtesting</h1><p>{here.what}</p></div>
      <div className="seg-scroll"><Seg label="Vista" value={tab} onChange={open} options={TABS} /></div>
    </header>
  );
  if (tab === "evidencia") return <Evidence head={head} />;
  if (tab === "simulador" || tab === "comparar") {
    if (!pm.data) return <div className="split"><div className="main-col">{head}{pm.loading ? <Loading text="Preparando las carteras" /> : <Closed text={pm.error ?? ""} retry={pm.retry} onEvidence={() => open("evidencia")} />}</div></div>;
    return tab === "simulador" ? <Simulator pm={pm.data} head={head} mine={portfolios} onSaved={saved.retry} />
      : <Compare pm={pm.data} head={head} mine={portfolios} onOpen={(spec) => { remember({ cartera: pack({ spec, capital: 100_000 }), ver: null }); open("simulador"); }} />;
  }
  return <Strategies meta={meta} tab={tab} head={head} saved={saved.data ?? []} refresh={saved.retry} />;
}

const Closed = ({ text, retry, onEvidence }: { text: string; retry: () => void; onEvidence: () => void }) => (
  <Panel title="El simulador de carteras no está disponible" note={`${text}${text.endsWith(".") ? "" : "."} Las conclusiones del estudio sí se pueden consultar.`}>
    <div className="inline"><button type="button" className="primary" onClick={onEvidence}>Ver la evidencia</button><button type="button" className="ghost" onClick={retry}>Reintentar</button></div>
  </Panel>
);

function Strategies({ meta, tab, head, saved, refresh }: { meta: Meta; tab: "one" | "mix"; head: ReactNode; saved: Saved[]; refresh: () => void }) {
  const [s, setS] = useState<Strategy>(() => base(meta));
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const mine = saved.filter((x): x is Saved<Strategy> => x.kind === "estrategia");
  const key = JSON.stringify(query(s));
  const r = useLoad(tab === "one" ? key : null, (signal) => api<Backtest>("/backtest", { body: query(s), signal }), 260);
  const set = (p: Partial<Strategy>) => setS((o) => ({ ...o, ...p }));
  return (
    <div className="split">
      {tab === "one" && (
        <aside className={`side ${open ? "open" : ""}`}>
          <button type="button" className="ghost side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Estrategia{countFilters(s.universe) > 0 && ` (${countFilters(s.universe)} filtros)`}</button>
          <Panel title="Tu estrategia"><Config meta={meta} s={s} set={set} /></Panel>
          <Panel title="En qué empresas"><Filters meta={meta} value={s.universe} onChange={(universe) => set({ universe })} /></Panel>
        </aside>
      )}
      <div className="main-col">
        {head}
        {tab === "one" ? (
          <>
            <div className="presets">
              {PRESETS.map((p) => <button key={p.name} type="button" onClick={() => setS(p.set({ ...base(meta), from: s.from, to: s.to, cost: s.cost }))}><strong>{p.name}</strong><span>{p.what}</span></button>)}
            </div>
            {mine.length > 0 && <div className="chips saved-strats"><span>Guardadas:</span>{mine.map((x) => <span key={x.key} className="chip with-x"><button type="button" onClick={() => setS({ ...base(meta), ...x.data })}>{x.name}</button><button type="button" aria-label={`Borrar ${x.name}`} onClick={() => remove(x.key).then(() => { refresh(); toast("Estrategia borrada"); }, (e: Error) => toast(e.message))}>×</button></span>)}</div>}
            {r.error && <Problem text={r.error} retry={r.retry} />}
            {!r.data && r.loading && <Loading text="Calculando la cartera" />}
            {r.data && <div className={r.loading || r.error ? "stale" : ""}><Results meta={meta} d={r.data} s={s} onSave={() => setSaving(true)} /></div>}
          </>
        ) : <Mix meta={meta} mine={mine} />}
      </div>
      {saving && <SaveDialog name={SIDE[s.side]} onClose={() => setSaving(false)} onSave={async (name) => { await save(newKey("estrategia"), "estrategia", name, s); refresh(); toast("Estrategia guardada"); }} />}
    </div>
  );
}

function Config({ meta, s, set }: { meta: Meta; s: Strategy; set: (p: Partial<Strategy>) => void }) {
  const last = meta.months.length - 1, on = [s.signal.m2b, s.signal.v2a, s.signal.v2s], keys = ["m2b", "v2a", "v2s"] as const;
  return (
    <div className="config">
      <div className="f-block">
        <h3>Señal <Tip text="Cada mes se ordenan las empresas por la diferencia entre lo que valen según el modelo y lo que cotizan. Aquí eliges qué múltiplos cuentan y cuánto." /></h3>
        {keys.map((k, i) => <div key={k} className="weight"><label htmlFor={`w${k}`}>{MULTIPLES[i].name}</label><input id={`w${k}`} type="range" min={0} max={1} step={0.1} value={s.signal[k]} onChange={(e) => { const v = { ...s.signal, [k]: +e.target.value }; if (v.m2b + v.v2a + v.v2s > 0) set({ signal: v }); }} /><b>{pct(on[i] / (on[0] + on[1] + on[2]), 0)}</b></div>)}
        <label className="check"><input type="checkbox" checked={s.neutral} onChange={(e) => set({ neutral: e.target.checked })} />Comparar cada empresa solo con las de su sector</label>
      </div>
      <div className="f-block">
        <h3>Cartera</h3>
        <label htmlFor="side">Qué hace</label>
        <select id="side" value={s.side} onChange={(e) => set({ side: e.target.value as Strategy["side"] })}>{Object.entries(SIDE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <span className="label">Cuántas empresas</span>
        <Seg label="Cómo se eligen" value={s.pick} onChange={(pick) => set({ pick })} options={[{ v: "group", t: "Un grupo" }, { v: "top", t: "Un número fijo" }]} />
        {s.pick === "group"
          ? <select aria-label="Tamaño del grupo" value={s.quantiles} onChange={(e) => set({ quantiles: +e.target.value })}>{[3, 4, 5, 10, 20].map((q) => <option key={q} value={q}>{q === 3 ? "El tercio extremo" : `El ${num(100 / q)} % extremo`}</option>)}</select>
          : <div className="weight"><label htmlFor="top">Por lado</label><input id="top" type="range" min={10} max={200} step={10} value={s.top} onChange={(e) => set({ top: +e.target.value })} /><b>{s.top}</b></div>}
        {s.pick === "group" && <label className="check"><input type="checkbox" checked={s.breakpoints === "nyse"} onChange={(e) => set({ breakpoints: e.target.checked ? "nyse" : "all" })} /><span>Cortar los grupos con las empresas de la NYSE <Tip text="Como en los trabajos académicos: así las muchas empresas pequeñas del NASDAQ no deciden dónde empieza cada grupo." /></span></label>}
        <label htmlFor="wt">Cómo se reparte el dinero</label>
        <select id="wt" value={s.weighting} onChange={(e) => set({ weighting: e.target.value as Strategy["weighting"] })}><option value="equal">Lo mismo en cada empresa</option><option value="value">Según su capitalización</option><option value="signal">Más cuanto más clara la señal</option></select>
      </div>
      <div className="f-block">
        <h3>Tiempo y costes</h3>
        <label htmlFor="hold">Meses en cartera <Tip text="Con 12 meses, la cartera es la media de las doce últimas selecciones: cada mes solo se renueva una parte y se opera mucho menos." /></label>
        <select id="hold" value={s.hold} onChange={(e) => set({ hold: +e.target.value })}>{[1, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 1 ? "1 mes" : `${h} meses`}</option>)}</select>
        <label htmlFor="cost">Coste por operación, en % <Tip text="Lo que se pierde en cada compra o venta: comisión y horquilla. En empresas grandes suele ser menor del 0,10 %; en las pequeñas puede pasar del 0,50 %." /></label>
        <CostInput value={s.cost} onChange={(cost) => set({ cost })} />
        <span className="label">Periodo</span>
        <Range2 label="Periodo" min={0} max={last} value={[Math.max(0, meta.months.indexOf(s.from)), meta.months.indexOf(s.to) < 0 ? last : meta.months.indexOf(s.to)]} format={(i) => month(meta.months[i])} onChange={([a, b]) => { if (b - a >= 11) set({ from: meta.months[a], to: meta.months[b] }); }} />
      </div>
    </div>
  );
}

function verdict(d: Backtest, side: Strategy["side"]): { title: string; text: string } {
  const a = d.stats, sig = Math.abs(a.alphaT ?? a.t) >= 1.96, al = a.alpha ?? a.mean;
  const ref = side === "long" ? ` El mercado ganó un ${pct(d.statsMarket.cagr)} al año en el mismo periodo.` : "";
  if (a.cagr < 0) return { title: `Habría perdido un ${pct(-a.cagr)} al año`, text: `La señal no funcionó con esta configuración.${ref}` };
  if (!sig) return { title: `Habría ganado un ${pct(a.cagr)} al año, sin pruebas de que no sea azar`, text: `Descontados los factores de riesgo conocidos queda un ${pct(al)} al año, pero la estadística no permite distinguirlo de cero (t = ${num(a.alphaT ?? a.t, 1)}).${ref}` };
  return { title: `Habría ganado un ${pct(a.cagr)} al año`, text: al > 0 ? `Descontados los factores de riesgo conocidos queda un ${pct(al)} al año, estadísticamente distinto de cero (t = ${num(a.alphaT ?? a.t, 1)}).${ref}` : `Descontados los factores de riesgo conocidos, el resultado es negativo: ${pct(al)} al año.${ref}` };
}

function Kpis({ a, extra }: { a: Stats; extra?: React.ReactNode }) {
  return (
    <div className={a.alpha == null ? "stats five" : "stats"}>
      <Stat label="Rentabilidad anual" value={spct(a.cagr)} tone={a.cagr >= 0 ? "up" : "down"} help="Rentabilidad anual compuesta: a qué ritmo habría crecido el dinero." />
      <Stat label="Volatilidad anual" value={pct(a.vol)} help="Cuánto oscila de un año a otro. La bolsa suele rondar el 15 %." />
      <Stat label="Ratio de Sharpe" value={a.sharpe == null ? "–" : num(a.sharpe, 2)} help="Rentabilidad por unidad de riesgo. Por encima de 0,5 es bueno; por encima de 1, excepcional." />
      <Stat label="Peor caída" value={pct(a.maxDrawdown)} help="Mayor pérdida desde un máximo hasta el mínimo siguiente." />
      {a.alpha != null && <Stat label="Alfa anual" value={spct(a.alpha)} tone={a.alpha >= 0 ? "up" : "down"} note={`t = ${num(a.alphaT!, 2)}`} help="Lo que queda tras descontar seis factores conocidos: mercado, tamaño, valor, rentabilidad, inversión y momento. Con t por encima de 2 es difícil que sea azar." />}
      {extra}
    </div>
  );
}

function Results({ meta, d, s, onSave }: { meta: Meta; d: Backtest; s: Strategy; onSave: () => void }) {
  const [log, setLog] = useState(true);
  const [side, setSide] = useState<"long" | "short">("long");
  const v = verdict(d, s.side);
  const series: Series[] = [{ name: "Tu estrategia", color: "var(--violet)", values: grow(d.net), width: 2.6, fill: true }, { name: "Bolsa de EE. UU.", color: "var(--cyan)", values: grow(d.market) }, ...(s.side !== "ls" || countFilters(s.universe) ? [{ name: "Todas las filtradas", color: "#9fb0c8", values: grow(d.universe) }] : [])];
  const Q = d.quantiles.length, show = s.side === "short" ? "short" : s.side === "long" ? "long" : side;
  const csv = () => download("backtest.csv", [["Mes", "Estrategia", "Antes de costes", "Baratas", "Caras", "Mercado", "Empresas"], ...d.months.map((m, i) => [String(m), d.net[i], d.gross[i], d.long[i], d.short[i], d.market[i], d.n[i]])]);
  return (
    <>
      <section className="bt-verdict"><div><h2>{v.title}</h2><p>{v.text}</p></div><div className="bench-actions"><button type="button" className="on-violet" onClick={csv}>Exportar</button><button type="button" className="on-violet" onClick={onSave}>Guardar</button></div></section>
      <Kpis a={d.stats} extra={<><Stat label="Meses en positivo" value={pct(d.stats.hit, 0)} /><Stat label="Rotación anual" value={pct(d.turnover, 0)} help="Qué parte de la cartera se cambia en un año. Un 100 % es renovarla entera una vez." note={s.cost > 0 ? `Cuesta ${pct(d.statsGross.mean - d.stats.mean)} al año` : "Sin costes"} /><Stat label="Empresas por mes" value={num(show === "short" ? d.held[1] : d.held[0])} note={s.side === "ls" ? "en cada lado" : undefined} /></>} />
      {d.monthsWithoutPortfolio > 0 && <p className="notice">En {d.monthsWithoutPortfolio} meses quedaban muy pocas empresas tras los filtros y no se formó cartera.</p>}
      <Panel title="Un dólar invertido" note={`De ${month(d.months[0], true)} a ${month(d.months[d.months.length - 1], true)}.`} action={<div className="inline"><Legend series={series} /><Seg label="Escala" value={log ? 1 : 0} onChange={(x) => setLog(x === 1)} options={[{ v: 1, t: "Proporcional" }, { v: 0, t: "Lineal" }]} /></div>}>
        <LineChart x={d.months} series={series} format={(x) => `${num(x, x < 10 ? 2 : 0)} $`} log={log} height={320} label="Crecimiento de un dólar" />
        <h3 className="sub">Caída desde el máximo</h3>
        <LineChart x={d.months} series={[{ name: "Tu estrategia", color: "var(--violet)", values: dd(d.net), area: true, width: 1.5 }]} format={(x) => pct(x, 0)} zero height={130} label="Caída desde el máximo anterior" />
      </Panel>
      <div className="cards-2">
        <Panel title="¿Ordena bien el modelo?" note="Rentabilidad anual de cada grupo, de las más caras a las más baratas. Si acierta, sube de izquierda a derecha.">
          <Columns bars={d.quantiles.map((q, i) => ({ label: i === 0 ? "Más caras" : i === Q - 1 ? "Más baratas" : String(i + 1), value: q.mean, color: i === Q - 1 ? "var(--violet)" : i === 0 ? "var(--pink)" : "#ccd6e8" }))} format={(x) => pct(x, Q > 10 ? 0 : 1)} label="Rentabilidad por grupo" height={230} />
        </Panel>
        <Panel title="Por qué las ve baratas o caras" note="Qué grupos de variables empujan el valor del modelo en cada lado, frente a la empresa media.">
          <Why meta={meta} d={d} />
        </Panel>
      </div>
      <Panel title="Año a año"><Columns bars={d.byYear.map((y) => ({ label: String(y.year), value: y.net, color: y.net >= 0 ? "var(--blue)" : "var(--pink)" }))} format={(x) => pct(x, 0)} label="Rentabilidad por año" height={220} /></Panel>
      <div className="cards-2">
        <Panel title="Sectores" note="Peso medio en la cartera, frente a su peso entre las empresas filtradas."><Sectors meta={meta} d={d} side={show} /></Panel>
        <Panel title="A qué riesgos se expone" note="Sensibilidad a cada factor. Cerca de cero, la estrategia no depende de él.">
          {d.stats.betas ? <table className="data"><thead><tr><th scope="col">Factor</th><th scope="col" className="n">Sensibilidad</th><th scope="col" className="n">t</th></tr></thead><tbody>{d.stats.betas.map((b, i) => <tr key={b.factor}><td>{["Mercado", "Tamaño (pequeñas)", "Valor (baratas por precio contable)", "Rentabilidad (rentables)", "Inversión (prudentes)", "Momento (ganadoras recientes)"][i]}</td><td className="n">{num(b.beta, 2)}</td><td className="n">{Math.abs(b.t) >= 1.96 ? <b>{num(b.t, 1)}</b> : num(b.t, 1)}</td></tr>)}</tbody></table> : <p className="quiet">Hacen falta al menos 24 meses.</p>}
        </Panel>
      </div>
      <Panel title="La cartera al final" note={`Mayores posiciones en ${month(d.book.month, true)}. Pulsa una para ver por qué el modelo la valora así.`} action={s.side === "ls" ? <Seg label="Lado" value={side} onChange={setSide} options={[{ v: "long", t: "Compradas" }, { v: "short", t: "Vendidas" }]} /> : undefined}>
        <Book meta={meta} rows={d.book[show]} m={d.book.month} />
      </Panel>
      <details className="fold"><summary>Todos los meses</summary><MonthGrid months={d.months} values={d.net} /></details>
      <p className="notice"><b>Léelo con cautela.</b> En la base casi no hay empresas que quebraran o dejaran de cotizar antes de 2020. Eso infla lo que ganan las compras y también lo que pierden las ventas, así que estas cifras no son lo que habrías obtenido. Tampoco se descuentan impuestos ni el coste de vender en corto.</p>
    </>
  );
}

function Why({ meta, d }: { meta: Meta; d: Backtest }) {
  const order = meta.categories.map((c, i) => ({ c, i, k: Math.abs(d.why.long[i]) + Math.abs(d.why.short[i]) })).sort((a, b) => b.k - a.k).slice(0, 7);
  const top = Math.max(...order.flatMap(({ i }) => [Math.abs(d.why.long[i]), Math.abs(d.why.short[i])]), 0.01);
  const bar = (v: number, color: string) => <div className="mid"><i style={{ width: `${(Math.abs(v) / top) * 50}%`, [v >= 0 ? "left" : "right"]: "50%", background: color }} /></div>;
  return (
    <div className="why-two">
      <Legend series={[{ name: "Baratas", color: "var(--violet)" }, { name: "Caras", color: "var(--pink)" }]} />
      {order.map(({ c, i }) => <div key={c} title={`${CATEGORY[c].label}: baratas ${spct(Math.exp(d.why.long[i]) - 1)}, caras ${spct(Math.exp(d.why.short[i]) - 1)}`}><span>{CATEGORY[c].label}</span><div>{bar(d.why.long[i], "var(--violet)")}{bar(d.why.short[i], "var(--pink)")}</div><small>{spct(Math.exp(d.why.long[i]) - 1, 0)}<br />{spct(Math.exp(d.why.short[i]) - 1, 0)}</small></div>)}
      <p className="quiet">A la derecha, el grupo sube el múltiplo; a la izquierda, lo baja.</p>
    </div>
  );
}

function Sectors({ meta, d, side }: { meta: Meta; d: Backtest; side: "long" | "short" }) {
  const rows = meta.sectors.map((s, i) => ({ s, w: d.sectors[side][i], u: d.sectors.universe[i] })).filter((r) => r.w > 0.001 || r.u > 0.001).sort((a, b) => b.w - a.w);
  const top = Math.max(...rows.map((r) => Math.max(r.w, r.u)), 0.01);
  return <div className="rows sectors">{rows.map((r) => <div key={r.s} title={`Peso entre las filtradas: ${pct(r.u)}`}><span>{SECTOR_ES[r.s]}</span><div className="track"><i style={{ width: `${(r.w / top) * 100}%`, background: "var(--violet)" }} /><u style={{ left: `${(r.u / top) * 100}%` }} /></div><b>{pct(r.w, 0)}</b></div>)}<p className="quiet">La marca vertical es el peso del sector entre las empresas filtradas.</p></div>;
}

function Book({ meta, rows, m }: { meta: Meta; rows: Holding[]; m: number }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="scroll"><table className="data">
        <thead><tr><th scope="col">Empresa</th><th scope="col" className="n">Peso</th><th scope="col" className="n">Capitalización</th>{MULTIPLES.map((x) => <th key={x.key} scope="col" className="n">Según {x.name}</th>)}</tr></thead>
        <tbody>{rows.slice(0, all ? 30 : 10).map((h) => <tr key={h.id} onClick={() => go(`/app/valorar?empresa=${encodeURIComponent(h.id)}&mes=${m}`)}><td><button type="button" className="text">{h.name}</button><small>{SECTOR_ES[meta.sectors[h.sector]]}</small></td><td className="n">{pct(h.w, 2)}</td><td className="n">{usd(h.cap)}</td>{h.eps.map((e, j) => <td key={j} className={`n ${e >= 0 ? "up" : "down"}`}>{spct(e, 0)}</td>)}</tr>)}</tbody>
      </table></div>
      {rows.length > 10 && <button type="button" className="text" onClick={() => setAll(!all)}>{all ? "Ver menos" : `Ver ${rows.length}`}</button>}
    </>
  );
}

// ---- combining strategies ---------------------------------------------------------------------
const COLORS = ["var(--blue)", "var(--cyan)", "#2bb58a", "#e07fd3", "#8c86b3", "#1b7f9e"];
const corr = (a: number[], b: number[]) => {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < n; i++) { x += (a[i] - ma) * (b[i] - mb); y += (a[i] - ma) ** 2; z += (b[i] - mb) ** 2; }
  return x / Math.sqrt(y * z);
};
function simple(r: number[]): Stats {
  const m = r.reduce((s, v) => s + v, 0) / r.length, sd = Math.sqrt(r.reduce((s, v) => s + (v - m) ** 2, 0) / (r.length - 1)), w = grow(r);
  return { months: r.length, cagr: w[w.length - 1] ** (12 / r.length) - 1, vol: sd * Math.sqrt(12), sharpe: sd > 0 ? (m / sd) * Math.sqrt(12) : null, mean: m * 12, t: 0, maxDrawdown: Math.min(...dd(r)), hit: r.filter((v) => v > 0).length / r.length, best: Math.max(...r), worst: Math.min(...r) };
}

function Mix({ meta, mine }: { meta: Meta; mine: Saved<Strategy>[] }) {
  const pool = useMemo(() => [...mine.map((x) => ({ key: x.key, name: x.name, s: { ...base(meta), ...x.data } })), ...PRESETS.map((p, i) => ({ key: `preset-${i}`, name: p.name, s: p.set(base(meta)) }))], [mine, meta]);
  const [w, setW] = useState<Record<string, number>>({ "preset-0": 50, "preset-1": 50 });
  const on = pool.filter((p) => p.key in w).slice(0, 6);
  const key = JSON.stringify(on.map((p) => query(p.s)));
  const r = useLoad(on.length ? key : null, (signal) => Promise.all(on.map((p) => api<Backtest>("/backtest", { body: query(p.s), signal }))), 200);
  const total = on.reduce((a, p) => a + w[p.key], 0);
  const d = r.data && r.data.length === on.length && total > 0 ? combine(r.data, on.map((p) => w[p.key] / total)) : null;
  return (
    <>
      <Panel title="Qué estrategias y cuánto en cada una" note="Aparecen las que tengas guardadas y las de ejemplo. Combinar las que no se mueven a la vez reduce el riesgo.">
        <div className="mix">
          {pool.map((p) => {
            const active = p.key in w, i = on.findIndex((o) => o.key === p.key);
            return (
              <div key={p.key} className={active ? "on" : ""}>
                <label className="check"><input type="checkbox" checked={active} disabled={!active && on.length >= 6} onChange={(e) => setW((o) => { const n = { ...o }; if (e.target.checked) n[p.key] = 50; else delete n[p.key]; return n; })} />{active && <i style={{ background: COLORS[i] }} />}{p.name}</label>
                {active && <><input type="range" aria-label={`Peso de ${p.name}`} min={0} max={100} step={5} value={w[p.key]} onChange={(e) => setW({ ...w, [p.key]: +e.target.value })} /><b>{total ? pct(w[p.key] / total, 0) : "–"}</b></>}
              </div>
            );
          })}
        </div>
      </Panel>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!on.length && <p className="empty">Marca al menos una estrategia.</p>}
      {!d && r.loading && <Loading text="Calculando las carteras" />}
      {d && (d.months.length < 12 ? <Problem text="Las estrategias elegidas coinciden menos de 12 meses. Revisa sus periodos." /> : (
        <div className={r.loading ? "stale" : ""}>
          <Kpis a={simple(d.net)} extra={<Stat label="Correlación media" value={d.avg == null ? "–" : num(d.avg, 2)} help="De −1 a 1. Cuanto más baja, más se compensan unas estrategias con otras." />} />
          <Panel title="Un dólar invertido" note={`Meses comunes: de ${month(d.months[0], true)} a ${month(d.months[d.months.length - 1], true)}. El reparto se restablece cada mes.`} action={<Legend series={[{ name: "Combinación", color: "var(--violet)" }, ...on.map((p, i) => ({ name: p.name, color: COLORS[i] }))]} />}>
            <LineChart x={d.months} log height={330} format={(x) => `${num(x, x < 10 ? 2 : 0)} $`} label="Crecimiento de un dólar" series={[...on.map((p, i) => ({ name: p.name, color: COLORS[i], values: grow(d.each[i]), width: 1.6 })), { name: "Combinación", color: "var(--violet)", values: grow(d.net), width: 3 }]} />
          </Panel>
          <div className="cards-2">
            <Panel title="Cada una por separado"><div className="scroll"><table className="data"><thead><tr><th scope="col">Estrategia</th><th scope="col" className="n">Anual</th><th scope="col" className="n">Volatilidad</th><th scope="col" className="n">Peor caída</th></tr></thead><tbody>{[...on.map((p, i) => ({ n: p.name, a: simple(d.each[i]) })), { n: "Combinación", a: simple(d.net) }].map(({ n, a }) => <tr key={n}><td>{n === "Combinación" ? <b>{n}</b> : n}</td><td className="n">{spct(a.cagr)}</td><td className="n">{pct(a.vol)}</td><td className="n">{pct(a.maxDrawdown)}</td></tr>)}</tbody></table></div></Panel>
            <Panel title="¿Se mueven juntas?" note="Correlación entre sus rentabilidades mensuales.">{on.length < 2 ? <p className="quiet">Marca dos o más.</p> : <div className="scroll"><table className="data corr"><thead><tr><th />{on.map((p, i) => <th key={p.key} scope="col" className="n"><i style={{ background: COLORS[i] }} title={p.name} /></th>)}</tr></thead><tbody>{on.map((p, i) => <tr key={p.key}><td>{p.name}</td>{on.map((q, j) => { const c = i === j ? 1 : corr(d.each[i], d.each[j]); return <td key={q.key} className="n" style={{ background: i === j ? undefined : c >= 0 ? `rgba(67,121,255,${c * 0.6})` : `rgba(246,164,236,${-c * 0.9})` }}>{i === j ? "–" : num(c, 2)}</td>; })}</tr>)}</tbody></table></div>}</Panel>
          </div>
        </div>
      ))}
    </>
  );
}

function combine(all: Backtest[], w: number[]) {
  const maps = all.map((b) => new Map(b.months.map((m, i) => [m, b.net[i]])));
  const months = all[0].months.filter((m) => maps.every((x) => x.get(m) != null));
  const each = maps.map((x) => months.map((m) => x.get(m)!));
  const net = months.map((_, i) => each.reduce((a, r, j) => a + w[j] * r[i], 0));
  const c: number[] = [];
  if (months.length > 2) each.forEach((a, i) => each.slice(i + 1).forEach((b) => c.push(corr(a, b))));
  return { months, each, net, avg: c.length ? c.reduce((a, v) => a + v, 0) / c.length : null };
}
