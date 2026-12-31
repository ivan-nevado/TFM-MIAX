"""Export the tuned GBM (M6a) and the panel for the analyst tool (``app``).

    python -m relval.serving.export s3://<artifacts bucket>/app/v1 [first year] [last year]

For every month the 15 models (5 blocks x 3 multiples, headline seed) are refitted exactly as in
training, checked against nothing here (see ``tests/test_serving.py`` and ``--check``) and written as:

* ``models/<yyyymm>_<block>.json.gz``  the trees as flat arrays, evaluated by the browser;
* ``months/<yyyymm>.npz``              the month's firms: inputs, accounts, predictions, SHAP values;
* ``<local>/part_<yyyymm>.npz``        what the backtest needs, joined by ``assemble``.

Everything holds licensed data or derives from it: the destination must be a private bucket.
"""

from __future__ import annotations

import gzip
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from relval.config import find_root, load_config
from relval.data.schemas import ALL_ITEMS
from relval.features.registry import CATEGORY_OF, CATEGORY_ORDER, FEATURES
from relval.models.runner import fit_gbm_block, load_sample
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks
from relval.targets.multiples import target_values

TARGETS = ("lnm2b", "lnv2a", "lnv2s")
MISSING = {"None": 0, "Zero": 1, "NaN": 2}


def compact(booster, num_iteration: int) -> dict:
    """The trees as flat arrays. Node ``i`` of a tree is internal when ``f[i] >= 0``; children are
    offsets within the tree. ``n`` = training rows in the node (TreeSHAP needs it)."""
    out: dict = {k: [] for k in ("start", "f", "t", "l", "r", "v", "n", "d", "m")}
    cats: dict[str, list[int]] = {}
    for tree in booster.dump_model(num_iteration=num_iteration)["tree_info"]:
        base = len(out["f"])
        out["start"].append(base)
        stack = [(tree["tree_structure"], None, None)]
        while stack:
            node, parent, side = stack.pop()
            i = len(out["f"])
            if parent is not None:
                out[side][parent] = i - base
            leaf = "leaf_value" in node
            is_cat = not leaf and node["decision_type"] == "=="
            out["f"].append(-1 if leaf else node["split_feature"])
            out["t"].append(0 if leaf or is_cat else node["threshold"])
            out["v"].append(node["leaf_value"] if leaf else 0)
            out["n"].append(node.get("leaf_count", 0) if leaf else node["internal_count"])
            out["d"].append(0 if leaf else int(node["default_left"]))
            out["m"].append(0 if leaf else MISSING[node["missing_type"]])
            out["l"].append(0)
            out["r"].append(0)
            if is_cat:
                cats[str(i)] = [int(c) for c in str(node["threshold"]).split("||")]
            if not leaf:
                stack.append((node["right_child"], i, "r"))
                stack.append((node["left_child"], i, "l"))
    return {**out, "cats": cats}


def lagged(month: pd.DataFrame, past: pd.DataFrame | None, cols: list[str]) -> np.ndarray:
    """Year-ago items: the firm's row 12 months earlier when its accounts are 12 months older."""
    if past is None:
        return np.full((len(month), len(cols)), np.nan, np.float32)
    q = past.set_index("id")
    j = q.reindex(month["id"])
    gap = (pd.to_datetime(month["datadate"]).dt.to_period("M").astype("int64").to_numpy()
           - pd.to_datetime(j["datadate"]).dt.to_period("M").astype("int64").to_numpy())  # fmt: skip
    ok = (gap == 12) & (j["fuente"].to_numpy() == month["fuente"].to_numpy())
    return np.where(ok[:, None], j[cols].to_numpy(dtype=np.float32), np.nan)


