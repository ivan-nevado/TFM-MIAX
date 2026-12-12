# Portfolio catalogs, design period 1990-2019 (2026-12-12)

    relval portfolios --catalog main,exploratory --period design --out docs/experiments/results/portfolios_catalog_20261212

Code `ml/src/relval/portfolios/` (commit `88232fd`, clean tree), catalogs `ml/configs/portfolios/main.yaml`
and `exploratory.yaml`. Stored test predictions only: nothing trained. Formation January 1990 -
November 2019, holding February 1990 - December 2019 (359 months). **Not frozen**: the
specification can still change before `FROZEN.yaml` is written and 2020-2025 is computed once.

## Files

| File | Content |
|---|---|
| `specs.csv` | one row per portfolio: `spec_id` (hash of construction, signal, treatment, seeds), name, catalog, role, every construction field |
| `metrics.csv` | per `spec_id`, series (each seed and `mean of seeds`) and subset (all months, excluding the 36 E6a search months, three decades): mean, NW t and p, Sharpe, FF6 alpha, loadings, adjusted R2, information ratio, volatility, max drawdown, turnover, firms per leg |
| `tests_main.csv` | Holm families 1-3 for each treatment, tests on the seed-mean series, per-seed range next to them |
| `tests_exploratory.csv` | 552 exploratory portfolios, all months: unadjusted p and Benjamini-Hochberg q |
| `returns_monthly_seedmean.parquet` | monthly seed-mean series of every spec (ret, gross, turnover, firms per leg) |
| `table3_vw_*`, `ia7_ew_*` | Table 3 (value weights) and Table IA.7 (equal weights) layout, paper's GBM and benchmarks next to the published values; `mvfill` / `exclude`, seed mean / headline seed |
| `manifest.json` | commit, catalog hashes, prediction hash before and after, regression check |

Per-seed monthly series and the firm weights of the main portfolios (headline seed) are in
`data/portfolios/portfolios_catalog_20261212/` (licensed, not committed).

## Specification

- Signal of month t: ε = M̂/M − 1 from the model whose test block holds the firm-month; combined
  signal = mean cross-sectional percentile rank of the three targets (firms with at least two);
  consensus = mean rank over the six models, or votes (Q5 / Q1 in at least 5 of 6 models).
- Main: NYSE quintiles, Q5 − Q1, held in t+1, value weights by M of t; equal weights without firms
  below the NYSE 20th size percentile (computed among firms with a signal, as in
  `portfolios_20261212`). FF6 alpha, Newey-West 3 lags.
- Treatments of the 7.3% missing returns of t+1: `mvfill` (main, **provisional** until the LSEG
  re-download: missing return replaced by mv(t+1)/mv(t) − 1) and `exclude` (robustness; equals
  `portfolios_20261212`). See `missing_returns_20261212` and `DEVIATIONS.md`.
- Holding: a firm without a return in a holding month leaves the position, the leg is renormalised.
  Horizons > 1 month: overlapping formations (Jegadeesh-Titman), buy and hold within each.
  Turnover per leg = Σ|w(start of m) − w(end of m−1 after drift)| (buys plus sells), the L-S figure
  adds both legs; costs = bp × turnover.
- Sector: TRBC economic sector (static, 99.9% coverage); FF12 as variant (27% of firm-months
  without SIC drop out). Sector-neutral and by-sector sorts use all-firm breakpoints within the
  sector and need 10 firms in the sector-month. TRBC Real Estate is thin (REITs are excluded).
- The US-only variant was dropped: the panel has no firm with a non-US ISIN (they are filtered in
  `LsegAdapter._market`, `in_universe = is_us & ~is_reit & exchange`).

## Checks

- Exclude treatment reproduces `portfolios_20261212`: 194 series (6 models × 3 targets × 5 seeds ×
  VW/EW + 7 benchmarks × VW/EW), monthly returns identical to 6 decimals, statistics to 4e-15.
