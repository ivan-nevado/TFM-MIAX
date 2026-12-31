// The analysis of one simulated portfolio, by levels of detail.
import { useMemo, useState, type ReactNode } from "react";
import { SECTOR_ES } from "../engine/catalog.ts";
import { month, num, pct, spct } from "../lib/format.ts";
import { CAUSE, COMPARABLE, CONTEXT, LEG, NAMES, REF, TERMS, TIMING, type Cause, type Contributor, type FirmId, type Leg, type PMeta, type PStats, type RefKey, type Result } from "../lib/portfolios.ts";
import { Columns, Heat, Intervals, Legend, LineChart, MonthGrid, Rows, type Interval } from "../ui/charts.tsx";
import { TONE, falling, plus, spread, trailing, wealth } from "../ui/finance.ts";
import { Panel, Seg, Tip } from "../ui/parts.tsx";
import type { Look } from "./Positions.tsx";

const FACTOR = ["Mercado", "Tamaño (pequeñas)", "Valor (baratas por precio contable)", "Rentabilidad (rentables)", "Inversión (prudentes)", "Momento (ganadoras recientes)"];
const dollars = (v: number) => `${num(v)} $`;
const pp = (v: number) => pct(v, 1);
const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
/** From a sum of months to a yearly figure; under a year the figure is that of the period. */
export const perYear = (d: Result) => (d.held.length >= 12 ? 12 / d.held.length : 1);
export const inPeriod = (d: Result) => (d.held.length >= 12 ? " al año" : " en el periodo");
const refsOf = (d: Result) => [...COMPARABLE[d.spec.legs], ...CONTEXT[d.spec.legs]].filter((k) => d.refs[k]);

// ---- overview -------------------------------------------------------------------------------------
export function Overview({ d, pm, capital, onView, onBook, onFirm }: { d: Result; pm: PMeta; capital: number; onView: (v: string) => void; onBook: (p: Partial<Look>) => void; onFirm: (id: string) => void }) {
  const [log, setLog] = useState(true), [gross, setGross] = useState(false);
  const [chosen, setChosen] = useState<Partial<Record<Result["spec"]["legs"], RefKey[]>>>({});
  const legs = d.spec.legs, all = refsOf(d), on = (chosen[legs] ?? (legs === "ls" ? ["tv", "hml", "market"] : ["universe", "tv", "market"]) as RefKey[]).filter((k) => all.includes(k));
  const from = capital * d.startEquity, x = [d.formed[0], ...d.held], long = d.held.length >= 24, both = d.contribution;
  const lines = [{ key: "net", name: "Tu cartera", color: TONE.portfolio, values: plus(d.net, d.rf), width: 3, dash: undefined as string | undefined },
    ...on.map((k) => ({ key: k as string, name: `${REF[k].name}${CONTEXT[legs].includes(k) ? ", solo contexto" : ""}`, color: REF[k].color, values: plus(d.refs[k]!.net, d.rf), width: 2, dash: CONTEXT[legs].includes(k) ? "5 4" : undefined })),
    ...(gross ? [{ key: "gross", name: "Tu cartera, antes de costes", color: "#8c86b3", values: plus(d.gross, d.rf), width: 2, dash: "2 3" }] : [])];
  return (
    <>
      <Panel title="Evolución del capital" note={`${dollars(from)} al empezar ${month(d.held[0], true)}. Con dividendos reinvertidos y después de costes.`} action={<Seg label="Escala" value={log ? 1 : 0} onChange={(v) => setLog(v === 1)} options={[{ v: 1, t: "Proporcional" }, { v: 0, t: "Lineal" }]} />}>
        <div className="compare-with"><span>Comparar con</span>{all.map((k) => <button key={k} type="button" className="chip" aria-pressed={on.includes(k)} title={REF[k].what} onClick={() => setChosen({ ...chosen, [legs]: on.includes(k) ? on.filter((v) => v !== k) : [...on, k] })}><i style={{ background: REF[k].color }} />{REF[k].short}</button>)}<button type="button" className="chip" aria-pressed={gross} onClick={() => setGross(!gross)}><i style={{ background: "#8c86b3" }} />Antes de costes</button></div>
        <LineChart x={x} series={lines.map((s) => ({ ...s, values: wealth(s.values, from) }))} format={dollars} log={log} height={340} label="Evolución del capital" />
        <Legend series={lines} />
        <h3 className="sub">Caída desde el máximo</h3>
        <LineChart x={x} series={lines.filter((s) => s.key !== "gross").map((s) => ({ ...s, values: [0, ...falling(s.values)], area: s.key === "net", width: s.key === "net" ? 1.8 : 1.4 }))} format={(v) => pct(v, 0)} zero height={150} label="Caída desde el máximo anterior" />
      </Panel>
      <div className="cards-2">
        <Exposure d={d} capital={capital} />
        <Ledger d={d} capital={capital} />
      </div>
      <div className="cards-2">
        <Gap d={d} />
        <Against d={d} />
      </div>
      <Panel title="Las empresas que más pesaron en el resultado" note={`De ${num(both.firms)} posiciones ${d.held.length === 1 ? "este mes" : "en estos meses"}, después de costes. Pulsa una para ver su historia.`} action={<button type="button" className="primary" onClick={() => onBook({ book: "tramo" })}>Ver toda la composición</button>}>
        <div className="cards-2 inner-cards">
          <div><h3 className="sub">Las que más sumaron</h3><Firms rows={both.best.slice(0, 5)} pm={pm} onFirm={onFirm} /></div>
          <div><h3 className="sub">Las que más restaron</h3><Firms rows={both.worst.slice(0, 5)} pm={pm} onFirm={onFirm} /></div>
        </div>
      </Panel>
      {long && (
        <div className="cards-2">
          <AgainstTv d={d} />
          <Panel title="Década a década" note="Alfa anual después de costes. Una estrategia sólida no depende de una sola década." action={<button type="button" className="text" onClick={() => onView("riesgo")}>Ver el riesgo</button>}><Decades d={d} /></Panel>
        </div>
      )}
      <Caution pm={pm} short={d.spec.legs === "ls"} />
    </>
  );
}

