import { useEffect, useRef, useState } from "react";
import { FF49_ES, FORM, SECTOR_ES } from "../engine/catalog.ts";
import { inputsFrom, type Company } from "../engine/company.ts";
import { TARGETS } from "../engine/model.ts";
import { ITEMS, fillBlanks, scales, type Accounts, type Item } from "../engine/ratios.ts";
import { api, cached, items, remove, useLoad, type Hit, type Meta, type Models, type Saved, type SecAccounts, type SecHit } from "../lib/api.ts";
import { day, month, num, parse } from "../lib/format.ts";
import { ModelTag, Loading, Panel, Problem, Seg, Tip, download, go, toast } from "../ui/parts.tsx";

/** What the user typed, kept as text so half-written numbers survive. */
export interface Draft { name: string; industry: number; market: string; beta: string; period: string; now: Record<string, string>; before: Record<string, string>; unit: 1 | 1000 }
const EMPTY: Draft = { name: "", industry: 0, market: "", beta: "", period: "", now: {}, before: {}, unit: 1 };
const FIELDS = FORM.flatMap((g) => g.fields);
const NEEDED = FIELDS.filter((f) => f.need).map((f) => f.id);

// Fama-French 49 -> the panel's economic sector, for the reference ranges
const TRBC: Record<string, number[]> = {
  "Basic Materials": [14, 19, 20, 27, 28, 39, 40], Energy: [29, 30], Utilities: [31], Healthcare: [11, 12, 13], Technology: [32, 35, 36, 37, 38], Financials: [45, 46, 48], "Real Estate": [47],
  "Consumer Non-Cyclicals": [1, 2, 3, 4, 5, 9], "Consumer Cyclicals": [6, 7, 8, 10, 15, 16, 18, 23, 43, 44], Industrials: [17, 21, 22, 24, 25, 26, 34, 41, 42],
};
export const sectorOf = (industry: number, meta: Meta) => {
  const s = Object.entries(TRBC).find(([, v]) => v.includes(industry))?.[0];
  return s ? meta.sectors.indexOf(s) : -1;
};

export async function latestModels(meta: Meta): Promise<{ month: number; models: Company["models"] }> {
  const m = meta.months[meta.months.length - 1];
  const all = await Promise.all([0, 1, 2, 3, 4].map((k) => cached<Models>(`/models/${m}/${k}`)));
  return { month: m, models: TARGETS.map((t) => all.map((a) => a[t])) };
}

export async function fromAccounts(meta: Meta, d: { source: "sec" | "propia"; name: string; industry: number; financial: boolean; now: Accounts; before: Accounts; market: number; beta: number; period: string }): Promise<Company> {
  const { month: m, models } = await latestModels(meta);
  const s = scales(fillBlanks(d.now));
  return {
    ...d, sector: sectorOf(d.industry, meta), month: m, models,
    x: inputsFrom(meta.features, d.now, d.before, d.industry, d.financial, d.beta), scale: { ...s, D: Number.isFinite(s.D) ? s.D : 0 },
  };
}
const isFinancial = (industry: number) => industry >= 45 && industry <= 48;

