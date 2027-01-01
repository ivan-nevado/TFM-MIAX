# Progress

Read this first when starting or resuming: where the project stands, what was decided and what is next. Results are in
[`docs/experiments/README.md`](../experiments/README.md); the web tool, in [`docs/tool.md`](../tool.md).

## Where the project stands (2027-01-01)

| Block | State | Where |
|---|---|---|
| Replication of Geertsema & Lu (1990–2019, LSEG) | Finished, 2026-11-16 | Below; `DEVIATIONS.md`, `BLOCKERS.md` |
| Model extensions E1–E9 | Finished. Best model: tuned GBM (E6a, M6a in the thesis); the tuned networks come close, none beats it | `docs/experiments/README.md` |
| Explainability and studies A, B, C, D | Finished, 2026-12-30: 41 hypotheses fixed beforehand, 33 held | `docs/experiments/resumen_final_20261230.md` and `plan_analisis_financiero.md`; summary in the same README, "Financial analysis"; `docs/experiments/explainability.md` |
| Portfolios, frozen catalog (702 specifications) | Frozen on 2026-12-12 | `ml/configs/portfolios/FROZEN.yaml` |
| Portfolios, families A–G (v3, 124 portfolios, 60 tests) | Closed on 2026-12-30, preliminary. Main signal: ensemble of four models and three multiples; monthly management as reference | Same README, "Portfolios: the seven families A–G" |
| Against the US market, stock picking, quintiles | Done on 2027-01-01, descriptive | Same README, "Against the US market" |
| Web tool | On AWS. The portfolio simulator is open to the project team only | `docs/tool.md` |
| Test period 2020–2025 | Panel and configs ready. **Not run and not read** | "Next", below |
| LLM qualitative scores (main contribution of the thesis), one value from the three multiples, model without `CAPMbeta` for unlisted firms, use cases | **Not started**, no code | "Next", below |

**What can be said today**

1. On the same firms the GBM values better than every benchmark we could run, with errors close to the paper's; tuning it improves them.
2. Mispricings close in the following year, but only 38–51% of it is the price moving.
3. There is no statistical evidence that AI beats Traditional Value in portfolios, nor that the signal beats the eligible universe after costs (+2.2 points a year EW, t 1.55; +1.8 VW, t 0.97). What there is comes from 2000–2009.
4. Long-only portfolios beat the US market (15.7% against 10.4%), but so does our whole universe (14.0% after costs): our firms did better than CRSP firms of the same size and book to market, which is what survivorship would do.
5. Everything is on survivors and restated accounts. A panel with delisted firms can change any of these points.

## Next

