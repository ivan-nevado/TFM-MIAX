"""Extension E8: a dense neural network (multilayer perceptron) on the 97 inputs (not in the paper).

Same inputs, blocks and protocol as the paper's GBM: trained on the training block, epoch and
architecture chosen on the validation block, test block only predicted. Unlike the trees, a network
cannot take gaps or raw ratios, so the inputs are prepared exactly as for the LASSO on every firm
(``blend.lasso_design_imputed``), every statistic from the training block only:

* winsorise each input at the training 1st and 99th percentiles,
* fill gaps with the training median and add a missing indicator for every input with gaps,
* standardise with the training mean and standard deviation,
* industry as dummies (a missing industry is its own category).

Architecture. ReLU layers with dropout. Candidates fixed before any run (``mlp.grid`` in the config);
the one with the lowest validation MSE of each month and block is used, as the random forest
chooses its leaf size.
"""

from __future__ import annotations

import numpy as np

from relval.models.nn_common import choose_and_predict, opt_cfg

DEFAULTS = {
    "grid": [
        {"hidden": [32], "dropout": 0.1, "weight_decay": 1e-3},
        {"hidden": [64, 32], "dropout": 0.2, "weight_decay": 1e-3},
        {"hidden": [128, 64], "dropout": 0.3, "weight_decay": 1e-2},
    ],
}


def mlp_cfg(cfg: dict) -> dict:
    block = cfg.get("mlp") or {}
    return {**opt_cfg(block), "grid": block.get("grid", DEFAULTS["grid"])}


def make_mlp(d_in: int, hidden: list[int], dropout: float):
    import torch.nn as nn

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            layers, d = [], d_in
            for h in hidden:
                layers += [nn.Linear(d, int(h)), nn.ReLU(), nn.Dropout(float(dropout))]
                d = int(h)
            layers.append(nn.Linear(d, 1))
            self.net = nn.Sequential(*layers)

        def forward(self, x):
            return self.net(x).squeeze(-1)

    return Net()


def fit_predict_mlp(
    Z: np.ndarray, y: np.ndarray, train: np.ndarray, val: np.ndarray, test: np.ndarray, mlp: dict, seed: int
) -> tuple[np.ndarray, int, int]:  # fmt: skip
    """Test predictions, the chosen architecture (index in ``mlp['grid']``) and its best epoch."""
    d = Z.shape[1]
    cands = [
        ((lambda g=g: make_mlp(d, g["hidden"], g["dropout"])), float(g["weight_decay"])) for g in mlp["grid"]
    ]  # fmt: skip
    return choose_and_predict(cands, Z, y, train, val, test, mlp, seed)
