// Inside a simulated portfolio: what it held each month, what it bought and sold and why, and each firm's story.
import { useMemo, useState, type ReactNode } from "react";
import { CATEGORY, MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { api, useLoad } from "../lib/api.ts";
import { month, mult, num, pct, spct, usd } from "../lib/format.ts";
import { AGREEMENT, ALL, CONSENSUS, GAP, LEG, MODEL, NAMES, REASONS, TIMING, agreement, reason, type Explained, type FirmDetail, type FirmRow, type Holding2, type Holdings, type Investment, type InvestmentRow, type Leg, type Life, type Multiple, type PMeta, type Paged, type Position, type Positions, type Result, type Spec, type Trade } from "../lib/portfolios.ts";
import { Columns, Flow, Lanes, Legend, LineChart, Rows, type Series } from "../ui/charts.tsx";
import { TONE } from "../ui/finance.ts";
import { Dialog, Loading, Panel, Problem, Seg, Tip, download, go } from "../ui/parts.tsx";
import { Mid, Sectors, Side, inPeriod, perYear, tag } from "./SimulatorResults.tsx";

/** What the reader is looking at; it travels in the address so that coming back returns to the same place. */
export interface Look { month?: number; firm?: string; ops?: "trades" | "lives"; book?: "tramo" | "mes" | "sectores" | "razones" }
interface Props { d: Result; pm: PMeta; capital: number; look: Look; setLook: (p: Partial<Look>) => void }
interface Query { text: string; sector: string; side: string; status: string; sort: string; asc: boolean; page: number }

const dollars = (v: number | null) => (v == null ? "–" : `${v > 0 ? "+" : ""}${num(v)} $`);
const valuar = (id: string, m: number) => go(`/app/valorar?empresa=${encodeURIComponent(id)}&mes=${m}`);
const useQuery = (sort: string, status = "todas") => {
  const [q, set] = useState<Query>({ text: "", sector: "", side: "", status, sort, asc: false, page: 0 });
  return [q, (p: Partial<Query>) => set((o) => ({ ...o, page: 0, ...p }))] as const;
};
type Ask = [Query, (p: Partial<Query>) => void];

/** A column title that sorts; pressing it again turns the order. */
function Th({ k, q, set, children, n = true, help }: { k?: string; q: Query; set: Ask[1]; children: ReactNode; n?: boolean; help?: string }) {
  const on = k && q.sort === k;
  return <th scope="col" className={n ? "n" : undefined} aria-sort={on ? (q.asc ? "ascending" : "descending") : undefined}>{k ? <button type="button" onClick={() => set({ sort: k, asc: on ? !q.asc : k === "name" })}>{children}{on ? (q.asc ? " ↑" : " ↓") : ""}</button> : children}{help && <Tip text={help} />}</th>;
}
function Narrow({ q, set, pm, two, children }: { q: Query; set: Ask[1]; pm: PMeta; two: boolean; children?: ReactNode }) {
  return (
    <div className="narrow">
      {children}
      {two && <Seg label="Lado" value={q.side} onChange={(side) => set({ side })} options={[{ v: "", t: "Los dos lados" }, { v: "long", t: "Largas" }, { v: "short", t: "Cortas" }]} />}
      <select aria-label="Sector" value={q.sector} onChange={(e) => set({ sector: e.target.value })}><option value="">Todos los sectores</option>{pm.sectors.map((s, i) => <option key={s} value={i}>{SECTOR_ES[s] ?? s}</option>)}</select>
      <input aria-label="Buscar empresa" placeholder="Empresa o ticker" value={q.text} onChange={(e) => set({ text: e.target.value })} />
    </div>
  );
}
const Pager = ({ r, set }: { r: Paged<unknown>; set: Ask[1] }) => (r.total <= 25 ? null : <div className="pager"><button type="button" className="ghost" disabled={r.page === 0} onClick={() => set({ page: r.page - 1 })}>Anterior</button><span>{num(r.page * 25 + 1)} a {num(Math.min(r.total, (r.page + 1) * 25))} de {num(r.total)}</span><button type="button" className="ghost" disabled={(r.page + 1) * 25 >= r.total} onClick={() => set({ page: r.page + 1 })}>Siguiente</button></div>);
const Name = ({ r, pm }: { r: FirmRow; pm: PMeta }) => <td><button type="button" className="text">{r.name}</button><small>{tag(r)}{SECTOR_ES[pm.sectors[r.sector]] ?? pm.sectors[r.sector]}</small></td>;
const ask = (q: Query) => ({ text: q.text, sector: q.sector === "" ? null : +q.sector, side: q.side, status: q.status, sort: q.sort, asc: q.asc, page: q.page });

/** Every answer covers the period on screen. */
const cut = (d: Result) => ({ a: d.formed[0], b: d.formed[d.formed.length - 1] });
const total = (d: Result, k: "in" | "out") => d.formed.map((_, i) => (d.flows.long?.[k][i] ?? 0) + (d.flows.short?.[k][i] ?? 0));

/** Entries and exits of every month: the way into any of them. */
function Activity({ d, mark, onPick, title, note }: { d: Result; mark?: number; onPick: (m: number) => void; title: string; note?: string }) {
  return <div className="activity"><div className="inline spread"><h3 className="sub">{title}</h3><Legend series={[{ name: "Entran", color: "var(--violet)" }, { name: "Salen", color: "#d64fb6" }]} /></div><Flow months={d.formed} up={total(d, "in")} down={total(d, "out")} mark={mark} onPick={(i) => onPick(d.formed[i])} names={["Entran", "Salen"]} />{note && <p className="quiet">{note}</p>}</div>;
}

// ---- the book: the period, one month, sectors and reasons ------------------------------------------
const BOOKS = [["tramo", "En el periodo"], ["mes", "Mes a mes"], ["sectores", "Sectores y concentración"], ["razones", "Por qué las elige"]] as const;
export function Book(p: Props) {
  const { d, pm, look, setLook } = p, view = look.book ?? "tramo";
  return (
    <>
      <nav className="subtabs" aria-label="Composición de la cartera">{BOOKS.map(([k, t]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setLook({ book: k })}>{t}</button>)}</nav>
      {view === "tramo" && <Stretch {...p} />}
      {view === "mes" && <OneMonth {...p} m={look.month ?? d.formed[d.formed.length - 1]} />}
      {view === "sectores" && <Sectors d={d} pm={pm} onFirm={(firm) => setLook({ firm })} />}
      {view === "razones" && <Explanation d={d} pm={pm} />}
    </>
  );
}

function MonthPick({ formed, m, onChange }: { formed: number[]; m: number; onChange: (m: number) => void }) {
  const i = formed.indexOf(m), years = [...new Set(formed.map((x) => Math.floor(x / 100)))], y = Math.floor(m / 100);
  const near = (yy: number, mm: number) => { const t = yy * 100 + mm; return formed.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); };
  return (
    <div className="when">
      <button type="button" className="ghost" aria-label="Mes anterior" disabled={i <= 0} onClick={() => onChange(formed[i - 1])}>‹</button>
      <select aria-label="Mes" value={m % 100} onChange={(e) => onChange(near(y, +e.target.value))}>{formed.filter((x) => Math.floor(x / 100) === y).map((x) => <option key={x} value={x % 100}>{month(x, true).split(" ")[0]}</option>)}</select>
      <select aria-label="Año" value={y} onChange={(e) => onChange(near(+e.target.value, m % 100))}>{years.map((x) => <option key={x}>{x}</option>)}</select>
      <button type="button" className="ghost" aria-label="Mes siguiente" disabled={i >= formed.length - 1} onClick={() => onChange(formed[i + 1])}>›</button>
    </div>
  );
}

