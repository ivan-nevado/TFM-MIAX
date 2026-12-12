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

## What the portfolio code depends on

`relval.portfolios` reads only:

- the panel columns `id, date, nyse, M, ff12, roe_wr, debt_at_wr, ret_next`;
- the standardised `market` (`id, date, ret, mv`) and `static` (`id, sector`) tables;
- predictions in the master schema (`id, date, M, eps`, …);
- the Fama-French factors.

Periods, decades and model configs all come from `sources.yaml`. `test_portfolio_code_is_source_agnostic` checks that the package imports no vendor adapter and uses no vendor column names.

`sector` is whatever sector classification the adapter writes: TRBC economic sector for LSEG. With another vendor, the sector-neutral exploratory specs use that vendor's classification.
