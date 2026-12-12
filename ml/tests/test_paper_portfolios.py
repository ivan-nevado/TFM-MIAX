"""Long-short portfolios of the paper from stored predictions (relval.evaluation.paper_portfolios)."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from relval.evaluation import paper_portfolios as pp
from relval.evaluation import portfolios

MONTHS = pd.date_range("1990-01-31", "2019-12-31", freq="ME")


def _panel(n_firms=300, months=MONTHS, seed=0):
    rng = np.random.default_rng(seed)
    rows = []
    for d in months:
        rows.append(pd.DataFrame({
            "id": [f"F{i:04d}" for i in range(n_firms)], "date": d, "block": rng.integers(0, 5, n_firms),
            "eps": rng.normal(size=n_firms), "M": rng.lognormal(5, 1, n_firms), "nyse": np.arange(n_firms) % 3 == 0,
        }))  # fmt: skip
    return pd.concat(rows, ignore_index=True)


def test_signal_of_month_t_is_paired_with_the_return_of_t_plus_1():
    p = _panel(500, MONTHS[:24])
    nxt = p[["id", "date", "eps"]].assign(date=p["date"] - pd.offsets.MonthEnd(1))
    # return of t+1 equal to the signal of t: the strategy must earn it every month
    info_now = p[["id", "date", "nyse"]].assign(ret_next=p["eps"])
    ls_now = pp.sort_returns(pp.formation_data(p, info_now), 5, "vw")["ls"]
    # return of t+1 equal to the signal of t+1 (unknown at t): nothing to earn
    info_future = p[["id", "date", "nyse"]].merge(
        nxt.rename(columns={"eps": "ret_next"}), on=["id", "date"], how="left"
    )
    ls_future = pp.sort_returns(pp.formation_data(p, info_future), 5, "vw")["ls"]
    assert (ls_now > 0).all() and ls_now.mean() > 2
    assert abs(ls_future.mean()) < 0.15
    assert ls_now.index[0] == pd.Timestamp("1990-02-28")  # indexed by the holding month


def test_359_holding_months_and_nothing_after_december_2019():
    p = _panel(60)
    info = p[["id", "date", "nyse"]].assign(ret_next=0.01)
    rets = pp.sort_returns(pp.formation_data(p, info), 5, "ew")
    assert len(rets) == 359
    assert rets.index.min() == pd.Timestamp("1990-02-28") and rets.index.max() == pd.Timestamp("2019-12-31")
    later = p.iloc[:3].assign(date=pd.Timestamp("2020-01-31"))
    with pytest.raises(ValueError):
        pp.check_predictions(pd.concat([p, later]))


def test_one_test_prediction_per_firm_month():
    p = _panel(20, MONTHS[:3])
    with pytest.raises(ValueError):
        pp.check_predictions(pd.concat([p, p.iloc[:1]]))
    with pytest.raises(ValueError):
        pp.check_predictions(p.assign(block=np.nan))


def test_paper_specification_equals_the_replication_sort():
    p = _panel(200, MONTHS[:36])
    rng = np.random.default_rng(1)
    info = p[["id", "date", "nyse"]].assign(
        ret_next=np.where(rng.random(len(p)) < 0.05, np.nan, rng.normal(0.01, 0.1, len(p)))
    )
    data = pp.formation_data(p, info)
    for w in ("vw", "ew"):
        mine = pp.sort_returns(data, 5, w, "nyse", 0.20)
        theirs = portfolios.sorted_portfolio_returns(data, 5, w, 0.20 if w == "ew" else None)
        pd.testing.assert_frame_equal(mine, theirs)
    assert not pp.sort_returns(data, 5, "vw", "all")["ls"].equals(
        pp.sort_returns(data, 5, "vw", "nyse")["ls"]
    )


def test_delisting_return_only_in_the_delisting_month_inside_the_sample():
    months = pd.date_range("2018-01-31", "2025-12-31", freq="ME")
    mk = pd.concat([
        pd.DataFrame({"id": "A", "date": months[months <= "2018-07-31"], "ret": 0.01}),  # last return 2018-07
        pd.DataFrame({"id": "B", "date": months, "ret": 0.01}),                          # last return 2025-12
        pd.DataFrame({"id": "C", "date": months[months <= "2019-12-31"], "ret": 0.01}),  # 2019-12: delisting in 2020
    ])  # fmt: skip
    ev = pp.delisting_events(mk, ["A", "B", "C"])
    assert ev.to_dict("records") == [{"id": "A", "date": pd.Timestamp("2018-07-31")}]
    data = pd.DataFrame({"id": ["A", "A", "B"], "date": pd.to_datetime(["2018-06-30", "2018-07-31", "2018-07-31"]),
                         "ret_next": [0.02, np.nan, np.nan]})  # fmt: skip
    out, n = pp.fill_delisting(data, ev, -0.30)
    assert n == 1 and out["ret_next"].tolist()[:2] == [0.02, -0.30] and np.isnan(out["ret_next"].iloc[2])


def test_subsets_of_holding_months():
    idx = pd.date_range("1990-02-28", "2019-12-31", freq="ME")
    search = [
        f"{1990 + (5 + 10 * i) // 12}-{(5 + 10 * i) % 12 + 1:02d}" for i in range(36)
    ]  # 1990-06 every 10
    assert search[0] == "1990-06" and search[-1] == "2019-08"
    s = pp.subsets(idx, search)
    assert s["all months"].sum() == 359 and s["excluding search months"].sum() == 323
    assert (s["1990-1999"].sum(), s["2000-2009"].sum(), s["2010-2019"].sum()) == (119, 120, 120)
    assert not s["excluding search months"][idx == pd.Timestamp("1990-07-31")][0]  # formed 1990-06


def test_digest_detects_a_changed_prediction_file(tmp_path):
    f = tmp_path / "year=1990.parquet"
    pd.DataFrame({"eps": [0.1]}).to_parquet(f)
    before = pp.files_digest([f])
    assert pp.files_digest([f]) == before
    pd.DataFrame({"eps": [0.2]}).to_parquet(f)
    assert pp.files_digest([f]) != before