function OneMonth({ d, pm, capital, m, setLook }: Props & { m: number }) {
  const [q, set] = useQuery("w");
  const which = d.spec.signal.multiples, [pick, setPick] = useState<Multiple>(which[0]);
  const shown = which.includes(pick) ? pick : which[0], j = ALL.indexOf(shown), two = d.spec.legs === "ls";
  const body = { spec: d.spec, month: m, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Positions>("/portfolios/positions", { body, signal }), 160);
  const voted = d.spec.signal.models.length > 1;
  const x = r.data, money = x ? x.capital * capital : capital, legs = (["long", "short"] as Leg[]).filter((l) => x?.totals[l]);
  const both = (f: (l: Leg) => string) => legs.map(f).join(" / ");
  const w = (l: Leg) => x?.totals[l]?.weight ?? 0, gross = w("long") + w("short"), net = w("long") - w("short");
  const parts: [string, number][] = x ? [["Letra del Tesoro", x.rf], ...legs.map((l): [string, number] => [l === "long" ? "Posiciones largas, sobre la letra" : "Posiciones cortas, sobre la letra", x.totals[l]!.contribution]), ["Costes", -legs.reduce((s, l) => s + x.totals[l]!.cost, 0)], ["Rentabilidad del mes", x.net + x.rf]] : [];
  const csv = () => x && download(`cartera-${m}.csv`, [["Empresa (nombre actual)", "Ticker actual o último", "Sector actual", "Lado", "Peso", "Peso anterior", "Operado", `${MULTIPLES[j].name} observado`, `${MULTIPLES[j].name} estimado`, "Diferencia de valoración", "Rentabilidad", "Contribución antes de costes", "Costes", "Meses", "Consenso", "Acuerdo entre modelos", "Percentil de desacuerdo", "Motivo", "Código LSEG"], ...x.rows.map((p) => [p.name, p.ticker, SECTOR_ES[pm.sectors[p.sector]] ?? "", LEG[p.side], p.w, p.before, p.change, p.observed[j], p.estimated[j], p.gap[j], p.ret, p.contribution, p.cost, p.months, p.models ? `${p.votes} de ${p.models[2]}` : "", agreement(p.doubt) ?? "", p.doubt, why(p), p.id])]);
  return (
    <Panel title={`La cartera formada al cierre de ${month(m, true)}`} note={x ? `Con los precios de ese día y cuentas con tres meses de desfase, en su versión corregida. La rentabilidad es la de ${month(x.held, true)}, el mes siguiente.` : undefined} action={<button type="button" className="ghost" disabled={!x} title="Las 25 posiciones de esta página" onClick={csv}>Exportar la página</button>}>
      {d.formed.length > 1 && <><MonthPick formed={d.formed} m={m} onChange={(v) => { setLook({ month: v }); set({}); }} /><Activity d={d} mark={d.formed.indexOf(m)} onPick={(v) => { setLook({ month: v }); set({}); }} title="Pulsa un mes para abrir su cartera" /></>}
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading text="Abriendo la cartera de ese mes" />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <div className="facts flat">
            <div><span>Capital ese día</span><strong>{num(money)} $</strong><small>rindió un {spct(x.net + x.rf, 2)} el mes siguiente</small></div>
            <div><span>Empresas</span><strong>{both((l) => num(x.totals[l]!.n))}</strong><small>{both((l) => `${num(x.totals[l]!.weight * money)} $`)} {two ? "largos / cortos" : "largos"}</small></div>
            <div><span>Exposición bruta y neta</span><strong>{pct(gross, 0)} / {pct(net, 0)}</strong><small>{two ? `${both((l) => pct(x.totals[l]!.weight, 0))}, larga / corta` : "del capital"}</small></div>
            <div><span>Entran y salen</span><strong>{num(legs.reduce((s, l) => s + x.totals[l]!.new, 0))} y {num(legs.reduce((s, l) => s + x.totals[l]!.out, 0))}</strong><small>se opera un {pct(legs.reduce((s, l) => s + x.totals[l]!.bought + x.totals[l]!.sold, 0), 0)} del capital</small></div>
                        <div><span>Las 10 mayores pesan</span><strong>{both((l) => pct(x.totals[l]!.top10, 0))}</strong><small>del capital</small></div>
          </div>
          <div className="sum" aria-label="De dónde sale la rentabilidad del mes">{parts.map(([t, v], i) => <span key={t}>{i > 0 && <i>{i === parts.length - 1 ? "=" : v < 0 ? "−" : "+"}</i>}<span><b className={i === parts.length - 1 ? "" : v >= 0 ? "up" : "down"}>{i > 0 && i < parts.length - 1 ? pct(Math.abs(v), 2) : spct(v, 2)}</b><small>{t}</small></span></span>)}</div>
          <Narrow q={q} set={set} pm={pm} two={two}><Seg label="Situación" value={q.status} onChange={(status) => set({ status })} options={[{ v: "todas", t: "En cartera" }, { v: "nuevas", t: "Entran" }, { v: "mantenidas", t: "Ya estaban" }, { v: "salidas", t: "Salen" }]} /></Narrow>
          {which.length > 1 && <div className="inline multiple"><span className="quiet">Múltiplo que se enseña</span><Seg label="Múltiplo" value={shown} onChange={setPick} options={which.map((k) => ({ v: k, t: MULTIPLES[ALL.indexOf(k)].name }))} /></div>}
          <div className="scroll"><table className="data tight wide book">
            <thead><tr><Th k="name" n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th k="w" q={q} set={set}>Peso</Th><Th k="change" q={q} set={set} help="Lo que se compró (+) o vendió (−) ese día, sobre el capital.">Operado</Th><Th q={q} set={set} help="El múltiplo al que cotizaba ese día y el que estima la señal de la cartera.">{MULTIPLES[j].name} y estimado</Th><Th k={`gap${j}`} q={q} set={set} help={GAP}>Diferencia de valoración</Th>{voted && <Th k="votes" q={q} set={set} help={`${CONSENSUS} Debajo, el acuerdo entre sus estimaciones: la explicación completa está al pie.`}>Consenso</Th>}<Th k="ret" q={q} set={set}>Mes siguiente</Th><Th k="contribution" q={q} set={set} help="Peso por la rentabilidad de la acción por encima de la letra del Tesoro: lo que sumó o restó a la cartera, antes de costes. En una posición corta, cambia de signo.">Contribución</Th><Th k="months" q={q} set={set}>Meses</Th><Th n={false} q={q} set={set}>Motivo</Th></tr></thead>
            <tbody>{x.rows.map((p) => <Row key={p.id + p.side} p={p} j={j} pm={pm} money={money} voted={voted} onOpen={() => setLook({ firm: p.id, month: m })} />)}</tbody>
          </table></div>
          {!x.rows.length && <p className="empty">Ninguna posición cumple los filtros.</p>}
          <Pager r={x} set={set} />
          <p className="quiet">Pulsa una empresa para ver su historia en la cartera y abrir su valoración completa. «Antes» es lo que rindió la acción desde que entró.</p>
          <Reading voted={voted} />
        </div>
      )}
    </Panel>
  );
}

