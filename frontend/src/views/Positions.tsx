// Inside a simulated portfolio: what it held each month, what it bought and sold and why, and each firm's story.
import { useMemo, useState, type ReactNode } from "react";
import { CATEGORY, MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { api, useLoad } from "../lib/api.ts";
import { month, mult, num, pct, spct, usd } from "../lib/format.ts";
import { ALL, LEG, REASONS, reason, type Explained, type FirmDetail, type FirmRow, type Holding2, type Investment, type InvestmentRow, type Leg, type Life, type Multiple, type PMeta, type Paged, type Position, type Positions, type Result, type Spec, type Trade } from "../lib/portfolios.ts";
import { Columns, Legend, LineChart, Rows, type Series } from "../ui/charts.tsx";
import { TONE } from "../ui/finance.ts";
import { Dialog, Loading, Panel, Problem, Range2, Seg, Tip, download, go } from "../ui/parts.tsx";
import { Mid, Side } from "./SimulatorResults.tsx";

/** What the reader is looking at; it travels in the address so that coming back returns to the same place. */
export interface Look { month?: number; a?: number; b?: number; span?: boolean; firm?: string; ops?: "trades" | "lives" }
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
      {two && <Seg label="Lado" value={q.side} onChange={(side) => set({ side })} options={[{ v: "", t: "Los dos lados" }, { v: "long", t: "Compras" }, { v: "short", t: "Cortos" }]} />}
      <select aria-label="Sector" value={q.sector} onChange={(e) => set({ sector: e.target.value })}><option value="">Todos los sectores</option>{pm.sectors.map((s, i) => <option key={s} value={i}>{SECTOR_ES[s] ?? s}</option>)}</select>
      <input aria-label="Buscar empresa" placeholder="Empresa o ticker" value={q.text} onChange={(e) => set({ text: e.target.value })} />
    </div>
  );
}
const Pager = ({ r, set }: { r: Paged<unknown>; set: Ask[1] }) => (r.total <= 25 ? null : <div className="pager"><button type="button" className="ghost" disabled={r.page === 0} onClick={() => set({ page: r.page - 1 })}>Anterior</button><span>{num(r.page * 25 + 1)} a {num(Math.min(r.total, (r.page + 1) * 25))} de {num(r.total)}</span><button type="button" className="ghost" disabled={(r.page + 1) * 25 >= r.total} onClick={() => set({ page: r.page + 1 })}>Siguiente</button></div>);
const Name = ({ r, pm }: { r: FirmRow; pm: PMeta }) => <td><button type="button" className="text">{r.name}</button><small>{r.ticker && `${r.ticker} · `}{SECTOR_ES[pm.sectors[r.sector]] ?? pm.sectors[r.sector]}</small></td>;
const ask = (q: Query) => ({ text: q.text, sector: q.sector === "" ? null : +q.sector, side: q.side, status: q.status, sort: q.sort, asc: q.asc, page: q.page });

// ---- the book: one month or a stretch -------------------------------------------------------------
export function Explorer(p: Props) {
  const { d, look, setLook } = p;
  return (
    <>
      <div className="inline sub-head"><Seg label="Qué ver" value={look.span ? 1 : 0} onChange={(v) => setLook({ span: v === 1 })} options={[{ v: 0, t: "Un mes" }, { v: 1, t: "Un periodo" }]} /></div>
      {look.span ? <Stretch {...p} /> : <OneMonth {...p} m={look.month ?? d.formed[d.formed.length - 1]} />}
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
      <input type="range" aria-label="Recorrer los meses" min={0} max={formed.length - 1} value={i} onChange={(e) => onChange(formed[+e.target.value])} />
    </div>
  );
}