// ---- exposure, financing and where every dollar goes ------------------------------------------------
const mean = (v: number[]) => sum(v) / v.length;
/** Long, short, gross and net exposure of every month, and the cash behind them, over the capital. */
export function exposures(d: Result) {
  const long = d.exposure.long ?? [], short = d.exposure.short ?? long.map(() => 0);
  return { long, short, gross: long.map((v, i) => v + short[i]), net: long.map((v, i) => v - short[i]), cash: long.map((v, i) => 1 - v + short[i]) };
}

function Exposure({ d, capital }: { d: Result; capital: number }) {
  const e = exposures(d), two = d.spec.legs === "ls", n = d.held.length, last = wealth(plus(d.net, d.rf), capital * d.startEquity)[n - 1];
  const rows: [string, number[], string][] = [["Posiciones largas", e.long, "Lo comprado."], ...(two ? [["Posiciones cortas", e.short, "Lo vendido en corto."] as [string, number[], string]] : []),
    ["Exposición bruta", e.gross, "Largas más cortas: todo el dinero expuesto a acciones."], ["Exposición neta", e.net, "Largas menos cortas. Que sea casi cero no quiere decir que la cartera sea neutral al mercado: eso lo mide la beta."], ["Efectivo en letras del Tesoro", e.cash, two ? "El capital más lo recibido por las ventas en corto, menos lo pagado por las compras." : "Lo que queda sin invertir. En negativo, dinero prestado."]];
  const borrow = d.breakEvenBorrow;
  return (
    <Panel title="Exposición y financiación" note="En porcentaje del capital de cada mes.">
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Sobre el capital</th><th scope="col" className="n">Media</th>{n > 1 && <th scope="col" className="n">De mínimo a máximo</th>}<th scope="col" className="n">{n > 1 ? "Última cartera" : "En dólares"}</th></tr></thead>
        <tbody>{rows.map(([t, v, h]) => <tr key={t} className={t === "Exposición bruta" || t.startsWith("Efectivo") ? "line" : undefined}><td>{t}<Tip text={h} /></td><td className="n"><b>{pct(mean(v), 0)}</b></td>{n > 1 && <td className="n">{pct(Math.min(...v), 0)} a {pct(Math.max(...v), 0)}</td>}<td className="n">{dollars(v[n - 1] * last)}</td></tr>)}</tbody></table></div>
      <h3 className="sub">Qué se supone</h3>
      <ul className="assume">
        {two ? <li><b>Financiación.</b> El capital entero queda en efectivo y rinde la letra a un mes. Las compras se pagan con lo que se recibe al vender en corto. Si falta dinero, se toma prestado al mismo tipo, sin diferencial.</li> : <li><b>Financiación.</b> No hay deuda ni apalancamiento: se compra con el capital. Lo que queda sin invertir rinde la letra a un mes.</li>}
        {two && <li><b>Préstamo de acciones.</b> Se supone que todas se pueden tomar prestadas, sin comisión y sin que las reclamen antes. {borrow == null ? "Pagarlo bajaría el resultado." : borrow > 0 ? `Un coste del ${pct(borrow)} al año sobre lo vendido en corto dejaría el alfa en cero.` : "El alfa ya es negativo sin contarlo."}</li>}
        {two && <li><b>Garantías.</b> No se exigen márgenes ni se cierran posiciones por falta de ellos.</li>}
        <li><b>Costes.</b> Un {pct(d.spec.cost / 1e4, 2)} de cada dólar comprado o vendido{two ? ", también al abrir y cerrar cortos" : ""}. Sin impuestos ni impacto en el precio.</li>
      </ul>
    </Panel>
  );
}

/** From the first dollar to the last. Money of each month, so nothing is left over for compounding. */
function Ledger({ d, capital }: { d: Result; capital: number }) {
  const x = d.dollars, two = d.spec.legs === "ls", m = (v: number) => `${v > 0 ? "+" : ""}${num(v * capital)} $`;
  const rows: [string, number, string?][] = [["Interés de las letras del Tesoro", x.bills, "Sobre todo el capital de cada mes."], [two ? "Posiciones largas" : "Acciones", x.legs.long!, "Lo que rindieron por encima de la letra del Tesoro, antes de costes."], ...(two ? [["Posiciones cortas", x.legs.short!, "Suman cuando las acciones vendidas rinden menos que la letra, y restan cuando rinden más."] as [string, number, string]] : []), ["Costes de operar", -x.cost]];
  return (
    <Panel title="De dónde sale cada dólar" note="Suma de lo ganado y perdido cada mes, en dólares de ese mes.">
      <div className="scroll"><table className="data tight gap"><tbody><tr><td>Capital al empezar</td><td className="n">{dollars(x.start * capital)}</td></tr>{rows.map(([t, v, h]) => <tr key={t}><td>{t}{h && <Tip text={h} />}</td><td className={`n ${v >= 0 ? "up" : "down"}`}>{m(v)}</td></tr>)}<tr className="total-row"><td>Capital al terminar</td><td className="n">{dollars(x.end * capital)}</td></tr></tbody></table></div>
      <p className="quiet">Los meses finales pesan más, porque el capital es mayor. Por eso el reparto en dólares no coincide con el reparto en puntos al año.</p>
    </Panel>
  );
}

