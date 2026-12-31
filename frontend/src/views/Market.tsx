import { useEffect, useMemo, useState } from "react";
import { CATEGORY, FF49_ES, MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import { inMultiples } from "../engine/model.ts";
import { cached, useLoad, type Market, type MarketGroup, type Meta } from "../lib/api.ts";
import { month, mult, num, pct, smult, spct } from "../lib/format.ts";
import { Heat, Legend, LineChart, MonthGrid } from "../ui/charts.tsx";
import { ModelTag, Loading, Panel, Problem, Range2, Seg, Tip, download, go } from "../ui/parts.tsx";

const BY = [["todo", "Todo"], ["sector", "Sector"], ["industria", "Industria"], ["tamaño", "Tamaño"], ["rentabilidad", "Rentabilidad"], ["crecimiento", "Crecimiento"], ["deuda", "Deuda"]] as const;
type By = (typeof BY)[number][0];
const COLORS = ["#5433ff", "#1cc6ff", "#e07fd3", "#12a871", "#e08a1e"];
const WHOLE = "Todo el mercado";
const months = (v: number | null) => (v == null ? "más de lo observado" : v === 1 ? "1 mes" : `${num(v)} meses`);
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

export function MarketView({ meta }: { meta: Meta }) {
  const [t, setT] = useState(0);
  const [by, setBy] = useState<By>("sector");
  const get = (b: By) => cached<Market>(`/market?by=${encodeURIComponent(b)}&target=${t}`);
  // everything on screen comes from one answer, so titles never run ahead of their numbers
  const r = useLoad(`${by}|${t}`, async () => { const [d, all] = await Promise.all([get(by), get("todo")]); return { by, d, whole: all.groups[0], gap: all.gap, name: MULTIPLES[t].name }; });
  return (
    <div className="main-col">
      <header className="page-head">
        <div><h1>Mercado</h1><p>Cada cuánto cambian los múltiplos, cuánto y por qué. En general y por grupos de empresas.</p><ModelTag id={meta.model} /></div>
        <Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((m, i) => ({ v: i, t: m.name }))} />
      </header>
      <div className="by-pick"><span>Agrupar por</span><div className="chips" role="group" aria-label="Agrupar por">{BY.map(([k, n]) => <button key={k} type="button" className="chip" aria-pressed={by === k} onClick={() => setBy(k)}>{n}</button>)}</div></div>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {!r.data && !r.error && <Loading text="Recorriendo 30 años de múltiplos" />}
      {r.data && <div className={r.loading ? "stale" : ""}><Body key={r.data.by} meta={meta} {...r.data} /></div>}
    </div>
  );
}

