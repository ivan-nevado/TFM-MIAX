"""``relval tune``: extension E6a, hyperparameters of the GBM chosen on the validation block.

The paper uses LightGBM's defaults (31 leaves, 20 rows per leaf, learning rate 0.1) and tunes only
the number of trees. Our models learn from ~700 rows a month instead of ~2,265, so the defaults may
be too flexible. This stage follows the team's plan (section 12):

1. A random search of ``n_configs`` configurations over the space below (the paper's defaults are
   always configuration 0), fixed by a seed before anything is fitted.
2. Every configuration is fitted on a sample of months (``every``-th month of the period), on the
   paper's blocks: trained on the training block, trees chosen by early stopping on the
   validation block, scored on the validation block. The test block of each model is never
   predicted here. Over the five models of a month every firm is a validation firm exactly once,
   so a month's score is the median |eps| of the whole month, valued out of sample.
3. Per target, the configuration with the lowest mean monthly validation med(|eps|) is chosen and
   written as ``gbm.params_by_target`` for a new experiment file. Its full run is compared with the
   replication on every month and, separately, on the months not used for the search: a firm that
   was a validation firm in a search month is a test firm of another model of the same month, so
   only the other months are free of any selection effect.

Outputs (reports/experiments/<id>/): ``tuning_results.csv`` (configuration x target x month),
``tuning_summary.csv|md`` (configuration x target), ``chosen.yaml`` and ``search_months.txt``.
"""

from __future__ import annotations

import time

import numpy as np
import pandas as pd
import yaml
from joblib import Parallel, delayed

from relval.io import to_markdown, write_table
from relval.models.gbm import fit_gbm
from relval.models.runner import block_seed, gbm_inputs, load_sample, sample_mask
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks, roles
from relval.targets.multiples import target_values, to_equity_value, valuation_error

# Search space of the team's plan (section 12) plus the loss (L2 of the paper, L1 of experiment E1).
# The config file can restate it (``tuning.space``); the file is what was fixed before the run.
SPACE = {
    "objective": ["regression", "regression_l1"],
    "learning_rate": [0.03, 0.05, 0.1],
    "num_leaves": [7, 15, 31, 63],
    "min_data_in_leaf": [10, 20, 40, 80],
    "max_depth": [-1, 4, 6, 8],
    "feature_fraction": [0.5, 0.7, 1.0],
    "bagging_fraction": [0.7, 0.85, 1.0],
    "lambda_l2": [0.0, 1.0, 10.0, 50.0],
    "lambda_l1": [0.0, 1.0, 10.0],
    "min_gain_to_split": [0.0, 0.01, 0.1],
    "path_smooth": [0.0, 1.0, 10.0],
    "early_stopping_rounds": [20, 50, 100],
}
DEFAULTS = {"n_configs": 30, "every": 10, "offset": 5, "seed": 20261205, "months": None, "space": None,
            "targets": ["lnm2b", "lnv2a", "lnv2s"]}  # fmt: skip
INT_KEYS = ("num_leaves", "min_data_in_leaf", "max_depth", "early_stopping_rounds")


def tune_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("tuning") or {})
    return out


def paper_config(gbm: dict, objective: str | None = None) -> dict:
    """The replication's configuration in the search's terms (configuration 0), or the same with
    another loss (configuration 1: L1, the setting of experiment E1)."""
    p = gbm["params"]
    return {"objective": objective or str(p.get("objective", "regression")), "learning_rate": float(p.get("learning_rate", 0.1)), "num_leaves": int(p.get("num_leaves", 31)),
            "min_data_in_leaf": int(p.get("min_data_in_leaf", 20)), "max_depth": -1, "feature_fraction": 1.0,
            "bagging_fraction": 1.0, "lambda_l2": 0.0, "lambda_l1": 0.0, "min_gain_to_split": 0.0,
            "path_smooth": 0.0, "early_stopping_rounds": int(gbm.get("early_stopping_rounds", 50))}  # fmt: skip


def sample_configs(gbm: dict, n: int, seed: int, space: dict | None = None) -> list[dict]:
    """Configuration 0 = paper (L2), configuration 1 = paper with L1; then ``n`` distinct random
    draws from the space (reproducible). ``n + 2`` configurations in total."""
    space = space or SPACE
    rng = np.random.default_rng(seed)
    configs = [paper_config(gbm, "regression"), paper_config(gbm, "regression_l1")]
    seen = {tuple(sorted(c.items())) for c in configs}
    while len(configs) < n + 2:
        c = {k: v[int(rng.integers(len(v)))] for k, v in space.items()}
        key = tuple(sorted(c.items()))
        if key not in seen:
            seen.add(key)
            configs.append(c)
    return configs


