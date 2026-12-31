// The analysis of one simulated portfolio, by levels of detail.
import { useMemo, useState, type ReactNode } from "react";
import { SECTOR_ES } from "../engine/catalog.ts";
import { month, num, pct, spct } from "../lib/format.ts";
import { CAUSE, LEG, type Cause, type Contributor, type Leg, type PMeta, type PStats, type Result } from "../lib/portfolios.ts";
import { Columns, Heat, Intervals, Legend, LineChart, MonthGrid, Rows, type Interval, type Series } from "../ui/charts.tsx";
import { TONE, falling, grow, plus, spread, trailing } from "../ui/finance.ts";
import { Panel, Seg, Tip } from "../ui/parts.tsx";

const FACTOR = ["Mercado", "Tamaño (pequeñas)", "Valor (baratas por precio contable)", "Rentabilidad (rentables)", "Inversión (prudentes)", "Momento (ganadoras recientes)"];
const dollars = (v: number) => `${num(v)} $`;
const pp = (v: number) => pct(v, 1);

/** Total returns of the portfolio and of what it is compared with. */
function lines(d: Result): (Series & { stats: PStats; key: string })[] {
  return [
    { key: "net", name: "Tu cartera", color: TONE.portfolio, values: plus(d.net, d.rf), width: 2.8, stats: d.stats },
    ...(d.tv ? [{ key: "tv", name: "Las mismas reglas sin IA", color: TONE.tv, values: plus(d.tv, d.rf), stats: d.statsTv! }] : []),
    { key: "market", name: "Bolsa de EE. UU.", color: TONE.market, values: plus(d.market, d.rf), stats: d.statsMarket },
    ...(d.spec.legs === "long" ? [{ key: "universe", name: "Todas las valoradas", color: TONE.universe, values: plus(d.universe, d.rf), stats: d.statsUniverse }] : []),
  ];
}

// ---- overview -------------------------------------------------------------------------------------
export function Overview({ d, pm, capital, onView }: { d: Result; pm: PMeta; capital: number; onView: (v: string) => void }) {
  const [log, setLog] = useState(true);
  const [gross, setGross] = useState(false);
  const base = lines(d);
  const all = [...base, ...(gross ? [{ key: "gross", name: "Antes de costes", color: "#8c86b3", values: plus(d.gross, d.rf), stats: d.statsGross, dash: "5 4" }] : [])];
  const series = all.map((s) => ({ ...s, values: grow(s.values as number[], capital) }));
  return (
    <>
      <Panel title="Evolución del capital" note={`${dollars(capital)} invertidos a principios de ${month(d.held[0], true)}, después de costes.`} action={<div className="inline"><label className="check"><input type="checkbox" checked={gross} onChange={(e) => setGross(e.target.checked)} />Antes de costes</label><Seg label="Escala" value={log ? 1 : 0} onChange={(x) => setLog(x === 1)} options={[{ v: 1, t: "Proporcional" }, { v: 0, t: "Lineal" }]} /></div>}>
        <Legend series={series} />
        <LineChart x={d.held} series={series} format={dollars} log={log} height={330} label="Evolución del capital" />
        <h3 className="sub">Caída desde el máximo</h3>
        <LineChart x={d.held} series={base.filter((s) => s.key !== "universe").map((s) => ({ ...s, values: falling(s.values as number[]), area: s.key === "net", width: s.key === "net" ? 1.8 : 1.4 }))} format={(x) => pct(x, 0)} zero height={150} label="Caída desde el máximo anterior" />
      </Panel>
      <div className="cards-2">
        <AgainstTv d={d} />
        <Panel title="Década a década" note="Alfa anual después de costes. Una estrategia sólida no depende de una sola década." action={<button type="button" className="text" onClick={() => onView("riesgo")}>Ver el riesgo</button>}><Decades d={d} /></Panel>
      </div>
      <div className="cards-2">
        <Panel title="De dónde sale el resultado" note="Media anual de cada parte, sobre el capital de cada mes." action={<button type="button" className="text" onClick={() => onView("composicion")}>Ver el detalle</button>}><Bridge d={d} /></Panel>
        <Panel title="En qué sectores está" note="Peso medio de cada sector."><SectorBars d={d} pm={pm} /></Panel>
      </div>
      <Caution pm={pm} short={d.spec.legs === "ls"} />
    </>
  );
}

