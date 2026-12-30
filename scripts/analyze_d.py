"""D: error of the tuned GBM (M6a) vs the OLS benchmark by subgroup. Aggregates only -> docs/."""

from pathlib import Path

import numpy as np
import pandas as pd

from relval.explain.groups import GROUPINGS

OUT = Path("docs/experiments/results/d_subgrupos_20261229")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)
SKIP = {"error_modelo", "estado"}
MIN_N = 1000
rows, cover = [], []
for t in ("lnm2b", "lnv2a", "lnv2s"):
    v = pd.read_parquet(f"data/derived/explain_groups/valuations_{t}.parquet")
    o = pd.read_parquet(f"data/derived/ols_bench/{t}.parquet")[["id", "date", "yhat"]].rename(
        columns={"yhat": "yhat_ols"}
    )
    d = v.merge(o, on=["id", "date"], how="inner")
    cover.append({"target": t, "gbm_rows": len(v), "common": len(d), "share": len(d) / len(v)})
    d["ae_g"] = (d.y - d.yhat).abs()
    d["ae_o"] = (d.y - d.yhat_ols).abs()
    d = d[np.isfinite(d.ae_g) & np.isfinite(d.ae_o)]
    for g in [k for k in GROUPINGS if k not in SKIP]:
        for val, s in d.groupby(g, observed=True):
            if len(s) < MIN_N:
                continue
            rows.append(
                {
                    "target": t,
                    "grouping": g,
                    "group": val,
                    "n": len(s),
                    "mdae_gbm": s.ae_g.median(),
                    "mdae_ols": s.ae_o.median(),
                    "adv": 1 - s.ae_g.median() / s.ae_o.median(),
                    "share_abs_eps_gt50": (s.eps.abs() > 0.5).mean(),
                }
            )
    tot = d
    rows.append(
        {
            "target": t,
            "grouping": "TOTAL",
            "group": "todas",
            "n": len(tot),
            "mdae_gbm": tot.ae_g.median(),
            "mdae_ols": tot.ae_o.median(),
            "adv": 1 - tot.ae_g.median() / tot.ae_o.median(),
            "share_abs_eps_gt50": (tot.eps.abs() > 0.5).mean(),
        }
    )
    # by dominant SHAP category of the GBM
    cats = [c for c in d.columns if c.startswith("cat_")]
    d["cat_dom"] = d[cats].abs().idxmax(axis=1).str[4:]
    for val, s in d.groupby("cat_dom"):
        if len(s) >= MIN_N:
            rows.append(
                {
                    "target": t,
                    "grouping": "categoría dominante (SHAP)",
                    "group": val,
                    "n": len(s),
                    "mdae_gbm": s.ae_g.median(),
                    "mdae_ols": s.ae_o.median(),
                    "adv": 1 - s.ae_g.median() / s.ae_o.median(),
                    "share_abs_eps_gt50": (s.eps.abs() > 0.5).mean(),
                }
            )
R = pd.DataFrame(rows)
R.to_csv(OUT / "D_subgrupos.csv", index=False)
pd.DataFrame(cover).to_csv(OUT / "D_cobertura.csv", index=False)
print(pd.DataFrame(cover).round(3))
print(R[R.grouping == "TOTAL"].round(3).to_string(index=False))
cells = R[R.grouping != "TOTAL"]
print("HD1 share of cells GBM<OLS:")
print(cells.assign(ok=cells.mdae_gbm < cells.mdae_ols).groupby("target").ok.agg(["mean", "size"]).round(3))
print("worst cells for GBM vs OLS:")
print(
    cells.sort_values("adv")
    .groupby("target")
    .head(4)[["target", "grouping", "group", "n", "mdae_gbm", "mdae_ols", "adv"]]
    .round(3)
    .to_string(index=False)
)


def pick(g, a, b):
    s = R[R.grouping == g].pivot(index="target", columns="group", values="mdae_gbm")
    return s[a], s[b]


for name, g, a, b in [
    ("HD2 pérdidas vs beneficios", "resultado", "Pérdidas", "Beneficios"),
    ("HD3 Q1 vs Q5 tamaño", "tamaño", "Q1 Pequeñas", "Q5 Grandes"),
]:
    x, y_ = pick(g, a, b)
    print(name)
    print(pd.DataFrame({a: x, b: y_}).round(3))
s = R[R.grouping == "i+d"].pivot(index="target", columns="group", values="adv")
print("HD4 ventaja por I+D")
print(s.round(3))
for g in ["década", "sector_ff12", "categoría dominante (SHAP)"]:
    print("==", g)
    print(R[R.grouping == g].pivot(index="group", columns="target", values="adv").round(3))
print("== % |eps|>50% por tamaño")
print(R[R.grouping == "tamaño"].pivot(index="group", columns="target", values="share_abs_eps_gt50").round(3))
