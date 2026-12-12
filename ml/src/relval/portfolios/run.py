"""``relval portfolios``: every spec of the given catalogs for one source, from stored predictions.

    relval portfolios --catalog main,exploratory --period design --out docs/experiments/results/<snapshot>

What to build comes from the catalogs (``ml/configs/portfolios/main.yaml``, ``exploratory.yaml``);
where the data come from comes from ``ml/configs/portfolios/sources.yaml``: for each source (period
and prediction protocol) the formation months, the data config (panel, standardised market and
static tables, factors) and the config of every prediction run. Inputs pass through the data
schemas only: the sample (``load_sample``: id, date, nyse, M, ff12, roe_wr, debt_at_wr, ret_next),
``RawTables.market`` (id, date, ret, mv) and ``RawTables.static`` (id, sector) as written by
``relval ingest``, the Fama-French factors and the stored test predictions (id, date, block, eps,
M). Trains nothing.

Writes aggregated tables (no firm identifiers) under ``--out`` and the per-seed monthly series and
the weights of the main portfolios under ``data/portfolios/<snapshot>`` (licensed, never committed).
The stored predictions are hashed before and after and must not change. Sources other than
``design`` run only with frozen catalogs and code (``FROZEN.yaml``).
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
from relval.evaluation import portfolios as paper_tables
from relval.evaluation.paper_portfolios import files_digest
from relval.io import read_parquet, to_markdown
from relval.models.runner import load_sample
from relval.portfolios import engine, inference, metrics, returns, signals
from relval.portfolios.spec import Spec, catalog_digest, check_frozen, load_catalog, load_source

PANEL_COLUMNS = ["id", "date", "nyse", "M", "ff12", "roe_wr", "debt_at_wr", "ret_next"]


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ---- inputs --------------------------------------------------------------------------------------
def prediction_sets(raws: list[dict], source: dict) -> dict[str, tuple[str, str, int]]:
    """Signal column -> (config, model name, seed) for every prediction set a catalog needs."""
    configs = source["predictions"]
    out = {}
    for raw in raws:
        for m in raw["models"]:
            for t in raw["targets"]:
                for s in raw["seeds"]:
                    out[signals.column(m["label"], t, int(s))] = (
                        configs[m["label"]],
                        m["prefix"] + t,
                        int(s),
                    )
        for ref in raw.get("references", []) or []:
            for model in ref["models"]:
                for s in ref["seeds"]:
                    out[signals.column(ref["label"], model, int(s))] = (configs[ref["label"]], model, int(s))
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


def load_tables(cfg) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Standardised market and static tables written by ``relval ingest`` (any source adapter)."""
    market, static = (cfg.interim(f"{n}.parquet") for n in ("market", "static"))
    if not market.exists() or not static.exists():
        raise FileNotFoundError(f"run `relval ingest --config {cfg.source_file}` first")
    return read_parquet(market), read_parquet(static)


def build_universe(cfg, frames, first, last, supplement_path: Path | None) -> tuple[engine.Universe, dict]:
    sample = load_sample(cfg)
    market, static = load_tables(cfg)
    max_ret = float(cfg["panel"]["max_monthly_return"])
    keep = (sample["date"] >= first) & (sample["date"] <= last)
    f = sample.loc[keep, PANEL_COLUMNS]
    f = f.rename(columns={"roe_wr": "roe", "debt_at_wr": "debt", "M": "M_sample"})
    f["nyse"] = f["nyse"].fillna(False).astype(bool)
    f = f.merge(static[["id", "sector"]], on="id", how="left")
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

    supplement = None
    if supplement_path is not None:
        supplement = (
            pd.read_parquet(supplement_path)
            if supplement_path.suffix == ".parquet"
            else pd.read_csv(supplement_path)
        )
    hr = returns.holding_returns(market, ids, formation, max_ret, supplement)

    # the panel's ret_next must be the guarded return of t+1 of the market table
    row_h = np.searchsorted(formation.to_numpy(), f["date"].to_numpy())
    mine = hr.original[row_h, col]
    bad = ~np.isclose(np.nan_to_num(mine, nan=-999), f["ret_next"].fillna(-999).to_numpy())
    if bad.any():
        raise ValueError(f"{int(bad.sum())} firm-months: panel ret_next differs from the market table")
    info = {**hr.info, "returns_of_t_plus_1_present": returns.fill_counts(hr, row_h, col)}
    return engine.Universe(f, bounds, formation, holding, ids, col, hr.matrices), info


