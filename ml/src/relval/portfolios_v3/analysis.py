"""Description of the v3 portfolios after their tests: consolidated table, ensemble, confidence, weights
and SHAP. Adds no policy and no formal test; every t-statistic here is unadjusted and descriptive.

    python -m relval.portfolios_v3.analysis --part table|ensemble|confidence|weights|shap --out <folder>

Reads stored predictions, SHAP values and the frozen snapshots; writes aggregated tables only.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

from relval.config import load_config
from relval.features.registry import CATEGORY_OF, CATEGORY_ORDER, FEATURES
from relval.portfolios.inference import adjust
from relval.portfolios_v3 import data, engine
from relval.portfolios_v3.run import Book, Inputs, W, describe, log, stats, universe_benchmark

ROOT = Path(__file__).resolve().parents[4]
V3 = ROOT / "docs/experiments/results/carteras_v3_20261230"
AI = ROOT / "docs/experiments/results/carteras_valor_ia_20261230"
FROZEN = ROOT / "docs/experiments/results/portfolios_design_20261212"
SPEC = ROOT / "ml/configs/portfolios_v3/spec.yaml"
LEGS = ("long", "short")


def holding(m: data.Market) -> pd.DatetimeIndex:
    return m.formation + pd.offsets.MonthEnd(1)


def realised(m: data.Market) -> np.ndarray:
    return np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next)


def short_stats(x: np.ndarray, idx, F, names=None) -> dict:
    s = pd.Series(x, index=idx).dropna()
    z = stats(s, F, names) if names else stats(s, F)
    return {k: z[k] for k in ("n_months", "mean", "mean_t", "alpha", "alpha_t")}


# ---- consolidated table --------------------------------------------------------------------------
def both(df: pd.DataFrame, F: pd.DataFrame) -> dict:
    """Gross and net statistics of a monthly series with columns gross, ret, turnover."""
    out = {}
    for tag, col in (("gross", "gross"), ("net", "ret")):
        z = stats(df[col], F)
        out |= {f"{tag}_{k}": z[k] for k in ("mean", "mean_t", "sharpe", "vol", "alpha", "alpha_se", "alpha_t",
                                             "alpha_p", "info_ratio", "max_drawdown")}  # fmt: skip
        if tag == "net":
            out |= {f"net_{k}": v for k, v in z.items() if k.startswith("b_")}
    return out | {"n_months": len(df), "turnover": df["turnover"].iloc[1:].mean()}


FAMILY_V3 = {
    "A": "C+D",
    "B": "E",
    "Q": "E",
    "C": "E",
    "D": "E",
    "D12": "E",
    "DK": "F",
    "A_N": "auxiliar",
    "D_R": "auxiliar",
}
NAME_V3 = {
    "A": "Mensual", "B": "Solapada 3 meses", "Q": "Trimestral", "C": "Banda 20/40", "D": "Salida por valoración",
    "D12": "Valoración con revisión anual", "DK": "Valoración con filtro de confianza",
    "A_N": "Auxiliar: mensual con N de valoración", "D_R": "Auxiliar: valoración con pesos restablecidos",
}  # fmt: skip


def role(r) -> str:
    """Part each portfolio plays in the study (carteras_valor_ia_especificacion_20261230.md)."""
    if r["family"] == "auxiliar" or str(r["portfolio"]).startswith("Auxiliar"):
        return "auxiliar"
    if r["source"] != "v3" or r.get("code") not in ("A", "C", "D") or r["legs"] != "largo-corto":
        return "referencia" if r["family"] == "referencia" else "exploratoria"
    kind = {
        "IA, 4 modelos": "principal",
        "Traditional Value": "benchmark financiero",
        "GBM del paper": "referencia académica",
    }.get(r["signal"], "exploratoria")
    if kind == "exploratoria":
        return kind
    if kind == "principal" and r["multiple"] != "combinado":
        kind = "desglose de la principal"
    return f"{kind}, gestión {'de referencia' if r['code'] == 'A' else 'alternativa'}"


def frozen_family(r) -> str:
    if r["role"] == "reference":
        return "B (referencias del paper)"
    if r["signal_kind"] == "combined":
        return "C"
    if str(r["signal_kind"]).startswith("consensus"):
        return "D"
    if str(r["name"]).startswith(("horizon", "rebalancing")):
        return "E"
    return "A"


def readable(t: pd.DataFrame) -> str:
    """The table as Markdown: every v3 portfolio and the frozen ones with the main treatment, without the
    splits by sector (they are in the CSV)."""

    def num(x, d=2):
        return "–" if pd.isna(x) else f"{x:.{d}f}".replace("-", "−").replace(".", ",")

    old = t["source"].str.startswith("congelada")
    core = t["role"].str.contains("gestión")
    blocks = [
        ("Núcleo: IA (señal principal)", core & (t["signal"] == "IA, 4 modelos")),
        ("Núcleo: Traditional Value (benchmark financiero)", core & (t["signal"] == "Traditional Value")),
        (
            "Núcleo: ML Value original, GBM del paper (referencia académica)",
            core & (t["signal"] == "GBM del paper"),
        ),
        ("Otras carteras v3: cuatro modelos", ~core & (t["signal"] == "IA, 4 modelos")),
        ("Otras carteras v3: Traditional Value", ~core & (t["signal"] == "Traditional Value")),
        ("Carteras v3: seis modelos (no causal)", t["signal"] == "IA, 6 modelos (no causal)"),
        ("Referencia: todas las empresas elegibles, sin costes", t["family"] == "referencia"),
    ]
    main = old & (t["missing_returns"] == "gapfill") & ~t["portfolio"].str.startswith("by sector")
    for f in ("A", "B (referencias del paper)", "C", "D", "E"):
        blocks.append((f"Catálogo congelado: familia {f}", main & (t["family"] == f)))
    out = [
        "# Tabla consolidada de carteras (1990-2019, preliminar)",
        "",
        "Generada por `relval.portfolios_v3.analysis --part table`; no editar a mano. Exceso mensual en %, alfa FF6 en % mensual, "
        "Newey-West 3 retardos. Neto = 25 pb por dólar negociado, sin coste de préstamo. Rotación = dólares negociados al mes por "
        "dólar de capital. Los t no están corregidos por pruebas múltiples: las p corregidas están en "
        "[`contrastes_60.csv`](contrastes_60.csv). "
        f"Las {len(t)} filas, con el papel de cada cartera, volatilidad, p, ratio de información y betas, "
        "están en [`tabla_consolidada.csv`](tabla_consolidada.csv).",
    ]
    head = ["Fam.", "Cartera", "Señal", "Múltiplo", "Pesos", "Lados", "Media bruta", "Sharpe br.", "Alfa bruto", "t", "Media neta",
            "Sharpe neto", "Alfa neto", "t", "Caída máx. neta", "Rotación", "N largos", "N cortos"]  # fmt: skip
    for title, sel in blocks:
        out += ["", f"## {title}", "", "| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
        for _, r in t[sel].iterrows():
            text = [
                r["family"].split(" ")[0],
                r["portfolio"],
                r["signal"],
                r["multiple"],
                r["weighting"].upper(),
                r["legs"],
            ]
            vals = [num(r[c]) for c in ("gross_mean", "gross_sharpe", "gross_alpha", "gross_alpha_t", "net_mean", "net_sharpe",
                                        "net_alpha", "net_alpha_t")]  # fmt: skip
            vals += [
                num(r["net_max_drawdown"], 0),
                num(r["turnover"]),
                num(r["n_long"], 0),
                num(r["n_short"], 0),
            ]
            out.append("| " + " | ".join(["–" if pd.isna(x) else str(x) for x in text] + vals) + " |")
    return "\n".join(out) + "\n"


def part_table(inp: Inputs, out: Path) -> None:
    m, F = inp.market, inp.factors
    sig = {"four": inp.ensemble("four"), "six": inp.ensemble("six"), "tv": inp.traditional()}
    b, rows = Book(m), []
    file = V3 / "retornos_mensuales_netos.csv"  # local only: monthly series are not published
    saved = pd.read_csv(file, index_col=0, parse_dates=True) if file.exists() else None
    log(
        "no local monthly series: only the published alphas are checked"
        if saved is None
        else "monthly series found"
    )
    published = pd.read_csv(V3 / "politicas.csv").set_index(["signal", "policy", "weighting", "legs"])[
        "alpha"
    ]
    worst = 0.0
    label = {"four": "IA, 4 modelos", "six": "IA, 6 modelos (no causal)", "tv": "Traditional Value"}
    for key in sig:
        for w in W:
            for name in engine.POLICIES:
                for legs in ("ls", "long"):
                    if (key == "tv" and name == "DK") or (legs == "long" and name not in "ABQCD"):
                        continue
                    df = b.run(key, sig[key], name, w, legs)
                    if saved is not None:
                        gap = (df["ret"] - saved[f"{key}|{name}|{w}|{legs}"]).abs().max()
                        worst = max(worst, float(gap))
                    d = describe(df, F)
                    if abs(d["alpha"] - published[key, name, w, legs]) > 1e-5:
                        raise AssertionError(
                            f"alpha of {key} {name} {w} {legs} differs from the published one"
                        )
                    rows.append({
                        "family": "B" if key == "tv" else FAMILY_V3[name], "source": "v3", "portfolio": NAME_V3[name],
                        "code": name, "signal": label[key], "multiple": "combinado", "weighting": w,
                        "legs": "largo-corto" if legs == "ls" else "solo largo", "missing_returns": "mercado",
                        "n_long": d["n_long"], "n_short": d.get("n_short"), "eff_n_long": d["eff_n_long"], **both(df, F),
                    })  # fmt: skip
    if worst > 1e-7:
        raise AssertionError(f"series differ from the committed ones: {worst}")
    # one multiple at a time: AI, Traditional Value and the paper's model, same engine
    from relval.portfolios_v3.incremental import ALL, MULTIPLES, POLICY, signals

    ref = pd.read_csv(AI / "carteras.csv").set_index(["signal", "multiple", "policy", "weighting"])["alpha"]
    kinds = {"IA": ("D", label["four"]), "TV": ("B", label["tv"]), "GBM": ("A", "GBM del paper")}
    for (kind, k), s in signals(inp).items():
        for w in W if k != ALL else ():
            for name in POLICY if kind != "GBM" else "A":
                df = b.run(f"{kind}|{k}", s, name, w)
                d = describe(df, F)
                if abs(d["alpha"] - ref[kind, k, POLICY[name], w]) > 1e-5:
                    raise AssertionError(f"alpha of {kind} {k} {name} {w} differs from the published one")
                rows.append({
                    "family": kinds[kind][0], "source": "v3", "portfolio": NAME_V3[name], "code": name, "signal": kinds[kind][1],
                    "multiple": MULTIPLES[k], "weighting": w, "legs": "largo-corto", "missing_returns": "mercado",
                    "n_long": d["n_long"], "n_short": d["n_short"], "eff_n_long": d["eff_n_long"], **both(df, F),
                })  # fmt: skip
    for w in W:
        u = universe_benchmark(m, b.state(engine.with_options("D", weighting=w), "four", sig["four"]), w)
        rows.append({"family": "referencia", "source": "v3", "portfolio": "Universo elegible", "weighting": w, "legs": "solo largo",
                     **both(pd.DataFrame({"gross": u, "ret": np.nan * u, "turnover": np.nan}).assign(ret=u), F)})  # fmt: skip
    # frozen snapshot of 2026-12-12: same monthly series, net of 25 bp from its own turnover
    spec = pd.read_csv(FROZEN / "specs.csv")
    spec = spec[spec["cost_bp"] == 0].set_index("spec_id")
    mon = pd.read_parquet(FROZEN / "returns_monthly_seedmean.parquet")
    rf = F.set_index("date")["rf"]
    for sid, g in mon.groupby("spec_id", sort=False):
        if sid not in spec.index:
            continue
        r, g = spec.loc[sid], g.set_index("holding_month")
        x = g["gross"] - (0 if r["legs"] == "long_short" else rf.reindex(g.index))
        if len(x) < 60:
            continue
        df = pd.DataFrame({"gross": x, "ret": x - 0.0025 * g["turnover"], "turnover": g["turnover"]})
        rows.append({
            "family": frozen_family(r), "source": "congelada 2026-12-12", "portfolio": r["name"], "code": sid,
            "signal": r["signal_run"] if isinstance(r["signal_run"], str) else r["signal_kind"], "multiple": r["signal_target"],
            "weighting": r["weighting"], "legs": {"long_short": "largo-corto", "long": "solo largo", "short": "solo caras"}[r["legs"]],
            "missing_returns": r["treatment"], "n_long": g["n_long"].mean(), "n_short": g["n_short"].mean(), **both(df, F),
        })  # fmt: skip
    t = pd.DataFrame(rows)
    t.insert(2, "role", t.apply(role, axis=1))
    old = pd.concat([pd.read_csv(FROZEN / f"tests_{c}.csv") for c in ("main", "exploratory")])
    old = old[(old["subset"] == "all months")].drop_duplicates("spec_id").set_index("spec_id")
    chk = t[t["source"].str.startswith("cong")].set_index("code")
    both_ids = chk.index.intersection(old.index)
    new, ref = chk.loc[both_ids, "gross_alpha"], old.loc[both_ids, "alpha"]
    log(f"table: {len(t)} rows; v3 series diff {worst:.1e}; frozen alphas checked {len(both_ids)}")
    if not np.allclose(new, ref, rtol=6e-6, atol=1e-7):  # the frozen files keep six significant digits
        raise AssertionError("frozen alphas not reproduced")
    t.round(5).to_csv(out / "tabla_consolidada.csv", index=False)
    (out / "tabla_consolidada.md").write_text(readable(t), encoding="utf-8", newline="\n")

    # contrasts added to the approved protocol: effect on the Benjamini-Hochberg family
    c = pd.read_csv(V3 / "contrastes.csv")
    s = c[c["family"] == "secundaria"].copy()
    s["added"] = s["test"].isin(["Q - A", "DK - D"])
    s["q_18"] = adjust(s["alpha_p"], "bh")
    s["q_14_original"] = adjust(s["alpha_p"].where(~s["added"]), "bh")
    s["p_holm_34_all_tests"] = adjust(c["alpha_p"], "holm").loc[s.index]
    s[["test", "weighting", "added", "alpha", "alpha_t", "alpha_p", "q_14_original", "q_18", "p_holm_34_all_tests"]].round(5).to_csv(
        out / "contrastes_anadidos.csv", index=False)  # fmt: skip
    c["p_holm_34"] = adjust(c["alpha_p"], "holm")
    c[["family", "test", "weighting", "alpha", "alpha_t", "alpha_p", "p_adjusted", "p_holm_34"]].round(5).to_csv(
        out / "contrastes_34_en_una_familia.csv", index=False)  # fmt: skip
    new = pd.read_csv(AI / "contrastes.csv")
    new["test"] = (
        np.where(new["family"] == "III", "combinar multiplos: ", "IA - TV: ")
        + new["test"]
        + ", "
        + new["policy"]
    )
    every = pd.concat([c.assign(block="v3 (34)"), new.assign(block="valor de la IA (26)")], ignore_index=True)
    every["p_holm_60"] = adjust(every["alpha_p"], "holm")
    every[["block", "family", "test", "weighting", "alpha", "alpha_t", "alpha_p", "p_adjusted", "p_holm_60"]].round(5).to_csv(
        out / "contrastes_60.csv", index=False)  # fmt: skip


# ---- ensemble ------------------------------------------------------------------------------------
def spearman(a: np.ndarray, b: np.ndarray) -> float:
    """Mean over months of the rank correlation on the firms both have."""
    out = []
    for x, y in zip(a, b, strict=True):
        ok = ~np.isnan(x) & ~np.isnan(y)
        if ok.sum() > 50:
            out.append(np.corrcoef(pd.Series(x[ok]).rank(), pd.Series(y[ok]).rank())[0, 1])
    return float(np.mean(out))


def jaccard(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.mean((a & b).sum(1) / np.maximum((a | b).sum(1), 1)))


def part_ensemble(inp: Inputs, out: Path) -> None:
    m, F, idx = inp.market, inp.factors, holding(inp.market)
    labels, seeds = inp.spec["ensembles"]["four"], [int(s) for s in inp.spec["seeds"]]
    one = lambda y, t: inp.signal([y], targets=[t], min_multiples=1)  # noqa: E731
    L = {"L0": {}, "L1": {}, "L2": {}, "L3": {("four", "combinado"): inp.ensemble("four")}}
    for t in inp.targets:
        L["L2"]["four", t] = one(np.mean([inp.model_mean(a, t) for a in labels], axis=0), t)
        for a in labels:
            L["L1"][a, t] = one(inp.model_mean(a, t), t)
            for s in seeds:
                L["L0"][a, t, s] = one(inp.pred[a, t, s], t)
    # stability of the signal: no return is used
    rows = []
    for lev, d in L.items():
        for k, s in d.items():
            rec = {"level": lev, "model": k[0], "multiple": k[1]}
            for h in (1, 3, 6, 12):
                rec[f"rank_autocorr_{h}m"] = spearman(s.score[:-h], s.score[h:])
            rows.append(rec)
    st = pd.DataFrame(rows).groupby("level")[[f"rank_autocorr_{h}m" for h in (1, 3, 6, 12)]].mean()
    q5 = {
        k: engine.states(engine.with_options("A", weighting="vw"), m, s).quintile == 5
        for lev in ("L0", "L1")
        for k, s in L[lev].items()
    }
    pairs = [(a, t, i, j) for a in labels for t in inp.targets for i in seeds[:2] for j in seeds if j > i]
    apairs = [(a, c, t) for t in inp.targets for i, a in enumerate(labels) for c in labels[i + 1 :]]
    tp = [(a, inp.targets[i], inp.targets[j]) for a in labels for i in range(3) for j in range(i + 1, 3)]
    agree = pd.DataFrame([
        {"between": "semillas (mismo modelo y multiplo)",
         "rank_corr": np.mean([spearman(L["L0"][a, t, i].score, L["L0"][a, t, j].score) for a, t, i, j in pairs]),
         "jaccard_cheap_quintile": np.mean([jaccard(q5[a, t, i], q5[a, t, j]) for a, t, i, j in pairs])},
        {"between": "modelos (semillas promediadas)",
         "rank_corr": np.mean([spearman(L["L1"][a, t].score, L["L1"][c, t].score) for a, c, t in apairs]),
         "jaccard_cheap_quintile": np.mean([jaccard(q5[a, t], q5[c, t]) for a, c, t in apairs])},
        {"between": "multiplos (mismo modelo)",
         "rank_corr": np.mean([spearman(L["L1"][a, t].score, L["L1"][a, u].score) for a, t, u in tp]),
         "jaccard_cheap_quintile": np.mean([jaccard(q5[a, t], q5[a, u]) for a, t, u in tp])},
    ])  # fmt: skip
    agree.round(4).to_csv(out / "ensemble_acuerdo.csv", index=False)
    log("ensemble: stability done")
    # ladder with the monthly policy: average of the returns of every portfolio of the level
    lad, ser = [], {}
    for w in W:
        p = engine.with_options("A", weighting=w)
        for lev, d in L.items():
            runs = [engine.simulate(p, m, s)[0][["gross", "ret", "turnover"]] for s in d.values()]
            ser[lev, w] = sum(runs) / len(runs)
            lad.append(
                {
                    "level": lev,
                    "portfolios": len(runs),
                    "weighting": w,
                    **st.loc[lev].to_dict(),
                    **both(ser[lev, w], F),
                }
            )
        for name, a, z in (("semillas (L1 - L0)", "L1", "L0"), ("modelos (L2 - L1)", "L2", "L1"),
                           ("multiplos (L3 - L2)", "L3", "L2"), ("total (L3 - L0)", "L3", "L0")):  # fmt: skip
            d = ser[a, w] - ser[z, w]
            lad.append({"level": name, "weighting": w, **both(d, F)})
    pd.DataFrame(lad).round(5).to_csv(out / "ensemble_escalera.csv", index=False)
    del idx


# ---- confidence ----------------------------------------------------------------------------------
def log_gaps(inp: Inputs, yhat: dict) -> np.ndarray:
    """(targets, T, N) estimated minus observed log multiple, only where the firm-month is usable."""
    return np.stack(
        [np.where(inp.usable, yhat[t] - y, np.nan) for t, y in zip(inp.targets, inp.y, strict=True)]
    )


def tercile(x: np.ndarray) -> np.ndarray:
    r = data.pct_rank(x)
    return np.where(np.isnan(r), 0, np.minimum((r * 3 - 1e-9).astype(float), 2.999)).astype(int) + (
        ~np.isnan(r)
    ).astype(int)


def part_confidence(inp: Inputs, out: Path) -> None:
    m, F, idx, r = inp.market, inp.factors, holding(inp.market), realised(inp.market)
    labels = inp.spec["ensembles"]["four"]
    s = inp.ensemble("four")
    yhat = {t: np.mean([inp.model_mean(a, t) for a in labels], axis=0) for t in inp.targets}
    arch_sd = np.mean([np.std([inp.model_mean(a, t) for a in labels], axis=0) for t in inp.targets], axis=0)
    seed_sd = np.mean(
        [
            np.std([inp.pred[a, t, int(k)] for k in inp.spec["seeds"]], axis=0)
            for a in labels
            for t in inp.targets
        ],
        axis=0,
    )
    gap = log_gaps(inp, yhat)
    n_gap = (~np.isnan(gap)).sum(0)
    g = np.where(n_gap > 0, np.nansum(gap, axis=0) / np.maximum(n_gap, 1), np.nan)
    doubt = np.where(inp.usable, s.doubt, np.nan)
    terc = tercile(doubt)
    p = pd.read_parquet(load_config(inp.spec["data_config"]).panel_path(), columns=["id", "date", "roe_wr", "in_sample"],
                        filters=[("date", "<=", pd.Timestamp("2019-11-30"))])  # fmt: skip
    roe = data.to_matrix(p[p["in_sample"]], "roe_wr", inp.formation, inp.ids)
    rows = []
    for k in (1, 2, 3):
        sel = terc == k

        def med(x, sel=sel):
            return group_mean(x, sel & ~np.isnan(x), np.median)

        rec = {"doubt_tercile": k, "firm_months": int(sel.sum()), "median_sd_between_models": med(arch_sd),
               "median_sd_between_seeds": med(seed_sd), "median_abs_log_gap": med(np.abs(g)),
               "median_market_value_musd": med(np.where(inp.usable, m.mv, np.nan)),
               "pct_negative_roe": 100 * float(np.nansum((roe < 0) & sel) / ((~np.isnan(roe)) & sel).sum()),
               "same_tercile_next_month_pct": 100 * float((sel[:-1] & (terc[1:] == k)).sum() / (sel[:-1] & (terc[1:] > 0)).sum())}  # fmt: skip
        for h in (1, 3, 12):  # share of the relative gap closed, regression slope within month
            slopes = []
            for t in range(len(g) - h):
                a, z = g[t] - np.nanmean(g[t]), g[t + h] - np.nanmean(g[t + h])
                ok = sel[t] & ~np.isnan(a) & ~np.isnan(z)
                if ok.sum() > 50:
                    slopes.append(1 - np.polyfit(a[ok], z[ok], 1)[0])
            rec[f"gap_closed_{h}m"] = float(np.mean(slopes))
        rows.append(rec)
    pd.DataFrame(rows).round(4).to_csv(out / "confianza_perfil.csv", index=False)
    # positions of D by doubt, gross; and what the filter removes
    res, blocked = [], []
    for w in W:
        pol = engine.with_options("D", weighting=w)
        st = engine.states(pol, m, s)
        pos = engine.simulate(pol, m, s, st)[1]["positions"]
        posk = engine.simulate(engine.with_options("DK", weighting=w), m, s)[1]["positions"]
        high = {
            q: {leg: float(np.mean((x[leg] * (terc == 3)).sum(1) / x[leg].sum(1))) for leg in LEGS}
            for q, x in (("D", pos), ("DK", posk))
        }
        ls = {}
        for leg in LEGS:
            e, ek = (
                engine.entries(pol, st, s, leg),
                engine.entries(engine.with_options("DK", weighting=w), st, s, leg),
            )
            hd, hk = (
                engine.membership(q, st, s, leg)[0] for q in (pol, engine.with_options("DK", weighting=w))
            )
            blocked.append({"weighting": w, "leg": leg, "pct_candidates_removed": 100 * (1 - ek.sum() / e.sum()),
                            "names_D": hd.sum(1).mean(), "names_DK": hk.sum(1).mean(), "pct_leg_high_doubt_D": 100 * high["D"][leg], "pct_leg_high_doubt_DK": 100 * high["DK"][leg],
                            "median_mv_removed": float(np.nanmedian(m.mv[e & ~ek])), "median_mv_kept": float(np.nanmedian(m.mv[ek]))})  # fmt: skip
            for k in (1, 2, 3):
                x = np.where((terc == k) & (pos[leg] > 0), pos[leg], 0.0)
                n = (x > 0).sum(1)
                with np.errstate(invalid="ignore", divide="ignore"):
                    ls[leg, k] = np.where(n >= 10, (x * (r - m.rf_next[:, None])).sum(1) / x.sum(1), np.nan)
                res.append(
                    {
                        "weighting": w,
                        "side": leg,
                        "doubt_tercile": k,
                        "share_of_leg": np.nanmean(x.sum(1) / pos[leg].sum(1)),
                        **short_stats(ls[leg, k], idx, F),
                    }
                )
        for k in (1, 2, 3):
            res.append(
                {
                    "weighting": w,
                    "side": "long - short",
                    "doubt_tercile": k,
                    **short_stats(ls["long", k] - ls["short", k], idx, F),
                }
            )
    pd.DataFrame(res).round(4).to_csv(out / "confianza_posiciones.csv", index=False)
    pd.DataFrame(blocked).round(2).to_csv(out / "confianza_filtro.csv", index=False)


# ---- weights: reset against drift ----------------------------------------------------------------
def leg_weights(
    held: np.ndarray, base: np.ndarray, r: np.ndarray, every: int, stale: bool = False
) -> np.ndarray:
    """Weights (sum 1) of the same names set back to target every ``every`` months (0 = never). Purchases
    always enter at target. ``stale``: the monthly reset is carried out one month late, so the last return
    of a firm stays in its weight (return-weighting of Asparouhova et al.)."""
    T, N = held.shape
    out, v = np.zeros((T, N)), np.zeros(N)
    for t in range(T):
        b = np.where(held[t], base[t], 0.0)
        b = b / b.sum()
        old = held[t] & (v > 0)
        if stale and t:
            x = np.where(old, b * (1 + r[t - 1]), b)
            out[t] = x / x.sum()
        elif every and t % every == 0 or not old.any():
            out[t] = b
        else:
            keep = np.where(old, v, 0.0)
            new = np.where(old, 0.0, b)
            out[t] = keep / keep.sum() * (1 - new.sum()) + new
        v = out[t] * (1 + r[t])
    return out


def since_entry(held: np.ndarray, r: np.ndarray) -> np.ndarray:
    """Return of each holding from its purchase to t (0 for a new one)."""
    out, c = np.zeros(held.shape), np.ones(held.shape[1])
    prev = np.zeros(held.shape[1], bool)
    for t in range(len(held)):
        c = np.where(held[t] & prev, c, 1.0)
        out[t] = c - 1
        c, prev = c * (1 + r[t]), held[t]
    return out


def survivor_simulation(n_worlds: int = 40, seed: int = 20261230) -> pd.DataFrame:
    """No skill, no reversal, no mean difference: independent monthly returns. Firms fail when they lose 95%
    from their peak or at random. How much does reset beat drift among the firms alive at the end? Without
    failures the answer has to be zero: that row checks the simulation itself."""
    rng = np.random.default_rng(seed)
    rows = []
    for _ in range(n_worlds):
        T, N = 360, 1500
        vol = rng.uniform(0.07, 0.20, N)
        x = rng.standard_t(5, (T, N)) / np.sqrt(5 / 3) * vol + 0.01
        x = np.clip(x, -0.95, None)
        wealth = np.cumprod(1 + x, axis=0)
        fail = (wealth / np.maximum.accumulate(wealth, axis=0) < 0.05) | (rng.random((T, N)) < 0.001)
        dead = np.maximum.accumulate(fail, axis=0)
        alive = np.vstack([np.ones((1, N), bool), ~dead[:-1]])
        y = np.where(fail & alive & (wealth / np.maximum.accumulate(wealth, axis=0) < 0.05), -0.99, x)
        everyone = np.ones((T, N), bool)
        for name, H, z in (
            ("sin quiebras (control)", everyone, x),
            ("con quiebras, todas las empresas", alive, y),
            ("con quiebras, solo supervivientes", np.repeat(~dead[-1:], T, axis=0), y),
        ):
            H = H & (rng.random(N) < 0.25)
            # firms are held 24 months from staggered dates, as in D
            age = (np.arange(T)[:, None] + rng.integers(0, 24, N)) % 24
            v = np.zeros(N)
            d = np.zeros(T)
            for t in range(T):
                b = np.where(H[t], 1.0, 0.0)
                b /= b.sum()
                old = H[t] & (v > 0) & (age[t] > 0)
                new = np.where(old, 0, b)
                keep = np.where(old, v, 0)
                w = keep / keep.sum() * (1 - new.sum()) + new if old.any() else b
                d[t] = ((b - w) * z[t]).sum()
                v = w * (1 + z[t])
            rows.append(
                {"sample": name, "reset_minus_drift_pct": d.mean() * 100, "survivors": (~dead[-1]).mean()}
            )
    g = pd.DataFrame(rows).groupby("sample")
    return g.agg(
        mean=("reset_minus_drift_pct", "mean"),
        sd_between_worlds=("reset_minus_drift_pct", "std"),
        survivors=("survivors", "mean"),
    ).reset_index()


def part_weights(inp: Inputs, out: Path) -> None:
    m, F, idx, r = inp.market, inp.factors, holding(inp.market), realised(inp.market)
    sig = {"IA": inp.ensemble("four"), "Traditional Value": inp.traditional()}
    ex = r - m.rf_next[:, None]
    last = np.vstack([np.full((1, r.shape[1]), np.nan), r[:-1]])  # return of month t itself
    cum = np.log1p(np.clip(np.nan_to_num(last), -0.99, None)).cumsum(0)
    mom = cum - last_log(last) - np.vstack([np.zeros((12, r.shape[1])), cum[:-12]])  # months t-11 .. t-1
    mom[:12] = np.nan
    lad, H, Wt = [], {}, {}
    for key, s in sig.items():
        for w in W:
            pol = engine.with_options("D", weighting=w)
            st = engine.states(pol, m, s)
            base = np.ones_like(r) if w == "ew" else m.mv
            for leg in LEGS:
                H[key, w, leg] = engine.membership(pol, st, s, leg)[0]
                for name, e, stale in (("cada mes", 1, False), ("cada mes, con un mes de retraso", 1, True), ("cada 3 meses", 3, False),
                                       ("cada 12 meses", 12, False), ("nunca", 0, False)):  # fmt: skip
                    Wt[key, w, leg, name] = leg_weights(H[key, w, leg], base, r, e, stale)
            for name in (
                "cada mes",
                "cada mes, con un mes de retraso",
                "cada 3 meses",
                "cada 12 meses",
                "nunca",
            ):
                x = {leg: (Wt[key, w, leg, name] * ex).sum(1) for leg in LEGS}
                for side, z in (
                    ("long - short", x["long"] - x["short"]),
                    ("long", x["long"]),
                    ("short", x["short"]),
                ):
                    lad.append(
                        {"signal": key, "weighting": w, "reset": name, "side": side, **short_stats(z, idx, F)}
                    )
    # the same comparison without any signal: every eligible firm
    st = engine.states(engine.with_options("D", weighting="ew"), m, sig["IA"])
    U = st.ok & st.big
    size_t = tercile(np.where(U, m.mv, np.nan))
    for name, sel in (
        ("universo elegible", U),
        ("universo, tercio pequeno", U & (size_t == 1)),
        ("universo, tercio grande", U & (size_t == 3)),
    ):
        for e, lab in ((1, "cada mes"), (0, "nunca")):
            z = (leg_weights(sel, np.ones_like(r), r, e) * ex).sum(1)
            lad.append(
                {"signal": name, "weighting": "ew", "reset": lab, "side": "long", **short_stats(z, idx, F)}
            )
    pd.DataFrame(lad).round(4).to_csv(out / "pesos_frecuencia.csv", index=False)
    log("weights: ladder done")

    key, w = "IA", "ew"
    s = sig[key]
    dW = {leg: Wt[key, w, leg, "cada mes"] - Wt[key, w, leg, "nunca"] for leg in LEGS}
    diff = {leg: (dW[leg] * r).sum(1) for leg in LEGS}
    total = diff["long"] - diff["short"]
    # factors
    fac = []
    from relval.evaluation.portfolios import FF6

    for side, z in (("long - short", total), ("long", diff["long"]), ("short", diff["short"])):
        for nm, names in (("FF6", tuple(FF6)), ("FF6 + reversion", (*FF6, "strev"))):
            q = stats(pd.Series(z, index=idx), F, names)
            fac.append(
                {
                    "side": side,
                    "model": nm,
                    **{
                        k: v
                        for k, v in q.items()
                        if k in ("mean", "mean_t", "alpha", "alpha_t") or k.startswith("b_")
                    },
                }
            )
        for y0 in (1990, 2000, 2010):
            sel = (idx.year >= y0) & (idx.year < y0 + 10)
            q = stats(pd.Series(z, index=idx)[sel], F)
            fac.append(
                {
                    "side": side,
                    "model": f"FF6, {y0}-{y0 + 9}",
                    **{k: q[k] for k in ("mean", "mean_t", "alpha", "alpha_t")},
                }
            )
    pd.DataFrame(fac).round(4).to_csv(out / "pesos_factores.csv", index=False)

    # who receives the weight: groups by return since purchase
    groups = []
    for leg in LEGS:
        c = since_entry(H[key, w, leg], r)
        lr = (Wt[key, w, leg, "cada mes"] * r).sum(1)[:, None]
        for nm, lo, hi in (
            ("< -50%", -9, -0.5),
            ("-50% a -20%", -0.5, -0.2),
            ("-20% a 20%", -0.2, 0.2),
            ("20% a 100%", 0.2, 1.0),
            ("> 100%", 1.0, 1e9),
        ):
            sel = H[key, w, leg] & (c >= lo) & (c < hi)
            n = np.maximum(sel.sum(1), 1)
            contrib = (np.where(sel, dW[leg], 0) * (r - lr)).sum(1) * 100
            groups.append({"leg": leg, "return_since_purchase": nm, "share_of_names_pct": 100 * sel.sum() / H[key, w, leg].sum(),
                           "active_weight_pct": 100 * np.where(sel, dW[leg], 0).sum(1).mean(),
                           "next_month_return_vs_leg_pct": 100 * float(np.mean(((np.where(sel, r - lr, 0)).sum(1) / n)[sel.any(1)])),
                           "contribution_pct_month": contrib.mean(), "contribution_t": contrib.mean() / contrib.std(ddof=1) * np.sqrt(len(contrib))})  # fmt: skip
    pd.DataFrame(groups).round(4).to_csv(out / "pesos_quien_recibe.csv", index=False)

    # characteristics: monthly cross-section of returns inside each leg, times the active characteristic
    attr = []
    names = ["senal S", "retorno ultimo mes", "retorno meses 2-12", "log capitalizacion"]
    for leg in LEGS:
        parts, prem, act = [], [], []
        for t in range(12, len(r)):
            X = np.stack([s.score[t], last[t], mom[t], np.log(m.mv[t])])
            ok = H[key, w, leg][t] & ~np.isnan(X).any(0)
            if ok.sum() < 30:
                continue
            Z = X[:, ok]
            Z = (np.clip(Z, *np.quantile(Z, [0.01, 0.99], axis=1)[:, :, None]).T - Z.mean(1)) / Z.std(1)
            b = np.linalg.lstsq(np.column_stack([np.ones(len(Z)), Z]), r[t, ok], rcond=None)[0][1:]
            a = (dW[leg][t, ok][:, None] * Z).sum(0)
            parts.append(np.append(a * b, diff[leg][t] - (a * b).sum()) * 100)
            prem.append(b * 100)
            act.append(a)
        parts, prem, act = np.array(parts), np.array(prem), np.array(act)

        def tt(x):
            return x.mean() / x.std(ddof=1) * np.sqrt(len(x))

        for i, nm in enumerate([*names, "no explicado"]):
            attr.append({"leg": leg, "characteristic": nm, "contribution_pct_month": parts[:, i].mean(), "t": tt(parts[:, i]),
                         "active_exposure_sd": act[:, i].mean() if i < 4 else np.nan,
                         "premium_pct_per_sd": prem[:, i].mean() if i < 4 else np.nan, "premium_t": tt(prem[:, i]) if i < 4 else np.nan})  # fmt: skip
    pd.DataFrame(attr).round(4).to_csv(out / "pesos_caracteristicas.csv", index=False)

    # possible errors: does the difference depend on suspicious observations?
    nxt = np.vstack([r[1:], np.zeros((1, r.shape[1]))])
    suspicious = {
        "todas las observaciones": np.zeros_like(r, bool),
        "sin retornos imputados": np.isnan(m.ret_next),
        "sin |retorno| > 100%": np.abs(r) > 1.0,
        "sin rebotes de precio (< -50% y > +100% seguidos)": ((r < -0.5) & (nxt > 1.0))
        | ((last < -0.5) & (r > 1.0)),
        "sin capitalizacion discordante en t": m.jump,
        "retornos recortados al 1-99% mensual": None,
        "sin el tercio de menor capitalizacion": size_all(m, inp) == 1,
    }
    err = []
    for nm, bad in suspicious.items():
        rr = (
            np.clip(
                r,
                *(np.nanquantile(np.where(inp.usable, r, np.nan), q, axis=1)[:, None] for q in (0.01, 0.99)),
            )
            if bad is None
            else r
        )
        z = []
        for leg in LEGS:
            x = []
            for lab in ("cada mes", "nunca"):
                ww = Wt[key, w, leg, lab] if bad is None else np.where(bad, 0, Wt[key, w, leg, lab])
                x.append((ww * rr).sum(1) / ww.sum(1))
            z.append(x[0] - x[1])
        q = short_stats(z[0] - z[1], idx, F)
        err.append(
            {
                "observations": nm,
                "excluded": 0 if bad is None else int((bad & (H[key, w, "long"] | H[key, w, "short"])).sum()),
                **q,
            }
        )
    pd.DataFrame(err).round(4).to_csv(out / "pesos_errores.csv", index=False)

    # survivorship: what the missing failures would have to be, and a world without any skill
    be = []
    for cut in (-0.5, -0.8):
        extra = {
            leg: np.where(H[key, w, leg] & (since_entry(H[key, w, leg], r) < cut), dW[leg], 0).sum(1).mean()
            for leg in LEGS
        }
        for side, aw, prem in (
            ("long", extra["long"], diff["long"].mean()),
            ("long - short", extra["long"] - extra["short"], total.mean()),
        ):
            be.append({"side": side, "losers_below": cut, "premium_pct_month": 100 * prem, "extra_weight_in_losers_pct": 100 * aw,
                       "monthly_failure_rate_that_cancels_pct": 100 * prem / aw})  # fmt: skip
    pd.DataFrame(be).round(4).to_csv(out / "pesos_quiebras_necesarias.csv", index=False)
    survivor_simulation().round(4).to_csv(out / "pesos_simulacion_supervivencia.csv", index=False)


def last_log(x: np.ndarray) -> np.ndarray:
    return np.log1p(np.clip(np.nan_to_num(x), -0.99, None))


def size_all(m: data.Market, inp: Inputs) -> np.ndarray:
    return tercile(np.where(inp.usable, m.mv, np.nan))


# ---- SHAP: why the positions look cheap ----------------------------------------------------------
def load_shap(inp: Inputs, target: str) -> np.ndarray:
    """(categories + 1, T, N) sum of SHAP values per category and, last, the base value of the block:
    GBM of the paper, headline seed."""
    d = ROOT / f"data/artifacts/replication/shap/model=ML_{target}/seed=20230301"
    out = np.full((len(CATEGORY_ORDER) + 1, len(inp.formation), len(inp.ids)), np.nan)
    for f in sorted(d.glob("*.parquet")):
        df = data.read_design(f, ["id", "date", "base_value", *FEATURES], pd.Timestamp("2019-12-31"))
        for i, c in enumerate([*CATEGORY_ORDER, "base"]):
            cols = [x for x in FEATURES if CATEGORY_OF[x] == c] if c != "base" else ["base_value"]
            v = df[["id", "date"]].assign(x=df[cols].sum(axis=1))
            mat = data.to_matrix(v, "x", inp.formation, inp.ids)
            out[i] = np.where(np.isnan(mat), out[i], mat)
    return out


def group_mean(x: np.ndarray, sel: np.ndarray, how=np.mean) -> float:
    """Mean (or median) of the group each month, then average over the months that have it."""
    return float(np.mean([how(v[k]) for v, k in zip(x, sel, strict=True) if k.any()]))


def rel(x: np.ndarray) -> np.ndarray:
    """Minus the average firm of the month."""
    return x - np.nanmean(x, axis=-1, keepdims=True)


def part_shap(inp: Inputs, out: Path) -> None:
    m = inp.market
    four, tv = inp.ensemble("four"), inp.traditional()
    pol = engine.with_options("D", weighting="ew")
    st, st_tv = engine.states(pol, m, four), engine.states(pol, m, tv)
    held = {leg: engine.membership(pol, st, four, leg)[0] for leg in LEGS}
    held_tv = {leg: engine.membership(pol, st_tv, tv, leg)[0] for leg in LEGS}
    prof, sales, ident, dec = [], [], [], []
    cats = [*CATEGORY_ORDER, "base del bloque"]
    for t, y in zip(inp.targets, inp.y, strict=True):
        phi = load_shap(inp, t)
        yh = inp.pred["GBM paper (L2)", t, 20230301]
        ok = inp.usable & ~np.isnan(yh) & ~np.isnan(y) & ~np.isnan(phi).any(0)
        error = np.where(ok, yh - phi.sum(0), np.nan)
        parts = rel(np.where(ok, phi, np.nan))
        price = rel(np.where(ok, y, np.nan))
        gap = rel(np.where(ok, yh - y, np.nan))
        ens = rel(
            np.where(
                ok, np.mean([inp.model_mean(a, t) for a in inp.spec["ensembles"]["four"]], axis=0) - y, np.nan
            )
        )
        ident.append({"multiple": t, "firm_months": int(ok.sum()), "max_abs_yhat_minus_base_minus_shap": float(np.nanmax(np.abs(error))),
                      "base_sd_within_month": float(np.nanmean(np.nanstd(parts[-1], axis=1))),
                      "corr_gap_gbm_vs_ensemble": float(np.nanmean([np.corrcoef(a[k], b[k])[0, 1] for a, b, k in zip(gap, ens, ok, strict=True)])),
                      "same_sign_in_D_positions_pct": 100 * float((np.sign(gap) == np.sign(ens))[(held["long"] | held["short"]) & ok].mean())})  # fmt: skip
        q = st.quintile
        groups = {
            "D largo": held["long"], "D corto": held["short"],
            "D largo, compra nueva": held["long"] & ~np.vstack([np.zeros((1, ok.shape[1]), bool), held["long"][:-1]]),
            "D largo, retenida fuera del quintil": held["long"] & (q > 0) & (q < 5),
            "solo IA (largo)": held["long"] & ~held_tv["long"], "solo Traditional Value (largo)": held_tv["long"] & ~held["long"],
            "IA y Traditional Value (largo)": held["long"] & held_tv["long"],
            "Traditional Value largo": held_tv["long"], "Traditional Value corto": held_tv["short"],
        }  # fmt: skip
        for g, sel in groups.items():
            sel = sel & ok
            rec = {
                "multiple": t,
                "group": g,
                "names": sel.sum(1).mean(),
                "gap": group_mean(gap, sel),
                "low_multiple": -group_mean(price, sel),
            }
            rec |= {f"shap_{c}": group_mean(parts[i], sel) for i, c in enumerate(cats)}
            rec["estimated_value"] = sum(rec[f"shap_{c}"] for c in cats)
            prof.append(rec)
            if g in ("D largo", "D corto"):
                for y0 in (1990, 2000, 2010):
                    yy = (inp.formation.year >= y0) & (inp.formation.year < y0 + 10)
                    dec.append(
                        {
                            "multiple": t,
                            "group": g,
                            "decade": y0,
                            "low_multiple": -group_mean(price[yy], sel[yy]),
                            "estimated_value": group_mean(parts.sum(0)[yy], sel[yy]),
                        }
                    )
        # from purchase to sale by the rule: did the observed multiple move or did the estimated one?
        cap = rel(np.where(ok, np.log(m.mv), np.nan))  # for M/B, the part of the change that is market value
        for leg in LEGS:
            h = held[leg]
            start = np.zeros(h.shape[1], int)
            rec = []
            for k in range(1, len(h)):
                start = np.where(h[k] & ~h[k - 1], k, start)
                sold = np.flatnonzero(h[k - 1] & ~h[k] & st.ok[k] & ok[k])
                for i in sold:
                    a = start[i]
                    if ok[a, i] and a > 0:
                        rec.append(
                            [
                                k - a,
                                gap[k, i] - gap[a, i],
                                price[k, i] - price[a, i],
                                cap[k, i] - cap[a, i],
                                *(parts[:, k, i] - parts[:, a, i]),
                            ]
                        )
            z = np.array(rec)
            sales.append({"multiple": t, "leg": leg, "sales": len(z), "months_held_median": np.median(z[:, 0]), "gap_change": z[:, 1].mean(),
                          "observed_multiple_change": z[:, 2].mean(), "market_value_change": z[:, 3].mean(), "estimated_value_change": z[:, 4:].sum(1).mean(),
                          "pct_of_closing_from_observed_multiple": 100 * -z[:, 2].mean() / z[:, 1].mean(),
                          **{f"shap_{c}": z[:, 4 + i].mean() for i, c in enumerate(cats)}})  # fmt: skip
        log(f"shap {t} done")
    pd.DataFrame(ident).round(6).to_csv(out / "shap_controles.csv", index=False)
    pd.DataFrame(prof).round(4).to_csv(out / "shap_posiciones.csv", index=False)
    pd.DataFrame(sales).round(4).to_csv(out / "shap_ventas.csv", index=False)
    pd.DataFrame(dec).round(4).to_csv(out / "shap_decadas.csv", index=False)


PARTS = {
    "table": part_table,
    "ensemble": part_ensemble,
    "confidence": part_confidence,
    "weights": part_weights,
    "shap": part_shap,
}

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--part", choices=PARTS, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args()
    spec = yaml.safe_load(SPEC.read_text(encoding="utf-8"))
    if a.part != "table":  # the two models chosen with the whole period are only needed for the table
        spec["models"] = {k: v for k, v in spec["models"].items() if k in spec["ensembles"]["four"]}
    a.out.mkdir(parents=True, exist_ok=True)
    PARTS[a.part](Inputs(spec, ROOT), a.out)
    log(f"{a.part} written")
