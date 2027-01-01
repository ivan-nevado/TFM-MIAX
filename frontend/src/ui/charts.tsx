import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { timeMarks } from "../lib/axis.ts";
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
  const y0 = T(lo) - (zero && lo === 0 && hi > 0 ? 0 : pad), y1 = T(hi) + (zero && hi === 0 ? 0 : pad);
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
          {!steps && timeMarks(x, X, left - 26, w).map((m) => <g key={m.i}><line x1={X(m.i)} x2={X(m.i)} y1={height - bottom} y2={height - bottom + 4} className="axis" /><text x={m.x} y={height - 6} className="tick" textAnchor="middle">{m.t}</text></g>)}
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
/** Vertical bars around zero, with the value written on each when there is room. ``time``: the month of each bar, if they are
 *  months or years (any month of the year, the same in all). */
export function Columns({ bars, format, height = 200, label, color = "var(--violet)", time }: { bars: Bar[]; format: (v: number) => string; height?: number; label: string; color?: string; time?: number[] }) {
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
                {!time && i % every === 0 && <text x={x} y={height - 6} textAnchor="middle" className="tick">{b.label}</text>}
              </g>
            );
          })}
          {time && timeMarks(time, (i) => (i + 0.5) * step, 0, w).map((m) => <text key={m.i} x={m.x} y={height - 6} textAnchor="middle" className="tick">{m.t}</text>)}
          <line x1={0} x2={w} y1={Y(0)} y2={Y(0)} className="axis" />
        </svg>
      )}
    </div>
  );
}

