"""Audit of E1-E6 on stored predictions (2026-12-07). Trains nothing and reads nothing from AWS.

    .venv/Scripts/python scripts/audit_e1_e6.py [--out docs/experiments/results/audit_20261207]
                                                [--parts ci,e5,tails] [--workers 4]

ci     Every comparison of the leaderboard snapshot (comparison_20261207) and of final_e1_e6:
       the published IID CI next to circular moving-block bootstrap CIs (12 and 24 months) of
       (a) the mean monthly difference of medians (the estimator the IID CI is about) and
       (b) the published estimator, the difference of pooled medians. For each, the label the
       reading rule would give with that CI. ``improves`` itself is not changed.
       Rows whose predictions are not stored locally (seeds 2-5 of e6_gbm_tuned_5s) get (a) from
       the stored monthly series and no (b).
e5     E5 cross-fitted by year parity: the GBM weight is chosen on the validation predictions of
       even years and applied to the test predictions of odd years, and the other way round, so a
       test firm-month never helped choose its own weight. Compared with GBM L2 and GBM L1.
tails  Tail of |eps| (mean, p90, p95), rmse_y and negative predicted equity per model, on the
       firm-months every model values, plus negative equity by decade.

Writes CSV and Markdown files under --out; never overwrites earlier results.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.evaluation.metrics import compute_metrics
from relval.experiments import compare, registry
from relval.io import to_markdown

RESULTS = Path("docs/experiments/results")
BOARD = RESULTS / "comparison_20261207" / "leaderboard.csv"
FINAL = RESULTS / "final_e1_e6.csv"
MONTHLY = Path("reports/experiments/comparison/monthly.csv")
REF_RUN = {"GBM L2": "replication", "GBM L1": "experiments/e1_l1_5s"}
EXPLORATORY = {"e5_blend_nm", "e5_blend_ml_lasso", "e2_w12_leaky"}
KEY = ["experiment", "model", "baseline", "base_model", "seed", "subset"]
TARGETS = ("lnm2b", "lnv2a", "lnv2s")


def run_config(run_name: str):
    return load_config("replication.yaml" if run_name == "replication" else f"{run_name}.yaml")


def label(exp_id: str, hi: float, delta: float, noise: float) -> str:
    if exp_id in EXPLORATORY:
        return "exploratory"
    if not compare.improves(hi, delta, noise):
        return "no improvement"
    return "robust improvement" if np.isfinite(noise) else "improvement (noise not measured)"


# ---- part ci -------------------------------------------------------------------------------------
def comparison_keys() -> pd.DataFrame:
    board = pd.read_csv(BOARD)
    rows = board[KEY + ["delta_med_abs_eps", "ci95_low", "ci95_high", "base_seed_noise", "improves"]].copy()
    rows["source"] = "leaderboard"
    final = pd.read_csv(FINAL)
    f = pd.DataFrame({
        "experiment": final["experiment"], "model": final["model"], "baseline": final["reference"].map(REF_RUN),
        "base_model": "ML_" + final["target"], "seed": 20230301, "subset": final["subset"],
        "delta_med_abs_eps": final["delta_med_abs_eps"], "ci95_low": final["ci95_low"],
        "ci95_high": final["ci95_high"], "base_seed_noise": final["ref_seed_noise"], "improves": np.nan,
        "source": "final_e1_e6",
    })  # fmt: skip
    allr = pd.concat([rows, f], ignore_index=True)
    return allr.drop_duplicates(KEY, keep="first").reset_index(drop=True)


def one_ci(args) -> dict:
    key, search = args
    exp_cfg = run_config(f"experiments/{key['experiment']}")
    base_cfg = run_config(key["baseline"])
    e_all = compare._preds(exp_cfg, key["model"], int(key["seed"]))
    b_all = compare._preds(base_cfg, key["base_model"], int(key["seed"]))
    out = dict(key)
    if e_all.empty or b_all.empty:
        out["pooled_available"] = False
        return out
    b, e = compare.paired(b_all, e_all)
    if key["subset"] == "excluding search months":
        drop = set(pd.to_datetime(search) + pd.offsets.MonthEnd(0))
        b, e = (
            b[~b["date"].isin(drop)].reset_index(drop=True),
            e[~e["date"].isin(drop)].reset_index(drop=True),
        )
    d = (compare.monthly_med_abs(e) - compare.monthly_med_abs(b)).dropna()
    lo, hi = compare.bootstrap_mean_ci(d.to_numpy())
    out.update({"N_common": len(b), "n_months": len(d), "delta_recomputed": float(np.median(np.abs(e["eps"])) - np.median(np.abs(b["eps"]))),
                "mean_monthly_delta": float(d.mean()), "ci95_low_iid": lo, "ci95_high_iid": hi, "pooled_available": True})  # fmt: skip
    out.update(compare.block_ci_columns(b, e, d))
    return out


def monthly_only(key: dict, monthly: pd.DataFrame) -> dict:
    m = monthly
    for k in KEY:
        m = m[m[k] == key[k]]
    out = dict(key, pooled_available=False)
    if m.empty:
        return out
    d = (m.sort_values("date")["exp"] - m.sort_values("date")["base"]).dropna().to_numpy()
    lo, hi = compare.bootstrap_mean_ci(d)
    out.update(
        {"n_months": len(d), "mean_monthly_delta": float(d.mean()), "ci95_low_iid": lo, "ci95_high_iid": hi}
    )
    for L in compare.BLOCK_LENGTHS:
        out[f"ci95_low_mb{L}"], out[f"ci95_high_mb{L}"] = compare.block_bootstrap_mean_ci(d, L)
    return out


def part_ci(out: Path, workers: int) -> None:
    keys = comparison_keys()
    exps = {x.id: x for x in registry.discover()}
    jobs = []
    for k in keys[KEY].to_dict("records"):
        search = exps[k["experiment"]].cfg.get("experiment.search_months") or []
        jobs.append((k, search))
    print(f"[ci] {len(jobs)} comparisons")
    with ProcessPoolExecutor(workers) as pool:
        res = list(pool.map(one_ci, jobs, chunksize=1))
    monthly = None
    for i, r in enumerate(res):
        if not r.get("pooled_available") and "ci95_low_iid" not in r:
            monthly = pd.read_csv(MONTHLY, parse_dates=["date"]) if monthly is None else monthly
            res[i] = monthly_only(r, monthly)
    df = keys.merge(pd.DataFrame(res), on=KEY, how="left")
    noise = df["base_seed_noise"]
    df["label_published"] = [
        label(x, h, dl, n)
        for x, h, dl, n in zip(df["experiment"], df["ci95_high"], df["delta_med_abs_eps"], noise, strict=True)
    ]
    for L in compare.BLOCK_LENGTHS:
        df[f"label_mean_mb{L}"] = [
            label(x, h, dl, n)
            for x, h, dl, n in zip(
                df["experiment"], df[f"ci95_high_mb{L}"], df["delta_med_abs_eps"], noise, strict=True
            )
        ]
        df[f"label_pooled_mb{L}"] = [
            label(x, h, dl, n) if np.isfinite(h) else "not available"
            for x, h, dl, n in zip(df["experiment"], df[f"pooled_ci95_high_mb{L}"], df["delta_med_abs_eps"], noise, strict=True)
        ]  # fmt: skip
    df.to_csv(out / "block_ci.csv", index=False)
    alt = [c for c in df.columns if c.startswith("label_") and c != "label_published"]
    changed = df[
        df[alt].apply(
            lambda r: any(v not in (df.loc[r.name, "label_published"], "not available") for v in r), axis=1
        )
    ]
    changed.to_csv(out / "block_ci_label_changes.csv", index=False)
    cols = ["experiment", "model", "baseline", "seed", "subset", "delta_med_abs_eps", "ci95_high", "ci95_high_mb12",
            "ci95_high_mb24", "pooled_ci95_high_mb12", "pooled_ci95_high_mb24", "base_seed_noise", "label_published", *alt]  # fmt: skip
    (out / "block_ci_label_changes.md").write_text(
        to_markdown(changed[cols], ".4f") if len(changed) else "No label changes.\n", encoding="utf-8"
    )
    print(f"[ci] written {len(df)} rows; {len(changed)} with a different label under some block CI")


# ---- part e5 -------------------------------------------------------------------------------------
def part_e5(out: Path) -> None:
    from relval.io import read_partitioned
    from relval.models.blend import blend_cfg, choose_weight, validation_scores
    from relval.models.runner import load_sample
    from relval.targets.multiples import to_equity_value, valuation_error

    cfg = load_config("experiments/e5_gbm_lasso_val.yaml")
    grid = blend_cfg(cfg.data)["weight_grid"]
    scale = load_sample(cfg)[["id", "date", "M", "B", "A", "S", "D"]]
    refs = {name: run_config(run) for name, run in REF_RUN.items()}
    rows = []
    for t in TARGETS:
        parts = read_partitioned(cfg.artifacts_dir("blend_parts", f"LASSOALL_{t}", 20230301))
        parts["date"] = pd.to_datetime(parts["date"])
        parts = parts.merge(scale, on=["id", "date"], how="left")
        par = parts["date"].dt.year % 2
        val, test = parts[parts["role"] == "validation"], parts[parts["role"] == "test"]
        w_even = choose_weight(validation_scores(val[par.loc[val.index] == 0], t, grid))
        w_odd = choose_weight(validation_scores(val[par.loc[val.index] == 1], t, grid))
        w_all = choose_weight(validation_scores(val, t, grid))
        test = test.assign(
            w=np.where(par.loc[test.index] == 1, w_even, w_odd)
        )  # weight from the other parity
        yhat = test["w"] * test["gbm"] + (1 - test["w"]) * test["lasso"]
        mhat = to_equity_value(yhat, t, test["B"], test["A"], test["S"], test["D"])
        cross = pd.DataFrame({"id": test["id"], "date": test["date"], "eps": valuation_error(mhat, test["M"]),
                              "y": test["y"], "yhat": yhat})  # fmt: skip
        published = read_partitioned(cfg.predictions_dir(f"GBMLASSO_{t}", 20230301))
        for ref_name, rcfg in refs.items():
            base = compare._preds(rcfg, f"ML_{t}", 20230301)
            for name, pred in (
                ("cross-fitted by year parity", cross),
                ("published (one weight, all years)", published),
            ):
                b, e = compare.paired(base, pred)
                d = (compare.monthly_med_abs(e) - compare.monthly_med_abs(b)).dropna()
                lo, hi = compare.bootstrap_mean_ci(d.to_numpy())
                plo, phi = compare.pooled_delta_block_ci(
                    np.abs(b["eps"].to_numpy()), np.abs(e["eps"].to_numpy()), b["date"].to_numpy(), 12
                )
                delta = float(np.median(np.abs(e["eps"])) - np.median(np.abs(b["eps"])))
                noise = compare.seed_noise(rcfg, f"ML_{t}")
                rows.append({"target": t, "reference": ref_name, "version": name, "w_gbm_even_val": w_even,
                             "w_gbm_odd_val": w_odd, "w_gbm_all_val": w_all, "N": len(b),
                             "ref_med_abs_eps": float(np.median(np.abs(b["eps"]))), "exp_med_abs_eps": float(np.median(np.abs(e["eps"]))),
                             "delta_med_abs_eps": delta, "share_months_better": float((d < 0).mean()),
                             "ci95_low_iid": lo, "ci95_high_iid": hi, "pooled_ci95_low_mb12": plo, "pooled_ci95_high_mb12": phi,
                             "ref_seed_noise": noise, "label": label("e5_gbm_lasso_val", hi, delta, noise)})  # fmt: skip
        print(f"[e5] {t}: weight even-year val {w_even:.2f}, odd-year val {w_odd:.2f}, all {w_all:.2f}")
    df = pd.DataFrame(rows)
    df.to_csv(out / "e5_crossfit.csv", index=False)
    (out / "e5_crossfit.md").write_text(to_markdown(df, ".4f"), encoding="utf-8")


# ---- part tails ----------------------------------------------------------------------------------
TAIL_MODELS = [
    ("GBM L2 (replication)", "replication", "ML_{t}"),
    ("GBM L1 (e1_l1_5s)", "experiments/e1_l1_5s", "ML_{t}"),
    ("GBM Huber (e1_huber)", "experiments/e1_huber", "ML_{t}"),
    ("GBM window 12m aligned (e2_w12_aligned)", "experiments/e2_w12_aligned", "ML_{t}"),
    ("Random forest (e4_rf)", "experiments/e4_rf", "RF_{t}"),
    ("GBM + LASSO (e5_gbm_lasso_val)", "experiments/e5_gbm_lasso_val", "GBMLASSO_{t}"),
    ("CatBoost (e6_catboost)", "experiments/e6_catboost", "CB_{t}"),
    ("Tuned GBM (e6_gbm_tuned)", "experiments/e6_gbm_tuned", "ML_{t}"),
]


def part_tails(out: Path) -> None:
    rows, neg = [], []
    for t in TARGETS:
        preds = {}
        for name, run, model in TAIL_MODELS:
            p = compare._preds(run_config(run), model.format(t=t), 20230301)
            preds[name] = p.set_index(["id", "date"]).sort_index()
        common = None
        for p in preds.values():
            common = p.index if common is None else common.intersection(p.index)
        for name, p in preds.items():
            q = p.loc[common].reset_index()
            a = np.abs(q["eps"].to_numpy(float))
            m = compute_metrics(q)
            rows.append({"target": t, "model": name, "N": len(q), "med_abs_eps": m["med_abs_eps"], "mean_abs_eps": float(a.mean()),
                         "p90_abs_eps": float(np.percentile(a, 90)), "p95_abs_eps": float(np.percentile(a, 95)),
                         "p99_abs_eps": float(np.percentile(a, 99)), "rmse_y": m["rmse_y"],
                         "n_negative_Mhat": int((q["Mhat"] < 0).sum()), "pct_negative_Mhat": float((q["Mhat"] < 0).mean() * 100)})  # fmt: skip
            dec = (q["date"].dt.year // 10 * 10).rename("decade")
            g = q.assign(neg=q["Mhat"] < 0).groupby(dec)["neg"].agg(["sum", "size"]).reset_index()
            neg += [
                {
                    "target": t,
                    "model": name,
                    "decade": int(r.decade),
                    "n_negative_Mhat": int(r["sum"]),
                    "N": int(r["size"]),
                }
                for _, r in g.iterrows()
            ]
        print(f"[tails] {t}: {len(common):,} common firm-months")
    df = pd.DataFrame(rows)
    df.to_csv(out / "tail_metrics.csv", index=False)
    (out / "tail_metrics.md").write_text(to_markdown(df, ".4f"), encoding="utf-8")
    pd.DataFrame(neg).to_csv(out / "negative_equity_by_decade.csv", index=False)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(RESULTS / "audit_20261207"))
    ap.add_argument("--parts", default="ci,e5,tails")
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    parts = a.parts.split(",")
    if "e5" in parts:
        part_e5(out)
    if "tails" in parts:
        part_tails(out)
    if "ci" in parts:
        part_ci(out, a.workers)


if __name__ == "__main__":
    main()
