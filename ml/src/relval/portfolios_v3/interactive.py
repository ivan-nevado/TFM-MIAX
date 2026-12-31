"""The v3 engine for the web tool: any signal, policy and period, and what every position did.

Nothing here decides who is held or how much: ``engine`` does. This module builds the signal from stored
predictions, runs the engine and reads its positions to tell the trades, their reasons, the contribution
of every firm and the life of every investment. Needs numpy and pandas only (it runs in the tool's Lambda).
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np

from relval.portfolios_v3 import engine
from relval.portfolios_v3.data import Market, Signal, make_signal, pct_rank

SIGN = {"long": 1.0, "short": -1.0}
TRADE = 1e-9  # smaller changes of weight are rounding
# why a firm enters, leaves or changes weight; the texts are in the tool
ENTRY = ("", "quintil", "ranking")
EXIT = ("", "quintil", "banda", "valoracion", "revision", "vencimiento", "tamano", "confianza", "ranking",
        "sin_valoracion", "sin_datos")  # fmt: skip
CHANGE = ("", "objetivo", "tramo", "exposicion", "tope")
KEEP = ("", "sigue_quintil", "sigue_ranking", "sigue_banda", "sigue_valoracion", "plazo", "renovada", "espera", "congelada")  # fmt: skip


# ---- signals -------------------------------------------------------------------------------------
def model_signal(stacks: list[np.ndarray], fund: dict, targets, usable: np.ndarray) -> tuple[Signal, list]:
    """Mean prediction of the chosen models, one (models, T, N) array per target. With two models or more,
    ``doubt`` is the percentile of their disagreement. Same steps as ``run.Inputs.ensemble``."""
    yhat, doubt = [s.mean(axis=0) for s in stacks], None
    if len(stacks[0]) > 1:
        spread = [pct_rank(np.where(usable, s.std(axis=0), np.nan)) for s in stacks]
        doubt = pct_rank(np.mean(spread, axis=0))
    return make_signal(yhat, fund, targets, usable, doubt, min(2, len(targets))), yhat


def consensus(
    stacks: list[np.ndarray], fund: dict, targets, usable: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """What each model says on its own, (models, T, N): sees the firm undervalued / overvalued in a majority of
    the multiples, the rule with which the engine buys by valuation."""
    cheap, dear = [], []
    for k in range(len(stacks[0])):
        s = make_signal([x[k] for x in stacks], fund, targets, usable, None, min(2, len(targets)))
        cheap.append(engine.majority(s.cheap, s.n)[0])
        dear.append(engine.majority(s.dear, s.n)[0])
    return np.stack(cheap), np.stack(dear)


def median_signal(y: list[np.ndarray], fund: dict, targets, usable: np.ndarray) -> tuple[Signal, list]:
    """Traditional Value: the fair multiple is the median of the month."""
    yhat = [np.where(np.isnan(v), np.nan, np.nanmedian(v, axis=1, keepdims=True)) for v in y]
    return make_signal(yhat, fund, targets, usable, None, min(2, len(targets))), yhat


# ---- simulation ----------------------------------------------------------------------------------
@dataclass
class Run:
    policy: engine.Policy
    market: Market
    signal: Signal
    state: engine.State
    series: dict  # column of the engine's monthly table -> (T,)
    pos: dict  # leg -> (T, N) weight after the trades of the month, over the capital
    before: dict  # leg -> (T, N) weight before them
    ret: np.ndarray  # (T, N) return of the following month as the engine uses it

    @property
    def legs(self) -> list[str]:
        return list(self.pos)

    def trade(self, leg: str) -> np.ndarray:
        return self.pos[leg] - self.before[leg]

    def contribution(self, leg: str) -> np.ndarray:
        """Part of the month's gross excess return that comes from each firm."""
        return SIGN[leg] * self.pos[leg] * (self.ret - self.market.rf_next[:, None])

    def cost(self, leg: str) -> np.ndarray:
        return np.abs(self.trade(leg)) * self.policy.cost_bp / 1e4