/** The reason of the trade or, if there was none, the one that keeps it. */
const why = (p: Position) => (p.kind === "entrada" || p.kind === "salida" || !p.stay ? reason(p.reason, p.side, p.kind) : reason(p.stay, p.side, p.kind));
const Trust = ({ doubt }: { doubt: number | null }) => { const c = agreement(doubt); return c && <small className={`trust ${c}`} title={`Percentil de desacuerdo: ${pct(doubt, 0)}`}>acuerdo {c}</small>; };
/** The exact meaning of the columns that are easiest to read as something else. */
const Reading = ({ voted }: { voted: boolean }) => (
  <details className="inner reading"><summary>Qué significan la diferencia de valoración{voted ? ", el consenso y el acuerdo" : ""}, y los nombres</summary>
    <p><b>Diferencia de valoración.</b> {GAP}</p>{voted && <><p><b>Consenso.</b> {CONSENSUS}</p><p><b>Acuerdo entre modelos.</b> {AGREEMENT} En el estudio, las empresas con más desacuerdo se valoran peor, pero su diferencia se cierra al mismo ritmo.</p></>}
    <p><b>Nombres.</b> {NAMES}</p><p><b>Información disponible.</b> {TIMING}</p>
  </details>
);

function Row({ p, j, pm, money, voted, onOpen }: { p: Position; j: number; pm: PMeta; money: number; voted: boolean; onOpen: () => void }) {
  const g = p.gap[j];
  return (
    <tr onClick={onOpen}>
      <Name r={p} pm={pm} /><td><Side leg={p.side} /></td>
      <td className="n"><b>{pct(p.w, 2)}</b><small>{num(p.w * money)} $</small></td>
      <td className="n">{Math.abs(p.change) < 5e-7 ? "–" : spct(p.change, 2)}</td>
      <td className="n">{mult(p.observed[j])}<small>estima {mult(p.estimated[j])}</small></td>
      <td className={`n ${g == null ? "" : g >= 0 ? "up" : "down"}`}>{spct(g, 0)}{g != null && <small>{g >= 0 ? "barata" : "cara"} para el modelo</small>}</td>
      {voted && <td className="n">{p.models ? <><b>{p.votes} de {p.models[2]}</b><Trust doubt={p.doubt} /></> : "–"}</td>}
      <td className="n">{p.noReturn && p.w > 0 ? <span title="Sin rentabilidad publicada ese mes: el motor le da la del mercado">{spct(p.ret)}*</span> : spct(p.ret)}{p.since != null && <small title="Lo que ha rendido la acción desde que entró en la cartera hasta este mes">antes, {spct(p.since, 0)}</small>}</td>
      <td className={`n ${(p.contribution ?? 0) >= 0 ? "up" : "down"}`}>{spct(p.contribution, 2)}<small>{p.contribution == null ? "" : dollars(p.contribution * money)}</small></td>
      <td className="n">{p.months || "–"}</td><td className="why">{why(p)}{p.stay && p.reason && p.kind !== "entrada" && <small>{p.kind === "aumento" ? "Se compra más" : "Se reduce"}: {REASONS[p.reason]?.toLowerCase()}</small>}</td>
    </tr>
  );
}

const STATUS = [{ v: "todas", t: "Todas" }, { v: "inicio", t: "Al empezar" }, { v: "final", t: "Al terminar" }, { v: "siguen", t: "Siguen" }, { v: "entraron", t: "Entraron" }, { v: "salieron", t: "Salieron" }, { v: "pasaron", t: "De paso" }];
const SITUATION: Record<Holding2["situation"], string> = { siguen: "Sigue", entraron: "Entró", salieron: "Salió", pasaron: "Entró y salió" };

