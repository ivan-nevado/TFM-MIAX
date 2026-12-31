import { useState } from "react";
import { MULTIPLES, SECTOR_ES, VARIABLES } from "../engine/catalog.ts";
import { api, useLoad, type Meta, type Screen } from "../lib/api.ts";
import { month, mult, num, spct, unit, usd } from "../lib/format.ts";
import { Rows, useWidth } from "../ui/charts.tsx";
import { ModelTag, Loading, Panel, Problem, Seg, Tip, download, go } from "../ui/parts.tsx";
import { EVERYTHING, Filters, countFilters, toQuery, type Universe } from "./Filters.tsx";

const EXTRA = ["salesgrowth_an", "roe_wr", "opmad_wr"];
const HEAD: Record<string, string> = { salesgrowth_an: "Crecim. ventas", roe_wr: "ROE", opmad_wr: "Margen EBIT" };
/** Beyond four times its price, the usual cause is a wrong market value in the source, not a bargain. */
export const DOUBTFUL = 3;

export function Explore({ meta }: { meta: Meta }) {
  const last = meta.months[meta.months.length - 1];
  const [m, setM] = useState(last);
  const [u, setU] = useState<Universe>(() => {
    const q = new URLSearchParams(location.search), list = (k: string) => (q.get(k) ? [+q.get(k)!] : []);
    return { ...EVERYTHING, minCap: 300, sectors: list("sector"), industries: list("industria") };
  });
  const [t, setT] = useState(0);
  const [sort, setSort] = useState<{ by: string; asc: boolean }>({ by: "score", asc: false });
  const [page, setPage] = useState(0);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const body = { ...toQuery(u), month: m, sort: sort.by, asc: sort.asc, page, text };
  const key = JSON.stringify(body);
  const r = useLoad(key, (signal) => api<Screen>("/screen", { body, signal }), 220);
  const d = r.data, n = countFilters(u);
  const by = (k: string, asc = false) => { setSort((s) => (s.by === k ? { by: k, asc: !s.asc } : { by: k, asc })); setPage(0); };
  const Th = ({ k, children, help }: { k: string; children: string; help?: string }) => (
    <th scope="col" className="n" aria-sort={sort.by === k ? (sort.asc ? "ascending" : "descending") : undefined}><button type="button" onClick={() => by(k)}>{children}{sort.by === k ? (sort.asc ? " ↑" : " ↓") : ""}</button>{help && <Tip text={help} />}</th>
  );
  const years = [...new Set(meta.months.map((x) => Math.floor(x / 100)))].reverse();
  const pages = d ? Math.max(1, Math.ceil(d.total / 25)) : 1;
  return (
    <div className="split">
      <aside className={`side ${open ? "open" : ""}`}>
        <button type="button" className="ghost side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>Filtros{n > 0 && ` (${n})`}</button>
        <Panel title="Filtros"><Filters meta={meta} value={u} onChange={(x) => { setU(x); setPage(0); }} /></Panel>
      </aside>
      <div className="main-col">
        <header className="page-head">
          <div><h1>Explorar</h1><p>Todas las empresas de un mes, de la más barata a la más cara según el modelo.</p><ModelTag id={meta.model} /></div>
          <div className="inline">
            <label className="month-pick">Mes
              <span><select aria-label="Mes" value={m % 100} onChange={(e) => { const x = Math.floor(m / 100) * 100 + +e.target.value; setM(meta.months.includes(x) ? x : last); setPage(0); }}>{Array.from({ length: 12 }, (_, i) => i + 1).filter((k) => meta.months.includes(Math.floor(m / 100) * 100 + k)).map((k) => <option key={k} value={k}>{month(200000 + k, true).split(" ")[0]}</option>)}</select>
                <select aria-label="Año" value={Math.floor(m / 100)} onChange={(e) => { const y = +e.target.value * 100; setM(meta.months.includes(y + (m % 100)) ? y + (m % 100) : meta.months.filter((x) => Math.floor(x / 100) === +e.target.value).pop()!); setPage(0); }}>{years.map((y) => <option key={y}>{y}</option>)}</select></span>
            </label>
          </div>
        </header>
        {r.error && <Problem text={r.error} retry={r.retry} />}
        {!d && r.loading && <Loading text="Buscando empresas" />}
        {d && (
          <>
            <div className={`cards-2 ${r.loading ? "stale" : ""}`}>
              <Panel title="¿Barato o caro?" note={`Diferencia entre el valor del modelo y el de mercado, en las ${num(d.total)} empresas.`} action={<Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((x, i) => ({ v: i, t: x.name }))} />}><Hist counts={d.hist[t]} /></Panel>
              <Panel title="Por sector" note="Mediana de esa diferencia. Azul: el modelo ve barato el sector.">
                <Rows bars={[...d.bySector].sort((a, b) => (b.eps[t] ?? 0) - (a.eps[t] ?? 0)).map((s) => ({ label: SECTOR_ES[meta.sectors[s.sector]] ?? "", value: s.eps[t], color: (s.eps[t] ?? 0) >= 0 ? "var(--blue)" : "var(--pink)", note: `${s.n} empresas` }))} format={(v) => spct(v, 0)} />
              </Panel>
            </div>
            <Panel title={`${num(d.total)} empresas en ${month(d.month, true)}`} action={
              <div className="inline"><input aria-label="Buscar en la lista" placeholder="Buscar en la lista" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} />
                <button type="button" className="ghost" onClick={() => download(`explorar-${d.month}-pagina-${page + 1}.csv`, [["Empresa", "Ticker", "Sector", "Capitalización (M$)", ...MULTIPLES.flatMap((x) => [`${x.name} mercado`, `${x.name} modelo`, `${x.name} diferencia`]), ...EXTRA.map((e) => VARIABLES[e].label)], ...d.rows.map((f) => [f.name, f.ticker, SECTOR_ES[meta.sectors[f.sector]], f.cap, ...[0, 1, 2].flatMap((j) => [f.actual[j], f.model[j], f.eps[j]]), ...EXTRA.map((e) => (f[e] as number) ?? null)])])}>Exportar página</button></div>}>
              {d.total === 0 ? <p className="empty">Ninguna empresa cumple esos filtros. Prueba a relajar alguno.</p> : (
                <div className={`scroll ${r.loading ? "stale" : ""}`}>
                  <table className="data wide">
                    <thead><tr><th scope="col">Empresa</th><Th k="score" help="De 0 a 100. Media de su posición en los tres múltiplos: 100 es la más barata del grupo según el modelo.">Posición</Th><Th k="cap">Capitalización</Th>
                      <th scope="col" className="n">{MULTIPLES[t].name} mercado</th><th scope="col" className="n">Modelo</th><Th k={`eps${t}`}>Diferencia</Th>{EXTRA.map((e) => <Th key={e} k={e}>{HEAD[e]}</Th>)}</tr></thead>
                    <tbody>{d.rows.map((f) => (
                      <tr key={f.id} onClick={() => go(`/app/valorar?empresa=${encodeURIComponent(f.id)}&mes=${d.month}`)}>
                        <td><button type="button" className="text">{f.name}</button><small>{f.ticker && `${f.ticker} · `}{SECTOR_ES[meta.sectors[f.sector]]}</small></td>
                        <td className="n"><span className="sim"><i style={{ width: `${(f.score ?? 0) * 100}%` }} /></span>{f.score == null ? "–" : num(f.score * 100)}</td><td className="n">{usd(f.cap)}</td>
                        <td className="n">{mult(f.actual[t])}</td><td className="n">{mult(f.model[t])}</td><td className={`n ${f.eps[t] >= 0 ? "up" : "down"}`}>{f.eps[t] > DOUBTFUL ? <span className="doubt" title="Una diferencia así suele deberse a un dato de mercado erróneo. Compruébalo antes de fiarte.">Dato dudoso</span> : spct(f.eps[t], 0)}</td>
                        {EXTRA.map((e) => <td key={e} className="n">{f[e] == null ? "–" : unit(f[e] as number, VARIABLES[e].unit)}</td>)}
                      </tr>))}</tbody>
                  </table>
                </div>
              )}
              {pages > 1 && <nav className="pager" aria-label="Páginas"><button type="button" className="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {page + 1} de {pages}</span><button type="button" className="ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Siguiente</button></nav>}
            </Panel>
          </>
        )}
      </div>
    </div>
  );
}

