import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY, FF49_ES, FORM, ITEM_LABEL, MULTIPLES, SECTOR_ES, TWIN, VARIABLES, twinsOf } from "../engine/catalog.ts";
import { NO_EDITS, accountsOf, countEdits, curve, editedInputs, equityOf, marketMultiple, percentile, quickEquity, rangeOf, valueAll, type Company, type Edits, type Valuation } from "../engine/company.ts";
import { LEVERS, leverRanges, positionOf, search, usable, valueAt, type Answer, type Lever, type LeverRange, type Positions } from "../engine/levers.ts";
import type { Item } from "../engine/ratios.ts";
import { api, cached, newKey, save, useLoad, type Firm, type Meta, type Peer, type Reference } from "../lib/api.ts";
import { mult, month, num, parse, pct, smult, spct, unit, usd } from "../lib/format.ts";
import { Heat, Legend, LineChart, useWidth } from "../ui/charts.tsx";
import { Dialog, ModelTag, Panel, Problem, Seg, Tip, download, go, toast } from "../ui/parts.tsx";

const UP = "var(--blue)", DOWN = "var(--pink)";
const nameOf = (id: string) => VARIABLES[id].label;
const lower = (s: string) => (/^[A-Z]{2,}|^I\+D|^P\//.test(s) ? s : s[0].toLowerCase() + s.slice(1));

export function Workbench({ meta, company, firm, start, onMonth }: { meta: Meta; company: Company; firm?: Firm; start?: Edits; onMonth?: (m: number) => void }) {
  const [t, setT] = useState(0);
  const [edits, setEdits] = useState<Edits>(start ?? NO_EDITS);
  const [mode, setMode] = useState<"vars" | "items" | "levers">("vars");
  const [saving, setSaving] = useState(false);
  const F = meta.features;
  const M = MULTIPLES[t];

  const original = useMemo(() => valueAll(company, company.x, company.scale), [company]);
  const now = useMemo(() => editedInputs(company, F, edits), [company, F, edits]);
  const current = useMemo(() => valueAll(company, now.x, now.scale), [company, now]);
  const ref = useLoad(`${company.month}-${company.sector}-${company.industry}`, () => cached<Reference>(`/reference/${company.month}?sector=${company.sector}&industry=${company.industry || 0}`));
  const n = countEdits(edits);
  const v = current[t], v0 = original[t];
  const market = marketMultiple(company, t, now.scale), market0 = marketMultiple(company, t);

  const best = useMemo(() => {
    let id = "", top = 0;
    F.forEach((f, i) => { if (f !== "industry" && !TWIN[f] && Number.isFinite(company.x[i]) && VARIABLES[f].cat !== "Size" && Math.abs(v0.phi[i]) > top) { top = Math.abs(v0.phi[i]); id = f; } });
    return id;
  }, [F, v0, company]);
  const [picked, setPicked] = useState<string | null>(null);
  const id = picked ?? best;
  const pick = (f: string) => {
    setPicked(f); setMode("vars");
    if (window.innerWidth < 1080) document.getElementById("probar")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const setVar = (f: string, value: number | null) => setEdits((e) => {
    const vars = { ...e.vars };
    if (value === null || Object.is(value, company.x[F.indexOf(f)])) delete vars[f]; else vars[f] = value;
    return { ...e, vars };
  });

  const exportCsv = () => download(`${company.name.replace(/[^\wáéíóúñ]+/gi, "-")}-${company.month}.csv`, [
    ["Empresa", company.name], ["Cuentas", company.period], ["Modelo", month(company.month, true)], [],
    ["Múltiplo", "Mercado", "Modelo", "Con cambios", "Valor del capital según el modelo (M$)"],
    ...MULTIPLES.map((m, j) => [m.name, marketMultiple(company, j) || null, original[j].multiple, current[j].multiple, current[j].equity] as (string | number)[]), [],
    ["Categoría", "Variable", "Valor", "Valor con cambios", ...MULTIPLES.map((m) => `Aporta a ${m.name}`)],
    ...F.map((f, i) => [CATEGORY[VARIABLES[f].cat].label, nameOf(f), Number.isFinite(company.x[i]) ? company.x[i] : null, Number.isFinite(now.x[i]) ? now.x[i] : null, ...current.map((c) => c.units[i])]),
  ]);

  return (
    <div className="bench">
      <header className="bench-head">
        <div>
          <button type="button" className="text back" onClick={() => go("/app/valorar")}>Valorar otra empresa</button>
          <h1>{company.name}</h1>
          <p>
            {firm?.ticker && <b>{firm.ticker}</b>}
            <span>{company.sector >= 0 ? SECTOR_ES[meta.sectors[company.sector]] : "Sector sin indicar"}{company.industry > 0 && ` · ${FF49_ES[company.industry]}`}</span>
            <span>{company.period ? `Cuentas de ${/^\d{4}-\d\d/.test(company.period) ? month(+company.period.slice(0, 4) * 100 + +company.period.slice(5, 7), true) : company.period}` : "Cuentas propias"}</span>
          </p>
          <ModelTag id={meta.model} />
        </div>
        <div className="bench-actions">
          {firm && onMonth && (
            <label className="month-pick">Valorar en
              <select value={company.month} onChange={(e) => onMonth(+e.target.value)}>{[...firm.months].reverse().map((m) => <option key={m} value={m}>{month(m, true)}</option>)}</select>
            </label>
          )}
          <button type="button" className="ghost" onClick={exportCsv}>Exportar</button>
          <button type="button" className="ghost" onClick={() => setSaving(true)}>Guardar</button>
        </div>
      </header>

      <Verdict {...{ meta, company, t, setT, current, original, market, market0, n, scale: now.scale, refData: ref.data, reset: () => setEdits(NO_EDITS) }} />

      <div className="bench-cols">
        <Why {...{ meta, v, v0, t, n, x: now.x, x0: company.x, picked: mode === "vars" ? id : null, onPick: pick, edits, moved: now.moved }} />
        <aside id="probar" className="try">
          <Panel title="Prueba cambios" action={<Seg label="Qué quieres cambiar" value={mode} onChange={setMode} options={[{ v: "vars", t: "Variables" }, { v: "items", t: "Cuentas" }, { v: "levers", t: "Decisiones" }]} />}>
            {ref.error && <Problem text={ref.error} retry={ref.retry} />}
            {mode === "vars"
              ? <Adjust {...{ meta, company, id, x: now.x, v, v0, t, refData: ref.data, setVar, onPick: pick }} />
              : mode === "levers" ? <Decisions {...{ company, F, edits, setEdits, t, v, v0, refData: ref.data }} />
              : <EditAccounts {...{ company, edits, setEdits, moved: now.moved.length, v, v0, name: M.name }} />}
            <Changes {...{ edits, company, F, setEdits, v, v0, name: M.name, onPick: pick }} />
          </Panel>
        </aside>
      </div>

      <div className="bench-more">
        {firm && firm.months.length > 1 && <div><History {...{ firm, t, month: company.month, onMonth }} />{firm.months.length > 11 && <Weights {...{ meta, firm, t, month: company.month, onMonth }} />}</div>}
        <Peers {...{ meta, company, t, v }} />
      </div>
      {saving && <SaveDialog onClose={() => setSaving(false)} name={company.name} onSave={async (name) => {
        const { models: _m, ...rest } = company;
        await save(newKey("valoracion"), "valoracion", name, { company: company.source === "base" ? { source: "base", id: company.id, month: company.month } : rest, edits });
        toast("Valoración guardada");
      }} />}
    </div>
  );
}

// ---- the answer ---------------------------------------------------------------------------
function band(meta: Meta, c: Company, t: number, cap: number) {
  const size = cap <= meta.sizeCaps[0] ? "pequeña" : cap <= meta.sizeCaps[1] ? "mediana" : "grande";
  const s = c.sector >= 0 ? meta.sectors[c.sector] : "todos";
  const b = meta.bands[`${s}|${size}`] ?? meta.bands[`${s}|todas`] ?? meta.bands[`todos|${size}`] ?? meta.bands["todos|todas"];
  return b.q[t];
}

function Verdict({ meta, company, t, setT, current, original, market, market0, n, scale, refData: ref, reset }: {
  meta: Meta; company: Company; t: number; setT: (t: number) => void; current: Valuation[]; original: Valuation[]; market: number; market0: number; n: number;
  scale: Company["scale"]; refData?: Reference; reset: () => void;
}) {
  const v = current[t], M = MULTIPLES[t], known = Number.isFinite(market0);
  const gap = known ? v.equity / company.market - 1 : NaN;
  const q = band(meta, company, t, known ? company.market : v.equity);
  const at = (e: number) => equityOf(v.multiple * Math.exp(e), t, scale);
  const usual = known && company.market >= at(q[1]) && company.market <= at(q[3]); // half of similar cases miss by this much
  const rare = known && (company.market < at(q[0]) || company.market > at(q[4]));
  const word = gap > 0 ? "barata" : "cara";
  const est = v.multiple / original[t].multiple - 1;
  return (
    <section className="verdict">
      <div className="verdict-main">
        <Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((m, i) => ({ v: i, t: m.name }))} />
        <p className="verdict-num"><strong>{mult(v.multiple)}</strong><span>{M.long.toLowerCase()} según el modelo{n > 0 && <em> con tus cambios ({spct(est)})</em>}</span></p>
        <p className="verdict-text">
          {known
            ? gap > 3
              ? <>El mercado paga {mult(market)}, <b>{num(gap + 1)} veces menos</b> que el modelo. Una diferencia así suele venir de un dato de mercado erróneo, no de una ganga: comprueba su capitalización de {month(company.month, true)} ({usd(company.market)}).</>
              : usual
              ? <>El mercado paga {mult(market)}, {Math.abs(gap) < 0.05 ? "casi lo mismo" : `una diferencia del ${pct(Math.abs(gap), 0)}`}. Entra en el <b>margen de error habitual</b> del modelo: no es señal de que esté {word}.</>
              : <>El mercado paga {mult(market)}. Según el modelo, el capital vale un <b>{pct(Math.abs(gap), 0)} {gap > 0 ? "más" : "menos"}</b> de lo que cotiza. {rare ? <>Es una diferencia poco común: parece <b>{word}</b> para sus cuentas, o el mercado sabe algo que no está en ellas.</> : <>Parece <b>algo {word}</b> para sus cuentas, aunque el modelo se desvía tanto con cierta frecuencia.</>}</>
            : <>Con ese múltiplo, el capital valdría unos <b>{usd(v.equity)}</b>. Es lo que el mercado suele pagar por unas cuentas parecidas.</>}
        </p>
        {n > 0 && <button type="button" className="on-violet" onClick={reset}>Deshacer los cambios</button>}
      </div>
      <Field {...{ meta, company, current, t, setT, scale, refData: ref }} />
    </section>
  );
}

/** The value of the shares under the three multiples, with the model's usual error around each. */
function Field({ meta, company, current, t, setT, scale, refData: ref }: { meta: Meta; company: Company; current: Valuation[]; t: number; setT: (t: number) => void; scale: Company["scale"]; refData?: Reference }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const rows = current.map((v, j) => {
    const q = band(meta, company, j, Number.isFinite(company.market) ? company.market : v.equity);
    const at = (e: number) => Math.max(0, equityOf(v.multiple * Math.exp(e), j, scale));
    const med = ref?.multiples[j]?.[1];
    return { p10: at(q[0]), p25: at(q[1]), mid: Math.max(0, v.equity), p75: at(q[3]), p90: at(q[4]), sector: med != null ? Math.max(0, equityOf(med, j, scale)) : null };
  });
  const cap = Number.isFinite(company.market) ? company.market : null;
  const hi = Math.max(...rows.map((r) => r.p90), cap ?? 0) * 1.04;
  const L = 86, X = (v: number) => L + (Math.min(v, hi) / hi) * (w - L - 12);
  const H = 54, top = 30;
  return (
    <div className="field" ref={box}>
      <h2>Lo que valdría el capital <Tip text="Los tres múltiplos son tres formas de llegar al mismo sitio: el valor de todas las acciones. La banda clara recoge el 80 % de los casos parecidos desde 2010 y la oscura, la mitad central. Es el margen de error habitual del modelo." /></h2>
      {w > 0 && (
        <svg width={w} height={top + rows.length * H + 22} role="img" aria-label="Valor del capital según cada múltiplo, con su margen de error">
          {cap != null && <><text x={Math.min(Math.max(X(cap), L + 60), w - 80)} y={14} textAnchor="middle" className="cap-t">Mercado: {usd(cap)}</text></>}
          {rows.map((r, j) => (
            <g key={j} transform={`translate(0,${top + j * H})`} className={j === t ? "on" : ""} onClick={() => setT(j)}>
              <rect x={0} y={-8} width={w} height={H - 4} rx={8} className="hit" />
              <text x={8} y={13} className="f-name">{MULTIPLES[j].name}</text>
              <text x={8} y={29} className="f-val">{usd(r.mid)}</text>
              <rect x={X(r.p10)} y={4} width={Math.max(2, X(r.p90) - X(r.p10))} height={24} rx={6} className="b80" />
              <rect x={X(r.p25)} y={4} width={Math.max(2, X(r.p75) - X(r.p25))} height={24} rx={6} className="b50" />
              {r.sector != null && r.sector > 0 && r.sector < hi && <path d={`M${X(r.sector) - 5},31h10l-5,-7z`} className="sec"><title>Con el múltiplo mediano de su sector</title></path>}
              <circle cx={X(r.mid)} cy={16} r={7} className="dot" />
            </g>
          ))}
          {cap != null && <line x1={X(cap)} x2={X(cap)} y1={top - 9} y2={top + rows.length * H - 8} className="cap" />}
          <text x={L} y={top + rows.length * H + 12} className="f-foot">0</text>
          <text x={w - 12} y={top + rows.length * H + 12} textAnchor="end" className="f-foot">{usd(hi)}</text>
        </svg>
      )}
      <p className="field-key"><span><i className="k-dot" />Modelo</span><span><i className="k-50" />50 % de los casos</span><span><i className="k-80" />80 %</span>{ref && <span><i className="k-sec" />Mediana del sector</span>}</p>
    </div>
  );
}

// ---- the explanation ----------------------------------------------------------------------
interface Piece { id: string; label: string; v: number; v0: number; from: number }
function Why({ meta, v, v0, t, n, x, x0, picked, onPick, edits, moved }: {
  meta: Meta; v: Valuation; v0: Valuation; t: number; n: number; x: number[]; x0: number[]; picked: string | null; onPick: (f: string) => void; edits: Edits; moved: string[];
}) {
  const F = meta.features, M = MULTIPLES[t];
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [all, setAll] = useState<Set<string>>(new Set());
  const cats = useMemo(() => {
    const out = meta.categories.map((c) => {
      const idx = F.map((f, i) => (VARIABLES[f].cat === c ? i : -1)).filter((i) => i >= 0);
      const vars = idx.filter((i) => !TWIN[F[i]]).map((i) => {
        const tw = twinsOf(F[i]).map((k) => F.indexOf(k));
        return { id: F[i], v: tw.reduce((a, k) => a + v.units[k], 0), v0: tw.reduce((a, k) => a + v0.units[k], 0) };
      }).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
      return { id: c, vars, v: idx.reduce((a, i) => a + v.units[i], 0), v0: idx.reduce((a, i) => a + v0.units[i], 0) };
    });
    // order by the original explanation, so rows do not jump while the user moves a slider
    return out.sort((a, b) => Math.abs(b.v0) - Math.abs(a.v0));
  }, [meta, F, v, v0]);
  let run = v.base;
  const pieces: Piece[] = cats.map((c) => { const from = run; run += c.v; return { id: c.id, label: CATEGORY[c.id].label, v: c.v, v0: c.v0, from }; });
  const hi = Math.max(v.base, v.multiple, v0.multiple, ...pieces.map((p) => Math.max(p.from, p.from + p.v))) * 1.02;
  const lo = Math.min(0, ...pieces.map((p) => Math.min(p.from, p.from + p.v)));
  const P = (a: number) => ((a - lo) / (hi - lo)) * 100;
  const flat = cats.flatMap((c) => c.vars), upMost = [...flat].sort((a, b) => b.v - a.v)[0], downMost = [...flat].sort((a, b) => a.v - b.v)[0];
  const toggle = (s: Set<string>, k: string) => { const z = new Set(s); if (!z.delete(k)) z.add(k); return z; };
  return (
    <Panel className="why" title={`Por qué ${mult(v.multiple)}`} note={<>
      El modelo parte del {M.name} medio de las empresas con las que aprendió, {mult(v.base)}, y cada grupo de variables lo sube o lo baja.
      {upMost?.v > 0 && <> Lo que más suma es <button type="button" className="text" onClick={() => onPick(upMost.id)}>{lower(nameOf(upMost.id))}</button></>}
      {downMost?.v < 0 && <>; lo que más resta, <button type="button" className="text" onClick={() => onPick(downMost.id)}>{lower(nameOf(downMost.id))}</button></>}.
    </>} action={<Legend series={[{ name: "Sube", color: UP }, { name: "Baja", color: DOWN }]} />}>
      <div className="fall">
        <div className="fall-row end"><span>Empresa media</span><div className="lane"><i className="solid" style={{ left: `${P(0)}%`, width: `${P(v.base) - P(0)}%` }} /></div><b>{mult(v.base)}</b></div>
        {pieces.map((p, k) => {
          const c = cats[k], isOpen = open.has(p.id), limit = all.has(p.id) ? c.vars.length : 6;
          const most = Math.max(...c.vars.map((q) => Math.abs(q.v)), 1e-9);
          return (
            <div key={p.id} className={`fall-group ${isOpen ? "open" : ""}`}>
              <button type="button" className="fall-row" aria-expanded={isOpen} onClick={() => setOpen(toggle(open, p.id))}>
                <span><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>{p.label}</span>
                <div className="lane">
                  <i className="link" style={{ left: `${P(p.from)}%` }} />
                  <i style={{ left: `${P(Math.min(p.from, p.from + p.v))}%`, width: `${Math.max(0.3, (Math.abs(p.v) / (hi - lo)) * 100)}%`, background: p.v >= 0 ? UP : DOWN }} />
                </div>
                <b className={p.v >= 0 ? "up" : "down"}>{smult(p.v)}{n > 0 && Math.abs(p.v - p.v0) >= 0.005 && <small>antes {smult(p.v0)}</small>}</b>
              </button>
              {isOpen && (
                <div className="vars">
                  <p>{CATEGORY[p.id].help}</p>
                  {c.vars.slice(0, limit).map((q) => {
                    const i = F.indexOf(q.id), changed = q.id in edits.vars || moved.includes(q.id);
                    return (
                      <button type="button" key={q.id} className={`var ${picked === q.id ? "picked" : ""}`} onClick={() => onPick(q.id)} disabled={q.id === "industry" && false}>
                        <span>{nameOf(q.id)}<small>{q.id === "industry" ? FF49_ES[x[i]] || "Sin dato" : unit(x[i], VARIABLES[q.id].unit)}{changed && <em> antes {q.id === "industry" ? FF49_ES[x0[i]] || "sin dato" : unit(x0[i], VARIABLES[q.id].unit).toLowerCase()}</em>}</small></span>
                        <div className="mid"><i style={{ width: `${(Math.abs(q.v) / most) * 50}%`, [q.v >= 0 ? "left" : "right"]: "50%", background: q.v >= 0 ? UP : DOWN }} /></div>
                        <b className={q.v >= 0 ? "up" : "down"}>{Math.abs(q.v) < 0.005 ? "0" : smult(q.v)}</b>
                      </button>
                    );
                  })}
                  {c.vars.length > 6 && <button type="button" className="text" onClick={() => setAll(toggle(all, p.id))}>{limit === 6 ? `Ver las ${c.vars.length} variables` : "Ver menos"}</button>}
                </div>
              )}
            </div>
          );
        })}
        <div className="fall-row end total"><span>Según el modelo</span><div className="lane"><i className="solid" style={{ left: `${P(0)}%`, width: `${P(v.multiple) - P(0)}%` }} />{n > 0 && <i className="ghost-mark" style={{ left: `${P(v0.multiple)}%` }} title={`Antes de tus cambios: ${mult(v0.multiple)}`} />}</div><b>{mult(v.multiple)}</b></div>
      </div>
      <p className="quiet">Abre un grupo para ver sus variables y pulsa una para moverla. Es un reparto exacto de lo que hace el modelo, no una relación de causa y efecto en la empresa.</p>
    </Panel>
  );
}

// ---- moving one variable --------------------------------------------------------------------
function Adjust({ meta, company, id, x, v, v0, t, refData, setVar, onPick }: {
  meta: Meta; company: Company; id: string; x: number[]; v: Valuation; v0: Valuation; t: number; refData?: Reference; setVar: (f: string, v: number | null) => void; onPick: (f: string) => void;
}) {
  const F = meta.features, i = F.indexOf(id), V = VARIABLES[id], M = MULTIPLES[t];
  const cur = x[i], orig = company.x[i];
  const later = useDeferredValue(x);
  const [text, setText] = useState<string | null>(null);
  const log = V.unit === "usd";
  const range = refData && id !== "industry" ? rangeOf(refData.sector[i], refData.grid, orig, cur) : null;
  const [lo, hi] = range ? (log ? [Math.max(range[0], 1), Math.max(range[1], 2)] : range) : [0, 1];
  const to = (p: number) => (log ? Math.exp(Math.log(lo) + p * (Math.log(hi) - Math.log(lo))) : lo + p * (hi - lo));
  const from = (a: number) => (log ? (Math.log(Math.max(a, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (a - lo) / (hi - lo));
  const grid = useMemo(() => Array.from({ length: 81 }, (_, k) => to(k / 80)), [lo, hi, log]); // eslint-disable-line
  const ys = useMemo(() => (range ? curve(company.models[t], later, F, id, grid) : []), [company, t, later, F, id, grid, range !== null]); // eslint-disable-line
  const scale = V.unit === "pct" ? 100 : 1;
  const commit = () => { if (text !== null) { const p = parse(text); if (Number.isFinite(p)) setVar(id, p / scale); setText(null); } };
  const p = refData ? percentile(cur, refData.sector[i], refData.grid) : null;
  const med = refData?.sector[i][refData.grid.indexOf(50)];
  const effect = Math.max(...ys) - Math.min(...ys);
  const options = useMemo(() => meta.categories.map((c) => ({ c, v: F.filter((f) => VARIABLES[f].cat === c && !TWIN[f]) })), [meta, F]);
  return (
    <div className="adjust">
      <label htmlFor="var" className="sr">Variable</label>
      <select id="var" className="var-pick" value={id} onChange={(e) => onPick(e.target.value)}>
        {options.map((o) => <optgroup key={o.c} label={CATEGORY[o.c].label}>{o.v.map((f) => <option key={f} value={f}>{nameOf(f)}</option>)}</optgroup>)}
      </select>
      <p className="var-help">{V.help}</p>
      {id === "industry" ? (
        <select aria-label="Sector" value={Number.isFinite(cur) ? cur : 0} onChange={(e) => setVar(id, +e.target.value || NaN)}><option value={0}>Sin dato</option>{FF49_ES.map((s, k) => ({ s, k })).slice(1).sort((a, b) => a.s.localeCompare(b.s, "es")).map(({ s, k }) => <option key={k} value={k}>{s}</option>)}</select>
      ) : range && (
        <>
          <div className="var-now">
            <input aria-label={`${V.label}: valor`} inputMode="decimal" value={text ?? (Number.isFinite(cur) ? num(cur * scale, V.unit === "usd" ? 0 : Math.abs(cur * scale) >= 1000 ? 0 : 2).replace(/\u2212/, "-") : "")} placeholder="Sin dato"
              onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setText(null); }} />
            <span>{V.unit === "pct" ? "%" : V.unit === "x" ? "veces" : V.unit === "days" ? "días" : V.unit === "usd" ? "M$" : ""}</span>
            <strong>{mult(v.multiple)}<small className={v.multiple >= v0.multiple ? "up" : "down"}>{Math.abs(v.multiple - v0.multiple) < 0.005 ? "sin cambios" : `${smult(v.multiple - v0.multiple)} en ${M.name}`}</small></strong>
          </div>
          <Response {...{ grid, ys, from, cur, orig, band: refData ? [refData.sector[i][refData.grid.indexOf(25)], refData.sector[i][refData.grid.indexOf(75)]] : null, onSet: (q) => setVar(id, to(q)), name: M.name, unitOf: (a) => unit(a, V.unit) }} />
          <input type="range" className="slider" aria-label={V.label} aria-valuetext={unit(cur, V.unit)} min={0} max={1000} value={Number.isFinite(cur) ? Math.round(from(cur) * 1000) : 500} onChange={(e) => setVar(id, to(+e.target.value / 1000))} />
          <div className="slider-ends"><span>{unit(lo, V.unit)}</span><span>{unit(hi, V.unit)}</span></div>
          <p className="var-read">
            {p != null && med != null && <>Supera al {num(p)} % de {refData!.nSector < refData!.n ? "su sector" : "las empresas"} (mediana: {unit(med, V.unit)}). </>}
            {effect < v0.multiple * 0.01 ? "Para esta empresa, moverla casi no cambia la respuesta del modelo." : <>En todo este rango, el múltiplo iría de {mult(Math.min(...ys))} a {mult(Math.max(...ys))}.</>}
          </p>
          <div className="quick">
            {med != null && <button type="button" className="chip" onClick={() => setVar(id, med)}>Igualar a la mediana</button>}
            {Number.isFinite(cur) && <button type="button" className="chip" onClick={() => setVar(id, NaN)}>Quitar el dato</button>}
            {!Object.is(cur, orig) && <button type="button" className="chip" onClick={() => setVar(id, null)}>Volver a {unit(orig, V.unit).toLowerCase()}</button>}
          </div>
        </>
      )}
    </div>
  );
}

/** How the multiple answers to one variable. Click or drag on it to set the value. */
function Response({ grid, ys, from, cur, orig, band, onSet, name, unitOf }: { grid: number[]; ys: number[]; from: (v: number) => number; cur: number; orig: number; band: (number | null)[] | null; onSet: (p: number) => void; name: string; unitOf: (v: number) => string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [drag, setDrag] = useState(false);
  const h = 150, a = Math.min(...ys), b = Math.max(...ys), pad = Math.max((b - a) * 0.12, b * 0.03);
  const lo = Math.max(0, a - pad), hi = b + pad;
  const X = (p: number) => 9 + Math.max(0, Math.min(1, p)) * (w - 18), Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (h - 26);
  const at = (v: number) => { const q = Math.max(0, Math.min(1, from(v))) * (grid.length - 1), k = Math.floor(q); return ys[k] + ((ys[k + 1] ?? ys[k]) - ys[k]) * (q - k); };
  const set = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); onSet(Math.max(0, Math.min(1, (e.clientX - r.left - 9) / (w - 18)))); };
  const d = ys.map((y, i) => `${i ? "L" : "M"}${X(i / (grid.length - 1)).toFixed(1)},${Y(y).toFixed(1)}`).join("");
  return (
    <div ref={ref} className="response">
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label={`${name} que daría el modelo para cada valor de la variable`} style={{ touchAction: "pan-y" }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); set(e); }} onPointerMove={(e) => drag && set(e)} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
          {band && band[0] != null && band[1] != null && <><rect x={X(from(band[0]))} width={Math.max(1, X(from(band[1])) - X(from(band[0])))} y={0} height={h - 18} className="mid-half" /><text x={(X(from(band[0])) + X(from(band[1]))) / 2} y={h - 4} textAnchor="middle" className="tick">mitad central del sector</text></>}
          <path d={`${d}L${X(1)},${h - 18}L${X(0)},${h - 18}Z`} fill="var(--violet)" opacity={0.1} />
          <path d={d} fill="none" stroke="var(--violet)" strokeWidth={2.5} strokeLinejoin="round" />
          <text x={10} y={13} className="tick">{mult(b)}</text><text x={10} y={h - 23} className="tick">{b - a > b * 0.02 ? mult(a) : ""}</text>
          {Number.isFinite(orig) && !Object.is(orig, cur) && <g><circle cx={X(from(orig))} cy={Y(at(orig))} r={5} fill="#fff" stroke="var(--ink2)" strokeWidth={2} /><title>{`Valor real: ${unitOf(orig)}`}</title></g>}
          {Number.isFinite(cur) && <><line x1={X(from(cur))} x2={X(from(cur))} y1={Y(at(cur))} y2={h - 18} stroke="var(--violet)" strokeDasharray="3 3" /><circle cx={X(from(cur))} cy={Y(at(cur))} r={8} fill="var(--violet)" stroke="#fff" strokeWidth={3} /></>}
        </svg>
      )}
    </div>
  );
}

