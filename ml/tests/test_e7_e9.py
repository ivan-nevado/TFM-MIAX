"""Tests of extensions E7 (XGBoost), E8 (dense network) and E9 (recurrent network). Synthetic data
only. XGBoost and PyTorch are optional installs: the tests skip where they are missing."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from relval.config import load_config
from relval.experiments import compare, registry
from relval.features.registry import FEATURES
from relval.models import rnn
from relval.models.runner import _run_block, run_month
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks, roles
from relval.targets.multiples import target_values

ROOT = Path(__file__).resolve().parents[2]
GBM = {
    "params": {"objective": "regression", "learning_rate": 0.1, "num_leaves": 31, "min_data_in_leaf": 20},
    "num_boost_round": 300, "early_stopping_rounds": 20, "deterministic": True, "min_train_rows": 40,
    "industry_categorical": True,
}  # fmt: skip
SMALL_NET = {"lr": 0.005, "batch_size": 64, "max_epochs": 200, "patience": 25,
             "grid": [{"hidden": [16], "dropout": 0.0, "weight_decay": 1e-4}]}  # fmt: skip
CFG = {
    "splits": {"n_blocks": 5}, "gbm": GBM, "benchmarks": {"ind_min_firms": 5},
    "xgboost": {"n_estimators": 300, "early_stopping_rounds": 20},
    "mlp": SMALL_NET,
    "rnn": {**SMALL_NET, "steps": 4, "stride": 3, "grid": [{"hidden": 8, "dropout": 0.0, "weight_decay": 1e-4}]},
}  # fmt: skip
MODELS = ["XGB_lnm2b", "MLP_lnm2b", "LSTM_lnm2b"]


def _need(model: str) -> None:
    pytest.importorskip("xgboost" if model.startswith("XGB") else "torch")


def _month(n: int = 300, seed: int = 0) -> pd.DataFrame:
    """One month whose targets depend on two inputs, with gaps in the inputs and in the industry."""
    rng = np.random.default_rng(seed)
    df = pd.DataFrame(rng.normal(size=(n, len(FEATURES))), columns=FEATURES)
    df.loc[rng.random(n) < 0.2, FEATURES[3]] = np.nan
    df["industry"] = rng.integers(1, 8, n).astype(float)
    df.loc[rng.random(n) < 0.1, "industry"] = np.nan
    df["id"] = [f"F{k:04d}" for k in range(n)]
    df["date"] = pd.Timestamp("2019-06-30")
    df["origen"] = "final"
    signal = 0.6 * df[FEATURES[0]] - 0.4 * df[FEATURES[1]] + rng.normal(0, 0.2, n)
    for t in ("lnm2b", "lnv2a", "lnv2s"):
        df[t] = signal
    df["B"], df["A"], df["S"], df["D"] = 50.0, 80.0, 60.0, 10.0
    df["M"] = np.exp(signal) * df["B"]
    return df


def _history(month: pd.DataFrame, lags: list[int], seed: int = 5) -> dict:
    """Past months of the inputs of the same firms (frames hold the id and the inputs only)."""
    rng = np.random.default_rng(seed)
    out = {}
    for lag in lags:
        h = month[rnn.history_columns()].copy()
        h[rnn.NUMERIC] = h[rnn.NUMERIC] + rng.normal(0, 0.1, (len(h), len(rnn.NUMERIC)))
        out[lag] = h
    return out


def _block(model: str, month: pd.DataFrame, k: int, ctx: dict | None = None):
    df = add_blocks(month, 7, 5)
    return _run_block(SPECS[model], df, target_values(df, "lnm2b"), k, CFG, 7, ctx or {})


# ---- no test label ever reaches a model ---------------------------------------------------------
@pytest.mark.parametrize("model", MODELS)
def test_test_labels_never_change_the_prediction(model):
    _need(model)
    month = _month()
    ctx = {"seq_history": _history(month, [3, 6, 9])} if model.startswith("LSTM") else {}
    base, _, _ = _block(model, month, 0, ctx)
    df = add_blocks(month, 7, 5)
    _, _, test = roles(df["block"].to_numpy(), 0, 5)
    tampered = df.copy()
    tampered.loc[test, ["lnm2b", "lnv2a", "lnv2s", "M"]] *= 10.0  # only the test block's labels change
    again, _, _ = _block(model, tampered.drop(columns="block"), 0, ctx)
    assert np.allclose(base["yhat"].to_numpy(), again["yhat"].to_numpy())


@pytest.mark.parametrize("model", MODELS)
def test_models_predict_every_firm_once_learn_and_repeat(model):
    _need(model)
    month = _month()
    ctx = {"seq_history": _history(month, [3, 6, 9])} if model.startswith("LSTM") else {}
    res = run_month(SPECS[model], month, CFG, 3, ctx)
    assert len(res.pred) == len(month) and res.pred["id"].is_unique
    assert np.corrcoef(res.pred["yhat"], res.pred["y"])[0, 1] > 0.6  # the models learn the synthetic signal
    again = run_month(SPECS[model], month, CFG, 3, ctx)
    assert np.array_equal(res.pred["yhat"].to_numpy(), again.pred["yhat"].to_numpy())  # same seed, same model
    other = run_month(SPECS[model], month, CFG, 4, ctx)
    assert not np.array_equal(res.pred["yhat"].to_numpy(), other.pred["yhat"].to_numpy())


def test_models_are_extension_models_the_replication_never_trains():
    from relval.models.specs import models_in_groups
    from relval.pipelines.cli import GROUP_ORDER

    for t in ("lnm2b", "lnv2a", "lnv2s"):
        for prefix in ("XGB", "MLP", "LSTM"):
            assert SPECS[f"{prefix}_{t}"].group == "extension"
    assert not {"XGB_lnm2b", "MLP_lnm2b", "LSTM_lnm2b"} & set(models_in_groups(GROUP_ORDER))


# ---- E7: XGBoost inputs ------------------------------------------------------------------------
def test_xgboost_industry_is_a_fixed_category_set_and_gaps_are_allowed():
    pytest.importorskip("xgboost")
    from relval.models.xgb import FF49, _frame, fit_predict_xgboost

    X = np.array([[1.0, 5.0], [2.0, np.nan], [3.0, 49.0], [4.0, 60.0]])  # 60: not a FF49 code
    df = _frame(X, ["a", "industry"], "industry")
    assert list(df["industry"].cat.categories) == FF49
    assert df["industry"].isna().tolist() == [False, True, False, True]  # a gap and an unknown code are gaps
    rng = np.random.default_rng(0)
    n = 200
    X = np.column_stack([rng.normal(size=n), rng.integers(1, 9, n).astype(float)])
    X[::7, 1] = np.nan
    y = X[:, 0] + rng.normal(0, 0.1, n)
    train, val, test = np.zeros(n, bool), np.zeros(n, bool), np.zeros(n, bool)
    train[:120], val[120:160], test[160:] = True, True, True
    X[test, 1] = 47.0  # a category the training block never saw
    yhat, trees = fit_predict_xgboost(X, y, ["a", "industry"], "industry", train, val, test,
                                      {"n_estimators": 200, "early_stopping_rounds": 10, "min_child_weight": 5,
                                       "max_leaves": 15, "max_depth": 0, "grow_policy": "lossguide",
                                       "learning_rate": 0.1, "reg_lambda": 0.0, "max_bin": 255,
                                       "tree_method": "hist"}, 1)  # fmt: skip
    assert np.isfinite(yhat).all() and trees >= 1


# ---- E8 / E9: preparation uses the training block only ------------------------------------------
def test_sequence_inputs_are_aligned_by_firm_and_month_and_hold_inputs_only():
    month = _month(6)
    lag3 = month.iloc[[1, 2, 4]][rnn.history_columns()].copy()  # firms F0001, F0002, F0004 existed
    lag3[rnn.NUMERIC] = 100.0
    lags = [6, 3, 0]
    X, present = rnn.build_sequences(month, {3: lag3, 6: None}, lags)
    assert X.shape == (6, 3, len(rnn.NUMERIC))
    assert present[:, 2].all() and present[:, 1].tolist() == [False, True, True, False, True, False]
    assert not present[:, 0].any() and np.isnan(X[:, 0]).all()  # a missing month is all gaps
    assert (X[[1, 2, 4], 1] == 100.0).all() and np.isnan(X[[0, 3, 5], 1]).all()
    assert np.allclose(X[:, 2], month[rnn.NUMERIC].to_numpy(), equal_nan=True)
    cols = set(rnn.history_columns())
    assert cols == {"id", *rnn.NUMERIC}
    assert not cols & {
        "M",
        "B",
        "A",
        "S",
        "D",
        "lnm2b",
        "lnv2a",
        "lnv2s",
        "date",
        "origen",
    }  # no target, price or value


def test_sequence_statistics_come_from_the_training_firms_only():
    month = _month(200)
    X, present = rnn.build_sequences(month, _history(month, [3, 6, 9]), rnn.lags({"steps": 4, "stride": 3}))
    train = np.zeros(200, bool)
    train[:120] = True
    Z, _ = rnn.prepare(X, present, month["industry"].to_numpy(), train, (0.01, 0.99))
    X2 = X.copy()
    X2[150:] = 1e6  # test firms with absurd inputs
    Z2, _ = rnn.prepare(X2, present, month["industry"].to_numpy(), train, (0.01, 0.99))
    assert np.allclose(Z[:120], Z2[:120])  # the training firms' inputs do not move
    assert np.isfinite(Z2).all()


def test_rnn_config_is_validated():
    assert rnn.lags({"steps": 8, "stride": 3}) == [21, 18, 15, 12, 9, 6, 3, 0]
    assert rnn.rnn_cfg({})["steps"] == 8
    with pytest.raises(ValueError):
        rnn.rnn_cfg({"rnn": {"cell": "transformer"}})


# ---- the experiment configs ---------------------------------------------------------------------
def test_e7_e9_configs_are_valid_and_compare_with_the_right_references():
    exps = {e.id: e for e in registry.discover(ROOT)}
    tuned = load_config("experiments/e6_gbm_tuned.yaml", root=ROOT)
    for eid, prefix in (("e7_xgboost", "XGB"), ("e8_mlp", "MLP"), ("e9_lstm", "LSTM")):
        e = exps[eid]
        assert len(e.cfg.seeds) == 5 and e.cfg.run_name == f"experiments/{eid}"
        assert e.models == [f"{prefix}_{t}" for t in ("lnm2b", "lnv2a", "lnv2s")]
        assert e.cfg.get("experiment.search_months") == tuned.get("experiment.search_months")
        assert e.cfg.get("experiment.hypothesis") and e.cfg.get("experiment.reading_rule")
        assert "experiments/e6_gbm_tuned_5s" in e.cfg.get("experiment.extra_baselines")
    assert exps["e9_lstm"].baseline_models("LSTM_lnv2a") == ["ML_lnv2a", "MLP_lnv2a"]
    base = load_config("replication.yaml", root=ROOT)
    pairs = compare.comparison_pairs(exps["e9_lstm"], base)
    runs = {(c.run_name, b.split("_")[0]) for c, _, b, _ in pairs}
    assert ("experiments/e8_mlp", "MLP") in runs  # LSTM against the dense network, same seed
    assert ("experiments/e6_gbm_tuned_5s", "ML") in runs and ("experiments/e1_l1_5s", "ML") in runs
    # (the pair LSTM vs replication/MLP_* is also listed; the replication has no MLP_* predictions, so
    # `relval compare` logs "predictions missing" and skips it)
    # MLP is compared with the three GBMs only, never with itself
    mlp_pairs = {
        (c.run_name, b) for c, m, b, _ in compare.comparison_pairs(exps["e8_mlp"], base) if m == "MLP_lnm2b"
    }
    assert mlp_pairs == {("replication", "ML_lnm2b"), ("experiments/e1_l1_5s", "ML_lnm2b"),
                         ("experiments/e6_gbm_tuned_5s", "ML_lnm2b")}  # fmt: skip
