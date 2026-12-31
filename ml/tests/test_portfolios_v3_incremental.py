"""AI against Traditional Value: the 26 tests fixed beforehand, on synthetic series and signals."""

from __future__ import annotations

import importlib.util
import sys
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from relval.portfolios_v3 import data, engine
from relval.portfolios_v3 import incremental as inc

_spec = importlib.util.spec_from_file_location("v3_world", Path(__file__).with_name("test_portfolios_v3.py"))
_mod = sys.modules["v3_world"] = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
world = _mod.world


@pytest.fixture(scope="module")
def ret():
    rng = np.random.default_rng(1)
    idx = pd.date_range("1990-02-28", periods=60, freq="ME")
    return {(kind, k, p, w): pd.Series(rng.normal(0, 0.02, 60), idx)
            for kind in ("IA", "TV") for k in (*inc.MULTIPLES, inc.ALL) for p in inc.POLICY for w in inc.W}  # fmt: skip


def test_exactly_the_tests_of_the_specification(ret):
    t = pd.DataFrame(inc.contrasts(ret))
    assert t.groupby("family").size().to_dict() == {"I": 8, "II": 14, "III": 4}
    assert t["known_before"].sum() == 6
    assert not t.duplicated(["family", "test", "policy", "weighting"]).any()
    assert not ((t["test"] == inc.ALL) & (t["policy"] == "valoracion")).any()  # tested in v3


def test_each_test_compares_the_same_multiple_policy_and_weighting(ret):
    for c in inc.contrasts(ret):
        if c["family"] == "III":
            continue
        p = next(k for k, v in inc.POLICY.items() if v == c["policy"])
        want = ret["IA", c["test"], p, c["weighting"]] - ret["TV", c["test"], p, c["weighting"]]
        pd.testing.assert_series_equal(c["x"], want)


@pytest.mark.parametrize("policy", list(inc.POLICY))
def test_the_decomposition_adds_up_in_both_orders(ret, policy):
    for parts in inc.decomposition(ret, policy, "ew").values():
        assert np.allclose(parts["IA"] + parts["combinar"] + parts["gestion"], parts["total"])


def test_value_rule_with_one_two_and_three_multiples():
    n = np.array([1.0, 1, 2, 2, 2, 3, 3, 0])
    count = np.array([1.0, 0, 2, 1, 0, 2, 1, 0])
    buy, keep = engine.majority(count, n)
    assert buy.tolist() == [True, False, True, False, False, True, False, False]
    assert keep[:7].tolist() == [True, False, True, True, False, True, False]


def test_single_multiple_value_policy_holds_only_undervalued_firms():
    m, s = world(3)
    one = data.Signal(
        s.score, (s.score > 0.5) * 1.0, (s.score < 0.5) * 1.0, np.where(np.isnan(s.score), 0.0, 1.0)
    )
    p = engine.with_options("D")
    st = engine.states(p, m, one)
    for leg, side in (("long", one.cheap), ("short", one.dear)):
        held = engine.membership(p, st, one, leg)[0]
        assert held.any()
        assert (side[held & st.ok] == 1).all()


def test_the_change_for_one_multiple_leaves_the_combined_signal_alone():
    """A combined signal needs two multiples, so firms with one are never ranked."""
    m, s = world(4)
    odd = replace(s, cheap=np.where(s.n == 1, 1 - s.cheap, s.cheap))
    p = engine.with_options("D")
    a, b = (engine.membership(p, engine.states(p, m, x), x, "long")[0] for x in (s, odd))
    assert (a == b).all()


def test_traditional_value_without_debt_ranks_by_the_multiple_itself():
    rng = np.random.default_rng(2)
    X, M = np.exp(rng.normal(0, 1, (5, 40))), np.exp(rng.normal(0, 1, (5, 40)))
    fund = {"B": X, "A": X, "S": X, "D": np.zeros_like(X), "M": M}
    for t in inc.MULTIPLES:
        y = np.log(M / X)
        med = np.repeat(np.nanmedian(y, axis=1, keepdims=True), 40, axis=1)
        s = data.make_signal([med], fund, [t], np.ones_like(X, bool), min_multiples=1)
        assert np.allclose(s.score, data.pct_rank(-y))
        assert ((s.cheap == 1) == (y < med - 1e-12)).all()
