"""Aggregate analysis of the full cross-evaluation (analyses A and B). Prints tables and writes CSVs
with aggregated results only to docs/experiments/results/ab_completo_20261229/."""

from __future__ import annotations

import glob
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

T = ["lnm2b", "lnv2a", "lnv2s"]
H = [1, 3, 6, 12]
OUT = Path("docs/experiments/results/ab_completo_20261229")
OUT.mkdir(parents=True, exist_ok=True)
pd.set_option("display.width", 220)


def nw(series: pd.Series, lags: int) -> tuple[float, float]:
    s = series.dropna()
    r = sm.OLS(s.to_numpy(), np.ones(len(s))).fit(cov_type="HAC", cov_kwds={"maxlags": lags})
    return float(r.params[0]), float(r.tvalues[0])


def load():
    A = pd.concat(pd.read_parquet(f) for f in glob.glob("data/derived/full_ab/A/*.parquet"))
    cols = ["target", "date", "h", "e_t", "d_e", "d_y", "fund", "repr", "ret_h"]
    parts = []
    for f in glob.glob("data/derived/full_ab/B/*.parquet"):
        if pd.read_parquet(f, columns=["id"]).empty:  # last month: no later month to compare with
            continue
        parts.append(pd.read_parquet(f, columns=cols))
    B = pd.concat(parts)
    return A, B


def analysis_b(B: pd.DataFrame, save: bool = False) -> dict:
    B = B.dropna(subset=["e_t", "d_e"]).copy()
    B["q"] = (
        B.groupby(["target", "date", "h"]).e_t.transform(
            lambda s: pd.qcut(s.rank(method="first"), 5, labels=False)
        )
        + 1
    )
    m = B.groupby(["target", "h", "date", "q"])[["d_e", "d_y", "fund", "repr", "ret_h"]].mean().reset_index()
    rows = []
    for (t, h, q), g in m.groupby(["target", "h", "q"]):
        g = g.sort_values("date")
        row = {"target": t, "h": h, "q": q, "n_months": len(g)}
        for c in ["d_e", "d_y", "fund", "repr", "ret_h"]:
            mu, tv = nw(g[c], max(h, 6))
            row[c], row[c + "_t"] = mu, tv
        rows.append(row)
    tab = pd.DataFrame(rows)
    if save:
        tab.to_csv(OUT / "B_quintiles.csv", index=False)
    spread = []
    for (t, h), g in m.groupby(["target", "h"]):
        w = g.pivot(index="date", columns="q", values="ret_h")
        mu, tv = nw(w[1] - w[5], max(h, 6))
        spread.append({"target": t, "h": h, "ret_Q1_minus_Q5": mu, "t": tv})
    sp = pd.DataFrame(spread)
    if save:
        sp.to_csv(OUT / "B_return_spread.csv", index=False)
    # stability, period split, monotonicity at h=12 and Q1 shares
    q1 = m[(m.q == 1) & (m.h == 12)].copy()
    q1["per"] = np.where(q1.date.dt.year <= 2006, "1990-2006", "2007-2019")
    per = q1.groupby(["target", "per"]).d_e.mean().unstack()
    if save:
        per.to_csv(OUT / "B_q1_h12_por_periodo.csv")
    pos = q1.groupby("target").d_e.apply(lambda s: (s > 0).mean())
    return {"tab": tab, "spread": sp, "per": per, "pos": pos}


def analysis_a(A: pd.DataFrame, save: bool = False) -> dict:
    A = A.copy()
    A["a"] = A.anchor.dt.year
    A["share"] = A.repricing / A.total
    if save:
        A.to_csv(OUT / "A_todos_los_meses.csv", index=False)
    res = {}
    dc = A[(A.a == 1990) & (A.date >= "1998-01-01") & (A.date <= "2000-12-31")]
    res["HA4"] = dc.assign(ok=dc.repricing > dc.composition).groupby("target").ok.mean()
    r5 = A[(A.a == 2010) & (A.date >= "2015-01-01") & (A.date <= "2019-12-31")]
    r5 = r5[r5.total > 0]
    res["HA5"] = r5.assign(ok=r5.share > 0.5).groupby("target").ok.mean()
    r6 = A[(A.a.isin([1990, 2000, 2010])) & (A.date >= "2018-01-01")]
    res["HA6"] = r6.assign(ok=r6.repricing > 0).groupby(["target", "a"]).ok.mean().unstack()
    return res


if __name__ == "__main__":
    A, B = load()
    rb = analysis_b(B, save=True)
    t = rb["tab"]
    print("== B: Q1..Q5 a h=12 (media mensual, t NW)")
    print(t[t.h == 12].round(3).to_string(index=False))
    print("== B: Q1 por horizonte")
    print(
        t[t.q == 1][["target", "h", "d_e", "d_e_t", "d_y", "fund", "fund_t", "repr"]]
        .round(3)
        .to_string(index=False)
    )
    print("== B: spread de retornos Q1-Q5")
    print(rb["spread"].round(3).to_string(index=False))
    print("== B: Q1 h=12 por periodo")
    print(rb["per"].round(3))
    print("== B: % meses con d_e>0 (Q1,h=12)")
    print(rb["pos"].round(3))
    print("== HB2 ratio d_y/d_e (Q1,h=12)")
    g = t[(t.q == 1) & (t.h == 12)].set_index("target")
    print((g.d_y / g.d_e).round(2))
    ra = analysis_a(A, save=True)
    for k, v in ra.items():
        print("==", k)
        print(v.round(3))
    tot = A[A.date == A.date.max()][["target", "anchor", "total", "composition", "repricing"]]
    print("== A: ultimo mes")
    print(tot.round(3).to_string(index=False))
