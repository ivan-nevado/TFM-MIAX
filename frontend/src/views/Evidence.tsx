// What the study concludes, first; each analysis behind it, under demand. Only published aggregates: it needs no licensed data.
import { useState, type ReactNode } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { num, pct, spct } from "../lib/format.ts";
import { VARIANTS } from "../lib/families.ts";
import { familyName, multiplesText, modelsText, policyText, rulesOf } from "../lib/naming.ts";
import { POLICY, type Policy, type StudyTest } from "../lib/portfolios.ts";
import { Dots, Intervals, Legend, LineChart, type Interval } from "../ui/charts.tsx";
import { TONE } from "../ui/finance.ts";
import { Panel, Seg, Tip } from "../ui/parts.tsx";
import { PORTFOLIOS as P } from "./portfolioData.ts";

type W = "ew" | "vw";
const SIGNAL: Record<string, string> = { lnm2b: MULTIPLES[0].name, lnv2a: MULTIPLES[1].name, lnv2s: MULTIPLES[2].name, combinado: "Los tres múltiplos" };
const RULE: Record<string, string> = {
  D: "Por valoración: su propio alfa", "D - A": "Por valoración, frente a mensual", "D(IA) - D(TV)": "IA frente a Traditional Value, por valoración", "A_N - A (numero de posiciones)": "Mayor número de empresas", "D_R - A_N (criterio de venta)": "Cierre por valoración",
  "D - D_R (pesos flexibles)": "Pesos sin reajuste mensual", "D - B": "Por valoración, frente a solapada", "D - C": "Por valoración, frente a banda 20/40", "B - A": "Solapada, frente a mensual", "C - A": "Banda 20/40, frente a mensual", "Q - A": "Trimestral, frente a mensual",
  "D12 - D": "Revisión anual adicional", "DK - D": "Filtro de confianza", "semillas antes - despues": "Promediar semillas antes de ordenar", "long-only D - TV": "Long-Only: frente a Traditional Value", "long-only D - universo": "Long-Only: frente al universo elegible", "long-only D - mercado": "Long-Only: frente al mercado de EE. UU.",
};
const testName = (t: StudyTest) => (t.block === "reglas" ? RULE[t.test] ?? t.test : t.family === "III" ? `Combinación de los tres múltiplos, ${t.test === "IA" ? "con IA" : "sin IA"}` : `IA frente a Traditional Value: ${SIGNAL[t.test]}, ${POLICY[t.policy as Policy].short}`);
const VARIANT: Record<string, string> = { base: "Contraste principal", "coste 0 pb": "Sin costes", "coste 50 pb": "Costes del 0,50 %", "senal retrasada un mes": "Señal con un mes de retraso", "FF6 + reversion": "FF6 y factor de reversión", "IA controlando por FF6 y Traditional Value": "FF6 y Traditional Value como factor", "1990-1999": "1990-1999", "2000-2009": "2000-2009", "2010-2019": "2010-2019" };
const FAMILY: Record<string, string> = { A: "ML Value", "B (referencias del paper)": "Traditional Value (referencias del artículo)", C: "Multi-Multiple Value", D: "ML Ensemble Value", E: "Low Turnover" };
const row = (label: string, x: { a: number; t: number; lo: number; hi: number }, extra = "", color?: string): Interval => ({ label, value: x.a, lo: x.lo, hi: x.hi, color, note: `t = ${num(x.t, 2)}${extra}` });
const p3 = (v: number) => (v < 0.001 ? "< 0,001" : v < 0.01 ? v.toFixed(3).replace(".", ",") : num(v, 2));

const Fold = ({ title, children }: { title: string; children: ReactNode }) => <details className="fold"><summary>{title}</summary>{children}</details>;