// ---- editing accounts -----------------------------------------------------------------------
function EditAccounts({ company, edits, setEdits, moved, v, v0, name }: { company: Company; edits: Edits; setEdits: (f: (e: Edits) => Edits) => void; moved: number; v: Valuation; v0: Valuation; name: string }) {
  const set = (k: Item, factor: number | null) => setEdits((e) => {
    const items = { ...e.items };
    if (factor === null || factor === 1) delete items[k]; else items[k] = company.now[k]! * factor;
    return { ...e, items };
  });
  const groups = FORM.map((g) => ({ ...g, fields: g.fields.filter((f) => Number.isFinite(company.now[f.id as Item] ?? NaN) && company.now[f.id as Item] !== 0) }));
  if (!groups.some((g) => g.fields.length)) return <p className="quiet">No tenemos las cuentas de partida de esta empresa.</p>;
  return (
    <div className="accounts">
      <div className="live"><span>{name} según el modelo</span><strong>{mult(v.multiple)}<small className={v.multiple >= v0.multiple ? "up" : "down"}>{Math.abs(v.multiple - v0.multiple) < 0.005 ? "sin cambios" : smult(v.multiple - v0.multiple)}</small></strong></div>
      <p className="var-help">Cambia una partida y se recalculan todos los ratios que dependen de ella. {moved > 0 && <b>{moved} variables movidas.</b>} Las demás partidas no se ajustan solas: para que se muevan juntas, usa «Decisiones».</p>
      {groups.filter((g) => g.fields.length).map((g, gi) => (
        <details key={g.title} open={gi === 0}>
          <summary>{g.title}</summary>
          {g.fields.map((f) => {
            const k = f.id as Item, base = company.now[k]!, cur = edits.items[k] ?? base, r = cur / base - 1;
            return (
              <div key={k} className="acc">
                <span>{f.label}<small>{usd(cur)}{k in edits.items && <em> antes {usd(base)}</em>}</small></span>
                <input type="range" aria-label={f.label} aria-valuetext={usd(cur)} min={-60} max={60} value={Math.round(r * 100)} onChange={(e) => set(k, 1 + +e.target.value / 100)} />
                <b className={r > 0 ? "up" : r < 0 ? "down" : ""}>{r === 0 ? "" : spct(r, 0)}</b>
              </div>
            );
          })}
        </details>
      ))}
    </div>
  );
}

