import glob
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path("docs/experiments/results/brecha_cerrable_20261230")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)
G = pd.concat(pd.read_parquet(f) for f in glob.glob("data/derived/gap_closable/*.parquet"))
print("errors:", G["error"].notna().sum() if "error" in G else 0, "of", len(G))
G = G[G.eps.notna()].copy()
rng = np.random.default_rng(0)
rows, hg1 = [], []
for t, g in G.groupby("target"):
    B = pd.concat(
        pd.read_parquet(f, columns=["id", "date", "h", "e_t", "d_e", "d_y", "fund", "repr"]).query("h==12")
        for f in glob.glob(f"data/derived/full_ab/B/{t}_*.parquet")
        if len(pd.read_parquet(f, columns=["id"]))
    )
    m = g.merge(B, on=["id", "date"])
    s = np.sign(m.e_t)
    m["conv"] = -s * m.d_e
    m["c_price"] = -s * m.d_y
    m["c_fund"] = s * m.fund
    m["c_repr"] = s * m.repr
    m["tercile"] = pd.qcut(m.e_t.abs(), 3, labels=False)
    # HG1 sanity
    big, small = m[m.eps.abs() > 0.5], m[m.eps.abs() <= 0.2]
    hg1.append(
        {
            "target": t,
            "closable_big_gap": big.close_any.mean(),
            "n_big": len(big),
            "closable_small_gap": small.close_any.mean(),
            "n_small": len(small),
            "closable_all": m.close_any.mean(),
            "n": len(m),
        }
    )

    def diff(col, d):
        v = []
        for _k, x in d.groupby("tercile"):
            a, b = x[~x.close_any][col], x[x.close_any][col]
            if len(a) > 5 and len(b) > 5:
                v.append((a.mean() - b.mean(), len(x)))
        return np.average([a for a, _ in v], weights=[w for _, w in v]) if v else np.nan

    res = {"target": t, "n": len(m), "n_noncl": int((~m.close_any).sum()), "n_cl": int(m.close_any.sum())}
    for col in ("conv", "c_price", "c_fund", "c_repr"):
        point = diff(col, m)
        bs = []
        for _ in range(500):
            bs.append(diff(col, m.sample(len(m), replace=True, random_state=int(rng.integers(1e9)))))
        lo, hi = np.nanpercentile(bs, [2.5, 97.5])
        res[f"{col}_diff"], res[f"{col}_lo"], res[f"{col}_hi"] = point, lo, hi
    rows.append(res)
R = pd.DataFrame(rows)
R.to_csv(OUT / "brecha_cerrable.csv", index=False)
H = pd.DataFrame(hg1)
H.to_csv(OUT / "cerrables_por_tamano_brecha.csv", index=False)
print(H.round(3).to_string(index=False))
print(R.round(3).to_string(index=False))
print("HG1:", (H.closable_big_gap < H.closable_small_gap).tolist())
print(
    "HG2 conv diff>0:",
    (R.conv_diff > 0).tolist(),
    "CI excludes 0:",
    ((R.conv_lo > 0) | (R.conv_hi < 0)).tolist(),
)
print(
    "HG3 c_fund diff<0:",
    (R.c_fund_diff < 0).tolist(),
    "CI excludes 0:",
    ((R.c_fund_lo > 0) | (R.c_fund_hi < 0)).tolist(),
)
