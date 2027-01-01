"""Why the portfolios do or do not beat the US market, and what the valuation signal adds as a stock picker.

Descriptive: the portfolios of the study as they are (v3 engine and private export, both unchanged), nothing is fitted,
no rule is new and nothing after 2019-12 is read. Writes aggregates only to
docs/experiments/results/mercado_y_seleccion_20270101.

    PYTHONPATH=backend;ml/src python scripts/market_comparison.py    # 20 s

``data/external`` must hold ``Portfolios_Formed_on_ME_CSV.zip``, ``ME_Breakpoints_CSV.zip``, ``25_Portfolios_5x5_CSV.zip`` and
``BE-ME_Breakpoints_CSV.zip`` of Kenneth French's library: CRSP portfolios by size (and book to market), which do hold
the firms that later disappeared. They are the only reference here without the survivorship of our sample.
Download them from https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/<file>.
"""

from pathlib import Path

import numpy as np
import pandas as pd
from tool import portfolios as P
from tool.backtest import ols_nw

from relval.config import load_config
from relval.data.french import _read_zip_text
from relval.portfolios_v3.data import read_design, to_matrix

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/experiments/results/mercado_y_seleccion_20270101"
FRENCH = ROOT / "data/external"
LAST = 201912
BP = 25 / 1e4

store = P.Store(lambda name: (ROOT / "reports/app_local/portfolios" / name).read_bytes())
d = store.d
held, formed, rf, F = d["held"], d["formation"], d["rf_next"], d["factors"]
market = F[:, 0]
T, N = d["mv"].shape
assert held[-1] == LAST and len(held) == 359


def spec(who, policy, w, legs):
    sig = {"kind": "tv" if who == "TV" else "ia"}
    return P.clean({"signal": sig, "policy": policy, "weighting": w, "legs": legs}, store)


def mean_t(x):
    b, t = ols_nw(x, np.empty((len(x), 0)), 3)
    return float(b[0] * 1200), float(t[0])


def alpha_t(x, k=6):
    b, t = ols_nw(x, F[:, :k], 3)
    se = abs(b[0] / t[0])
    return float(b[0] * 1200), float(t[0]), float((b[0] - 1.96 * se) * 1200), float((b[0] + 1.96 * se) * 1200)


def traded(w):
    """Dollars traded a month per dollar to hold the weights ``w`` (T, N), purchase of the first month included."""
    r = np.where(np.isnan(d["ret_next"]), d["mkt_next"][:, None], d["ret_next"])
    grown = w * (1 + r)
    before = np.vstack([np.zeros(N), (grown / grown.sum(axis=1, keepdims=True))[:-1]])
    return np.abs(w - before).sum(axis=1)


def against(x, ref, name):
    a = x - ref
    m, t = mean_t(a)
    al, al_t, lo, hi = alpha_t(a)
    te = float(a.std(ddof=1) * 12**0.5 * 100)
    return {f"vs_{name}": m, f"vs_{name}_t": t, f"te_{name}": te, f"ir_{name}": m / te,
            f"alpha_vs_{name}": al, f"alpha_vs_{name}_t": al_t, f"alpha_vs_{name}_lo": lo, f"alpha_vs_{name}_hi": hi}  # fmt: skip


# ---- A. long-only portfolios, universe and market, before and after costs ------------------------
sims = {
    (who, p, w, legs): store.simulate(spec(who, p, w, legs))
    for who in ("ML", "TV") for w in ("ew", "vw") for legs in ("long", "ls") for p in ("A",)
}  # fmt: skip
rows, universe, weights = [], {}, {}
for w in ("ew", "vw"):
    s = sims["ML", "A", w, "long"]
    universe[w], weights[w] = s.universe, s.uw


def line(name, w, basis, x, turn):
    s = P.stats(x, rf, F)
    row = {"portfolio": name, "weighting": w, "basis": basis, "mean_excess": s["mean"] * 100, "cagr": s["cagr"] * 100, "vol": s["vol"] * 100,
           "sharpe": s["sharpe"], "max_drawdown": s["maxDrawdown"] * 100, "turnover": turn, "beta": s.get("marketBeta")}  # fmt: skip
    if name != "US market":
        row |= dict(zip(("alpha", "alpha_t", "alpha_lo", "alpha_hi"), alpha_t(x), strict=True))
        row |= against(x, market, "market")
    return row