function Body({ meta, by, d, whole, gap, name }: { meta: Meta; by: By; d: Market; whole: MarketGroup; gap: Market["gap"]; name: string }) {
  const label = (g: MarketGroup) => (by === "sector" ? SECTOR_ES[g.name] ?? SECTOR_ES[Object.keys(SECTOR_ES).find((k) => k.startsWith(g.name)) ?? ""] ?? g.name : by === "industria" ? FF49_ES[+g.name] : g.name);
  const groups = useMemo(() => (by === "todo" ? [] : d.groups.map((g) => ({ ...g, name: label(g) }))), [d, by]); // eslint-disable-line
  const ordered = useMemo(() => [...groups].filter((g) => g.monthly != null).sort((a, b) => b.monthly! - a.monthly!), [groups]);
  const solid = ordered.filter((g) => g.n >= 40); // small groups move more by pure chance: they do not make the headline
  const list = solid.length >= 2 ? solid : ordered;
  const [sel, setSel] = useState<number[]>(() => (list.length ? (by === "sector" || by === "industria" ? [list[0].key, list[list.length - 1].key] : groups.map((g) => g.key).filter((_, i, a) => i === 0 || i === a.length - 1)) : []));
  const [span, setSpan] = useState<[number, number]>([d.years[0], d.years[d.years.length - 1]]);
  const toggle = (k: number) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : s.length < COLORS.length ? [...s, k] : [...s.slice(1), k]));
  const shown = sel.map((k) => groups.find((g) => g.key === k)).filter((g): g is MarketGroup => !!g);
  // a colour belongs to a group while it stays selected
  const [colors, setColors] = useState<Record<number, string>>({});
  useEffect(() => setColors((c) => {
    const next: Record<number, string> = {};
    for (const k of sel) if (c[k]) next[k] = c[k];
    for (const k of sel) next[k] ??= COLORS.find((x) => !Object.values(next).includes(x))!;
    return next;
  }), [sel]);
  const color = (k: number) => colors[k] ?? "#ccd6e8";
  const range = d.months.map((m, i) => ({ y: Math.floor(m / 100), i })).filter((q) => q.y >= span[0] && q.y <= span[1]).map((q) => q.i);
  const cut = <T,>(v: T[]) => v.slice(range[0], range[range.length - 1] + 1);
  const series = by === "todo"
    ? [{ name: "Mercado", color: "var(--cyan)", values: cut(whole.market), width: 2 }, { name: "Modelo", color: "var(--violet)", values: cut(whole.model), width: 2.5 }, { name: "Cuarto más barato", color: "#bcc8dc", values: cut(whole.p25), width: 1.5 }, { name: "Cuarto más caro", color: "#bcc8dc", values: cut(whole.p75), width: 1.5 }]
    : [...shown.map((g) => ({ name: g.name, color: color(g.key), values: cut(g.market), width: 2.2 })), { name: WHOLE, color: "var(--ink)", values: cut(whole.market), width: 1.5, dash: "4 4" }];
  const horizon = (h: number) => whole.moves.h.indexOf(h);
  const yr = whole.moves.typical[horizon(12)];
  const fast = list[0], slow = list[list.length - 1];
  const open = (g: MarketGroup) => go(`/app/explorar?${by === "sector" ? "sector" : "industria"}=${by === "sector" ? g.key : g.key + 1}`);

  return (
    <>
      <section className="bt-verdict"><div>
        {by === "todo" || !fast
          ? <><h2>El {name} mediano tarda {months(whole.wait10)} en moverse un 10 %</h2><p>De un mes a otro cambia un {pct(whole.monthly)}. El de una empresa concreta se mueve bastante más: un {pct(whole.moves.typical[horizon(1)], 0)} en un mes y un {pct(yr, 0)} en un año, hacia arriba o hacia abajo.</p></>
          : <><h2>{fast.name} es donde más cambia el {name}; {lower(slow.name)}, donde menos</h2><p>El múltiplo mediano tarda {months(fast.wait10)} en moverse un 10 % en {lower(fast.name)} y {months(slow.wait10)} en {lower(slow.name)}. En el conjunto del mercado, {months(whole.wait10)}.</p></>}
      </div></section>

      <Panel title={`${name} mediano mes a mes`} note={by === "todo" ? "La mitad de las empresas cotiza entre las dos líneas grises." : "Elige hasta cinco grupos. La línea discontinua es el conjunto del mercado."} action={<Legend series={by === "todo" ? [series[0], series[1]] : series} />}>
        {by !== "todo" && <div className="chips pick-groups">{groups.map((g) => <button key={g.key} type="button" className="chip" aria-pressed={sel.includes(g.key)} style={sel.includes(g.key) ? { background: "#fff", color: "var(--ink)", borderColor: color(g.key), boxShadow: `inset 0 0 0 1px ${color(g.key)}` } : undefined} onClick={() => toggle(g.key)}>{sel.includes(g.key) && <i className="dot-c" style={{ background: color(g.key) }} />}{g.name}</button>)}</div>}
        <LineChart x={cut(d.months)} series={series} format={mult} log height={320} label={`${name} mediano de cada mes`} />
        <div className="span-pick"><Range2 label="Años" min={d.years[0]} max={d.years[d.years.length - 1]} value={span} onChange={(v) => v[1] - v[0] >= 1 && setSpan(v)} format={(v) => String(v)} /></div>
      </Panel>

      <div className="cards-2">
        <Panel title="Cuánto se mueve una misma empresa" note={`Cambio típico de su ${name} según el tiempo que pasa, suba o baje.`} action={by !== "todo" ? <Legend series={series} /> : undefined}>
          <LineChart x={whole.moves.h} steps={whole.moves.h.map((h) => (h < 12 ? `${h} m` : `${h / 12} ${h === 12 ? "año" : "años"}`))} zero height={230} format={(v) => pct(v, 0)} label="Cambio típico del múltiplo según el plazo"
            series={by === "todo" ? [{ name: "Cambio típico", color: "var(--violet)", values: whole.moves.typical, width: 2.5 }] : [...shown.map((g) => ({ name: g.name, color: color(g.key), values: g.moves.typical, width: 2.2 })), { name: WHOLE, color: "var(--ink)", values: whole.moves.typical, width: 1.5, dash: "4 4" }]} />
          <p className="quiet">En un año, {pct(whole.moves.over25[horizon(12)], 0)} de las empresas ve cambiar su múltiplo más de un 25 %.</p>
        </Panel>
        <GapPanel gap={gap} name={name} />
      </div>

      {by !== "todo" && (
        <Panel title="Cada cuánto cambian, grupo a grupo" note="Pulsa una fila para añadirla a los gráficos." action={<button type="button" className="ghost" onClick={() => download(`multiplos-${by}.csv`, [["Grupo", "Empresas de media", `${name} último mes`, "Cambio mensual típico", "Meses hasta moverse 10 %", "Meses hasta moverse 25 %", "Cambio de una empresa en un año"], ...ordered.map((g) => [g.name, g.n, g.market[g.market.length - 1], g.monthly, g.wait10, g.wait25, g.moves.typical[horizon(12)]])])}>Exportar</button>}>
          <Speeds {...{ groups: ordered, whole, name, sel, toggle, color, last: d.months[d.months.length - 1], open: by === "sector" || by === "industria" ? open : undefined }} />
        </Panel>
      )}

      {by !== "todo" && (
        <Panel title="Quién ha estado caro y cuándo" note={`${name} mediano de cada grupo frente al del mercado ese año.`} action={<Legend series={[{ name: "Más caro que el mercado", color: "#4379ff" }, { name: "Más barato", color: "#e889da" }]} />}>
          <YearHeat {...{ d, groups, whole }} />
        </Panel>
      )}

      {/* over time the whole market only changes in level: every month has its own model */}
      {by !== "todo" && <Compare {...{ meta, d, whole, groups, name, first: fast?.key }} />}
      <Changes key={by} {...{ d, whole, groups, name }} />
    </>
  );
}

