"""Explanations aggregated by group (relval.explain.groups). Synthetic data only, so they run
without the licensed files."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from relval.explain import groups as G
from relval.features.registry import CATEGORY_OF, FEATURES


def synthetic(n_months: int = 3, n_firms: int = 40, seed: int = 0) -> pd.DataFrame:
    """Valuations with every column ``summarize``/``compare``/``drivers`` read."""
    rng = np.random.default_rng(seed)
    dates = pd.date_range("2000-01-31", periods=n_months, freq="ME")
    rows = []
    for d in dates:
        base = rng.normal(0.8, 0.05)
        for i in range(n_firms):
            phi = rng.normal(0, 0.05, len(FEATURES))
            yhat = base + phi.sum()
            y = yhat + rng.normal(0, 0.3)
            B = float(np.exp(rng.normal(5, 1)))
            M, Mhat = np.exp(y) * B, np.exp(yhat) * B
            r = {"id": f"F{i}", "date": d, "y": y, "yhat": yhat, "base": base, "B": B, "A": 2 * B, "S": B,
                 "D": B / 2, "M": M, "Mhat": Mhat, "eps": Mhat / M - 1, "grp": "a" if i % 2 else "b"}  # fmt: skip
            r.update({G.PHI_COL[f]: p for f, p in zip(FEATURES, phi, strict=True)})
            rows.append(r)
    df = pd.DataFrame(rows)
    for cat in G.CATEGORIES:
        df[G.CAT_COL[cat]] = df[[G.PHI_COL[f] for f in FEATURES if CATEGORY_OF[f] == cat]].sum(axis=1)
    return df


def test_summary_adds_up_and_levels():
    df = synthetic()
    s = G.summarize(df, "lnm2b", "grp")
    assert G.check_summary(s) < 1e-10
    a = df[df["grp"] == "a"]
    row = s.set_index("grp").loc["a"]
    assert row["n"] == len(a) and row["n_firms"] == a["id"].nunique()
    assert row["pred_geo"] == pytest.approx(np.exp(a["yhat"].mean()))
    assert row["real_aggregate"] == pytest.approx(a["M"].sum() / a["B"].sum())
    assert row["pred_aggregate"] == pytest.approx(a["Mhat"].sum() / a["B"].sum())
    # EV multiples add the debt to the numerator
    s_ev = G.summarize(df, "lnv2a", "grp").set_index("grp").loc["a"]
    assert s_ev["real_aggregate"] == pytest.approx((a["M"] + a["D"]).sum() / a["A"].sum())


def test_total_has_no_keys():
    df = synthetic()
    s = G.summarize(df, "lnm2b")
    assert len(s) == 1 and s["n"].iloc[0] == len(df)


def test_compare_splits_the_difference_exactly():
    df = synthetic()
    a, b = df[df["grp"] == "a"], df[df["grp"] == "b"]
    c = G.compare(a, b, "lnm2b")
    assert c["multiple"].sum() == pytest.approx(c.attrs["pred_geo_b"] - c.attrs["pred_geo_a"], abs=1e-10)
    assert G.BASE_LABEL in set(c["driver"])
    # comparing a group with itself gives nothing to split
    assert np.allclose(G.compare(a, a, "lnm2b")["multiple"], 0.0)


@pytest.mark.parametrize("level", ["category", "feature", "concept"])
def test_drivers_add_up(level):
    df = synthetic()
    d = G.drivers(df, "lnm2b", level=level, top=None)
    assert d["multiple"].sum() == pytest.approx(d.attrs["pred_geo"] - d.attrs["base_geo"], abs=1e-9)
    assert (d["multiple"].abs().diff().dropna() <= 1e-12).all()  # largest first
    assert np.allclose(np.sign(d["multiple"]), np.sign(d["log"]))


def test_monthly_quantile_with_nyse_breakpoints():
    d = pd.DataFrame({"date": pd.Timestamp("2000-01-31"), "x": np.arange(1, 21, dtype=float)})
    nyse = pd.Series(d["x"] > 10, index=d.index)  # breakpoints from 11..20 only
    q = G.monthly_quantile(d, "x", breakpoints_from=nyse)
    assert (q[d["x"] <= 10] == 1).all()  # every small non-NYSE firm in the first quintile
    assert sorted(q[d["x"] > 10].value_counts().to_numpy()) == [2, 2, 2, 2, 2]
    d.loc[0, "x"] = np.nan
    assert np.isnan(G.monthly_quantile(d, "x").iloc[0])


def test_phases_and_recessions_cover_the_sample():
    dates = pd.Series(pd.date_range("1990-01-31", "2019-12-31", freq="ME"))
    phase = G.phase_of(dates)
    assert phase.notna().all()
    assert phase[dates == "2008-10-31"].iloc[0].endswith("Crisis financiera")
    rec = G._in_ranges(dates, G.NBER_RECESSIONS)
    assert rec.sum() == 9 + 9 + 19  # months of the 1990-91, 2001 and 2007-09 recessions


def test_select_filters():
    df = synthetic()
    df["año"] = df["date"].dt.year
    assert len(G.select(df, grp="a")) == (df["grp"] == "a").sum()
    assert len(G.select(df, grp=["a", "b"], año=range(1999, 2001))) == len(df)
    with pytest.raises(KeyError):
        G.select(df, nope=1)
