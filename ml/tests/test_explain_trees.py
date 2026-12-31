"""The compiled reader of LightGBM models gives exactly what LightGBM gives (relval.explain.trees)."""

from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pytest

from relval.explain.trees import Ranks, parse, predict


@pytest.mark.parametrize("gaps", [True, False])
def test_same_predictions_with_gaps_and_categories(gaps):
    rng = np.random.default_rng(0)
    X = np.column_stack([rng.normal(size=(600, 3)).round(2), rng.integers(0, 40, 600)])
    y = X[:, 0] * (X[:, 1] > 0) + (X[:, 3] % 3) + rng.normal(0, 0.1, 600)
    if gaps:
        X[rng.random(X.shape) < 0.15] = np.nan
    params = {"num_leaves": 27, "min_data_in_leaf": 5, "verbose": -1, "min_data_per_group": 5}
    b = lgb.train(params, lgb.Dataset(X, y, categorical_feature=[3]), 12)
    text = b.model_to_string()
    assert "num_cat=1" in text or "num_cat=2" in text
    new = np.vstack([X[:60], np.full((1, 4), np.nan), [[0.0, 0.0, 0.0, 77.0]]])  # rows that were never seen
    ranks = Ranks(new)
    for trees in (1, 12):
        assert np.array_equal(
            predict(ranks.R, *parse(text, trees, ranks)), b.predict(new, num_iteration=trees)
        )