/** What each side did on its own: its return, its risk and its market beta are not those of the portfolio. */
function Sides({ d }: { d: Result }) {
  const L = d.legs.long, S = d.legs.short, y = perYear(d), year = d.held.length >= 12;
  if (!L || !S) return null;
  const cols: [string, PStats, number, PStats?][] = [["Posiciones largas", L.stats, L.cost, L.basket], ["Posiciones cortas", S.stats, S.cost, S.basket], ["Cartera", d.stats, d.contribution.cost]];
  const rows: [string, (c: (typeof cols)[number]) => ReactNode, string?, boolean?][] = [
    ["Rentabilidad de las acciones", ([, , , b]) => (b ? spct(b.cagr ?? b.total) : "–"), "Lo que rindieron las acciones de ese lado, antes de costes. En las cortas, si suben, la cartera pierde."],
    ["Exceso medio que aportan", ([, s]) => spct(year ? s.mean : s.excess), "Sobre la letra del Tesoro y después de los costes de ese lado.", true],
    ["Volatilidad", ([, s]) => pct(s.vol), TERMS.vol], ["Sharpe", ([, s]) => num(s.sharpe ?? NaN, 2), TERMS.sharpe], ["Máximo drawdown", ([, s]) => pct(s.maxDrawdown), "De una cuenta con solo ese lado y el capital en letras del Tesoro."],
    ["Beta de mercado", ([, s]) => (s.marketBeta == null ? "–" : <>{num(s.marketBeta, 2)}<small>t = {num(s.marketBetaT ?? NaN, 1)}</small></>), TERMS.beta, true], ["Alfa anual", ([, s]) => (s.alpha == null ? "–" : <>{spct(s.alpha)}<small>t = {num(s.alphaT ?? NaN, 2)}</small></>), TERMS.alpha, true],
    ["Costes", ([, , c]) => pct(-c * y, 2), year ? "Al año." : "En el periodo.", true],
  ];
  return (
    <Panel title="Posiciones largas y cortas por separado" note="Cada lado, como si fuera una cuenta propia.">
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col" />{cols.map(([t]) => <th key={t} scope="col" className="n">{t}</th>)}</tr></thead><tbody>{rows.map(([t, f, h, adds]) => <tr key={t}><td>{t}{adds && <span className="adds" title="Los dos lados suman la cartera"> Σ</span>}{h && <Tip text={h} />}</td>{cols.map((c, i) => <td key={c[0]} className="n">{i === 2 ? <b>{f(c)}</b> : f(c)}</td>)}</tr>)}</tbody></table></div>
      <p className="quiet">Σ: los dos lados suman la cartera. La volatilidad, el Sharpe y el drawdown no se suman, porque los dos lados se compensan en parte. {L.stats.marketBeta != null && S.stats.marketBeta != null && `Las largas tienen una beta de ${num(L.stats.marketBeta, 2)} y las cortas de ${num(S.stats.marketBeta, 2)}: ${Math.abs(d.stats.marketBetaT ?? 0) >= 1.96 ? "no se compensan del todo, aunque el importe sea el mismo" : "en este periodo casi se compensan"}.`}</p>
    </Panel>
  );
}

/** Why the portfolio ends above or below the market: the same account for both, line by line. */
function Gap({ d }: { d: Result }) {
  const y = perYear(d), c = d.contribution, m = d.refs.market!, two = d.spec.legs === "ls", rf = sum(d.rf) * y, prize = sum(m.net) * y;
  const long = c.legs.long! * y, short = (c.legs.short ?? 0) * y, cost = -c.cost * y, mine = rf + long + short + cost, market = rf + prize;
  const end = d.stats.cagr ?? d.stats.total, theirs = m.stats.cagr ?? m.stats.total, gap = end - theirs, u = d.refs.universe!, extra = sum(u.net) * y - prize;
  const rows: [string, number | null, number | null, string?][] = [
    ["Letras del Tesoro", rf, rf, two ? "El capital está en efectivo: las compras se pagan con lo recibido por las ventas en corto." : "El suelo que daría el dinero sin arriesgar."],
    [two ? "Posiciones largas, sobre las letras" : "Acciones, sobre las letras", long, prize, "En el mercado, la prima por tener acciones."], ...(two ? [["Posiciones cortas, sobre las letras", short, null, "Restan cuando las acciones vendidas rinden más que la letra."] as [string, number, null, string]] : []),
    ["Costes de operar", cost, null], [d.held.length >= 12 ? "Media de los meses" : "Suma de los meses", mine, market], ["Efecto de componer", end - mine, theirs - market, "Las subidas y bajadas se componen: cuanta más oscilación, más resta."],
  ];
  return (
    <Panel title={`Por qué queda por ${gap < 0 ? "debajo" : "encima"} del mercado`} note={`${num(Math.abs(gap) * 100, 1)} puntos${inPeriod(d)} ${gap < 0 ? "menos" : "más"} que el mercado de EE. UU. de Fama y French.`}>
      <div className="scroll"><table className="data tight gap"><thead><tr><th scope="col">{d.held.length >= 12 ? "Puntos al año" : "En el periodo"}</th><th scope="col" className="n">Tu cartera</th><th scope="col" className="n">Mercado</th></tr></thead>
        <tbody>{rows.map(([t, a, b, h]) => <tr key={t} className={t.endsWith("de los meses") ? "line" : undefined}><td>{t}{h && <Tip text={h} />}</td><td className="n">{spct(a)}</td><td className="n">{b == null ? "–" : spct(b)}</td></tr>)}<tr className="total-row"><td>Rentabilidad{d.held.length >= 12 ? " anualizada" : ""}</td><td className="n">{spct(end)}</td><td className="n">{spct(theirs)}</td></tr></tbody></table></div>
      <p className="quiet">{two
        ? `El mercado cobra la prima de tener acciones. Esta cartera compensa buena parte de ella con las ventas en corto: ${long > 0 && short < 0 ? `sus posiciones largas aportan ${pct(long)} y las cortas restan ${pct(-short)}` : "se queda con la diferencia entre los dos lados"}. ${-short > prize && prize > 0 ? "Aquí las empresas caras rindieron más que el mercado, y eso reduce la diferencia." : ""}`
        : `Tiene todo el dinero en acciones, como el mercado. ${extra > 0 ? `Ojo: el universo elegible, sin seleccionar nada, ya gana ${num(extra * 100, 1)} puntos más que el mercado. Parte puede venir de que la base casi no tiene empresas que quebraran.` : ""}`}</p>
    </Panel>
  );
}

