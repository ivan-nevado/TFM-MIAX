"""How multiples behave over time, for the whole market or by group, and why.

The explanation by group follows ``relval.explain.groups``: means are taken in logs, where
``mean(yhat) = mean(base) + sum of the mean contributions`` holds exactly; the browser splits it in
units of the multiple."""

from __future__ import annotations

import warnings

import numpy as np

from tool.backtest import BadRequest, lst, ranks

HORIZONS = (1, 3, 6, 12, 24, 36)
MIN_FIRMS = 10  # fewer firms in a month are not a group
QUINTILES = {
    "tamaño": ("M", ["Muy pequeñas", "Pequeñas", "Medianas", "Grandes", "Muy grandes"]),
    "rentabilidad": ("roe_wr", ["ROE muy bajo", "ROE bajo", "ROE medio", "ROE alto", "ROE muy alto"]),
    "crecimiento": ("salesgrowth_an", ["Ventas cayendo o planas", "Crecimiento bajo", "Crecimiento medio", "Crecimiento alto", "Crecimiento muy alto"]),
    "deuda": ("debt_at_wr", ["Casi sin deuda", "Deuda baja", "Deuda media", "Deuda alta", "Deuda muy alta"]),
}  # fmt: skip


def groups(d: dict, by: str) -> tuple[np.ndarray, list[str]]:
    """Group of every firm-month (-1 = none) and the groups' names."""
    shape = d["M"].shape
    if by == "todo":
        return np.zeros(shape, int), ["Todo el mercado"]
    if by == "sector":
        return np.broadcast_to(d["sector"].astype(int), shape), list(d["sectorNames"])
    if by == "industria":
        return np.broadcast_to(d["industry"].astype(int) - 1, shape), [str(i) for i in range(1, 50)]
    if by in QUINTILES:
        name, labels = QUINTILES[by]
        r = ranks(d["M"] if name == "M" else d["filters"][name])
        with np.errstate(invalid="ignore"):
            return np.where(np.isnan(r), -1, np.minimum(np.nan_to_num(r) * 5, 4)).astype(int), labels
    raise BadRequest("Agrupación desconocida")


def moves(change: list[np.ndarray], on: np.ndarray) -> dict:
    """How far, and how often, the multiple of a same firm moves after h months."""
    out = {"h": list(HORIZONS), "typical": [], "over10": [], "over25": []}
    for c in change:
        a = c[on[: len(c)]]
        a = a[~np.isnan(a)]
        enough = len(a) >= 100
        out["typical"].append(float(np.expm1(np.median(a))) if enough else None)
        out["over10"].append(float((a >= np.log(1.1)).mean()) if enough else None)
        out["over25"].append(float((a >= np.log(1.25)).mean()) if enough else None)
    return out


def wait(level: np.ndarray, size: float) -> float | None:
    """Median number of months until the group's median multiple is ``size`` away from where it was."""
    v = np.log(level)
    t = []
    for i in range(len(v) - 1):
        if np.isnan(v[i]):
            continue
        hit = np.flatnonzero(np.abs(v[i + 1 :] - v[i]) >= np.log(1 + size))
        t.append(hit[0] + 1 if len(hit) else np.inf)
    m = np.median(t) if len(t) >= 12 else np.inf
    return float(m) if np.isfinite(m) else None


def run(d: dict, q: dict) -> dict:
    j = int(q.get("target", 0))
    if not 0 <= j <= 2:
        raise BadRequest("Múltiplo desconocido")
    g, names = groups(d, str(q.get("by", "todo")))
    y, yhat, cat = d["y"][j].astype(float), d["yhat"][j].astype(float), d["cat"][j]
    g = np.where(np.isnan(yhat), -1, g)
    change = [np.abs(y[h:] - y[:-h]) for h in HORIZONS]
    years = np.asarray(d["months"]) // 100
    ys = np.unique(years)
    out = []
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for k, name in enumerate(names):
            who = np.flatnonzero((g == k).any(axis=0))  # only the firms that were ever in the group
            on, gy, gm = g[:, who] == k, y[:, who], yhat[:, who]
            n = on.sum(axis=1)
            live = n >= MIN_FIRMS
            if live.sum() < 12:
                continue
            med = np.where(live, np.exp(np.nanmedian(np.where(on, gy, np.nan), axis=1)), np.nan)
            mod = np.where(live, np.exp(np.nanmedian(np.where(on, gm, np.nan), axis=1)), np.nan)
            q1, q3 = np.where(
                live, np.exp(np.nanpercentile(np.where(on, gy, np.nan), [25, 75], axis=1)), np.nan
            )
            yearly = []
            for v in ys:  # sums, so that the browser can join any years
                rows = np.flatnonzero(years == v)
                t, f = np.nonzero(on[rows])
                if len(t) < MIN_FIRMS:
                    yearly.append(None)
                    continue
                c = cat[rows[t], who[f]].astype(float).sum(axis=0)
                yearly.append(
                    [
                        len(t),
                        round(float(gm[rows[t], f].sum()), 3),
                        round(float(gy[rows[t], f].sum()), 3),
                        *np.round(c, 3).tolist(),
                    ]
                )
            step = np.abs(np.diff(np.log(med)))
            out.append({
                "key": k, "name": name, "n": round(float(n[live].mean())), "market": lst(med, 3), "model": lst(mod, 3), "p25": lst(q1, 3), "p75": lst(q3, 3),
                "yearly": yearly, "moves": moves([c[:, who] for c in change], on), "wait10": wait(med, 0.10), "wait25": wait(med, 0.25),
                "monthly": lst([np.expm1(np.nanmedian(step))], 5)[0],
                "yearlyVol": lst([np.nanstd(np.diff(np.log(med))) * 12**0.5], 4)[0],
            })  # fmt: skip
    return {
        "months": [int(m) for m in d["months"]],
        "years": [int(v) for v in ys],
        "groups": out,
        "gap": gap(d, j),
    }


def gap(d: dict, j: int, horizons: int = 36) -> dict:
    """What is left, h months later, of the difference between price and model for the 20% of firms
    the model sees cheapest and dearest today (firms still in the sample; median, in logs)."""
    e = (d["yhat"][j] - d["y"][j]).astype(float)  # > 0: cheap
    r = ranks(e)
    out = {"h": list(range(0, horizons + 1, 3)), "cheap": [], "dear": []}
    for h in out["h"]:
        now, later = r[: len(e) - h], e[h:]
        for side, pick in (("cheap", now >= 0.8), ("dear", now <= 0.2)):
            v = later[pick]
            v = v[~np.isnan(v)]
            out[side].append(float(np.expm1(np.median(v))) if len(v) >= 100 else None)
    return out