function OneMonth({ d, pm, capital, m, setLook }: Props & { m: number }) {
  const [q, set] = useQuery("w");
  const which = d.spec.signal.multiples, [pick, setPick] = useState<Multiple>(which[0]);
  const shown = which.includes(pick) ? pick : which[0], j = ALL.indexOf(shown), two = d.spec.legs === "ls";
  const body = { spec: d.spec, month: m, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Positions>("/portfolios/positions", { body, signal }), 160);
  const x = r.data, money = x ? x.capital * capital : capital, legs = (["long", "short"] as Leg[]).filter((l) => x?.totals[l]);
  const both = (f: (l: Leg) => string) => legs.map(f).join(" / ");
  const csv = () => x && download(`cartera-${m}.csv`, [["Empresa", "Ticker", "Sector", "Lado", "Peso", "Peso anterior", "Operado", `${MULTIPLES[j].name} observado`, `${MULTIPLES[j].name} estimado`, "Señal", "Rentabilidad", "Contribución", "Meses", "Motivo"], ...x.rows.map((p) => [p.name, p.ticker, SECTOR_ES[pm.sectors[p.sector]] ?? "", LEG[p.side], p.w, p.before, p.change, p.observed[j], p.estimated[j], p.gap[j], p.ret, p.contribution, p.months, reason(p.reason, p.side, p.kind)])]);
  return (
    <Panel title={`La cartera formada al cierre de ${month(m, true)}`} note={x ? `Decidida con lo que se sabía ese día. La rentabilidad es la de ${month(x.held, true)}, el mes siguiente.` : undefined} action={<button type="button" className="ghost" disabled={!x} title="Las 25 posiciones de esta página" onClick={csv}>Exportar la página</button>}>
      <MonthPick formed={d.formed} m={m} onChange={(v) => { setLook({ month: v }); set({}); }} />
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading text="Abriendo la cartera de ese mes" />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <div className="facts flat">
            <div><span>Capital ese día</span><strong>{num(money)} $</strong><small>rindió {spct(x.net + x.rf, 2)}; la bolsa, {spct(x.market + x.rf, 2)}</small></div>
            <div><span>Empresas</span><strong>{both((l) => num(x.totals[l]!.n))}</strong><small>{two ? "compradas / en corto" : "compradas"}</small></div>
            <div><span>Entran y salen</span><strong>{num(legs.reduce((s, l) => s + x.totals[l]!.new, 0))} y {num(legs.reduce((s, l) => s + x.totals[l]!.out, 0))}</strong><small>se opera un {pct(legs.reduce((s, l) => s + x.totals[l]!.bought + x.totals[l]!.sold, 0), 0)} del capital</small></div>
            <div><span>Aportan{two && " las compras / los cortos"}</span><strong>{both((l) => spct(x.totals[l]!.contribution, 2))}</strong><small>del capital, antes de costes</small></div>
            <div><span>Las 10 mayores pesan</span><strong>{both((l) => pct(x.totals[l]!.top10, 0))}</strong><small>del capital</small></div>
          </div>
          <Narrow q={q} set={set} pm={pm} two={two}><Seg label="Situación" value={q.status} onChange={(status) => set({ status })} options={[{ v: "todas", t: "En cartera" }, { v: "nuevas", t: "Compradas hoy" }, { v: "mantenidas", t: "Ya estaban" }, { v: "salidas", t: "Vendidas hoy" }].map((o) => (two && o.v === "nuevas" ? { ...o, t: "Entran" } : two && o.v === "salidas" ? { ...o, t: "Salen" } : o))} /></Narrow>
          {which.length > 1 && <div className="inline multiple"><span className="quiet">Múltiplo que se enseña</span><Seg label="Múltiplo" value={shown} onChange={setPick} options={which.map((k) => ({ v: k, t: MULTIPLES[ALL.indexOf(k)].name }))} /></div>}
          <div className="scroll"><table className="data tight wide book">
            <thead><tr><Th k="name" n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th k="w" q={q} set={set}>Peso</Th><Th k="change" q={q} set={set} help="Lo que se compró (+) o vendió (−) ese día, sobre el capital.">Operado</Th><Th q={q} set={set} help="El múltiplo al que cotizaba ese día y el que estima la señal de la cartera.">{MULTIPLES[j].name} y estimado</Th><Th k={`gap${j}`} q={q} set={set} help="Lo que la acción debería subir o bajar para cotizar al múltiplo estimado. Positivo: infravalorada. Negativo: sobrevalorada.">Señal</Th><Th k="ret" q={q} set={set}>Mes siguiente</Th><Th k="contribution" q={q} set={set} help="Peso por rentabilidad: lo que sumó o restó a la cartera. En un corto, cambia de signo.">Contribución</Th><Th k="months" q={q} set={set}>Meses</Th><Th n={false} q={q} set={set}>Motivo</Th></tr></thead>
            <tbody>{x.rows.map((p) => <Row key={p.id + p.side} p={p} j={j} pm={pm} money={money} onOpen={() => setLook({ firm: p.id, month: m })} />)}</tbody>
          </table></div>
          {!x.rows.length && <p className="empty">Ninguna posición cumple los filtros.</p>}
          <Pager r={x} set={set} />
          <p className="quiet">Pulsa una empresa para ver su historia en la cartera y abrir su valoración completa. Los nombres y los tickers son los actuales. «Antes» es lo que rindió la acción desde que entró.</p>
        </div>
      )}
    </Panel>
  );
}

