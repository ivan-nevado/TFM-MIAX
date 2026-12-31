// Part A of the study: why the multiples change, for any multiple and any two months.
import { useEffect, useMemo, useState } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { EXAMPLE, FLAT, nearby, readCross, reading, split, type Cross, type Split } from "../lib/drivers.ts";
import { month, mult, num, pct, signed, smult, spct } from "../lib/format.ts";
import { Legend, LineChart, Waterfall } from "../ui/charts.tsx";
import { Loading, Panel, Problem, Seg, Stat, Tip } from "../ui/parts.tsx";
import { MonthYear, Rail, lengthOf } from "../ui/Period.tsx";
import tableUrl from "./crossMonths.bin?url";
import { CROSS } from "./crossMonths.ts";
import { Block, Head, Hyps } from "./studyParts.tsx";

const VALUATION = "var(--violet)", FIRMS = "var(--cyan)", TOTAL = "var(--ink)";
const points = (v: number, d = 0) => signed(`${num(v * 100, d)} p. p.`, Number((v * 100).toFixed(d)));
const show = { x: mult, dx: smult, dp: (v: number) => spct(v, 0), p: (v: number) => pct(v, 0) };

/** Months to start and end, with the reason for each stretch. */
const STRETCHES: { name: string; from: number; to: number; why: string }[] = [
  { name: "1990–2019", from: 199001, to: 201912, why: "Todo el periodo del estudio" },
  { name: "Años 90", from: 199001, to: 199912, why: "De enero de 1990 a diciembre de 1999" },
  { name: "Pinchazo puntocom", from: 200003, to: 200209, why: "Del máximo tecnológico de marzo de 2000 al mínimo de 2002" },
  { name: "Crisis financiera", from: 200710, to: 200902, why: "Del máximo de la bolsa en octubre de 2007 al mínimo de principios de 2009" },
  { name: "2010–2019", from: 201001, to: 201912, why: "De enero de 2010 a diciembre de 2019" },
];

/** Firms of then and now, valued as then and as now. */
function Grid({ s, before, after }: { s: Split; before: string; after: string }) {
  const cell = (v: number, note: string, className = "") => <td className={className}><strong>{mult(v)}</strong><small>{note}</small></td>;
  return (
    <div className="scroll">
      <table className="cross">
        <thead><tr><td /><th scope="col">Empresas de {before}</th><th scope="col">Empresas de {after}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Con el modelo de {before}</th>{cell(s.cells.before, "Punto de partida", "real")}{cell(s.cells.onlyFirms, "Solo cambian las empresas", "firms")}</tr>
          <tr><th scope="row">Con el modelo de {after}</th>{cell(s.cells.onlyModel, "Solo cambia la forma de valorar", "valuation")}{cell(s.cells.after, "Punto de llegada", "real")}</tr>
        </tbody>
      </table>
    </div>
  );
}

const Key = () => (
  <div className="effects">
    <div><h3><i style={{ background: FIRMS }} />Efecto fundamentales</h3><p>Las empresas han cambiado: crecen más o menos, ganan más o menos, tienen otro tamaño, otro riesgo u otro sector.</p></div>
    <div><h3><i style={{ background: VALUATION }} />Efecto valoración</h3><p>Ha cambiado el múltiplo que corresponde a unas mismas características. Es como aplicar dos tarifas distintas a la misma empresa.</p></div>
  </div>
);

