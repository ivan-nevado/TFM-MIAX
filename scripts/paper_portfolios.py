"""Long-short portfolios of the paper (section 4.3, Table 3 and IA.7) for the replication's GBM, the
tuned GBM (M6a) and the other five-seed models, from stored test predictions. Trains nothing and
reads nothing from AWS (sync the predictions first, see docs/experiments/README.md).

    .venv/Scripts/python scripts/paper_portfolios.py [--out docs/experiments/results/portfolios_20261212]

Specification: ``relval.evaluation.paper_portfolios``. Formation January 1990 - November 2019,
holding February 1990 - December 2019 (359 months), NYSE quintile breakpoints, Q5 - Q1, value
weights (month-t equity value) and equal weights without firms below the NYSE 20th size
percentile, Newey-West t with three lags, FF6 alpha.

Variants (robustness; ``base`` is the specification above):
    base                 panel returns (LSEG; returns above +300% treated as missing, as in the panel)
    delisting 0%         base, plus a 0% return in the delisting month of delisted firms whose last
                         valid return falls in January 1990 - November 2019, where it is missing
    delisting -30%       the same with -30% (Shumway 1997)
    all-firm breakpoints quintile breakpoints from every firm instead of NYSE firms
    no +300% filter      raw LSEG returns, without the panel's +300% guard
    market-value fill    missing returns of month t+1 replaced by mv(t+1) / mv(t) - 1 (no dividends,
                         share issues count as returns; the +300% guard applies)

Subsets of holding months: all, 1990-1999, 2000-2009, 2010-2019 and, for every model, the months
whose formation month was not used by the E6a search (36 months; it matters for M6a only).
Paired test: monthly difference of long-short returns, M6a minus the paper's GBM, same target,
seed, weighting and variant (Newey-West mean and FF6 alpha of the difference); also on the average
of the five seeds.

Writes only aggregated monthly series and statistics (no firm identifiers) under --out and checks
that the stored predictions are byte-identical before and after.
"""

from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.data import french
from relval.data.lseg import LsegAdapter
from relval.evaluation import paper_portfolios as pp
from relval.evaluation import portfolios
from relval.io import to_markdown
from relval.models.runner import load_sample
from relval.models.specs import SPECS
from relval.reporting.compare import load_paper

TARGETS = ("lnm2b", "lnv2a", "lnv2s")
SEEDS = (20230301, 20230302, 20230303, 20230304, 20230305)
# label, config, model prefix (the model is prefix + target), seeds
RUNS = [
    ("GBM paper (L2)", "replication.yaml", "ML_", SEEDS),
    ("GBM tuned (M6a)", "experiments/e6_gbm_tuned_5s.yaml", "ML_", SEEDS),
    ("GBM L1", "experiments/e1_l1_5s.yaml", "ML_", SEEDS),
    ("Random forest", "experiments/e4_rf_5s.yaml", "RF_", SEEDS),
    ("CatBoost", "experiments/e6_catboost_5s.yaml", "CB_", SEEDS),
    ("GBM + LASSO", "experiments/e5_gbm_lasso_val_5s.yaml", "GBMLASSO_", SEEDS),
]
BENCHMARKS = ["BL_m2b", "BL_v2a", "BL_v2s", "IND_m2b", "IND_v2a", "IND_v2s", "RRV"]  # replication, seed 1
VARIANTS = [
    "base",
    "delisting 0%",
    "delisting -30%",
    "all-firm breakpoints",
    "no +300% filter",
    "market-value fill",
]
WEIGHTS = ("vw", "ew")
GBM, TUNED = "GBM paper (L2)", "GBM tuned (M6a)"


def return_columns(sample: pd.DataFrame, market: pd.DataFrame, max_ret: float) -> pd.DataFrame:
    """id, date, nyse, ret_next (panel) and the two alternative returns of month t+1."""
    mk = market[["id", "date", "ret", "mv"]]
    nxt = mk.assign(date=mk["date"] - pd.offsets.MonthEnd(1)).rename(
        columns={"ret": "ret_raw", "mv": "mv_next"}
    )
    info = sample[["id", "date", "nyse", "ret_next"]].merge(nxt, on=["id", "date"], how="left")
    info = info.merge(mk[["id", "date", "mv"]], on=["id", "date"], how="left")
    proxy = info["mv_next"] / info["mv"] - 1.0
    proxy = proxy.where((info["mv"] > 0) & (proxy <= max_ret))
    info["ret_next_raw"] = info["ret_raw"]
    info["ret_next_mvfill"] = info["ret_next"].fillna(proxy)
    # the panel's ret_next must be the raw return of t+1 with the +300% guard
    guarded = info["ret_raw"].where(info["ret_raw"] <= max_ret)
    bad = ~np.isclose(guarded.fillna(-999), info["ret_next"].fillna(-999))
    if bad.any():
        raise ValueError(f"{int(bad.sum())} firm-months: panel ret_next differs from the raw return")
    return info


