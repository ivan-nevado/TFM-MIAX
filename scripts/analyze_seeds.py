"""Robustness of A and B over the five seeds (HR1-HR4). Aggregates only -> docs/."""

import glob
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, "scripts")
import analyze_ab as ab  # noqa: E402

OUT = Path("docs/experiments/results/ab_semillas_20261229")
OUT.mkdir(parents=True, exist_ok=True)
SEEDS = {
    20230301: "data/derived/full_ab",
    **{s: f"data/derived/full_ab_seed{s}" for s in (20230302, 20230303, 20230304, 20230305)},
}
rows = []
for seed, root in SEEDS.items():
    A = pd.concat(pd.read_parquet(f) for f in glob.glob(f"{root}/A/*.parquet"))
    parts = [
        pd.read_parquet(f, columns=["target", "date", "h", "e_t", "d_e", "d_y", "fund", "repr", "ret_h"])
        for f in glob.glob(f"{root}/B/*.parquet")
        if len(pd.read_parquet(f, columns=["id"]))
    ]
    B = pd.concat(parts)
    rb = ab.analysis_b(B)
    t = rb["tab"]
    ra = ab.analysis_a(A)
    for tg in ab.T:
        q = t[(t.target == tg) & (t.h == 12)].set_index("q")
        rows.append(
            {
                "seed": seed,
                "target": tg,
                "q1_de": q.loc[1, "d_e"],
                "q5_de": q.loc[5, "d_e"],
                "monotone": bool(q.d_e.is_monotonic_decreasing),
                "q1_fund": q.loc[1, "fund"],
                "q1_fund_t": q.loc[1, "fund_t"],
                "q5_fund": q.loc[5, "fund"],
                "q5_fund_t": q.loc[5, "fund_t"],
                "ratio_dy_de": q.loc[1, "d_y"] / q.loc[1, "d_e"],
                "ret_spread_h12": rb["spread"].query("target==@tg and h==12").ret_Q1_minus_Q5.iloc[0],
                "ret_spread_t": rb["spread"].query("target==@tg and h==12").t.iloc[0],
                "HA4": ra["HA4"][tg],
                "HA5": ra["HA5"][tg],
                "HA6_min": ra["HA6"].loc[tg].min(),
            }
        )
    print("seed", seed, "done", flush=True)
R = pd.DataFrame(rows)
R.to_csv(OUT / "robustez_semillas.csv", index=False)
pd.set_option("display.width", 220)
print(R.round(3).to_string(index=False))
for tg, g in R.groupby("target"):
    print(
        tg,
        "q1_de",
        g.q1_de.min().round(3),
        g.q1_de.max().round(3),
        "| ratio",
        g.ratio_dy_de.min().round(2),
        g.ratio_dy_de.max().round(2),
        "| HB5 ok",
        ((g.q1_fund < 0) & (g.q5_fund > 0) & (g.q1_fund_t.abs() > 2) & (g.q5_fund_t.abs() > 2)).sum(),
        "| mono",
        g.monotone.sum(),
        "| ratio<0.5",
        (g.ratio_dy_de < 0.5).sum(),
        "| HA4>=.75",
        (g.HA4 >= 0.75).sum(),
        "HA5>=.8",
        (g.HA5 >= 0.8).sum(),
        "HA6>=.9",
        (g.HA6_min >= 0.9).sum(),
        "| spread t>2",
        (g.ret_spread_t > 2).sum(),
    )
