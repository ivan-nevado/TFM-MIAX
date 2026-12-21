"""Tuned neural networks trained on many months (extensions E8b, dense, and E9b, recurrent).

E8 and E9 gave the networks one month (~700 firms) and settings fixed beforehand. Here the training
window (1 to 60 months), the architecture and the training settings are hyperparameters, chosen on
validation blocks with the same budget and months as the tuned GBM (``experiments/tune_nn.py``).

The protocol does not change: month t is split into the paper's five blocks, only its test block is
predicted and early stopping uses only its validation block. Past months add training rows.

Leakage guard (E2's ``exclude_test_firms``): no past row of a firm that is in month t's test or
validation block is a training row, so a network cannot recognise the firm it values. The recurrent
network reads a firm's own past INPUTS, as in E9; past targets and prices are never inputs.

Every statistic of the inputs (quantiles, medians, means) comes from the training rows.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from relval.features.registry import FEATURES
from relval.targets.multiples import target_values

NUMERIC = [f for f in FEATURES if f != "industry"]
MAX_STEPS, STRIDE = 12, 3  # longest sequence: 12 quarterly steps
N_IND = 50  # Fama-French 49 plus "missing" (code 0)
BUDGET = {"max_steps": 3000, "eval_every": 50, "patience": 10}  # optimiser steps, not epochs


@dataclass
class Panel:
    """The sample as arrays sorted by month and firm (shared by every worker process)."""

    X: np.ndarray  # (N, 96) numeric inputs, NaN where missing
    ind: np.ndarray  # (N,) industry code, 0 = missing
    firm: np.ndarray  # (N,) firm code
    month: np.ndarray  # (N,) months since year 0
    y: dict  # target -> (N,)
    hist: np.ndarray  # (N, MAX_STEPS) row of the same firm 0, 3, 6... months back, -1 if none
    ids: np.ndarray  # firm code -> id

    def bounds(self, first: int, last: int) -> tuple[int, int]:
        return int(np.searchsorted(self.month, first, "left")), int(
            np.searchsorted(self.month, last, "right")
        )


def month_code(date) -> int:
    d = pd.Timestamp(date)
    return d.year * 12 + d.month


def build_panel(sample: pd.DataFrame, targets) -> Panel:
    s = sample.sort_values(["date", "id"], kind="stable").reset_index(drop=True)
    d = pd.DatetimeIndex(s["date"])
    month = (d.year * 12 + d.month).to_numpy().astype(np.int32)
    ids, firm = np.unique(s["id"].astype(str).to_numpy(), return_inverse=True)
    X = s[NUMERIC].to_numpy(dtype=np.float32)
    X[~np.isfinite(X)] = np.nan
    ind = s["industry"].to_numpy(dtype=float)
    rows = pd.Series(np.arange(len(s)), index=month.astype(np.int64) * 1_000_000 + firm)
    hist = np.stack([
        rows.reindex((month.astype(np.int64) - STRIDE * k) * 1_000_000 + firm).fillna(-1).to_numpy()
        for k in range(MAX_STEPS)
    ], axis=1).astype(np.int32)  # fmt: skip
    y = {t: target_values(s, t).to_numpy(dtype=np.float32) for t in targets}
    return Panel(
        X, np.where(np.isfinite(ind), ind, 0).astype(np.int64), firm.astype(np.int32), month, y, hist, ids
    )


def resolve_params(cfg) -> None:
    """Fill ``nn_pool.params_by_target`` from the search named in ``nn_pool.params_from`` (its
    ``chosen.yaml``), so that search and training can be chained without editing a config. The values
    used end up in the run's manifest, which stores the config."""
    import yaml

    block = cfg.data.get("nn_pool") or {}
    if "params_by_target" in block or "params_from" not in block:
        return
    f = cfg.path("reports") / block["params_from"] / "chosen.yaml"
    if not f.exists():
        raise SystemExit(f"{f} not found: run the search {block['params_from']} first")
    block["params_by_target"] = yaml.safe_load(f.read_text(encoding="utf-8"))["nn_pool"]["params_by_target"]


