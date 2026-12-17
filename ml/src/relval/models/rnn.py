"""Extension E9: a recurrent network (LSTM) over each firm's own accounting history (not in the paper).

The question is still cross-sectional (what is this firm worth against the others in month t), but a
recurrent network lets the model also see how the firm's ratios have moved: each firm is an input
sequence of its 96 numeric inputs at months t-21, t-18, ..., t-3, t (``steps`` 8, ``stride`` 3: the
accounts change once a quarter, so a monthly step would repeat itself). The last hidden state and
the industry dummies feed a small head that predicts the log multiple of month t.

No leakage. The sequence of a firm holds only its INPUT variables, which are known in month t (the
accounts of past quarters with the paper's 3-month availability lag, and the CAPM beta from returns
up to t-1). The past targets, prices and market values of any firm are never in a sequence, and only
month t's target of the training firms is a label. A test firm's own history is an input like its
current ratios, not a training row, so the leakage guard of extension E2 is not needed here.

Protocol as the other models: trained on the training block, epoch and architecture (among the
candidates of ``rnn.grid``) chosen on the validation block, test block only predicted. Inputs are
prepared as for the dense network and the LASSO (``blend.lasso_design_imputed``) with statistics from
the training firms' sequences only; a month a firm has no record for is a step of median values with
a "present = 0" flag.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from relval.features.registry import FEATURES
from relval.models.blend import lasso_design_imputed
from relval.models.nn_common import choose_and_predict, opt_cfg

NUMERIC = [f for f in FEATURES if f != "industry"]
DEFAULTS = {
    "steps": 8,
    "stride": 3,
    "cell": "lstm",
    "grid": [
        {"hidden": 16, "dropout": 0.2, "weight_decay": 1e-3},
        {"hidden": 32, "dropout": 0.2, "weight_decay": 1e-3},
    ],
}


def rnn_cfg(cfg: dict) -> dict:
    block = cfg.get("rnn") or {}
    out = {**opt_cfg(block), **{k: block.get(k, v) for k, v in DEFAULTS.items()}}
    out["steps"], out["stride"] = int(out["steps"]), int(out["stride"])
    if out["cell"] not in ("lstm", "gru"):
        raise ValueError("rnn.cell must be 'lstm' or 'gru'")
    if out["steps"] < 1 or out["stride"] < 1:
        raise ValueError("rnn.steps and rnn.stride must be at least 1")
    return out


def lags(rnn: dict) -> list[int]:
    """Months back of each step, oldest first; the last step is month t (lag 0)."""
    return [rnn["stride"] * (rnn["steps"] - 1 - s) for s in range(rnn["steps"])]


def history_columns() -> list[str]:
    """Columns of past months that a sequence needs: the firm id and its numeric INPUTS, nothing else
    (no target, price or market value)."""
    return ["id", *NUMERIC]


def build_sequences(df: pd.DataFrame, seq_history: dict | None, steps_lags: list[int]):
    """(n, T, F) inputs of the firms of month t (NaN where a month is missing) and the (n, T) mask of
    steps that exist. ``seq_history``: lag in months -> the month's frame (``history_columns``)."""
    n, T, F = len(df), len(steps_lags), len(NUMERIC)
    X = np.full((n, T, F), np.nan)
    present = np.zeros((n, T), dtype=bool)
    for s, lag in enumerate(steps_lags):
        if lag == 0:
            X[:, s] = df[NUMERIC].to_numpy(dtype=float)
            present[:, s] = True
            continue
        h = (seq_history or {}).get(lag)
        if h is None or len(h) == 0:
            continue
        h = h.drop_duplicates("id")
        idx = pd.Index(h["id"]).get_indexer(df["id"])
        ok = idx >= 0
        X[ok, s] = h[NUMERIC].to_numpy(dtype=float)[idx[ok]]
        present[ok, s] = True
    X[~np.isfinite(X)] = np.nan
    return X, present


def prepare(X: np.ndarray, present: np.ndarray, industry: np.ndarray, train: np.ndarray, winsor):
    """Flat float matrix [sequence (T*F'), industry dummies] and F' (inputs per step, with the
    missing indicators and the present flag). Every statistic uses the training firms' existing steps."""
    n, T, F = X.shape
    fit_rows = np.repeat(train, T) & present.reshape(-1)
    Zs = lasso_design_imputed(X.reshape(n * T, F), np.full(n * T, np.nan), fit_rows, winsor)
    Zs = np.concatenate([Zs.reshape(n, T, -1), present[:, :, None].astype(float)], axis=2)
    ind = np.where(np.isnan(industry), -1.0, industry)
    cats = np.unique(ind[train])
    dummies = (ind[:, None] == cats[None, 1:]).astype(float) if len(cats) > 1 else np.zeros((n, 0))
    return np.concatenate([Zs.reshape(n, -1), dummies], axis=1), Zs.shape[2]


def make_seq_net(T: int, f_in: int, n_static: int, hidden: int, dropout: float, cell: str):
    import torch
    import torch.nn as nn

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.inp = nn.Sequential(nn.Linear(f_in, hidden), nn.ReLU())
            self.rnn = (nn.LSTM if cell == "lstm" else nn.GRU)(hidden, hidden, batch_first=True)
            self.drop = nn.Dropout(dropout)
            self.head = nn.Sequential(
                nn.Linear(hidden + n_static, hidden), nn.ReLU(), nn.Dropout(dropout), nn.Linear(hidden, 1)
            )  # fmt: skip

        def forward(self, x):
            seq = x[:, : T * f_in].reshape(-1, T, f_in)
            out, _ = self.rnn(self.inp(seq))
            return self.head(torch.cat([self.drop(out[:, -1]), x[:, T * f_in :]], dim=1)).squeeze(-1)

    return Net()


def fit_predict_rnn(
    X: np.ndarray, present: np.ndarray, industry: np.ndarray, y: np.ndarray,
    train: np.ndarray, val: np.ndarray, test: np.ndarray, rnn: dict, winsor, seed: int,
) -> tuple[np.ndarray, int, int]:  # fmt: skip
    """Test predictions, the chosen architecture (index in ``rnn['grid']``) and its best epoch."""
    T = X.shape[1]
    Z, f_in = prepare(X, present, industry, train, winsor)
    n_static = Z.shape[1] - T * f_in
    cands = [
        ((lambda g=g: make_seq_net(T, f_in, n_static, int(g["hidden"]), float(g["dropout"]), rnn["cell"])),
         float(g["weight_decay"]))
        for g in rnn["grid"]
    ]  # fmt: skip
    return choose_and_predict(cands, Z, y, train, val, test, rnn, seed)
