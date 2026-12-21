"""Tests of the export for the analyst tool: the compact trees give LightGBM's own predictions."""

from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd

from relval.serving.export import compact, lagged


def _predict(t: dict, x: np.ndarray) -> float:
    total = 0.0
    for s in t["start"]:
        i = s
        while t["f"][i] >= 0:
            v = x[t["f"][i]]
            if str(i) in t["cats"]:
                left = not np.isnan(v) and int(v) in t["cats"][str(i)]
            elif np.isnan(v) and t["m"][i] == 2:
                left = t["d"][i] == 1
            else:
                left = (0.0 if np.isnan(v) else v) <= t["t"][i]
            i = s + (t["l"][i] if left else t["r"][i])
        total += t["v"][i]
    return total


def test_compact_trees_equal_lightgbm_with_gaps_and_categories():
    rng = np.random.default_rng(0)
    X = rng.normal(size=(400, 4))
    X[:, 3] = rng.integers(1, 12, 400)
    y = X[:, 0] + (X[:, 3] % 3) + 0.1 * rng.normal(size=400)
    X[rng.random(X.shape) < 0.1] = np.nan
    b = lgb.train(
        {"verbose": -1, "num_leaves": 15, "path_smooth": 5.0}, lgb.Dataset(X, y, categorical_feature=[3]), 30
    )
    t = compact(b, 30)
    assert t["cats"] and np.allclose([_predict(t, x) for x in X], b.predict(X))


def test_year_ago_items_need_accounts_twelve_months_older():
    now = pd.DataFrame(
        {
            "id": ["a", "b", "c"],
            "datadate": pd.to_datetime(["2019-09-30"] * 3),
            "fuente": "quarterly",
            "v": 1.0,
        }
    )
    old = pd.DataFrame(
        {
            "id": ["a", "b"],
            "datadate": pd.to_datetime(["2018-09-30", "2018-06-30"]),
            "fuente": "quarterly",
            "v": [5.0, 6.0],
        }
    )
    assert np.array_equal(lagged(now, old, ["v"])[:, 0], [5.0, np.nan, np.nan], equal_nan=True)
