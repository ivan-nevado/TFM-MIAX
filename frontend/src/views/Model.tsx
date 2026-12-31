import { useState } from "react";
import { CATEGORY, MULTIPLES, SECTOR_ES } from "../engine/catalog.ts";
import type { Meta } from "../lib/api.ts";
import { month, num, pct } from "../lib/format.ts";
import { Columns, Legend, LineChart, Rows } from "../ui/charts.tsx";
import { ModelTag, Panel, Seg } from "../ui/parts.tsx";

// Median absolute valuation error on the 421,392 firm-months, 1990-2019 (docs/experiments/README.md,
// five seeds; industry and regression benchmarks from the replication report, on the firms they value).
const RIVALS: { name: string; v: [number, number, number]; id?: string }[] = [
  { name: "GBM ajustado", v: [0.2668, 0.279, 0.2935], id: "tuned" },
  { name: "GBM con pérdida L1", v: [0.2688, 0.2868, 0.3021] }, { name: "Random forest", v: [0.2722, 0.2886, 0.3095] },
  { name: "GBM del artículo", v: [0.2761, 0.2907, 0.3082], id: "paper" }, { name: "XGBoost", v: [0.277, 0.2917, 0.3083] },
  { name: "Red neuronal densa", v: [0.2948, 0.3084, 0.3342] }, { name: "Red recurrente (LSTM)", v: [0.2978, 0.3161, 0.3408] },
  { name: "Media del sector", v: [0.3974, 0.4537, 0.577] },
];

export function ModelView({ meta }: { meta: Meta }) {
  const [t, setT] = useState(0);
  const a = meta.accuracy, M = MULTIPLES[t], ours = meta.model ?? "tuned";
  const lines = MULTIPLES.map((m, j) => ({ name: m.name, color: ["var(--violet)", "var(--cyan)", "#e07fd3"][j], values: a.byYear.map((y) => y.med[j]) }));
  const imp = [...a.importance].sort((x, y) => y.v[t] - x.v[t]);
  return (
    <div className="main-col">
      <header className="page-head"><div><h1>El modelo</h1><p>Cuánto se equivoca, dónde acierta más y qué no puede hacer.</p><ModelTag id={meta.model} /></div><Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((m, i) => ({ v: i, t: m.name }))} /></header>
      {ours === "paper" && <p className="notice">Esta copia local valora con el GBM del artículo, con una sola semilla. La versión publicada usa el GBM ajustado, que se equivoca algo menos.</p>}
      <section className="bt-verdict"><div><h2>En la mitad de los casos se desvía menos de un {pct(a.all[t], 0)} del precio de mercado</h2><p>Con el {M.long.toLowerCase()}, sobre {num(a.n)} valoraciones de {month(meta.months[0], true)} a {month(meta.months[meta.months.length - 1], true)}. Ninguna empresa entrenó el modelo que la valoró.</p></div></section>
      <div className="cards-2">
        <Panel title="Frente a otras formas de valorar" note="Desviación mediana frente al mercado. Menos es mejor. La media del sector solo cubre las empresas con sector conocido; en esas mismas, este modelo falla todavía menos."><Rows bars={[...RIVALS].sort((x, y) => x.v[t] - y.v[t]).map((r) => ({ label: r.id === ours ? `${r.name} (el de esta herramienta)` : r.name, value: r.v[t], color: r.id === ours ? "var(--violet)" : "#ccd6e8" }))} format={(v) => pct(v)} /></Panel>
        <Panel title="En qué se fija" note="Cuánto mueve de media el múltiplo cada grupo de variables."><Rows bars={imp.map((x) => ({ label: CATEGORY[x.category].label, value: Math.exp(x.v[t]) - 1, note: CATEGORY[x.category].help }))} format={(v) => pct(v)} color="var(--blue)" /></Panel>
      </div>
      <Panel title="Su error a lo largo del tiempo" note="Desviación mediana de cada año." action={<Legend series={lines} />}><LineChart x={a.byYear.map((y) => y.year * 100 + 1)} series={lines} format={(v) => pct(v, 0)} height={240} label="Error por año" /></Panel>
      <div className="cards-2">
        <Panel title="Por tamaño de empresa" note="Las más pequeñas son las más difíciles de valorar."><Columns bars={a.bySize.map((s, i) => ({ label: ["Muy pequeñas", "Pequeñas", "Medianas", "Grandes", "Muy grandes"][i], value: s.med[t] }))} format={(v) => pct(v, 0)} label="Error por tamaño" height={220} /></Panel>
        <Panel title="Por sector"><Rows bars={[...a.bySector].filter((s) => meta.sectors[s.sector] !== "Sin clasificar").sort((x, y) => x.med[t] - y.med[t]).map((s) => ({ label: SECTOR_ES[meta.sectors[s.sector]], value: s.med[t], note: `${num(s.n)} valoraciones` }))} format={(v) => pct(v)} color="var(--blue)" /></Panel>
      </div>
      <Panel title="Qué hace y qué no">
        <div className="prose">
          <div><h3>Cómo valora</h3><p>Cada mes se entrena de nuevo con las empresas de ese mes. Aprende qué múltiplo paga el mercado por cada combinación de 97 variables de sus cuentas y lo aplica a empresas que no ha visto. Es un <i>gradient boosting</i>: la suma de cientos de árboles de decisión.</p></div>
          <div><h3>Valor relativo, no intrínseco</h3><p>Dice cuánto suele pagar el mercado por unas cuentas parecidas, no cuánto «debería» valer una empresa. Si todo un sector está caro, el modelo también lo verá caro.</p></div>
          <div><h3>Una explicación no es una causa</h3><p>Que el margen aporte 2 puntos al múltiplo describe lo que hace el modelo. No garantiza que subir el margen suba la acción.</p></div>
          <div><h3>Faltan las que cayeron</h3><p>La base tiene casi solo empresas que han llegado hasta hoy. El modelo ha visto pocas en apuros y puede sobrevalorarlas, y los backtests salen mejor de lo que habrían sido.</p></div>
          <div><h3>Precios hasta {month(meta.months[meta.months.length - 1], true)}</h3><p>Puedes valorar cuentas de hoy, pero con lo que pagaba el mercado entonces. Desde aquel momento los múltiplos han cambiado.</p></div>
          <div><h3>De dónde sale</h3><p>Reproduce y mejora el método de Geertsema y Lu, <i>Relative Valuation with Machine Learning</i> (Journal of Accounting Research, 2023), con datos de LSEG de empresas de Estados Unidos. No es una recomendación de inversión.</p></div>
        </div>
      </Panel>
    </div>
  );
}
