"""Validation of the per-firm explanations of the tuned GBM (M6a).

1. Identities on every stored firm-month (1990-2019, three targets): base + sum(SHAP) = prediction,
   and the contributions in units of multiple add up to (predicted multiple - base multiple) with
   the sign of their SHAP value.
2. Stability across seeds: for a set of months the models of seeds 2-5 are refitted locally (their
   own random blocks, as in the stored predictions, which they must reproduce exactly) and the
   SHAP values of every firm are compared with seed 1's: rank correlation of the absolute
   contributions, overlap of the five largest, sign agreement of the largest.
3. Economic direction: within-month rank correlation between an input and its own SHAP value
   (positive = a higher value raises the multiple), for the inputs that weigh most.

    python scripts/explain_validate.py [--months 1991-06,1995-06,...] [--skip-seeds]

Writes aggregated tables (no firm rows) to ``docs/experiments/results/explain_<date>/``.
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import spearmanr

from relval.config import load_config
from relval.explain.firm import exp_shapley
from relval.explain.store import DEFAULT_RUN, month_end
from relval.features.registry import CATEGORIES, CATEGORY_OF, FEATURES
from relval.io import read_parquet, read_partitioned
from relval.models.runner import fit_gbm_block, load_sample
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks
from relval.targets.multiples import LOG_TARGETS, target_values

MONTHS = ["1991-06", "1995-06", "1999-06", "2003-06", "2007-06", "2011-06", "2015-06", "2019-06"]
SEEDS = [20230301, 20230302, 20230303, 20230304, 20230305]


def identities(cfg, seed: int) -> pd.DataFrame:
    rows = []
    for t in LOG_TARGETS:
        model = f"ML_{t}"
        shap = read_partitioned(cfg.artifacts_dir("shap", model, seed))
        pred = read_partitioned(cfg.predictions_dir(model, seed))[["id", "date", "yhat"]]
        df = shap.merge(pred, on=["id", "date"], how="inner", validate="one_to_one")
        phi = df[FEATURES].to_numpy(dtype=float)
        base = df["base_value"].to_numpy(dtype=float)
        log_err = np.abs(base + np.nansum(phi, axis=1) - df["yhat"].to_numpy())
        t0 = time.time()
        mult_err, sign_bad, n_active = np.empty(len(df)), 0, np.empty(len(df))
        for i in range(len(df)):
            c = exp_shapley(phi[i], base[i])
            target = np.exp(base[i] + np.nansum(phi[i])) - np.exp(base[i])
            mult_err[i] = abs(c.sum() - target) / np.exp(base[i] + np.nansum(phi[i]))
            sign_bad += int(((np.sign(c) * np.sign(np.nan_to_num(phi[i]))) < 0).sum())
            n_active[i] = (np.nan_to_num(phi[i]) != 0).sum()
        rows.append(
            {"target": t, "firm_months": len(df), "n_shap": len(shap), "n_pred": len(pred),
             "max_abs_log_error": float(log_err.max()), "p99_abs_log_error": float(np.quantile(log_err, 0.99)),
             "max_rel_multiple_error": float(mult_err.max()), "contributions_with_wrong_sign": sign_bad,
             "median_inputs_used": float(np.median(n_active)), "seconds_allocation": round(time.time() - t0, 1)}
        )  # fmt: skip
        print(rows[-1], flush=True)
    return pd.DataFrame(rows)


def month_shap(cfg, sample: pd.DataFrame, month: str, target: str, seed: int) -> tuple[pd.DataFrame, float]:
    """SHAP of every firm of the month from the refitted models of one seed; also the largest
    difference between the refitted and the stored predictions."""
    d = month_end(month)
    spec = SPECS[f"ML_{target}"]
    df = add_blocks(sample[sample["date"] == d], seed, int(cfg["splits"]["n_blocks"]))
    y = target_values(df, target)
    stored = read_parquet(cfg.predictions_dir(spec.name, seed) / f"year={d.year}.parquet")
    stored = stored[stored["date"] == d].set_index("id")["yhat"]
    parts, diff = [], 0.0
    for k in range(int(cfg["splits"]["n_blocks"])):
        blk = fit_gbm_block(spec, df, y, k, cfg.data, seed, {})
        if blk is None:
            continue
        ids = df["id"].to_numpy()[blk.test]
        diff = max(
            diff,
            float(np.nanmax(np.abs(blk.model.predict(blk.X[blk.test]) - stored.reindex(ids).to_numpy()))),
        )
        sv = blk.model.shap(blk.X[blk.test])
        parts.append(pd.DataFrame(sv[:, :-1], columns=blk.columns, index=ids))
    return pd.concat(parts).sort_index(), diff


def stability(cfg, months: list[str]) -> tuple[pd.DataFrame, pd.DataFrame]:
    """``cfg``: the five-seed run (same frozen hyperparameters, its predictions hold all five seeds)."""
    sample = load_sample(cfg)
    per_firm, checks = [], []
    for month in months:
        for t in LOG_TARGETS:
            t0 = time.time()
            ref, _ = month_shap(cfg, sample, month, t, SEEDS[0])
            for seed in SEEDS[1:]:
                other, diff = month_shap(cfg, sample, month, t, seed)
                checks.append(
                    {"month": month, "target": t, "seed": seed, "max_abs_diff_vs_stored_yhat": diff}
                )
                common = ref.index.intersection(other.index)
                for level in ("variable", "category"):
                    a, b = ref.loc[common, FEATURES], other.loc[common, FEATURES]
                    if level == "category":  # SHAP is additive: a category's contribution is the sum
                        a = pd.DataFrame({c: a[m].sum(axis=1) for c, m in CATEGORIES.items()})
                        b = pd.DataFrame({c: b[m].sum(axis=1) for c, m in CATEGORIES.items()})
                    a, b = a.to_numpy(), b.to_numpy()
                    for i in range(len(common)):
                        ra, rb = np.abs(a[i]), np.abs(b[i])
                        k = 5 if level == "variable" else 3  # of 97 inputs / of 11 categories
                        lead = int(np.argmax(ra))
                        per_firm.append(
                            {"level": level, "month": month, "target": t, "seed": seed,
                             "spearman_abs": spearmanr(ra, rb).statistic,
                             "pearson_phi": float(np.corrcoef(a[i], b[i])[0, 1]),
                             "top_k_overlap": len(set(np.argsort(-ra)[:k]) & set(np.argsort(-rb)[:k])) / k,
                             "top1_same": lead == int(np.argmax(rb)),
                             "top1_same_sign": np.sign(a[i, lead]) == np.sign(b[i, lead])}
                        )  # fmt: skip
            print(f"[done] stability {month} {t} {time.time() - t0:.0f}s", flush=True)
    pf = pd.DataFrame(per_firm)
    summary = pf.groupby(["level", "target"])[
        ["spearman_abs", "pearson_phi", "top_k_overlap", "top1_same", "top1_same_sign"]
    ].agg(["mean", "median"])
    summary.columns = [f"{a}_{b}" for a, b in summary.columns]
    summary["firm_seed_pairs"] = pf.groupby(["level", "target"]).size()
    return summary.reset_index(), pd.DataFrame(checks)


def direction(cfg, seed: int, top: int = 15) -> pd.DataFrame:
    sample = load_sample(cfg)[["id", "date", *FEATURES]]
    rows = []
    for t in LOG_TARGETS:
        shap = read_partitioned(cfg.artifacts_dir("shap", f"ML_{t}", seed))
        df = shap.merge(sample, on=["id", "date"], suffixes=("_phi", ""))
        imp = shap[FEATURES].abs().mean().sort_values(ascending=False)
        for f in imp.index[:top]:
            if f == "industry":
                continue
            x = df.groupby("date")[f].rank(pct=True)
            p = df[f"{f}_phi"]
            ok = x.notna() & p.notna()
            rows.append({"target": t, "variable": f, "category": CATEGORY_OF[f], "mean_abs_shap": imp[f],
                         "rank_corr_value_vs_shap": spearmanr(x[ok], p[ok]).statistic})  # fmt: skip
    return pd.DataFrame(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--months", default=",".join(MONTHS))
    ap.add_argument("--skip-seeds", action="store_true")
    ap.add_argument("--only-seeds", action="store_true", help="skip identities and direction")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    cfg = load_config(DEFAULT_RUN)
    out = Path(args.out or f"docs/experiments/results/explain_{pd.Timestamp.today():%Y%m%d}")
    out.mkdir(parents=True, exist_ok=True)
    if not args.only_seeds:
        identities(cfg, cfg.headline_seed).to_csv(out / "identities.csv", index=False)
        direction(cfg, cfg.headline_seed).to_csv(out / "direction.csv", index=False)
    meta = {"run": DEFAULT_RUN, "seed": cfg.headline_seed}
    if not args.skip_seeds:
        months = args.months.split(",")
        summ, checks = stability(load_config("experiments/e6_gbm_tuned_5s.yaml"), months)
        summ.to_csv(out / "seed_stability.csv", index=False)
        checks.to_csv(out / "seed_refit_checks.csv", index=False)
        meta.update(
            {
                "months": months,
                "seeds": SEEDS,
                "max_refit_diff": float(checks["max_abs_diff_vs_stored_yhat"].max()),
            }
        )
    (out / "manifest.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[written] {out}")


if __name__ == "__main__":
    main()
