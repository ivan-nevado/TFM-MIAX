"""Out-of-sample configs (ml/configs/oos): the models are the frozen ones of 1990-2019."""

from __future__ import annotations

import copy

import pytest

from relval.config import load_config
from relval.experiments.registry import validate
from relval.models.temporal import hashed_firm_blocks, temporal_cfg

PAIRS = [
    ("replication", "replication.yaml"),
    ("e1_l1_5s", "experiments/e1_l1_5s.yaml"),
    ("e6_gbm_tuned_5s", "experiments/e6_gbm_tuned_5s.yaml"),
    ("e4_rf_5s", "experiments/e4_rf_5s.yaml"),
    ("e6_catboost_5s", "experiments/e6_catboost_5s.yaml"),
    ("e5_gbm_lasso_val_5s", "experiments/e5_gbm_lasso_val_5s.yaml"),
]
ALLOWED = {"run_name", "panel_name", "period", "temporal", "experiment"}


def _strip(data: dict) -> dict:
    d = copy.deepcopy(data)
    for k in ALLOWED:
        d.pop(k, None)
    d.get("gbm", {}).pop("save_shap", None)
    d.get("gbm", {}).pop("save_models", None)
    d.get("blend", {}).pop("fixed_weight_gbm", None)
    return d


@pytest.mark.parametrize("protocol", ["a", "c"])
@pytest.mark.parametrize("name,design", PAIRS)
def test_oos_config_keeps_the_frozen_models(protocol, name, design):
    oos = load_config(f"oos/{protocol}_{name}.yaml")
    ref = load_config(design)
    assert _strip(oos.data) == _strip(ref.data)
    assert oos.panel_path().name == "panel_oos_lseg.parquet"
    assert oos.seeds == ref.seeds
    if oos.get("experiment"):
        validate(oos)
        assert oos.get("experiment.models") == ref.get("experiment.models")
    if name.startswith("e5"):
        assert float(oos.get("blend.fixed_weight_gbm")) == 0.80
    if protocol == "c":
        tc = temporal_cfg(oos)
        assert str(tc["train"][0].date()) == "2015-01-31" and str(tc["train"][1].date()) == "2019-12-31"
        assert str(tc["predict"][0].date()) == "2020-01-31" and str(tc["predict"][1].date()) == "2025-12-31"
    else:
        assert oos["period"] == {"start": "2020-01", "end": "2025-12"}


def test_hashed_firm_blocks_are_stable():
    a = hashed_firm_blocks(["X", "Y", "Z"], 20230301)
    b = hashed_firm_blocks(["NEW", "Z", "Y", "X"], 20230301)
    assert (a == b.loc[a.index]).all()  # a new firm changes nobody else's block
    many = hashed_firm_blocks([f"F{i}" for i in range(5000)], 20230301)
    assert set(many.unique()) == {0, 1, 2, 3, 4}
    assert many.value_counts().min() > 900
    assert not (many == hashed_firm_blocks([f"F{i}" for i in range(5000)], 20230302)).all()


def test_protocol_c_never_trains_on_the_predicted_firm():
    import numpy as np
    import pandas as pd

    from relval.models.temporal import block_masks

    ids = np.repeat([f"F{i}" for i in range(400)], 12)
    dates = np.tile(pd.date_range("2018-01-31", periods=12, freq="ME"), 400)
    df = pd.DataFrame({"id": ids, "date": dates})
    df["block"] = df["id"].map(hashed_firm_blocks(df["id"], 7))
    in_train = (df["date"] <= "2018-06-30").to_numpy()
    in_pred = ~in_train
    covered = np.zeros(len(df), dtype=int)
    for k in range(5):
        tr, va, te = block_masks(in_train, in_pred, df["block"].to_numpy(), k, 5)
        test_firms = set(df.loc[te, "id"])
        assert test_firms.isdisjoint(df.loc[tr, "id"]) and test_firms.isdisjoint(df.loc[va, "id"])
        assert set(df.loc[tr, "id"]).isdisjoint(df.loc[va, "id"])
        assert not (tr & va).any() and not (in_pred & (tr | va)).any()  # nothing after the window
        covered += te
    assert (covered[in_pred] == 1).all() and (covered[in_train] == 0).all()