1. **Delisted firms.** The improvement that matters most: it decides points 3 and 4. What to download is in `BLOCKERS.md`, section 7; what to fix first and the steps, in `docs/REPRODUCE.md`, section 6.
2. **2020–2025 (waiting for the team's OK).** About 70 hours on the 4-vCPU Spot queue and 7–8 USD of jobs, plus the fixed dev cost meanwhile: protocol A about 44 h, protocol C 21–31 h, the rest 3 h. Without the random forest, about 30 h. It is computed once, with the frozen specification. Steps: new training image; `oos/panel_2015_2025.yaml` panel job; `oos/a_*` arrays and blend; `oos/c_*` jobs with the `temporal` stage and blend; download, then `relval portfolios --period test_a` and `--period test_c`. The raw files on S3 are identical to the local ones, and the local 2015–2025 panel repeats the 1990–2019 panel's 2015–2019 rows exactly. Commands: `docs/REPRODUCE.md`. Better after point 1, if the data arrive.
3. **LLM contribution.** Decide what the LLM scores and how each score is dated, so that no firm-month uses later information, then a pilot for the format and the cost. The tutors dropped the 10-K filings on 2026-12-09; the source is open. Write down the reference model before starting: the plan's section 13 uses the 97 inputs with the paper's hyperparameters and, as a second version, hyperparameters tuned per arm; the tuned GBM is the strongest model without LLM scores.
4. **LSEG licence**, to confirm: it conditions the simulator, and the pages that show data by firm (`BLOCKERS.md`, section 8).
5. **Data to correct when the panel is rebuilt**, never before, because everything would have to be retrained and frozen again: four companies under two codes (`docs/experiments/README.md`, "Companies that are twice"); Viatris, Herc and Hertz with the market value of another company in part of the sample; possible REITs that rule B7 misses (TCI, ARL, SRG, IOR, CoreCivic, Howard Hughes). Returns of the 692 firms, if they are downloaded again, enter through `returns_supplement` with no code change.
6. Train a model without `CAPMbeta`, needed to value unlisted firms.
7. SHAP of the tuned GBM against the L2 and L1 GBMs (the values are in S3), and the extreme predictions of BL (below).
8. Decide on `feature/visual-report` (one commit of 2026-11-18, `relval visual`): the only branch with work outside `main`. It conflicts with `main` in `cli.py` and in this file. Then delete the merged branches.
9. The load balancer, API service and frontend hosting of the Terraform environment are still not applied. The web tool does not need them (`docs/tool.md`); apply them only if the team wants the replication dashboard online.

## State of the replication (2026-11-16)

| Phase | Status |
|---|---|
| 0. Set-up | Done. Pinned environment (LightGBM 3.2.1), originals in `data/raw/lseg`, paper targets extracted and verified against the PDF, Ken French files and the paper's online appendix downloaded |
| 1. Panel | Done (with the `div` fix). 547,642 → 494,076 → 421,392 firm-months (2,716 → 2,523 → 2,220 firms) |
| 2. GBM | Done. Three base models, five seeds, 1990–2019 |
| 3. Benchmarks | Done: IND, BL, RRV, BG. HP: blocker |
| 4. Reconciliation and robustness | Done: Table 4, CART, 80:20, alternative targets, sensitivity runs |
| 5. Portfolios | Done (Table 3, Table IA.7) |
| 6. Explainability | Done. SHAP for the first seed; peer weights for December 2019 validated |
| 7. Report | Done. `REPLICATION_REPORT.md` regenerated locally on 2026-11-16 from the AWS outputs |
| 8. Backend, frontend, Terraform | Done. API tests pass, frontend builds, both Terraform environments validate. `dev` is partly applied (see "Running on AWS") |

Every model of the registry was run on AWS Batch (2026-11-15/16, ≈18 h on one 4-vCPU Spot
instance, no failed child). Outputs are in `s3://relval-dev-artifacts-364694604800/` and were
synced to `data/predictions`, `data/artifacts` and `reports/`.

## Full-period numbers (fixed panel, 2026-11-16)

From `relval report`. Headline seed; paper values in brackets.

| Model | med(\|ε\|) | med(ε) | R²oos(ŷ) | R²oos(M̂) | ρ |
|---|---|---|---|---|---|
| ML_lnm2b | 0.276 (0.29) | −0.003 (−0.00) | 0.53 (0.54) | 0.81 (0.78) | 0.91 (0.90) |
| ML_lnv2a | 0.291 (0.30) | 0.010 (0.01) | 0.76 (0.75) | 0.82 (0.77) | 0.91 (0.89) |
| ML_lnv2s | 0.308 (0.32) | 0.005 (0.01) | 0.79 (0.80) | 0.78 (0.76) | 0.90 (0.89) |

- Seed spread of med(|ε|) across the five seeds: standard deviation at most 0.0005
  (`table2_seed_spread`); range (max − min) 0.0004 / 0.0009 / 0.0013 for m2b / v2a / v2s. The
  experiments' reading rule uses the range.
- All 15 working thresholds pass. The GBM is below IND and BL in 99.7–100% of months and below
  BG in every month.
- IND med(|ε|) 0.397 / 0.454 / 0.577 (paper 0.42 / 0.47 / 0.64). BL 0.562 / 0.533 / 0.582
  (paper 0.52 / 0.67 / 0.68). BG 1.018 (paper 0.86).
- Table 4 holds: logs, the GBM and the 97 variables each lower the error, and the GBM beats
  LASSO. GBM on the BL variables: 0.329 / 0.345 / 0.408 (paper 0.33 / 0.34 / 0.39).
- Robustness: CART 0.339 / 0.373 / 0.423 (paper 0.35 / 0.39 / 0.44), 80:20 split 0.282 / 0.317 /
  0.338 (paper 0.30 / 0.34 / 0.36). Sensitivity runs (numeric industry, listed-today firms, beta
  of 24–48 months) move med(|ε|) by at most 0.001.
- Peer weights reproduce every December 2019 prediction (max error 7.9e-09) and sum to one.
- SHAP: Profitability then Growth lead m2b, as in the paper. v2a: Profitability then Solvency
  (paper: Growth second); `debt_capital_wr` is first. v2s: Efficiency leads with
  `opleverage_an` first and rho −0.83 (paper −0.82). Industry weighs far less than in the paper
  (1.6–2.1% of scaled SHAP against 5.9–8.9%), consistent with 73% industry coverage. Because v2a
  has Solvency second, finding 4 of the report does not hold.
- Long-short portfolios on GBM errors: mean 0.12 / 0.14 / 0.18% per month, positive but not
  significant (paper 0.37 / 0.42 / 0.35%). Equal-weighted: 0.30 / 0.35 / 0.31%, FF6 alpha
  significant (0.35 / 0.35 / 0.27%). The plan's criterion R5 (positive and significant) holds
  only for equal-weighted portfolios (`DEVIATIONS.md`, section 4).
  These figures are the report's (headline seed, 360 months up to January 2020). The portfolios
  that follow the paper exactly (359 months, February 1990 – December 2019, five seeds, the tuned
  GBM too) are in `docs/experiments/results/portfolios_20261212/`: value-weighted not significant
  on any seed, equal-weighted FF6 alphas significant on 5 of 5 seeds; the tuned GBM is not
  significantly better than the paper's GBM; the result comes from 2000–2009 (negative in the
  1990s, about zero in the 2010s).
