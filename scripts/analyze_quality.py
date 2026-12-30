import glob
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

OUT = Path("docs/experiments/results/desajuste_explicacion_20261229")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)


def nw(s, lags=12):
    s = s.dropna()
    r = sm.OLS(s.to_numpy(), np.ones(len(s))).fit(cov_type="HAC", cov_kwds={"maxlags": lags})
    return float(r.params[0]), float(r.tvalues[0])


rows = []
for t in ("lnm2b", "lnv2a", "lnv2s"):
    v = pd.read_parquet(f"data/derived/explain_groups/valuations_{t}.parquet")
    cats = [c for c in v.columns if c.startswith("cat_")]
    v = v[["id", "date", *cats]].copy()
    v["dom"] = v[cats].abs().idxmax(axis=1).str[4:]
    parts = []
    for f in glob.glob(f"data/derived/full_ab/B/{t}_*.parquet"):
        if pd.read_parquet(f, columns=["id"]).empty:
            continue
        b = pd.read_parquet(f, columns=["id", "date", "h", "e_t", "d_e", "ret_h"])
        parts.append(b[b.h == 12])
    B = (
        pd.concat(parts)
        .merge(v[["id", "date", "dom"]], on=["id", "date"])
        .dropna(subset=["e_t", "ret_h", "d_e"])
    )
    B["ter"] = B.groupby(["date", "dom"]).e_t.transform(
        lambda s: pd.qcut(s.rank(method="first"), 3, labels=False) + 1 if len(s) >= 6 else np.nan
    )
    B = B.dropna(subset=["ter"])
    for dom, g in B.groupby("dom"):
        if len(g) < 2000:
            continue
        m = g.groupby(["date", "ter"])[["ret_h", "d_e"]].mean().unstack()
        sp = m["ret_h"][1] - m["ret_h"][3]
        s_mu, s_t = nw(sp)
        d_mu, d_t = nw(m["d_e"][1])
        rows.append(
            {
                "target": t,
                "dominant": dom,
                "n": len(g),
                "months": sp.notna().sum(),
                "ret_spread": s_mu,
                "ret_t": s_t,
                "de_T1": d_mu,
                "de_t": d_t,
            }
        )
R = pd.DataFrame(rows)
R.to_csv(OUT / "desajuste_por_explicacion.csv", index=False)
print(R.round(3).to_string(index=False))
for a, b_, col in [("profitability", "growth", "ret_spread"), ("growth", "profitability", "de_T1")]:
    x = R[R.dominant.isin([a, b_])].pivot(index="target", columns="dominant", values=col)
    print(f"{col}: {a} > {b_}:", (x[a] > x[b_]).tolist())
    print(x.round(3))