function Speeds({ groups, whole, name, sel, toggle, color, last, open }: { groups: MarketGroup[]; whole: MarketGroup; name: string; sel: number[]; toggle: (k: number) => void; color: (k: number) => string; last: number; open?: (g: MarketGroup) => void }) {
  const [by, setBy] = useState<{ k: string; down: boolean }>({ k: "monthly", down: true });
  const year = whole.moves.h.indexOf(12);
  const cell: Record<string, (g: MarketGroup) => number | null> = { n: (g) => g.n, now: (g) => g.market[g.market.length - 1], monthly: (g) => g.monthly, wait10: (g) => g.wait10, wait25: (g) => g.wait25, firm: (g) => g.moves.typical[year] };
  const rows = [...groups].sort((a, b) => { const x = cell[by.k](a) ?? Infinity, y = cell[by.k](b) ?? Infinity; return (x === y ? 0 : x < y ? -1 : 1) * (by.down ? -1 : 1); });
  const most = Math.max(...groups.map((g) => g.monthly ?? 0), whole.monthly ?? 0);
  const Th = ({ k, children, help }: { k: string; children: string; help?: string }) => <th scope="col" className="n" aria-sort={by.k === k ? (by.down ? "descending" : "ascending") : undefined}><button type="button" onClick={() => setBy({ k, down: by.k === k ? !by.down : true })}>{children}{by.k === k ? (by.down ? " ↓" : " ↑") : ""}</button>{help && <Tip text={help} />}</th>;
  const line = (g: MarketGroup, all = false) => (
    <tr key={g.key} className={all ? "whole" : ""} onClick={all ? undefined : () => toggle(g.key)}>
      <td>{all ? <b>{WHOLE}</b> : <button type="button" className="text" aria-pressed={sel.includes(g.key)}>{sel.includes(g.key) && <i className="dot-c" style={{ background: color(g.key) }} />}{g.name}</button>}</td>
      <td className="n">{num(g.n)}</td><td className="n">{mult(cell.now(g))}</td>
      <td className="n"><span className="sim"><i style={{ width: `${((g.monthly ?? 0) / most) * 100}%` }} /></span>{pct(g.monthly)}</td>
      <td className="n">{g.wait10 == null ? "–" : months(g.wait10)}</td><td className="n">{g.wait25 == null ? "–" : months(g.wait25)}</td><td className="n">{pct(cell.firm(g), 0)}</td>
      {open && <td className="n">{!all && <button type="button" className="text" onClick={(e) => { e.stopPropagation(); open(g); }}>Ver empresas</button>}</td>}
    </tr>
  );
  return (
    <>
      <div className="scroll"><table className="data wide">
        <thead><tr><th scope="col">Grupo</th><Th k="n">Empresas</Th><Th k="now">{`${name} ${month(last)}`}</Th><Th k="monthly" help="Cuánto cambia de un mes al siguiente el múltiplo mediano del grupo. La mitad de los meses cambia más y la otra mitad, menos.">Cambio al mes</Th><Th k="wait10" help="Desde un mes cualquiera, cuántos meses pasan hasta que el múltiplo mediano se ha alejado un 10 %, arriba o abajo.">Tarda en moverse 10 %</Th><Th k="wait25">Tarda en moverse 25 %</Th><Th k="firm" help="Cambio típico, arriba o abajo, del múltiplo de una misma empresa del grupo en doce meses.">Una empresa, en un año</Th>{open && <th><span className="sr">Abrir</span></th>}</tr></thead>
        <tbody>{line(whole, true)}{rows.map((g) => line(g))}</tbody>
      </table></div>
      <p className="quiet">Con pocas empresas la mediana salta más por puro azar: compara con cuidado los grupos pequeños.</p>
    </>
  );
}

