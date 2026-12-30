"""Closable-gap analysis: run the 'what should change' search on a sample of firm-months.
Output (licensed): data/derived/gap_closable/<YYYYMM>.parquet, resumable."""

from __future__ import annotations

import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

OUT = Path("data/derived/gap_closable")
TARGETS = ("lnm2b", "lnv2a", "lnv2s")


def month_job(date, ids):
    from relval.explain import counterfactual as cf
    from relval.explain.accounts import AccountStore
    from relval.explain.store import ExplainStore, month_end
    from relval.models.runner import fit_gbm_block
    from relval.models.specs import SPECS
    from relval.splits.blocks import add_blocks
    from relval.targets.multiples import target_values

    f = OUT / f"{pd.Timestamp(date):%Y%m}.parquet"
    if f.exists():
        return str(f)
    st = ExplainStore()
    acc = AccountStore(st.cfg)
    d = month_end(date)
    nb = int(st.cfg["splits"]["n_blocks"])
    month = add_blocks(st.month(d), st.seed, nb)
    rows = []
    for t in TARGETS:
        spec = SPECS[f"ML_{t}"]
        y = target_values(month, t)
        blks = {k: fit_gbm_block(spec, month, y, k, st.cfg.data, st.seed, {}) for k in range(nb)}

        def fake_firm_model(store, accounts, firm_id, dt, target, blks=blks, t=t):
            pos = np.flatnonzero(month["id"].to_numpy() == firm_id)[0]
            row = month.iloc[pos]
            blk = blks[int(row["block"])]
            stored = store.predictions(t, d).set_index("id").loc[firm_id, "yhat"]
            return cf.FirmModel(
                t, blk.model, blk.columns, row, accounts.for_panel_row(row), float(stored), np.nan
            )

        cf.firm_model = fake_firm_model
        for fid in ids:
            t0 = time.time()
            try:
                r = cf.search(st, acc, fid, d, t)
            except Exception as e:  # noqa: BLE001 - firm without usable fundamentals etc.
                rows.append({"target": t, "date": d, "id": fid, "error": str(e)[:80]})
                continue
            s = r.single
            single_close = bool(s["closes_gap"].any())
            comb_close = bool(r.best["closes_gap"].any()) if len(r.best) else False
            usable = int(s["usable"].sum())
            rows.append(
                {
                    "target": t,
                    "date": d,
                    "id": fid,
                    "eps": r.eps,
                    "direction": r.direction,
                    "usable_levers": usable,
                    "close_single": single_close,
                    "close_any": single_close or comb_close,
                    "best_share": float(
                        max(
                            s["share_of_gap_closed"].max(),
                            r.best["share_of_gap_closed"].max() if len(r.best) else 0,
                        )
                    ),
                    "min_effort": float(r.best["effort"].min())
                    if len(r.best) and r.best["closes_gap"].any()
                    else np.nan,
                    "seconds": time.time() - t0,
                }
            )
    OUT.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(rows).to_parquet(f)
    return str(f)


if __name__ == "__main__":
    from relval.explain.store import ExplainStore

    st = ExplainStore()
    rng = np.random.default_rng(11)
    dates = [d for d in sorted(st.sample["date"].unique()) if pd.Timestamp(d).year <= 2018]
    pick = sorted(rng.choice(len(dates), 150, replace=False))
    jobs = []
    for i in pick:
        m = st.month(dates[i])
        ids = list(rng.choice(m["id"].to_numpy(), size=min(20, len(m)), replace=False))
        jobs.append((dates[i], ids))
    if len(sys.argv) > 1 and sys.argv[1] == "test":
        t = time.time()
        print(month_job(*jobs[0]), round(time.time() - t))
    else:
        Parallel(n_jobs=15, verbose=5)(delayed(month_job)(d, i) for d, i in jobs)
        print("DONE")
