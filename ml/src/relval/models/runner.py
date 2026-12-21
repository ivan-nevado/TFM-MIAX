"""Month-by-month training and out-of-sample prediction for every model.

All models share the same five blocks. The GBM trains on three blocks and uses the fourth for
early stopping; benchmarks need no validation set and are fitted on the four non-test blocks.
Every firm-month gets exactly one out-of-sample prediction per model, written to the master
predictions table (one parquet file per model, seed and year), from which every metric, figure,
portfolio and comparison is computed.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from joblib import Parallel, delayed

from relval.features import clusters
from relval.features.registry import FEATURES
from relval.io import read_parquet, read_partitioned, write_parquet
from relval.models import window
from relval.models.benchmarks import bg, hp, rrv
from relval.models.benchmarks.bl import BL_FEATURES, bl_features, ols_fit_predict
from relval.models.benchmarks.ind import predict_ind
from relval.models.blend import blend_cfg, lasso_design_imputed, lasso_val_test
from relval.models.cart import fit_predict_cart
from relval.models.cb import cb_cfg, fit_predict_catboost
from relval.models.gbm import fit_gbm, gbm_cfg_for
from relval.models.lasso import design_matrix, fit_predict_lasso
from relval.models import nn_pool, rnn
from relval.models.mlp import fit_predict_mlp, mlp_cfg
from relval.models.rf import fit_predict_rf, rf_cfg
from relval.models.xgb import fit_predict_xgboost, xgb_cfg
from relval.models.specs import BASE_MODELS, SPECS, ModelSpec
from relval.splits.blocks import add_blocks, firm_blocks, roles
from relval.targets.multiples import target_values, to_equity_value, valuation_error

PRED_COLUMNS = [
    "model", "target", "id", "date", "block", "seed", "y", "yhat", "M", "Mhat", "eps",
    "n_train", "train_mean_y", "train_mean_M", "best_iteration",
]  # fmt: skip
RESULT_COLUMNS = ["yhat", "n_train", "train_mean_y", "train_mean_M", "best_iteration"]


@dataclass
class MonthResult:
    pred: pd.DataFrame
    shap: pd.DataFrame | None = None
    models: list[dict] = field(default_factory=list)
    parts: pd.DataFrame | None = None  # extension E5: validation and test predictions of the components


def _frame(index, yhat, n_train, mean_y, mean_m, best_iteration=np.nan) -> pd.DataFrame:
    return pd.DataFrame(
        {
            "yhat": yhat,
            "n_train": n_train,
            "train_mean_y": mean_y,
            "train_mean_M": mean_m,
            "best_iteration": best_iteration,
        },
        index=index,
    )


def gbm_inputs(
    spec: ModelSpec, df: pd.DataFrame, fit: np.ndarray, cfg: dict
) -> tuple[pd.DataFrame, list[str], list[str]]:
    """Feature frame, column names and categorical columns of a GBM spec for one month."""
    if spec.features == "bl10":
        return bl_features(df, fit, int(cfg["benchmarks"]["ind_min_firms"])), list(BL_FEATURES), []
    X = df[FEATURES]
    beta_col = spec.options.get("beta_column")
    if beta_col:
        X = X.assign(CAPMbeta=df[beta_col].to_numpy())
    categorical = cfg["gbm"].get("industry_categorical", True) and not spec.options.get(
        "industry_numeric", False
    )
    cols, cat = list(FEATURES), (["industry"] if categorical else [])
    if "cluster" in df.columns:  # extension E3, mode 'add': one more categorical input
        X = X.assign(cluster=df["cluster"].to_numpy())
        cols, cat = [*cols, "cluster"], [*cat, "cluster"]
    return X, cols, cat


def sample_mask(spec: ModelSpec, df: pd.DataFrame, fit: np.ndarray, cfg: dict) -> np.ndarray:
    if spec.sample == "bl":
        return bl_features(df, fit, int(cfg["benchmarks"]["ind_min_firms"])).notna().all(axis=1).to_numpy()
    if spec.sample == "nm":
        return df[FEATURES].notna().all(axis=1).to_numpy()
    return np.ones(len(df), dtype=bool)


def block_seed(seed: int, date: pd.Timestamp, k: int) -> int:
    """LightGBM seed of one model: unique per base seed, month and test block."""
    return (int(seed) + date.year * 100 + date.month) * 10 + k


@dataclass
class GbmBlock:
    model: object  # relval.models.gbm.GbmFit
    X: np.ndarray
    columns: list[str]
    train: np.ndarray  # rows of month t the trees were built on
    test: np.ndarray
    n_history: int = 0  # extra rows from past months (extension E2; 0 in the paper's set-up)


def _history_training_rows(
    spec: ModelSpec, df: pd.DataFrame, k: int, cfg: dict, ctx: dict, y_ref: np.ndarray
) -> tuple[np.ndarray, np.ndarray, np.ndarray | None] | None:
    """Past-month training rows of one test block (extension E2), with the leakage guard applied.

    Returns (X, y, weights or None), or None when the run has no window."""
    hist = ctx.get("history")
    if hist is None or len(hist) == 0:
        return None
    window.check_spec(spec)
    wcfg = window.window_cfg(cfg)
    n_blocks = int(cfg["splits"]["n_blocks"])
    excluded = {k, (k + 1) % n_blocks}  # month t's test and validation blocks (see splits.roles)
    h = hist[window.history_mask(hist, df, excluded, wcfg["leakage_guard"], ctx.get("firm_blocks"))]
    if spec.sample == "listed":
        h = h[h["origen"] == "final"]
    yh = target_values(h, spec.target).to_numpy(dtype=float)
    keep = ~np.isnan(yh) & sample_mask(spec, h, np.ones(len(h), bool), cfg)
    h, yh = h[keep], yh[keep]
    if len(h) == 0:
        return None
    Xh = gbm_inputs(spec, h, np.ones(len(h), bool), cfg)[0].to_numpy(dtype=float)
    Xh[~np.isfinite(Xh)] = np.nan
    date = df["date"].iloc[0]
    if wcfg["align_history_level"] and len(y_ref):
        yh = window.align_levels(yh, h["date"], float(np.median(y_ref)))
    wh = None
    if wcfg["lag_weight_decay"] < 1.0:
        wh = window.lag_weights(h["date"], date, wcfg["lag_weight_decay"])
    return Xh, yh, wh


def fit_gbm_block(
    spec: ModelSpec, df: pd.DataFrame, y: pd.Series, k: int, cfg: dict, seed: int, ctx: dict
) -> GbmBlock | None:
    """Fit the GBM of one test block. Deterministic given (spec, month sample, seed, k, ctx), so
    the explainability stages can rebuild exactly the model behind the stored predictions.

    ``ctx["history"]`` (extension E2) adds past-month training rows; without it the model is
    exactly the paper's."""
    n_blocks = int(cfg["splits"]["n_blocks"])
    train, val, test = roles(df["block"].to_numpy(), k, n_blocks)
    fit = ~test
    yv = y.to_numpy(dtype=float)
    min_train = int(cfg["gbm"]["min_train_rows"])
    Xdf, cols, cat = gbm_inputs(spec, df, fit, cfg)
    mask = ~np.isnan(yv) & sample_mask(spec, df, fit, cfg)
    tr, va, te = train & mask, val & mask, test & mask
    X = Xdf.to_numpy(dtype=float)
    X[~np.isfinite(X)] = np.nan
    bseed = block_seed(seed, df["date"].iloc[0], k)
    if spec.split == "80_20":
        rounds = cfg["gbm"].get("fixed_rounds_80_20", 20)
        tr = tr | va
        if rounds is None or tr.sum() < min_train or te.sum() == 0:
            return None
        model = fit_gbm(
            X[tr],
            yv[tr],
            None,
            None,
            cols,
            gbm_cfg_for(cfg["gbm"], spec.target),
            bseed,
            cat,
            fixed_rounds=int(rounds),
        )
        return GbmBlock(model, X, cols, tr, te)

    X_fit, y_fit, w_fit, n_hist = X[tr], yv[tr], None, 0
    extra = _history_training_rows(spec, df, k, cfg, ctx, yv[tr])
    if extra is not None:
        Xh, yh, wh = extra
        n_hist = len(yh)
        X_fit, y_fit = np.vstack([X_fit, Xh]), np.concatenate([y_fit, yh])
        if wh is not None:
            w_fit = np.concatenate([np.ones(int(tr.sum())), wh])
    if len(y_fit) < min_train or va.sum() < 5 or te.sum() == 0:
        return None
    gcfg = gbm_cfg_for(cfg["gbm"], spec.target)  # extension E6a: per-target hyperparameters (default: paper)
    model = fit_gbm(X_fit, y_fit, X[va], yv[va], cols, gcfg, bseed, cat, w_train=w_fit)
    return GbmBlock(model, X, cols, tr, te, n_hist)


