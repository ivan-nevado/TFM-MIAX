"""Explanation of one valuation: which inputs raise or lower the multiple of one firm in one month,
and by how much.

The models predict the log multiple ``y = ln(m)``. TreeSHAP splits that prediction exactly:

    yhat = base + phi_1 + ... + phi_97

where ``base`` is the average prediction over the training firms of the month (the model's expected
value) and ``phi_j`` the contribution of input ``j``. Three readings of the same numbers:

1. **Log points**: ``phi_j`` itself. Exact and additive.
2. **Factor**: ``exp(phi_j)``. The predicted multiple is ``exp(base) * prod_j exp(phi_j)``, so input
   ``j`` multiplies the multiple by ``exp(phi_j)`` (``exp(phi_j) - 1`` in percent). Exact, but the
   factors multiply instead of adding up.
3. **Units of multiple** (and of equity value): how many turns of the multiple each input adds or
   removes, adding up exactly to ``mhat - exp(base)``. Because the multiple is a product, the share
   of each input depends on the order in which the inputs are switched on. We use the Shapley value
   of the game ``v(S) = exp(base + sum_{k in S} phi_k)``, i.e. the average over every order:

       c_j = exp(base) * (exp(phi_j) - 1) * integral_0^1 prod_{k != j} (1 - t + t exp(phi_k)) dt

   (the integral is the Shapley weighting written as a Beta integral). The integrand is a polynomial
   of degree n - 1 in t, so Gauss-Legendre quadrature with ceil(n / 2) nodes is exact. Properties:
   the ``c_j`` sum to ``mhat - exp(base)`` exactly, each ``c_j`` has the sign of ``phi_j``, an input
   with ``phi_j = 0`` gets 0, and two inputs with the same ``phi`` get the same amount.

Multiplying the units of multiple by the scale of the multiple (book equity for M/B, assets for
V/A, sales for V/S) gives USD millions of value. For V/A and V/S the debt ``D`` is subtracted once,
from the base: ``Mhat = (exp(base) * scale - D) + sum_j c_j * scale``.

Groups (category or economic concept) add up the contributions of their inputs in every reading:
log points and units add exactly, and the group factor is the product of its inputs' factors.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import pandas as pd

from relval.features.registry import CATEGORY_OF, DESCRIPTIONS, DUPLICATE_PAIRS, FEATURES
from relval.targets.multiples import SCALE_OF

MULTIPLE_OF = {"lnm2b": "m2b", "lnv2a": "v2a", "lnv2s": "v2s"}
MULTIPLE_LABEL = {"lnm2b": "P/VC (M/B)", "lnv2a": "EV/Activos (V/A)", "lnv2s": "EV/Ventas (V/S)"}

# Spanish names of the categories, for tables shown to readers of the thesis.
CATEGORY_ES = {
    "Profitability": "Rentabilidad", "Growth": "Crecimiento", "Financial soundness": "Solidez financiera",
    "Efficiency": "Eficiencia", "Liquidity": "Liquidez", "Solvency": "Solvencia",
    "Capitalization": "Capitalización", "Size": "Tamaño", "Industry": "Industria", "Payout": "Dividendos",
    "CAPMbeta": "Beta CAPM",
}  # fmt: skip

# Exact duplicates (same formula twice) shown as one concept: the split of SHAP inside a pair is
# arbitrary, so only their sum means something.
CONCEPT_OF: dict[str, str] = {f: f for f in FEATURES}
for _a, _b in DUPLICATE_PAIRS:
    CONCEPT_OF[_a] = CONCEPT_OF[_b] = f"{_a} = {_b}"


def exp_shapley(phi: np.ndarray, base: float) -> np.ndarray:
    """Shapley value of every input in the game ``v(S) = exp(base + sum_{k in S} phi_k)``.

    Returns an array like ``phi`` with ``sum = exp(base + sum(phi)) - exp(base)``. Inputs with
    ``phi = 0`` (or NaN, treated as 0) are null players: they get 0 and are left out of the
    computation, which does not change the others' values.
    """
    phi = np.nan_to_num(np.asarray(phi, dtype=float), nan=0.0)
    out = np.zeros_like(phi)
    active = np.flatnonzero(phi != 0.0)
    n = len(active)
    if n == 0:
        return out
    a = np.exp(phi[active])
    # Gauss-Legendre on [0, 1]; exact for polynomials of degree <= 2 * nodes - 1 >= n - 1.
    nodes = max(1, math.ceil(n / 2) + 1)
    x, w = np.polynomial.legendre.leggauss(nodes)
    t, w = 0.5 * (x + 1.0), 0.5 * w
    # log of each factor (1 - t + t a_k) > 0 for a_k > 0 and t in [0, 1]
    logf = np.log1p(np.outer(t, a - 1.0))  # (nodes, n)
    total = logf.sum(axis=1, keepdims=True)
    integral = (w[:, None] * np.exp(total - logf)).sum(axis=0)  # product over k != j
    out[active] = math.exp(base) * (a - 1.0) * integral
    return out


@dataclass
class FirmExplanation:
    """Explanation of one firm-month and target. ``table`` has one row per input."""

    id: str
    date: pd.Timestamp
    target: str
    base_log: float
    yhat: float
    y: float
    scale: float
    debt: float
    M: float
    Mhat: float
    eps: float
    table: pd.DataFrame

    # ---- summary numbers ---------------------------------------------------------------
    @property
    def base_multiple(self) -> float:
        return math.exp(self.base_log)

    @property
    def predicted_multiple(self) -> float:
        return math.exp(self.yhat)

    @property
    def actual_multiple(self) -> float:
        return math.exp(self.y)

    @property
    def base_value(self) -> float:
        """Equity value of the base multiple (USD millions)."""
        d = 0.0 if self.target == "lnm2b" else self.debt
        return self.base_multiple * self.scale - d

    def summary(self) -> pd.Series:
        return pd.Series(
            {
                "id": self.id,
                "date": f"{self.date:%Y-%m}",
                "multiple": MULTIPLE_LABEL[self.target],
                "base_multiple": self.base_multiple,
                "predicted_multiple": self.predicted_multiple,
                "actual_multiple": self.actual_multiple,
                "gap_multiple": self.actual_multiple - self.predicted_multiple,
                "scale_usd_m": self.scale,
                "debt_usd_m": self.debt,
                "base_value_usd_m": self.base_value,
                "predicted_value_usd_m": self.Mhat,
                "market_value_usd_m": self.M,
                "eps": self.eps,
            }
        )

    # ---- views -------------------------------------------------------------------------
    def top(self, n: int = 10, by: str = "contrib_multiple") -> pd.DataFrame:
        """The ``n`` inputs with the largest absolute contribution, in order."""
        t = self.table
        return t.reindex(t[by].abs().sort_values(ascending=False).index).head(n)

    def by_group(self, group: str = "category") -> pd.DataFrame:
        """Contributions added up by ``category`` or ``concept`` (duplicates merged)."""
        g = self.table.groupby(group, sort=False).agg(
            phi_log=("phi_log", "sum"),
            contrib_multiple=("contrib_multiple", "sum"),
            contrib_value_usd_m=("contrib_value_usd_m", "sum"),
            n_inputs=("phi_log", "size"),
        )
        g["factor"] = np.exp(g["phi_log"])
        g["pct_effect"] = g["factor"] - 1.0
        if group == "category":
            g.insert(0, "categoria", [CATEGORY_ES.get(c, c) for c in g.index])
        return g.reindex(g["contrib_multiple"].abs().sort_values(ascending=False).index)

    def waterfall(self, n: int = 8, group: str | None = None) -> pd.DataFrame:
        """Base multiple, the ``n`` largest contributions (units of multiple), the rest, prediction."""
        src = self.by_group(group) if group else self.top(len(self.table))
        label = src.index if group else src["variable"]
        rows = [{"label": "Base (media del mes)", "value": self.base_multiple, "kind": "base"}]
        head = src.head(n)
        rows += [
            {"label": lab, "value": v, "kind": "contribution"}
            for lab, v in zip(label[:n], head["contrib_multiple"], strict=True)
        ]
        rest = float(src["contrib_multiple"].iloc[n:].sum())
        if len(src) > n:
            rows.append({"label": f"resto ({len(src) - n})", "value": rest, "kind": "contribution"})
        rows.append({"label": "Predicción", "value": self.predicted_multiple, "kind": "total"})
        rows.append({"label": "Múltiplo real", "value": self.actual_multiple, "kind": "actual"})
        return pd.DataFrame(rows)

    def check(self, tol: float = 1e-5) -> dict[str, float]:
        """Identities the explanation must satisfy (absolute errors)."""
        t = self.table
        errs = {
            "log_sum": abs(self.base_log + t["phi_log"].sum() - self.yhat),
            "multiple_sum": abs(self.base_multiple + t["contrib_multiple"].sum() - self.predicted_multiple)
            / self.predicted_multiple,
            "value_sum": abs(self.base_value + t["contrib_value_usd_m"].sum() - self.Mhat)
            / max(abs(self.Mhat), 1.0),
            "sign": float(((np.sign(t["phi_log"]) * np.sign(t["contrib_multiple"])) < 0).sum()),
        }
        bad = {k: v for k, v in errs.items() if v > tol}
        if bad:
            raise AssertionError(f"explanation of {self.id} {self.date:%Y-%m} {self.target} fails: {bad}")
        return errs


def explain(
    shap_row: pd.Series,
    pred_row: pd.Series,
    panel_row: pd.Series,
    target: str,
    month_inputs: pd.DataFrame | None = None,
    features: list[str] = FEATURES,
) -> FirmExplanation:
    """Explanation of one firm-month.

    ``shap_row``: raw TreeSHAP values of the firm (columns ``features`` and ``base_value``).
    ``pred_row``: the stored prediction (``y``, ``yhat``, ``M``, ``Mhat``, ``eps``).
    ``panel_row``: the firm's panel row (inputs, ``B``, ``A``, ``S``, ``D``).
    ``month_inputs``: the inputs of every sample firm of the month, to place the firm's value of each
    input as a percentile of the month (optional).
    """
    phi = shap_row[features].astype(float).to_numpy()
    base = float(shap_row["base_value"])
    contrib = exp_shapley(phi, base)
    scale = float(panel_row[SCALE_OF[MULTIPLE_OF[target]]])
    values = pd.to_numeric(panel_row[features].drop("industry", errors="ignore"), errors="coerce")
    table = pd.DataFrame(
        {
            "variable": features,
            "description": [DESCRIPTIONS[f] for f in features],
            "category": [CATEGORY_OF[f] for f in features],
            "concept": [CONCEPT_OF[f] for f in features],
            "value": [panel_row.get(f) if f == "industry" else values.get(f, np.nan) for f in features],
            "phi_log": phi,
            "factor": np.exp(phi),
            "pct_effect": np.expm1(phi),
            "contrib_multiple": contrib,
            "contrib_value_usd_m": contrib * scale,
        }
    )
    if month_inputs is not None and len(month_inputs):
        pct = []
        for f in features:
            col = month_inputs[f] if f in month_inputs else None
            v = panel_row.get(f)
            if f == "industry" or col is None or pd.isna(v):
                pct.append(np.nan)
                continue
            c = pd.to_numeric(col, errors="coerce").dropna().to_numpy()
            pct.append(float((c < v).mean() + 0.5 * (c == v).mean()) if len(c) else np.nan)
        table["month_percentile"] = pct
    return FirmExplanation(
        id=str(pred_row["id"]),
        date=pd.Timestamp(pred_row["date"]),
        target=target,
        base_log=base,
        yhat=float(pred_row["yhat"]),
        y=float(pred_row["y"]),
        scale=scale,
        debt=float(np.nan_to_num(panel_row.get("D", 0.0))),
        M=float(pred_row["M"]),
        Mhat=float(pred_row["Mhat"]),
        eps=float(pred_row["eps"]),
        table=table,
    )