function Stretch({ d, pm, capital, look, setLook }: Props) {
  const [q, set] = useQuery("contribution");
  const [lanes, setLanes] = useState(true);
  const which = d.spec.signal.multiples, [pick, setPick] = useState<Multiple>(which[0]), shown = which.includes(pick) ? pick : which[0], j = ALL.indexOf(shown), two = d.spec.legs === "ls";
  const body = { spec: d.spec, ...cut(d), ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Holdings>("/portfolios/holdings", { body, signal }), 200);
  const x = r.data, legs = (["long", "short"] as Leg[]).filter((l) => x?.ends[l]), both = (f: (l: Leg) => string) => legs.map(f).join(" / ");
  const T = d.formed.length, add = (f: (l: Leg) => number) => legs.reduce((s, l) => s + f(l), 0), money = (k: 0 | 1 | 2) => (x ? x.capital[k] * capital : 0);
  const csv = () => x && download(`empresas-${x.a}-${x.b}.csv`, [["Empresa (nombre actual)", "Ticker actual o último", "Sector actual", "Lado", "Situación", "Meses", "Peso al empezar", "Peso al terminar", "Peso medio", "Primera", "Última", `${MULTIPLES[j].name} al entrar`, "Estimado al entrar", `${MULTIPLES[j].name} al final`, "Estimado al final", "La acción", "Contribución después de costes", "Costes", "Código LSEG"], ...x.rows.map((h) => [h.name, h.ticker, SECTOR_ES[pm.sectors[h.sector]] ?? "", LEG[h.side], SITUATION[h.situation], h.months, h.start, h.end, h.w, String(h.first), String(h.last), h.in.observed[j], h.in.estimated[j], h.out.observed[j], h.out.estimated[j], h.stock, h.contribution, h.cost, h.id])]);
  const see = (m: number) => setLook({ book: "mes", month: m });
  return (
    <>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading text="Reuniendo las empresas" />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <Panel title={T === 1 ? `La cartera de ${month(d.held[0], true)}` : "De la primera cartera a la última"} note={T === 1 ? `Se formó al cierre de ${month(x.a, true)} y no cambió durante el mes.` : `Cada cartera se forma al cierre de un mes, y se mantiene el siguiente: la del cierre de ${month(d.formed[0], true)} da la rentabilidad de ${month(d.held[0], true)}.`}>
            <div className="journey">
              <button type="button" onClick={() => see(x.a)}><small>{T === 1 ? "Cartera" : "Al empezar"} · {month(x.a)}</small><strong>{both((l) => num(x.ends[l]!.start))}</strong><span>{two ? "largas / cortas" : "empresas"}</span><span>{num(money(0))} $ de capital</span><em>Ver esta cartera</em></button>
              {T > 1 && <div className="steps"><span className="up"><b>+{num(add((l) => x.ends[l]!.end - x.ends[l]!.both))}</b> entraron y siguen</span><span><b>{num(add((l) => x.ends[l]!.both))}</b> están al empezar y al terminar</span><span className="down"><b>−{num(add((l) => x.ends[l]!.start - x.ends[l]!.both))}</b> salieron</span><span><b>{num(x.counts.pasaron)}</b> entraron y salieron</span></div>}
              {T > 1 && <button type="button" onClick={() => see(x.b)}><small>Al terminar · {month(x.b)}</small><strong>{both((l) => num(x.ends[l]!.end))}</strong><span>{two ? "largas / cortas" : "empresas"}</span><span>{num(money(1))} $ de capital</span><em>Ver esta cartera</em></button>}
            </div>
            <p className="quiet">Al acabar {month(d.held[T - 1], true)} había {num(money(2))} $.{` Exposición de la última cartera: ${legs.map((l) => `${pct(x.ends[l]!.exposureEnd, 0)} ${l === "long" ? "larga" : "corta"}`).join(", ")}${two ? `, ${pct(x.ends.long!.exposureEnd + x.ends.short!.exposureEnd, 0)} bruta y ${pct(x.ends.long!.exposureEnd - x.ends.short!.exposureEnd, 0)} neta` : ""}.`}</p>
            {T > 1 && <Activity d={d} mark={look.month ? d.formed.indexOf(look.month) : undefined} onPick={see} title="Empresas que entran y salen cada mes. Pulsa uno para ver su cartera" />}
          </Panel>
          <Panel title={`${num(x.counts.siguen + x.counts.entraron + x.counts.salieron + x.counts.pasaron)} posiciones ${T === 1 ? "este mes" : "en estos meses"}`} note="Pulsa una empresa para ver su historia, su valoración y su explicación." action={<div className="inline"><Seg label="Vista" value={lanes ? 1 : 0} onChange={(v) => setLanes(v === 1)} options={[{ v: 1, t: "Línea de tiempo" }, { v: 0, t: "Tabla" }]} /><button type="button" className="ghost" title="Las 25 de esta página" onClick={csv}>Exportar la página</button></div>}>
            <Narrow q={q} set={set} pm={pm} two={two}>{T > 1 && <Seg label="Situación" value={q.status} onChange={(status) => set({ status })} options={STATUS} />}</Narrow>
            <div className="inline multiple"><label className="quiet" htmlFor="by">Ordenar por</label><select id="by" value={q.sort} onChange={(e) => set({ sort: e.target.value, asc: e.target.value === "name" })}><option value="contribution">Contribución</option><option value="months">Meses en cartera</option><option value="end">Peso al terminar</option><option value="start">Peso al empezar</option><option value="stock">Rentabilidad de la acción</option><option value="first">Fecha de entrada</option><option value="name">Nombre</option></select><button type="button" className="ghost" aria-label="Invertir el orden" onClick={() => set({ asc: !q.asc })}>{q.asc ? "↑" : "↓"}</button>
              {!lanes && which.length > 1 && <Seg label="Múltiplo" value={shown} onChange={setPick} options={which.map((k) => ({ v: k, t: MULTIPLES[ALL.indexOf(k)].name }))} />}{lanes && two && <Legend series={[{ name: LEG.long, color: TONE.long }, { name: LEG.short, color: TONE.short }]} />}</div>
            {lanes ? <Lanes months={d.formed} onPick={(k) => { const h = x.rows.find((v) => v.id + v.side === k)!; setLook({ firm: h.id, month: h.last }); }} rows={x.rows.map((h) => ({ key: h.id + h.side, name: h.name, note: `${h.ticker ? `${h.ticker} · ` : ""}${h.twin ? "duplicada · " : ""}${SITUATION[h.situation]} · ${h.months} ${h.months === 1 ? "mes" : "meses"}`, color: TONE[h.side], runs: h.runs, value: spct(h.contribution, 2), tone: h.contribution >= 0 ? "up" : "down", title: `${h.name}: ${reason(h.reason, h.side, h.kind)}`, open: [h.before, h.end > 0] }))} /> : (
              <div className="scroll"><table className="data tight wide book">
                <thead><tr><Th k="name" n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th k="start" q={q} set={set}>Peso al empezar</Th><Th k="end" q={q} set={set}>Peso al terminar</Th><Th k="months" q={q} set={set}>Meses</Th><Th q={q} set={set} help="Lo que se pagaba, lo que estimaba la señal y la diferencia de valoración entre los dos, el primer mes en cartera dentro del periodo.">{MULTIPLES[j].name} al entrar</Th><Th q={q} set={set} help="Lo mismo, el último mes en cartera dentro del periodo.">{MULTIPLES[j].name} al final</Th><Th k="stock" q={q} set={set} help="Lo que rindió la acción, solo los meses en cartera.">La acción</Th><Th k="contribution" q={q} set={set} help="Suma de lo que aportó cada mes, sobre el capital de ese mes y después de costes.">Contribución</Th><Th n={false} q={q} set={set}>Situación</Th></tr></thead>
                <tbody>{x.rows.map((h) => <tr key={h.id + h.side} onClick={() => setLook({ firm: h.id, month: h.last })}><Name r={h} pm={pm} /><td><Side leg={h.side} /></td><td className="n">{h.start ? pct(h.start, 2) : "–"}{h.start > 0 && <small>{num(h.start * money(0))} $</small>}</td><td className="n">{h.end ? pct(h.end, 2) : "–"}{h.end > 0 && <small>{num(h.end * money(1))} $</small>}</td><td className="n">{h.months}<small>{month(h.first)}</small></td>{[h.in, h.out].map((v, k) => <td key={k} className="n">{mult(v.observed[j])} → {mult(v.estimated[j])}<small className={(v.gap[j] ?? 0) >= 0 ? "up" : "down"}>{spct(v.gap[j], 0)}</small></td>)}<td className="n">{spct(h.stock, 0)}</td><td className={`n ${h.contribution >= 0 ? "up" : "down"}`}><b>{spct(h.contribution, 2)}</b></td><td className="why">{SITUATION[h.situation]}<small>{reason(h.reason, h.side, h.kind)}</small></td></tr>)}</tbody>
              </table></div>
            )}
            {!x.rows.length && <p className="empty">Ninguna empresa cumple los filtros.</p>}
            <Pager r={x} set={set} />
            <p className="quiet">{lanes ? "La contribución es lo que sumó o restó cada empresa a la cartera, después de costes. Un extremo recto indica que la empresa ya estaba o sigue fuera del periodo." : "El peso en dólares se calcula sobre el capital de cada fecha."} Todas las contribuciones suman {spct(x.net + x.leaving, 2)}{x.leaving > 5e-6 ? `; con el ${pct(x.leaving, 2)} que costó vender el primer mes lo que ya no se quería, dan el ${spct(x.net, 2)} de la cartera sobre las letras` : ", lo mismo que la cartera sobre las letras"}, sin componer.</p>
            <p className="quiet">{NAMES}</p>
          </Panel>
        </div>
      )}
    </>
  );
}

