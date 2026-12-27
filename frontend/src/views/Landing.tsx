import { useState } from "react";
import { signedIn } from "../lib/auth.ts";
import { mult, num, smult } from "../lib/format.ts";
import { Link, Mark } from "../ui/parts.tsx";
import { Ribbon, type Band } from "../ui/Ribbon.tsx";

const LOW: Band[] = [{ points: [[-0.1, 0.1], [0.3, 0.15], [0.6, 0.35], [1.15, 0.75]], phase: 0.1, wide: 0.3, alpha: 0.9 }, { points: [[-0.1, 0], [0.4, 0.3], [0.7, 0.2], [1.15, 0.6]], phase: 0.9, wide: 0.24, alpha: 0.5 }];
const END: Band[] = [{ points: [[0.35, -0.4], [0.6, 0.3], [0.75, 0.5], [1.15, 1.2]], phase: -0.2, wide: 0.5, alpha: 0.9 }, { points: [[0.5, -0.4], [0.7, 0.2], [0.85, 0.6], [1.2, 1]], phase: 0.6, wide: 0.45, alpha: 0.5 }];

export function Landing() {
  const inside = signedIn(), start = inside ? "/app/valorar" : "/registro";
  return (
    <div className="land">
      <header className="l-nav">
        <div className="l-wrap">
          <span className="brand"><Mark />Relval</span>
          <nav aria-label="Secciones"><a href="#herramienta">Herramienta</a><a href="#precision">Precisión</a><a href="#metodo">Método</a></nav>
          <div className="l-acts">{!inside && <Link to="/entrar" className="l-btn line">Entrar</Link>}<Link to={start} className="l-btn">{inside ? "Abrir la herramienta" : "Crear cuenta"}</Link></div>
        </div>
      </header>
      <main>
        <section className="l-hero">
          <Ribbon />
          <div className="l-wrap">
            <div className="l-copy">
              <h1>Cuánto debería cotizar una empresa. <span>Y qué parte de ese valor explica cada línea de sus cuentas.</span></h1>
              <div className="l-acts"><Link to={start} className="l-btn big">{inside ? "Abrir la herramienta" : "Valorar una empresa"}</Link><a href="#herramienta" className="l-btn line big">Ver qué hace</a></div>
            </div>
            <Demo />
          </div>
        </section>

        <section className="l-tools" id="herramienta">
          <div className="l-wrap">
            <h2>Del número al porqué. <span>Valora una empresa, mira qué sostiene su múltiplo, cambia lo que quieras y comprueba si hacer caso al modelo habría dado dinero.</span></h2>
            <div className="bento">
              <article className="b-wide">
                <h3>El múltiplo, repartido entre sus causas, sin que sobre ni falte nada</h3>
                <Ribbon bands={LOW} />
                <Split />
              </article>
              <article className="b-tall">
                <h3>¿Qué tendría que cambiar para que valga lo que cotiza?</h3>
                <div className="wash w-pink" />
                <Needed />
              </article>
              <article>
                <h3>Cada cuánto se mueven los múltiplos en cada sector</h3>
                <Speeds />
              </article>
              <article>
                <h3>Treinta años para poner a prueba cualquier estrategia</h3>
                <div className="wash w-blue" />
                <Quintiles />
              </article>
              <article>
                <h3>Las cuentas de hoy, directas de la SEC, o las tuyas</h3>
                <div className="wash w-mint" />
                <Accounts />
              </article>
            </div>
          </div>
        </section>

        <section className="l-proof" id="precision">
          <div className="l-wrap">
            <h2>Se equivoca un tercio menos que la media del sector. <span>De cada 100 dólares de precio, esto es lo que se desvía cada método en un caso típico.</span></h2>
            <div className="ticks">
              <Ticks label="Media del sector" value={39.7} tone="plain" />
              <Ticks label="Relval" value={26.1} tone="grad" />
            </div>
            <p>Desviación mediana del precio sobre valor contable, con empresas que el modelo no había visto. Las mismas 287.833 valoraciones en los dos casos, entre 1990 y 2019.</p>
          </div>
        </section>

        <section className="l-method" id="metodo">
          <div className="l-wrap">
            <h2>Un método publicado. <span>Reproduce y mejora el de Geertsema y Lu, «Relative Valuation with Machine Learning», Journal of Accounting Research, 2023.</span></h2>
            <dl>
              <div><dt>Un modelo por mes</dt><dd>Los precios de cada mes enseñan qué múltiplo pagaba entonces el mercado por cada tipo de cuentas. Son 360 meses.</dd></div>
              <div><dt>Siempre sin haberla visto</dt><dd>Ninguna empresa entrena el modelo que la valora. Lo que ves es una predicción, no un recuerdo.</dd></div>
              <div><dt>97 variables</dt><dd>Márgenes, crecimiento, deuda, liquidez, eficiencia, tamaño, sector y riesgo. Todas se pueden mover.</dd></div>
              <div><dt>Con sus límites a la vista</dt><dd>Cada valor lleva su margen de error habitual. Es una valoración relativa, no el valor intrínseco.</dd></div>
            </dl>
          </div>
        </section>

        <section className="l-end">
          <Ribbon bands={END} />
          <div className="l-wrap"><h2>¿Tienes una empresa en mente?</h2><p>{inside ? "Búscala y mira qué dice el modelo." : "Crea una cuenta con tu correo y pruébala."}</p><div className="l-acts"><Link to={start} className="l-btn big">{inside ? "Abrir la herramienta" : "Crear cuenta"}</Link>{!inside && <Link to="/entrar" className="l-btn line big">Ya tengo cuenta</Link>}</div></div>
        </section>
      </main>
      <footer className="l-foot"><div className="l-wrap"><span className="brand"><Mark size={20} />Relval</span><p>Trabajo de fin de máster del MIAX. No es una recomendación de inversión.</p></div></footer>
    </div>
  );
}

