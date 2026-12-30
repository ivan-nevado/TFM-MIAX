"""Pilots A (composition vs repricing) and B (convergence of the residual) on the current data.

Pre-registered in ``docs/experiments/pilotos_A_B_hipotesis.md``. These are pilots on the survivors'
sample (delisted firms are only ~3% of rows) with one seed; they exist to debug the method.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from relval.explain.crosseval import MonthModels, features_for, fit_month
from relval.explain.store import ExplainStore, month_end
from relval.targets.multiples import target_values

ANCHORS = ("1990-06", "2000-06", "2010-06", "2019-06")
HORIZONS = (1, 3, 6, 12)
TARGETS = ("lnm2b", "lnv2a", "lnv2s")


def junes() -> list[pd.Timestamp]:
    return [month_end(f"{y}-06") for y in range(1990, 2020)]


def decompose(g_tt, g_t0t, g_tt0, g_t0t0) -> dict[str, float]:
    """Symmetric split of ``G(t,t) - G(t0,t0)`` into composition (firms) and repricing (model).

    ``G(a, b)`` = mean log multiple of the firms of month ``b`` valued by the model of month ``a``.
    """
    total = g_tt - g_t0t0
    comp = 0.5 * ((g_tt - g_tt0) + (g_t0t - g_t0t0))
    rep = 0.5 * ((g_tt0 - g_t0t0) + (g_tt - g_t0t))
    return {"total": total, "composition": comp, "repricing": rep}


def _nanmean(a: np.ndarray) -> float:
    return float(np.nanmean(a)) if np.isfinite(a).any() else float("nan")


def pilot_a(store: ExplainStore, target: str, log=print) -> pd.DataFrame:
    """One row per (June t, anchor t0) with the four G terms and the decomposition."""
    anchors = {a: fit_month(store, a, target) for a in ANCHORS}
    rows = []
    for d in junes():
        key = d.strftime("%Y-%m")
        mm = anchors[key] if key in anchors else fit_month(store, d, target)
        g_tt = _nanmean(mm.own())
        g_tt_mean = _nanmean(mm.mean_on(mm.X))  # diagnostic: average of the five models, own firms
        y_mean = _nanmean(target_values(mm.month, target).to_numpy(float))
        for _a, am in anchors.items():
            g_t0t0 = _nanmean(am.own())
            if am.date == mm.date:
                g_tt0, g_t0t = g_tt, g_t0t0
            else:
                g_tt0 = _nanmean(mm.mean_on(am.X))
                g_t0t = _nanmean(am.mean_on(mm.X))
            rows.append(
                {
                    "target": target,
                    "date": mm.date,
                    "anchor": am.date,
                    "g_tt": g_tt,
                    "g_tt_meanblocks": g_tt_mean,
                    "y_mean": y_mean,
                    "g_t0t0": g_t0t0,
                    "g_tt0": g_tt0,
                    "g_t0t": g_t0t,
                    **decompose(g_tt, g_t0t, g_tt0, g_t0t0),
                }
            )
        log(f"A {target} {key}")
    return pd.DataFrame(rows)


def _month_frame(store: ExplainStore, target: str, d: pd.Timestamp) -> pd.DataFrame:
    """Firm-months of ``d``: id, log multiple, stored prediction, return of the month."""
    m = store.month(d)
    y = target_values(m, target).to_numpy(float)
    p = store.predictions(target, d).set_index("id")["yhat"].reindex(m["id"]).to_numpy()
    return pd.DataFrame({"id": m["id"].to_numpy(), "y": y, "yhat": p, "ret": m["ret"].to_numpy(float)})


def pilot_b(store: ExplainStore, target: str, log=print) -> pd.DataFrame:
    """For each June ``t`` and horizon ``h``: the change in the residual of the firms present at ``t``
    and ``t+h`` split into a fundamentals part (``f_t`` on the new inputs minus on the old) and a
    repricing part (the later model minus ``f_t`` on the new inputs)."""
    panel_end = store.sample["date"].max()
    out = []
    for t in junes():
        mm: MonthModels = fit_month(store, t, target)
        base = pd.DataFrame(
            {
                "id": mm.month["id"].to_numpy(),
                "block": mm.month["block"].to_numpy(),
                "y_t": target_values(mm.month, target).to_numpy(float),
                "yhat_t": mm.own(),
            }
        )
        later: dict[int, pd.DataFrame] = {}
        for j in range(1, max(HORIZONS) + 1):
            s = month_end(t + pd.DateOffset(months=j))
            if s <= panel_end:
                later[j] = _month_frame(store, target, s)
        for h in HORIZONS:
            if h not in later:
                continue
            sm = store.month(month_end(t + pd.DateOffset(months=h)))
            fs = later[h].set_index("id")
            both = base[base["id"].isin(fs.index)].copy()
            Xs = features_for(store, target, sm.set_index("id").loc[both["id"]].reset_index())
            both["y_s"] = fs["y"].reindex(both["id"]).to_numpy()
            both["yhat_s"] = fs["yhat"].reindex(both["id"]).to_numpy()
            both["f_x_s"] = mm.own_on(Xs, both["block"].to_numpy())
            # compounded return over the h months after t (NaN if any month is missing)
            gross = np.ones(len(both))
            for j in range(1, h + 1):
                r = later[j].set_index("id")["ret"].reindex(both["id"]).to_numpy()
                gross *= 1.0 + r
            both["ret_h"] = gross - 1.0
            both["target"], both["date"], both["h"] = target, mm.date, h
            out.append(both)
        log(f"B {target} {mm.date:%Y-%m}")
    res = pd.concat(out, ignore_index=True)
    res["e_t"] = res["y_t"] - res["yhat_t"]
    res["e_s"] = res["y_s"] - res["yhat_s"]
    res["d_e"] = res["e_s"] - res["e_t"]
    res["d_y"] = res["y_s"] - res["y_t"]
    res["fund"] = res["f_x_s"] - res["yhat_t"]
    res["repr"] = res["yhat_s"] - res["f_x_s"]
    return res
