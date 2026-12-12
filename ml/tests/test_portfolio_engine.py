"""Portfolio engine (relval.portfolios) on synthetic data: equals the paper's sort, point in time
for every construction and signal, buy-and-hold drift, exact month counts, stable spec ids."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from relval.evaluation import paper_portfolios as pp
from relval.portfolios import engine, inference, returns, signals
from relval.portfolios.spec import Construction, Signal, load_catalog, load_source, text_digest

RUNS = ("A", "B", "C", "D", "E", "F")
TARGETS = ("lnm2b", "lnv2a", "lnv2s")


def make_frame(T: int = 36, N: int = 80, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2000-01-31", periods=T, freq="ME")
    ids = np.array([f"F{i:03d}" for i in range(N)])
    f = pd.DataFrame({"date": np.repeat(dates, N), "id": np.tile(ids, T)})
    f = f.sample(frac=0.9, random_state=seed).sort_values(["date", "id"]).reset_index(drop=True)
    n = len(f)
    f["nyse"] = f["id"].str[-1].isin(list("02468"))
    f["M"] = np.exp(rng.normal(5, 1.5, n))
    f["sector"] = np.array(["Energy", "Technology", "Healthcare", None], dtype=object)[
        f["id"].str[-1].astype(int) % 4
    ]
    f["ff12"] = (f["id"].str[-2:].astype(int) % 3 + 1).astype(float)
    f["roe"] = rng.normal(0.05, 0.2, n)
    f["debt"] = rng.uniform(0, 0.6, n)
    for r in RUNS:
        for t in TARGETS:
            col = signals.column(r, t, 1)
            f[col] = rng.normal(0, 0.5, n)
            f.loc[rng.random(n) < 0.03, col] = np.nan
    return f


def make_universe(f: pd.DataFrame, R: np.ndarray | None = None, seed: int = 1) -> engine.Universe:
    f = f.sort_values(["date", "id"]).reset_index(drop=True)
    formation = pd.DatetimeIndex(sorted(f["date"].unique()))
    starts = np.searchsorted(f["date"].to_numpy(), formation.to_numpy())
    bounds = list(zip(starts, [*starts[1:], len(f)], strict=True))
    ids = np.array(sorted(f["id"].unique()))
    col = np.searchsorted(ids, f["id"].to_numpy())
    if R is None:
        rng = np.random.default_rng(seed)
        R = rng.normal(0.01, 0.1, (len(formation), len(ids)))
        R[rng.random(R.shape) < 0.05] = np.nan
    return engine.Universe(f, bounds, formation, formation + pd.offsets.MonthEnd(1), ids, col, {"x": R})


def sig_of(u: engine.Universe, sig: Signal) -> np.ndarray:
    return signals.signal_values(sig, 1, u.frame, u.bounds, TARGETS)


BASE = Signal("model", "lnm2b", run="A")


@pytest.mark.parametrize("w", ["vw", "ew"])
@pytest.mark.parametrize("bp", ["nyse", "all"])
def test_base_equals_paper_sort(w, bp):
    u = make_universe(make_frame())
    sig = sig_of(u, BASE)
    rows = np.searchsorted(u.formation.to_numpy(), u.frame["date"].to_numpy())
    data = pd.DataFrame({
        "id": u.frame["id"], "date": u.frame["date"], "eps": sig, "M": u.M, "nyse": u.nyse,
        "ret_next": u.returns["x"][rows, u.col],
    })  # fmt: skip
    ref = pp.sort_returns(data[data["eps"].notna()], 5, w, bp)  # prediction files: rows with a signal
    mine, _ = engine.run(Construction(weighting=w, breakpoints=bp), sig, u, "x")
    assert mine.index.equals(ref.index)
    np.testing.assert_allclose(mine["ret"], ref["ls"], atol=1e-12)
    np.testing.assert_allclose(mine["long"], ref["q5"], atol=1e-12)
    assert (mine["n_long"].to_numpy() == ref["n5"].to_numpy()).all()
    assert len(mine) == len(u.formation)  # every holding month, nothing outside the period
    assert mine.index.max() == u.formation[-1] + pd.offsets.MonthEnd(1)


CONSTRUCTIONS = {
    "base": Construction(),
    "ew": Construction(weighting="ew"),
    "long-only": Construction(legs="long"),
    "short-only": Construction(legs="short"),
    "top_k": Construction(sort="top_k", k=8),
    "terciles": Construction(n=3),
    "neutral sector": Construction(breakpoints="all", neutral="sector", n=3),
    "by sector": Construction(breakpoints="all", sector_scheme="sector", sector="Technology", n=3),
    "size group": Construction(size_group=2, n=3),
    "quality": Construction(long_filter="quality"),
    "horizon 6": Construction(hold=6),
    "quarterly": Construction(hold=3, every=3),
    "annual": Construction(hold=12, every=12),
    "costs": Construction(cost_bp=25),
    "horizon costs ew": Construction(hold=3, cost_bp=50, weighting="ew"),
}
SIGNALS = {
    "model": BASE,
    "combined": Signal("combined", "combined", run="A"),
    "consensus_rank": Signal("consensus_rank", "lnv2a", runs=RUNS),
    "consensus_votes": Signal("consensus_votes", "lnv2a", runs=RUNS, min_votes=3),
}


def _perturb(f: pd.DataFrame, R: np.ndarray, u: engine.Universe, m: int, seed: int = 9):
    """Change everything that becomes known after holding month m: signals and firm data of
    formation months > m and returns of holding months > m."""
    rng = np.random.default_rng(seed)
    f2 = f.copy()
    late = f2["date"] > u.formation[m]
    k = int(late.sum())
    for c in f2.columns:
        if "|" in c:
            f2.loc[late, c] = rng.normal(0, 3, k)
    f2.loc[late, "M"] = np.exp(rng.normal(5, 2, k))
    f2.loc[late, "nyse"] = rng.random(k) < 0.5
    f2.loc[late, "roe"] = rng.normal(0, 1, k)
    f2.loc[late, "debt"] = rng.uniform(0, 1, k)
    R2 = R.copy()
    R2[m + 1 :] = rng.normal(0, 0.3, R2[m + 1 :].shape)
    return f2, R2


@pytest.mark.parametrize("cname", list(CONSTRUCTIONS))
@pytest.mark.parametrize("sname", list(SIGNALS))
def test_point_in_time(cname, sname):
    """Holding months up to m depend only on information up to m: changing later signals, firm
    data and returns leaves their returns, turnover and positions unchanged."""
    c, sig = CONSTRUCTIONS[cname], SIGNALS[sname]
    if sname == "consensus_votes":
        c = replace(c, sort="votes")
        if c.legs != "long_short" or c.neutral or c.n != 5:
            pytest.skip("votes are defined for the long-short quintile portfolio")
    f = make_frame(seed=3)
    u = make_universe(f, seed=4)
    R = u.returns["x"]
    m = 20
    base, hb = engine.run(c, sig_of(u, sig), u, "x", holdings=True)
    f2, R2 = _perturb(u.frame, R, u, m)
    u2 = make_universe(f2, R2)
    pert, hp = engine.run(c, sig_of(u2, sig), u2, "x", holdings=True)
    cut = u.holding[m]
    a, b = base[base.index <= cut], pert[pert.index <= cut]
    assert len(a) > 0 and a.index.equals(b.index)
    cols = ["ret", "gross", "turnover"] + [x for x in ("long", "short") if x in a]
    pd.testing.assert_frame_equal(a[cols], b[cols])
    ha = hb[hb["holding_month"] <= cut].reset_index(drop=True)
    hq = hp[hp["holding_month"] <= cut].reset_index(drop=True)
    pd.testing.assert_frame_equal(ha, hq)
    # and later months did change (the perturbation reached the engine)
    assert not base["ret"].iloc[-1:].equals(pert["ret"].iloc[-1:])


def test_signal_aligned_with_next_month_return():
    """An oracle signal equal to the return of t+1 earns a large spread; the return of t (already
    known, independent of t+1 here) earns about nothing: the engine pairs signal t with return t+1."""
    f = make_frame(T=60, N=120, seed=5)
    u = make_universe(f, seed=6)
    R = u.returns["x"]
    rows = np.searchsorted(u.formation.to_numpy(), u.frame["date"].to_numpy())
    future = R[rows, u.col]
    past = np.where(rows > 0, R[np.maximum(rows - 1, 0), u.col], np.nan)
    c = Construction(weighting="ew", ew_floor=0.0)
    oracle, _ = engine.run(c, np.where(np.isnan(future), 0.0, future), u, "x")
    stale, _ = engine.run(c, past, u, "x")
    assert oracle["ret"].mean() > 0.15
    assert abs(stale["ret"].mean()) < 0.03


def test_buy_and_hold_drift_and_turnover():
    """Two firms, equal weights, held two months: month 1 returns +100% and 0%, month 2 +10% and
    0%; the month-2 weights are 2/3 and 1/3 and no trade happens."""
    dates = pd.date_range("2000-01-31", periods=2, freq="ME")
    f = pd.DataFrame({"date": np.repeat(dates, 2), "id": ["a", "b"] * 2, "nyse": True, "M": 1.0})
    R = np.array([[1.0, 0.0], [0.1, 0.0]])
    u = make_universe(f, R)
    c = Construction(n=2, legs="long", sort="votes", weighting="ew", ew_floor=0.0, hold=2, every=2)
    out, _ = engine.run(c, np.ones(4), u, "x")
    np.testing.assert_allclose(out["ret"], [0.5, 0.1 * 2 / 3])
    np.testing.assert_allclose(out["turnover"], [1.0, 0.0], atol=1e-12)


def test_missing_return_leaves_position():
    dates = pd.date_range("2000-01-31", periods=2, freq="ME")
    f = pd.DataFrame({"date": np.repeat(dates, 2), "id": ["a", "b"] * 2, "nyse": True, "M": 1.0})
    R = np.array([[np.nan, 0.2], [0.5, 0.1]])
    u = make_universe(f, R)
    c = Construction(n=2, legs="long", sort="votes", weighting="ew", ew_floor=0.0, hold=2, every=2)
    out, _ = engine.run(c, np.ones(4), u, "x")
    np.testing.assert_allclose(out["ret"], [0.2, 0.1])  # firm a dropped in month 1, stays out


def test_seed_mean_and_adjust():
    idx = pd.date_range("2000-01-31", periods=3, freq="ME")
    a = pd.DataFrame({"ret": [0.1, 0.2, 0.3]}, index=idx)
    b = pd.DataFrame({"ret": [0.3, 0.0]}, index=idx[:2])
    m = inference.seed_mean({1: a, 2: b}, cols=("ret",))
    assert list(m["ret"]) == [0.2, 0.1]
    p = pd.Series([0.01, 0.04, np.nan, 0.03])
    h = inference.adjust(p, "holm")
    assert np.isnan(h[2]) and h[0] == pytest.approx(0.03) and h[1] == pytest.approx(0.06)


def test_catalogs_expand_with_unique_stable_ids():
    _, main = load_catalog("main")
    _, ex = load_catalog("exploratory")
    ids = [s.spec_id for s in main + ex]
    assert len(ids) == len(set(ids))
    # 6 models x 3 targets x 2 weightings x 3 treatments + 7 benchmarks x 2 x 3
    assert len(main) == 6 * 3 * 2 * 3 + 7 * 2 * 3
    assert {s.treatment for s in main} == {"gapfill", "exclude", "mvfill"}
    assert {s.treatment for s in ex} == {"gapfill"}
    s = main[0]
    assert replace(s, name="renamed", catalog="other").spec_id == s.spec_id
    assert replace(s, treatment="exclude" if s.treatment != "exclude" else "mvfill").spec_id != s.spec_id


def _market():
    """One firm: months 1-2 before its first return, a gap in month 5, nothing after month 7."""
    dates = pd.date_range("2000-01-31", periods=10, freq="ME")
    ret = [np.nan, np.nan, 0.10, 0.20, 0.05, np.nan, 0.10, 0.02, np.nan, np.nan]
    mv = [100.0, 110.0, 121.0, 145.2, 152.46, 160.0, 176.0, 179.52, 200.0, 210.0]
    return pd.DataFrame({"id": "a", "date": dates, "ret": ret, "mv": mv}), dates


def test_treatments_by_reason():
    market, dates = _market()
    formation = dates[:-1]
    hr = returns.holding_returns(market, np.array(["a"]), formation, 3.0)
    held = {k: v[:, 0] for k, v in hr.matrices.items()}
    # holding month j = dates[j + 1]
    proxy_gap = 160.0 / 152.46 - 1.0
    assert np.isnan(held["exclude"][0]) and np.isnan(held["exclude"][4])
    assert held["mvfill"][0] == pytest.approx(0.10)  # before the first return: filled only by mvfill
    assert np.isnan(held["gapfill"][0])
    assert held["gapfill"][4] == pytest.approx(proxy_gap) == held["mvfill"][4]  # gap inside the history
    assert np.isnan(held["gapfill"][7]) and held["mvfill"][7] == pytest.approx(200.0 / 179.52 - 1.0)  # after
    for name in ("gapfill", "mvfill"):  # an observed return is never replaced
        np.testing.assert_allclose(held[name][[1, 2, 3, 5, 6]], held["exclude"][[1, 2, 3, 5, 6]])


def test_supplement_fills_and_never_overwrites():
    market, dates = _market()
    formation = dates[:-1]
    sup = pd.DataFrame({"id": "a", "date": [dates[1], dates[5], dates[3]], "ret": [0.09, 0.04, 0.99]})
    hr = returns.holding_returns(market, np.array(["a"]), formation, 3.0, sup)
    g = hr.matrices["gapfill"][:, 0]
    assert g[0] == pytest.approx(0.09)  # downloaded return: the history now starts in month 2
    assert g[4] == pytest.approx(0.04)  # the downloaded return replaces the market-value fill
    assert g[2] == pytest.approx(0.20)  # the market table's own return wins over the supplement
    assert hr.info["supplement_used"] == 2
    assert np.isnan(hr.original[0, 0])  # the original series (panel check) is unchanged
    with pytest.raises(ValueError):
        returns.holding_returns(market, np.array(["a"]), formation, 3.0, sup.assign(ret=sup["ret"] * 100))


def test_digest_ignores_line_endings(tmp_path):
    a, b = tmp_path / "a.yaml", tmp_path / "b.yaml"
    a.write_bytes(b"x: 1\ny: 2\n")
    b.write_bytes(b"x: 1\r\ny: 2\r\n")
    assert text_digest(a) == text_digest(b)


def test_design_source():
    src = load_source("design")
    assert [str(x) for x in src["formation"]] == ["1990-01-31", "2019-11-30"]
    _, main = load_catalog("main")
    assert {s.signal.run for s in main} <= set(src["predictions"])


def test_portfolio_code_is_source_agnostic():
    """The portfolio package reads data through the schemas only: no vendor adapter, no vendor
    column names, no hard-coded period."""
    from pathlib import Path

    import relval.portfolios as pkg

    for f in Path(pkg.__file__).parent.glob("*.py"):
        text = f.read_text(encoding="utf-8")
        for word in ("relval.data.lseg", "LsegAdapter", "relval.data.wrds", "trbc_", "lseg_"):
            assert word not in text, f"{f.name} uses {word}"


def test_frozen_specification_unchanged():
    """Once FROZEN.yaml exists, the catalogs and the portfolio code must hash to its values; any
    change needs a new, documented freeze (relval portfolios --freeze)."""
    import yaml

    from relval.portfolios.spec import catalog_digest, code_digest, frozen_file

    if not frozen_file().exists():
        pytest.skip("not frozen")
    frozen = yaml.safe_load(frozen_file().read_text(encoding="utf-8"))
    assert catalog_digest(list(frozen["catalogs"])) == frozen["catalogs"]
    assert code_digest() == frozen["code"]