const LEVER: Record<Lever, { label: string; help: string; show: (v: number) => string }> = {
  sales: { label: "Crecimiento de las ventas", help: "Los costes crecen a la par: el margen no cambia, el beneficio sí.", show: (v) => pct(v) },
  margin: { label: "Margen EBIT", help: "Cambian los costes, el beneficio, los impuestos y la caja que genera.", show: (v) => pct(v) },
  deleverage: { label: "Deuda", help: "Se paga con caja o la aumenta, y los intereses se ajustan.", show: (v) => (Math.abs(v) < 0.5 ? "sin cambios" : v > 0 ? `devuelve ${usd(v)}` : `pide ${usd(-v)}`) },
  working_capital: { label: "Cobros y existencias", help: "Cobrar antes y tener menos almacén libera caja.", show: (v) => (Math.abs(v) < 0.0005 ? "sin cambios" : `${v > 0 ? "baja" : "sube"} un ${pct(Math.abs(v), 0)}`) },
};

/** Decisions that move several accounts together, and the search for the ones that reach a value. */
function Decisions({ company, F, edits, setEdits, t, v, v0, refData }: { company: Company; F: string[]; edits: Edits; setEdits: (f: (e: Edits) => Edits) => void; t: number; v: Valuation; v0: Valuation; refData?: Reference }) {
  const ranges = useMemo(() => {
    if (!refData) return null;
    const [now, before] = accountsOf(company, edits.items);
    return leverRanges(now, before ?? {}, refData.peers);
  }, [company, edits.items, refData]);
  if (!ranges || !refData) return <p className="quiet">Buscando qué es normal en su sector.</p>;
  const able = LEVERS.filter((l) => usable(ranges[l]));
  if (!able.length) return <p className="quiet">Faltan cuentas para calcular estas decisiones: hacen falta ventas, EBIT, activos, deuda y caja.</p>;
  const set = (l: Lever, value: number | null) => setEdits((e) => { const levers = { ...e.levers }; if (value === null) delete levers[l]; else levers[l] = value; return { ...e, levers }; });
  return (
    <div className="accounts">
      <div className="live"><span>{MULTIPLES[t].name} según el modelo</span><strong>{mult(v.multiple)}<small className={v.multiple >= v0.multiple ? "up" : "down"}>{Math.abs(v.multiple - v0.multiple) < 0.005 ? "sin cambios" : smult(v.multiple - v0.multiple)}</small></strong></div>
      <p className="var-help">Cada decisión mueve a la vez todas las cuentas que arrastra. El recorrido es lo que se ve en {refData.peers.industry ? `las ${refData.peers.n} empresas de su sector` : "las empresas del mes"}.</p>
      {able.map((l) => {
        const r = ranges[l], cur = edits.levers?.[l], s = cur === undefined ? 0 : positionOf(r, cur);
        return (
          <div key={l} className="lever">
            <div><label htmlFor={`lv-${l}`}>{LEVER[l].label}</label><b>{cur !== undefined && (l === "sales" || l === "margin") && <em>{LEVER[l].show(r.current)} → </em>}{LEVER[l].show(cur ?? r.current)}</b></div>
            <input id={`lv-${l}`} type="range" min={r.low < r.current ? -100 : 0} max={r.high > r.current ? 100 : 0} value={Math.round(s * 100)} aria-valuetext={LEVER[l].show(cur ?? r.current)} onChange={(e) => set(l, +e.target.value === 0 ? null : valueAt(r, +e.target.value / 100))} />
            <small>{LEVER[l].help}</small>
          </div>
        );
      })}
      <Needed {...{ company, F, edits, setEdits, t, v0, ranges }} />
    </div>
  );
}