function Hist({ counts }: { counts: number[] }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const h = 190, top = Math.max(...counts, 1), step = w / counts.length, X = (v: number) => ((v + 1) / 3) * w;
  return (
    <div ref={ref} style={{ height: h }}>
      {w > 0 && <svg width={w} height={h} role="img" aria-label="Reparto de las empresas según lo baratas o caras que las ve el modelo">
        {counts.map((c, i) => { const v = -1 + (i + 0.5) / 10, H = (c / top) * (h - 48); return <rect key={i} x={i * step + 1} width={Math.max(1, step - 2)} y={h - 28 - H} height={H} rx={2} fill={v >= 0 ? "var(--blue)" : "var(--pink)"}><title>{`${spct(-1 + i / 10, 0)} a ${spct(-0.9 + i / 10, 0)}: ${c} empresas`}</title></rect>; })}
        <line x1={0} x2={w} y1={h - 28} y2={h - 28} className="axis" /><line x1={X(0)} x2={X(0)} y1={16} y2={h - 28} className="mark" />
        <text x={X(0) - 8} y={12} textAnchor="end" className="tick">cara</text><text x={X(0) + 8} y={12} className="tick">barata</text>
        {[-0.5, 0, 0.5, 1, 1.5].map((v) => <text key={v} x={X(v)} y={h - 10} textAnchor="middle" className="tick">{v === 0 ? "0 %" : spct(v, 0)}</text>)}
      </svg>}
    </div>
  );
}
