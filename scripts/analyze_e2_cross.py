"""HE4-HE6: E2 cross-evaluation vs M6a. Aggregates only."""

import glob
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, "scripts")
import analyze_ab as ab

OUT = Path("docs/experiments/results/e2_cruzado_20261230")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)


def run(root):
    A = pd.concat(pd.read_parquet(f) for f in glob.glob(f"{root}/A/*.parquet"))
    parts = [
        pd.read_parquet(f, columns=["target", "date", "h", "e_t", "d_e", "d_y", "fund", "repr", "ret_h"])
        for f in glob.glob(f"{root}/B/*.parquet")
        if len(pd.read_parquet(f, columns=["id"]))
    ]
    return ab.analysis_a(A), ab.analysis_b(pd.concat(parts)), A


res = {}
for name, root in [("M6a", "data/derived/full_ab"), ("E2", "data/derived/full_ab_e2")]:
    ra, rb, A = run(root)
    res[name] = (ra, rb)
rows = []
for tg in ab.T:
    r = {"target": tg}
    for name in ("M6a", "E2"):
        ra, rb = res[name]
        t = rb["tab"]
        q = t[(t.target == tg) & (t.h == 12)].set_index("q")
        r.update(
            {
                f"{name}_q1_de": q.loc[1, "d_e"],
                f"{name}_q5_de": q.loc[5, "d_e"],
                f"{name}_mono": bool(q.d_e.is_monotonic_decreasing),
                f"{name}_q1_fund": q.loc[1, "fund"],
                f"{name}_q1_fund_t": q.loc[1, "fund_t"],
                f"{name}_q5_fund": q.loc[5, "fund"],
                f"{name}_q5_fund_t": q.loc[5, "fund_t"],
                f"{name}_ratio": q.loc[1, "d_y"] / q.loc[1, "d_e"],
                f"{name}_HA4": ra["HA4"][tg],
                f"{name}_HA5": ra["HA5"][tg],
                f"{name}_HA6min": ra["HA6"].loc[tg].min(),
                f"{name}_ret": rb["spread"].query("target==@tg and h==12").ret_Q1_minus_Q5.iloc[0],
                f"{name}_ret_t": rb["spread"].query("target==@tg and h==12").t.iloc[0],
            }
        )
    rows.append(r)
R = pd.DataFrame(rows)
R.to_csv(OUT / "e2_vs_m6a.csv", index=False)
print(R.round(3).T.to_string())
e = R
print(
    "HE4 q1>0:",
    (e.E2_q1_de > 0).tolist(),
    "mono:",
    e.E2_mono.tolist(),
    "fund Q1<0 & Q5>0 sig:",
    (
        (e.E2_q1_fund < 0) & (e.E2_q5_fund > 0) & (e.E2_q1_fund_t.abs() > 2) & (e.E2_q5_fund_t.abs() > 2)
    ).tolist(),
)
print("HE5 |ratio diff|:", (e.E2_ratio - e.M6a_ratio).abs().round(3).tolist())
print(
    "HE6 HA4>=.75:",
    (e.E2_HA4 >= 0.75).tolist(),
    "HA5>=.8:",
    (e.E2_HA5 >= 0.8).tolist(),
    "HA6>=.9:",
    (e.E2_HA6min >= 0.9).tolist(),
)