function Needed({ company, F, edits, setEdits, t, v0, ranges }: { company: Company; F: string[]; edits: Edits; setEdits: (f: (e: Edits) => Edits) => void; t: number; v0: Valuation; ranges: Record<Lever, LeverRange> }) {
  const known = Number.isFinite(company.market);
  const [goal, setGoal] = useState<"market" | "own">(known ? "market" : "own");
  const [text, setText] = useState(() => num(Math.round(Math.max(1, v0.equity) * 1.2)));
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ a: Answer | null; target: number; from: number; key: string } | null>(null);
  const target = goal === "market" ? company.market : parse(text);
  const key = `${goal}|${target}|${t}|${JSON.stringify(edits.items)}|${JSON.stringify(edits.vars)}`;
  const toLevers = (s: Positions) => Object.fromEntries(Object.entries(s).map(([l, p]) => [l, valueAt(ranges[l as Lever], p!)])) as Edits["levers"];
  const run = () => {
    setBusy(true);
    setTimeout(() => { // let the button repaint before several thousand valuations
      const at = (s: Positions) => quickEquity(company, F, { ...edits, levers: toLevers(s) }, t);
      setFound({ a: search(ranges, at, target), target, from: at({}), key });
      setBusy(false);
    }, 30);
  };
  const r = found?.key === key ? found : null;
  const out = useRef<HTMLDivElement>(null);
  useEffect(() => { if (found) out.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [found]);
  return (
    <div className="needed" ref={out}>
      <h3>¿Qué tendría que cambiar?</h3>
      <p className="var-help">Busca el menor cambio de esas cuatro decisiones con el que el modelo llegaría a un valor.</p>
      <div className="inline">
        {known && <Seg label="Valor al que llegar" value={goal} onChange={setGoal} options={[{ v: "market", t: "Lo que cotiza" }, { v: "own", t: "Otro valor" }]} />}
        {goal === "market" ? <b>{usd(company.market)}</b> : <span className="with-unit"><input aria-label="Valor del capital en millones de dólares" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />M$</span>}
      </div>
      <button type="button" className="primary" disabled={busy || !(target > 0)} onClick={run}>{busy ? "Buscando" : "Buscar"}</button>
      {r && (r.a === null ? <p className="answer">Con sus cuentas, ninguna de estas decisiones mueve el valor en esa dirección.</p> : (
        <div className="answer" role="status">
          <p>{r.a.closes ? <>Para pasar de {usd(r.from)} a <b>{usd(r.target)}</b> bastaría con:</> : r.a.closed < 0.02 ? <>Ninguna combinación dentro de lo normal en su sector acerca el modelo a {usd(r.target)}. La diferencia está en algo que las cuentas no recogen.</> : <>Ni llevándolas al extremo de lo normal en su sector llega a {usd(r.target)}. Lo más cerca, <b>{usd(r.a.equity)}</b>, cubre el {pct(r.a.closed, 0)} de la distancia:</>}</p>
          {(r.a.closes || r.a.closed >= 0.02) && <>
            <ul>{LEVERS.filter((l) => r.a!.positions[l]).map((l) => <li key={l}><span>{LEVER[l].label}</span><b>{(l === "sales" || l === "margin") && `${LEVER[l].show(ranges[l].current)} → `}{LEVER[l].show(valueAt(ranges[l], r.a!.positions[l]!))}</b></li>)}</ul>
            {r.a.closes && Math.abs(r.a.equity / r.target - 1) > 0.01 && <p className="quiet">El modelo se mueve a saltos: con esto daría {usd(r.a.equity)}, el primer valor que pasa del objetivo.</p>}
            <button type="button" className="ghost" onClick={() => { setEdits((e) => ({ ...e, levers: toLevers(r.a!.positions) })); }}>Aplicar estos cambios</button>
          </>}
        </div>
      ))}
    </div>
  );
}