for w in ("ew", "vw"):
    turn = traded(weights[w])
    uni = {"gross": universe[w], "net": universe[w] - BP * turn}
    for basis in ("gross", "net"):
        rows.append(line("Eligible universe", w, basis, uni[basis], turn[1:].mean() * 6))
        for who in ("ML", "TV"):
            for p in ("A", "Q", "B", "C", "D"):
                s = sims.get((who, p, w, "long")) or store.simulate(spec(who, p, w, "long"))
                sims[who, p, w, "long"] = s
                x = s.net if basis == "net" else s.gross
                rows.append(line(f"{who} long-only {p}", w, basis, x, P.rotation(s.r.series["turnover"], True)) | against(x, uni[basis], "universe"))  # fmt: skip
        for p in ("A", "C", "D"):
            x, y = ((getattr(sims[k, p, w, "long"], basis)) for k in ("ML", "TV"))
            rows.append({"portfolio": f"ML - TV long-only {p}", "weighting": w, "basis": basis} | against(x, y, "tv"))  # fmt: skip
rows.append(line("US market", "vw", "gross", market, None))
compare = pd.DataFrame(rows)


# ---- B. the two sides against the universe -------------------------------------------------------
def leg_returns(who, w):
    s = sims[who, "A", w, "ls"]
    x = s.r.pos
    return {leg: (x[leg] * s.r.ret).sum(axis=1) / x[leg].sum(axis=1) - rf for leg in ("long", "short")}


