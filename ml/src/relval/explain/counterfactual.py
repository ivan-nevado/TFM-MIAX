"""What would the firm have to change for the model to value it at its market price?

The question behind the gap between the model's multiple and the real one. The model is fixed (the
very model that valued the firm: the month's model whose test block holds the firm); only the firm's
accounts change, through the economic levers of :mod:`relval.explain.levers`, each inside its
plausible range. Every candidate is valued by re-predicting with the model, never by adding SHAP
values: the trees interact, and one decision moves several inputs at once.

The target is the market value: the model's equity value ``Mhat`` equal to the market value ``M``
(``eps = 0``). For M/B and for levers that leave book equity unchanged this is the same as the
predicted multiple equal to the real one.

* If the model values the firm **below** the market (``eps < 0``), the answer reads "the market
  prices the firm as if it had ...": which improvement in its accounts would justify the price.
* If the model values it **above** the market (``eps > 0``), the levers run the other way: what
  deterioration the market seems to be pricing in.

Search, for each firm: (1) each lever alone, on a grid of its range, then refined by bisection;
(2) every pair of levers on a grid; (3) all levers together on a coarse grid. Effort of a combination
= Euclidean norm of the levers' ``s`` (share of each plausible range used). Reported: the smallest
effort that closes the gap, or, if no combination inside the ranges does, how much of the gap the
best one closes.
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from relval.explain.accounts import AccountStore
from relval.explain.levers import LEVER_LABEL, LEVERS, LeverRange, apply_lever, lever_ranges, peer_group
from relval.explain.store import ExplainStore, month_end
from relval.features.registry import ACCOUNTING_FEATURES, FEATURES
from relval.models.runner import fit_gbm_block
from relval.models.specs import SPECS
from relval.splits.blocks import add_blocks
from relval.targets.multiples import target_values, to_equity_value

GRID_SINGLE = 41
GRID_PAIR = 21
GRID_ALL = 7
ORDER = ["sales", "margin", "deleverage", "working_capital"]  # order the edits are applied in


@dataclass
class FirmModel:
    """The model that valued one firm-month (rebuilt deterministically) and the firm's data."""

    target: str
    model: object
    columns: list[str]
    panel_row: pd.Series
    record: pd.DataFrame  # one row
    stored_yhat: float
    refit_yhat: float


def firm_model(store: ExplainStore, accounts: AccountStore, firm_id: str, date, target: str) -> FirmModel:
    d = month_end(date)
    spec = SPECS[f"ML_{target}"]
    month = add_blocks(store.month(d), store.seed, int(store.cfg["splits"]["n_blocks"]))
    pos = np.flatnonzero(month["id"].to_numpy() == firm_id)
    if len(pos) != 1:
        raise KeyError(f"{firm_id} not in the {d:%Y-%m} sample")
    k = int(month["block"].iloc[pos[0]])
    blk = fit_gbm_block(spec, month, target_values(month, target), k, store.cfg.data, store.seed, {})
    if blk is None:
        raise RuntimeError(f"no model for block {k} of {d:%Y-%m} {target}")
    row = month.iloc[pos[0]]
    refit = float(blk.model.predict(blk.X[pos])[0])
    stored = store.predictions(target, d).set_index("id").loc[firm_id, "yhat"]
    return FirmModel(target, blk.model, blk.columns, row, accounts.for_panel_row(row), float(stored), refit)


@dataclass
class Valuation:
    """Model valuation of edited copies of the firm's record (one row per candidate)."""

    yhat: np.ndarray
    Mhat: np.ndarray
    inputs: pd.DataFrame


def value_records(fm: FirmModel, accounts: AccountStore, recs: pd.DataFrame) -> Valuation:
    feats = accounts.features(recs)
    X = pd.DataFrame(index=recs.index, columns=fm.columns, dtype=float)
    for c in fm.columns:
        X[c] = (
            feats[c].to_numpy(dtype=float)
            if c in ACCOUNTING_FEATURES
            else float(fm.panel_row[c])
            if pd.notna(fm.panel_row[c])
            else np.nan
        )
    Xn = X.to_numpy(dtype=float)
    Xn[~np.isfinite(Xn)] = np.nan
    yhat = fm.model.predict(Xn)
    D = feats["debt_book_value"].to_numpy(dtype=float)
    Mhat = to_equity_value(yhat, fm.target, feats["book"], feats["assets"], feats["sale_ac"], D)
    return Valuation(yhat, np.asarray(Mhat, dtype=float), X)