function Explorer({ c, t, setT }: { c: Cross; t: number; setT: (t: number) => void }) {
  const last = c.months.length - 1, at = (m: number) => c.months.indexOf(m);
  const [[a, b], set] = useState<[number, number]>([0, last]);
  // two different months, always in order: the end that did not move follows
  const pick = (i: number, j: number) => { if (i < j) return set([i, j]); if (i !== a) set([Math.min(i, last - 1), Math.min(i, last - 1) + 1]); else set([Math.max(j, 1) - 1, Math.max(j, 1)]); };
  const move = (by: number) => { const d = Math.max(-a, Math.min(last - b, by)); set([a + d, b + d]); };
  const M = MULTIPLES[t], from = c.months[a], to = c.months[b];
  const level = useMemo(() => c.months.map((_, i) => Math.exp(c.g(t, i, i))), [c, t]);
  const seen = useMemo(() => c.observed[t].map(Math.exp), [c, t]);
  const path = useMemo(() => Array.from({ length: b - a + 1 }, (_, i) => split(c, t, a, a + i)), [c, t, a, b]);
  const near = useMemo(() => nearby(c, t, a, b), [c, t, a, b]);
  const s = path[path.length - 1], read = reading(s, M.name, from, to, [c.firms[a], c.firms[b]], b - a, near?.leads ?? true, show);
  const x = c.months.slice(a, b + 1), flat = Math.abs(s.log) < FLAT;
  const levels = [{ name: "Según el modelo", color: TOTAL, values: level.slice(a, b + 1) }, { name: "Observado en el mercado", color: "#8fa0ba", values: seen.slice(a, b + 1), dash: "4 4" }];
  const effects = [
    { name: "Cambio total", color: TOTAL, values: path.map((p) => p.points), dash: "5 4" },
    { name: "Efecto valoración", color: VALUATION, values: path.map((p) => p.valuation.points), width: 3 },
    { name: "Efecto fundamentales", color: FIRMS, values: path.map((p) => p.firms.points), width: 3 },
  ];
  const range = (w: [number, number]) => { const [lo, hi] = [...w].sort((p, q) => p - q).map((v) => spct(Math.exp(v) - 1, 0)); return lo === hi ? lo : `entre ${lo} y ${hi}`; };
  return (
    <>
      <section className="period" aria-label="Múltiplo y periodo">
        <div className="period-top">
          <Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((m, i) => ({ v: i, t: m.name }))} />
          <div className="period-now"><small>{M.long}</small><strong>{month(from)} – {month(to)}</strong><span>{lengthOf(b - a)}</span></div>
          <div className="period-dates"><MonthYear label="Desde" id="a-from" value={from} months={c.months} onChange={(m) => pick(at(m), b)} /><MonthYear label="Hasta" id="a-to" value={to} months={c.months} onChange={(m) => pick(a, at(m))} /></div>
        </div>
        <Rail months={c.months} line={level} a={a} b={b} onSet={pick} onMove={move} onYear={(y) => pick(at(y * 100 + 1), at(y * 100 + 12))} note={`De fondo, el ${M.name} típico de cada mes.`} />
        <div className="period-mode">
          <div className="chips quick-time" role="group" aria-label="Periodos de interés">{STRETCHES.map((k) => <button key={k.name} type="button" className="chip" title={k.why} aria-pressed={from === k.from && to === k.to} onClick={() => set([at(k.from), at(k.to)])}>{k.name}</button>)}</div>
          <span className="quiet rail-note">De fondo, el {M.name} típico<Tip text="Arrastra los extremos, pulsa un año o elige los meses. Se comparan los cierres de los dos meses elegidos." /></span>
        </div>
      </section>

      <section className="bt-verdict finding" aria-live="polite">
        <div>
          <h2>{read.title}</h2>
          <p>{read.text}</p>
          {read.warnings.map((w) => <p key={w} className="caution">{w}</p>)}
        </div>
      </section>
      <div className="stats effects-4">
        <Stat label={month(from)} value={mult(s.start)} note={`${M.name} típico al empezar`} help="La media geométrica del múltiplo que el modelo de ese mes da a las empresas de ese mes. 2,00x en P/VC es pagar 2 $ por cada dólar de patrimonio contable." />
        <Stat label="Efecto fundamentales" value={smult(s.firms.turns)} note={`${points(s.firms.points)} sobre el inicial`} />
        <Stat label="Efecto valoración" value={smult(s.valuation.turns)} note={`${points(s.valuation.points)} sobre el inicial`} />
        <Stat label={month(to)} value={mult(s.end)} note={`${smult(s.turns)} · ${spct(s.points, 0)} sobre el inicial`} />
      </div>
      <div className="cards-2">
        <Panel title="Del múltiplo inicial al final" note={`${M.name}, en veces (x). Cada barra parte de donde acaba la anterior.`}>
          <Waterfall height={300} format={mult} change={smult} label={`Cascada del ${M.name}: de ${mult(s.start)} a ${mult(s.end)}`}
            start={{ label: month(from), value: s.start, color: "#aebbd0", note: "Inicial" }} end={{ label: month(to), value: s.end, color: TOTAL, note: "Final" }}
            steps={[{ label: "Fundamentales", value: s.firms.turns, color: FIRMS, note: points(s.firms.points) }, { label: "Valoración", value: s.valuation.turns, color: VALUATION, note: points(s.valuation.points) }]} />
        </Panel>
        <Panel title="Cómo se acumula cada efecto" note={`Cambio desde ${month(from)}, en % del múltiplo inicial. Los dos efectos suman el total.`}>
          <Legend series={effects} />
          <LineChart x={x} series={effects} format={(v) => spct(v, 0)} height={262} zero label={`Efectos acumulados en el ${M.name}`} />
        </Panel>
      </div>
      <Panel title={`Evolución del ${M.name}`} note={`En veces (x): cuántos dólares se pagan por cada dólar de ${M.of}. Empresa típica de cada mes.`} action={<Legend series={levels} />}>
        <LineChart x={x} series={levels} format={mult} height={210} label={`${M.name} típico de cada mes`} />
      </Panel>
      <Panel title="Cómo leer estos números">
        <div className="prose">
          <Block title="Veces (x)"><p>El múltiplo pasa de {mult(s.start)} a {mult(s.end)}. Los {smult(s.turns)} de diferencia son la suma de {smult(s.firms.turns)} de fundamentales y {smult(s.valuation.turns)} de valoración. Las cifras están redondeadas.</p></Block>
          <Block title="Porcentajes"><p>El {spct(s.points, 0)} es el cambio sobre el múltiplo inicial. Los puntos porcentuales (p. p.) dicen cuánto de ese {spct(s.points, 0)} pone cada efecto: {points(s.firms.points)} los fundamentales y {points(s.valuation.points)} la valoración.</p></Block>
          <Block title="Reparto del cambio"><p>{flat ? "El múltiplo apenas cambia en total, así que repartir ese cambio en porcentajes no tendría sentido." : s.share == null ? "Los efectos van en sentidos contrarios: uno sube el múltiplo y el otro lo baja. Por eso no damos un reparto en porcentajes, que saldría por encima del 100 %." : `El ${pct(s.share, 0)} del cambio es efecto valoración y el ${pct(1 - s.share, 0)}, efecto fundamentales.`}</p></Block>
          <Block title="¿Y si empezara en otro mes?"><p>{near ? `Empezando entre ${month(near.from)} y ${month(near.to)}, y con el mismo final, la valoración aportaría de ${points(near.valuation[0])} a ${points(near.valuation[1])}, y los fundamentales, de ${points(near.firms[0])} a ${points(near.firms[1])} sobre el múltiplo inicial.` : "En un periodo tan corto, mover el mes de partida cambia por completo la comparación. Prueba con al menos dos años."}</p></Block>
        </div>
        <details className="inner">
          <summary>Ver las cuatro valoraciones de este periodo</summary>
          <p className="quiet">Las mismas casillas del ejemplo, con los datos reales. Las dos de color son contrafactuales: nadie llegó a pagar esos múltiplos.</p>
          <Grid s={s} before={month(from)} after={month(to)} />
          <p className="quiet">Cada efecto se mide por dos caminos y se toma la media. Según el camino, los fundamentales mueven el múltiplo {range(s.firms.ways)} y la valoración, {range(s.valuation.ways)}. Cuanto más se parezcan los dos caminos, más claro es el reparto.</p>
        </details>
      </Panel>
    </>
  );
}