export const Caution = ({ pm, short = true }: { pm: PMeta; short?: boolean }) => (
  <p className="notice"><b>Léelo con cautela.</b> {pm.universe === "survivors" && "En la base casi no hay empresas que quebraran o dejaran de cotizar antes de 2020, y eso favorece a las compras. "}Las cuentas incluyen correcciones publicadas después. Son resultados preliminares de una simulación con datos pasados: no se descuentan impuestos{short && " ni lo que cuesta tomar acciones prestadas para vender en corto"}, y no son una recomendación de inversión.</p>
);

function AgainstTv({ d }: { d: Result }) {
  const v = d.vsTv;
  if (!v) return <Panel title="IA frente a valor tradicional"><p className="quiet">{d.spec.signal.kind === "tv" ? "Esta cartera ya es la de valor tradicional. Elige modelos de IA para compararla." : "El filtro de confianza compara modelos, así que no tiene equivalente sin IA."}</p></Panel>;
  const sure = v.alpha != null && Math.abs(v.alphaT!) >= 1.96;
  const rows: Interval[] = [{ s: d.stats, t: "Tu cartera", c: TONE.portfolio }, { s: d.statsTv!, t: "Las mismas reglas sin IA", c: TONE.tv }, { s: v, t: "Diferencia", c: "var(--ink)" }].filter((x) => x.s.alpha != null).map(({ s, t, c }) => ({ label: t, value: s.alpha!, lo: s.alphaLo!, hi: s.alphaHi!, color: c, note: `t = ${num(s.alphaT!, 2)}` }));
  return (
    <Panel title="IA frente a valor tradicional" note={v.alpha == null ? undefined : sure ? `La diferencia es de ${spct(v.alpha)} al año (t = ${num(v.alphaT!, 2)}). Es exploratoria: en el estudio, con las correcciones debidas, ninguna ventaja de la IA quedó probada.` : `La diferencia es de ${spct(v.alpha)} al año y no se distingue de cero (t = ${num(v.alphaT!, 2)}).`}>
      {rows.length ? <Intervals rows={rows} format={pp} label="Alfa anual con su intervalo del 95 %" /> : <p className="quiet">Hacen falta al menos 24 meses.</p>}
      <p className="quiet">Alfa anual con su intervalo del 95 %. Punto hueco: el intervalo incluye el cero.</p>
    </Panel>
  );
}

function Decades({ d }: { d: Result }) {
  if (!d.decades.length) return <p className="quiet">El periodo no cubre 24 meses de ninguna década.</p>;
  return (
    <div className="scroll"><table className="data tight">
      <thead><tr><th scope="col">Década</th><th scope="col" className="n">Anual</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Alfa</th><th scope="col" className="n">t</th>{d.decadesTv && <th scope="col" className="n">Alfa sin IA</th>}</tr></thead>
      <tbody>{d.decades.map((x) => { const tv = d.decadesTv?.find((y) => y.decade === x.decade); return <tr key={x.decade}><td>{x.decade} a {x.decade + 9}</td><td className="n">{spct(x.cagr)}</td><td className="n">{num(x.sharpe ?? NaN, 2)}</td><td className={`n ${(x.alpha ?? 0) >= 0 ? "up" : "down"}`}>{spct(x.alpha)}</td><td className="n">{num(x.alphaT ?? NaN, 2)}</td>{d.decadesTv && <td className="n">{spct(tv?.alpha)}</td>}</tr>; })}</tbody>
    </table></div>
  );
}

function Bridge({ d }: { d: Result }) {
  const y = 12 / d.held.length, c = d.contribution;
  const bars = [
    { label: "Compras", value: c.legs.long! * y, color: TONE.long }, ...(c.legs.short != null ? [{ label: "Ventas en corto", value: c.legs.short * y, color: TONE.short }] : []),
    { label: "Costes", value: -c.cost * y, color: "#9fb0c8" }, { label: "Total", value: c.net * y, color: "var(--ink)" },
  ];
  return <><Columns bars={bars} format={(v) => spct(v)} height={230} label="Contribución de cada parte" /><p className="quiet">{d.spec.legs === "ls" ? "Las ventas en corto ganan cuando bajan las empresas caras. En un mercado que sube suelen restar." : "La parte de las compras es lo que ganan por encima de las letras del Tesoro."} El total es la rentabilidad media por encima de las letras.</p></>;
}