- Finding 1 of the report ("GBM has the lowest error") fails only against RRV (0.288), which
  values 38% of firm-months, and only for v2a and v2s (GBM 0.291 / 0.308; for m2b the GBM's 0.276
  is lower). On the common sample the GBM wins: 0.287 / 0.288 / 0.301 against RRV 0.357.

## Open issue: BL and OLS-on-BL dollar metrics

The `div` fix did not repair the BL dollar metrics. med(|ε|) of BL is sensible, but R²oos and
RMSE are not (BL_m2b R²oos(ŷ) −95, RMSE 91.8 against the paper's 6.47). The cause is a handful of
firm-months with exploding OLS predictions, not the earlier bug: 695 of 197,268 BL_m2b
predictions miss by more than 50, and the worst are TSSI.OQ (2007-10, 2007-11; ŷ ≈ −29,000),
BRO.N (1998-12, 1999-02) and EIX.N (2004-05). Removing the 20 worst errors brings the BL_m2b
RMSE to 10.4. The same firm-months explode in `OLSLOG_BL_*`, so some of the ten BL inputs take
extreme values there. The next step is to inspect those inputs (`adjopmad`, `adjsalesgrowth`,
`d2e`, the industry multiples) for those rows and check the definitions against Table IA.3. Do
not winsorise or drop rows to move the number. RRV keeps its known exploding predictions (see
`DEVIATIONS.md`).

## Extensions (2026-11-27 to 2026-12-23)

One config per experiment in `ml/configs/experiments/`, compared with `relval compare` against
this replication. The repository names E1–E6 are **not** the E0–E4 of the team's plan (where E2 is
the LLM contribution); the correspondence is in `docs/experiments/README.md`. Catalogue, reading
rule, results and the 2026-12-07 audit are there too.