CLUSTER_KINDS = ("gbm", "ind", "bl", "ols_log", "rrv")  # models that use the industry
OFFLINE_KINDS = ("blend", "blend_val")  # extension E5: built by `relval blend`, never trained


def _clustered(spec: ModelSpec, df: pd.DataFrame, fit: np.ndarray, cfg: dict, seed: int) -> pd.DataFrame:
    if spec.kind not in CLUSTER_KINDS:
        raise ValueError(f"clusters are not defined for model {spec.name!r} (kinds {CLUSTER_KINDS})")
    mode = clusters.clusters_cfg(cfg)["mode"]
    if mode == "add" and spec.kind != "gbm":
        raise ValueError("clusters.mode 'add' adds a GBM input: use 'replace' or 'fill' for benchmarks")
    if window.uses_window(cfg):
        raise ValueError("clusters and a training window together are not defined")
    return clusters.with_clusters(df, fit, cfg, seed)


def _run_block(spec: ModelSpec, df: pd.DataFrame, y: pd.Series, k: int, cfg: dict, seed: int, ctx: dict):
    """One test block. Returns (result frame indexed like df, shap frame or None, model dict or None)."""
    n_blocks = int(cfg["splits"]["n_blocks"])
    train, val, test = roles(df["block"].to_numpy(), k, n_blocks)
    fit = ~test
    bench = cfg["benchmarks"]
    yv, m = y.to_numpy(dtype=float), df["M"].to_numpy(dtype=float)
    valid_y = ~np.isnan(yv)
    min_train = int(cfg["gbm"]["min_train_rows"])
    date = df["date"].iloc[0]
    if clusters.uses_clusters(cfg):
        # extension E3: data-driven industry fitted on this block's non-test rows (inputs only)
        df = _clustered(spec, df, fit, cfg, block_seed(seed, date, k))

    if spec.kind == "gbm":
        blk = fit_gbm_block(spec, df, y, k, cfg, seed, ctx)
        if blk is None:
            return None, None, None
        model, X, cols, tr, te = blk.model, blk.X, blk.columns, blk.train, blk.test
        # n_train counts every training row (past months included); the R2oos reference mean stays
        # the mean of month t's training rows, so R2oos is comparable with the paper's set-up.
        res = _frame(
            df.index[te],
            model.predict(X[te]),
            int(tr.sum()) + blk.n_history,
            yv[tr].mean(),
            m[tr].mean(),
            model.best_iteration,
        )
        shap = None
        if ctx.get("want_shap") and spec.options.get("shap"):
            shap = pd.DataFrame(
                model.shap(X[te]).astype(np.float32), columns=[*cols, "base_value"], index=df.index[te]
            )
        saved = None
        if ctx.get("want_models") and spec.options.get("save"):
            saved = {"date": date, "block": k, "best_iteration": model.best_iteration, "n_train": int(tr.sum()),
                     "model_text": model.to_string()}  # fmt: skip
        return res, shap, saved

    if spec.kind in ("bl", "ols_log"):
        feats = bl_features(df, fit, int(bench["ind_min_firms"]))
        complete = feats.notna().all(axis=1).to_numpy() & valid_y
        f, t = fit & complete, test & complete
        if f.sum() <= len(BL_FEATURES) + 1 or t.sum() == 0:
            return None, None, None
        yhat = ols_fit_predict(feats[f].to_numpy(), yv[f], feats[t].to_numpy())
        return _frame(df.index[t], yhat, int(f.sum()), yv[f].mean(), m[f].mean()), None, None

    if spec.kind == "ind":
        pred = predict_ind(df, fit, spec.target, int(bench["ind_min_firms"])).to_numpy(dtype=float)
        t = test & ~np.isnan(pred) & valid_y
        f = fit & valid_y
        if t.sum() == 0:
            return None, None, None
        return _frame(df.index[t], pred[t], int(f.sum()), yv[f].mean(), m[f].mean()), None, None

    if spec.kind == "hp":
        res = hp.predict_hp(df, fit, test, spec.target, ctx.get("tnic_pairs"), int(bench["hp_min_peers"]))
        return (res.assign(best_iteration=np.nan) if len(res) else None), None, None

    if spec.kind == "rrv":
        res = rrv.predict_rrv(df, fit, test, int(bench["rrv_min_firms"]))
        return (res.assign(best_iteration=np.nan) if len(res) else None), None, None

    if spec.kind == "bg":
        res = bg.predict_bg(df, fit, test, list(bench["bg_items"]), list(bench.get("bg_zero_fill") or []))
        return (res.assign(best_iteration=np.nan) if len(res) else None), None, None

    if spec.kind == "lasso_all":  # extension E5: LASSO on every firm, plus the paper's GBM as its partner
        # Both are fitted on the training block; the LASSO penalty is chosen on the validation
        # block. The predictions are the LASSO's; the validation and test predictions of both are
        # kept (``parts``) so that `relval blend` can choose ONE weight per target on validation.
        blk = fit_gbm_block(spec, df, y, k, cfg, seed, ctx)
        if blk is None:
            return None, None, None
        tr, te = blk.train, blk.test
        va = val & valid_y & sample_mask(spec, df, fit, cfg)
        if va.sum() < 5:
            return None, None, None
        Z = lasso_design_imputed(df[[f for f in FEATURES if f != "industry"]].to_numpy(dtype=float),
                                 df["industry"].to_numpy(dtype=float), tr, blend_cfg(cfg)["winsor"])  # fmt: skip
        lasso_va, lasso_te = lasso_val_test(Z, yv, tr, va, te, int(bench["lasso_n_alphas"]))
        gbm_va, gbm_te = blk.model.predict(blk.X[va]), blk.model.predict(blk.X[te])
        ids = df["id"].to_numpy()
        parts = pd.concat([
            pd.DataFrame({"id": ids[va], "date": date, "block": k, "role": "validation", "y": yv[va],
                          "gbm": gbm_va, "lasso": lasso_va}),
            pd.DataFrame({"id": ids[te], "date": date, "block": k, "role": "test", "y": yv[te],
                          "gbm": gbm_te, "lasso": lasso_te}),
        ], ignore_index=True)  # fmt: skip
        res = _frame(df.index[te], lasso_te, int(tr.sum()), yv[tr].mean(), m[tr].mean(), np.nan)
        return res, None, {"parts": parts}

    if spec.kind == "catboost":  # extension E6b: CatBoost, trees chosen on validation
        tr, va, te = train & valid_y, val & valid_y, test & valid_y
        if tr.sum() < min_train or va.sum() < 5 or te.sum() == 0:
            return None, None, None
        Xdf, cols, cat = gbm_inputs(spec, df, fit, cfg)
        X = Xdf.to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        yhat, trees = fit_predict_catboost(X, yv, cols, cat[0] if cat else None, tr, va, te, cb_cfg(cfg),
                                           block_seed(seed, date, k))  # fmt: skip
        return _frame(df.index[te], yhat, int(tr.sum()), yv[tr].mean(), m[tr].mean(), trees), None, None

    if spec.kind == "xgboost":  # extension E7: XGBoost with LightGBM's settings, trees chosen on validation
        tr, va, te = train & valid_y, val & valid_y, test & valid_y
        if tr.sum() < min_train or va.sum() < 5 or te.sum() == 0:
            return None, None, None
        Xdf, cols, cat = gbm_inputs(spec, df, fit, cfg)
        X = Xdf.to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        yhat, trees = fit_predict_xgboost(X, yv, cols, cat[0] if cat else None, tr, va, te, xgb_cfg(cfg),
                                          block_seed(seed, date, k))  # fmt: skip
        return _frame(df.index[te], yhat, int(tr.sum()), yv[tr].mean(), m[tr].mean(), trees), None, None

    if spec.kind in ("mlp", "lstm"):  # extensions E8 / E9: networks, epoch and architecture on validation
        tr, va, te = train & valid_y, val & valid_y, test & valid_y
        if tr.sum() < min_train or va.sum() < 5 or te.sum() == 0:
            return None, None, None
        winsor = blend_cfg(cfg)["winsor"]
        bseed = block_seed(seed, date, k)
        if spec.kind == "mlp":
            Z = lasso_design_imputed(df[rnn.NUMERIC].to_numpy(dtype=float), df["industry"].to_numpy(dtype=float),
                                     tr, winsor)  # fmt: skip
            yhat, _, epoch = fit_predict_mlp(Z, yv, tr, va, te, mlp_cfg(cfg), bseed)
        else:
            rc = rnn.rnn_cfg(cfg)
            Xs, present = rnn.build_sequences(df, ctx.get("seq_history"), rnn.lags(rc))
            yhat, _, epoch = rnn.fit_predict_rnn(Xs, present, df["industry"].to_numpy(dtype=float), yv, tr, va,
                                                 te, rc, winsor, bseed)  # fmt: skip
        return _frame(df.index[te], yhat, int(tr.sum()), yv[tr].mean(), m[tr].mean(), epoch), None, None

    if spec.kind in ("mlp_pool", "lstm_pool"):  # extensions E8b / E9b: tuned networks, many months
        c = cfg["nn_pool"]["params_by_target"][spec.target]
        r = nn_pool.fit_predict_pool(ctx["panel"], date, df["block"].to_numpy(), k, spec.target,
                                     spec.kind.split("_")[0], c, block_seed(seed, date, k),
                                     n_ens=int(cfg["nn_pool"].get("n_ens", 1)), n_blocks=n_blocks)  # fmt: skip
        if r is None:
            return None, None, None
        now = r["now"]  # the R2oos reference mean stays month t's training mean, as in E2
        return _frame(df.index[r["rows"]], r["yhat"], r["n_train"], yv[now].mean(), m[now].mean(),
                      r["steps"]), None, None  # fmt: skip

    if spec.kind in OFFLINE_KINDS:
        raise ValueError(
            f"{spec.name} is an offline blend of stored predictions: run `relval blend`, not train"
        )

    if spec.kind == "rf":  # extension E4: same inputs and blocks as CART, missing values native
        tr, va, te = train & valid_y, val & valid_y, test & valid_y
        if tr.sum() < min_train or va.sum() < 5 or te.sum() == 0:
            return None, None, None
        X = df[FEATURES].to_numpy(dtype=float)
        X[~np.isfinite(X)] = np.nan
        yhat, leaf = fit_predict_rf(X, yv, tr, va, te, rf_cfg(cfg), block_seed(seed, date, k))
        return _frame(df.index[te], yhat, int(tr.sum()), yv[tr].mean(), m[tr].mean(), leaf), None, None

    if spec.kind in ("lasso", "cart"):
        mask = valid_y & sample_mask(spec, df, fit, cfg)
        tr, va, te = train & mask, val & mask, test & mask
        if tr.sum() < min_train or va.sum() < 5 or te.sum() == 0:
            return None, None, None
        if spec.kind == "lasso":
            sub = df[mask]
            Z = design_matrix(sub, FEATURES, tr[mask])
            yhat, extra = fit_predict_lasso(
                Z, yv[mask], tr[mask], va[mask], te[mask], int(bench["lasso_n_alphas"])
            )
        else:
            X = df[FEATURES].to_numpy(dtype=float)
            X[~np.isfinite(X)] = np.nan
            yhat, extra = fit_predict_cart(
                X, yv, tr, va, te, list(bench["cart_depths"]), block_seed(seed, date, k)
            )
        return _frame(df.index[te], yhat, int(tr.sum()), yv[tr].mean(), m[tr].mean(), extra), None, None

    raise ValueError(f"unknown model kind {spec.kind!r}")


