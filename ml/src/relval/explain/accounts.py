"""The accounting record behind one firm-month, so the 95 accounting inputs can be recomputed after
changing some items.

The panel keeps the current items of each firm-month (``acc_*``) but not the year-ago items that
growth and average-based ratios need. This module rebuilds the full record (current items, the
derived quantities and the ``l_`` items) from the standardised fundamentals with the same code as the
panel (:func:`relval.panel.records.build_records`), and recomputes the inputs with
:func:`relval.features.accounting.compute_accounting_features`. ``verify`` checks that the rebuilt
inputs equal the panel's.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from relval.config import Config
from relval.data.schemas import ALL_ITEMS
from relval.features.accounting import compute_accounting_features
from relval.features.registry import ACCOUNTING_FEATURES
from relval.io import read_parquet
from relval.panel.records import build_records


class AccountStore:
    """Fundamentals of the run's source, read once."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.pcfg = cfg["panel"]
        self.defs = self.pcfg["definitions"]
        self.fund = {
            "quarterly": read_parquet(cfg.interim("fund_q.parquet")),
            "annual": read_parquet(cfg.interim("fund_a.parquet")),
        }
        static = read_parquet(cfg.interim("static.parquet"))
        self.is_financial = static.set_index("id")["is_financial"].fillna(False).astype(bool)

    def record(self, firm_id: str, datadate, fuente: str) -> pd.DataFrame:
        """One-row record (current and ``l_`` items) used by the panel row with this ``datadate``."""
        fund = self.fund[fuente]
        f = fund[fund["id"] == firm_id]
        if f.empty:
            raise KeyError(f"no {fuente} fundamentals for {firm_id}")
        rec = build_records(
            f, "Q" if fuente == "quarterly" else "A", self.defs, self.pcfg["lag_tolerance_months"]
        )
        rec = rec[rec["datadate"] == pd.Timestamp(datadate)]
        if len(rec) != 1:
            raise KeyError(f"{firm_id}: {len(rec)} {fuente} records dated {pd.Timestamp(datadate):%Y-%m-%d}")
        return rec.reset_index(drop=True)

    def features(self, rec: pd.DataFrame) -> pd.DataFrame:
        """The 95 accounting inputs of every row of ``rec`` (rows may be edited copies of a record)."""
        fin = pd.Series(rec["id"].map(self.is_financial).fillna(False).to_numpy(dtype=bool), index=rec.index)
        return compute_accounting_features(rec.copy(), fin, self.defs)

    def for_panel_row(self, row: pd.Series) -> pd.DataFrame:
        return self.record(row["id"], row["datadate"], row["fuente"])

    def verify(self, rows: pd.DataFrame, rtol: float = 1e-9) -> pd.DataFrame:
        """For each panel row: largest relative difference between the rebuilt inputs and the panel's,
        and whether the missing pattern is the same."""
        out = []
        for _, row in rows.iterrows():
            rec = self.for_panel_row(row)
            items_equal = np.allclose(
                rec[ALL_ITEMS].to_numpy(dtype=float)[0],
                row[[f"acc_{c}" for c in ALL_ITEMS]].to_numpy(dtype=float),
                rtol=rtol,
                equal_nan=True,
            )
            new = self.features(rec)[ACCOUNTING_FEATURES].to_numpy(dtype=float)[0]
            old = row[ACCOUNTING_FEATURES].to_numpy(dtype=float)
            same_nan = bool((np.isnan(new) == np.isnan(old)).all())
            both = ~np.isnan(new) & ~np.isnan(old)
            rel = np.abs(new[both] - old[both]) / np.maximum(np.abs(old[both]), 1e-12)
            out.append(
                {"id": row["id"], "date": row["date"], "items_equal": items_equal, "same_missing": same_nan,
                 "max_rel_diff": float(rel.max()) if len(rel) else 0.0}
            )  # fmt: skip
        return pd.DataFrame(out)