| Family | Runs | Seeds | Result against the paper's GBM (L2) |
|---|---|---|---|
| E1 robust loss | `e1_l1`, `e1_l1_5s`, `e1_huber` | L1: 5; Huber: 1 | L1 lower in all three targets and all five seeds; it became the second reference |
| E2 training window | `e2_w12`, `e2_w12_aligned`, `e2_firmblocks_w1`, `e2_w12_firmblocks`, `e2_w12_leaky` (diagnostic) | 1 | Small gains, fragile under block-bootstrap CIs; the unguarded window (0.085) confirms the leak the guards remove |
| E3 data-driven industries | `e3_gbm_cluster_*`, `e3_bench_cluster_*` | 1 | No gain for the GBM; IND and BL value more firms with lower error |
| E4 random forest | `e4_rf`, `e4_rf_5s` | 5 | Lower in m2b and v2a, not v2s; worse than the L1 GBM |
| E5 GBM + LASSO | `e5_blend_nm`, `e5_blend_ml_lasso` (exploratory), `e5_gbm_lasso_val`, `e5_gbm_lasso_val_5s` | blend: 5 | Lower in all three targets and all five seeds; never better than the L1 GBM |
| E6 tuning and CatBoost | `e6_tune`, `e6_gbm_tuned`, `e6_gbm_tuned_5s`, `e6_catboost`, `e6_catboost_5s` | 5 | Tuned GBM lower than both references in all targets and all five seeds; CatBoost second (better than L1 in v2a and v2s, not in m2b) |
| E7 XGBoost, E8 dense network, E9 LSTM | `e7_xgboost`, `e8_mlp`, `e9_lstm`, `e8_mlp_tuned`, `e9_lstm_tuned` | 5 | XGBoost about the same (up to 0.001 worse). The tuned networks are lower on all five seeds; neither beats the tuned GBM |

Every model compared against the references now has five seeds (GBM L2, GBM L1, random forest,
tuned GBM, CatBoost, GBM + LASSO). Huber, E2 and E3 stay on one seed (none of them improves).
Not run: `e12_l1_w12` (configured), the L1 GBM + LASSO blend (needs the L1 GBM retrained with its
validation predictions stored).

AWS time and cost: E1/E2 ≈ 30 h and ≈ 3.0 USD; E5/E6 15.4 h and ≈ 1.7 USD; tuned GBM seeds 2–5
5.95 h and ≈ 0.64 USD; CatBoost and GBM + LASSO seeds 2–5 39.0 h and ≈ 4 USD
(`docs/experiments/results/e5_e6_runs.md`). Idle check clean after each
round. The time and cost of E3, E4 and the five-seed L1 and RF runs were not recorded.

## Portfolio phase (2026-12-12)

Everything in this section was computed locally from stored predictions. Nothing was retrained, and the SHA-256 of the 1990–2019 predictions is the same before and after every run.

### What was done

