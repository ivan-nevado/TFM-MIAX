"""Join the monthly parts of ``export`` into the matrices the tool's backtest works on.

    python -m relval.serving.assemble s3://<artifacts bucket>/app/v1

Writes ``universe.npz`` (months x firms matrices) and ``meta.json`` (names, sectors, the model's past
errors by sector and size) next to the exported months. Works with the months exported so far."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import find_root, load_config
from relval.data.french import load_factors, sic_lookup
from relval.features.registry import CATEGORY_ORDER, FEATURES
from relval.serving.export import TARGETS

FILTERS = ["salesgrowth_an", "assetgrowth_an", "roe_wr", "roa_wr", "opmad_wr", "gpm_wr", "rd_sale_wr", "debt_at_wr",
           "debt_ebitda_wr", "intcov_ratio_wr", "curr_ratio_wr", "assetturnover_an", "dpr_wr", "CAPMbeta"]  # fmt: skip
FACTORS = ["mktrf", "smb", "hml", "rmw", "cma", "umd"]


def build(cfg, folder: Path) -> tuple[dict, dict]:
    parts = sorted(folder.glob("part_*.npz"))
    months = np.array([int(p.stem[-6:]) for p in parts])
    firms = pd.read_parquet(cfg.root / "data" / "processed" / "firms_lseg.parquet").set_index("id")
    P = [np.load(p) for p in parts]
    ids = np.unique(np.concatenate([p["id"] for p in P]))
    T, N = len(months), len(ids)
    where = [np.searchsorted(ids, p["id"]) for p in P]

    def matrix(get, tail=()):
        out = np.full((T, N, *tail), np.nan, np.float32)
        for t, p in enumerate(P):
            out[t, where[t]] = get(p)
        return out

    y, yhat = matrix(lambda p: p["y"], (3,)), matrix(lambda p: p["yhat"], (3,))
    M, B, A, S, D = (matrix(lambda p, c=c: p[c]) for c in "MBASD")
    scale = np.stack([B, A, S], axis=2)
    debt = np.stack([np.zeros_like(D), D, D], axis=2)
    eps = (np.exp(yhat) * scale - debt) / M[:, :, None] - 1

    cols = ["id", "date", "ret", "ret_next", "in_sample", *FILTERS]
    panel = pd.read_parquet(cfg.panel_path(), columns=cols)
    panel = panel[panel["id"].isin(ids)]
    ym = pd.DatetimeIndex(panel["date"])
    row, col = (
        pd.Index(months).get_indexer(ym.year * 100 + ym.month),
        np.searchsorted(ids, panel["id"].astype(str)),
    )
    ok = row >= 0
    ret = np.full((T, N), np.nan, np.float32)
    ret[row[ok], col[ok]] = panel["ret_next"].to_numpy(np.float32)[ok]
    # a firm still held after leaving the sample: its return comes from the panel's own month
    before = pd.Index(months).get_indexer(
        (ym - pd.offsets.MonthEnd(1)).year * 100 + (ym - pd.offsets.MonthEnd(1)).month
    )
    k = (before >= 0) & panel["ret"].notna().to_numpy()
    fill = np.full((T, N), np.nan, np.float32)
    fill[before[k], col[k]] = panel["ret"].to_numpy(np.float32)[k]
    ret = np.where(np.isnan(ret), fill, ret)
    ins = ok & panel["in_sample"].to_numpy(bool)
    filt = {}
    for f in FILTERS:
        m = np.full((T, N), np.nan, np.float32)
        m[row[ins], col[ins]] = panel[f].to_numpy(np.float32)[ins]
        filt[f] = m
    held = np.array(
        [
            int(
                f"{pd.Timestamp(str(m)[:4] + '-' + str(m)[4:]) + pd.offsets.MonthEnd(0) + pd.offsets.MonthEnd(1):%Y%m}"
            )
            for m in months
        ]
    )
    ff = load_factors(cfg.path("external"))
    ff.columns = [c.lower().replace("-", "").replace("_", "") for c in ff.columns]
    fd = pd.DatetimeIndex(ff["date"] if "date" in ff else ff.index)
    ff.index = fd.year * 100 + fd.month
    F = ff.reindex(held)
    info = firms.reindex(ids)
    sector_names = sorted(info["sector"].fillna("Sin clasificar").unique())
    exch = sorted(info["exchange"].fillna("Otra").unique())
    cat = matrix(
        lambda p: np.moveaxis(p["cat"].astype(np.float32), 0, 1).reshape(len(p["id"]), -1),
        (3 * len(CATEGORY_ORDER),),
    )
    arrays = {
        "months": months, "held": held, "ids": ids, "names": info["name"].fillna("").to_numpy(str), "tickers": info["ticker"].fillna("").to_numpy(str),
        "sector": info["sector"].fillna("Sin clasificar").map({s: i for i, s in enumerate(sector_names)}).to_numpy(np.int16),
        "industry": info["industry"].fillna(0).to_numpy(np.int16), "exchange": info["exchange"].fillna("Otra").map({s: i for i, s in enumerate(exch)}).to_numpy(np.int16),
        "financial": info["is_financial"].fillna(False).to_numpy(bool),
        "M": M, "ret": ret, "eps": np.moveaxis(eps, 2, 0), "y": np.moveaxis(y, 2, 0), "yhat": np.moveaxis(yhat, 2, 0),
        "cat": np.moveaxis(cat.reshape(T, N, 3, -1), 2, 0).astype(np.float16),
        "rf": F["rf"].to_numpy(float), "factors": F[FACTORS].to_numpy(float), **{f"f_{k}": v for k, v in filt.items()},
    }  # fmt: skip
    ff49 = info.dropna(subset=["industry"]).groupby("industry")["ff49_name"].first()
    sic, _ = sic_lookup(cfg.path("external") / "Siccodes49.zip", 49)
    q = [10, 25, 50, 75, 90]
    err = y - yhat  # what the market paid over the model, in logs
    recent = months >= 201001
    size = np.stack([pd.Series(r).rank(pct=True).to_numpy() for r in M])
    bands = {}
    for s, name in enumerate(["todos", *sector_names]):
        cols_s = np.ones(N, bool) if s == 0 else arrays["sector"] == s - 1
        for z, (lo, hi) in {
            "todas": (0, 1),
            "pequeña": (0, 1 / 3),
            "mediana": (1 / 3, 2 / 3),
            "grande": (2 / 3, 1),
        }.items():
            pick = recent[:, None] & cols_s[None, :] & (size > lo - (z == "todas")) & (size <= hi)
            e = err[pick]
            e = e[~np.isnan(e).any(axis=1)]
            if len(e) >= 300:
                bands[f"{name}|{z}"] = {"n": len(e), "q": np.percentile(e, q, axis=0).T.round(4).tolist()}
    ae = np.abs(np.moveaxis(eps, 2, 0))
    yr = months // 100
    accuracy = {
        "byYear": [{"year": int(v), "med": [round(float(np.nanmedian(ae[j, yr == v])), 4) for j in range(3)]} for v in np.unique(yr)],
        "bySector": [{"sector": i, "med": [round(float(np.nanmedian(ae[j][:, arrays["sector"] == i])), 4) for j in range(3)],
                      "n": int((~np.isnan(ae[0][:, arrays["sector"] == i])).sum())} for i in range(len(sector_names))],
        "bySize": [{"q": i + 1, "med": [round(float(np.nanmedian(ae[j][(size > i / 5) & (size <= (i + 1) / 5)])), 4) for j in range(3)]} for i in range(5)],
        "all": [round(float(np.nanmedian(ae[j])), 4) for j in range(3)], "n": int((~np.isnan(ae[0])).sum()),
        "importance": [{"category": c, "v": [round(float(np.nanmean(np.abs(cat.reshape(T, N, 3, -1)[:, :, j, i]))), 4) for j in range(3)]}
                       for i, c in enumerate(CATEGORY_ORDER)],
    }  # fmt: skip
    meta = {
        "months": months.tolist(), "sectors": sector_names, "exchanges": exch, "industries": {int(k): v for k, v in ff49.items()},
        "features": FEATURES, "filters": FILTERS, "targets": list(TARGETS), "categories": CATEGORY_ORDER, "bands": bands, "bandQuantiles": q,
        "sizeCaps": [round(float(v), 1) for v in np.nanquantile(M[-1], [1 / 3, 2 / 3])],
        "accuracy": accuracy, "firms": N, "sic": [int(v) for v in sic],
    }  # fmt: skip
    return arrays, meta


def main(dest: str) -> None:
    cfg = load_config("experiments/e6_gbm_tuned.yaml", root=find_root())
    out = cfg.path("reports") / "app_export"
    arrays, meta = build(cfg, out)
    np.savez_compressed(out / "universe.npz", **arrays)
    (out / "meta.json").write_text(
        json.dumps(meta, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )
    for f in ("universe.npz", "meta.json"):
        subprocess.run(["aws", "s3", "cp", str(out / f), f"{dest}/{f}", "--only-show-errors"], check=True)
        print(f, round((out / f).stat().st_size / 1e6, 1), "MB")


if __name__ == "__main__":
    main(sys.argv[1].rstrip("/"))