- Stored predictions: SHA-256 `7e3fb649…` before and after, the same as `portfolios_20261212`.
- Every main model portfolio has 359 holding months (benchmarks BL: 356, as before); no holding
  month outside February 1990 - December 2019.
- Tests (`ml/tests/test_portfolio_engine.py`): engine = `paper_portfolios.sort_returns`; synthetic
  point-in-time test for every construction (horizons, rebalancing, top-k, sector, size, quality,
  costs, long-only) × signal (model, combined, consensus rank, votes): changing signals, firm data
  and returns after month m leaves returns, turnover and positions up to m unchanged; an oracle
  signal equal to the return of t+1 earns a large spread and a stale one nothing.

## Results (seed-mean series, % per month)

**Family 1, Q5 − Q1 FF6 alpha, all months (36 tests per treatment, Holm).**

| Treatment | Weighting | Alpha range (6 models × 3 targets) | Mean range | p < 0.05 raw | Holm < 0.05 |
|---|---|---|---|---|---|
| mvfill | VW | 0.13 - 0.32 | 0.13 - 0.33 | 2 | 0 |
| mvfill | EW | 0.35 - 0.45 | 0.36 - 0.48 | 18 | 18 |
| exclude | VW | 0.10 - 0.30 | 0.10 - 0.30 | 1 | 0 |
| exclude | EW | 0.29 - 0.39 | 0.28 - 0.41 | 18 | 6 |

Paper (Table 3 / IA.7, GBM, 1980-2019): VW mean 0.35-0.42***, EW mean 0.45-0.56***, EW FF6 alpha
0.49-0.56***. The fill raises EW alphas by 0.05-0.08 and decides how many survive Holm.

**Family 2, by decade (108 tests).** Holm-significant only VW 2000-2009 (11 of 18 with mvfill, 9
with exclude; mean alpha 0.90). VW 1990s −0.19 / −0.29, 2010s ≈ 0.02; EW 0.50 / 0.48 / 0.03 in
the three decades (mvfill), none significant after Holm.

**Family 3, M6a − paper GBM (6 tests).** Differences +0.03 to +0.06 (mean), alphas −0.01 to +0.07,
none significant (smallest Holm p 0.53 mvfill, 0.65 exclude).

**Exploratory (552 portfolios, 132 with BH q < 0.05).** Ranges over the paper's GBM and M6a and
the three targets (FF6 alpha unless stated):
- Size × ε: the spread lives in small firms. Smallest NYSE size tercile 0.96-1.19 (t 3.7-5.9),
  middle 0.26-0.42, largest 0.02-0.22 (t ≤ 1.6).
- Horizon (EW): 0.37-0.45 at 1 month (family 1), 0.20-0.26 at 3, 0.11-0.17 at 6, −0.03 to 0.04 at
  12. Quarterly rebalancing 0.08-0.26, annual −0.12 to −0.01.
- Costs: turnover of the base L-S 1.3 (EW) and 1.4 (VW) a month, both legs. At 10 bp EW 0.21-0.33,
  VW −0.01 to 0.19; at 25 bp EW −0.02 to 0.14, VW −0.26 to 0.01; at 50 bp all negative.
- Long-only Q5 vs market: EW +0.60 to +0.66 a month (alpha 0.42-0.47, t ≈ 5), VW +0.20 to +0.34
  (alpha 0.10-0.28). Long-only Q1: alpha −0.09 to 0.06. The long leg carries the spread.
- Value + quality (long leg ROE > 0 and debt / assets below the month's median): Q5 − Q1 EW
  0.49-0.59, VW 0.23-0.42.
- Sector-neutral: TRBC EW 0.39-0.49, VW 0.11-0.35; FF12 EW 0.38-0.51, VW 0.30-0.52.
- Combined signal and six-model consensus (rank or votes): EW 0.40-0.47 (q ≤ 0.005), VW
  0.18-0.25 (n.s.), about the same as the single-target signals.
