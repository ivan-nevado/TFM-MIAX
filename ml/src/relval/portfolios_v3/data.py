"""Inputs of the v3 portfolios as (months x firms) matrices. Refuses anything after the design period.

Row ``t`` is formation month ``t``. Decision inputs of row ``t`` (signals, ``mv``, ``has_ret``,
``jump``) use data dated at or before month ``t``; ``ret_next`` and ``mkt_next`` are outcomes of
month ``t`` + 1 and only the accounting in ``engine`` reads them.
"""

from __future__ import annotations

import re
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from relval.targets.multiples import to_equity_value

OOS = re.compile(r"(?<![a-z])oos(?![a-z])", re.IGNORECASE)  # "oos" as a word: not "catboost"


class ReservedSampleError(RuntimeError):
    """An attempt to read the reserved 2020-2025 sample."""


def read_design(path: Path, columns: list[str], last: pd.Timestamp) -> pd.DataFrame:
    """Parquet rows dated at or before ``last``. Out-of-sample files are refused by name."""
    path = Path(path)
    if any(OOS.search(part) for part in path.parts):
        raise ReservedSampleError(f"{path} belongs to the reserved sample")
    df = pd.read_parquet(path, columns=columns, filters=[("date", "<=", last)])
    if len(df) and df["date"].max() > last:
        raise ReservedSampleError(f"{path}: rows after {last.date()}")
    return df


@dataclass
class Market:
    formation: pd.DatetimeIndex
    ids: np.ndarray
    nyse: np.ndarray  # (N,)
    mv: np.ndarray  # (T, N) market value at t, last known value carried forward
    has_ret: np.ndarray  # (T, N) total return of month t observed
    jump: np.ndarray  # (T, N) market value and return of month t disagree
    ret_next: np.ndarray  # (T, N) outcome of t+1, NaN = missing
    no_mv_next: np.ndarray  # (T, N) no market value in t+1 either
    rf_next: np.ndarray  # (T,)
    mkt_next: np.ndarray  # (T,)
    info: dict = field(default_factory=dict)


def clean_returns(ret: np.ndarray, mv: np.ndarray, mv_prev: np.ndarray, extreme: float) -> np.ndarray:
    """A return above ``extreme`` stays only if the market value moved by the same order."""
    out = np.where(ret >= -1.0, ret, np.nan)
    with np.errstate(divide="ignore", invalid="ignore"):
        ratio = (mv / mv_prev) / (1.0 + out)
    confirmed = (ratio >= 0.5) & (ratio <= 2.0)
    return np.where((out > extreme) & ~confirmed, np.nan, out)


def build_market(
    market: pd.DataFrame, ids: np.ndarray, nyse: np.ndarray, formation: pd.DatetimeIndex,
    factors: pd.DataFrame, jump_factor: float, extreme: float,
) -> Market:  # fmt: skip
    months = pd.date_range(
        formation[0] - pd.offsets.MonthEnd(1), formation[-1] + pd.offsets.MonthEnd(1), freq="ME"
    )
    mk = market[market["id"].isin(set(ids))]
    raw = (
        mk.pivot(index="date", columns="id", values="ret").reindex(index=months, columns=ids).to_numpy(float)
    )
    mv = mk.pivot(index="date", columns="id", values="mv").reindex(index=months, columns=ids).to_numpy(float)
    mv = np.where(mv > 0, mv, np.nan)
    ret = np.full_like(raw, np.nan)
    ret[1:] = clean_returns(raw[1:], mv[1:], mv[:-1], extreme)
    with np.errstate(divide="ignore", invalid="ignore"):
        gap = np.abs(np.log(mv[1:] / mv[:-1]) - np.log1p(ret[1:]))
    jump = gap > np.log(jump_factor)  # NaN (no earlier value) compares False
    carried = pd.DataFrame(mv).ffill().to_numpy()
    fac = factors.set_index("date").reindex(months[2:])
    if fac[["rf", "mktrf"]].isna().any().any():
        raise ValueError("factors do not cover the holding months")
    here, nxt = slice(1, -1), slice(2, None)
    return Market(
        formation, ids, nyse, carried[here], ~np.isnan(ret[here]) & ~np.isnan(mv[here]), jump[:-1], ret[nxt],
        np.isnan(mv[nxt]), fac["rf"].to_numpy(), (fac["rf"] + fac["mktrf"]).to_numpy(),
        {"returns_above_extreme": int(np.nansum(raw[1:] > extreme)),
         "of_them_not_confirmed": int((np.nan_to_num(raw[1:]) > extreme).sum() - (np.nan_to_num(ret[1:]) > extreme).sum())},
    )  # fmt: skip


