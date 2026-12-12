"""Seed averaging and multiple-testing corrections.

Main portfolios are tested on the average of the five seed series (the seed is noise of the random
block split, not a separate strategy); the per-seed range is reported next to it. Holm (1979)
controls the family-wise error rate within each family of main tests; exploratory portfolios get
unadjusted p-values and Benjamini-Hochberg q-values over the whole exploratory catalog.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from statsmodels.stats.multitest import multipletests


def seed_mean(
    series: dict[int, pd.DataFrame], cols=("ret", "gross", "turnover", "n_long", "n_short")
) -> pd.DataFrame:
    """Month-by-month average over seeds. A month counts only if every seed has it."""
    frames = list(series.values())
    common = frames[0].index
    for f in frames[1:]:
        common = common.intersection(f.index)
    out = {}
    for c in cols:
        if all(c in f for f in frames):
            out[c] = pd.concat([f.loc[common, c] for f in frames], axis=1).mean(axis=1)
    return pd.DataFrame(out)


def adjust(p: pd.Series, method: str) -> pd.Series:
    """Holm ("holm") or Benjamini-Hochberg ("bh") adjustment; NaN p-values stay NaN and do not count."""
    out = pd.Series(np.nan, index=p.index)
    ok = p.notna()
    if ok.any():
        out[ok] = multipletests(p[ok].to_numpy(), method={"holm": "holm", "bh": "fdr_bh"}[method])[1]
    return out
