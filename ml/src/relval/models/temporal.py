"""Protocol C of the out-of-sample period: models frozen at the end of the training window,
firm-level blocks.

Every firm gets a block 0..4 from a hash of its id and the seed (``hashed_firm_blocks``), so the
block is the same in every month and a firm that first appears after the training window still
gets one without changing anyone else's. For test block k the model is trained ONCE on the
training-window rows (``temporal.train``, e.g. January 2015 - December 2019) of the firms in the
three blocks other than k and k+1, stops early on block k+1 of the same window, and predicts the
rows of block k in every month of ``temporal.predict`` (e.g. January 2020 - December 2025). So:

- nothing after the end of the training window enters any model;
- a firm is never in the training or validation rows of the model that predicts it;
- the hyperparameters, losses and seeds are the frozen ones of each model's config.

Supported model kinds: gbm (the paper's GBM and its variants: L1, tuned), rf, catboost and
lasso_all (whose validation and test parts feed ``relval blend`` with a fixed GBM weight). The
benchmarks (IND, BL, RRV) are monthly rules: protocol C uses protocol A's.

Output: the master predictions schema, one parquet per model, seed and year, under the config's
run name, exactly like ``relval train``.
"""

from __future__ import annotations

import hashlib
import time

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from relval.features.registry import FEATURES
from relval.io import write_parquet
from relval.models.blend import blend_cfg, lasso_design_imputed, lasso_val_test
from relval.models.cb import cb_cfg, fit_predict_catboost
from relval.models.gbm import fit_gbm, gbm_cfg_for
from relval.models.rf import fit_predict_rf, rf_cfg
from relval.models.runner import PRED_COLUMNS, gbm_inputs, load_sample, sample_mask
from relval.models.specs import SPECS
from relval.targets.multiples import target_values, to_equity_value, valuation_error

KINDS = ("gbm", "rf", "catboost", "lasso_all")


def hashed_firm_blocks(ids, seed: int, n_blocks: int = 5) -> pd.Series:
    """Block of each firm from SHA-256(seed, id): fixed over time and independent of which other
    firms exist, so firms listed after the training window get a block too."""
    uniq = pd.unique(pd.Series(ids).astype(str))
    blocks = [int(hashlib.sha256(f"{int(seed)}|{i}".encode()).hexdigest()[:8], 16) % n_blocks for i in uniq]
    return pd.Series(np.array(blocks, dtype=np.int8), index=uniq, name="block")


def temporal_cfg(cfg) -> dict:
    t = cfg.get("temporal") or {}
    if "train" not in t or "predict" not in t:
        raise SystemExit("protocol C needs temporal.train and temporal.predict in the config")
    train = [pd.Timestamp(x) + pd.offsets.MonthEnd(0) for x in t["train"]]
    predict = [pd.Timestamp(x) + pd.offsets.MonthEnd(0) for x in t["predict"]]
    if predict[0] <= train[1]:
        raise SystemExit("temporal.predict must start after temporal.train ends")
    return {"train": train, "predict": predict}


def block_masks(in_train, in_pred, block, k: int, n_blocks: int):
    """Rows for test block k: train on the other blocks but k+1 (training window), validate on
    block k+1 (training window), predict block k (prediction window)."""
    val_block = (k + 1) % n_blocks
    tr = in_train & (block != k) & (block != val_block)
    va = in_train & (block == val_block)
    te = in_pred & (block == k)
    return tr, va, te


def fit_block(spec, df: pd.DataFrame, block, tr, va, te, cfg: dict, seed: int, n_jobs: int = 1):
    """Fit one test block on the stacked frame ``df`` (``block``: each row's firm block). Returns
    (rows predicted, predictions, best_iteration, validation-and-test parts or None) or None."""
    y = target_values(df, spec.target).to_numpy(dtype=float)
    fit = ~te
    mask = ~np.isnan(y) & sample_mask(spec, df, fit, cfg)
    tr, va, te = tr & mask, va & mask, te & mask
    if tr.sum() < int(cfg["gbm"]["min_train_rows"]) or va.sum() < 5 or te.sum() == 0:
        return None
    if spec.kind in ("gbm", "lasso_all"):
        Xdf, cols, cat = gbm_inputs(spec, df, fit, cfg)
        X = Xdf.to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        model = fit_gbm(X[tr], y[tr], X[va], y[va], cols, gbm_cfg_for(cfg["gbm"], spec.target), seed, cat)
        if spec.kind == "gbm":
            return te, model.predict(X[te]), model.best_iteration, None
        Z = lasso_design_imputed(df[[f for f in FEATURES if f != "industry"]].to_numpy(dtype=float),
                                 df["industry"].to_numpy(dtype=float), tr, blend_cfg(cfg)["winsor"])  # fmt: skip
        lasso_va, lasso_te = lasso_val_test(Z, y, tr, va, te, int(cfg["benchmarks"]["lasso_n_alphas"]))
        ids, dates, blocks = df["id"].to_numpy(), df["date"].to_numpy(), np.asarray(block)
        parts = pd.concat([
            pd.DataFrame({"id": ids[va], "date": dates[va], "block": blocks[va], "role": "validation",
                          "y": y[va], "gbm": model.predict(X[va]), "lasso": lasso_va}),
            pd.DataFrame({"id": ids[te], "date": dates[te], "block": blocks[te], "role": "test",
                          "y": y[te], "gbm": model.predict(X[te]), "lasso": lasso_te}),
        ], ignore_index=True)  # fmt: skip
        return te, lasso_te, np.nan, parts
    if spec.kind == "rf":
        X = df[FEATURES].to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        yhat, leaf = fit_predict_rf(X, y, tr, va, te, rf_cfg(cfg), seed, n_jobs)
        return te, yhat, leaf, None
    if spec.kind == "catboost":
        Xdf, cols, cat = gbm_inputs(spec, df, fit, cfg)
        X = Xdf.to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        yhat, trees = fit_predict_catboost(X, y, cols, cat[0] if cat else None, tr, va, te, cb_cfg(cfg), seed)
        return te, yhat, trees, None
    raise ValueError(f"protocol C is not defined for model kind {spec.kind!r} ({spec.name})")


