"""Run the v3 portfolios on 1990-2019 and write aggregated tables (no firm identifiers).

    python -m relval.portfolios_v3.run --out docs/experiments/results/carteras_v3_20261230

Reads stored predictions only (trains nothing), refuses anything dated after 2019-12 and never writes
to the frozen snapshots. Firm-level positions are not saved.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import time
from dataclasses import replace
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm
import yaml

from relval.config import load_config
from relval.data import french
from relval.evaluation.portfolios import FF6
from relval.portfolios.inference import adjust
from relval.portfolios_v3 import data, engine
from relval.targets.multiples import to_equity_value

W = ("ew", "vw")


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ---- inputs --------------------------------------------------------------------------------------
class Inputs:
    def __init__(self, spec: dict, root: Path):
        self.spec, rules = spec, spec["rules"]
        cfg = load_config(spec["data_config"])
        last = pd.Timestamp(spec["last_date"])
        first, final = (pd.Timestamp(x) for x in spec["formation"])
        self.formation = pd.date_range(first, final, freq="ME")
        self.targets = spec["targets"]
        cols = ["id", "date", "in_sample", "nyse", "M", "B", "A", "S", "D", "lnm2b", "lnv2a", "lnv2s"]
        p = data.read_design(cfg.panel_path(), cols, last)
        p = p[p["in_sample"] & p["date"].between(first, final)]
        self.ids = np.array(sorted(p["id"].unique()))
        nyse = p.groupby("id")["nyse"].first().reindex(self.ids).fillna(False).to_numpy(bool)
        self.fund = {c: data.to_matrix(p, c, self.formation, self.ids) for c in ("M", "B", "A", "S", "D")}
        self.y = [data.to_matrix(p, t, self.formation, self.ids) for t in self.targets]
        fac = french.load_factors(cfg.path("external"))
        rev = french._monthly_block(french._read_zip_text(cfg.path("external") / french.FILES["strev"]))
        rev.columns = ["date", "strev"]
        self.factors = fac.merge(rev, on="date", how="left")
        self.factors = self.factors[self.factors["date"] <= last].reset_index(drop=True)
        mk = data.read_design(cfg.interim("market.parquet"), ["id", "date", "ret", "mv"], last)
        self.market = data.build_market(
            mk, self.ids, nyse, self.formation, self.factors, rules["jump_factor"], rules["extreme_ret"]
        )
        both = ~np.isnan(self.fund["M"])
        if not np.allclose(self.market.mv[both], self.fund["M"][both]):
            raise ValueError("market value of the panel differs from the market table")
        self.usable = self.market.has_ret & ~self.market.jump & both
        cfgs = {k: (load_config(v["config"]), v["prefix"]) for k, v in spec["models"].items()}
        self.pred = data.load_predictions(cfgs, self.targets, spec["seeds"], self.formation, self.ids, last)

    def signal(self, yhat: list[np.ndarray], doubt=None, targets=None, min_multiples=2) -> data.Signal:
        return data.make_signal(yhat, self.fund, targets or self.targets, self.usable, doubt, min_multiples)

    def model_mean(self, label: str, target: str) -> np.ndarray:
        """Mean over seeds of the predicted log multiple."""
        return np.mean([self.pred[label, target, int(s)] for s in self.spec["seeds"]], axis=0)

    def ensemble(self, name: str) -> data.Signal:
        labels = self.spec["ensembles"][name]
        by = {t: np.stack([self.model_mean(m, t) for m in labels]) for t in self.targets}
        spread = np.mean(
            [data.pct_rank(np.where(self.usable, by[t].std(axis=0), np.nan)) for t in self.targets], axis=0
        )
        return self.signal([by[t].mean(axis=0) for t in self.targets], data.pct_rank(spread))

    def traditional(self) -> data.Signal:
        med = [np.nanmedian(y, axis=1, keepdims=True) for y in self.y]
        return self.signal([np.where(np.isnan(y), np.nan, m) for y, m in zip(self.y, med, strict=True)])


# ---- running -------------------------------------------------------------------------------------
class Book:
    """Runs policies on demand and keeps their monthly series."""

    def __init__(self, market: data.Market):
        self.m, self.series, self.detail, self._st = market, {}, {}, {}

    def state(self, p, key, s):
        k = (key, p.weighting)
        if k not in self._st:
            self._st[k] = engine.states(p, self.m, s)
        return self._st[k]

    def run(self, key: str, s: data.Signal, name: str, w: str, legs="ls", tag="", **kw) -> pd.DataFrame:
        full = (key, name, w, legs, tag)
        if full in self.series:
            return self.series[full]
        p = engine.with_options(name, weighting=w, legs=legs, **kw)
        st, count = self.state(p, key, s), None
        if p.match_count:
            q = replace(engine.POLICIES[p.match_count], weighting=w)
            count = {leg: engine.membership(q, st, s, leg)[0].sum(axis=1) for leg in ("long", "short")}
        df, det = engine.simulate(p, self.m, s, st, count)
        self.series[full], self.detail[full] = df, det
        return df


def universe_benchmark(m: data.Market, st: engine.State, w: str) -> pd.Series:
    """Excess return of every eligible firm of month t, same weighting and size rule, before costs."""
    sel = st.ok & st.big
    x = np.where(sel, m.mv if w == "vw" else 1.0, 0.0)
    r = np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next)
    out = (x * r).sum(axis=1) / x.sum(axis=1) - m.rf_next
    return pd.Series(out, index=m.formation + pd.offsets.MonthEnd(1))


# ---- statistics ----------------------------------------------------------------------------------
def stats(x: pd.Series, factors: pd.DataFrame, names=tuple(FF6), lags: int = 3) -> dict:
    """Percent per month; Sharpe and information ratios annualised; Newey-West errors."""
    y = x.to_numpy() * 100.0
    F = factors.set_index("date").reindex(x.index)[list(names)]
    if F.isna().any().any():
        raise ValueError("factors missing in the sample")
    hac = {"cov_type": "HAC", "cov_kwds": {"maxlags": lags}}
    mean = sm.OLS(y, np.ones(len(y))).fit(**hac)
    fit = sm.OLS(y, sm.add_constant(F.to_numpy() * 100.0)).fit(**hac)
    ci = fit.conf_int()[0]
    wealth = (1 + x).cumprod()
    return {
        "n_months": len(y), "mean": mean.params[0], "mean_t": mean.tvalues[0],
        "sharpe": y.mean() / y.std(ddof=1) * 12**0.5, "vol": y.std(ddof=1),
        "alpha": fit.params[0], "alpha_se": fit.bse[0], "alpha_t": fit.tvalues[0], "alpha_p": fit.pvalues[0],
        "alpha_lo": ci[0], "alpha_hi": ci[1],
        "info_ratio": fit.params[0] / np.std(fit.resid, ddof=len(names) + 1) * 12**0.5,
        "max_drawdown": float((wealth / np.maximum(wealth.cummax(), 1.0) - 1).min() * 100),
        **{f"b_{n}": fit.params[i + 1] for i, n in enumerate(names)},
    }  # fmt: skip


def describe(df: pd.DataFrame, factors: pd.DataFrame) -> dict:
    out = {**stats(df["ret"], factors), "gross_alpha": stats(df["gross"], factors)["alpha"]}
    legs = [leg for leg in ("long", "short") if leg in df]
    body = df.iloc[1:]  # without the initial build
    out["turnover"] = body["turnover"].mean()
    for c in engine.CAUSES:
        out[f"turn_{c}"] = sum(body[f"{c}_{leg}"].mean() for leg in legs)
    for leg in legs:
        for c in ("n", "expo", "max_w", "eff_n", "missing"):
            out[f"{c}_{leg}"] = df[f"{c}_{leg}"].mean()
    out["max_w_ever"] = max(df[f"max_w_{leg}"].max() for leg in legs)
    if "short" in df:
        out["borrow_fee_break_even_pct_year"] = out["alpha"] * 12 / out["expo_short"]
    return out


# ---- main ----------------------------------------------------------------------------------------
def primary(b: Book, key, s, tv, w, tag="", **kw) -> dict[str, pd.Series]:
    d = b.run(key, s, "D", w, tag=tag, **kw)["ret"]
    return {
        "D": d,
        "D - A": d - b.run(key, s, "A", w, tag=tag, **kw)["ret"],
        "D(IA) - D(TV)": d
        - b.run("tv" + key.removeprefix("four").removeprefix("six"), tv, "D", w, tag=tag, **kw)["ret"],
    }


def frozen_check(inp: Inputs, root: Path) -> dict:
    """The new engine with the old rules must give the stored returns of the frozen snapshot of 2026-12-12:
    no eligibility, cap or costs; every return above +300% dropped; a missing return leaves the leg; firms
    sorted by the valuation error itself."""
    old = pd.read_csv(
        root / "docs/experiments/results/portfolios_20261212/ls_returns_base.csv",
        parse_dates=["holding_month"],
    )
    old = old.set_index("holding_month")
    mk, r = inp.market, inp.market.ret_next
    m = replace(
        mk,
        has_ret=np.ones_like(mk.has_ret),
        jump=np.zeros_like(mk.jump),
        ret_next=np.where(r > 3.0, np.nan, r),
    )
    diffs = {}
    fund = inp.fund
    for label in ("GBM paper (L2)", "CatBoost"):
        for t in inp.targets:
            m_hat = to_equity_value(
                inp.pred[label, t, 20230301], t, fund["B"], fund["A"], fund["S"], fund["D"]
            )
            eps = m_hat / fund["M"] - 1.0
            one = np.where(np.isnan(eps), 0.0, 1.0)
            s = data.Signal(eps, one * (eps > 0), one * (eps < 0), one)
            for w in W:
                name = f"{label}|{inp.spec['models'][label]['prefix']}{t}|20230301|{w}"
                p = engine.with_options("A", weighting=w, cap=0.0, impute="leg", cost_bp=0.0)
                df, _ = engine.simulate(p, m, s)
                diffs[name] = float((df["gross"] - old[name]).abs().max())
    return {"series": len(diffs), "max_abs_diff_monthly_return": max(diffs.values()), "by_series": diffs}


def causality_check(
    inp: Inputs, s: data.Signal, w="ew", names=("A", "B", "Q", "C", "D", "D12", "DK")
) -> dict:
    """Real data cut in half: with everything after the cut erased, every earlier decision is the same."""
    cut, m = 180, inp.market
    erase = lambda x, v: np.concatenate([x[: cut + 1], np.full_like(x[cut + 1 :], v)])  # noqa: E731
    r = m.ret_next.copy()
    r[cut:] = np.nan
    m2 = replace(
        m, mv=erase(m.mv, np.nan), has_ret=erase(m.has_ret, False), jump=erase(m.jump, False), ret_next=r
    )
    s2 = data.Signal(
        erase(s.score, np.nan),
        *(erase(x, 0) for x in (s.cheap, s.dear, s.n)),
        None if s.doubt is None else erase(s.doubt, np.nan),
    )
    worst = 0.0
    for name in names:
        p = engine.with_options(name, weighting=w)
        a, b = engine.simulate(p, m, s)[1]["positions"], engine.simulate(p, m2, s2)[1]["positions"]
        worst = max(worst, *(float(np.abs(a[leg][: cut + 1] - b[leg][: cut + 1]).max()) for leg in a))
    return {"cut": str(m.formation[cut].date()), "max_abs_weight_change": worst}


def main(out: Path, diagnostics_only: bool = False, new_panel: bool = False) -> None:
    root = Path(__file__).resolve().parents[4]
    spec_file = root / "ml/configs/portfolios_v3/spec.yaml"
    spec = yaml.safe_load(spec_file.read_text(encoding="utf-8"))
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} is not empty: write a new snapshot")
    inp = Inputs(spec, root)
    m, F = inp.market, inp.factors
    log(f"{len(inp.ids)} firms, {len(inp.formation)} months, {len(inp.pred)} prediction sets")
    sig = {"four": inp.ensemble("four"), "six": inp.ensemble("six"), "tv": inp.traditional()}

    checks = {
        "frozen": None if new_panel else frozen_check(inp, root),
        "causality": causality_check(inp, sig["four"]),
        "market": m.info,
    }
    log(f"checks {checks}")
    differs = not new_panel and checks["frozen"]["max_abs_diff_monthly_return"] > 1e-6
    if differs or checks["causality"]["max_abs_weight_change"] > 1e-12:
        raise AssertionError(f"validation failed: {checks}")

    # 1. diagnostics that use no return of the holding month
    b, diag = Book(m), []
    for key in ("four", "six", "tv"):
        s = sig[key]
        for w in W:
            st = b.state(engine.with_options("D", weighting=w), key, s)
            for name in ("A", "C", "D", "D12", "DK"):
                if key == "tv" and name == "DK":
                    continue
                p = engine.with_options(name, weighting=w)
                for leg in ("long", "short"):
                    held, age = engine.membership(p, st, s, leg)
                    left = held[:-1] & ~held[1:]
                    new = held[1:] & ~held[:-1]
                    sold = st.ok[1:] & left
                    q = st.quintile
                    keepers = held & st.ok & (q != (5 if leg == "long" else 1))
                    diag.append({
                        "signal": key, "weighting": w, "policy": name, "leg": leg,
                        "names": held.sum(1).mean(), "names_1990s": held[:120].sum(1).mean(),
                        "names_2010s": held[240:].sum(1).mean(), "names_max": held.sum(1).max(),
                        "names_replaced_pct_month": 100 * new.sum() / held[1:].sum(),
                        "mean_months_at_sale": age[:-1][left].mean(), "median_months_at_sale": np.median(age[:-1][left]),
                        "pct_sold_by_rule": 100 * sold.sum() / left.sum(),
                        "pct_held_outside_buy_quintile": 100 * keepers.sum() / held.sum(),
                        "pct_held_over_36m": 100 * (age > 36).sum() / held.sum(),
                        "pct_held_without_valuation": 100 * (held & st.unvalued).sum() / held.sum(),
                        "pct_held_missing_next_return": 100 * (held & np.isnan(m.ret_next)).sum() / held.sum(),
                    })  # fmt: skip
            e = st.ok & st.big & (st.quintile == 5)
            log(f"{key} {w}: purchases blocked because already fairly valued: "
                f"{100 * (e & ~engine.majority(s.cheap, s.n)[0]).sum() / e.sum():.2f}%")  # fmt: skip
    diag = pd.DataFrame(diag)
    if diagnostics_only:
        print(diag.round(1).to_string())
        return
    out.mkdir(parents=True, exist_ok=True)
    diag.round(3).to_csv(out / "diagnostico_sin_retornos.csv", index=False)

    # 2. every policy, both ensembles and Traditional Value, long-short and long-only
    rows = []
    for key in ("four", "six", "tv"):
        for w in W:
            for name in engine.POLICIES:
                if key == "tv" and name == "DK":
                    continue
                for legs in ("ls", "long"):
                    if legs == "long" and name not in ("A", "B", "Q", "C", "D"):
                        continue
                    df = b.run(key, sig[key], name, w, legs)
                    rows.append(
                        {"signal": key, "policy": name, "weighting": w, "legs": legs, **describe(df, F)}
                    )
    uni = {
        w: universe_benchmark(m, b.state(engine.with_options("D", weighting=w), "four", sig["four"]), w)
        for w in W
    }
    for w in W:
        rows.append(
            {
                "signal": "universe",
                "policy": "all eligible",
                "weighting": w,
                "legs": "long",
                **stats(uni[w], F),
            }
        )
    pol = pd.DataFrame(rows)
    pol.round(5).to_csv(out / "politicas.csv", index=False)
    log("policies done")

    # 3. seeds: averaging the predictions before sorting against averaging the returns after (policy A)
    seeds = {}
    for w in W:
        after, before = [], []
        for label in spec["ensembles"]["four"]:
            for t in inp.targets:
                one = lambda y: inp.signal([y], targets=[t], min_multiples=1)  # noqa: E731, B023
                p = engine.with_options("A", weighting=w)
                before.append(engine.simulate(p, m, one(inp.model_mean(label, t)))[0][["ret", "turnover"]])
                after += [
                    engine.simulate(p, m, one(inp.pred[label, t, int(s)]))[0][["ret", "turnover"]]
                    for s in spec["seeds"]
                ]
        seeds[w] = (sum(before) / len(before), sum(after) / len(after))
    log("seeds done")

    # 4. tests
    tests = []
    for w in W:
        r = {n: b.series["four", n, w, "ls", ""]["ret"] for n in engine.POLICIES}
        lo, lo_tv = (b.series[k, "D", w, "long", ""]["ret"] for k in ("four", "tv"))
        mk = F.set_index("date")["mktrf"].reindex(lo.index)
        fam = {
            "principal": primary(b, "four", sig["four"], sig["tv"], w),
            "mecanismos": {
                "A_N - A (numero de posiciones)": r["A_N"] - r["A"],
                "D_R - A_N (criterio de venta)": r["D_R"] - r["A_N"],
                "D - D_R (pesos flexibles)": r["D"] - r["D_R"], "D - B": r["D"] - r["B"], "D - C": r["D"] - r["C"],
            },
            "secundaria": {
                "B - A": r["B"] - r["A"], "C - A": r["C"] - r["A"], "Q - A": r["Q"] - r["A"],
                "D12 - D": r["D12"] - r["D"], "DK - D": r["DK"] - r["D"],
                "semillas antes - despues": seeds[w][0]["ret"] - seeds[w][1]["ret"],
                "long-only D - TV": lo - lo_tv, "long-only D - universo": lo - uni[w], "long-only D - mercado": lo - mk,
            },
        }  # fmt: skip
        for f, items in fam.items():
            tests += [{"family": f, "test": k, "weighting": w, **stats(x, F)} for k, x in items.items()]
    tests = pd.DataFrame(tests)
    for f, how in (("principal", "holm"), ("mecanismos", "holm"), ("secundaria", "bh")):
        sel = tests["family"] == f
        tests.loc[sel, "p_adjusted"] = adjust(tests.loc[sel, "alpha_p"], how)
    tests.round(6).to_csv(out / "contrastes.csv", index=False)
    pd.DataFrame([{"weighting": w, "side": n, **stats(x["ret"], F), "turnover": x["turnover"].iloc[1:].mean()}
                  for w in W for n, x in zip(("semillas antes", "semillas despues"), seeds[w], strict=True)]
                 ).round(5).to_csv(out / "semillas.csv", index=False)  # fmt: skip

    # 5. robustness of the six primary tests
    rob, lag, lag_tv = [], sig["four"].lagged(), sig["tv"].lagged()
    for w in W:
        variants = {
            "base": (primary(b, "four", sig["four"], sig["tv"], w), tuple(FF6)),
            "coste 10 pb": (primary(b, "four", sig["four"], sig["tv"], w, "c10", cost_bp=10.0), tuple(FF6)),
            "coste 50 pb": (primary(b, "four", sig["four"], sig["tv"], w, "c50", cost_bp=50.0), tuple(FF6)),
            "senal retrasada un mes": (primary(b, "four_lag", lag, lag_tv, w), tuple(FF6)),
            "FF6 + reversion": (primary(b, "four", sig["four"], sig["tv"], w), (*FF6, "strev")),
            "seis modelos": (primary(b, "six", sig["six"], sig["tv"], w), tuple(FF6)),
            "retorno ausente = media del lado": (primary(b, "four", sig["four"], sig["tv"], w, "leg", impute="leg"), tuple(FF6)),
        }  # fmt: skip
        for v, (items, names) in variants.items():
            rob += [{"variant": v, "test": k, "weighting": w, **stats(x, F, names)} for k, x in items.items()]
    pd.DataFrame(rob).round(6).to_csv(out / "robustez.csv", index=False)

    # 6. description: decades, positions D keeps and A would have sold, age of the positions
    dec = []
    for w in W:
        for k, x in primary(b, "four", sig["four"], sig["tv"], w).items():
            for y0 in (1990, 2000, 2010):
                z = x[(x.index.year >= y0) & (x.index.year < y0 + 10)]
                dec.append({"test": k, "weighting": w, "decade": y0, **stats(z, F)})
    pd.DataFrame(dec).round(5).to_csv(out / "decadas.csv", index=False)
    parts = []
    r_ex = np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next) - m.rf_next[:, None]
    for w in W:
        st = b.state(engine.with_options("D", weighting=w), "four", sig["four"])
        det = b.detail["four", "D", w, "ls", ""]
        pieces = {}
        for leg, qq in (("long", 5), ("short", 1)):
            x, age, q = det["positions"][leg], det["age"][leg], st.quintile
            fresh = q == qq
            groups = {"en el quintil (A tambien)": fresh, "retenidas (A ya habria vendido)": ~fresh}
            groups |= {f"antiguedad {n}": (age >= a) & (age <= z) for n, a, z in
                       (("1-3", 1, 3), ("4-12", 4, 12), ("13-36", 13, 36), ("37+", 37, 10**6))}  # fmt: skip
            for g, sel in groups.items():
                xx = np.where(sel & (x > 0), x, 0.0)
                n = (xx > 0).sum(1)
                with np.errstate(divide="ignore", invalid="ignore"):
                    pieces[g, leg] = (
                        np.where(n >= 10, (xx * r_ex).sum(1) / xx.sum(1), np.nan),
                        xx.sum(1) / x.sum(1),
                        n,
                    )
        for g in dict.fromkeys(k[0] for k in pieces):
            L, S = pieces[g, "long"], pieces[g, "short"]
            for side, v in (("long - short", L[0] - S[0]), ("long", L[0]), ("short", S[0])):
                z = pd.Series(v, index=m.formation + pd.offsets.MonthEnd(1)).dropna()
                parts.append({"group": g, "side": side, "weighting": w, "share_long": np.nanmean(L[1]), "share_short": np.nanmean(S[1]),
                              "n_long": L[2].mean(), "n_short": S[2].mean(), **stats(z, F)})  # fmt: skip
    pd.DataFrame(parts).round(5).to_csv(out / "posiciones_D.csv", index=False)
    monthly = pd.DataFrame(
        {
            "|".join(x for x in k if x): v["ret"]
            for k, v in b.series.items()
            if k[0] in ("four", "six", "tv") and not k[4]
        }
    )
    monthly.round(8).to_csv(out / "retornos_mensuales_netos.csv")

    sha = lambda f: hashlib.sha256(f.read_bytes().replace(b"\r\n", b"\n")).hexdigest()  # noqa: E731
    src = Path(__file__).parent
    man = {
        "specification": "docs/experiments/carteras_v3_especificacion_20261230.md", "checks": checks,
        "tests": tests.groupby("family").size().to_dict(), "holding_months": len(inp.formation), "firms": len(inp.ids),
        "sha256": {f.name: sha(f) for f in [spec_file, root / "docs/experiments/carteras_v3_especificacion_20261230.md", *sorted(src.glob("*.py"))]},
    }  # fmt: skip
    (out / "manifest.json").write_text(json.dumps(man, indent=2, ensure_ascii=False), encoding="utf-8")
    log(f"written {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument(
        "--diagnostics-only", action="store_true", help="holdings and validation, no portfolio return"
    )
    ap.add_argument(
        "--new-panel",
        action="store_true",
        help="another universe (delisted firms added): the stored 2026-12-12 returns no longer apply",
    )
    a = ap.parse_args()
    main(a.out, a.diagnostics_only, a.new_panel)