function Against({ d }: { d: Result }) {
  const year = d.held.length >= 12, legs = d.spec.legs;
  const line = (k: RefKey) => { const r = d.refs[k]!; return <tr key={k}><td><i className="key" style={{ background: REF[k].color }} />{REF[k].name}<Tip text={REF[k].what} /></td><td className="n">{spct(r.stats.cagr ?? r.stats.total)}</td><td className="n">{pct(r.stats.vol)}</td><td className={`n ${(r.diff.mean ?? r.diff.excess) >= 0 ? "up" : "down"}`}>{spct(year ? r.diff.mean : r.diff.excess)}</td><td className="n">{k === "bills" || r.diff.alpha == null ? spct(d.stats.alpha) : spct(r.diff.alpha)}{(k === "bills" ? d.stats.alphaT : r.diff.alphaT) != null && <small>t = {num((k === "bills" ? d.stats.alphaT : r.diff.alphaT)!, 1)}</small>}</td></tr>; };
  return (
    <Panel title="Frente a sus referencias" note={legs === "ls" ? "Las comparables también tienen una exposición neta cercana a cero. No por eso son neutrales al mercado." : "Las comparables tienen todo el dinero en acciones, como esta cartera."}>
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Referencia</th><th scope="col" className="n">{year ? "Rentabilidad anualizada" : "Rentabilidad"}</th><th scope="col" className="n">Volatilidad</th><th scope="col" className="n">Exceso medio<Tip text={year ? "Media anual de lo que la cartera gana de más cada mes. No es la resta de las rentabilidades anuales, que están compuestas." : "Suma de lo que la cartera gana de más cada mes."} /></th><th scope="col" className="n">Alfa de la diferencia<Tip text="Alfa anual de tener la cartera en lugar de la referencia, con su estadístico t." /></th></tr></thead>
        <tbody><tr className="head-row"><th scope="rowgroup" colSpan={5}>Comparables</th></tr>{COMPARABLE[legs].filter((k) => d.refs[k]).map(line)}<tr className="head-row"><th scope="rowgroup" colSpan={5}>Solo como contexto</th></tr>{CONTEXT[legs].map(line)}</tbody></table></div>
      <p className="quiet">El universo elegible y los factores no descuentan costes; la cartera sin IA, sí.</p>
    </Panel>
  );
}

export const Caution = ({ pm, short = true }: { pm: PMeta; short?: boolean }) => (
  <p className="notice"><b>Léelo con cautela.</b> {pm.universe === "survivors" && "En la base casi no hay empresas que quebraran o dejaran de cotizar antes de 2020, y eso favorece a las compras. "}{TIMING} Son resultados preliminares de una simulación con datos pasados: no se descuentan impuestos{short && " ni el préstamo de las acciones vendidas en corto"}, y no son una recomendación de inversión.</p>
);

function AgainstTv({ d }: { d: Result }) {
  const v = d.refs.tv;
  if (!v) return <Panel title="IA frente a valor tradicional"><p className="quiet">{d.spec.signal.kind === "tv" ? "Esta cartera ya es la de valor tradicional. Elige modelos de IA para compararla." : "El filtro de confianza compara modelos, así que no tiene equivalente sin IA."}</p></Panel>;
  const x = v.diff, sure = x.alpha != null && Math.abs(x.alphaT!) >= 1.96;
  const rows: Interval[] = [{ s: d.stats, t: "Tu cartera", c: TONE.portfolio }, { s: v.stats, t: "Las mismas reglas sin IA", c: TONE.tv }, { s: x, t: "Diferencia", c: "var(--ink)" }].filter((r) => r.s.alpha != null).map(({ s, t, c }) => ({ label: t, value: s.alpha!, lo: s.alphaLo!, hi: s.alphaHi!, color: c, note: `t = ${num(s.alphaT!, 2)}` }));
  return (
    <Panel title="IA frente a valor tradicional" note={x.alpha == null ? undefined : sure ? `La diferencia es de ${spct(x.alpha)} al año (t = ${num(x.alphaT!, 2)}). Es exploratoria: en el estudio, con las correcciones debidas, ninguna ventaja de la IA quedó probada.` : `La diferencia es de ${spct(x.alpha)} al año y no se distingue de cero (t = ${num(x.alphaT!, 2)}).`}>
      {rows.length ? <Intervals rows={rows} format={pp} label="Alfa anual con su intervalo del 95 %" /> : <p className="quiet">Hacen falta al menos 24 meses.</p>}
      <p className="quiet">Alfa anual con su intervalo del 95 %. Punto hueco: el intervalo incluye el cero.</p>
    </Panel>
  );
}

