"""Cross-evaluation of the monthly models: the model of month ``t`` applied to the firms of any
other month ``s``, ``f_t(x_s)``.

Every month ``t`` has one model per test block (five). A firm of ``t`` is valued by the model of its
own block, which never saw it, and that is the stored prediction (checked to be identical). To value a
set of firms that does not belong to ``t`` (another month), the five models are averaged in logs.

Nothing here changes how the models are trained: ``fit_gbm_block`` rebuilds them deterministically.
The models are large and are not stored; callers keep them in memory only while they need them.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from relval.explain.store import ExplainStore, month_end
from relval.models import window
from relval.models.runner import fit_gbm_block, gbm_inputs
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks
from relval.targets.multiples import target_values


def features_of(spec, df: pd.DataFrame, cfg: dict) -> np.ndarray:
    """Model inputs of any frame of firms, exactly as the models saw them (no per-month transform)."""
    X = gbm_inputs(spec, df, np.ones(len(df), dtype=bool), cfg)[0].to_numpy(dtype=float)
    X[~np.isfinite(X)] = np.nan
    return X


@dataclass
class MonthModels:
    """The (up to five) block models of one month and one target, and the month's sample."""

    date: pd.Timestamp
    target: str
    month: pd.DataFrame  # the month's sample sorted by id, with its ``block`` column
    models: dict[int, object] = field(default_factory=dict)  # block -> fitted model (``predict``)
    X: np.ndarray | None = None  # inputs of ``month``

    def own(self) -> np.ndarray:
        """Log prediction of every firm of the month by the model of its own block (NaN if that block
        has no model). This is the stored out-of-sample prediction."""
        out = np.full(len(self.month), np.nan)
        blocks = self.month["block"].to_numpy()
        for k, model in self.models.items():
            rows = blocks == k
            if rows.any():
                out[rows] = model.predict(self.X[rows])
        return out

    def own_on(self, X: np.ndarray, blocks: np.ndarray) -> np.ndarray:
        """Each row of ``X`` valued by the model of the block given in ``blocks`` (the firm's block in
        ``t``): ``f_t^k(x)``. NaN where that block has no model."""
        out = np.full(len(X), np.nan)
        for k, model in self.models.items():
            rows = blocks == k
            if rows.any():
                out[rows] = model.predict(X[rows])
        return out

    def mean_on(self, X: np.ndarray) -> np.ndarray:
        """Average in logs of the block models on the rows of ``X`` (for firms that are not of month
        ``t``): ``f_t(x)``."""
        if not self.models:
            return np.full(len(X), np.nan)
        return np.mean([m.predict(X) for m in self.models.values()], axis=0)


_HIST: dict = {}


def _history(store: ExplainStore, d: pd.Timestamp):
    """Past-month rows of the training window (extension E2), or None for the paper's set-up."""
    wcfg = window.window_cfg(store.cfg.data)
    if wcfg["months"] <= 1:
        return None
    key = id(store)
    if key not in _HIST:
        cols = window.history_columns(store.sample.columns)
        _HIST[key] = {x: g[cols] for x, g in store.sample.groupby("date", sort=True)}
    return window.history_for(_HIST[key], d, wcfg["months"])


def fit_month(store: ExplainStore, date, target: str) -> MonthModels:
    """Rebuild the block models of one month and target (deterministic, same as the stored run)."""
    d = month_end(date)
    spec = SPECS[f"ML_{target}"]
    n_blocks = int(store.cfg["splits"]["n_blocks"])
    month = add_blocks(store.month(d), store.seed, n_blocks)
    y = target_values(month, target)
    ctx = {"history": _history(store, d)}
    models: dict[int, object] = {}
    for k in range(n_blocks):
        blk = fit_gbm_block(spec, month, y, k, store.cfg.data, store.seed, ctx)
        if blk is not None:
            models[k] = blk.model
    return MonthModels(d, target, month, models, features_of(spec, month, store.cfg.data))


def features_for(store: ExplainStore, target: str, df: pd.DataFrame) -> np.ndarray:
    return features_of(SPECS[f"ML_{target}"], df, store.cfg.data)


def check_reproduction(store: ExplainStore, mm: MonthModels) -> float:
    """Largest gap between the own-block predictions and the stored ones (should be 0)."""
    stored = store.predictions(mm.target, mm.date).set_index("id")["yhat"]
    ref = stored.reindex(mm.month["id"]).to_numpy()
    own = mm.own()
    ok = np.isfinite(own) & np.isfinite(ref)
    return float(np.max(np.abs(own[ok] - ref[ok]))) if ok.any() else float("nan")


__all__ = ["MonthModels", "check_reproduction", "features_for", "features_of", "fit_month"]
