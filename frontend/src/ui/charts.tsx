import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { month as monthName, num } from "../lib/format.ts";

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, set] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => set(Math.round(e.contentRect.width)));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w];
}

export function niceTicks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v);
  return out;
}

export interface Series { name: string; color: string; values: (number | null)[]; width?: number; dash?: string; area?: boolean; fill?: boolean }
interface LineProps {
  x: number[]; series: Series[]; format: (v: number) => string; height?: number; log?: boolean; zero?: boolean;
  label: string; mark?: number; onPick?: (i: number) => void; extra?: (i: number) => ReactNode;
  steps?: string[]; // names of the points when x is not a month
}

/** Lines over months (yyyymm) with a shared crosshair and tooltip. */
export function LineChart({ x, series, format, height = 260, log, zero, label, mark, onPick, extra, steps }: LineProps) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const clip = useId();
  const vals = series.flatMap((s) => s.values.filter((v): v is number => v != null && (!log || v > 0)));
  const T = (v: number) => (log ? Math.log(v) : v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const pad = (T(hi) - T(lo)) * 0.06 || Math.abs(T(hi)) * 0.1 || 1;
  const y0 = T(lo) - (zero && lo === 0 ? 0 : pad), y1 = T(hi) + (zero && hi === 0 ? 0 : pad);
  const ticks = log ? logTicks(lo, hi) : niceTicks(y0, y1, 4).filter((t) => t >= y0 && t <= y1);
  const short = (v: number) => format(v).replace(/,(\d*?)0+(?=\D|$)/, (_m, d: string) => (d ? `,${d}` : ""));
  const left = 12 + Math.max(...ticks.map((t) => short(t).length)) * 6.6, right = 10, top = 10, bottom = 24;
  const X = (i: number) => left + (x.length < 2 ? 0.5 : i / (x.length - 1)) * (w - left - right);
  const Y = (v: number) => top + (1 - (T(v) - y0) / (y1 - y0)) * (height - top - bottom);
  const path = (v: (number | null)[]) => {
    let d = "", pen = false;
    v.forEach((p, i) => {
      if (p == null || (log && p <= 0)) { pen = false; return; }
      d += `${pen ? "L" : "M"}${X(i).toFixed(1)},${Y(p).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const years = x.map((m, i) => ({ y: Math.floor(m / 100), i })).filter((d, i, a) => i === 0 || d.y !== a[i - 1].y)
    .filter((_, k, a) => k > 0 || a.length < 2 || X(a[1].i) - X(a[0].i) > 44);
  const shown = years.filter((d) => X(d.i) <= w - right + 1);
  const every = Math.max(1, Math.ceil(shown.length / Math.max(2, Math.floor((w - left) / 52))));
  const move = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - b.left - left) / (w - left - right)) * (x.length - 1));
    setAt(Math.max(0, Math.min(x.length - 1, i)));
  };
  if (!vals.length) return <p className="quiet">No hay datos para dibujar.</p>;
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}
          onClick={() => at != null && onPick?.(at)} style={{ cursor: onPick ? "pointer" : "crosshair", touchAction: "pan-y" }}>
          <defs><clipPath id={clip}><rect x={left} y={0} width={Math.max(0, w - left - right + 4)} height={height - bottom + 1} /></clipPath></defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} className={t === 0 && !log ? "axis" : "grid"} />
              <text x={left - 8} y={Y(t) + 4} textAnchor="end" className="tick">{short(t)}</text>
            </g>
          ))}
          {steps?.map((s, i) => (i % Math.ceil(steps.length / Math.max(2, Math.floor((w - left) / (steps.length > 8 ? 26 : 50)))) === 0 || !s) && <text key={i} x={X(i)} y={height - 6} className="tick" textAnchor={i === 0 ? "start" : i === steps.length - 1 ? "end" : "middle"}>{s}</text>)}
          {!steps && shown.filter((_, k) => k % every === 0).map((d) => <text key={d.y} x={X(d.i)} y={height - 6} className="tick" textAnchor={d.i === 0 ? "start" : X(d.i) > w - 26 ? "end" : "middle"}>{d.y}</text>)}
          <g clipPath={`url(#${clip})`}>
            {series.filter((s) => s.area).map((s) => (
              <path key={`a${s.name}`} d={`${path(s.values)}L${X(x.length - 1)},${Y(zero ? 0 : lo)}L${X(0)},${Y(zero ? 0 : lo)}Z`} fill={s.color} opacity={0.18} />
            ))}
            {series.filter((s) => s.fill).map((s) => (
              <g key={`f${s.name}`}><defs><linearGradient id={`${clip}g`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity={0.2} /><stop offset="1" stopColor={s.color} stopOpacity={0} /></linearGradient></defs>
                {runs(s.values).map(([a, b]) => <path key={a} d={`${path(s.values.map((v, i) => (i >= a && i <= b ? v : null)))}L${X(b)},${height - bottom}L${X(a)},${height - bottom}Z`} fill={`url(#${clip}g)`} />)}</g>
            ))}
            {series.map((s) => <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={(s.width ?? 2) * 0.75} strokeDasharray={s.dash} strokeLinejoin="round" />)}
          </g>
          {mark != null && at == null && <line x1={X(mark)} x2={X(mark)} y1={top} y2={height - bottom} className="mark" />}
          {at != null && (
            <g>
              <line x1={X(at)} x2={X(at)} y1={top} y2={height - bottom} className="mark" />
              {series.map((s) => s.values[at] != null && <circle key={s.name} cx={X(at)} cy={Y(s.values[at]!)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
            </g>
          )}
        </svg>
      )}
      {at != null && (
        <div className="tip" style={X(at) > w / 2 ? { right: w - X(at) + 12 } : { left: X(at) + 12 }}>
          <strong>{steps ? steps[at] : monthName(x[at])}</strong>
          {series.map((s) => (
            <span key={s.name}><i style={{ background: s.color }} />{s.name}<b>{s.values[at] == null ? "–" : format(s.values[at]!)}</b></span>
          ))}
          {extra?.(at)}
        </div>
      )}
    </div>
  );
}

/** Stretches without gaps, as [first, last]. */
function runs(v: (number | null)[]): [number, number][] {
  const out: [number, number][] = [];
  v.forEach((x, i) => { if (x == null) return; if (i && v[i - 1] != null) out[out.length - 1][1] = i; else out.push([i, i]); });
  return out;
}

function logTicks(lo: number, hi: number): number[] {
  const all: number[] = [];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++) for (const k of [1, 2, 5]) all.push(k * 10 ** p);
  const inside = all.filter((v) => v >= lo * 0.98 && v <= hi * 1.02);
  return inside.length >= 2 ? inside : niceTicks(lo, hi, 3).filter((v) => v > 0);
}

export function Legend({ series }: { series: { name: string; color: string }[] }) {
  return <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>;
}

export interface Bar { label: string; value: number | null; color?: string; note?: string }
/** Vertical bars around zero, with the value written on each when there is room. */
export function Columns({ bars, format, height = 200, label, color = "var(--violet)" }: { bars: Bar[]; format: (v: number) => string; height?: number; label: string; color?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const v = bars.map((b) => b.value ?? 0);
  const hi = Math.max(0, ...v), lo = Math.min(0, ...v), span = hi - lo || 1;
  const top = 20, bottom = 24 + (lo < 0 ? 14 : 0), H = height - top - bottom;
  const Y = (x: number) => top + ((hi - x) / span) * H;
  const step = w / bars.length, bw = Math.min(30, step * 0.6);
  const roomy = step > 46, every = Math.max(1, Math.ceil(34 / step));
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={label}>
          {bars.map((b, i) => {
            const x = i * step + step / 2, y = Y(Math.max(0, v[i])), h = Math.max(1, Math.abs(Y(0) - Y(v[i])));
            return (
              <g key={b.label}>
                <title>{`${b.label}: ${b.value == null ? "sin dato" : format(b.value)}${b.note ? ` · ${b.note}` : ""}`}</title>
                <rect x={i * step} y={0} width={step} height={height} fill="transparent" />
                <rect x={x - bw / 2} y={y} width={bw} height={h} rx={2} fill={b.color ?? color} />
                {roomy && b.value != null && <text x={x} y={v[i] >= 0 ? y - 6 : y + h + 14} textAnchor="middle" className="value">{format(b.value)}</text>}
                {i % every === 0 && <text x={x} y={height - 6} textAnchor="middle" className="tick">{b.label}</text>}
              </g>
            );
          })}
          <line x1={0} x2={w} y1={Y(0)} y2={Y(0)} className="axis" />
        </svg>
      )}
    </div>
  );
}

/** Horizontal bars for long names. */
export function Rows({ bars, format, max, color = "var(--violet)" }: { bars: Bar[]; format: (v: number) => string; max?: number; color?: string }) {
  const m = max ?? Math.max(...bars.map((b) => Math.abs(b.value ?? 0)), 1e-9);
  return (
    <div className="rows">
      {bars.map((b) => (
        <div key={b.label} title={b.note}>
          <span>{b.label}</span>
          <div className="track"><i style={{ width: `${(Math.abs(b.value ?? 0) / m) * 100}%`, background: b.color ?? color }} /></div>
          <b>{b.value == null ? "–" : format(b.value)}</b>
        </div>
      ))}
    </div>
  );
}

/** Rows of coloured cells around zero: blue above, pink below, stronger the larger. */
export function Heat({ rows, cols, format, top, onPick, label, ticks }: { rows: { name: string; values: (number | null)[] }[]; cols: string[]; format: (v: number) => string; top: number; onPick?: (col: number, row: number) => void; label: string; ticks: { i: number; t: string }[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<[number, number] | null>(null);
  const L = w < 560 ? 112 : 172, H = 26, step = (w - L) / cols.length, gap = step > 9 ? 1.5 : 0;
  const find = (e: React.PointerEvent): [number, number] | null => {
    const b = e.currentTarget.getBoundingClientRect(), c = Math.floor((e.clientX - b.left - L) / step), r = Math.floor((e.clientY - b.top) / H);
    return c >= 0 && c < cols.length && r >= 0 && r < rows.length ? [c, r] : null;
  };
  const v = at && rows[at[1]].values[at[0]];
  return (
    <div ref={ref} className="chart">
      {w > 0 && (
        <svg width={w} height={rows.length * H + 22} role="img" aria-label={label} style={{ cursor: onPick ? "pointer" : "default", touchAction: "pan-y" }}
          onPointerMove={(e) => setAt(find(e))} onPointerDown={(e) => setAt(find(e))} onPointerLeave={() => setAt(null)} onClick={() => at && onPick?.(at[0], at[1])}>
          {rows.map((r, j) => (
            <g key={r.name} transform={`translate(0,${j * H})`}>
              <text x={L - 10} y={H / 2 + 4} textAnchor="end" className="tick">{r.name.length > (L < 150 ? 15 : 26) ? `${r.name.slice(0, L < 150 ? 13 : 25)}…` : r.name}</text>
              {r.values.map((c, i) => c != null && <rect key={i} x={L + i * step} y={1} width={Math.max(0.5, step - gap + (gap ? 0 : 0.4))} height={H - 2} fill={c >= 0 ? "#4379ff" : "#e889da"} opacity={0.07 + 0.93 * Math.min(1, Math.abs(c) / top)} />)}
            </g>
          ))}
          {at && <rect x={L + at[0] * step} y={at[1] * H + 1} width={Math.max(2, step - gap)} height={H - 2} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
          {ticks.filter((_, k) => k % Math.max(1, Math.ceil((ticks.length * 40) / (w - L))) === 0).map((t) => <text key={t.i} x={L + (t.i + 0.5) * step} y={rows.length * H + 16} className="tick" textAnchor={t.i === 0 ? "start" : t.i > cols.length * 0.96 ? "end" : "middle"}>{t.t}</text>)}
        </svg>
      )}
      {at && <div className="tip" style={{ top: Math.max(0, at[1] * H - 58), ...(L + at[0] * step > w / 2 ? { right: w - (L + at[0] * step) + 8 } : { left: L + at[0] * step + step + 8 }) }}><strong>{rows[at[1]].name}</strong><span>{cols[at[0]]}<b>{v == null ? "sin datos" : format(v)}</b></span></div>}
    </div>
  );
}

/** Year by month returns; blue for gains, pink for losses, stronger the larger. */
export function MonthGrid({ months, values }: { months: number[]; values: (number | null)[] }) {
  const by = new Map<number, (number | null)[]>();
  months.forEach((m, i) => {
    const y = Math.floor(m / 100);
    if (!by.has(y)) by.set(y, Array(12).fill(null));
    by.get(y)![(m % 100) - 1] = values[i];
  });
  const top = Math.max(0.01, [...values].filter((v): v is number => v != null).map(Math.abs).sort((a, b) => a - b)[Math.floor(values.length * 0.95)] ?? 0.05);
  const shade = (v: number) => {
    const k = Math.min(1, Math.abs(v) / top);
    return v >= 0 ? `rgba(67,121,255,${0.08 + k * 0.72})` : `rgba(246,164,236,${0.18 + k * 0.82})`;
  };
  return (
    <div className="scroll">
      <table className="month-grid">
        <thead><tr><th scope="col">Año</th>{["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].map((m, i) => <th key={i} scope="col">{m}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>
          {[...by.entries()].reverse().map(([y, r]) => {
            const t = r.reduce<number>((a, v) => a * (1 + (v ?? 0)), 1) - 1;
            return (
              <tr key={y}>
                <th scope="row">{y}</th>
                {r.map((v, i) => <td key={i} style={v == null ? undefined : { background: shade(v) }}>{v == null ? "" : num(v * 100, 1)}</td>)}
                <td className="total">{num(t * 100, 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