export function Drivers({ t, setT }: { t: number; setT: (t: number) => void }) {
  const [c, setC] = useState<Cross | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    fetch(tableUrl).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((d) => setC(readCross(d, CROSS))).catch(() => setFailed(true));
  };
  useEffect(load, []);
  const e = EXAMPLE;
  return (
    <>
      <Head id="estudio-a" model="paper" letter="A" question="¿Por qué cambian los múltiplos de valoración?" lead="Cuando un múltiplo sube o baja, puede ser porque las empresas son distintas o porque a unas empresas iguales se les asigna otro valor. Aquí separamos las dos cosas." />
      <Panel title="La idea, con un ejemplo" note="Números inventados para entender el cálculo. Los reales están más abajo.">
        <div className="idea">
          <div>
            <ol className="steps">
              <li><b>Un modelo por mes.</b> Cada mes entrenamos un modelo que aprende qué múltiplo corresponde a cada tipo de empresa en ese momento.</li>
              <li><b>Cruzamos las fechas.</b> Valoramos las empresas de después con el modelo de antes, y las de antes con el de después.</li>
              <li><b>Comparamos.</b> Si solo cambian las empresas, vemos el efecto fundamentales. Si solo cambia el modelo, el efecto valoración.</li>
            </ol>
          </div>
          <div>
            <Grid s={e} before="antes" after="después" />
            <p className="quiet">El múltiplo pasa de {mult(e.start)} a {mult(e.end)}. Las dos casillas de color son la pregunta «¿y si solo hubiera cambiado una cosa?».</p>
          </div>
        </div>
        <Key />
        <div className="sums">
          <p><i style={{ background: FIRMS }} /><span><strong>Fundamentales.</strong> De 2,00x a 2,40x con el modelo de antes (+0,40x) y de 2,50x a 3,00x con el de después (+0,50x). Media:</span><b>{smult(e.firms.turns)}</b></p>
          <p><i style={{ background: VALUATION }} /><span><strong>Valoración.</strong> De 2,00x a 2,50x con las empresas de antes (+0,50x) y de 2,40x a 3,00x con las de después (+0,60x). Media:</span><b>{smult(e.valuation.turns)}</b></p>
          <p className="total"><span>Los dos efectos suman todo el cambio, de {mult(e.start)} a {mult(e.end)}:</span><b>{smult(e.turns)}</b></p>
        </div>
      </Panel>

      {failed ? <Problem text="No se han podido cargar los datos de esta parte." retry={load} /> : c ? <Explorer c={c} t={t} setT={setT} /> : <Panel><Loading /></Panel>}

      <Panel title="Para qué sirve y qué no dice">
        <div className="prose">
          <Block title="Para qué sirve"><p>Para no confundir dos historias. Un múltiplo más alto por fundamentales refleja empresas con otro perfil. Por valoración, refleja que el mismo perfil se paga de otra manera, y eso afecta a comparar una empresa con su propia historia.</p></Block>
          <Block title="No es una causa"><p>Es un reparto estadístico. El efecto valoración puede recoger tipos de interés, apetito por el riesgo, expectativas o activos que no aparecen en las cuentas. El cálculo no distingue entre ellos.</p></Block>
          <Block title="No mide sobrevaloración"><p>Que el efecto valoración sea positivo significa que se paga más que antes por características parecidas, no que se pague demasiado. Ninguna de las dos fechas es el precio «correcto».</p></Block>
        </div>
      </Panel>
      <Panel title="Qué esperábamos y qué ha pasado" note="Predicciones escritas antes de ver los resultados, con fechas fijas y el GBM ajustado (M6a). No cambian con el periodo elegido arriba.">
        <Hyps items={[
          { text: "En la burbuja de finales de los 90, la subida viene sobre todo del efecto valoración.", verdict: "yes", detail: "Entre 1998 y 2000, comparado con junio de 1990, ocurre en más de 9 de cada 10 meses en el P/VC y el EV/Activos, y en 86 de cada 100 en el EV/Ventas." },
          { text: "Desde 2010 vuelve a pasar: más de la mitad de la subida es efecto valoración.", verdict: "yes", detail: "Entre 2015 y 2019, comparado con junio de 2010, en casi todos los meses (del 95 % al 100 %). En 2019 la subida no se concentra en una característica: es sobre todo el nivel general. Depende del mes: junio de 2010 fue un mínimo relativo de la bolsa. Con el modelo del explorador, si se parte de enero a abril, en el P/VC y el EV/Ventas los dos efectos pesan parecido." },
          { text: "El efecto valoración es positivo en 2018 y 2019 frente a 1990, a 2000 y a 2010.", verdict: "yes", detail: "Se cumple frente a junio de cada uno de esos años en prácticamente todos los meses." },
        ]} />
      </Panel>
      <details className="fold method">
        <summary>Detalle del método y sus límites</summary>
        <div className="prose">
          <Block title="La fórmula"><p>G(m, e) es la media del logaritmo del múltiplo que el modelo del mes m da a las empresas del mes e. El cambio total es G(2, 2) − G(1, 1).</p>
            <p>Fundamentales: ½ [G(1, 2) − G(1, 1) + G(2, 2) − G(2, 1)].</p><p>Valoración: ½ [G(2, 1) − G(1, 1) + G(2, 2) − G(1, 2)].</p>
            <p>Tomar la media de los dos órdenes evita elegir uno a capricho. Es la descomposición de Oaxaca-Blinder en su versión simétrica, igual al valor de Shapley con dos factores.</p></Block>
          <Block title="De logaritmos a veces"><p>El cálculo se hace en logaritmos porque el modelo se entrena así. Para mostrarlo en veces y en porcentaje, los dos efectos se multiplican por el mismo factor (la media logarítmica del múltiplo inicial y el final), de modo que conservan su signo y su reparto y siguen sumando el total. El múltiplo típico es una media geométrica, menos sensible a valores extremos que la aritmética.</p></Block>
          <Block title="Qué viene del artículo y qué no"><p>Geertsema y Lu (2023) entrenan un modelo cada mes y estudian cómo cambia la importancia de las variables. No hacen esta descomposición: es una extensión nuestra que aprovecha sus modelos mensuales.</p></Block>
          <Block title="Qué modelo se usa"><p>{CROSS.model}</p></Block>
          <Block title="Depende de lo que el modelo ve"><p>Usa 97 variables: casi todas contables, el sector y algunas de mercado, como la beta o el comportamiento reciente de la acción. Lo que no está en ellas, como parte de los intangibles, puede acabar en el efecto valoración. Otro modelo u otras variables darían otro reparto.</p></Block>
          <Block title="Las empresas no son las mismas"><p>Cada mes se valora a las que había en la muestra, así que el efecto fundamentales también recoge entradas y salidas. La base tiene sobre todo empresas que han llegado hasta hoy, y las cuentas pueden estar corregidas después. A principios de los 90 hay pocas empresas ({num(CROSS.firms[0])} en enero de 1990).</p></Block>
        </div>
      </details>
    </>
  );
}
