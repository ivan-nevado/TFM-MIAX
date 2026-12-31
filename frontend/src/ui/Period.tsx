// The period of the whole section: one control for every chart, table and measure.
import { useMemo } from "react";
import { month } from "../lib/format.ts";
import type { PMeta } from "../lib/portfolios.ts";
import { LENGTHS, isWhole, lasting, moveEnd, shift, span, whole, wholeYear, type Period } from "../lib/period.ts";
import { useWidth } from "./charts.tsx";
import { grow } from "./finance.ts";
import { Seg, Tip } from "./parts.tsx";

const NAMES = Array.from({ length: 12 }, (_, i) => month(200001 + i, true).split(" ")[0]);

function MonthYear({ label, id, value, months, onChange }: { label: string; id: string; value: number; months: number[]; onChange: (m: number) => void }) {
  const y = Math.floor(value / 100), first = months[0], last = months[months.length - 1];
  const years = useMemo(() => [...new Set(months.map((m) => Math.floor(m / 100)))], [months]);
  const clamp = (m: number) => Math.max(first, Math.min(last, m));
  return (
    <div className="my">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value % 100} onChange={(e) => onChange(clamp(y * 100 + +e.target.value))}>{NAMES.map((n, i) => <option key={n} value={i + 1} disabled={y * 100 + i + 1 < first || y * 100 + i + 1 > last}>{n}</option>)}</select>
      <select aria-label={`${label}: año`} value={y} onChange={(e) => onChange(clamp(+e.target.value * 100 + (value % 100)))}>{years.map((x) => <option key={x}>{x}</option>)}</select>
    </div>
  );
}

export const lengthOf = (n: number) => (n < 12 ? `${n} ${n === 1 ? "mes" : "meses"}` : n % 12 === 0 ? `${n / 12} ${n === 12 ? "año" : "años"}` : `${Math.floor(n / 12)} ${n < 24 ? "año" : "años"} y ${n % 12} ${n % 12 === 1 ? "mes" : "meses"}`);

export function PeriodBar({ pm, value, onChange, capital }: { pm: PMeta; value: Period; onChange: (p: Period) => void; capital: string }) {
  const [a, b] = span(value, pm), last = pm.held.length - 1, n = b - a + 1, all = isWhole(value, pm);
  const step = Math.min(n, last + 1 - n) || 1;
  return (
    <section className="period" aria-label="Periodo">
      <div className="period-top">
        <div className="period-now"><small>Periodo</small><strong>{n === 1 ? month(value.from, true) : `${month(value.from)} – ${month(value.to)}`}</strong><span>{lengthOf(n)}</span></div>
        <div className="chips quick-time" role="group" aria-label="Duración">
          {LENGTHS.map(([k, t]) => <button key={k} type="button" className="chip" aria-pressed={!all && n === k} onClick={() => onChange(lasting(value, pm, k))}>{t}</button>)}
          <button type="button" className="chip" aria-pressed={all} onClick={() => onChange({ ...value, from: pm.held[0], to: pm.held[last] })}>Todo</button>
        </div>
        <div className="period-move"><button type="button" className="ghost" aria-label="Periodo anterior" title="La misma duración, justo antes" disabled={a === 0} onClick={() => onChange(shift(value, pm, -step))}>‹</button><button type="button" className="ghost" aria-label="Periodo siguiente" title="La misma duración, justo después" disabled={b === last} onClick={() => onChange(shift(value, pm, step))}>›</button></div>
        <div className="period-dates"><MonthYear label="Desde" id="p-from" value={value.from} months={pm.held} onChange={(m) => onChange(moveEnd(value, pm, "from", m))} /><MonthYear label="Hasta" id="p-to" value={value.to} months={pm.held} onChange={(m) => onChange(moveEnd(value, pm, "to", m))} /></div>
      </div>
      <Rail pm={pm} value={value} a={a} b={b} onChange={onChange} />
      <div className="period-mode">
        <Seg label="Qué hacer con el periodo" value={value.mode} onChange={(mode) => onChange({ ...value, mode })} options={[{ v: "tramo", t: "Consultar este tramo" }, { v: "nueva", t: "Empezar una cartera aquí" }]} />
        <p>{value.mode === "tramo"
          ? all ? `La cartera, desde que empieza en ${month(pm.held[0], true)}.` : `La cartera empezó en ${month(pm.held[0], true)}: ves lo que hizo en estos meses, con las posiciones que ya traía.`
          : `Inviertes ${capital} desde cero en ${month(value.from, true)}: ese día se compra toda la cartera y se paga ese coste.`}{!all && value.mode === "tramo" && <> <button type="button" className="text" onClick={() => onChange(whole(pm))}>Ver todo</button></>}</p>
        <span className="quiet rail-note">De fondo, el mercado de EE. UU.<Tip text="Es el mercado de Fama y French, para situar cada época. Pulsa un año para elegirlo entero o arrastra los extremos." /></span>
      </div>
    </section>
  );
}

