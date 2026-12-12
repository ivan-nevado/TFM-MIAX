"""Extension E4: random forest on the 97 inputs (not in the paper).

A random forest sits between CART (one tree, already in the replication) and the GBM (boosted
trees): it averages many deep trees grown on bootstrap samples, without boosting. Comparing the
three on the same firm-months separates "many trees" from "boosting".

Settings fixed before any run (``rf`` block of the experiment config):

    n_estimators       500   (enough for the average to stabilise; more only costs time)
    max_features       1/3   (Breiman's default for regression)
    min_samples_leaf   chosen on the validation block from ``min_samples_leaf_grid`` by MSE, as
                       CART chooses its depth; the forest is grown on the training block only,
                       like the GBM and CART, so the test block never influences anything
    missing inputs     handled natively by scikit-learn (>= 1.4), no imputation
"""

from __future__ import annotations

import numpy as np
from sklearn.ensemble import RandomForestRegressor

DEFAULTS = {"n_estimators": 500, "max_features": 1 / 3, "min_samples_leaf_grid": [1, 5, 20]}


def rf_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("rf") or {})
    return out


def fit_predict_rf(
    X: np.ndarray,
    y: np.ndarray,
    train: np.ndarray,
    val: np.ndarray,
    test: np.ndarray,
    rf: dict,
    seed: int,
    n_jobs: int = 1,
) -> tuple[np.ndarray, int]:
    """Predictions for the test rows and the chosen ``min_samples_leaf``. Only the test
    predictions of the best forest are kept, not the forest (memory on large training sets).
    ``n_jobs`` parallelises over trees (protocol C); the trees do not depend on it."""
    best_leaf, best_mse, best = None, np.inf, None
    for leaf in rf["min_samples_leaf_grid"]:
        model = RandomForestRegressor(
            n_estimators=int(rf["n_estimators"]),
            max_features=float(rf["max_features"]),
            min_samples_leaf=int(leaf),
            bootstrap=True,
            n_jobs=n_jobs,  # 1 in the monthly protocol: months already run in parallel
            random_state=int(seed),
        ).fit(X[train], y[train])
        mse = float(((model.predict(X[val]) - y[val]) ** 2).mean())
        if mse < best_mse:
            best_leaf, best_mse, best = int(leaf), mse, model.predict(X[test])
        del model
    return best, best_leaf