def to_matrix(df: pd.DataFrame, value: str, formation: pd.DatetimeIndex, ids: np.ndarray) -> np.ndarray:
    out = np.full((len(formation), len(ids)), np.nan)
    r, c = formation.get_indexer(df["date"]), pd.Index(ids).get_indexer(df["id"])
    ok = (r >= 0) & (c >= 0)
    out[r[ok], c[ok]] = df[value].to_numpy(float)[ok]
    return out


def load_predictions(
    cfgs: dict, targets, seeds, formation, ids, last
) -> dict[tuple[str, str, int], np.ndarray]:
    """(model, target, seed) -> matrix of predicted log multiples of the test blocks."""

    def one(key):
        label, target, seed = key
        cfg, prefix = cfgs[label]
        files = sorted(cfg.predictions_dir(prefix + target, seed).rglob("*.parquet"))
        if not files:
            raise FileNotFoundError(f"no predictions: {key}")
        df = pd.concat([read_design(f, ["id", "date", "yhat"], last) for f in files], ignore_index=True)
        if df.duplicated(["id", "date"]).any():
            raise ValueError(f"{key}: more than one prediction for a firm-month")
        return key, to_matrix(df, "yhat", formation, ids)

    keys = [(m, t, int(s)) for m in cfgs for t in targets for s in seeds]
    with ThreadPoolExecutor(8) as pool:
        return dict(pool.map(one, keys))


@dataclass
class Signal:
    """Cheapness of month t. ``score`` ranks firms; ``cheap``/``dear``/``n`` count the multiples whose
    estimated value is above / below the market, among the ``n`` available."""

    score: np.ndarray
    cheap: np.ndarray
    dear: np.ndarray
    n: np.ndarray
    doubt: np.ndarray | None = None  # percentile of the disagreement between models

    def lagged(self) -> Signal:
        def lag(x):
            return None if x is None else np.concatenate([np.full_like(x[:1], np.nan), x[:-1]])

        return Signal(*(lag(x) for x in (self.score, self.cheap, self.dear, self.n, self.doubt)))


def pct_rank(x: np.ndarray) -> np.ndarray:
    return pd.DataFrame(x).rank(axis=1, pct=True).to_numpy()


def make_signal(
    yhat: list[np.ndarray], fund: dict, targets, usable: np.ndarray, doubt=None, min_multiples=2
) -> Signal:
    """From one matrix of predicted log multiples per target. Only ``usable`` firm-months are ranked."""
    eps = []
    for y, t in zip(yhat, targets, strict=True):
        m_hat = to_equity_value(y, t, fund["B"], fund["A"], fund["S"], fund["D"])
        with np.errstate(divide="ignore", invalid="ignore"):
            eps.append(np.where(usable, m_hat / fund["M"] - 1.0, np.nan))
    eps = np.stack(eps)
    n = (~np.isnan(eps)).sum(axis=0).astype(float)
    ranks = np.stack([pct_rank(e) for e in eps])
    with np.errstate(invalid="ignore"):
        score = np.where(n >= min_multiples, np.nansum(ranks, axis=0) / np.maximum(n, 1), np.nan)
    return Signal(score, (eps > 0).sum(axis=0).astype(float), (eps < 0).sum(axis=0).astype(float), n, doubt)
