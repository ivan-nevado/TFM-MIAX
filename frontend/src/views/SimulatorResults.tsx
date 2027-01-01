// The analysis of one simulated portfolio, by levels of detail.
import { useMemo, useState, type ReactNode } from "react";
import { SECTOR_ES } from "../engine/catalog.ts";
import { month, num, pct, spct } from "../lib/format.ts";
import { CAUSE, COMPARABLE, CONTEXT, LEG, NAMES, REF, TERMS, TIMING, betaText, type Cause, type Contributor, type FirmId, type Leg, type PMeta, type PStats, type RefKey, type Result } from "../lib/portfolios.ts";
import { familyName } from "../lib/naming.ts";
import { Columns, Heat, Legend, LineChart, MonthGrid, Rows, Waterfall } from "../ui/charts.tsx";
import { TONE, falling, plus, spread, trailing, wealth } from "../ui/finance.ts";
import { Panel, Seg, Tip } from "../ui/parts.tsx";

const FACTOR = ["Mercado", "Tamaño (SMB)", "Valor (HML)", "Rentabilidad (RMW)", "Inversión (CMA)", "Momento (MOM)"];
const dollars = (v: number) => `${num(v)} $`;
const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
/** From a sum of months to a yearly figure; under a year the figure is that of the period. */
export const perYear = (d: Result) => (d.held.length >= 12 ? 12 / d.held.length : 1);
export const inPeriod = (d: Result) => (d.held.length >= 12 ? " al año" : " en el periodo");
const refsOf = (d: Result) => [...COMPARABLE[d.spec.legs], ...CONTEXT[d.spec.legs]].filter((k) => d.refs[k]);