function GapPanel({ gap, name }: { gap: Market["gap"]; name: string }) {
  const half = (v: (number | null)[]) => { const i = v.findIndex((x) => x != null && Math.abs(Math.log1p(x)) <= Math.abs(Math.log1p(v[0]!)) / 2); return i < 0 ? null : gap.h[i]; };
  const c = half(gap.cheap), e = half(gap.dear);
  const text = (h: number | null) => (h == null ? "más de tres años" : `unos ${h} meses`);
  const series = [{ name: "Las más baratas", color: "var(--blue)", values: gap.cheap, width: 2.5 }, { name: "Las más caras", color: "#e07fd3", values: gap.dear, width: 2.5 }];
  return (
    <Panel title="Cuánto tarda en cerrarse la diferencia" note={<>Qué queda, meses después, de lo que separa al modelo del precio. En todo el mercado, para el 20 % que hoy ve más barato y el 20 % más caro. <Tip text="Todo el mercado, con las empresas que siguen en la muestra. Parte de la diferencia se cierra porque se mueve el precio y parte porque cambian las cuentas o el propio modelo: no es una rentabilidad." /></>} action={<Legend series={series} />}>
      <LineChart x={gap.h} steps={gap.h.map((h) => (h % 12 ? (h === 0 || h % 6 ? "" : `${h} m`) : h === 0 ? "Hoy" : `${h / 12} ${h === 12 ? "año" : "años"}`))} zero height={230} series={series} format={(v) => spct(v, 0)} label="Diferencia con el modelo según los meses que pasan" />
      <p className="quiet">{c === e ? <>La mitad de la diferencia de {name} tarda {text(c)} en desaparecer.</> : <>La mitad de la diferencia de {name} tarda {text(c)} en desaparecer en las baratas y {text(e)} en las caras.</>}</p>
    </Panel>
  );
}

