import { useState } from "react";
import { FF49_ES, SECTOR_ES, VARIABLES } from "../engine/catalog.ts";
import { api, type Hit, type Meta } from "../lib/api.ts";
import { num, parse } from "../lib/format.ts";
import { Range2, Seg, Tip } from "../ui/parts.tsx";

export interface VarFilter { var: string; mode: "pct" | "abs"; min: number | null; max: number | null }
export interface Universe {
  sectors: number[]; industries: number[]; exchanges: number[]; minCap: number | null; maxCap: number | null; filters: VarFilter[];
  only: { id: string; name: string }[]; exclude: { id: string; name: string }[];
}
export const EVERYTHING: Universe = { sectors: [], industries: [], exchanges: [], minCap: null, maxCap: null, filters: [], only: [], exclude: [] };
export const toQuery = (u: Universe) => ({ ...u, only: u.only.map((f) => f.id), exclude: u.exclude.map((f) => f.id) });
export const countFilters = (u: Universe) => u.sectors.length + u.industries.length + u.exchanges.length + u.filters.length + (u.minCap ? 1 : 0) + (u.maxCap ? 1 : 0) + u.only.length + u.exclude.length;

const toggle = (a: number[], v: number) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
/** Extremes of the absolute filters' sliders, wide enough for nearly every firm. */
const LIMITS: Record<string, [number, number, number]> = {
  salesgrowth_an: [-0.5, 1, 0.01], assetgrowth_an: [-0.5, 1, 0.01], roe_wr: [-0.5, 0.6, 0.01], roa_wr: [-0.3, 0.5, 0.01], opmad_wr: [-0.5, 0.6, 0.01], gpm_wr: [0, 1, 0.01], rd_sale_wr: [0, 0.5, 0.01],
  debt_at_wr: [0, 1, 0.01], debt_ebitda_wr: [0, 10, 0.1], intcov_ratio_wr: [-5, 50, 0.5], curr_ratio_wr: [0, 6, 0.1], assetturnover_an: [0, 3, 0.05], dpr_wr: [0, 1.5, 0.01], CAPMbeta: [-0.5, 3, 0.05],
};