// ---- trades and investments -----------------------------------------------------------------------
export function Trades(p: Props) {
  const { d } = p, T = d.formed.length;
  return (
    <>
      {T > 1 && <Panel title="Cuánto se mueve la cartera" note={`${num(total(d, "in").reduce((s, v) => s + v, 0))} entradas y ${num(total(d, "out").reduce((s, v) => s + v, 0))} salidas en estos meses.`}><Activity d={d} onPick={(m) => p.setLook({ month: m, ops: "trades" })} mark={p.look.month ? d.formed.indexOf(p.look.month) : undefined} title={p.look.month ? `Operaciones de ${month(p.look.month, true)}` : "Pulsa un mes para ver solo sus operaciones"} />{p.look.month && <button type="button" className="text" onClick={() => p.setLook({ month: undefined })}>Ver las de todo el periodo</button>}</Panel>}
      <div className="inline sub-head"><Seg label="Qué ver" value={p.look.ops ?? "trades"} onChange={(ops) => p.setLook({ ops })} options={[{ v: "trades", t: "Compras y ventas" }, { v: "lives", t: "Inversiones completas" }]} /></div>
      {p.look.ops === "lives" ? <Lives {...p} /> : <Ledger {...p} />}
    </>
  );
}

function Ledger({ d, pm, capital, look, setLook }: Props) {
  const [q, set] = useQuery("formed", "entradas y salidas");
  const [why, setWhy] = useState("");
  const body = { spec: d.spec, ...(look.month ? { a: look.month, b: look.month } : cut(d)), kind: q.status, reason: why, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Paged<Trade> & { reasons: Record<string, number> }>("/portfolios/trades", { body, signal }), 250);
  const x = r.data;
  return (
    <Panel title="Libro de operaciones" note="Cada movimiento con la regla que lo provocó. En una posición corta, «entra» es vender una acción prestada y «sale», recomprarla para devolverla.">
      <Narrow q={q} set={set} pm={pm} two={d.spec.legs === "ls"}>
        <select aria-label="Tipo de operación" value={q.status} onChange={(e) => { setWhy(""); set({ status: e.target.value }); }}><option value="entradas y salidas">Entradas y salidas</option><option value="entradas">Solo entradas</option><option value="salidas">Solo salidas</option><option value="cambios">Cambios de peso</option><option value="todo">Todo</option></select>
      </Narrow>
      {x && Object.keys(x.reasons).length > 1 && <div className="chips tight reasons">{Object.entries(x.reasons).filter(([k]) => k).sort((a, b) => b[1] - a[1]).map(([k, n]) => <button key={k} type="button" className="chip" aria-pressed={why === k} onClick={() => { setWhy(why === k ? "" : k); set({}); }}>{REASONS[k] ?? k} <small>{num(n)}</small></button>)}</div>}
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <div className="scroll"><table className="data tight wide">
            <thead><tr><Th k="formed" n={false} q={q} set={set}>Mes</Th><Th n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th n={false} q={q} set={set}>Operación</Th><Th q={q} set={set}>Peso antes</Th><Th k="w" q={q} set={set}>Peso después</Th><Th k="change" q={q} set={set}>Importe</Th><Th q={q} set={set} help={`Un ${pct(d.spec.cost / 1e4, 2)} del importe negociado.`}>Coste</Th><Th n={false} q={q} set={set}>Motivo</Th></tr></thead>
            <tbody>{x.rows.map((t, i) => <tr key={i} onClick={() => setLook({ firm: t.id, month: t.formed })}><td className="slim">{month(t.formed)}</td><Name r={t} pm={pm} /><td><Side leg={t.side} /></td><td>{{ entrada: "Entra", salida: "Sale", aumento: "Aumenta", reducción: "Reduce", "sin cambios": "–" }[t.kind]}</td><td className="n">{pct(t.before, 2)}</td><td className="n">{pct(t.w, 2)}</td><td className="n">{num(Math.abs(t.change) * t.capital * capital)} $</td><td className="n">{num(t.cost * t.capital * capital, 2)} $</td><td className="why">{reason(t.reason, t.side, t.kind)}</td></tr>)}</tbody>
          </table></div>
          {!x.rows.length && <p className="empty">Ninguna operación cumple los filtros.</p>}
          <Pager r={x} set={set} />
          <p className="quiet">{NAMES}</p>
        </div>
      )}
    </Panel>
  );
}

