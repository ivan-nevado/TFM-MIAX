import { useState, type FormEvent } from "react";
import { forgot, reset, signIn } from "../lib/auth.ts";
import { Link, Mark, go } from "../ui/parts.tsx";

type Step = "in" | "new" | "forgot" | "code";
const RULE = "Al menos 12 caracteres, con mayúsculas, minúsculas y números.";
const strong = (p: string) => p.length >= 12 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

export function Login() {
  const [step, setStep] = useState<Step>("in");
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
    if ((step === "new" || step === "code") && !strong(next)) { setError(RULE); return; }
    setBusy(true); setError("");
    try {
      if (step === "in") {
        const more = await signIn(email, pass);
        if (more) { setFinish(() => more); to("new"); } else go("/app/valorar");
      } else if (step === "new") { await finish!(next); go("/app/valorar"); }
      else if (step === "forgot") { await forgot(email); to("code"); setNote(`Si ${email.trim()} tiene cuenta, recibirá un código en unos minutos.`); }
      else { await reset(email, code, next); setPass(""); setNext(""); setCode(""); to("in"); setNote("Contraseña cambiada. Ya puedes entrar."); }
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const title = { in: "Entrar", new: "Elige tu contraseña", forgot: "Recuperar la contraseña", code: "Crea una contraseña nueva" }[step];
  const action = { in: "Entrar", new: "Guardar y entrar", forgot: "Enviar el código", code: "Cambiar la contraseña" }[step];
  return (
    <div className="login">
      <div className="login-art" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <main>
        <Link to="/" className="brand"><Mark />Relval</Link>
        <form onSubmit={submit}>
          <h1>{title}</h1>
          {step === "new" && <p>Es tu primera vez aquí. Cambia la contraseña provisional por una tuya.</p>}
          {step === "forgot" && <p>Te enviaremos un código a tu correo.</p>}
          {note && <p className="ok" role="status">{note}</p>}
          {step !== "new" && step !== "code" && <div><label htmlFor="email">Correo</label><input id="email" type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
          {step === "in" && <div><label htmlFor="pass">Contraseña</label><div className="pass"><input id="pass" type={see ? "text" : "password"} autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} /><button type="button" className="text" onClick={() => setSee(!see)}>{see ? "Ocultar" : "Mostrar"}</button></div></div>}
          {step === "code" && <div><label htmlFor="code">Código del correo</label><input id="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></div>}
          {(step === "new" || step === "code") && <div><label htmlFor="next">Contraseña nueva</label><div className="pass"><input id="next" type={see ? "text" : "password"} autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="rule" /><button type="button" className="text" onClick={() => setSee(!see)}>{see ? "Ocultar" : "Mostrar"}</button></div><small id="rule">{RULE}</small></div>}
          {error && <p className="problem" role="alert">{error}</p>}
          <button className="primary large" disabled={busy}>{busy ? "Un momento" : action}</button>
          {step === "in" ? <button type="button" className="text" onClick={() => to("forgot")}>He olvidado mi contraseña</button> : <button type="button" className="text" onClick={() => to("in")}>Volver a entrar</button>}
        </form>
        <p className="quiet">El acceso es por invitación. Si no tienes cuenta, pídela al equipo.</p>
      </main>
    </div>
  );
}