export function Filters({ meta, value, onChange }: { meta: Meta; value: Universe; onChange: (u: Universe) => void }) {
  const set = (p: Partial<Universe>) => onChange({ ...value, ...p });
  const caps = [null, 100, 300, 1000, 2000, 5000, 10000, 50000, 100000];
  const capName = (v: number | null, none: string) => (v == null ? none : v >= 1000 ? `${num(v / 1000)} mil M$` : `${v} M$`);
  return (
    <div className="filters">
      <div className="f-block">
        <h3>Sector</h3>
        <div className="chips">{meta.sectors.map((s, i) => <button key={s} type="button" className="chip" aria-pressed={value.sectors.includes(i)} onClick={() => set({ sectors: toggle(value.sectors, i) })}>{SECTOR_ES[s] ?? s}</button>)}</div>
        <label htmlFor="ind">Industria concreta</label>
        <select id="ind" value="" onChange={(e) => e.target.value && set({ industries: toggle(value.industries, +e.target.value) })}>
          <option value="">Añadir una industria</option>
          {Object.keys(meta.industries).map(Number).filter((i) => !value.industries.includes(i)).sort((a, b) => FF49_ES[a].localeCompare(FF49_ES[b], "es")).map((i) => <option key={i} value={i}>{FF49_ES[i]}</option>)}
        </select>
        {value.industries.length > 0 && <div className="chips">{value.industries.map((i) => <button key={i} type="button" className="chip" aria-pressed="true" onClick={() => set({ industries: toggle(value.industries, i) })}>{FF49_ES[i]} ×</button>)}</div>}
      </div>
      <div className="f-block">
        <h3>Tamaño y bolsa</h3>
        <div className="pair">
          <div><label htmlFor="cmin">Capitalización desde</label><select id="cmin" value={value.minCap ?? ""} onChange={(e) => set({ minCap: e.target.value ? +e.target.value : null })}>{caps.map((c) => <option key={String(c)} value={c ?? ""}>{capName(c, "Sin mínimo")}</option>)}</select></div>
          <div><label htmlFor="cmax">hasta</label><select id="cmax" value={value.maxCap ?? ""} onChange={(e) => set({ maxCap: e.target.value ? +e.target.value : null })}>{caps.map((c) => <option key={String(c)} value={c ?? ""}>{capName(c, "Sin máximo")}</option>)}</select></div>
        </div>
        <div className="chips">{meta.exchanges.map((s, i) => <button key={s} type="button" className="chip" aria-pressed={value.exchanges.includes(i)} onClick={() => set({ exchanges: toggle(value.exchanges, i) })}>{s}</button>)}</div>
        <p className="quiet">País: solo hay empresas de Estados Unidos en la base.</p>
      </div>
      <div className="f-block">
        <h3>Cuentas <Tip text="Por posición compara cada empresa con las demás del mismo mes: «del 70 al 100 %» es el 30 % con el valor más alto. Por valor usa el número tal cual." /></h3>
        {value.filters.map((f, i) => {
          const L = LIMITS[f.var], V = VARIABLES[f.var], [lo, hi, step] = f.mode === "pct" ? [0, 100, 5] : L;
          const upd = (p: Partial<VarFilter>) => set({ filters: value.filters.map((g, k) => (k === i ? { ...g, ...p } : g)) });
          const show = (v: number) => (f.mode === "pct" ? `${v} %` : V.unit === "pct" ? `${num(v * 100)} %` : num(v, 1));
          return (
            <div key={f.var} className="vf">
              <header><strong>{V.label}</strong><Seg label="Tipo de filtro" value={f.mode} onChange={(mode) => upd({ mode, min: null, max: null })} options={[{ v: "pct", t: "Posición" }, { v: "abs", t: "Valor" }]} /><button type="button" className="icon" aria-label={`Quitar ${V.label}`} onClick={() => set({ filters: value.filters.filter((_, k) => k !== i) })}>×</button></header>
              <Range2 label={V.label} min={lo} max={hi} step={step} value={[f.min ?? lo, f.max ?? hi]} format={show} onChange={([a, b]) => upd({ min: a <= lo ? null : a, max: b >= hi ? null : b })} />
            </div>
          );
        })}
        <select aria-label="Añadir un filtro de cuentas" value="" onChange={(e) => e.target.value && set({ filters: [...value.filters, { var: e.target.value, mode: "pct", min: null, max: null }] })}>
          <option value="">Añadir una variable</option>
          {meta.filters.filter((v) => !value.filters.some((f) => f.var === v)).map((v) => <option key={v} value={v}>{VARIABLES[v].label}</option>)}
        </select>
      </div>
      <div className="f-block">
        <h3>Empresas concretas</h3>
        <FirmList label="Solo estas" value={value.only} onChange={(only) => set({ only })} />
        <FirmList label="Sin estas" value={value.exclude} onChange={(exclude) => set({ exclude })} />
      </div>
      {countFilters(value) > 0 && <button type="button" className="text" onClick={() => onChange(EVERYTHING)}>Quitar todos los filtros</button>}
    </div>
  );
}

function FirmList({ label, value, onChange }: { label: string; value: { id: string; name: string }[]; onChange: (v: { id: string; name: string }[]) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const search = (t: string) => { setQ(t); if (t.trim().length < 2) setHits([]); else void api<Hit[]>(`/firms?q=${encodeURIComponent(t.trim())}`).then(setHits, () => setHits([])); };
  return (
    <div className="firm-list">
      <input aria-label={label} placeholder={label} value={q} onChange={(e) => search(e.target.value)} />
      {q && hits.length > 0 && <ul className="hits small">{hits.slice(0, 5).map((h) => <li key={h.id}><button type="button" onClick={() => { if (!value.some((v) => v.id === h.id)) onChange([...value, { id: h.id, name: h.name }]); setQ(""); setHits([]); }}><strong>{h.name}</strong><em>{h.ticker}</em></button></li>)}</ul>}
      {value.length > 0 && <div className="chips">{value.map((f) => <button key={f.id} type="button" className="chip" aria-pressed="true" onClick={() => onChange(value.filter((v) => v.id !== f.id))}>{f.name} ×</button>)}</div>}
    </div>
  );
}

export function CostInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null);
  const done = () => { if (t !== null) { const v = parse(t); if (Number.isFinite(v)) onChange(Math.max(0, Math.min(5, v)) * 100); setT(null); } };
  return <input id="cost" inputMode="decimal" value={t ?? num(value / 100, 2)} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />;
}
