"""Returns of the holding months, and the treatments of missing returns.

Input: the standardised market table (``RawTables.market``: id, date, ret, mv in the schema's units)
and, optionally, a supplement of returns downloaded later (id, date, ret in decimals). A supplement
only fills months where the market table has no return; it never overwrites one. With a supplement
the treatments below run unchanged on the completed series, so a re-download replaces the
market-value fill wherever it has a return and nothing else changes.

A firm's return history runs from its first to its last month with a return (market table plus
supplement, over every month the table has, not only the period). Treatments of a missing return of
holding month m (missing = no return, or a return above the panel's +300% guard):

    gapfill   main. Inside the history (first <= m <= last): filled with the change in equity value,
              mv(m) / mv(m-1) - 1 (no dividends; share issues count as return; +300% guard applies).
              Before the first return or after the last: left missing, so the firm drops out of
              the portfolio that month. The months before the first return are most of the missing
              ones (82% in 1990-2019) and probably precede the listing on a US exchange.
    exclude   robustness: every missing return left missing (portfolios_20261212).
    mvfill    robustness: every missing return filled with the change in equity value.

The criterion follows the reason a return is missing (before the listing vs a gap in a listed
firm's series), fixed before looking at any portfolio result under it.

Point in time: the classification uses the firm's whole return history (whether a later return
exists), which is data cleaning of the holding-month return, not information used to form the
portfolio; the signal, weights and breakpoints of month t use only month-t data (``engine``).
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

TREATMENTS = {
    "gapfill": "missing returns inside the firm's return history filled with mv(t+1)/mv(t) - 1; "
    "months before the first or after the last return excluded",
    "exclude": "every missing return excluded (portfolios_20261212)",
    "mvfill": "every missing return filled with mv(t+1)/mv(t) - 1",
}


@dataclass
class HoldingReturns:
    matrices: dict[str, np.ndarray]  # treatment -> (holding months x firms)
    original: np.ndarray  # market-table return with the guard, before any supplement
    info: dict = field(default_factory=dict)


def check_supplement(sup: pd.DataFrame) -> pd.DataFrame:
    """id, date (month end), ret (decimal): one row per firm-month, plausible units."""
    missing = {"id", "date", "ret"} - set(sup.columns)
    if missing:
        raise ValueError(f"returns supplement: missing columns {sorted(missing)}")
    sup = sup[["id", "date", "ret"]].copy()
    sup["date"] = pd.to_datetime(sup["date"]) + pd.offsets.MonthEnd(0)
    sup = sup.dropna(subset=["ret"])
    if sup.duplicated(["id", "date"]).any():
        raise ValueError("returns supplement: more than one return for a firm-month")
    if len(sup) and float(sup["ret"].abs().median()) > 1.0:
        raise ValueError("returns supplement: returns look like percent, expected decimals")
    return sup


def holding_returns(
    market: pd.DataFrame,
    ids: np.ndarray,
    formation: pd.DatetimeIndex,
    max_ret: float,
    supplement: pd.DataFrame | None = None,
) -> HoldingReturns:
    """Return matrices for every treatment; row j is the holding month formation[j] + 1 month."""
    holding = formation + pd.offsets.MonthEnd(1)
    mk = market[market["id"].isin(set(ids))]
    ret_all = mk.pivot(index="date", columns="id", values="ret").reindex(columns=ids)
    mv = mk.pivot(index="date", columns="id", values="mv").reindex(columns=ids)
    original = ret_all.reindex(holding).to_numpy(dtype=float)
    original = np.where(original <= max_ret, original, np.nan)

    info: dict = {"supplement_rows": 0, "supplement_used": 0}
    if supplement is not None:
        sup = check_supplement(supplement)
        sup = sup[sup["id"].isin(set(ids))]
        extra = sup.pivot(index="date", columns="id", values="ret").reindex(columns=ids)
        idx = ret_all.index.union(extra.index)
        ret_all = ret_all.reindex(idx)
        extra = extra.reindex(idx)
        used = ret_all.isna() & extra.notna()
        info["supplement_rows"] = int(len(sup))
        info["supplement_used"] = int(used.to_numpy().sum())
        ret_all = ret_all.where(~used, extra)

    # history of each firm: first and last month with a return
    has = ret_all.notna().to_numpy()
    dates = ret_all.index.to_numpy()
    first = np.array([dates[h.argmax()] if h.any() else np.datetime64("NaT") for h in has.T])
    last = np.array(
        [dates[len(h) - 1 - h[::-1].argmax()] if h.any() else np.datetime64("NaT") for h in has.T]
    )
    hm = holding.to_numpy()[:, None]
    inside = (hm >= first[None, :]) & (hm <= last[None, :])

    raw = ret_all.reindex(holding).to_numpy(dtype=float)
    guarded = np.where(raw <= max_ret, raw, np.nan)
    mv_now = mv.reindex(holding).to_numpy(dtype=float)
    mv_before = mv.reindex(formation).to_numpy(dtype=float)
    with np.errstate(divide="ignore", invalid="ignore"):
        proxy = mv_now / mv_before - 1.0
    proxy = np.where((mv_before > 0) & (proxy <= max_ret), proxy, np.nan)
    filled = np.where(np.isnan(guarded), proxy, guarded)
    matrices = {
        "exclude": guarded,
        "mvfill": filled,
        "gapfill": np.where(inside, filled, guarded),
    }
    return HoldingReturns(matrices, original, info)


def fill_counts(hr: HoldingReturns, rows: np.ndarray, cols: np.ndarray) -> dict[str, int]:
    """Formation firm-months whose return of t+1 is present under each treatment."""
    out = {"original": int((~np.isnan(hr.original[rows, cols])).sum())}
    for name, m in hr.matrices.items():
        out[name] = int((~np.isnan(m[rows, cols])).sum())
    return out
