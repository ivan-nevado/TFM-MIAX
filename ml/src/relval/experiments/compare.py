"""``relval compare``: every experiment against its baseline, on exactly the same firm-months.

For each experiment and model the predictions are paired with the baseline's (same model name,
headline seed, matched on firm and month), so a difference comes from the method, not the sample.
Outputs, under ``reports/experiments/``:

    comparison/leaderboard.csv|md   one row per experiment and model: Table 2 metrics of both runs on
                                    the common sample, their difference, share of months the
                                    experiment wins, a bootstrap CI over months and the seed noise
    comparison/by_decade.csv        the same differences by decade (E2 targets the thin 1990s)
    comparison/by_size.csv          ... by monthly size quintile
    comparison/monthly.csv          med(|eps|) per month of both runs (for plots)
    HISTORY.md                      catalogue: hypothesis, every training run (date, commit, image,
                                    status) and the headline result of each experiment
    history/<utc>/leaderboard.csv   snapshot of every comparison ever run (never overwritten)

Reading rule (fixed before any result): an experiment improves on the baseline for a model when
the CI of the mean monthly difference of med(|eps|) is below zero AND the pooled difference is
negative AND larger in size than the baseline's seed spread. When the baseline has one seed its
spread cannot be measured: ``improves`` then rests on the first two conditions and the column
``robustness`` says ``not measured`` (``measured`` when the spread was available).

Informative columns that never change ``improves``: ``nw_p`` (two-sided p-value of the mean
monthly difference, Newey-West with 12 lags) and ``nw_p_holm`` (Holm within each experiment
family, over its rows of the same baseline and month subset).

Extra baselines (``experiment.extra_baselines``): the experiment is also paired with other runs
(for example the five-seed GBM L1, ``experiments/e1_l1_5s``) using the same ``compare_to``
mapping, restricted to the models that run trained. Months listed in ``experiment.search_months``
(a hyperparameter search) add rows computed without those months (``subset``).
"""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.evaluation.by_group import add_quintiles
from relval.evaluation.metrics import compute_metrics
from relval.evaluation.portfolios import newey_west
from relval.experiments.registry import Experiment, baseline_config, discover, experiment_models
from relval.io import read_partitioned, to_markdown, write_table
from relval.models.runner import load_sample

HEADLINE_METRICS = ["med_abs_eps", "avg_abs_eps", "med_eps", "rmse_y", "r2oos_y", "r2oos_M", "rho"]
N_BOOT = 2000
NW_LAGS = 12


def improves(ci_high: float, delta: float, noise: float) -> bool:
    """The reading rule: CI of the mean monthly difference below zero, pooled difference negative
    and, when the baseline's seed spread is known, larger in size than that spread."""
    if not (np.isfinite(ci_high) and np.isfinite(delta)):
        return False
    return bool(ci_high < 0 and delta < 0 and (np.isnan(noise) or -delta > noise))


def robustness(noise: float) -> str:
    return "not measured" if np.isnan(noise) else "measured"


def nw_pvalue(d: np.ndarray, lags: int = NW_LAGS) -> float:
    d = np.asarray(d, dtype=float)
    d = d[~np.isnan(d)]
    if len(d) < 3 or np.allclose(d, d[0]):
        return np.nan
    return float(newey_west(d, np.ones(len(d)), lags).pvalues[0])


def _preds(cfg, model: str, seed: int) -> pd.DataFrame:
    return read_partitioned(cfg.predictions_dir(model, seed))


