"""Why 7.3% of the formation firm-months have no return of month t+1, and whether it matters for
the portfolios (2026-12-12). Reads the panel, the raw LSEG market file and stored predictions; writes
aggregated tables only (no firm identifiers).

    .venv/Scripts/python scripts/missing_returns_analysis.py [--out docs/experiments/results/missing_returns_20261212]

Decision rule, fixed before looking (approved plan, 2026-12-12). For every model and target (seed
20230301, NYSE quintiles of eps as in the portfolios, formation January 1990 - November 2019):
  (1) in no quintile does the share of firm-months without a return of t+1 differ from the overall
      share by more than 2 percentage points, and
  (2) those firm-months weigh less than 5% of the equity value of Q1 and of Q5.
If (1) and (2) hold for every model and target, the main treatment stays "exclude" and the
market-value fill is a robustness check; otherwise the main treatment becomes re-downloading price
and dividends from LSEG, with the market-value fill as a provisional main treatment.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.data.lseg import LsegAdapter
from relval.evaluation import paper_portfolios as pp
from relval.evaluation import portfolios
from relval.io import to_markdown
from relval.models.runner import load_sample

MODELS = [
    ("GBM paper (L2)", "replication.yaml", "ML_"),
    ("GBM tuned (M6a)", "experiments/e6_gbm_tuned_5s.yaml", "ML_"),
    ("GBM L1", "experiments/e1_l1_5s.yaml", "ML_"),
    ("Random forest", "experiments/e4_rf_5s.yaml", "RF_"),
    ("CatBoost", "experiments/e6_catboost_5s.yaml", "CB_"),
    ("GBM + LASSO", "experiments/e5_gbm_lasso_val_5s.yaml", "GBMLASSO_"),
]
TARGETS = ("lnm2b", "lnv2a", "lnv2s")
SEED = 20230301
MAX_GAP_PP, MAX_WEIGHT = 2.0, 0.05


def classify(sample: pd.DataFrame, market: pd.DataFrame) -> pd.Series:
    """Reason for each missing return of t+1, from the firm's raw LSEG history."""
    has = market[market["ret"].notna()].groupby("id")["date"].agg(["min", "max"])
    m = sample[["id", "date"]].join(has, on="id")
    nxt = m["date"] + pd.offsets.MonthEnd(1)
    return pd.Series(
        np.select(
            [m["min"].isna(), nxt < m["min"], nxt > m["max"]],
            [
                "firm has no return in LSEG",
                "before the firm's first LSEG return",
                "after the firm's last LSEG return",
            ],
            "gap inside the firm's return history",
        ),
        index=sample.index,
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/experiments/results/missing_returns_20261212")
    out = Path(ap.parse_args().out)
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} exists and is not empty")
    cfg = load_config("replication.yaml")
    sample = load_sample(cfg)
    sample = sample[
        (sample["date"] >= pp.FIRST_FORMATION) & (sample["date"] <= pp.LAST_FORMATION)
    ].reset_index(drop=True)
    market = LsegAdapter(cfg.path("raw") / "lseg").load().market
    sample["missing"] = sample["ret_next"].isna()
    nxt = market[["id", "date", "mv"]].assign(date=market["date"] - pd.offsets.MonthEnd(1))
    sample = sample.merge(nxt.rename(columns={"mv": "mv_next"}), on=["id", "date"], how="left")
    sample["reason"] = np.where(sample["missing"], classify(sample, market), "")

    tables = {}
    miss = sample[sample["missing"]]
    why = miss.groupby("reason").agg(firm_months=("id", "size"), firms=("id", "nunique")).reset_index()
    why["share_of_missing"] = why["firm_months"] / len(miss)
    why["mv_of_t_plus_1_present"] = (
        miss.groupby("reason")["mv_next"].apply(lambda x: x.notna().mean()).to_numpy()
    )
    tables["why"] = why.sort_values("firm_months", ascending=False)

    by_year = sample.groupby(sample["date"].dt.year).agg(
        firm_months=("id", "size"), missing=("missing", "sum")
    )
    by_year["share"] = by_year["missing"] / by_year["firm_months"]
    tables["by_year"] = by_year.rename_axis("formation_year").reset_index()

    ex = sample.groupby("exchange").agg(firm_months=("id", "size"), missing=("missing", "sum"))
    ex["share"] = ex["missing"] / ex["firm_months"]
    tables["by_exchange"] = ex.reset_index()

    # size quintiles with NYSE breakpoints of the month
    def size_q(g):
        b = portfolios.nyse_breakpoints(g["M"].to_numpy(float), g["nyse"].to_numpy(bool), np.arange(1, 5) / 5)
        return pd.Series(portfolios.assign_quantiles(g["M"].to_numpy(float), b), index=g.index)

    sample["size_q"] = sample.groupby("date", group_keys=False).apply(size_q)
    sz = sample.groupby("size_q").agg(firm_months=("id", "size"), missing=("missing", "sum"))
    sz["share"] = sz["missing"] / sz["firm_months"]
    tables["by_size_quintile"] = sz.reset_index()

    q_rows, eps_rows, rule_rows = [], [], []
    overall = sample["missing"].mean()
    for label, path, prefix in MODELS:
        mcfg = load_config(path)
        for t in TARGETS:
            preds = pp.check_predictions(pd.read_parquet(mcfg.predictions_dir(prefix + t, SEED)))
            d = preds.merge(sample[["id", "date", "nyse", "missing"]], on=["id", "date"], how="inner")
            q = pd.Series(np.nan, index=d.index)
            for _, g in d.groupby("date"):
                b = portfolios.nyse_breakpoints(
                    g["eps"].to_numpy(float), g["nyse"].to_numpy(bool), np.arange(1, 5) / 5
                )
                if b is not None:
                    q[g.index] = portfolios.assign_quantiles(g["eps"].to_numpy(float), b)
            d["q"] = q
            d = d[d["q"].notna() & d["eps"].notna() & (d["M"] > 0)]
            share = d.groupby("q")["missing"].mean()
            weight = d.groupby("q").apply(lambda g: g.loc[g["missing"], "M"].sum() / g["M"].sum())
            ov = d["missing"].mean()
            for k in share.index:
                q_rows.append({"model": label, "target": t, "quintile": int(k), "share_missing": share[k],
                               "gap_pp": 100 * (share[k] - ov), "value_weight_of_missing": weight[k]})  # fmt: skip
            a, b_ = d.loc[d["missing"], "eps"], d.loc[~d["missing"], "eps"]
            eps_rows.append({"model": label, "target": t, "n_missing": len(a), "n_present": len(b_),
                             "median_eps_missing": a.median(), "median_eps_present": b_.median(),
                             "p10_missing": a.quantile(0.1), "p10_present": b_.quantile(0.1),
                             "p90_missing": a.quantile(0.9), "p90_present": b_.quantile(0.9),
                             "median_abs_eps_missing": a.abs().median(), "median_abs_eps_present": b_.abs().median()})  # fmt: skip
            gap = float((100 * (share - ov)).abs().max())
            w = float(max(weight[1], weight[5]))
            rule_rows.append({"model": label, "target": t, "overall_share": ov, "max_abs_gap_pp": gap,
                              "max_value_weight_q1_q5": w, "rule_1": gap <= MAX_GAP_PP, "rule_2": w < MAX_WEIGHT})  # fmt: skip
    tables["by_eps_quintile"] = pd.DataFrame(q_rows)
    tables["eps_missing_vs_present"] = pd.DataFrame(eps_rows)
    rule = pd.DataFrame(rule_rows)
    rule["holds"] = rule["rule_1"] & rule["rule_2"]
    tables["rule"] = rule

    out.mkdir(parents=True, exist_ok=True)
    for name, df in tables.items():
        df.to_csv(out / f"{name}.csv", index=False)
        (out / f"{name}.md").write_text(to_markdown(df, ".4f") + "\n", encoding="utf-8")
    print(
        f"overall share {overall:.4f}; rule holds for {int(rule['holds'].sum())} of {len(rule)} model-targets"
    )
    print(tables["why"].to_string(index=False))
    print(rule.to_string(index=False))


if __name__ == "__main__":
    main()