function SectorBars({ d, pm }: { d: Result; pm: PMeta }) {
  const mean = (leg: Leg, k: number) => (d.sectors[leg] ? d.sectors[leg]!.reduce((s, r) => s + r[k], 0) / d.sectors[leg]!.length : 0);
  const rows = pm.sectors.map((s, k) => ({ s, l: mean("long", k), c: mean("short", k), u: d.sectorsUniverse[k] })).filter((r) => r.l + r.c > 0.002).sort((a, b) => b.l - a.l);
  const top = Math.max(...rows.map((r) => Math.max(r.l, r.c, r.u)), 0.01), two = !!d.sectors.short;
  return (
    <>
      <Legend series={[{ name: LEG.long, color: TONE.long }, ...(two ? [{ name: LEG.short, color: TONE.short }] : [])]} />
      <div className="rows sectors duo">{rows.map((r) => <div key={r.s} title={`Peso entre las empresas valoradas: ${pct(r.u)}`}><span>{SECTOR_ES[r.s] ?? r.s}</span><div className="track"><i style={{ width: `${(r.l / top) * 100}%`, background: TONE.long }} />{two && <i style={{ width: `${(r.c / top) * 100}%`, background: TONE.short }} />}<u style={{ left: `${(r.u / top) * 100}%` }} /></div><b>{pct(r.l, 0)}{two && <> / {pct(r.c, 0)}</>}</b></div>)}</div>
      <p className="quiet">La marca vertical es el peso del sector entre todas las empresas valoradas.</p>
    </>
  );
}

