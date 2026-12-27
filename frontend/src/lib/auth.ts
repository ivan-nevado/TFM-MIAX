// Sign-in against Amazon Cognito's public API (no SDK). The password goes over TLS straight to
// Cognito; the tokens stay in this tab (session storage).
interface Config { region: string; clientId: string; local?: boolean }
let cfg: Config = { region: "", clientId: "" };
export async function loadConfig() {
  cfg = await (await fetch("/config.json", { cache: "no-store" })).json();
}

interface Session { access: string; refresh: string; exp: number; email: string }
const KEY = "relval.session";
let session: Session | null = null;
try { session = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { session = null; }

const WRONG = "El correo o la contraseña no son correctos.";
const WAIT = "Demasiados intentos. Espera unos minutos y vuelve a probar.";
const ERRORS: Record<string, string> = {
  NotAuthorizedException: WRONG, UserNotFoundException: WRONG, LimitExceededException: WAIT, TooManyRequestsException: WAIT,
  CodeMismatchException: "El código no es correcto. Revisa el último correo.", ExpiredCodeException: "El código ha caducado. Pide uno nuevo.",
  InvalidPasswordException: "La contraseña necesita al menos 8 caracteres, con mayúsculas, minúsculas y números.",
  UsernameExistsException: "Ya hay una cuenta con ese correo. Entra o recupera la contraseña.", InvalidParameterException: "Revisa el correo: no parece válido.",
  CodeDeliveryFailureException: "No hemos podido enviar el correo. Comprueba la dirección.", UserNotConfirmedException: "Falta confirmar tu correo.",
  PasswordResetRequiredException: "Tienes que crear una contraseña nueva: usa «He olvidado mi contraseña».",
};
export class AuthError extends Error { constructor(message: string, public code = "") { super(message); } }

async function call(action: string, body: object) {
  let r: Response;
  try {
    r = await fetch(`https://cognito-idp.${cfg.region}.amazonaws.com/`, {
      method: "POST",
      headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ ClientId: cfg.clientId, ...body }),
    });
  } catch {
    throw new AuthError("No hay conexión con el servicio de acceso. Comprueba tu red.");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String(j.__type ?? "").split("#").pop()!;
    throw new AuthError(ERRORS[code] ?? "No se ha podido completar. Inténtalo de nuevo.", code);
  }
  return j;
}

function keep(res: { AccessToken: string; IdToken: string; RefreshToken?: string; ExpiresIn: number }) {
  const part = res.IdToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  session = { access: res.AccessToken, refresh: res.RefreshToken ?? session?.refresh ?? "", exp: Date.now() + res.ExpiresIn * 1000, email: claims.email };
  try { sessionStorage.setItem(KEY, JSON.stringify(session)); } catch { /* private mode: lasts until reload */ }
}
function clear() {
  session = null;
  try { sessionStorage.removeItem(KEY); } catch { /* nothing stored */ }
}

/** Signs in. Resolves with a function when the user must first choose a new password. */
export async function signIn(email: string, password: string): Promise<null | ((next: string) => Promise<void>)> {
  const user = email.trim().toLowerCase();
  const j = await call("InitiateAuth", { AuthFlow: "USER_PASSWORD_AUTH", AuthParameters: { USERNAME: user, PASSWORD: password } });
  if (j.ChallengeName === "NEW_PASSWORD_REQUIRED") {
    return async (next) => {
      const k = await call("RespondToAuthChallenge", {
        ChallengeName: "NEW_PASSWORD_REQUIRED", Session: j.Session,
        ChallengeResponses: { USERNAME: j.ChallengeParameters?.USER_ID_FOR_SRP ?? user, NEW_PASSWORD: next },
      });
      keep(k.AuthenticationResult);
    };
  }
  if (!j.AuthenticationResult) throw new AuthError("Tu cuenta pide un paso de seguridad que esta página no admite.");
  keep(j.AuthenticationResult);
  return null;
}
const clean = (email: string) => email.trim().toLowerCase();
export const register = (email: string, password: string) => call("SignUp", { Username: clean(email), Password: password, UserAttributes: [{ Name: "email", Value: clean(email) }] });
export const confirm = (email: string, code: string) => call("ConfirmSignUp", { Username: clean(email), ConfirmationCode: code.trim() });
export const resend = (email: string) => call("ResendConfirmationCode", { Username: clean(email) });
export const forgot = (email: string) => call("ForgotPassword", { Username: email.trim().toLowerCase() });
export const reset = (email: string, code: string, password: string) =>
  call("ConfirmForgotPassword", { Username: email.trim().toLowerCase(), ConfirmationCode: code.trim(), Password: password });

let refreshing: Promise<void> | null = null;
export async function token(): Promise<string | null> {
  if (cfg.local) return "local";
  if (session && session.exp - Date.now() < 60_000) {
    refreshing ??= call("InitiateAuth", { AuthFlow: "REFRESH_TOKEN_AUTH", AuthParameters: { REFRESH_TOKEN: session.refresh } })
      .then((j) => keep(j.AuthenticationResult)).catch(clear).finally(() => { refreshing = null; });
    await refreshing;
  }
  return session?.access ?? null;
}
export async function signOut() {
  const t = session?.refresh;
  clear();
  if (t) await call("RevokeToken", { Token: t }).catch(() => undefined);
}
export const signedIn = () => cfg.local === true || session !== null;
export const userEmail = () => session?.email ?? "Modo local";