def run_month(
    spec: ModelSpec, month: pd.DataFrame, cfg: dict, seed: int, ctx: dict | None = None
) -> MonthResult:
    """Train and predict one model on one monthly cross-section (all five test blocks)."""
    ctx = ctx or {}
    n_blocks = int(cfg["splits"]["n_blocks"])
    # blocks come from the full monthly sample (per firm instead under E2's firm_blocks guard)
    df = add_blocks(month, seed, n_blocks, by_firm=ctx.get("firm_blocks"))
    if spec.sample == "listed":
        df = df[df["origen"] == "final"].reset_index(drop=True)
    y = target_values(df, spec.target)

    results, shaps, models, parts = [], [], [], []
    for k in range(n_blocks):
        res, shap, saved = _run_block(spec, df, y, k, cfg, seed, ctx)
        if res is None or len(res) == 0:
            continue
        results.append(res[RESULT_COLUMNS])
        if shap is not None:
            shaps.append(shap)
        if saved is not None and "parts" in saved:
            parts.append(saved["parts"])
        elif saved is not None:
            models.append(saved)

    if not results:
        return MonthResult(pd.DataFrame(columns=PRED_COLUMNS))
    res = pd.concat(results)
    base = df.loc[res.index]
    pred = pd.DataFrame(
        {
            "model": spec.name, "target": spec.target, "id": base["id"].to_numpy(), "date": base["date"].to_numpy(),
            "block": base["block"].to_numpy(), "seed": int(seed), "y": y.loc[res.index].to_numpy(dtype=float),
            "yhat": res["yhat"].to_numpy(dtype=float), "M": base["M"].to_numpy(dtype=float),
        }
    )  # fmt: skip
    pred["Mhat"] = to_equity_value(pred["yhat"], spec.target, base["B"], base["A"], base["S"], base["D"])
    pred["eps"] = valuation_error(pred["Mhat"], pred["M"])
    for col in ("n_train", "train_mean_y", "train_mean_M", "best_iteration"):
        pred[col] = res[col].to_numpy(dtype=float)
    shap_df = None
    if shaps:
        s = pd.concat(shaps)
        ident = df.loc[s.index, ["id", "date", "block"]].reset_index(drop=True)
        shap_df = pd.concat([ident, s.reset_index(drop=True)], axis=1)
    parts_df = pd.concat(parts, ignore_index=True) if parts else None
    return MonthResult(pred[PRED_COLUMNS], shap_df, models, parts_df)