# ---- running ------------------------------------------------------------------------------------
def run_specs(specs: list[Spec], u: engine.Universe, holdings_for: set[str], headline: int, targets):
    """Per-seed monthly series of every spec, and the weights of ``holdings_for`` (headline seed)."""
    sig_cache: dict = {}
    per_seed, holdings = {}, []
    t0 = time.time()
    for i, sp in enumerate(specs):
        per_seed[sp.spec_id] = {}
        for s in sp.seeds:
            key = (sp.signal, s)
            if key not in sig_cache:
                sig_cache[key] = signals.signal_values(sp.signal, s, u.frame, u.bounds, targets)
            want = sp.spec_id in holdings_for and s == headline
            df, hold = engine.run(sp.construction, sig_cache[key], u, sp.treatment, holdings=want)
            if len(df) and (df.index.min() < u.holding[0] or df.index.max() > u.holding[-1]):
                raise ValueError(f"{sp.spec_id}: holding month outside the period")
            per_seed[sp.spec_id][s] = df
            if hold is not None:
                holdings.append(hold.assign(spec_id=sp.spec_id))
        if (i + 1) % 50 == 0 or i + 1 == len(specs):
            log(f"{i + 1}/{len(specs)} specs ({time.time() - t0:.0f}s)")
    return per_seed, holdings


def spec_metrics(specs, per_seed, factors, decades, search) -> pd.DataFrame:
    rows = []
    for sp in specs:
        series = dict(per_seed[sp.spec_id])
        series["mean of seeds"] = inference.seed_mean(per_seed[sp.spec_id])
        for s, df in series.items():
            for sub, mask in metrics.subsets(df.index, decades, search).items():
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


def main_tests(specs, met, ranges, raw, per_seed, factors, decades, search) -> pd.DataFrame:
    """Holm families 1-3 for every treatment of the main catalog (family 2 only with decades)."""
    mean = met[met["series"] == "mean of seeds"].merge(ranges, on=["spec_id", "subset"], how="left")
    info = pd.DataFrame([sp.row() for sp in specs])
    mean = mean.merge(info, on="spec_id")
    tested = mean[mean["role"] == "test"]
    out = []
    for tr in raw["treatments"]:
        t = tested[tested["treatment"] == tr]
        fams = [t[t["subset"] == "all months"].assign(family="1 Q5-Q1 alpha, all months")]
        if decades:
            fams.append(t[t["subset"].map(metrics.is_decade)].assign(family="2 Q5-Q1 alpha by decade"))
        for fam in fams:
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
                for sub, mask in metrics.subsets(diff.index, decades, search).items():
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
def regression_check(specs, per_seed, met, snap: Path, prefixes: dict[str, str]) -> dict:
    """The "exclude" treatment of the main catalog must reproduce a stored snapshot of
    ``scripts/paper_portfolios.py``: the monthly long-short returns to 6 decimals and the statistics
    of its base variant."""
    old = pd.read_csv(snap / "ls_returns_base.csv", parse_dates=["holding_month"]).set_index("holding_month")
    stats = pd.read_csv(snap / "stats.csv")
    stats = stats[(stats["variant"] == "base") & (stats["subset"] == "all months")]
    max_ret, max_stat, n = 0.0, 0.0, 0
    for sp in specs:
        if sp.catalog != "main" or sp.treatment != "exclude":
            continue
        run_label = sp.signal.run
        model = sp.signal.target if sp.role == "reference" else prefixes[run_label] + sp.signal.target
        for s in sp.seeds:
            colname = f"{run_label}|{model}|{s}|{sp.construction.weighting}"
            new = per_seed[sp.spec_id][s]["ret"]
            ref = old[colname].dropna()
            if not new.index.equals(ref.index):
                raise AssertionError(f"{colname}: holding months differ from {snap.name}")
            max_ret = max(max_ret, float((new.round(6) - ref).abs().max()))
            st = stats[(stats["run"] == run_label) & (stats["model"] == model) & (stats["seed"] == s)
                       & (stats["weighting"] == sp.construction.weighting)]  # fmt: skip
            mine = met[
                (met["spec_id"] == sp.spec_id) & (met["series"] == str(s)) & (met["subset"] == "all months")
            ]
            for k in ("mean", "mean_t", "sharpe", "alpha", "alpha_t", "adj_r2", "info_ratio"):
                max_stat = max(max_stat, abs(float(st[k].iloc[0]) - float(mine[k].iloc[0])))
            n += 1
    if n == 0 or max_ret > 5e-7 or max_stat > 1e-6:
        raise AssertionError(
            f"regression against {snap.name} failed: {n} series, returns {max_ret}, stats {max_stat}"
        )
    return {
        "snapshot": snap.name,
        "series_compared": n,
        "max_abs_diff_returns": max_ret,
        "max_abs_diff_stats": max_stat,
    }


