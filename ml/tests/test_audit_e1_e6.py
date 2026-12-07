"""Tests added with the E1-E6 audit (2026-12-07): the valuation error and the block bootstrap."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from relval.evaluation.metrics import compute_metrics
from relval.experiments import compare
from relval.targets.multiples import to_equity_value, valuation_error

# ---- the valuation error eps = Mhat / M - 1 --------------------------------------------------------


def test_m2b_error_is_exp_of_the_log_residual_minus_one():
    y, yhat, b = np.array([0.2, 1.0, -0.5]), np.array([0.5, 0.7, -0.5]), np.array([100.0, 50.0, 10.0])
    eps = valuation_error(to_equity_value(yhat, "lnm2b", b, None, None, None), np.exp(y) * b)
    assert eps == pytest.approx(np.exp(yhat - y) - 1)


def test_v2a_error_is_the_log_residual_scaled_by_leverage():
    # V = M + D; eps = (exp(yhat) A - D) / M - 1 = (V / M) (exp(yhat - y) - 1)
    m, d, a, y, yhat = 400.0, 600.0, 2000.0, np.log(1000.0 / 2000.0), np.log(1100.0 / 2000.0)
    eps = valuation_error(to_equity_value(yhat, "lnv2a", None, a, None, d), m)
    assert eps == pytest.approx((m + d) / m * (np.exp(yhat - y) - 1))
    assert eps == pytest.approx(0.25)  # a 10% error on enterprise value is 25% on equity at V/M = 2.5


def test_debt_above_estimated_ev_gives_negative_equity_kept_and_counted():
    mhat = to_equity_value(np.log(0.3), "lnv2s", None, None, 1000.0, 500.0)  # EV 300 < debt 500
    assert mhat == pytest.approx(-200.0)
    assert valuation_error(mhat, 100.0) == pytest.approx(-3.0)  # below -1: |eps| > 1
    pred = pd.DataFrame({"eps": [valuation_error(mhat, 100.0), 0.1], "y": [0.0, 0.0], "yhat": [0.0, 0.1],
                         "M": [100.0, 100.0], "Mhat": [mhat, 110.0], "train_mean_y": [0.0, 0.0],
                         "train_mean_M": [100.0, 100.0]})  # fmt: skip
    m = compute_metrics(pred)
    assert m["n_negative_Mhat"] == 1 and m["N"] == 2


def test_extreme_predictions_stay_finite():
    eps = valuation_error(
        to_equity_value(np.array([20.0, -20.0]), "lnm2b", np.array([1.0, 1.0]), None, None, None), 1.0
    )
    assert np.all(np.isfinite(eps)) and eps[0] > 1e8 and eps[1] == pytest.approx(-1.0)


# ---- block bootstrap ------------------------------------------------------------------------------


def test_block_index_is_circular_consecutive_and_full_length():
    rng = np.random.default_rng(1)
    idx = compare.circular_block_index(30, 12, rng)
    assert len(idx) == 30
    for start in range(0, 24, 12):  # the first two full blocks are runs of consecutive months
        blk = idx[start : start + 12]
        assert np.all((np.diff(blk) % 30) == 1)


def _ar1(n: int, phi: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    e = rng.normal(size=n)
    x = np.empty(n)
    x[0] = e[0]
    for t in range(1, n):
        x[t] = phi * x[t - 1] + e[t]
    return x


def test_block_ci_is_wider_than_iid_under_positive_autocorrelation():
    x = _ar1(360, 0.7, 3)
    lo, hi = compare.bootstrap_mean_ci(x)
    blo, bhi = compare.block_bootstrap_mean_ci(x, 12)
    assert (bhi - blo) > 1.5 * (hi - lo)


def test_block_ci_is_close_to_iid_for_an_independent_series():
    x = np.random.default_rng(4).normal(size=360)
    lo, hi = compare.bootstrap_mean_ci(x)
    blo, bhi = compare.block_bootstrap_mean_ci(x, 12)
    assert 0.7 < (bhi - blo) / (hi - lo) < 1.4


def test_block_ci_drops_missing_months_and_needs_two():
    assert np.isnan(compare.block_bootstrap_mean_ci(np.array([np.nan, 1.0]), 12)[0])
    lo, hi = compare.block_bootstrap_mean_ci(np.array([1.0, np.nan, 1.0, 1.0]), 2)
    assert lo == hi == 1.0


@pytest.mark.parametrize("seed", range(5))
def test_weighted_median_is_the_lower_median_of_the_repeated_sample(seed):
    # a month drawn k times counts k times; with an even count the lower of the two middle values
    # is returned (np.median would average them: a negligible difference with 400,000 firm-months)
    rng = np.random.default_rng(seed)
    vals = np.sort(rng.random(11))
    w = rng.integers(0, 4, size=11)
    w[0] = max(w[0], 1)
    rep = np.repeat(vals, w)
    assert compare._weighted_median(vals, w) == rep[(len(rep) - 1) // 2]


@pytest.mark.parametrize("shift, sign", [(-0.05, -1), (0.0, 0), (0.05, 1)])
def test_pooled_ci_follows_the_sign_of_a_paired_shift(shift, sign):
    rng = np.random.default_rng(6)
    months = np.repeat(np.arange(120), 50)
    base = np.abs(rng.normal(0.3, 0.2, size=len(months)))
    exp = np.abs(base + shift)
    lo, hi = compare.pooled_delta_block_ci(base, exp, months, 12, n_boot=200)
    if sign < 0:
        assert hi < 0
    elif sign > 0:
        assert lo > 0
    else:
        assert lo <= 0 <= hi


def test_pooled_ci_keeps_firm_months_paired():
    # identical predictions in both models: every resample gives a difference of exactly zero
    rng = np.random.default_rng(7)
    months = np.repeat(np.arange(60), 20)
    a = rng.random(len(months))
    assert compare.pooled_delta_block_ci(a, a.copy(), months, 12, n_boot=100) == (0.0, 0.0)


def test_block_columns_do_not_change_the_reading_rule():
    # improves() reads only the published CI: the new columns are informative
    assert compare.improves(-0.001, -0.01, 0.0004) is True
    assert compare.improves(0.001, -0.01, 0.0004) is False
    assert compare.improves(-0.001, 0.0, np.nan) is False
    assert compare.improves(-0.001, -0.0001, 0.0004) is False
