import { useState } from "react";
import { signedIn } from "../lib/auth.ts";
import { mult, num, smult } from "../lib/format.ts";
import { Link, Mark } from "../ui/parts.tsx";

export function Landing() {
  const enter = signedIn() ? "/app/valorar" : "/entrar";
  return (
    <div className="land">
      <header className="land-top"><span className="brand"><Mark onViolet />Relval</span><Link to={enter} className="primary">{signedIn() ? "Abrir la herramienta" : "Entrar"}</Link></header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>Cuánto debería cotizar una empresa, y por qué</h1>
            <p>Relval lee las cuentas de una empresa, calcula el múltiplo que el mercado pagaría por ella y te enseña qué lo sube y qué lo baja. Después, cambia lo que quieras y mira qué pasa.</p>
            <Link to={enter} className="primary large">Valorar una empresa</Link>
          </div>
          <Demo />
        </section>
        <section className="blocks" aria-label="Qué puedes hacer">
          <article className="b-cyan"><h2>Valora cualquier empresa</h2><p>Una de las 2.220 cotizadas de la base, una que cotice hoy en Estados Unidos con sus últimas cuentas de la SEC, o la tuya con sus propios números.</p></article>
          <article className="b-mint"><h2>Entiende cada décima</h2><p>El múltiplo se reparte exactamente entre 97 variables. Abre cualquiera, muévela y verás la respuesta del modelo al instante.</p></article>
          <article className="b-pink"><h2>Ponlo a prueba</h2><p>Monta carteras con treinta años de historia: por sector, tamaño o cuentas, con costes y combinando varias estrategias.</p></article>
        </section>
        <section className="proof">
          <h2>Se equivoca un tercio menos que comparar con la media del sector</h2>
          <div className="proof-bars">
            <div><span>Media del sector</span><i style={{ width: "100%", background: "#d9d5ef" }} /><b>39,7 %</b></div>
            <div><span>Relval</span><i style={{ width: `${(26.1 / 39.7) * 100}%`, background: "var(--violet)" }} /><b>26,1 %</b></div>
          </div>
          <p>Desviación mediana frente al precio de mercado en el precio sobre valor contable, con empresas que el modelo no había visto. Las mismas 287.833 valoraciones en los dos casos, entre 1990 y 2019.</p>
        </section>
        <section className="last"><h2>¿Tienes una empresa en mente?</h2><Link to={signedIn() ? enter : "/registro"} className="primary large">{signedIn() ? "Abrir la herramienta" : "Crear cuenta"}</Link>{!signedIn() && <p>Solo necesitas un correo. ¿Ya tienes cuenta? <Link to={enter}>Entra</Link>.</p>}</section>
      </main>
      <footer><span className="brand"><Mark size={20} />Relval</span><p>Trabajo de fin de máster del MIAX. Basado en Geertsema y Lu (2023). No es una recomendación de inversión.</p></footer>
    </div>
  );
}

/** A made-up company with a simple rule, to try the idea before signing in. No real data here. */
const KNOBS = [
  { id: "m", label: "Margen operativo", min: 0, max: 40, start: 18, unit: "%", mid: 12, k: 0.028 },
  { id: "g", label: "Crecimiento de ventas", min: -20, max: 40, start: 14, unit: "%", mid: 6, k: 0.014 },
  { id: "d", label: "Deuda sobre activos", min: 0, max: 80, start: 45, unit: "%", mid: 25, k: -0.009 },
];
function Demo() {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(KNOBS.map((k) => [k.id, k.start])));
  const base = 2.1;
  let run = base;
  const steps = KNOBS.map((k) => { const from = run; run *= Math.exp(k.k * (v[k.id] - k.mid)); return { k, from, to: run }; });
  const top = Math.max(4.5, run, ...steps.map((s) => Math.max(s.from, s.to))), P = (x: number) => (Math.min(x, top) / top) * 100;
  return (
    <div className="demo" aria-label="Ejemplo interactivo con una empresa ficticia">
      <p className="demo-num"><strong>{mult(run)}</strong><span>precio sobre valor contable</span></p>
      <div className="demo-lane"><span>Empresa media</span><div><i style={{ left: 0, width: `${P(base)}%`, background: "rgba(255,255,255,.55)" }} /></div><b>{mult(base)}</b></div>
      {steps.map(({ k, from, to }) => (
        <div key={k.id} className="demo-knob">
          <div className="demo-lane"><label htmlFor={`demo-${k.id}`}>{k.label}: {num(v[k.id])} %</label><div><i style={{ left: `${P(Math.min(from, to))}%`, width: `${Math.max(0.6, P(Math.max(from, to)) - P(Math.min(from, to)))}%`, background: to >= from ? "var(--mint)" : "var(--pink)" }} /></div><b>{smult(to - from)}</b></div>
          <input id={`demo-${k.id}`} type="range" min={k.min} max={k.max} value={v[k.id]} onChange={(e) => setV({ ...v, [k.id]: +e.target.value })} />
        </div>
      ))}
      <small>Prueba a mover los controles. Es una empresa ficticia con tres variables; la herramienta usa 97 y el modelo real.</small>
    </div>
  );
}