def gbm_cfg_with(gbm: dict, c: dict) -> dict:
    """The run's gbm block with configuration ``c`` applied (bagging needs a frequency)."""
    params = {k: v for k, v in c.items() if k != "early_stopping_rounds"}
    if params.get("bagging_fraction", 1.0) < 1.0:
        params["bagging_freq"] = 1
    # early stopping uses the training loss, as in experiment E1
    params["metric"] = "l1" if params.get("objective") == "regression_l1" else "l2"
    return {
        **gbm,
        "params": {**gbm["params"], **params},
        "early_stopping_rounds": int(c["early_stopping_rounds"]),
    }


def search_months(dates, every: int, offset: int) -> list[pd.Timestamp]:
    d = sorted(pd.to_datetime(pd.Series(dates).unique()))
    return d[offset::every]


def evaluate_month(
    month: pd.DataFrame, cfg: dict, seed: int, configs: list[dict], targets: list[str]
) -> list[dict]:
    """Every configuration and target on one month: validation predictions of the five models."""
    n_blocks = int(cfg["splits"]["n_blocks"])
    df = add_blocks(month, seed, n_blocks)
    date = df["date"].iloc[0]
    min_train = int(cfg["gbm"]["min_train_rows"])
    rows = []
    for t in targets:
        spec = SPECS[f"ML_{t}"]
        y = target_values(df, t).to_numpy(dtype=float)
        for ci, c in enumerate(configs):
            gcfg = gbm_cfg_with(cfg["gbm"], c)
            preds, tmean = np.full(len(df), np.nan), np.full(len(df), np.nan)
            trees = []
            for k in range(n_blocks):
                train, val, test = roles(df["block"].to_numpy(), k, n_blocks)
                Xdf, cols, cat = gbm_inputs(spec, df, ~test, cfg)
                mask = ~np.isnan(y) & sample_mask(spec, df, ~test, cfg)
                tr, va = train & mask, val & mask
                if tr.sum() < min_train or va.sum() < 5:
                    continue
                X = Xdf.to_numpy(dtype=float)
                X[~np.isfinite(X)] = np.nan
                model = fit_gbm(X[tr], y[tr], X[va], y[va], cols, gcfg, block_seed(seed, date, k), cat)
                preds[va] = model.predict(X[va])  # validation block only; the test block is never touched
                tmean[va] = y[tr].mean()  # R2oos reference: mean of the model's training rows
                trees.append(model.best_iteration)
            ok = ~np.isnan(preds) & ~np.isnan(y)
            if not ok.any():
                continue
            mhat = to_equity_value(pd.Series(preds[ok]), t, df["B"][ok].to_numpy(), df["A"][ok].to_numpy(),
                                   df["S"][ok].to_numpy(), df["D"][ok].to_numpy())  # fmt: skip
            m_true = df["M"][ok].to_numpy(dtype=float)
            mhat = np.asarray(mhat, float)
            eps = valuation_error(mhat, m_true)
            den = np.sum((y[ok] - tmean[ok]) ** 2)
            rows.append({"config": ci, "target": t, "date": date, "n_val": int(ok.sum()),
                         "val_med_abs_eps": float(np.median(np.abs(eps))),
                         "val_avg_abs_eps": float(np.mean(np.abs(eps))),
                         "val_med_eps": float(np.median(eps)),
                         "val_rmse_y": float(np.sqrt(np.mean((preds[ok] - y[ok]) ** 2))),
                         "val_r2oos_y": float(1 - np.sum((y[ok] - preds[ok]) ** 2) / den) if den > 0 else np.nan,
                         "val_rho": float(np.corrcoef(m_true, mhat)[0, 1]) if ok.sum() > 2 else np.nan,
                         "mean_trees": float(np.mean(trees))})  # fmt: skip
    return rows


