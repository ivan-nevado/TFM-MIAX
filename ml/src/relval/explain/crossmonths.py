"""Analysis A for any pair of months: every monthly model applied to the firms of every month.

``G(a, b)`` = mean log multiple of the firms of month ``b`` valued by the model of month ``a``. With the whole matrix,
``pilots.decompose`` splits the change between any two months, not only from the four anchors of ``fullrun``. The
definitions are those of ``crosseval``: the firms of the model's own month are valued by the block model that never saw
them, any other month by the mean in logs of the five.

Nothing is trained: it reads the stored boosters of the paper's GBM (headline seed). Those of the tuned GBM (M6a), used by
``fullrun``, are not stored on disk. A few minutes with numba installed, hours without it. Resumable, one file per year of models; the matrix is an aggregate (no firm in it).

    python -m relval.explain.crossmonths data/derived/cross_months [first year] [last year]
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

from relval.config import find_root, load_config
from relval.explain import trees
from relval.explain.crosseval import features_of
from relval.models.runner import load_sample
from relval.models.specs import SPECS
from relval.serving.export import TARGETS
from relval.serving.local import year_models
from relval.splits.blocks import add_blocks


def means(models: dict[int, object], X: np.ndarray, starts: np.ndarray, own: slice, blocks: np.ndarray):
    """One row of ``G``: the mean prediction of every month (rows of ``X`` in blocks from ``starts``), with the model's
    own month valued out of sample. ``models``: block -> prediction of every row of ``X``."""
    out, total = np.full(len(blocks), np.nan), 0.0
    for k, predict in models.items():
        p = predict(X)
        total += p
        mine = blocks == k
        out[mine] = p[own][mine]
    row = np.add.reduceat(total / len(models), starts) / np.diff(np.append(starts, len(total)))
    return np.nanmean(out), row


def split(G: np.ndarray, s: int, t: int) -> tuple[float, float, float]:
    """Total change from month ``s`` to ``t``, firms' part and valuation part (same formula as ``pilots.decompose``)."""
    total = G[t, t] - G[s, s]
    firms = 0.5 * ((G[t, t] - G[t, s]) + (G[s, t] - G[s, s]))
    return total, firms, total - firms


def valuer(text: str, trees_used: int, threads: int):
    def predict(X):
        if isinstance(X, trees.Ranks):
            return trees.predict(X.R, *trees.parse(text, trees_used, X))
        return lgb.Booster(model_str=text).predict(X, num_iteration=trees_used, num_threads=threads)

    return predict


def run(out: Path, first: int, last: int, threads: int = 5) -> None:
    lgb.register_logger(logging.getLogger("lightgbm-quiet"))
    logging.getLogger("lightgbm-quiet").setLevel(logging.ERROR)
    cfg = load_config("replication.yaml", root=find_root())
    s = load_sample(cfg).sort_values(["date", "id"]).reset_index(drop=True)
    dates, starts = np.unique(s["date"].to_numpy(), return_index=True)
    X = features_of(SPECS["ML_lnm2b"], s, cfg.data)
    ends = np.append(starts[1:], len(s))
    if trees.COMPILED:  # same predictions, much faster
        X = trees.Ranks(X)
    out.mkdir(parents=True, exist_ok=True)
    for year in range(last, first - 1, -1):
        f = out / f"{year}.npz"
        if f.exists():
            continue
        stored, months = year_models(cfg, year), [d for d in dates if pd.Timestamp(d).year == year]
        G = np.full((len(TARGETS), len(months), len(dates)), np.nan)
        for i, d in enumerate(months):
            j = int(np.searchsorted(dates, d))
            own = slice(starts[j], ends[j])
            month = add_blocks(s.iloc[own], cfg.headline_seed, int(cfg.data["splits"]["n_blocks"]))
            blocks = month.set_index("id")["block"].reindex(s["id"].iloc[own]).to_numpy()
            for t, target in enumerate(TARGETS):
                models = {}
                for k in range(5):
                    if (hit := stored[pd.Timestamp(d)].get((target, k))) is not None:
                        models[k] = valuer(*hit, threads)
                diag, G[t, i] = means(models, X, starts, own, blocks)
                G[t, i, j] = diag
        np.savez(f, G=G, months=[int(pd.Timestamp(d).strftime("%Y%m")) for d in months],
                 all=[int(pd.Timestamp(d).strftime("%Y%m")) for d in dates])  # fmt: skip
        print(year, flush=True)


def load(folder: Path) -> tuple[np.ndarray, list[int]]:
    """The matrix, multiples × month of the model × month of the firms, and the months."""
    files = sorted(Path(folder).glob("[12]*.npz"))
    parts = [np.load(f) for f in files]
    return np.concatenate([p["G"] for p in parts], axis=1), [int(m) for m in parts[0]["all"]]


if __name__ == "__main__":
    run(Path(sys.argv[1]), *(map(int, sys.argv[2:4]) if len(sys.argv) > 3 else (1990, 2019)))