/** How much each group of variables has weighed on the firm's multiple, month by month. */
function Weights({ meta, firm, t, month: m, onMonth }: { meta: Meta; firm: Firm; t: number; month: number; onMonth?: (m: number) => void }) {
  const r = useLoad(`effects|${firm.id}`, () => cached<number[][][]>(`/firms/${encodeURIComponent(firm.id)}/effects`));
  const rows = useMemo(() => r.data && meta.categories.map((c, k) => ({ name: CATEGORY[c].label, values: r.data![t].map((x) => Math.expm1(x[k])), s: r.data![t].reduce((a, x) => a + Math.abs(x[k]), 0) })).sort((a, b) => b.s - a.s), [r.data, t, meta]);
  const top = rows ? Math.max(0.1, rows.flatMap((x) => x.values.map(Math.abs)).sort((a, b) => a - b)[Math.floor(rows.length * firm.months.length * 0.97)]) : 1;
  const n = firm.months.length, years = firm.months.flatMap((x, i) => (i === 0 || Math.floor(x / 100) !== Math.floor(firm.months[i - 1] / 100) ? [{ i, t: String(Math.floor(x / 100)) }] : [])), every = Math.ceil(years.length / 8);
  return (
    <Panel title="Qué ha pesado en su valoración" note={`Cuánto subía o bajaba el ${MULTIPLES[t].name} cada grupo de variables, mes a mes. Más intenso, más peso.`} action={<Legend series={[{ name: "Sube", color: "#4379ff" }, { name: "Baja", color: "#e889da" }]} />}>
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {rows && <Heat rows={rows} cols={firm.months.map((x) => month(x))} top={top} format={(x) => spct(x, 0)} label="Efecto de cada grupo de variables por mes" ticks={years.filter((y, k) => k % every === 0 && y.i < n * 0.97)} onPick={onMonth && ((i) => onMonth(firm.months[i]))} />}
      {onMonth && firm.months.includes(m) && <p className="quiet">Pulsa en un mes para abrir la valoración de ese momento.</p>}
    </Panel>
  );
}

