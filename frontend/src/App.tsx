import { useEffect, useState } from "react";
import { NO_EDITS, toAccounts, type Company, type Edits } from "./engine/company.ts";
import { TARGETS } from "./engine/model.ts";
import { cached, items, useLoad, type Firm, type FirmMonth, type Meta, type Models, type Saved } from "./lib/api.ts";
import { signOut, signedIn, userEmail } from "./lib/auth.ts";
import { Link, Loading, Mark, Problem, Toaster, go, useRoute } from "./ui/parts.tsx";
import { CarterasView } from "./views/Carteras.tsx";
import { Explore } from "./views/Explore.tsx";
import { Landing } from "./views/Landing.tsx";
import { Login } from "./views/Login.tsx";
import { MarketView } from "./views/Market.tsx";
import { ModelView } from "./views/Model.tsx";
import { Start, latestModels } from "./views/Start.tsx";
import { StudyView } from "./views/Study.tsx";
import { Workbench } from "./views/Workbench.tsx";

const TABS = [["valorar", "Valorar"], ["explorar", "Explorar"], ["mercado", "Mercado"], ["carteras", "Carteras"], ["modelo", "El modelo"], ["estudio", "Estudio"]] as const;

export function App() {
  const { path, query } = useRoute();
  const inside = path.startsWith("/app");
  useEffect(() => {
    if (inside && !signedIn()) go("/entrar");
    if ((path === "/entrar" || path === "/registro") && signedIn()) go("/app/valorar");
    if (path === "/app") go("/app/valorar");
    // the section was called Backtesting: its links keep working, with what they carry
    if (path === "/app/backtesting") { history.replaceState(null, "", `/app/carteras${location.search}`); window.dispatchEvent(new PopStateEvent("popstate")); }
    const tab = TABS.find(([k]) => path === `/app/${k}`);
    document.title = tab ? `${tab[1]} · Relval` : path === "/entrar" ? "Entrar · Relval" : path === "/registro" ? "Crear cuenta · Relval" : "Relval: cuánto debería cotizar una empresa";
  }, [path, inside]);
  if (path === "/entrar" || path === "/registro") return <Login key={path} first={path === "/registro" ? "up" : "in"} />;
  if (!inside) return <Landing />;
  if (!signedIn()) return null;
  return <Inside tab={path.slice(5)} query={query} />;
}

function Inside({ tab, query }: { tab: string; query: URLSearchParams }) {
  const meta = useLoad("meta", () => cached<Meta>("/meta"));
  const [own, setOwn] = useState<Company | null>(null);
  const has = query.has("empresa") || query.has("guardada");
  useEffect(() => { if (tab !== "valorar" || (!query.has("propia") && !has)) setOwn(null); }, [tab, query, has]);
  return (
    <div className="app">
      <header className="bar">
        <Link to="/" className="brand"><Mark />Relval</Link>
        <nav aria-label="Secciones">{TABS.map(([k, t]) => <Link key={k} to={`/app/${k}`} current={tab === k}>{t}</Link>)}</nav>
        <div className="who"><span title={userEmail()}>{userEmail()}</span><button type="button" className="text" onClick={() => void signOut().then(() => go("/"))}>Salir</button></div>
      </header>
      <main id="main">
        {tab === "estudio" && <StudyView />}
        {tab !== "estudio" && meta.error && <Problem text={meta.error} retry={meta.retry} />}
        {tab !== "estudio" && !meta.data && meta.loading && <Loading text="Preparando los datos" />}
        {tab !== "estudio" && meta.data && (
          tab === "explorar" ? <Explore meta={meta.data} /> : tab === "mercado" ? <MarketView meta={meta.data} /> : tab === "carteras" ? <CarterasView meta={meta.data} /> : tab === "modelo" ? <ModelView meta={meta.data} />
            : query.has("guardada") ? <FromSaved meta={meta.data} id={query.get("guardada")!} />
              : query.has("empresa") ? <FromBase meta={meta.data} id={query.get("empresa")!} m={query.get("mes")} />
                : own ? <Workbench key={own.name} meta={meta.data} company={own} />
                  : <Start meta={meta.data} onOpen={(c) => { setOwn(c); go("/app/valorar?propia=1"); }} />
        )}
      </main>
      <Toaster />
    </div>
  );
}

async function loadBase(id: string, m: number | null): Promise<{ firm: Firm; company: Company }> {
  const firm = await cached<Firm>(`/firms/${encodeURIComponent(id)}`);
  const month = m && firm.months.includes(m) ? m : firm.months[firm.months.length - 1];
  const f = await cached<FirmMonth>(`/firms/${encodeURIComponent(id)}/${month}`);
  const models = await cached<Models>(`/models/${month}/${f.block}`);
  return {
    firm, company: {
      source: "base", id, name: firm.name, sector: firm.sector, industry: firm.industry, financial: firm.financial, month, period: f.datadate,
      now: toAccounts(f.acc), before: toAccounts(f.lag), x: f.x.map((v) => v ?? NaN), scale: { B: f.B, A: f.A, S: f.S, D: f.D }, market: f.M, models: TARGETS.map((t) => [models[t]]),
    },
  };
}

function FromBase({ meta, id, m, edits }: { meta: Meta; id: string; m: string | null; edits?: Edits }) {
  const r = useLoad(`${id}|${m}`, () => loadBase(id, m ? +m : null));
  if (r.error) return <Problem text={r.error} retry={r.retry} />;
  if (!r.data || (r.loading && r.data.company.id !== id)) return <Loading text="Abriendo la empresa" />;
  const { firm, company } = r.data;
  return <div className={r.loading ? "stale" : ""}><Workbench key={`${company.id}-${company.month}`} meta={meta} company={company} firm={firm} start={edits} onMonth={(x) => go(`/app/valorar?empresa=${encodeURIComponent(id)}&mes=${x}`)} /></div>;
}

/** NaN does not survive JSON: a null in a saved company means "no data". */
const revive = (c: Company): Company => ({ ...c, x: c.x.map((v) => v ?? NaN), market: c.market ?? NaN, scale: { B: c.scale.B ?? NaN, A: c.scale.A ?? NaN, S: c.scale.S ?? NaN, D: c.scale.D ?? 0 } });

function FromSaved({ meta, id }: { meta: Meta; id: string }) {
  const r = useLoad(id, async () => {
    const s = (await items()).find((x) => x.key === id) as Saved<{ company: Company; edits: Edits }> | undefined;
    if (!s) throw new Error("Esa valoración ya no existe.");
    const vars = Object.fromEntries(Object.entries(s.data.edits?.vars ?? {}).map(([k, v]) => [k, v ?? NaN]));
    const edits = { ...NO_EDITS, ...s.data.edits, vars };
    if (s.data.company.source === "base") return { base: s.data.company, edits };
    return { company: { ...revive(s.data.company), ...(await latestModels(meta)) }, edits };
  });
  if (r.error) return <Problem text={r.error} retry={r.retry} />;
  if (!r.data) return <Loading text="Abriendo la valoración" />;
  if ("base" in r.data && r.data.base) return <FromBase meta={meta} id={r.data.base.id!} m={String(r.data.base.month)} edits={r.data.edits} />;
  return <Workbench meta={meta} company={r.data.company!} start={r.data.edits} />;
}