// ---- returns --------------------------------------------------------------------------------------
export function Returns({ d }: { d: Result }) {
  const [what, setWhat] = useState<"net" | "gross">("net");
  const cols: { t: string; s: PStats }[] = [{ t: "Tu cartera", s: d.stats }, { t: "Antes de costes", s: d.statsGross }, ...(d.statsTv ? [{ t: "Sin IA", s: d.statsTv }] : []), { t: "Bolsa", s: d.statsMarket }, ...(d.spec.legs === "long" ? [{ t: "Todas las valoradas", s: d.statsUniverse }] : [])];
  const rows: [string, (s: PStats) => string, string?][] = [
    ["Rentabilidad acumulada", (s) => spct(s.total, 0)], ["Rentabilidad anual", (s) => spct(s.cagr)], ["Media anual sobre las letras", (s) => spct(s.mean), "Media de lo que gana cada mes por encima de las letras del Tesoro, por doce."],
    ["Volatilidad anual", (s) => pct(s.vol)], ["Ratio de Sharpe", (s) => num(s.sharpe ?? NaN, 2)], ["Ratio de Sortino", (s) => num(s.sortino ?? NaN, 2)], ["Ratio de Calmar", (s) => num(s.calmar ?? NaN, 2), "Rentabilidad anual dividida entre la peor caída."],
    ["Peor caída", (s) => pct(s.maxDrawdown)], ["Meses en positivo", (s) => pct(s.hit, 0)], ["Mejor mes", (s) => spct(s.best)], ["Peor mes", (s) => spct(s.worst)],
    ["Pérdida mensual que solo se supera 1 de cada 20 meses", (s) => pct(s.var95), "Valor en riesgo (VaR) histórico del 95 %."], ["Media de esos peores meses", (s) => pct(s.cvar95), "Pérdida esperada más allá del VaR (CVaR)."],
    ["Alfa anual", (s) => (s.alpha == null ? "–" : `${spct(s.alpha)}`)], ["t del alfa", (s) => num(s.alphaT ?? NaN, 2)],
  ];
  const tot = plus(d[what], d.rf), bins = spread(tot, 0.01, -0.12, 0.12);
  return (
    <>
      <Panel title="Todas las medidas" note="Mismo periodo, mismos meses y mismas definiciones para todas las columnas.">
        <div className="scroll"><table className="data tight measures"><thead><tr><th scope="col" />{cols.map((c) => <th key={c.t} scope="col" className="n">{c.t}</th>)}</tr></thead>
          <tbody>{rows.map(([t, f, h]) => <tr key={t}><td>{t}{h && <Tip text={h} />}</td>{cols.map((c, i) => <td key={c.t} className="n">{i === 0 ? <b>{f(c.s)}</b> : (c.t === "Bolsa" && t.includes("lfa")) ? "–" : f(c.s)}</td>)}</tr>)}</tbody></table></div>
      </Panel>
      <Panel title="Año a año" note="Después de costes.">
        <Columns bars={d.byYear.map((y) => ({ label: String(y.year), value: y.net, color: y.net >= 0 ? "var(--blue)" : "var(--pink)", note: `bolsa ${spct(y.market)}${y.tv == null ? "" : `, sin IA ${spct(y.tv)}`}` }))} format={(x) => pct(x, 0)} label="Rentabilidad por año" height={220} />
        <details className="inner"><summary>Ver la tabla</summary><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Año</th><th scope="col" className="n">Tu cartera</th>{d.tv && <th scope="col" className="n">Sin IA</th>}<th scope="col" className="n">Bolsa</th><th scope="col" className="n">Aportan las compras</th>{d.n.short && <th scope="col" className="n">Aportan los cortos</th>}<th scope="col" className="n">Costes</th></tr></thead><tbody>{[...d.byYear].reverse().map((y) => <tr key={y.year}><td>{y.year}</td><td className="n"><b>{spct(y.net)}</b></td>{d.tv && <td className="n">{spct(y.tv)}</td>}<td className="n">{spct(y.market)}</td><td className="n">{spct(y.long)}</td>{d.n.short && <td className="n">{spct(y.short)}</td>}<td className="n">{pct(-y.cost)}</td></tr>)}</tbody></table></div></details>
      </Panel>
      <Panel title="Mes a mes" action={<Seg label="Costes" value={what} onChange={setWhat} options={[{ v: "net", t: "Después de costes" }, { v: "gross", t: "Antes" }]} />}>
        <h3 className="sub">Cuántos meses ganó o perdió cada cantidad, en %</h3>
        <Columns bars={bins.map((b, i) => ({ label: i === 0 ? "< −11" : i === bins.length - 1 ? "> 11" : num(b.lo * 100), value: b.n, color: b.lo >= -1e-9 ? "var(--blue)" : "var(--pink)", note: `de ${num(b.lo * 100)} a ${num(b.hi * 100)} %` }))} format={(v) => num(v)} label="Distribución de las rentabilidades mensuales" height={190} />
        <details className="inner"><summary>Todos los meses</summary><MonthGrid months={d.held} values={tot} /></details>
      </Panel>
    </>
  );
}

