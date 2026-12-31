// What the study proved and what it did not. Only published aggregates: it needs no licensed data.
import { useState, type ReactNode } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { num, pct, spct } from "../lib/format.ts";
import { POLICY, type Policy, type StudyTest } from "../lib/portfolios.ts";
import { Dots, Intervals, LineChart, type Interval } from "../ui/charts.tsx";
import { TONE } from "../ui/finance.ts";
import { Panel, Seg, Tip } from "../ui/parts.tsx";
import { PORTFOLIOS as P } from "./portfolioData.ts";

type W = "ew" | "vw";
const SIGNAL: Record<string, string> = { lnm2b: MULTIPLES[0].name, lnv2a: MULTIPLES[1].name, lnv2s: MULTIPLES[2].name, combinado: "Los tres múltiplos" };
const RULE: Record<string, string> = {
  D: "Por valoración: su propio alfa", "D - A": "Por valoración, frente a mensual", "D(IA) - D(TV)": "IA frente a tradicional, por valoración", "A_N - A (numero de posiciones)": "Tener más empresas", "D_R - A_N (criterio de venta)": "Vender al cerrarse la diferencia",
  "D - D_R (pesos flexibles)": "Dejar flotar los pesos", "D - B": "Por valoración, frente a solapada", "D - C": "Por valoración, frente a banda 20/40", "B - A": "Solapada, frente a mensual", "C - A": "Banda 20/40, frente a mensual", "Q - A": "Trimestral, frente a mensual",
  "D12 - D": "Añadir una revisión anual", "DK - D": "Añadir el filtro de confianza", "semillas antes - despues": "Promediar las semillas antes de elegir", "long-only D - TV": "Solo compras: frente a tradicional", "long-only D - universo": "Solo compras: frente a todas las valoradas", "long-only D - mercado": "Solo compras: frente a la bolsa",
};
const testName = (t: StudyTest) => (t.block === "reglas" ? RULE[t.test] ?? t.test : t.family === "III" ? `Combinar los tres múltiplos, ${t.test === "IA" ? "con IA" : "sin IA"}` : `IA frente a tradicional: ${SIGNAL[t.test]}, ${POLICY[t.policy as Policy].short}`);
const VARIANT: Record<string, string> = { base: "La prueba principal", "coste 0 pb": "Sin costes", "coste 50 pb": "Con el doble de costes", "senal retrasada un mes": "Con la señal un mes más tarde", "FF6 + reversion": "Añadiendo el factor de reversión", "IA controlando por FF6 y Traditional Value": "Descontando el valor tradicional", "1990-1999": "Solo 1990-1999", "2000-2009": "Solo 2000-2009", "2010-2019": "Solo 2010-2019" };
const FAMILY: Record<string, string> = { A: "Un modelo y un múltiplo", "B (referencias del paper)": "Las del artículo", C: "Un modelo, tres múltiplos", D: "Varios modelos", E: "Filtro de confianza" };
const row = (label: string, x: { a: number; t: number; lo: number; hi: number }, extra = "", color?: string): Interval => ({ label, value: x.a, lo: x.lo, hi: x.hi, color, note: `t = ${num(x.t, 2)}${extra}` });
const p3 = (v: number) => (v < 0.001 ? "< 0,001" : v < 0.01 ? v.toFixed(3).replace(".", ",") : num(v, 2));

