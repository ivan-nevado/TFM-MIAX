"""Portfolio engine: signal of month t -> long and short weights -> returns of the holding months.

Timing. A formation at the end of month t uses only month-t information: the signal, the equity
value M (value weights, size groups, the equal-weight size floor, computed among NYSE firms with
a signal in month t), the NYSE flag, sector and the
quality flags. It is held from month t+1. A position formed at t and held h months earns the
returns of t+1..t+h; weights drift with those returns (buy and hold). With ``every`` = 1 and
``hold`` > 1 the strategy averages the overlapping formations (Jegadeesh and Titman 1993).

Missing returns. A firm whose return of the holding month is missing leaves the position from that
month on and the leg is renormalised over the remaining firms (with ``hold`` = 1 this is the paper's
rule: only firms with a return of t+1 count). Which returns are missing depends on the treatment
(``Universe.returns``).

Turnover of a leg in month m: sum over firms of |weight at the start of m - weight at the end of
m-1 after drift|; the first month counts the initial build (turnover 1). Costs: ``cost_bp`` per
unit of turnover, summed over the legs held.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from relval.evaluation import portfolios
from relval.portfolios.spec import Construction

LEGS = ("long", "short")


@dataclass
class Universe:
    """Formation data of one period, shared by every spec.

    ``frame`` is sorted by date and firm; ``bounds[j]`` are its rows of formation month ``j``.
    ``returns[treatment]`` has one row per holding month (``holding[j]`` = formation ``j`` + 1
    month) and one column per firm (``ids``); ``col`` maps each frame row to its column."""

    frame: pd.DataFrame
    bounds: list[tuple[int, int]]
    formation: pd.DatetimeIndex
    holding: pd.DatetimeIndex
    ids: np.ndarray
    col: np.ndarray
    returns: dict[str, np.ndarray]
    sector_codes: dict[str, dict[str, int]] = field(default_factory=dict)

    def __post_init__(self):
        f = self.frame
        self.M = f["M"].to_numpy(dtype=float)
        self.nyse = f["nyse"].to_numpy(dtype=bool)
        self.roe = f["roe"].to_numpy(dtype=float) if "roe" in f else np.full(len(f), np.nan)
        self.debt = f["debt"].to_numpy(dtype=float) if "debt" in f else np.full(len(f), np.nan)
        self.sectors = {}
        for scheme in ("sector", "ff12"):
            if scheme in f:
                labels = f[scheme].map(sector_label)
                cats = sorted(labels.dropna().unique())
                self.sector_codes[scheme] = {c: i for i, c in enumerate(cats)}
                self.sectors[scheme] = labels.map(self.sector_codes[scheme]).fillna(-1).to_numpy(dtype=int)


def sector_label(v) -> str | None:
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    if isinstance(v, (float, np.floating)) and float(v).is_integer():
        return str(int(v))
    return str(v)


def _leg_weights(sel: np.ndarray, size: np.ndarray, weighting: str) -> np.ndarray:
    w = np.where(sel, size if weighting == "vw" else 1.0, 0.0)
    s = w.sum()
    return w / s if s > 0 else w


def _quantile_legs(
    c: Construction, eps: np.ndarray, nyse: np.ndarray, sub: np.ndarray, keep: np.ndarray
) -> tuple[np.ndarray, np.ndarray] | None:
    """Top and bottom quantile among rows ``sub`` (breakpoints from ``sub``, NYSE only if asked)."""
    probs = np.arange(1, c.n) / c.n
    mask = sub & nyse if c.breakpoints == "nyse" else sub.copy()
    breaks = portfolios.nyse_breakpoints(eps, mask, probs)
    if breaks is None:
        return None
    q = portfolios.assign_quantiles(eps, breaks)
    ok = keep & sub
    return ok & (q == c.n), ok & (q == 1)


def form(
    c: Construction, u: Universe, j: int, sig: np.ndarray
) -> dict[str, tuple[np.ndarray, np.ndarray]] | None:
    """Long and short weights at the end of formation month ``j``: {leg: (columns, weights)}."""
    a, b = u.bounds[j]
    eps, size, nyse = sig[a:b], u.M[a:b], u.nyse[a:b]
    keep = ~np.isnan(eps) & (size > 0)
    if c.weighting == "ew" and c.ew_floor:
        # NYSE size percentile among the firms with a signal in month t (as the eps breakpoints)
        floor = portfolios.nyse_breakpoints(size, nyse & ~np.isnan(eps), np.array([c.ew_floor]))
        if floor is not None:
            keep &= size >= floor[0]
    sub = np.ones(b - a, dtype=bool)
    if c.sector_scheme:
        code = u.sector_codes[c.sector_scheme].get(str(c.sector))
        sub &= u.sectors[c.sector_scheme][a:b] == (-2 if code is None else code)
        if (keep & sub).sum() < 2 * c.n:
            return None
    if c.size_group is not None:
        sb = portfolios.nyse_breakpoints(size, nyse & (size > 0), np.arange(1, c.size_groups) / c.size_groups)
        if sb is None:
            return None
        sub &= (portfolios.assign_quantiles(size, sb) == c.size_group) & (size > 0)

    long = short = None
    if c.sort == "votes":
        long, short = keep & sub & (eps == 1.0), keep & sub & (eps == -1.0)
    elif c.sort == "top_k":
        idx = np.flatnonzero(keep & sub)
        if len(idx) < 2 * c.k:
            return None
        order = idx[np.argsort(eps[idx], kind="stable")]
        long, short = np.zeros(b - a, dtype=bool), np.zeros(b - a, dtype=bool)
        long[order[-c.k :]] = True
        short[order[: c.k]] = True
    elif c.neutral:
        codes = u.sectors[c.neutral][a:b]
        wl, ws, total = np.zeros(b - a), np.zeros(b - a), 0.0
        quality = _quality(c, u, a, b)
        for g in np.unique(codes[codes >= 0]):
            in_g = sub & (codes == g)
            if (keep & in_g).sum() < 2 * c.n:
                continue
            legs = _quantile_legs(c, eps, nyse, in_g, keep)
            if legs is None:
                continue
            lg, sg = legs[0] & quality, legs[1]
            if not lg.any() or not sg.any():
                continue
            weight = size[keep & in_g].sum() if c.weighting == "vw" else float((keep & in_g).sum())
            wl += weight * _leg_weights(lg, size, c.weighting)
            ws += weight * _leg_weights(sg, size, c.weighting)
            total += weight
        if total <= 0:
            return None
        return _pack(u, a, wl / total, ws / total)
    else:
        legs = _quantile_legs(c, eps, nyse, sub, keep)
        if legs is None:
            return None
        long, short = legs
    long = long & _quality(c, u, a, b)
    if c.legs == "long_short" and (not long.any() or not short.any()):
        return None
    return _pack(u, a, _leg_weights(long, size, c.weighting), _leg_weights(short, size, c.weighting))


def _quality(c: Construction, u: Universe, a: int, b: int) -> np.ndarray:
    """Quality screen of the long leg: ROE > 0 and debt below the month's median (both at t)."""
    if c.long_filter != "quality":
        return np.ones(b - a, dtype=bool)
    debt, roe = u.debt[a:b], u.roe[a:b]
    med = np.nanmedian(debt) if np.isfinite(debt).any() else np.nan
    return (roe > 0) & (debt < med)


