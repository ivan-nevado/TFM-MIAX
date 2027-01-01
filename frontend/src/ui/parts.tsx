import { useEffect, useRef, useState, type ReactNode } from "react";

// ---- navigation ---------------------------------------------------------------------------
export function go(to: string) {
  if (to !== location.pathname + location.search) history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export function useRoute() {
  const [r, set] = useState(() => ({ path: location.pathname, query: new URLSearchParams(location.search) }));
  useEffect(() => {
    const f = () => set({ path: location.pathname, query: new URLSearchParams(location.search) });
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, []);
  return r;
}
export function Link({ to, className, children, current }: { to: string; className?: string; children: ReactNode; current?: boolean }) {
  return (
    <a href={to} className={className} aria-current={current ? "page" : undefined}
      onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(to); } }}>
      {children}
    </a>
  );
}

// ---- pieces -------------------------------------------------------------------------------
export function Mark({ size = 28, onViolet }: { size?: number; onViolet?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="0" y="12" width="8" height="16" rx="2" fill="#1CC6FF" /><rect x="10" y="4" width="8" height="24" rx="2" fill={onViolet ? "#fff" : "#5433FF"} />
      <rect x="20" y="16" width="8" height="12" rx="2" fill="#F6A4EC" /><rect x="0" y="4" width="8" height="5" rx="2" fill="#97FBD1" /><rect x="20" y="8" width="8" height="5" rx="2" fill="#4379FF" />
    </svg>
  );
}
export function Tip({ text, children }: { text: string; children?: ReactNode }) {
  return <span className="help" tabIndex={0} role="note" aria-label={text}>{children ?? "?"}<span className="bubble">{text}</span></span>;
}
/** Which model is behind the numbers on screen. The article's GBM is also what an offline copy values with. */
export function ModelTag({ id }: { id?: string }) {
  const paper = id === "paper";
  return <span className="model-tag">Modelo: <b>{paper ? "GBM del artículo" : "GBM ajustado (M6a)"}</b><Tip text={paper ? "El modelo de Geertsema y Lu (2023) con sus mismos ajustes. Se usa en la replicación, en los valores SHAP y en la parte A del estudio." : "El mismo método del artículo con los ajustes elegidos en validación. Se usa para valorar, explorar y ver el mercado. Las carteras principales usan otra señal: la media de cuatro modelos."} /></span>;
}
export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; t: string }[]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.v} type="button" aria-pressed={o.v === value} onClick={() => onChange(o.v)}>{o.t}</button>)}
    </div>
  );
}
export function Stat({ label, value, note, tone, help }: { label: string; value: string; note?: ReactNode; tone?: "up" | "down"; help?: string }) {
  return <div className="stat"><span>{label}{help && <Tip text={help} />}</span><strong className={tone}>{value}</strong>{note && <small>{note}</small>}</div>;
}
export function Problem({ text, retry }: { text: string; retry?: () => void }) {
  return <div className="problem" role="alert"><p>{text}</p>{retry && <button type="button" className="ghost" onClick={retry}>Reintentar</button>}</div>;
}
/** On a narrow screen the tabs scroll: the one that is open is always in sight. */
export const useActiveTab = (key: string) => useEffect(() => { document.querySelectorAll<HTMLElement>(".subtabs").forEach((n) => { const b = n.querySelector<HTMLElement>("[aria-pressed=true]"); if (b && n.scrollWidth > n.clientWidth) n.scrollLeft = b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }); }, [key]);
export const Loading = ({ text = "Cargando" }: { text?: string }) => <div className="loading" role="status"><i /><i /><i /><span>{text}</span></div>;
export function Panel({ title, note, action, children, className = "" }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && <header><div>{title && <h2>{title}</h2>}{note && <p>{note}</p>}</div>{action}</header>}
      {children}
    </section>
  );
}

/** Dialog on the native element: focus trap, Escape and backdrop come with it. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? "wide" : undefined} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <div className="dialog"><header><h2>{title}</h2><button type="button" className="icon" aria-label="Cerrar" onClick={() => ref.current?.close()}>×</button></header>{children}</div>
    </dialog>
  );
}

/** Two handles over one track. Values are indexes or numbers in [min, max]. */
export function Range2({ min, max, step = 1, value, onChange, format, label }: { min: number; max: number; step?: number; value: [number, number]; onChange: (v: [number, number]) => void; format: (v: number) => string; label: string }) {
  const p = (v: number) => ((v - min) / (max - min || 1)) * 100;
  return (
    <div className="range2">
      <div className="ends"><b>{format(value[0])}</b><b>{format(value[1])}</b></div>
      <div className="rail">
        <i style={{ left: `${p(value[0])}%`, right: `${100 - p(value[1])}%` }} />
        <input type="range" aria-label={`${label}: desde`} min={min} max={max} step={step} value={value[0]} onChange={(e) => onChange([Math.min(+e.target.value, value[1]), value[1]])} />
        <input type="range" aria-label={`${label}: hasta`} min={min} max={max} step={step} value={value[1]} onChange={(e) => onChange([value[0], Math.max(+e.target.value, value[0])])} />
      </div>
    </div>
  );
}

let say: (t: string) => void = () => undefined;
export const toast = (t: string) => say(t);
export function Toaster() {
  const [t, set] = useState<{ t: string; k: number } | null>(null);
  useEffect(() => { say = (x) => set({ t: x, k: Date.now() }); }, []);
  useEffect(() => { if (!t) return; const id = setTimeout(() => set(null), 3200); return () => clearTimeout(id); }, [t]);
  return <div className="toaster" role="status" aria-live="polite">{t && <div key={t.k}>{t.t}</div>}</div>;
}

export function download(name: string, rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => (v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