const BINS = ["1", "2-3", "4-6", "7-12", "13-24", "25-36", "37+"];
function Lives({ d, pm, setLook }: Props) {
  const [q, set] = useQuery("contribution");
  const [side, setSide] = useState<Leg>("long");
  const body = { spec: d.spec, ...cut(d), ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Paged<InvestmentRow> & { life: Partial<Record<Leg, Life>>; reasons: Record<string, number> }>("/portfolios/investments", { body, signal }), 250);
  const x = r.data, two = d.spec.legs === "ls", l = x?.life[two ? side : "long"], y = perYear(d);
  const closed = x ? Object.values(x.reasons).reduce((s, v) => s + v, 0) : 0;
  return (
    <>
      {l && l.n > 0 && (
        <div className={`cards-2 ${r.loading ? "stale" : ""}`}>
          <Panel title="Cuánto duran" note={`La mitad de las ${num(l.n)} inversiones cerradas dura ${num(l.median!)} ${l.median === 1 ? "mes" : "meses"} o menos. El ${pct(l.won, 0)} sumó a la cartera, después de costes y por encima de la letra.`} action={two ? <Seg label="Lado" value={side} onChange={setSide} options={[{ v: "long", t: "Largas" }, { v: "short", t: "Cortas" }]} /> : undefined}>
            <Columns bars={BINS.map((b, i) => ({ label: b, value: l.hist[i], note: `aportan ${spct(l.gain[i] * y, 2)}${inPeriod(d)}` }))} format={(v) => num(v)} height={200} color={TONE[two ? side : "long"]} label="Inversiones por duración en meses" />
            <h3 className="sub">Lo que aportan{inPeriod(d)}, según los meses que duran</h3>
            <Columns bars={BINS.map((b, i) => ({ label: b, value: l.gain[i] * y, color: l.gain[i] >= 0 ? "var(--blue)" : "var(--pink)" }))} format={(v) => spct(v)} height={170} label="Contribución por duración" />
          </Panel>
          <Panel title="Por qué se cierran" note={`Parte de las inversiones cerradas${two ? ", largas y cortas" : ""}.`}><Rows bars={Object.entries(x!.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: REASONS[k] ?? k, value: n / closed, note: num(n) }))} format={(v) => pct(v, 0)} max={1} /></Panel>
        </div>
      )}
      <Panel title="Cada inversión, de la compra a la venta" note="Todas las que estuvieron abiertas en estos meses. Los meses, la rentabilidad y la contribución son de la inversión entera, aunque empiece o acabe fuera del periodo: por eso solo suman el resultado de la cartera si el periodo es el completo. Nombres, tickers y sectores actuales.">
          <Narrow q={q} set={set} pm={pm} two={two}><Seg label="Situación" value={q.status} onChange={(status) => set({ status })} options={[{ v: "todas", t: "Todas" }, { v: "cerradas", t: "Cerradas" }, { v: "abiertas", t: "Abiertas al final" }]} /></Narrow>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!x && r.loading && <Loading />}
        {x && (
          <div className={r.loading ? "stale" : ""}>
            <div className="scroll"><table className="data tight wide">
              <thead><tr><Th k="name" n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th n={false} k="start" q={q} set={set}>Entra</Th><Th n={false} k="end" q={q} set={set}>Sale</Th><Th k="months" q={q} set={set}>Meses</Th><Th k="w" q={q} set={set}>Peso medio</Th><Th k="stock" q={q} set={set}>La acción</Th><Th k="contribution" q={q} set={set}>Contribución</Th><Th n={false} q={q} set={set}>Motivo de la salida</Th></tr></thead>
              <tbody>{x.rows.map((v) => <tr key={`${v.id}${v.side}${v.start}`} onClick={() => setLook({ firm: v.id, month: v.start })}><Name r={v} pm={pm} /><td><Side leg={v.side} /></td><td className="slim">{month(v.start)}</td><td className="slim">{v.end ? month(v.end) : "Sigue"}</td><td className="n">{v.months}</td><td className="n">{pct(v.w, 2)}</td><td className="n">{spct(v.stock, 0)}</td><td className={`n ${v.contribution >= 0 ? "up" : "down"}`}><b>{spct(v.contribution, 2)}</b></td><td className="why">{v.end ? reason(v.exit, v.side, "salida") : "Abierta al final del periodo"}</td></tr>)}</tbody>
            </table></div>
            {!x.rows.length && <p className="empty">Ninguna inversión cumple los filtros.</p>}
            <Pager r={x} set={set} />
          </div>
        )}
      </Panel>
    </>
  );
}

// ---- one firm -------------------------------------------------------------------------------------
export function FirmDialog({ d, pm, capital, id, month: m, onClose }: { d: Result; pm: PMeta; capital: number; id: string; month: number; onClose: () => void }) {
  const [at, setAt] = useState(m);
  const body = { spec: d.spec, id, month: at, ...cut(d) };
  const r = useLoad(JSON.stringify(body), (signal) => api<FirmDetail>("/portfolios/firm", { body, signal }));
  const x = r.data;
  return (
    <Dialog wide title={x?.name ?? "Empresa"} onClose={onClose}>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading text="Abriendo la empresa" />}
      {x && <div className={r.loading ? "stale" : ""}><FirmBody x={x} d={d} pm={pm} capital={capital} at={at} setAt={setAt} /></div>}
    </Dialog>
  );
}

