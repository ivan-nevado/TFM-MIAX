"""Per-firm explanation and "what would have to change" (relval.explain.firm, levers,
counterfactual). Synthetic data only, so they run without the licensed files."""

from __future__ import annotations

import itertools
import math

import numpy as np
import pandas as pd
import pytest

from relval.data.schemas import ALL_ITEMS
from relval.explain.counterfactual import _crossing
from relval.explain.firm import CONCEPT_OF, exp_shapley, explain
from relval.explain.levers import LEVERS, apply_lever, interest_rate, lever_ranges, tax_rate
from relval.features.accounting import compute_accounting_features
from relval.features.registry import DUPLICATE_PAIRS, FEATURES


# ---- exact Shapley allocation in units of multiple --------------------------------------------
def brute_force(phi: np.ndarray, base: float) -> np.ndarray:
    n = len(phi)
    out = np.zeros(n)
    for perm in itertools.permutations(range(n)):
        s = base
        for j in perm:
            out[j] += math.exp(s + phi[j]) - math.exp(s)
            s += phi[j]
    return out / math.factorial(n)


@pytest.mark.parametrize("n", [1, 2, 3, 4, 6])
def test_exp_shapley_equals_the_average_over_every_order(n):
    rng = np.random.default_rng(n)
    phi, base = rng.normal(0, 0.5, n), rng.normal(0.5, 0.3)
    assert np.allclose(exp_shapley(phi, base), brute_force(phi, base), atol=1e-12)


def test_exp_shapley_adds_up_keeps_signs_and_ignores_null_inputs():
    rng = np.random.default_rng(0)
    phi = rng.normal(0, 0.2, 97)
    phi[::4] = 0.0
    base = 0.7
    c = exp_shapley(phi, base)
    assert abs(c.sum() - (math.exp(base + phi.sum()) - math.exp(base))) < 1e-10
    assert (np.sign(c) == np.sign(phi)).all()
    assert (c[::4] == 0).all()
    # symmetry: two inputs with the same phi get the same amount
    phi2 = phi.copy()
    phi2[1] = phi2[2] = 0.3
    c2 = exp_shapley(phi2, base)
    assert abs(c2[1] - c2[2]) < 1e-12


def test_exp_shapley_with_one_input_is_the_plain_difference():
    assert exp_shapley(np.array([0.4]), 1.0)[0] == pytest.approx(math.exp(1.4) - math.exp(1.0))


# ---- explanation of one firm-month ------------------------------------------------------------
def synthetic_explanation(target: str):
    rng = np.random.default_rng(1)
    phi = pd.Series(rng.normal(0, 0.05, len(FEATURES)), index=FEATURES)
    base = 0.9
    shap_row = pd.concat([phi, pd.Series({"base_value": base})])
    yhat = base + phi.sum()
    panel = pd.Series({f: rng.normal() for f in FEATURES})
    panel["industry"] = 12.0
    panel["B"], panel["A"], panel["S"], panel["D"] = 100.0, 300.0, 250.0, 80.0
    scale = {"lnm2b": panel["B"], "lnv2a": panel["A"], "lnv2s": panel["S"]}[target]
    Mhat = math.exp(yhat) * scale - (0.0 if target == "lnm2b" else panel["D"])
    pred = pd.Series({"id": "X", "date": pd.Timestamp("2019-12-31"), "y": yhat + 0.1, "yhat": yhat,
                      "M": Mhat * 1.2, "Mhat": Mhat, "eps": 1 / 1.2 - 1})  # fmt: skip
    month = pd.DataFrame({f: rng.normal(size=50) for f in FEATURES})
    return explain(shap_row, pred, panel, target, month_inputs=month)


@pytest.mark.parametrize("target", ["lnm2b", "lnv2a", "lnv2s"])
def test_explanation_adds_up_in_logs_multiple_and_value(target):
    e = synthetic_explanation(target)
    errs = e.check(tol=1e-9)
    assert errs["sign"] == 0
    cats = e.by_group("category")
    assert cats["contrib_multiple"].sum() == pytest.approx(e.predicted_multiple - e.base_multiple)
    assert np.allclose(cats["factor"], np.exp(cats["phi_log"]))
    wf = e.waterfall(n=5)
    contrib = wf.loc[wf["kind"] == "contribution", "value"].sum()
    assert wf.iloc[0]["value"] + contrib == pytest.approx(e.predicted_multiple)
    assert e.table["month_percentile"].drop(index=FEATURES.index("industry")).between(0, 1).all()


def test_duplicate_pairs_are_one_concept():
    for a, b in DUPLICATE_PAIRS:
        assert CONCEPT_OF[a] == CONCEPT_OF[b]
    assert len(set(CONCEPT_OF.values())) == len(FEATURES) - len(DUPLICATE_PAIRS)


