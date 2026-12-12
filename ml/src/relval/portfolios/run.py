"""``relval portfolios``: every spec of the given catalogs over one period, from stored predictions.

    relval portfolios --catalog main,exploratory --period design --out docs/experiments/results/<snapshot>

Reads the sample, the raw LSEG market file (returns and equity values), the LSEG statics (TRBC
sector), the Fama-French factors and the stored test predictions; trains nothing. Writes aggregated
tables (no firm identifiers) under ``--out`` and the per-seed monthly series and the weights of the
main portfolios under ``data/portfolios/<snapshot>`` (licensed, never committed). The stored
predictions are hashed before and after and must not change.

The test period (formation January 2020 - November 2025) runs only once the catalogs are frozen
(``ml/configs/portfolios/FROZEN.yaml``) and the 2020-2025 panel and predictions exist.
"""

from __future__ import annotations

import json
import subprocess
import time
from pathlib import Path

import numpy as np
import pandas as pd

from relval.config import load_config
from relval.data import french
from relval.data.lseg import LsegAdapter
from relval.evaluation import portfolios as paper_tables
from relval.evaluation.paper_portfolios import files_digest
from relval.io import to_markdown
from relval.models.runner import load_sample
from relval.portfolios import engine, inference, metrics, signals
from relval.portfolios.spec import PERIODS, TREATMENTS, Spec, catalog_digest, check_frozen, load_catalog
from relval.reporting.compare import load_paper

TARGETS = ("lnm2b", "lnv2a", "lnv2s")
SEARCH_CONFIG = "experiments/e6_gbm_tuned.yaml"
REGRESSION_SNAPSHOT = "docs/experiments/results/portfolios_20261212"


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ---- inputs --------------------------------------------------------------------------------------
def prediction_sets(raws: list[dict]) -> dict[str, tuple[str, str, int]]:
    """Signal column -> (config, model name, seed) for every prediction set a catalog needs."""
    out = {}
    for raw in raws:
        for m in raw["models"]:
            for t in raw["targets"]:
                for s in raw["seeds"]:
                    out[signals.column(m["label"], t, int(s))] = (m["config"], m["prefix"] + t, int(s))
        for ref in raw.get("references", []) or []:
            for model in ref["models"]:
                for s in ref["seeds"]:
                    out[signals.column(ref["label"], model, int(s))] = (ref["config"], model, int(s))
    return out


def load_predictions(sets: dict[str, tuple[str, str, int]], first: pd.Timestamp, last: pd.Timestamp):
    """Stored test predictions, checked: one row per firm-month, a test block, nothing after the
    period's last holding month. Returns ({column: frame of id, date, eps, M}, files read)."""
    last_holding = last + pd.offsets.MonthEnd(1)
    frames, files, cfgs = {}, [], {}
    for colname, (cfg_path, model, seed) in sets.items():
        cfg = cfgs.setdefault(cfg_path, load_config(cfg_path))
        fs = sorted(cfg.predictions_dir(model, seed).rglob("*.parquet"))
        if not fs:
            raise FileNotFoundError(f"no predictions for {model} seed {seed} ({cfg_path})")
        files += fs
        df = pd.concat(
            [pd.read_parquet(f, columns=["id", "date", "block", "eps", "M"]) for f in fs], ignore_index=True
        )
        if df.duplicated(["id", "date"]).any():
            raise ValueError(f"{colname}: more than one prediction for a firm-month")
        if df["block"].isna().any():
            raise ValueError(f"{colname}: prediction without its test block")
        if df["date"].max() > last_holding:
            raise ValueError(f"{colname}: prediction after {last_holding.date()}")
        frames[colname] = df.loc[(df["date"] >= first) & (df["date"] <= last), ["id", "date", "eps", "M"]]
    return frames, files


