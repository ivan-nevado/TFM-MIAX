"""Tests of extensions E5 (GBM + LASSO), E6 (hyperparameters on validation, CatBoost) and of the
comparison rule. Synthetic data only."""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import yaml

from relval.config import load_config
from relval.experiments import compare, registry, tune
from relval.features.registry import FEATURES
from relval.models.blend import choose_weight, lasso_design_imputed, offline_blend, validation_scores
from relval.models.gbm import fit_gbm, gbm_cfg_for
from relval.models.runner import PRED_COLUMNS, _run_block, run_month
from relval.models.specs import SPECS
from relval.pipelines import cli
from relval.splits.blocks import add_blocks, roles
from relval.targets.multiples import target_values

ROOT = Path(__file__).resolve().parents[2]
GBM = {
    "params": {"objective": "regression", "learning_rate": 0.1, "num_leaves": 31, "min_data_in_leaf": 20},
    "num_boost_round": 300, "early_stopping_rounds": 20, "deterministic": True, "min_train_rows": 40,
    "industry_categorical": True,
}  # fmt: skip
CFG = {"splits": {"n_blocks": 5}, "gbm": GBM, "benchmarks": {"ind_min_firms": 5, "lasso_n_alphas": 20}}


def _month(n: int = 400, seed: int = 0) -> pd.DataFrame:
    """One month whose targets depend on two inputs, with gaps in the inputs."""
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


# ---- E5: offline blend ----------------------------------------------------------------------
def _preds(name: str, yhat: np.ndarray, blocks: np.ndarray) -> pd.DataFrame:
    n = len(yhat)
    return pd.DataFrame({
        "model": name, "target": "lnm2b", "id": [f"F{k}" for k in range(n)], "date": pd.Timestamp("2019-01-31"),
        "block": blocks, "seed": 1, "y": 0.0, "yhat": yhat, "M": 100.0, "Mhat": 0.0, "eps": 0.0,
        "n_train": 60.0, "train_mean_y": 0.1, "train_mean_M": 90.0, "best_iteration": 10.0,
    })  # fmt: skip


def test_offline_blend_averages_logs_and_recomputes_the_error():
    blocks = np.arange(6) % 5
    a, b = _preds("A", np.full(6, 1.0), blocks), _preds("B", np.full(6, 0.0), blocks)
    scale = pd.DataFrame({"id": a["id"], "date": a["date"], "B": 50.0, "A": 80.0, "S": 60.0, "D": 10.0})
    out = offline_blend(a, b, 0.5, scale, "BLEND", "lnm2b")
    assert np.allclose(out["yhat"], 0.5)
    assert np.allclose(out["Mhat"], np.exp(0.5) * 50.0)
    assert np.allclose(out["eps"], np.exp(0.5) * 50.0 / 100.0 - 1)
    assert (out["best_iteration"] == 0.5).all() and set(PRED_COLUMNS) <= set(out.columns)


def test_offline_blend_refuses_components_from_different_blocks():
    a = _preds("A", np.ones(5), np.arange(5))
    b = _preds("B", np.zeros(5), (np.arange(5) + 1) % 5)
    scale = pd.DataFrame({"id": a["id"], "date": a["date"], "B": 1.0, "A": 1.0, "S": 1.0, "D": 0.0})
    with pytest.raises(ValueError, match="same blocks"):
        offline_blend(a, b, 0.5, scale, "BLEND", "lnm2b")


