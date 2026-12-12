"""``relval blend``: extension E5, blends built from stored predictions (no model is fitted here).

``blend`` models (``options.components``): the two components' test predictions are read from the
baseline run, paired on firm and month, checked to come from the same blocks and averaged with
``blend.weight`` (fixed before any run).

``blend_val`` models (``options.parts_of``): the validation and test predictions of the GBM and
the LASSO stored by the trained ``lasso_all`` model of the same run. ONE weight of the GBM per
target is chosen on the validation predictions of all months pooled and applied to the test
predictions. The GBM component is also checked against the baseline's GBM of the same seed: it is
the same model on the same blocks, so the two must coincide.

Both write the master predictions schema under the experiment's run name, so ``relval compare``
reads them like any trained model.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from relval.experiments.registry import baseline_config, validate
from relval.io import read_partitioned, write_parquet
from relval.models.blend import blend_cfg, choose_weight, offline_blend, validation_scores
from relval.models.runner import PRED_COLUMNS, load_sample
from relval.models.specs import SPECS
from relval.targets.multiples import to_equity_value, valuation_error


def _write(cfg, name: str, seed: int, out: pd.DataFrame) -> None:
    for year, g in out.groupby(out["date"].dt.year):
        write_parquet(g.reset_index(drop=True), cfg.predictions_dir(name, seed) / f"year={year}.parquet")


def blend_from_parts(cfg, src, name: str, seed: int, scale: pd.DataFrame, log) -> dict | None:
    spec = SPECS[name]
    parts_of = spec.options["parts_of"]
    parts = read_partitioned(cfg.artifacts_dir("blend_parts", parts_of, seed))
    lasso = read_partitioned(cfg.predictions_dir(parts_of, seed))
    if parts.empty or lasso.empty:
        log(f"[skip] {name} seed {seed}: {parts_of} has not been trained in {cfg.run_name}")
        return None
    parts["date"], lasso["date"] = pd.to_datetime(parts["date"]), pd.to_datetime(lasso["date"])
    grid = blend_cfg(cfg.data)["weight_grid"]
    val = parts[parts["role"] == "validation"].merge(scale, on=["id", "date"], how="left")
    scores = validation_scores(val, spec.target, grid)
    # out-of-sample runs reuse the weight chosen in 1990-2019 (blend.fixed_weight_gbm) instead of
    # choosing it again; the validation scores are still written for reference
    fixed = blend_cfg(cfg.data).get("fixed_weight_gbm")
    w = float(fixed) if fixed is not None else choose_weight(scores)
    test = parts[parts["role"] == "test"][["id", "date", "gbm", "lasso"]]
    out = lasso.merge(test, on=["id", "date"], how="inner", validate="one_to_one")
    out = out.merge(scale[["id", "date", "B", "A", "S", "D"]], on=["id", "date"], how="left")
    out["yhat"] = w * out["gbm"] + (1.0 - w) * out["lasso"]
    out["Mhat"] = to_equity_value(out["yhat"], spec.target, out["B"], out["A"], out["S"], out["D"])
    out["eps"] = valuation_error(out["Mhat"], out["M"])
    out["model"], out["best_iteration"] = name, w
    # the GBM component is the baseline's GBM of the same seed: same model, same blocks
    check = np.nan
    base = read_partitioned(src.predictions_dir(f"ML_{spec.target}", seed), ["id", "date", "yhat"])
    if len(base):
        base["date"] = pd.to_datetime(base["date"])
        m = out[["id", "date", "gbm"]].merge(base, on=["id", "date"])
        check = float(np.max(np.abs(m["gbm"] - m["yhat"]))) if len(m) else np.nan
    _write(cfg, name, seed, out[PRED_COLUMNS])
    rep = cfg.path("reports") / cfg.run_name
    rep.mkdir(parents=True, exist_ok=True)
    scores.assign(target=spec.target, seed=seed, chosen=scores["weight_gbm"] == w).to_csv(
        rep / f"blend_weights_{spec.target}_seed{seed}.csv", index=False
    )
    log(f"[done] {name} seed {seed}: GBM weight {w:.2f} {'fixed' if fixed is not None else 'chosen on validation'} "
        f"(val mean monthly med|eps| {scores.loc[scores.weight_gbm == w, 'val_mean_monthly_med_abs_eps'].iloc[0]:.4f}, "
        f"GBM alone {scores.loc[scores.weight_gbm == 1.0, 'val_mean_monthly_med_abs_eps'].iloc[0]:.4f}); "
        f"max |GBM component - baseline GBM| = {check:.2e}; {len(out):,} firm-months")  # fmt: skip
    return {
        "target": spec.target,
        "seed": seed,
        "weight_gbm": w,
        "rows": len(out),
        "max_diff_vs_baseline_gbm": check,
    }


def run(cfg, log=print) -> dict[str, int]:
    exp = validate(cfg)
    src = baseline_config(exp)
    scale = load_sample(cfg)[["id", "date", "M", "B", "A", "S", "D"]]
    written: dict[str, int] = {}
    summary = []
    for name in exp.models:
        spec = SPECS[name]
        if spec.kind == "blend_val":
            for seed in cfg.seeds:
                r = blend_from_parts(cfg, src, name, seed, scale, log)
                if r:
                    summary.append(r)
                    written[f"{name}|{seed}"] = r["rows"]
            continue
        if spec.kind != "blend":
            continue  # trained models of the experiment (e.g. lasso_all) are not touched here
        w = float(blend_cfg(cfg.data)["weight"])
        first, second = spec.options["components"]
        for seed in cfg.seeds:
            a = read_partitioned(src.predictions_dir(first, seed))
            b = read_partitioned(src.predictions_dir(second, seed))
            if a.empty or b.empty:
                log(
                    f"[skip] {name} seed {seed}: predictions of {first} or {second} missing in {src.run_name}"
                )
                continue
            a["date"], b["date"] = pd.to_datetime(a["date"]), pd.to_datetime(b["date"])
            out = offline_blend(a, b, w, scale.drop(columns="M"), name, spec.target)[PRED_COLUMNS]
            _write(cfg, name, seed, out)
            written[f"{name}|{seed}"] = len(out)
            log(
                f"[done] {name} seed {seed}: {w:.2f} x {first} + {1 - w:.2f} x {second}, {len(out):,} firm-months"
            )
    if summary:
        rep = cfg.path("reports") / cfg.run_name
        pd.DataFrame(summary).to_csv(rep / "blend_weights_chosen.csv", index=False)
    return written
