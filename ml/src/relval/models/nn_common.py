"""Training loop shared by the neural networks of extensions E8 (dense) and E9 (recurrent).

Same protocol as the paper's GBM: the network is trained on the training block, the epoch (and the
architecture, among a few candidates fixed in the config) is chosen on the validation block, and the
test block is only predicted. Nothing here ever sees a test label.

Training details (fixed in the experiment configs, not tuned on the test block):

* the target is centred and scaled with the training block's mean and standard deviation, so the
  network predicts a standardised log multiple and the prediction is mapped back;
* squared error (L2), as the paper's GBM; Adam with weight decay; mini-batches;
* early stopping on the validation mean squared error (``patience`` epochs without improvement,
  cap ``max_epochs``); the weights of the best epoch are kept;
* PyTorch runs on one CPU thread: months already run in parallel worker processes.

PyTorch is imported lazily so that the rest of the package (and the API image) does not need it.
"""

from __future__ import annotations

import numpy as np

OPT_DEFAULTS = {"lr": 1e-3, "batch_size": 64, "max_epochs": 300, "patience": 30}


def opt_cfg(block: dict) -> dict:
    out = dict(OPT_DEFAULTS)
    out.update({k: block[k] for k in OPT_DEFAULTS if k in block})
    return out


def train_net(make_model, X: np.ndarray, y: np.ndarray, train: np.ndarray, val: np.ndarray, opt: dict,
              weight_decay: float, seed: int):  # fmt: skip
    """Train one network. ``make_model()`` builds it (called after seeding). Returns the model with
    the best validation epoch loaded, that epoch, the validation MSE (in the original y units) and
    the (mean, sd) of the training target used to standardise it."""
    import torch

    torch.set_num_threads(1)
    torch.manual_seed(int(seed))
    gen = torch.Generator().manual_seed(int(seed))
    model = make_model()
    ym = float(y[train].mean())
    ys = float(y[train].std()) or 1.0
    Xt = torch.as_tensor(X[train], dtype=torch.float32)
    yt = torch.as_tensor((y[train] - ym) / ys, dtype=torch.float32)
    Xv = torch.as_tensor(X[val], dtype=torch.float32)
    yv = torch.as_tensor((y[val] - ym) / ys, dtype=torch.float32)
    optim = torch.optim.Adam(model.parameters(), lr=float(opt["lr"]), weight_decay=float(weight_decay))
    n, bs = len(Xt), min(int(opt["batch_size"]), len(Xt))
    best, best_epoch, best_state, wait = np.inf, 0, None, 0
    for epoch in range(1, int(opt["max_epochs"]) + 1):
        model.train()
        order = torch.randperm(n, generator=gen)
        for i in range(0, n, bs):
            idx = order[i : i + bs]
            if len(idx) < 2:
                continue
            optim.zero_grad()
            loss = ((model(Xt[idx]) - yt[idx]) ** 2).mean()
            loss.backward()
            optim.step()
        model.eval()
        with torch.no_grad():
            v = float(((model(Xv) - yv) ** 2).mean())
        if v < best - 1e-7:
            best, best_epoch, wait = v, epoch, 0
            best_state = {k: t.detach().clone() for k, t in model.state_dict().items()}
        else:
            wait += 1
            if wait >= int(opt["patience"]):
                break
    if best_state is not None:
        model.load_state_dict(best_state)
    model.eval()
    return model, best_epoch, best * ys**2, (ym, ys)


def predict_net(model, X: np.ndarray, scale: tuple[float, float]) -> np.ndarray:
    import torch

    with torch.no_grad():
        out = model(torch.as_tensor(X, dtype=torch.float32)).numpy().astype(float)
    return out * scale[1] + scale[0]


def choose_and_predict(make_models, X, y, train, val, test, opt, seed) -> tuple[np.ndarray, int, int]:
    """Train every candidate (``make_models``: list of ``(make_model, weight_decay)``) and keep the one
    with the lowest validation MSE. Returns the test predictions, the chosen candidate's index and its
    best epoch."""
    best = None
    for j, (make_model, wd) in enumerate(make_models):
        model, epoch, v, scale = train_net(make_model, X, y, train, val, opt, wd, seed + j)
        if best is None or v < best[0]:
            best = (v, j, epoch, model, scale)
    _, j, epoch, model, scale = best
    return predict_net(model, X[test], scale), j, epoch
