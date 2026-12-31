"""Portfolios formed on the model's valuation error, over the stored out-of-sample predictions.

Everything is a (months x firms) matrix. A portfolio formed at the end of month t uses only what was
known then and earns the return of month t + 1. With a holding period of H months the book is the
average of the last H formations (overlapping portfolios, as in Jegadeesh and Titman)."""

from __future__ import annotations

import warnings

import numpy as np

TARGETS = ("m2b", "v2a", "v2s")
FACTORS = ("Mkt-RF", "SMB", "HML", "RMW", "CMA", "Mom")


class BadRequest(ValueError):
    pass


def ranks(a: np.ndarray) -> np.ndarray:
    """Percentile (0-1) of every value within its row; NaN stays NaN."""
    out = np.full(a.shape, np.nan, np.float32)
    for i, row in enumerate(a):
        ok = np.flatnonzero(~np.isnan(row))
        if len(ok) > 1:
            out[i, ok[np.argsort(row[ok], kind="stable")]] = np.arange(len(ok)) / (len(ok) - 1)
    return out


def number(v, lo: float, hi: float, name: str) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError):
        raise BadRequest(f"{name}: se esperaba un número") from None
    if not lo <= x <= hi:
        raise BadRequest(f"{name}: debe estar entre {lo:g} y {hi:g}")
    return x


def universe(d: dict, q: dict, t0: int, t1: int) -> np.ndarray:
    """Firm-months that pass the filters (boolean matrix, months t0..t1)."""
    s = slice(t0, t1 + 1)
    ok = ~np.isnan(d["M"][s])
    for key, field in (("sectors", "sector"), ("industries", "industry"), ("exchanges", "exchange")):
        if q.get(key):
            ok &= np.isin(d[field], np.asarray(q[key], int))[None, :]
    if q.get("minCap"):
        ok &= d["M"][s] >= number(q["minCap"], 0, 1e9, "Capitalización mínima")
    if q.get("maxCap"):
        ok &= d["M"][s] <= number(q["maxCap"], 0, 1e9, "Capitalización máxima")
    for f in q.get("filters") or []:
        name = f.get("var")
        if name not in d["filters"]:
            raise BadRequest(f"Filtro desconocido: {name}")
        x = d["filters"][name][s]
        if f.get("mode") == "pct":  # percentile among the firms that pass the rest of the filters
            x = ranks(np.where(ok, x, np.nan)) * 100
        with np.errstate(invalid="ignore"):
            if f.get("min") is not None:
                ok &= x >= float(f["min"])
            if f.get("max") is not None:
                ok &= x <= float(f["max"])
    for key, keep in (("exclude", False), ("only", True)):
        if q.get(key):
            hit = np.isin(d["ids"], np.asarray(q[key], str))
            ok &= (hit if keep else ~hit)[None, :]
    return ok


def signal(d: dict, q: dict, ok: np.ndarray, t0: int, t1: int) -> np.ndarray:
    """0-1 score per firm-month: 1 = the cheapest against the model. Average of the percentiles of the
    valuation errors chosen, weighted; within sectors when the strategy is sector neutral."""
    w = {t: number((q.get("signal") or {}).get(t, 0), 0, 1, "Peso de la señal") for t in TARGETS}
    if sum(w.values()) <= 0:
        raise BadRequest("Elige al menos un múltiplo para la señal")
    groups = [np.ones(len(d["ids"]), bool)]
    if q.get("neutral"):
        groups = [d["sector"] == k for k in np.unique(d["sector"])]
    score = np.zeros(ok.shape, np.float32)
    for j, t in enumerate(TARGETS):
        if not w[t]:
            continue
        e = np.where(ok, d["eps"][j, t0 : t1 + 1], np.nan)
        r = np.full(e.shape, np.nan, np.float32)
        for g in groups:
            r[:, g] = ranks(e[:, g])
        score += w[t] * r
    return score / sum(w.values())


def _nyse_buckets(score: np.ndarray, nyse: np.ndarray, n_q: int) -> np.ndarray:
    out = np.full(score.shape, -1)
    for i, row in enumerate(score):
        ref = row[nyse & ~np.isnan(row)]
        if len(ref) >= n_q:
            ok = ~np.isnan(row)
            out[i, ok] = np.searchsorted(
                np.quantile(ref.astype(float), np.arange(1, n_q) / n_q), row[ok].astype(float), side="left"
            )
    if (out < 0).all():
        raise BadRequest("Con esos filtros no queda ninguna empresa de la NYSE para fijar los cortes")
    return out