/** From one level to another through its parts: whole bars at both ends, floating ones in between. */
export function Waterfall({ start, steps, end, format, change, height = 280, label }: { start: Bar & { value: number }; steps: (Bar & { value: number })[]; end: Bar & { value: number }; format: (v: number) => string; change: (v: number) => string; height?: number; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  let level = start.value;
  const bars = [{ ...start, from: 0, to: start.value, text: format(start.value) }, ...steps.map((s) => { const from = level; level += s.value; return { ...s, from, to: level, text: change(s.value) }; }), { ...end, from: 0, to: end.value, text: format(end.value) }];
  const hi = Math.max(0, ...bars.map((b) => Math.max(b.from, b.to))) || 1, lo = Math.min(0, ...bars.map((b) => Math.min(b.from, b.to))), top = 26, bottom = 44, Y = (v: number) => top + ((hi - v) / (hi - lo)) * (height - top - bottom);
  const step = w / bars.length, bw = Math.min(84, step * 0.62);
  const needs = (b: (typeof bars)[number]) => Math.max(b.label.length * 6.9, b.text.length * 7.6, (b.note?.length ?? 0) * 6.3), tight = bars.some((b, i) => i > 0 && (needs(b) + needs(bars[i - 1])) / 2 > step);
  if (w > 0 && tight) { // the names do not fit side by side: the same steps, one under the other
    const X = (v: number) => ((v - lo) / (hi - lo)) * 100;
    return (
      <div ref={ref} className="falls" role="img" aria-label={label}>
        {bars.map((b) => <div key={b.label}><span>{b.label}{b.note && <small>{b.note}</small>}</span><div className="track"><u style={{ left: `${X(0)}%` }} /><i style={{ left: `${X(Math.min(b.from, b.to))}%`, width: `max(2px, ${X(Math.max(b.from, b.to)) - X(Math.min(b.from, b.to))}%)`, background: b.color }} /></div><b>{b.text}</b></div>)}
      </div>
    );
  }
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={label}>
          {bars.map((b, i) => {
            const x = i * step + step / 2, y = Y(Math.max(b.from, b.to)), h = Math.max(2, Math.abs(Y(b.from) - Y(b.to)));
            return (
              <g key={b.label}>
                <title>{`${b.label}: ${b.text}${b.note ? ` · ${b.note}` : ""}`}</title>
                {i < bars.length - 1 && <line x1={x + bw / 2} x2={x + step - bw / 2} y1={Y(b.to)} y2={Y(b.to)} className="link" />}
                <rect x={x - bw / 2} y={y} width={bw} height={h} rx={2} fill={b.color} />
                <text x={x} y={y - 8} textAnchor="middle" className="value big">{b.text}</text>
                <text x={x} y={height - 24} textAnchor="middle" className="f-name">{b.label}</text>
                {b.note && <text x={x} y={height - 7} textAnchor="middle" className="tick">{b.note}</text>}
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
export function Heat({ rows, cols, format, top, onPick, label, ticks = [], time }: { rows: { name: string; values: (number | null)[] }[]; cols: string[]; format: (v: number) => string; top: number; onPick?: (col: number, row: number) => void; label: string; ticks?: { i: number; t: string }[]; time?: number[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<[number, number] | null>(null);
  const most = Math.max(...rows.map((r) => r.name.length)), L = w < 560 ? 112 : Math.max(172, Math.min(240, most * 6.8 + 14)), H = 26, step = (w - L) / cols.length, gap = step > 9 ? 1.5 : 0;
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
              <text x={L - 10} y={H / 2 + 4} textAnchor="end" className="tick"><title>{r.name}</title>{r.name.length > (L < 150 ? 15 : L / 6.8 + 1) ? `${r.name.slice(0, L < 150 ? 13 : Math.floor(L / 6.8) - 1)}…` : r.name}</text>
              {r.values.map((c, i) => c != null && <rect key={i} x={L + i * step} y={1} width={Math.max(0.5, step - gap + (gap ? 0 : 0.4))} height={H - 2} fill={c >= 0 ? "#4379ff" : "#e889da"} opacity={0.07 + 0.93 * Math.min(1, Math.abs(c) / top)} />)}
            </g>
          ))}
          {at && <rect x={L + at[0] * step} y={at[1] * H + 1} width={Math.max(2, step - gap)} height={H - 2} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
          {time && timeMarks(time, (i) => L + (i + 0.5) * step, L, w).map((m) => <text key={m.i} x={m.x} y={rows.length * H + 16} className="tick" textAnchor="middle">{m.t}</text>)}
          {ticks.filter((_, k) => k % Math.max(1, Math.ceil((ticks.length * (ticks[0]?.t.length > 4 ? 66 : 40)) / (w - L))) === 0).map((t) => <text key={t.i} x={L + (t.i + 0.5) * step} y={rows.length * H + 16} className="tick" textAnchor={t.i === 0 ? "start" : t.i > cols.length * 0.96 ? "end" : "middle"}>{t.t}</text>)}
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

export interface Interval { label: string; value: number; lo: number; hi: number; color?: string; note?: string; group?: string }
/** Estimates with their confidence interval on one axis; the line at zero is "no difference". */
export function Intervals({ rows, format, label, tag }: { rows: Interval[]; format: (v: number) => string; label: string; tag?: (r: Interval) => string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const lo = Math.min(0, ...rows.map((r) => r.lo)), hi = Math.max(0, ...rows.map((r) => r.hi)), pad = (hi - lo) * 0.04 || 0.01;
  const longest = Math.max(...rows.map((r) => r.label.length)) * 7.2 + 16, small = w < 480 || longest > w * 0.45, L = small ? 0 : longest, R = 64, H = small ? 46 : 32, dy = small ? 30 : H / 2;
  const X = (v: number) => L + 6 + ((v - lo + pad) / (hi - lo + 2 * pad)) * (w - L - R - 6);
  const ticks = niceTicks(lo - pad, hi + pad, small ? 3 : 5);
  return (
    <div ref={ref} className="chart">
      {w > 0 && (
        <svg width={w} height={rows.length * H + 26} role="img" aria-label={label} onPointerLeave={() => setAt(null)}>
          {ticks.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={0} y2={rows.length * H} className={t === 0 ? "axis" : "grid"} /><text x={X(t)} y={rows.length * H + 18} textAnchor={X(t) < 24 ? "start" : "middle"} className="tick">{format(t)}</text></g>)}
          {rows.map((r, i) => {
            const y = i * H + dy, c = r.color ?? "var(--violet)", sure = r.lo > 0 || r.hi < 0;
            return (
              <g key={`${r.group ?? ""}${r.label}`} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
                <rect x={0} y={i * H} width={w} height={H} fill={at === i ? "var(--soft)" : "transparent"} opacity={0.7} />
                <text x={small ? 0 : L - 12} y={small ? i * H + 15 : y + 4} textAnchor={small ? "start" : "end"} className="f-name">{r.label}</text>
                <line x1={X(r.lo)} x2={X(r.hi)} y1={y} y2={y} stroke={c} strokeWidth={2} strokeLinecap="round" opacity={0.55} />
                <circle cx={X(r.value)} cy={y} r={5} fill={sure ? c : "#fff"} stroke={c} strokeWidth={2} />
                <text x={w} y={y + 4} textAnchor="end" className="value">{format(r.value)}</text>
              </g>
            );
          })}
        </svg>
      )}
      {at != null && rows[at] && <div className="tip" style={{ top: Math.max(0, at * H - 70), right: R + 8 }}><strong>{rows[at].label}</strong><span>Estimación<b>{format(rows[at].value)}</b></span><span>Intervalo del 95 %<b>{format(rows[at].lo)} a {format(rows[at].hi)}</b></span>{(tag?.(rows[at]) ?? rows[at].note) && <em>{tag?.(rows[at]) ?? rows[at].note}</em>}</div>}
    </div>
  );
}

export interface Dot { label: string; x: number; y: number; color: string; name?: string; note?: string; onPick?: () => void }
/** One mark per portfolio on two measures. */
export function Dots({ dots, formatX, formatY, titleX, titleY, height = 320, label }: { dots: Dot[]; formatX: (v: number) => string; formatY: (v: number) => string; titleX: string; titleY: string; height?: number; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const xs = dots.map((d) => d.x), ys = dots.map((d) => d.y);
  const x1 = Math.max(...xs) * 1.06, lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), pad = (hi - lo) * 0.08 || 0.01;
  const left = 58, right = 14, top = 26, bottom = 42;
  const X = (v: number) => left + (v / x1) * (w - left - right), Y = (v: number) => top + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (height - top - bottom);
  const near = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
    let best = -1, d = 26 ** 2;
    dots.forEach((p, i) => { const k = (X(p.x) - px) ** 2 + (Y(p.y) - py) ** 2; if (k < d) { d = k; best = i; } });
    setAt(best < 0 ? null : best);
  };
  const p = at == null ? null : dots[at];
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={label} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(null)} onClick={() => p?.onPick?.()} style={{ cursor: p?.onPick ? "pointer" : "default", touchAction: "pan-y" }}>
          {niceTicks(lo - pad, hi + pad, 5).map((t) => <g key={t}><line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} className={t === 0 ? "axis" : "grid"} /><text x={left - 8} y={Y(t) + 4} textAnchor="end" className="tick">{formatY(t)}</text></g>)}
          {niceTicks(0, x1, w < 500 ? 3 : 6).map((t) => <text key={t} x={X(t)} y={height - 24} textAnchor="middle" className="tick">{formatX(t)}</text>)}
          <text x={0} y={12} className="tick">{titleY}</text><text x={w - right} y={height - 5} textAnchor="end" className="tick">{titleX}</text>
          {dots.map((d, i) => <circle key={i} cx={X(d.x)} cy={Y(d.y)} r={at === i ? 7 : 5} fill={d.color} stroke="#fff" strokeWidth={2} />)}
          {dots.map((d, i) => d.name && <text key={i} x={X(d.x) + (X(d.x) > w - 150 ? -10 : 10)} y={Y(d.y) + 4} textAnchor={X(d.x) > w - 150 ? "end" : "start"} className="f-name">{d.name}</text>)}
        </svg>
      )}
      {p && <div className="tip" style={{ top: Math.max(0, Y(p.y) - 40), ...(X(p.x) > w / 2 ? { right: w - X(p.x) + 14 } : { left: X(p.x) + 14 }) }}><strong>{p.label}</strong><span>{titleY}<b>{formatY(p.y)}</b></span><span>{titleX}<b>{formatX(p.x)}</b></span>{p.note && <em>{p.note}</em>}</div>}
    </div>
  );
}

/** Entries above and exits below, month by month; pressing a month chooses it. */
export function Flow({ months, up, down, mark, onPick, height = 120, names }: { months: number[]; up: number[]; down: number[]; mark?: number; onPick: (i: number) => void; height?: number; names: [string, string] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  // the first purchase of a portfolio is much larger than the rest: the scale follows the others
  const rest = months.length > 3 ? [...up.slice(1), ...down.slice(1)] : [...up, ...down], top = Math.max(1, ...rest);
  const step = w / months.length, H = (height - 22) / 2, h = (v: number) => (Math.min(v, top) / top) * (H - 4);
  const find = (e: React.PointerEvent) => Math.max(0, Math.min(months.length - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / step)));
  return (
    <div ref={ref} className="chart" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${names[0]} y ${names[1].toLowerCase()} de cada mes`} style={{ cursor: "pointer", touchAction: "pan-y" }} onPointerMove={(e) => setAt(find(e))} onPointerDown={(e) => setAt(find(e))} onPointerLeave={() => setAt(null)} onClick={() => at != null && onPick(at)}>
          {mark != null && <rect x={mark * step - (step < 6 ? 2 : 0)} y={0} width={Math.max(5, step)} height={height - 20} rx={2} fill="var(--violet)" opacity={0.16} />}
          {months.map((m, i) => (
            <g key={m} opacity={at === i || mark === i ? 1 : 0.8}>
              <rect x={i * step + step * 0.12} y={H - h(up[i])} width={Math.max(0.8, step * 0.76)} height={h(up[i])} rx={Math.min(2, step / 4)} fill="var(--violet)" />
              <rect x={i * step + step * 0.12} y={H + 1} width={Math.max(0.8, step * 0.76)} height={h(down[i])} rx={Math.min(2, step / 4)} fill="#d64fb6" />
            </g>
          ))}
          <line x1={0} x2={w} y1={H + 0.5} y2={H + 0.5} className="axis" />
          {timeMarks(months, (i) => (i + 0.5) * step, 0, w).map((m) => <text key={m.i} x={m.x} y={height - 5} className="tick" textAnchor="middle">{m.t}</text>)}
        </svg>
      )}
      {at != null && <div className="tip" style={at * step > w / 2 ? { right: w - at * step + 8 } : { left: (at + 1) * step + 8 }}><strong>{monthName(months[at])}</strong><span><i style={{ background: "var(--violet)" }} />{names[0]}<b>{num(up[at])}</b></span><span><i style={{ background: "#d64fb6" }} />{names[1]}<b>{num(down[at])}</b></span><em>Pulsa para ver esa cartera</em></div>}
    </div>
  );
}

export interface Lane { key: string; name: string; note: string; color: string; runs: [number, number][]; value: string; tone?: "up" | "down"; title: string; open: [boolean, boolean] }
/** One row per firm with the months it was held. A square end means it was already in, or it stays, outside the period. */
export function Lanes({ months, rows, onPick }: { months: number[]; rows: Lane[]; onPick: (key: string) => void }) {
  const [ref, w] = useWidth<HTMLSpanElement>(), n = months.length, at = (m: number) => months.indexOf(m), ticks = timeMarks(months, (i) => (i / n) * w, 0, w);
  return (
    <div className="lanes">
      {rows.map((r) => (
        <button key={r.key} type="button" onClick={() => onPick(r.key)} title={r.title}>
          <span><b>{r.name}</b><small>{r.note}</small></span>
          <span className="life">{ticks.map(({ i }) => <u key={i} style={{ left: `${(i / n) * 100}%` }} />)}{r.runs.map(([a, b], k) => <i key={a} style={{ left: `${(at(a) / n) * 100}%`, width: `max(3px, ${((at(b) - at(a) + 1) / n) * 100}%)`, background: r.color, borderTopLeftRadius: k === 0 && r.open[0] ? 0 : undefined, borderBottomLeftRadius: k === 0 && r.open[0] ? 0 : undefined, borderTopRightRadius: k === r.runs.length - 1 && r.open[1] ? 0 : undefined, borderBottomRightRadius: k === r.runs.length - 1 && r.open[1] ? 0 : undefined }} />)}</span>
          <em className={r.tone}>{r.value}</em>
        </button>
      ))}
      <div className="scale"><span /><span ref={ref} className="life">{ticks.map((m) => <small key={m.i} style={{ left: m.x }}>{m.t}</small>)}</span><em /></div>
    </div>
  );
}