function Decades({ d }: { d: Result }) {
  if (!d.decades.length) return <p className="quiet">El periodo no cubre 24 meses de ninguna década.</p>;
  return (
    <div className="scroll"><table className="data tight decades">
      <thead><tr><th scope="col">Década</th><th scope="col" className="n">Rentabilidad anualizada</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Estadístico t</th>{d.decadesTv && <th scope="col" className="n">Alfa sin IA</th>}</tr></thead>
      <tbody>{d.decades.map((x) => { const tv = d.decadesTv?.find((y) => y.decade === x.decade); return <tr key={x.decade}><td>{x.decade} a {x.decade + 9}</td><td className="n">{spct(x.cagr)}</td><td className="n">{num(x.sharpe ?? NaN, 2)}</td><td className={`n ${(x.alpha ?? 0) >= 0 ? "up" : "down"}`}>{spct(x.alpha)}</td><td className="n">{num(x.alphaT ?? NaN, 2)}</td>{d.decadesTv && <td className="n">{spct(tv?.alpha)}</td>}</tr>; })}</tbody>
    </table></div>
  );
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
  const cols: { t: string; s: PStats }[] = [{ t: "Tu cartera", s: d.stats }, { t: "Antes de costes", s: d.statsGross }, ...refsOf(d).map((k) => ({ t: REF[k].short, s: d.refs[k]!.stats }))];
  const n = d.held.length, two = d.spec.legs === "ls" ? "hml" as const : "universe" as const, tv = !!d.refs.tv;
  const rows: [string, (s: PStats) => string, string?][] = [
    ["Rentabilidad acumulada", (s) => spct(s.total, 0)], ["Rentabilidad anualizada", (s) => spct(s.cagr), TERMS.cagr], ["Media anual sobre las letras", (s) => spct(s.mean), "Media de lo que gana cada mes por encima de las letras del Tesoro, por doce."],
    ["Volatilidad anual", (s) => pct(s.vol)], ["Ratio de Sharpe", (s) => num(s.sharpe ?? NaN, 2)], ["Ratio de Sortino", (s) => num(s.sortino ?? NaN, 2)], ["Ratio de Calmar", (s) => num(s.calmar ?? NaN, 2), "Rentabilidad anualizada dividida entre el máximo drawdown."],
    ["Máximo drawdown", (s) => pct(s.maxDrawdown), TERMS.drawdown], ["Beta de mercado", (s) => num(s.marketBeta ?? NaN, 2), TERMS.beta], ["Meses en positivo", (s) => pct(s.hit, 0)], ["Mejor mes", (s) => spct(s.best)], ["Peor mes", (s) => spct(s.worst)],
    ["Pérdida mensual que solo se supera 1 de cada 20 meses", (s) => pct(s.var95), "Valor en riesgo (VaR) histórico del 95 %."], ["Media de esos peores meses", (s) => pct(s.cvar95), "Pérdida esperada más allá del VaR (CVaR)."],
    ["Alfa anual", (s) => (s.alpha == null ? "–" : `${spct(s.alpha)}`)], ["Estadístico t del alfa", (s) => num(s.alphaT ?? NaN, 2), TERMS.t],
  ];
  const tot = plus(d[what], d.rf), tone = (v: number) => (v >= 0 ? "var(--blue)" : "var(--pink)"), bins = spread(tot, 0.01, -0.12, 0.12);
  return (
    <>
      <Panel title="Todas las medidas" note="Mismo periodo, mismos meses y mismas definiciones para todas las columnas.">
        <div className="scroll"><table className="data tight measures"><thead><tr><th scope="col" />{cols.map((c) => <th key={c.t} scope="col" className="n">{c.t}</th>)}</tr></thead>
          <tbody>{rows.map(([t, f, h]) => <tr key={t}><td>{t}{h && <Tip text={h} />}</td>{cols.map((c, i) => <td key={c.t} className="n">{i === 0 ? <b>{f(c.s)}</b> : f(c.s)}</td>)}</tr>)}</tbody></table></div>
      </Panel>
      {n > 12 && <Panel title="Año a año" note={`Después de costes.${d.byYear.some((y) => y.months < 12) ? " Los años incompletos solo cuentan los meses del periodo." : ""}`}>
        <Columns bars={d.byYear.map((y) => ({ label: String(y.year), value: y.net, color: tone(y.net), note: `${REF[two].short.toLowerCase()} ${spct(y[`ref_${two}`])}, mercado ${spct(y.ref_market)}` }))} format={(x) => pct(x, 0)} label="Rentabilidad por año" height={220} />
        <details className="inner"><summary>Ver la tabla</summary><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Año</th><th scope="col" className="n">Tu cartera</th>{tv && <th scope="col" className="n">Sin IA</th>}<th scope="col" className="n">{REF[two].short}</th><th scope="col" className="n">Mercado EE. UU.</th><th scope="col" className="n">Aportan las largas</th>{d.n.short && <th scope="col" className="n">Aportan las cortas</th>}<th scope="col" className="n">Costes</th></tr></thead><tbody>{[...d.byYear].reverse().map((y) => <tr key={y.year}><td>{y.year}{y.months < 12 && <small>{y.months} {y.months === 1 ? "mes" : "meses"}</small>}</td><td className="n"><b>{spct(y.net)}</b></td>{tv && <td className="n">{spct(y.ref_tv)}</td>}<td className="n">{spct(y[`ref_${two}`])}</td><td className="n">{spct(y.ref_market)}</td><td className="n">{spct(y.long)}</td>{d.n.short && <td className="n">{spct(y.short)}</td>}<td className="n">{pct(-y.cost)}</td></tr>)}</tbody></table></div></details>
      </Panel>}
      <Panel title="Mes a mes" action={<Seg label="Costes" value={what} onChange={setWhat} options={[{ v: "net", t: "Después de costes" }, { v: "gross", t: "Antes" }]} />}>
        {n <= 36 ? <Columns bars={d.held.map((m, i) => ({ label: month(m), value: tot[i], color: tone(tot[i]), note: `mercado ${spct(d.refs.market!.net[i] + d.rf[i])}` }))} format={(v) => pct(v)} label="Rentabilidad de cada mes" height={230} /> : (
          <>
            <h3 className="sub">Cuántos meses ganó o perdió cada cantidad, en %</h3>
            <Columns bars={bins.map((b, i) => ({ label: i === 0 ? "< −11" : i === bins.length - 1 ? "> 11" : num(b.lo * 100), value: b.n, color: tone(b.lo + 1e-9), note: `de ${num(b.lo * 100)} a ${num(b.hi * 100)} %` }))} format={(v) => num(v)} label="Distribución de las rentabilidades mensuales" height={190} />
          </>
        )}
        {n > 12 && <details className="inner"><summary>Todos los meses</summary><MonthGrid months={d.held} values={tot} /></details>}
      </Panel>
    </>
  );
}

