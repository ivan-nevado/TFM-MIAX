"""Private data of the web tool's portfolio simulator: the inputs of the v3 engine, not its results.

    python -m relval.serving.portfolios <folder>          e.g. reports/app_local/portfolios
    python -m relval.serving.portfolios <folder> --universe delisted --label "con empresas deslistadas"

Reads the stored predictions through ``portfolios_v3.run.Inputs`` (trains nothing, refuses anything after
2019-12) and writes, for the tool to run the same engine on demand:

* ``market.npz``        months x firms: market values, returns, accounts, observed multiples, factors
* ``model_<slug>.npz``  mean prediction of the five seeds of each model
* ``shap.npz``          SHAP values by category of the paper's GBM (headline seed), if they are stored
* ``manifest.json``     models, months, universe and the check against the published results

Everything holds licensed data or derives from it: the folder must stay out of the repository and, on AWS,
in the private bucket. The published tables of ``--study`` are the reference: if the tool's numbers do not
match them the export fails (``--no-check`` for another universe, whose study has not been run yet).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

from relval.config import find_root
from relval.evaluation.portfolios import FF6
from relval.features.registry import CATEGORY_OF, CATEGORY_ORDER, FEATURES
from relval.portfolios_v3 import data, engine, interactive
from relval.portfolios_v3.run import Inputs, describe, log

SLUG = {"GBM paper (L2)": "paper", "GBM L1": "l1", "Random forest": "rf", "CatBoost": "cat",
        "GBM tuned (M6a)": "tuned", "GBM + LASSO": "lasso"}  # fmt: skip
STUDY = "docs/experiments/results/carteras_v3_20261230"


def ym(dates) -> np.ndarray:
    d = pd.DatetimeIndex(dates)
    return (d.year * 100 + d.month).to_numpy(np.int32)


def names(root: Path, ids: np.ndarray) -> dict[str, np.ndarray]:
    f = pd.read_parquet(root / "data/processed/firms_lseg.parquet").drop_duplicates("id").set_index("id")
    f = f.reindex(ids)
    return {
        "names": f["name"].fillna(pd.Series(ids, index=ids)).to_numpy(str),
        "tickers": f["ticker"].fillna("").to_numpy(str),
        "sector": f["sector"].fillna("Sin clasificar").to_numpy(str),
    }


def shap_by_category(root: Path, inp: Inputs, seed: int = 20230301) -> dict | None:
    """(targets, categories + base, cells) for the firm-months with a prediction; ``cell`` = t * N + i."""
    folder = root / "data/artifacts/replication/shap"
    if not folder.exists():
        return None
    N, out, last = len(inp.ids), [], pd.Timestamp(inp.spec["last_date"])
    cell = np.flatnonzero(~np.isnan(inp.fund["M"]))
    for t in inp.targets:
        flat = np.full((len(CATEGORY_ORDER) + 1, len(inp.formation) * N), np.nan, np.float32)
        for f in sorted((folder / f"model=ML_{t}/seed={seed}").glob("*.parquet")):
            df = data.read_design(f, ["id", "date", "base_value", *FEATURES], last)
            r, c = inp.formation.get_indexer(df["date"]), pd.Index(inp.ids).get_indexer(df["id"])
            ok = (r >= 0) & (c >= 0)
            at = r[ok] * N + c[ok]
            for k, cat in enumerate(CATEGORY_ORDER):
                flat[k, at] = df[[x for x in FEATURES if CATEGORY_OF[x] == cat]].sum(axis=1).to_numpy()[ok]
            flat[-1, at] = df["base_value"].to_numpy()[ok]
        out.append(flat[:, cell])
    return {"cell": cell, "phi": np.stack(out), "categories": np.array(CATEGORY_ORDER)}


def verify(folder: Path, study: Path, factors: pd.DataFrame, targets) -> dict:
    """Every policy of the study again, from the files the tool reads: largest difference with the
    published table (5 decimals), statistics of the study included."""
    z = np.load(folder / "market.npz")
    months = [pd.Timestamp(f"{str(v)[:4]}-{str(v)[4:]}-01") + pd.offsets.MonthEnd(0) for v in z["formation"]]
    keys = ("ids", "nyse", "mv", "has_ret", "jump", "ret_next", "no_mv_next", "rf_next", "mkt_next")
    m = data.Market(pd.DatetimeIndex(months), **{k: z[k] for k in keys})
    fund, man = (
        {k: z[f"fund_{k}"] for k in "MBASD"},
        json.loads((folder / "manifest.json").read_text("utf-8")),
    )
    sig = {"tv": interactive.median_signal(list(z["y"]), fund, targets, z["usable"])[0]}
    for k in ("four", "six"):
        by = [np.load(folder / f"model_{x}.npz")["yhat"] for x in man[k]]
        sig[k] = interactive.model_signal(
            [np.stack(v) for v in zip(*by, strict=True)], fund, targets, z["usable"]
        )[0]
    table, worst = pd.read_csv(study / "politicas.csv"), 0.0
    table = table[table["signal"].isin(list(sig))]

    def one(r):
        p = engine.with_options(r.policy, weighting=r.weighting, legs=r.legs)
        x = interactive.run(p, m, sig[r.signal])
        got = describe(pd.DataFrame(x.series, index=m.formation + pd.offsets.MonthEnd(1)), factors)
        return max(
            abs(got[c] - getattr(r, c))
            for c in ("mean", "sharpe", "alpha", "alpha_t", "gross_alpha", "turnover", "n_long")
        )

    with ThreadPoolExecutor(6) as pool:
        worst = max(pool.map(one, table.itertuples()))
    return {"portfolios": len(table), "maxDiff": float(f"{worst:.1e}")}


def main(out: Path, label: str, universe: str, study: str, check: bool = True) -> None:
    root = find_root()
    if root in out.resolve().parents and not str(out.resolve().relative_to(root)).startswith(
        ("reports", "data")
    ):
        raise SystemExit(
            "licensed data: write it under reports/ or data/ (ignored by git) or outside the repository"
        )
    spec_file = root / "ml/configs/portfolios_v3/spec.yaml"
    spec = yaml.safe_load(spec_file.read_text(encoding="utf-8"))
    inp = Inputs(spec, root)
    m = inp.market
    out.mkdir(parents=True, exist_ok=True)
    held = pd.DatetimeIndex(inp.formation) + pd.offsets.MonthEnd(1)
    F = inp.factors.set_index("date").reindex(held)[list(FF6)].to_numpy(float)
    np.savez_compressed(
        out / "market.npz", formation=ym(inp.formation), held=ym(held), ids=inp.ids.astype(str), nyse=m.nyse, mv=m.mv,
        has_ret=m.has_ret, jump=m.jump, ret_next=m.ret_next, no_mv_next=m.no_mv_next, rf_next=m.rf_next, mkt_next=m.mkt_next,
        usable=inp.usable, factors=F, y=np.stack(inp.y), **{f"fund_{k}": v for k, v in inp.fund.items()}, **names(root, inp.ids),
    )  # fmt: skip
    log("market written")
    for name in spec["models"]:
        np.savez_compressed(
            out / f"model_{SLUG[name]}.npz", yhat=np.stack([inp.model_mean(name, t) for t in inp.targets])
        )
    log("models written")
    if (s := shap_by_category(root, inp)) is not None:
        np.savez_compressed(out / "shap.npz", **s)
        log("SHAP written")
    after_the_fact = set(spec["ensembles"]["six"]) - set(spec["ensembles"]["four"])
    man = {
        "models": [{"id": SLUG[k], "name": k, "pointInTime": k not in after_the_fact} for k in spec["models"]],
        "four": [SLUG[k] for k in spec["ensembles"]["four"]], "six": [SLUG[k] for k in spec["ensembles"]["six"]],
        "firms": len(inp.ids), "firmMonths": int(inp.usable.sum()), "universe": universe, "label": label,
        "seeds": len(spec["seeds"]), "costBp": spec["cost_bp"], "exported": time.strftime("%Y-%m-%d"),
        "study": study if check else None, "specSha256": hashlib.sha256(spec_file.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "shap": s is not None,
    }  # fmt: skip

    def write() -> None:
        text = json.dumps(man, ensure_ascii=False, indent=1)
        (out / "manifest.json").write_text(text, encoding="utf-8")

    write()
    if check:
        man["check"] = verify(out, root / study, inp.factors, inp.targets)
        log(f"check against {study}: {man['check']}")
        if man["check"]["maxDiff"] > 2e-5:
            (out / "manifest.json").unlink()  # the tool does not open a folder without it
            raise SystemExit("the tool would not reproduce the published portfolios")
        write()
    log(f"written {out}: {sum(f.stat().st_size for f in out.iterdir()) / 1e6:.0f} MB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out", type=Path)
    ap.add_argument("--universe", choices=["survivors", "delisted"], default="survivors")
    ap.add_argument("--label", default="supervivientes de LSEG")
    ap.add_argument("--study", default=STUDY, help="published results the tool must reproduce")
    ap.add_argument(
        "--no-check", action="store_true", help="another universe: nothing published to compare with"
    )
    a = ap.parse_args()
    main(a.out, a.label, a.universe, a.study, not a.no_check)