def build_universe(cfg, frames: dict[str, pd.DataFrame], first, last) -> engine.Universe:
    sample = load_sample(cfg)
    lseg = LsegAdapter(cfg.path("raw") / "lseg").load()
    max_ret = float(cfg["panel"]["max_monthly_return"])
    keep = (sample["date"] >= first) & (sample["date"] <= last)
    f = sample.loc[keep, ["id", "date", "nyse", "M", "ff12", "roe_wr", "debt_at_wr", "ret_next"]]
    f = f.rename(columns={"roe_wr": "roe", "debt_at_wr": "debt", "M": "M_sample"})
    f["nyse"] = f["nyse"].fillna(False).astype(bool)
    f = f.merge(lseg.static[["id", "sector"]].rename(columns={"sector": "trbc"}), on="id", how="left")
    f = f.sort_values(["date", "id"]).reset_index(drop=True)
    key = pd.MultiIndex.from_frame(f[["id", "date"]])

    # equity value M of the predictions (the paper's code weights by it); identical in every set
    m_ref, eps_cols = None, {}
    for colname, df in frames.items():
        idx = key.get_indexer(pd.MultiIndex.from_frame(df[["id", "date"]]))
        if (idx < 0).any():
            raise ValueError(f"{colname}: {int((idx < 0).sum())} predictions outside the sample")
        eps = np.full(len(f), np.nan)
        eps[idx] = df["eps"].to_numpy(dtype=float)
        eps_cols[colname] = eps
        m = np.full(len(f), np.nan)
        m[idx] = df["M"].to_numpy(dtype=float)
        if m_ref is None:
            m_ref = m
        else:
            both = ~np.isnan(m) & ~np.isnan(m_ref)
            if not np.array_equal(m[both], m_ref[both]):
                raise ValueError(f"{colname}: equity value M differs from the other prediction sets")
            m_ref = np.where(np.isnan(m_ref), m, m_ref)
    f = pd.concat([f, pd.DataFrame(eps_cols, index=f.index)], axis=1)
    f["M"] = np.where(np.isnan(m_ref), f["M_sample"].to_numpy(dtype=float), m_ref)

    formation = pd.DatetimeIndex(sorted(f["date"].unique()))
    expected = pd.date_range(first, last, freq="ME")
    if not formation.equals(expected):
        raise ValueError(f"formation months: {len(formation)} in the sample, {len(expected)} expected")
    holding = formation + pd.offsets.MonthEnd(1)
    starts = np.searchsorted(f["date"].to_numpy(), formation.to_numpy(), side="left")
    bounds = list(zip(starts, [*starts[1:], len(f)], strict=True))
    ids = np.array(sorted(f["id"].unique()))
    col = np.searchsorted(ids, f["id"].to_numpy())

    # returns of the holding months: raw LSEG return with the panel's +300% guard ("exclude"), and
    # the same with missing months filled by the change in equity value ("mvfill")
    mk = lseg.market[lseg.market["id"].isin(set(ids))]
    ret = mk.pivot(index="date", columns="id", values="ret").reindex(index=holding, columns=ids)
    mv = mk.pivot(index="date", columns="id", values="mv").reindex(columns=ids)
    mv_now = mv.reindex(holding).to_numpy(dtype=float)
    mv_before = mv.reindex(formation).to_numpy(dtype=float)
    raw = ret.to_numpy(dtype=float)
    guarded = np.where(raw <= max_ret, raw, np.nan)
    with np.errstate(divide="ignore", invalid="ignore"):
        proxy = mv_now / mv_before - 1.0
    proxy = np.where((mv_before > 0) & (proxy <= max_ret), proxy, np.nan)
    returns = {"exclude": guarded, "mvfill": np.where(np.isnan(guarded), proxy, guarded)}

    # the panel's ret_next must be the guarded raw return of t+1 (same check as portfolios_20261212)
    row_h = np.searchsorted(formation.to_numpy(), f["date"].to_numpy())
    mine = guarded[row_h, col]
    bad = ~np.isclose(np.nan_to_num(mine, nan=-999), f["ret_next"].fillna(-999).to_numpy())
    if bad.any():
        raise ValueError(f"{int(bad.sum())} firm-months: panel ret_next differs from the LSEG return")
    return engine.Universe(f, bounds, formation, holding, ids, col, returns)