// ---- a made-up company with a simple rule, to try the idea before signing in. No real data here --
const KNOBS = [
  { id: "m", label: "Margen operativo", min: 0, max: 40, start: 24, mid: 12, k: 0.028 },
  { id: "g", label: "Crecimiento de ventas", min: -20, max: 40, start: 18, mid: 6, k: 0.014 },
  { id: "d", label: "Deuda sobre activos", min: 0, max: 80, start: 42, mid: 25, k: -0.009 },
];
function Demo() {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(KNOBS.map((k) => [k.id, k.start])));
  const base = 2.1;
  let run = base;
  const steps = KNOBS.map((k) => { const from = run; run *= Math.exp(k.k * (v[k.id] - k.mid)); return { k, from, to: run }; });
  const top = Math.max(4.4, run, ...steps.map((s) => Math.max(s.from, s.to))) * 1.02, P = (x: number) => (x / top) * 100;
  return (
    <div className="demo" aria-label="Ejemplo interactivo con una empresa ficticia">
      <header><div><small>Empresa de ejemplo</small><strong>{mult(run)}</strong><small>precio sobre valor contable</small></div><em className={run >= base ? "up" : "down"}>{run >= base ? "+" : "−"}{num(Math.abs(run / base - 1) * 100)} % sobre la media</em></header>
      <div className="demo-fall">
        <div><span>Media</span><div><i className="g0" style={{ left: 0, width: `${P(base)}%` }} /></div><b>{mult(base)}</b></div>
        {steps.map(({ k, from, to }) => <div key={k.id}><span>{k.label.split(" ")[0]}</span><div><i className={to >= from ? "g1" : "g2"} style={{ left: `${P(Math.min(from, to))}%`, width: `${Math.max(0.6, P(Math.abs(to - from)))}%` }} /></div><b className={to >= from ? "up" : "down"}>{smult(to - from)}</b></div>)}
        <div className="sum"><span>Valor</span><div><i className="g3" style={{ left: 0, width: `${P(run)}%` }} /></div><b>{mult(run)}</b></div>
      </div>
      <div className="demo-knobs">{KNOBS.map((k) => <label key={k.id}><span>{k.label}<b>{num(v[k.id])} %</b></span><input type="range" min={k.min} max={k.max} value={v[k.id]} style={{ "--p": `${((v[k.id] - k.min) / (k.max - k.min)) * 100}%` } as React.CSSProperties} onChange={(e) => setV({ ...v, [k.id]: +e.target.value })} /></label>)}</div>
      <footer>Mueve los controles. La herramienta usa 97 variables y el modelo real.</footer>
    </div>
  );
}

