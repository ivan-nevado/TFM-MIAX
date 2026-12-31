"""Portfolio simulator: the v3 engine of the study, run on demand.

``relval.portfolios_v3`` decides who is held, how much and at what cost, here as in the study. This module
only checks the request, picks the signal, keeps the last simulations in memory and measures them. The
inputs come from ``relval.serving.portfolios``: licensed data, in a private folder or bucket.

Months: a portfolio is *formed* at the close of a month with what was known then, and earns the return of
the next one (*held*). Weights and contributions are fractions of the capital at the time of the trade.

Two different questions about a period: ``from``/``to`` in the specification start a new simulation, with its
first purchases, in that month; ``a``/``b`` in the request (months of formation) read a stretch of a portfolio
that was already running, with the positions it carried.
"""

from __future__ import annotations

import io
import json
import math
import threading
import warnings
from collections import OrderedDict

import numpy as np

from tool.backtest import FACTORS, BadRequest, lst, number, ols_nw

MULTIPLES = ("m2b", "v2a", "v2s")
TARGETS = ("lnm2b", "lnv2a", "lnv2s")
POLICIES = ("A", "Q", "B", "C", "D", "D12", "DK", "A_N", "D_R")
DRIFTING = ("C", "D", "D12", "DK")  # their weights float; the user may ask to reset them every month
KEEP = 10  # simulations in memory
PAGE = 25  # firms per answer: the data never leave in bulk


def engine():
    """Imported late: the rest of the tool does not need pandas."""
    from relval.portfolios_v3 import engine, interactive

    return engine, interactive


# ---- data ----------------------------------------------------------------------------------------
def ticker_of(ric: str, ticker: str) -> tuple[str, int | None]:
    """The current ticker or, if the source has none, the last one, read from the LSEG code: ``K.N^L25`` was K until
    the code was retired in December 2025. The history of tickers is not in the source."""
    code, _, end = ric.partition("^")
    if len(end) == 3 and "A" <= end[0] <= "L" and end[1:].isdigit():
        yy = int(end[1:])
        return ticker or code.split(".")[0], ((1900 if yy > 60 else 2000) + yy) * 100 + ord(end[0]) - 64
    return ticker, None


def twins(mv: np.ndarray, ret: np.ndarray) -> dict[int, int]:
    """Two identifiers with the same market value and the same return in every month they share, a year at least:
    one company twice in the source. The study holds both; the tool says so."""
    out, seen = {}, set()
    for t in range(0, len(mv), 6):
        order = np.argsort(mv[t])
        for i, j in zip(order[:-1], order[1:], strict=True):
            if not (mv[t, j] > 0 and mv[t, j] - mv[t, i] <= 1e-9 * mv[t, j]) or (i, j) in seen:
                continue
            seen.add((i, j))
            both = ~np.isnan(ret[:, i]) & ~np.isnan(ret[:, j])
            if both.sum() >= 12 and np.abs(ret[both, i] - ret[both, j]).max() < 1e-9:
                out[int(i)], out[int(j)] = int(j), int(i)
    return out


class Store:
    """Reads the export once and simulates on request. ``read(name)`` returns the bytes of a file."""

    def __init__(self, read):
        self.read, self.runs, self.lock = read, OrderedDict(), threading.RLock()
        self.manifest = json.loads(read("manifest.json"))
        self.d = self._npz("market.npz")
        self.models: dict[str, np.ndarray] = {}
        self._shap = None
        self.sectors = sorted(set(self.d["sector"]))
        self.sector = np.searchsorted(self.sectors, self.d["sector"])
        self.row = {str(k): i for i, k in enumerate(self.d["ids"])}
        self.tickers, self.retired = zip(*(ticker_of(str(k), str(t)) for k, t in zip(self.d["ids"], self.d["tickers"], strict=True)), strict=True)  # fmt: skip
        self.twins = twins(self.d["mv"], self.d["ret_next"])

    def _npz(self, name: str) -> dict:
        z = np.load(io.BytesIO(self.read(name)))
        return {k: z[k] for k in z.files}

    def yhat(self, model: str) -> np.ndarray:
        with self.lock:
            if model not in self.models:
                self.models[model] = self._npz(f"model_{model}.npz")["yhat"]
            return self.models[model]

    def shap(self) -> dict | None:
        """Category values of the paper's GBM: (targets, categories + base, cells)."""
        with self.lock:
            if self._shap is None and self.manifest.get("shap"):
                self._shap = self._npz("shap.npz")
            return self._shap

    # ---- one simulation ------------------------------------------------------------------------
    def simulate(self, spec: dict) -> Simulation:
        key = json.dumps(spec, sort_keys=True)
        with self.lock:  # one at a time: a second request for the same portfolio finds it done
            if key not in self.runs:
                self.runs[key] = Simulation(self, spec)
                while len(self.runs) > KEEP:
                    self.runs.popitem(last=False)
            self.runs.move_to_end(key)
            return self.runs[key]


def clean(q: dict, store: Store) -> dict:
    """The request with every default written and every value checked."""
    sig, held = q.get("signal") or {}, store.d["held"]
    kind = sig.get("kind", "ia")
    if kind not in ("ia", "tv"):
        raise BadRequest("Señal desconocida")
    known = [m["id"] for m in store.manifest["models"]]
    chosen = sig.get("models") or store.manifest["four"]
    if kind == "ia" and not set(chosen) <= set(known):
        raise BadRequest("Modelo desconocido")
    multiples = sig.get("multiples") or MULTIPLES
    if not set(multiples) <= set(MULTIPLES):
        raise BadRequest("Múltiplo desconocido")
    policy = q.get("policy", "A")
    weighting, legs = q.get("weighting", "ew"), q.get("legs", "ls")
    if policy not in POLICIES or weighting not in ("ew", "vw") or legs not in ("ls", "long"):
        raise BadRequest("Gestión, ponderación o exposición desconocidas")
    a, b = int(q.get("from") or held[0]), int(q.get("to") or held[-1])
    a, b = max(a, int(held[0])), min(b, int(held[-1]))
    if np.searchsorted(held, b, "right") - np.searchsorted(held, a) < 1:
        raise BadRequest("El periodo debe tener al menos un mes, entre 1990 y 2019")
    doubtful = bool(q.get("filter")) or policy == "DK"
    models = [m for m in known if m in chosen] if kind == "ia" else []
    if doubtful and len(models) < 2:
        raise BadRequest("El filtro de confianza mide el desacuerdo entre modelos: elige al menos dos")
    sectors = sorted({int(s) for s in q.get("sectors") or []})
    if any(not 0 <= s < len(store.sectors) for s in sectors):
        raise BadRequest("Sector desconocido")
    return {
        "signal": {"kind": kind, "models": models, "multiples": [m for m in MULTIPLES if m in multiples]},
        "policy": policy, "weighting": weighting, "legs": legs, "from": a, "to": b, "cost": number(q.get("cost", 25), 0, 500, "Coste"),
        "months": int(number(q.get("months") or 3, 2, 24, "Meses de solape")) if policy == "B" else 3,
        "reset": bool(q.get("reset")) and policy in DRIFTING, "filter": doubtful and policy != "DK",
        "cap": number(q.get("cap", 0.05), 0, 1, "Peso máximo"), "floor": number(q.get("floor", 0.2), 0, 0.8, "Tamaño mínimo"),
        "sectors": sectors, "minCap": number(q.get("minCap") or 0, 0, 1e9, "Capitalización mínima"),
    }  # fmt: skip


