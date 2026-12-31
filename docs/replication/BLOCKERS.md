# Blockers

What could not be done, the evidence, and exactly what would unblock it. None of these stops the
rest of the pipeline.

## 1. HP benchmark (Hoberg & Phillips text-based peers)

- **Status:** implemented (`ml/src/relval/models/benchmarks/hp.py`) but not run. The runner
  records it in `data/artifacts/<run>/status/unavailable.json` and Table 2 has no HP rows.
- **Evidence:** the TNIC files are keyed by Compustat `gvkey` (columns `year, gvkey1, gvkey2,
  score`). The LSEG download identifies firms by RIC, ISIN and CUSIP. TNIC ships no CUSIP or
  ticker, and gvkey↔CUSIP mappings come from Compustat or the CRSP/Compustat link table, which
  need a WRDS subscription.
- **To unblock:** place two files in `data/external/tnic/`:
  - `tnic3_data.txt` from https://hobergphillips.tuck.dartmouth.edu/industryclass.htm
  - `gvkey_link.csv` with columns `gvkey,id` (id = RIC as in the panel), built from a legitimate
    gvkey↔CUSIP source.

  Then run `relval train --models HP_m2b,HP_v2a,HP_v2s` and `relval report`.

## 2. Thirteen-factor model (Table 3, panel "FF6 + 7 clusters of anomalies")

- **Status:** not run. Table 3 reports the mean, Sharpe ratio and FF6 panels.
- **Evidence:** the seven anomaly-cluster factor series of Geertsema & Lu (2020, *Journal of
  Banking & Finance*) are not in the Ken French library, the paper's online appendix or the
  authors' public repositories. A time-boxed search on 2026-12-12 (authors' pages, the article's
  supplementary material, GitHub) found nothing. The portfolio phase therefore reports FF6 only
  (`DEVIATIONS.md`).
- **To unblock:** monthly returns of the seven factors (EG, Accruals, STReversal, MarginGrowth,
  epsconsistency, ExternalFinance, seasonality) from the authors. `evaluation/portfolios.py`
  (replication report) and `relval.data.french` (the portfolio package) take the factor list as
  a constant (`FF6`). Adding the seven columns to the factor table and a second regression is a
  small change. In the portfolio package that change alters frozen code, so it needs a new
  design run and a new documented freeze.

## 3. Exact replication on the paper's data (CRSP/Compustat, 1980–2019)

- **Status:** the source-adapter interface is in place and the `wrds` adapter is specified and
  stubbed (`ml/src/relval/data/wrds.py`). It raises `NotImplementedError` with instructions.
- **To unblock:** a WRDS subscription. Export `crsp_msf`, `comp_fundq` and `ccm_link` to
  `data/raw/wrds/`, implement the mapping described in the module docstring, set `source: wrds`,
  `period.start: "1980-01"` and the LSEG-specific switches off. Nothing else changes.

## 4. Runs not completed on the development machine (resolved)

The full set of model variants is heavy for a laptop, so every group was run on AWS Batch on
2026-11-15/16 (30 of 30 yearly children, none failed) and the outputs were synced back
(`PROGRESS.md`, "Running on AWS"). Nothing of the replication is left to run. `relval status`
shows the state of every (model, seed).

## 5. Table IA.4 of the paper: 17 of 100 rows not parsed

`scripts/paper_targets.py appendix` reads N, mean and median for 83 variables from the online
appendix PDF; the remaining rows have a different text layout. Coverage for all 97 inputs is
available from the team's plan (`ia4_ia8.csv`), so only the paper's mean and median are missing
for those rows. To unblock: extend the parser or transcribe the 17 rows by hand.

## 6. Returns of t+1 missing for 7.3% of formation firm-months (2026-12-12)

- **Status:** handled by the main treatment `gapfill`, fixed and frozen on 2026-12-12
  (`DEVIATIONS.md`, "Missing monthly returns"). That treatment stands in for a re-download.
- **Evidence:** 30,758 of 419,391 formation firm-months (692 firms) have a market value but no
  LSEG return in t+1. The decision rule fixed beforehand (`docs/experiments/results/missing_returns_20261212`)
  calls for re-downloading them: the missing share differs by more than 2 points across quintiles
  for Random forest v2a and v2s.
- **To unblock:** in LSEG CodeBook, download monthly returns for the 692 firms. The firm list is
  `data/interim/redownload_returns_20261212/firms_missing_returns.csv` (not versioned). It gives
  the first and last missing month, the count and the reason for each firm.
  - Fields to request, to be confirmed in CodeBook: `TR.TotalReturn` (Frq=M), `TR.PriceClose`,
    `TR.DivUnadjustedGross` and `TR.DivExDate`, `TR.IPODate` / first trade date, and exchange.
  - Save the result as parquet or csv with columns `id, date, ret` (decimals, month-end dates).
  - Point `returns_supplement` of the source in `ml/configs/portfolios/sources.yaml` to that file
    and rerun `relval portfolios`. No code change is needed: the supplement fills only months
    the market table lacks and never overwrites a return.

## 7. Survivor sample: no full universe with delisted firms (2026-12-12)

- **Status:** a known limitation of every result (`DEVIATIONS.md`, "Survivorship"). It cannot be
  corrected with the current download.
- **Evidence:** the download flags 139 firms as delisted. 122 of the 125 with market data were
  still listed in 2024–2026, so firms that failed or were taken over during 1990–2023 are almost
  all missing. LSEG gives no delisting returns or reasons.
- **To unblock:** a download of the full historical US universe, delisted firms included, with
  delisting dates and, if possible, delisting returns. CRSP/Compustat through WRDS (section 3)
  would also do.
  - Build it in a separate `RELVAL_ROOT`, so nothing already computed is overwritten.
  - Run the same commands: `docs/REPRODUCE.md`, section 6 (from `relval ingest` to the v3 portfolios), which also lists what to decide first.
  - Retrain everything, then make a new design run and a new documented freeze (`relval portfolios --freeze`) before computing any test period.

## 8. Monthly portfolio series: licence terms to confirm (2026-12-31)

- **Status:** the monthly return series of the v3 portfolios are not published. The repository is public, and it is not
  confirmed that the LSEG licence allows sharing series derived from its returns. `.gitignore` blocks
  `retornos_mensuales*.csv`; aggregated statistics are published as before.
- **Already published:** `docs/experiments/results/portfolios_20261212/ls_returns_base.csv` (monthly long-short returns,
  2026-12-12). It has been left as it is: it is a stored result that the tests of the v3 engine read, and deleting it
  would not remove it from the history.
- **Portfolio simulator of the web tool:** it shows positions, returns and contributions by firm, 25 rows at a time, to signed-in
  users. Since 2026-12-31 it is on AWS for the project team only (`Portfolios: group`), with its data in the private bucket. The
  licence is still not confirmed: if the answer is no, deploy with `PORTFOLIOS=off` and delete `app/v1/portfolios/`. The same
  answer covers Valorar and Explorar, which show data by firm to anyone who registers (`docs/tool.md`).
- **To unblock:** check the terms with the LSEG contact of the university, then either publish the new series or decide
  together what to do with the old one.
