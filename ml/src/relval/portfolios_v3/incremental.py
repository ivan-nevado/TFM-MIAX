"""What the AI adds to Traditional Value, multiple by multiple, with the v3 engine unchanged.

    python -m relval.portfolios_v3.incremental --out docs/experiments/results/carteras_valor_ia_20261230

Signals, tests and corrections were fixed in docs/experiments/carteras_valor_ia_especificacion_20261230.md
before any of these returns was computed. Monthly series are written under data/ (never committed).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

from relval.evaluation.portfolios import FF6
from relval.portfolios.inference import adjust
from relval.portfolios_v3 import data
from relval.portfolios_v3.run import Book, Inputs, W, causality_check, describe, log, stats

ROOT = Path(__file__).resolve().parents[4]
SPEC = ROOT / "ml/configs/portfolios_v3/spec.yaml"
DOC = ROOT / "docs/experiments/carteras_valor_ia_especificacion_20261230.md"
V3 = ROOT / "docs/experiments/results/carteras_v3_20261230"
ALL = "combinado"
MULTIPLES = {"lnm2b": "M/B", "lnv2a": "V/A", "lnv2s": "V/S"}
POLICY = {"A": "mensual", "C": "banda 20/40", "D": "valoracion"}
FAMILIES = {"I": "holm", "II": "bh", "III": "holm"}
SEEN = {("I", ALL), ("II", ALL), ("III", "IA")}  # known or deducible before the specification


def signals(inp: Inputs, original: bool = True) -> dict[tuple[str, str], data.Signal]:
    """(kind, multiple) -> signal; kinds: IA (four models), TV (monthly median), GBM (the paper's model)."""
    out = {("IA", ALL): inp.ensemble("four"), ("TV", ALL): inp.traditional()}
    labels = inp.spec["ensembles"]["four"]
    for t, y in zip(inp.targets, inp.y, strict=True):
        median = np.where(np.isnan(y), np.nan, np.nanmedian(y, axis=1, keepdims=True))
        yhat = {"IA": np.mean([inp.model_mean(m, t) for m in labels], axis=0), "TV": median}
        if original:
            yhat["GBM"] = inp.model_mean("GBM paper (L2)", t)
        for kind, v in yhat.items():
            out[kind, t] = inp.signal([v], targets=[t], min_multiples=1)
    scored = {k: ~np.isnan(s.score) for k, s in out.items()}
    if any((v != scored["IA", ALL]).any() for v in scored.values()):
        raise AssertionError("the signals do not cover the same firm-months")
    return out


def contrasts(ret: dict) -> list[dict]:
    """The 26 tests, from net monthly returns keyed (kind, multiple, policy, weighting)."""
    out = []
    names = [*MULTIPLES, ALL]

    def add(family, name, policy, w, x):
        out.append({"family": family, "test": name, "policy": POLICY[policy], "weighting": w,
                    "known_before": (family, name) in SEEN, "x": x})  # fmt: skip

    for w in W:
        for k in names:
            add("I", k, "A", w, ret["IA", k, "A", w] - ret["TV", k, "A", w])
            for p in ("C", "D"):
                if (k, p) != (ALL, "D"):  # already a main test of v3
                    add("II", k, p, w, ret["IA", k, p, w] - ret["TV", k, p, w])
        for kind in ("IA", "TV"):
            single = sum(ret[kind, k, "A", w] for k in MULTIPLES) / len(MULTIPLES)
            add("III", kind, "A", w, ret[kind, ALL, "A", w] - single)
    return out


def decomposition(ret: dict, policy: str, w: str) -> dict[str, dict[str, pd.Series]]:
    """AI + combining + management = AI combined under ``policy`` minus the average single-multiple
    Traditional Value managed monthly. The split depends on what is changed first: both orders."""

    def single(kind):
        return sum(ret[kind, k, "A", w] for k in MULTIPLES) / len(MULTIPLES)

    ia, tv = ret["IA", ALL, "A", w], ret["TV", ALL, "A", w]
    last = ret["IA", ALL, policy, w] - ia
    total = ret["IA", ALL, policy, w] - single("TV")
    return {
        "primero IA": {"IA": single("IA") - single("TV"), "combinar": ia - single("IA"), "gestion": last, "total": total},
        "primero combinar": {"IA": ia - tv, "combinar": tv - single("TV"), "gestion": last, "total": total},
    }  # fmt: skip


def main(out: Path, v3: Path = V3) -> None:
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} is not empty: write a new snapshot")

    def git(*a):
        return subprocess.run(
            ["git", *a], cwd=ROOT, capture_output=True, text=True, check=True
        ).stdout.strip()

    dirty = git("status", "--porcelain", "--", "ml/src", "ml/configs", str(DOC))
    if dirty:
        raise SystemExit(f"commit the specification and the code before running:\n{dirty}")
    spec = yaml.safe_load(SPEC.read_text(encoding="utf-8"))
    spec["models"] = {k: v for k, v in spec["models"].items() if k in spec["ensembles"]["four"]}
    inp = Inputs(spec, ROOT)
    F, sig, b = inp.factors, signals(inp), Book(inp.market)
    causal = causality_check(inp, sig["TV", "lnm2b"], names=("A", "C", "D"))
    if causal["max_abs_weight_change"] > 1e-12:
        raise AssertionError(causal)

    frames, rows = {}, []
    for (kind, k), s in sig.items():
        for w in W:
            for p in POLICY if kind != "GBM" else "A":
                df = b.run(f"{kind}|{k}", s, p, w)
                frames[kind, k, p, w] = df
                rows.append({"signal": kind, "multiple": k, "policy": POLICY[p], "weighting": w,
                             "gross_alpha_t": stats(df["gross"], F)["alpha_t"], **describe(df, F)})  # fmt: skip
    ret = {k: v["ret"] for k, v in frames.items()}
    # the combined signals are the portfolios already published
    old = pd.read_csv(v3 / "politicas.csv").set_index(["signal", "policy", "weighting", "legs"])["alpha"]
    pol = pd.DataFrame(rows)
    for r in pol[(pol["multiple"] == ALL)].itertuples():
        code = next(c for c, n in POLICY.items() if n == r.policy)
        ref = old[{"IA": "four", "TV": "tv"}[r.signal], code, r.weighting, "ls"]
        if abs(ref - r.alpha) > 1e-5:
            raise AssertionError(f"{r.signal} {r.policy} {r.weighting}: {r.alpha} against published {ref}")
    log("portfolios done; combined ones equal to the published")

    tests = contrasts(ret)
    t = pd.DataFrame([{k: v for k, v in c.items() if k != "x"} | stats(c["x"], F) for c in tests])
    for f, how in FAMILIES.items():
        sel = t["family"] == f
        t.loc[sel, "p_adjusted"] = adjust(t.loc[sel, "alpha_p"], how)
    first = pd.read_csv(v3 / "contrastes.csv")["alpha_p"]
    t["p_holm_60"] = (
        adjust(pd.concat([t["alpha_p"], first], ignore_index=True), "holm").iloc[: len(t)].to_numpy()
    )

    # robustness of family I: same test, one thing changed
    rob = []
    for w in W:
        for k in (*MULTIPLES, ALL):
            ia, tv = sig["IA", k], sig["TV", k]

            def diff(tag="", lag=False, ia=ia, tv=tv, w=w, k=k, **kw):
                pair = [(ia.lagged(), tv.lagged()), (ia, tv)][not lag]
                key = "lag|" if lag else ""
                x, y = (
                    b.run(f"{key}{n}|{k}", s, "A", w, tag=tag, **kw)["ret"]
                    for n, s in zip(("IA", "TV"), pair, strict=True)
                )
                return x - y  # fmt: skip

            base = ret["IA", k, "A", w] - ret["TV", k, "A", w]
            other = F.merge(ret["TV", k, "A", w].rename("tv").rename_axis("date").reset_index(), on="date")
            variants = {
                "base": (base, F, FF6), "coste 0 pb": (diff("c0", cost_bp=0.0), F, FF6),
                "coste 50 pb": (diff("c50", cost_bp=50.0), F, FF6), "senal retrasada un mes": (diff(lag=True), F, FF6),
                "FF6 + reversion": (base, F, (*FF6, "strev")),
                "IA controlando por FF6 y Traditional Value": (ret["IA", k, "A", w], other, (*FF6, "tv")),
            }  # fmt: skip
            variants |= {f"{y}-{y + 9}": (base[(base.index.year >= y) & (base.index.year < y + 10)], F, FF6)
                         for y in (1990, 2000, 2010)}  # fmt: skip
            for v, (x, factors, names) in variants.items():
                rob.append({"variant": v, "multiple": k, "weighting": w, **stats(x, factors, tuple(names))})
    dec = [
        {"weighting": w, "policy": POLICY[p], "order": o, "effect": e, **stats(x, F)}
        for w in W for p in POLICY for o, parts in decomposition(ret, p, w).items() for e, x in parts.items()
    ]  # fmt: skip

    out.mkdir(parents=True, exist_ok=True)
    pol.round(5).to_csv(out / "carteras.csv", index=False)
    t.round(6).to_csv(out / "contrastes.csv", index=False)
    pd.DataFrame(rob).round(5).to_csv(out / "robustez.csv", index=False)
    pd.DataFrame(dec).round(5).to_csv(out / "descomposicion.csv", index=False)
    private = ROOT / "data/portfolios" / out.name
    private.mkdir(parents=True, exist_ok=True)
    pd.DataFrame({"|".join(k): v for k, v in ret.items()}).to_csv(private / "retornos_mensuales_netos.csv")
    man = {
        "specification": DOC.relative_to(ROOT).as_posix(), "commit": git("rev-parse", "HEAD"),
        "specification_committed": git("log", "-1", "--format=%h %cI", "--", str(DOC)),
        "sha256_specification": hashlib.sha256(DOC.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "tests": t.groupby("family").size().to_dict(), "tests_v3_total": len(t) + len(first), "causality": causal,
        "firm_months_scored_by_every_signal": int((~np.isnan(sig["IA", ALL].score)).sum()), "holding_months": len(inp.formation),
    }  # fmt: skip
    (out / "manifest.json").write_text(json.dumps(man, indent=2), encoding="utf-8", newline="\n")
    log(f"written {out}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument(
        "--v3", type=Path, default=V3, help="folder written by portfolios_v3.run on the same panel"
    )
    a = ap.parse_args()
    main(a.out, a.v3)