function Changes({ edits, company, F, setEdits, v, v0, name, onPick }: { edits: Edits; company: Company; F: string[]; setEdits: (e: Edits) => void; v: Valuation; v0: Valuation; name: string; onPick: (f: string) => void }) {
  if (!countEdits(edits)) return null;
  const show = (f: string, a: number) => (f === "industry" ? FF49_ES[a] || "sin dato" : unit(a, VARIABLES[f].unit).toLowerCase());
  return (
    <div className="changes">
      <header><h3>Tus cambios</h3><button type="button" className="text" onClick={() => setEdits(NO_EDITS)}>Deshacer todos</button></header>
      <ul>
        {Object.entries(edits.items).map(([k, a]) => <li key={k}><span>{ITEM_LABEL[k]}</span><b>{usd(company.now[k as Item])} → {usd(a)}</b><button type="button" className="icon" aria-label={`Deshacer ${ITEM_LABEL[k]}`} onClick={() => { const items = { ...edits.items }; delete items[k as Item]; setEdits({ ...edits, items }); }}>×</button></li>)}
        {LEVERS.filter((l) => edits.levers?.[l] !== undefined).map((l) => <li key={l}><span>{LEVER[l].label}</span><b>{LEVER[l].show(edits.levers![l]!)}</b><button type="button" className="icon" aria-label={`Deshacer ${LEVER[l].label}`} onClick={() => { const levers = { ...edits.levers }; delete levers[l]; setEdits({ ...edits, levers }); }}>×</button></li>)}
        {Object.entries(edits.vars).map(([f, a]) => <li key={f}><button type="button" className="text" onClick={() => onPick(f)}>{nameOf(f)}</button><b>{show(f, company.x[F.indexOf(f)])} → {show(f, a)}</b><button type="button" className="icon" aria-label={`Deshacer ${nameOf(f)}`} onClick={() => { const vars = { ...edits.vars }; delete vars[f]; setEdits({ ...edits, vars }); }}>×</button></li>)}
      </ul>
      <p className="result"><span>{name}</span><b>{mult(v0.multiple)} → {mult(v.multiple)}</b><em className={v.multiple >= v0.multiple ? "up" : "down"}>{spct(v.multiple / v0.multiple - 1)}</em></p>
      <p className="result"><span>Valor del capital</span><b>{usd(v0.equity)} → {usd(v.equity)}</b><em className={v.equity >= v0.equity ? "up" : "down"}>{spct(v.equity / v0.equity - 1)}</em></p>
      {Object.keys(edits.vars).length > 0 && <p className="quiet">En «Variables» cada una se mueve sola. En la práctica unas arrastran a otras; para eso, usa «Decisiones».</p>}
    </div>
  );
}

