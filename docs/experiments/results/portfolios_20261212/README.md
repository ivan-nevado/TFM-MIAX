# Long-short portfolios as in the paper (2026-12-12)

Made by `scripts/paper_portfolios.py` (specification in `ml/src/relval/evaluation/paper_portfolios.py`,
tests in `ml/tests/test_paper_portfolios.py`) from stored test predictions; nothing was trained and
nothing was read from AWS at run time. The 2,910 prediction files read (97 model-seed sets) have the
same SHA-256 before and after (`manifest.json`). `manifest.json` names the parent commit (d94b8f0): the script, the
module and the tests were committed together with these results, changed afterwards only by a lint
rename and `ruff format`. The replication report's portfolio tables
(`reports/replication/tables/`, 360 months up to January 2020) are kept as they were.

## Specification (paper, section 4.3, Table 3, Table IA.7, footnote 12)

| Item | Paper | Here |
|---|---|---|
| Signal | ε of month t | ε = M̂/M − 1 of month t from the stored test-block prediction (one per firm-month, checked) |
| Information | up to the end of month t | M at the end of t, accounting data with the panel's 3-month availability lag, models of month t fitted on other firms of month t |
| Portfolios | quintiles, NYSE breakpoints | the same |
| Strategy | long Q5 (cheapest), short Q1 (most expensive), held in t+1 | the same |
| Weights | value (Table 3); equal without firms below the NYSE 20th size percentile (IA.7) | the same; value weights are the equity value of month t |
| Months | 479 holding months, Feb 1980 – Dec 2019 | 359 holding months, Feb 1990 – Dec 2019 (formation Jan 1990 – Nov 2019); nothing after Dec 2019 |
| Tests | Newey-West, 3 lags | the same |
| Factor models | FF6; FF6 + 7 anomaly clusters (Geertsema and Lu 2020) | FF6 only: the cluster series are not published (searched 2026-12-12) |
| Models | the paper's GBM and benchmarks | the paper's GBM (L2) and the tuned GBM M6a on five seeds; also GBM L1, random forest, CatBoost and GBM + LASSO on five seeds; BL, IND and RRV on the headline seed |

Where the data do not allow the paper's specification (details in `docs/replication/DEVIATIONS.md`):

- **No delisting returns and no delisting reason.** Of the 77 delisted firms in the sample, 2 have
  their last valid return in January 1990 – November 2019; 1 of them is in the sample that month,
  with the return of t+1 missing (one firm-month). LSEG has no delisting code, so bankruptcies
  cannot be told from acquisitions: both versions are reported (0% and −30%, Shumway 1997).
- **Missing returns.** 30,758 formation firm-months (7.3%, 692 firms) have no return of t+1 although
  LSEG has the market value; they drop out of the portfolios (variant `market-value fill` puts them
  back with the change in market value).
- **NYSE flag and industry are today's.** The NYSE breakpoints use the current exchange. The current
  SIC enters ε (FF49 is one of the 97 inputs, defines the IND/BL/RRV peer groups and the exclusion of
  financials), so it also moves the sorts.
- **Survivor sample.** Almost only firms listed today; the paper's universe is every CRSP stock.
- **Panel guard.** Returns above +300% are missing in the panel (variant `no +300% filter` uses the
  raw returns).

## Files

| File | Content |
|---|---|
| `stats.csv` | one row per model, seed, weighting, variant and subset of months: mean, NW t, Sharpe, FF6 alpha, loadings, adjusted R², information ratio, average firms in Q1 and Q5 |
| `seed_summary.csv`, `.md` | the same over the five seeds: mean, range, seeds with p < 0.05 |
| `paired_m6a_minus_gbm.csv`, `.md` | monthly difference M6a − paper GBM (same target, seed, weighting, variant): NW mean and FF6 alpha, per seed and on the average of the five seeds |
| `table3_vw_headline.md`, `ia7_ew_headline.md` | Table 3 / IA.7 layout, headline seed 20230301, base variant, next to the paper's Table 3 |
| `ls_returns_base.csv` | monthly long-short returns of every series, base variant |
| `manifest.json` | commit, input digest, counts |