def _weights(sel: np.ndarray, cap: np.ndarray, score: np.ndarray, how: str) -> np.ndarray:
    raw = sel.astype(np.float64)
    if how == "value":
        raw = np.where(sel, np.nan_to_num(cap), 0.0)
    elif how == "signal":
        raw = np.where(sel, np.abs(np.nan_to_num(score) - 0.5) + 1e-6, 0.0)
    tot = raw.sum(axis=1, keepdims=True)
    return np.divide(raw, tot, out=np.zeros_like(raw), where=tot > 0)


def _hold(w: np.ndarray, h: int) -> np.ndarray:
    if h == 1:
        return w
    c = np.cumsum(np.vstack([np.zeros((1, w.shape[1])), w]), axis=0)
    n = np.arange(1, len(w) + 1)
    lo = np.maximum(0, n - h)
    return (c[n] - c[lo]) / (n - lo)[:, None]


def _returns(w: np.ndarray, r: np.ndarray) -> np.ndarray:
    """Return of a book; a position without a return that month is left out and the rest rescaled."""
    has = ~np.isnan(r)
    live = (w * has).sum(axis=1)
    x = (w * np.nan_to_num(r)).sum(axis=1)
    return np.divide(x, live, out=np.full(len(w), np.nan), where=live > 0)


def _turnover(w: np.ndarray, r: np.ndarray) -> np.ndarray:
    """One-way trading each month against last month's book drifted by returns."""
    out = np.zeros(len(w))
    for t in range(len(w)):
        if t == 0:
            out[t] = np.abs(w[t]).sum()
            continue
        prev = w[t - 1] * (1 + np.nan_to_num(r[t - 1]))
        s = prev.sum()
        out[t] = np.abs(w[t] - (prev / s if s > 0 else prev)).sum()
    return out / 2


def ols_nw(y: np.ndarray, X: np.ndarray, lags: int = 3) -> tuple[np.ndarray, np.ndarray]:
    """Coefficients and Newey-West t statistics (constant first)."""
    Z = np.column_stack([np.ones(len(y)), X])
    b, *_ = np.linalg.lstsq(Z, y, rcond=None)
    u = Z * (y - Z @ b)[:, None]
    S = u.T @ u
    for k in range(1, lags + 1):
        g = u[k:].T @ u[:-k]
        S += (1 - k / (lags + 1)) * (g + g.T)
    inv = np.linalg.pinv(Z.T @ Z)
    se = np.sqrt(np.maximum(np.diag(inv @ S @ inv), 1e-30))
    return b, b / se


def stats(r: np.ndarray, rf: np.ndarray, factors: np.ndarray, funded: bool) -> dict:
    """``funded``: a long book pays for its positions, so the risk-free rate is subtracted."""
    ok = ~np.isnan(r)
    x, f, fr = r[ok], factors[ok], rf[ok]
    if len(x) < 12:
        raise BadRequest("Quedan menos de 12 meses con cartera: amplía el periodo o relaja los filtros")
    ex = x - fr if funded else x
    wealth = np.cumprod(1 + x)
    peak = np.maximum.accumulate(np.concatenate([[1.0], wealth]))[1:]
    sd = x.std(ddof=1)
    out = {
        "months": int(len(x)), "cagr": float(wealth[-1] ** (12 / len(x)) - 1) if wealth[-1] > 0 else -1.0,
        "vol": float(sd * 12**0.5), "sharpe": float(ex.mean() / ex.std(ddof=1) * 12**0.5) if sd > 0 else None,
        "mean": float(x.mean() * 12), "t": float(ols_nw(ex, np.empty((len(ex), 0)))[1][0]),
        "maxDrawdown": float((wealth / peak - 1).min()), "hit": float((x > 0).mean()),
        "best": float(x.max()), "worst": float(x.min()),
    }  # fmt: skip
    g = ~np.isnan(f).any(axis=1)
    if g.sum() >= 24:
        b, t = ols_nw(ex[g], f[g])
        out |= {"alpha": float(b[0] * 12), "alphaT": float(t[0]),
                "betas": [{"factor": n, "beta": float(b[i + 1]), "t": float(t[i + 1])} for i, n in enumerate(FACTORS)]}  # fmt: skip
    return out