def run(cfg, log=print, part: tuple[int, int] | None = None, summarize_only: bool = False) -> dict:
    """The whole search, or one part of it.

    ``part=(i, n)``: only months i, i+n, i+2n, ... (an AWS Batch array child), written to
    ``tuning_results_part<i>.csv``. ``summarize_only``: read the parts written by the children and
    build the summary. With neither, the whole search runs and is summarised (local use).
    """
    tcfg = tune_cfg(cfg.data)
    configs = sample_configs(cfg["gbm"], int(tcfg["n_configs"]), int(tcfg["seed"]), tcfg["space"])
    out = cfg.path("reports") / cfg.run_name
    out.mkdir(parents=True, exist_ok=True)
    if summarize_only:
        parts = sorted(out.glob("tuning_results_part*.csv"))
        if not parts:
            raise SystemExit(f"no tuning_results_part*.csv in {out}")
        res = pd.concat([pd.read_csv(f, parse_dates=["date"]) for f in parts], ignore_index=True)
        months = sorted(res["date"].unique())
        return _summarize(res, configs, [pd.Timestamp(m) for m in months], out, log)
    sample = load_sample(cfg)
    months = search_months(sample["date"], int(tcfg["every"]), int(tcfg["offset"]))
    if tcfg["months"]:  # the list fixed in the config before the run is authoritative
        fixed = [pd.Timestamp(m) + pd.offsets.MonthEnd(0) for m in tcfg["months"]]
        if fixed != months:
            raise SystemExit("tuning.months differs from every/offset: fix the config before running")
        months = fixed
    if part is not None:
        months = months[part[0] :: part[1]]
    seed = cfg.headline_seed
    log(
        f"[tune] {len(configs)} configurations x {len(tcfg['targets'])} targets x {len(months)} months x 5 blocks"
    )
    t0 = time.time()
    by_date = {d: g for d, g in sample.groupby("date") if d in set(months)}
    results = Parallel(n_jobs=cfg.n_jobs, verbose=5)(
        delayed(evaluate_month)(by_date[d], cfg.data, seed, configs, list(tcfg["targets"])) for d in months
    )
    res = pd.DataFrame([r for rows in results for r in rows])
    if part is not None:
        res.to_csv(out / f"tuning_results_part{part[0]}.csv", index=False)
        log(
            f"[done] tune part {part[0]} of {part[1]}: {len(months)} months in {(time.time() - t0) / 60:.1f} min"
        )
        return {"rows": len(res), "months": len(months)}
    res.to_csv(out / "tuning_results.csv", index=False)
    return _summarize(res, configs, months, out, log, t0)


def _summarize(res: pd.DataFrame, configs: list[dict], months, out, log, t0: float | None = None) -> dict:
    t0 = t0 or time.time()

    metrics = [c for c in res.columns if c.startswith("val_")]
    summ = res.groupby(["target", "config"]).agg(
        **{m: (m, "mean") for m in metrics}, mean_trees=("mean_trees", "mean"), months=("date", "nunique"),
    ).reset_index()  # fmt: skip
    base = summ[summ["config"] == 0].set_index("target")["val_med_abs_eps"]
    summ["delta_vs_paper"] = summ["val_med_abs_eps"] - summ["target"].map(base)
    # paired monthly comparison with the paper's configuration: share of months better
    paper_m = res[res["config"] == 0].set_index(["target", "date"])["val_med_abs_eps"]
    res["d"] = res["val_med_abs_eps"] - res.set_index(["target", "date"]).index.map(paper_m)
    summ = summ.merge(res.groupby(["target", "config"])["d"].apply(lambda v: float((v < 0).mean()))
                      .rename("share_months_better").reset_index(), on=["target", "config"])  # fmt: skip
    summ["rank"] = summ.groupby("target")["val_med_abs_eps"].rank(method="first").astype(int)
    params = pd.DataFrame(configs).reset_index(names="config")
    summ = summ.merge(params, on="config").sort_values(["target", "rank"])
    write_table(summ, out, "tuning_summary", ".4f")

    # best configuration of each loss as well (reported; no extra training)
    summ["rank_within_loss"] = (
        summ.groupby(["target", "objective"])["val_med_abs_eps"].rank(method="first").astype(int)
    )
    write_table(summ[summ["rank_within_loss"] == 1], out, "tuning_best_per_loss", ".4f")

    def typed(k, v):
        if k == "objective":
            return str(v)
        return int(v) if k in INT_KEYS else float(v)

    chosen = {}
    for t, g in summ.groupby("target"):
        best = g.iloc[0]
        chosen[t] = {k: typed(k, best[k]) for k in configs[0]}
        chosen[t]["metric"] = "l1" if chosen[t]["objective"] == "regression_l1" else "l2"
        log(f"[tune] {t}: config {int(best['config'])} val med|eps| {best['val_med_abs_eps']:.4f} "
            f"(paper {base[t]:.4f}, better in {best['share_months_better'] * 100:.0f}% of months)")  # fmt: skip
    (out / "chosen.yaml").write_text(
        "# Chosen on the validation blocks of the search months (relval tune). Copy into a new\n"
        "# experiment file as gbm.params_by_target; never edit an experiment that has run.\n"
        + yaml.safe_dump({"gbm": {"params_by_target": chosen}}, sort_keys=False),
        encoding="utf-8",
    )
    (out / "search_months.txt").write_text("\n".join(f"{d:%Y-%m}" for d in months) + "\n", encoding="utf-8")
    md = to_markdown(summ[summ["rank"] <= 5][["target", "rank", "config", "val_med_abs_eps", "delta_vs_paper",
                                              "share_months_better", "val_rmse_y", "mean_trees", *configs[0]]], ".4f")  # fmt: skip
    (out / "tuning_top5.md").write_text(md, encoding="utf-8")
    log(f"[done] tune in {(time.time() - t0) / 60:.1f} min: {out}")
    return {"rows": len(res), "configs": len(configs), "months": len(months)}