# ---- tables next to the paper ---------------------------------------------------------------------
def paper_layout(
    specs, met, cfg, treatment: str, series: str, run_label: str, targets
) -> dict[str, pd.DataFrame]:
    """Table 3 (value weights) and Table IA.7 (equal weights) layout: ``run_label`` (the paper's
    GBM) and the benchmarks, next to the published values."""
    out = {}
    for w, paper_name in (("vw", "table3"), ("ew", "ia7")):
        perf = {}
        for sp in specs:
            c = sp.construction
            if sp.catalog != "main" or sp.treatment != treatment or c.weighting != w:
                continue
            if sp.role == "test" and sp.signal.run == run_label:
                name = f"ML_{sp.signal.target}"
            elif sp.role == "reference":
                name = sp.signal.target
            else:
                continue
            ser = series if sp.role == "test" else str(sp.seeds[0])
            r = met[(met["spec_id"] == sp.spec_id) & (met["series"] == ser) & (met["subset"] == "all months")]
            perf[name] = r.iloc[0].to_dict()
        order = [f"ML_{t}" for t in targets] + [k for k in perf if not k.startswith("ML_")]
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


def load_paper(cfg, name: str) -> pd.DataFrame | None:
    path = cfg.path("paper_targets") / f"{name}.csv"
    return pd.read_csv(path) if path.exists() else None


def git(root: Path, *args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, cwd=root).stdout.strip()


# ---- entry point ----------------------------------------------------------------------------------
def main(catalogs: list[str], period: str, out: Path, data_out: Path) -> dict:
    source = load_source(period)
    check_frozen(period, catalogs)
    if out.exists() and any(out.iterdir()):
        raise SystemExit(f"{out} exists and is not empty: write a new snapshot instead")
    first, last = (pd.Timestamp(x) + pd.offsets.MonthEnd(0) for x in source["formation"])
    cfg = load_config(source["data_config"])
    root = cfg.root
    search = (
        load_config(source["search_months_config"]).get("experiment.search_months")
        if source.get("search_months_config")
        else None
    )
    decades = bool(source.get("decades", False))
    sup = source.get("returns_supplement")
    supplement_path = (root / sup) if sup else None

    raws, specs, prefixes = {}, [], {}
    for name in catalogs:
        raw, sp = load_catalog(name)
        raws[name] = raw
        specs += sp
        prefixes.update({m["label"]: m["prefix"] for m in raw["models"]})
    targets = tuple(raws[catalogs[0]]["targets"])
    log(f"{len(specs)} specs from {catalogs}, source {period}: formation {first.date()} - {last.date()}")

    sets = prediction_sets(list(raws.values()), source)
    frames, files = load_predictions(sets, first, last)
    digest_before = files_digest(files)
    log(f"{len(sets)} prediction sets, {len(files)} files, sha256 {digest_before[:16]}...")
    u, returns_info = build_universe(cfg, frames, first, last, supplement_path)
    del frames
    log(f"universe: {len(u.frame)} firm-months, {len(u.ids)} firms, {len(u.formation)} formation months")
    log(f"returns of t+1 present: {returns_info['returns_of_t_plus_1_present']}")
    factors = french.load_factors(cfg.path("external"))
    if factors["date"].max() < u.holding[-1]:
        raise SystemExit(f"factors end {factors['date'].max().date()}, before the last holding month")

    headline = int(cfg.headline_seed)
    main_ids = {sp.spec_id for sp in specs if sp.catalog == "main" and sp.role == "test"
                and sp.treatment == raws["main"]["treatments"][0]} if "main" in raws else set()  # fmt: skip
    per_seed, holdings = run_specs(specs, u, main_ids, headline, targets)

    # exact month counts: the Q5-Q1 of every model has every holding month
    n_hold = len(u.holding)
    short = [sp.spec_id for sp in specs if sp.catalog == "main" and sp.role == "test"
             and any(len(d) != n_hold for d in per_seed[sp.spec_id].values())]  # fmt: skip
    if short:
        raise AssertionError(f"main specs without {n_hold} holding months: {short[:5]}")

    log("metrics")
    met = spec_metrics(specs, per_seed, factors, decades, search)
    ranges = seed_ranges(met)
    check = {}
    if "main" in raws and source.get("regression_snapshot"):
        check = regression_check(specs, per_seed, met, root / source["regression_snapshot"], prefixes)
        log(f"regression: {check}")

    out.mkdir(parents=True, exist_ok=True)
    data_out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame([sp.row() for sp in specs]).to_csv(out / "specs.csv", index=False)
    met.to_csv(out / "metrics.csv", index=False, float_format="%.6g")
    if "main" in raws:
        main_specs = [sp for sp in specs if sp.catalog == "main"]
        tests = main_tests(main_specs, met, ranges, raws["main"], per_seed, factors, decades, search)
        tests.to_csv(out / "tests_main.csv", index=False, float_format="%.6g")
        for tr in raws["main"]["treatments"]:
            for ser, tag in (("mean of seeds", "seedmean"), (str(headline), "headline")):
                tabs = paper_layout(main_specs, met, cfg, tr, ser, raws["main"]["paper_run"], targets)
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
        "commit": git(root, "rev-parse", "HEAD"),
        "worktree_clean": not git(root, "status", "--porcelain", "--", "ml", "scripts"),
        "source": period,
        "source_entry": source,
        "formation_months": [str(first.date()), str(last.date())],
        "holding_months": n_hold,
        "catalogs": catalog_digest(catalogs),
        "specs": len(specs),
        "treatments": {k: returns.TREATMENTS[k] for k in raws[catalogs[0]]["treatments"]},
        "returns": returns_info,
        "prediction_sets": len(sets),
        "prediction_files": len(files),
        "predictions_sha256_before": digest_before,
        "predictions_sha256_after": digest_after,
        "regression": check,
        "factor_model": "FF6 (Fama-French 5 factors 2x3 + UMD), Newey-West 3 lags",
        "firm_months": int(len(u.frame)),
        "firms": int(len(u.ids)),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, default=str) + "\n", encoding="utf-8")
    log(f"done: {out}")
    return manifest


