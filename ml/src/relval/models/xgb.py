"""Extension E7: XGBoost instead of LightGBM (not in the paper).

XGBoost is the other widely used gradient boosting library. It is configured to behave as much as
possible like the paper's LightGBM defaults, so that a difference in med(|eps|) comes from the
implementation (histogram construction, categorical splits, missing-value handling) and not from
different hyperparameters:

    LightGBM (paper, defaults)         XGBoost (here)
    learning_rate 0.1                  learning_rate 0.1
    num_leaves 31, leaf-wise growth    grow_policy lossguide, max_leaves 31, max_depth 0
    min_data_in_leaf 20                min_child_weight 20 (the hessian of the squared error is 1
                                       per row, so this is "at least 20 firms in a leaf")
    lambda_l2 0                        reg_lambda 0 (XGBoost's own default is 1)
    max_bin 255                        max_bin 255
    industry categorical               industry categorical (``enable_categorical``)
    early stopping 50 on validation    early stopping 50 on validation, cap 10,000 trees

Same inputs, blocks and protocol as the paper's GBM: trained on the training block, number of
trees chosen on the validation block, test block only predicted. Missing numeric inputs and a
missing industry go to the learned default direction (XGBoost's native handling).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

DEFAULTS = {
    "n_estimators": 10000,  # cap; early stopping decides, as for the paper's GBM
    "early_stopping_rounds": 50,
    "learning_rate": 0.1,
    "max_leaves": 31,
    "max_depth": 0,  # with grow_policy lossguide: no depth limit, only the number of leaves
    "min_child_weight": 20,
    "reg_lambda": 0.0,
    "max_bin": 255,
    "grow_policy": "lossguide",
    "tree_method": "hist",
}
FF49 = list(range(1, 50))  # fixed category set: train, validation and test see the same codes


def xgb_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("xgboost") or {})
    return out


def _frame(X: np.ndarray, cols: list[str], cat_col: str | None) -> pd.DataFrame:
    df = pd.DataFrame(X, columns=cols)
    if cat_col:
        v = df[cat_col]
        codes = v.where(v.isna(), v.fillna(0).round())  # float codes -> integers, gaps stay gaps
        df[cat_col] = pd.Categorical(codes.astype("Int64"), categories=FF49)
    return df


def fit_predict_xgboost(
    X: np.ndarray, y: np.ndarray, cols: list[str], cat_col: str | None,
    train: np.ndarray, val: np.ndarray, test: np.ndarray, params: dict, seed: int,
) -> tuple[np.ndarray, int]:  # fmt: skip
    """Predictions for the test rows and the number of trees chosen on the validation block."""
    import xgboost as xgb

    p = dict(params)
    model = xgb.XGBRegressor(
        objective="reg:squarederror", eval_metric="rmse", n_jobs=1, random_state=int(seed),
        enable_categorical=bool(cat_col), early_stopping_rounds=int(p.pop("early_stopping_rounds")),
        verbosity=0, **p,
    )  # fmt: skip
    model.fit(
        _frame(X[train], cols, cat_col), y[train],
        eval_set=[(_frame(X[val], cols, cat_col), y[val])], verbose=False,
    )  # fmt: skip
    trees = int(model.best_iteration) + 1
    pred = model.predict(_frame(X[test], cols, cat_col), iteration_range=(0, trees))
    return np.asarray(pred, dtype=float), trees
