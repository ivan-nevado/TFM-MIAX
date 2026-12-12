"""Extension E6b: CatBoost instead of LightGBM (not in the paper).

CatBoost builds symmetric trees and encodes categorical inputs with ordered target statistics,
which is designed to avoid overfitting a categorical variable with many levels on few rows: our
industry (Fama-French 49) on ~700 training firms a month. Same inputs, blocks and protocol as the
paper's GBM: trained on the training block, number of trees chosen by early stopping on the
validation block, test block only predicted. Missing numeric inputs are handled natively (treated
as below the minimum); a missing industry is its own category.

Settings fixed before any run (``catboost`` block of the experiment config). They are CatBoost's
defaults except the learning rate, which is fixed instead of CatBoost's automatic choice (that one
depends on the number of iterations, here a cap of 10,000).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

DEFAULTS = {
    "iterations": 10000,  # cap; early stopping decides, as for the paper's GBM
    "learning_rate": 0.05,
    "depth": 6,
    "l2_leaf_reg": 3.0,
    "loss_function": "RMSE",
    "od_wait": 50,  # patience, as the paper's GBM
}


def cb_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("catboost") or {})
    return out


def _frame(X: np.ndarray, cols: list[str], cat_col: str | None) -> pd.DataFrame:
    df = pd.DataFrame(X, columns=cols)
    if cat_col:
        v = df[cat_col]
        df[cat_col] = np.where(v.isna(), "missing", v.fillna(-1).astype(int).astype(str))
    return df


def fit_predict_catboost(
    X: np.ndarray, y: np.ndarray, cols: list[str], cat_col: str | None,
    train: np.ndarray, val: np.ndarray, test: np.ndarray, params: dict, seed: int,
) -> tuple[np.ndarray, int]:  # fmt: skip
    """Predictions for the test rows and the number of trees chosen on the validation block."""
    from catboost import CatBoostRegressor, Pool

    cats = [cat_col] if cat_col else []
    p = dict(params)
    model = CatBoostRegressor(
        iterations=int(p.pop("iterations")), od_type="Iter", od_wait=int(p.pop("od_wait")),
        use_best_model=True, random_seed=int(seed), thread_count=1, verbose=False,
        allow_writing_files=False, **p,
    )  # fmt: skip
    model.fit(
        Pool(_frame(X[train], cols, cat_col), y[train], cat_features=cats),
        eval_set=Pool(_frame(X[val], cols, cat_col), y[val], cat_features=cats),
    )
    pred = model.predict(Pool(_frame(X[test], cols, cat_col), cat_features=cats))
    return np.asarray(pred, dtype=float), int(model.get_best_iteration() + 1)