def edited(fm: FirmModel, ranges: dict[str, LeverRange], S: np.ndarray, levers: list[str]) -> pd.DataFrame:
    """Copies of the record with the levers set to ``S`` (n candidates x len(levers))."""
    base = fm.record.iloc[0]
    recs = pd.concat([fm.record] * len(S), ignore_index=True)
    for lever in [lv for lv in ORDER if lv in levers]:
        j = levers.index(lever)
        values = np.array([ranges[lever].value(s) for s in S[:, j]])
        recs = apply_lever(recs, lever, values, base)
    return recs


@dataclass
class Counterfactual:
    firm_id: str
    date: pd.Timestamp
    target: str
    M: float
    Mhat: float
    peers: str
    ranges: dict[str, LeverRange]
    single: pd.DataFrame  # one row per lever
    curves: pd.DataFrame  # eps along each lever's range (ICE curve in value terms)
    best: pd.DataFrame  # best combination per number of levers
    check: dict = field(default_factory=dict)
    direction: float = 1.0  # +1: the accounts must improve; -1: the market prices a deterioration

    @property
    def eps(self) -> float:
        return self.Mhat / self.M - 1.0


def _crossing(s: np.ndarray, gap: np.ndarray) -> tuple[float, float] | None:
    """Grid bracket (s_a, s_b) of the sign change of ``gap`` (Mhat - M) closest to s = 0, walking
    out from s = 0 in both directions; None if the gap keeps its sign over the whole range."""
    i0 = int(np.argmin(np.abs(s)))
    sign0 = np.sign(gap[i0])
    if sign0 == 0:
        return (s[i0], s[i0])
    best = None
    for idx in (range(i0 + 1, len(s)), range(i0 - 1, -1, -1)):
        prev = i0
        for i in idx:
            if np.sign(gap[i]) != sign0:
                if best is None or abs(s[prev]) < abs(best[0]):
                    best = (s[prev], s[i])
                break
            prev = i
    return best