# ---- running ------------------------------------------------------------------------------------
def run_specs(specs: list[Spec], u: engine.Universe, holdings_for: set[str], headline: int):
    """Per-seed monthly series of every spec, and the weights of ``holdings_for`` (headline seed)."""
    sig_cache: dict = {}
    per_seed, holdings = {}, []
    t0 = time.time()
    for i, sp in enumerate(specs):
        per_seed[sp.spec_id] = {}
        for s in sp.seeds:
            key = (sp.signal, s)
            if key not in sig_cache:
                sig_cache[key] = signals.signal_values(sp.signal, s, u.frame, u.bounds, TARGETS)
            want = sp.spec_id in holdings_for and s == headline
            df, hold = engine.run(sp.construction, sig_cache[key], u, sp.treatment, holdings=want)
            if len(df) and (df.index.min() < u.holding[0] or df.index.max() > u.holding[-1]):
                raise ValueError(f"{sp.spec_id}: holding month outside the period")
            per_seed[sp.spec_id][s] = df
            if hold is not None:
                holdings.append(hold.assign(spec_id=sp.spec_id))
        if (i + 1) % 25 == 0 or i + 1 == len(specs):
            log(f"{i + 1}/{len(specs)} specs ({time.time() - t0:.0f}s)")
    return per_seed, holdings


def spec_metrics(specs, per_seed, factors, period, search) -> pd.DataFrame:
    rows = []
    for sp in specs:
        series = dict(per_seed[sp.spec_id])
        series["mean of seeds"] = inference.seed_mean(per_seed[sp.spec_id])
        for s, df in series.items():
            for sub, mask in metrics.subsets(df.index, period, search).items():
                m = metrics.series_metrics(df[mask], factors, sp.construction.legs)
                rows.append({"spec_id": sp.spec_id, "series": str(s), "subset": sub, **m})
    return pd.DataFrame(rows)


def seed_ranges(met: pd.DataFrame) -> pd.DataFrame:
    per = met[met["series"] != "mean of seeds"]
    g = per.groupby(["spec_id", "subset"])
    return g.agg(
        n_seeds=("series", "nunique"), mean_min=("mean", "min"), mean_max=("mean", "max"),
        alpha_min=("alpha", "min"), alpha_max=("alpha", "max"),
        seeds_alpha_p05=("alpha_p", lambda x: int((x < 0.05).sum())),
    ).reset_index()  # fmt: skip


