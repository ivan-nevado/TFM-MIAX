"""Performance of one monthly portfolio series (percentage points per month unless stated).

Long-short portfolios: mean, Newey-West t (three lags), annualised Sharpe ratio and FF6 alpha of the
long-short return (``relval.evaluation.portfolios.performance``, as in the paper). Long-only
portfolios: the tested mean is the return minus the market (FF ``mktrf + rf``); Sharpe ratio and FF6
alpha use the return minus the risk-free rate. Every series also gets volatility, maximum drawdown
(of the compounded series), average turnover (without the first month) and average firms per leg.
"""

from __future__ import annotations

import re

import numpy as np
import pandas as pd

from relval.evaluation import portfolios

KEYS = (
    "n_months",
    "mean",
    "mean_t",
    "mean_p",
    "sharpe",
    "alpha",
    "alpha_t",
    "alpha_p",
    "adj_r2",
    "info_ratio",
)


def subsets(
    index: pd.DatetimeIndex, decades: bool = True, search_months: list[str] | None = None
) -> dict[str, np.ndarray]:
    """Masks over holding months: all; with ``decades`` one per calendar decade the holding months
    touch (1990-1999, 2000-2009, ...); with ``search_months`` the months whose formation month was
    not used by the E6a search."""
    out = {"all months": np.ones(len(index), dtype=bool)}
    if search_months:
        formation = set(pd.to_datetime(search_months) + pd.offsets.MonthEnd(0))
        out["excluding search months"] = ~np.asarray((index - pd.offsets.MonthEnd(1)).isin(formation))
    if decades and len(index):
        for a in range(index.year.min() // 10 * 10, index.year.max() + 1, 10):
            out[f"{a}-{a + 9}"] = (index.year >= a) & (index.year <= a + 9)
    return out


def is_decade(subset: str) -> bool:
    return bool(re.fullmatch(r"\d{4}-\d{4}", subset))


def max_drawdown(ret: pd.Series) -> float:
    wealth = (1.0 + ret.fillna(0.0)).cumprod()
    return float((wealth / wealth.cummax() - 1.0).min() * 100.0) if len(wealth) else np.nan


def series_metrics(df: pd.DataFrame, factors: pd.DataFrame, legs: str, lags: int = 3) -> dict[str, float]:
    """``df``: columns ret (net of costs), gross, turnover, n_long / n_short (when held)."""
    ret = df["ret"]
    fac = factors.set_index("date")
    if legs == "long_short":
        out = portfolios.performance(ret, factors, lags)
    else:
        rf = fac["rf"].reindex(ret.index)
        mkt = (fac["mktrf"] + fac["rf"]).reindex(ret.index)
        excess = portfolios.performance(ret - rf, factors, lags)
        vs_mkt = portfolios.performance(ret - mkt, factors, lags)
        out = {k: v for k, v in excess.items() if k not in ("mean", "mean_t", "mean_p")}
        out.update({"mean": vs_mkt.get("mean", np.nan), "mean_t": vs_mkt.get("mean_t", np.nan),
                    "mean_p": vs_mkt.get("mean_p", np.nan), "mean_raw": float(ret.mean() * 100.0)})  # fmt: skip
    out["vol"] = float(ret.std(ddof=1) * 100.0) if len(ret) > 1 else np.nan
    out["max_drawdown"] = max_drawdown(ret)
    out["gross_mean"] = float(df["gross"].mean() * 100.0) if "gross" in df else np.nan
    out["turnover"] = float(df["turnover"].iloc[1:].mean()) if len(df) > 1 else np.nan
    for leg in ("long", "short"):
        if f"n_{leg}" in df:
            out[f"n_{leg}"] = float(df[f"n_{leg}"].mean())
    out["share_positive"] = float((ret > 0).mean()) if len(ret) else np.nan
    return out
