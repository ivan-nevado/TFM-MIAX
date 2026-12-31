"""Measures of the 124 portfolios of the study for the catalogue of the web, as the simulator shows them.

Runs the v3 engine, unchanged, on the private export and writes aggregates only (no monthly series, no firm) to
docs/experiments/results/carteras_v3_catalogo_20261231. Stops if a figure that was already published differs.

    PYTHONPATH=backend;ml/src python scripts/gen_catalog_metrics.py [reports/app_local/portfolios]    # ~2 min
    python scripts/gen_study_data.py                                                                 # then, the web
"""

import sys
from pathlib import Path

import pandas as pd
from tool import portfolios as P

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "docs/experiments/results"
EXPORT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "reports/app_local/portfolios"
WHO = {
    "IA, 4 modelos": "four",
    "IA, 6 modelos (no causal)": "six",
    "Traditional Value": "tv",
    "GBM del paper": "gbm",
}
WHAT = {"M/B": "m2b", "V/A": "v2a", "V/S": "v2s", "combinado": "all"}
LEGS = {"largo-corto": "ls", "solo largo": "long"}

# The same company under two identifiers with the same prices: the second of each pair is left out of ``clean``
# only to measure how much it matters. The published portfolios hold both.
TWICE = {"CBZ.N": "CBZ.N^K26", "RAMP.N": "RAMP.N^K26", "MGPI.OQ": "CASK.OQ", "SUPN.OQ^K26": "SUPN.OQ"}

store = P.Store(lambda name: (EXPORT / name).read_bytes())
clean = P.Store(lambda name: (EXPORT / name).read_bytes())
clean.d["usable"] = clean.d["usable"].copy()
clean.d["usable"][:, [clean.row[x] for x in TWICE.values()]] = False
tab = pd.read_csv(RESULTS / "carteras_v3_analisis_20261230/tabla_consolidada.csv")
tab = tab[(tab.source == "v3") & tab.signal.isin(list(WHO))]


def spec_of(who: str, what: str, policy: str, w: str, legs: str) -> dict:
    models = {"gbm": ["paper"], "tv": []}.get(who) or store.manifest.get(who, [])
    signal = {
        "kind": "tv" if who == "tv" else "ia",
        "models": models,
        "multiples": None if what == "all" else [what],
    }
    return P.clean({"signal": signal, "policy": policy, "weighting": w, "legs": legs}, store)


def benchmark(who: str, policy: str, legs: str) -> str:
    """Fixed by the rules, never by the result: long-only, the eligible firms with the same weights; long-short, the
    same rules without AI. The filter is compared with the same rules without it (the test DK - D of the study) and
    Traditional Value, which has no version without AI, with the value factor of Fama and French."""
    return "universe" if legs == "long" else "D" if policy == "DK" else "hml" if who == "tv" else "tv"


rows, against, once, worst = [], [], [], 0.0
for r in tab.itertuples():
    key = (WHO[r.signal], WHAT[r.multiple], r.code, r.weighting, LEGS[r.legs])
    spec, code = spec_of(*key), "|".join(key)
    assert P.official(spec, store) == code
    s = store.simulate(spec)
    net, gross, F = P.stats(s.net, s.rf, s.factors), P.stats(s.gross, s.rf, s.factors), s.factors
    turnover = float(s.r.series["turnover"][1:].mean())
    pairs = [(net["alpha"] / 0.12, r.net_alpha), (net["alphaT"], r.net_alpha_t), (net["sharpe"], r.net_sharpe), (net["mean"] / 0.12, r.net_mean),
             (gross["alpha"] / 0.12, r.gross_alpha), (net["excessDrawdown"] * 100, r.net_max_drawdown), (turnover, r.turnover)]  # fmt: skip
    gap = max(abs(a - b) for a, b in pairs)
    worst = max(worst, gap)
    assert gap < 2e-5, (code, pairs)
    x = clean.simulate(spec)
    x = P.stats(x.net, x.rf, x.factors)
    once.append({"code": code, **{f"{c}{end}": v[k] for c, k in (("cagr", "cagr"), ("sharpe", "sharpe"), ("alpha", "alpha"), ("alpha_t", "alphaT")) for end, v in (("", net), ("_once", x))}})  # fmt: skip
    tv = P.partner(spec)
    refs = P.references(s, store.simulate(tv) if tv else None, slice(None))
    main = benchmark(key[0], key[2], key[4])
    if main == "D":
        base = store.simulate(spec_of(key[0], key[1], "D", key[3], key[4]))
        refs["D"] = {"stats": P.stats(base.net, s.rf, F), "diff": P.stats(s.net - base.net, s.rf, F, False)}
    rows.append({
        "code": code, "months": net["months"], "cagr": net["cagr"], "vol": net["vol"], "max_drawdown": net["maxDrawdown"], "sharpe": net["sharpe"], "sortino": net["sortino"],
        "market_beta": net["marketBeta"], "gross_cagr": gross["cagr"], "cost_cagr": gross["cagr"] - net["cagr"], "gross_alpha": gross["alpha"], "alpha": net["alpha"],
        "alpha_lo": net["alphaLo"], "alpha_hi": net["alphaHi"], "alpha_t": net["alphaT"], "alpha_p": net["alphaP"], "rotation": P.rotation(s.r.series["turnover"], True), "benchmark": main,
    })  # fmt: skip
    against += [{"code": code, "reference": k, "main": k == main, "cagr": v["stats"]["cagr"], "vol": v["stats"]["vol"], "max_drawdown": v["stats"]["maxDrawdown"], "sharpe": v["stats"]["sharpe"],
                 "cagr_difference": net["cagr"] - v["stats"]["cagr"], "mean_difference": v["diff"]["mean"], "mean_difference_t": v["diff"]["t"]} for k, v in refs.items()]  # fmt: skip

assert len(rows) == 124
out = RESULTS / "carteras_v3_catalogo_20261231"
out.mkdir(parents=True, exist_ok=True)
pd.DataFrame(rows).round(6).to_csv(out / "metricas.csv", index=False, lineterminator="\n")
pd.DataFrame(against).round(6).to_csv(out / "referencias.csv", index=False, lineterminator="\n")
once = pd.DataFrame(once).round(6)
once.to_csv(out / "sin_duplicadas.csv", index=False, lineterminator="\n")
print("without the repeated companies, largest change:", {c: float((once[c + "_once"] - once[c]).abs().max()) for c in ("cagr", "sharpe", "alpha", "alpha_t")},
      "| portfolios that cross t = 1.96:", int(((once.alpha_t.abs() >= 1.96) != (once.alpha_t_once.abs() >= 1.96)).sum()))  # fmt: skip
print(len(rows), "portfolios,", len(against), "comparisons; largest gap with the published figures:", worst)
