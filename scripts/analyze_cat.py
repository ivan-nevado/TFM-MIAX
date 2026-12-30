import glob
from pathlib import Path

import pandas as pd

OUT = Path("docs/experiments/results/a_categorias_20261229")
pd.set_option("display.width", 220)
C = pd.concat(pd.read_parquet(f) for f in glob.glob("data/derived/full_cat/*.parquet"))
A = pd.concat(pd.read_parquet(f) for f in glob.glob("data/derived/full_ab/A/*.parquet"))
# HK1: identity vs mean-of-blocks totals
tot = (
    C.groupby(["target", "date", "anchor"])[["composition", "repricing"]]
    .sum()
    .sum(axis=1)
    .rename("sum_cat")
    .reset_index()
)
g = A[["target", "date", "g_tt_meanblocks"]].drop_duplicates()
anc = g.rename(columns={"date": "anchor", "g_tt_meanblocks": "g_a"})
m = tot.merge(g, on=["target", "date"]).merge(anc, on=["target", "anchor"])
print("HK1 max |sum - (G_t - G_a)|:", (m.sum_cat - (m.g_tt_meanblocks - m.g_a)).abs().max())
cat = C[C.category != "base"]


def win(anchor, d0, d1):
    s = cat[(cat.anchor == anchor) & (cat.date >= d0) & (cat.date <= d1)]
    return s.groupby(["target", "category"])[["composition", "repricing"]].mean()


w_dc = win("1990-06-30", "1998-01-01", "2000-12-31")
w_19 = win("2010-06-30", "2019-01-01", "2019-12-31")
w_dc.to_csv(OUT / "puntocom_vs_1990.csv")
w_19.to_csv(OUT / "2019_vs_2010.csv")
for name, w in [("puntocom 1998-2000 vs 1990", w_dc), ("2019 vs 2010", w_19)]:
    print("==", name)
    print(w.round(3).unstack(0).to_string())
print("HK2 top-2 share of sum|repricing_c| (2019 vs 2010):")
hk2 = {
    t: (lambda s: s.sort_values(ascending=False).head(2).sum() / s.sum())(w_19.loc[t].repricing.abs())
    for t in w_19.index.levels[0]
}
print({k: round(v, 3) for k, v in hk2.items()})
top_dc = {t: w_dc.loc[t].repricing.idxmax() for t in w_dc.index.levels[0]}
top_19 = {t: w_19.loc[t].repricing.idxmax() for t in w_19.index.levels[0]}
print("HK3 top repricing category dot-com:", top_dc)
print("HK4 top repricing 2019:", top_19)
# extra: repricing by category along the years (June) vs 2010 and vs 1990
J = cat[cat.date.dt.month == 6]
b = C[C.category == "base"]


def wb(anchor, d0, d1):
    s = b[(b.anchor == anchor) & (b.date >= d0) & (b.date <= d1)]
    return s.groupby("target")[["composition", "repricing"]].mean()


print("BASE puntocom")
print(wb("1990-06-30", "1998-01-01", "2000-12-31").round(3))
print("BASE 2019 vs 2010")
print(wb("2010-06-30", "2019-01-01", "2019-12-31").round(3))
wb("1990-06-30", "1998-01-01", "2000-12-31").to_csv(OUT / "base_puntocom.csv")
wb("2010-06-30", "2019-01-01", "2019-12-31").to_csv(OUT / "base_2019.csv")
for nm, w, bb in [
    ("puntocom", w_dc, wb("1990-06-30", "1998-01-01", "2000-12-31")),
    ("2019", w_19, wb("2010-06-30", "2019-01-01", "2019-12-31")),
]:
    print(
        nm,
        "suma categorias repricing:",
        w.groupby("target").repricing.sum().round(3).to_dict(),
        "total repricing:",
        (bb.repricing + w.groupby("target").repricing.sum()).round(3).to_dict(),
    )
