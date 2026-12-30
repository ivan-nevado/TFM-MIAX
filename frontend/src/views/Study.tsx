import { useState, type ReactNode } from "react";
import { MULTIPLES } from "../engine/catalog.ts";
import { pct, spct } from "../lib/format.ts";
import { Columns, Legend, LineChart, Rows } from "../ui/charts.tsx";
import { Panel, Seg, Stat } from "../ui/parts.tsx";
import { STUDY as S } from "./studyData.ts";

type Verdict = "yes" | "no";
interface Hyp { text: string; verdict: Verdict; detail: string }

function Hyps({ items }: { items: Hyp[] }) {
  return (
    <ul className="hyps">
      {items.map((h) => (
        <li key={h.text}>
          <div><p>{h.text}</p><small>{h.detail}</small></div>
          <span className={`verdict-chip ${h.verdict}`}>{h.verdict === "yes" ? "Se cumple" : "No se cumple"}</span>
        </li>
      ))}
    </ul>
  );
}

function Head({ id, letter, question, lead }: { id: string; letter: string; question: string; lead: string }) {
  return (
    <header className="study-head" id={id}>
      <h2>{question}<span className="study-tag" aria-label={`Parte ${letter}`}>{letter}</span></h2>
      <p>{lead}</p>
    </header>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => <div><h3>{title}</h3><div className="study-text">{children}</div></div>;

const view = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const up = (v: number) => Math.exp(v) - 1; // a change in logs, read as a change in the multiple
const QS = ["Más barata", "2", "3", "4", "Más cara"];

export function StudyView() {
  const [t, setT] = useState(0);
  const [ref, setRef] = useState<"1990" | "2010">("2010");
  const M = MULTIPLES[t];
  const a = S.A[ref];
  const lines = [
    { name: "El mercado paga más por lo mismo", color: "var(--violet)", values: [...a.repricing[t]] },
    { name: "Las empresas son distintas", color: "var(--cyan)", values: [...a.composition[t]] },
  ];
  const q = S.B.quintiles[t].map(up);
  const sh = S.B.shares[t];
  return (
    <div className="main-col study">
      <header className="page-head">
        <div><h1>Estudio</h1><p>Qué hemos preguntado a 30 años de datos, cómo lo hemos mirado y qué hemos encontrado.</p></div>
        <Seg label="Múltiplo" value={t} onChange={setT} options={MULTIPLES.map((m, i) => ({ v: i, t: m.name }))} />
      </header>
      <section className="bt-verdict">
        <div>
          <h2>Cuatro preguntas sobre cómo se valoran las empresas</h2>
          <p>Hemos usado el modelo de esta herramienta sobre más de 420.000 valoraciones de empresas de Estados Unidos, de 1990 a 2019. Antes de mirar cada resultado dejamos escrito qué esperábamos. Aquí están todas las respuestas, también las que no salieron como pensábamos. Con el {M.long.toLowerCase()} seleccionado arriba se ven los gráficos; el resto del texto vale para los tres múltiplos.</p>
        </div>
      </section>
      <nav className="study-nav" aria-label="Partes del estudio">
        {[["a", "A", "Por qué suben los múltiplos"], ["b", "B", "Si se corrigen los errores"], ["c", "C", "Pagar deuda con caja"], ["d", "D", "Dónde falla más"]].map(([id, l, n]) => (
          <button key={id} type="button" onClick={() => view(`estudio-${id}`)}><b>{l}</b>{n}</button>
        ))}
      </nav>

      {/* A ----------------------------------------------------------------------------------- */}
      <Head id="estudio-a" letter="A" question="¿Por qué suben los múltiplos?" lead="Si hoy se paga más por cada dólar de ventas o de activos que hace veinte años, ¿es porque las empresas son mejores o porque el mercado paga más por lo mismo?" />
      <Panel title="Cómo lo hemos mirado">
        <div className="prose">
          <Block title="La idea"><p>Comparamos dos meses. Primero valoramos las empresas de hoy con lo que pagaba el mercado entonces, y las de entonces con lo que paga hoy. Así separamos dos efectos: el de que las empresas hayan cambiado (más crecimiento, más márgenes) y el de que el mercado pague más por unas cuentas parecidas.</p></Block>
          <Block title="Qué esperábamos"><p>Que en las dos grandes subidas, la de finales de los años 90 y la de 2010 a 2019, pesara más el segundo efecto: no se pagaba más porque las empresas fueran distintas, sino porque el mercado estaba dispuesto a pagar más.</p></Block>
        </div>
      </Panel>
      <Panel title="Qué esperábamos y qué ha pasado">
        <Hyps items={[
          { text: "En la burbuja de finales de los 90 el aumento viene sobre todo de que el mercado paga más, no de que las empresas fueran distintas.", verdict: "yes", detail: "Entre 1998 y 2000 ocurre en más de 9 de cada 10 meses en el P/VC y el EV/Activos, y en 86 de cada 100 en el EV/Ventas." },
          { text: "Entre 2010 y 2019 vuelve a pasar: más de la mitad del aumento es pagar más.", verdict: "yes", detail: "En 2015–2019, en casi todos los meses (del 95 % al 100 %)." },
          { text: "El mercado paga más hoy que en 1990, que en 2000 y que en 2010 por empresas con las mismas características.", verdict: "yes", detail: "En 2018 y 2019 se cumple frente a las tres fechas en prácticamente todos los meses." },
        ]} />
      </Panel>
      <Panel title="Qué hemos visto" note={`Cambio del ${M.name} desde el mes de partida, separado en lo que se debe a cada efecto.`}
        action={<div className="inline"><Seg label="Desde" value={ref} onChange={setRef} options={[{ v: "1990", t: "Desde 1990" }, { v: "2010", t: "Desde 2010" }]} /><Legend series={lines} /></div>}>
        <LineChart x={[...a.months]} series={lines} format={(v) => spct(v, 0)} height={260} zero label="Composición y precio pagado" />
        <div className="study-after">
          <p>En 2019, entre el {pct(Math.min(...S.A.share2019), 0)} y el {pct(Math.max(...S.A.share2019), 0)} del aumento desde 2010 es que el mercado paga más, según el múltiplo (con el {M.name}, el {pct(S.A.share2019[t], 0)}). Y el cambio no se reparte entre características: <b>es una subida general del nivel</b>. De hecho, en 2019 el modelo paga <i>menos</i> que en 2010 por cada unidad de crecimiento y de rentabilidad, y aun así los múltiplos son más altos, porque el nivel de base ha subido más.</p>
        </div>
      </Panel>
      <Panel title="Qué significa">
        <div className="prose"><Block title="Lo que sí podemos decir"><p>Buena parte de la subida de los múltiplos no se explica por empresas mejores: es el mercado pagando más. Por eso un múltiplo alto, por sí solo, no dice que una empresa sea cara frente a las demás de su época.</p></Block><Block title="Lo que no"><p>No sabemos por qué paga más el mercado (tipos de interés, optimismo, otra cosa). El estudio mide cuánto, no el motivo.</p></Block></div>
      </Panel>

      {/* B ----------------------------------------------------------------------------------- */}
      <Head id="estudio-b" letter="B" question="Si el modelo ve una empresa barata o cara, ¿se corrige?" lead="Cuando una empresa cotiza por debajo o por encima de lo que el modelo espera, ¿esa diferencia desaparece con el tiempo? Y si desaparece, ¿es porque se mueve el precio o porque cambian las cuentas?" />
      <Panel title="Cómo lo hemos mirado">
        <div className="prose">
          <Block title="La idea"><p>Cada mes ordenamos las empresas de la más barata a la más cara frente al múltiplo que el modelo les daba, y las repartimos en cinco grupos del mismo tamaño. Después miramos qué había pasado un año más tarde con cada grupo: si la diferencia se había cerrado y cuánto de eso se debía a que el precio se movía o a que las cuentas cambiaban.</p></Block>
          <Block title="Qué esperábamos"><p>Que las baratas se acercaran al múltiplo del modelo y las caras también, de forma gradual, y que la mayor parte del ajuste fuera el precio, porque era la explicación más natural: el mercado «se da cuenta».</p></Block>
        </div>
      </Panel>
      <Panel title="Qué esperábamos y qué ha pasado">
        <Hyps items={[
          { text: "Las empresas que el modelo ve baratas se acercan a su múltiplo esperado en el año siguiente, y las caras también.", verdict: "yes", detail: "Ocurre en casi todos los meses de los 30 años (del 99,7 % al 100 %)." },
          { text: "El efecto es gradual: cuanto más barata o más cara, más se corrige.", verdict: "yes", detail: "Los cinco grupos se ordenan sin saltos, en los tres múltiplos." },
          { text: "No es solo un efecto estadístico (que lo extremo vuelva a lo normal): las cuentas de la empresa también se mueven hacia lo que el modelo esperaba.", verdict: "yes", detail: "Las cuentas de las baratas empeoran y las de las caras mejoran, y la señal es muy clara." },
          { text: "La mayor parte de la corrección es que el precio se mueve.", verdict: "no", detail: "Solo entre el 38 % y el 51 % según el múltiplo; el resto son cuentas que cambian." },
          { text: "Comprar las baratas y vender las caras da un retorno claramente mayor a un año.", verdict: "no", detail: "La diferencia es de unos 5 a 6 puntos, pero varía tanto de un mes a otro que no podemos descartar que sea casualidad." },
          { text: "La corrección es más débil desde 2007 que antes.", verdict: "yes", detail: "Se cumple en los tres múltiplos." },
        ]} />
      </Panel>
      <div className="cards-2">
        <Panel title="Cuánto se corrige en un año" note={`${M.name}. Cambio del múltiplo real frente al que daba el modelo, por grupos de empresas.`}>
          <Columns bars={q.map((v, i) => ({ label: QS[i], value: v, color: v >= 0 ? "var(--violet)" : "var(--pink)" }))} format={(v) => spct(v, 0)} height={230} label="Corrección a doce meses por grupo" />
        </Panel>
        <Panel title="Cuánto tarda" note={`${M.name}. El grupo de las más baratas, a distintos plazos.`}>
          <Columns bars={S.B.horizons[t].map((v, i) => ({ label: ["1 mes", "3 meses", "6 meses", "12 meses"][i], value: up(v) }))} format={(v) => spct(v, 0)} height={230} label="Corrección de las más baratas según el plazo" />
        </Panel>
      </div>
      <Panel title="De dónde viene la corrección" note={`${M.name}. Las empresas más baratas, a un año.`}>
        <Rows max={1} format={(v) => pct(v, 0)} bars={[
          { label: "Sube el precio", value: sh[0], color: "var(--violet)" },
          { label: "Empeoran sus cuentas", value: sh[1], color: "var(--cyan)" },
          { label: "El mercado paga distinto por lo mismo", value: Math.max(0, sh[2]), color: "var(--pink)" },
        ]} />
      </Panel>
      <Panel title="Qué significa">
        <div className="prose"><Block title="Lo que sí podemos decir"><p>El modelo detecta diferencias que tienden a cerrarse, y en buena parte porque las cuentas de las empresas «baratas» empeoran: muchas eran baratas por una razón. Una empresa barata frente al modelo no es sin más una ganga.</p></Block><Block title="Lo que no"><p>Que una diferencia se corrija no significa que se pueda ganar dinero con ella. Los retornos que hemos medido son brutos, sin costes, y la ventaja de comprar las baratas no es concluyente.</p></Block></div>
      </Panel>

      {/* C ----------------------------------------------------------------------------------- */}
      <Head id="estudio-c" letter="C" question="¿Qué pasa en la valoración si una empresa paga su deuda con su caja?" lead="Es una prueba al modelo, no a las empresas: ¿reacciona como lo haría la teoría financiera ante un cambio que, en principio, no debería cambiar el valor para el accionista?" />
      <Panel title="Cómo lo hemos mirado">
        <div className="prose">
          <Block title="La idea"><p>Tomamos unas 330 empresas de épocas distintas con deuda y caja suficiente, les hacemos pagar toda la deuda que pueden con su caja, rehacemos todas sus cuentas con coherencia (menos caja, menos deuda, menos intereses) y volvemos a valorarlas. Lo comparamos con cambiar solo una ratio de deuda, como se puede hacer en la pestaña Valorar.</p></Block>
          <Block title="Qué esperábamos"><p>Según la teoría, si quitas deuda con caja, el valor para el accionista no cambia: lo que ganas por deber menos lo pierdes por tener menos caja. Esperábamos que el modelo lo cumpliera de media, aunque no en todas las empresas.</p></Block>
        </div>
      </Panel>
      <Panel title="Qué esperábamos y qué ha pasado">
        <Hyps items={[
          { text: "En promedio, el modelo no cambia el valor para el accionista al pagar deuda con caja.", verdict: "yes", detail: "El cambio mediano va de 0,0 % a +0,2 %, según el múltiplo." },
          { text: "Pero en más de 1 de cada 5 empresas el modelo sí movería el valor más de un 10 %.", verdict: "no", detail: "Es el 15 %, el 18 % y el 25 % según el múltiplo; solo el EV/Ventas supera 1 de cada 5." },
          { text: "Cambiar una sola ratio de deuda da un resultado distinto a cambiar las cuentas.", verdict: "yes", detail: "Y de forma extrema: cambiar solo una ratio no mueve nada, porque el modelo mira muchas variables a la vez." },
          { text: "Las empresas con más apuros financieros reaccionan más a pagar deuda.", verdict: "no", detail: "No hay un patrón de estrés: solo se aprecia en el EV/Ventas, y con poca diferencia." },
        ]} />
      </Panel>
      <div className="stats three">
        <Stat label="Cambio mediano del valor" value={spct(S.C.median[t], 1)} note={`${M.name}. Pagando toda la deuda que se puede.`} />
        <Stat label="Empresas que cambian más de un 10 %" value={pct(S.C.over10[t], 0)} note="Cada empresa reacciona distinto, aunque la media sea cero." />
        <Stat label="Cambiando solo una ratio de deuda" value="0 %" note="El modelo no reacciona a una sola ratio: mira el conjunto." />
      </div>
      <Panel title="¿Se puede justificar el precio con cuentas razonables?" note={`${M.name}. Para cada empresa buscamos si algún cambio razonable de sus cuentas (más margen, más ventas, menos deuda con caja, mejor circulante) haría que el modelo coincidiera con su precio de mercado.`}>
        <Rows max={1} format={(v) => pct(v, 0)} bars={[
          { label: "Diferencia pequeña (hasta un 20 %)", value: S.C.closeSmall[t], color: "var(--violet)" },
          { label: "Diferencia grande (más de un 50 %)", value: S.C.closeBig[t], color: "var(--pink)" },
        ]} />
        <div className="study-after">
          <p>Cuanto mayor es la diferencia, más difícil es explicarla con cuentas razonables, como era de esperar. Pero una diferencia que ningún cambio razonable explica <b>no</b> se corrige más después: esperábamos lo contrario y no ocurre (<span className="verdict-chip no">No se cumple</span>). Se corrige algo menos, y más por precio que por cuentas.</p>
        </div>
      </Panel>
      <Panel title="Qué significa">
        <div className="prose"><Block title="Lo que sí podemos decir"><p>De media el modelo respeta la teoría: pagar deuda con caja no cambia el valor. Pero empresa a empresa no es tan limpio, y para ver el efecto de la deuda hay que cambiar las cuentas completas, no una sola ratio.</p></Block><Block title="Lo que no"><p>No podemos saber si las reacciones del modelo reflejan riesgos reales de quiebra o simples coincidencias de los datos: el modelo aprende asociaciones, no causas.</p></Block></div>
      </Panel>

      {/* D ----------------------------------------------------------------------------------- */}
      <Head id="estudio-d" letter="D" question="¿En qué empresas se equivoca más el modelo?" lead="Saber cuánto falla en promedio no basta. ¿Hay tipos de empresa donde el modelo es menos fiable, y mejora de verdad al OLS?" />
      <Panel title="Cómo lo hemos mirado">
        <div className="prose">
          <Block title="La idea"><p>Medimos cuánto se desvía el modelo del múltiplo real en grupos de empresas (por sector, tamaño, beneficios, época, inversión en I+D, endeudamiento…) y lo comparamos con un modelo OLS (regresión lineal) de diez variables, el que usaría un analista con una hoja de cálculo.</p></Block>
          <Block title="Qué esperábamos"><p>Que el modelo ganara al OLS en casi todos los grupos, que fallara más en empresas con pérdidas y en las pequeñas, y que su ventaja fuera mayor en las que invierten mucho en I+D, porque sus cuentas reflejan peor lo que valen.</p></Block>
        </div>
      </Panel>
      <Panel title="Qué esperábamos y qué ha pasado">
        <Hyps items={[
          { text: "El modelo valora mejor que el OLS en casi todos los grupos de empresas.", verdict: "yes", detail: "En el 99–100 % de los grupos analizados. Las excepciones son pocas, como el petróleo y gas, donde la ventaja es mínima." },
          { text: "Se equivoca más con empresas con pérdidas.", verdict: "yes", detail: "Con el P/VC, su desviación mediana es del 46 % frente al 28 % en las que ganan dinero." },
          { text: "Se equivoca más con empresas pequeñas.", verdict: "yes", detail: "Las más pequeñas fallan entre un 34 % y un 39 % más que las más grandes, según el múltiplo." },
          { text: "Su ventaja sobre el OLS es mayor en las empresas que invierten mucho en I+D.", verdict: "no", detail: "Ocurre al revés: la ventaja es menor donde más peso tienen los activos intangibles." },
        ]} />
      </Panel>
      <div className="stats three">
        <Stat label="Falla menos que el OLS" value={pct(S.D.advTotal[t], 0)} note={`${M.name}. Mediana del error del modelo frente a la del OLS.`} />
      </div>
      <div className="cards-2">
        <Panel title="Según los beneficios" note={`${M.name}. Desviación mediana frente al mercado; menos es mejor.`}>
          <Rows format={(v) => pct(v, 0)} color="var(--blue)" bars={["Con pérdidas", "Con beneficios"].map((l, i) => ({ label: l, value: S.D.result[t][i] }))} />
        </Panel>
        <Panel title="Según el tamaño" note="Las más pequeñas son las más difíciles de valorar.">
          <Columns bars={S.D.size[t].map((v, i) => ({ label: ["Muy pequeñas", "Pequeñas", "Medianas", "Grandes", "Muy grandes"][i], value: v }))} format={(v) => pct(v, 0)} label="Desviación por tamaño" height={220} />
        </Panel>
      </div>
      <div className="cards-2">
        <Panel title="Cuánto mejora al OLS, por época" note={`${M.name}. Cuánto menos falla el modelo.`}>
          <Columns bars={S.D.advDecade[t].map((v, i) => ({ label: ["Años 90", "Años 2000", "Años 2010"][i], value: v }))} format={(v) => pct(v, 0)} label="Ventaja por época" height={220} />
        </Panel>
        <Panel title="Cuánto mejora, según la inversión en I+D" note={`${M.name}. Cuánto menos falla el modelo.`}>
          <Rows format={(v) => pct(v, 0)} color="var(--blue)" bars={["I+D alta", "I+D media", "I+D baja", "Sin I+D"].map((l, i) => ({ label: l, value: S.D.advRd[t][i] }))} />
        </Panel>
      </div>
      <Panel title="Qué significa">
        <div className="prose"><Block title="Lo que sí podemos decir"><p>El modelo mejora al OLS casi en todas partes y más en las últimas décadas, pero su fiabilidad no es igual para todos: es menor en empresas pequeñas y con pérdidas, donde conviene tomar sus valoraciones con más cautela.</p></Block><Block title="Lo que no"><p>La comparación solo cubre el 47 % de las valoraciones, las de empresas con las diez variables de el OLS disponibles, que suelen ser las más fáciles de valorar.</p></Block></div>
      </Panel>

      <Panel title="Antes de fiarse de estas conclusiones">
        <div className="prose">
          <Block title="Faltan las que cayeron"><p>La base tiene casi solo empresas que han llegado hasta hoy. Es probable que las diferencias entre barata y cara se corrijan algo mejor de lo que habrían salido con las que desaparecieron. Cuando incorporemos esas empresas repetiremos el estudio.</p></Block>
          <Block title="Hemos comprobado que no depende del azar"><p>Repetimos los cálculos con otros repartos aleatorios de los datos y con otra versión del modelo, y las conclusiones se mantienen. Un solo punto cambia: en el P/VC, algo más de la mitad de la corrección de las baratas es subida de precio, no menos.</p></Block>
          <Block title="Valor relativo, no intrínseco"><p>Todo mide qué paga el mercado por unas cuentas parecidas, no cuánto «debería» valer una empresa. Y que algo se cumpla en el pasado no es una recomendación de inversión.</p></Block>
        </div>
      </Panel>
    </div>
  );
}
