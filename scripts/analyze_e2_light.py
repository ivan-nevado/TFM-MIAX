"""E2 (12-month window, untuned GBM) vs M6a using only stored predictions. Aggregates only."""

import glob
import sys
import time
from pathlib import Path

import pandas as pd

sys.path.insert(0, "scripts")
import analyze_ab as ab

from relval.explain.store import ExplainStore

t0 = time.time()
OUT = Path("docs/experiments/results/e2_sin_entrenar_20261230")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)
st = ExplainStore()
st_e2 = ExplainStore("experiments/e2_w12.yaml")


def preds(store, t):
    years = sorted(store.sample["date"].dt.year.unique())
    return pd.concat(store._read("pred", t, int(y)) for y in years)[["id", "date", "y", "yhat", "eps"]]


rows, ser = [], []
for t in ab.T:
    P = {"M6a": preds(st, t), "E2": preds(st_e2, t)}
    common = P["M6a"].merge(P["E2"], on=["id", "date"], suffixes=("_m", "_e"))
    rows.append(
        {
            "target": t,
            "n_m6a": len(P["M6a"]),
            "n_e2": len(P["E2"]),
            "n_common": len(common),
            "med_abs_eps_m6a": P["M6a"].eps.abs().median(),
            "med_abs_eps_e2": P["E2"].eps.abs().median(),
            "mdae_m6a_common": (common.y_m - common.yhat_m).abs().median(),
            "mdae_e2_common": (common.y_m - common.yhat_e).abs().median(),
        }
    )
    mm = common.groupby("date")[["yhat_m", "yhat_e"]].mean()
    ser.append(
        {
            "target": t,
            "corr_mean_yhat": mm.corr().iloc[0, 1],
            "mean_diff": (mm.yhat_e - mm.yhat_m).mean(),
            "max_abs_diff": (mm.yhat_e - mm.yhat_m).abs().max(),
        }
    )
    # B-lite with each model's own residuals; return of M6a's run (same firm-months)
    ret = pd.concat(
        [
            pd.read_parquet(f, columns=["id", "date", "h", "ret_h"]).query("h==12")
            for f in glob.glob(f"data/derived/full_ab/B/{t}_*.parquet")
            if len(pd.read_parquet(f, columns=["id"]))
        ]
    )
    for name, p in P.items():
        p = p.dropna(subset=["y", "yhat"]).copy()
        p["e"] = p.y - p.yhat
        p["q"] = p.groupby("date").e.transform(lambda s: pd.qcut(s.rank(method="first"), 5, labels=False)) + 1
        nxt = p[["id", "date", "e"]].copy()
        nxt["date"] = (nxt["date"] - pd.DateOffset(months=12)) + pd.offsets.MonthEnd(0)
        m = p.merge(nxt.rename(columns={"e": "e_s"}), on=["id", "date"]).merge(
            ret, on=["id", "date"], how="left"
        )
        m["d_e"] = m.e_s - m.e
        mon = m.groupby(["date", "q"])[["d_e", "ret_h"]].mean().reset_index()
        for q, g in mon.groupby("q"):
            mu, tv = ab.nw(g.set_index("date").d_e, 12)
            rows_q = {"target": t, "model": name, "q": q, "d_e": mu, "t": tv}
            ser.append(rows_q)
        w = mon.pivot(index="date", columns="q", values="ret_h")
        mu, tv = ab.nw(w[1] - w[5], 12)
        ser.append({"target": t, "model": name, "ret_Q1_minus_Q5": mu, "ret_t": tv})
A = pd.DataFrame(rows)
A.to_csv(OUT / "errores.csv", index=False)
print(A.round(3).to_string(index=False))
S = pd.DataFrame(ser)
S.to_csv(OUT / "series_y_quintiles.csv", index=False)
print(
    S[S.corr_mean_yhat.notna()][["target", "corr_mean_yhat", "mean_diff", "max_abs_diff"]]
    .round(3)
    .to_string(index=False)
)
Q = S[S.q.notna()].pivot_table(index=["target", "q"], columns="model", values="d_e")
print(Q.round(3))
print(
    S[S.ret_Q1_minus_Q5.notna()][["target", "model", "ret_Q1_minus_Q5", "ret_t"]]
    .round(3)
    .to_string(index=False)
)
print("elapsed s", round(time.time() - t0))