def _fit_one(
    spec, df, b, in_train, in_pred, k: int, n_blocks: int, cfg: dict, seed: int, log, inner: int = 1
):
    tr, va, te = block_masks(in_train, in_pred, b, k, n_blocks)
    t0 = time.time()
    res = fit_block(spec, df, b, tr, va, te, cfg, seed * 10 + k, inner)
    sec = time.time() - t0
    log(f"[fit] {spec.name} seed {seed} block {k}: {int(tr.sum()):,} train, {int(va.sum()):,} val, "
        f"{int(te.sum()):,} predicted, {sec:.0f}s")  # fmt: skip
    return seed, k, tr, res, sec


def train_temporal(
    cfg, models: list[str], seeds: list[int] | None = None, force: bool = False, blocks=None, log=print
) -> dict[str, float]:
    """Train and predict every (model, seed) with protocol C. Resumable per (model, seed). The
    (seed, block) fits of a model run in parallel threads (``n_jobs``); each fit is
    single-threaded and seeded, so the result does not depend on the scheduling. Random forests
    run one at a time with their trees in parallel instead (memory).
    ``blocks``: test blocks to fit (default all; a subset is only for timing and writes nothing).
    Returns seconds per fit."""
    tc = temporal_cfg(cfg)
    n_blocks = int(cfg["splits"]["n_blocks"])
    sample = load_sample(cfg)
    keep = sample["date"].between(*tc["train"]) | sample["date"].between(*tc["predict"])
    df = sample[keep].reset_index(drop=True)
    del sample
    in_train = df["date"].between(*tc["train"]).to_numpy()
    in_pred = df["date"].between(*tc["predict"]).to_numpy()
    years = sorted(df.loc[in_pred, "date"].dt.year.unique())
    ids = df["id"].astype(str)
    timings: dict[str, float] = {}
    for name in models:
        spec = SPECS[name]
        if spec.kind not in KINDS:
            raise SystemExit(f"{name}: protocol C supports {KINDS}; benchmarks come from protocol A")
        todo = [
            int(s) for s in (seeds or cfg.seeds)
            if force or blocks is not None
            or not all((cfg.predictions_dir(name, s) / f"year={y}.parquet").exists() for y in years)
        ]  # fmt: skip
        if not todo:
            continue
        block_of = {s: ids.map(hashed_firm_blocks(ids, s, n_blocks)).to_numpy() for s in todo}
        ks = list(blocks) if blocks is not None else list(range(n_blocks))
        y_all = target_values(df, spec.target).to_numpy(dtype=float)

        # a random forest on the whole training window is large: one at a time, trees in parallel
        outer, inner = (1, cfg.n_jobs) if spec.kind == "rf" else (cfg.n_jobs, 1)
        out = Parallel(n_jobs=outer, backend="threading")(
            delayed(_fit_one)(spec, df, block_of[s], in_train, in_pred, k, n_blocks, cfg.data, s, log, inner)
            for s in todo
            for k in ks
        )
        by_seed: dict[int, list] = {s: [] for s in todo}
        for seed, k, tr, res, sec in out:
            timings[f"{name}|{seed}|{k}"] = sec
            by_seed[seed].append((k, tr, res))
        if blocks is not None:
            continue  # timing only: write nothing
        for seed in todo:
            b = block_of[seed]
            preds, parts = [], []
            for _k, tr, res in sorted(by_seed[seed], key=lambda r: r[0]):
                if res is None:
                    continue
                te_used, yhat, best, part = res
                base = df[te_used]
                trm = tr & ~np.isnan(y_all)
                p = pd.DataFrame({
                    "model": name, "target": spec.target, "id": base["id"].to_numpy(), "date": base["date"].to_numpy(),
                    "block": b[te_used], "seed": seed, "y": y_all[te_used], "yhat": yhat, "M": base["M"].to_numpy(dtype=float),
                })  # fmt: skip
                p["Mhat"] = to_equity_value(
                    p["yhat"], spec.target, base["B"], base["A"], base["S"], base["D"]
                )
                p["eps"] = valuation_error(p["Mhat"], p["M"])
                p["n_train"] = int(trm.sum())
                p["train_mean_y"] = float(np.nanmean(y_all[trm]))
                p["train_mean_M"] = float(df.loc[trm, "M"].mean())
                p["best_iteration"] = best
                preds.append(p[PRED_COLUMNS])
                if part is not None:
                    parts.append(part)
            pred = pd.concat(preds, ignore_index=True)
            pred["date"] = pd.to_datetime(pred["date"])
            if pred.duplicated(["id", "date"]).any():
                raise AssertionError(f"{name} seed {seed}: more than one prediction for a firm-month")
            if parts:
                allp = pd.concat(parts, ignore_index=True)
                allp["date"] = pd.to_datetime(allp["date"])
                for y_, g in allp.groupby(allp["date"].dt.year):
                    write_parquet(
                        g.reset_index(drop=True),
                        cfg.artifacts_dir("blend_parts", name, seed) / f"year={y_}.parquet",
                    )
            for y_, g in pred.groupby(pred["date"].dt.year):
                write_parquet(
                    g.reset_index(drop=True), cfg.predictions_dir(name, seed) / f"year={y_}.parquet"
                )
            log(f"[done] {name} seed {seed}: {len(pred):,} firm-months predicted")
    return timings
