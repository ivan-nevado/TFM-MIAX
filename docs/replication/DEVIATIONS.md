# Deviations from the paper

Two things are kept apart throughout the project:

- **Method fidelity** is exact: every step is implemented as the paper describes and checked by
  deterministic tests (`ml/tests`).
- **Numerical agreement** is measured, reported and never forced. Our numbers differ from the
  paper's because the sample differs. Measured gaps are in `REPLICATION_REPORT.md`; this file
  lists the causes.

## 1. Data

| Difference | Measured | Expected effect |
|---|---|---|
| Source: LSEG Workspace, not CRSP/Compustat | — | Item definitions differ (below) |
| Period 1990-01 to 2019-12 (360 months), paper 1980–2019 (480) | — | No 1980s column in Tables 8 and 9; totals compared per month, never raw |
| Survivorship: almost only firms listed today. The download flags 139 firms as delisted (`origen = desl`); 125 have market data, and for 122 of them the last market value is in 2025 (one each in 2024, 2019 and 2018), so they were listed through 1990–2019. 77 of them are in the sample (12,601 firm-months, 3.0%) | 2,220 firms in the sample (paper 16,201); 1,170 firm-months per month (paper 3,775); 514 per month in 1990, 1,956 in 2019 | Fewer training rows per model (about 700 vs 2,265) raise errors, most in the 1990s; a sample tilted to large successful firms lowers them. Firms that failed or were taken over before about 2024 are almost all missing, so the bias is largest in the early years. In 2020–2025 the firms delisted in 2020–2023 are missing too |
| Four companies are in the download under two codes (LiveRamp, MGP Ingredients, CBIZ, Supernus) | Both copies are kept. Found on 2026-12-31 | At most 0.19 points a year of alpha in the 124 v3 portfolios (`docs/experiments/README.md`, "Companies that are twice"). In 60% of the months one copy trained the model that values the other: its error falls from about 0.24 to 0.04, but they are 0.45% of the sample and the published median error moves by less than 0.001. Viatris, Herc and Hertz carry the market value of another company in part of the sample. Results stay frozen; to correct when the panel is rebuilt |
| Higher multiples | median lnm2b 0.65 / lnv2a 0.08 / lnv2s 0.63 (paper 0.48 / −0.03 / 0.35) | Consequence of the survivor sample |
| Universe proxy from ISIN/CUSIP, TRBC and RIC suffix, not shrcd/exchcd | 547,642 universe firm-months, 2,716 firms | Exchange is today's, not historical: NYSE breakpoints are approximate |
| Only US firms (ISIN starting `US`, else a CUSIP starting with a digit; part of B7), applied in `LsegAdapter._market` before the panel | The universe file lists 1,097 of 4,902 firms with a non-US ISIN; none reaches the panel. So the portfolio variant "US-incorporated only against all" was removed (2026-12-12): it would compare the sample with itself | Approximates the paper's share codes 10 and 11, which also drop ADRs |
| Sector portfolios use today's TRBC economic sector (99.9% coverage), not a historical code; FF12 (from today's SIC) is a variant (decided 2026-12-12) | FF12 is missing for 27% of firm-months | A firm that changed sector is sorted by today's sector in every month |
| REITs excluded by our own rule (decision B7). The paper never mentions REITs: it keeps CRSP share codes 10 and 11 (section 3.2 and Table 1, p. 336), which leaves REITs out because CRSP codes them 18. LSEG has no share code, so we flag a REIT when the TRBC industry group is 601020 (Residential & Commercial REITs) or the name contains "REIT" | 188 firms flagged in the statics (187 by TRBC, 1 by name only); none in the sample. Consequence: TRBC Real Estate keeps only non-REIT real-estate firms (21 firms, 2,922 sample firm-months), so the by-sector portfolio of that sector is nearly empty | Same intent as shrcd 10/11, different classifier: a REIT that LSEG files under another TRBC group without "REIT" in its name stays in, and the other share codes the paper drops (ADRs, closed-end funds, units) are approximated by the US ISIN/CUSIP rule only |
| Financial firms are kept, as in the paper ("Neither do we exclude firms in the finance industries or regulated industries", section 3.2, pp. 336–337). Only `cash2assets_an` is set missing for them, as in its definition ("che/at for nonfinancial firms", appendix A.1, Table A.1, p. 367). Our decision (B8): financial = SIC 6000–6999 and, where LSEG has no SIC, TRBC sector Financials or Real Estate | 506 financial firms, 94,263 sample firm-months (22.4%) | No sample deviation. Where SIC is missing the TRBC fallback decides which firms lose `cash2assets_an` |
| Annual statements where no quarterly record is usable | 2.2% of sample firm-months (65% in 1990) | Annual data are older on average in 1990 |
| Restated fundamentals | — | Some look-ahead, as in Compustat quarterly |
| SIC is the current code and exists for 64% of firms | `industry` present in 73% of firm-months (paper 99%) | Industry less informative; IND, BL and RRV value fewer firms. The current SIC also reaches the portfolio sorts: FF49 is one of the 97 inputs of the GBM (and of CatBoost, the random forest and the LASSO), it defines the peer groups of IND, BL and RRV, and it decides which firms count as financial and so lose `cash2assets_an` (financial firms are not dropped), so it moves ε and therefore the quintile of a firm. A firm that changed industry is valued and sorted with today's industry in every month |
| Deferred taxes present in 44% of quarters | — | Book equity slightly understated where missing |
| Market value is company-level capitalisation | — | Slightly above CRSP's per-security value for dual-class firms |
| No cost of revenue for financial firms | `gpm_wr`, `gprof_wr` and their duplicates 78% coverage (paper 100%) | Gross-margin variables missing for banks and insurers |
| Receivables, inventories and current items sparse for financials | e.g. `debt2tang_an` 75% (paper 94%), `rect_turn_wr` 75% (91%) | More missing inputs; the GBM handles them |
| The 52 `_wr` ratios are computed by us, not taken from the WRDS suite | Four exact duplicate pairs | SHAP splits arbitrarily inside a pair; pairs are also reported summed |
| No delisting returns, and no delisting reason | Of the 77 delisted firms in the sample, 2 have their last valid return in January 1990 – November 2019 (the rest delisted in 2024–2026); in the sample that month: 1, with the return of t+1 missing: 1. LSEG gives no delisting code, so bankruptcies cannot be told from acquisitions | Portfolio returns of firms that delist are missing in the delisting month. Robustness in `docs/experiments/results/portfolios_20261212`: 0% and −30% (Shumway 1997) in that month |
| Missing monthly returns while the market value exists | 30,758 of 419,391 formation firm-months (7.3%, 692 firms, January 1990 – November 2019) have no return of month t+1: 25,120 (82%) before the firm's first LSEG return, 4,052 in gaps inside its return history, 1,584 of firms with no LSEG return at all, 2 after the last return. For 30,723 LSEG has the market value of t+1 | The paper's portfolios use CRSP returns for every listed stock. The rule fixed beforehand (`docs/experiments/results/missing_returns_20261212`) called for a re-download from LSEG (it fails for Random forest v2a and v2s: the missing share differs by 2.05 and 2.04 points across quintiles, limit 2). That download is not available, so the main treatment (`gapfill`, fixed 2026-12-12, `relval.portfolios.returns`) follows the reason a return is missing, not its effect on significance: months before the firm's first return are excluded (most likely the firm was not yet listed on a US exchange, so the return could not be earned), gaps inside the return history are filled with the change in market value (ignores dividends, counts share issues as returns); 4,039 firm-months are filled. Robustness: `exclude` (everything excluded, as `portfolios_20261212`) and `mvfill` (everything filled, 30,697 firm-months). The classification uses the firm's whole return history, which is cleaning of the holding-month return, not information in the signal. If the returns are re-downloaded, `returns_supplement` in `ml/configs/portfolios/sources.yaml` points to the file and they replace the fill wherever they exist, with no other change |
| Portfolios of the replication report have 360 holding months, February 1990 to January 2020 (the master prompt expected 359) | Valuation errors of December 2019 are held in January 2020, whose returns exist in LSEG (market data run to 2025) | One month after December 2019. The portfolios that follow the paper exactly (`scripts/paper_portfolios.py`, `docs/experiments/results/portfolios_20261212`) form portfolios January 1990 – November 2019 and hold them February 1990 – December 2019 (359 months, the counterpart of the paper's 479 from February 1980); the report's tables are kept as they were |
| Only the FF6 factor model | The paper's 13-factor model adds seven anomaly-cluster factors of Geertsema and Lu (2020, *Journal of Banking & Finance*); their monthly series are not published (searched 2026-12-12: authors' pages, the article's supplementary material, GitHub) | No "FF6 + 7 clusters" rows; alphas are FF6 only |

Coverage, mean and median of every input next to the paper's Table IA.4 are in
`reports/replication/tables/ia4_summary_statistics.csv`.

### Sample size against the team's earlier panel builder

The earlier script (not in this repository) reported 547,480 → 472,843 → 402,906 firm-months.
This implementation gives 547,642 → 494,076 → 421,392 with the same 2,716 universe firms. The
4.5% more firm-months with valid targets come from documented choices that the earlier counts
cannot be checked against: records are used for up to 12 months (C5), the annual fallback (C6)
and the fiscal-month alignment (C1). Target medians (0.65, 0.08, 0.63 vs 0.64, 0.07, 0.66),
beta coverage (69%) and industry coverage (73% vs 74%) agree.

## 2. Method

| Difference | Reason | Effect |
|---|---|---|
| RRV uses two leverage measures, not three | The paper's LEV3 is market leverage, built from the market value being predicted: using it leaks the target | Our RRV should fit ln M worse than the paper's (R²oos(ŷ) 0.83) and is a cleaner benchmark |
| BG uses 16 of the 28 items | The rest are not in the download (teq, pstkr, ao, lo, aco, lco, ni, xido, ibcom, do; seq and icapt are linear combinations of items included) | Approximate; labelled so everywhere |
| HP not run | TNIC is keyed by gvkey (see BLOCKERS) | Table 2 has no HP rows |
| 13-factor model not run | The seven anomaly-cluster factors are not public (see BLOCKERS) | Table 3 has the mean and FF6 panels only |
| Complete-case models skip small months | With all 97 inputs required, some early months have fewer than 40 training firms | LASSO and GBM "nm" rows cover fewer months |
| RRV covers few firm-months and has a few exploding predictions | Industries need 30 fitting firms and an FF49 industry (73% of firm-months have one); a five-variable regression on 30 firms extrapolates badly for unusual firms, and exp() of the prediction then explodes | RRV values about 38% of firm-months; its median error is robust, its dollar RMSE and R²oos(M̂) are dominated by about ten firm-months. Kept as the method gives it; compare on the common sample |
| LightGBM 3.2.1 as in the paper | Pinned in `ml/pyproject.toml` with NumPy < 2 | None |

## 3. "Paper silent" defaults

Listed with their config keys in `DECISIONS.md` section E (blocks and seeds, validation block,
early stopping, categorical industry, minimum sizes, R²oos training mean, LASSO penalty) and
section F (portfolio conventions, category orientation, decades, peer-weight divisors). The seed
spread of every Table 2 metric is reported next to the headline numbers.

## 4. Against the team's plan

The plan (`docs/paper/Replica_paper1_y_extensiones_revisado_v3.docx`, section 1) sets success
criteria that are in places stricter than the master prompt's findings, which
`REPLICATION_REPORT.md` checks:

| Plan | Criterion | Result |
|---|---|---|
| R3 | The GBM beats every benchmark in almost every month | Holds against IND, BL and BG (99.7–100% of months). Not against RRV on its own 38% of firm-months: the GBM is lower in 47% / 38% / 28% of months (m2b / v2a / v2s). On the common sample the GBM is lower (0.287 / 0.288 / 0.301 against 0.357) |
| R5 | Long–short returns and alphas positive **and significant** | Holds only in part. Value-weighted: positive means (0.12 / 0.14 / 0.18% a month) and FF6 alphas, none significant. Equal-weighted: FF6 alphas significant (0.35 / 0.35 / 0.27%). Finding 6 of the report asks only for positive means, so it "holds" |
| R6 | Profitability, growth and efficiency lead the SHAP importance | m2b: Profitability, then Growth. v2s: Efficiency, then Profitability. v2a: Profitability, then **Solvency** (Growth is fourth), so finding 4 of the report does not hold |

The extensions of the plan (E0–E4) are not the experiments named E1–E6 in this repository; the
correspondence and the differences are in `docs/experiments/README.md`.

## 5. What the sensitivity runs measure

| Limitation | Run | Table |
|---|---|---|
| Thin, biased early sample | Metrics by decade and by year | `table2_by_decade`, `table2_by_year` |
| Delisted firms | Listed-today firms only | `sensitivity_runs`, `sensitivity_listed_subsample` |
| Industry coding | Categorical against numeric | `sensitivity_runs` |
| Beta history | Minimum of 24, 36, 48, 60 months | `sensitivity_runs` |
| Block assignment | Five seeds | `table2_seed_spread` |
| Definition switches | Rebuild the panel with another `panel.definitions` and compare `ia4_summary_statistics` | See DECISIONS section D |

## 6. Portfolio phase and test period (decided 2026-12-12)

The paper has a single sample, 1980–2019, and tests each portfolio on its own. The choices below are ours, made to keep the design and test periods apart. The reasons and the alternatives considered are in `PROGRESS.md`, "Portfolio phase".

| Difference | What we do | Effect |
|---|---|---|
| Design and test periods | Everything is decided on 1990–2019 (359 holding months) and frozen in `ml/configs/portfolios/FROZEN.yaml`. 2020–2025 (71 holding months, formation January 2020 – November 2025) is computed once with the frozen specification | The test period is too short for significance: it shows sign and size |
| Predictions for 2020–2025 | Protocol A is the paper's monthly protocol on 2020–2025. Protocol C trains once on January 2015 – December 2019, with each firm fixed in one of five blocks by a hash of its id and seed, and predicts the held-out block over 2020–2025. Protocol B (trained up to 2019, random validation firms) was dropped because C controls all of its leaks and more. Hyperparameters, seeds and the GBM + LASSO weight 0.80 are frozen | A repeats the design signal; C measures how a model trained on the past works on new firms and months. C's references (IND, BL, RRV) come from A and use same-month information, which favours them |
| Portfolios v3 (2026-12-30) | A second engine, beside the frozen one: predictions averaged over seeds and models before sorting, slower management, 25 bp costs, market return for a missing return of t+1, 5% cap per firm. Rules: `docs/experiments/carteras_v3_especificacion_20261230.md` | Not comparable with the paper's tables; the paper-style portfolios stay the reference for the replication |
| Inference | Formal tests on the mean series of the five seeds, with the per-seed range shown. Holm within three families (Q5 − Q1 alphas, alphas by decade, paired M6a − paper GBM). Benjamini-Hochberg q for the exploratory catalog | Stricter than the paper's single tests: fewer results are called significant |
| Construction rules beyond the paper | Turnover counts buys and sells; by-sector portfolios need at least 10 firms per sector and month. The EW size floor (NYSE 20th percentile) is computed among firms with a signal | Conventions; they affect the exploratory portfolios only, except the EW floor, which follows the paper |
