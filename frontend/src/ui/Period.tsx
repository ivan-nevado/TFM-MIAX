// The period of the whole section: one control for every chart, table and measure.
import { useId, useMemo } from "react";
import { timeMarks } from "../lib/axis.ts";
import { month } from "../lib/format.ts";
import { REF } from "../lib/portfolios.ts";
import type { PMeta } from "../lib/portfolios.ts";
import { LENGTHS, isWhole, lasting, moveEnd, shift, span, whole, wholeYear, type Period } from "../lib/period.ts";
import { useWidth } from "./charts.tsx";
import { grow } from "./finance.ts";
import { Seg, Tip } from "./parts.tsx";

const NAMES = Array.from({ length: 12 }, (_, i) => month(200001 + i, true).split(" ")[0]);

export function MonthYear({ label, id, value, months, onChange }: { label: string; id: string; value: number; months: number[]; onChange: (m: number) => void }) {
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
  const market = useMemo(() => grow(pm.market).map(Math.log), [pm.market]);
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
      <Rail months={pm.held} line={market} a={a} b={b} onSet={(i, j) => onChange({ ...value, from: pm.held[i], to: pm.held[j] })} onMove={(d) => onChange(shift(value, pm, d))} onYear={(y) => onChange(wholeYear(value, pm, y))} name={REF.market.name} what={`${REF.market.what} El gráfico muestra su evolución desde 1990, en escala logarítmica y sin costes. Es el mismo para todas las carteras y solo sirve para situar el periodo.`} />
      {!all && <div className="period-mode">
        <Seg label="Uso del periodo" value={value.mode} onChange={(mode) => onChange({ ...value, mode })} options={[{ v: "tramo", t: "Analizar el tramo" }, { v: "nueva", t: "Simular desde el inicio del periodo" }]} />
        <p>{value.mode === "tramo"
          ? `La cartera comienza en ${month(pm.held[0], true)}; se muestran solo estos meses, con las posiciones que ya tenía.`
          : `Se invierten ${capital} en ${month(value.from, true)}, con el coste de abrir todas las posiciones.`} <button type="button" className="text" onClick={() => onChange(whole(pm))}>Ver todo el periodo</button></p>
      </div>}
    </section>
  );
}

/** A line behind, with its name, so that every stretch has a context, and two handles over it. Every year can be pressed; only
 *  some are written. */
export function Rail({ months, line: raw, a, b, onSet, onMove, onYear, name, what }: { months: number[]; line: number[]; a: number; b: number; onSet: (a: number, b: number) => void; onMove: (by: number) => void; onYear: (y: number) => void; name: string; what: string }) {
  const [ref, w] = useWidth<HTMLDivElement>(), id = useId();
  const H = 54, pad = 11, last = months.length - 1, X = (i: number) => pad + (i / last) * (w - 2 * pad);
  const line = useMemo(() => { const lo = Math.min(...raw), hi = Math.max(...raw); return raw.map((v) => (v - lo) / (hi - lo)); }, [raw]);
  const path = line.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${(H - 4 - v * (H - 10)).toFixed(1)}`).join("");
  const years = [...new Set(months.map((m) => Math.floor(m / 100)))], wide = w / years.length > 16;
  const centre = (e: React.MouseEvent) => { const i = Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left - pad) / (w - 2 * pad)) * last); if (i < a || i > b) onMove(i - Math.round((a + b) / 2)); };
  const one = Math.floor(months[a] / 100) === Math.floor(months[b] / 100) ? Math.floor(months[a] / 100) : null;
  const marks = timeMarks(months, X, 0, w).map((m) => Math.floor(months[m.i] / 100)), first = (y: number) => months.findIndex((m) => Math.floor(m / 100) === y);
  // the year chosen is always written; the labels too close to it give way
  const written = (y: number) => y === one || (marks.includes(y) && (one === null || Math.abs(X(first(y)) - X(first(one))) > 36));
  return (
    <div ref={ref} className="rail-box">
      <p className="rail-name"><i />{name}<Tip text={what} /></p>
      {w > 0 && (
        <>
          <svg width={w} height={H} aria-hidden="true" onClick={centre}>
            <path d={`${path}L${X(last)},${H}L${X(0)},${H}Z`} fill="#eef2f8" /><path d={path} fill="none" stroke="#b4c1d5" strokeWidth={1.2} />
            <clipPath id={id}><rect x={X(a) - 1} y={0} width={Math.max(3, X(b) - X(a) + 2)} height={H} /></clipPath>
            <g clipPath={`url(#${id})`}><rect x={0} y={0} width={w} height={H} fill="var(--violet)" opacity={0.09} /><path d={`${path}L${X(last)},${H}L${X(0)},${H}Z`} fill="var(--violet)" opacity={0.16} /><path d={path} fill="none" stroke="var(--violet)" strokeWidth={1.8} /></g>
          </svg>
          <div className="range2"><div className="rail"><i style={{ left: X(a), right: w - X(b) }} />
            <input type="range" aria-label="Primer mes" aria-valuetext={month(months[a], true)} min={0} max={last} value={a} onChange={(e) => onSet(Math.min(+e.target.value, b), b)} />
            <input type="range" aria-label="Último mes" aria-valuetext={month(months[b], true)} min={0} max={last} value={b} onChange={(e) => onSet(a, Math.max(+e.target.value, a))} />
          </div></div>
          <div className="years">{years.map((y) => (wide || written(y)) && <button key={y} type="button" className={written(y) ? undefined : "minor"} style={{ left: Math.max(16, X(first(y))) }} aria-pressed={one === y} title={`Solo ${y}`} aria-label={`Solo ${y}`} onClick={() => onYear(y)}><span>{y}</span></button>)}</div>
        </>
      )}
    </div>
  );
}
