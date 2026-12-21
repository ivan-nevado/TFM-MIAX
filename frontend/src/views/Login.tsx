import { useState, type FormEvent } from "react";
import { AuthError, confirm, forgot, register, resend, reset, signIn } from "../lib/auth.ts";
import { Link, Mark, go } from "../ui/parts.tsx";
import { Ribbon, type Band } from "../ui/Ribbon.tsx";

const ART: Band[] = [{ points: [[-0.3, -0.1], [0.3, 0.15], [0.35, 0.65], [1.3, 1.1]], phase: -0.2, wide: 0.34 }, { points: [[-0.2, 0.1], [0.5, 0.2], [0.4, 0.8], [1.2, 1.2]], phase: 0.6, wide: 0.26, alpha: 0.5 }];
type Step = "in" | "up" | "confirm" | "new" | "forgot" | "code";
const RULE = "Al menos 8 caracteres, con mayúsculas, minúsculas y números.";
const strong = (p: string) => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

export function Login({ first = "in" }: { first?: "in" | "up" }) {
  const [step, setStep] = useState<Step>(first);
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [next, setNext] = useState("");
  const [code, setCode] = useState("");
  const [see, setSee] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [finish, setFinish] = useState<((p: string) => Promise<void>) | null>(null);
  const to = (s: Step) => { setStep(s); setError(""); setNote(""); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (((step === "new" || step === "code") && !strong(next)) || (step === "up" && !strong(pass))) { setError(RULE); return; }
    setBusy(true); setError("");
    try {
      if (step === "in") {
        const more = await signIn(email, pass).catch(async (x: AuthError) => {
          if (x.code !== "UserNotConfirmedException") throw x;
          await resend(email); // registered but never typed the code
          to("confirm"); setNote(`Te hemos enviado otro código a ${email.trim()}.`);
          return undefined;
        });
        if (more === undefined) return;
        if (more) { setFinish(() => more); to("new"); } else go("/app/valorar");
      } else if (step === "up") { await register(email, pass); setCode(""); to("confirm"); setNote(`Hemos enviado un código a ${email.trim()}. Si no lo ves, mira en correo no deseado.`); }
      else if (step === "confirm") {
        await confirm(email, code); setCode("");
        if (pass) { await signIn(email, pass); go("/app/valorar"); } else { to("in"); setNote("Correo confirmado. Ya puedes entrar."); }
      } else if (step === "new") { await finish!(next); go("/app/valorar"); }
      else if (step === "forgot") { await forgot(email); to("code"); setNote(`Si ${email.trim()} tiene cuenta, recibirá un código en unos minutos.`); }
      else { await reset(email, code, next); setPass(""); setNext(""); setCode(""); to("in"); setNote("Contraseña cambiada. Ya puedes entrar."); }
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const title = { in: "Entrar", up: "Crea tu cuenta", confirm: "Confirma tu correo", new: "Elige tu contraseña", forgot: "Recuperar la contraseña", code: "Crea una contraseña nueva" }[step];
  const action = { in: "Entrar", up: "Crear cuenta", confirm: "Confirmar y entrar", new: "Guardar y entrar", forgot: "Enviar el código", code: "Cambiar la contraseña" }[step];
  return (
    <div className="login">
      <div className="login-art" aria-hidden="true"><Ribbon bands={ART} /></div>
      <main>
        <Link to="/" className="brand"><Mark />Relval</Link>
        <form onSubmit={submit}>
          <h1>{title}</h1>
          {step === "new" && <p>Es tu primera vez aquí. Cambia la contraseña provisional por una tuya.</p>}
          {step === "forgot" && <p>Te enviaremos un código a tu correo.</p>}
          {note && <p className="ok" role="status">{note}</p>}
          {(step === "in" || step === "up" || step === "forgot") && <div><label htmlFor="email">Correo</label><input id="email" type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
          {(step === "in" || step === "up") && <div><label htmlFor="pass">Contraseña</label><div className="pass"><input id="pass" type={see ? "text" : "password"} autoComplete={step === "up" ? "new-password" : "current-password"} required value={pass} onChange={(e) => setPass(e.target.value)} aria-describedby={step === "up" ? "rule" : undefined} /><button type="button" className="text" onClick={() => setSee(!see)}>{see ? "Ocultar" : "Mostrar"}</button></div>{step === "up" && <small id="rule">{RULE}</small>}</div>}
          {(step === "code" || step === "confirm") && <div><label htmlFor="code">Código del correo</label><input id="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></div>}
          {(step === "new" || step === "code") && <div><label htmlFor="next">Contraseña nueva</label><div className="pass"><input id="next" type={see ? "text" : "password"} autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="rule" /><button type="button" className="text" onClick={() => setSee(!see)}>{see ? "Ocultar" : "Mostrar"}</button></div><small id="rule">{RULE}</small></div>}
          {error && <p className="problem" role="alert">{error}</p>}
          <button className="primary large" disabled={busy}>{busy ? "Un momento" : action}</button>
          {step === "confirm" && <button type="button" className="text" onClick={() => resend(email).then(() => { setError(""); setNote("Código enviado de nuevo."); }, (x: Error) => setError(x.message))}>Enviar otro código</button>}
          {step === "in" ? <button type="button" className="text" onClick={() => to("forgot")}>He olvidado mi contraseña</button> : <button type="button" className="text" onClick={() => to("in")}>Volver a entrar</button>}
        </form>
        <p className="quiet">{step === "up" ? <>¿Ya tienes cuenta? <button type="button" className="text" onClick={() => to("in")}>Entrar</button></> : <>¿No tienes cuenta? <button type="button" className="text" onClick={() => to("up")}>Créala con tu correo</button></>}</p>
      </main>
    </div>
  );
}