/** The market behind, so that every stretch has a context, and two handles over it. */
function Rail({ pm, value, a, b, onChange }: { pm: PMeta; value: Period; a: number; b: number; onChange: (p: Period) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const H = 54, pad = 11, last = pm.held.length - 1, X = (i: number) => pad + (i / last) * (w - 2 * pad);
  const line = useMemo(() => { const g = grow(pm.market).map(Math.log), lo = Math.min(...g), hi = Math.max(...g); return g.map((v) => (v - lo) / (hi - lo)); }, [pm.market]);
  const path = line.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${(H - 4 - v * (H - 10)).toFixed(1)}`).join("");
  const years = [...new Set(pm.held.map((m) => Math.floor(m / 100)))], wide = w / years.length > 25;
  const set = (i: number, j: number) => onChange({ ...value, from: pm.held[i], to: pm.held[j] });
  const centre = (e: React.MouseEvent) => { const i = Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left - pad) / (w - 2 * pad)) * last); if (i < a || i > b) onChange(shift(value, pm, i - Math.round((a + b) / 2))); };
  const one = a >= 0 && Math.floor(value.from / 100) === Math.floor(value.to / 100) ? Math.floor(value.from / 100) : null;
  return (
    <div ref={ref} className="rail-box">
      {w > 0 && (
        <>
          <svg width={w} height={H} aria-hidden="true" onClick={centre}>
            <path d={`${path}L${X(last)},${H}L${X(0)},${H}Z`} fill="#eef2f8" /><path d={path} fill="none" stroke="#b4c1d5" strokeWidth={1.2} />
            <clipPath id="period-on"><rect x={X(a) - 1} y={0} width={Math.max(3, X(b) - X(a) + 2)} height={H} /></clipPath>
            <g clipPath="url(#period-on)"><rect x={0} y={0} width={w} height={H} fill="var(--violet)" opacity={0.09} /><path d={`${path}L${X(last)},${H}L${X(0)},${H}Z`} fill="var(--violet)" opacity={0.16} /><path d={path} fill="none" stroke="var(--violet)" strokeWidth={1.8} /></g>
          </svg>
          <div className="range2"><div className="rail"><i style={{ left: X(a), right: w - X(b) }} />
            <input type="range" aria-label="Primer mes" aria-valuetext={month(value.from, true)} min={0} max={last} value={a} onChange={(e) => set(Math.min(+e.target.value, b), b)} />
            <input type="range" aria-label="Último mes" aria-valuetext={month(value.to, true)} min={0} max={last} value={b} onChange={(e) => set(a, Math.max(+e.target.value, a))} />
          </div></div>
          <div className="years">{years.map((y) => { const i = pm.held.findIndex((m) => Math.floor(m / 100) === y); return (wide || y % 5 === 0) && <button key={y} type="button" style={{ left: X(i) }} aria-pressed={one === y} title={`Solo ${y}`} aria-label={`Solo ${y}`} onClick={() => onChange(wholeYear(value, pm, y))}>{y % 5 === 0 ? y : String(y).slice(2)}</button>; })}</div>
        </>
      )}
      <p className="sr">De fondo, el mercado de EE. UU. de Fama y French.</p>
    </div>
  );
}
