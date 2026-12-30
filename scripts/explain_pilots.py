"""Run pilots A and B (cross-evaluation of the monthly models). Results go to data/derived/pilots_ab/."""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from relval.explain.pilots import TARGETS, pilot_a, pilot_b
from relval.explain.store import ExplainStore

OUT = Path("data/derived/pilots_ab")


def run(target: str, which: str) -> str:
    OUT.mkdir(parents=True, exist_ok=True)
    store = ExplainStore()
    tag = lambda m: print(f"[{target}] {m}", flush=True)  # noqa: E731
    if "a" in which:
        pilot_a(store, target, tag).to_parquet(OUT / f"A_{target}.parquet")
    if "b" in which:
        pilot_b(store, target, tag).to_parquet(OUT / f"B_{target}.parquet")
    return target


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--targets", nargs="*", default=list(TARGETS))
    ap.add_argument("--which", default="ab")
    a = ap.parse_args()
    with ProcessPoolExecutor(len(a.targets)) as ex:
        for done in ex.map(run, a.targets, [a.which] * len(a.targets)):
            print("done", done, flush=True)