def search(store: ExplainStore, accounts: AccountStore, firm_id: str, date, target: str) -> Counterfactual:
    d = month_end(date)
    fm = firm_model(store, accounts, firm_id, d, target)
    pred = store.predictions(target, d).set_index("id").loc[firm_id]
    M, Mhat0 = float(pred["M"]), float(pred["Mhat"])
    peers, peer_note = peer_group(store.month(d), fm.panel_row["industry"])
    ranges = lever_ranges(fm.record.iloc[0], peers)
    # direction: improve the accounts if the market pays more than the model (eps < 0), let them
    # deteriorate if it pays less. Levers are only moved that way.
    direction = 1.0 if Mhat0 < M else -1.0
    edge = {lv: (ranges[lv].high if direction > 0 else ranges[lv].low) for lv in LEVERS}
    active = [lv for lv in LEVERS if np.isfinite(ranges[lv].current) and edge[lv] != ranges[lv].current]

    # the unedited record must reproduce the stored valuation
    v0 = value_records(fm, accounts, fm.record.copy())
    check = {"refit_vs_stored_yhat": abs(fm.refit_yhat - fm.stored_yhat),
             "rebuilt_record_vs_stored_yhat": abs(float(v0.yhat[0]) - fm.stored_yhat)}  # fmt: skip

    def mhat_at(lv: str, s: float) -> float:
        return float(value_records(fm, accounts, edited(fm, ranges, np.array([[s]]), [lv])).Mhat[0])

    # (1) each lever alone. The curve covers the whole range (both directions) for the reader; the
    # search uses only the allowed half.
    grid = np.linspace(-1, 1, GRID_SINGLE)
    curves, single = [], []
    for lv in LEVERS:
        r = ranges[lv]
        row = {"lever": lv, "label": LEVER_LABEL[lv], "unit": r.unit, "current": r.current,
               "range_low": r.low, "range_high": r.high, "range_note": r.note, "usable": lv in active}  # fmt: skip
        if lv not in active:
            single.append({**row, "closes_gap": False, "share_of_gap_closed": 0.0})
            continue
        val = value_records(fm, accounts, edited(fm, ranges, grid[:, None], [lv]))
        curves.append(pd.DataFrame({"lever": lv, "s": grid, "value": [r.value(x) for x in grid],
                                    "yhat": val.yhat, "Mhat": val.Mhat, "eps": val.Mhat / M - 1.0}))  # fmt: skip
        half = grid * direction >= -1e-12
        gs, gap = grid[half], val.Mhat[half] - M
        bracket = _crossing(gs, gap)
        s_star = None
        if bracket is not None:  # refine by bisection on the exact model
            a, b = bracket
            g_a = mhat_at(lv, a) - M
            for _ in range(30):
                mid = 0.5 * (a + b)
                g_mid = mhat_at(lv, mid) - M
                if np.sign(g_mid) == np.sign(g_a):
                    a, g_a = mid, g_mid
                else:
                    b = mid
            s_star = 0.5 * (a + b)
        best_i = int(np.argmin(np.abs(gap)))
        shared = 1.0 - abs(gap[best_i]) / abs(Mhat0 - M) if Mhat0 != M else 1.0
        single.append(
            {
                **row, "closes_gap": s_star is not None, "s_needed": s_star,
                "value_needed": r.value(s_star) if s_star is not None else np.nan,
                "best_s": gs[best_i], "best_value": r.value(gs[best_i]), "best_eps": val.Mhat[half][best_i] / M - 1.0,
                "share_of_gap_closed": 1.0 if s_star is not None else max(shared, 0.0),
            }
        )  # fmt: skip
    single_df = pd.DataFrame(single)

    # (2) pairs and (3) all levers together: smallest effort that closes the gap
    best_rows = []
    sizes = [(2, GRID_PAIR)] + ([(len(active), GRID_ALL)] if len(active) > 2 else [])
    for size, n_grid in sizes:
        if size > len(active):
            continue
        g = np.linspace(0.0, direction, n_grid)
        best = None
        for combo in itertools.combinations(active, size):
            S = np.array(list(itertools.product(g, repeat=size)))
            val = value_records(fm, accounts, edited(fm, ranges, S, list(combo)))
            gap = val.Mhat - M
            effort = np.sqrt((S**2).sum(axis=1))
            closes = np.sign(gap) != np.sign(Mhat0 - M)
            if closes.any():
                i = int(np.flatnonzero(closes)[np.argmin(effort[closes])])
                key = (0, effort[i])
            else:
                i = int(np.argmin(np.abs(gap)))
                key = (1, abs(gap[i]))
            if best is None or key < best[0]:
                best = (key, combo, S[i], val.Mhat[i])
        key, combo, s_vec, mh = best
        row = {"n_levers": size, "levers": " + ".join(combo), "closes_gap": key[0] == 0,
               "effort": float(np.sqrt((s_vec**2).sum())), "eps_after": mh / M - 1.0,
               "share_of_gap_closed": 1.0 if key[0] == 0 else max(0.0, 1.0 - abs(mh - M) / abs(Mhat0 - M))}  # fmt: skip
        for lv, x in zip(combo, s_vec, strict=True):
            row[f"s_{lv}"] = x
            row[f"value_{lv}"] = ranges[lv].value(x)
        best_rows.append(row)
    return Counterfactual(
        firm_id, d, target, M, Mhat0, peer_note, ranges, single_df,
        pd.concat(curves, ignore_index=True) if curves else pd.DataFrame(), pd.DataFrame(best_rows), check,
        direction,
    )  # fmt: skip


def changed_inputs(
    fm: FirmModel, accounts: AccountStore, levers: dict[str, float], ranges: dict[str, LeverRange]
) -> pd.DataFrame:
    """Inputs that move when the levers are set to ``levers`` (lever -> s), with before and after."""
    names = list(levers)
    S = np.array([[levers[n] for n in names]])
    before = value_records(fm, accounts, fm.record.copy()).inputs.iloc[0]
    after = value_records(fm, accounts, edited(fm, ranges, S, names)).inputs.iloc[0]
    diff = ~np.isclose(before.to_numpy(float), after.to_numpy(float), equal_nan=True, rtol=1e-9)
    out = pd.DataFrame(
        {"variable": before.index[diff], "before": before[diff].to_numpy(), "after": after[diff].to_numpy()}
    )
    return out[out["variable"].isin(FEATURES)].reset_index(drop=True)
