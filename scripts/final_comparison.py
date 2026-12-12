"""Final comparison of experiments E1-E6 against the two references, per target.

    .venv/Scripts/python scripts/final_comparison.py [--out docs/experiments/results]

References (both with five seeds, paired with the experiment's headline seed on the same
firm-months): GBM L2 = run ``replication`` (the paper) and GBM L1 = run ``experiments/e1_l1_5s``.
Every experiment model that predicts one of the three log multiples is compared with the GBM of
the same multiple in each reference. Benchmarks retrained in E3 (IND, BL, RRV) are not GBM
candidates and keep only their own comparison in ``relval compare``.

Labels (reading rule of docs/experiments/README.md):
    exploratory         complete-case blends (E5 50/50) or diagnostics: no inference
    robust improvement  CI of the mean monthly difference < 0, pooled difference < 0 and larger than
                        the reference's five-seed spread
    observed improvement  CI < 0 and pooled difference < 0, not larger than the seed spread
    no improvement      anything else (worse rows have a positive pooled difference)

``nw_p`` (Newey-West, 12 lags) and ``nw_p_holm`` (Holm within each family and reference) are
informative. Reads local predictions (sync them from S3 first, see docs/experiments/README.md).
Writes final_e1_e6.csv and final_e1_e6.md. Never writes predictions or reruns anything.

Experiments run on five seeds get a second table, final_five_seeds.csv (and a section at the end of
final_e1_e6.md), taken from the leaderboard of ``relval compare``: the difference of med(|eps|) on
each seed against the same seed of each reference, how many seeds improve and the mean RMSE.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.evaluation.metrics import compute_metrics
from relval.experiments import compare, registry
from relval.io import to_markdown
from relval.models.specs import SPECS

TARGETS = ("lnm2b", "lnv2a", "lnv2s")
EXPLORATORY = {"e5_blend_nm", "e5_blend_ml_lasso"}
# diagnostic, a search without predictions, and the five-seed reruns (their headline seed is a
# copy of the one-seed run; they appear in the five-seed table)
SKIP = {"e2_w12_leaky", "e6_tune", "e6_gbm_tuned_5s", "e6_catboost_5s", "e5_gbm_lasso_val_5s"}
FIVE_SEEDS = ("e1_l1_5s", "e4_rf_5s", "e6_gbm_tuned_5s", "e6_catboost_5s", "e5_gbm_lasso_val_5s")
REF_RUNS = {"replication": "GBM L2", "experiments/e1_l1_5s": "GBM L1"}
REFS = {"GBM L2": "replication.yaml", "GBM L1": "experiments/e1_l1_5s.yaml"}


def label(exp_id: str, ci_high: float, delta: float, noise: float) -> str:
    if exp_id in EXPLORATORY:
        return "exploratory"
    if not (np.isfinite(ci_high) and np.isfinite(delta)) or ci_high >= 0 or delta >= 0:
        return "no improvement"
    return "robust improvement" if np.isfinite(noise) and -delta > noise else "observed improvement"


def one(exp, model: str, ref_name: str, ref_cfg, noise: float, exclude=None) -> dict | None:
    target = SPECS[model].target
    seed = exp.cfg.headline_seed
    e_all = compare._preds(exp.cfg, model, seed)
    b_all = compare._preds(ref_cfg, f"ML_{target}", seed)
    if e_all.empty or b_all.empty:
        return None
    b, e = compare.paired(b_all, e_all)
    subset = "all months"
    if exclude:
        drop = set(pd.to_datetime(exclude) + pd.offsets.MonthEnd(0))
        b, e = (
            b[~b["date"].isin(drop)].reset_index(drop=True),
            e[~e["date"].isin(drop)].reset_index(drop=True),
        )
        subset = "excluding search months"
    mb, me = compute_metrics(b), compute_metrics(e)
    d = (compare.monthly_med_abs(e) - compare.monthly_med_abs(b)).dropna()
    lo, hi = compare.bootstrap_mean_ci(d.to_numpy())
    delta = me["med_abs_eps"] - mb["med_abs_eps"]
    return {
        "experiment": exp.id, "family": exp.family, "model": model, "target": target, "reference": ref_name,
        "subset": subset, "N_common": mb["N"], "coverage_of_firm_months": len(e_all) / len(b_all),
        "ref_med_abs_eps": mb["med_abs_eps"], "exp_med_abs_eps": me["med_abs_eps"], "delta_med_abs_eps": delta,
        "ref_rmse_y": mb["rmse_y"], "exp_rmse_y": me["rmse_y"], "exp_med_eps": me["med_eps"],
        "share_months_better": float((d < 0).mean()), "ci95_low": lo, "ci95_high": hi,
        "ref_seed_noise": noise, "nw_p": compare.nw_pvalue(d.to_numpy()),
        "label": label(exp.id, hi, delta, noise),
    }  # fmt: skip


def five_seeds(board: pd.DataFrame) -> pd.DataFrame:
    """One row per five-seed experiment, model, reference and month subset (GBM references only)."""
    b = board[board["experiment"].isin(FIVE_SEEDS) & board["baseline"].isin(REF_RUNS)]
    b = b[b["base_model"].str.startswith("ML_")]
    rows = []
    for key, g in b.groupby(["experiment", "model", "baseline", "subset"]):
        if g["seed"].nunique() < 2:
            continue
        g = g.sort_values("seed")
        row = dict(zip(["experiment", "model", "baseline", "subset"], key, strict=True))
        row["reference"] = REF_RUNS[row.pop("baseline")]
        row.update({f"delta_s{i + 1}": v for i, v in enumerate(g["delta_med_abs_eps"])})
        row.update({
            "delta_mean": g["delta_med_abs_eps"].mean(), "seeds_better": int((g["delta_med_abs_eps"] < 0).sum()),
            "seeds_improve": int(g["improves"].astype(bool).sum()), "n_seeds": len(g),
            "ref_rmse_y_mean": g["base_rmse_y"].mean(), "exp_rmse_y_mean": g["exp_rmse_y"].mean(),
        })  # fmt: skip
        rows.append(row)
    return pd.DataFrame(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/experiments/results")
    ap.add_argument("--leaderboard", default="reports/experiments/comparison/leaderboard.csv")
    args = ap.parse_args()
    out = Path(args.out)
    refs = {name: load_config(path) for name, path in REFS.items()}
    noise = {(name, t): compare.seed_noise(cfg, f"ML_{t}") for name, cfg in refs.items() for t in TARGETS}
    rows = []
    for exp in registry.discover():
        if exp.id in SKIP:
            continue
        search = exp.cfg.get("experiment.search_months") or None
        for model in exp.models:
            spec = SPECS[model]
            if spec.target not in TARGETS or spec.kind in ("ind", "bl", "ols_log", "rrv", "bg"):
                continue
            for ref_name, ref_cfg in refs.items():
                if exp.id == "e1_l1_5s" and ref_name == "GBM L1":
                    continue  # the reference itself
                for excl in [None, search] if search else [None]:
                    r = one(exp, model, ref_name, ref_cfg, noise[(ref_name, spec.target)], excl)
                    if r:
                        rows.append(r)
                        print(f"{exp.id:20s} {model:20s} vs {ref_name}: {r['ref_med_abs_eps']:.4f} -> "
                              f"{r['exp_med_abs_eps']:.4f} ({r['label']}, {r['subset']})")  # fmt: skip
    res = pd.DataFrame(rows)
    res["nw_p_holm"] = compare.holm_within_families(res.rename(columns={"reference": "baseline"}))
    out.mkdir(parents=True, exist_ok=True)
    res.to_csv(out / "final_e1_e6.csv", index=False)
    cols = ["target", "reference", "experiment", "model", "subset", "ref_med_abs_eps", "exp_med_abs_eps",
            "delta_med_abs_eps", "exp_rmse_y", "share_months_better", "ci95_low", "ci95_high", "label"]  # fmt: skip
    text = to_markdown(res.sort_values(["target", "reference", "delta_med_abs_eps"])[cols], ".4f")
    five = five_seeds(pd.read_csv(args.leaderboard))
    if not five.empty:
        five = five.sort_values(["model", "reference", "experiment", "subset"])
        five.to_csv(out / "final_five_seeds.csv", index=False)
        text += (
            "\n\n## Five seeds\n\nDifference of med(|eps|) on each seed (s1 = 20230301 ... s5 = 20230305), "
            "each paired with the same seed of the reference; `seeds_improve` counts the seeds where the "
            "reading rule holds.\n\n" + to_markdown(five, ".4f")
        )
    (out / "final_e1_e6.md").write_text(text, encoding="utf-8")
    print(f"written {out / 'final_e1_e6.csv'} ({len(res)} rows)")


if __name__ == "__main__":
    main()