# ---------------------------------------------------------------------------------------------
# Drivers
# ---------------------------------------------------------------------------------------------
def load_sample(cfg) -> pd.DataFrame:
    """The modelling sample (Table 1, last step)."""
    panel = read_parquet(cfg.panel_path())
    start = pd.Timestamp(cfg["period"]["start"]) + pd.offsets.MonthEnd(0)
    end = pd.Timestamp(cfg["period"]["end"]) + pd.offsets.MonthEnd(0)
    keep = panel["in_sample"] & (panel["date"] >= start) & (panel["date"] <= end)
    return panel[keep].reset_index(drop=True)


def load_predictions(cfg, models: list[str], seed: int | None = None) -> pd.DataFrame:
    seed = cfg.headline_seed if seed is None else seed
    frames = [read_partitioned(cfg.predictions_dir(m, seed)) for m in models]
    frames = [f for f in frames if len(f)]
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=PRED_COLUMNS)


def _mark_unavailable(cfg, model: str, reason: str) -> None:
    path = cfg.artifacts_dir("status") / "unavailable.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    status = json.loads(path.read_text()) if path.exists() else {}
    status[model] = reason
    path.write_text(json.dumps(status, indent=2), encoding="utf-8")


def _context(spec: ModelSpec, cfg, seed: int) -> tuple[dict | None, str]:
    """Per-model context shared by all months. ``None`` means the model cannot run."""
    if spec.kind == "hp":
        if not hp.tnic_available(cfg.path("external")):
            return None, "TNIC similarity data or the gvkey link file is missing (see BLOCKERS.md)"
        return {"tnic": hp.load_tnic(cfg.path("external"), int(cfg["benchmarks"]["hp_n_peers"]))}, ""
    return {}, ""