// ---- risk and factors -----------------------------------------------------------------------------
export function Risk({ d }: { d: Result }) {
  const [m, setM] = useState<"sharpe" | "vol" | "ret" | "alpha" | "beta">("sharpe");
  const R = d.rolling, long = m === "alpha" || m === "beta", fmt = (v: number) => (m === "sharpe" || m === "beta" ? num(v, 2) : pct(v, 1));
  return (
    <>
      <Panel title="A qué riesgos se expone" note={d.stats.r2 == null ? undefined : `Sensibilidad a cada factor. Los seis explican el ${pct(d.stats.r2, 0)} de lo que se mueve la cartera.`}>
        {d.stats.betas ? (
          <>
            <Legend series={[{ name: "Tu cartera", color: TONE.portfolio }, ...(d.statsTv?.betas ? [{ name: "Las mismas reglas sin IA", color: TONE.tv }] : [])]} />
            <div className="scroll"><table className="data tight factors"><thead><tr><th scope="col">Factor</th><th scope="col">Sensibilidad</th><th scope="col" className="n">Tu cartera</th><th scope="col" className="n">t</th>{d.statsTv?.betas && <th scope="col" className="n">Sin IA</th>}</tr></thead>
              <tbody>{d.stats.betas.map((b, i) => { const o = d.statsTv?.betas?.[i].beta, top = Math.max(...[...d.stats.betas!, ...(d.statsTv?.betas ?? [])].map((x) => Math.abs(x.beta)), 0.1); return <tr key={b.factor}><td>{FACTOR[i]}</td><td><Mid v={b.beta} top={top} color={TONE.portfolio} />{o != null && <Mid v={o} top={top} color={TONE.tv} />}</td><td className="n">{num(b.beta, 2)}</td><td className="n">{Math.abs(b.t) >= 1.96 ? <b>{num(b.t, 1)}</b> : num(b.t, 1)}</td>{o != null && <td className="n">{num(o, 2)}</td>}</tr>; })}</tbody></table></div>
            <p className="quiet">En negrita, las que se distinguen de cero (errores estándar de Newey-West con 3 retardos). Una sensibilidad alta al factor valor significa que parte de lo que gana es la prima de valor de siempre, no mérito del modelo.</p>
          </>
        ) : <p className="quiet">Hacen falta al menos 24 meses.</p>}
      </Panel>
      <Panel title="¿Es estable?" note={long ? `Cada punto usa los ${R.long} meses anteriores.` : `Cada punto usa los ${R.short} meses anteriores.`} action={<Seg label="Medida" value={m} onChange={setM} options={[{ v: "sharpe", t: "Sharpe" }, { v: "ret", t: "Rentabilidad" }, { v: "vol", t: "Volatilidad" }, { v: "alpha", t: "Alfa" }, { v: "beta", t: "Mercado" }]} />}>
        <LineChart x={d.held} series={[{ name: { sharpe: "Sharpe", ret: "Rentabilidad anual", vol: "Volatilidad anual", alpha: "Alfa anual", beta: "Sensibilidad al mercado" }[m], color: TONE.portfolio, values: R[m] }]} format={fmt} zero height={250} label="Medida móvil" />
      </Panel>
      <div className="cards-2">
        <Panel title="Las peores caídas"><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Desde el máximo de</th><th scope="col">Mínimo</th><th scope="col">Recuperada</th><th scope="col" className="n">Caída</th><th scope="col" className="n">Meses</th></tr></thead><tbody>{d.falls.map((f) => <tr key={`${f.from}-${f.low}`}><td>{month(f.from)}</td><td>{month(f.low)}</td><td>{f.to ? month(f.to) : "No"}</td><td className="n">{pct(f.depth)}</td><td className="n">{f.months}</td></tr>)}</tbody></table></div></Panel>
        <Panel title="Década a década"><Decades d={d} /></Panel>
      </div>
    </>
  );
}

export const Mid = ({ v, top, color }: { v: number; top: number; color: string }) => <div className="mid"><i style={{ width: `${(Math.min(1, Math.abs(v) / top)) * 50}%`, [v >= 0 ? "left" : "right"]: "50%", background: color }} /></div>;

