"""Long-short portfolios exactly as in the paper (section 4.3, Table 3 and Table IA.7), built from
stored test predictions only.

Specification (paper, section 4.3 and footnote 12; Hou, Xue and Zhang 2018):

- Signal: the valuation error eps = Mhat / M - 1 of month t, from the model whose test block holds
  the firm in month t (each firm-month has exactly one stored prediction). Everything in eps is
  known at the end of month t: M is the month-t equity value, accounting data enter with the
  panel's availability lag and the model of month t is trained on other firms of month t.
- At the end of month t stocks are sorted into quintiles of eps with NYSE breakpoints. Quintile 1
  holds the most expensive stocks (most negative eps), quintile 5 the cheapest.
- Long quintile 5, short quintile 1, held during month t+1 (return ``ret_next``).
- Value weights use the month-t equity value M. Equal-weighted portfolios drop firms below the NYSE
  20th percentile of M in month t.
- Formation months January 1990 to November 2019, holding months February 1990 to December 2019
  (359 returns; the paper's 479 run from February 1980). Nothing after December 2019 is used.
- t-statistics: Newey-West, three lags. Factor model: Fama and French (2018) six factors (the five
  2x3 factors and UMD). The paper's 13-factor model (FF6 plus seven anomaly clusters of Geertsema
  and Lu 2020) cannot be run: the cluster series are not published.

Nothing here writes predictions; the caller passes copies of the stored frames.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
import pandas as pd

from relval.evaluation import portfolios

FIRST_FORMATION = pd.Timestamp("1990-01-31")
LAST_FORMATION = pd.Timestamp("2019-11-30")
LAST_HOLDING = pd.Timestamp("2019-12-31")
SHUMWAY_RETURN = -0.30
DECADES = {"1990-1999": (1990, 1999), "2000-2009": (2000, 2009), "2010-2019": (2010, 2019)}


# ---- inputs ------------------------------------------------------------------------------------
def files_digest(files: list[Path]) -> str:
    """SHA-256 over the bytes of every file (sorted by path): proves the inputs were not changed."""
    h = hashlib.sha256()
    for f in sorted(files):
        h.update(str(f.as_posix()).encode())
        h.update(f.read_bytes())
    return h.hexdigest()


def check_predictions(preds: pd.DataFrame) -> pd.DataFrame:
    """Stored test predictions of one model and seed: one row per firm-month, a test block, no
    month after December 2019. Returns id, date, eps, M for the formation months."""
    if preds.empty:
        raise ValueError("no predictions")
    if preds.duplicated(["id", "date"]).any():
        raise ValueError("more than one prediction for a firm-month: not test-block predictions")
    if preds["block"].isna().any():
        raise ValueError("prediction without its test block")
    if preds["date"].max() > LAST_HOLDING:
        raise ValueError("prediction after December 2019")
    keep = (preds["date"] >= FIRST_FORMATION) & (preds["date"] <= LAST_FORMATION)
    return preds.loc[keep, ["id", "date", "eps", "M"]].reset_index(drop=True)


def formation_data(preds: pd.DataFrame, info: pd.DataFrame, ret_col: str = "ret_next") -> pd.DataFrame:
    """Merge the signal of month t with the NYSE flag and the return of month t+1."""
    p = check_predictions(preds)
    out = p.merge(info[["id", "date", "nyse", ret_col]], on=["id", "date"], how="left")
    out = out.rename(columns={ret_col: "ret_next"})
    out["nyse"] = out["nyse"].fillna(False).astype(bool)
    return out


def delisting_events(
    market: pd.DataFrame, delisted_ids, start=FIRST_FORMATION, end=LAST_FORMATION
) -> pd.DataFrame:
    """Formation months whose holding month is the delisting month of a delisted firm.

    The delisting month is the month after the last valid return (CRSP convention for delisting
    returns). Only firms whose last valid return falls in [start, end] count, so the delisting
    month is inside the sample (at most December 2019)."""
    m = market[market["id"].isin(set(delisted_ids)) & market["ret"].notna()]
    last = m.groupby("id")["date"].max()
    last = last[(last >= start) & (last <= end)]
    return pd.DataFrame({"id": last.index, "date": last.to_numpy()})


def fill_delisting(data: pd.DataFrame, events: pd.DataFrame, value: float) -> tuple[pd.DataFrame, int]:
    """Set the missing return of month t+1 to ``value`` at the delisting events (and only where it
    is missing). Returns the new frame and the number of firm-months changed."""
    out = data.copy()
    hit = out.set_index(["id", "date"]).index.isin(events.set_index(["id", "date"]).index)
    change = hit & out["ret_next"].isna().to_numpy()
    out.loc[change, "ret_next"] = value
    return out, int(change.sum())


# ---- portfolios --------------------------------------------------------------------------------
def sort_returns(
    data: pd.DataFrame, n: int = 5, weighting: str = "vw", breakpoints: str = "nyse", ew_floor: float = 0.20
) -> pd.DataFrame:
    """Monthly returns of the n portfolios and of Q_n - Q_1, indexed by the holding month.

    ``breakpoints``: "nyse" (paper) or "all" (every firm; robustness). The equal-weighted size floor
    always uses NYSE firms, as in the paper."""
    probs = np.arange(1, n) / n
    rows = []
    for date, g in data.groupby("date", sort=True):
        eps = g["eps"].to_numpy(dtype=float)
        nyse = g["nyse"].to_numpy(dtype=bool)
        size = g["M"].to_numpy(dtype=float)
        ret = g["ret_next"].to_numpy(dtype=float)
        mask = nyse if breakpoints == "nyse" else np.ones(len(g), dtype=bool)
        breaks = portfolios.nyse_breakpoints(eps, mask, probs)
        if breaks is None:
            continue
        q = portfolios.assign_quantiles(eps, breaks)
        keep = ~np.isnan(ret) & ~np.isnan(eps) & (size > 0)
        if weighting == "ew" and ew_floor:
            floor = portfolios.nyse_breakpoints(size, nyse, np.array([ew_floor]))
            if floor is not None:
                keep &= size >= floor[0]
        row = {"date": date + pd.offsets.MonthEnd(1)}
        for k in range(1, n + 1):
            sel = keep & (q == k)
            if not sel.any():
                row[f"q{k}"] = np.nan
            elif weighting == "vw":
                row[f"q{k}"] = float(np.average(ret[sel], weights=size[sel]))
            else:
                row[f"q{k}"] = float(ret[sel].mean())
            row[f"n{k}"] = int(sel.sum())
        row["ls"] = row[f"q{n}"] - row["q1"]
        rows.append(row)
    out = pd.DataFrame(rows).set_index("date") if rows else pd.DataFrame()
    if len(out) and out.index.max() > LAST_HOLDING:
        raise ValueError("holding month after December 2019")
    return out


def subsets(index: pd.DatetimeIndex, search_months: list[str] | None = None) -> dict[str, np.ndarray]:
    """Masks over holding months: all, by decade and, if given, without the months whose formation
    month was used by the hyperparameter search."""
    out = {"all months": np.ones(len(index), dtype=bool)}
    if search_months:
        formation = set(pd.to_datetime(search_months) + pd.offsets.MonthEnd(0))
        out["excluding search months"] = ~np.asarray((index - pd.offsets.MonthEnd(1)).isin(formation))
    for name, (a, b) in DECADES.items():
        out[name] = (index.year >= a) & (index.year <= b)
    return out


def stats(ls: pd.Series, factors: pd.DataFrame, lags: int = 3) -> dict[str, float]:
    """Mean (NW t), Sharpe ratio and FF6 alpha of a monthly return series, percentage points."""
    out = portfolios.performance(ls, factors, lags)
    s = ls.dropna()
    out["share_positive"] = float((s > 0).mean()) if len(s) else np.nan
    return out