def _pack(u: Universe, a: int, wl: np.ndarray, ws: np.ndarray) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    out = {}
    for leg, w in (("long", wl), ("short", ws)):
        nz = np.flatnonzero(w > 0)
        out[leg] = (u.col[a + nz], w[nz])
    return out


def held_legs(c: Construction) -> tuple[str, ...]:
    return LEGS if c.legs == "long_short" else (c.legs,)


def run(
    c: Construction, sig: np.ndarray, u: Universe, treatment: str, holdings: bool = False
) -> tuple[pd.DataFrame, pd.DataFrame | None]:
    """Monthly returns of the portfolio (indexed by holding month, months without a return dropped)
    and, if asked, the weights held in each month (holding month, firm, leg, weight)."""
    R = u.returns[treatment]
    T, N = R.shape
    legs = held_legs(c)
    formed = {}
    for j in range(0, T, c.every):
        f = form(c, u, j, sig)
        if f is not None:
            formed[j] = {leg: [f[leg][0], f[leg][1].copy()] for leg in legs}
    live: list[tuple[int, dict]] = []
    prev = {leg: None for leg in legs}
    rows, hold_rows = [], []
    for h in range(T):
        if h in formed:
            live.append((min(h + c.hold - 1, T - 1), formed.pop(h)))
        live = [x for x in live if x[0] >= h]
        r = R[h]
        r0 = np.where(np.isnan(r), 0.0, r)
        rec = {"date": u.holding[h]}
        for leg in legs:
            W = np.zeros(N)
            n_live = 0
            for _end, coh in live:
                cols, w = coh[leg]
                rr = r[cols]
                ww = np.where(np.isnan(rr), 0.0, w)
                s = ww.sum()
                if s <= 0:
                    coh[leg][1] = ww
                    continue
                ww = ww / s
                W[cols] += ww
                n_live += 1
                coh[leg][1] = ww * (1.0 + np.where(np.isnan(rr), 0.0, rr))
            if n_live == 0:
                rec[leg], rec[f"turn_{leg}"], rec[f"n_{leg}"] = np.nan, np.nan, 0
                prev[leg] = None
                continue
            W /= n_live
            rec[leg] = float(W @ r0)
            rec[f"turn_{leg}"] = float(np.abs(W - (prev[leg] if prev[leg] is not None else 0.0)).sum())
            rec[f"n_{leg}"] = int((W > 0).sum())
            drift = W * (1.0 + r0)
            prev[leg] = drift / drift.sum() if drift.sum() > 0 else None
            if holdings:
                nz = np.flatnonzero(W > 0)
                hold_rows.append(
                    pd.DataFrame(
                        {"holding_month": u.holding[h], "id": u.ids[nz], "leg": leg, "weight": W[nz]}
                    )
                )
        if c.legs == "long_short":
            gross = rec["long"] - rec["short"]
        else:
            gross = rec[c.legs]
        turn = sum(rec[f"turn_{leg}"] for leg in legs)
        rec["gross"] = gross
        rec["turnover"] = turn
        rec["ret"] = gross - c.cost_bp / 1e4 * turn
        rows.append(rec)
    out = pd.DataFrame(rows).set_index("date")
    out = out[out["ret"].notna()]
    hold_df = pd.concat(hold_rows, ignore_index=True) if hold_rows else None
    return out, hold_df