// ---- costs ----------------------------------------------------------------------------------------
export function Costs({ d, capital }: { d: Result; capital: number }) {
  const total = d.turnover.reduce((s, v) => s + v, 0) || 1;
  const why = (Object.keys(CAUSE) as Cause[]).map((k) => ({ label: CAUSE[k], value: d.causes[k].reduce((s, v) => s + v, 0) / total })).filter((b) => b.value > 0.0005);
  const net = grow(plus(d.net, d.rf), capital), gross = grow(plus(d.gross, d.rf), capital), end = net.length - 1;
  const facts: [string, string, string][] = [
    ["Alfa antes de costes", spct(d.statsGross.alpha), `t = ${num(d.statsGross.alphaT ?? NaN, 2)}`], ["Alfa después de costes", spct(d.stats.alpha), `t = ${num(d.stats.alphaT ?? NaN, 2)}`],
    ["Coste que se come todo el alfa", d.breakEvenCost == null ? "–" : d.breakEvenCost > 0 ? pct(d.breakEvenCost / 1e4, 2) : "Ninguno", d.breakEvenCost != null && d.breakEvenCost <= 0 ? "Ya es negativo sin costes" : `por dólar operado; aquí se paga un ${pct(d.spec.cost / 1e4, 2)}`],
    ...(d.breakEvenBorrow != null ? [["Alquiler de acciones que lo anula", d.breakEvenBorrow > 0 ? `${pct(d.breakEvenBorrow)} al año` : "Ninguno", d.breakEvenBorrow > 0 ? "sobre lo vendido en corto" : "Ya es negativo sin contarlo"] as [string, string, string]] : []),
  ];
  return (
    <>
      <div className="facts">{facts.map(([t, v, n]) => <div key={t}><span>{t}</span><strong>{v}</strong><small>{n}</small></div>)}</div>
      <Panel title="Lo que se llevan los costes" note={`Al final, ${dollars(gross[end] - net[end])} menos que sin costes: lo pagado y lo que ese dinero habría rendido.`} action={<Legend series={[{ name: "Antes de costes", color: "#8c86b3" }, { name: "Después de costes", color: TONE.portfolio }]} />}>
        <LineChart x={d.held} log height={260} format={dollars} label="Capital antes y después de costes" series={[{ name: "Antes de costes", color: "#8c86b3", values: gross, dash: "5 4" }, { name: "Después de costes", color: TONE.portfolio, values: net, width: 2.8 }]} />
      </Panel>
      <div className="cards-2">
        <Panel title="Por qué se opera" note="Parte del dinero movido que explica cada regla."><Rows bars={why} format={(v) => pct(v, 0)} max={1} /></Panel>
        <Panel title="Rotación a lo largo del tiempo" note="Media de los 12 meses anteriores, en tanto por ciento de la cartera al año."><LineChart x={d.held} zero height={220} format={(v) => pct(v, 0)} label="Rotación anual" series={[{ name: "Rotación anual", color: TONE.portfolio, values: trailing(d.turnover, 12).map((v) => (v == null ? null : v * 6)) }]} /></Panel>
      </div>
      {d.rotationTv != null && <p className="quiet">Con las mismas reglas, la cartera sin IA rota un {pct(d.rotationTv, 0)} al año y esta un {pct(d.rotation, 0)}. {d.rotation > d.rotationTv * 1.2 ? "Las valoraciones de los modelos cambian más de un mes a otro, y eso obliga a operar más." : ""}</p>}
    </>
  );
}