# ---- E5: one weight per target, chosen on validation ----------------------------------------------
def _val(gbm_err: np.ndarray, lasso_err: np.ndarray) -> pd.DataFrame:
    n = len(gbm_err)
    y = np.linspace(-1, 1, n)
    return pd.DataFrame({"date": np.repeat(pd.date_range("2000-01-31", periods=4, freq="ME"), n // 4),
                         "y": y, "gbm": y + gbm_err, "lasso": y + lasso_err, "M": np.exp(y) * 50.0,
                         "B": 50.0, "A": 80.0, "S": 60.0, "D": 10.0})  # fmt: skip


def test_weight_is_chosen_on_validation_and_falls_back_to_the_gbm():
    noise = 0.3 * np.sin(np.arange(200) * 1.7)
    grid = np.linspace(0, 1, 21)
    assert choose_weight(validation_scores(_val(noise * 0, noise), "lnm2b", grid)) == 1.0
    assert choose_weight(validation_scores(_val(noise, noise * 0), "lnm2b", grid)) == 0.0
    w = choose_weight(validation_scores(_val(noise, -noise), "lnm2b", grid))
    assert abs(w - 0.5) < 1e-9  # opposite errors cancel at equal weights
    # a useless LASSO (same error as the GBM): tie -> the GBM alone
    assert choose_weight(validation_scores(_val(noise, noise), "lnm2b", grid)) == 1.0


def test_lasso_design_uses_training_statistics_only_and_has_no_gaps():
    X = np.array([[1.0, np.nan], [2.0, 5.0], [3.0, 6.0], [1000.0, np.nan]])
    train = np.array([True, True, True, False])
    Z = lasso_design_imputed(X, np.array([1.0, 1.0, 2.0, np.nan]), train, (0.0, 1.0))
    assert np.isfinite(Z).all()
    # the test row's outlier is clipped to the training maximum (3), so it equals row 3 in that input
    Z2 = lasso_design_imputed(X[:, :1], np.ones(4), train, (0.0, 1.0))
    assert np.isclose(Z2[3, 0], Z2[2, 0])


def _block(model: str, month: pd.DataFrame, k: int):
    df = add_blocks(month, 7, 5)
    return _run_block(SPECS[model], df, target_values(df, "lnm2b"), k, CFG, 7, {})


@pytest.mark.parametrize("model", ["LASSOALL_lnm2b", "CB_lnm2b"])
def test_test_labels_never_change_the_prediction(model):
    if model.startswith("CB_"):
        pytest.importorskip("catboost")
    month = _month()
    base, _, saved = _block(model, month, 0)
    df = add_blocks(month, 7, 5)
    _, _, test = roles(df["block"].to_numpy(), 0, 5)
    tampered = df.copy()
    tampered.loc[test, ["lnm2b", "lnv2a", "lnv2s"]] += 10.0  # only the test block's labels change
    again, _, saved2 = _block(model, tampered.drop(columns="block"), 0)
    assert np.allclose(base["yhat"].to_numpy(), again["yhat"].to_numpy())
    if saved:  # the stored components (GBM and LASSO, validation and test) do not move either
        p1, p2 = saved["parts"], saved2["parts"]
        assert np.allclose(p1[["gbm", "lasso"]].to_numpy(), p2[["gbm", "lasso"]].to_numpy())


@pytest.mark.parametrize("model", ["LASSOALL_lnm2b", "CB_lnm2b"])
def test_new_models_predict_every_firm_once(model):
    if model.startswith("CB_"):
        pytest.importorskip("catboost")
    month = _month(300)
    res = run_month(SPECS[model], month, CFG, 3)
    assert len(res.pred) == len(month) and res.pred["id"].is_unique
    if model.startswith("LASSOALL"):
        p = res.parts
        assert set(p["role"]) == {"validation", "test"}
        assert p.loc[p.role == "test", "id"].is_unique and p.loc[p.role == "validation", "id"].is_unique
        assert len(p[p.role == "validation"]) == len(month)  # every firm is a validation firm once
    corr = np.corrcoef(res.pred["yhat"], res.pred["y"])[0, 1]
    assert corr > 0.6  # the models learn the synthetic signal


@pytest.mark.parametrize("model", ["BLEND_NM_lnm2b", "GBMLASSO_lnm2b"])
def test_blend_models_cannot_be_trained(model):
    df = add_blocks(_month(100), 1, 5)
    with pytest.raises(ValueError, match="relval blend"):
        _run_block(SPECS[model], df, target_values(df, "lnm2b"), 0, CFG, 1, {})


# ---- E6a: hyperparameters ------------------------------------------------------------------------
def test_params_by_target_reach_lightgbm_only_for_that_target():
    gbm = {**GBM, "params_by_target": {"lnv2s": {"num_leaves": 7, "bagging_fraction": 0.7,
                                                  "early_stopping_rounds": 100}}}  # fmt: skip
    assert gbm_cfg_for(gbm, "lnm2b")["params"]["num_leaves"] == 31
    v2s = gbm_cfg_for(gbm, "lnv2s")
    assert v2s["params"]["num_leaves"] == 7 and v2s["params"]["bagging_freq"] == 1
    assert v2s["early_stopping_rounds"] == 100 and "early_stopping_rounds" not in v2s["params"]
    rng = np.random.default_rng(0)
    X, y = rng.normal(size=(200, 3)), rng.normal(size=200)
    fit = fit_gbm(X[:150], y[:150], X[150:], y[150:], ["a", "b", "c"], v2s, 1)
    assert int(fit.booster.params["num_leaves"]) == 7


def test_search_is_reproducible_and_starts_with_the_paper_l2_and_l1():
    a, b = tune.sample_configs(GBM, 30, 5), tune.sample_configs(GBM, 30, 5)
    assert a == b and len(a) == 32
    assert a[0] == tune.paper_config(GBM, "regression") and a[1] == tune.paper_config(GBM, "regression_l1")
    assert len({tuple(sorted(c.items())) for c in a}) == 32
    l1 = tune.gbm_cfg_with(GBM, a[1])["params"]
    assert l1["objective"] == "regression_l1" and l1["metric"] == "l1"  # early stopping on the same loss
    assert tune.gbm_cfg_with(GBM, a[0])["params"]["metric"] == "l2"
    months = tune.search_months(pd.date_range("1990-01-31", periods=360, freq="ME"), 10, 5)
    assert len(months) == 36 and months[0] == pd.Timestamp("1990-06-30")


def test_search_config_fixes_the_space_and_the_months():
    cfg = load_config(ROOT / "ml" / "configs" / "experiments" / "e6_tune.yaml", root=ROOT)
    t = tune.tune_cfg(cfg.data)
    assert t["space"]["objective"] == ["regression", "regression_l1"]
    dates = pd.date_range("1990-01-31", periods=360, freq="ME")
    fixed = [pd.Timestamp(m) + pd.offsets.MonthEnd(0) for m in t["months"]]
    assert fixed == tune.search_months(dates, t["every"], t["offset"])


def test_search_scores_every_firm_once_on_validation():
    month = _month(300)
    configs = tune.sample_configs(GBM, 1, 1)
    rows = tune.evaluate_month(month, CFG, 3, configs, ["lnm2b"])
    assert len(rows) == 3
    assert all(r["n_val"] == len(month) for r in rows)  # the five validation blocks cover the month
    assert {"val_med_abs_eps", "val_rmse_y", "val_r2oos_y", "val_med_eps", "val_rho"} <= set(rows[0])


def test_search_summary_chooses_the_lowest_validation_error_per_target(tmp_path):
    configs = tune.sample_configs(GBM, 2, 1)
    dates = pd.date_range("2000-01-31", periods=4, freq="ME")
    rows = []
    for t, best in (("lnm2b", 3), ("lnv2s", 1)):
        for d in dates:
            for c in range(4):
                err = 0.30 - (0.02 if c == best else 0.0)
                rows.append({"config": c, "target": t, "date": d, "n_val": 100, "val_med_abs_eps": err,
                             "val_rmse_y": 0.5, "mean_trees": 50.0})  # fmt: skip
    tune._summarize(pd.DataFrame(rows), configs, list(dates), tmp_path, log=lambda *_: None)
    chosen = yaml.safe_load((tmp_path / "chosen.yaml").read_text())["gbm"]["params_by_target"]
    assert {k: chosen["lnm2b"][k] for k in configs[3]} == configs[3]
    assert chosen["lnv2s"]["objective"] == "regression_l1" and chosen["lnv2s"]["metric"] == "l1"
    summ = pd.read_csv(tmp_path / "tuning_summary.csv")
    assert summ.loc[(summ.target == "lnm2b") & (summ.config == 3), "share_months_better"].iloc[0] == 1.0
    per_loss = pd.read_csv(tmp_path / "tuning_best_per_loss.csv")
    assert set(per_loss["objective"]) == {"regression", "regression_l1"}


def test_e5_e6_configs_are_valid_and_the_search_cannot_be_trained():
    exps = {e.id: e for e in registry.discover(ROOT)}
    for eid in ("e5_blend_nm", "e5_blend_ml_lasso", "e5_gbm_lasso_val", "e6_tune", "e6_catboost"):
        assert eid in exps
    assert exps["e5_blend_nm"].baseline_models("BLEND_NM_lnv2s") == ["GBM_NM_lnv2s", "LASSO_NM_lnv2s"]
    cfg = load_config(ROOT / "ml" / "configs" / "experiments" / "e6_tune.yaml", root=ROOT)
    with pytest.raises(SystemExit, match="relval tune"):
        cli.stage_train(cfg, argparse.Namespace(group=None, models=None, seeds=None, years=None, force=False))


# ---- the reading rule and the two references ------------------------------------------------
@pytest.mark.parametrize(
    ("ci_high", "delta", "noise", "expected"),
    [
        (-0.001, -0.004, 0.0005, True),  # all three conditions hold
        (-0.001, 0.0, np.nan, False),  # the old rule said True here: CI below zero, pooled difference 0
        (-0.001, 0.002, np.nan, False),  # positive pooled difference
        (-0.001, -0.0003, 0.0005, False),  # smaller than the seed spread
        (0.001, -0.004, 0.0005, False),  # CI includes zero
        (-0.001, -0.004, np.nan, True),  # one-seed reference: holds, robustness not measured
    ],
)
def test_improves_requires_a_negative_difference(ci_high, delta, noise, expected):
    assert compare.improves(ci_high, delta, noise) is expected
    assert compare.robustness(noise) == ("not measured" if np.isnan(noise) else "measured")


def test_e1_to_e4_comparisons_are_unchanged_and_new_ones_add_the_l1_reference():
    exps = {e.id: e for e in registry.discover(ROOT)}
    base = load_config("replication.yaml", root=ROOT)
    for exp in exps.values():
        pairs = compare.comparison_pairs(exp, base)
        own = registry.baseline_config(exp)
        seeds = [s for s in exp.cfg.seeds if s in own.seeds] or [exp.cfg.headline_seed]
        before = [(own.run_name, m, b, s) for m in exp.models for b in exp.baseline_models(m) for s in seeds]
        now = [(c.run_name, m, b, s) for c, m, b, s in pairs]
        if not exp.cfg.get("experiment.extra_baselines"):
            assert now == before, exp.id  # E1-E4 (and the exploratory E5 blends): identical pairs
        else:
            assert now[: len(before)] == before
            extra = now[len(before) :]
            # references: the five-seed L1 GBM (E5, E6), the tuned GBM (E7-E9) and the dense network
            # (E9 against E8, the one pair whose baseline model is not a GBM)
            gbm_refs = ("experiments/e1_l1_5s", "experiments/e6_gbm_tuned_5s")
            assert extra and all(
                (r in gbm_refs and b.startswith("ML_"))
                or (r == "experiments/e8_mlp" and b.startswith("MLP_"))
                or (r == "experiments/e9_lstm" and b.startswith("LSTM_"))
                or (r == "experiments/e8_mlp_tuned" and b.startswith("MLPT_"))
                for r, _, b, _ in extra
            )