# ---- freezing -------------------------------------------------------------------------------------
RULES = [
    "signal of month t (eps of the model whose test block holds the firm-month), held in t+1",
    "NYSE quintile breakpoints; Q5 (highest eps, cheapest) minus Q1",
    "value weights by equity value M of month t; equal weights drop firms below the NYSE 20th size "
    "percentile, computed among NYSE firms with a signal in month t",
    "a firm without a return in a holding month leaves the position; legs renormalised",
    "turnover per leg = sum |w(start of m) - w(end of m-1 after drift)| (buys plus sells)",
    "sector-neutral and by-sector sorts: static.sector (TRBC economic sector in LSEG; FF12 variant), all-firm breakpoints "
    "within the sector, at least 10 firms in the sector-month",
    "tests on the average of the five seed series; FF6 alpha, Newey-West 3 lags; Holm families "
    "(1) Q5-Q1 alphas, (2) by decade, (3) paired M6a - paper GBM; exploratory: BH q",
]


def freeze(catalogs: list[str], snapshot: Path) -> Path:
    """Write FROZEN.yaml from a design snapshot made by the current catalogs and code."""
    import yaml

    from relval.portfolios.spec import code_digest, frozen_file

    if frozen_file().exists():
        raise SystemExit(f"{frozen_file()} exists: the specification is already frozen")
    man = json.loads((snapshot / "manifest.json").read_text(encoding="utf-8"))
    if man.get("source") != "design" or not man.get("worktree_clean"):
        raise SystemExit("freeze from a design snapshot made from committed code (worktree_clean)")
    now = catalog_digest(catalogs)
    if man["catalogs"] != now:
        raise SystemExit("the catalogs changed since the snapshot was made")
    root = load_config(load_source("design")["data_config"]).root
    changed = git(
        root, "diff", "--name-only", man["commit"], "--", "ml/src/relval/portfolios", "ml/configs/portfolios"
    )
    if changed:
        raise SystemExit(f"portfolio code or catalogs changed since the snapshot's commit: {changed}")
    main_raw, _ = load_catalog("main")
    frozen = {
        "frozen_on": time.strftime("%Y-%m-%d"),
        "commit": man["commit"],
        "design_snapshot": snapshot.as_posix(),
        "main_treatment": main_raw["treatments"][0],
        "robustness_treatments": main_raw["treatments"][1:],
        "treatment_definitions": {k: returns.TREATMENTS[k] for k in main_raw["treatments"]},
        "rules": RULES,
        "catalogs": now,
        "code": code_digest(),
        "design_source": man["source_entry"],
        "design_predictions_sha256": man["predictions_sha256_after"],
        "design_holding_months": man["holding_months"],
        "design_specs": man["specs"],
    }
    text = (
        "# Frozen portfolio specification. Sources other than `design` (2020-2025) run only while the\n"
        "# catalogs and the code below hash to these values (relval.portfolios.spec.check_frozen).\n"
        "# Changing either requires a new, documented freeze.\n"
    )
    frozen_file().write_text(
        text + yaml.safe_dump(frozen, sort_keys=False, allow_unicode=True), encoding="utf-8"
    )
    return frozen_file()
