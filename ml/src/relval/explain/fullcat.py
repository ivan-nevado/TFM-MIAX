"""Analysis A by variable category: composition and repricing split exactly by SHAP category.

For the month ``t`` and every anchor ``a``, with ``phi(m, x)`` the mean (over the firms of ``x`` and
over the five block models of ``m``) of the SHAP sum of each category plus the base value.
Resumable: one parquet per (target, month) in data/derived/full_cat/.
"""

from __future__ import annotations

import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import pandas as pd

from relval.explain.crosseval import MonthModels, fit_month
from relval.explain.fullrun import _store, all_months
from relval.explain.groups import CATEGORIES
from relval.explain.pilots import ANCHORS, TARGETS
from relval.features.registry import FEATURES

OUT = Path("data/derived/full_cat")
_c: dict = {}


def _cat_groups():
    from relval.explain.groups import CATEGORY_OF

    return {c: [i for i, f in enumerate(FEATURES) if CATEGORY_OF[f] == c] for c in CATEGORIES}


def phi(mm: MonthModels, X: np.ndarray, groups: dict) -> dict[str, float]:
    """Mean SHAP by category (+ base) of the month's block-averaged model on the rows of ``X``."""
    s = np.mean([m.shap(X).mean(axis=0) for m in mm.models.values()], axis=0)
    if s.shape[0] != len(FEATURES) + 1:
        raise ValueError(f"unexpected SHAP width {s.shape[0]}")
    out = {c: float(s[idx].sum()) for c, idx in groups.items()}
    out["base"] = float(s[-1])
    return out


def run_task(target: str, d: pd.Timestamp) -> tuple[str, str, float]:
    t0 = time.time()
    store = _store(None)
    groups = _cat_groups()
    if ("anch", target) not in _c:
        am = {a: fit_month(store, a, target) for a in ANCHORS}
        _c[("anch", target)] = (am, {a: phi(m, m.X, groups) for a, m in am.items()})
    anchors, phi_aa = _c[("anch", target)]
    key = f"{d:%Y-%m}"
    mm = anchors.get(key) or fit_month(store, d, target)
    p_tt = phi(mm, mm.X, groups)
    rows = []
    for a, am in anchors.items():
        if am.date == mm.date:
            p_ta, p_at, p_aa = p_tt, p_tt, p_tt
        else:
            p_ta, p_at, p_aa = phi(mm, am.X, groups), phi(am, mm.X, groups), phi_aa[a]
        for c in [*groups, "base"]:
            rows.append(
                {"target": target, "date": mm.date, "anchor": am.date, "category": c,
                 "composition": 0.5 * ((p_tt[c] - p_ta[c]) + (p_at[c] - p_aa[c])),
                 "repricing": 0.5 * ((p_ta[c] - p_aa[c]) + (p_tt[c] - p_at[c]))}
            )  # fmt: skip
    OUT.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_parquet(OUT / f"{target}_{d:%Y%m}.parquet")
    return target, key, time.time() - t0


def wanted(d: pd.Timestamp) -> bool:
    """SHAP over every firm is the slow part, so only the months the pre-registered readings need:
    every June, the dot-com window 1998-2000 and the last five years 2015-2019."""
    return d.month == 6 or d.year in (1998, 1999, 2000) or d.year >= 2015


def pending():
    todo = [
        (t, d)
        for d in all_months()
        if wanted(d)
        for t in TARGETS
        if not (OUT / f"{t}_{d:%Y%m}.parquet").exists()
    ]
    return sorted(todo, key=lambda x: (-x[1].year, x[0]))


def run(workers: int, log=print):
    todo = pending()
    log(f"{len(todo)} tasks, {workers} workers")
    t0, n = time.time(), 0
    with ProcessPoolExecutor(workers) as ex:
        futs = [ex.submit(run_task, t, d) for t, d in todo]
        for f in as_completed(futs):
            tgt, m, sec = f.result()
            n += 1
            el = time.time() - t0
            log(
                f"[{n}/{len(todo)}] {tgt} {m} {sec:.0f}s | elapsed {el / 60:.1f} min | eta {(el / n) * (len(todo) - n) / 60:.0f} min"
            )
    log("DONE")


if __name__ == "__main__":
    import argparse
    import ctypes
    import os

    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=14)
    a = ap.parse_args()
    if os.name == "nt":
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
    run(a.workers)
