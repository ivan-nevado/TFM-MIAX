from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path("docs/experiments/results/c_auditoria_20261229")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 200)
d = pd.read_parquet("data/derived/audit_c/rows.parquet")
d = d[np.isfinite(d.M0) & (d.M0 > 0)].copy()
for c, n in [("M_cons", "dc"), ("M_naive", "dn"), ("M_naive2", "dn2")]:
    d[n] = d[c] / d.M0 - 1
d["gap1"] = (d.dn - d.dc).abs()
d["gap2"] = (d.dn2 - d.dc).abs()
print(
    "rows",
    d.groupby(["target", "s"]).size().unstack().to_dict(),
    "| firm-months",
    d.groupby("target").id.nunique().to_dict(),
)
print("rebuilt vs stored max", d.stored_vs_rebuilt.max())
rng = np.random.default_rng(0)


def boot(x, n=1000):
    x = x.dropna().to_numpy()
    m = [np.median(rng.choice(x, len(x))) for _ in range(n)]
    return np.percentile(m, [2.5, 97.5])


rows = []
for (t, s), g in d.groupby(["target", "s"]):
    lo, hi = boot(g.dc)
    cov = g.coverage
    q1, q2 = cov.quantile([1 / 3, 2 / 3])
    dist, ease = g[cov <= q1], g[cov >= q2]
    rows.append(
        {
            "target": t,
            "s": s,
            "n": len(g),
            "med_cons": g.dc.median(),
            "ci_lo": lo,
            "ci_hi": hi,
            "share_abs_gt10": (g.dc.abs() > 0.10).mean(),
            "med_naive1": g.dn.median(),
            "med_naive2": g.dn2.median(),
            "med_gap1_pp": 100 * g.gap1.median(),
            "med_gap2_pp": 100 * g.gap2.median(),
            "med_cons_distress": dist.dc.median(),
            "med_cons_ease": ease.dc.median(),
            "n_dist": len(dist),
            "n_ease": len(ease),
        }
    )
R = pd.DataFrame(rows)
R.to_csv(OUT / "C_resumen.csv", index=False)
print(R.round(3).to_string(index=False))
for s in (1.0,):
    r = R[R.s == s]
    print(
        "HC1",
        (r.med_cons.abs() < 0.05).tolist(),
        "HC2",
        (r.share_abs_gt10 > 0.20).tolist(),
        "HC3",
        (r.med_gap1_pp > 3).tolist(),
        "(naive2:",
        (r.med_gap2_pp > 3).tolist(),
        ")",
        "HC4",
        (r.med_cons_distress > r.med_cons_ease).tolist(),
    )