function Row({ p, j, pm, money, onOpen }: { p: Position; j: number; pm: PMeta; money: number; onOpen: () => void }) {
  const g = p.gap[j];
  return (
    <tr onClick={onOpen}>
      <Name r={p} pm={pm} /><td><Side leg={p.side} /></td>
      <td className="n"><b>{pct(p.w, 2)}</b><small>{num(p.w * money)} $</small></td>
      <td className="n">{Math.abs(p.change) < 5e-7 ? "–" : spct(p.change, 2)}</td>
      <td className="n">{mult(p.observed[j])}<small>estima {mult(p.estimated[j])}</small></td>
      <td className={`n ${g == null ? "" : g >= 0 ? "up" : "down"}`}>{spct(g, 0)}{g != null && <small>{g >= 0 ? "infravalorada" : "sobrevalorada"}</small>}</td>
      <td className="n">{p.noReturn && p.w > 0 ? <span title="Sin rentabilidad publicada ese mes: el motor le da la del mercado">{spct(p.ret)}*</span> : spct(p.ret)}{p.since != null && <small title="Lo que ha rendido la acción desde que entró en la cartera hasta este mes">antes, {spct(p.since, 0)}</small>}</td>
      <td className={`n ${(p.contribution ?? 0) >= 0 ? "up" : "down"}`}>{spct(p.contribution, 2)}<small>{p.contribution == null ? "" : dollars(p.contribution * money)}</small></td>
      <td className="n">{p.months || "–"}</td><td className="why">{reason(p.reason, p.side, p.kind)}</td>
    </tr>
  );
}

function SpanPick({ d, look, setLook }: Pick<Props, "d" | "look" | "setLook">) {
  const last = d.formed.length - 1, at = (m: number | undefined, none: number) => (m ? Math.max(0, d.formed.indexOf(m)) : none);
  return <div className="span-pick"><Range2 label="Periodo" min={0} max={last} value={[at(look.a, 0), at(look.b, last)]} format={(i) => month(d.formed[i], true)} onChange={([a, b]) => setLook({ a: d.formed[a], b: d.formed[b] })} /></div>;
}

function Stretch({ d, pm, look, setLook }: Props) {
  const [q, set] = useQuery("contribution");
  const body = { spec: d.spec, a: look.a, b: look.b, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Paged<Holding2> & { net: number }>("/portfolios/holdings", { body, signal }), 250);
  const x = r.data;
  return (
    <Panel title="Todas las empresas que pasaron por la cartera" note="Cuánto tiempo estuvieron, cuánto pesaron y qué aportaron en el periodo que elijas.">
      <SpanPick d={d} look={look} setLook={(p) => { setLook(p); set({}); }} />
      <Narrow q={q} set={set} pm={pm} two={d.spec.legs === "ls"} />
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <div className="scroll"><table className="data tight wide">
            <thead><tr><Th k="name" n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th k="months" q={q} set={set}>Meses</Th><Th k="entries" q={q} set={set}>Entradas</Th><Th n={false} k="first" q={q} set={set}>De</Th><Th n={false} k="last" q={q} set={set}>A</Th><Th k="w" q={q} set={set}>Peso medio</Th><Th k="maxW" q={q} set={set}>Máximo</Th><Th k="stock" q={q} set={set} help="Lo que rindió la acción sumando solo los meses en cartera.">La acción</Th><Th k="contribution" q={q} set={set} help="Suma de lo que aportó cada mes, sobre el capital de ese mes y antes de costes.">Contribución</Th><Th k="cost" q={q} set={set}>Costes</Th></tr></thead>
            <tbody>{x.rows.map((h) => <tr key={h.id + h.side} onClick={() => setLook({ firm: h.id, month: h.last })}><Name r={h} pm={pm} /><td><Side leg={h.side} /></td><td className="n">{h.months}</td><td className="n">{h.entries}</td><td>{month(h.first)}</td><td>{month(h.last)}</td><td className="n">{pct(h.w, 2)}</td><td className="n">{pct(h.maxW, 2)}</td><td className="n">{spct(h.stock, 0)}</td><td className={`n ${h.contribution >= 0 ? "up" : "down"}`}><b>{spct(h.contribution, 2)}</b></td><td className="n">{pct(h.cost, 2)}</td></tr>)}</tbody>
          </table></div>
          {!x.rows.length && <p className="empty">Ninguna posición cumple los filtros.</p>}
          <Pager r={x} set={set} />
        </div>
      )}
    </Panel>
  );
}