def lst(a, digits: int = 5) -> list:
    return [None if not np.isfinite(v) else round(float(v), digits) for v in np.asarray(a, float)]


def run(d: dict, q: dict) -> dict:
    months = d["months"]
    t0 = int(np.searchsorted(months, int(q.get("from") or months[0])))
    t1 = int(np.searchsorted(months, int(q.get("to") or months[-1]), "right")) - 1
    if t1 - t0 < 11:
        raise BadRequest("El periodo debe tener al menos 12 meses")
    side = q.get("side", "ls")
    how = q.get("weighting", "equal")
    if side not in ("ls", "long", "short") or how not in ("equal", "value", "signal"):
        raise BadRequest("Tipo de cartera o ponderación desconocidos")
    n_q = int(number(q.get("quantiles", 5), 2, 20, "Número de grupos"))
    h = int(number(q.get("hold", 1), 1, 24, "Meses en cartera"))
    cost = number(q.get("cost", 0), 0, 500, "Coste") / 1e4
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        ok = universe(d, q, t0, t1)
        score = signal(d, q, ok, t0, t1)
    if not ok.any():
        raise BadRequest("Ninguna empresa cumple esos filtros")
    s = slice(t0, t1 + 1)
    r, cap = d["ret"][s].astype(float), d["M"][s]
    n = (~np.isnan(score)).sum(axis=1)
    enough = n >= max(2 * n_q, 10)  # fewer firms than this is not a portfolio
    if q.get("top"):
        top = int(number(q["top"], 5, 500, "Empresas por cartera"))
        order = np.argsort(np.argsort(np.where(np.isnan(score), -1, score), axis=1, kind="stable"), axis=1)
        cheap = (order >= ok.shape[1] - top) & ~np.isnan(score) & (score > 0.5)
        low = np.argsort(np.argsort(np.where(np.isnan(score), 2, score), axis=1, kind="stable"), axis=1)
        dear = (low < top) & (score < 0.5)
    pos = ranks(score)  # position in the month's ranking, from dear (0) to cheap (1)
    with np.errstate(invalid="ignore"):
        bucket = np.where(np.isnan(pos), -1, np.minimum(np.nan_to_num(pos) * n_q, n_q - 1)).astype(int)
    if q.get("breakpoints") == "nyse":  # as in the paper: groups cut at the quantiles of the NYSE firms
        bucket = _nyse_buckets(score, d["exchange"] == d["nyse"], n_q)
        enough = enough & (bucket >= 0).any(axis=1)
    if not q.get("top"):
        cheap, dear = bucket == n_q - 1, bucket == 0
    cheap, dear = cheap & enough[:, None], dear & enough[:, None]
    wl, ws = (_hold(_weights(x, cap, score, how), h) for x in (cheap, dear))
    rl, rs = _returns(wl, r), _returns(ws, r)
    tl, ts = _turnover(wl, r), _turnover(ws, r)
    if side == "ls":
        gross, turn = rl - rs, tl + ts
    elif side == "long":
        gross, turn = rl, tl
    else:
        gross, turn = -rs, ts
    net = gross - 2 * turn * cost  # each unit of one-way turnover is a sale and a purchase
    rf, fac = d["rf"][s], d["factors"][s]
    market = fac[:, 0] + rf
    base = _returns(_weights(ok & ~np.isnan(score), cap, score, how), r)  # the filtered universe
    quant = [{"mean": float(np.nanmean(x) * 12) if np.isfinite(x).any() else None}
             for x in (_returns(_weights((bucket == k) & enough[:, None], cap, score, how), r) for k in range(n_q))]  # fmt: skip
    last = int(np.flatnonzero(enough)[-1]) if enough.any() else None
    if last is None:
        raise BadRequest("Con esos filtros no hay empresas suficientes para formar grupos en ningún mes")

    def book(w: np.ndarray) -> list[dict]:
        top_i = np.argsort(-w[last])[:30]
        return [{"id": str(d["ids"][i]), "name": str(d["names"][i]), "sector": int(d["sector"][i]), "w": round(float(w[last, i]), 5),
                 "eps": lst(d["eps"][:, t0 + last, i], 4), "cap": lst([cap[last, i]], 1)[0]} for i in top_i if w[last, i] > 0]  # fmt: skip

    def sectors(w: np.ndarray) -> list[float]:
        k = len(d["sectorNames"])
        x = np.stack([w[:, d["sector"] == j].sum(axis=1) for j in range(k)])
        live = w.sum(axis=1) > 0
        return lst(x[:, live].mean(axis=1), 4)

    # why the model sees each side as it does: SHAP by category, against the month's universe
    cat = d["cat"][:, s]  # targets x months x firms x categories, log points
    sw = np.array([float((q.get("signal") or {}).get(t, 0)) for t in TARGETS])
    c = np.nan_to_num(np.tensordot(sw / sw.sum(), cat, axes=(0, 0)))
    u = _weights(ok, cap, score, "equal")
    live = enough[:, None]
    why = [lst(np.einsum("tf,tfc->c", (w - u) * live, c) / enough.sum(), 4) for w in (wl, ws)]
    years = np.asarray(months[s]) // 100
    return {
        "months": [int(m) for m in d["held"][s]], "formed": [int(m) for m in months[s]],
        "net": lst(net), "gross": lst(gross), "long": lst(rl), "short": lst(rs), "market": lst(market), "universe": lst(base),
        "n": [int(v) for v in n], "stats": stats(net, rf, fac, side == "long"),
        "statsGross": stats(gross, rf, fac, side == "long"), "statsMarket": stats(market, rf, fac, True),
        "statsUniverse": stats(base, rf, fac, True), "quantiles": quant,
        "turnover": float(np.nanmean(turn[1:]) * 12), "held": [float(cheap.sum(1)[enough].mean()), float(dear.sum(1)[enough].mean())],
        "byYear": [{"year": int(y), "net": float(np.prod(1 + np.nan_to_num(net[years == y])) - 1)} for y in np.unique(years)],
        "book": {"month": int(months[t0 + last]), "long": book(wl), "short": book(ws)},
        "sectors": {"long": sectors(wl), "short": sectors(ws), "universe": sectors(u)}, "why": {"long": why[0], "short": why[1]},
        "monthsWithoutPortfolio": int((~enough).sum()),
    }  # fmt: skip