def run(p: engine.Policy, m: Market, s: Signal) -> Run:
    st, count = engine.states(p, m, s), None
    if p.match_count:
        q = replace(engine.POLICIES[p.match_count], weighting=p.weighting, ew_floor=p.ew_floor)
        legs = ("long", "short") if p.legs == "ls" else ("long",)
        count = {leg: engine.membership(q, st, s, leg)[0].sum(axis=1) for leg in legs}
    df, det = engine.simulate(p, m, s, st, count)
    if p.impute != "market":
        raise ValueError("the ledger assumes that a missing return earns the market")
    ret = np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next)
    equity = df["equity"].to_numpy()
    start = np.concatenate([[1.0], equity[:-1]])  # capital when the month's trades are decided
    before = {}
    for leg, x in det["positions"].items():
        old = np.zeros_like(x)
        old[1:] = x[:-1] * (1.0 + ret[:-1]) * (start[:-1] / start[1:])[:, None]
        before[leg] = old
    return Run(p, m, s, st, {c: df[c].to_numpy() for c in df}, det["positions"], before, ret)


def universe_returns(m: Market, st: engine.State, weighting: str) -> tuple[np.ndarray, np.ndarray]:
    """Excess return of every eligible firm, same weighting and size rule, before costs; and its weights."""
    x = np.where(st.ok & st.big, m.mv if weighting == "vw" else 1.0, 0.0)
    total = x.sum(axis=1, keepdims=True)
    w = np.divide(x, total, out=np.zeros_like(x), where=total > 0)
    r = np.where(np.isnan(m.ret_next), m.mkt_next[:, None], m.ret_next)
    return (w * r).sum(axis=1) - m.rf_next, w


# ---- what happened to every firm -----------------------------------------------------------------
def entry_reason(r: Run, leg: str) -> np.ndarray:
    new = (r.pos[leg] > 0) & (r.before[leg] == 0)
    return np.where(new, ENTRY.index("ranking" if r.policy.match_count else "quintil"), 0).astype(np.int8)


def exit_reason(r: Run, leg: str) -> np.ndarray:
    """First rule, in the order the engine applies them, that explains why the firm is no longer held."""
    p, st, s = r.policy, r.state, r.signal
    left = (r.pos[leg] == 0) & (r.before[leg] > 0)
    rule = np.full(left.shape, EXIT.index("quintil"), dtype=np.int8)
    if p.hold == "cohort":
        rule[:] = EXIT.index("vencimiento")
    elif p.match_count:
        rule[:] = EXIT.index("ranking")
    elif p.hold == "band":
        rule[:] = EXIT.index("banda")
    elif p.hold == "value":
        keep = engine.majority(s.cheap if leg == "long" else s.dear, s.n)[1]
        rule = np.where(keep, EXIT.index("revision"), EXIT.index("valoracion")).astype(np.int8)
    else:
        extreme = st.quintile == (5 if leg == "long" else 1)
        rule[extreme & ~st.big] = EXIT.index("tamano")
        if p.drop_doubtful:
            rule[extreme & st.big & (s.doubt > 1.0 - p.drop_doubtful)] = EXIT.index("confianza")
    if p.hold != "cohort":
        rule[~st.ok] = EXIT.index("sin_valoracion")
        rule[st.no_data] = EXIT.index("sin_datos")
    else:  # the tranche may expire with the firm unvalued; only a long gap closes it early
        rule[st.no_data & (st.no_data_run > p.grace)] = EXIT.index("sin_datos")
    return np.where(left, rule, 0).astype(np.int8)


def change_reason(r: Run, leg: str) -> np.ndarray:
    """Firms held before and after whose weight was traded."""
    p, x = r.policy, r.pos[leg]
    held = (x > 0) & (r.before[leg] > 0) & (np.abs(r.trade(leg)) > TRADE)
    total, n = x.sum(axis=1, keepdims=True), (x > 0).sum(axis=1, keepdims=True)
    capped = x >= np.maximum(p.cap, 1.0 / np.maximum(n, 1)) * total * (1 - 1e-9) if p.cap > 0 else x < 0
    if p.hold == "cohort":
        t = np.arange(len(x))
        renewal = (t == 0) | np.any([(t - k) % p.months == 0 for k in range(p.tranches)], axis=0)
        why = np.where(renewal[:, None], CHANGE.index("tramo"), CHANGE.index("exposicion"))
    else:
        why = np.full(x.shape, CHANGE.index("objetivo" if p.reset else "exposicion"))
        why = np.where(capped, CHANGE.index("tope"), why)
    return np.where(held, why, 0).astype(np.int8)


