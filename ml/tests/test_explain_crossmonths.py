"""Analysis A between any two months (relval.explain.crossmonths). Toy models, no licensed files."""

from __future__ import annotations

import numpy as np
import pytest

from relval.explain.crossmonths import means, split


def test_own_month_out_of_sample_and_the_rest_by_the_mean_of_the_blocks():
    X = np.arange(7.0)[:, None]
    starts = np.array([0, 4])  # two months: four and three firms
    blocks = np.array([0, 1, 1, 0])
    models = {0: lambda x: x[:, 0], 1: lambda x: x[:, 0] + 10}
    own, row = means(models, X, starts, slice(0, 4), blocks)
    assert own == pytest.approx(np.mean([0, 11, 12, 3]))
    assert row == pytest.approx([1.5 + 5, 5 + 5])


def test_split_adds_up_and_is_symmetric():
    G = np.random.default_rng(0).normal(size=(5, 5))
    for s in range(5):
        for t in range(5):
            total, firms, value = split(G, s, t)
            assert firms + value == pytest.approx(G[t, t] - G[s, s])
            assert (total, firms, value) == pytest.approx([-v for v in split(G, t, s)])
    # same firms, another model: all of it is valuation; same model, other firms: all of it is firms
    same = np.array([[1.0, 1.0], [1.5, 1.5]])
    assert split(same, 0, 1) == pytest.approx((0.5, 0.0, 0.5))
    assert split(same.T, 0, 1) == pytest.approx((0.5, 0.5, 0.0))
