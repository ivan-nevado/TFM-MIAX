# Portfolio catalogs, design period 1990-2019, frozen specification (2026-12-12)

    relval portfolios --catalog main,exploratory --period design --out docs/experiments/results/portfolios_design_20261212
    relval portfolios --freeze --out docs/experiments/results/portfolios_design_20261212

Code `ml/src/relval/portfolios/` at commit `2bd716f` (clean tree); catalogs `main.yaml`,
`exploratory.yaml`; source `design` of `sources.yaml`. Formation January 1990 - November 2019,
holding February 1990 - December 2019 (359 months). Stored test predictions only, nothing trained.
This snapshot is the one the specification was frozen on (`ml/configs/portfolios/FROZEN.yaml`).
It replaces `portfolios_catalog_20261212` (kept as it was), whose main treatment was the
provisional fill of every missing return.

Same files as `portfolios_catalog_20261212` (see its README): `specs.csv`, `metrics.csv`,
`tests_main.csv`, `tests_exploratory.csv`, `returns_monthly_seedmean.parquet`, Table 3 / IA.7
layouts per treatment next to the paper, `manifest.json`. Per-seed series and weights:
`data/portfolios/portfolios_design_20261212/` (not committed).

## Treatments of missing returns of t+1 (`relval.portfolios.returns`)

| Treatment | Role | Firm-months with a return of t+1 (of 419,391) |
|---|---|---|
| `gapfill` | main: gaps inside the firm's return history filled with mv(t+1)/mv(t) − 1; months before its first return (or after its last) excluded | 392,672 (4,039 filled) |
| `exclude` | robustness: everything missing excluded (= `portfolios_20261212`) | 388,633 |
| `mvfill` | robustness: everything filled | 419,330 |

Chosen by the reason a return is missing, not by significance (`DEVIATIONS.md`). Re-downloaded
returns can be plugged in through `returns_supplement` in `sources.yaml`.

## Checks

`exclude` reproduces `portfolios_20261212` (194 series, returns identical to 6 decimals, statistics
to 4e-15); predictions SHA-256 `7e3fb649…` before and after; 359 holding months for every model
portfolio; tests in `ml/tests/test_portfolio_engine.py` (point in time for every construction and
signal, treatments by reason, supplement never overwrites, code free of source-specific names).

## Results (seed-mean series, % per month)

**Family 1, Q5 − Q1 FF6 alpha, all months (36 tests per treatment, Holm).**

| Treatment | Weighting | Alpha range | t range | p < 0.05 raw | Holm < 0.05 |
|---|---|---|---|---|---|
| gapfill (main) | VW | 0.10 - 0.30 | 0.71 - 2.04 | 1 | 0 |
| gapfill (main) | EW | 0.29 - 0.39 | 2.49 - 3.58 | 18 | 7 |
| exclude | VW | 0.09 - 0.30 | 0.69 - 2.02 | 1 | 0 |
| exclude | EW | 0.29 - 0.39 | 2.43 - 3.51 | 18 | 6 |
| mvfill | VW | 0.13 - 0.32 | 0.95 - 2.25 | 2 | 0 |
| mvfill | EW | 0.35 - 0.45 | 3.05 - 4.23 | 18 | 18 |

Main treatment, EW, Holm < 0.05: M6a v2a and m2b, GBM paper v2a, GBM L1 v2a, CatBoost v2a and
m2b, GBM + LASSO v2s (smallest t 2.49, Random forest). Every seed of every EW model has p < 0.05.
Paper (1980-2019): VW mean 0.35-0.42***, EW FF6 alpha 0.49-0.56***.

**Family 2, by decade (main treatment).** Only VW 2000-2009 survives Holm (10 of 18; alphas
0.78-1.13). VW 1990s −0.38 to −0.12, 2010s −0.02 to 0.14; EW 0.21-0.33 / 0.42-0.58 / −0.04 to 0.14.

**Family 3, M6a − paper GBM.** Mean differences 0.02-0.07, alphas −0.01 to 0.09, none significant
(smallest Holm p 0.61).

**Exploratory (552 portfolios, main treatment; 88 with BH q < 0.05).** GBM and M6a, three targets:
- Size × ε: smallest NYSE size tercile 0.77-1.10 (t 3.1-5.5), middle 0.24-0.40, largest −0.01 to 0.20.
- Horizon (EW): 0.29-0.39 at 1 month, 0.18-0.24 at 3, 0.09-0.16 at 6, about 0 at 12; quarterly
  rebalancing 0.06-0.22, annual negative.
- Costs (turnover 1.4 a month, both legs): at 10 bp EW 0.15-0.27; at 25 bp EW −0.09 to 0.09 and VW
  negative; at 50 bp all negative.
- Long-only Q5 alpha: EW 0.40-0.44 (t ≈ 4.7), VW 0.09-0.28; long-only Q1 about 0.
- Value + quality Q5 − Q1: EW 0.33-0.44, VW 0.16-0.34. Sector-neutral (TRBC): EW 0.34-0.44,
  VW 0.10-0.33; FF12: EW 0.28-0.42, VW 0.25-0.47.
- Combined signal and six-model consensus: EW 0.32-0.41 (q ≤ 0.03), VW 0.15-0.23 (n.s.).
- TRBC Real Estate by-sector portfolio is nearly empty (REITs excluded, decision B7).
