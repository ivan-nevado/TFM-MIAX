"""Read what the explanation of one firm-month needs from the stored outputs of a run.

Inputs (written by ``relval train``, headline seed): ``predictions/<run>/model=ML_<target>/seed=<s>``
and ``artifacts/<run>/shap/model=ML_<target>/seed=<s>``, one parquet file per year, plus the panel.
Nothing is trained here.
"""

from __future__ import annotations

from functools import lru_cache

import pandas as pd

from relval.config import Config, load_config
from relval.explain.firm import FirmExplanation, explain
from relval.features.registry import FEATURES
from relval.io import read_parquet
from relval.models.runner import load_sample

DEFAULT_RUN = "experiments/e6_gbm_tuned.yaml"  # M6a, the tuned GBM


def month_end(date) -> pd.Timestamp:
    return pd.Timestamp(str(date)[:7]) + pd.offsets.MonthEnd(0)


class ExplainStore:
    """Cached access to the sample, predictions and SHAP values of one run and seed."""

    def __init__(self, cfg: Config | str = DEFAULT_RUN, seed: int | None = None):
        self.cfg = load_config(cfg) if isinstance(cfg, str) else cfg
        self.seed = self.cfg.headline_seed if seed is None else int(seed)
        self._sample: pd.DataFrame | None = None
        self._read = lru_cache(maxsize=32)(self._read_year)

    @property
    def sample(self) -> pd.DataFrame:
        if self._sample is None:
            self._sample = load_sample(self.cfg)
        return self._sample

    def _read_year(self, kind: str, target: str, year: int) -> pd.DataFrame:
        model = f"ML_{target}"
        base = (
            self.cfg.predictions_dir(model, self.seed)
            if kind == "pred"
            else self.cfg.artifacts_dir("shap", model, self.seed)
        )
        path = base / f"year={year}.parquet"
        if not path.exists():
            raise FileNotFoundError(f"{kind} of {model} seed {self.seed} for {year} not found: {path}")
        return read_parquet(path)

    def predictions(self, target: str, date) -> pd.DataFrame:
        d = month_end(date)
        p = self._read("pred", target, d.year)
        return p[p["date"] == d]

    def shap(self, target: str, date) -> pd.DataFrame:
        d = month_end(date)
        s = self._read("shap", target, d.year)
        return s[s["date"] == d]

    def month(self, date) -> pd.DataFrame:
        d = month_end(date)
        return self.sample[self.sample["date"] == d]

    def firms(self, date, target: str = "lnm2b") -> pd.DataFrame:
        """Firms valued in a month, with name and valuation error."""
        p = self.predictions(target, date)[["id", "y", "yhat", "M", "Mhat", "eps"]]
        names = self.month(date)[["id", "name", "industry"]]
        return p.merge(names, on="id", how="left")

    def find(self, text: str, date=None) -> pd.DataFrame:
        """Firms whose id or name contains ``text`` (case ignored)."""
        s = self.sample if date is None else self.month(date)
        hit = s["id"].str.contains(text, case=False, regex=False) | s["name"].fillna("").str.contains(
            text, case=False, regex=False
        )
        return s.loc[hit, ["id", "name"]].drop_duplicates("id")

    def explain(self, firm_id: str, date, target: str) -> FirmExplanation:
        d = month_end(date)
        pred = self.predictions(target, d).set_index("id")
        shp = self.shap(target, d).set_index("id")
        month = self.month(d).set_index("id")
        missing = [
            n for n, t in (("prediction", pred), ("SHAP", shp), ("panel", month)) if firm_id not in t.index
        ]
        if missing:
            raise KeyError(f"{firm_id} {d:%Y-%m} {target}: no {', '.join(missing)}")
        prow = pred.loc[firm_id].copy()
        prow["id"], prow["date"] = firm_id, d
        return explain(shp.loc[firm_id], prow, month.loc[firm_id], target, month_inputs=month[FEATURES])