Subsets of holding months: all (359), 1990-1999 (119), 2000-2009 (120), 2010-2019 (120) and, for
M6a, the 323 months whose formation month was not one of the 36 used by the E6a search.

## Results (monthly %, mean over the five seeds; in brackets the seeds with p < 0.05 for the mean / the FF6 alpha)

Cross-check: on the headline seed the paper GBM's series equal the replication report's month by
month (difference below 1e-6); the only difference is that the report also holds January 2020.

| Weighting | Target | Paper GBM: mean / alpha | M6a: mean / alpha | M6a without search months | Paper (Table 3 / IA.7 not stored) |
|---|---|---|---|---|---|
| Value | m2b | 0.16 / 0.20 (0/1) | 0.23 / 0.28 (0/3) | 0.27 / 0.33 (0/4) | 0.37*** / 0.46*** |
| Value | v2a | 0.13 / 0.15 (0/1) | 0.16 / 0.14 (0/0) | 0.19 / 0.17 (0/0) | 0.42*** / 0.51*** |
| Value | v2s | 0.14 / 0.13 (0/0) | 0.18 / 0.12 (0/0) | 0.20 / 0.14 (0/0) | 0.35*** / 0.35*** |
| Equal | m2b | 0.30 / 0.32 (0/5) | 0.32 / 0.35 (0/5) | 0.33 / 0.35 (0/5) | |
| Equal | v2a | 0.37 / 0.35 (4/5) | 0.41 / 0.38 (4/5) | 0.41 / 0.37 (2/5) | |
| Equal | v2s | 0.34 / 0.29 (3/5) | 0.38 / 0.32 (2/5) | 0.36 / 0.29 (1/5) | |

- **Value-weighted: not significant.** No seed of the paper's GBM has a mean significant at 5%, and
  FF6 alphas are significant in at most 1 of 5 seeds (M6a m2b: 3 of 5). The paper reports means of
  0.35-0.42% and alphas of 0.35-0.51%, all at 1%. Our means are between a third and two thirds of
  the paper's.
- **Equal-weighted: alphas significant on every seed.** FF6 alphas 0.29-0.38% with p < 0.05 on 5 of
  5 seeds in all three targets, for both GBMs; means 0.30-0.41%, significant only in v2a and v2s on
  some seeds.
- **Loadings** (headline seed) match the paper's signs: positive HML, strongly negative UMD (−0.23
  to −0.41).
- **By decade the strategy is not stable.** 2000-2009 carries the result (value-weighted means
  1.03-1.38%, significant on 5 of 5 seeds); 1990-1999 is negative (value-weighted −0.52 to −0.75%,
  significant on 2 to 5 seeds except M6a in m2b) and 2010-2019 is about zero. The 1990s are the period
  with the fewest firms (514 a month in 1990) and the strongest survivor tilt.
- **M6a against the paper's GBM (paired, average of five seeds):** M6a earns more on average in
  every target and weighting (+0.02 to +0.07% a month) but no difference is significant (NW t
  0.5-1.6 on all months; per seed, 1 of 30 seed-target-weighting cells has p < 0.05). Without the
  search months the difference is smaller in 5 of 6 target-weighting cells. So a lower valuation
  error (−0.009 to −0.015 in med|ε|) does not translate into a measurably better trading signal.
- **Robustness** (change against `base`, every model and seed, all months):
  - delisting returns, 0% or −30%: one firm-month; means and alphas change by less than 0.0005;
  - raw returns without the +300% guard: means −0.02 to +0.03, alphas −0.03 to +0.04;
  - all-firm breakpoints: means −0.09 to +0.10, alphas −0.12 to +0.11 on single seeds; on the
    five-seed average of the two GBMs at most ±0.03;
  - missing returns filled with the change in market value: means −0.05 to +0.11 (two GBMs,
    five-seed average: +0.02 to +0.08), which makes the equal-weighted means significant on more
    seeds; value-weighted results stay insignificant.
- The other five-seed models (`seed_summary.csv`) give the same picture: equal-weighted alphas
  significant on 5 of 5 seeds for every model and target, value-weighted rarely significant
  (CatBoost m2b 2 of 5, GBM + LASSO at most 1 of 5).
