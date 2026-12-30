"""Retrain the OLS benchmark (OLSLOG_BL_<multiple>) for every month with the same blocks as M6a, so the
GBM errors can be compared with it. Output (licensed data): data/derived/ols_bench/<target>.parquet."""

from pathlib import Path

import pandas as pd
from joblib import Parallel, delayed

from relval.explain.store import ExplainStore
from relval.models.runner import run_month
from relval.models.specs import SPECS

OUT = Path("data/derived/ols_bench")


def one(spec_name, month, cfg, seed):
    return run_month(SPECS[spec_name], month, cfg, seed).pred


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    st = ExplainStore()
    months = [g for _, g in st.sample.groupby("date")]
    for t in ("lnm2b", "lnv2a", "lnv2s"):
        parts = Parallel(n_jobs=13)(delayed(one)(f"OLSLOG_BL_{t}", m, st.cfg.data, st.seed) for m in months)
        df = pd.concat([p for p in parts if len(p)], ignore_index=True)
        df.to_parquet(OUT / f"{t}.parquet")
        print(t, df.shape, flush=True)