def keep_reason(r: Run, leg: str) -> np.ndarray:
    """Rule that keeps in the portfolio a firm that was already there."""
    p, st, s = r.policy, r.state, r.signal
    stays = (r.pos[leg] > 0) & (r.before[leg] > 0)
    chosen = engine.entries(p, st, s, leg)  # it would be bought today
    halted = st.frozen & ~st.no_data  # market value and return do not agree: no trade this month
    if p.hold == "cohort":
        t = np.arange(len(stays))
        renewal = (t == 0) | np.any([(t - k) % p.months == 0 for k in range(p.tranches)], axis=0)
        why = np.where(renewal[:, None] & chosen, KEEP.index("renovada"), KEEP.index("plazo"))
        if p.tranches == 1:  # everything was up for renewal: what is not chosen could not be sold
            why = np.where(renewal[:, None] & ~chosen, KEEP.index("congelada"), why)
        return np.where(stays, why, 0).astype(np.int8)
    if p.match_count:
        rule, chosen = "sigue_ranking", st.ok
    else:
        rule = {"band": "sigue_banda", "value": "sigue_valoracion"}.get(p.hold, "sigue_quintil")
    why = np.where(halted, KEEP.index("congelada"), KEEP.index("espera"))
    why = np.where(st.ok, KEEP.index(rule), why)
    if p.hold == "band":
        why = np.where(chosen, KEEP.index("sigue_quintil"), why)
    return np.where(stays, why, 0).astype(np.int8)


def months_held(x: np.ndarray) -> np.ndarray:
    """Consecutive months in the portfolio, this one included."""
    return engine.run_length(x > 0)


def investments(r: Run) -> dict[str, np.ndarray]:
    """One row per uninterrupted holding: ``start`` and ``end`` are formation rows (``end`` = first month
    without it, or T while it is still open)."""
    cols: dict[str, list] = {k: [] for k in ("leg", "firm", "start", "end", "open", "months", "weight", "contribution",
                                             "cost", "stock", "entry", "exit")}  # fmt: skip
    for code, leg in enumerate(r.legs):
        x = r.pos[leg].T  # firms x months: runs along the rows
        T = x.shape[1]
        edge = np.diff(np.pad((x > 0).astype(np.int8), ((0, 0), (1, 1))), axis=1)
        firm, start = np.nonzero(edge == 1)
        end = np.nonzero(edge == -1)[1]

        def between(v, firm=firm, start=start, end=end):
            c = np.concatenate([np.zeros((v.shape[1], 1)), np.cumsum(v.T, axis=1)], axis=1)
            return c[firm, end] - c[firm, start]

        months = end - start
        fee = between(r.cost(leg)) + np.where(end < T, r.cost(leg)[np.minimum(end, T - 1), firm], 0.0)
        out = exit_reason(r, leg)
        cols["leg"].append(np.full(len(firm), code, np.int8))
        cols["firm"].append(firm)
        cols["start"].append(start)
        cols["end"].append(end)
        cols["open"].append(end == T)
        cols["months"].append(months)
        cols["weight"].append(between(r.pos[leg]) / months)
        cols["contribution"].append(between(r.contribution(leg)))
        cols["cost"].append(fee)
        cols["stock"].append(np.expm1(between(np.log1p(np.maximum(r.ret, -0.999999)))))
        cols["entry"].append(entry_reason(r, leg)[start, firm])
        cols["exit"].append(np.where(end < T, out[np.minimum(end, T - 1), firm], 0))
    return {k: np.concatenate(v) for k, v in cols.items()}
