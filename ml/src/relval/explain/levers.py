"""Economic levers: coherent changes to a firm's accounts, each kept inside a plausible range.

A lever is not "set input j to x": the 97 inputs are ratios of a few dozen accounting items, and one
real decision moves several of them at once (repaying debt with cash lowers debt, cash, assets,
liabilities and interest, and so raises income). Each lever edits the items of the current record
consistently; the inputs are then recomputed with the panel's own code
(:mod:`relval.explain.accounts`). Year-ago items are never touched: the change is read as "had the
firm done this in the last twelve months".

Every lever has one parameter ``s`` in [-1, 1]: ``s = 0`` is the firm as it is, ``s = +1`` / ``-1``
the edge of the plausible range in the "up" / "down" direction. The range comes from the firm's own
industry (FF49) in the same month, from its own balance sheet and from a hard cap:

| Lever | "up" means | Range of the new value | Also capped by |
|---|---|---|---|
| ``margin`` | higher EBIT margin through lower operating costs | industry P10-P90 of EBIT margin (never narrower than the current value) | +-10 pp |
| ``sales`` | more sales at the same operating margin | industry P10-P90 of sales growth | +-25% of sales |
| ``deleverage`` | repay debt with cash ("down": borrow and hold the cash) | repay at most the cash above the industry P25 of cash/assets, never more than the debt; borrow at most up to the industry P90 of total debt/assets | |
| ``working_capital`` | collect receivables and cut inventory faster, freeing cash | receivables/sales and inventory/sales between the industry P25 and P75 | +-50% of each item |

The plausible range is a modelling choice and is reported with every result, so the reader can judge
it. Nothing here makes a lever free: the debt lever needs cash the firm actually has.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

LEVERS = ["margin", "sales", "deleverage", "working_capital"]
LEVER_LABEL = {
    "margin": "Margen operativo (EBIT/ventas)",
    "sales": "Ventas (mismo margen)",
    "deleverage": "Deuda: amortizar con caja (+) / endeudarse (-)",
    "working_capital": "Capital circulante: cobro e inventario",
}
MIN_PEERS = 15  # below this the month's whole sample is the reference group
CAP_MARGIN_PP = 0.10
CAP_SALES = 0.25
CAP_WC = 0.50
DEFAULT_TAX = 0.25
DEFAULT_RATE = 0.05


def _f(x) -> float:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return np.nan
    return v


def _nz(x) -> float:
    v = _f(x)
    return 0.0 if np.isnan(v) else v


@dataclass
class LeverRange:
    lever: str
    current: float  # current value of the lever's quantity (natural units)
    low: float  # value at s = -1
    high: float  # value at s = +1
    unit: str
    note: str

    def value(self, s: float) -> float:
        return (
            self.current + (self.high - self.current) * s
            if s >= 0
            else self.current + (self.current - self.low) * s
        )

    @property
    def available(self) -> bool:
        return np.isfinite(self.current) and (self.high > self.current or self.low < self.current)


def peer_group(month: pd.DataFrame, industry) -> tuple[pd.DataFrame, str]:
    """Firms of the same FF49 industry in the month, or the whole month if too few."""
    if pd.notna(industry):
        g = month[month["industry"] == industry]
        if len(g) >= MIN_PEERS:
            return g, f"industria FF49 {int(industry)} ({len(g)} empresas)"
    return month, f"todo el mes ({len(month)} empresas)"


def _q(x: pd.Series, q: float) -> float:
    x = pd.to_numeric(x, errors="coerce").replace([np.inf, -np.inf], np.nan).dropna()
    return float(x.quantile(q)) if len(x) else np.nan


def tax_rate(r: pd.Series) -> float:
    pi, txt = _f(r["pi"]), _f(r["txt"])
    if pi > 0 and np.isfinite(txt) and 0.0 <= txt / pi <= 0.5:
        return txt / pi
    return DEFAULT_TAX


def interest_rate(r: pd.Series) -> float:
    debt = _nz(r["dltt"]) + _nz(r["dlc"])
    xint = _f(r["xint"])
    if debt > 0 and np.isfinite(xint) and 0.0 <= xint / debt <= 0.2:
        return xint / debt
    return DEFAULT_RATE


def lever_ranges(rec: pd.Series, peers: pd.DataFrame) -> dict[str, LeverRange]:
    """Plausible range of every lever for one record, from its peer group."""
    sale, ebit, at = _f(rec["sale"]), _f(rec["ebit"]), _f(rec["at"])
    out: dict[str, LeverRange] = {}

    # margin: EBIT / sales
    m0 = ebit / sale if sale > 0 and np.isfinite(ebit) else np.nan
    p10, p90 = _q(peers["opmad_wr"], 0.10), _q(peers["opmad_wr"], 0.90)
    lo = max(min(m0, p10), m0 - CAP_MARGIN_PP) if np.isfinite(p10) else m0 - CAP_MARGIN_PP
    hi = min(max(m0, p90), m0 + CAP_MARGIN_PP) if np.isfinite(p90) else m0 + CAP_MARGIN_PP
    out["margin"] = LeverRange(
        "margin",
        m0,
        lo,
        hi,
        "EBIT/ventas",
        f"P10-P90 del grupo: {p10:.1%} a {p90:.1%}; tope +-{CAP_MARGIN_PP:.0%}",
    )

    # sales: growth over the year-ago sales
    l_sale = _f(rec["l_sale"])
    g0 = sale / l_sale - 1.0 if l_sale > 0 and sale > 0 else np.nan
    p10, p90 = _q(peers["salesgrowth_an"], 0.10), _q(peers["salesgrowth_an"], 0.90)
    if np.isfinite(g0):
        cap_lo, cap_hi = (sale * (1 - CAP_SALES)) / l_sale - 1.0, (sale * (1 + CAP_SALES)) / l_sale - 1.0
        lo = max(min(g0, p10), cap_lo) if np.isfinite(p10) else cap_lo
        hi = min(max(g0, p90), cap_hi) if np.isfinite(p90) else cap_hi
    else:  # no year-ago sales: only the cap applies, expressed as growth over current sales
        g0, lo, hi = 0.0, -CAP_SALES, CAP_SALES
    out["sales"] = LeverRange(
        "sales",
        g0,
        lo,
        hi,
        "crecimiento de ventas",
        f"P10-P90 del grupo: {p10:.1%} a {p90:.1%}; tope +-{CAP_SALES:.0%} de las ventas",
    )

    # deleverage: USD millions of debt repaid with cash (negative = borrowed and held as cash)
    debt = _nz(rec["dltt"]) + _nz(rec["dlc"])
    che = _nz(rec["che"])
    cash_p25 = _q(
        pd.to_numeric(peers["acc_che"], errors="coerce") / pd.to_numeric(peers["acc_at"], errors="coerce"),
        0.25,
    )
    min_cash = (cash_p25 if np.isfinite(cash_p25) else 0.0) * at
    repay_max = max(0.0, min(debt, che - min_cash))
    lev_p90 = _q(peers["debt_at_wr"], 0.90)
    borrow_max = (
        max(0.0, lev_p90 * at - debt) / (1.0 - lev_p90) if np.isfinite(lev_p90) and lev_p90 < 1 else 0.0
    )
    out["deleverage"] = LeverRange(
        "deleverage", 0.0, -borrow_max, repay_max, "USD m de deuda amortizada",
        f"deuda {debt:,.0f}, caja {che:,.0f}, caja mínima (P25 del grupo) {min_cash:,.0f}; deuda/activo P90 {lev_p90:.1%}",
    )  # fmt: skip

    # working capital: fraction by which receivables and inventory fall (negative = they grow)
    rect, invt = _nz(rec["rect"]), _nz(rec["invt"])
    wc = rect + invt
    if sale > 0 and wc > 0:
        rs = pd.to_numeric(peers["acc_rect"], errors="coerce") / pd.to_numeric(
            peers["acc_sale"], errors="coerce"
        )
        is_ = pd.to_numeric(peers["acc_invt"], errors="coerce") / pd.to_numeric(
            peers["acc_sale"], errors="coerce"
        )
        tgt_lo = _nz(_q(rs, 0.25)) * sale + _nz(_q(is_, 0.25)) * sale  # leanest plausible
        tgt_hi = _nz(_q(rs, 0.75)) * sale + _nz(_q(is_, 0.75)) * sale  # heaviest plausible
        cut_max = min(CAP_WC, max(0.0, 1.0 - tgt_lo / wc))
        grow_max = min(CAP_WC, max(0.0, tgt_hi / wc - 1.0))
    else:
        cut_max = grow_max = 0.0
    out["working_capital"] = LeverRange(
        "working_capital", 0.0, -grow_max, cut_max, "fracción de (clientes + inventario) liberada",
        f"clientes {rect:,.0f}, inventario {invt:,.0f}; días P25-P75 del grupo; tope +-{CAP_WC:.0%}",
    )  # fmt: skip
    return out


def apply_lever(rec: pd.DataFrame, lever: str, value: np.ndarray, base: pd.Series) -> pd.DataFrame:
    """Edit the current items of every row of ``rec`` (copies of ``base``) to the lever's new value.

    ``value`` holds, per row, the lever's quantity in natural units (new EBIT margin, new sales
    growth, debt repaid, fraction of working capital freed)."""
    r = rec
    v = np.asarray(value, dtype=float)
    tau, rate = tax_rate(base), interest_rate(base)
    sale0 = _f(base["sale"])

    def add(col: str, delta: np.ndarray) -> None:
        if col in r.columns:
            r[col] = r[col] + delta  # NaN items stay NaN

    def profit(delta_pre_tax: np.ndarray) -> None:
        """A change in pre-tax profit flows to taxes, net income and operating cash flow."""
        add("pi", delta_pre_tax)
        add("txt", tau * delta_pre_tax)
        add("ib", (1 - tau) * delta_pre_tax)
        add("ibadj", (1 - tau) * delta_pre_tax)
        add("ocf", (1 - tau) * delta_pre_tax)

    if lever == "margin":
        sale = r["sale"].to_numpy(dtype=float)
        d_ebit = v * sale - r["ebit"].to_numpy(dtype=float)
        cogs, xsga = _nz(base["cogs"]), _nz(base["xsga"])
        share = cogs / (cogs + xsga) if cogs + xsga > 0 else 1.0
        add("cogs", -share * d_ebit)
        add("xsga", -(1 - share) * d_ebit)
        add("ebit", d_ebit)
        add("oibdp", d_ebit)
        profit(d_ebit)
    elif lever == "sales":
        l_sale = _f(base["l_sale"])
        target = (1 + v) * l_sale if l_sale > 0 and sale0 > 0 else sale0 * (1 + v)
        k = target / r["sale"].to_numpy(dtype=float) - 1.0  # relative change of sales
        d_ebit = k * (r["ebit"].to_numpy(dtype=float))
        for col in ("sale", "cogs", "xsga", "xrd"):
            if col in r.columns:
                r[col] = r[col] * (1 + k)
        add("ebit", d_ebit)
        add("oibdp", d_ebit)
        profit(d_ebit)
    elif lever == "deleverage":
        dltt, dlc = _nz(base["dltt"]), _nz(base["dlc"])
        w_lt = dltt / (dltt + dlc) if dltt + dlc > 0 else 1.0
        rep = v  # > 0 repaid, < 0 borrowed (borrowing goes to long-term debt)
        d_lt = np.where(rep > 0, -rep * w_lt, -rep)
        d_st = np.where(rep > 0, -rep * (1 - w_lt), 0.0)
        r["dltt"] = r["dltt"].fillna(0.0) + d_lt
        r["dlc"] = r["dlc"].fillna(0.0) + d_st
        add("che", -rep)
        add("act", -rep)
        add("at", -rep)
        add("lt", -rep)
        add("lct", d_st)
        d_int = rate * (d_lt + d_st)  # interest follows the debt
        add("xint", d_int)
        profit(-d_int)
    elif lever == "working_capital":
        freed = v * (_nz(base["rect"]) + _nz(base["invt"]))
        r["rect"] = r["rect"] * (1 - v)
        r["invt"] = r["invt"] * (1 - v)
        add("che", freed)
        add("ocf", freed)  # the cash released passes through operating cash flow this year
    else:
        raise KeyError(f"unknown lever {lever!r}")
    return r
