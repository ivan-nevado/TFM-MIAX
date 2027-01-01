// What a portfolio is made of, under its name: models, multiples, management, weighting and exposure.
import { useEffect, useRef, useState } from "react";
import { TERMS, MODEL } from "../lib/portfolios.ts";
import { modelName, setupOf, type Rules } from "../lib/naming.ts";

/** "Ensemble de 4 modelos", and which ones. Fixed to the window, so that no table cuts the list. */
export function Members({ models, children }: { models: string[]; children: string }) {
  const ref = useRef<HTMLButtonElement>(null), [at, set] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const show = () => { const b = ref.current!.getBoundingClientRect(), left = Math.max(12, Math.min(b.left, innerWidth - 332)); set(b.bottom < 0 || b.top > innerHeight ? null : b.top > 300 ? { left, bottom: innerHeight - b.top + 8 } : { left, top: b.bottom + 8 }); };
  const hide = () => set(null), open = at !== null;
  useEffect(() => { if (!open) return; window.addEventListener("scroll", show, true); return () => window.removeEventListener("scroll", show, true); }, [open]);
  return (
    <button ref={ref} type="button" className="members" aria-label={`${children}: ${models.map(modelName).join(", ")}`} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onClick={show} onKeyDown={(e) => e.key === "Escape" && hide()}>{children}
      {at && <span className="members-list" style={at}><b>La señal es la media de las valoraciones de {models.length} modelos</b>{models.map((m) => <span key={m}><strong>{modelName(m)}</strong>{MODEL[m]?.what}</span>)}{models.includes("tuned") && models.length > 4 && <small>Conjunto exploratorio: los hiperparámetros del GBM ajustado y el peso del LASSO se eligieron con datos de todo el periodo.</small>}</span>}
    </button>
  );
}

const HELP: Record<string, string> = { "Ponderación": TERMS.weighting, "Exposición": TERMS.exposure };
export function Setup({ r, full }: { r: Rules; full?: boolean }) {
  const many = r.signal.kind === "ia" && r.signal.models.length > 1;
  const value = (x: ReturnType<typeof setupOf>[number]) => (x.t === "Señal" && many ? <Members models={r.signal.models}>{x.short}</Members> : full ? x.full : x.short);
  return full
    ? <dl className="setup-full">{setupOf(r).map((x) => <div key={x.t}><dt>{x.t}</dt><dd title={HELP[x.t]}>{value(x)}</dd></div>)}</dl>
    : <span className="setup">{setupOf(r).map((x) => <span key={x.t} title={HELP[x.t] ?? x.t}>{value(x)}</span>)}</span>;
}
