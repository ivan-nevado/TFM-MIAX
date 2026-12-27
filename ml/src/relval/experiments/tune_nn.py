"""Search of the networks' hyperparameters on validation blocks (extensions E8b and E9b).

Same budget and months as the GBM's search (E6a, ``tune.py``): 32 configurations, the 36 months fixed
in the config, the five blocks and the three targets; score = mean over months of the monthly
validation med(|eps|). The test block is never predicted. Configuration 0 is the one-month network
of E8 / E9 in this code's terms; the others are random draws of ``tuning.space``.

Run with ``relval tune`` (it comes here when ``tuning.model`` is ``mlp`` or ``lstm``). Results are
written month by month, so an interrupted search resumes. Outputs in ``reports/<run>/``:
``tuning_month_<yyyy-mm>.csv``, ``tuning_summary.csv|md`` and ``chosen.yaml``.
"""

from __future__ import annotations

import time

import numpy as np
import pandas as pd
import yaml
from joblib import Parallel, delayed

from relval.io import write_table
from relval.models.nn_pool import build_panel, fit_predict_pool
from relval.models.runner import block_seed, load_sample
from relval.splits.blocks import add_blocks
from relval.targets.multiples import to_equity_value, valuation_error

BASE = {
    "mlp": {"window": 1, "hidden": 64, "layers": 2, "dropout": 0.1, "weight_decay": 0.001, "lr": 0.001,
            "batch_size": 64, "loss": "l2", "scale": "winsor", "layer_norm": False, "align": False,
            "decay": 1.0, "finetune": False},
    "lstm": {"window": 1, "hidden": 32, "dropout": 0.2, "weight_decay": 0.001, "lr": 0.001,
             "batch_size": 64, "loss": "l2", "scale": "winsor", "layer_norm": False, "align": False,
             "decay": 1.0, "finetune": False, "cell": "lstm", "steps": 8, "skip": False},
}  # fmt: skip


def sample_configs(kind: str, n: int, seed: int, space: dict) -> list[dict]:
    """Configuration 0 plus ``n - 1`` distinct random draws (reproducible)."""
    if set(space) != set(BASE[kind]):
        raise ValueError(f"tuning.space must define exactly {sorted(BASE[kind])}")
    rng = np.random.default_rng(seed)
    configs = [dict(BASE[kind])]
    while len(configs) < n:
        c = {k: v[int(rng.integers(len(v)))] for k, v in space.items()}
        if c not in configs:
            configs.append(c)
    return configs


def evaluate(panel, month: pd.DataFrame, target: str, kind: str, ci: int, c: dict, seed: int, n_blocks: int):
    """Validation score of one configuration on one month and target (the five blocks pooled)."""
    t0 = time.time()
    df = add_blocks(month, seed, n_blocks)
    date = df["date"].iloc[0]
    yhat = np.full(len(df), np.nan)
    for k in range(n_blocks):
        r = fit_predict_pool(panel, date, df["block"].to_numpy(), k, target, kind, c,
                             block_seed(seed, date, k), role="val", n_blocks=n_blocks)  # fmt: skip
        if r is not None:
            yhat[r["rows"]] = r["yhat"]
    ok = ~np.isnan(yhat)
    d = df[ok]
    mhat = np.asarray(to_equity_value(pd.Series(yhat[ok]), target, d["B"].to_numpy(), d["A"].to_numpy(),
                                      d["S"].to_numpy(), d["D"].to_numpy()), float)  # fmt: skip
    eps = valuation_error(mhat, d["M"].to_numpy(dtype=float))
    return {"config": ci, "target": target, "date": date, "n_val": int(ok.sum()),
            "val_med_abs_eps": float(np.median(np.abs(eps))), "seconds": time.time() - t0}  # fmt: skip


def run(cfg, log=print, part: tuple[int, int] | None = None, summarize_only: bool = False) -> dict:
    tc = cfg["tuning"]
    kind, targets = tc["model"], list(tc["targets"])
    configs = sample_configs(kind, int(tc["n_configs"]), int(tc["seed"]), tc["space"])
    months = [pd.Timestamp(m) + pd.offsets.MonthEnd(0) for m in tc["months"]]
    out = cfg.path("reports") / cfg.run_name
    out.mkdir(parents=True, exist_ok=True)
    files = {d: out / f"tuning_month_{d:%Y-%m}.csv" for d in months}
    if not summarize_only:
        todo = [d for d in (months[part[0] :: part[1]] if part else months) if not files[d].exists()]
        sample = load_sample(cfg)
        panel = build_panel(sample, targets)
        n_blocks = int(cfg["splits"]["n_blocks"])
        cols = ["id", "date", "B", "A", "S", "D", "M"]
        for d in todo:
            t0 = time.time()
            month = sample.loc[sample["date"] == d, cols]
            rows = Parallel(n_jobs=cfg.n_jobs)(
                delayed(evaluate)(panel, month, t, kind, ci, c, cfg.headline_seed, n_blocks)
                for ci, c in enumerate(configs) for t in targets
            )  # fmt: skip
            pd.DataFrame(rows).to_csv(files[d], index=False)
            log(f"[tune] {kind} {d:%Y-%m}: {len(rows)} scores in {(time.time() - t0) / 60:.1f} min")
    missing = [f"{d:%Y-%m}" for d, f in files.items() if not f.exists()]
    if missing:
        if summarize_only:
            raise SystemExit(f"search incomplete, missing months: {missing}")
        return {"months_missing": len(missing)}
    res = pd.concat([pd.read_csv(f) for f in files.values()], ignore_index=True)
    return summarize(res, configs, out, log)


def summarize(res: pd.DataFrame, configs: list[dict], out, log=print) -> dict:
    s = res.groupby(["target", "config"]).agg(
        val_med_abs_eps=("val_med_abs_eps", "mean"), months=("date", "nunique"), seconds=("seconds", "mean")
    ).reset_index()  # fmt: skip
    base = s[s["config"] == 0].set_index("target")["val_med_abs_eps"]
    s["delta_vs_config0"] = s["val_med_abs_eps"] - s["target"].map(base)
    s["rank"] = s.groupby("target")["val_med_abs_eps"].rank(method="first").astype(int)
    s = s.merge(pd.DataFrame(configs).reset_index(names="config"), on="config").sort_values(
        ["target", "rank"]
    )
    write_table(s, out, "tuning_summary", ".4f")
    best = s[s["rank"] == 1].set_index("target")["config"]
    chosen = {t: {"config": int(i), **configs[int(i)]} for t, i in best.items()}
    (out / "chosen.yaml").write_text(
        "# Chosen on the validation blocks of the search months (relval tune). Copied into a new\n"
        "# experiment file as nn_pool.params_by_target; an experiment that has run is never edited.\n"
        + yaml.safe_dump({"nn_pool": {"params_by_target": chosen}}, sort_keys=False),
        encoding="utf-8",
    )
    for t, g in s[s["rank"] == 1].groupby("target"):
        log(f"[tune] {t}: config {int(g.config.iloc[0])} val med|eps| {g.val_med_abs_eps.iloc[0]:.4f} "
            f"({g.delta_vs_config0.iloc[0]:+.4f} vs one-month network)")  # fmt: skip
    return {"rows": len(res), "configs": len(configs)}