def paired(base: pd.DataFrame, exp: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Restrict both prediction sets to the firm-months that both have, row-aligned (same order)."""
    keys = base[["id", "date"]].merge(exp[["id", "date"]], on=["id", "date"])

    def align(p: pd.DataFrame) -> pd.DataFrame:
        return p.merge(keys, on=["id", "date"]).sort_values(["date", "id"]).reset_index(drop=True)

    return align(base), align(exp)


def monthly_med_abs(pred: pd.DataFrame) -> pd.Series:
    return pred.assign(a=pred["eps"].abs()).groupby("date")["a"].median()


def bootstrap_mean_ci(d: np.ndarray, n_boot: int = N_BOOT, seed: int = 0) -> tuple[float, float]:
    """95% percentile CI of the mean of ``d``, resampling months (fixed seed: reproducible)."""
    d = d[~np.isnan(d)]
    if len(d) < 2:
        return np.nan, np.nan
    rng = np.random.default_rng(seed)
    means = d[rng.integers(0, len(d), size=(n_boot, len(d)))].mean(axis=1)
    return float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


BLOCK_LENGTHS = (12, 24)  # months; moving-block bootstrap (audit 2026-12-07), informative only
N_BOOT_POOLED = 1000


def circular_block_index(n: int, block: int, rng: np.random.Generator) -> np.ndarray:
    """Indices 0..n-1 of one circular moving-block resample: ceil(n / block) blocks of ``block``
    consecutive months (wrapping round the end), cut to length n."""
    block = max(1, min(block, n))
    starts = rng.integers(0, n, size=-(-n // block))
    return ((starts[:, None] + np.arange(block)[None, :]) % n).ravel()[:n]


def block_bootstrap_mean_ci(
    d: np.ndarray, block: int, n_boot: int = N_BOOT, seed: int = 0
) -> tuple[float, float]:
    """95% percentile CI of the mean of the monthly series ``d`` (in date order) with a circular
    moving-block bootstrap: keeps the dependence between nearby months that the IID bootstrap of
    ``bootstrap_mean_ci`` ignores. Months without a value are dropped first."""
    d = np.asarray(d, dtype=float)
    d = d[~np.isnan(d)]
    if len(d) < 2:
        return np.nan, np.nan
    rng = np.random.default_rng(seed)
    means = np.array([d[circular_block_index(len(d), block, rng)].mean() for _ in range(n_boot)])
    return float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


def _weighted_median(sorted_vals: np.ndarray, weights: np.ndarray) -> float:
    """Lower median of ``sorted_vals`` repeated ``weights`` times."""
    c = np.cumsum(weights)
    return float(sorted_vals[np.searchsorted(c, 0.5 * c[-1])])


def pooled_delta_block_ci(
    abs_base: np.ndarray,
    abs_exp: np.ndarray,
    month: np.ndarray,
    block: int,
    n_boot: int = N_BOOT_POOLED,
    seed: int = 0,
) -> tuple[float, float]:
    """95% percentile CI of the PUBLISHED estimator, the difference of pooled medians
    med|eps_exp| - med|eps_base| over all firm-months, by resampling whole months in circular
    blocks of consecutive months. Rows are paired (same firm-month in both arrays) and a resampled
    month brings all its firms for both models, so the pairing is kept. A month drawn k times
    counts k times (weighted median on pre-sorted values: fast and exact)."""
    month = np.asarray(month)
    months, code = np.unique(month, return_inverse=True)
    if len(months) < 2:
        return np.nan, np.nan
    ob, oe = np.argsort(abs_base, kind="stable"), np.argsort(abs_exp, kind="stable")
    vb, ve, cb, ce = abs_base[ob], abs_exp[oe], code[ob], code[oe]
    rng = np.random.default_rng(seed)
    deltas = np.empty(n_boot)
    for i in range(n_boot):
        k = np.bincount(circular_block_index(len(months), block, rng), minlength=len(months))
        deltas[i] = _weighted_median(ve, k[ce]) - _weighted_median(vb, k[cb])
    return float(np.percentile(deltas, 2.5)), float(np.percentile(deltas, 97.5))


def block_ci_columns(base: pd.DataFrame, exp: pd.DataFrame, d: pd.Series) -> dict[str, float]:
    """Block-bootstrap CIs added to every comparison (never used by ``improves``): of the mean
    monthly difference ``d`` (date-ordered) and of the pooled difference of medians."""
    out: dict[str, float] = {}
    ab, ae = np.abs(base["eps"].to_numpy(float)), np.abs(exp["eps"].to_numpy(float))
    month = base["date"].to_numpy()
    for L in BLOCK_LENGTHS:
        out[f"ci95_low_mb{L}"], out[f"ci95_high_mb{L}"] = block_bootstrap_mean_ci(
            d.sort_index().to_numpy(), L
        )
        out[f"pooled_ci95_low_mb{L}"], out[f"pooled_ci95_high_mb{L}"] = pooled_delta_block_ci(
            ab, ae, month, L
        )
    return out


def seed_noise(cfg, model: str) -> float:
    """Range (max - min) of the pooled med(|eps|) across the baseline's seeds; NaN with one seed."""
    vals = []
    for s in cfg.seeds:
        p = _preds(cfg, model, s)
        if len(p):
            vals.append(float(np.median(np.abs(p["eps"]))))
    return float(max(vals) - min(vals)) if len(vals) > 1 else np.nan


def _delta_table(base: pd.DataFrame, exp: pd.DataFrame, key: pd.Series, name: str) -> pd.DataFrame:
    rows = []
    for g in sorted(key.dropna().unique()):
        b, e = base[key.loc[base.index] == g], exp[key.loc[exp.index] == g]
        if len(b) == 0:
            continue
        mb, me = np.median(np.abs(b["eps"])), np.median(np.abs(e["eps"]))
        rows.append({name: g, "N": len(b), "base_med_abs_eps": mb, "exp_med_abs_eps": me, "delta": me - mb})
    return pd.DataFrame(rows)


def compare_model(
    exp: Experiment,
    base_cfg,
    model: str,
    size_q: pd.DataFrame | None,
    base_model: str | None = None,
    seed: int | None = None,
    exclude_months: list | None = None,
) -> dict | None:
    """``model`` of the experiment against ``base_model`` of the baseline (default: same name), both
    with the same ``seed`` (default: the headline seed), so the blocks are identical."""
    base_model = base_model or model
    seed = int(seed or exp.cfg.headline_seed)
    e_all = _preds(exp.cfg, model, seed)
    b_all = _preds(base_cfg, base_model, seed)
    if e_all.empty or b_all.empty:
        return None
    b, e = paired(b_all, e_all)
    subset = "all months"
    if exclude_months:
        drop = set(pd.to_datetime(exclude_months) + pd.offsets.MonthEnd(0))
        keep_b, keep_e = ~b["date"].isin(drop), ~e["date"].isin(drop)
        b, e = b[keep_b].reset_index(drop=True), e[keep_e].reset_index(drop=True)
        subset = "excluding search months"
    mb, me = compute_metrics(b), compute_metrics(e)
    month_b, month_e = monthly_med_abs(b), monthly_med_abs(e)
    d = (month_e - month_b).dropna()
    lo, hi = bootstrap_mean_ci(d.to_numpy())
    noise = seed_noise(base_cfg, base_model)
    delta = me["med_abs_eps"] - mb["med_abs_eps"]
    row = {
        "experiment": exp.id, "family": exp.family, "title": exp.title, "model": model,
        "baseline": base_cfg.run_name, "base_model": base_model, "seed": seed, "subset": subset,
        "N_common": mb["N"], "coverage_vs_base": len(e_all) / len(b_all),
        # the experiment on everything it values (differs from exp_* when it covers more firms)
        "exp_all_N": len(e_all), "exp_all_med_abs_eps": float(np.median(np.abs(e_all["eps"]))),
        "years": f"{e['date'].min():%Y}-{e['date'].max():%Y}",
        **{f"base_{k}": mb[k] for k in HEADLINE_METRICS},
        **{f"exp_{k}": me[k] for k in HEADLINE_METRICS},
        "delta_med_abs_eps": delta,
        "share_months_better": float((d < 0).mean()) if len(d) else np.nan,
        "mean_monthly_delta": float(d.mean()) if len(d) else np.nan,
        "ci95_low": lo, "ci95_high": hi,
        "base_seed_noise": noise,
        "improves": improves(hi, delta, noise),
        "robustness": robustness(noise),
        "nw_p": nw_pvalue(d.to_numpy()),
        "mean_n_train": float(e["n_train"].mean()), "base_mean_n_train": float(b["n_train"].mean()),
        "mean_trees": float(e["best_iteration"].mean()), "base_mean_trees": float(b["best_iteration"].mean()),
    }  # fmt: skip
    row.update(block_ci_columns(b, e, d))
    ident = {"experiment": exp.id, "model": model, "base_model": base_model, "seed": seed, "subset": subset,
             "baseline": base_cfg.run_name}  # fmt: skip
    decade = (b["date"].dt.year // 10 * 10).rename("decade")
    by_dec = _delta_table(b, e, decade, "decade").assign(**ident)
    by_size = pd.DataFrame()
    if size_q is not None:
        q = b[["id", "date"]].merge(size_q, on=["id", "date"], how="left")["q_size"]
        q.index = b.index
        by_size = _delta_table(b, e, q, "size_quintile").assign(**ident)
    monthly = pd.DataFrame({"base": month_b, "exp": month_e}).reset_index().assign(**ident)
    return {"row": row, "by_decade": by_dec, "by_size": by_size, "monthly": monthly}


def holm_within_families(board: pd.DataFrame) -> pd.Series:
    """Holm-adjusted ``nw_p`` within each family, baseline and month subset (informative only)."""
    from statsmodels.stats.multitest import multipletests

    out = pd.Series(np.nan, index=board.index)
    for _, g in board.groupby(["family", "baseline", "subset"], dropna=False):
        ok = g["nw_p"].notna()
        if ok.any():
            out.loc[g.index[ok]] = multipletests(g.loc[ok, "nw_p"], method="holm")[1]
    return out


def comparison_pairs(exp: Experiment, main_baseline) -> list[tuple]:
    """(baseline config, model, baseline model, seed) of every comparison of an experiment.

    The experiment's own baseline pairs each model with ``compare_to`` (default: same name), as
    before. Each run in ``experiment.extra_baselines`` adds the pairs whose baseline model that run
    trained (its ``experiment.models``), on the seeds it shares with the experiment."""
    pairs = []
    bcfg = baseline_config(exp)
    seeds = [s for s in exp.cfg.seeds if s in bcfg.seeds] or [exp.cfg.headline_seed]
    pairs += [(bcfg, m, b, s) for m in exp.models for b in exp.baseline_models(m) for s in seeds]
    for name in exp.cfg.get("experiment.extra_baselines") or []:
        xcfg = load_config(name if str(name).endswith(".yaml") else f"{name}.yaml", root=exp.cfg.root)
        trained = set(experiment_models(xcfg)) if xcfg.get("experiment") else None
        xseeds = [s for s in exp.cfg.seeds if s in xcfg.seeds] or [exp.cfg.headline_seed]
        for m in exp.models:
            for b in exp.baseline_models(m):
                if trained is None or b in trained:
                    pairs += [(xcfg, m, b, s) for s in xseeds]
    _ = main_baseline
    return pairs


def seed_summary(board: pd.DataFrame) -> pd.DataFrame:
    """One row per experiment, model and baseline model compared on several seeds: the difference of
    med(|eps|) on each seed (each paired with the same seed of the baseline) and how many improve."""
    keys = ["experiment", "model", "base_model"]
    for extra in ("baseline", "subset"):  # absent in leaderboards written before these columns
        if extra in board:
            keys.append(extra)
    multi = board.groupby(keys)["seed"].transform("nunique") > 1
    if not multi.any():
        return pd.DataFrame()
    g = board[multi].groupby(keys)
    return g.agg(
        n_seeds=("seed", "nunique"),
        base_med_abs_eps_mean=("base_med_abs_eps", "mean"),
        exp_med_abs_eps_mean=("exp_med_abs_eps", "mean"),
        delta_mean=("delta_med_abs_eps", "mean"),
        delta_min=("delta_med_abs_eps", "min"),
        delta_max=("delta_med_abs_eps", "max"),
        seeds_better=("delta_med_abs_eps", lambda d: int((d < 0).sum())),
        seeds_improve=("improves", "sum"),
    ).reset_index()


def _manifests(cfg) -> list[dict]:
    folder = cfg.artifacts_dir("manifests")
    out = []
    for f in sorted(folder.glob("train_*.json")) if folder.exists() else []:
        try:
            m = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        out.append({k: m.get(k) for k in ("started_utc", "status", "git_commit", "image_tag", "seconds",
                                           "batch_job_id", "years", "models", "seeds")})  # fmt: skip
    return out


def _history_md(experiments: list[Experiment], board: pd.DataFrame) -> str:
    lines = [
        "# Experiment history",
        "",
        "> Generated by `relval compare`. Do not edit: the source of truth is the YAML of each",
        "> experiment (`ml/configs/experiments/`) and the run manifests.",
        "",
        f"Generated {datetime.now(timezone.utc).isoformat(timespec='seconds')}. Each experiment is paired",
        "with its baseline run (column `baseline`, headline seed) on the same firm-months. `improves` = CI of the mean monthly difference",
        "below zero, the pooled difference negative and larger than the baseline's seed spread; `robustness` says whether that",
        "spread could be measured (`not measured` when the baseline has one seed).",
        "",
    ]
    if len(board):
        cols = ["experiment", "model", "baseline", "base_model", "subset", "N_common", "base_med_abs_eps", "exp_med_abs_eps",
                "delta_med_abs_eps", "share_months_better", "ci95_low", "ci95_high", "improves", "robustness"]  # fmt: skip
        lines += ["## Summary", "", to_markdown(board[cols], ".4f"), ""]
    for exp in experiments:
        lines += [f"## {exp.id}: {exp.title}", "", f"- Family: {exp.family}",
                  f"- Config: `ml/configs/{exp.config_name}`, run `{exp.cfg.run_name}`",
                  f"- Models: {', '.join(exp.models)}; seeds {exp.cfg.seeds}",
                  f"- Hypothesis: {exp.hypothesis or '(none written)'}", ""]  # fmt: skip
        runs = _manifests(exp.cfg)
        if runs:
            lines += [to_markdown(pd.DataFrame(runs).astype(str)), ""]
        else:
            lines += ["_No training run recorded yet._", ""]
    return "\n".join(lines)


def run(log=print, root: Path | None = None) -> dict[str, int]:
    experiments = discover(root)
    if not experiments:
        log("[skip] compare: no experiment configs")
        return {}
    base_cfg = load_config("replication.yaml", root=experiments[0].cfg.root)  # main baseline
    out = base_cfg.path("reports") / "experiments"
    size_q = None
    try:
        size_q = add_quintiles(load_sample(base_cfg))[["id", "date", "q_size"]]
    except (OSError, KeyError) as exc:
        log(f"[warn] compare: no size quintiles ({exc!r})")
    rows, dec, size, monthly = [], [], [], []
    for exp in experiments:
        # every seed the experiment and its baseline share, each paired with the same seed;
        # extra baselines (experiment.extra_baselines) add their own pairs
        search = exp.cfg.get("experiment.search_months") or None
        for bcfg, model, base_model, seed in comparison_pairs(exp, base_cfg):
            sq = size_q if bcfg.run_name == base_cfg.run_name else None
            for excl in [None, search] if search else [None]:
                res = compare_model(exp, bcfg, model, sq, base_model, seed, exclude_months=excl)
                if res is None:
                    log(f"[skip] compare {exp.id} {model} vs {bcfg.run_name}/{base_model} seed {seed}: "
                        "predictions missing")  # fmt: skip
                    break
                rows.append(res["row"])
                dec.append(res["by_decade"])
                size.append(res["by_size"])
                monthly.append(res["monthly"])
                r = res["row"]
                log(f"[done] {exp.id} {model} vs {bcfg.run_name}/{base_model} seed {seed} ({r['subset']}): "
                    f"med|eps| {r['base_med_abs_eps']:.4f} -> {r['exp_med_abs_eps']:.4f} "
                    f"(CI of monthly diff {r['ci95_low']:+.4f}, {r['ci95_high']:+.4f})")  # fmt: skip
    board = pd.DataFrame(rows)
    if len(board):
        board["nw_p_holm"] = holm_within_families(board)
    cmp_dir = out / "comparison"
    if len(board):
        write_table(board, cmp_dir, "leaderboard", ".4f")
        summary = seed_summary(board)
        if len(summary):
            write_table(summary, cmp_dir, "seed_summary", ".4f")
        write_table(pd.concat(dec, ignore_index=True), cmp_dir, "by_decade", ".4f")
        if any(len(s) for s in size):
            write_table(pd.concat(size, ignore_index=True), cmp_dir, "by_size", ".4f")
        pd.concat(monthly, ignore_index=True).to_csv(cmp_dir / "monthly.csv", index=False)
        snap = out / "history" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        snap.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cmp_dir / "leaderboard.csv", snap / "leaderboard.csv")
    out.mkdir(parents=True, exist_ok=True)
    (out / "HISTORY.md").write_text(_history_md(experiments, board), encoding="utf-8")
    log(f"[done] compare: {len(board)} experiment-model rows in {cmp_dir}")
    return {"rows": len(board)}
