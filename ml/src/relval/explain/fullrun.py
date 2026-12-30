"""Full (all months) run of the cross-evaluation for analyses A and B, resumable and parallel.

One task = (target, month). Each writes its own parquet file, so an interrupted run resumes by
skipping the files that already exist. Outputs are licensed-data derived: they stay in data/derived.
"""

from __future__ import annotations

import os
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import pandas as pd

from relval.explain.crosseval import features_for, fit_month
from relval.explain.pilots import ANCHORS, HORIZONS, TARGETS, _month_frame, _nanmean, decompose
from relval.explain.store import ExplainStore, month_end
from relval.targets.multiples import target_values

OUT = Path("data/derived/full_ab")
SEEDS_RUN = "experiments/e6_gbm_tuned_5s.yaml"  # same tuned GBM, five seeds
E2_RUN = "experiments/e2_w12.yaml"  # untuned GBM, 12-month training window
E2_SEED = -1  # marker: run E2 with its headline seed
_cache: dict = {}


def _out(seed: int | None) -> Path:
    if seed == E2_SEED:
        return Path("data/derived/full_ab_e2")
    return OUT if seed is None else Path(f"data/derived/full_ab_seed{seed}")


def all_months() -> list[pd.Timestamp]:
    return [month_end(f"{y}-{m:02d}") for y in range(1990, 2020) for m in range(1, 13)]


def _paths(target: str, d: pd.Timestamp, seed: int | None = None) -> tuple[Path, Path]:
    tag = f"{target}_{d:%Y%m}"
    return _out(seed) / "A" / f"{tag}.parquet", _out(seed) / "B" / f"{tag}.parquet"


def _anchors(store, target, seed):
    key = ("anchors", target, seed)
    if key not in _cache:
        _cache[key] = {a: fit_month(store, a, target) for a in ANCHORS}
    return _cache[key]


def _store(seed: int | None = None):
    if ("store", seed) not in _cache:
        _cache[("store", seed)] = (
            ExplainStore()
            if seed is None
            else ExplainStore(E2_RUN)
            if seed == E2_SEED
            else ExplainStore(SEEDS_RUN, seed)
        )
    return _cache[("store", seed)]


def run_task(target: str, d: pd.Timestamp, seed: int | None = None) -> tuple[str, str, float]:
    t0 = time.time()
    store = _store(seed)
    pa, pb = _paths(target, d, seed)
    anchors = _anchors(store, target, seed)
    key = f"{d:%Y-%m}"
    mm = anchors.get(key) or fit_month(store, d, target)

    # Analysis A: composition vs repricing against each anchor.
    g_tt = _nanmean(mm.own())
    g_tt_mean = _nanmean(mm.mean_on(mm.X))
    y_mean = _nanmean(target_values(mm.month, target).to_numpy(float))
    rows = []
    for am in anchors.values():
        g_t0t0 = _nanmean(am.own())
        if am.date == mm.date:
            g_tt0, g_t0t = g_tt, g_t0t0
        else:
            g_tt0, g_t0t = _nanmean(mm.mean_on(am.X)), _nanmean(am.mean_on(mm.X))
        rows.append(
            {
                "target": target,
                "date": mm.date,
                "anchor": am.date,
                "g_tt": g_tt,
                "g_tt_meanblocks": g_tt_mean,
                "y_mean": y_mean,
                "g_t0t0": g_t0t0,
                "g_tt0": g_tt0,
                "g_t0t": g_t0t,
                **decompose(g_tt, g_t0t, g_tt0, g_t0t0),
            }
        )
    pa.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_parquet(pa)

    # Analysis B: change of the residual of every firm over h months.
    base = pd.DataFrame(
        {
            "id": mm.month["id"].to_numpy(),
            "block": mm.month["block"].to_numpy(),
            "y_t": target_values(mm.month, target).to_numpy(float),
            "yhat_t": mm.own(),
            "industry": mm.month["industry"].to_numpy() if "industry" in mm.month else None,
        }
    )
    panel_end = store.sample["date"].max()
    later = {}
    for j in range(1, max(HORIZONS) + 1):
        s = month_end(d + pd.DateOffset(months=j))
        if s <= panel_end:
            later[j] = _month_frame(store, target, s)
    out = []
    for h in HORIZONS:
        if h not in later:
            continue
        sm = store.month(month_end(d + pd.DateOffset(months=h)))
        fs = later[h].set_index("id")
        both = base[base["id"].isin(fs.index)].copy()
        Xs = features_for(store, target, sm.set_index("id").loc[both["id"]].reset_index())
        both["y_s"] = fs["y"].reindex(both["id"]).to_numpy()
        both["yhat_s"] = fs["yhat"].reindex(both["id"]).to_numpy()
        both["f_x_s"] = mm.own_on(Xs, both["block"].to_numpy())
        gross = np.ones(len(both))
        for j in range(1, h + 1):
            gross *= 1.0 + later[j].set_index("id")["ret"].reindex(both["id"]).to_numpy()
        both["ret_h"] = gross - 1.0
        both["target"], both["date"], both["h"] = target, mm.date, h
        out.append(both)
    res = pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=base.columns)
    if len(res):
        res["e_t"] = res["y_t"] - res["yhat_t"]
        res["e_s"] = res["y_s"] - res["yhat_s"]
        res["d_e"] = res["e_s"] - res["e_t"]
        res["d_y"] = res["y_s"] - res["y_t"]
        res["fund"] = res["f_x_s"] - res["yhat_t"]
        res["repr"] = res["yhat_s"] - res["f_x_s"]
    pb.parent.mkdir(parents=True, exist_ok=True)
    res.to_parquet(pb)  # written last: its existence marks the task as done
    return target, f"{d:%Y-%m}", time.time() - t0


def pending(targets=TARGETS, seed: int | None = None) -> list[tuple[str, pd.Timestamp]]:
    todo = [(t, d) for d in all_months() for t in targets if not _paths(t, d, seed)[1].exists()]
    return sorted(todo, key=lambda x: (-x[1].year, x[0]))  # big, recent months first


def run(workers: int, targets=TARGETS, log=print, seed: int | None = None) -> None:
    todo = pending(targets, seed)
    log(f"{len(todo)} tasks pending, {workers} workers")
    t0, n = time.time(), 0
    with ProcessPoolExecutor(workers) as ex:
        futs = [ex.submit(run_task, t, d, seed) for t, d in todo]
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

    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 4) - 3))
    ap.add_argument(
        "--seeds", type=int, nargs="*", default=[None], help="seeds of the 5-seed run (default: headline)"
    )
    a = ap.parse_args()
    if os.name == "nt":  # keep the laptop awake while the run lasts
        import ctypes

        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
    for sd in a.seeds:
        run(a.workers, seed=sd)