def main_tests(specs, met, ranges, raw, per_seed, factors, period, search) -> pd.DataFrame:
    """Holm families 1-3 for every treatment of the main catalog."""
    mean = met[met["series"] == "mean of seeds"].merge(ranges, on=["spec_id", "subset"], how="left")
    info = pd.DataFrame([sp.row() for sp in specs])
    mean = mean.merge(info, on="spec_id")
    tested = mean[mean["role"] == "test"]
    out = []
    for tr in raw["treatments"]:
        t = tested[tested["treatment"] == tr]
        fam1 = t[t["subset"] == "all months"].assign(family="1 Q5-Q1 alpha, all months")
        fam2 = t[t["subset"].isin(metrics.DECADES)].assign(family="2 Q5-Q1 alpha by decade")
        for fam in (fam1, fam2):
            fam = fam.copy()
            fam["alpha_p_holm"] = inference.adjust(fam["alpha_p"], "holm").to_numpy()
            out.append(fam)
        # family 3: paired difference a - b on the seed-mean series
        a_run, b_run = raw["paired"]["a"], raw["paired"]["b"]
        rows = []
        for tgt in raw["targets"]:
            for w in raw["weightings"]:
                pick = {}
                for sp in specs:
                    c = sp.construction
                    if (
                        sp.role == "test"
                        and sp.treatment == tr
                        and c.weighting == w
                        and sp.signal.target == tgt
                    ):
                        pick[sp.signal.run] = sp
                a, b = pick[a_run], pick[b_run]
                diff = (
                    inference.seed_mean(per_seed[a.spec_id])["ret"]
                    - inference.seed_mean(per_seed[b.spec_id])["ret"]
                ).dropna()
                per = pd.concat(
                    {s: per_seed[a.spec_id][s]["ret"] - per_seed[b.spec_id][s]["ret"] for s in a.seeds},
                    axis=1,
                ).reindex(diff.index)
                for sub, mask in metrics.subsets(diff.index, period, search).items():
                    d = diff[mask]
                    st = metrics.series_metrics(
                        pd.DataFrame({"ret": d, "gross": d, "turnover": 0.0}), factors, "long_short"
                    )
                    seed_means = per[mask].mean() * 100.0
                    rows.append({
                        "family": "3 paired difference", "treatment": tr, "signal_target": tgt, "weighting": w,
                        "subset": sub, "name": f"{a_run} minus {b_run}", "spec_a": a.spec_id, "spec_b": b.spec_id,
                        **{k: st.get(k, np.nan) for k in metrics.KEYS},
                        "mean_min": float(seed_means.min()), "mean_max": float(seed_means.max()),
                    })  # fmt: skip
        fam3 = pd.DataFrame(rows)
        all3 = fam3["subset"] == "all months"
        fam3.loc[all3, "alpha_p_holm"] = inference.adjust(fam3.loc[all3, "alpha_p"], "holm").to_numpy()
        out.append(fam3)
    return pd.concat(out, ignore_index=True)


def exploratory_tests(specs, met, ranges) -> pd.DataFrame:
    mean = met[(met["series"] == "mean of seeds") & (met["subset"] == "all months")]
    mean = mean.merge(ranges, on=["spec_id", "subset"], how="left")
    info = pd.DataFrame([sp.row() for sp in specs])
    out = mean.merge(info, on="spec_id")
    out["alpha_q_bh"] = inference.adjust(out["alpha_p"], "bh").to_numpy()
    out["mean_q_bh"] = inference.adjust(out["mean_p"], "bh").to_numpy()
    return out


# ---- checks ---------------------------------------------------------------------------------------
def regression_check(specs, per_seed, met, root: Path) -> dict:
    """The "exclude" treatment of the main catalog must reproduce portfolios_20261212: the monthly
    long-short returns to 6 decimals and the statistics of the base variant."""
    snap = root / REGRESSION_SNAPSHOT
    old = pd.read_csv(snap / "ls_returns_base.csv", parse_dates=["holding_month"]).set_index("holding_month")
    stats = pd.read_csv(snap / "stats.csv")
    stats = stats[(stats["variant"] == "base") & (stats["subset"] == "all months")]
    max_ret, max_stat, n = 0.0, 0.0, 0
    for sp in specs:
        if sp.catalog != "main" or sp.treatment != "exclude":
            continue
        run_label = sp.signal.run
        model = sp.signal.target if sp.role == "reference" else _model_name(sp)
        for s in sp.seeds:
            colname = f"{run_label}|{model}|{s}|{sp.construction.weighting}"
            new = per_seed[sp.spec_id][s]["ret"]
            ref = old[colname].dropna()
            if not new.index.equals(ref.index):
                raise AssertionError(f"{colname}: holding months differ from portfolios_20261212")
            max_ret = max(max_ret, float((new.round(6) - ref).abs().max()))
            st = stats[(stats["run"] == run_label) & (stats["model"] == model) & (stats["seed"] == s)
                       & (stats["weighting"] == sp.construction.weighting)]  # fmt: skip
            mine = met[
                (met["spec_id"] == sp.spec_id) & (met["series"] == str(s)) & (met["subset"] == "all months")
            ]
            for k in ("mean", "mean_t", "sharpe", "alpha", "alpha_t", "adj_r2", "info_ratio"):
                max_stat = max(max_stat, abs(float(st[k].iloc[0]) - float(mine[k].iloc[0])))
            n += 1
    if max_ret > 5e-7 or max_stat > 1e-6:
        raise AssertionError(
            f"regression against portfolios_20261212 failed: returns {max_ret}, stats {max_stat}"
        )
    return {"series_compared": n, "max_abs_diff_returns": max_ret, "max_abs_diff_stats": max_stat}