// ---- pieces of the product, with an example company ---------------------------------------------
function Split() {
  const rows: [string, number, string][] = [["Rentabilidad", 1.42, "ROE 24,1 %"], ["Crecimiento", 0.58, "Ventas +18 %"], ["Liquidez", 0.21, "Caja 14 % de activos"], ["Solvencia", -0.37, "Deuda 42 % de activos"], ["Sector", 0.16, "Maquinaria"]];
  let run = 2.36;
  const all = rows.map(([n, v, h]) => { const from = run; run += v; return { n, v, h, from }; });
  const P = (x: number) => (x / 5) * 100;
  return (
    <div className="win">
      <div className="win-bar"><i /><i /><i /><span>Empresa de ejemplo</span></div>
      <div className="win-body">
        <div className="win-side"><small>P/VC según el modelo</small><strong>{mult(run)}</strong><small>El mercado paga 3,91x</small><div className="pills"><span className="on">P/VC</span><span>EV/Activos</span><span>EV/Ventas</span></div></div>
        <div className="win-fall">
          <div><span>Empresa media</span><div><i className="g0" style={{ left: 0, width: `${P(2.36)}%` }} /></div><b>2,36x</b></div>
          {all.map((r) => <div key={r.n}><span>{r.n}<small>{r.h}</small></span><div><i className={r.v > 0 ? "g1" : "g2"} style={{ left: `${P(Math.min(r.from, r.from + r.v))}%`, width: `${P(Math.abs(r.v))}%` }} /></div><b className={r.v > 0 ? "up" : "down"}>{smult(r.v)}</b></div>)}
          <div className="sum"><span>Según el modelo</span><div><i className="g3" style={{ left: 0, width: `${P(run)}%` }} /></div><b>{mult(run)}</b></div>
        </div>
      </div>
    </div>
  );
}
function Needed() {
  return (
    <div className="sheets">
      <div className="sheet"><small>El modelo dice</small><strong>1.840 M$</strong><small>Cotiza a</small><strong className="soft">2.210 M$</strong></div>
      <div className="sheet"><small>Bastaría con</small>
        {[["Margen EBIT", "12,4 %", "15,1 %", 62], ["Ventas", "+6 %", "+9 %", 44], ["Deuda", "", "−120 M$", 30]].map(([a, b, c, w]) => <div key={a as string} className="need"><span>{a}</span><b>{b && <em>{b}</em>}{c}</b><u><i style={{ width: `${w}%` }} /></u></div>)}
      </div>
      <small className="eg">Empresa de ejemplo</small>
    </div>
  );
}
/** Measured on the whole base, 1990-2019: months until the sector's median P/B has moved 10%. */
function Speeds() {
  const rows: [string, number][] = [["Tecnología", 3], ["Energía", 3], ["Salud", 4], ["Industria", 5], ["Finanzas", 7], ["Servicios públicos", 7]];
  return (
    <div className="speeds">
      {rows.map(([n, m]) => <div key={n}><span>{n}</span><div aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} className={i < m ? "on" : ""} style={{ opacity: i < m ? 0.35 + (0.65 * (i + 1)) / m : undefined }} />)}</div><b>{m} meses</b></div>)}
      <small>Lo que tarda el P/VC mediano en moverse un 10 %</small>
    </div>
  );
}
/** Equal-weighted quintiles on the three multiples, 1990-2019, before costs. */
function Quintiles() {
  const v = [13.7, 13.6, 15, 17.2, 23.2];
  return (
    <div className="sheet quint"><small>Rentabilidad anual por grupo</small>
      <div className="cols">{v.map((x, i) => <div key={i}><b>{num(x, 1)} %</b><i className={i === 4 ? "top" : ""} style={{ height: `${(x / 23.2) * 120}px` }} /></div>)}</div>
      <p><span>Más caras</span><span>Más baratas</span></p><small>1990–2019, antes de costes. Resultado pasado.</small>
    </div>
  );
}
function Accounts() {
  return (
    <div className="sheet accts"><header><b>Cuentas de ejemplo</b><span>10-K</span></header>
      {[["Ventas", "4.120", "3.870"], ["EBIT", "511", "455"], ["Activos", "6.340", "6.105"], ["Patrimonio", "2.480", "2.310"], ["Deuda", "1.655", "1.720"]].map(([a, b, c]) => <div key={a}><span>{a}</span><b>{b}</b><em>{c}</em></div>)}
      <small>Millones de dólares, dos ejercicios</small>
    </div>
  );
}
function Ticks({ label, value, tone }: { label: string; value: number; tone: "plain" | "grad" }) {
  return (
    <div className="tick-row"><div><span>{label}</span><strong>{num(value, 1)}</strong></div>
      <svg viewBox="0 0 1000 96" preserveAspectRatio="none" role="img" aria-label={`${label}: ${num(value, 1)} de cada 100`}>
        <defs><linearGradient id="tg" gradientUnits="userSpaceOnUse" x1="0" x2="270" y1="0" y2="0"><stop offset="0" stopColor="#97fbd1" /><stop offset=".35" stopColor="#1cc6ff" /><stop offset=".7" stopColor="#7d63ff" /><stop offset="1" stopColor="#f6a4ec" /></linearGradient></defs>
        {Array.from({ length: 200 }, (_, i) => { const on = i / 2 < value; return <rect key={i} x={i * 5 + 1} y={on ? 0 : 34} width={1.8} height={on ? 96 : 28} fill={on ? (tone === "grad" ? "url(#tg)" : "#8fa3c4") : "#2a4166"} />; })}
      </svg>
    </div>
  );
}