def load_preds(cfg, model: str, seed: int) -> tuple[pd.DataFrame, list[Path]]:
    d = cfg.predictions_dir(model, seed)
    files = sorted(d.rglob("*.parquet"))
    if not files:
        raise FileNotFoundError(f"no predictions in {d}")
    df = pd.concat(
        [pd.read_parquet(f, columns=["id", "date", "block", "eps", "M"]) for f in files], ignore_index=True
    )
    return df, files


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/experiments/results/portfolios_20261212")
    args = ap.parse_args()
    out = Path(args.out)
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} exists and is not empty: write a new snapshot instead")

    base_cfg = load_config("replication.yaml")
    search = load_config("experiments/e6_gbm_tuned.yaml").get("experiment.search_months")
    sample = load_sample(base_cfg)
    market = LsegAdapter(base_cfg.path("raw") / "lseg").load().market
    info = return_columns(sample, market, float(base_cfg["panel"]["max_monthly_return"]))
    factors = french.load_factors(base_cfg.path("external"))

    delisted = sample.loc[sample["origen"].eq("desl"), "id"].unique()
    events = pp.delisting_events(market, delisted)
    in_sample_events = events.merge(sample[["id", "date", "ret_next"]], on=["id", "date"], how="inner")
    print(f"delisted firms in the sample: {len(delisted)}; with the last valid return in "
          f"1990-01..2019-11: {len(events)}; of those in the sample that month: {len(in_sample_events)}, "
          f"with a missing return of t+1: {int(in_sample_events['ret_next'].isna().sum())}")  # fmt: skip

    jobs = []  # (label, model, target, seed, cfg)
    for label, cfg_path, prefix, seeds in RUNS:
        cfg = load_config(cfg_path)
        for t in TARGETS:
            for s in seeds:
                jobs.append((label, prefix + t, t, s, cfg))
    for m in BENCHMARKS:
        jobs.append(("benchmark", m, SPECS[m].target, base_cfg.headline_seed, base_cfg))

    all_files: list[Path] = []
    frames = {}
    for label, model, _t, s, cfg in jobs:
        df, files = load_preds(cfg, model, s)
        all_files += files
        frames[(label, model, s)] = df
    digest_before = pp.files_digest(all_files)
    print(f"{len(jobs)} prediction sets, {len(all_files)} files, sha256 {digest_before[:16]}...")

    series, rows, changed = {}, [], {}
    for label, model, t, s, _cfg in jobs:
        preds = frames[(label, model, s)].copy()
        for variant in VARIANTS:
            col = {"no +300% filter": "ret_next_raw", "market-value fill": "ret_next_mvfill"}.get(
                variant, "ret_next"
            )
            data = pp.formation_data(preds, info, col)
            if variant.startswith("delisting"):
                data, n = pp.fill_delisting(
                    data, events, 0.0 if variant == "delisting 0%" else pp.SHUMWAY_RETURN
                )
                changed[(label, model, s, variant)] = n
            bp = "all" if variant == "all-firm breakpoints" else "nyse"
            for w in WEIGHTS:
                rets = pp.sort_returns(data, 5, w, bp)
                key = (label, model, t, s, w, variant)
                series[key] = rets["ls"]
                for sub, mask in pp.subsets(rets.index, search).items():
                    st = pp.stats(rets["ls"][mask], factors)
                    st.update({
                        "run": label, "model": model, "target": t, "seed": s, "weighting": w, "variant": variant,
                        "subset": sub, "avg_n_q1": float(rets["n1"][mask].mean()), "avg_n_q5": float(rets["n5"][mask].mean()),
                    })  # fmt: skip
                    rows.append(st)
        print(f"[done] {label:16s} {model:16s} seed {s}")

    stats = pd.DataFrame(rows)
    lead = ["run", "model", "target", "seed", "weighting", "variant", "subset"]
    stats = stats[lead + [c for c in stats.columns if c not in lead]]

    # ---- paired test: M6a minus the paper's GBM ------------------------------------------------
    paired = []
    for t in TARGETS:
        for w in WEIGHTS:
            for variant in VARIANTS:
                diffs = {}
                for s in SEEDS:
                    a, b = (
                        series[(TUNED, f"ML_{t}", t, s, w, variant)],
                        series[(GBM, f"ML_{t}", t, s, w, variant)],
                    )
                    diffs[s] = (a - b).dropna()
                diffs["mean of 5 seeds"] = pd.concat(
                    [series[(TUNED, f"ML_{t}", t, s, w, variant)] for s in SEEDS], axis=1).mean(axis=1) - pd.concat(
                    [series[(GBM, f"ML_{t}", t, s, w, variant)] for s in SEEDS], axis=1).mean(axis=1)  # fmt: skip
                for s, d in diffs.items():
                    d = d.dropna()
                    for sub, mask in pp.subsets(d.index, search).items():
                        st = pp.stats(d[mask], factors)
                        paired.append({"target": t, "weighting": w, "variant": variant, "seed": s, "subset": sub,
                                       **{k: st.get(k, np.nan) for k in ("n_months", "mean", "mean_t", "mean_p", "alpha",
                                                                          "alpha_t", "alpha_p", "share_positive")}})  # fmt: skip
    paired = pd.DataFrame(paired)

    # ---- seed summary --------------------------------------------------------------------------
    g = stats[stats["run"] != "benchmark"].groupby(["run", "target", "weighting", "variant", "subset"])
    summary = g.agg(
        n_seeds=("seed", "nunique"), n_months=("n_months", "first"),
        mean=("mean", "mean"), mean_min=("mean", "min"), mean_max=("mean", "max"),
        mean_t_min=("mean_t", "min"), mean_t_max=("mean_t", "max"),
        seeds_mean_p05=("mean_p", lambda x: int((x < 0.05).sum())),
        alpha=("alpha", "mean"), alpha_min=("alpha", "min"), alpha_max=("alpha", "max"),
        alpha_t_min=("alpha_t", "min"), alpha_t_max=("alpha_t", "max"),
        seeds_alpha_p05=("alpha_p", lambda x: int((x < 0.05).sum())), sharpe=("sharpe", "mean"),
    ).reset_index()  # fmt: skip

    # ---- Table 3 / IA.7 layout, headline seed, base variant, next to the paper -----------------
    tables = {}
    paper = load_paper(base_cfg, "table3")
    for w in WEIGHTS:
        perf = {}
        for t in TARGETS:
            for label, tag in ((GBM, "ML"), (TUNED, "M6a")):
                r = stats[(stats["run"] == label) & (stats["model"] == f"ML_{t}") & (stats["seed"] == SEEDS[0])
                          & (stats["weighting"] == w) & (stats["variant"] == "base") & (stats["subset"] == "all months")]  # fmt: skip
                perf[f"{tag}_{t}"] = r.iloc[0].to_dict()
        for m in BENCHMARKS:
            r = stats[(stats["model"] == m) & (stats["weighting"] == w) & (stats["variant"] == "base")
                      & (stats["subset"] == "all months")]  # fmt: skip
            perf[m] = r.iloc[0].to_dict()
        tab = portfolios.portfolio_table(perf)
        if w == "vw" and paper is not None:  # the paper's Table 3 is value-weighted (IA.7 is not stored)
            p = paper.rename(columns={c: f"{c}_paper" for c in paper.columns if c not in ("panel", "row")})
            tab = tab.merge(p, on=["panel", "row"], how="left")
            order = ["panel", "row"]
            for t in TARGETS:
                order += [f"ML_{t}", f"ML_{t}_paper", f"M6a_{t}"]
            for m in BENCHMARKS:
                order += [m] + ([f"{m}_paper"] if f"{m}_paper" in tab.columns else [])
            tab = tab[order]
        tables[w] = tab

    # ---- write -----------------------------------------------------------------------------------
    out.mkdir(parents=True, exist_ok=True)
    stats.to_csv(out / "stats.csv", index=False)
    summary.to_csv(out / "seed_summary.csv", index=False)
    paired.to_csv(out / "paired_m6a_minus_gbm.csv", index=False)
    base = {f"{k[0]}|{k[1]}|{k[3]}|{k[4]}": v for k, v in series.items() if k[5] == "base"}
    pd.DataFrame(base).rename_axis("holding_month").reset_index().to_csv(
        out / "ls_returns_base.csv", index=False, float_format="%.6f"
    )
    (out / "table3_vw_headline.md").write_text(to_markdown(tables["vw"]) + "\n", encoding="utf-8")
    (out / "ia7_ew_headline.md").write_text(to_markdown(tables["ew"]) + "\n", encoding="utf-8")
    for name, df in (("seed_summary", summary), ("paired_m6a_minus_gbm", paired)):
        (out / f"{name}.md").write_text(to_markdown(df, ".4f") + "\n", encoding="utf-8")

    digest_after = pp.files_digest(all_files)
    if digest_after != digest_before:
        raise SystemExit("stored predictions changed while running")
    n_changed = {
        v: sorted({n for (lab, m, s, vv), n in changed.items() if vv == v})
        for v in VARIANTS
        if v.startswith("delisting")
    }
    manifest = {
        "commit": subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip(),
        "prediction_sets": len(jobs),
        "prediction_files": len(all_files),
        "predictions_sha256_before": digest_before,
        "predictions_sha256_after": digest_after,
        "formation_months": [str(pp.FIRST_FORMATION.date()), str(pp.LAST_FORMATION.date())],
        "holding_months": int(stats.loc[(stats["subset"] == "all months"), "n_months"].max()),
        "delisted_firms_in_sample": int(len(delisted)),
        "delisting_events_1990_2019": int(len(events)),
        "delisting_events_in_sample": int(len(in_sample_events)),
        "firm_months_changed_by_delisting_fill_per_set": n_changed,
        "factor_model": "FF6 (Fama-French 5 factors 2x3 + UMD); 13-factor model not available",
        "newey_west_lags": 3,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
