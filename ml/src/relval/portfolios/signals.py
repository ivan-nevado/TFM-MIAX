"""Signals of month t from stored test predictions.

Every signal is a column aligned with the formation frame (one row per firm-month of the sample in
the period). Only information of month t enters: eps of month t (each firm-month has exactly one
stored prediction, from the model whose test block holds it) and cross-sectional ranks within month t.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from relval.evaluation import portfolios
from relval.portfolios.spec import Signal


def pct_rank(frame: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    """Cross-sectional percentile rank (0, 1] of each column within each formation month."""
    return frame.groupby("date", sort=False)[cols].rank(pct=True)


def mean_rank(frame: pd.DataFrame, cols: list[str], min_count: int) -> np.ndarray:
    """Mean percentile rank over ``cols``; NaN where fewer than ``min_count`` are available."""
    ranks = pct_rank(frame, cols)
    out = ranks.mean(axis=1)
    return out.where(ranks.notna().sum(axis=1) >= min_count).to_numpy(dtype=float)


def votes(
    frame: pd.DataFrame, cols: list[str], bounds: list[tuple[int, int]], n: int, min_votes: int
) -> np.ndarray:
    """+1 where the firm is in the top NYSE quantile of eps for at least ``min_votes`` of the
    columns, -1 where it is in the bottom one, 0 otherwise (NaN when no column has a value)."""
    out = np.full(len(frame), np.nan)
    probs = np.arange(1, n) / n
    nyse = frame["nyse"].to_numpy(dtype=bool)
    values = frame[cols].to_numpy(dtype=float)
    for a, b in bounds:
        top = np.zeros(b - a, dtype=int)
        bottom = np.zeros(b - a, dtype=int)
        seen = np.zeros(b - a, dtype=bool)
        for j in range(values.shape[1]):
            eps = values[a:b, j]
            breaks = portfolios.nyse_breakpoints(eps, nyse[a:b], probs)
            if breaks is None:
                continue
            ok = ~np.isnan(eps)
            q = portfolios.assign_quantiles(eps, breaks)
            top += ok & (q == n)
            bottom += ok & (q == 1)
            seen |= ok
        v = np.where(top >= min_votes, 1.0, np.where(bottom >= min_votes, -1.0, 0.0))
        out[a:b] = np.where(seen, v, np.nan)
    return out


def column(run: str, target: str, seed: int) -> str:
    return f"{run}|{target}|{seed}"


def signal_values(
    sig: Signal, seed: int, frame: pd.DataFrame, bounds: list[tuple[int, int]], targets: tuple[str, ...]
) -> np.ndarray:
    """The sort variable of ``sig`` for one seed, aligned with ``frame``."""
    if sig.kind == "model":
        return frame[column(sig.run, sig.target, seed)].to_numpy(dtype=float)
    if sig.kind == "combined":
        return mean_rank(frame, [column(sig.run, t, seed) for t in targets], min_count=2)
    cols = [column(r, sig.target, seed) for r in sig.runs]
    if sig.kind == "consensus_rank":
        return mean_rank(frame, cols, min_count=max(1, len(cols) - 1))
    if sig.kind == "consensus_votes":
        return votes(frame, cols, bounds, 5, sig.min_votes)
    raise ValueError(f"unknown signal {sig.kind}")
