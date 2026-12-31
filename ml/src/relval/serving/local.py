"""The tool's base on this machine, without AWS and without training: same files as ``export`` and
``assemble``, with the stored models of the paper's GBM (headline seed) in place of the tuned GBM (M6a).

    python -m relval.serving.local reports/app_local [first year] [last year]

M6a's models are not stored, so rebuilding them means training; the published site keeps using M6a.
``meta.json`` says ``"model": "paper"`` and the tool shows it."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from relval.config import find_root, load_config
from relval.data.schemas import ALL_ITEMS
from relval.models.gbm import GbmFit
from relval.models.runner import GbmBlock, gbm_inputs, load_sample, sample_mask
from relval.serving.assemble import build
from relval.serving.export import TARGETS, _store, export_month
from relval.splits.blocks import roles


def stored_fit(models: dict):
    """Same signature as ``fit_gbm_block``: rebuilds the inputs and reads the model instead of fitting it."""

    def fit(spec, df, y, k, cfg, seed, ctx):
        hit = models.get((spec.target, k))
        if hit is None:
            return None
        train, _, test = roles(df["block"].to_numpy(), k, int(cfg["splits"]["n_blocks"]))
        frame, cols, _ = gbm_inputs(spec, df, ~test, cfg)
        X = frame.to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        mask = ~np.isnan(y.to_numpy(dtype=float)) & sample_mask(spec, df, ~test, cfg)
        text, best = hit
        return GbmBlock(GbmFit(lgb.Booster(model_str=text), best, cols), X, cols, train & mask, test & mask)

    return fit


def year_models(cfg, year: int) -> dict:
    out: dict = {}
    for t in TARGETS:
        f = cfg.artifacts_dir("models", f"ML_{t}", cfg.headline_seed) / f"year={year}.parquet"
        for r in pd.read_parquet(f).itertuples():
            out.setdefault(r.date, {})[t, int(r.block)] = (r.model_text, int(r.best_iteration))
    return out


def one(month, past, cfg, seed, models, out):
    return _store(export_month(month, past, cfg, seed, stored_fit(models)), str(out), out)


def main(out: Path, first: int = 1990, last: int = 2019) -> None:
    cfg = load_config("replication.yaml", root=find_root())
    out.mkdir(parents=True, exist_ok=True)
    s = load_sample(cfg)
    by = dict(iter(s.groupby("date")))
    keep = ["id", "datadate", "fuente", *[f"acc_{c}" for c in ALL_ITEMS]]
    todo = [d for d in by if first <= d.year <= last and not (out / f"part_{d:%Y%m}.npz").exists()]
    with Parallel(n_jobs=min(8, cfg.n_jobs if cfg.n_jobs > 0 else 8)) as pool:
        for year in sorted({d.year for d in todo}, reverse=True):
            models = year_models(cfg, year)
            pool(delayed(one)(by[d], by[p][keep] if (p := d - pd.offsets.MonthEnd(12)) in by else None, cfg.data,
                              cfg.headline_seed, models[d], out) for d in todo if d.year == year)  # fmt: skip
            print(year, flush=True)
    arrays, meta = build(cfg, out)
    np.savez_compressed(out / "universe.npz", **arrays)
    (out / "meta.json").write_text(
        json.dumps({**meta, "model": "paper"}, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )
    print("base written", out)


if __name__ == "__main__":
    main(Path(sys.argv[1]), *map(int, sys.argv[2:4]))