# ---- inputs -----------------------------------------------------------------------------------
def scale_inputs(X: np.ndarray, fit: np.ndarray, how: str) -> np.ndarray:
    """Gap-free inputs plus one missing indicator per input with gaps. ``winsor``: clip at the 1st/99th
    percentiles and standardise; ``rank``: percentile among the training rows, in [-1, 1]."""
    A = X[fit]
    gaps = np.isnan(X)
    keep = gaps[fit].any(axis=0) & ~gaps[fit].all(axis=0)
    out = np.zeros(X.shape, dtype=np.float32)  # 0 = the training median (rank) or mean (winsor)
    for j in range(X.shape[1]):
        ref = np.sort(A[~np.isnan(A[:, j]), j])
        if len(ref) == 0 or ref[0] == ref[-1]:
            continue
        ok = ~gaps[:, j]
        if how == "rank":
            pos = np.searchsorted(ref, X[ok, j], "left") + np.searchsorted(ref, X[ok, j], "right")
            out[ok, j] = pos / len(ref) - 1.0
        else:
            lo, hi, med = (
                ref[int(0.01 * (len(ref) - 1))],
                ref[int(np.ceil(0.99 * (len(ref) - 1)))],
                ref[len(ref) // 2],
            )
            v = np.where(ok, np.clip(X[:, j], lo, hi), med)
            sd = v[fit].std()
            if sd > 0:
                out[:, j] = (v - v[fit].mean()) / sd
    return np.concatenate([out, gaps[:, keep].astype(np.float32)], axis=1)


# ---- networks ---------------------------------------------------------------------------------
def make_net(kind: str, f_in: int, c: dict):
    import torch
    import torch.nn as nn

    def dense(d: int, layers: int, width: int) -> nn.Sequential:
        mods: list = []
        for _ in range(layers):
            mods.append(nn.Linear(d, width))
            if c["layer_norm"]:
                mods.append(nn.LayerNorm(width))
            mods += [nn.ReLU(), nn.Dropout(float(c["dropout"]))]
            d = width
        return nn.Sequential(*mods, nn.Linear(d, 1))

    h = int(c["hidden"])

    class Dense(nn.Module):
        def __init__(self):
            super().__init__()
            self.net = dense(f_in + N_IND, int(c["layers"]), h)

        def forward(self, seq, ind):
            return self.net(torch.cat([seq, ind], dim=1)).squeeze(-1)

    class Recurrent(nn.Module):
        def __init__(self):
            super().__init__()
            self.inp = nn.Sequential(nn.Linear(f_in + 1, h), nn.ReLU())  # + 1: "this month exists"
            self.rnn = (nn.LSTM if c["cell"] == "lstm" else nn.GRU)(h, h, batch_first=True)
            self.skip = bool(c["skip"])  # the head also reads the current inputs directly
            self.head = dense(h + N_IND + (f_in if self.skip else 0), 1, h)

        def forward(self, seq, ind):
            out, _ = self.rnn(self.inp(seq))
            parts = [out[:, -1], ind] + ([seq[:, -1, :-1]] if self.skip else [])
            return self.head(torch.cat(parts, dim=1)).squeeze(-1)

    return Dense() if kind == "mlp" else Recurrent()


def _train(net, batch, y, w, tr, va, c, seed, lr, budget, start_best=np.inf):
    """AdamW on rows ``tr``; early stopping on rows ``va`` with the training loss. Leaves the best
    weights in ``net`` and returns (best validation loss, optimiser steps of the best weights)."""
    import torch

    gen = torch.Generator().manual_seed(int(seed))
    opt = torch.optim.AdamW(net.parameters(), lr=lr, weight_decay=float(c["weight_decay"]))
    err = torch.abs if c["loss"] == "l1" else torch.square

    def val() -> float:
        net.eval()
        with torch.no_grad():
            return float(err(net(*batch(va)) - y[va]).mean())

    best, best_step, wait = start_best, 0, 0
    state = {k: v.detach().clone() for k, v in net.state_dict().items()}
    bs = min(int(c["batch_size"]), len(tr))
    step = 0
    while step < budget["max_steps"]:
        order = tr[torch.randperm(len(tr), generator=gen)]
        for i in range(0, len(tr) - bs + 1, bs):
            net.train()
            rows = order[i : i + bs]
            opt.zero_grad()
            (w[rows] * err(net(*batch(rows)) - y[rows])).mean().backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step()
            step += 1
            if step % budget["eval_every"] == 0:
                v = val()
                if v < best - 1e-6:
                    best, best_step, wait = v, step, 0
                    state = {k: t.detach().clone() for k, t in net.state_dict().items()}
                else:
                    wait += 1
            if wait >= budget["patience"] or step >= budget["max_steps"]:
                break
        if wait >= budget["patience"]:
            break
    net.load_state_dict(state)
    net.eval()
    return best, best_step


# ---- one model --------------------------------------------------------------------------------
def training_rows(p: Panel, t: int, blocks: np.ndarray, k: int, target: str, window: int, n_blocks: int = 5):
    """Rows (positions in the panel) that may train the model of month ``t`` and test block ``k``."""
    lo_t, hi_t = p.bounds(t, t)
    held = np.isin(blocks, [k, (k + 1) % n_blocks])  # month t's test and validation firms
    banned = np.zeros(len(p.ids), dtype=bool)
    banned[p.firm[lo_t:hi_t][held]] = True
    lo, _ = p.bounds(t - window + 1, t)
    rows = np.arange(lo, hi_t)
    return rows[~banned[p.firm[lo:hi_t]] & ~np.isnan(p.y[target][lo:hi_t])]


def fit_predict_pool(
    p: Panel, date, blocks: np.ndarray, k: int, target: str, kind: str, c: dict, seed: int,
    n_ens: int = 1, role: str = "test", budget: dict | None = None, n_blocks: int = 5,
) -> dict | None:  # fmt: skip
    """Train on the window and predict month t's ``role`` block ("test", or "val" in the search).

    ``blocks``: block of every firm of month t, in the panel's order (sorted by id). Returns the
    positions within the month, the predictions, the number of training rows and of optimiser steps."""
    import torch

    torch.set_num_threads(1)
    budget = budget or BUDGET
    t = month_code(date)
    lo_t, hi_t = p.bounds(t, t)
    if hi_t - lo_t != len(blocks):
        raise ValueError("blocks do not match the month's firms")
    yv = p.y[target]
    tr = training_rows(p, t, blocks, k, target, int(c["window"]), n_blocks)
    month_rows = np.arange(lo_t, hi_t)
    va = month_rows[(blocks == (k + 1) % n_blocks) & ~np.isnan(yv[lo_t:hi_t])]
    te = month_rows[(blocks == k) & ~np.isnan(yv[lo_t:hi_t])]
    now = tr[tr >= lo_t]  # month t's training block
    out = te if role == "test" else va
    if len(now) < 40 or len(va) < 5 or len(out) == 0:
        return None

    # targets: optionally re-level past months to month t's training median, then standardise
    ytr = yv[tr].astype(np.float64)
    lag = t - p.month[tr]
    if c["align"]:
        ref = np.median(yv[now])
        for m in np.unique(lag[lag > 0]):
            ytr[lag == m] += ref - np.median(ytr[lag == m])
    ym, ys = float(ytr.mean()), float(ytr.std()) or 1.0

    # rows whose inputs are needed (the recurrent network also reads each firm's past inputs)
    steps = 1 if kind == "mlp" else int(c["steps"])
    model_rows = np.concatenate([tr, va, te])  # te: inputs only, and only when it is predicted
    if role != "test":
        model_rows = model_rows[: len(tr) + len(va)]
    H = p.hist[model_rows][:, :steps][:, ::-1]  # oldest step first, month t last
    used, inv = np.unique(np.concatenate([model_rows, H[H >= 0]]), return_inverse=True)
    fit = np.isin(used, tr)
    Z = scale_inputs(p.X[used], fit, c["scale"])
    Zt = torch.from_numpy(np.concatenate([Z, np.zeros((1, Z.shape[1]), np.float32)]))  # last row: no record
    pos = np.full(H.shape, len(used), dtype=np.int64)
    pos[H >= 0] = inv[len(model_rows) :]
    pos_t = torch.from_numpy(pos)
    ind_t = torch.nn.functional.one_hot(torch.from_numpy(p.ind[model_rows]), N_IND).float()

    def batch(rows):
        idx = pos_t[rows]
        if kind == "mlp":
            return Zt[idx[:, 0]], ind_t[rows]
        return torch.cat([Zt[idx], (idx < len(used)).float().unsqueeze(-1)], dim=2), ind_t[rows]

    yt = torch.zeros(len(model_rows))
    yt[: len(tr)] = torch.from_numpy(((ytr - ym) / ys).astype(np.float32))
    yt[len(tr) : len(tr) + len(va)] = torch.from_numpy(((yv[va] - ym) / ys).astype(np.float32))
    wt = torch.ones(len(model_rows))
    wt[: len(tr)] = torch.from_numpy(np.power(float(c["decay"]), lag).astype(np.float32))
    i_tr, i_va = torch.arange(len(tr)), torch.arange(len(tr), len(tr) + len(va))
    i_now = i_tr[torch.from_numpy(tr >= lo_t)]
    i_out = i_va if role != "test" else torch.arange(len(tr) + len(va), len(model_rows))

    preds, n_steps = [], []
    for e in range(n_ens):
        torch.manual_seed(int(seed) + 7919 * e)
        net = make_net(kind, Z.shape[1], c)
        lr = float(c["lr"])
        best, s = _train(net, batch, yt, wt, i_tr, i_va, c, seed + 7919 * e, lr, budget)
        if c["finetune"] and int(c["window"]) > 1:  # then month t alone, kept only if validation improves
            ft = {"max_steps": 300, "eval_every": 10, "patience": 10}
            _train(
                net, batch, yt, torch.ones_like(wt), i_now, i_va, c, seed + 7919 * e + 1, lr / 10, ft, best
            )
        with torch.no_grad():
            preds.append(net(*batch(i_out)).numpy().astype(float))
        n_steps.append(s)
    return {"rows": out - lo_t, "yhat": np.mean(preds, axis=0) * ys + ym, "n_train": len(tr),
            "now": now - lo_t, "steps": float(np.mean(n_steps))}  # fmt: skip