// ---- trades and investments -----------------------------------------------------------------------
export function Trades(p: Props) {
  return (
    <>
      <div className="inline sub-head"><Seg label="Qué ver" value={p.look.ops ?? "trades"} onChange={(ops) => p.setLook({ ops })} options={[{ v: "trades", t: "Compras y ventas" }, { v: "lives", t: "Inversiones completas" }]} /></div>
      {p.look.ops === "lives" ? <Lives {...p} /> : <Ledger {...p} />}
    </>
  );
}

function Ledger({ d, pm, capital, look, setLook }: Props) {
  const [q, set] = useQuery("formed", "entradas y salidas");
  const [why, setWhy] = useState("");
  const body = { spec: d.spec, a: look.a, b: look.b, kind: q.status, reason: why, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Paged<Trade> & { reasons: Record<string, number> }>("/portfolios/trades", { body, signal }), 250);
  const x = r.data;
  return (
    <Panel title="Libro de operaciones" note="Cada movimiento con la regla que lo provocó. En un corto, «entra» es vender prestado y «sale» es recomprar.">
      <SpanPick d={d} look={look} setLook={(p) => { setLook(p); set({}); }} />
      <Narrow q={q} set={set} pm={pm} two={d.spec.legs === "ls"}>
        <select aria-label="Tipo de operación" value={q.status} onChange={(e) => { setWhy(""); set({ status: e.target.value }); }}><option value="entradas y salidas">Entradas y salidas</option><option value="entradas">Solo entradas</option><option value="salidas">Solo salidas</option><option value="cambios">Cambios de peso</option><option value="todo">Todo</option></select>
      </Narrow>
      {x && Object.keys(x.reasons).length > 1 && <div className="chips tight reasons">{Object.entries(x.reasons).filter(([k]) => k).sort((a, b) => b[1] - a[1]).map(([k, n]) => <button key={k} type="button" className="chip" aria-pressed={why === k} onClick={() => { setWhy(why === k ? "" : k); set({}); }}>{REASONS[k] ?? k} <small>{num(n)}</small></button>)}</div>}
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading />}
      {x && (
        <div className={r.loading ? "stale" : ""}>
          <div className="scroll"><table className="data tight wide">
            <thead><tr><Th k="formed" n={false} q={q} set={set}>Mes</Th><Th n={false} q={q} set={set}>Empresa</Th><Th n={false} q={q} set={set}>Lado</Th><Th n={false} q={q} set={set}>Operación</Th><Th q={q} set={set}>Peso antes</Th><Th k="w" q={q} set={set}>Peso después</Th><Th k="change" q={q} set={set}>Importe</Th><Th q={q} set={set}>Coste</Th><Th n={false} q={q} set={set}>Motivo</Th></tr></thead>
            <tbody>{x.rows.map((t, i) => <tr key={i} onClick={() => setLook({ firm: t.id, month: t.formed })}><td className="slim">{month(t.formed)}</td><Name r={t} pm={pm} /><td><Side leg={t.side} /></td><td>{{ entrada: "Entra", salida: "Sale", aumento: "Aumenta", reducción: "Reduce", "sin cambios": "–" }[t.kind]}</td><td className="n">{pct(t.before, 2)}</td><td className="n">{pct(t.w, 2)}</td><td className="n">{num(Math.abs(t.change) * t.capital * capital)} $</td><td className="n">{num(t.cost * t.capital * capital, 2)} $</td><td className="why">{reason(t.reason, t.side, t.kind)}</td></tr>)}</tbody>
          </table></div>
          {!x.rows.length && <p className="empty">Ninguna operación cumple los filtros.</p>}
          <Pager r={x} set={set} />
        </div>
      )}
    </Panel>
  );
}

