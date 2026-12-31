"""Portfolios v3 on synthetic data: decisions never read the future, every trade is charged once, the
decomposition of D - A adds up, missing outcomes do not move weights, the reserved sample is refused."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from relval.portfolios_v3 import data, engine

T, N = 48, 90
TARGETS = ("lnm2b", "lnv2a", "lnv2s")


def world(seed: int = 0, future_from: int | None = None, noise_seed: int = 99, N: int = N):
    """Market and signal. With ``future_from`` = t0, everything dated after month t0 is replaced."""
    rng = np.random.default_rng(seed)
    formation = pd.date_range("2000-01-31", periods=T, freq="ME")
    months = pd.date_range("1999-12-31", periods=T + 2, freq="ME")
    ids = np.array([f"F{i:03d}" for i in range(N)])
    ret = rng.normal(0.01, 0.12, (T + 2, N))
    ret[rng.random(ret.shape) < 0.04] = np.nan
    mv = np.exp(rng.normal(5, 1.5, N) + np.cumsum(np.nan_to_num(np.log1p(np.clip(ret, -0.9, 9))), axis=0))
    mv[rng.random(mv.shape) < 0.01] *= 5.0  # wrong market values
    fund = {k: np.exp(rng.normal(5, 1, (T, N))) for k in ("B", "A", "S")}
    fund["D"] = 0.2 * fund["A"]
    slow = np.cumsum(rng.normal(0, 0.12, (3, T, N)), axis=1) + rng.normal(0, 0.4, (3, 1, N))
    gone = rng.random((3, T, N)) < 0.05
    out_of_sample = rng.random((T, N)) < 0.04
    if future_from is not None:
        r2 = np.random.default_rng(noise_seed)
        cut_m, cut_t = future_from + 2, future_from + 1  # months[t + 1] is formation month t
        ret[cut_m:] = r2.normal(-0.05, 0.3, ret[cut_m:].shape)
        ret[cut_m:][r2.random(ret[cut_m:].shape) < 0.3] = np.nan
        mv[cut_m:] = np.exp(r2.normal(5, 2, mv[cut_m:].shape))
        slow[:, cut_t:] = r2.normal(0, 1, slow[:, cut_t:].shape)
        gone[:, cut_t:] = r2.random(gone[:, cut_t:].shape) < 0.3
        for k in fund:
            fund[k][cut_t:] = np.exp(r2.normal(5, 1, fund[k][cut_t:].shape))
    market = pd.DataFrame(
        {"date": np.repeat(months, N), "id": np.tile(ids, T + 2), "ret": ret.ravel(), "mv": mv.ravel()}
    )
    fac = pd.DataFrame({"date": months, "rf": 0.003, "mktrf": np.linspace(-0.05, 0.06, T + 2)})
    m = data.build_market(market, ids, np.arange(N) % 2 == 0, formation, fac, 2.0, 3.0)
    M = mv[1:-1]
    fund["M"] = M
    X = {"lnm2b": fund["B"], "lnv2a": fund["A"], "lnv2s": fund["S"]}
    y = []
    for k, t in enumerate(TARGETS):
        v = M + (0 if t == "lnm2b" else fund["D"])
        y.append(np.where(gone[k], np.nan, np.log(v / X[t]) + slow[k]))
    usable = m.has_ret & ~m.jump & ~out_of_sample
    doubt = data.pct_rank(np.abs(slow).sum(axis=0))
    return m, data.make_signal(y, fund, TARGETS, usable, doubt)


@pytest.fixture(scope="module")
def base():
    return world()


ALL = [(n, w, legs) for n in engine.POLICIES for w in ("ew", "vw") for legs in ("ls", "long")]


def run(name, m, s, **kw):
    p = engine.with_options(name, **kw)
    count = None
    if p.match_count:
        q = replace(engine.POLICIES[p.match_count], weighting=p.weighting)
        st = engine.states(q, m, s)
        count = {leg: engine.membership(q, st, s, leg)[0].sum(axis=1) for leg in ("long", "short")}
    return engine.simulate(p, m, s, count=count)


@pytest.mark.parametrize("name,w,legs", ALL)
def test_future_never_changes_a_decision(base, name, w, legs):
    t0 = 25
    m2, s2 = world(future_from=t0)
    a, pa = run(name, *base, weighting=w, legs=legs)
    b, pb = run(name, m2, s2, weighting=w, legs=legs)
    for leg in pa["positions"]:
        np.testing.assert_allclose(pa["positions"][leg][: t0 + 1], pb["positions"][leg][: t0 + 1], atol=1e-12)
    np.testing.assert_allclose(a["turnover"][: t0 + 1], b["turnover"][: t0 + 1], atol=1e-12)
    assert abs(a["ret"].iloc[t0 + 1] - b["ret"].iloc[t0 + 1]) > 1e-9  # the future did change


@pytest.mark.parametrize("name,w,legs", ALL)
def test_accounting_closes(base, name, w, legs):
    """Money kept by hand from the positions reproduces equity, trades, causes and costs."""
    m, s = base
    df, p = run(name, m, s, weighting=w, legs=legs)
    pos = p["positions"]
    sides = list(pos)
    causes = sum(df[f"{c}_{leg}"] for c in engine.CAUSES for leg in sides)
    np.testing.assert_allclose(causes, df["turnover"], atol=1e-10)
    np.testing.assert_allclose(df["ret"], df["gross"] - 0.0025 * df["turnover"], atol=1e-12)
    r = np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next)
    E, old = 1.0, {leg: np.zeros(N) for leg in sides}
    for t in range(T):
        x = {leg: pos[leg][t] * E for leg in sides}
        traded = sum(np.abs(x[leg] - old[leg]).sum() for leg in sides)
        assert traded / E == pytest.approx(df["turnover"].iloc[t], abs=1e-9)
        # cash account: equity in cash + shorts - longs, at the risk-free rate, minus costs
        side = {"long": 1.0, "short": -1.0}
        cash = E - sum(side[leg] * x[leg].sum() for leg in sides)
        old = {leg: x[leg] * (1 + r[t]) for leg in sides}
        E_new = cash * (1 + m.rf_next[t]) + sum(side[leg] * old[leg].sum() for leg in sides) - 0.0025 * traded
        assert E_new == pytest.approx(df["equity"].iloc[t], rel=1e-9)
        E = E_new


@pytest.fixture(scope="module")
def large():
    return world(7, N=500)


@pytest.mark.parametrize("name,w,legs", ALL)
def test_limits(large, name, w, legs):
    """Every tradable position respects the cap and the leg stays in its band. Only names that cannot be
    traded that month may exceed them."""
    m, s = large
    df, p = run(name, m, s, weighting=w, legs=legs)
    st = engine.states(engine.with_options(name, weighting=w), m, s)
    hi = 1.05 if legs == "ls" else 1.0
    for leg, x in p["positions"].items():
        assert df[f"n_{leg}"].min() >= 20
        assert np.where(st.frozen, 0, x).max() <= 0.05 * hi + 1e-9
        assert df[f"expo_{leg}"].between(0.95 - 1e-9, hi + 1e-9).all()
    if legs == "ls" and name != "B":  # overlapping tranches may be long and short the same firm
        assert not ((p["positions"]["long"] > 0) & (p["positions"]["short"] > 0)).any()


@pytest.mark.parametrize("w", ["ew", "vw"])
def test_decomposition_adds_up(base, w):
    r = {k: run(k, *base, weighting=w)[0]["ret"] for k in ("A", "A_N", "D_R", "D")}
    parts = (r["A_N"] - r["A"]) + (r["D_R"] - r["A_N"]) + (r["D"] - r["D_R"])
    np.testing.assert_allclose(parts, r["D"] - r["A"], atol=1e-14)
    a, b = run("D_R", *base, weighting=w)[1], run("D", *base, weighting=w)[1]
    for leg in ("long", "short"):  # same firms, different weights
        assert ((a["positions"][leg] > 0) == (b["positions"][leg] > 0)).all()


def test_value_rule_by_hand():
    """Bought in the cheap quintile, kept while 2 of 3 multiples say cheap whatever its rank, then sold."""
    m, s = world(3)
    st = engine.states(engine.POLICIES["D"], m, s)
    held, _ = engine.membership(engine.POLICIES["D"], st, s, "long")
    kept_outside = 0
    for t in range(1, T):
        for i in np.flatnonzero(held[t - 1] & st.ok[t]):
            keep = s.cheap[t, i] >= 2 if s.n[t, i] == 3 else s.cheap[t, i] >= 1
            assert held[t, i] == keep
            kept_outside += keep and st.quintile[t, i] < 5
        for i in np.flatnonzero(held[t] & ~held[t - 1]):
            assert st.ok[t, i] and st.quintile[t, i] == 5 and st.big[t, i]
    assert kept_outside > 20


def test_grace_then_sale():
    """Without valuation a D position waits three months and is sold in the fourth; A sells at once."""
    m, s = world(4)
    st = engine.states(engine.POLICIES["D"], m, s)
    i = next(
        i
        for i in range(N)
        if engine.membership(engine.POLICIES["D"], st, s, "long")[0][10, i] and st.ok[10, i]
    )
    m.has_ret[11:20, i], m.jump[11:20, i] = True, False
    for x in (s.score, s.n, s.cheap):
        x[11:20, i] = np.nan if x is s.score else 0
    st = engine.states(engine.POLICIES["D"], m, s)
    held = engine.membership(engine.POLICIES["D"], st, s, "long")[0][:, i]
    assert held[10:14].all() and not held[14:20].any()
    st = engine.states(engine.POLICIES["A"], m, s)
    assert not engine.membership(engine.POLICIES["A"], st, s, "long")[0][11:20, i].any()


def test_missing_outcome_does_not_move_weights(base):
    m, s = base
    df, p = run("D", m, s)
    held = np.flatnonzero(p["positions"]["long"][-1] > 0)[0]
    r = m.ret_next.copy()
    r[-1, held] = np.nan
    df2, p2 = run("D", replace(m, ret_next=r), s)
    np.testing.assert_array_equal(p["positions"]["long"], p2["positions"]["long"])
    w = p["positions"]["long"][-1, held]
    was = m.ret_next[-1, held] if not np.isnan(m.ret_next[-1, held]) else m.mkt_next[-1]
    assert df2["gross"].iloc[-1] - df["gross"].iloc[-1] == pytest.approx(w * (m.mkt_next[-1] - was))


def test_confidence_and_recheck_only_remove(base):
    m, s = base
    st = engine.states(engine.POLICIES["D"], m, s)
    e = engine.entries(engine.POLICIES["D"], st, s, "long")
    ek = engine.entries(engine.POLICIES["DK"], st, s, "long")
    assert (ek <= e).all() and ek.sum() < e.sum()
    d, _ = engine.membership(engine.POLICIES["D"], st, s, "long")
    d12, age = engine.membership(engine.POLICIES["D12"], st, s, "long")
    assert (d12 <= d).all() and d12.sum() < d.sum()


def test_extreme_returns_need_the_market_value():
    r = np.array([[5.0, 5.0, 0.1, -1.5]])
    out = data.clean_returns(r, np.array([[6.0, 1.0, 1.1, 1.0]]), np.ones((1, 4)), 3.0)
    np.testing.assert_array_equal(np.isnan(out[0]), [False, True, False, True])


def test_reserved_sample_is_refused(tmp_path):
    for name in ("panel_oos_lseg.parquet", "oos/a.parquet", "OOS-c/a.parquet"):
        with pytest.raises(data.ReservedSampleError):
            data.read_design(tmp_path / name, ["date"], pd.Timestamp("2019-12-31"))
    (tmp_path / "e6_catboost_5s").mkdir()
    f = tmp_path / "e6_catboost_5s" / "x.parquet"
    pd.DataFrame({"date": pd.to_datetime(["2019-12-31", "2020-01-31"]), "v": [1, 2]}).to_parquet(f)
    assert data.read_design(f, ["date", "v"], pd.Timestamp("2019-12-31"))["v"].tolist() == [1]