function YearHeat({ d, groups, whole }: { d: Market; groups: MarketGroup[]; whole: MarketGroup }) {
  const rows = useMemo(() => {
    const at = d.years.map((y) => d.months.flatMap((m, i) => (Math.floor(m / 100) === y ? [i] : [])));
    const mean = (v: (number | null)[], idx: number[]) => { const a = idx.map((i) => v[i]).filter((x): x is number => x != null); return a.length ? a.reduce((s, x) => s + Math.log(x), 0) / a.length : null; };
    const out = groups.map((g) => ({ name: g.name, values: at.map((idx) => { const a = mean(g.market, idx), b = mean(whole.market, idx.filter((i) => g.market[i] != null)); return a == null || b == null ? null : Math.expm1(a - b); }) }));
    const avg = (r: (typeof out)[0]) => { const v = r.values.filter((x): x is number => x != null); return v.reduce((s, x) => s + Math.log1p(x), 0) / v.length; };
    return out.length > 5 ? out.sort((a, b) => avg(b) - avg(a)) : out;
  }, [d, groups, whole]);
  return <Heat rows={rows} cols={d.years.map(String)} top={1} format={(v) => spct(v, 0)} label="Múltiplo de cada grupo frente al mercado por años" ticks={d.years.flatMap((y, i) => (y % 5 === 0 ? [{ i, t: String(y) }] : []))} />;
}

