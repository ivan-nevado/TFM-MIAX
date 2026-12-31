"""Raw predictions of a stored LightGBM regression model, the same numbers as ``Booster.predict`` but some thirty times
faster with numba, for when thousands of models have to value the whole sample. Without numba it works, only slowly.

Every leaf is one bit, from left to right. A row that goes right at a node loses the leaves on its left, and the first
leaf that remains after all the nodes is its leaf (QuickScorer), so nodes are plain comparisons over a column. Columns are
stored as ranks, which keeps the comparisons exact in 32 bits."""

from __future__ import annotations

import re

import numpy as np

try:
    from numba import njit, prange

    COMPILED = True
except ImportError:
    COMPILED, prange = False, range

    def njit(*a, **k):
        return (lambda f: f) if not a else a[0]


LAST = np.int32(2**31 - 1)
BRUIJN = 0x077CB531
PLACE = np.array(
    [(BRUIJN << i & 0xFFFFFFFF) >> 27 for i in range(32)]
)  # where the leaf of bit i is looked up


class Ranks:
    """The sample by columns: rank of each value, with gaps last (first ``p`` columns) or first (the other ``p``)."""

    def __init__(self, X: np.ndarray):
        self.p, self.unique = X.shape[1], []
        self.R = np.empty((2 * self.p, len(X)), dtype=np.int32)
        for j, x in enumerate(X.T):
            gap = np.isnan(x)
            u = np.unique(x[~gap])
            r = np.searchsorted(u, x)
            self.unique.append(u)
            self.R[j], self.R[j + self.p] = np.where(gap, LAST, r), np.where(gap, -1, r)


def parse(text: str, trees: int, ranks: Ranks) -> tuple[np.ndarray, ...]:
    """The first ``trees`` trees: column, limit (left if rank < limit), kept leaves and category table of every node, the
    first node of every tree and its 32 leaf values."""
    cols, limits, keeps, table, ends, values = [], [], [], [], [], []
    zero = [int(np.searchsorted(u, 0.0, "right")) for u in ranks.unique]
    for block in re.split(r"\nTree=\d+\n", text[: text.index("\nend of trees")])[1 : trees + 1]:
        t = dict(line.split("=", 1) for line in block.split("\n") if "=" in line)
        leaf, slot = [float(v) for v in t["leaf_value"].split()], np.zeros(32)
        if len(leaf) > 32 or t.get("is_linear", "0") != "0":
            raise ValueError("only trees of constant leaves, up to 32")
        if len(leaf) == 1:
            slot[:] = leaf[0]
        else:
            left, right = ([int(v) for v in t[k].split()] for k in ("left_child", "right_child"))
            order, under = [], {}  # leaves from left to right; bits under the left child of each node

            def walk(k, left=left, right=right, order=order, under=under):
                if k < 0:
                    order.append(~k)
                    return 1 << (len(order) - 1)
                a = walk(left[k])
                under[k] = a
                return a | walk(right[k])

            walk(0)
            slot[PLACE[: len(order)]] = [leaf[i] for i in order]
            for k, (f, thr, kind) in enumerate(
                zip(
                    t["split_feature"].split(),
                    t["threshold"].split(),
                    t["decision_type"].split(),
                    strict=True,
                )
            ):
                f, thr, kind = int(f), float(thr), int(kind)
                u, missing = ranks.unique[f], kind >> 2 & 3
                if missing == 1 or (kind & 1 and missing != 2):
                    raise ValueError("missing values of another kind")
                keeps.append(np.array(~under[k] & 0xFFFFFFFF, dtype=np.uint32).astype(np.int32))
                if kind & 1:  # a gap or a category out of the list goes right
                    b = [int(v) for v in t["cat_boundaries"].split()][int(thr) : int(thr) + 2]
                    words = [int(v) for v in t["cat_threshold"].split()][b[0] : b[1]]
                    cols.append(f)
                    limits.append(-1 - len(table))
                    table += [
                        0 <= int(v) < 32 * len(words) and words[int(v) // 32] >> int(v) % 32 & 1 for v in u
                    ]
                else:  # without gaps in the training of that variable, a gap counts as zero
                    limit = int(np.searchsorted(u, thr, "right"))
                    first = bool(kind & 2) if missing == 2 else zero[f] <= limit and 0.0 <= thr
                    cols.append(f + ranks.p * first)
                    limits.append(limit)
        values.append(slot)
        ends.append(len(cols))
    ints = lambda v: np.array(v, dtype=np.int32)  # noqa: E731
    return (
        ints(cols),
        ints(limits),
        ints(keeps),
        np.array(table, dtype=np.bool_),
        ints([0, *ends]),
        np.array(values),
    )


@njit(parallel=True)
def predict(R, cols, limits, keeps, table, starts, values):
    """Sum of the leaves of every row. In chunks, so that the columns of a chunk stay in cache for all the trees."""
    n, step = R.shape[1], 512
    out = np.zeros(n)
    for c in prange((n + step - 1) // step):
        lo, size = c * step, min(n - c * step, step)
        alive, mine = np.empty(size, dtype=np.int32), np.zeros(size)
        for t in range(len(values)):
            alive[:] = -1
            for k in range(starts[t], starts[t + 1]):
                x, limit, keep = R[cols[k], lo : lo + size], limits[k], keeps[k]
                if limit >= 0:
                    for i in range(size):
                        alive[i] &= np.int32(-1) if x[i] < limit else keep
                else:
                    for i in range(size):
                        if x[i] == LAST or not table[x[i] - 1 - limit]:
                            alive[i] &= keep
            leaf = values[t]
            for i in range(size):
                bit = np.uint32(alive[i] & -alive[i])
                mine[i] += leaf[np.uint32(bit * np.uint32(BRUIJN)) >> np.uint32(27)]
        out[lo : lo + size] = mine
    return out
