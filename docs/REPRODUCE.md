# Repeating the whole process on another panel

This guide covers the same code with new data: a longer download, a different period or another vendor. The results are rebuilt from scratch (panel, models, predictions and portfolios). The specification frozen in `ml/configs/portfolios/FROZEN.yaml` stays as it is.

All commands are `relval <stage> --config <file>`. On Windows the binary is `.venv/Scripts/relval`. A config path is relative to `ml/configs/`.

## 0. Where the new data goes

Pick one of two setups.

- **A new period of the same vendor.** Use the same repository. Write a config that extends `replication.yaml` and changes only `period`, `panel_name` and `run_name`. Example: [ml/configs/oos/panel_2015_2025.yaml](../ml/configs/oos/panel_2015_2025.yaml). The interim tables (`data/interim/<source>/`) are rebuilt by `ingest` from the same `data/raw`, so they serve both panels.
- **New raw files (a fresh download, or WRDS).** Use a separate root, so that nothing already computed is overwritten. Clone the repository, set `RELVAL_ROOT=<new folder>` and put the files under `<new folder>/data/raw/<source>/`. Every path, run name and snapshot then lives under the new root.
  - For WRDS, set `source: wrds` and complete the adapter in `ml/src/relval/data/wrds.py`. It must return the tables of `relval.data.schemas`.

No other code depends on the vendor. The adapter writes the standardised tables (`FUND_COLUMNS`, `MARKET_COLUMNS`, `STATIC_COLUMNS`), and everything downstream reads only those tables, the panel and the predictions.

## 1. Data and panel

```bash
relval external --config <panel config>   # Ken French factors and industry definitions
relval ingest   --config <panel config>   # vendor files -> data/interim/<source>/{fund_q,fund_a,market,static}.parquet
relval panel    --config <panel config>   # data/processed/<panel_name>_<source>.parquet
```

- The sample rules (B1–B8, REITs included) are applied in `ingest` and `panel`. They are documented in `docs/replication/DECISIONS.md` and `DEVIATIONS.md`.
- Check the factor coverage. The portfolio run stops if the factors do not reach the last holding month.

## 2. Models of the design period (paper protocol, monthly)

The design run of 1990–2019 used these configs, with 5 seeds each.

```bash
relval train --config replication.yaml --group base,benchmarks     # GBM paper (L2) and the references BL, IND, RRV
relval train --config experiments/e6_gbm_tuned_5s.yaml             # GBM tuned (M6a)
relval train --config experiments/e1_l1_5s.yaml                    # GBM L1
relval train --config experiments/e4_rf_5s.yaml                    # random forest
relval train --config experiments/e6_catboost_5s.yaml              # CatBoost
relval train --config experiments/e5_gbm_lasso_val_5s.yaml         # LASSO part of GBM + LASSO
relval blend --config experiments/e5_gbm_lasso_val_5s.yaml         # GBM + LASSO from the stored parts
```

- Experiment configs extend `replication.yaml`. For another panel, write configs that extend these and change only `panel_name`, `period` and `run_name`. The `ml/configs/oos/a_*.yaml` files are ready-made examples of exactly that.
- `ml/tests/test_oos_configs.py` checks that such configs keep the frozen models.
- `relval status --config <file>` lists the finished (model, seed) runs. Training resumes where it stopped.

## 3. Models of a new period (out-of-sample)

These are the configs in `ml/configs/oos/`, with the hyperparameters, seeds and GBM blend weight (0.80) frozen on 1990–2019.

**Protocol A** is the paper protocol on the new period: monthly cross-sections and five firm blocks per month.

```bash
relval train --config oos/a_replication.yaml --group base,benchmarks
relval train --config oos/a_<experiment>.yaml                        # for each of the five experiments
relval blend --config oos/a_e5_gbm_lasso_val_5s.yaml
```

**Protocol C** trains once on the training window and predicts the new period. It uses firm blocks:

- The training window is `temporal.train`, 2015–2019.
- Each firm gets a block from a hash of its id and the seed.
- To predict block k, the model trains on the other three blocks of the window, stops early on block k+1, and predicts block k in every month of `temporal.predict`.
- A firm is therefore never in the rows of the model that predicts it.

```bash
relval train-temporal --config oos/c_replication.yaml
relval train-temporal --config oos/c_<experiment>.yaml               # for each of the five experiments
relval blend --config oos/c_e5_gbm_lasso_val_5s.yaml
```

C reuses A's references (IND, BL, RRV). Those are monthly rules that use same-month information.

## 4. Portfolios

1. Add an entry to [ml/configs/portfolios/sources.yaml](../ml/configs/portfolios/sources.yaml). It gives:
   - the formation months;
   - the data config (panel, interim tables, factors);
   - the prediction config of each model label, plus `benchmark` for the references;
   - `decades`, set to true only for periods that span decades;
   - optionally `returns_supplement`.
   The `test_a` and `test_c` entries are examples.
2. Run it:

```bash
relval portfolios --period <source> --catalog main,exploratory \
  --out docs/experiments/results/portfolios_<source>_<yyyymmdd>
```

- **Freeze check.** Any source other than `design` checks the frozen catalogs and the portfolio code against `FROZEN.yaml` before it runs. If either has changed, the run stops. A change needs a new design run and a new documented freeze: `relval portfolios --period design --out <new snapshot>`, then `relval portfolios --freeze --out <that snapshot>`.
- **Outputs.** Only aggregated results go to `docs/`. The per-seed series go to `data/portfolios/<snapshot>/` and are not versioned.
- **Missing returns.** The main treatment is `gapfill`; the robustness treatments are `exclude` and `mvfill`. The treatment depends on why a return is missing (see DEVIATIONS).
  - If the returns are re-downloaded later, point `returns_supplement` to a parquet or csv file with columns `id`, `date`, `ret`, where `ret` is in decimals.
  - The supplement only fills months that the market table lacks, before every treatment, so no other change is needed.

