"""Pieces of the v3 analysis that can be checked by hand."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from relval.portfolios_v3 import analysis as an


def held_and_returns(seed=0, T=30, N=12):
    rng = np.random.default_rng(seed)
    held = rng.random((T, N)) < 0.8
    held[:, 0] = True
    return held, rng.normal(0.01, 0.1, (T, N))


@pytest.mark.parametrize("every", [0, 1, 3, 12])
def test_weights_always_add_up_to_one_and_stay_inside_the_names_held(every):
    held, r = held_and_returns()
    w = an.leg_weights(held, np.ones_like(r), r, every)
    assert np.allclose(w.sum(1), 1)
    assert (w[~held] == 0).all() and (w[held] > 0).all()


def test_monthly_reset_is_equal_weight():
    held, r = held_and_returns()
    w = an.leg_weights(held, np.ones_like(r), r, 1)
    assert np.allclose(w, held / held.sum(1, keepdims=True))


def test_drift_without_trades_is_buy_and_hold():
    _, r = held_and_returns()
    w = an.leg_weights(np.ones(r.shape, bool), np.ones_like(r), r, 0)
    wealth = np.vstack([np.ones((1, r.shape[1])), np.cumprod(1 + r, axis=0)[:-1]])
    assert np.allclose(w, wealth / wealth.sum(1, keepdims=True))


def test_stale_reset_keeps_exactly_one_month_of_drift():
    _, r = held_and_returns()
    w = an.leg_weights(np.ones(r.shape, bool), np.ones_like(r), r, 1, stale=True)
    x = 1 + r[4]
    assert np.allclose(w[5], x / x.sum())


def test_market_weights_do_not_need_a_reset():
    """With market values that follow the returns, resetting and drifting are the same portfolio."""
    _, r = held_and_returns()
    mv = np.vstack([np.ones((1, r.shape[1])), np.cumprod(1 + r, axis=0)[:-1]]) * np.arange(1, r.shape[1] + 1)
    every = np.ones(r.shape, bool)
    assert np.allclose(an.leg_weights(every, mv, r, 1), an.leg_weights(every, mv, r, 0))


def test_return_since_purchase_restarts_after_a_sale():
    held = np.array([[1, 1, 1, 0, 1, 1]], bool).T
    r = np.array([[0.1, 0.2, 0.5, 0.9, -0.5, 0.0]]).T
    assert np.allclose(an.since_entry(held, r)[held], [0, 0.1, 1.1 * 1.2 - 1, 0, -0.5])


def test_terciles_and_group_mean():
    x = np.array([[1.0, 2, 3, 4, 5, 6, np.nan]])
    assert an.tercile(x).tolist() == [[1, 1, 2, 2, 3, 3, 0]]
    v = np.array([[1.0, 3, 9], [5, 5, 5]])
    sel = np.array([[True, True, False], [False, False, False]])
    assert an.group_mean(v, sel) == 2  # the empty month does not count


def test_simulation_has_no_premium_without_failures_and_a_positive_one_among_survivors():
    t = an.survivor_simulation(n_worlds=12).set_index("sample")
    se = t["sd_between_worlds"] / np.sqrt(12)
    assert abs(t.loc["sin quiebras (control)", "mean"]) < 3 * se["sin quiebras (control)"]
    alive, everyone = "con quiebras, solo supervivientes", "con quiebras, todas las empresas"
    assert t.loc[alive, "mean"] > t.loc[everyone, "mean"] + 3 * se.max()


def test_family_of_the_frozen_portfolios():
    row = {"role": "test", "signal_kind": "model", "name": "Q5-Q1"}
    assert an.frozen_family(pd.Series(row)) == "A"
    assert an.frozen_family(pd.Series(row | {"role": "reference"})).startswith("B")
    assert an.frozen_family(pd.Series(row | {"signal_kind": "combined"})) == "C"
    assert an.frozen_family(pd.Series(row | {"signal_kind": "consensus_votes"})) == "D"
    assert an.frozen_family(pd.Series(row | {"name": "horizon hold=3"})) == "E"