# ---- levers -----------------------------------------------------------------------------------
def record(**over) -> pd.DataFrame:
    items = {
        "at": 1000.0, "act": 400.0, "lct": 200.0, "lt": 600.0, "che": 150.0, "invt": 80.0, "rect": 120.0,
        "ap": 70.0, "ppent": 450.0, "dltt": 250.0, "dlc": 50.0, "pstk": 0.0, "ceq": 400.0, "txditc": 10.0,
        "mib": 0.0, "sale": 900.0, "cogs": 500.0, "xsga": 250.0, "xrd": 20.0, "xint": 15.0, "ebit": 110.0,
        "dp": 40.0, "pi": 95.0, "txt": 20.0, "ib": 75.0, "prefdiv": 0.0, "ibadj": 75.0, "ocf": 130.0,
        "capx": 60.0, "dv": 20.0, "mii": 0.0, "nopi": 0.0, "spi": 0.0, "oibdp": 150.0,
    }  # fmt: skip
    items.update(over)
    rec = {
        "id": "X",
        "datadate": pd.Timestamp("2019-09-30"),
        "pm": 0,
        "origen": "final",
        "fuente": "quarterly",
    }
    rec.update(items)
    rec.update({f"l_{k}": v * 0.95 for k, v in items.items()})
    return pd.DataFrame([rec])[
        ["id", "datadate", "pm", "origen", "fuente", *ALL_ITEMS, *[f"l_{c}" for c in ALL_ITEMS]]
    ]


def peers() -> pd.DataFrame:
    rng = np.random.default_rng(3)
    n = 40
    return pd.DataFrame({
        "opmad_wr": rng.uniform(0.0, 0.25, n), "salesgrowth_an": rng.uniform(-0.1, 0.3, n),
        "debt_at_wr": rng.uniform(0.1, 0.5, n), "acc_che": rng.uniform(20, 200, n), "acc_at": np.full(n, 1000.0),
        "acc_rect": rng.uniform(50, 200, n), "acc_invt": rng.uniform(20, 150, n), "acc_sale": np.full(n, 900.0),
    })  # fmt: skip


def features(rec: pd.DataFrame) -> pd.DataFrame:
    return compute_accounting_features(
        rec.copy(), pd.Series([False] * len(rec)), {"opcost_from_ebitda": True}
    )


def test_margin_lever_sets_the_ebit_margin_and_carries_it_to_net_income():
    rec = record()
    base = rec.iloc[0]
    out = apply_lever(rec.copy(), "margin", np.array([0.15]), base)
    d_ebit = 0.15 * 900.0 - 110.0
    assert out["ebit"].iloc[0] / out["sale"].iloc[0] == pytest.approx(0.15)
    assert out["cogs"].iloc[0] + out["xsga"].iloc[0] == pytest.approx(750.0 - d_ebit)
    assert out["ib"].iloc[0] == pytest.approx(75.0 + (1 - tax_rate(base)) * d_ebit)
    assert out["at"].iloc[0] == 1000.0  # the balance sheet is not touched


def test_sales_lever_keeps_the_operating_margin():
    rec = record()
    out = apply_lever(rec.copy(), "sales", np.array([0.10]), rec.iloc[0])
    assert out["sale"].iloc[0] / rec["l_sale"].iloc[0] - 1 == pytest.approx(0.10)
    assert out["ebit"].iloc[0] / out["sale"].iloc[0] == pytest.approx(110.0 / 900.0)


def test_deleverage_uses_cash_keeps_equity_and_lowers_interest():
    rec = record()
    base = rec.iloc[0]
    out = apply_lever(rec.copy(), "deleverage", np.array([60.0]), base).iloc[0]
    assert out["dltt"] + out["dlc"] == pytest.approx(300.0 - 60.0)
    assert out["che"] == pytest.approx(150.0 - 60.0)
    assert out["at"] - out["lt"] == pytest.approx(1000.0 - 600.0)  # equity unchanged
    assert out["xint"] == pytest.approx(15.0 - interest_rate(base) * 60.0)
    f0, f1 = (
        features(rec).iloc[0],
        features(apply_lever(rec.copy(), "deleverage", np.array([60.0]), base)).iloc[0],
    )
    assert f1["debt_at_wr"] < f0["debt_at_wr"] and f1["book"] == pytest.approx(f0["book"])


def test_working_capital_lever_moves_cash_not_assets():
    rec = record()
    out = apply_lever(rec.copy(), "working_capital", np.array([0.2]), rec.iloc[0]).iloc[0]
    assert out["rect"] + out["invt"] == pytest.approx(0.8 * 200.0)
    assert out["che"] == pytest.approx(150.0 + 40.0)
    assert out["at"] == 1000.0 and out["act"] == 400.0


def test_ranges_respect_cash_debt_and_caps():
    rec = record().iloc[0]
    r = lever_ranges(rec, peers())
    assert set(r) == set(LEVERS)
    assert 0 <= r["deleverage"].high <= min(300.0, 150.0)
    assert r["margin"].high - r["margin"].current <= 0.10 + 1e-12
    assert r["working_capital"].high <= 0.5 and r["working_capital"].low >= -0.5
    no_cash = lever_ranges(record(che=0.0).iloc[0], peers())
    assert no_cash["deleverage"].high == 0.0  # no cash, no repayment
    for lv in LEVERS:
        assert r[lv].value(0.0) == pytest.approx(r[lv].current)
        assert r[lv].value(1.0) == pytest.approx(r[lv].high) and r[lv].value(-1.0) == pytest.approx(r[lv].low)


def test_crossing_finds_the_bracket_closest_to_zero():
    s = np.linspace(-1, 1, 21)
    gap = s - 0.33  # negative at 0, crosses at 0.33
    a, b = _crossing(s, gap)
    assert a <= 0.33 <= b and b - a == pytest.approx(0.1)
    assert _crossing(s, np.full(21, -1.0)) is None
