"""Fixture for the browser engine's tests (frontend/test/engine.test.ts): Python's numbers to match.
Written to the git-ignored data folder because it holds licensed data."""

import json

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.data.schemas import ALL_ITEMS
from relval.explain.firm import exp_shapley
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
(cfg.root / "data" / "interim" / "engine_fixture.json").write_text(json.dumps(out))