export function Evidence({ head }: { head: ReactNode }) {
  const [w, setW] = useState<W>("ew");
  const [all, setAll] = useState(false);
  const against = P.tests.filter((t) => t.block === "ia" && t.family !== "III" && t.w === w), key = against.filter((t) => t.test === "combinado");
  const versus = P.tests.filter((t) => (t.test === "D(IA) - D(TV)" || (t.block === "ia" && t.family !== "III")));
  const official = Object.entries(P.official).filter(([k]) => k.split("|")[3] === w && k.endsWith("|ls"));
  const tone = (k: string) => (k.startsWith("tv") ? TONE.tv : k.startsWith("gbm") ? "#9fb0c8" : TONE.portfolio);
  const who: Record<string, string> = { four: "IA, 4 modelos", six: "IA, 6 modelos", tv: "Valor tradicional", gbm: "GBM del artículo" }, what: Record<string, string> = { all: "tres múltiplos", m2b: MULTIPLES[0].name, v2a: MULTIPLES[1].name, v2s: MULTIPLES[2].name };
  const label = (k: string) => { const [a, b, c] = k.split("|"); return `${who[a]} · ${what[b]} · ${POLICY[c as Policy].short}`; };
  const best = versus.reduce((a, b) => (b.t > a.t ? b : a)), strong = P.tests.filter((t) => t.adj60 < 0.05);
  const steps = ["L0", "L1", "L2", "L3"], ladder = steps.map((l) => P.ladder.find((x) => x.level === l && x.w === w)!);
  const C = P.catalog.reduce((s, c) => ({ n: s.n + c.n, k: s.k + c.significant }), { n: 0, k: 0 });
  const split = (["A", "C", "D"] as Policy[]).map((p) => ({ p, v: ["IA", "combinar", "gestion", "total"].map((e) => P.split.find((x) => x.policy === p && x.w === w && x.effect === e)!) }));
  return (
    <div className="split">
      <div className="main-col">
        {head}
        <section className="bt-verdict"><div>
          <p className="tags"><span className="verdict-chip no">Sin pruebas</span><span>Estudio de 1990 a 2019, resultados preliminares</span></p>
          <h2>La IA valora mejor las empresas, pero no hay pruebas de que gane más que el valor tradicional</h2>
          <p>De las {versus.length} comparaciones entre las dos, ninguna queda en pie al corregir por el número de pruebas. La más favorable da {spct(best.a)} al año con t = {num(best.t, 2)}, que suelta parecería concluyente. Casi todas apuntan a favor de la IA, así que tampoco se puede descartar una ventaja pequeña.</p>
        </div></section>
        <div className="inline sub-head"><Seg label="Reparto del dinero" value={w} onChange={setW} options={[{ v: "ew", t: "Lo mismo en cada empresa" }, { v: "vw", t: "Según su capitalización" }]} /></div>
        <div className="cards-2">
          <Panel title="IA menos valor tradicional" note="Alfa anual que añade cambiar la mediana del mercado por los modelos, con las mismas reglas. Punto hueco: el intervalo del 95 % incluye el cero.">
            <Intervals rows={[...key, ...P.tests.filter((t) => t.test === "D(IA) - D(TV)" && t.w === w).map((t) => ({ ...t, policy: "D", test: "combinado" })), ...against.filter((t) => t.test !== "combinado")].map((t) => row(`${SIGNAL[t.test]}, ${POLICY[t.policy as Policy].short}`, t, `; p corregido, ${p3(t.adj)}`, t.test === "combinado" ? TONE.portfolio : "#8c86b3"))} format={(v) => pct(v)} label="Diferencias entre IA y valor tradicional" />
            <p className="quiet">El intervalo es el de cada prueba por separado. El valor p que cuenta es el corregido, que aparece al pasar por encima.</p>
          </Panel>
          <Panel title="¿Aguanta si cambia algo?" note="La diferencia de la cartera principal, con gestión mensual, en otras condiciones.">
            <Intervals rows={P.robustness.filter((x) => x.w === w).map((x) => row(VARIANT[x.variant] ?? x.variant, x, "", /^\d/.test(x.variant) ? TONE.tv : TONE.portfolio))} format={(v) => pct(v)} label="Pruebas de robustez" />
            <p className="quiet">La ventaja se concentra en 2000-2009 y desaparece en la última década.</p>
          </Panel>
        </div>
        <div className="cards-2">
          <Panel title="Rotación y resultado" note={`Las ${official.length} carteras de compra y corto del estudio: lo que se renuevan al año y el alfa que dejan tras los costes.`}>
            <Dots dots={official.map(([k, v]) => ({ label: label(k), x: v.turnover, y: v.net, color: tone(k), note: `antes de costes, ${spct(v.gross)}; t = ${num(v.t, 2)}`, name: k === `four|all|A|${w}|ls` ? "Principal" : k === `tv|all|A|${w}|ls` ? "Tradicional" : undefined }))} formatX={(v) => pct(v, 0)} formatY={(v) => pct(v)} titleX="Rotación anual" titleY="Alfa anual después de costes" height={340} label="Rotación y alfa de las carteras del estudio" />
            <div className="legend"><span><i style={{ background: TONE.portfolio }} />IA, varios modelos</span><span><i style={{ background: "#9fb0c8" }} />GBM del artículo</span><span><i style={{ background: TONE.tv }} />Valor tradicional</span></div>
          </Panel>
          <Panel title="De dónde sale la diferencia" note="Cada fila parte del valor tradicional con el P/VC y suma una pieza hasta llegar a la cartera completa.">
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Gestión</th><th scope="col" className="n">Usar IA</th><th scope="col" className="n">Combinar múltiplos</th><th scope="col" className="n">Cambiar la gestión</th><th scope="col" className="n">Total</th></tr></thead><tbody>{split.map(({ p, v }) => <tr key={p}><td>{POLICY[p].name}</td>{v.map((x, i) => <td key={i} className="n">{x.t == null ? "–" : <>{i === 3 ? <b>{spct(x.a)}</b> : spct(x.a)}<small>t = {num(x.t, 2)}</small></>}</td>)}</tr>)}</tbody></table></div>
            <h3 className="sub">Promediar semillas, luego modelos y luego múltiplos</h3>
            <LineChart x={[0, 1, 2, 3]} steps={["Una semilla", "5 semillas", "4 modelos", "3 múltiplos"]} zero height={210} format={(v) => pct(v)} label="Escalera de combinación" extra={(i) => <span>Rotación<b>{pct(ladder[i].turnover, 0)}</b></span>} series={[{ name: "Alfa antes de costes", color: "#8c86b3", values: ladder.map((x) => x.gross), dash: "5 4" }, { name: "Alfa después de costes", color: TONE.portfolio, values: ladder.map((x) => x.net) }]} />
          </Panel>
        </div>
        <div className="cards-2">
          <Panel title="Dejar flotar los pesos salió caro" note={w === "ew" ? "Alfa anual de la gestión por valoración, según cada cuánto se igualan los pesos. Es de lo poco que resiste la corrección de las 60 pruebas." : "Alfa anual de la gestión por valoración, según cada cuánto se igualan los pesos. Con pesos por capitalización apenas cambia."}>
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Se igualan</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">t</th></tr></thead><tbody>{P.weights.filter((x) => x.w === w).map((x) => <tr key={x.reset}><td>{x.reset.charAt(0).toUpperCase() + x.reset.slice(1)}</td><td className="n">{spct(x.a)}</td><td className="n">{num(x.t, 2)}</td></tr>)}</tbody></table></div>
            <p className="quiet">Se analizó después de ver los resultados: es una hipótesis para comprobar con otros datos, no una prueba.</p>
          </Panel>
          <Panel title="Si los modelos discrepan, se equivocan más" note="Empresas en tres grupos, según lo que discrepan los modelos al valorarlas.">
            <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Desacuerdo</th><th scope="col" className="n">Error mediano</th><th scope="col" className="n">Con pérdidas</th><th scope="col" className="n">Diferencia que se cierra <Tip text="Parte de la diferencia entre valor y precio que ha desaparecido un año después." /></th></tr></thead><tbody>{P.confidence.map((c, i) => <tr key={i}><td>{["Poco", "Medio", "Mucho"][i]}</td><td className="n">{pct(c.error, 0)}</td><td className="n">{pct(c.losses, 0)}</td><td className="n">{pct(c.closed, 0)}</td></tr>)}</tbody></table></div>
            <p className="quiet">El desacuerdo avisa del error, pero descartar esas empresas no mejoró las carteras de forma demostrable.</p>
          </Panel>
        </div>
        <Panel title="Las 60 pruebas, sin quitar ninguna" note={`Fijadas por escrito antes de calcularlas. Tras corregir por las 60 quedan ${strong.length}, y ninguna compara la IA con el valor tradicional. Esta corrección no cuenta las ${num(C.n)} carteras anteriores.`} action={<button type="button" className="ghost" onClick={() => setAll(!all)}>{all ? "Ver solo las que resisten" : "Ver las 60"}</button>}>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Prueba</th><th scope="col">Pesos</th><th scope="col" className="n">Alfa anual</th><th scope="col" className="n">Intervalo del 95 %</th><th scope="col" className="n">t</th><th scope="col" className="n">p <Tip text="Probabilidad de ver algo así por azar si no hubiera efecto." /></th><th scope="col" className="n">p en su grupo <Tip text="Corregido por las pruebas del mismo grupo, como se fijó de antemano." /></th><th scope="col" className="n">p entre las 60</th></tr></thead>
            <tbody>{(all ? P.tests : strong).map((t, i) => <tr key={i}><td>{testName(t)}</td><td>{t.w === "ew" ? "Iguales" : "Por tamaño"}</td><td className="n">{spct(t.a)}</td><td className="n">{spct(t.lo)} a {spct(t.hi)}</td><td className="n">{num(t.t, 2)}</td><td className="n">{p3(t.p)}</td><td className="n">{t.adj < 0.05 ? <b>{p3(t.adj)}</b> : p3(t.adj)}</td><td className="n">{t.adj60 < 0.05 ? <b>{p3(t.adj60)}</b> : p3(t.adj60)}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title={`El catálogo anterior: ${num(C.n)} carteras`} note={`Se probaron antes, para explorar: son ${num(C.n)} de las 702 variantes calculadas. Solo ${C.k} pasan de t = 1,96 después de costes; por puro azar se esperarían unas ${num(C.n * 0.025)}. Elegir la mejor habría sido hacer trampa.`}>
          <div className="scroll"><table className="data tight"><thead><tr><th scope="col">Tipo</th><th scope="col">Pesos</th><th scope="col" className="n">Carteras</th><th scope="col" className="n">Peor alfa</th><th scope="col" className="n">Mediana</th><th scope="col" className="n">Mejor alfa</th><th scope="col" className="n">Mediana antes de costes</th><th scope="col" className="n">Con t ≥ 1,96</th></tr></thead><tbody>{P.catalog.map((c, i) => <tr key={i}><td>{FAMILY[c.family] ?? c.family}</td><td>{c.w === "ew" ? "Iguales" : "Por tamaño"}</td><td className="n">{num(c.n)}</td><td className="n">{spct(c.lo)}</td><td className="n"><b>{spct(c.mid)}</b></td><td className="n">{spct(c.hi)}</td><td className="n">{spct(c.gross)}</td><td className="n">{c.significant}</td></tr>)}</tbody></table></div>
        </Panel>
        <p className="notice"><b>Lo que falta por saber.</b> La base casi no tiene empresas que quebraran o dejaran de cotizar antes de 2020; todo se repetirá cuando se incorporen. Tampoco se cuenta lo que cuesta tomar acciones prestadas. Los años 2020 a 2025 no se usan aquí.</p>
      </div>
    </div>
  );
}
