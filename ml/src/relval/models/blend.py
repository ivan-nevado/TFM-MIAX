"""Extension E5: combine the GBM with a LASSO (not in the paper).

Table 4 of the replication shows LASSO and GBM close on the firms with every input present, and in
V/S not significantly different. If their errors are not perfectly correlated, a weighted average
of the two log-multiple predictions can beat both. Two ways, both on the paper's blocks:

``blend`` (offline, no training)
    The stored test predictions of two models of a run (same seed, same blocks, same firm-months)
    are averaged with a weight fixed before any run (0.5): ``yhat = w * a + (1 - w) * b``. No data
    choose anything, so nothing can leak.

``lasso_all`` + ``blend_val`` (trained components, one weight per target)
    In every month and test block a GBM (the paper's) and a LASSO on every firm are fitted on the
    training block; the LASSO penalty is chosen on the validation block. Their validation and test
    predictions are stored. ``relval blend`` then chooses ONE weight of the GBM per target, on the
    validation predictions of all months pooled (mean monthly med(|eps|)), and applies it to the
    test predictions. The LASSO handles missing inputs only for itself: training-block median
    imputation plus a missing indicator per input, and every input winsorised at the training
    block's 1st and 99th percentiles (a linear model extrapolates without bound otherwise: see the
    BL diagnosis). All these statistics come from the training block and are applied unchanged to
    validation and test; the GBM keeps its native handling of missing inputs.
"""

from __future__ import annotations

import warnings

import numpy as np
import pandas as pd
from sklearn.linear_model import lasso_path

from relval.targets.multiples import to_equity_value, valuation_error

DEFAULTS = {
    "weight": 0.5,  # offline blend: weight of the first component (fixed a priori)
    "weight_grid": [round(w, 2) for w in np.linspace(0, 1, 21)],  # GBM weight, chosen on validation
    "winsor": [0.01, 0.99],  # trained blend: LASSO inputs clipped to these training quantiles
}


def blend_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("blend") or {})
    w = float(out["weight"])
    if not 0.0 <= w <= 1.0:
        raise ValueError("blend.weight must be in [0, 1]")
    return out


# ---- offline blend of stored predictions ---------------------------------------------------------
def offline_blend(a: pd.DataFrame, b: pd.DataFrame, w: float, scale: pd.DataFrame, name: str, target: str):
    """Weighted average of two prediction sets of the same target on their common firm-months.

    ``a`` and ``b`` follow the master predictions schema; ``scale`` has id, date, B, A, S, D. Rows
    must come from the same blocks (same seed): a mismatch raises, because then the two models did
    not predict the firm out of sample in the same way.
    """
    keys = ["id", "date"]
    m = a.merge(b, on=keys, suffixes=("_a", "_b"))
    if (m["block_a"] != m["block_b"]).any():
        raise ValueError("components were not trained on the same blocks (different seeds?)")
    if (m["target_a"] != target).any() or (m["target_b"] != target).any():
        raise ValueError(f"both components must predict {target}")
    m = m.merge(scale, on=keys, how="left")
    yhat = w * m["yhat_a"] + (1.0 - w) * m["yhat_b"]
    out = pd.DataFrame({
        "model": name, "target": target, "id": m["id"], "date": m["date"], "block": m["block_a"],
        "seed": m["seed_a"], "y": m["y_a"], "yhat": yhat, "M": m["M_a"],
    })  # fmt: skip
    out["Mhat"] = to_equity_value(out["yhat"], target, m["B"], m["A"], m["S"], m["D"])
    out["eps"] = valuation_error(out["Mhat"], out["M"])
    out["n_train"] = np.maximum(m["n_train_a"], m["n_train_b"])
    out["train_mean_y"] = w * m["train_mean_y_a"] + (1.0 - w) * m["train_mean_y_b"]
    out["train_mean_M"] = w * m["train_mean_M_a"] + (1.0 - w) * m["train_mean_M_b"]
    out["best_iteration"] = w  # the weight, as LASSO and CART store their choice there
    return out


