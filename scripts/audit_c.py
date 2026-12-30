"""C: audit of the model's response to repaying debt with cash (consistent accounts vs one-ratio shock).
Output (licensed data): data/derived/audit_c/rows.parquet."""

from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from relval.explain.accounts import AccountStore
from relval.explain.counterfactual import FirmModel, edited, value_records
from relval.explain.levers import lever_ranges, peer_group
from relval.explain.store import ExplainStore, month_end
from relval.models.runner import fit_gbm_block
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks
from relval.targets.multiples import target_values, to_equity_value

OUT = Path("data/derived/audit_c")
TARGETS = ("lnm2b", "lnv2a", "lnv2s")
SVALS = (0.5, 1.0)
LEV = re.compile(r"debt|dltt|capital_ratio|invcap|de_ratio")


def month_job(date, ids, seed_note=None):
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
        pred = st.predictions(t, d).set_index("id")
        for fid in ids:
            pos = np.flatnonzero(month["id"].to_numpy() == fid)
            if len(pos) != 1:
                continue
            row = month.iloc[pos[0]]
            blk = blks.get(int(row["block"]))
            if blk is None:
                continue
            try:
                rec = acc.for_panel_row(row)
            except Exception:  # noqa: BLE001 - firm without usable fundamentals
                continue
            fm = FirmModel(t, blk.model, blk.columns, row, rec, float(pred.loc[fid, "yhat"]), np.nan)
            peers, _ = peer_group(month, row["industry"])
            ranges = lever_ranges(rec.iloc[0], peers)
            r = ranges["deleverage"]
            if not (np.isfinite(r.current) and r.high > 0):
                continue
            v0 = value_records(fm, acc, rec.copy())
            M0 = float(v0.Mhat[0])
            x0 = v0.inputs.iloc[0]
            xint, ebit = float(rec["xint"].iloc[0]), float(rec["ebit"].iloc[0])
            for s in SVALS:
                v1 = value_records(fm, acc, edited(fm, ranges, np.array([[s]]), ["deleverage"]))
                x1 = v1.inputs.iloc[0]
                Xn = x0.copy()
                Xn["debt_at_wr"] = x1["debt_at_wr"]
                lev = [c for c in x0.index if LEV.search(c) and not np.isclose(x0[c], x1[c], equal_nan=True)]
                Xn2 = x0.copy()
                Xn2[lev] = x1[lev]
                xa = np.vstack([Xn.to_numpy(float), Xn2.to_numpy(float)])
                xa[~np.isfinite(xa)] = np.nan
                yn2 = fm.model.predict(xa)
                yn = yn2[:1]
                f0 = acc.features(rec)
                args = [f0[c].to_numpy(float) for c in ("book", "assets", "sale_ac", "debt_book_value")]
                Mn = float(to_equity_value(yn, t, *args)[0])
                Mn2 = float(to_equity_value(yn2[1:], t, *args)[0])
                rows.append(
                    {
                        "target": t,
                        "date": d,
                        "id": fid,
                        "s": s,
                        "M0": M0,
                        "M_cons": float(v1.Mhat[0]),
                        "M_naive": Mn,
                        "M_naive2": Mn2,
                        "n_lev_ratios": len(lev),
                        "repaid": r.value(s),
                        "debt": float(rec[["dltt", "dlc"]].fillna(0).sum(axis=1).iloc[0]),
                        "coverage": ebit / xint if xint > 0 else np.nan,
                        "stored_vs_rebuilt": abs(float(v0.yhat[0]) - fm.stored_yhat),
                    }
                )
    return rows


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    st = ExplainStore()
    rng = np.random.default_rng(7)
    dates = sorted(st.sample["date"].unique())
    pick = rng.choice(len(dates), 120, replace=False)
    jobs = []
    for i in sorted(pick):
        m = st.month(dates[i])
        ids = rng.choice(m["id"].to_numpy(), size=min(6, len(m)), replace=False)
        jobs.append((dates[i], list(ids)))
    res = Parallel(n_jobs=13, verbose=5)(delayed(month_job)(d, ids) for d, ids in jobs)
    df = pd.DataFrame([r for rr in res for r in rr])
    df.to_parquet(OUT / "rows.parquet")
    print(df.shape, df.groupby("target").size().to_dict())