def export_month(
    month: pd.DataFrame, past: pd.DataFrame | None, cfg: dict, seed: int, fit=fit_gbm_block
) -> dict:
    df = add_blocks(month, seed, 5)
    d = df["date"].iloc[0]
    n, yhat = len(df), np.full((len(df), 3), np.nan)
    shap, base = np.zeros((3, n, len(FEATURES)), np.float32), np.zeros((n, 3), np.float32)
    files = {}
    for k in range(5):
        models = {}
        for j, t in enumerate(TARGETS):
            blk = fit(SPECS[f"ML_{t}"], df, target_values(df, t), k, cfg, seed, {})
            if blk is None:
                continue
            te = np.flatnonzero(blk.test)
            yhat[te, j] = blk.model.predict(blk.X[te])
            s = blk.model.shap(blk.X[te])
            shap[j, te], base[te, j] = s[:, :-1], s[:, -1]
            models[t] = compact(blk.model.booster, blk.model.best_iteration)
        buf = json.dumps(models, separators=(",", ":")).encode()
        files[f"models/{d:%Y%m}_{k}.json.gz"] = gzip.compress(buf, 6)
    acc = [f"acc_{c}" for c in ALL_ITEMS]
    cat = np.stack([shap[:, :, [i for i, f in enumerate(FEATURES) if CATEGORY_OF[f] == c]].sum(axis=2)
                    for c in CATEGORY_ORDER], axis=2)  # fmt: skip
    common = {
        "id": df["id"].to_numpy(dtype=str), "yhat": yhat.astype(np.float32),
        "y": df[list(TARGETS)].to_numpy(dtype=np.float32),
        **{c: df[c].to_numpy(dtype=np.float32) for c in ("M", "B", "A", "S", "D", "ret_next")},
    }  # fmt: skip
    buf = io.BytesIO()
    np.savez_compressed(buf, **common, block=df["block"].to_numpy(np.int8), shap=shap.astype(np.float16), base=base,
                        X=df[FEATURES].to_numpy(dtype=np.float32), acc=df[acc].to_numpy(dtype=np.float32),
                        lag=lagged(df, past, acc), datadate=df["datadate"].astype(str).str[:10].to_numpy(dtype=str))  # fmt: skip
    files[f"months/{d:%Y%m}.npz"] = buf.getvalue()
    return {"date": d, "files": files, "part": {**common, "cat": cat.astype(np.float16)}}


def _store(res: dict, dest: str, local: Path) -> str:
    m = f"{res['date']:%Y%m}"
    for name, data in res["files"].items():
        if dest.startswith("s3://"):
            subprocess.run(
                ["aws", "s3", "cp", "-", f"{dest}/{name}", "--only-show-errors"], input=data, check=True
            )
        else:
            (Path(dest) / name).parent.mkdir(parents=True, exist_ok=True)
            (Path(dest) / name).write_bytes(data)
    np.savez_compressed(local / f"part_{m}.npz", **res["part"])  # last: marks the month as done
    return m


def _one(month, past, cfg, seed, dest, local):
    return _store(export_month(month, past, cfg, seed), dest, local)


def main(dest: str, first: int = 1990, last: int = 2019) -> None:
    cfg = load_config("experiments/e6_gbm_tuned.yaml", root=find_root())
    local = cfg.path("reports") / "app_export"
    local.mkdir(parents=True, exist_ok=True)
    s = load_sample(cfg)
    by = dict(iter(s.groupby("date")))
    keep = ["id", "datadate", "fuente", *[f"acc_{c}" for c in ALL_ITEMS]]
    todo = [d for d in by if first <= d.year <= last and not (local / f"part_{d:%Y%m}.npz").exists()]
    todo.sort(reverse=True)  # the latest month first: it is the one the tool opens with
    print(f"{len(todo)} months", flush=True)
    for m in Parallel(n_jobs=cfg.n_jobs, return_as="generator_unordered", pre_dispatch="2*n_jobs")(
        delayed(_one)(by[d], by[p][keep] if (p := d - pd.offsets.MonthEnd(12)) in by else None, cfg.data,
                      cfg.headline_seed, dest, local) for d in todo
    ):  # fmt: skip
        print(m, flush=True)


if __name__ == "__main__":
    main(sys.argv[1].rstrip("/"), *map(int, sys.argv[2:4]))