# ---- trained blend ----------------------------------------------------------------------------
def lasso_design_imputed(X: np.ndarray, industry: np.ndarray, train: np.ndarray, winsor) -> np.ndarray:
    """Inputs for a LASSO on every firm: winsorise at the training quantiles, impute the training
    median, add a missing indicator per input with any gap, standardise with training moments, add
    industry dummies (missing industry is its own category). Every statistic uses training rows only."""
    X = np.where(np.isfinite(X), X, np.nan)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # all-NaN columns in small months
        lo = np.nanquantile(X[train], winsor[0], axis=0)
        hi = np.nanquantile(X[train], winsor[1], axis=0)
        med = np.nanmedian(X[train], axis=0)
    lo, hi, med = (np.where(np.isnan(v), 0.0, v) for v in (lo, hi, med))
    miss = np.isnan(X)
    Xc = np.where(miss, med[None, :], np.clip(X, lo[None, :], hi[None, :]))
    has_gap = miss[train].any(axis=0) & ~miss[train].all(axis=0)
    Z = np.column_stack([Xc, miss[:, has_gap].astype(float)])
    mean, sd = Z[train].mean(axis=0), Z[train].std(axis=0)
    keep = sd > 0
    Z = (Z[:, keep] - mean[keep]) / sd[keep]
    ind = np.where(np.isnan(industry), -1.0, industry)
    cats = np.unique(ind[train])
    if len(cats) > 1:
        Z = np.column_stack([Z, (ind[:, None] == cats[None, 1:]).astype(float)])
    return Z


def lasso_val_test(Z, y, train, val, test, n_alphas: int):
    """LASSO path fitted on ``train``; penalty chosen on ``val`` by MSE. Returns the validation and
    test predictions of the chosen penalty."""
    y_mean = y[train].mean()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        _, coefs, _ = lasso_path(Z[train], y[train] - y_mean, n_alphas=n_alphas, max_iter=5000)
    val_pred = Z[val] @ coefs + y_mean
    best = int(np.argmin(((val_pred - y[val][:, None]) ** 2).mean(axis=0)))
    return val_pred[:, best], Z[test] @ coefs[:, best] + y_mean


def validation_scores(val: pd.DataFrame, target: str, grid) -> pd.DataFrame:
    """Validation score of every weight of the GBM. ``val`` has date, y, gbm, lasso, M, B, A, S, D
    (validation predictions; each firm of a month appears once, as the five validation blocks
    cover the month). Score = mean over months of the monthly med(|eps|), the criterion of the
    hyperparameter search (E6a); the validation RMSE of the log multiple is reported as well."""
    rows = []
    for w in grid:
        yhat = w * val["gbm"].to_numpy() + (1.0 - w) * val["lasso"].to_numpy()
        mhat = to_equity_value(yhat, target, val["B"], val["A"], val["S"], val["D"])
        eps = valuation_error(mhat, val["M"])
        monthly = pd.Series(np.abs(eps)).groupby(val["date"].to_numpy()).median()
        rows.append({"weight_gbm": float(w), "val_mean_monthly_med_abs_eps": float(monthly.mean()),
                     "val_med_abs_eps": float(np.median(np.abs(eps))),
                     "val_rmse_y": float(np.sqrt(np.mean((yhat - val["y"].to_numpy()) ** 2)))})  # fmt: skip
    return pd.DataFrame(rows)


def choose_weight(scores: pd.DataFrame) -> float:
    """The GBM weight with the lowest validation score; ties go to the larger GBM weight (so the
    blend falls back to the GBM when the LASSO adds nothing)."""
    # Round first: scores equal up to floating-point noise are ties (BLAS/CPU differences otherwise
    # let a 1e-17 gap beat the GBM-only weight on some machines).
    key = scores["val_mean_monthly_med_abs_eps"].round(10)
    best = scores.assign(_key=key).sort_values(["_key", "weight_gbm"], ascending=[True, False])
    return float(best["weight_gbm"].iloc[0])