| Date | Work | Where |
|---|---|---|
| 2026-12-10/12 | CatBoost and GBM + LASSO on five seeds (AWS, 39 h, about 4 USD). Every model compared with the references now has five seeds | `docs/experiments/README.md`, `docs/experiments/results/comparison_20261212/`, `docs/experiments/results/final_20261212/` |
| 2026-12-12 | Paper-style long-short portfolios: section 4.3 of the paper, 359 months, five seeds, the paper's GBM and M6a, the other models and the benchmarks | `docs/experiments/results/portfolios_20261212/`, `scripts/paper_portfolios.py` |
| 2026-12-12 | Analysis of the 7.3% of formation firm-months with no return of t+1. The decision rule was fixed before looking | `docs/experiments/results/missing_returns_20261212/` |
| 2026-12-12 | Table IA.7 of the paper (equal-weighted portfolios), read from the public online appendix and checked by hand against the PDF | `docs/replication/paper_targets/ia7.csv` |
| 2026-12-12 | Reusable portfolio package and catalogs (below) | `ml/src/relval/portfolios/`, `ml/configs/portfolios/` |
| 2026-12-12 | Catalog run on 1990–2019, with the missing returns still on a provisional treatment | `docs/experiments/results/portfolios_catalog_20261212/` (kept as it was) |
| 2026-12-12 | Design run with the main treatment and both robustness treatments, then the freeze | `docs/experiments/results/portfolios_design_20261212/`, `ml/configs/portfolios/FROZEN.yaml` |
| 2026-12-12 | 2020–2025 prepared: panel, protocol A and C configs, protocol C code, timing of one C fit per model | `ml/configs/oos/`, `ml/src/relval/models/temporal.py` |
| 2026-12-12 | Guide to repeating everything on another panel | `docs/REPRODUCE.md` |
| 2026-12-30 | Portfolios v3: seven families, low-turnover management, 34 tests fixed beforehand, then 26 of AI against Traditional Value by multiple | `docs/experiments/README.md` ("Portfolios: the seven families A–G"), `ml/src/relval/portfolios_v3/` |
| 2026-12-31 | Web tool, section "Carteras": catalogue of the 124 portfolios, simulator that runs the v3 engine on demand, trades, comparison and evidence. It reproduces the published tables within rounding (5e-6). Audit of the gap with the US market: no error found. Found four companies that are twice; results not changed. In `main` and on AWS | `docs/tool.md`, `backend/tool/portfolios.py`, `scripts/gen_catalog_metrics.py` |
| 2027-01-01 | Carteras rewritten to be read at a glance: names, axes, financial terms, and detail folded. No calculation changed. Long-only, universe and US market on the same terms, sides, quintiles and the gap of the universe. In `main` and on AWS | `docs/tool.md`, `docs/experiments/README.md` ("Against the US market"), `scripts/market_comparison.py` |

**How the portfolios are built.**
- **Specifications.** Every portfolio is a declarative specification in a YAML catalog: `main.yaml` holds the formal tests and `exploratory.yaml` the rest. Each specification is identified by a `spec_id`, which is a hash of the specification.
- **Engine.** `relval.portfolios` forms the portfolios, computes the weights and the return of t+1, and handles horizons, rebalancing, turnover and costs. It also computes the metrics: mean, volatility, Sharpe, FF6 alpha with Newey-West 3 lags, maximum drawdown, turnover and number of firms.
- **Outputs.** Long tables keyed by `spec_id`: `specs`, `metrics`, `tests` and the seed-mean monthly returns. The per-seed series and the firm weights are written to `data/portfolios/`, which is not versioned.
- **Command.** `relval portfolios --catalog main,exploratory --period <source>`. Each run writes a new snapshot and never overwrites an old one.
- **Size of the design run.** 702 portfolios:
  - main catalog: 150, that is 6 models × 3 multiples × VW/EW × 3 treatments, plus 7 benchmarks × VW/EW × 3 treatments;
  - exploratory catalog: 552, main treatment only.
- **Checks.**
  - With the `exclude` treatment the engine reproduces `portfolios_20261212` exactly: 194 series, returns identical to 6 decimals, statistics to 4e-15.
  - There is a synthetic leak test for every construction and signal.
  - Month counts are exact, and no date falls outside its period.

**What the freeze fixes.** `FROZEN.yaml`, made from commit `b5bd544` with a clean tree, records the following. The file itself cites the hash that commit had before the rewrite, `2bd716f`; see `docs/experiments/results/REWRITTEN_COMMITS.md`.
- the hashes of the two catalogs and of the portfolio code;
- the construction rules;
- the main and robustness treatments of missing returns;
- the design snapshot and the hash of its predictions.

Any run on another period first checks those hashes and stops if anything changed.

### Decisions of this phase

"Paper" means the decision follows Geertsema and Lu (2023); "ours" means it is the team's.

