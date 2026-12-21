"""Tests of the analyst tool's API: the backtest against a plain loop, look-ahead, filters and access.
Synthetic data only."""

from __future__ import annotations

import json

import numpy as np
import pytest
from tool import app, backtest, edgar

T, N = 40, 60


def _data(seed: int = 0) -> dict:
    rng = np.random.default_rng(seed)
    eps = rng.normal(0, 0.3, (3, T, N)).astype(np.float32)
    M = np.exp(rng.normal(7, 1, (T, N))).astype(np.float32)
    gone = rng.random((T, N)) < 0.1
    M[gone] = np.nan
    eps[:, gone] = np.nan
    ret = rng.normal(0.01, 0.08, (T, N)).astype(np.float32)
    ret[rng.random((T, N)) < 0.03] = np.nan
    months = np.array([(2000 + i // 12) * 100 + i % 12 + 1 for i in range(T)])
    return {
        "months": months, "held": months, "ids": np.array([f"F{i:03d}" for i in range(N)]), "names": np.array([f"Firm {i}" for i in range(N)]),
        "tickers": np.array([f"T{i}" for i in range(N)]), "sector": (np.arange(N) % 3).astype(np.int16), "industry": np.ones(N, np.int16),
        "exchange": np.zeros(N, np.int16), "M": M, "ret": ret, "eps": eps, "y": eps * 0, "yhat": eps, "cat": rng.normal(0, 0.1, (3, T, N, 11)).astype(np.float16),
        "rf": np.full(T, 0.002), "factors": rng.normal(0, 0.03, (T, 6)), "filters": {"roe_wr": rng.normal(0.1, 0.1, (T, N)).astype(np.float32)},
        "sectorNames": ["a", "b", "c"],
    }  # fmt: skip


Q = {"signal": {"m2b": 1}, "quantiles": 5}


def test_monthly_long_short_equals_a_plain_loop():
    d = _data()
    out = backtest.run(d, Q)
    for t in range(T):
        ok = [i for i in range(N) if not np.isnan(d["M"][t, i])]
        ranked = sorted(ok, key=lambda i: d["eps"][0, t, i])
        k = len(ranked)
        group = {i: min(int(p / (k - 1) * 5), 4) for p, i in enumerate(ranked)}
        side = lambda g: [d["ret"][t, i] for i in ok if group[i] == g and not np.isnan(d["ret"][t, i])]  # noqa: E731, B023
        assert out["net"][t] == pytest.approx(np.mean(side(4)) - np.mean(side(0)), abs=1e-5)


def test_portfolios_never_use_later_information():
    d, e = _data(), _data()
    for k in ("eps", "cat"):
        e[k][:, 20:] = np.flip(e[k][:, 20:], axis=2)  # everything from month 20 on changes
    e["M"][20:], e["ret"][20:] = d["M"][20:] * 3, 0.5
    q = {
        **Q,
        "hold": 6,
        "weighting": "value",
        "neutral": True,
        "filters": [{"var": "roe_wr", "mode": "pct", "min": 40}],
    }
    assert backtest.run(d, q)["net"][:20] == backtest.run(e, q)["net"][:20]


def test_costs_filters_and_sector_neutrality():
    d = _data()
    free, paid = backtest.run(d, Q), backtest.run(d, {**Q, "cost": 50})
    assert paid["stats"]["mean"] < free["stats"]["mean"]
    assert backtest.run(d, {**Q, "hold": 12})["turnover"] < free["turnover"]
    only = backtest.run(d, {**Q, "sectors": [1], "quantiles": 2})
    assert only["sectors"]["long"][1] == pytest.approx(1) and only["sectors"]["short"][0] == 0
    neutral = backtest.run(d, {**Q, "neutral": True})["sectors"]
    assert np.allclose(neutral["long"], neutral["short"], atol=0.06)
    assert "F000" not in {
        h["id"] for h in backtest.run(d, {**Q, "exclude": ["F000"], "quantiles": 2})["book"]["long"]
    }


@pytest.mark.parametrize(
    "bad",
    [
        {"signal": {}},
        {**Q, "quantiles": 1},
        {**Q, "side": "x"},
        {**Q, "minCap": 1e8},
        {**Q, "from": 200101, "to": 200103},
        {**Q, "filters": [{"var": "zz"}]},
    ],
)
def test_bad_requests_say_why(bad):
    with pytest.raises(backtest.BadRequest):
        backtest.run(_data(), bad)


def test_newey_west_without_lags_is_the_white_estimator():
    rng = np.random.default_rng(1)
    X = rng.normal(size=(200, 2))
    y = 0.5 + X @ [1.0, -2.0] + rng.normal(size=200)
    b, t = backtest.ols_nw(y, X, lags=0)
    Z = np.column_stack([np.ones(200), X])
    u = y - Z @ b
    inv = np.linalg.inv(Z.T @ Z)
    se = np.sqrt(np.diag(inv @ (Z.T * u**2 @ Z) @ inv))
    assert np.allclose(t, b / se) and np.allclose(b, [0.5, 1, -2], atol=0.3)


def test_the_handler_refuses_a_call_without_a_signed_in_user():
    event = {"requestContext": {"http": {"method": "GET"}}, "rawPath": "/api/meta"}
    assert app.handler(event, None)["statusCode"] == 401


def test_errors_never_leak_details(monkeypatch):
    monkeypatch.setattr(app, "data", lambda: 1 / 0)
    code, body = app.dispatch("GET", "/api/firms", {"q": "x"}, None, "u")
    assert code == 500 and "division" not in body and json.loads(body)["error"]
    assert app.dispatch("GET", "/api/../secret", {}, None, "u")[0] == 404


def test_edgar_takes_annual_figures_of_the_latest_filing():
    def row(start, end, val, form, filed):
        return {"start": start, "end": end, "val": val, "form": form, "filed": filed}

    facts = {"Revenues": {"units": {"USD": [
        row("2024-01-01", "2024-12-31", 5e6, "10-K", "2025-02-01"), row("2024-01-01", "2024-12-31", 6e6, "10-K", "2026-02-01"),  # restated
        row("2024-10-01", "2024-12-31", 1e6, "10-K", "2025-02-01"), row("2025-01-01", "2025-09-30", 9e6, "10-Q", "2025-11-01"),
    ]}}}  # fmt: skip
    assert edgar._annual(facts, "sale") == {"2024-12-31": 6.0}
