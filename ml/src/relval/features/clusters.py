"""Extension E3: data-driven "industries" from clustering accounting ratios (not in the paper).

Why. The SIC code (hence the FF49 industry) is today's code and exists for 73% of firm-months
(paper: 99%). IND, BL and RRV need an industry, so they value fewer firms (RRV about 38%), and the
paper's text-based HP industries (TNIC) cannot be linked to our data. A clustering of firms on
their accounting ratios groups firms with similar business models and exists for every firm.

How (one clustering per month and test block, so the test block never influences it):

1. Inputs: the ratio categories that describe a business model (profitability, efficiency,
   liquidity, solvency, capitalization, financial soundness). Growth (noisy changes), size
   (scale, not business model), industry, beta and anything built from market prices are left
   out, and so is the target.
2. Each input is turned into its percentile rank among the fitting rows (robust to the extreme
   ratios of the data); a missing value gets the middle rank 0.5. Test rows are ranked against
   the fitting rows' distribution.
3. PCA to ``n_components`` (fitted on the fitting rows) and k-means with ``k`` clusters (fitted
   on the fitting rows). Test rows get the nearest centroid.

Fitting rows are every row that is not in the test block (training + validation): only inputs,
never targets, so validation rows add no target information.

Modes (``clusters.mode``):

    replace  the cluster replaces ``industry`` (does a data-driven industry do as well as SIC?)
    fill     ``industry`` where it exists, ``100 + cluster`` where it is missing
    add      GBM only: ``industry`` kept and ``cluster`` added as one more categorical input

Settings fixed before any run: k = 20 (about 45 fitting firms per cluster in a mean month, so
RRV's 30-firm minimum can be met), 10 principal components, 10 k-means initialisations.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA

from relval.features.registry import CATEGORIES

CLUSTER_CATEGORIES = [
    "Profitability", "Efficiency", "Liquidity", "Solvency", "Capitalization", "Financial soundness",
]  # fmt: skip
CLUSTER_FEATURES = [v for c in CLUSTER_CATEGORIES for v in CATEGORIES[c]]
MODES = ("replace", "fill", "add")
DEFAULTS = {"enabled": False, "mode": "replace", "k": 20, "n_components": 10, "n_init": 10}
FILL_OFFSET = 100  # cluster codes used for missing industries never collide with FF49 codes (1-49)


def clusters_cfg(cfg: dict) -> dict:
    out = dict(DEFAULTS)
    out.update(cfg.get("clusters") or {})
    if out["mode"] not in MODES:
        raise ValueError(f"clusters.mode must be one of {MODES}")
    out["k"], out["n_components"], out["n_init"] = int(out["k"]), int(out["n_components"]), int(out["n_init"])
    return out


def uses_clusters(cfg: dict) -> bool:
    return bool(clusters_cfg(cfg)["enabled"])


def rank_against(values: np.ndarray, fit: np.ndarray) -> np.ndarray:
    """Percentile rank of every row against the fitting rows, column by column (missing -> 0.5)."""
    out = np.full(values.shape, 0.5)
    for j in range(values.shape[1]):
        col = values[:, j]
        ref = np.sort(col[fit & np.isfinite(col)])
        ok = np.isfinite(col)
        if len(ref) == 0:
            continue
        lo = np.searchsorted(ref, col[ok], side="left")
        hi = np.searchsorted(ref, col[ok], side="right")
        out[ok, j] = (lo + hi) / (2.0 * len(ref))
    return out


def assign_clusters(df: pd.DataFrame, fit: np.ndarray, cfg: dict, seed: int) -> np.ndarray:
    """Cluster of every row of one month, fitted on the ``fit`` rows only (inputs, never targets)."""
    c = clusters_cfg(cfg)
    Z = rank_against(df[CLUSTER_FEATURES].to_numpy(dtype=float), fit)
    n_fit = int(fit.sum())
    k = min(c["k"], max(1, n_fit // 5))  # tiny months: keep at least ~5 fitting firms per cluster
    ncomp = min(c["n_components"], Z.shape[1], max(1, n_fit - 1))
    pca = PCA(n_components=ncomp, random_state=int(seed)).fit(Z[fit])
    P = pca.transform(Z)
    km = KMeans(n_clusters=k, n_init=c["n_init"], random_state=int(seed)).fit(P[fit])
    return km.predict(P).astype(np.int16)


def with_clusters(df: pd.DataFrame, fit: np.ndarray, cfg: dict, seed: int) -> pd.DataFrame:
    """Copy of the month with the cluster applied as ``clusters.mode`` says."""
    c = clusters_cfg(cfg)
    cl = assign_clusters(df, fit, cfg, seed).astype(float)
    out = df.copy()
    if c["mode"] == "replace":
        out["industry"] = cl
    elif c["mode"] == "fill":
        out["industry"] = out["industry"].where(out["industry"].notna(), FILL_OFFSET + cl)
    else:
        out["cluster"] = cl
    return out