// ---- overview -------------------------------------------------------------------------------------
export function Overview({ d, pm, capital }: { d: Result; pm: PMeta; capital: number }) {
  const [log, setLog] = useState(true), [gross, setGross] = useState(false);
  const [chosen, setChosen] = useState<Partial<Record<Result["spec"]["legs"], RefKey[]>>>({});
  const legs = d.spec.legs, all = refsOf(d), on = (chosen[legs] ?? [COMPARABLE[legs].find((k) => d.refs[k])!, "market"] as RefKey[]).filter((k) => all.includes(k));
  const from = capital * d.startEquity, x = [d.formed[0], ...d.held];
  const lines = [{ key: "net", name: familyName(d.spec), color: TONE.portfolio, values: plus(d.net, d.rf), width: 3, dash: undefined as string | undefined },
    ...on.map((k) => ({ key: k as string, name: `${REF[k].name}${CONTEXT[legs].includes(k) ? ", solo contexto" : ""}`, color: REF[k].color, values: plus(d.refs[k]!.net, d.rf), width: 2, dash: CONTEXT[legs].includes(k) ? "5 4" : undefined })),
    ...(gross ? [{ key: "gross", name: `${familyName(d.spec)}, antes de costes`, color: "#8c86b3", values: plus(d.gross, d.rf), width: 2, dash: "2 3" }] : [])];
  return (
    <>
      <Panel title="Evolución del capital" note={"Con dividendos reinvertidos y después de costes."} action={<Seg label="Escala" value={log ? 1 : 0} onChange={(v) => setLog(v === 1)} options={[{ v: 1, t: "Logarítmica" }, { v: 0, t: "Lineal" }]} />}>
        <div className="compare-with"><span>Comparar con</span>{all.map((k) => <button key={k} type="button" className="chip" aria-pressed={on.includes(k)} title={REF[k].what} onClick={() => setChosen({ ...chosen, [legs]: on.includes(k) ? on.filter((v) => v !== k) : [...on, k] })}><i style={{ background: REF[k].color }} />{REF[k].short}</button>)}<button type="button" className="chip" aria-pressed={gross} onClick={() => setGross(!gross)}><i style={{ background: "#8c86b3" }} />Antes de costes</button></div>
        <LineChart x={x} series={lines.map((s) => ({ ...s, values: wealth(s.values, from) }))} format={dollars} log={log} height={340} label="Evolución del capital" />
        <Legend series={lines} />
        <h3 className="sub">Drawdown</h3>
        <LineChart x={x} series={lines.filter((s) => s.key !== "gross").map((s) => ({ ...s, values: [0, ...falling(s.values)], area: s.key === "net", width: s.key === "net" ? 1.8 : 1.4 }))} format={(v) => pct(v)} zero height={150} label="Drawdown" />
      </Panel>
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

/** The own capital and the money in shares on one scale: what is above zero gains when shares rise, what is below loses. */
function ExposureBars({ rows }: { rows: { label: string; help: string; parts: [from: number, to: number, color: string][]; value: string; range?: string }[] }) {
  const ends = rows.flatMap((r) => r.parts.flatMap(([a, b]) => [a, b])), lo = Math.min(0, ...ends), hi = Math.max(1, ...ends), at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const marks = [-1, 0, 1, 2].filter((v) => v >= lo - 0.03 && v <= hi + 0.03).map((v) => ({ v, x: Math.min(100, Math.max(0, at(v))) }));
  return (
    <div className="exposure-bars">
      {rows.map((r) => <div key={r.label}><span>{r.label}<Tip text={r.help} /></span>
        <div className="track">{marks.map((m) => <u key={m.v} className={m.v === 0 ? "zero" : undefined} style={{ left: `${m.x}%` }} />)}{r.parts.map(([a, b, color], i) => (Math.abs(b - a) < 0.015 ? <i key={i} className="point" style={{ left: `${at((a + b) / 2)}%`, background: color }} /> : <i key={i} style={{ left: `${at(Math.min(a, b))}%`, width: `calc(${at(Math.max(a, b)) - at(Math.min(a, b))}% - 2px)`, background: color }} />))}</div>
        <b>{r.value}{r.range && <small>{r.range}</small>}</b></div>)}
      <div className="scale" aria-hidden="true"><span /><div>{marks.map((m) => <em key={m.v} style={{ left: `${m.x}%` }}>{pct(m.v, 0)}</em>)}</div><b /></div>
    </div>
  );
}

/** The exposure of the portfolio, how it is financed and what each side does on its own. */
export const Funding = (p: { d: Result; capital: number }) => <><Exposure {...p} /><Sides d={p.d} /></>;
function Exposure({ d, capital }: { d: Result; capital: number }) {
  const e = exposures(d), two = d.spec.legs === "ls", n = d.held.length, last = wealth(plus(d.net, d.rf), capital * d.startEquity)[n - 1];
  const m = { long: mean(e.long), short: mean(e.short), gross: mean(e.gross), net: mean(e.net) }, range = (v: number[]) => { const a = pct(Math.min(...v), 0), b = pct(Math.max(...v), 0); return a === b ? undefined : `de ${a.replace(/\s?%/, "")} a ${b}`; };
  const all = [
    { label: "Capital propio", v: e.long.map(() => 1), help: two ? "Capital del inversor. Permanece en letras del Tesoro y respalda las posiciones." : "Capital del inversor, con el que se compran las acciones.", parts: [[0, 1, "#aebbd0"]] },
    { label: "Exposición Long", v: e.long, help: "Valor de las acciones compradas.", parts: [[0, m.long, TONE.long]] },
    ...(two ? [{ label: "Exposición Short", v: e.short.map((v) => -v), help: "Valor de las acciones vendidas en corto, con signo negativo porque la posición gana cuando bajan.", parts: [[0, -m.short, TONE.short]] }] : []),
    { label: "Exposición bruta", v: e.gross, help: "Suma de Long y Short en valor absoluto: el importe total en acciones.", parts: two ? [[0, m.long, TONE.long], [m.long, m.gross, TONE.short]] : [[0, m.gross, TONE.long]] },
    { label: "Exposición neta", v: e.net, help: "Long menos Short: la exposición a un movimiento común de todas las acciones.", parts: [[0, m.net, "var(--ink)"]] },
  ] as { label: string; v: number[]; help: string; parts: [number, number, string][] }[];
  const figures: [string, number[], string?][] = [...all.map((r): [string, number[]] => [r.label, r.v]), ["Efectivo en letras del Tesoro", e.cash, two ? "El capital propio más lo recibido por las ventas en corto, menos lo pagado por las compras." : "Lo que queda sin invertir. En negativo, dinero prestado."]];
  const borrow = d.breakEvenBorrow, beta = betaText(d.stats.marketBeta, d.stats.marketBetaT);
  return (
    <Panel title="Exposición y financiación" note={`En % del capital${n > 1 ? `: media del periodo${all.some((r) => range(r.v)) ? " y, debajo, mínimo y máximo" : ""}` : ""}.`}>
      <div className="exposure">
        <div>
          <ExposureBars rows={all.map((r) => ({ label: r.label, help: r.help, parts: r.parts, value: pct(mean(r.v), 0).replace("-0", "0"), range: n > 1 ? range(r.v) : undefined }))} />
          <Legend series={[{ name: "Capital propio", color: "#aebbd0" }, { name: "Long", color: TONE.long }, ...(two ? [{ name: "Short", color: TONE.short }] : []), { name: "Neta", color: "var(--ink)" }]} />
      <details className="inner"><summary>Cifras{n > 1 ? " del periodo y de la última cartera" : ""}</summary>
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Sobre el capital</th><th scope="col" className="n">{n > 1 ? "Media" : "Este mes"}</th>{n > 1 && <><th scope="col" className="n">Mínimo</th><th scope="col" className="n">Máximo</th></>}<th scope="col" className="n">{n > 1 ? "Última cartera" : "En dólares"}</th></tr></thead>
          <tbody>{figures.map(([t, v, h]) => <tr key={t} className={t === "Exposición bruta" || t.startsWith("Efectivo") ? "line" : undefined}><td>{t}{h && <Tip text={h} />}</td><td className="n"><b>{pct(mean(v), 1)}</b></td>{n > 1 && <><td className="n">{pct(Math.min(...v), 1)}</td><td className="n">{pct(Math.max(...v), 1)}</td></>}<td className="n">{dollars(v[n - 1] * last)}</td></tr>)}</tbody></table></div>
      </details>
      <details className="inner"><summary>{two ? "Hipótesis de financiación, garantías, préstamo de acciones y costes" : "Hipótesis de financiación y costes"}</summary>
        <ul className="assume">
          {two ? <li><b>Financiación.</b> El capital entero queda en efectivo y rinde la letra a un mes. Las compras se pagan con lo que se recibe al vender en corto. Si falta efectivo, se toma prestado al mismo tipo, sin diferencial.</li> : <li><b>Financiación.</b> No hay deuda ni apalancamiento: se compra con el capital. Lo que queda sin invertir rinde la letra a un mes.</li>}
          {two && <li><b>Garantías.</b> No se exigen márgenes ni se cierran posiciones por falta de ellos.</li>}
          {two && <li><b>Préstamo de acciones.</b> Se supone que todas se pueden tomar prestadas, sin comisión y sin que las reclamen antes. {borrow == null ? "Pagarlo bajaría el resultado." : borrow > 0 ? `Un coste del ${pct(borrow)} al año sobre lo vendido en corto dejaría el alfa en cero.` : "El alfa ya es negativo sin contarlo."}</li>}
          <li><b>Costes.</b> Un {pct(d.spec.cost / 1e4, 2)} de cada dólar comprado o vendido{two ? ", también al abrir y cerrar posiciones Short" : ""}. Sin impuestos ni impacto en el precio.</li>
        </ul>
      </details>
        </div>
        {two ? (
          <div>
            <h3>Ejemplo: exposición bruta del 200 % y neta del 0 %</h3>
            <ol className="steps"><li>El inversor aporta <b>100 $</b>, que quedan en letras del Tesoro.</li><li>Se toman prestadas y se venden en corto <b>100 $</b> de acciones sobrevaloradas.</li><li>Con lo recibido se compran <b>100 $</b> de acciones infravaloradas.</li></ol>
            <p className="spaced">Exposición <b>bruta</b>: 100 + 100 = <b>200 %</b> del capital. Exposición <b>neta</b>: 100 − 100 = <b>0 %</b>.</p>
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Escenario</th><th scope="col" className="n">Long</th><th scope="col" className="n">Short</th><th scope="col" className="n">Resultado</th></tr></thead><tbody>
              <tr><td>Todas suben un 10 %</td><td className="n up">+10 $</td><td className="n down">−10 $</td><td className="n"><b>0 $</b></td></tr>
              <tr><td>Todas bajan un 10 %</td><td className="n down">−10 $</td><td className="n up">+10 $</td><td className="n"><b>0 $</b></td></tr>
              <tr><td>Las Long suben un 12 % y las Short, un 8 %</td><td className="n up">+12 $</td><td className="n down">−8 $</td><td className="n"><b>+4 $</b></td></tr></tbody></table></div>
            <p className="quiet">Sin costes ni intereses. Una exposición neta del 0 % no implica neutralidad al mercado: depende de la beta de cada parte.{beta && ` ${beta}.`}</p>
          </div>
        ) : (
          <div>
            <h3>Sin posiciones Short, la exposición bruta y la neta coinciden</h3>
            <p>Por cada 100 $ de capital propio hay {num(m.long * 100)} $ en acciones. Si todas suben un 10 %, la cartera gana unos {num(m.long * 10)} $; si bajan un 10 %, los pierde.</p>
            <p className="quiet">La cartera está expuesta al movimiento general del mercado, a diferencia de una Long-Short, en la que las posiciones Short lo compensan en parte.{beta && ` ${beta}.`}</p>
          </div>
        )}
      </div>
    </Panel>
  );
}

/** From the first dollar to the last. Money of each month, so nothing is left over for compounding. */
function Attribution({ d, capital }: { d: Result; capital: number }) {
  const x = d.dollars, two = d.spec.legs === "ls", m = (v: number) => `${v > 0 ? "+" : ""}${num(v * capital)} $`;
  const steps: { label: string; name: string; v: number; color: string; help: string }[] = [
    { label: "Intereses", name: "Intereses de las letras del Tesoro", v: x.bills, color: "#0e9fd0", help: "Rendimiento del capital en letras del Tesoro." },
    { label: "Long", name: "Contribución Long", v: x.legs.long!, color: TONE.long, help: "Rentabilidad de las acciones compradas por encima de la letra del Tesoro, antes de costes." },
    ...(two ? [{ label: "Short", name: "Contribución Short", v: x.legs.short!, color: TONE.short, help: "Positiva cuando las acciones vendidas en corto rinden menos que la letra del Tesoro; negativa cuando rinden más. Antes de costes." }] : []),
    { label: "Costes", name: "Costes de transacción", v: -x.cost, color: "#c77700", help: `Un ${pct(d.spec.cost / 1e4, 2)} de cada dólar comprado o vendido.` },
  ];
  return (
    <Panel title="Atribución de rentabilidad" note="Del capital inicial al final, en dólares acumulados mes a mes.">
      <div className="attribution">
        <Waterfall height={320} format={(v) => dollars(v * capital)} change={m} label={`Cascada de ${dollars(x.start * capital)} a ${dollars(x.end * capital)}`}
          start={{ label: "Capital inicial", value: x.start, color: "#aebbd0", note: month(d.formed[0]) }} end={{ label: "Capital final", value: x.end, color: "#3b4d6b", note: month(d.held[d.held.length - 1]) }}
          steps={steps.map((s) => ({ label: s.label, value: s.v, color: s.color, note: spct(s.v / x.start, Math.abs(s.v / x.start) < 0.1 ? 1 : 0) }))} />
        <div>
          <div className="scroll"><table className="data tight gap"><thead><tr><th scope="col">Concepto</th><th scope="col" className="n">Dólares</th><th scope="col" className="n">Sobre el inicial</th></tr></thead><tbody><tr><td>Capital inicial</td><td className="n">{dollars(x.start * capital)}</td><td className="n" /></tr>{steps.map((s) => <tr key={s.name}><td>{s.name}<Tip text={s.help} /></td><td className={`n ${s.v >= 0 ? "up" : "down"}`}>{m(s.v)}</td><td className="n">{spct(s.v / x.start)}</td></tr>)}<tr className="total-row"><td>Capital final</td><td className="n">{dollars(x.end * capital)}</td><td className="n">{spct(x.end / x.start - 1)}</td></tr></tbody></table></div>
          <p className="quiet">Las partidas suman la variación del capital. Los meses finales pesan más porque el capital es mayor, así que el reparto difiere del expresado en puntos al año.</p>
        </div>
      </div>
    </Panel>
  );
}

/** What each side did on its own: its return, its risk and its market beta are not those of the portfolio. */
function Sides({ d }: { d: Result }) {
  const L = d.legs.long, S = d.legs.short, y = perYear(d), year = d.held.length >= 12;
  if (!L || !S) return null;
  const cols: [string, PStats, number, PStats?][] = [["Long", L.stats, L.cost, L.basket], ["Short", S.stats, S.cost, S.basket], ["Cartera", d.stats, d.contribution.cost]];
  const rows: [string, (c: (typeof cols)[number]) => ReactNode, string?, boolean?][] = [
    ["Rentabilidad de las acciones", ([, , , b]) => (b ? spct(b.cagr ?? b.total) : "–"), "Rentabilidad de esas acciones, antes de costes. En las posiciones Short, si es positiva la cartera pierde."],
    ["Exceso medio aportado", ([, s]) => spct(year ? s.mean : s.excess), "Sobre la letra del Tesoro y después de sus costes.", true],
    ["Volatilidad", ([, s]) => pct(s.vol), TERMS.vol], ["Sharpe", ([, s]) => num(s.sharpe ?? NaN, 2), TERMS.sharpe], ["Máximo drawdown", ([, s]) => pct(s.maxDrawdown), "De una cuenta con solo esas posiciones y el capital en letras del Tesoro."],
    ["Beta de mercado", ([, s]) => (s.marketBeta == null ? "–" : <>{num(s.marketBeta, 2)}<small>t = {num(s.marketBetaT ?? NaN, 1)}</small></>), TERMS.beta, true], ["Alfa anual", ([, s]) => (s.alpha == null ? "–" : <>{spct(s.alpha)}<small>t = {num(s.alphaT ?? NaN, 2)}</small></>), TERMS.alpha, true],
    ["Costes", ([, , c]) => pct(-c * y, 2), year ? "Al año." : "En el periodo.", true],
  ];
  return (
    <Panel title="Posiciones Long y Short por separado" note="Cada parte, como una cuenta independiente con el capital en letras del Tesoro.">
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col" />{cols.map(([t]) => <th key={t} scope="col" className="n">{t}</th>)}</tr></thead><tbody>{rows.map(([t, f, h, adds]) => <tr key={t}><td>{t}{adds && <span className="adds" title="Long y Short suman la cartera"> Σ</span>}{h && <Tip text={h} />}</td>{cols.map((c, i) => <td key={c[0]} className="n">{i === 2 ? <b>{f(c)}</b> : f(c)}</td>)}</tr>)}</tbody></table></div>
      <p className="quiet">Σ: medidas aditivas, en las que Long y Short suman la cartera. La volatilidad, el Sharpe y el drawdown no lo son. {L.stats.marketBeta != null && S.stats.marketBeta != null && `Las posiciones Long tienen una beta de ${num(L.stats.marketBeta, 2)} y las Short, de ${num(S.stats.marketBeta, 2)}: ${Math.abs(d.stats.marketBetaT ?? 0) >= 1.96 ? "no se compensan por completo, aunque el importe sea el mismo" : "en este periodo, la beta conjunta no es significativa"}.`}</p>
    </Panel>
  );
}

/** The portfolio against the market: the same account for both, line by line, whoever wins. */
function Gap({ d }: { d: Result }) {
  const y = perYear(d), c = d.contribution, m = d.refs.market!, two = d.spec.legs === "ls", rf = sum(d.rf) * y, prize = sum(m.net) * y;
  const long = c.legs.long! * y, short = (c.legs.short ?? 0) * y, cost = -c.cost * y, mine = rf + long + short + cost, market = rf + prize;
  const end = d.stats.cagr ?? d.stats.total, theirs = m.stats.cagr ?? m.stats.total, gap = end - theirs, u = d.refs.universe!, extra = sum(u.net) * y - prize;
  const rows: [string, number | null, number | null, string?][] = [
    ["Letras del Tesoro", rf, rf, two ? "El capital está en efectivo: las compras se pagan con lo recibido por las ventas en corto." : "Rentabilidad del activo sin riesgo."],
    [two ? "Contribución Long, sobre las letras" : "Acciones, sobre las letras", long, prize, "En el mercado, la prima por invertir en acciones."], ...(two ? [["Contribución Short, sobre las letras", short, null, "Restan cuando las acciones vendidas rinden más que la letra."] as [string, number, null, string]] : []),
    ["Costes de transacción", cost, null], [d.held.length >= 12 ? "Media de los meses" : "Suma de los meses", mine, market], ["Efecto de la capitalización compuesta", end - mine, theirs - market, "Diferencia entre la rentabilidad compuesta y la media: disminuye con la volatilidad."],
  ];
  return (
    <Panel title="Análisis de rentabilidad relativa" note={`${num(Math.abs(gap) * 100, 1)} puntos${inPeriod(d)} ${gap < 0 ? "por debajo" : "por encima"} del mercado de EE. UU. (Fama-French).`}>
      <div className="scroll"><table className="data tight gap"><thead><tr><th scope="col">{d.held.length >= 12 ? "Puntos al año" : "En el periodo"}</th><th scope="col" className="n">{familyName(d.spec)}</th><th scope="col" className="n">Mercado</th><th scope="col" className="n">Diferencia</th></tr></thead>
        <tbody>{rows.map(([t, a, b, h]) => <tr key={t} className={t.endsWith("de los meses") ? "line" : undefined}><td>{t}{h && <Tip text={h} />}</td><td className="n">{spct(a)}</td><td className="n">{b == null ? "–" : spct(b)}</td><td className="n">{spct((a ?? 0) - (b ?? 0))}</td></tr>)}<tr className="total-row"><td>Rentabilidad{d.held.length >= 12 ? " anualizada" : ""}</td><td className="n">{spct(end)}</td><td className="n">{spct(theirs)}</td><td className={`n ${gap >= 0 ? "up" : "down"}`}>{spct(gap)}</td></tr></tbody></table></div>
      <p className="quiet">{two
        ? `El mercado incluye la prima por invertir en acciones; en una cartera Long-Short, las posiciones Short la compensan en gran parte.${-short > prize && prize > 0 ? " En este periodo, las acciones en corto rindieron más que el mercado." : ""}`
        : `La cartera está invertida en acciones, como el mercado.${extra > 0 ? ` El universo elegible, sin selección, ya supera al mercado en ${num(extra * 100, 1)} puntos; parte de esa diferencia puede deberse a que la base casi no incluye empresas que quebraran.` : ""}`}</p>
    </Panel>
  );
}

function Against({ d }: { d: Result }) {
  const year = d.held.length >= 12, legs = d.spec.legs;
  const band = (x: PStats) => `${pct(x.alphaLo).replace(/\s?%/, "")} a ${pct(x.alphaHi)}`;
  const line = (k: RefKey) => { const r = d.refs[k]!; return <tr key={k}><td><i className="key" style={{ background: REF[k].color }} />{REF[k].name}<Tip text={REF[k].what} /></td><td className="n">{spct(r.stats.cagr ?? r.stats.total)}</td><td className="n">{pct(r.stats.vol)}</td><td className={`n ${(r.diff.mean ?? r.diff.excess) >= 0 ? "up" : "down"}`}>{spct(year ? r.diff.mean : r.diff.excess)}</td><td className="n">{k === "bills" || r.diff.alpha == null ? spct(d.stats.alpha) : spct(r.diff.alpha)}{(k === "bills" ? d.stats.alphaT : r.diff.alphaT) != null && <small>t = {num((k === "bills" ? d.stats.alphaT : r.diff.alphaT)!, 2)}<br />{band(k === "bills" ? d.stats : r.diff)}</small>}</td></tr>; };
  return (
    <Panel title="Comparación con las referencias" note={legs === "ls" ? "Las comparables tienen una exposición neta cercana a cero, como esta cartera." : "Las comparables están invertidas en acciones, como esta cartera."}>
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Referencia</th><th scope="col" className="n">{year ? "Rentabilidad anualizada" : "Rentabilidad"}</th><th scope="col" className="n">Volatilidad</th><th scope="col" className="n">Exceso medio<Tip text={year ? "Media mensual de la diferencia de rentabilidad, anualizada sin componer: no coincide con la resta de las rentabilidades anualizadas." : "Suma de las diferencias mensuales de rentabilidad."} /></th><th scope="col" className="n">Alfa de la diferencia<Tip text="Alfa anual de la diferencia entre la cartera y la referencia, con su estadístico t y su intervalo del 95 %." /></th></tr></thead>
        <tbody><tr className="head-row"><th scope="rowgroup" colSpan={5}>Comparables</th></tr>{COMPARABLE[legs].filter((k) => d.refs[k]).map(line)}<tr className="head-row"><th scope="rowgroup" colSpan={5}>Solo como contexto</th></tr>{CONTEXT[legs].map(line)}</tbody></table></div>
      <p className="quiet">El universo, el mercado y los factores no descuentan costes; Traditional Value, sí.{d.refs.tv && " En el estudio, ninguna diferencia entre la IA y Traditional Value es significativa tras corregir por contrastes múltiples."}</p>
    </Panel>
  );
}

export const Caution = ({ pm, short = true }: { pm: PMeta; short?: boolean }) => (
  <details className="notice"><summary>Limitaciones: resultados preliminares de una simulación histórica</summary>
    <ul><li>No son una recomendación de inversión ni una previsión.</li>{pm.universe === "survivors" && <li>La base casi no incluye empresas que quebraran o dejaran de cotizar antes de 2020, lo que tiende a favorecer a las posiciones Long.</li>}<li>{TIMING}</li><li>No se descuentan impuestos{short && " ni el coste de tomar acciones prestadas"}.</li></ul></details>
);

function Decades({ d }: { d: Result }) {
  if (!d.decades.length) return <p className="quiet">El periodo no cubre 24 meses de ninguna década.</p>;
  return (
    <div className="scroll"><table className="data tight decades">
      <thead><tr><th scope="col">Década</th><th scope="col" className="n">Rentabilidad anualizada</th><th scope="col" className="n">Sharpe</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Estadístico t</th>{d.decadesTv && <th scope="col" className="n">Alfa de Traditional Value</th>}</tr></thead>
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
export function Returns({ d, capital }: { d: Result; capital: number }) {
  const [what, setWhat] = useState<"net" | "gross">("net");
  const cols: { t: string; s: PStats }[] = [{ t: familyName(d.spec), s: d.stats }, { t: "Antes de costes", s: d.statsGross }, ...refsOf(d).map((k) => ({ t: REF[k].short, s: d.refs[k]!.stats }))];
  const n = d.held.length, two = d.spec.legs === "ls" ? "hml" as const : "universe" as const, tv = !!d.refs.tv;
  const rows: [string, (s: PStats) => string, string?][] = [
    ["Rentabilidad acumulada", (s) => spct(s.total, 0)], ["Rentabilidad anualizada", (s) => spct(s.cagr), TERMS.cagr], ["Media anual sobre las letras", (s) => spct(s.mean), "Exceso medio mensual sobre la letra del Tesoro, por doce."],
    ["Volatilidad anual", (s) => pct(s.vol)], ["Ratio de Sharpe", (s) => num(s.sharpe ?? NaN, 2)], ["Ratio de Sortino", (s) => num(s.sortino ?? NaN, 2)], ["Ratio de Calmar", (s) => num(s.calmar ?? NaN, 2), "Rentabilidad anualizada dividida entre el máximo drawdown."],
    ["Máximo drawdown", (s) => pct(s.maxDrawdown), TERMS.drawdown], ["Beta de mercado", (s) => num(s.marketBeta ?? NaN, 2), TERMS.beta], ["Meses en positivo", (s) => pct(s.hit, 0)], ["Mejor mes", (s) => spct(s.best)], ["Peor mes", (s) => spct(s.worst)],
    ["VaR mensual del 95 %", (s) => pct(s.var95), "Valor en riesgo histórico: pérdida mensual superada en 1 de cada 20 meses."], ["CVaR mensual del 95 %", (s) => pct(s.cvar95), "Pérdida media de los meses que superan el VaR."],
    ["Alfa anual", (s) => (s.alpha == null ? "–" : `${spct(s.alpha)}`)], ["Estadístico t del alfa", (s) => num(s.alphaT ?? NaN, 2), TERMS.t],
  ];
  const tot = plus(d[what], d.rf), tone = (v: number) => (v >= 0 ? "var(--blue)" : "var(--pink)"), bins = spread(tot, 0.01, -0.12, 0.12);
  return (
    <>
      <Attribution d={d} capital={capital} />
      <div className="cards-2"><Against d={d} /><Gap d={d} /></div>
      {n > 12 && <Panel title="Rentabilidad por año" note={`Después de costes.${d.byYear.some((y) => y.months < 12) ? " Los años incompletos solo incluyen los meses del periodo." : ""}`}>
        <Columns bars={d.byYear.map((y) => ({ label: String(y.year), value: y.net, color: tone(y.net), note: `${REF[two].short.toLowerCase()} ${spct(y[`ref_${two}`])}, mercado ${spct(y.ref_market)}` }))} time={d.byYear.map((y) => y.year * 100 + 1)} format={(x) => pct(x, 0)} label="Rentabilidad por año" height={220} />
        <details className="inner"><summary>Ver la tabla</summary><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Año</th><th scope="col" className="n">{familyName(d.spec)}</th>{tv && <th scope="col" className="n">Traditional Value</th>}<th scope="col" className="n">{REF[two].short}</th><th scope="col" className="n">Mercado EE. UU.</th><th scope="col" className="n">Contribución Long</th>{d.n.short && <th scope="col" className="n">Contribución Short</th>}<th scope="col" className="n">Costes</th></tr></thead><tbody>{[...d.byYear].reverse().map((y) => <tr key={y.year}><td>{y.year}{y.months < 12 && <small>{y.months} {y.months === 1 ? "mes" : "meses"}</small>}</td><td className="n"><b>{spct(y.net)}</b></td>{tv && <td className="n">{spct(y.ref_tv)}</td>}<td className="n">{spct(y[`ref_${two}`])}</td><td className="n">{spct(y.ref_market)}</td><td className="n">{spct(y.long)}</td>{d.n.short && <td className="n">{spct(y.short)}</td>}<td className="n">{pct(-y.cost)}</td></tr>)}</tbody></table></div></details>
      </Panel>}
      <details className="fold" open={n <= 12 || undefined}><summary>Rentabilidades mensuales</summary>
        <div className="inline spread"><h3 className="sub">{n <= 36 ? "Rentabilidad de cada mes" : "Distribución: número de meses por intervalo, en %"}</h3><Seg label="Costes" value={what} onChange={setWhat} options={[{ v: "net", t: "Después de costes" }, { v: "gross", t: "Antes de costes" }]} /></div>
        {n <= 36 ? <Columns bars={d.held.map((m, i) => ({ label: month(m), value: tot[i], color: tone(tot[i]), note: `mercado ${spct(d.refs.market!.net[i] + d.rf[i])}` }))} time={d.held} format={(v) => pct(v)} label="Rentabilidad de cada mes" height={230} />
          : <Columns bars={bins.map((b, i) => ({ label: i === 0 ? "< −11" : i === bins.length - 1 ? "> 11" : num(b.lo * 100), value: b.n, color: tone(b.lo + 1e-9), note: `de ${num(b.lo * 100)} a ${num(b.hi * 100)} %` }))} format={(v) => num(v)} label="Distribución de las rentabilidades mensuales" height={190} />}
        {n > 12 && <MonthGrid months={d.held} values={tot} />}
      </details>
      <details className="fold"><summary>Todas las medidas de rentabilidad y riesgo</summary>
        <div className="scroll"><table className="data tight measures"><thead><tr><th scope="col" />{cols.map((c) => <th key={c.t} scope="col" className="n">{c.t}</th>)}</tr></thead>
          <tbody>{rows.map(([t, f, h]) => <tr key={t}><td>{t}{h && <Tip text={h} />}</td>{cols.map((c, i) => <td key={c.t} className="n">{i === 0 ? <b>{f(c.s)}</b> : f(c.s)}</td>)}</tr>)}</tbody></table></div>
      </details>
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
      <Panel title="Exposición a factores de riesgo" note={d.stats.r2 == null ? undefined : `Regresión conjunta con los seis factores de Fama y French. R² del ${pct(d.stats.r2, 0)}.`}>
        {d.stats.betas ? (
          <>
            <Legend series={[{ name: familyName(d.spec), color: TONE.portfolio }, ...(tv ? [{ name: REF.tv.name, color: TONE.tv }] : [])]} />
            <div className="scroll"><table className="data tight factors"><thead><tr><th scope="col">Factor</th><th scope="col">Beta</th><th scope="col" className="n">{familyName(d.spec)}</th><th scope="col" className="n">Estadístico t</th>{tv && <th scope="col" className="n">Traditional Value</th>}<th scope="col" className="n">Contribución anual<Tip text="Beta por la prima media del factor en el periodo." /></th></tr></thead>
              <tbody>{d.stats.betas.map((b, i) => { const o = tv?.[i].beta, top = Math.max(...[...d.stats.betas!, ...(tv ?? [])].map((x) => Math.abs(x.beta)), 0.1); return <tr key={b.factor}><td>{FACTOR[i]}</td><td><Mid v={b.beta} top={top} color={TONE.portfolio} />{o != null && <Mid v={o} top={top} color={TONE.tv} />}</td><td className="n">{num(b.beta, 2)}</td><td className="n">{Math.abs(b.t) >= 1.96 ? <b>{num(b.t, 1)}</b> : num(b.t, 1)}</td>{o != null && <td className="n">{num(o, 2)}</td>}<td className="n">{spct(b.beta * d.premia[i])}</td></tr>; })}<tr className="line"><td colSpan={tv ? 5 : 4}>Alfa: parte no explicada por los factores</td><td className="n">{spct(d.stats.alpha)}</td></tr><tr className="total-row"><td colSpan={tv ? 5 : 4}>Exceso sobre las letras del Tesoro</td><td className="n">{spct(d.stats.mean)}</td></tr></tbody></table></div>
            <p className="quiet">En negrita, los estadísticos t de 1,96 o más en valor absoluto (Newey-West, 3 retardos). Una beta positiva con HML indica que parte de la rentabilidad corresponde a la prima de valor y no al alfa. Con el mercado como único factor, la beta es {num(d.stats.marketBeta ?? NaN, 2)} (t = {num(d.stats.marketBetaT ?? NaN, 1)}).</p>
          </>
        ) : <p className="quiet">Requiere al menos 24 meses.</p>}
      </Panel>
      <Panel title="Medidas móviles" note={`Ventana de ${long ? R.long : R.short} meses.`} action={<Seg label="Medida" value={m} onChange={setM} options={[{ v: "sharpe", t: "Sharpe" }, { v: "ret", t: "Rentabilidad" }, { v: "vol", t: "Volatilidad" }, { v: "alpha", t: "Alfa" }, { v: "beta", t: "Beta de mercado" }]} />}>
        {!enough ? <p className="quiet">Requiere al menos {long ? R.long : R.short} meses.</p> : <LineChart x={d.held} series={[{ name: { sharpe: "Sharpe", ret: "Rentabilidad anualizada", vol: "Volatilidad anual", alpha: "Alfa anual", beta: "Beta de mercado, con los seis factores" }[m], color: TONE.portfolio, values: R[m] }]} format={fmt} zero height={250} label="Medida móvil" />}
      </Panel>
      <div className="cards-2">
        <Panel title="Mayores drawdowns"><div className="scroll"><table className="data tight"><thead><tr><th scope="col">Máximo previo</th><th scope="col">Mínimo</th><th scope="col">Recuperación</th><th scope="col" className="n">Drawdown</th><th scope="col" className="n">Meses</th></tr></thead><tbody>{d.falls.map((f) => <tr key={`${f.from}-${f.low}`}><td>{month(f.from)}</td><td>{month(f.low)}</td><td>{f.to ? month(f.to) : "Sin recuperar"}</td><td className="n">{pct(f.depth)}</td><td className="n">{f.months}</td></tr>)}</tbody></table></div></Panel>
        <Panel title="Resultados por década"><Decades d={d} /></Panel>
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
  const year = d.held.length >= 12, traded = d.turnover.slice(d.held[0] === d.simulated[0] ? 1 : 0).reduce((s, v) => s + v, 0) / 2, paid = d.contribution.cost * perYear(d);
  const facts: [string, string, string][] = [
    [year ? "Rotación anual" : "Rotación", pct(year ? d.rotation : traded, 0), d.rotationTv != null && year ? `Traditional Value, ${pct(d.rotationTv, 0)}` : "sin contar la primera compra"], ["Costes de transacción", pct(paid, 2), `del capital${inPeriod(d)}`],
    ["Alfa antes de costes", spct(d.statsGross.alpha), `t = ${num(d.statsGross.alphaT ?? NaN, 2)}`], ["Alfa después de costes", spct(d.stats.alpha), `t = ${num(d.stats.alphaT ?? NaN, 2)}`],
    ["Coste de equilibrio", d.breakEvenCost == null ? "–" : d.breakEvenCost > 0 ? pct(d.breakEvenCost / 1e4, 2) : "Ninguno", d.breakEvenCost != null && d.breakEvenCost <= 0 ? "El alfa ya es negativo sin costes" : `por dólar negociado, deja el alfa en cero; se aplica un ${pct(d.spec.cost / 1e4, 2)}`],
    ...(d.breakEvenBorrow != null ? [["Préstamo de acciones de equilibrio", d.breakEvenBorrow > 0 ? `${pct(d.breakEvenBorrow)} al año` : "Ninguno", d.breakEvenBorrow > 0 ? "sobre lo vendido en corto; no se incluye en la simulación" : "El alfa ya es negativo sin incluirlo"] as [string, string, string]] : []),
  ];
  return (
    <>
      <div className="facts">{facts.map(([t, v, n]) => <div key={t}><span>{t}</span><strong>{v}</strong><small>{n}</small></div>)}</div>
      <Panel title="Impacto acumulado de los costes" note={`El capital final es ${dollars(gross[end] - net[end])} menor que sin costes, incluido el rendimiento no obtenido sobre lo pagado.`} action={<Legend series={[{ name: "Antes de costes", color: "#8c86b3" }, { name: "Después de costes", color: TONE.portfolio }]} />}>
        <LineChart x={x} log height={260} format={dollars} label="Capital antes y después de costes" series={[{ name: "Antes de costes", color: "#8c86b3", values: gross, dash: "5 4" }, { name: "Después de costes", color: TONE.portfolio, values: net, width: 2.8 }]} />
      </Panel>
      <div className="cards-2">
        <Panel title="Origen de la rotación" note="Parte del importe negociado que corresponde a cada regla."><Rows bars={why} format={(v) => pct(v, 0)} max={1} /></Panel>
        {d.held.length < 24 ? <Panel title="Importe negociado cada mes" note="Compras y ventas, en % del capital."><Columns bars={d.held.map((m, i) => ({ label: month(m), value: d.turnover[i] }))} time={d.held} format={(v) => pct(v, 0)} height={220} label="Operado cada mes" /></Panel> : <Panel title="Evolución de la rotación" note="Rotación anual, media móvil de 12 meses."><LineChart x={d.held} zero height={220} format={(v) => pct(v, 0)} label="Rotación anual" series={[{ name: "Rotación anual", color: TONE.portfolio, values: trailing(d.turnover, 12).map((v) => (v == null ? null : v * 6)) }]} /></Panel>}
      </div>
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
        <div><span>Empresas efectivas <Tip text="Número de empresas con el mismo peso que darían la misma concentración. Cuanto menor es respecto al número real, más concentrada está la cartera." /></span><strong>{pick((l) => num(d.effective[l]!))}</strong><small>{two ? "Long / Short" : "Long"}</small></div>
        <div><span>Mayor peso alcanzado</span><strong>{pick((l) => pct(d.maxWeight[l]))}</strong><small>de una sola empresa</small></div>
        <div><span>Diez mayores contribuciones</span><strong>{spct(c.top10 * y)}</strong><small>{per.trim()}, de un total de {spct(c.net * y)}</small></div>
      </div>
      <Panel title="Exposición por sector" note="Peso medio de cada sector en la cartera."><SectorBars d={d} pm={pm} /></Panel>
      {T > 1 && <Panel title="Exposición por sector a lo largo del tiempo" note={side === "net" ? "Azul, más peso Long que Short; rosa, al revés." : "Más oscuro, más peso."} action={two ? <Seg label="Tipo de posición" value={side} onChange={setSide} options={[{ v: "net", t: "Neta" }, { v: "long", t: "Long" }, { v: "short", t: "Short" }]} /> : undefined}>
        <Heat rows={rows} cols={d.formed.map((m) => month(m))} format={(v) => (side === "net" ? spct(v) : pct(v))} top={top} label="Peso de cada sector cada mes" time={d.formed} />
      </Panel>}
      <div className="cards-2">
        <Panel title="Contribución por sector" note={`Contribución${per}, después de costes.`}>
          <Legend series={legs.map((l) => ({ name: LEG[l], color: TONE[l] }))} />
          <div className="why-two spaced">{bySector.map((s) => <div key={s.label}><span>{s.label}</span><div>{s.v.map((v, i) => <Mid key={i} v={v} top={reach} color={TONE[legs[i]]} />)}</div><small>{s.v.map((v, i) => <span key={i}>{spct(v, 2)}<br /></span>)}</small></div>)}</div>
        </Panel>
        <Panel title="Número de posiciones" action={two ? <Legend series={both.map((l) => ({ name: LEG[l], color: TONE[l] }))} /> : undefined}><LineChart x={d.formed} zero height={260} format={(v) => num(v)} label="Empresas en cartera" series={both.map((l) => ({ name: LEG[l], color: TONE[l], values: d.n[l]! }))} /></Panel>
      </div>
      <Panel title="Contribución por empresa" note={`Suma de las contribuciones mensuales, después de costes, de ${num(c.firms)} posiciones.`}><Contributions best={c.best} worst={c.worst} pm={pm} onFirm={onFirm} /></Panel>
      {both.some((l) => (d.missing[l] ?? 0) > 0.001) && <p className="quiet">De media, el {pick((l) => pct(d.missing[l], 1))} del peso no tiene rentabilidad publicada el mes siguiente; se le asigna la del mercado, como en el estudio.</p>}
      <p className="quiet">{NAMES}</p>
    </>
  );
}

const Contributions = ({ best, worst, pm, onFirm }: { best: Contributor[]; worst: Contributor[]; pm: PMeta; onFirm: (id: string) => void }) => (
  <div className="cards-2 inner-cards">
    <div><h3 className="sub">Mayores contribuciones positivas</h3>{best.length ? <Firms rows={best} pm={pm} onFirm={onFirm} /> : <p className="quiet">Ninguna.</p>}</div>
    <div><h3 className="sub">Mayores contribuciones negativas</h3>{worst.length ? <Firms rows={worst} pm={pm} onFirm={onFirm} /> : <p className="quiet">Ninguna.</p>}</div>
  </div>
);
function Firms({ rows, pm, onFirm }: { rows: Contributor[]; pm: PMeta; onFirm: (id: string) => void }): ReactNode {
  return <div className="scroll"><table className="data tight wide"><thead><tr><th scope="col">Empresa</th><th scope="col">Posición</th><th scope="col" className="n">Meses</th><th scope="col" className="n">Peso medio</th><th scope="col" className="n">Contribución</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id + r.side} onClick={() => onFirm(r.id)}><td><button type="button" className="text">{r.name}</button><small>{tag(r)}{SECTOR_ES[pm.sectors[r.sector]] ?? pm.sectors[r.sector]}</small></td><td><Side leg={r.side} /></td><td className="n">{r.months}</td><td className="n">{pct(r.w, 2)}</td><td className={`n ${r.contribution >= 0 ? "up" : "down"}`}>{spct(r.contribution, 2)}</td></tr>)}</tbody></table></div>;
}
/** Ticker, and what the reader should know about the identity of the firm. */
export const tag = (r: FirmId) => <>{r.ticker && `${r.ticker} · `}{r.retired && <span title={`Su código se retiró en ${month(r.retired, true)}: es su último ticker`}>retirada · </span>}{r.twin && <span className="twice" title={`La fuente tiene esta empresa dos veces, con otro código (${r.twin}). El estudio las trata como dos.`}>duplicada · </span>}</>;
export const Side = ({ leg }: { leg: Leg }) => <span className={`leg ${leg}`}>{LEG[leg]}</span>;