def screen(d: dict, q: dict) -> dict:
    """Firms of one month that pass the filters, sorted and paged."""
    t = int(np.searchsorted(d["months"], int(q.get("month") or d["months"][-1])))
    t = min(t, len(d["months"]) - 1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        ok = universe(d, q, t, t)[0]
        score = signal(d, {**q, "signal": q.get("signal") or {k: 1 for k in TARGETS}}, ok[None], t, t)[0]
    idx = np.flatnonzero(ok)
    cols = {"score": score, "cap": d["M"][t], **{f"eps{j}": d["eps"][j, t] for j in range(3)},
            **{k: v[t] for k, v in d["filters"].items()}}  # fmt: skip
    if text := str(q.get("text") or "").strip().lower():
        idx = idx[[text in f"{d['names'][i]} {d['tickers'][i]}".lower() for i in idx]]
    key = cols.get(q.get("sort", "score"))
    if key is None:
        raise BadRequest("Orden desconocido")
    v = key[idx]
    order = np.lexsort((np.where(np.isnan(v), 0, v if q.get("asc") else -v), np.isnan(v)))
    page, size = max(0, int(q.get("page", 0))), 25
    pick = idx[order][page * size : (page + 1) * size]
    rows = [{"id": str(d["ids"][i]), "name": str(d["names"][i]), "ticker": str(d["tickers"][i]), "sector": int(d["sector"][i]),
             "score": lst([score[i]], 3)[0], "cap": lst([d["M"][t, i]], 1)[0], "eps": lst(d["eps"][:, t, i], 4),
             "actual": lst(np.exp(d["y"][:, t, i]), 3), "model": lst(np.exp(d["yhat"][:, t, i]), 3),
             **{k: lst([x[t, i]], 4)[0] for k, x in d["filters"].items()}} for i in pick]  # fmt: skip
    e = d["eps"][:, t][:, idx]
    hist = [np.histogram(np.clip(x[~np.isnan(x)], -1, 2), bins=30, range=(-1, 2))[0].tolist() for x in e]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        by = [{"sector": int(k), "n": int((d["sector"][idx] == k).sum()),
               "eps": lst(np.nanmedian(e[:, d["sector"][idx] == k], axis=1), 4)} for k in np.unique(d["sector"][idx])]  # fmt: skip
    return {
        "month": int(d["months"][t]),
        "total": int(len(idx)),
        "page": page,
        "rows": rows,
        "hist": hist,
        "bySector": by,
    }