export function Start({ meta, onOpen }: { meta: Meta; onOpen: (c: Company) => void }) {
  const [way, setWay] = useState<"base" | "sec" | "propia">("base");
  const saved = useLoad("items", items);
  const mine = (saved.data ?? []).filter((s) => s.kind === "valoracion");
  return (
    <div className="start">
      <div className="start-head">
        <h1>¿Qué empresa quieres valorar?</h1>
        <p>El modelo compara sus cuentas con las de cientos de empresas cotizadas y te dice qué múltiplo le corresponde y por qué.</p>
        <ModelTag id={meta.model} />
        <div className="ways" role="tablist" aria-label="De dónde salen las cuentas">
          {([["base", "Empresa de la base", `${num(meta.firms)} cotizadas de EE. UU., con su historia`], ["sec", "Cotizada hoy", "Últimas cuentas anuales presentadas a la SEC"], ["propia", "Mis propias cuentas", "Escríbelas o súbelas en un archivo"]] as const).map(([k, t, s]) => (
            <button key={k} type="button" role="tab" aria-selected={way === k} className={`way way-${k}`} onClick={() => setWay(k)}><strong>{t}</strong><span>{s}</span></button>
          ))}
        </div>
      </div>
      {way === "base" && <SearchBase meta={meta} />}
      {way === "sec" && <SearchSec meta={meta} onOpen={onOpen} />}
      {way === "propia" && <Own meta={meta} onOpen={onOpen} />}
      {mine.length > 0 && (
        <Panel title="Guardadas">
          <ul className="saved">
            {mine.map((s) => (
              <li key={s.key}>
                <button type="button" className="row-link" onClick={() => go(`/app/valorar?guardada=${s.key}`)}><strong>{s.name}</strong><span>{new Date(s.saved * 1000).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</span></button>
                <button type="button" className="icon" aria-label={`Borrar ${s.name}`} onClick={() => remove(s.key).then(() => { saved.retry(); toast("Valoración borrada"); }, (e: Error) => toast(e.message))}>×</button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function useDebounced(v: string, ms: number) {
  const [d, set] = useState(v);
  useEffect(() => { const id = setTimeout(() => set(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

const EXAMPLES = [["KO.N", "Coca-Cola"], ["AAPL.OQ", "Apple"], ["NVDA.OQ", "NVIDIA"], ["DIS.N", "Disney"], ["NKE.N", "Nike"]] as const;

function SearchBase({ meta }: { meta: Meta }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const text = useDebounced(q.trim(), 160);
  const r = useLoad(text ? text : null, (signal) => api<Hit[]>(`/firms?q=${encodeURIComponent(text)}`, { signal }));
  const hits = text ? r.data ?? [] : [];
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  const open = (h: Hit) => go(`/app/valorar?empresa=${encodeURIComponent(h.id)}`);
  return (
    <Panel className="search-panel">
      <label htmlFor="q">Nombre o ticker</label>
      <input id="q" ref={box} className="big" value={q} placeholder="Por ejemplo, Apple o KO" autoComplete="off" role="combobox" aria-expanded={hits.length > 0} aria-controls="hits"
        onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          if (e.key === "Enter" && hits[at]) open(hits[at]);
        }} />
      {!q && <div className="chips examples"><span>Prueba con</span>{EXAMPLES.map(([id, n]) => <button key={id} type="button" className="chip" onClick={() => go(`/app/valorar?empresa=${encodeURIComponent(id)}`)}>{n}</button>)}</div>}
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {hits.length > 0 && (
        <ul id="hits" className="hits" role="listbox">
          {hits.map((h, i) => (
            <li key={h.id} role="option" aria-selected={i === at}>
              <button type="button" onMouseEnter={() => setAt(i)} onClick={() => open(h)}>
                <strong>{h.name}</strong><em>{h.ticker}</em><span>{SECTOR_ES[meta.sectors[h.sector]] ?? meta.sectors[h.sector]}</span><span>{month(h.from)} a {month(h.to)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {text && !r.loading && !r.error && hits.length === 0 && <p className="quiet">Ninguna empresa de la base coincide con «{text}». Si cotiza hoy en EE. UU., prueba con «Cotizada hoy».</p>}
      {!text && <p className="quiet">Datos de {month(meta.months[0], true)} a {month(meta.months[meta.months.length - 1], true)}. ¿Sin una empresa en mente? <button type="button" className="text" onClick={() => go("/app/explorar")}>Mira las más baratas y caras según el modelo</button>.</p>}
    </Panel>
  );
}

function SearchSec({ meta, onOpen }: { meta: Meta; onOpen: (c: Company) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SecHit[] | null>(null);
  const [found, setFound] = useState<SecAccounts | null>(null);
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(""); try { await f(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const load = (h: SecHit) => run(async () => { const a = await api<SecAccounts>(`/sec/${h.cik}`);
    setFound({ ...a, name: a.name === a.name.toUpperCase() ? a.name.toLowerCase().replace(/(^|[\s.&/-])\p{L}/gu, (c) => c.toUpperCase()) : a.name }); setHits(null); });
  const search = () => run(async () => {
    setFound(null);
    const r = await api<SecHit[]>(`/sec?q=${encodeURIComponent(q)}`);
    if (r.length === 1) await load(r[0]);
    else if (!r.length) throw new Error(`La SEC no tiene ninguna empresa que coincida con «${q}».`);
    else setHits(r);
  });
  const p = parse(price);
  return (
    <Panel className="search-panel">
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) void search(); }}>
        <label htmlFor="sec">Ticker, nombre o número CIK <Tip text="El CIK es el número con el que la SEC identifica a cada empresa. Aparece en su ficha de sec.gov; el de Coca-Cola, por ejemplo, es 21344." /></label>
        <div className="inline"><input id="sec" className="big" value={q} placeholder="Por ejemplo, 21344" autoComplete="off" onChange={(e) => setQ(e.target.value)} /><button className="primary" disabled={busy || !q.trim()}>Buscar</button></div>
      </form>
      {busy && <Loading text="Consultando la SEC" />}
      {error && <Problem text={error} />}
      {hits && <ul className="hits">{hits.map((h) => <li key={h.cik}><button type="button" onClick={() => void load(h)}><strong>{h.name}</strong><em>{h.ticker}</em></button></li>)}</ul>}
      {found && !busy && (
        <div className="found">
          <h3>{found.name}</h3>
          <p>Cuentas anuales a {day(found.period)} y a {day(found.previousPeriod)}. {Object.keys(found.now).length} partidas encontradas. Sector: {FF49_ES[found.industry] || "sin clasificar"}. <a href={found.source} target="_blank" rel="noreferrer">Ver en la SEC</a></p>
          <div className="inline end">
            <div><label htmlFor="price">Precio de la acción en dólares (opcional)</label><input id="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Para compararla con el mercado" /></div>
            <button type="button" className="primary" disabled={busy || (price !== "" && !Number.isFinite(p))}
              onClick={() => run(async () => onOpen(await fromAccounts(meta, { source: "sec", name: found.name, industry: found.industry, financial: found.financial, now: found.now as Accounts, before: found.before as Accounts, market: found.shares && p > 0 ? found.shares * p : NaN, beta: NaN, period: found.period })))}>
              Valorar
            </button>
          </div>
          {found.shares == null && <p className="quiet">La SEC no publica su número de acciones, así que no podremos compararla con el mercado.</p>}
          <p className="quiet">El modelo se entrenó con precios de {month(meta.months[meta.months.length - 1], true)}: responde a cuánto valdrían estas cuentas con los múltiplos de entonces.</p>
        </div>
      )}
    </Panel>
  );
}

const EXAMPLE: Draft = {
  name: "Ejemplo Industrial, S. A.", industry: 21, market: "", beta: "", period: "2025", unit: 1,
  now: { sale: "820", ebit: "98", ib: "64", at: "910", ceq: "430", lt: "480", dltt: "210", dlc: "35", cogs: "530", xsga: "160", xrd: "18", dp: "32", xint: "13", pi: "85", txt: "21", che: "74", act: "390", rect: "150", invt: "128", ppent: "260", lct: "205", ap: "88", ocf: "101", capx: "46", dv: "18" },
  before: { sale: "760", ebit: "85", ib: "54", at: "860", ceq: "392", lt: "468", dltt: "220", dlc: "30", cogs: "497", xsga: "151", xrd: "16", dp: "30", xint: "14", pi: "71", txt: "17", che: "61", act: "362", rect: "141", invt: "122", ppent: "248", lct: "196", ap: "84", ocf: "88", capx: "41", dv: "15" },
};

/** Reads "partida;este año;año anterior" from a CSV or from cells pasted from a spreadsheet. */
export function readTable(text: string): { now: Record<string, string>; before: Record<string, string>; unknown: string[] } {
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const names = new Map<string, string>();
  for (const f of FIELDS) { names.set(norm(f.label), f.id); names.set(f.id, f.id); names.set(norm(f.label.replace(/\(.*\)/, "")), f.id); }
  const out = { now: {} as Record<string, string>, before: {} as Record<string, string>, unknown: [] as string[] };
  for (const line of text.replace(/^\ufeff/, "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const sep = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
    const [name, a = "", b = ""] = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const id = names.get(norm(name)) ?? names.get(name);
    if (!id) { if (Number.isFinite(parse(a))) out.unknown.push(name); continue; }
    if (Number.isFinite(parse(a))) out.now[id] = a;
    if (Number.isFinite(parse(b))) out.before[id] = b;
  }
  return out;
}

function Own({ meta, onOpen }: { meta: Meta; onOpen: (c: Company) => void }) {
  const [d, setD] = useState<Draft>(() => { try { return { ...EMPTY, ...JSON.parse(sessionStorage.getItem("relval.borrador") ?? "{}") }; } catch { return EMPTY; } });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { try { sessionStorage.setItem("relval.borrador", JSON.stringify(d)); } catch { /* not kept */ } }, [d]);
  const set = (k: "now" | "before", id: string, v: string) => setD((s) => ({ ...s, [k]: { ...s[k], [id]: v } }));
  const filled = FIELDS.filter((f) => Number.isFinite(parse(d.now[f.id] ?? ""))).length;
  const missing = NEEDED.filter((id) => !Number.isFinite(parse(d.now[id] ?? "")));
  const hasBefore = Object.values(d.before).some((v) => Number.isFinite(parse(v)));

  const load = (text: string) => {
    const t = readTable(text), n = Object.keys(t.now).length;
    if (!n) { setError("No reconozco ninguna partida en ese texto. Descarga la plantilla para ver los nombres que espera."); return; }
    setD((s) => ({ ...s, now: { ...s.now, ...t.now }, before: { ...s.before, ...t.before } }));
    setError(t.unknown.length ? `He cargado ${n} partidas. No he reconocido: ${t.unknown.slice(0, 5).join(", ")}${t.unknown.length > 5 ? "…" : ""}.` : "");
    if (!t.unknown.length) toast(`${n} partidas cargadas`);
  };
  const submit = async () => {
    setTried(true);
    const bad = FIELDS.find((f) => [d.now[f.id], d.before[f.id]].some((v) => v?.trim() && !Number.isFinite(parse(v))));
    if (bad) { setError(`«${bad.label}» no es un número.`); return; }
    if (missing.length) { setError(`Faltan ${missing.length} datos imprescindibles: ${missing.map((id) => FIELDS.find((f) => f.id === id)!.label.toLowerCase()).join(", ")}.`); return; }
    const read = (r: Record<string, string>): Accounts => {
      const a: Accounts = {};
      for (const k of ITEMS) { const v = parse(r[k] ?? ""); if (Number.isFinite(v)) a[k as Item] = v * d.unit; }
      return a;
    };
    const now = read(d.now);
    if (now.at! <= 0 || now.sale! <= 0) { setError("Las ventas y los activos deben ser mayores que cero."); return; }
    if (now.ceq! <= 0) { setError("Con fondos propios negativos el precio sobre valor contable no tiene sentido, y el modelo no se entrenó con empresas así."); return; }
    const gap = Math.abs(now.at! - now.ceq! - now.lt!) / now.at!;
    if (gap > 0.15) { setError(`El balance no cuadra: activos ${now.at}, pasivo más fondos propios ${now.lt! + now.ceq!}. Revísalo antes de seguir.`); return; }
    setBusy(true); setError("");
    try {
      onOpen(await fromAccounts(meta, { source: "propia", name: d.name.trim() || "Mi empresa", industry: d.industry, financial: isFinancial(d.industry), now, before: read(d.before), market: parse(d.market) * d.unit, beta: parse(d.beta), period: d.period.trim() }));
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Panel className="own">
      <div className="own-tools">
        <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void e.dataTransfer.files[0]?.text().then(load); }}
          onPaste={(e) => { e.preventDefault(); load(e.clipboardData.getData("text")); }} tabIndex={0} role="group" aria-label="Cargar cuentas desde un archivo">
          <strong>Trae las cuentas de tu hoja de cálculo</strong>
          <span>Arrastra un CSV, o haz clic aquí y pega las celdas: nombre, este año y el anterior.</span>
          <div>
            <button type="button" className="ghost" onClick={() => file.current?.click()}>Elegir archivo</button>
            <button type="button" className="text" onClick={() => download("plantilla-cuentas.csv", [["Partida", "Este año", "Año anterior"], ...FIELDS.map((f) => [f.label, d.now[f.id] ?? "", d.before[f.id] ?? ""])])}>Descargar plantilla</button>
            <button type="button" className="text" onClick={() => setD(EXAMPLE)}>Rellenar con un ejemplo</button>
          </div>
          <input ref={file} type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => { void e.target.files?.[0]?.text().then(load); e.target.value = ""; }} />
        </div>
        <div className="fill"><strong>{filled}<small> de {FIELDS.length} partidas</small></strong><div className="track"><i style={{ width: `${(filled / FIELDS.length) * 100}%` }} /></div>
          <p>{missing.length ? `Faltan ${missing.length} imprescindibles.` : hasBefore ? "Lo que dejes vacío no se inventa: el modelo lo trata como dato desconocido." : "Añade el año anterior para que el modelo vea el crecimiento."}</p></div>
      </div>
      <div className="own-id">
        <div><label htmlFor="n">Nombre</label><input id="n" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Nombre de la empresa" /></div>
        <div><label htmlFor="i">Sector</label><select id="i" value={d.industry} onChange={(e) => setD({ ...d, industry: +e.target.value })}><option value={0}>Prefiero no indicarlo</option>{FF49_ES.map((t, i) => ({ t, i })).slice(1).sort((a, b) => a.t.localeCompare(b.t, "es")).map(({ t, i }) => <option key={i} value={i}>{t}</option>)}</select></div>
        <div><label htmlFor="m">Valor en bolsa o de una oferta <Tip text="Opcional. Lo que se paga hoy por todas las acciones. Sirve para comparar con lo que dice el modelo; no influye en su respuesta." /></label><input id="m" inputMode="decimal" value={d.market} onChange={(e) => setD({ ...d, market: e.target.value })} placeholder="Opcional" /></div>
        <div><label htmlFor="b">Beta <Tip text="Opcional. Cuánto se mueve la acción cuando se mueve el mercado. Si la empresa no cotiza, déjala vacía." /></label><input id="b" inputMode="decimal" value={d.beta} onChange={(e) => setD({ ...d, beta: e.target.value })} placeholder="Opcional" /></div>
        <div><span className="label">Importes en</span><Seg label="Unidad de los importes" value={d.unit} onChange={(unit) => setD({ ...d, unit })} options={[{ v: 1, t: "Millones de $" }, { v: 1000, t: "Miles de millones" }]} /></div>
      </div>
      <div className="own-grid">
        {FORM.map((g) => (
          <fieldset key={g.title}>
            <legend>{g.title}</legend>
            <div className="two-head"><span>Este año</span><span>Año anterior</span></div>
            {g.fields.map((f) => (
              <div key={f.id} className="two">
                <label htmlFor={`now-${f.id}`}>{f.label}{f.need && <em aria-label="imprescindible"> *</em>}<small>{f.help}</small></label>
                <input id={`now-${f.id}`} inputMode="decimal" aria-invalid={tried && f.need && missing.includes(f.id)} value={d.now[f.id] ?? ""} onChange={(e) => set("now", f.id, e.target.value)} />
                <input aria-label={`${f.label}, año anterior`} inputMode="decimal" value={d.before[f.id] ?? ""} onChange={(e) => set("before", f.id, e.target.value)} />
              </div>
            ))}
          </fieldset>
        ))}
      </div>
      {error && <Problem text={error} />}
      <div className="own-go"><button type="button" className="primary" disabled={busy} onClick={() => void submit()}>{busy ? "Calculando" : "Valorar la empresa"}</button><button type="button" className="text" onClick={() => { setD(EMPTY); setError(""); setTried(false); }}>Vaciar</button></div>
    </Panel>
  );
}

export type SavedValuation = Saved<{ company: Omit<Company, "models">; edits: import("../engine/company.ts").Edits }>;