// ---- why two groups, or two periods, differ -----------------------------------------------------
interface Side { g: number; from: number; to: number }
const ALL = -1;
function Compare({ meta, d, whole, groups, name, first }: { meta: Meta; d: Market; whole: MarketGroup; groups: MarketGroup[]; name: string; first?: number }) {
  const y1 = d.years[d.years.length - 1], recent = Math.max(d.years[0], y1 - 4);
  const [a, setA] = useState<Side>({ g: first ?? ALL, from: recent, to: y1 });
  const [b, setB] = useState<Side>({ g: ALL, from: recent, to: y1 });
  const group = (s: Side) => (s.g === ALL ? whole : groups.find((g) => g.key === s.g) ?? whole);
  const sums = (s: Side) => {
    const rows = group(s).yearly.filter((r, i): r is number[] => r !== null && d.years[i] >= s.from && d.years[i] <= s.to);
    if (!rows.length) return null;
    const t = rows[0].map((_, i) => rows.reduce((q, r) => q + r[i], 0)), n = t[0], cats = t.slice(3).map((x) => x / n);
    return { model: t[1] / n, market: t[2] / n, parts: [t[1] / n - cats.reduce((q, x) => q + x, 0), ...cats] };
  };
  const A = sums(a), B = sums(b);
  const title = (s: Side) => `${s.g === ALL ? WHOLE : group(s).name}, ${s.from === s.to ? s.from : `${s.from}–${s.to}`}`;
  const Pick = ({ v, set, id }: { v: Side; set: (s: Side) => void; id: string }) => (
    <fieldset className="side-pick"><legend>{id}</legend>
      {groups.length > 0 && <select aria-label={`${id}: grupo`} value={v.g} onChange={(e) => set({ ...v, g: +e.target.value })}><option value={ALL}>{WHOLE}</option>{groups.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</select>}
      <div className="pair"><select aria-label={`${id}: desde`} value={v.from} onChange={(e) => set({ ...v, from: +e.target.value, to: Math.max(v.to, +e.target.value) })}>{d.years.map((y) => <option key={y}>{y}</option>)}</select>
        <select aria-label={`${id}: hasta`} value={v.to} onChange={(e) => set({ ...v, to: +e.target.value, from: Math.min(v.from, +e.target.value) })}>{d.years.map((y) => <option key={y}>{y}</option>)}</select></div>
    </fieldset>
  );
  let body = <p className="empty">No hay empresas suficientes en alguno de los dos lados. Prueba con más años.</p>;
  if (A && B) {
    const u = inMultiples(A.parts.map((p, i) => p - B.parts[i]), B.model);
    const rows = ["Nivel del mercado", ...meta.categories.map((c) => CATEGORY[c].label)].map((l, i) => ({ l, v: u[i], help: i ? CATEGORY[meta.categories[i - 1]].help : "Lo que pagaba el mercado esos años por una empresa media, sin mirar sus cuentas." })).sort((p, q) => Math.abs(q.v) - Math.abs(p.v));
    const most = Math.max(...rows.map((q) => Math.abs(q.v)), 1e-9), ma = Math.exp(A.model), mb = Math.exp(B.model), same = Math.abs(ma - mb) < 0.005;
    const main = rows.find((q) => q.v !== 0 && q.v > 0 === ma > mb);
    body = (
      <>
        <div className="versus"><div><small>{title(b)}</small><strong>{mult(mb)}</strong></div><span>{smult(ma - mb)}</span><div><small>{title(a)}</small><strong className="vio">{mult(ma)}</strong></div></div>
        {!same && main && <p className="versus-text">Lo que más pesa es <b>{lower(main.l)}</b>, con {smult(main.v)}. La diferencia total es {smult(ma - mb)}.</p>}
        <div className="diffs">{rows.filter((q) => Math.abs(q.v) >= 0.005 || q.l === main?.l).map((q) => <div key={q.l}><span title={q.help}>{q.l}</span><div className="mid"><i style={{ width: `${(Math.abs(q.v) / most) * 50}%`, [q.v >= 0 ? "left" : "right"]: "50%", background: q.v >= 0 ? "var(--blue)" : "var(--pink)" }} /></div><b className={q.v >= 0 ? "up" : "down"}>{smult(q.v)}</b></div>)}</div>
        <p className="quiet">Son los múltiplos típicos según el modelo (media geométrica). Lo que pagaba el mercado: {mult(Math.exp(B.market))} y {mult(Math.exp(A.market))}. El reparto suma exactamente la diferencia y describe al modelo, no prueba una causa.</p>
      </>
    );
  }
  return (
    <Panel title={`Por qué difiere el ${name}`} note="Compara dos grupos, o el mismo en dos épocas. Cada variable cuenta frente a la empresa media de su mes; lo que sube o baja para todas va en «Nivel del mercado».">
      <div className="compare"><div className="compare-pick">{Pick({ v: a, set: setA, id: "Este" })}{Pick({ v: b, set: setB, id: "Frente a" })}</div><div>{body}</div></div>
    </Panel>
  );
}

function Changes({ d, whole, groups, name }: { d: Market; whole: MarketGroup; groups: MarketGroup[]; name: string }) {
  const [k, setK] = useState(ALL);
  const g = k === ALL ? whole : groups.find((x) => x.key === k) ?? whole;
  const change = g.market.map((v, i) => (i && v != null && g.market[i - 1] != null ? v / g.market[i - 1]! - 1 : null));
  const big = change.map((v, i) => ({ v, i })).filter((q): q is { v: number; i: number } => q.v != null).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 4);
  return (
    <Panel title="Todos los cambios, mes a mes" note={<>Variación del {name} mediano, en %. Las mayores sacudidas: {big.map((q, i) => <span key={q.i}>{i > 0 && (i === big.length - 1 ? " y " : ", ")}{month(d.months[q.i], true)} ({spct(q.v, 0)})</span>)}.</>}
      action={groups.length > 0 ? <select aria-label="Grupo" className="auto" value={k} onChange={(e) => setK(+e.target.value)}><option value={ALL}>{WHOLE}</option>{groups.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select> : undefined}>
      <div className="tall"><MonthGrid months={d.months} values={change} /></div>
    </Panel>
  );
}