def official(spec: dict, store: Store) -> str | None:
    """Code of the portfolio of the study with exactly these rules and the whole period, if there is one."""
    held, man = store.d["held"], store.manifest
    default = {"cost": man["costBp"], "months": 3, "reset": False, "filter": False, "cap": 0.05, "floor": 0.2,
               "sectors": [], "minCap": 0, "from": int(held[0]), "to": int(held[-1])}  # fmt: skip
    if any(spec[k] != v for k, v in default.items()):
        return None
    kind, models, mult = (spec["signal"][k] for k in ("kind", "models", "multiples"))
    ls, p = spec["legs"] == "ls", spec["policy"]
    who = "tv" if kind == "tv" else next((k for k in ("four", "six") if sorted(models) == sorted(man[k])), "gbm" if models == ["paper"] else None)  # fmt: skip
    if len(mult) == 3:
        ok = who in ("four", "six", "tv") and (ls or p in ("A", "B", "Q", "C", "D"))
        what = "all"
    elif len(mult) == 1:
        ok = ls and ((who in ("four", "tv") and p in ("A", "C", "D")) or (who == "gbm" and p == "A"))
        what = mult[0]
    else:
        ok, what = False, ""
    return f"{who}|{what}|{p}|{spec['weighting']}|{spec['legs']}" if ok else None


class Simulation:
    def __init__(self, store: Store, spec: dict):
        eng, inter = engine()
        import pandas as pd

        from relval.portfolios_v3.data import Market

        self.store, self.spec, d = store, spec, store.d
        self.a, self.b = int(np.searchsorted(d["held"], spec["from"])), int(np.searchsorted(d["held"], spec["to"], "right")) - 1  # fmt: skip
        self.sl = sl = slice(self.a, self.b + 1)
        self.formed, self.held = d["formation"][sl], d["held"][sl]
        dates = pd.PeriodIndex([f"{v // 100}-{v % 100:02d}" for v in self.formed.tolist()], freq="M")
        market = Market(
            dates.to_timestamp(how="end").normalize(), d["ids"], d["nyse"],
            *(d[k][sl] for k in ("mv", "has_ret", "jump", "ret_next", "no_mv_next", "rf_next", "mkt_next")),
        )  # fmt: skip
        usable = d["usable"][sl]
        if spec["sectors"]:
            usable = usable & np.isin(store.sector, spec["sectors"])[None, :]
        if spec["minCap"]:
            with np.errstate(invalid="ignore"):
                usable = usable & (market.mv >= spec["minCap"])
        self.which = [MULTIPLES.index(m) for m in spec["signal"]["multiples"]]
        targets = [TARGETS[j] for j in self.which]
        fund = {k: d[f"fund_{k}"][sl] for k in "MBASD"}
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            if spec["signal"]["kind"] == "tv":
                sig, yhat = inter.median_signal([d["y"][j][sl] for j in self.which], fund, targets, usable)
            else:
                stacks = [
                    np.stack([store.yhat(m)[j][sl] for m in spec["signal"]["models"]]) for j in self.which
                ]
                sig, yhat = inter.model_signal(stacks, fund, targets, usable)
        self.yhat, self.fund = yhat, fund
        extra = {"tranches": spec["months"], "months": spec["months"]} if spec["policy"] == "B" else {}
        if spec["reset"]:
            extra["reset"] = True
        if spec["filter"]:
            extra["drop_doubtful"] = 1 / 3
        p = eng.with_options(spec["policy"], weighting=spec["weighting"], legs=spec["legs"], cost_bp=spec["cost"],
                             cap=spec["cap"], ew_floor=spec["floor"], **extra)  # fmt: skip
        self.r = r = inter.run(p, market, sig)
        self.legs = r.legs
        if (
            min(r.series[f"n_{leg}"][0] for leg in self.legs) == 0
            or min(r.series[f"n_{leg}"].mean() for leg in self.legs) < 5
        ):
            raise BadRequest("Con ese universo no hay empresas suficientes para formar la cartera")
        if not np.isfinite(r.series["equity"]).all() or r.series["equity"].min() <= 0.02:
            raise BadRequest(
                "La cartera pierde todo su capital con esas reglas: reduce el riesgo o cambia el periodo"
            )
        self.rf, self.factors = market.rf_next, d["factors"][sl]
        self.net, self.gross = r.series["ret"], r.series["gross"]
        self.start = np.concatenate([[1.0], r.series["equity"][:-1]])  # capital at the trades of each month
        self.universe, self.uw = inter.universe_returns(market, r.state, spec["weighting"])
        self._why, self._inv, self._models = None, None, None

    # ---- lazily, only when somebody looks at the positions
    @property
    def reasons(self) -> dict:
        if self._why is None:
            _, i = engine()
            name = lambda codes, table: np.array(table)[codes]  # noqa: E731
            self._why = {leg: (name(i.entry_reason(self.r, leg), i.ENTRY), name(i.exit_reason(self.r, leg), i.EXIT),
                               name(i.change_reason(self.r, leg), i.CHANGE), name(i.keep_reason(self.r, leg), i.KEEP)) for leg in self.legs}  # fmt: skip
        return self._why

    @property
    def investments(self) -> dict:
        if self._inv is None:
            _, i = engine()
            v = i.investments(self.r)
            v["entry"], v["exit"] = np.array(i.ENTRY)[v["entry"]], np.array(i.EXIT)[v["exit"]]
            self._inv = v
        return self._inv

    @property
    def votes(self) -> tuple[np.ndarray, np.ndarray] | None:
        """(models, T, N): each model on its own sees the firm undervalued / overvalued. None without several."""
        names = self.spec["signal"]["models"]
        if len(names) > 1 and self._models is None:
            _, i = engine()
            d, sl = self.store.d, self.sl
            stacks = [np.stack([self.store.yhat(m)[j][sl] for m in names]) for j in self.which]
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                self._models = i.consensus(
                    stacks, self.fund, [TARGETS[j] for j in self.which], d["usable"][sl]
                )
        return self._models

    def window(self, q: dict) -> tuple[int, int]:
        """First and last formation asked for; the whole simulation by default."""
        a, b = self.at(int(q.get("a") or self.formed[0])), self.at(int(q.get("b") or self.formed[-1]))
        if b < a:
            raise BadRequest("El mes final es anterior al inicial")
        return a, b

    def at(self, formed: int) -> int:
        t = int(np.searchsorted(self.formed, formed))
        if t >= len(self.formed) or self.formed[t] != formed:
            raise BadRequest("Ese mes queda fuera del periodo simulado")
        return t