sides = []
for who in ("ML", "TV", "ML - TV"):
    for w in ("ew", "vw"):
        own, u = leg_returns(who[:2], w), universe[w]
        if who == "ML - TV":  # difference of each side; the universe cancels out
            tv, u = leg_returns("TV", w), 0.0
            own = {leg: own[leg] - tv[leg] for leg in own}
        for k0, k1 in ((1990, 2019), (1990, 1999), (2000, 2009), (2010, 2019)):
            m = (held // 100 >= k0) & (held // 100 <= k1)
            for name, x in (("long - universe", own["long"] - u), ("universe - short", u - own["short"]), ("long - short", own["long"] - own["short"])):  # fmt: skip
                b, t = ols_nw(x[m], F[m], 3)
                mm, mt = mean_t(x[m])
                se = abs(b[0] / t[0]) * 1200
                sides.append({"signal": who, "weighting": w, "period": f"{k0}-{k1}", "side": name, "mean": mm, "mean_t": mt, "alpha": b[0] * 1200,
                              "alpha_t": t[0], "alpha_lo": b[0] * 1200 - 1.96 * se, "alpha_hi": b[0] * 1200 + 1.96 * se})  # fmt: skip
sides = pd.DataFrame(sides)

# ---- C. the five quintiles -----------------------------------------------------------------------
ret = np.where(np.isnan(d["ret_next"]), d["mkt_next"][:, None], d["ret_next"])


def basket(x):
    return (x * ret).sum(axis=1) / x.sum(axis=1) - rf


def blocks(n, B, length, rng):
    """Stationary bootstrap of Politis and Romano."""
    idx = np.empty((B, n), int)
    idx[:, 0] = rng.integers(n, size=B)
    new = rng.random((B, n)) < 1 / length
    for i in range(1, n):
        idx[:, i] = np.where(new[:, i], rng.integers(n, size=B), (idx[:, i - 1] + 1) % n)
    return idx


idx = blocks(T, 5000, 10, np.random.default_rng(20270101))


def monotonic(D):
    """Patton and Timmermann (2010). Null: some step does not increase. p small = increasing from Q1 to Q5."""
    mu, sd = D.mean(axis=0), D[idx].mean(axis=1)
    se = sd.std(axis=0)
    return float((((sd - mu) / se).min(axis=1) >= (mu / se).min()).mean())


quint, mono = [], []
for who in ("ML", "TV"):
    for w in ("ew", "vw"):
        st = sims[who, "A", w, "ls"].r.state
        base = np.where(st.ok & st.big, d["mv"] if w == "vw" else 1.0, 0.0)
        R = np.column_stack([basket(np.where(st.quintile == q, base, 0.0)) for q in range(1, 6)])
        for q in range(5):
            s = P.stats(R[:, q], rf, F)
            a = alpha_t(R[:, q])
            quint.append({"signal": who, "weighting": w, "quintile": q + 1, "firms": float((base * (st.quintile == q + 1) > 0).sum(axis=1).mean()), "mean_excess": s["mean"] * 100,
                          "cagr": s["cagr"] * 100, "vol": s["vol"] * 100, "sharpe": s["sharpe"], "beta": s["marketBeta"], "alpha": a[0], "alpha_t": a[1],
                          "vs_universe": mean_t(R[:, q] - universe[w])[0], "vs_universe_t": mean_t(R[:, q] - universe[w])[1]})  # fmt: skip
        Z = np.column_stack([np.ones(T), F])
        resid = R - F @ np.linalg.lstsq(Z, R, rcond=None)[0][1:]  # alpha + error of each quintile
        for what, X in (("mean", R), ("alpha", resid)):
            m = X.mean(axis=0)
            mono.append({"signal": who, "weighting": w, "measure": what, "steps_up": int((np.diff(m) > 0).sum()), "smallest_step": float(np.diff(m).min() * 1200),
                         "q5_q1": float((m[4] - m[0]) * 1200), "q5_q3": float((m[4] - m[2]) * 1200), "q3_q1": float((m[2] - m[0]) * 1200), "p_not_increasing": monotonic(np.diff(X, axis=1))})  # fmt: skip
quint, mono = pd.DataFrame(quint), pd.DataFrame(mono)
mono["p_not_increasing_holm8"] = np.minimum(1, np.maximum.accumulate(np.sort(mono["p_not_increasing"]) * np.arange(8, 0, -1)))[mono["p_not_increasing"].rank(method="first").astype(int) - 1]  # fmt: skip


# ---- D. from the market to the eligible universe -------------------------------------------------
def french(name, title, last=LAST):
    """Monthly block under ``title``: index yyyymm, nothing after 2019-12."""
    lines = _read_zip_text(FRENCH / name).splitlines()
    i = next(k for k, x in enumerate(lines) if title in x) + 1
    out, seen = {}, False
    for x in lines[i:]:
        c = [v.strip() for v in x.split(",")]
        if c[0].isdigit() and len(c[0]) == 6:
            seen = True
            if int(c[0]) <= last:
                out[int(c[0])] = [float(v) for v in c[1:]]
        elif seen:
            break
    return pd.DataFrame(out).T


def breakpoints(name, skip):
    rows = [x.split(",") for x in _read_zip_text(FRENCH / name).splitlines()]
    return {
        int(r[0]): np.array(r[skip:], float) for r in rows if r[0].strip().isdigit() and int(r[0][:4]) <= 2019
    }


size = {k: french("Portfolios_Formed_on_ME_CSV.zip", t) for k, t in (("vw", "Average Value Weight Returns -- Monthly"), ("ew", "Average Equal Weighted Returns -- Monthly"), ("n", "Number of Firms"), ("me", "Average Firm Size"))}  # fmt: skip
size = {k: v.loc[held].to_numpy()[:, 9:] for k, v in size.items()}  # ten deciles
two = {k: french("25_Portfolios_5x5_CSV.zip", t).loc[held].to_numpy() for k, t in (("vw", "Average Value Weighted Returns -- Monthly"), ("ew", "Average Equal Weighted Returns -- Monthly"))}  # fmt: skip
assert min(v.min() for v in (*size.values(), *two.values())) > -99
me, bm = breakpoints("ME_Breakpoints_CSV.zip", 2), breakpoints("BE-ME_Breakpoints_CSV.zip", 3)

mv, fund_b = d["mv"], d["fund_B"]
at = {int(v): i for i, v in enumerate(formed)}
# Size of last June, as in the library; the current one for who was not there. Book to market of last December.
dec10, sz5, bm5 = (np.full((T, N), -1) for _ in range(3))
for t, v in enumerate(formed.tolist()):
    y, mo = divmod(v, 100)
    june = (y if mo >= 6 else y - 1) * 100 + 6
    old = mv[at[june]] if june in at else np.full(N, np.nan)
    now = np.isnan(old)
    for cut, where in (
        (np.arange(1, 18, 2), dec10),
        (np.arange(3, 16, 4), sz5),
    ):  # columns: 5%, 10%, ... 100%
        for who, m, key in ((~now, old, june), (now, mv[t], v)):
            b = me[key][cut]
            where[t] = np.where(who & ~np.isnan(m), np.searchsorted(b, np.nan_to_num(m), "left"), where[t])
    last = (june // 100 - 1) * 100 + 12
    k = at.get(last, t)
    ratio = np.where(np.isnan(fund_b[k]), fund_b[t], fund_b[k]) / np.where(
        np.isnan(mv[k]) | np.isnan(fund_b[k]), mv[t], mv[k]
    )
    bm5[t] = np.where(
        ratio > 0, np.searchsorted(bm[june // 100][[3, 7, 11, 15]], np.nan_to_num(ratio), "left"), -1
    )

panel = read_design(load_config("replication.yaml").panel_path(), ["id", "date", "in_sample", "M"], pd.Timestamp("2019-12-31"))  # fmt: skip
raw = read_design(load_config("replication.yaml").interim("market.parquet"), ["id", "date", "ret", "mv"], pd.Timestamp("2019-12-31"))  # fmt: skip
dates = (
    pd.PeriodIndex([f"{v // 100}-{v % 100:02d}" for v in formed], freq="M")
    .to_timestamp(how="end")
    .normalize()
)
ids = np.array(sorted(panel["id"].unique()))
all_mv = to_matrix(panel, "M", dates, ids)
nxt = raw[raw["id"].isin(set(ids))].copy()
nxt["date"] = nxt["date"] - pd.offsets.MonthEnd(1)
all_ret = to_matrix(nxt, "ret", dates, ids)
all_ret[:, [i for i, k in enumerate(ids) if k in store.row]] = d["ret_next"][
    :, [store.row[k] for k in ids if k in store.row]
]
all_ret = np.where(all_ret > 3, np.nan, all_ret)


def wide(w):
    x = np.where((all_mv > 0) & ~np.isnan(all_ret), all_mv if w == "vw" else 1.0, 0.0)
    return (x * np.nan_to_num(all_ret)).sum(axis=1) / x.sum(axis=1) - rf


ok = sims["ML", "A", "ew", "long"].r.state.ok
big = sims["ML", "A", "ew", "long"].r.state.big
chain = {
    "1 US market (CRSP, VW)": market,
    "2 All the US firms of the download, VW": wide("vw"),
    "3 Firms that can be valued and traded, VW": basket(np.where(ok, mv, 0.0)),
    "4 The same firms, EW": basket(np.where(ok, 1.0, 0.0)),
    "5 Without the smallest (floor), EW": universe["ew"],
}
assert np.allclose(chain["3 Firms that can be valued and traded, VW"], universe["vw"])
steps, prev = [], None
for name, x in chain.items():
    s = P.stats(x, rf, F)
    row = {
        "step": name,
        "mean_excess": s["mean"] * 100,
        "cagr": s["cagr"] * 100,
        "vol": s["vol"] * 100,
        "sharpe": s["sharpe"],
        "beta": s["marketBeta"],
    }
    if prev is not None:
        row |= dict(zip(("alpha", "alpha_t"), alpha_t(x)[:2], strict=True))
        row |= dict(zip(("step_mean", "step_t"), mean_t(x - prev), strict=True))
    steps.append(row)
    prev = x
steps = pd.DataFrame(steps)


def matched(x, cell, table, k):
    """Return of CRSP portfolios with the weight our firms ``x`` have in each cell."""
    use = np.where(cell >= 0, x, 0.0)
    share = np.stack([(use * (cell == j)).sum(axis=1) for j in range(k)], axis=1)
    share /= share.sum(axis=1, keepdims=True)
    return (share * table).sum(axis=1) / 100 - rf, share


twins, bysize = [], []
cell25 = np.where((sz5 >= 0) & (bm5 >= 0), sz5 * 5 + bm5, -1)
periods = ((1990, 2019), (1990, 1999), (2000, 2009), (2010, 2019))
books = {"Eligible universe": {w: weights[w] for w in ("ew", "vw")}}
for who in ("ML", "TV"):
    books[f"{who} long (Q5)"] = {w: np.where(ok & (big | (w == "vw")) & (sims[who, "A", w, "ls"].r.state.quintile == 5), 1.0 if w == "ew" else np.nan_to_num(mv), 0.0) for w in ("ew", "vw")}  # fmt: skip
    books[f"{who} short (Q1)"] = {w: np.where(ok & (big | (w == "vw")) & (sims[who, "A", w, "ls"].r.state.quintile == 1), 1.0 if w == "ew" else np.nan_to_num(mv), 0.0) for w in ("ew", "vw")}  # fmt: skip
for name, by in books.items():
    for w in ("ew", "vw"):
        x = basket(by[w])
        s10, share = matched(by[w], dec10, size[w], 10)
        s25, _ = matched(by[w], cell25, two[w], 25)
        for k0, k1 in periods:
            m = (held // 100 >= k0) & (held // 100 <= k1)
            row = {"portfolio": name, "weighting": w, "period": f"{k0}-{k1}", "own": x[m].mean() * 1200, "market": market[m].mean() * 1200,
                   "crsp_same_size": s10[m].mean() * 1200, "crsp_same_size_value": s25[m].mean() * 1200}  # fmt: skip
            for c, y in (("gap_size", x - s10), ("gap_size_value", x - s25)):
                row[c], row[c + "_t"] = mean_t(y[m])
            twins.append(row)
for w in ("ew", "vw"):
    for j in range(0, 10, 2):
        two_dec = ok & (dec10 // 2 == j // 2)
        x = np.where(two_dec, 1.0 if w == "ew" else np.nan_to_num(mv), 0.0)
        have = x.sum(axis=1) > 0
        nn, cap = size["n"][:, j : j + 2], size["me"][:, j : j + 2] * size["n"][:, j : j + 2]
        c = ((nn if w == "ew" else cap) * size[w][:, j : j + 2]).sum(axis=1) / (nn if w == "ew" else cap).sum(
            axis=1
        ) / 100 - rf
        own = (x * ret).sum(axis=1) / np.maximum(x.sum(axis=1), 1e-300) - rf
        g, t = mean_t((own - c)[have])
        bysize.append({"weighting": w, "nyse_size_quintile": j // 2 + 1, "our_firms": two_dec.sum(axis=1).mean(), "crsp_firms": nn.sum(axis=1).mean(), "months": int(have.sum()),
                       "own": own[have].mean() * 1200, "crsp": c[have].mean() * 1200, "gap": g, "gap_t": t})  # fmt: skip
twins, bysize = pd.DataFrame(twins), pd.DataFrame(bysize)
cover = pd.DataFrame([{"held": h, "crsp_firms": size["n"][t].sum(), "our_firms": int(ok[t].sum()), "share_of_crsp_value": float(np.nansum(mv[t] * ok[t]) / (size["n"][t] * size["me"][t]).sum())}
                      for t, h in enumerate(held.tolist()) if h in (199002, 199912, 200912, 201912)])  # fmt: skip

OUT.mkdir(parents=True, exist_ok=True)
pd.set_option(
    "display.width", 250, "display.max_columns", 40, "display.max_rows", 200, "display.max_colwidth", 45
)
for name, df in (("comparacion", compare), ("lados", sides), ("quintiles", quint), ("monotonia", mono), ("puente", steps), ("mismo_tamano", twins), ("por_tamano", bysize), ("cobertura", cover)):  # fmt: skip
    df.round(4).to_csv(OUT / f"{name}.csv", index=False, lineterminator="\n")
    print(f"\n== {name}\n{df.round(2).to_string(index=False)}")
