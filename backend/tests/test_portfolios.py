"""The portfolio simulator of the API: requests, access, paging, look-ahead and, where the private export
is on this machine, the published numbers of the study."""

from __future__ import annotations

import io
import json
from pathlib import Path

import numpy as np
import pytest
from tool import app, portfolios
from tool.backtest import BadRequest

pytest.importorskip("relval.portfolios_v3.engine")
ROOT = Path(__file__).resolve().parents[2]
T, N = 72, 120
SPEC = {"policy": "C", "cost": 25}


def files(future_from: int | None = None) -> dict[str, bytes]:
    """A small export. With ``future_from`` = t0, everything known after month t0 is other data."""
    rng, new = np.random.default_rng(1), np.random.default_rng(2)
    ym = np.array([(2000 + i // 12) * 100 + i % 12 + 1 for i in range(T + 1)], np.int32)
    fund = {k: np.exp(rng.normal(5, 0.8, (T, N))) for k in "BASD"}
    mv = np.exp(rng.normal(7, 1, N) + np.cumsum(rng.normal(0, 0.05, (T, N)), axis=0))
    ret = rng.normal(0.01, 0.09, (T, N))
    ret[rng.random((T, N)) < 0.02] = np.nan
    usable = rng.random((T, N)) > 0.05
    slow = np.cumsum(rng.normal(0, 0.1, (3, T, N)), axis=1) + rng.normal(0, 0.4, (3, 1, N))
    noise = rng.normal(0, 0.1, (3, 3, T, N))
    factors, phi = rng.normal(0, 0.03, (T, 6)), rng.normal(0, 0.1, (3, 4, T * N)).astype(np.float32)
    if future_from is not None:
        k = future_from + 1
        for v in (*fund.values(), mv):
            v[k:] = np.exp(new.normal(6, 1, v[k:].shape))
        ret[k - 1 :] = new.normal(-0.02, 0.2, ret[k - 1 :].shape)  # the return of the next month too
        slow[:, k:] = new.normal(0, 1, slow[:, k:].shape)
        usable[k:] = new.random(usable[k:].shape) > 0.3
    has = np.ones((T, N), bool)
    ev = [mv, mv + fund["D"], mv + fund["D"]]
    y = np.stack([np.log(v / fund[c]) for v, c in zip(ev, "BAS", strict=True)])
    sector = np.array(["Tecnología", "Energía", "Salud"])[np.arange(N) % 3]
    out = {
        "market": {"formation": ym[:-1], "held": ym[1:], "ids": np.array([f"F{i:03d}" for i in range(N)]), "nyse": np.arange(N) % 2 == 0,
                   "names": np.array([f"Firm {i}" for i in range(N)]), "tickers": np.array([f"T{i}" for i in range(N)]), "sector": sector,
                   "mv": mv, "has_ret": has, "jump": ~has, "ret_next": ret, "no_mv_next": ~has, "rf_next": np.full(T, 0.002), "mkt_next": factors[:, 0] + 0.002,
                   "usable": usable, "y": y, "factors": factors, **{f"fund_{k}": v for k, v in {**fund, "M": mv}.items()}},
        "shap": {"cell": np.arange(T * N), "phi": phi, "categories": np.array(["Growth", "Size", "Payout"])},
        **{f"model_{m}": {"yhat": y + slow + noise[i]} for i, m in enumerate(("paper", "l1", "tuned"))},
    }  # fmt: skip
    blobs = {}
    for name, arrays in out.items():
        b = io.BytesIO()
        np.savez(b, **arrays)
        blobs[f"{name}.npz"] = b.getvalue()
    models = [{"id": m, "name": m, "pointInTime": m != "tuned"} for m in ("paper", "l1", "tuned")]
    man = {"models": models, "four": ["paper", "l1"], "six": ["paper", "l1", "tuned"], "costBp": 25, "shap": True, "firms": N}  # fmt: skip
    return {**blobs, "manifest.json": json.dumps(man).encode()}


@pytest.fixture(scope="module")
def store():
    return portfolios.Store(files().__getitem__)


def test_defaults_are_the_main_portfolio_and_small_changes_are_not(store):
    s = portfolios.clean({}, store)
    assert portfolios.official(s, store) == "four|all|A|ew|ls"
    for change in ({"cost": 10}, {"from": 200101}, {"cap": 0.1}, {"minCap": 5}, {"sectors": [0]}, {"signal": {"models": ["l1"]}}):  # fmt: skip
        assert portfolios.official(portfolios.clean(change, store), store) is None


@pytest.mark.parametrize("bad", [
    {"policy": "Z"}, {"weighting": "x"}, {"signal": {"models": ["nope"]}}, {"signal": {"multiples": ["pe"]}}, {"sectors": [9]}, {"cost": -1},
    {"policy": "DK", "signal": {"models": ["l1"]}}, {"policy": "DK", "signal": {"kind": "tv"}}, {"from": 200107, "to": 200106}, {"from": 202001},
])  # fmt: skip
def test_impossible_requests_are_refused(store, bad):
    with pytest.raises(BadRequest):
        portfolios.clean(bad, store)


def test_the_measures_equal_those_of_the_study(store):
    pd = pytest.importorskip("pandas")
    pytest.importorskip("statsmodels")
    from relval.portfolios_v3.run import describe

    s = store.simulate(portfolios.clean(SPEC, store))
    index = pd.PeriodIndex([f"{m // 100}-{m % 100:02d}" for m in s.held.tolist()], freq="M").to_timestamp(how="end").normalize()  # fmt: skip
    from relval.evaluation.portfolios import FF6

    ref = describe(
        pd.DataFrame(s.r.series, index=index),
        pd.DataFrame({"date": index, "rf": s.rf, **dict(zip(FF6, s.factors.T, strict=True))}),
    )
    got = portfolios.stats(s.net, s.rf, s.factors)
    for mine, theirs, k in (("mean", "mean", 0.12), ("sharpe", "sharpe", 1), ("alpha", "alpha", 0.12), ("alphaT", "alpha_t", 1), ("excessDrawdown", "max_drawdown", 0.01)):  # fmt: skip
        assert got[mine] == pytest.approx(ref[theirs] * k, abs=1e-6), mine


def test_the_summary_adds_up(store):
    r = portfolios.summary(store, SPEC)
    c = r["contribution"]
    assert sum(c["legs"].values()) - c["cost"] == pytest.approx(c["net"])
    assert sum(sum(v) for v in c["sectors"].values()) == pytest.approx(c["net"])
    assert sum(sum(v) for v in r["causes"].values()) == pytest.approx(sum(r["turnover"]), abs=1e-2)
    assert "tv" in r["refs"] and "tv" not in portfolios.summary(store, {"signal": {"kind": "tv"}})["refs"]


def test_the_capital_is_that_of_an_account_kept_in_dollars(store):
    """Buying, selling short, cash, margin loan and fees one by one, without the engine's formula."""
    for spec in (SPEC, {"legs": "long", "weighting": "vw"}, {"policy": "D", "cost": 60}):
        s = store.simulate(portfolios.clean(spec, store))
        wealth, held = 1000.0, {leg: 0.0 for leg in s.legs}
        for t in range(len(s.held)):
            target = {leg: s.r.pos[leg][t] * wealth for leg in s.legs}
            fee = s.spec["cost"] / 1e4 * sum(np.abs(target[leg] - held[leg]).sum() for leg in s.legs)
            cash = wealth - target["long"].sum() + (target["short"].sum() if "short" in target else 0)
            held = {leg: target[leg] * (1 + s.r.ret[t]) for leg in s.legs}
            wealth = (
                cash * (1 + s.rf[t])
                + held["long"].sum()
                - (held["short"].sum() if "short" in held else 0)
                - fee
            )
        assert wealth / 1000 == pytest.approx(s.r.series["equity"][-1], rel=1e-10)
        assert np.prod(1 + s.net + s.rf) == pytest.approx(s.r.series["equity"][-1], rel=1e-10)


def every_page(answer, store, q: dict) -> tuple[dict, list[dict]]:
    size, portfolios.PAGE = portfolios.PAGE, 10**9
    try:
        first = answer(store, q)
    finally:
        portfolios.PAGE = size
    return first, first["rows"]


def books(store, spec: dict, a: int, b: int) -> dict[str, float]:
    """Every total of a portfolio told in two ways, from the trades of each firm and from the engine's own series,
    over the formation months ``a``..``b``: the largest difference of each pair."""
    s = store.simulate(portfolios.clean(spec, store))
    sl, r, gap = slice(a, b + 1), s.r, {}
    cut = {"a": int(s.formed[a]), "b": int(s.formed[b])}
    x = portfolios.summary(store, {**spec, **cut})
    side = {leg: r.contribution(leg)[sl] for leg in s.legs}
    turn = sum(np.abs(r.trade(leg)[sl]).sum(axis=1) for leg in s.legs)
    ends = {"long": 1.0, "short": -1.0}
    off = lambda u, v: float(np.max(np.abs(np.asarray(u) - np.asarray(v))))  # noqa: E731
    gap["firms = side"] = max(off(side[leg].sum(axis=1), ends[leg] * r.series[leg][sl]) for leg in s.legs)
    gap["sides = gross"] = off(sum(c.sum(axis=1) for c in side.values()), s.gross[sl])
    gap["trades = turnover"] = off(turn, r.series["turnover"][sl])
    gap["trades x rate = gross - net"] = off(turn * s.spec["cost"] / 1e4, (s.gross - s.net)[sl])
    gap["weights = exposure"] = max(off(r.pos[leg][sl].sum(axis=1), r.series[f"expo_{leg}"][sl]) for leg in s.legs)  # fmt: skip
    gap["returns compound to the capital"] = off(np.cumprod(1 + s.net + s.rf), r.series["equity"])
    gap["net of each side = net"] = off(sum(np.array(v["net"]) for v in x["legs"].values()), s.net[sl])
    d = x["dollars"]
    gap["dollars"] = off(d["start"] + d["bills"] + sum(d["legs"].values()) - d["cost"], d["end"])
    gap["capital"] = off(d["end"], d["start"] * np.prod(1 + (s.net + s.rf)[sl]))
    c = x["contribution"]
    gap["sectors = net"] = off(sum(sum(v) for v in c["sectors"].values()), s.net[sl].sum())
    h, rows = every_page(portfolios.holdings, store, {"spec": spec, **cut})
    gap["firms of the stretch = net"] = off(
        sum(v["contribution"] for v in rows) - h["leaving"], s.net[sl].sum()
    )
    gap["same firms sold at once"] = off(h["leaving"], c["leaving"])
    _, rows = every_page(portfolios.trades, store, {"spec": spec, **cut, "kind": "todo"})
    gap["ledger = costs"] = off(sum(v["cost"] for v in rows), (s.gross - s.net)[sl].sum())
    if a == 0 and b == len(s.formed) - 1:
        _, rows = every_page(portfolios.investments, store, {"spec": spec})
        gap["investments = net"] = off(sum(v["contribution"] for v in rows), s.net.sum())
    p, rows = every_page(portfolios.positions, store, {"spec": spec, "month": cut["b"]})
    total = p["totals"].values()
    gap["month"] = off(sum(v["contribution"] - v["cost"] for v in total), p["net"])
    gap["positions of the month"] = off(sum(v["contribution"] for v in rows), s.gross[b])
    gap["capital of the month"] = off(p["capital"] * (1 + p["net"] + p["rf"]), r.series["equity"][b])
    return gap


@pytest.mark.parametrize("spec", [
    SPEC, {"policy": "B"}, {"policy": "D", "weighting": "vw", "cost": 60}, {"legs": "long", "policy": "C"}, {"policy": "DK"}, {"signal": {"kind": "tv"}, "cost": 0},
])  # fmt: skip
def test_every_total_agrees_with_the_trades_behind_it(store, spec):
    for a, b in ((0, T - 1), (20, 50), (33, 33)):
        gaps = books(store, spec, a, b)
        assert max(gaps.values()) < 1e-4, (
            a,
            b,
            {k: v for k, v in gaps.items() if v >= 1e-4},
        )  # rounding of rows


def test_what_each_side_does_adds_up_to_the_portfolio(store):
    x = portfolios.summary(store, SPEC)
    long, short, both = x["legs"]["long"]["stats"], x["legs"]["short"]["stats"], x["stats"]
    for k in ("mean", "alpha", "marketBeta"):
        assert long[k] + short[k] == pytest.approx(both[k], abs=1e-9), k
    assert x["legs"]["short"]["basket"]["marketBeta"] * x["legs"]["short"]["stats"]["marketBeta"] < 0
    alone = portfolios.summary(store, {**SPEC, "legs": "long"})
    assert list(alone["legs"]) == ["long"]
    assert alone["legs"]["long"]["stats"]["cagr"] == pytest.approx(alone["stats"]["cagr"])


def test_equal_money_on_both_sides_is_not_a_zero_beta():
    """The two exposures cancel out in dollars and the portfolio still moves with the market."""
    rng = np.random.default_rng(3)
    F = rng.normal(0.005, 0.04, (240, 6))
    calm, wild = 0.7 * F[:, 0], 1.4 * F[:, 0]
    s = portfolios.stats(calm - wild + rng.normal(0, 0.01, 240), np.full(240, 0.002), F)
    assert s["marketBeta"] == pytest.approx(-0.7, abs=0.05) and s["marketBetaT"] < -10


def test_codes_are_read_as_they_are():
    assert portfolios.ticker_of("K.N^L25", "") == ("K", 202512)
    assert portfolios.ticker_of("AABA.OQ^J19", "") == ("AABA", 201910)
    assert portfolios.ticker_of("BRKa.N", "BRK A") == ("BRK A", None)


def test_a_company_that_is_twice_in_the_source_is_told():
    blobs = files()
    z = dict(np.load(io.BytesIO(blobs["market.npz"])))
    for k in ("mv", "ret_next"):
        z[k][:, 7] = z[k][:, 3]
    b = io.BytesIO()
    np.savez(b, **z)
    s = portfolios.Store({**blobs, "market.npz": b.getvalue()}.__getitem__)
    assert s.twins == {3: 7, 7: 3}
    assert portfolios._names(s, 3)["twin"] == "F007" and portfolios._names(s, 4)["twin"] is None


def test_benchmarks_are_what_they_say(store):
    for legs in ("ls", "long"):
        s, r = store.simulate(portfolios.clean({**SPEC, "legs": legs}, store)), portfolios.summary(store, {**SPEC, "legs": legs})  # fmt: skip
        assert set(r["refs"]) == {"tv", "universe", "market", "hml", "bills"}
        assert np.allclose(r["refs"]["market"]["net"], store.d["mkt_next"] - store.d["rf_next"], atol=1e-6)
        same = store.simulate(portfolios.clean({**SPEC, "legs": legs, "signal": {"kind": "tv"}}, store))
        assert np.allclose(r["refs"]["tv"]["net"], same.net, atol=1e-6)
        for v in r["refs"].values():
            assert v["diff"]["excess"] == pytest.approx(s.net.sum() - sum(v["net"]), abs=1e-4)


def test_a_stretch_is_read_from_the_running_portfolio_and_a_new_one_starts_empty(store):
    s, a, b = store.simulate(portfolios.clean(SPEC, store)), 24, 29
    cut = {"a": int(s.formed[a]), "b": int(s.formed[b])}
    r = portfolios.summary(store, {**SPEC, **cut})
    assert np.allclose(r["net"], s.net[a : b + 1], atol=1e-7) and r["official"] == portfolios.official(
        s.spec, store
    )
    assert r["startEquity"] == pytest.approx(s.r.series["equity"][a - 1])
    assert r["stats"]["cagr"] is None and r["stats"]["sharpe"] is None and "alpha" not in r["stats"]
    assert r["stats"]["total"] == pytest.approx(s.r.series["equity"][b] / s.r.series["equity"][a - 1] - 1)
    c = r["contribution"]
    assert (
        sum(c["legs"].values()) - c["cost"]
        == pytest.approx(c["net"])
        == pytest.approx(s.net[a : b + 1].sum())
    )
    new = portfolios.summary(store, {**SPEC, "from": int(s.held[a]), "to": int(s.held[b])})
    assert new["startEquity"] == 1 and new["official"] is None and new["held"] == r["held"]
    assert (
        r["flows"]["long"]["in"][0] < r["n"]["long"][0]
        and new["flows"]["long"]["in"][0] == new["n"]["long"][0]
    )
    assert new["turnover"][0] == pytest.approx(2, abs=0.01)  # both legs are bought from cash


@pytest.mark.parametrize("months", [1, 3, 6, 12, 36])
def test_every_length_of_period_has_an_answer(store, months):
    held = store.d["held"]
    a = 30
    window = {"a": int(store.d["formation"][a]), "b": int(store.d["formation"][min(a + months, T) - 1])}
    start = {"from": int(held[a]), "to": int(held[min(a + months, T) - 1])}
    for spec, cut in (
        ({}, window),
        (start, {}),
        ({**start, "policy": "B"}, {}),
        ({**start, "legs": "long"}, {}),
    ):
        r = portfolios.summary(store, {**spec, **cut})
        json.dumps(r, allow_nan=False)
        assert len(r["held"]) == months
        for f in (portfolios.holdings, portfolios.trades, portfolios.investments, portfolios.explain):
            json.dumps(f(store, {"spec": spec, **cut}), allow_nan=False)
        json.dumps(
            portfolios.compare(store, {"specs": [spec, {**spec, "policy": "C"}], **cut}), allow_nan=False
        )


def test_first_and_last_portfolio_of_a_stretch(store):
    s, a, b = store.simulate(portfolios.clean(SPEC, store)), 20, 40
    q = {"spec": SPEC, "a": int(s.formed[a]), "b": int(s.formed[b])}
    whole, c = portfolios.holdings(store, q), None
    c = whole["counts"]
    for leg in s.legs:
        e, x = whole["ends"][leg], s.r.pos[leg]
        assert (e["start"], e["end"]) == ((x[a] > 0).sum(), (x[b] > 0).sum())
        assert e["start"] + e["bought"] - e["sold"] == e["end"] + (s.r.before[leg][a] == 0)[x[a] > 0].sum() - ((x[a] == 0) & (s.r.before[leg][a] > 0)).sum()  # fmt: skip
    assert whole["total"] == sum(c.values()) and portfolios.holdings(store, {**q, "status": "inicio"})["total"] == c["siguen"] + c["salieron"]  # fmt: skip
    for row in whole["rows"]:
        assert row["reason"] and sum(portfolios_months(s, *run) for run in row["runs"]) == row["months"]
        assert row["gone"] == (row["end"] == 0)
        entered = (
            row["runs"][-1] == [q["b"], q["b"]] and s.r.before[row["side"]][b, store.row[row["id"]]] == 0
        )
        assert row["kind"] == ("salida" if row["gone"] else "entrada" if entered else "sin cambios")


def portfolios_months(s, first: int, last: int) -> int:
    return s.at(last) - s.at(first) + 1


def test_positions_of_a_month_add_up_and_come_in_pages(store):
    s = store.simulate(portfolios.clean(SPEC, store))
    month = int(s.formed[30])
    first = portfolios.positions(store, {"spec": SPEC, "month": month})
    rows = list(first["rows"])
    assert len(rows) == portfolios.PAGE < first["total"]
    for k in range(1, 1 + first["total"] // portfolios.PAGE):
        rows += portfolios.positions(store, {"spec": SPEC, "month": month, "page": k})["rows"]
    assert len(rows) == first["total"] == len({(r["id"], r["side"]) for r in rows})
    gross = sum(r["contribution"] for r in rows)
    fees = sum(s.r.cost(leg)[30].sum() for leg in s.legs)  # sales of firms that left included
    assert gross - fees == pytest.approx(first["net"], abs=1e-5)
    out = portfolios.positions(store, {"spec": SPEC, "month": month, "status": "salidas"})
    assert out["total"] == sum(t["out"] for t in out["totals"].values())
    assert all(r["w"] == 0 and r["reason"] for r in out["rows"])


def test_the_ledger_agrees_with_the_investments(store):
    entries = portfolios.trades(store, {"spec": SPEC, "kind": "entradas"})
    lives = portfolios.investments(store, {"spec": SPEC})
    assert entries["total"] == lives["total"]
    why = portfolios.trades(store, {"spec": SPEC, "kind": "salidas"})["reasons"]
    assert why == lives["reasons"] and "" not in why


@pytest.mark.parametrize(
    "spec", [SPEC, {"policy": "B", "weighting": "vw"}, {"policy": "D"}, {"policy": "C", "legs": "long"}]
)
def test_every_order_says_what_the_position_did(store, spec):
    """The kind of an order, which the page turns into purchase, sale, short sale or buy-back, against the dollars held."""
    s, held = store.simulate(portfolios.clean(spec, store)), set()
    ids = {portfolios._names(store, i)["id"]: i for i in range(len(store.tickers))}
    months = {int(m): t for t, m in enumerate(s.formed)}
    _, rows = every_page(
        portfolios.trades, store, {"spec": spec, "kind": "todo", "sort": "formed", "asc": True}
    )
    assert {r["side"] for r in rows} == set(s.legs)
    for r in rows:
        t, i, pos = months[r["formed"]], ids[r["id"]], s.r.pos[r["side"]]
        had = pos[t - 1, i] * s.start[t - 1] * (1 + s.r.ret[t - 1, i]) if t else 0.0
        has = pos[t, i] * s.start[t]
        assert r["kind"] == ("entrada" if had == 0 else "salida" if has == 0 else "aumento" if has > had else "reducción")  # fmt: skip
        key = (r["id"], r["side"])
        assert (key in held) == (r["kind"] != "entrada")  # opened once, and before it is changed or closed
        held.discard(key) if r["kind"] == "salida" else held.add(key)
    assert len(held) == sum(int((s.r.pos[leg][-1] > 0).sum()) for leg in s.legs)


def test_the_future_changes_nothing_that_was_shown_before(store):
    t0 = 40
    other = portfolios.Store(files(future_from=t0).__getitem__)
    for spec in (SPEC, {"policy": "DK"}, {"policy": "B", "months": 6, "weighting": "vw"}, {"signal": {"kind": "tv"}}, {"policy": "D", "sectors": [0, 1], "minCap": 300}):  # fmt: skip
        a, b = (x.simulate(portfolios.clean(spec, x)) for x in (store, other))
        for t in (12, t0):  # the month t0 is decided before its outcome is known
            q = {"spec": spec, "month": int(a.formed[t])}
            for x, y in zip(portfolios.positions(store, q)["rows"], portfolios.positions(other, q)["rows"], strict=True):  # fmt: skip
                later = {"ret", "contribution", "noReturn"}
                assert {k: v for k, v in x.items() if k not in later} == {k: v for k, v in y.items() if k not in later}  # fmt: skip


def test_a_shorter_period_starts_from_scratch(store):
    spec = {**SPEC, "from": 200201, "to": 200512}
    s = store.simulate(portfolios.clean(spec, store))
    assert int(s.held[0]) == 200201 and int(s.formed[0]) == 200112
    assert all((s.r.before[leg][0] == 0).all() for leg in s.legs)


def test_firm_and_explanations(store):
    p = portfolios.positions(store, {"spec": SPEC, "month": 200301})["rows"][0]
    f = portfolios.firm(store, {"spec": SPEC, "id": p["id"], "month": 200301})
    t = f["formed"].index(200301)
    assert f["weights"][p["side"]][t] == pytest.approx(p["w"], abs=1e-6)
    assert f["now"]["gap"] == p["gap"] and 200301 in f["months"]
    cheap = sum(m["cheap"] for m in f["models"])
    assert [cheap, len(f["models"])] == [p["models"][0], p["models"][2]] and f["reason"][p["side"]]
    assert portfolios.positions(store, {"spec": {"signal": {"models": ["l1"]}}})["rows"][0]["models"] is None
    e = portfolios.explain(store, {"spec": SPEC, "multiple": "v2a"})
    assert len(e["groups"]["long"]["categories"]) == len(e["categories"]) == 3
    with pytest.raises(BadRequest):
        portfolios.firm(store, {"spec": SPEC, "id": "nobody"})


def test_compare_measures_differences_with_the_first(store):
    r = portfolios.compare(store, {"specs": [{}, SPEC, {"signal": {"kind": "tv"}}]})
    assert r["rows"][0]["diff"] is None
    assert all(x["diff"]["pHolm"] >= x["diff"]["alphaP"] for x in r["rows"][1:])
    with pytest.raises(BadRequest):
        portfolios.compare(store, {"specs": [{}] * 7})


def test_access_is_closed_unless_the_data_owner_opens_it(store, monkeypatch):
    monkeypatch.setattr(app, "store", lambda: store)
    ask = lambda groups="": app.dispatch("GET", "/api/portfolios", {}, None, "u", groups)[0]  # noqa: E731
    assert app.PORTFOLIOS == "off" and ask("[portfolios]") == 403
    monkeypatch.setattr(app, "PORTFOLIOS", "group")
    assert (ask(), ask("[portfolios-x]"), ask("[admins portfolios]")) == (403, 403, 200)
    monkeypatch.setattr(app, "PORTFOLIOS", "on")
    assert ask() == 200


# ---- on this machine only: the private export against the published study --------------------------
EXPORT = ROOT / "reports" / "app_local" / "portfolios"
TABLE = ROOT / "docs/experiments/results/carteras_v3_analisis_20261230/tabla_consolidada.csv"
real = pytest.mark.skipif(not (EXPORT / "manifest.json").exists(), reason="the private export is not here")
SAMPLE = ["four|all|A|ew|ls", "four|all|D|vw|ls", "four|all|DK|ew|ls", "six|all|C|vw|long", "tv|all|B|ew|ls", "four|v2a|C|ew|ls", "tv|m2b|D|vw|ls", "gbm|v2s|A|ew|ls"]  # fmt: skip


WHO = {"IA, 4 modelos": "four", "IA, 6 modelos (no causal)": "six", "Traditional Value": "tv", "GBM del paper": "gbm"}  # fmt: skip
WHAT = {"M/B": "m2b", "V/A": "v2a", "V/S": "v2s", "combinado": "all"}


def published() -> dict:
    import pandas as pd

    tab = pd.read_csv(TABLE)
    tab = tab[(tab["source"] == "v3") & tab["signal"].isin(list(WHO))]
    legs = {"largo-corto": "ls", "solo largo": "long"}
    return {f"{WHO[r.signal]}|{WHAT[r.multiple]}|{r.code}|{r.weighting}|{legs[r.legs]}": r for r in tab.itertuples()}  # fmt: skip


@pytest.fixture(scope="module")
def private():
    return portfolios.Store(lambda name: (EXPORT / name).read_bytes())


def spec_of(code: str) -> dict:
    who, what, policy, weighting, legs = code.split("|")
    models = {"gbm": ["paper"], "six": ["paper", "l1", "rf", "cat", "tuned", "lasso"]}.get(who)
    signal = {"kind": "tv" if who == "tv" else "ia", "multiples": None if what == "all" else [what]}
    return {"signal": {**signal, **({"models": models} if models else {})}, "policy": policy, "weighting": weighting, "legs": legs}  # fmt: skip


def differences(store, code: str, row) -> dict[str, float]:
    """Largest gaps with the published row, in the units of the table (monthly, per cent)."""
    spec = portfolios.clean(spec_of(code), store)
    assert portfolios.official(spec, store) == code
    s = store.simulate(spec)
    a, g = portfolios.stats(s.net, s.rf, s.factors), portfolios.stats(s.gross, s.rf, s.factors)
    got = {"net_mean": a["mean"] / 0.12, "net_sharpe": a["sharpe"], "net_alpha": a["alpha"] / 0.12, "net_alpha_t": a["alphaT"], "gross_alpha": g["alpha"] / 0.12,
           "net_max_drawdown": a["excessDrawdown"] * 100, "turnover": float(s.r.series["turnover"][1:].mean())}  # fmt: skip
    return {k: abs(v - getattr(row, k)) for k, v in got.items()}


@real
@pytest.mark.parametrize("code", SAMPLE)
def test_official_portfolios_reproduce_the_study(private, code):
    gaps = differences(private, code, published()[code])
    assert max(gaps.values()) < 2e-5, gaps


@real
@pytest.mark.parametrize("code", ["four|all|A|ew|ls", "four|all|C|vw|ls", "four|all|DK|vw|long"])
def test_official_portfolios_agree_with_their_trades(private, code):
    for a, b in ((0, 358), (120, 239)):
        gaps = books(private, spec_of(code), a, b)
        assert max(gaps.values()) < 1e-3, (a, b, {k: v for k, v in gaps.items() if v >= 1e-3})


@real
def test_the_companies_that_are_twice_are_known(private):
    pairs = {tuple(sorted((private.d["ids"][i], private.d["ids"][j]))) for i, j in private.twins.items()}
    assert pairs == {("CBZ.N", "CBZ.N^K26"), ("RAMP.N", "RAMP.N^K26"), ("SUPN.OQ", "SUPN.OQ^K26"), ("CASK.OQ", "MGPI.OQ")}  # fmt: skip


@real
def test_the_monthly_series_is_the_one_of_the_study(private):
    pd = pytest.importorskip("pandas")
    file = ROOT / "docs/experiments/results/carteras_v3_20261230/retornos_mensuales_netos.csv"
    if not file.exists():
        pytest.skip("the monthly series are not published")
    ref = pd.read_csv(file)
    for code in ("four|all|A|ew|ls", "tv|all|D|vw|ls", "six|all|B|ew|long"):
        s = private.simulate(portfolios.clean(spec_of(code), private))
        published_net = ref[code.replace("|all", "")].to_numpy()
        assert np.abs(s.net - published_net).max() < 1e-6, code


@real
@pytest.mark.parametrize("spec", [{"policy": "D"}, {"policy": "B", "months": 6, "filter": True}, {"signal": {"models": ["l1", "rf"], "multiples": ["v2a"]}, "policy": "C", "minCap": 300}])  # fmt: skip
def test_real_simulations_use_only_what_was_known(private, spec):
    """Everything after a month is erased from the export: the portfolios up to then do not move."""
    t0 = 200
    blind = object.__new__(portfolios.Store)
    blind.__dict__ = {**private.__dict__, "runs": type(private.runs)(), "models": {}}
    d = {k: v.copy() if v.ndim else v for k, v in private.d.items()}
    n = len(d["formation"])
    for k, v in d.items():
        if k == "y":
            v[:, t0 + 1 :] = np.nan
        elif v.shape[:1] == (n,) and v.ndim == 2 and k != "factors":
            v[t0 + 1 :] = False if v.dtype == bool else np.nan
    d["ret_next"][t0:] = np.nan
    blind.d = d
    blind.yhat = lambda m: np.concatenate(
        [private.yhat(m)[:, : t0 + 1], np.full_like(private.yhat(m)[:, t0 + 1 :], np.nan)], axis=1
    )
    end = int(d["held"][t0])
    full = private.simulate(portfolios.clean(spec, private))
    cut = blind.simulate(portfolios.clean({**spec, "to": end}, blind))
    for leg in full.legs:
        assert np.allclose(full.r.pos[leg][: t0 + 1], cut.r.pos[leg], atol=1e-12)