def train_models(cfg, models: list[str], seeds: list[int] | None = None, years: list[int] | None = None,
                 force: bool = False, log=print) -> dict[str, int]:  # fmt: skip
    """Train the given models. Resumable: a (model, seed, year) with a predictions file is skipped."""
    years = years or cfg.years()
    nn_pool.resolve_params(cfg)  # extensions E8b / E9b: settings chosen by the search
    sample = None
    written: dict[str, int] = {}
    for name in models:
        spec = SPECS[name]
        # the replication trains only its base GBMs on every seed; an experiment lists its seeds on
        # purpose, so every model it trains uses all of them
        every_seed = name in BASE_MODELS or bool(cfg.get("experiment"))
        model_seeds = seeds or (cfg.seeds if every_seed else [cfg.headline_seed])
        for seed in model_seeds:
            out_dir = cfg.predictions_dir(name, seed)
            pending = [y for y in years if force or not (out_dir / f"year={y}.parquet").exists()]
            if not pending:
                continue
            ctx_all, reason = _context(spec, cfg, seed)
            if ctx_all is None:
                _mark_unavailable(cfg, name, reason)
                log(f"[skip] {name}: {reason}")
                break
            if sample is None:
                sample = load_sample(cfg)
            headline = seed == cfg.headline_seed
            base_ctx = {
                "want_shap": headline and bool(cfg["gbm"].get("save_shap", True)),
                "want_models": headline and bool(cfg["gbm"].get("save_models", True)),
            }
            # ---- extension E2: training window and firm-level blocks (no-ops for the paper) ----
            wcfg = window.window_cfg(cfg.data)
            if window.uses_firm_blocks(cfg.data):
                base_ctx["firm_blocks"] = firm_blocks(sample["id"], seed, int(cfg["splits"]["n_blocks"]))
            by_date: dict = {}
            if wcfg["months"] > 1:
                window.check_spec(spec)
                hist_cols = window.history_columns(sample.columns)
                by_date = {d: g[hist_cols] for d, g in sample.groupby("date", sort=True)}
            if spec.kind in ("mlp_pool", "lstm_pool"):  # the whole sample as shared arrays
                base_ctx["panel"] = nn_pool.build_panel(sample, [spec.target])
            # ---- extension E9: past months of the INPUTS only, at the lags of the sequence ----
            seq_by_date: dict = {}
            seq_lags: list[int] = []
            if spec.kind == "lstm":
                seq_lags = [lag for lag in rnn.lags(rnn.rnn_cfg(cfg.data)) if lag > 0]
                seq_by_date = {
                    d: g[rnn.history_columns()].astype({c: "float32" for c in rnn.NUMERIC})
                    for d, g in sample.groupby("date", sort=True)
                }
            part = sample[sample["date"].dt.year.isin(pending)]

            def tasks(part=part, ctx_all=ctx_all, base_ctx=base_ctx, spec=spec, seed=seed, by_date=by_date,
                      n_months=wcfg["months"], seq_by_date=seq_by_date, seq_lags=seq_lags):  # fmt: skip
                for date, month in part.groupby("date", sort=True):
                    ctx = dict(base_ctx)
                    if "tnic" in ctx_all:
                        ctx["tnic_pairs"] = ctx_all["tnic"].get(date.year - 1)
                    if by_date:
                        ctx["history"] = window.history_for(by_date, date, n_months)
                    if seq_lags:
                        ctx["seq_history"] = {
                            lag: seq_by_date.get(date - pd.offsets.MonthEnd(lag)) for lag in seq_lags
                        }
                    yield delayed(run_month)(spec, month, cfg.data, seed, ctx)

            results: list[MonthResult] = Parallel(n_jobs=cfg.n_jobs)(tasks())
            n_rows = 0
            for year in pending:
                preds = [
                    r.pred
                    for r in results
                    if len(r.pred) and pd.Timestamp(r.pred["date"].iloc[0]).year == year
                ]
                pred = pd.concat(preds, ignore_index=True) if preds else pd.DataFrame(columns=PRED_COLUMNS)
                shaps = [
                    r.shap for r in results if r.shap is not None and r.shap["date"].iloc[0].year == year
                ]
                mods = [m for r in results for m in r.models if m["date"].year == year]
                parts = [
                    r.parts for r in results if r.parts is not None and r.parts["date"].iloc[0].year == year
                ]
                if parts:  # extension E5: component predictions for `relval blend`
                    write_parquet(
                        pd.concat(parts, ignore_index=True),
                        cfg.artifacts_dir("blend_parts", name, seed) / f"year={year}.parquet",
                    )
                if shaps:
                    write_parquet(
                        pd.concat(shaps, ignore_index=True),
                        cfg.artifacts_dir("shap", name, seed) / f"year={year}.parquet",
                    )
                if mods:
                    write_parquet(
                        pd.DataFrame(mods), cfg.artifacts_dir("models", name, seed) / f"year={year}.parquet"
                    )
                write_parquet(pred, out_dir / f"year={year}.parquet")  # written last: marks the year as done
                n_rows += len(pred)
            written[f"{name}|{seed}"] = n_rows
            log(f"[done] {name} seed={seed} years={pending[0]}-{pending[-1]} rows={n_rows:,}")
    return written