const BINS = ["1", "2-3", "4-6", "7-12", "13-24", "25-36", "37+"];
function Lives({ d, pm, look, setLook }: Props) {
  const [q, set] = useQuery("contribution");
  const [side, setSide] = useState<Leg>("long");
  const body = { spec: d.spec, a: look.a, b: look.b, ...ask(q) };
  const r = useLoad(JSON.stringify(body), (signal) => api<Paged<InvestmentRow> & { life: Partial<Record<Leg, Life>>; reasons: Record<string, number> }>("/portfolios/investments", { body, signal }), 250);
  const x = r.data, two = d.spec.legs === "ls", l = x?.life[two ? side : "long"], y = 12 / d.held.length;
  const closed = x ? Object.values(x.reasons).reduce((s, v) => s + v, 0) : 0;
  return (
    <>
      {l && l.n > 0 && (
        <div className={`cards-2 ${r.loading ? "stale" : ""}`}>
          <Panel title="Cuánto duran" note={`La mitad de las ${num(l.n)} inversiones cerradas dura ${num(l.median!)} ${l.median === 1 ? "mes" : "meses"} o menos. Ganó dinero el ${pct(l.won, 0)}.`} action={two ? <Seg label="Lado" value={side} onChange={setSide} options={[{ v: "long", t: "Compras" }, { v: "short", t: "Cortos" }]} /> : undefined}>
            <Columns bars={BINS.map((b, i) => ({ label: b, value: l.hist[i], note: `aportan ${spct(l.gain[i] * y, 2)} al año` }))} format={(v) => num(v)} height={200} color={TONE[two ? side : "long"]} label="Inversiones por duración en meses" />
            <h3 className="sub">Lo que aportan al año, según los meses que duran</h3>
            <Columns bars={BINS.map((b, i) => ({ label: b, value: l.gain[i] * y, color: l.gain[i] >= 0 ? "var(--blue)" : "var(--pink)" }))} format={(v) => spct(v)} height={170} label="Contribución por duración" />
          </Panel>
          <Panel title="Por qué se cierran" note="Parte de las inversiones cerradas, de los dos lados."><Rows bars={Object.entries(x!.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: REASONS[k] ?? k, value: n / closed, note: num(n) }))} format={(v) => pct(v, 0)} max={1} /></Panel>
        </div>
      )}
      <Panel title="Cada inversión, de la compra a la venta" note="La contribución es la suma de lo que aportó cada mes, después de sus costes.">
        <SpanPick d={d} look={look} setLook={(p) => { setLook(p); set({}); }} />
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
export function FirmDialog({ d, pm, id, month: m, onClose }: { d: Result; pm: PMeta; id: string; month: number; onClose: () => void }) {
  const [at, setAt] = useState(m);
  const body = { spec: d.spec, id, month: at };
  const r = useLoad(JSON.stringify(body), (signal) => api<FirmDetail>("/portfolios/firm", { body, signal }));
  const x = r.data;
  return (
    <Dialog wide title={x?.name ?? "Empresa"} onClose={onClose}>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!x && r.loading && <Loading text="Abriendo la empresa" />}
      {x && <div className={r.loading ? "stale" : ""}><FirmBody x={x} d={d} pm={pm} at={at} setAt={setAt} /></div>}
    </Dialog>
  );
}

