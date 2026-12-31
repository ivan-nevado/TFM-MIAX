import { useEffect, useRef, useState } from "react";
import type { PeerStats } from "../engine/levers.ts";
import type { Target, Trees } from "../engine/model.ts";
import { signOut, token } from "./auth.ts";

export async function api<T>(path: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<T> {
  const t = await token();
  if (!t) { location.assign("/entrar"); throw new Error("La sesión ha caducado."); }
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method: init?.method ?? (init?.body ? "POST" : "GET"), signal: init?.signal,
      headers: { authorization: `Bearer ${t}`, ...(init?.body ? { "content-type": "application/json" } : {}) },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("No hay conexión con el servidor. Comprueba tu red y vuelve a intentarlo.");
  }
  if (r.status === 401) { await signOut(); location.assign("/entrar"); }
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error ?? "El servidor no ha respondido. Inténtalo de nuevo.");
  return j as T;
}

const cache = new Map<string, Promise<unknown>>();
export function cached<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = api<T>(path);
    cache.set(path, p);
    p.catch(() => cache.delete(path));
  }
  return p as Promise<T>;
}

/** Runs `load` when `key` changes and keeps the previous data on screen until the next arrives. */
export function useLoad<T>(key: string | null, load: (s: AbortSignal) => Promise<T>, delay = 0) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: key !== null });
  const [n, again] = useState(0);
  const fn = useRef(load);
  fn.current = load;
  useEffect(() => {
    if (key === null) { set({ loading: false }); return; }
    const c = new AbortController();
    set((s) => ({ ...s, loading: true, error: undefined }));
    const id = setTimeout(() => {
      fn.current(c.signal)
        .then((data) => { if (!c.signal.aborted) set({ data, loading: false }); })
        .catch((e: Error) => { if (!c.signal.aborted) set((s) => ({ ...s, loading: false, error: e.message })); });
    }, delay);
    return () => { clearTimeout(id); c.abort(); };
  }, [key, n, delay]);
  return { ...state, retry: () => again((v) => v + 1) };
}

type N = number | null;
export interface Meta {
  model?: string; // "paper" in the offline base, which has the GBM of the article instead of the tuned one
  months: number[]; sectors: string[]; exchanges: string[]; industries: Record<string, string>; features: string[]; filters: string[]; categories: string[];
  bands: Record<string, { n: number; q: number[][] }>; firms: number; firmsNow: number; sizeCaps: [number, number];
  accuracy: {
    byYear: { year: number; med: number[] }[]; bySector: { sector: number; med: number[]; n: number }[]; bySize: { q: number; med: number[] }[];
    all: number[]; n: number; importance: { category: string; v: number[] }[];
  };
}
export interface Hit { id: string; name: string; ticker: string; sector: number; from: number; to: number }
export interface Firm {
  id: string; name: string; ticker: string; sector: number; industry: number; exchange: number; financial: boolean; months: number[];
  actual: number[][]; model: number[][]; eps: number[][]; cap: number[];
}
export interface FirmMonth { block: number; x: N[]; acc: N[]; lag: N[]; y: number[]; yhat: number[]; datadate: string; M: number; B: number; A: number; S: number; D: number }
export interface Reference { grid: number[]; all: N[][]; sector: N[][]; n: number; nSector: number; multiples: number[][]; peers: PeerStats }
export interface Peer { id: string; name: string; sector: number; similarity: number; actual: number; model: number; cap: number }
export type Models = Record<Target, Trees>;
export interface SecHit { ticker: string | null; name: string; cik: number }
export interface SecAccounts {
  name: string; ticker: string | null; sicName: string; industry: number; financial: boolean; period: string; previousPeriod: string;
  now: Record<string, number>; before: Record<string, number>; shares: number | null; source: string;
}
export interface Stats {
  months: number; cagr: number; vol: number; sharpe: number | null; mean: number; t: number; maxDrawdown: number; hit: number; best: number; worst: number;
  alpha?: number; alphaT?: number; betas?: { factor: string; beta: number; t: number }[];
}
export interface Holding { id: string; name: string; sector: number; w: number; eps: number[]; cap: number }
export interface Backtest {
  months: number[]; formed: number[]; net: N[]; gross: N[]; long: N[]; short: N[]; market: N[]; universe: N[]; n: number[];
  stats: Stats; statsGross: Stats; statsMarket: Stats; statsUniverse: Stats; quantiles: { mean: N }[]; turnover: number; held: number[];
  byYear: { year: number; net: number }[]; book: { month: number; long: Holding[]; short: Holding[] };
  sectors: Record<"long" | "short" | "universe", number[]>; why: { long: number[]; short: number[] }; monthsWithoutPortfolio: number;
}
export interface ScreenRow { id: string; name: string; ticker: string; sector: number; score: N; cap: number; eps: number[]; actual: number[]; model: number[]; [k: string]: unknown }
export interface Screen { month: number; total: number; page: number; rows: ScreenRow[]; hist: number[][]; bySector: { sector: number; n: number; eps: N[] }[] }
export interface MarketGroup {
  key: number; name: string; n: number; market: N[]; model: N[]; p25: N[]; p75: N[];
  yearly: (number[] | null)[]; // firms-month, sum of ln model, sum of ln market, sum of every category
  moves: { h: number[]; typical: N[]; over10: N[]; over25: N[] }; wait10: N; wait25: N; monthly: N; yearlyVol: N;
}
export interface Market { months: number[]; years: number[]; groups: MarketGroup[]; gap: { h: number[]; cheap: N[]; dear: N[] } }
export interface Saved<T = unknown> { key: string; kind: string; name: string; data: T; saved: number }
export const save = (key: string, kind: string, name: string, data: unknown) => api<Saved>(`/items/${key}`, { method: "PUT", body: { kind, name, data } });
export const remove = (key: string) => api(`/items/${key}`, { method: "DELETE" });
export const items = () => api<Saved[]>("/items");
export const newKey = (kind: string) => `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