// ---- composition ----------------------------------------------------------------------------------
export function Composition({ d, pm, onFirm }: { d: Result; pm: PMeta; onFirm: (id: string) => void }) {
  const two = !!d.sectors.short;
  const [side, setSide] = useState<"long" | "short" | "net">(two ? "net" : "long");
  const T = d.formed.length;
  const used = pm.sectors.map((_, k) => k).filter((k) => (["long", "short"] as Leg[]).some((l) => d.sectors[l]?.some((r) => r[k] > 0.002)));
  const rows = useMemo(() => used.map((k) => ({ name: SECTOR_ES[pm.sectors[k]] ?? pm.sectors[k], values: d.formed.map((_, t) => (side === "net" ? (d.sectors.long?.[t][k] ?? 0) - (d.sectors.short?.[t][k] ?? 0) : d.sectors[side]![t][k])) })), [d, side]);
  const top = Math.max(0.05, ...rows.flatMap((r) => r.values.map(Math.abs)).sort((a, b) => a - b).slice(-Math.ceil(rows.length * T * 0.02)).slice(0, 1));
  const y = 12 / T, c = d.contribution, legs = (["long", "short"] as Leg[]).filter((l) => c.sectors[l]);
  const bySector = used.map((k) => ({ label: SECTOR_ES[pm.sectors[k]] ?? pm.sectors[k], v: legs.map((l) => c.sectors[l]![k] * y) })).sort((a, b) => b.v.reduce((s, x) => s + x, 0) - a.v.reduce((s, x) => s + x, 0));
  const reach = Math.max(...bySector.flatMap((s) => s.v.map(Math.abs)), 1e-6);
  const both = (["long", "short"] as Leg[]).filter((l) => d.n[l]);
  const pick = (f: (l: Leg) => string) => both.map(f).join(" / ");
  return (
    <>
      <div className="facts">
        <div><span>Empresas efectivas <Tip text="Cuántas empresas del mismo peso darían la misma concentración. Si es mucho menor que el número de empresas, unas pocas pesan demasiado." /></span><strong>{pick((l) => num(d.effective[l]!))}</strong><small>{two ? "compradas / en corto" : "compradas"}</small></div>
        <div><span>Mayor peso alcanzado</span><strong>{pick((l) => pct(d.maxWeight[l]))}</strong><small>de una sola empresa</small></div>
        <div><span>Exposición media</span><strong>{pick((l) => pct(d.exposure[l]!.reduce((s, v) => s + v, 0) / T, 0))}</strong><small>del capital</small></div>
        <div><span>Diez mejores posiciones</span><strong>{spct(c.top10 * y)}</strong><small>al año, de un total de {spct(c.net * y)}</small></div>
      </div>
      <Panel title="Sectores a lo largo del tiempo" note={side === "net" ? "Azul, más comprado que vendido; rosa, al revés." : "Más oscuro, más peso."} action={two ? <Seg label="Lado" value={side} onChange={setSide} options={[{ v: "net", t: "Compras menos cortos" }, { v: "long", t: "Compras" }, { v: "short", t: "Cortos" }]} /> : undefined}>
        <Heat rows={rows} cols={d.formed.map((m) => month(m))} format={(v) => (side === "net" ? spct(v) : pct(v))} top={top} label="Peso de cada sector cada mes" ticks={d.formed.map((m, i) => ({ i, t: String(Math.floor(m / 100)) })).filter((x, i, a) => i === 0 ? a[1] && T < 24 : x.t !== a[i - 1].t).filter((x) => T < 60 || +x.t % 5 === 0)} />
      </Panel>
      <div className="cards-2">
        <Panel title="Qué sector ha dado y quitado" note="Contribución media anual, después de costes.">
          <Legend series={legs.map((l) => ({ name: LEG[l], color: TONE[l] }))} />
          <div className="why-two spaced">{bySector.map((s) => <div key={s.label}><span>{s.label}</span><div>{s.v.map((v, i) => <Mid key={i} v={v} top={reach} color={TONE[legs[i]]} />)}</div><small>{s.v.map((v, i) => <span key={i}>{spct(v, 2)}<br /></span>)}</small></div>)}</div>
        </Panel>
        <Panel title="Cuántas empresas hay" action={two ? <Legend series={both.map((l) => ({ name: LEG[l], color: TONE[l] }))} /> : undefined}><LineChart x={d.formed} zero height={260} format={(v) => num(v)} label="Empresas en cartera" series={both.map((l) => ({ name: LEG[l], color: TONE[l], values: d.n[l]! }))} /></Panel>
      </div>
      <div className="cards-2">
        <Panel title="Las que más han sumado" note="Suma de sus contribuciones en todo el periodo. Pulsa una para ver su historia."><Firms rows={c.best} pm={pm} onFirm={onFirm} /></Panel>
        <Panel title="Las que más han restado" note={`Entre ${num(c.firms)} posiciones distintas.`}><Firms rows={c.worst} pm={pm} onFirm={onFirm} /></Panel>
      </div>
      {both.some((l) => (d.missing[l] ?? 0) > 0.001) && <p className="quiet">De media falta la rentabilidad del mes siguiente en el {pick((l) => pct(d.missing[l], 1))} del peso. El motor le da entonces la rentabilidad del mercado, como en el estudio.</p>}
    </>
  );
}

function Firms({ rows, pm, onFirm }: { rows: Contributor[]; pm: PMeta; onFirm: (id: string) => void }): ReactNode {
  return <div className="scroll"><table className="data tight wide"><thead><tr><th scope="col">Empresa</th><th scope="col">Lado</th><th scope="col" className="n">Meses</th><th scope="col" className="n">Peso medio</th><th scope="col" className="n">Contribución</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id + r.side} onClick={() => onFirm(r.id)}><td><button type="button" className="text">{r.name}</button><small>{r.ticker && `${r.ticker} · `}{SECTOR_ES[pm.sectors[r.sector]] ?? pm.sectors[r.sector]}</small></td><td><Side leg={r.side} /></td><td className="n">{r.months}</td><td className="n">{pct(r.w, 2)}</td><td className={`n ${r.contribution >= 0 ? "up" : "down"}`}>{spct(r.contribution, 2)}</td></tr>)}</tbody></table></div>;
}
export const Side = ({ leg }: { leg: Leg }) => <span className={`leg ${leg}`}>{leg === "long" ? "Compra" : "Corto"}</span>;