export function Evidence() {
  const [w, setW] = useState<W>("ew");
  const [all, setAll] = useState(false);
  const against = P.tests.filter((t) => t.block === "ia" && t.family !== "III" && t.w === w);
  const versus = P.tests.filter((t) => t.test === "D(IA) - D(TV)" || (t.block === "ia" && t.family !== "III"));
  const joint = [...against.filter((t) => t.test === "combinado"), ...P.tests.filter((t) => t.test === "D(IA) - D(TV)" && t.w === w).map((t) => ({ ...t, policy: "D", test: "combinado" }))];
  const official = Object.entries(P.official).filter(([k]) => k.split("|")[3] === w && k.endsWith("|ls"));
  const tone = (k: string) => (k.startsWith("tv") ? TONE.tv : k.startsWith("gbm") ? "#9fb0c8" : TONE.portfolio);
  const rules = (k: string) => rulesOf(VARIANTS.find((v) => v.code === k)!), label = (k: string) => `${familyName(rules(k))} · ${policyText(rules(k))}`, made = (k: string) => `${modelsText(rules(k))}, ${multiplesText(rules(k))}`;
  const best = versus.reduce((a, b) => (b.t > a.t ? b : a)), strong = P.tests.filter((t) => t.adj60 < 0.05);
  const steps = ["L0", "L1", "L2", "L3"], ladder = steps.map((l) => P.ladder.find((x) => x.level === l && x.w === w)!);
  const C = P.catalog.reduce((s, c) => ({ n: s.n + c.n, k: s.k + c.significant }), { n: 0, k: 0 });
  const split = (["A", "C", "D"] as Policy[]).map((p) => ({ p, v: ["IA", "combinar", "gestion", "total"].map((e) => P.split.find((x) => x.policy === p && x.w === w && x.effect === e)!) }));
  const test = (k: string) => P.tests.find((t) => t.test === k && t.w === w)!, seeds = test("semillas antes - despues"), drift = test("D - D_R (pesos flexibles)");
  const part = (k: string) => P.robustness.find((x) => x.variant === k && x.w === w)!, mid = part("2000-2009"), last = part("2010-2019");
  const contrast = (t: StudyTest) => row(`${SIGNAL[t.test]}, ${POLICY[t.policy as Policy].short}`, t, `; p corregido, ${p3(t.adj)}`, t.test === "combinado" ? TONE.portfolio : "#8c86b3");
  const facts: { v: string; t: string; x: string }[] = [
    { v: `${versus.filter((t) => t.a > 0).length} de ${versus.length}`, t: "comparaciones favorables a la IA, ninguna significativa tras corregir", x: `La de mayor estadístico t es de ${spct(best.a)} al año (t = ${num(best.t, 2)} sin corregir). Los datos no demuestran una ventaja, aunque tampoco descartan una pequeña.` },
    { v: spct(mid.a), t: "diferencia en 2000-2009", x: `En 2010-2019 es de ${spct(last.a)} (t = ${num(last.t, 2)}). La diferencia se concentra en una sola década.` },
    { v: pct(ladder[1].turnover / ladder[0].turnover - 1, 0), t: "de rotación al promediar semillas antes de ordenar", x: `Mejora el alfa después de costes en ${spct(Math.abs(seeds.a))} al año (t = ${num(Math.abs(seeds.t), 1)}). Es significativa incluso tras corregir por los 60 contrastes.` },
    { v: spct(drift.a), t: "por dejar variar los pesos con el precio", x: drift.adj60 < 0.05 ? `Frente a reajustarlos cada mes en la gestión por valoración (t = ${num(drift.t, 2)}). Significativo tras corregir, solo en equiponderadas.` : `Frente a reajustarlos cada mes en la gestión por valoración (t = ${num(drift.t, 2)}). No es significativo en esta ponderación; sí en la equiponderada.` },
  ];
  return (
    <>
      <section className="bt-verdict slim"><div>
        <h2>La IA estima mejor los múltiplos, pero no hay evidencia estadística de que supere en rentabilidad a Traditional Value</h2>
        <p>Estudio de 1990 a 2019, después de costes. Resultados preliminares.</p>
      </div></section>
      <div className="inline spread sub-head"><h2>Conclusiones principales</h2><Seg label="Ponderación" value={w} onChange={setW} options={[{ v: "ew", t: "Equiponderada (EW)" }, { v: "vw", t: "Ponderada por capitalización (VW)" }]} /></div>
      <div className="findings">{facts.map((f) => <div key={f.t}><strong>{f.v}</strong><b>{f.t}</b><p>{f.x}</p></div>)}</div>
      <Panel title="Diferencia de alfa entre IA y Traditional Value" note="Alfa anual de sustituir la mediana del mercado por los modelos, con las mismas reglas e intervalo del 95 % de cada contraste. Punto hueco: el intervalo incluye el cero.">
        <Intervals rows={joint.map(contrast)} format={(v) => pct(v)} label="Diferencias entre IA y Traditional Value" />
        <details className="inner"><summary>Resultados por múltiplo</summary><Intervals rows={against.filter((t) => t.test !== "combinado").map(contrast)} format={(v) => pct(v)} label="Diferencias entre IA y Traditional Value, por múltiplo" /></details>
      </Panel>
      <h2 className="group-title">Análisis detallados</h2>
      <Fold title="Análisis de robustez">
        <p className="quiet">Diferencia entre la cartera principal y su equivalente Traditional Value, con gestión mensual, bajo distintos supuestos y por décadas.</p>
        <Intervals rows={P.robustness.filter((x) => x.w === w).map((x) => row(VARIANT[x.variant] ?? x.variant, x, "", /^\d/.test(x.variant) ? TONE.tv : TONE.portfolio))} format={(v) => pct(v)} label="Análisis de robustez" />
      </Fold>
      <Fold title="Rotación, costes y frecuencia de reajuste">
        <div className="cards-2 flat">
          <div><h3 className="sub">Rotación y alfa</h3><p className="quiet">Las {official.length} carteras Long-Short del estudio con esta ponderación.</p>
            <Dots dots={official.map(([k, v]) => ({ label: label(k), x: v.turnover, y: v.net, color: tone(k), note: `${made(k)}; antes de costes, ${spct(v.gross)}; t = ${num(v.t, 2)}`, name: k === `four|all|A|${w}|ls` ? "ML Ensemble Value" : k === `tv|all|A|${w}|ls` ? "Traditional Value" : undefined }))} formatX={(v) => pct(v, 0)} formatY={(v) => pct(v)} titleX="Rotación anual" titleY="Alfa anual después de costes" height={320} label="Rotación y alfa de las carteras del estudio" />
            <div className="legend"><span><i style={{ background: TONE.portfolio }} />Ensemble de modelos</span><span><i style={{ background: "#9fb0c8" }} />ML Value</span><span><i style={{ background: TONE.tv }} />Traditional Value</span></div></div>
          <div><h3 className="sub">Frecuencia de reajuste de los pesos</h3><p className="quiet">Alfa anual de la gestión por valoración. Análisis posterior a los resultados: es una hipótesis para contrastar con otros datos.</p>
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Reajuste</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Estadístico t</th></tr></thead><tbody>{P.weights.filter((x) => x.w === w).map((x) => <tr key={x.reset}><td>{x.reset.charAt(0).toUpperCase() + x.reset.slice(1)}</td><td className="n">{spct(x.a)}</td><td className="n">{num(x.t, 2)}</td></tr>)}</tbody></table></div></div>
        </div>
      </Fold>
      <Fold title="Descomposición de la diferencia de alfa">
        <div className="cards-2 flat">
          <div><h3 className="sub">Señal, combinación y gestión</h3><p className="quiet">De Traditional Value con P/B a la cartera con todos los componentes.</p>
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Gestión</th><th scope="col" className="n">Señal con IA</th><th scope="col" className="n">Tres múltiplos</th><th scope="col" className="n">Política de gestión</th><th scope="col" className="n">Total</th></tr></thead><tbody>{split.map(({ p, v }) => <tr key={p}><td>{POLICY[p].name}</td>{v.map((x, i) => <td key={i} className="n">{x.t == null ? "–" : <>{i === 3 ? <b>{spct(x.a)}</b> : spct(x.a)}<small>t = {num(x.t, 2)}</small></>}</td>)}</tr>)}</tbody></table></div></div>
          <div><h3 className="sub">Agregación de la señal</h3><p className="quiet">Semillas, modelos y múltiplos, añadidos uno a uno.</p>
            <LineChart x={[0, 1, 2, 3]} steps={["1 semilla", "5 semillas", "4 modelos", "3 múltiplos"]} zero height={210} format={(v) => pct(v)} label="Alfa según la agregación de la señal" extra={(i) => <span>Rotación<b>{pct(ladder[i].turnover, 0)}</b></span>} series={[{ name: "Alfa antes de costes", color: "#8c86b3", values: ladder.map((x) => x.gross), dash: "5 4" }, { name: "Alfa después de costes", color: TONE.portfolio, values: ladder.map((x) => x.net) }]} />
            <Legend series={[{ name: "Antes de costes", color: "#8c86b3" }, { name: "Después de costes", color: TONE.portfolio }]} /></div>
        </div>
      </Fold>
      <Fold title="Desacuerdo entre modelos y error de valoración">
        <p className="quiet">Empresas en tres grupos, según la dispersión de las valoraciones de los modelos.</p>
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Desacuerdo</th><th scope="col" className="n">Error mediano</th><th scope="col" className="n">Empresas con pérdidas</th><th scope="col" className="n">Convergencia en un año <Tip text="Parte de la diferencia entre el valor estimado y el precio que ha desaparecido un año después." /></th></tr></thead><tbody>{P.confidence.map((c, i) => <tr key={i}><td>{["Bajo", "Medio", "Alto"][i]}</td><td className="n">{pct(c.error, 0)}</td><td className="n">{pct(c.losses, 0)}</td><td className="n">{pct(c.closed, 0)}</td></tr>)}</tbody></table></div>
        <p className="quiet">Un desacuerdo mayor se asocia a un error de valoración mayor, pero excluir esas empresas no mejora las carteras de forma estadísticamente significativa.</p>
      </Fold>
      <Fold title={`Contrastes estadísticos (${P.tests.length})`}>
        <div className="inline spread"><p className="quiet">Especificados antes de calcularlos. Tras corregir conjuntamente por los {P.tests.length}, {strong.length} son significativos al 5 % y ninguno compara la IA con Traditional Value. La corrección no incluye las {num(C.n)} variantes históricas.</p><button type="button" className="ghost" onClick={() => setAll(!all)}>{all ? "Ver solo los significativos" : `Ver los ${P.tests.length}`}</button></div>
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Contraste</th><th scope="col">Ponderación</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Intervalo del 95 %</th><th scope="col" className="n">Estadístico t</th><th scope="col" className="n">p <Tip text="Probabilidad de obtener un resultado al menos tan extremo si el efecto real fuera cero." /></th><th scope="col" className="n">p en su grupo <Tip text="Corregido por los contrastes del mismo grupo, según lo prefijado." /></th><th scope="col" className="n">p conjunto <Tip text={`Corregido por los ${P.tests.length} contrastes (Holm).`} /></th></tr></thead>
          <tbody>{(all ? P.tests : strong).map((t, i) => <tr key={i}><td>{testName(t)}</td><td>{t.w === "ew" ? "EW" : "VW"}</td><td className="n">{spct(t.a)}</td><td className="n">{spct(t.lo)} a {spct(t.hi)}</td><td className="n">{num(t.t, 2)}</td><td className="n">{p3(t.p)}</td><td className="n">{t.adj < 0.05 ? <b>{p3(t.adj)}</b> : p3(t.adj)}</td><td className="n">{t.adj60 < 0.05 ? <b>{p3(t.adj60)}</b> : p3(t.adj60)}</td></tr>)}</tbody></table></div>
      </Fold>
      <Fold title={`Experimentos históricos (${num(C.n)})`}>
        <p className="quiet">Variantes exploratorias anteriores a los contrastes. {C.k} superan t = 1,96 después de costes; con {num(C.n)} carteras independientes y sin alfa se esperarían unas {num(C.n * 0.025)}. Elegir la mejor por su resultado introduciría un sesgo de selección. Se pueden consultar una a una en el catálogo.</p>
        <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Familia</th><th scope="col">Ponderación</th><th scope="col" className="n">Variantes</th><th scope="col" className="n">Alfa mínimo</th><th scope="col" className="n">Mediana</th><th scope="col" className="n">Alfa máximo</th><th scope="col" className="n">Mediana antes de costes</th><th scope="col" className="n">Con t ≥ 1,96</th></tr></thead><tbody>{P.catalog.map((c, i) => <tr key={i}><td>{FAMILY[c.family] ?? c.family}</td><td>{c.w === "ew" ? "EW" : "VW"}</td><td className="n">{num(c.n)}</td><td className="n">{spct(c.lo)}</td><td className="n"><b>{spct(c.mid)}</b></td><td className="n">{spct(c.hi)}</td><td className="n">{spct(c.gross)}</td><td className="n">{c.significant}</td></tr>)}</tbody></table></div>
      </Fold>
      <p className="notice"><b>Limitaciones.</b> La base casi no incluye empresas que quebraran o dejaran de cotizar antes de 2020, y los resultados se recalcularán cuando se incorporen. No se descuenta el coste de tomar acciones prestadas. El periodo 2020-2025 está reservado y no se utiliza.</p>
    </>
  );
}