| Decision | What was decided | Why | Alternatives considered | Source |
|---|---|---|---|---|
| Missing returns of t+1 | Main treatment `gapfill`: months before the firm's first LSEG return are excluded; gaps inside its return history are filled with the change in market value. Robustness: `exclude` (everything missing excluded) and `mvfill` (everything filled) | 82% of the missing months come before the firm's first return, and the firm was probably not yet listed on a US exchange, so that return could not have been earned. A gap inside the history belongs to a listed firm. The treatment is set by **why** a return is missing, not by which treatment gives significance: the three treatments give 7, 6 and 18 of 18 significant EW alphas | The rule fixed beforehand asked for a re-download of the returns of the 692 firms from LSEG. That download is not available yet. Filling everything (the provisional main treatment of the catalog run) also adds months that were probably not tradable | Ours (the paper uses CRSP returns) |
| Returns supplement | `returns_supplement` in `sources.yaml` takes a file of re-downloaded returns (`id, date, ret` in decimals). It fills only months the market table lacks and never overwrites a return, before every treatment | The returns can be used as soon as they are downloaded, with no other change | — | Ours |
| Design and test periods | Design: formation January 1990 – November 2019, holding February 1990 – December 2019 (**359 months**). Test: formation January 2020 – November 2025, holding February 2020 – December 2025 (**71 months**). Everything is decided on the design period; the test period is computed **once**, with the frozen specification | 359 is the counterpart of the paper's 479 months from February 1980. With 71 months the test period shows sign and size, not significance: an alpha of 0.15% a month with 4% volatility gives t ≈ 0.3 | — | Paper for the convention; the test period is ours |
| January 2020 correction | The replication report's portfolios hold 360 months, February 1990 – January 2020, using the return of January 2020. The paper-style and catalog portfolios stop at December 2019. The report's tables are kept as they were | Nothing after December 2019 may enter the design period | — | Paper |
| Predictions 2020–2025 | **A** (paper protocol: five random blocks within every month) and **C** (models trained once on a **60-month window, January 2015 – December 2019**; each firm fixed in one of five blocks by a hash of its id and the seed; 3 blocks train, 1 validates, and the 5th is predicted over 2020–2025, rotating) are both main. A gives the same signal as the design period. C asks whether a model trained on the past works on new firms and new months. Hyperparameters, seeds and the GBM + LASSO weight (0.80) are frozen | A is the only option whose signal is built exactly as in 1990–2019. C never puts a firm in the training or validation rows of the model that predicts it, and uses nothing after 2019 | **B** (models trained up to December 2019, random 20% of firms for early stopping) was **dropped**: C controls everything B controls and also keeps each firm out of its own model. A window of all of 1990–2019 for C was rejected: about 420,000 rows against 110,000, slower, and older regimes | Ours (the paper has no test period) |
| References in C | C uses A's IND, BL and RRV | They are monthly rules fitted on the same month's firms; freezing them in 2019 makes no sense. **They use same-month information, which C's models do not**, so the comparison favours the references | — | Ours |
| Inference | The formal test is on the **mean series of the five seeds**, with the per-seed range beside it. Holm in three families: (1) Q5 − Q1 alphas over all months, (2) the alphas by decade, (3) the paired difference M6a − paper GBM. Exploratory portfolios report raw p and Benjamini-Hochberg q and are labelled exploratory | One series per model avoids picking a seed. The families keep the confirmatory tests few and separate from the exploratory ones | Headline seed only (as in the replication report) | Ours (the paper tests each portfolio on its own) |
| Sector portfolios | Sector-neutral and by-sector portfolios use the **TRBC economic sector** (99.9% coverage). FF12 is kept as a variant | FF12 needs SIC, which 27% of firm-months lack | FF12 as main | Ours |
| Universe | US firms only (ISIN starting `US`, else a CUSIP starting with a digit; decision B7). Financial firms are kept, as in the paper. REITs are excluded by our rule B7. The variant "US-incorporated only against all" was **removed** | The universe file lists 1,097 of 4,902 firms with a non-US ISIN, but they are dropped in `LsegAdapter._market` before the panel, so the panel has none and the variant would compare a sample with itself | Replace it with "NYSE + NASDAQ against including AMEX" (not adopted) | Paper for financials (section 3.2, pp. 336–337); B7 is ours, see `DEVIATIONS.md` |
| Factor model | FF6 only (FF5 2×3 plus UMD) | The paper's 13-factor model adds seven anomaly-cluster factors of Geertsema and Lu (2020), whose series are not published (search on 2026-12-12) | — | Paper's FF6; see `BLOCKERS.md` |
| Construction rules (frozen) | EW drops firms below the NYSE 20th size percentile, computed among firms with a signal; turnover counts buys and sells; by-sector portfolios need at least 10 firms per sector and month | The first matches the paper's EW rule and reproduces `portfolios_20261212`; the other two are conventions fixed before the test period | — | First: paper; the others: ours |