function FirmBody({ x, d, pm, capital, at, setAt }: { x: FirmDetail; d: Result; pm: PMeta; capital: number; at: number; setAt: (m: number) => void }) {
  const which = d.spec.signal.multiples, [pick, setPick] = useState<Multiple>(which[0]), j = ALL.indexOf(pick);
  const i = x.formed.indexOf(at), w = (l: Leg) => x.weights[l]?.[i] ?? 0, side: Leg | null = w("long") > 0 ? "long" : w("short") > 0 ? "short" : null;
  const lines: Series[] = (["long", "short"] as Leg[]).filter((l) => x.weights[l]?.some((v) => v > 0)).map((l) => ({ name: LEG[l], color: TONE[l], values: x.weights[l]!.map((v) => (v > 0 ? v : null)) }));
  const g = x.now.gap[j], [cheap, dear, n] = x.now.agree, can = x.months.includes(at);
  return (
    <div className="firm">
      <p className="quiet">{tag(x)}{SECTOR_ES[pm.sectors[x.sector]] ?? pm.sectors[x.sector]} · {x.now.cap == null ? "" : `${usd(x.now.cap)} de capitalización en ${month(at, true)}`} · Nombre, ticker y sector actuales. Código LSEG: {x.id}</p>
      {x.twin && <p className="notice"><b>Empresa duplicada en la fuente.</b> También figura con el código {x.twin}, con los mismos precios. El estudio las trata como dos empresas, así que puede pesar el doble. Quitar las repetidas no cambia ninguna conclusión.</p>}
      <div className="facts flat">
        <div><span>En {month(at, true)}</span><strong>{side ? pct(w(side), 2) : "Fuera"}</strong><small>{side ? `${LEG[side].toLowerCase()}, ${num(w(side) * x.capital * capital)} $` : "no está en la cartera"}</small></div>
        <div><span>{MULTIPLES[j].name} observado y estimado</span><strong>{mult(x.now.observed[j])} → {mult(x.now.estimated[j])}</strong><small className={g == null ? "" : g >= 0 ? "up" : "down"}>{g == null ? "sin valoración ese mes" : `diferencia de valoración, ${spct(g, 0)}`}</small></div>
        <div><span>Puesto en la señal</span><strong>{x.now.quintile == null ? "–" : ["El 20 % más caro", "Entre el 20 y el 40 % más caro", "En el centro", "Entre el 20 y el 40 % más barato", "El 20 % más barato"][x.now.quintile - 1]}</strong><small>{n > 1 ? `barata en ${cheap} de ${n} múltiplos, cara en ${dear}` : ""}{x.now.doubt == null ? "" : ` · percentil ${num(x.now.doubt * 100)} de desacuerdo entre modelos`}</small></div>
        <div><span>Contribución en el periodo</span><strong className={x.contributionWindow >= 0 ? "up" : "down"}>{spct(x.contributionWindow, 2)}</strong><small>después de costes; {spct(x.contribution, 2)} en toda la simulación</small></div>
      </div>
      {(["long", "short"] as Leg[]).filter((l) => x.reason[l]).map((l) => <p key={l}><b>{side ? "Por qué está" : "Por qué sale"} en {month(at, true)}:</b> {(() => { const t = reason(x.reason[l]!, l, side ? (x.events.some((e) => e.formed === at && e.kind === "entrada") ? "entrada" : "sin cambios") : "salida"); return t.charAt(0).toLowerCase() + t.slice(1); })()}.</p>)}
      <Consensus x={x} j={j} at={at} side={side} />
      <div className="inline"><button type="button" className="primary" disabled={!can} onClick={() => valuar(x.id, at)}>Abrir en Valorar</button><span className="quiet">{can ? `Su valoración completa en ${month(at, true)}, con las 97 variables y su explicación.` : "No hay cuentas suyas en la base para ese mes."}</span></div>
      <h3 className="sub">Peso en la cartera. Pulsa un mes para situarte en él.</h3>
      {lines.length ? <LineChart x={x.formed} series={lines} zero height={150} format={(v) => pct(v, 2)} mark={i} onPick={(k) => setAt(x.formed[k])} label="Peso en la cartera" /> : <p className="quiet">No ha estado nunca en esta cartera.</p>}
      <div className="inline spread"><h3 className="sub">{MULTIPLES[j].long}: lo que se pagaba y lo que estima la señal</h3>{which.length > 1 && <Seg label="Múltiplo" value={pick} onChange={setPick} options={which.map((k) => ({ v: k, t: MULTIPLES[ALL.indexOf(k)].name }))} />}</div>
      <Legend series={[{ name: "Observado", color: "var(--ink)" }, { name: "Estimado", color: TONE.portfolio }]} />
      <LineChart x={x.formed} log height={190} format={(v) => mult(v)} mark={i} onPick={(k) => setAt(x.formed[k])} label="Múltiplo observado y estimado" series={[{ name: "Observado", color: "var(--ink)", values: x.observed[j] ?? [], width: 1.8 }, { name: "Estimado", color: TONE.portfolio, values: x.estimated[j] ?? [], width: 2.4 }]} />
      <Shap x={x} j={j} at={at} spec={d.spec} />
      {x.investments.length > 0 && (
        <><h3 className="sub">Sus inversiones en esta cartera</h3>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Entra</th><th scope="col">Sale</th><th scope="col">Lado</th><th scope="col" className="n">Meses</th><th scope="col" className="n">La acción</th><th scope="col" className="n">Contribución</th><th scope="col">Motivo de la salida</th></tr></thead>
            <tbody>{[...x.investments].sort((a: Investment, b: Investment) => b.start - a.start).map((v) => <tr key={`${v.start}${v.side}`}><td className="slim"><button type="button" className="text" onClick={() => setAt(v.start)}>{month(v.start)}</button><small>{reason(v.entry, v.side, "entrada")}</small></td><td className="slim">{v.end ? month(v.end) : "Sigue"}</td><td><Side leg={v.side} /></td><td className="n">{v.months}</td><td className="n">{spct(v.stock, 0)}</td><td className={`n ${v.contribution >= 0 ? "up" : "down"}`}>{spct(v.contribution, 2)}</td><td className="why">{v.end ? reason(v.exit, v.side, "salida") : "Abierta al final"}</td></tr>)}</tbody></table></div></>
      )}
    </div>
  );
}

/** What each model of the signal says on its own. */
function Consensus({ x, j, at, side }: { x: FirmDetail; j: number; at: number; side: Leg | null }) {
  if (x.models.length < 2 || !x.now.models || x.models.every((m) => m.estimated.every((v) => v == null))) return null;
  const [cheap, dear, n] = x.now.models, c = agreement(x.now.doubt);
  return (
    <div className="consensus">
      <p><b>{side === "short" ? `${dear} de ${n} modelos le estiman menos valor que su precio` : `${cheap} de ${n} modelos le estiman más valor que su precio`}</b> en {month(at, true)}, cada uno por su cuenta.{c && <> Acuerdo <span className={`trust ${c}`}>{c}</span>: {c === "bajo" ? "está en el tercio de empresas en el que más se separan sus estimaciones, el que el filtro del estudio no compra" : c === "alto" ? "está en el tercio en el que menos se separan" : "está en el tercio central"}. No es una probabilidad de acierto. <Tip text={AGREEMENT} /></>}</p>
      <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Modelo</th><th scope="col" className="n">{MULTIPLES[j].name} estimado</th><th scope="col">En la mayoría de los múltiplos</th></tr></thead><tbody>{x.models.map((m) => <tr key={m.id}><td>{MODEL[m.id]?.name ?? m.id}</td><td className="n">{mult(m.estimated[j])}</td><td className={m.cheap ? "up" : m.dear ? "down" : ""}>{m.cheap ? "Estima más que el precio" : m.dear ? "Estima menos que el precio" : "Sin mayoría"}</td></tr>)}</tbody></table></div>
    </div>
  );
}

