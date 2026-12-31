"""Policies (who is held) and accounting (how much, at what cost) of the v3 portfolios.

A decision at the close of month t reads row t of the signal and of ``mv``/``has_ret``/``jump`` only.
Positions are money amounts per firm. ``E`` is the equity, 1 at the start; each leg is meant to be 100%
of it. The excess return of month t+1 is

    [sum L_i (r_i - rf) - sum S_i (r_i - rf)] / E  -  cost * (sum of |trades|) / E

so exposure away from 100/100 is financed at the risk-free rate. A missing outcome never changes a
weight: it earns the market return (or, as a sensitivity, the average of its leg). Every trade has one
cause and the causes add up to the turnover: ``entry``, ``exit``, ``reset`` (weights set back to target),
``exposure`` (leg outside its band, including the financing of purchases) and ``cap``.
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

from relval.evaluation.portfolios import assign_quantiles, nyse_breakpoints
from relval.portfolios_v3.data import Market, Signal

CAUSES = ("entry", "exit", "reset", "exposure", "cap")
QUINTILES = np.array([0.2, 0.4, 0.6, 0.8])


@dataclass(frozen=True)
class Policy:
    """``hold``: quintile (leave the quintile), band (leave the 40%), value (no longer undervalued in a
    majority of multiples) or cohort (keep until the tranche expires)."""

    name: str
    hold: str = "quintile"
    reset: bool = True  # weights back to target every month
    tranches: int = 1
    months: int = 1  # life of a tranche
    recheck: int = 0  # every so many months the firm must be in the buy quintile
    drop_doubtful: float = 0.0
    match_count: str | None = None  # as many names as this policy
    weighting: str = "ew"
    legs: str = "ls"
    grace: int = 3
    ew_floor: float = 0.20
    cap: float = 0.05
    band: float = 0.05
    cost_bp: float = 25.0
    impute: str = "market"  # or "leg"


POLICIES = {
    "A": Policy("A"),
    "B": Policy("B", hold="cohort", reset=False, tranches=3, months=3),
    "Q": Policy("Q", hold="cohort", reset=False, tranches=1, months=3),
    "C": Policy("C", hold="band", reset=False),
    "D": Policy("D", hold="value", reset=False),
    "A_N": Policy("A_N", match_count="D"),
    "D_R": Policy("D_R", hold="value", reset=True),
    "D12": Policy("D12", hold="value", reset=False, recheck=12),
    "DK": Policy("DK", hold="value", reset=False, drop_doubtful=1 / 3),
}


def run_length(flag: np.ndarray) -> np.ndarray:
    """Consecutive months, up to and including t, with ``flag`` true."""
    out = np.zeros(flag.shape, dtype=int)
    for t in range(len(flag)):
        out[t] = np.where(flag[t], (out[t - 1] if t else 0) + 1, 0)
    return out


@dataclass
class State:
    """What each firm allows at t: ``ok`` = valued and tradable; ``frozen`` = no trade this month."""

    ok: np.ndarray
    frozen: np.ndarray
    no_data: np.ndarray
    no_data_run: np.ndarray
    unvalued: np.ndarray
    unvalued_run: np.ndarray
    quintile: np.ndarray
    big: np.ndarray


def states(p: Policy, m: Market, s: Signal) -> State:
    no_data = ~m.has_ret
    jump = m.jump & ~no_data
    ok = ~no_data & ~jump & ~np.isnan(s.score) & ~np.isnan(m.mv)
    unvalued = ~ok & ~jump
    q = np.zeros(ok.shape, dtype=int)
    big = np.ones(ok.shape, dtype=bool)
    for t in range(len(ok)):
        x = np.where(ok[t], s.score[t], np.nan)
        br = nyse_breakpoints(x, m.nyse, QUINTILES)
        if br is None:
            continue
        q[t] = np.where(ok[t], assign_quantiles(np.where(ok[t], x, -np.inf), br), 0)
        if p.weighting == "ew" and p.ew_floor:
            fl = nyse_breakpoints(np.where(ok[t], m.mv[t], np.nan), m.nyse, np.array([p.ew_floor]))
            big[t] = m.mv[t] >= fl[0]
    return State(ok, no_data | jump, no_data, run_length(no_data), unvalued, run_length(unvalued), q, big)


def majority(count: np.ndarray, n: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(agrees enough to buy, agrees enough to keep): 2 of 3; with two multiples, both / any; with one, that one."""
    return np.where(n >= 3, count >= 2, (n >= 1) & (count == n)), np.where(n >= 3, count >= 2, count >= 1)