### Portfolios v3 (families A–G)

Separate from the frozen package. Needs the predictions of the six five-seed models and, for `--part shap`, the SHAP
files of the replication (`data/artifacts/replication/shap/`). `relval external` also downloads the short-term reversal
factor. Each command takes one to two minutes and writes to a **new** folder:

```bash
python -m relval.portfolios_v3.run         --out <v3>              # 34 tests, policies, robustness
python -m relval.portfolios_v3.incremental --out <ai> --v3 <v3>    # AI against Traditional Value, 26 tests
python -m relval.portfolios_v3.analysis --part table --out <analysis> --v3 <v3> --ai <ai> --catalog <design snapshot>
python -m relval.portfolios_v3.analysis --part ensemble|confidence|weights|shap --out <analysis>
```

- Without `--v3`, `--ai` and `--catalog` they read the published folders of 2026-12-30 and the frozen snapshot.
- `incremental` refuses to run with uncommitted code or specification.
- `--part table` reads `returns_monthly_seedmean.parquet` of the design snapshot, which is not versioned: run `relval portfolios --period design` first on a fresh clone.
- Rules and tests are in the two `docs/experiments/carteras_*_especificacion_20261230.md` files. Do not edit them.

**Against the US market and by quintile** (descriptive, 20 seconds, aggregates only). Needs the simulator folder
(`python -m relval.serving.portfolios reports/app_local/portfolios`) and four files of Kenneth French's library in `data/external/`, listed in the
script's header: `PYTHONPATH="backend;ml/src" python scripts/market_comparison.py`.

## 5. The same steps on AWS Batch

`scripts/batch_entrypoint.sh <stage> <group> <first_year> <chunk> <config>` runs one stage per job.

| Stage | What it does |
|---|---|
| `panel` | external, ingest and panel; uploads the processed panel |
| `train` | array job over years |
| `temporal` | protocol C; one job per config, or per model with `<group>=<models>` |
| `blend` | builds the GBM + LASSO blend from stored predictions |
| `report` | peers, tables, figures and the run's report |

- Code changes need a new image. The build and push commands are in `docs/experiments/README.md` (section on the training image). Commit the code first, so the commit baked into the image exists.
- Download the predictions to `data/predictions/` and run the portfolios locally. They take minutes.

## 6. Adding the delisted firms

The rules, models and the 60 tests of v3 stay as they are; only the universe changes. Nothing after 2019-12 is read.

**Decide and commit first, before computing any return:**

1. **Last return of a delisted firm.** Use the delisting return if the vendor gives it, stored as the `ret` of the delisting month. If not, fix the replacement by reason of delisting (Shumway's −30% for failures is the usual choice; the acquisition price for mergers) and a 0% / −30% sensitivity.
2. **A firm that disappears in v3.** Today a missing return of t+1 earns the market return and the position is closed after three months. That is harmless with survivors, but **with delisted firms it would hide their losses**. With rule 1 the loss enters as a return; the position must then close in the delisting month. This changes the engine: write a dated specification and a test for it.
3. **Duplicates.** One id per firm, and no firm in both the listed and the delisted files. Before training, look for different ids with the same market value or the same assets, sales and equity in a month, and keep the one whose accounts are its own. Known cases: LiveRamp, MGP Ingredients, CBIZ, Supernus, Viatris, Herc and Hertz (`docs/experiments/README.md`, "Companies that are twice"). Units differ between those files (`DECISIONS.md`, B2 and B3).

**Then, in a new root** (section 0, second setup), so nothing published is overwritten:

1. Clone, set `RELVAL_ROOT`, copy the raw files, and run section 1. Check firms per month against the current panel (514 in 1990, 1,956 in 2019) and how many leave during 1990–2019.
2. Retrain the models of section 2 (this needs the team's OK: AWS cost).
3. `relval portfolios --period design --out <new snapshot>`, then a new documented freeze.
4. `python -m relval.portfolios_v3.run --out <v3> --new-panel` (the option skips the comparison with the stored 2026-12-12 returns, which belong to the old universe), then `incremental` and `analysis` as in section 4.
5. Publish **before and after** for the 60 tests, whatever the result. Look first at what survivorship can move most: EW, small firms, weight resets, high-doubt firms, and AI against Traditional Value.
6. Repeat `scripts/market_comparison.py`: how much of the gap between the eligible universe and CRSP firms of the same size and book to market
   (2.2 points a year EW, 1.4 VW) disappears is the first measure of the survivorship bias.
7. Update the web tool: `python -m relval.serving.portfolios <folder> --universe delisted --label "<name of the panel>" --study <v3>`, then
   `python scripts/gen_study_data.py` once its paths point to the new results. The export checks itself against `<v3>`; `--no-check`
   allows a look before the study is run. The page takes the universe from the export and drops the survivorship warning.

## What the portfolio code depends on

`relval.portfolios` reads only:

- the panel columns `id, date, nyse, M, ff12, roe_wr, debt_at_wr, ret_next`;
- the standardised `market` (`id, date, ret, mv`) and `static` (`id, sector`) tables;
- predictions in the master schema (`id, date, M, eps`, …);
- the Fama-French factors.

Periods, decades and model configs all come from `sources.yaml`. `test_portfolio_code_is_source_agnostic` checks that the package imports no vendor adapter and uses no vendor column names.

`sector` is whatever sector classification the adapter writes: TRBC economic sector for LSEG. With another vendor, the sector-neutral exploratory specs use that vendor's classification.