# ---- measures ------------------------------------------------------------------------------------
def p_value(t: float) -> float:
    return math.erfc(abs(t) / 2**0.5)


def stats(ex: np.ndarray, rf: np.ndarray, F: np.ndarray, funded: bool = True) -> dict:
    """``ex``: monthly return over the risk-free rate. Growth, volatility and falls are those of the whole
    account (risk-free rate included); Sharpe, Sortino and alpha use ``ex``, as in the study. Newey-West
    with 3 lags. ``funded=False`` for a difference between portfolios, which has no account behind.
    Nothing is annualised under 12 months (volatility, under 6) and there is no alpha under 24."""
    n = len(ex)
    tot = ex + rf if funded else ex
    wealth = np.cumprod(1 + tot)
    top = np.maximum.accumulate(np.concatenate([[1.0], wealth]))[1:]
    sd, down = ex.std(ddof=1) if n > 1 else 0.0, np.sqrt(np.mean(np.minimum(ex, 0) ** 2))
    fall, tail = float((wealth / top - 1).min()), np.sort(tot)[: max(1, int(np.ceil(n * 0.05)))]
    exw, year, moves = np.cumprod(1 + ex), n >= 12, sd > 1e-12
    cagr = (float(wealth[-1] ** (12 / n) - 1) if wealth[-1] > 0 else -1.0) if year else None
    out = {
        "months": n, "cagr": cagr, "total": float(wealth[-1] - 1), "excess": float(ex.sum()), "vol": float(tot.std(ddof=1) * 12**0.5) if n >= 6 else None,
        "sharpe": float(ex.mean() / sd * 12**0.5) if year and moves else None, "sortino": float(ex.mean() / down * 12**0.5) if year and moves and down > 0 else None,
        "mean": float(ex.mean() * 12) if year else None, "t": float(ols_nw(ex, np.empty((n, 0)), 3)[1][0]) if year and moves else None,
        "maxDrawdown": fall, "calmar": cagr / -fall if year and fall < 0 else None, "hit": float((tot > 0).mean()),
        "best": float(tot.max()), "worst": float(tot.min()), "var95": float(np.quantile(tot, 0.05)) if n >= 24 else None, "cvar95": float(tail.mean()) if n >= 24 else None,
        "excessDrawdown": float((exw / np.maximum(np.maximum.accumulate(exw), 1) - 1).min()),
    }  # fmt: skip
    if n >= 24 and moves:
        b, t = ols_nw(ex, F, 3)
        fit = np.column_stack([np.ones(n), F]) @ b
        res = ex - fit
        se = abs(b[0] / t[0]) if t[0] else 0.0
        beta, beta_t = (v[1] for v in ols_nw(ex, F[:, :1], 3))
        out |= {
            "alpha": float(b[0] * 12), "alphaT": float(t[0]), "alphaP": p_value(t[0]),
            "alphaLo": float((b[0] - 1.96 * se) * 12), "alphaHi": float((b[0] + 1.96 * se) * 12),
            "info": float(b[0] / res.std(ddof=0) / (n / (n - 7)) ** 0.5 * 12**0.5) if res.std() > 1e-9 else None,
            "r2": float(1 - res.var() / ex.var()), "marketBeta": float(beta), "marketBetaT": float(beta_t),
            "betas": [{"factor": f, "beta": float(b[i + 1]), "t": float(t[i + 1])} for i, f in enumerate(FACTORS)],
        }  # fmt: skip
    return out


def falls(tot: np.ndarray, held: np.ndarray, k: int = 5) -> list[dict]:
    """The deepest falls from a high: when they start, touch bottom and recover."""
    w = np.concatenate([[1.0], np.cumprod(1 + tot)])
    top, out, i = np.maximum.accumulate(w), [], 1
    while i < len(w):
        if w[i] >= top[i]:
            i += 1
            continue
        j = i
        while j < len(w) and w[j] < top[i]:
            j += 1
        low = i + int(np.argmin(w[i:j]))
        out.append({"from": int(held[i - 1]), "low": int(held[low - 1]), "to": int(held[j - 1]) if j < len(w) else None,
                    "depth": float(w[low] / top[i] - 1), "months": j - i})  # fmt: skip
        i = j
    return sorted(out, key=lambda x: x["depth"])[:k]


def rolling(ex: np.ndarray, rf: np.ndarray, F: np.ndarray, short: int = 36, long: int = 60) -> dict:
    """Trailing measures at every month: 36 months for return, risk and Sharpe, 60 for alpha and beta."""
    n = len(ex)
    ret, vol, sharpe, alpha, beta = (np.full(n, np.nan) for _ in range(5))
    logs = np.concatenate([[0.0], np.cumsum(np.log1p(ex + rf))])
    for i in range(short - 1, n):
        x = ex[i - short + 1 : i + 1]
        ret[i], vol[i] = np.expm1((logs[i + 1] - logs[i + 1 - short]) * 12 / short), x.std(ddof=1) * 12**0.5
        sharpe[i] = x.mean() * 12 / vol[i] if vol[i] > 0 else np.nan
    Z = np.column_stack([np.ones(n), F])
    for i in range(long - 1, n):
        s = slice(i - long + 1, i + 1)
        b = np.linalg.lstsq(Z[s], ex[s], rcond=None)[0]
        alpha[i], beta[i] = b[0] * 12, b[1]
    return {"short": short, "long": long, "ret": lst(ret, 4), "vol": lst(vol, 4), "sharpe": lst(sharpe, 3), "alpha": lst(alpha, 4), "beta": lst(beta, 3)}  # fmt: skip