_MODEL_NAMES: dict[str, str] = {}


def _model_name(sp: Spec) -> str:
    return _MODEL_NAMES[sp.signal.run] + sp.signal.target


# ---- tables next to the paper ---------------------------------------------------------------------
def paper_layout(specs, met, cfg, treatment: str, series: str) -> dict[str, pd.DataFrame]:
    """Table 3 (value weights) and Table IA.7 (equal weights) layout: the paper's GBM run and the
    benchmarks, next to the published values."""
    out = {}
    for w, paper_name in (("vw", "table3"), ("ew", "ia7")):
        perf = {}
        for sp in specs:
            c = sp.construction
            if sp.catalog != "main" or sp.treatment != treatment or c.weighting != w:
                continue
            if sp.role == "test" and sp.signal.run == "GBM paper (L2)":
                name = f"ML_{sp.signal.target}"
            elif sp.role == "reference":
                name = sp.signal.target
            else:
                continue
            ser = series if sp.role == "test" else str(sp.seeds[0])
            r = met[(met["spec_id"] == sp.spec_id) & (met["series"] == ser) & (met["subset"] == "all months")]
            perf[name] = r.iloc[0].to_dict()
        order = [f"ML_{t}" for t in TARGETS] + [k for k in perf if not k.startswith("ML_")]
        tab = paper_tables.portfolio_table({k: perf[k] for k in order})
        paper = load_paper(cfg, paper_name)
        if paper is not None:
            p = paper.rename(columns={c: f"{c}_paper" for c in paper.columns if c not in ("panel", "row")})
            tab = tab.merge(p, on=["panel", "row"], how="left")
            cols = ["panel", "row"]
            for k in order:
                cols += [k] + ([f"{k}_paper"] if f"{k}_paper" in tab.columns else [])
            tab = tab[cols]
        out[w] = tab
    return out