### Results 1990–2019 (main treatment, seed-mean series, % a month)

From `docs/experiments/results/portfolios_design_20261212/`. The paper's figures are for 1980–2019.

| Test | Result | Paper |
|---|---|---|
| Q5 − Q1 value-weighted, FF6 alpha | 0.10 to 0.30; none significant after Holm (1 of 18 at raw p < 0.05) | Mean 0.35–0.42***, FF6 alpha significant |
| Q5 − Q1 equal-weighted, FF6 alpha | 0.29 to 0.39 (t 2.49–3.58); 18 of 18 at raw p < 0.05, **7 of 18 after Holm**. Robustness: `exclude` 6 of 18, `mvfill` 18 of 18 | 0.49–0.56*** (GBM, Table IA.7) |
| By decade | Only VW 2000–2009 survives Holm (10 of 18; alphas 0.78–1.13). VW 1990s −0.38 to −0.12, 2010s −0.02 to 0.14. EW 0.21–0.33 / 0.42–0.58 / −0.04 to 0.14 | Not reported by decade |
| M6a − paper GBM, paired | Mean difference +0.02 to +0.07, alpha −0.01 to +0.09; not significant (smallest Holm p 0.61). M6a values firms better but does not give a better investment signal | — |
| Exploratory (552, 88 with BH q < 0.05) | The effect is in **small firms**: smallest NYSE size tercile 0.77–1.10, largest −0.01 to 0.20. It comes from the **long leg**: long-only Q5 EW alpha 0.40–0.44, Q1 about 0. It **fades within 3–6 months**: 0.18–0.24 at 3 months, 0.09–0.16 at 6, about 0 at 12. It **does not survive 25 bp of costs**: turnover about 1.4 a month over both legs; EW −0.09 to 0.09 at 25 bp, all negative at 50 bp. Sector-neutral (TRBC) and value + quality keep it in EW. The combined signal and the six-model consensus do not beat a single target | — |

### Known limitations

- **Survivorship.** See `DEVIATIONS.md`. First indication of its size, 2027-01-01: our firms earn 2.2 points a year more (EW; 1.4 VW) than CRSP firms of the same size and book to market. The download contains almost only firms listed today. It flags 139 firms as delisted, and 122 of the 125 with market data were still listed in 2024–2026. In 1990–2019 the sample therefore has almost no firm that later disappeared: 514 firms a month in 1990 against 1,956 in 2019, and 2,220 firms in all against the paper's 16,201. The bias is strongest in the early years (before 2010), when more of the firms of that time have since gone. In 2020–2025 the firms that delisted in 2020–2023 are missing.
- **No delisting returns or reasons.** Only 2 sample firms have their last return inside 1990–2019, and the robustness at 0% and −30% (Shumway) moves no figure by more than 0.0005. LSEG gives no delisting code, so bankruptcies cannot be told from acquisitions.
- **Current, not historical, sector and exchange.** NYSE breakpoints use today's exchange. SIC, FF49 and TRBC are today's codes. FF49 reaches ε, and so the quintile, through the model inputs, the peer groups of IND, BL and RRV, and the financial-firm flag.
- **SIC for part of the sample only.** It exists for 64% of firms, and industry is present in 73% of firm-months against the paper's 99%. This is the reason the sector portfolios use TRBC.
- **Missing returns.** 7.3% of formation firm-months (692 firms) have no return of t+1; the treatment is above. Real Estate (TRBC) is nearly empty because REITs are excluded (21 firms).
- **Possible REITs that the B7 rule misses.** A name check on 2026-12-12 found 4 sample firms in TRBC group 60101010: TCI, ARL, SRG and IOR, with 725 firm-months. SIC 6798 adds CoreCivic and Howard Hughes. Some of them were probably REITs for part of the period: Seritage, CoreCivic and, historically, TCI and IOR. Nothing was changed; it is open ("Next", point 5).