// ---- risk and factors -----------------------------------------------------------------------------
export function Risk({ d }: { d: Result }) {
  const [m, setM] = useState<"sharpe" | "vol" | "ret" | "alpha" | "beta">("sharpe");
  const tv = d.refs.tv?.stats.betas, enough = d.held.length >= (m === "alpha" || m === "beta" ? d.rolling.long : d.rolling.short);
  const R = d.rolling, long = m === "alpha" || m === "beta", fmt = (v: number) => (m === "sharpe" || m === "beta" ? num(v, 2) : pct(v, 1));
  return (
    <>
      <Panel title="A qué riesgos se expone" note={d.stats.r2 == null ? undefined : `Beta con cada factor, estimadas las seis a la vez. Juntos explican el ${pct(d.stats.r2, 0)} de lo que se mueve la cartera.`}>
        {d.stats.betas ? (
          <>
            <Legend series={[{ name: "Tu cartera", color: TONE.portfolio }, ...(tv ? [{ name: "Las mismas reglas sin IA", color: TONE.tv }] : [])]} />
            <div className="scroll"><table className="data tight factors"><thead><tr><th scope="col">Factor</th><th scope="col">Beta</th><th scope="col" className="n">Tu cartera</th><th scope="col" className="n">Estadístico t</th>{tv && <th scope="col" className="n">Sin IA</th>}<th scope="col" className="n">Aporta al año<Tip text="Beta por lo que pagó ese factor en estos meses." /></th></tr></thead>
              <tbody>{d.stats.betas.map((b, i) => { const o = tv?.[i].beta, top = Math.max(...[...d.stats.betas!, ...(tv ?? [])].map((x) => Math.abs(x.beta)), 0.1); return <tr key={b.factor}><td>{FACTOR[i]}</td><td><Mid v={b.beta} top={top} color={TONE.portfolio} />{o != null && <Mid v={o} top={top} color={TONE.tv} />}</td><td className="n">{num(b.beta, 2)}</td><td className="n">{Math.abs(b.t) >= 1.96 ? <b>{num(b.t, 1)}</b> : num(b.t, 1)}</td>{o != null && <td className="n">{num(o, 2)}</td>}<td className="n">{spct(b.beta * d.premia[i])}</td></tr>; })}<tr className="line"><td colSpan={tv ? 5 : 4}>Alfa: lo que los factores no explican</td><td className="n">{spct(d.stats.alpha)}</td></tr><tr className="total-row"><td colSpan={tv ? 5 : 4}>Exceso sobre las letras del Tesoro</td><td className="n">{spct(d.stats.mean)}</td></tr></tbody></table></div>
            <p className="quiet">En negrita, las que se distinguen de cero (errores estándar de Newey-West con 3 retardos). Una beta alta con el factor valor significa que parte de lo que gana es la prima de valor de siempre, no mérito del modelo. Mirando solo el mercado, sin los otros cinco factores, su beta es {num(d.stats.marketBeta ?? NaN, 2)} (t = {num(d.stats.marketBetaT ?? NaN, 1)}).</p>
          </>
        ) : <p className="quiet">Hacen falta al menos 24 meses.</p>}
      </Panel>
      <Sides d={d} />
      <Panel title="¿Es estable?" note={long ? `Cada punto usa los ${R.long} meses anteriores.` : `Cada punto usa los ${R.short} meses anteriores.`} action={<Seg label="Medida" value={m} onChange={setM} options={[{ v: "sharpe", t: "Sharpe" }, { v: "ret", t: "Rentabilidad" }, { v: "vol", t: "Volatilidad" }, { v: "alpha", t: "Alfa" }, { v: "beta", t: "Beta de mercado" }]} />}>
        {!enough ? <p className="quiet">Hacen falta al menos {long ? R.long : R.short} meses. Elige un periodo más largo.</p> : <LineChart x={d.held} series={[{ name: { sharpe: "Sharpe", ret: "Rentabilidad anualizada", vol: "Volatilidad anual", alpha: "Alfa anual", beta: "Beta de mercado, con los seis factores" }[m], color: TONE.portfolio, values: R[m] }]} format={fmt} zero height={250} label="Medida móvil" />}
      </Panel>
      <div className="cards-2">
        <Panel title="Los mayores drawdowns"><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Desde el máximo de</th><th scope="col">Mínimo</th><th scope="col">Recuperada</th><th scope="col" className="n">Caída</th><th scope="col" className="n">Meses</th></tr></thead><tbody>{d.falls.map((f) => <tr key={`${f.from}-${f.low}`}><td>{month(f.from)}</td><td>{month(f.low)}</td><td>{f.to ? month(f.to) : "No"}</td><td className="n">{pct(f.depth)}</td><td className="n">{f.months}</td></tr>)}</tbody></table></div></Panel>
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
  const from = capital * d.startEquity, x = [d.formed[0], ...d.held], net = wealth(plus(d.net, d.rf), from), gross = wealth(plus(d.gross, d.rf), from), end = net.length - 1;
  const facts: [string, string, string][] = [
    ["Alfa antes de costes", spct(d.statsGross.alpha), `t = ${num(d.statsGross.alphaT ?? NaN, 2)}`], ["Alfa después de costes", spct(d.stats.alpha), `t = ${num(d.stats.alphaT ?? NaN, 2)}`],
    ["Coste que se come todo el alfa", d.breakEvenCost == null ? "–" : d.breakEvenCost > 0 ? pct(d.breakEvenCost / 1e4, 2) : "Ninguno", d.breakEvenCost != null && d.breakEvenCost <= 0 ? "Ya es negativo sin costes" : `por dólar negociado; aquí se paga un ${pct(d.spec.cost / 1e4, 2)}`],
    ...(d.breakEvenBorrow != null ? [["Préstamo de acciones que lo anula", d.breakEvenBorrow > 0 ? `${pct(d.breakEvenBorrow)} al año` : "Ninguno", d.breakEvenBorrow > 0 ? "sobre lo vendido en corto; aquí no se cobra" : "Ya es negativo sin contarlo"] as [string, string, string]] : []),
  ];
  return (
    <>
      <div className="facts">{facts.map(([t, v, n]) => <div key={t}><span>{t}</span><strong>{v}</strong><small>{n}</small></div>)}</div>
      <Panel title="Lo que se llevan los costes" note={`Al final, ${dollars(gross[end] - net[end])} menos que sin costes: lo pagado y lo que ese dinero habría rendido.`} action={<Legend series={[{ name: "Antes de costes", color: "#8c86b3" }, { name: "Después de costes", color: TONE.portfolio }]} />}>
        <LineChart x={x} log height={260} format={dollars} label="Capital antes y después de costes" series={[{ name: "Antes de costes", color: "#8c86b3", values: gross, dash: "5 4" }, { name: "Después de costes", color: TONE.portfolio, values: net, width: 2.8 }]} />
      </Panel>
      <div className="cards-2">
        <Panel title="Por qué se opera" note="Parte del dinero movido que explica cada regla."><Rows bars={why} format={(v) => pct(v, 0)} max={1} /></Panel>
        {d.held.length < 24 ? <Panel title="Lo que se opera cada mes" note="Dinero comprado y vendido, en tanto por ciento del capital."><Columns bars={d.held.map((m, i) => ({ label: month(m), value: d.turnover[i] }))} format={(v) => pct(v, 0)} height={220} label="Operado cada mes" /></Panel> : <Panel title="Rotación a lo largo del tiempo" note="Media de los 12 meses anteriores."><LineChart x={d.held} zero height={220} format={(v) => pct(v, 0)} label="Rotación anual" series={[{ name: "Rotación anual", color: TONE.portfolio, values: trailing(d.turnover, 12).map((v) => (v == null ? null : v * 6)) }]} /></Panel>}
      </div>
      {d.rotationTv != null && d.rotation != null && d.held.length >= 12 && <p className="quiet">Con las mismas reglas, la cartera sin IA rota un {pct(d.rotationTv, 0)} al año y esta un {pct(d.rotation, 0)}. {d.rotation > d.rotationTv * 1.2 ? "Las valoraciones de los modelos cambian más de un mes a otro, y eso obliga a operar más." : ""}</p>}
    </>
  );
}

// ---- composition ----------------------------------------------------------------------------------
export function Sectors({ d, pm, onFirm }: { d: Result; pm: PMeta; onFirm: (id: string) => void }) {
  const two = !!d.sectors.short;
  const [side, setSide] = useState<"long" | "short" | "net">(two ? "net" : "long");
  const T = d.formed.length;
  const used = pm.sectors.map((_, k) => k).filter((k) => (["long", "short"] as Leg[]).some((l) => d.sectors[l]?.some((r) => r[k] > 0.002)));
  const rows = useMemo(() => used.map((k) => ({ name: SECTOR_ES[pm.sectors[k]] ?? pm.sectors[k], values: d.formed.map((_, t) => (side === "net" ? (d.sectors.long?.[t][k] ?? 0) - (d.sectors.short?.[t][k] ?? 0) : d.sectors[side]![t][k])) })), [d, side]);
  const top = Math.max(0.05, ...rows.flatMap((r) => r.values.map(Math.abs)).sort((a, b) => a - b).slice(-Math.ceil(rows.length * T * 0.02)).slice(0, 1));
  const y = perYear(d), per = inPeriod(d), c = d.contribution, legs = (["long", "short"] as Leg[]).filter((l) => c.sectors[l]);
  const bySector = used.map((k) => ({ label: SECTOR_ES[pm.sectors[k]] ?? pm.sectors[k], v: legs.map((l) => c.sectors[l]![k] * y) })).sort((a, b) => b.v.reduce((s, x) => s + x, 0) - a.v.reduce((s, x) => s + x, 0));
  const reach = Math.max(...bySector.flatMap((s) => s.v.map(Math.abs)), 1e-6);
  const both = (["long", "short"] as Leg[]).filter((l) => d.n[l]);
  const pick = (f: (l: Leg) => string) => both.map(f).join(" / ");
  return (
    <>
      <div className="facts">
        <div><span>Empresas efectivas <Tip text="Cuántas empresas del mismo peso darían la misma concentración. Si es mucho menor que el número de empresas, unas pocas pesan demasiado." /></span><strong>{pick((l) => num(d.effective[l]!))}</strong><small>{two ? "largas / cortas" : "largas"}</small></div>
        <div><span>Mayor peso alcanzado</span><strong>{pick((l) => pct(d.maxWeight[l]))}</strong><small>de una sola empresa</small></div>
        <div><span>Exposición media, bruta y neta</span><strong>{pct(mean(exposures(d).gross), 0)} / {pct(mean(exposures(d).net), 0)}</strong><small>{two ? `${pick((l) => pct(mean(d.exposure[l]!), 0))}, larga / corta` : "del capital"}</small></div>
        <div><span>Diez mejores posiciones</span><strong>{spct(c.top10 * y)}</strong><small>{per.trim()}, de un total de {spct(c.net * y)}</small></div>
      </div>
      <Panel title="En qué sectores está" note="Peso medio de cada sector."><SectorBars d={d} pm={pm} /></Panel>
      {T > 1 && <Panel title="Sectores a lo largo del tiempo" note={side === "net" ? "Azul, más peso largo que corto; rosa, al revés." : "Más oscuro, más peso."} action={two ? <Seg label="Lado" value={side} onChange={setSide} options={[{ v: "net", t: "Largas menos cortas" }, { v: "long", t: "Largas" }, { v: "short", t: "Cortas" }]} /> : undefined}>
        <Heat rows={rows} cols={d.formed.map((m) => month(m))} format={(v) => (side === "net" ? spct(v) : pct(v))} top={top} label="Peso de cada sector cada mes" ticks={T <= 30 ? d.formed.flatMap((m, i) => (i % Math.ceil(T / 12) === 0 ? [{ i, t: month(m) }] : [])) : d.formed.map((m, i) => ({ i, t: String(Math.floor(m / 100)) })).filter((x, i, a) => i === 0 ? a[1] && T < 24 : x.t !== a[i - 1].t).filter((x) => T < 60 || +x.t % 5 === 0)} />
      </Panel>}
      <div className="cards-2">
        <Panel title="Qué sector ha dado y quitado" note={`Contribución${per}, después de costes.`}>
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
      <p className="quiet">{NAMES}</p>
    </>
  );
}

function Firms({ rows, pm, onFirm }: { rows: Contributor[]; pm: PMeta; onFirm: (id: string) => void }): ReactNode {
  return <div className="scroll"><table className="data tight wide"><thead><tr><th scope="col">Empresa</th><th scope="col">Lado</th><th scope="col" className="n">Meses</th><th scope="col" className="n">Peso medio</th><th scope="col" className="n">Contribución</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id + r.side} onClick={() => onFirm(r.id)}><td><button type="button" className="text">{r.name}</button><small>{tag(r)}{SECTOR_ES[pm.sectors[r.sector]] ?? pm.sectors[r.sector]}</small></td><td><Side leg={r.side} /></td><td className="n">{r.months}</td><td className="n">{pct(r.w, 2)}</td><td className={`n ${r.contribution >= 0 ? "up" : "down"}`}>{spct(r.contribution, 2)}</td></tr>)}</tbody></table></div>;
}
/** Ticker, and what the reader should know about the identity of the firm. */
export const tag = (r: FirmId) => <>{r.ticker && `${r.ticker} · `}{r.retired && <span title={`Su código se retiró en ${month(r.retired, true)}: es su último ticker`}>retirada · </span>}{r.twin && <span className="twice" title={`La fuente tiene esta empresa dos veces, con otro código (${r.twin}). El estudio las trata como dos.`}>duplicada · </span>}</>;
export const Side = ({ leg }: { leg: Leg }) => <span className={`leg ${leg}`}>{leg === "long" ? "Larga" : "Corta"}</span>;