def entries(p: Policy, st: State, s: Signal, leg: str) -> np.ndarray:
    """Buy (or short) candidates of every month: the extreme quintile, valued, tradable."""
    e = st.ok & st.big & (st.quintile == (5 if leg == "long" else 1))
    if p.hold == "value":
        e &= majority(s.cheap if leg == "long" else s.dear, s.n)[0]
    if p.drop_doubtful:
        e &= ~(s.doubt > 1.0 - p.drop_doubtful)
    return e


def membership(p: Policy, st: State, s: Signal, leg: str, count: np.ndarray | None = None):
    """Who is held after the trades of each month, and for how many months (not for cohorts)."""
    e = entries(p, st, s, leg)
    held, age = np.zeros_like(e), np.zeros(e.shape, dtype=int)
    if p.hold == "band":
        keep_ok = (st.quintile >= 4) if leg == "long" else ((st.quintile <= 2) & (st.quintile > 0))
    elif p.hold == "value":
        keep_ok = majority(s.cheap if leg == "long" else s.dear, s.n)[1]
    else:
        keep_ok = np.zeros_like(e)
    in_buy = st.quintile == (5 if leg == "long" else 1)
    due = np.zeros(e.shape[1], dtype=bool)
    prev, prev_age = np.zeros(e.shape[1], dtype=bool), np.zeros(e.shape[1], dtype=int)
    for t in range(len(e)):
        waiting = st.unvalued[t] & (st.unvalued_run[t] <= p.grace)
        if p.hold == "quintile":  # sold when it can be sold and is not selected again
            waiting = st.no_data[t] & (st.no_data_run[t] <= p.grace)
        jump = st.frozen[t] & ~st.no_data[t]
        keep = prev & (waiting | jump | (st.ok[t] & keep_ok[t]))
        if p.recheck:
            due |= prev & (prev_age > 0) & (prev_age % p.recheck == 0)
            keep &= ~(due & st.ok[t] & ~in_buy[t])
            due &= ~st.ok[t]
        if count is not None:
            stuck = keep & ~st.ok[t]
            pool = np.flatnonzero(st.ok[t] & st.big[t])
            order = pool[np.argsort(s.score[t][pool], kind="stable")]
            k = min(max(int(count[t]) - int(stuck.sum()), 0), len(pool) // 2)
            pick = np.zeros_like(prev)
            pick[order[len(order) - k :] if leg == "long" else order[:k]] = True
            now = stuck | pick
        else:
            now = keep | e[t]
        due &= now
        prev_age = np.where(now, np.where(prev, prev_age + 1, 1), 0)
        held[t], age[t], prev = now, prev_age, now
    return held, age


def apply_cap(x: np.ndarray, free: np.ndarray, cap: float) -> tuple[np.ndarray, np.ndarray]:
    """Cut positions above ``cap`` of the leg and spread the excess over the others, pro rata."""
    n, total = int((x > 0).sum()), x.sum()
    capped = np.zeros(len(x), dtype=bool)
    if n == 0 or cap <= 0:
        return x, capped
    limit = max(cap, 1.0 / n) * total
    x = x.copy()
    for _ in range(100):
        over = free & (x > limit * (1 + 1e-12))
        if not over.any():
            break
        excess = (x[over] - limit).sum()
        x[over] = limit
        capped |= over
        room = free & ~capped & (x > 0)
        if not room.any():
            break
        x[room] *= 1.0 + excess / x[room].sum()
    return x, capped


def scale_free(x: np.ndarray, free: np.ndarray, target: float) -> np.ndarray:
    s = x[free].sum()
    if s <= 0:
        return x
    return np.where(free, x * max(target - x[~free].sum(), 0.0) / s, x)


def fill(
    member: np.ndarray, h: np.ndarray, frozen: np.ndarray, base: np.ndarray, amount: float
) -> np.ndarray:
    """Target weights for the tradable members; the others stay as they are."""
    x = np.where(member & frozen, h, 0.0)
    free = member & ~frozen
    b = np.where(free, base, 0.0)
    return x + b / b.sum() * max(amount - x.sum(), 0.0) if b.sum() > 0 else x


def simulate(
    p: Policy, m: Market, s: Signal, st: State | None = None, count=None
) -> tuple[pd.DataFrame, dict]:
    """Monthly results of a policy (indexed by holding month) and its positions per leg."""
    st = states(p, m, s) if st is None else st
    T, N = st.ok.shape
    legs = ("long", "short") if p.legs == "ls" else ("long",)
    base = m.mv if p.weighting == "vw" else np.ones((T, N))
    cost = p.cost_bp / 1e4
    cohort = p.hold == "cohort"
    member, age, entry = {}, {}, {}
    for leg in legs:
        if cohort:
            entry[leg] = entries(p, st, s, leg)
        else:
            member[leg], age[leg] = membership(p, st, s, leg, None if count is None else count[leg])
    h = {leg: np.zeros((p.tranches, N)) for leg in legs}
    pos = {leg: np.zeros((T, N)) for leg in legs}
    E, rows = 1.0, []
    for t in range(T):
        rec = {"date": m.formation[t] + pd.offsets.MonthEnd(1)}
        gross, turn = 0.0, 0.0
        frozen = st.frozen[t]
        after = {}
        for leg in legs:
            old_k = h[leg]
            old = old_k.sum(axis=0)
            new_k = np.zeros_like(old_k)
            renewed = np.zeros(N, dtype=bool)
            for k in range(p.tranches):
                if cohort:
                    closing = st.no_data[t] & (st.no_data_run[t] > p.grace)
                    if t == 0 or (t - k) % p.months == 0:
                        mem = entry[leg][t] | ((old_k[k] > 0) & frozen & ~closing)
                        new_k[k] = fill(mem, old_k[k], frozen, base[t], E / p.tranches)
                        renewed |= mem
                    else:
                        new_k[k] = np.where(closing, 0.0, old_k[k])
                elif p.reset:
                    new_k[k] = fill(member[leg][t], old_k[k], frozen, base[t], E)
                    renewed |= member[leg][t]
                else:
                    mem = member[leg][t]
                    b = np.where(mem, base[t], 0.0)
                    bought = mem & (old_k[k] == 0)
                    new_k[k] = (
                        np.where(mem, old_k[k], 0.0) + np.where(bought, b, 0.0) / max(b.sum(), 1e-300) * E
                    )
            x = new_k.sum(axis=0)
            step1 = x.copy()
            free = (x > 0) & ~(frozen & (old > 0))
            hi = 1.0 + (p.band if p.legs == "ls" else 0.0)
            if not (1.0 - p.band - 1e-9 <= x.sum() / E <= hi + 1e-9):
                x = scale_free(x, free, E)
            x, capped = apply_cap(x, free, p.cap)
            with np.errstate(divide="ignore", invalid="ignore"):
                h[leg] = new_k * np.where(step1 > 0, x / step1, 0.0)
            # one cause per firm; the sum is the turnover
            trade = np.abs(x - old)
            is_entry, is_exit = (old == 0) & (x > 0), (old > 0) & (x == 0)
            rest = ~is_entry & ~is_exit
            cause = {"entry": is_entry, "exit": is_exit, "cap": rest & capped,
                     "reset": rest & ~capped & renewed, "exposure": rest & ~capped & ~renewed}  # fmt: skip
            for c in CAUSES:
                rec[f"{c}_{leg}"] = float(trade[cause[c]].sum() / E)
            turn += float(trade.sum() / E)
            r = m.ret_next[t]
            miss = np.isnan(r)
            fillv = m.mkt_next[t]
            if p.impute == "leg" and (x * ~miss).sum() > 0:
                fillv = float((x * np.where(miss, 0.0, r)).sum() / (x * ~miss).sum())
            r = np.where(miss, fillv, r)
            pnl = float((x * (r - m.rf_next[t])).sum() / E)
            gross += pnl if leg == "long" else -pnl
            rec[leg], rec[f"n_{leg}"], rec[f"expo_{leg}"] = pnl, int((x > 0).sum()), float(x.sum() / E)
            rec[f"missing_{leg}"] = float(x[miss].sum() / E)
            rec[f"max_w_{leg}"] = float(x.max() / E)
            rec[f"eff_n_{leg}"] = float(x.sum() ** 2 / max((x**2).sum(), 1e-300))
            pos[leg][t] = x / E
            after[leg] = 1.0 + r
        rec["gross"], rec["turnover"] = gross, turn
        rec["ret"] = gross - cost * turn
        E_next = E * (1.0 + m.rf_next[t] + rec["ret"])
        for leg in legs:
            h[leg] = h[leg] * after[leg]
        E = E_next
        rec["equity"] = E
        rows.append(rec)
    return pd.DataFrame(rows).set_index("date"), {"positions": pos, "age": age}


def with_options(name: str, **kw) -> Policy:
    return replace(POLICIES[name], **kw)