## Running on AWS

The **web tool** is apart from all of this: CloudFormation stack `relval-tool` (`docs/tool.md`), paid per use. What follows is the Terraform environment that trains.

State of the `dev` environment (account 364694604800, eu-west-1, 2026-11-15):

- Applied: the two ECR repositories and the raw, processed and artifacts buckets
  (`terraform apply -target=module.ecr -target=module.storage`).
- The LSEG files are in `s3://relval-dev-raw-364694604800/raw/lseg/`.
- Images `relval-dev/training:20261116` and `relval-dev/api:20261115` are pushed (the job
  definition uses training `20261116`, whose report stage also uploads
  `REPLICATION_REPORT.md` to `reports/`; the 2026-11-15 run used `20261115`). The
  repositories are immutable: a new build needs a new tag in `terraform.tfvars`.
- Applied in a second targeted apply: network, IAM roles, Batch (Spot), log groups, the
  failed-job e-mail alert and the budget.
- Not applied: load balancer, API service, frontend hosting (the only parts with a fixed cost,
  about 0.85 USD a day). A plain `terraform apply` would create them: agree first.
- Submitted on 2026-11-15 to the queue `relval-dev-training`: `replication-panel`, then the
  `replication-train` array (30 children, one year each, `group=all`), then
  `replication-report`. Each waits for the previous one. Spot interruptions are retried (3
  attempts) and a retried child skips finished years.
  All three finished on 2026-11-16 (30 of 30 train children succeeded, none retried).
- A Spot quota increase to 32 vCPUs was requested on 2026-11-15 and approved; the compute
  environment still has a 4-vCPU maximum, so jobs run one after another.
- The experiments (2026-11-27 to 2026-12-07) used new training images and job-definition
  revisions applied with `terraform apply -target=module.training_batch`
  (`docs/experiments/results/e5_e6_runs.md`).
- Terraform state: `s3://relval-tfstate-364694604800/relval/dev/terraform.tfstate`.

`dev` has no interface VPC endpoints and no NAT gateway: the API tasks and the Batch instances
run in the public subnets with a public IP, and their security groups accept nothing from the
internet. The API service defaults to 0 tasks. The Spot quota was 5 vCPUs when `dev` was set up,
so `terraform.tfvars` sizes Batch for one 4-vCPU instance and the array children run one after
another. The quota is now 32 vCPUs: raising `batch_max_vcpus` would run children in parallel
(an apply, to agree first).

Local timing test (2026-11-15): the three base models, first seed, 2019 only, 8 workers:
142 seconds. Median absolute error 0.295 / 0.307 / 0.328.

Progress of the jobs:

```bash
aws batch list-jobs --job-queue relval-dev-training --filters name=JOB_NAME,values='replication-*' \
  --query 'jobSummaryList[].[jobName,status,arrayProperties.statusSummary]' --profile relval
aws logs tail /relval-dev/training --follow --profile relval
```

Outputs land in `s3://relval-dev-artifacts-364694604800/` (`predictions/`, `artifacts/`,
`reports/`). See `terraform/modules/training_batch/README.md` and `scripts/batch_entrypoint.sh`.

## Commands

```bash
.venv/Scripts/relval status                 # state of every (model, seed)
.venv/Scripts/relval replicate              # everything, resumable
.venv/Scripts/python -m pytest ml/tests     # method-fidelity tests
```