# ---- entry point ----------------------------------------------------------------------------------
def main(catalogs: list[str], period: str, out: Path, data_out: Path) -> None:
    check_frozen(period, catalogs)
    if period != "design":
        raise SystemExit("the test period needs the 2020-2025 panel and predictions (not built yet)")
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} exists and is not empty: write a new snapshot instead")
    first, last = PERIODS[period]
    cfg = load_config("replication.yaml")
    root = cfg.root
    search = load_config(SEARCH_CONFIG).get("experiment.search_months")

    raws, specs = {}, []
    for name in catalogs:
        raw, sp = load_catalog(name)
        raws[name] = raw
        specs += sp
        for m in raw["models"]:
            _MODEL_NAMES[m["label"]] = m["prefix"]
    log(f"{len(specs)} specs from {catalogs}")

    sets = prediction_sets(list(raws.values()))
    frames, files = load_predictions(sets, first, last)
    digest_before = files_digest(files)
    log(f"{len(sets)} prediction sets, {len(files)} files, sha256 {digest_before[:16]}...")
    u = build_universe(cfg, frames, first, last)
    del frames
    log(f"universe: {len(u.frame)} firm-months, {len(u.ids)} firms, {len(u.formation)} formation months")
    factors = french.load_factors(cfg.path("external"))

    headline = int(cfg.headline_seed)
    main_ids = {sp.spec_id for sp in specs if sp.catalog == "main" and sp.role == "test"
                and sp.treatment == raws["main"]["treatments"][0]} if "main" in raws else set()  # fmt: skip
    per_seed, holdings = run_specs(specs, u, main_ids, headline)

    # exact month counts: the base Q5-Q1 of every model has every holding month
    n_hold = len(u.holding)
    short = [
        sp.spec_id
        for sp in specs
        if sp.catalog == "main"
        and sp.role == "test"
        and any(len(d) != n_hold for d in per_seed[sp.spec_id].values())
    ]
    if short:
        raise AssertionError(f"main specs without {n_hold} holding months: {short[:5]}")

    log("metrics")
    met = spec_metrics(specs, per_seed, factors, period, search)
    ranges = seed_ranges(met)
    check = regression_check(specs, per_seed, met, root) if "main" in raws and period == "design" else {}
    log(f"regression against portfolios_20261212: {check}")

    out.mkdir(parents=True, exist_ok=True)
    data_out.mkdir(parents=True, exist_ok=True)
    spec_table = pd.DataFrame([sp.row() for sp in specs])
    spec_table.to_csv(out / "specs.csv", index=False)
    met.to_csv(out / "metrics.csv", index=False, float_format="%.6g")
    if "main" in raws:
        main_specs = [sp for sp in specs if sp.catalog == "main"]
        tests = main_tests(main_specs, met, ranges, raws["main"], per_seed, factors, period, search)
        tests.to_csv(out / "tests_main.csv", index=False, float_format="%.6g")
        for tr in raws["main"]["treatments"]:
            for ser, tag in (("mean of seeds", "seedmean"), (str(headline), "headline")):
                tabs = paper_layout(main_specs, met, cfg, tr, ser)
                (out / f"table3_vw_{tr}_{tag}.md").write_text(
                    to_markdown(tabs["vw"]) + "\n", encoding="utf-8"
                )
                (out / f"ia7_ew_{tr}_{tag}.md").write_text(to_markdown(tabs["ew"]) + "\n", encoding="utf-8")
    if "exploratory" in raws:
        ex = exploratory_tests([sp for sp in specs if sp.catalog == "exploratory"], met, ranges)
        ex.to_csv(out / "tests_exploratory.csv", index=False, float_format="%.6g")

    # monthly series: seed means in docs (aggregated), every seed and the weights under data/
    mean_rows, seed_rows = [], []
    for sp in specs:
        mean_rows.append(inference.seed_mean(per_seed[sp.spec_id]).assign(spec_id=sp.spec_id))
        for s, df in per_seed[sp.spec_id].items():
            seed_rows.append(df.assign(spec_id=sp.spec_id, seed=s))
    pd.concat(mean_rows).rename_axis("holding_month").reset_index().to_parquet(
        out / "returns_monthly_seedmean.parquet", index=False
    )
    pd.concat(seed_rows).rename_axis("holding_month").reset_index().to_parquet(
        data_out / "returns_monthly_by_seed.parquet", index=False
    )
    if holdings:
        pd.concat(holdings, ignore_index=True).to_parquet(
            data_out / f"holdings_main_seed{headline}.parquet", index=False
        )

    digest_after = files_digest(files)
    if digest_after != digest_before:
        raise SystemExit("stored predictions changed while running")
    manifest = {
        "commit": subprocess.run(
            ["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=root
        ).stdout.strip(),
        "worktree_clean": not subprocess.run(
            ["git", "status", "--porcelain", "--", "ml", "scripts"], capture_output=True, text=True, cwd=root
        ).stdout.strip(),
        "period": period,
        "formation_months": [str(first.date()), str(last.date())],
        "holding_months": n_hold,
        "catalogs": catalog_digest(catalogs),
        "specs": len(specs),
        "treatments": {k: v for k, v in TREATMENTS.items()},
        "prediction_sets": len(sets),
        "prediction_files": len(files),
        "predictions_sha256_before": digest_before,
        "predictions_sha256_after": digest_after,
        "regression_portfolios_20261212": check,
        "factor_model": "FF6 (Fama-French 5 factors 2x3 + UMD), Newey-West 3 lags",
        "firm_months": int(len(u.frame)),
        "firms": int(len(u.ids)),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    log(f"done: {out}")