def decades(ex, rf, F, held, gross=None) -> list[dict]:
    out = []
    for y0 in (1990, 2000, 2010):
        k = (held // 100 >= y0) & (held // 100 < y0 + 10)
        if k.sum() >= 24:
            s = stats(ex[k], rf[k], F[k])
            s.pop("betas")
            out.append(
                {"decade": y0, **s, "grossMean": float(gross[k].mean() * 12) if gross is not None else None}
            )
    return out


def rotation(turnover: np.ndarray, starts: bool) -> float | None:
    """Part of the book renewed in a year: half of the dollars traded per dollar of capital, both legs,
    without the initial purchase (``starts``). Same definition as ``tool.backtest``."""
    x = turnover[1:] if starts else turnover
    return float(x.mean() * 6) if len(x) else None


# ---- answers -------------------------------------------------------------------------------------
def meta(store: Store) -> dict:
    d = store.d
    return {**{k: v for k, v in store.manifest.items() if k not in ("specSha256",)}, "sectors": store.sectors,
            "held": d["held"].tolist(), "formed": d["formation"].tolist(), "factors": list(FACTORS), "market": lst(d["factors"][:, 0] + d["rf_next"], 5),
            "categories": store.shap()["categories"].tolist() if store.manifest.get("shap") else []}  # fmt: skip


def partner(spec: dict) -> dict | None:
    """The same rules on the signal without AI."""
    if spec["signal"]["kind"] == "tv" or spec["filter"] or spec["policy"] == "DK":
        return None
    return {**spec, "signal": {"kind": "tv", "models": [], "multiples": spec["signal"]["multiples"]}}


def by_leg(s: Simulation, sl: slice) -> dict:
    """What each side does on its own, after its own costs. ``stats``: the side as a separate account, its positions
    plus the capital in Treasury bills; the excess returns of the two sides add up to that of the portfolio every
    month, so means, alphas and betas add up, and volatilities and falls do not. ``basket``: what the shares
    themselves returned, whoever holds them, before costs and with the weights of the side."""
    F, rf, r, out = s.factors[sl], s.rf[sl], s.r, {}
    for leg in s.legs:
        gross, fee, x = r.contribution(leg)[sl].sum(axis=1), r.cost(leg)[sl].sum(axis=1), r.pos[leg][sl]
        own = (x * r.ret[sl]).sum(axis=1) / x.sum(axis=1)
        out[leg] = {"net": lst(gross - fee, 7), "stats": stats(gross - fee, rf, F), "basket": stats(own - rf, rf, F), "gross": float(gross.sum()), "cost": float(fee.sum())}  # fmt: skip
    return out


def dollars(s: Simulation, sl: slice) -> dict:
    """Every dollar between the first and the last capital, per dollar at the start of the simulation:
    start + bills + long + short - costs = end, exactly, with no term for compounding."""
    start, r = s.start[sl], s.r
    legs = {leg: float((start * r.contribution(leg)[sl].sum(axis=1)).sum()) for leg in s.legs}
    return {"start": float(start[0]), "bills": float((start * s.rf[sl]).sum()), "legs": legs, "cost": float((start * (s.gross - s.net)[sl]).sum()), "end": float(r.series["equity"][sl][-1])}  # fmt: skip


def references(s: Simulation, tv: Simulation | None, sl: slice) -> dict:
    """What the portfolio is measured against, over the risk-free rate: the same rules without AI, every
    eligible firm with the same weighting (before costs), the US market of Fama and French (CRSP, value
    weighted, total return), their long-short value factor (HML, before costs) and Treasury bills. The
    page says which are comparable with each kind of portfolio."""
    F, rf = s.factors[sl], s.rf[sl]
    series = {"tv": tv.net[sl] if tv else None, "universe": s.universe[sl], "market": F[:, 0], "hml": F[:, 2], "bills": np.zeros(len(rf))}  # fmt: skip
    out = {}
    for k, x in series.items():
        if x is not None:
            own = stats(x, rf, F)
            if k in ("market", "hml", "bills"):  # zero by construction: they are regressors, or nothing
                own = {
                    c: v
                    for c, v in own.items()
                    if not c.startswith("alpha") and c not in ("betas", "info", "r2")
                }
            out[k] = {"net": lst(x, 7), "stats": own, "diff": stats(s.net[sl] - x, rf, F, False)}
    return out


def summary(store: Store, q: dict) -> dict:
    """The whole simulation or, with ``a`` and ``b``, a stretch of it: every number is of those months."""
    spec = clean(q, store)
    s = store.simulate(spec)
    a, b = s.window(q)
    sl, r, starts = slice(a, b + 1), s.r, a == 0
    F, held, rf, net, gross = s.factors[sl], s.held[sl], s.rf[sl], s.net[sl], s.gross[sl]
    n = len(held)
    causes = {c: sum(r.series[f"{c}_{leg}"][sl] for leg in s.legs) for c in ("entry", "exit", "reset", "exposure", "cap")}  # fmt: skip
    tv = partner(spec)
    other = store.simulate(tv) if tv else None
    # contribution to the return: by firm, by sector and by leg
    sides, by_sector, firms, flows, weights, leaving = {}, {}, [], {}, {}, 0.0
    for leg in s.legs:
        x, c, fee = r.pos[leg][sl], r.contribution(leg)[sl], r.cost(leg)[sl]
        old = r.before[leg][sl]
        sides[leg] = c.sum(axis=1)
        by_sector[leg] = [float((c - fee)[:, store.sector == k].sum()) for k in range(len(store.sectors))]
        weights[leg] = np.stack(
            [x[:, store.sector == k].sum(axis=1) for k in range(len(store.sectors))], axis=1
        )
        flows[leg] = {"in": ((x > 0) & (old == 0)).sum(axis=1).tolist(), "out": ((x == 0) & (old > 0)).sum(axis=1).tolist()}  # fmt: skip
        tot, months = (c - fee).sum(axis=0), (x > 0).sum(axis=0)
        leaving += float(fee[:, months == 0].sum())  # sold in the first month of the stretch: they only cost
        for i in np.flatnonzero(months):
            firms.append((float(tot[i]), leg, int(i), int(months[i]), float(x[:, i].sum() / months[i])))
    firms.sort()

    def row(f):
        total, leg, i, k, w = f
        return {**_names(store, i), "side": leg, "contribution": total, "months": k, "w": w}

    refs = references(s, other, sl)
    years = held // 100
    grow = lambda x, k: float(np.prod(1 + x[k]) - 1)  # noqa: E731
    of, before, turn = stats(net, rf, F), stats(gross, rf, F), r.series["turnover"][sl]
    series = lambda c: r.series[c][sl]  # noqa: E731
    return {
        "spec": spec, "official": official(spec, store), "formed": s.formed[sl].tolist(), "held": held.tolist(), "simulated": [int(s.held[0]), int(s.held[-1])],
        "startEquity": float(s.start[a]), "net": lst(net, 7), "gross": lst(gross, 7), "rf": lst(rf, 7), "stats": of, "statsGross": before, "refs": refs, "premia": lst(F.mean(axis=0) * 12, 5),
        "rotation": rotation(turn, starts), "rotationTv": rotation(other.r.series["turnover"][sl], starts) if other else None, "turnover": lst(turn, 4), "causes": {k: lst(v, 4) for k, v in causes.items()},
        "breakEvenCost": float(before["alpha"] / 12 / turn.mean() * 1e4) if before.get("alpha") else None,
        "breakEvenBorrow": float(of["alpha"] / series("expo_short").mean()) if "short" in s.legs and "alpha" in of else None,
        "n": {leg: series(f"n_{leg}").astype(int).tolist() for leg in s.legs}, "flows": flows,
        "exposure": {leg: lst(series(f"expo_{leg}"), 4) for leg in s.legs},
        "legs": by_leg(s, sl), "dollars": dollars(s, sl),
        "effective": {leg: float(series(f"eff_n_{leg}").mean()) for leg in s.legs}, "maxWeight": {leg: float(series(f"max_w_{leg}").max()) for leg in s.legs},
        "missing": {leg: float(series(f"missing_{leg}").mean()) for leg in s.legs},
        "falls": falls(net + rf, held), "rolling": rolling(net, rf, F), "decades": decades(net, rf, F, held, gross), "decadesTv": decades(other.net[sl], rf, F, held) if other else None,
        "byYear": [{"year": int(y), "months": int((years == y).sum()), "net": grow(net + rf, years == y), **{f"ref_{k}": grow(np.array(v["net"]) + rf, years == y) for k, v in refs.items()},
                    **{leg: float(sides[leg][years == y].sum()) for leg in s.legs}, "cost": float((gross - net)[years == y].sum())} for y in np.unique(years)],
        "sectors": {leg: [lst(w, 3) for w in weights[leg]] for leg in s.legs}, "sectorsUniverse": lst([s.uw[sl][:, store.sector == k].sum(axis=1).mean() for k in range(len(store.sectors))], 4),
        "contribution": {"legs": {leg: float(sides[leg].sum()) for leg in s.legs}, "leaving": leaving, "sectors": by_sector, "cost": float((gross - net).sum()),
                         "best": [row(f) for f in firms[::-1][:8] if f[0] > 0], "worst": [row(f) for f in firms[:8] if f[0] < 0], "top10": sum(f[0] for f in firms[::-1][:10]), "net": float(net.sum()), "firms": len(firms), "months": n},
    }  # fmt: skip


def compare(store: Store, q: dict) -> dict:
    """Several portfolios over the months they share, or over the stretch ``a``-``b`` of them. The first is
    the reference of the differences."""
    specs = [clean(x, store) for x in (q.get("specs") or [])]
    if not 1 <= len(specs) <= 6:
        raise BadRequest("Elige entre una y seis carteras")
    runs = [store.simulate(x) for x in specs]
    a, b = max(int(s.formed[0]) for s in runs), min(int(s.formed[-1]) for s in runs)
    a, b = max(a, int(q.get("a") or a)), min(b, int(q.get("b") or b))
    if b < a:
        raise BadRequest("Las carteras elegidas no coinciden en ningún mes")
    cut = [slice(s.at(a), s.at(b) + 1) for s in runs]
    first, sl = runs[0], cut[0]
    F, rf, held, base = first.factors[sl], first.rf[sl], first.held[sl], first.net[sl]
    rows = []
    for x, s, k in zip(specs, runs, cut, strict=True):
        net, gross, turn = s.net[k], s.gross[k], s.r.series["turnover"][k]
        d = stats(net - base, rf, F, False) if s is not first else None
        rows.append({
            "spec": x, "official": official(x, store), "net": lst(net, 7), "stats": stats(net, rf, F), "grossAlpha": stats(gross, rf, F).get("alpha"),
            "rotation": rotation(turn, k.start == 0), "turnover": lst(turn, 4), "cost": lst(gross - net, 6), "rolling": rolling(net, rf, F), "names": {leg: float(s.r.series[f"n_{leg}"][k].mean()) for leg in s.legs},
            "decades": decades(net, rf, F, held), "diff": d and {c: d.get(c) for c in ("mean", "t", "alpha", "alphaT", "alphaP", "alphaLo", "alphaHi")},
        })  # fmt: skip
    # Holm over the differences on screen: it does not know how many were tried before
    tested = sorted((r["diff"]["alphaP"], i) for i, r in enumerate(rows) if r["diff"] and r["diff"].get("alphaP") is not None)  # fmt: skip
    worst = 0.0
    for j, (p, i) in enumerate(tested):
        worst = max(worst, min(1.0, p * (len(tested) - j)))
        rows[i]["diff"]["pHolm"] = worst
    nets = np.stack([s.net[k] for s, k in zip(runs, cut, strict=True)])
    if len(held) >= 12 and len(nets) > 1:
        with np.errstate(invalid="ignore", divide="ignore"):
            corr = [lst(c, 3) for c in np.corrcoef(nets)]
    else:
        corr = []
    refs = {k: {"net": v["net"], "stats": v["stats"]} for k, v in references(first, None, sl).items()}
    return {"formed": first.formed[sl].tolist(), "held": held.tolist(), "rf": lst(rf, 7), "refs": refs, "rows": rows, "corr": corr}  # fmt: skip


def _page(rows: list[dict], q: dict, default: str) -> dict:
    """Text and sector filters, order and one page."""
    if text := str(q.get("text") or "").strip().lower():
        rows = [r for r in rows if text in f"{r['name']} {r['ticker']}".lower()]
    if q.get("sector") is not None and q.get("sector") != "":
        rows = [r for r in rows if r["sector"] == int(q["sector"])]
    if q.get("side") in ("long", "short"):
        rows = [r for r in rows if r["side"] == q["side"]]
    by = q.get("sort") or default
    if rows and by not in rows[0]:
        raise BadRequest("Orden desconocido")
    known, unknown = [r for r in rows if r[by] is not None], [r for r in rows if r[by] is None]
    known.sort(key=lambda r: r[by], reverse=not q.get("asc"))
    page = max(0, int(q.get("page") or 0))
    return {"total": len(rows), "page": page, "rows": (known + unknown)[page * PAGE : (page + 1) * PAGE]}


def _f(v, digits: int = 6):
    return None if v is None or not np.isfinite(v) else round(float(v), digits)


def _names(store: Store, i: int) -> dict:
    d = store.d
    return {"id": str(d["ids"][i]), "name": str(d["names"][i]), "ticker": store.tickers[i], "sector": int(store.sector[i]), "retired": store.retired[i],
            "twin": str(d["ids"][store.twins[i]]) if i in store.twins else None}  # fmt: skip


def valuation(s: Simulation, t: int, i: int) -> dict:
    """Observed and estimated multiples of the signal of this portfolio, and what they say of the price."""
    obs, est, gap = [None] * 3, [None] * 3, [None] * 3
    M = s.fund["M"][t, i]
    for j, y in zip(s.which, s.yhat, strict=True):
        o, e = s.store.d["y"][j][s.a + t, i], y[t, i]
        obs[j], est[j] = _f(np.exp(o), 3), _f(np.exp(e), 3)
        base = s.fund["BAS"[j]][t, i]
        gap[j] = _f((np.exp(e) * base - (0 if j == 0 else s.fund["D"][t, i])) / M - 1, 4)
    q = int(s.r.state.quintile[t, i])
    return {"observed": obs, "estimated": est, "gap": gap, "score": _f(s.r.signal.score[t, i], 4), "quintile": q or None,
            "agree": [int(s.r.signal.cheap[t, i]), int(s.r.signal.dear[t, i]), int(s.r.signal.n[t, i])],
            "models": None if s.votes is None else [int(s.votes[0][:, t, i].sum()), int(s.votes[1][:, t, i].sum()), len(s.votes[0])],
            "doubt": None if s.r.signal.doubt is None else _f(s.r.signal.doubt[t, i], 3), "cap": _f(s.r.market.mv[t, i], 1)}  # fmt: skip


def positions(store: Store, q: dict) -> dict:
    """The book formed at the close of ``month``: what it holds and, with ``status`` = salidas, what it sold."""
    s = store.simulate(clean(q.get("spec") or {}, store))
    t = s.at(int(q.get("month") or s.formed[-1]))
    r, status, rows, totals = s.r, q.get("status") or "todas", [], {}
    _, inter = engine()
    for leg in s.legs:
        x, old, trade = r.pos[leg][t], r.before[leg][t], r.trade(leg)[t]
        why_in, why_out, why, stay = (w[t] for w in s.reasons[leg])
        age = np.zeros(len(x), int)
        since, k = np.zeros(len(x)), t
        alive = x > 0
        while alive.any() and k >= 0:  # months in the portfolio and return of the share since the purchase
            age[alive] += 1
            if k < t:
                since[alive] += np.log1p(np.maximum(r.ret[k][alive], -0.999999))
            k -= 1
            alive = alive & (r.pos[leg][k] > 0) if k >= 0 else np.zeros(len(x), bool)
        contrib, fee = r.contribution(leg)[t], r.cost(leg)[t]
        new, out = (old == 0) & (x > 0), (old > 0) & (x == 0)
        totals[leg] = {"n": int((x > 0).sum()), "weight": float(x.sum()), "new": int(new.sum()), "out": int(out.sum()), "bought": float(trade[trade > 0].sum()),
                       "sold": float(-trade[trade < 0].sum()), "contribution": float(contrib.sum()), "cost": float(fee.sum()), "top10": float(np.sort(x)[-10:].sum()), "maxWeight": float(x.max())}  # fmt: skip
        pick = {"nuevas": new, "mantenidas": (x > 0) & ~new, "salidas": out}.get(status, x > 0)
        for i in np.flatnonzero(pick):
            kind = "entrada" if new[i] else "salida" if out[i] else "sin cambios" if not why[i] else "aumento" if trade[i] > 0 else "reducción"  # fmt: skip
            v = valuation(s, t, i)
            rows.append({
                **_names(store, i), "side": leg, "w": _f(x[i]), "before": _f(old[i]), "change": _f(trade[i]), "kind": kind,
                "reason": str(why_in[i] or why_out[i] or why[i]), "stay": str(stay[i]), "months": int(age[i]), "since": _f(np.expm1(since[i])) if age[i] > 1 else None,
                "ret": _f(r.ret[t, i]) if x[i] > 0 else None, "noReturn": bool(np.isnan(r.market.ret_next[t, i])), "contribution": _f(contrib[i], 7) if x[i] > 0 else None, "cost": _f(fee[i], 7),
                **v, **{f"gap{j}": v["gap"][j] for j in range(3)}, "votes": v["models"] and v["models"][0 if leg == "long" else 1],
            })  # fmt: skip
    return {"formed": int(s.formed[t]), "held": int(s.held[t]), "capital": float(s.start[t]), "net": float(s.net[t]), "rf": float(s.rf[t]), "market": float(s.factors[t, 0]),
            "totals": totals, "sectors": {leg: lst([r.pos[leg][t, store.sector == k].sum() for k in range(len(store.sectors))], 4) for leg in s.legs},
            **_page(rows, q, "w")}  # fmt: skip


SITUATION = ("siguen", "entraron", "salieron", "pasaron")


def holdings(store: Store, q: dict) -> dict:
    """Every firm held in a stretch of the simulation: when, how much, what it gave, and whether it was in
    the first and in the last portfolio of the stretch."""
    s = store.simulate(clean(q.get("spec") or {}, store))
    a, b = s.window(q)
    sl, rows, ends, r, leaving = slice(a, b + 1), [], {}, s.r, 0.0
    for leg in s.legs:
        x, c, fee = r.pos[leg][sl], r.contribution(leg)[sl], r.cost(leg)[sl]
        n, new = (x > 0).sum(axis=0), ((x > 0) & (r.before[leg][sl] == 0)).sum(axis=0)
        first, last = x[0] > 0, x[-1] > 0
        ends[leg] = {"start": int(first.sum()), "end": int(last.sum()), "both": int((first & last).sum()), "firms": int((n > 0).sum()),
                     "bought": int(new.sum()), "sold": int(((x == 0) & (r.before[leg][sl] > 0)).sum()), "exposureStart": float(x[0].sum()), "exposureEnd": float(x[-1].sum())}  # fmt: skip
        leaving += float(fee[:, n == 0].sum())
        for i in np.flatnonzero(n):
            on = np.flatnonzero(x[:, i] > 0)
            rows.append({**_names(store, i), "side": leg, "months": int(n[i]), "w": _f(x[:, i].sum() / n[i]), "maxW": _f(x[:, i].max()), "entries": int(new[i]),
                         "first": int(s.formed[a + on[0]]), "last": int(s.formed[a + on[-1]]), "start": _f(x[0, i]), "end": _f(x[-1, i]), "situation": SITUATION[(0 if last[i] else 2) if first[i] else (1 if last[i] else 3)],
                         "contribution": _f((c[:, i] - fee[:, i]).sum(), 7), "cost": _f(fee[:, i].sum(), 7), "stock": _f(np.prod(1 + r.ret[sl][on, i]) - 1)})  # fmt: skip
    counts = {k: sum(x["situation"] == k for x in rows) for k in SITUATION}
    pick = {"inicio": ("siguen", "salieron"), "final": ("siguen", "entraron"), **{k: (k,) for k in SITUATION}}.get(q.get("status"), SITUATION)  # fmt: skip
    page = _page([x for x in rows if x["situation"] in pick], q, "contribution")
    for x in page["rows"]:  # what the table adds of each firm on screen
        i, leg = store.row[x["id"]], x["side"]
        held = np.flatnonzero(np.diff(np.pad((r.pos[leg][sl, i] > 0).astype(np.int8), 1)))
        on, off = a + int(held[0]), a + int(held[-1]) - 1
        why_in, why_out, _, stay = (w[:, i] for w in s.reasons[leg])
        gone = off < b
        x |= {"runs": [[int(s.formed[a + p]), int(s.formed[a + e - 1])] for p, e in held.reshape(-1, 2)], "before": bool(r.before[leg][a, i] > 0),
              "in": valuation(s, on, i), "out": valuation(s, off, i), "reason": str(why_out[off + 1] if gone else why_in[off] or stay[off]), "kind": "salida" if gone else "entrada" if why_in[off] else "sin cambios", "gone": gone}  # fmt: skip
    return {"a": int(s.formed[a]), "b": int(s.formed[b]), "net": float(s.net[sl].sum()), "leaving": leaving, "ends": ends, "counts": counts,
            "capital": [float(s.start[a]), float(s.start[b]), float(r.series["equity"][b])], **page}  # fmt: skip


def trades(store: Store, q: dict) -> dict:
    """Entries, exits and changes of weight, month by month."""
    s = store.simulate(clean(q.get("spec") or {}, store))
    a, b = s.window(q)
    kind, r, cols = q.get("kind") or "entradas y salidas", s.r, []
    for leg in s.legs:
        x, old, trade = r.pos[leg][a : b + 1], r.before[leg][a : b + 1], r.trade(leg)[a : b + 1]
        why_in, why_out, why, _ = (w[a : b + 1] for w in s.reasons[leg])
        new, out = (old == 0) & (x > 0), (old > 0) & (x == 0)
        sel = {"entradas": new, "salidas": out, "cambios": why != "", "todo": new | out | (why != "")}.get(
            kind, new | out
        )
        t, i = np.nonzero(sel)
        cols.append((np.full(len(t), leg), t + a, i, old[t, i], x[t, i], trade[t, i], np.where(new[t, i], why_in[t, i], np.where(out[t, i], why_out[t, i], why[t, i]))))  # fmt: skip
    leg, t, i, old, x, trade, why = (np.concatenate(c) for c in zip(*cols, strict=True))
    text, keep = str(q.get("text") or "").strip().lower(), np.ones(len(t), bool)
    if text:
        hit = np.array(
            [text in f"{n} {k}".lower() for n, k in zip(store.d["names"], store.tickers, strict=True)]
        )
        keep &= hit[i]
    if q.get("sector") not in (None, ""):
        keep &= store.sector[i] == int(q["sector"])
    if q.get("side") in ("long", "short"):
        keep &= leg == q["side"]
    if q.get("reason"):
        keep &= why == str(q["reason"])
    reasons = {str(k): int(n) for k, n in zip(*np.unique(why, return_counts=True), strict=True)}
    leg, t, i, old, x, trade, why = (c[keep] for c in (leg, t, i, old, x, trade, why))
    by = {"formed": t, "change": np.abs(trade), "w": x}.get(q.get("sort") or "formed")
    if by is None:
        raise BadRequest("Orden desconocido")
    order = np.lexsort((-np.abs(trade), by if q.get("asc") else -by))
    page = max(0, int(q.get("page") or 0))
    rows = []
    for k in order[page * PAGE : (page + 1) * PAGE]:
        kd = (
            "entrada"
            if old[k] == 0
            else "salida"
            if x[k] == 0
            else "aumento"
            if trade[k] > 0
            else "reducción"
        )
        rows.append({**_names(store, i[k]), "side": str(leg[k]), "formed": int(s.formed[t[k]]), "kind": kd, "before": _f(old[k]), "w": _f(x[k]), "change": _f(trade[k]),
                     "cost": _f(abs(trade[k]) * s.spec["cost"] / 1e4, 7), "capital": float(s.start[t[k]]), "reason": str(why[k])})  # fmt: skip
    return {"total": int(len(t)), "page": page, "rows": rows, "reasons": reasons}


def investments(store: Store, q: dict) -> dict:
    """Complete investments, from purchase to sale, and how long they last."""
    s = store.simulate(clean(q.get("spec") or {}, store))
    v = s.investments
    a, b = s.window(q)
    status = q.get("status") or "todas"
    in_window = (v["start"] <= b) & (v["end"] > a)
    k = in_window & {"abiertas": v["open"], "cerradas": ~v["open"]}.get(status, np.ones(len(v["open"]), bool))
    T, rows = len(s.formed), []
    for j in np.flatnonzero(k):
        gain = v["contribution"][j] - v["cost"][j]
        rows.append({**_names(store, v["firm"][j]), "side": s.legs[v["leg"][j]], "start": int(s.formed[v["start"][j]]), "end": int(s.formed[v["end"][j]]) if v["end"][j] < T else None,
                     "months": int(v["months"][j]), "w": _f(v["weight"][j]), "contribution": _f(gain, 7), "stock": _f(v["stock"][j]), "entry": str(v["entry"][j]), "exit": str(v["exit"][j])})  # fmt: skip
    closed = in_window & ~v["open"]
    edges = [1, 2, 4, 7, 13, 25, 37, 10**6]
    life = {}
    for c, leg in enumerate(s.legs):
        m = v["months"][closed & (v["leg"] == c)]
        gain = (v["contribution"] - v["cost"])[closed & (v["leg"] == c)]
        life[leg] = {"n": int(len(m)), "median": float(np.median(m)) if len(m) else None, "mean": float(m.mean()) if len(m) else None,
                     "won": float((gain > 0).mean()) if len(m) else None, "hist": np.histogram(m, bins=edges)[0].tolist(),
                     "gain": [float(gain[(m >= lo) & (m < hi)].sum()) for lo, hi in zip(edges, edges[1:], strict=False)]}  # fmt: skip
    why = {str(x): int(n) for x, n in zip(*np.unique(v["exit"][closed], return_counts=True), strict=True)}
    return {"life": life, "reasons": why, **_page(rows, q, "contribution")}


# ---- explanations --------------------------------------------------------------------------------
def _rel(x: np.ndarray, ok: np.ndarray) -> np.ndarray:
    """Minus the average firm of the month."""
    v = np.where(ok, x, np.nan)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return v - np.nanmean(v, axis=-1, keepdims=True)


def _phi(store: Store, j: int, a: int, b: int) -> np.ndarray:
    """(categories + base, months, firms) of formation rows a..b."""
    z, N = store.shap(), len(store.d["ids"])
    lo, hi = np.searchsorted(z["cell"], [a * N, (b + 1) * N])
    out = np.full((z["phi"].shape[1], (b + 1 - a) * N), np.nan)
    out[:, z["cell"][lo:hi] - a * N] = z["phi"][j][:, lo:hi]
    return out.reshape(-1, b + 1 - a, N)


def explain(store: Store, q: dict) -> dict:
    """Why the positions looked cheap or dear (family G of the study): against the average firm of the
    month, how much is a low observed multiple and how much a high estimate, and which variables make the
    estimate. The split is the SHAP of the paper's GBM, the only model with stored values."""
    if store.shap() is None:
        raise BadRequest("Esta base no tiene valores SHAP")
    s = store.simulate(clean(q.get("spec") or {}, store))
    j = MULTIPLES.index(q.get("multiple") or s.spec["signal"]["multiples"][0])
    a, b = s.window(q)
    A, B = s.a + a, s.a + b
    phi, y = _phi(store, j, A, B), store.d["y"][j][A : B + 1]
    ok = store.d["usable"][A : B + 1] & ~np.isnan(y) & ~np.isnan(phi).any(axis=0)
    parts, price = np.stack([_rel(p, ok) for p in phi]), _rel(y, ok)

    def mean(x, sel):
        n = sel.sum(axis=1)
        return float((np.where(sel, x, 0).sum(axis=1)[n > 0] / n[n > 0]).mean()) if (n > 0).any() else 0.0

    groups = {}
    for leg in s.legs:
        held = s.r.pos[leg][a : b + 1] > 0
        new = held & (s.r.before[leg][a : b + 1] == 0)
        for name, sel in ((leg, held & ok), (f"{leg}New", new & ok)):
            groups[name] = {"names": float(sel.sum(axis=1).mean()), "low": -mean(price, sel), "categories": [mean(p, sel) for p in parts[:-1]],
                            "base": mean(parts[-1], sel)}  # fmt: skip
    share = [float(ok[(s.r.pos[leg][a : b + 1] > 0)].mean()) for leg in s.legs]
    return {"multiple": MULTIPLES[j], "categories": store.shap()["categories"].tolist(), "groups": groups, "covered": dict(zip(s.legs, share, strict=True))}  # fmt: skip


def firm(store: Store, q: dict) -> dict:
    """One firm inside one portfolio: weight, valuation and trades over time, and the SHAP of a month."""
    s = store.simulate(clean(q.get("spec") or {}, store))
    i = store.row.get(str(q.get("id")))
    if i is None:
        raise BadRequest("Empresa desconocida")
    t = s.at(int(q.get("month") or s.formed[-1]))
    a, b = s.window(q)
    T, r, sl = len(s.formed), s.r, slice(a, b + 1)
    side = {leg: r.pos[leg][:, i] for leg in s.legs}
    events = []
    for leg in s.legs:
        why_in, why_out, _, _ = (w[:, i] for w in s.reasons[leg])
        events += [{"formed": int(s.formed[k]), "side": leg, "kind": "entrada" if why_in[k] else "salida", "reason": str(why_in[k] or why_out[k])}
                   for k in range(T) if why_in[k] or why_out[k]]  # fmt: skip
    v = s.investments
    mine = np.flatnonzero(v["firm"] == i)
    obs, est = [None] * 3, [None] * 3
    for j, y in zip(s.which, s.yhat, strict=True):
        obs[j], est[j] = lst(np.exp(store.d["y"][j][s.a : s.b + 1, i]), 3), lst(np.exp(y[:, i]), 3)
    why = None
    if store.shap() is not None:
        why = []
        for j in range(3):
            phi = _phi(store, j, s.a + t, s.a + t)[:, 0, :]
            ok = store.d["usable"][s.a + t] & ~np.isnan(phi).any(axis=0)
            if not ok[i]:
                why.append(None)
                continue
            why.append({"estimate": _f(np.exp(phi[:, i].sum()), 3), "average": _f(np.exp(phi[:, ok].sum(axis=0).mean()), 3),
                        "categories": lst(phi[:-1, i] - phi[:-1, ok].mean(axis=1), 5), "base": _f(phi[-1, i] - phi[-1, ok].mean(), 5)})  # fmt: skip
    gain = {leg: r.contribution(leg)[:, i] - r.cost(leg)[:, i] for leg in s.legs}
    said, models = s.votes, []
    for k, m in enumerate(s.spec["signal"]["models"]):
        e = [None] * 3
        for j in s.which:
            e[j] = _f(np.exp(store.yhat(m)[j][s.a + t, i]), 3)
        models.append({"id": m, "estimated": e, "cheap": None if said is None else bool(said[0][k, t, i]), "dear": None if said is None else bool(said[1][k, t, i])})  # fmt: skip
    stay = {
        leg: str(s.reasons[leg][0][t, i] or s.reasons[leg][3][t, i] or s.reasons[leg][1][t, i])
        for leg in s.legs
    }
    return {**_names(store, i), "month": int(s.formed[t]), "formed": s.formed.tolist(), "weights": {leg: lst(w, 6) for leg, w in side.items()}, "observed": obs, "estimated": est,
            "score": lst(r.signal.score[:, i], 3), "events": sorted(events, key=lambda e: e["formed"]), "now": valuation(s, t, i), "why": why,
            "categories": store.shap()["categories"].tolist() if why else [], "contribution": float(sum(g.sum() for g in gain.values())), "contributionWindow": float(sum(g[sl].sum() for g in gain.values())),
            "capital": float(s.start[t]), "models": models, "reason": stay,
            "investments": [{"side": s.legs[v["leg"][k]], "start": int(s.formed[v["start"][k]]), "end": int(s.formed[v["end"][k]]) if v["end"][k] < T else None, "months": int(v["months"][k]),
                             "contribution": _f(v["contribution"][k] - v["cost"][k], 7), "stock": _f(v["stock"][k]), "entry": str(v["entry"][k]), "exit": str(v["exit"][k])} for k in mine],
            "months": store.d["formation"][~np.isnan(store.d["fund_M"][:, i])].tolist()}  # fmt: skip
