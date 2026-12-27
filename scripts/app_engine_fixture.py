"""Fixture for the browser engine's tests (frontend/test/engine.test.ts): Python's numbers to match.
Written to the git-ignored data folder because it holds licensed data."""

import json

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.data.schemas import ALL_ITEMS
from relval.explain.firm import exp_shapley
from relval.explain.levers import LEVERS, apply_lever, lever_ranges, peer_group
from relval.features.accounting import compute_accounting_features
from relval.features.registry import FEATURES
from relval.models.runner import fit_gbm_block, load_sample
from relval.models.specs import SPECS
from relval.serving.export import compact
from relval.splits.blocks import add_blocks
from relval.targets.multiples import target_values

cfg = load_config("experiments/e6_gbm_tuned.yaml")
s = load_sample(cfg)
num = lambda a: [None if not np.isfinite(v) else float(v) for v in a]  # noqa: E731
df = add_blocks(s[s["date"] == "1996-06-30"], cfg.headline_seed, 5)
models = []
for t in ("lnm2b", "lnv2a", "lnv2s"):
    b = fit_gbm_block(SPECS[f"ML_{t}"], df, target_values(df, t), 1, cfg.data, cfg.headline_seed, {})
    te = np.flatnonzero(b.test)[:40]
    S = b.model.shap(b.X[te])
    models.append(
        {
            "trees": compact(b.model.booster, b.model.best_iteration),
            "X": [num(r) for r in b.X[te]],
            "yhat": b.model.predict(b.X[te]).tolist(),
            "shap": S[:, :-1].tolist(),
            "base": S[:, -1].tolist(),
            "units": [exp_shapley(r[:-1], r[-1]).tolist() for r in S],
        }
    )
rows = s.sample(300, random_state=0).reset_index(drop=True)
prev = s.sample(300, random_state=1).reset_index(drop=True)  # any firm: the formulas do not care
rec = pd.concat(
    [
        rows[[f"acc_{c}" for c in ALL_ITEMS]].set_axis(ALL_ITEMS, axis=1),
        prev[[f"acc_{c}" for c in ALL_ITEMS]].set_axis([f"l_{c}" for c in ALL_ITEMS], axis=1),
    ],
    axis=1,
).astype(float)
fin = pd.Series(np.arange(300) % 5 == 0)
R = compute_accounting_features(rec, fin, cfg["panel"]["definitions"])
out = {
    "features": FEATURES,
    "models": models,
    "names": list(R.columns),
    "items": ALL_ITEMS,
    "fin": fin.tolist(),
    "now": [num(r) for r in rec[ALL_ITEMS].to_numpy()],
    "before": [num(r) for r in rec[[f"l_{c}" for c in ALL_ITEMS]].to_numpy()],
    "ratios": [num(r) for r in R.to_numpy()],
}
# decisions: ranges and edited accounts of 60 firms of one month
month = s[s["date"] == "2019-12-31"].sample(60, random_state=2).reset_index(drop=True)
whole, levers = s[s["date"] == "2019-12-31"], []
q = lambda x, *p: [float(v) for v in x.replace([np.inf, -np.inf], np.nan).dropna().quantile(list(p))]  # noqa: E731
for i, row in month.iterrows():
    r = rec.iloc[i].copy()  # another firm's accounts: the rules do not care, and gaps are covered
    g, _ = peer_group(whole, row["industry"])
    ranges = lever_ranges(r, g)
    stats = {"margin": q(g["opmad_wr"], 0.1, 0.9), "growth": q(g["salesgrowth_an"], 0.1, 0.9), "cash": q(g["acc_che"] / g["acc_at"], 0.25)[0],
             "debt": q(g["debt_at_wr"], 0.9)[0], "receivables": q(g["acc_rect"] / g["acc_sale"], 0.25, 0.75),
             "inventory": q(g["acc_invt"] / g["acc_sale"], 0.25, 0.75), "n": len(g), "industry": True}  # fmt: skip
    after = {}
    for lv in LEVERS:
        for pos in (-0.7, 0.4):
            v = ranges[lv].value(pos)
            e = apply_lever(pd.DataFrame([r]), lv, np.array([v]), r).iloc[0]
            after[f"{lv}|{pos}"] = num(e[ALL_ITEMS].to_numpy(dtype=float))
    levers.append(
        {
            "row": int(i),
            "stats": stats,
            "after": after,
            "ranges": {k: num([x.current, x.low, x.high]) for k, x in ranges.items()},
        }
    )
out["levers"] = levers
(cfg.root / "data" / "interim" / "engine_fixture.json").write_text(json.dumps(out))