function Shap({ x, j, at, spec }: { x: FirmDetail; j: number; at: number; spec: Spec }) {
  const w = x.why?.[j];
  if (!w) return <p className="quiet">{x.why ? `No hay explicación guardada de esta empresa en ${month(at, true)}.` : "Esta base no incluye las explicaciones del modelo."}</p>;
  const rows = x.categories.map((c, i) => ({ c, v: w.categories[i] })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 7), top = Math.max(...rows.map((r) => Math.abs(r.v)), 0.01);
  const alone = spec.signal.kind === "ia" && spec.signal.models.length === 1 && spec.signal.models[0] === "paper";
  return (
    <>
      <h3 className="sub">Por qué el GBM del artículo la valora así en {month(at, true)}</h3>
      <p>Estima un {MULTIPLES[j].name} de <b>{mult(w.estimate)}</b>; la empresa media de ese mes, <b>{mult(w.average)}</b>. Lo que más pesa en la diferencia:</p>
      <div className="why-two single">{rows.map(({ c, v }) => <div key={c}><span>{CATEGORY[c]?.label ?? c}</span><div><Mid v={v} top={top} color={v >= 0 ? "var(--blue)" : "var(--pink)"} /></div><small>{spct(Math.exp(v) - 1, 0)}</small></div>)}</div>
      <p className="quiet">Son los valores SHAP de un solo modelo, el GBM del artículo{alone ? "" : spec.signal.kind === "tv" ? ". Esta cartera no lo usa: la explicación ayuda a entender la empresa, no la señal" : ". La señal de esta cartera promedia otros modelos, que no los tienen guardados"}. Describen lo que hace el modelo, no una causa.</p>
    </>
  );
}

// ---- why it buys and sells ------------------------------------------------------------------------
export function Explanation({ d, pm }: { d: Result; pm: PMeta }) {
  const [k, setK] = useState<Multiple>(d.spec.signal.multiples[0]);
  const [fresh, setFresh] = useState(false);
  const body = { spec: d.spec, multiple: k, ...cut(d) };
  const r = useLoad(pm.shap ? JSON.stringify(body) : null, (signal) => api<Explained>("/portfolios/explain", { body, signal }));
  const x = r.data, j = ALL.indexOf(k), two = d.spec.legs === "ls";
  const legs = useMemo(() => (["long", "short"] as Leg[]).filter((l) => x?.groups[l]), [x]);
  if (!pm.shap) return <Panel title="Por qué compra y vende"><p className="quiet">Esta base no incluye las explicaciones del modelo.</p></Panel>;
  const g = (l: Leg) => x!.groups[fresh ? `${l}New` : l];
  const est = (l: Leg) => g(l).categories.reduce((s, v) => s + v, 0) + g(l).base;
  const order = x ? x.categories.map((c, i) => ({ c, i, v: legs.map((l) => g(l).categories[i]) })).sort((a, b) => b.v.reduce((s, v) => s + Math.abs(v), 0) - a.v.reduce((s, v) => s + Math.abs(v), 0)).slice(0, 9) : [];
  const top = Math.max(...order.flatMap((o) => o.v.map(Math.abs)), 0.01), ex = (v: number) => spct(Math.exp(v) - 1);
  const split = x ? legs.flatMap((l) => [{ label: `${l === "long" ? "Largas" : "Cortas"}: múltiplo que se paga`, value: g(l).low, lo: g(l).low, hi: g(l).low, color: TONE[l] }, { label: `${l === "long" ? "Largas" : "Cortas"}: valoración del modelo`, value: est(l), lo: est(l), hi: est(l), color: TONE[l] }]) : [];
  return (
    <>
      <Panel title="¿Compra porque son baratas o porque el modelo las ve buenas?" note={`Media de las posiciones ${fresh ? "el mes en que entran" : "de todos los meses"}, frente a la empresa media de cada mes.`} action={<div className="inline"><Seg label="Posiciones" value={fresh ? 1 : 0} onChange={(v) => setFresh(v === 1)} options={[{ v: 0, t: "Todas" }, { v: 1, t: "Al entrar" }]} /><Seg label="Múltiplo" value={k} onChange={setK} options={d.spec.signal.multiples.map((m) => ({ v: m, t: MULTIPLES[ALL.indexOf(m)].name }))} /></div>}>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!x && r.loading && <Loading text="Reuniendo las explicaciones" />}
        {x && (
          <div className={r.loading ? "stale" : ""}>
            <Columns bars={split.map((s) => ({ label: s.label.replace("múltiplo que se paga", "por precio").replace("valoración del modelo", "por estimación"), value: s.value, color: s.color }))} format={(v) => num(v, 2)} height={210} label="Precio bajo y estimación alta" />
            <p>{g("long").low > Math.abs(est("long")) * 2 && "Sobre todo por precio. "}Las posiciones largas cotizan a un {MULTIPLES[j].name} un <b>{pct(1 - Math.exp(-g("long").low), 0)} menor</b> que la empresa media; el que estima el modelo para ellas es un <b>{pct(Math.abs(Math.exp(est("long")) - 1), 0)} {est("long") >= 0 ? "mayor" : "menor"}</b>.</p>
            <p className="quiet">En logaritmos: una barra positiva acerca la posición a parecer barata. La suma de las dos es la señal de infravaloración del GBM del artículo.</p>
          </div>
        )}
      </Panel>
      {x && (
        <Panel title="Qué variables mueven su estimación" note="Cuánto sube o baja cada grupo de variables el múltiplo estimado, frente a la empresa media." action={two ? <Legend series={legs.map((l) => ({ name: LEG[l], color: TONE[l] }))} /> : undefined}>
          <div className="why-two spaced">{order.map((o) => <div key={o.c} title={CATEGORY[o.c]?.help}><span>{CATEGORY[o.c]?.label ?? o.c}</span><div>{o.v.map((v, i) => <Mid key={i} v={v} top={top} color={TONE[legs[i]]} />)}</div><small>{o.v.map((v, i) => <span key={i}>{ex(v)}<br /></span>)}</small></div>)}</div>
          <p className="notice"><b>Qué explica y qué no.</b> Son los valores SHAP del GBM del artículo, el único modelo que los tiene guardados. {d.spec.signal.kind === "tv" ? "Esta cartera no usa ningún modelo: aquí se ve cómo valoraría la IA lo que compra." : d.spec.signal.models.length === 1 && d.spec.signal.models[0] === "paper" ? "Es el modelo de esta cartera, con una sola semilla." : "La señal de esta cartera promedia varios modelos, así que es una aproximación."} Cubren el {pct(Math.min(...legs.map((l) => x.covered[l] ?? 1)), 0)} de las posiciones. No dicen por qué suben o bajan las acciones.</p>
        </Panel>
      )}
    </>
  );
}
