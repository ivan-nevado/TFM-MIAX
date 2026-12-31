"""What the web tool tells about a portfolio adds up to what the engine computed. Synthetic data only."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import numpy as np
import pytest

from relval.portfolios_v3 import data, engine, interactive

_spec = importlib.util.spec_from_file_location("v3_world", Path(__file__).with_name("test_portfolios_v3.py"))
_world = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_world)
N, T, world = _world.N, _world.T, _world.world

EXTRA = {
    "B12": ("B", {"tranches": 12, "months": 12}),
    "D_reset": ("D", {"reset": True}),
    "A_filter": ("A", {"drop_doubtful": 1 / 3}),
}
CASES = [(n, {}) for n in engine.POLICIES] + list(EXTRA.values())


@pytest.fixture(scope="module")
def base():
    return world()


@pytest.fixture(scope="module", params=[(c, w) for c in CASES for w in ("ew", "vw")], ids=str)
def run(request, base):
    (name, extra), w = request.param
    return interactive.run(engine.with_options(name, weighting=w, cost_bp=25, **extra), *base)


def test_firm_contributions_add_up_to_the_return(run):
    gross = sum(run.contribution(leg).sum(axis=1) for leg in run.legs)
    fees = sum(run.cost(leg).sum(axis=1) for leg in run.legs)
    assert np.allclose(gross, run.series["gross"], atol=1e-10)
    assert np.allclose(gross - fees, run.series["ret"], atol=1e-10)


def test_trades_add_up_to_the_turnover(run):
    traded = sum(np.abs(run.trade(leg)).sum(axis=1) for leg in run.legs)
    assert np.allclose(traded, run.series["turnover"], atol=1e-10)


def test_every_entry_exit_and_change_has_one_reason(run):
    for leg in run.legs:
        x, old = run.pos[leg], run.before[leg]
        assert ((interactive.entry_reason(run, leg) > 0) == ((x > 0) & (old == 0))).all()
        assert ((interactive.exit_reason(run, leg) > 0) == ((x == 0) & (old > 0))).all()
        moved = (x > 0) & (old > 0) & (np.abs(x - old) > interactive.TRADE)
        assert ((interactive.change_reason(run, leg) > 0) == moved).all()
        assert ((interactive.keep_reason(run, leg) > 0) == ((x > 0) & (old > 0))).all()


def test_investments_cover_every_position_once(run):
    v = interactive.investments(run)
    held = sum((run.pos[leg] > 0).sum() for leg in run.legs)
    assert v["months"].sum() == held
    total = sum(run.contribution(leg).sum() for leg in run.legs)
    fees = sum(run.cost(leg).sum() for leg in run.legs)
    assert v["contribution"].sum() == pytest.approx(total)
    assert v["cost"].sum() == pytest.approx(fees)
    assert ((v["exit"] == 0) == v["open"]).all() and (v["entry"] > 0).all()


def test_the_run_is_the_engine_itself(base):
    m, s = base
    p = engine.with_options("C", cost_bp=25)
    df, det = engine.simulate(p, m, s)
    r = interactive.run(p, m, s)
    assert np.array_equal(df["ret"], r.series["ret"])
    assert all(np.array_equal(det["positions"][leg], r.pos[leg]) for leg in r.legs)


@pytest.mark.parametrize("name", ["A", "B", "C", "D", "D12", "DK"])
def test_what_is_told_of_a_month_does_not_depend_on_the_future(name):
    t0 = 25
    a, b = (interactive.run(engine.with_options(name), *w) for w in (world(5), world(5, future_from=t0)))
    for leg in a.legs:
        for f in (interactive.entry_reason, interactive.exit_reason, interactive.change_reason, interactive.keep_reason):  # fmt: skip
            assert np.array_equal(f(a, leg)[: t0 + 1], f(b, leg)[: t0 + 1])
        assert np.allclose(a.pos[leg][: t0 + 1], b.pos[leg][: t0 + 1])


def _inputs(rng):
    fund = {k: np.exp(rng.normal(5, 1, (T, N))) for k in "MBASD"}
    y = [np.log(fund["M"] / fund["B"]), np.log((fund["M"] + fund["D"]) / fund["A"])]
    return fund, y, ["lnm2b", "lnv2a"]


def test_the_signal_of_several_models_is_that_of_their_mean():
    rng = np.random.default_rng(3)
    fund, y, targets = _inputs(rng)
    usable = np.ones((T, N), bool)
    stacks = [np.stack([v + rng.normal(0, 0.3, v.shape) for _ in range(3)]) for v in y]
    s, yhat = interactive.model_signal(stacks, fund, targets, usable)
    alone = data.make_signal([x.mean(axis=0) for x in stacks], fund, targets, usable, None, 2)
    assert np.allclose(s.score, alone.score) and np.allclose(yhat[0], stacks[0].mean(axis=0))
    assert s.doubt is not None and interactive.model_signal([x[:1] for x in stacks], fund, targets, usable)[0].doubt is None  # fmt: skip


def test_consensus_counts_what_each_model_says_alone():
    rng = np.random.default_rng(6)
    fund, y, targets = _inputs(rng)
    usable = rng.random((T, N)) > 0.1
    stacks = [np.stack([v + rng.normal(0, 0.3, v.shape) for _ in range(3)]) for v in y]
    cheap, dear = interactive.consensus(stacks, fund, targets, usable)
    assert cheap.shape == (3, T, N) and not (cheap & dear).any() and not cheap[:, ~usable].any()
    alone = interactive.model_signal([x[1:2] for x in stacks], fund, targets, usable)[0]
    assert np.array_equal(cheap[1], (alone.cheap == alone.n) & (alone.n > 0))  # two multiples: both


def test_traditional_value_uses_only_the_median_of_the_month():
    fund, y, targets = _inputs(np.random.default_rng(4))
    _, yhat = interactive.median_signal(y, fund, targets, np.ones((T, N), bool))
    assert np.allclose(yhat[0], np.median(y[0], axis=1, keepdims=True))
