"""Tests of the tuned networks trained on many months (E8b, E9b). Synthetic data only. The leak tests
matter most: a long window makes it easy to train on the firm being valued."""

from __future__ import annotations

import copy
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from relval.config import load_config
from relval.experiments import tune_nn
from relval.features.registry import FEATURES
from relval.models import nn_pool as nnp
from relval.splits.blocks import add_blocks

ROOT = Path(__file__).resolve().parents[2]
DATE = pd.Timestamp("2019-06-30")
FAST = {"max_steps": 60, "eval_every": 10, "patience": 6}


def _sample(n: int = 150, months: int = 10) -> pd.DataFrame:
    rng = np.random.default_rng(0)
    out = []
    for d in pd.date_range(end=DATE, periods=months, freq="ME"):
        f = pd.DataFrame(rng.normal(size=(n, len(FEATURES))), columns=FEATURES)
        f["industry"] = rng.integers(1, 8, n).astype(float)
        f.iloc[::9, 3] = np.nan
        f["id"], f["date"] = [f"F{i:04d}" for i in range(n)], d
        for t in ("lnm2b", "lnv2a", "lnv2s"):
            f[t] = 0.6 * f[FEATURES[0]] - 0.4 * f[FEATURES[1]]
        f["B"], f["A"], f["S"], f["D"] = 50.0, 80.0, 60.0, 10.0
        f["M"] = np.exp(f["lnm2b"]) * 50.0
        out.append(f)
    return pd.concat(out, ignore_index=True)


def _setup():
    s = _sample()
    return nnp.build_panel(s, ["lnm2b"]), add_blocks(s[s["date"] == DATE], 7)["block"].to_numpy()


def _c(kind: str, **kw) -> dict:
    return {
        **tune_nn.BASE[kind],
        "window": 8,
        "hidden": 16,
        "align": True,
        "finetune": True,
        "decay": 0.95,
        **kw,
    }


def test_no_row_of_a_test_or_validation_firm_trains_in_any_month():
    p, blocks = _setup()
    t = nnp.month_code(DATE)
    lo, hi = p.bounds(t, t)
    for k in range(5):
        rows = nnp.training_rows(p, t, blocks, k, "lnm2b", 8)
        held = p.firm[lo:hi][np.isin(blocks, [k, (k + 1) % 5])]
        assert not set(p.firm[rows]) & set(held)
        assert p.month[rows].max() == t and p.month[rows].min() == t - 7  # never the future


@pytest.mark.parametrize("kind", ["mlp", "lstm"])
def test_labels_of_the_test_firms_never_matter_in_any_month(kind):
    pytest.importorskip("torch")
    p, blocks = _setup()
    t = nnp.month_code(DATE)
    lo, hi = p.bounds(t, t)
    base = nnp.fit_predict_pool(p, DATE, blocks, 0, "lnm2b", kind, _c(kind), 1, budget=FAST)
    q = copy.deepcopy(p)
    test_firms = p.firm[lo:hi][blocks == 0]
    q.y["lnm2b"][np.isin(p.firm, test_firms)] += 50.0  # every month, past ones included
    again = nnp.fit_predict_pool(q, DATE, blocks, 0, "lnm2b", kind, _c(kind), 1, budget=FAST)
    assert np.array_equal(base["yhat"], again["yhat"])
    # nor does anything about other test firms' inputs move the prediction of the first one
    if kind == "mlp":
        q = copy.deepcopy(p)
        q.X[lo:hi][np.flatnonzero(blocks == 0)[1:]] = 1e6
        moved = nnp.fit_predict_pool(q, DATE, blocks, 0, "lnm2b", kind, _c(kind), 1, budget=FAST)
        assert np.isclose(base["yhat"][0], moved["yhat"][0])


@pytest.mark.parametrize("kind", ["mlp", "lstm"])
def test_search_role_returns_validation_firms_only_and_the_network_learns(kind):
    pytest.importorskip("torch")
    p, blocks = _setup()
    r = nnp.fit_predict_pool(p, DATE, blocks, 0, "lnm2b", kind, _c(kind, skip=True, lr=0.003), 1, role="val",
                             budget={"max_steps": 400, "eval_every": 20, "patience": 10})  # fmt: skip
    assert (blocks[r["rows"]] == 1).all()  # block k + 1; the test block is never predicted in the search
    lo, _ = p.bounds(nnp.month_code(DATE), nnp.month_code(DATE))
    assert np.corrcoef(r["yhat"], p.y["lnm2b"][lo + r["rows"]])[0, 1] > 0.6


def test_history_points_to_the_same_firm_the_right_months_back():
    p, _ = _setup()
    for k in (1, 2, 3):
        ok = p.hist[:, k] >= 0
        assert ok.any() and (p.firm[p.hist[ok, k]] == p.firm[ok]).all()
        assert (p.month[ok] - p.month[p.hist[ok, k]] == 3 * k).all()


@pytest.mark.parametrize("how", ["winsor", "rank"])
def test_input_statistics_use_training_rows_only(how):
    X = np.random.default_rng(1).normal(size=(200, 4)).astype(np.float32)
    X[::7, 2] = np.nan
    fit = np.arange(200) < 120
    a = nnp.scale_inputs(X, fit, how)
    Y = X.copy()
    Y[~fit] = 1e9
    b = nnp.scale_inputs(Y, fit, how)
    assert np.array_equal(a[fit], b[fit][:, : a.shape[1]]) and np.isfinite(b).all() and np.abs(b).max() < 50


def test_search_configs_have_the_gbm_budget_and_months():
    gbm = load_config("experiments/e6_tune.yaml", root=ROOT)["tuning"]
    for f, kind in (("e8_mlp_tune", "mlp"), ("e9_lstm_tune", "lstm")):
        tc = load_config(f"experiments/{f}.yaml", root=ROOT)["tuning"]
        configs = tune_nn.sample_configs(kind, tc["n_configs"], tc["seed"], tc["space"])
        assert len(configs) == 32 == gbm["n_configs"] + 2 and tc["months"] == gbm["months"]
        assert configs == tune_nn.sample_configs(kind, 32, tc["seed"], tc["space"])


def test_training_takes_the_settings_of_the_search_and_predicts_every_firm_once(tmp_path):
    pytest.importorskip("torch")
    import yaml

    from relval.models.runner import run_month
    from relval.models.specs import SPECS

    cfg = load_config("experiments/e8_mlp_tuned.yaml", root=ROOT)
    cfg.data["paths"] = {**(cfg.data.get("paths") or {}), "reports": str(tmp_path)}
    with pytest.raises(SystemExit):
        nnp.resolve_params(cfg)  # the search has not run
    f = tmp_path / "experiments" / "e8_mlp_tune" / "chosen.yaml"
    f.parent.mkdir(parents=True)
    f.write_text(yaml.safe_dump({"nn_pool": {"params_by_target": {"lnm2b": _c("mlp", window=2)}}}))
    nnp.resolve_params(cfg)
    s = _sample(months=2)
    month = s[s["date"] == DATE]
    ctx = {"panel": nnp.build_panel(s, ["lnm2b"])}
    pred = run_month(SPECS["MLPT_lnm2b"], month, cfg.data, 3, ctx).pred
    assert len(pred) == len(month) and pred["id"].is_unique
    truth = pred.merge(month[["id", "lnm2b"]], on="id")
    assert np.allclose(truth["y"], truth["lnm2b"])  # predictions sit on the right firm
    assert np.corrcoef(pred["yhat"], pred["y"])[0, 1] > 0.6