function FirmBody({ x, d, pm, at, setAt }: { x: FirmDetail; d: Result; pm: PMeta; at: number; setAt: (m: number) => void }) {
  const which = d.spec.signal.multiples, [pick, setPick] = useState<Multiple>(which[0]), j = ALL.indexOf(pick);
  const i = x.formed.indexOf(at), w = (l: Leg) => x.weights[l]?.[i] ?? 0, side: Leg | null = w("long") > 0 ? "long" : w("short") > 0 ? "short" : null;
  const lines: Series[] = (["long", "short"] as Leg[]).filter((l) => x.weights[l]?.some((v) => v > 0)).map((l) => ({ name: LEG[l], color: TONE[l], values: x.weights[l]!.map((v) => (v > 0 ? v : null)) }));
  const g = x.now.gap[j], [cheap, dear, n] = x.now.agree, can = x.months.includes(at);
  return (
    <div className="firm">
      <p className="quiet">{x.ticker && `${x.ticker} · `}{SECTOR_ES[pm.sectors[x.sector]] ?? pm.sectors[x.sector]} · {x.now.cap == null ? "" : `${usd(x.now.cap)} de capitalización en ${month(at, true)}`}</p>
      <div className="facts flat">
        <div><span>En {month(at, true)}</span><strong>{side ? pct(w(side), 2) : "Fuera"}</strong><small>{side ? LEG[side].toLowerCase() : "no está en la cartera"}</small></div>
        <div><span>{MULTIPLES[j].name} observado y estimado</span><strong>{mult(x.now.observed[j])} → {mult(x.now.estimated[j])}</strong><small className={g == null ? "" : g >= 0 ? "up" : "down"}>{g == null ? "sin valoración ese mes" : `${g >= 0 ? "infravalorada" : "sobrevalorada"}: ${spct(g, 0)}`}</small></div>
        <div><span>Puesto en la señal</span><strong>{x.now.quintile == null ? "–" : ["El 20 % más caro", "Entre el 20 y el 40 % más caro", "En el centro", "Entre el 20 y el 40 % más barato", "El 20 % más barato"][x.now.quintile - 1]}</strong><small>{n > 1 ? `barata en ${cheap} de ${n} múltiplos, cara en ${dear}` : ""}{x.now.doubt == null ? "" : ` · los modelos discrepan más que en el ${pct(x.now.doubt, 0)} de las empresas`}</small></div>
        <div><span>Contribución total</span><strong className={x.contribution >= 0 ? "up" : "down"}>{spct(x.contribution, 2)}</strong><small>en todo el periodo, después de costes</small></div>
      </div>
      <div className="inline"><button type="button" className="primary" disabled={!can} onClick={() => valuar(x.id, at)}>Abrir en Valorar</button><span className="quiet">{can ? `Su valoración completa en ${month(at, true)}, con las 97 variables y su explicación.` : "No hay cuentas suyas en la base para ese mes."}</span></div>
      <h3 className="sub">Peso en la cartera. Pulsa un mes para situarte en él.</h3>
      {lines.length ? <LineChart x={x.formed} series={lines} zero height={150} format={(v) => pct(v, 2)} mark={i} onPick={(k) => setAt(x.formed[k])} label="Peso en la cartera" /> : <p className="quiet">No ha estado en la cartera en este periodo.</p>}
      <div className="inline spread"><h3 className="sub">{MULTIPLES[j].long}: lo que se pagaba y lo que estima la señal</h3>{which.length > 1 && <Seg label="Múltiplo" value={pick} onChange={setPick} options={which.map((k) => ({ v: k, t: MULTIPLES[ALL.indexOf(k)].name }))} />}</div>
      <Legend series={[{ name: "Observado", color: "var(--ink)" }, { name: "Estimado", color: TONE.portfolio }]} />
      <LineChart x={x.formed} log height={190} format={(v) => mult(v)} mark={i} onPick={(k) => setAt(x.formed[k])} label="Múltiplo observado y estimado" series={[{ name: "Observado", color: "var(--ink)", values: x.observed[j] ?? [], width: 1.8 }, { name: "Estimado", color: TONE.portfolio, values: x.estimated[j] ?? [], width: 2.4 }]} />
      <Shap x={x} j={j} at={at} spec={d.spec} />
      {x.investments.length > 0 && (
        <><h3 className="sub">Sus inversiones en esta cartera</h3>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Entra</th><th scope="col">Sale</th><th scope="col">Lado</th><th scope="col" className="n">Meses</th><th scope="col" className="n">La acción</th><th scope="col" className="n">Contribución</th><th scope="col">Motivo de la salida</th></tr></thead>
            <tbody>{[...x.investments].sort((a: Investment, b: Investment) => b.start - a.start).map((v) => <tr key={`${v.start}${v.side}`}><td className="slim"><button type="button" className="text" onClick={() => setAt(v.start)}>{month(v.start)}</button><small>{reason(v.entry, v.side, "entrada")}</small></td><td className="slim">{v.end ? month(v.end) : "Sigue"}</td><td><Side leg={v.side} /></td><td className="n">{v.months}</td><td className="n">{spct(v.stock, 0)}</td><td className={`n ${v.contribution >= 0 ? "up" : "down"}`}>{spct(v.contribution, 2)}</td><td className="why">{v.end ? reason(v.exit, v.side, "salida") : "Abierta al final del periodo"}</td></tr>)}</tbody></table></div></>
      )}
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
  const body = { spec: d.spec, multiple: k };
  const r = useLoad(pm.shap ? JSON.stringify(body) : null, (signal) => api<Explained>("/portfolios/explain", { body, signal }));
  const x = r.data, j = ALL.indexOf(k), two = d.spec.legs === "ls";
  const legs = useMemo(() => (["long", "short"] as Leg[]).filter((l) => x?.groups[l]), [x]);
  if (!pm.shap) return <Panel title="Por qué compra y vende"><p className="quiet">Esta base no incluye las explicaciones del modelo.</p></Panel>;
  const g = (l: Leg) => x!.groups[fresh ? `${l}New` : l];
  const est = (l: Leg) => g(l).categories.reduce((s, v) => s + v, 0) + g(l).base;
  const order = x ? x.categories.map((c, i) => ({ c, i, v: legs.map((l) => g(l).categories[i]) })).sort((a, b) => b.v.reduce((s, v) => s + Math.abs(v), 0) - a.v.reduce((s, v) => s + Math.abs(v), 0)).slice(0, 9) : [];
  const top = Math.max(...order.flatMap((o) => o.v.map(Math.abs)), 0.01), ex = (v: number) => spct(Math.exp(v) - 1);
  const split = x ? legs.flatMap((l) => [{ label: `${l === "long" ? "Compras" : "Cortos"}: múltiplo que se paga`, value: g(l).low, lo: g(l).low, hi: g(l).low, color: TONE[l] }, { label: `${l === "long" ? "Compras" : "Cortos"}: valoración del modelo`, value: est(l), lo: est(l), hi: est(l), color: TONE[l] }]) : [];
  return (
    <>
      <Panel title="¿Compra porque son baratas o porque el modelo las ve buenas?" note={`Media de las posiciones ${fresh ? "el mes en que entran" : "de todos los meses"}, frente a la empresa media de cada mes.`} action={<div className="inline"><Seg label="Posiciones" value={fresh ? 1 : 0} onChange={(v) => setFresh(v === 1)} options={[{ v: 0, t: "Todas" }, { v: 1, t: "Al entrar" }]} /><Seg label="Múltiplo" value={k} onChange={setK} options={d.spec.signal.multiples.map((m) => ({ v: m, t: MULTIPLES[ALL.indexOf(m)].name }))} /></div>}>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!x && r.loading && <Loading text="Reuniendo las explicaciones" />}
        {x && (
          <div className={r.loading ? "stale" : ""}>
            <Columns bars={split.map((s) => ({ label: s.label.replace("múltiplo que se paga", "por precio").replace("valoración del modelo", "por estimación"), value: s.value, color: s.color }))} format={(v) => num(v, 2)} height={210} label="Precio bajo y estimación alta" />
            <p>{g("long").low > Math.abs(est("long")) * 2 && "Sobre todo por precio. "}Las compras cotizan a un {MULTIPLES[j].name} un <b>{pct(1 - Math.exp(-g("long").low), 0)} menor</b> que la empresa media; el que estima el modelo para ellas es un <b>{pct(Math.abs(Math.exp(est("long")) - 1), 0)} {est("long") >= 0 ? "mayor" : "menor"}</b>.</p>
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