// ---- context --------------------------------------------------------------------------------
function History({ firm, t, month: m, onMonth }: { firm: Firm; t: number; month: number; onMonth?: (m: number) => void }) {
  const series = [{ name: "Mercado", color: "var(--cyan)", values: firm.actual[t], width: 2 }, { name: "Modelo", color: "var(--violet)", values: firm.model[t], width: 2.5, fill: true }];
  return (
    <Panel title="Su historia" note={`${MULTIPLES[t].name} que pagó el mercado y el que daba el modelo cada mes, siempre sin haber visto a la empresa.`} action={<Legend series={series} />}>
      <LineChart x={firm.months} series={series} format={mult} label={`${MULTIPLES[t].name} de mercado y del modelo`} mark={firm.months.indexOf(m)} onPick={onMonth && ((i) => onMonth(firm.months[i]))} extra={(i) => <em>{firm.eps[t][i] > 0 ? "Barata" : "Cara"}: {spct(firm.eps[t][i], 0)}</em>} />
      {onMonth && <p className="quiet">Pulsa en un mes para abrir la valoración de ese momento.</p>}
    </Panel>
  );
}

function Peers({ meta, company, t, v }: { meta: Meta; company: Company; t: number; v: Valuation }) {
  const phi = useDeferredValue(v.phi);
  const key = useMemo(() => `${company.month}-${t}-${Array.from(phi, (a) => a.toFixed(3)).join()}`, [company, t, phi]);
  const r = useLoad(key, (signal) => api<Peer[]>("/peers", { body: { month: company.month, target: t, phi: Array.from(phi), exclude: company.id }, signal }), 450);
  return (
    <Panel title="Empresas que el modelo ve parecidas" note="Las que valora por razones semejantes, sean o no de su sector. Son buenas candidatas a comparables.">
      {r.error && <Problem text={r.error} retry={r.retry} />}
      {r.data && (
        <div className={`scroll ${r.loading ? "stale" : ""}`}>
          <table className="data">
            <thead><tr><th scope="col">Empresa</th><th scope="col" className="n">Parecido</th><th scope="col" className="n">{MULTIPLES[t].name} mercado</th><th scope="col" className="n">Modelo</th><th scope="col" className="n">Capitalización</th></tr></thead>
            <tbody>{r.data.map((p) => (
              <tr key={p.id}><td><button type="button" className="text" onClick={() => go(`/app/valorar?empresa=${encodeURIComponent(p.id)}&mes=${company.month}`)}>{p.name}</button><small>{SECTOR_ES[meta.sectors[p.sector]]}</small></td>
                <td className="n"><span className="sim"><i style={{ width: `${p.similarity * 100}%` }} /></span>{pct(p.similarity, 0)}</td><td className="n">{mult(p.actual)}</td><td className="n">{mult(p.model)}</td><td className="n">{usd(p.cap)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function SaveDialog({ name, onSave, onClose }: { name: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [n, setN] = useState(name);
  const [state, set] = useState<{ busy: boolean; error?: string }>({ busy: false });
  return (
    <Dialog title="Guardar" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); set({ busy: true }); onSave(n.trim() || name).then(onClose, (x: Error) => set({ busy: false, error: x.message })); }}>
        <label htmlFor="save-name">Nombre</label>
        <input id="save-name" value={n} autoFocus maxLength={80} onChange={(e) => setN(e.target.value)} />
        {state.error && <Problem text={state.error} />}
        <button className="primary" disabled={state.busy}>{state.busy ? "Guardando" : "Guardar"}</button>
      </form>
    </Dialog>
  );
}
