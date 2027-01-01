# Experiments (extensions of the replication)

The replication (`ml/configs/replication.yaml`, run `replication`) is the fixed baseline. Every
extension is an experiment: one YAML file that changes one idea, trained on AWS Batch exactly like
the replication, written under its own run name and compared with the baseline on the same
firm-months.

## Where things are

| Path | What |
|---|---|
| `ml/configs/experiments/_common.yaml` | Settings shared by all experiments (headline seed only, SHAP on, no model strings) |
| `ml/configs/experiments/<id>.yaml` | One experiment: `experiment` block (id, family, title, hypothesis, baseline, models) + the keys it changes |
| `ml/src/relval/models/window.py` | E2: training window and leakage guards |
| `ml/src/relval/models/gbm.py` | E1: the loss is `gbm.params.objective`; row weights for E2 |
| `ml/src/relval/splits/blocks.py` | `firm_blocks`: blocks assigned per firm (E2 guard) |
| `ml/src/relval/experiments/` | `registry.py` (finds and validates experiment configs), `compare.py` (`relval compare`) |
| `ml/tests/test_experiments.py` | Synthetic tests: no leak, defaults equal the paper, loss reaches LightGBM, pairing |
| `scripts/submit_experiments.ps1` | Submits train → report → compare to AWS Batch |
| `data/predictions/experiments/<id>/` | Predictions of an experiment (S3: `predictions/experiments/<id>/`) |
| `reports/experiments/<id>/` | Full report of one experiment (tables, figures, `REPLICATION_REPORT.md`) |
| `reports/experiments/comparison/` | `leaderboard`, `by_decade`, `by_size`, `monthly`: every experiment against its baseline |
| `reports/experiments/HISTORY.md` | Catalogue: hypothesis, every training run (date, commit, image, Batch job), result |
| `reports/experiments/history/<utc>/` | Snapshot of the leaderboard at every `relval compare` (never overwritten) |
| `ml/configs/portfolios/` | Portfolio catalogs (`main.yaml`, `exploratory.yaml`), data sources per period (`sources.yaml`) and the freeze (`FROZEN.yaml`, 2026-12-12) |
| `ml/src/relval/portfolios/` | Portfolio engine, metrics and inference (`relval portfolios`); frozen code |
| `ml/configs/portfolios_v3/`, `ml/src/relval/portfolios_v3/` | Portfolios v3: low-turnover management, AI against Traditional Value (section "Portfolios: the seven families A–G"). Independent of the frozen package |
| `ml/configs/oos/` | 2020–2025: panel config and the protocol A (`a_*`) and C (`c_*`) configs of the six five-seed models |
| `ml/src/relval/models/temporal.py` | Protocol C: firm blocks by hash, models trained once on 2015–2019 (`relval train-temporal`) |
| `docs/REPRODUCE.md` | How to repeat everything (panel, training, predictions, portfolios) on another panel |

Nothing of the replication is overwritten: experiments only write under `experiments/`.

## Names: this repository and the team's plan

The families E1–E6 here are **not** the extensions E0–E4 of the team's plan
(`docs/paper/Replica_paper1_y_extensiones_revisado_v3.docx`). In the plan, E2 is the thesis's main
contribution (LLM qualitative scores), which is not started. The thesis text calls these
experiments M1–M6.

| Here | Thesis text | Plan |
|---|---|---|
| E1 robust loss | M1 | Part of E1 (hyperparameters and loss) |
| E2 training window | M2 | Not in the plan |
| E3 data-driven industries | M3 | Left by the plan for a later phase (section 14) |
| E4 random forest | M4 | Part of E3 (other models) |
| E5 GBM + LASSO | M5 | Part of E3 (stacking) |
| E6a hyperparameter search | M6a | E1 (hyperparameters) |
| E6b CatBoost | M6b | Part of E3 (other models) |
| — | — | E0 (2020–2025): prepared on 2026-12-12, waiting for the OK to run (below). E2 (LLM scores) and E4 (one value from the three multiples): not started |

## Differences from the team's plan

| Plan | What was done | Effect on the reading |
|---|---|---|
| Section 12: about 60 random configurations on 36–48 months; losses L2, Huber and L1; the 3 best taken to the test months | 30 random configurations plus the paper's with L2 and with L1 (32) on 36 months; losses L2 and L1 only (Huber is E1's `e1_huber`); the best configuration per target taken to the test months | A smaller search; a larger one could find a better configuration, not undo the measured gain |
| Section 14: every model tuned with the same budget (e.g. 30 random configurations) | Tuned GBM: 32 configurations. Random forest: leaf size from 3 values. CatBoost: its defaults | Comparisons between model families favour the tuned GBM; CatBoost and the forest may be under-tuned |
| Section 14: random forest as LightGBM `boosting_type='rf'` | scikit-learn `RandomForestRegressor`, industry as a number (as CART) | Same model family; the forest does not use the categorical industry |
| Section 14: XGBoost, kNN, MLP, EBM, stacking | XGBoost (E7), a dense network (E8) and a recurrent network (E9, not in the plan) run on five seeds with fixed settings, not tuned like the GBM; the GBM + LASSO blend (E5). kNN and EBM not run | The networks were later tuned (E8b, E9b); XGBoost is not tuned with the tuned GBM's budget; kNN and EBM open |
| Section 13: the LLM arms compared with the paper's hyperparameters, and as a second version with hyperparameters re-tuned per arm | Not started. The tuned GBM (E6a) is the strongest model without LLM scores | The reference model of the LLM comparison must be fixed before it starts; reporting both is consistent with the plan |

## The experiments

| id | Family | Changes | Compared with |
|---|---|---|---|
| `e1_l1` | E1 robust loss | `objective: regression_l1`, early stopping on L1 | replication |
| `e1_huber` | E1 robust loss | `objective: huber`, delta (`alpha`) 0.5 | replication |
| `e2_w12` | E2 training window | months t-11..t; past rows of test **and validation** firms excluded | replication |
| `e2_w12_aligned` | E2 training window | as `e2_w12`, each past month re-levelled to month t's median | replication |
| `e2_firmblocks_w1` | E2 control | blocks per firm, no window | replication |
| `e2_w12_firmblocks` | E2 training window | window with blocks per firm | `e2_firmblocks_w1` |
| `e2_w12_leaky` | E2 **diagnostic** | window with no guard: measures the leak. Never a result | replication |
| `e12_l1_w12` | E1+E2 | L1 and the window together. **Configured, not run**: E2 does not beat L1 and the tuned GBM beats both | replication |
| `e3_gbm_cluster_add` | E3 data-driven industries | GBM + `cluster` as an extra categorical input | replication |
| `e3_gbm_cluster_replace` | E3 data-driven industries | GBM with FF49 replaced by `cluster` | replication |
| `e3_bench_cluster_replace` | E3 data-driven industries | IND, BL, RRV with FF49 replaced by `cluster` | replication |
| `e3_bench_cluster_fill` | E3 data-driven industries | IND, BL, RRV: FF49 where present, `100 + cluster` where missing | replication |
| `e4_rf` | E4 random forest | `RF_*`: 500 trees, `max_features` 1/3, leaf size from {1, 5, 20} chosen on validation | replication's GBM **and** CART (`compare_to`) |
| `e5_blend_nm` | E5 GBM + LASSO, **exploratory** | `BLEND_NM_*`: 0.5 `GBM_NM` + 0.5 `LASSO_NM`, complete-case firms only (55,043 firm-months; not comparable with models valued on every firm) | `GBM_NM` **and** `LASSO_NM` |
| `e5_blend_ml_lasso` | E5 GBM + LASSO, **exploratory** | `BLEND_MLLASSO_*`: 0.5 `ML` + 0.5 `LASSO_NM`, complete-case firms only | `ML`, `LASSO_NM` |
| `e5_gbm_lasso_val` | E5 GBM + LASSO | `LASSOALL_*` (LASSO on every firm, trained next to the paper's GBM) and `GBMLASSO_*` (one GBM weight per target chosen on validation) | GBM L2 (`replication`) and GBM L1 (`e1_l1_5s`) |
| `e6_tune` | E6 hyperparameters | search of 32 configurations (30 random + the paper's with L2 and with L1) scored on the validation blocks of 36 fixed months; writes `chosen.yaml` | — (no predictions) |
| `e6_gbm_tuned` | E6 hyperparameters | GBM with the configuration frozen from `e6_tune` (`gbm.params_by_target`); created after the search | GBM L2 and GBM L1; also without the search months |
| `e6_gbm_tuned_5s` | E6 hyperparameters | `e6_gbm_tuned` on the five seeds of the replication, same frozen configurations (seed 1 copied) | each seed vs the same seed of GBM L2 and GBM L1 |
| `e6_catboost` | E6 CatBoost | `CB_*`: CatBoost, depth 6, learning rate 0.05, RMSE, trees chosen on validation | GBM L2 and GBM L1 |
| `e6_catboost_5s` | E6 CatBoost | `e6_catboost` on the five seeds of the replication (seed 1 copied) | each seed vs the same seed of GBM L2 and GBM L1 |
| `e5_gbm_lasso_val_5s` | E5 GBM + LASSO | `e5_gbm_lasso_val` on the five seeds (seed 1 copied: predictions and blend parts); one GBM weight per target and seed | each seed vs the same seed of GBM L2 and GBM L1 |
| `e7_xgboost` | E7 XGBoost | `XGB_*`: XGBoost set to LightGBM's defaults (leaf-wise, 31 leaves, 20 firms per leaf, learning rate 0.1, no L2), industry categorical, trees chosen on validation; five seeds | each seed vs the same seed of GBM L2, GBM L1 and the tuned GBM (`e6_gbm_tuned_5s`); also without the search months |
| `e8_mlp` | E8 dense network | `MLP_*`: dense network on the 97 inputs prepared as for the LASSO; epoch and one of three architectures chosen on validation; five seeds | as E7 |
| `e9_lstm` | E9 recurrent network | `LSTM_*`: LSTM over each firm's inputs at t-21 ... t (8 quarterly steps); same preparation, loss and early stopping as E8; five seeds | as E7, and each seed vs the same seed of `e8_mlp` (isolates the history) |

Notes on the method:

- **E1.** Only the loss changes; early stopping uses the same loss on the validation block. Peer
  weights (paper, appendix A.3) assume L2 and are not computed for these runs.
- **E2.** Month t keeps the paper's five blocks; only month t's test block is predicted and early
  stopping uses month t's validation block. Past months add training rows only. A firm in month
  t's test or validation block never contributes past rows (`leakage_guard`), so the model cannot
  recognise the firm it values. `n_train` in the predictions counts every training row; the
  R²oos reference mean stays month t's training mean, so R²oos is comparable with the baseline.
  The first 11 months of 1990 have a shorter window (the panel starts in 1990-01).
- **E3.** `features/clusters.py`. Per month and test block: percentile ranks of the
  business-model ratio categories (profitability, efficiency, liquidity, solvency,
  capitalization, financial soundness; not growth, size, industry, beta or anything from prices),
  ranked against the non-test rows with missing = 0.5, PCA to 10 components and k-means with
  k = 20, all fitted on the non-test rows (inputs only, never targets). Test rows get the nearest
  centroid. Coverage matters as much as error here: `compare` reports `coverage_vs_base` and the
  experiment's error on everything it values (`exp_all_*`). Under `fill` the predictions on the
  common firm-months are identical by construction; read `exp_all_*`. Peer weights are skipped.
  Submit with `-Group base` (GBM) or `-Group benchmarks` and `-NoReport`.
- **E4.** A new model kind (`models/rf.py`, group `extension`, never trained by the replication's
  `--group all`). Same inputs (97, industry as a number, as CART), blocks and training rows as the
  GBM; missing inputs handled natively by scikit-learn. `best_iteration` stores the chosen
  `min_samples_leaf`. `experiment.compare_to` pairs each `RF_*` with `ML_*` and `CART_*` of the
  replication. Submit with `-Group extension -NoReport` (the report and peer stages are built for
  GBMs); `compare` does not need the report.
- **E5.** `models/blend.py`, `experiments/offline_blend.py`. `relval blend` builds the blends from
  stored predictions and fits nothing. The two 50/50 blends are exploratory (complete-case firms).
  `e5_gbm_lasso_val` has two steps: `relval train` fits `LASSOALL_*`, i.e. in each month and block
  the paper's GBM (L2) and a LASSO on every firm, both on the training block, the LASSO penalty
  on the validation block; the LASSO alone uses training-block winsorising (1st/99th percentiles),
  median imputation, missing indicators and industry dummies, applied unchanged to validation and
  test (the GBM keeps its native handling of gaps). The validation and test predictions of both
  are stored in `artifacts/<run>/blend_parts`. `relval blend` then chooses ONE GBM weight per
  target (0 to 1 by 0.05; ties go to the GBM) by the mean monthly validation med(|eps|) of all
  months pooled, applies it to the test predictions (`GBMLASSO_*`, `best_iteration` = the weight)
  and checks the GBM component against the replication's GBM (same model, same blocks). The L1 +
  LASSO combination is not run: the validation predictions of `e1_l1_5s` were not stored.
  Limitations written in the config: the validation block also served early stopping and the
  LASSO penalty; one weight per target uses later months. Submit with `-Group extension -NoReport`,
  then a `stage=blend` job.
- **E6a.** `experiments/tune.py`, `relval tune`. 32 configurations: the paper's with L2 and with L1
  (fixed) plus 30 random draws of the space written in `e6_tune.yaml` (the eleven hyperparameters
  of the plan's section 12 and the loss, L2 or L1; the plan's Huber option is not in the space);
  early stopping always on the training loss. Every configuration is fitted on the 36
  months listed in the config (every 10th month from 1990-06), all five blocks, the three targets;
  score = mean monthly validation med(|eps|) (each firm of a month is a validation firm once), with
  RMSE, R2oos, bias and rho recorded. The test block is never predicted. The best configuration per
  target (and the best of each loss) is written to `chosen.yaml` and frozen in `e6_gbm_tuned.yaml`.
  Its run is read on all months and on the months not used by the search (`subset`): in a search
  month a validation firm is the test firm of another model. On Batch: an array of 6 children
  (`RELVAL_TUNE_PARTS=6`) and one job with `group=summarize`.
- **E6b.** `models/cb.py`. Needs `pip install ./ml[extensions]` (the training image installs it).
  Same inputs, blocks and training rows as the GBM; industry categorical with a fixed category
  "missing"; numeric inputs unimputed; RMSE, patience 50 on validation. Submit with
  `-Group extension -NoReport`.
- **E7.** `models/xgb.py`. Needs `pip install ./ml[extensions]`. XGBoost is set to behave as the
  paper's LightGBM so that a difference comes from the implementation: `grow_policy lossguide`,
  `max_leaves 31`, `max_depth 0`, `min_child_weight 20` (the hessian of the squared error is 1 per
  row, so "at least 20 firms in a leaf"), `reg_lambda 0` (XGBoost's default is 1), learning rate
  0.1, 255 bins, early stopping 50 on validation with a cap of 10,000 trees. Industry categorical
  with the fixed category set 1-49 (an unknown code is a gap); gaps in numeric inputs go to the
  learned default direction. Submit with `-Group extension -NoReport`.
- **E8.** `models/nn_common.py`, `models/mlp.py`. Needs PyTorch (`pip install ./ml[nn]`; the image
  has the CPU build). The inputs are prepared as for the LASSO on every firm
  (`blend.lasso_design_imputed`), every statistic from the training block only: winsorise at the
  training 1st and 99th percentiles, fill gaps with the training median plus a missing indicator,
  standardise, industry as dummies. Squared error on the standardised log multiple, Adam, batch 64,
  early stopping on the validation MSE (patience 30, cap 300 epochs), weights of the best epoch
  kept. Three architectures are fixed in the config (`mlp.grid`: 32; 64-32; 128-64 units with
  dropout and weight decay increasing); each month and block uses the one with the lowest validation
  MSE, as the forest chooses its leaf size. `best_iteration` is the best epoch of that architecture.
  One CPU thread per model (months run in parallel).
- **E9.** `models/rnn.py`. A firm is a sequence of its 96 numeric inputs at months t-21, t-18, ...,
  t-3, t (`steps 8`, `stride 3`: the accounts change once a quarter). Only INPUTS enter a sequence
  (`rnn.history_columns`): no target, price or market value of any month, and only month t's target
  of the training firms is a label, so no leakage guard like E2's is needed (a test firm's own
  history is an input like its current ratios). A month a firm has no record for is a step of median
  values with a "present = 0" flag. A linear layer (input to `hidden`) feeds an LSTM; its last state
  and the industry dummies feed a small head. Same preparation, loss, optimiser and early stopping
  as E8; architecture among two sizes (16 and 32 units). E9 against E8 isolates what the history adds.
  Submit E7-E9 with `-Group extension -NoReport`.
- **Three references.** E7-E9 set `experiment.extra_baselines: [experiments/e1_l1_5s,
  experiments/e6_gbm_tuned_5s]` (E9 also `experiments/e8_mlp`) and `experiment.search_months` equal
  to the tuned GBM's, so every pair is read on all months and without the 36 months on which the
  tuned GBM's search chose its configuration. The networks and XGBoost are not tuned beyond what is
  written above, so the comparison favours the tuned GBM.
- **Two references.** E5 (trained) and E6 set `experiment.extra_baselines: [experiments/e1_l1_5s]`:
  `relval compare` pairs them with the replication's GBM (L2) and with the five-seed L1 GBM, using
  the same `compare_to`, restricted to the models that run trained. E1-E4 pairs are unchanged
  (test `test_e1_to_e4_comparisons_are_unchanged_and_new_ones_add_the_l1_reference`).
- Decisions fixed before seeing any result: Huber delta 0.5, window 12 months, no lag decay.
  Change them only as a new experiment file, never by editing one that has run.

## What is measured

The models predict the log multiple y (`lnm2b`, `lnv2a`, `lnv2s`). The prediction is turned into
an equity value and compared with the market value M (`targets/multiples.py`,
`to_equity_value` and `valuation_error`; paper, IA.4):

    M/B: Mhat = exp(yhat) * B          V/A: Mhat = exp(yhat) * A - D          V/S: Mhat = exp(yhat) * S - D
    eps = Mhat / M - 1                  (D = dltt + dlc + pstk; negative Mhat is kept and counted)

So **med(|ε|) is the median absolute percentage error of the equity value**, not a median of log
residuals. For M/B, eps = exp(yhat - y) - 1; for V/A and V/S, eps = (V/M) (exp(yhat - y) - 1), i.e.
the error of the enterprise value scaled by leverage. `rmse_y` is the RMSE of the log multiple;
`rmse_M` is in USD millions and is dominated by a few large firms. The GBM's loss (L2, L1, Huber)
acts on y, so even L1 does not minimise med(|ε|) exactly: it targets the median log residual, which
is a monotone transform of |ε| for M/B (up to the sign asymmetry of exp) but not for V/A and V/S,
where leverage weights each firm differently.

**Two estimators.** `delta_med_abs_eps` (the published difference) is the difference of pooled
medians over all common firm-months. The CI (`ci95_low`, `ci95_high`) is an IID bootstrap over
months (2,000 draws, seed 0, percentile) of a different statistic: the mean over months of the
difference of monthly medians (`mean_monthly_delta`), which gives each month the same weight. Both
are paired (same firm-months). Since the 2026-12-07 audit `relval compare` also writes, without
changing `improves`: `ci95_*_mb12` / `ci95_*_mb24`, a circular moving-block bootstrap (blocks of 12
and 24 consecutive months, 2,000 draws) of the same mean monthly difference, and
`pooled_ci95_*_mb12` / `pooled_ci95_*_mb24`, a block bootstrap (1,000 draws) of the published
pooled difference itself, resampling whole months with all their firms. Results on the stored
predictions: `results/audit_20261207/`.

## Reading rule (fixed in advance)

For each experiment and model, `relval compare` pairs the predictions with the baseline's on the
same firm-months (headline seed) and reports the Table 2 metrics of both, the difference of
med(|ε|), the share of months the experiment wins and a bootstrap 95% CI of the mean monthly
difference. **An experiment improves on its baseline when the CI is below zero, the pooled
difference is negative and larger than the baseline's seed spread** (column `improves`). When the
baseline has one seed the spread is unknown: `improves` rests on the first two conditions and
`robustness` says `not measured` (`measured` otherwise). The condition "pooled difference
negative" was added on 2026-12-05: before, a one-seed baseline with a pooled difference of zero or
above could be labelled an improvement. `nw_p` (Newey-West, 12 lags) and `nw_p_holm` (Holm within
each family, baseline and month subset) are informative and never change `improves`. Look also at
`by_decade` (E2 targets the thin 1990s), `by_size`, `med_eps` (bias must stay near zero) and
`rmse_y`/`r2oos_M` (L1 may trade the tail for the median).

## What the results do and do not say (survivorship bias)

Every comparison here is internal to our replication: an experiment against our own GBM, on the
same firm-months, blocks and seed. None of them is against the numbers of Geertsema & Lu (2023);
the paper only appears in the replication report (Table 2, ours next to theirs).

Our LSEG sample is almost only firms listed today: 2,220 firms against 16,201 in the paper, about
700 training rows per month against 2,265, and 1990-2019 instead of 1980-2019
(`docs/replication/DEVIATIONS.md`). Each comparison is paired on the same firm-months, so the
sample cannot favour one model mechanically and the differences between models are valid for this
sample. The bias does not "cancel out", though: it changes which firms are valued and how hard
they are, so it can change the size (or even the sign) of a difference. The levels are not comparable with the
paper: our GBM with the paper's settings already has a lower med(|ε|) (0.276 / 0.291 / 0.308 for
m2b / v2a / v2s, paper 0.29 / 0.30 / 0.32) because survivors are larger and easier to value, not
because of the model.

So a result reads "in this sample, X lowers med(|ε|) against the paper's GBM by ...", never "X beats
Geertsema & Lu". The gains may not carry over to a sample with delisted firms. They could be
smaller: the tuned GBM regularises more, which helps most with few rows (its largest gains are in
the thin 1990s), and the paper has three times as many. Or they could be larger: delisted firms
tend to be small or distressed, with extreme multiples, where an L1 loss and regularisation help.
These data cannot tell which. Checking it needs data with delisted firms (CRSP/Compustat).

## Add an experiment

1. Copy the closest YAML in `ml/configs/experiments/`, give it a new id (file name = `experiment.id`,
   `run_name: experiments/<id>`), write the hypothesis **before** running it.
2. `relval train --config experiments/<id>.yaml --years 2019` locally if you want a quick check
   (it writes under `data/predictions/experiments/<id>/`).
3. `.venv/Scripts/python -m pytest ml/tests` (the test checks every experiment config is valid).
4. Submit it to AWS (below). Never edit a YAML that has already run: create a new one.

## Run on AWS Batch

Same infrastructure and flow as the replication (Spot compute environment, queue
`relval-dev-training`, job definition `relval-dev-pipeline`, one array child per year). The job
definition has a new parameter `config` (default `replication.yaml`), so one image serves every run.

**1. Build and push an image with this code** (repositories are immutable: new tag each time).
In PowerShell, from the repository root, with Docker running:

```powershell
aws sso login --profile relval; $env:AWS_PROFILE = "relval"
$TAG = "20261127"   # new date tag
$REPO = "364694604800.dkr.ecr.eu-west-1.amazonaws.com/relval-dev/training"
aws ecr get-login-password --region eu-west-1 | docker login --username AWS --password-stdin $REPO.Split("/")[0]
docker build -f ml/Dockerfile --build-arg GIT_COMMIT=$(git rev-parse HEAD) --build-arg IMAGE_TAG=$TAG -t "${REPO}:$TAG" .
docker push "${REPO}:$TAG"
```

Commit the code first, so the commit baked into the image (and written to every manifest) exists.

**2. Point the job definition to the image** (only the Batch module; nothing with a fixed cost):

```powershell
# terraform/environments/dev/terraform.tfvars: training_image_tag = "<TAG>"
cd terraform/environments/dev
terraform plan -target=module.training_batch    # expect: job definition replaced, nothing else
terraform apply -target=module.training_batch
```

**3. Quick check on two years** (a few minutes, no comparison):

```powershell
./scripts/submit_experiments.ps1 -Configs experiments/e2_w12.yaml -FirstYear 2018 -LastYear 2019 -NoCompare
```

**4. Full runs** (`-DryRun` prints the commands without submitting). Suggested order: E1 first
(cheapest, independent), then E2 with its control and diagnostic, then the combination.

```powershell
./scripts/submit_experiments.ps1 -Configs experiments/e1_l1.yaml,experiments/e1_huber.yaml
./scripts/submit_experiments.ps1 -Configs experiments/e2_w12.yaml,experiments/e2_w12_aligned.yaml,experiments/e2_firmblocks_w1.yaml,experiments/e2_w12_firmblocks.yaml,experiments/e2_w12_leaky.yaml
```

Each config gets a `train` array (30 children) and a `report` job; one `compare` job waits for all
reports. `compare` always re-reads everything in S3, so it can be resubmitted alone at any time:

```powershell
aws batch submit-job --job-name exp-compare --job-queue relval-dev-training --job-definition relval-dev-pipeline --parameters stage=compare,group=base,first_year=1990,chunk=1,config=replication.yaml
```

**5. Follow and download.**

```powershell
aws batch list-jobs --job-queue relval-dev-training --filters name=JOB_NAME,values='exp-*' --query 'jobSummaryList[].[jobName,status,arrayProperties.statusSummary]'
aws logs tail /relval-dev/training --follow
aws s3 sync s3://relval-dev-artifacts-364694604800/reports/experiments reports/experiments
aws s3 sync s3://relval-dev-artifacts-364694604800/predictions/experiments data/predictions/experiments
```

Spot interruptions are retried and a retried child skips finished years, as in the replication.

**6. Check that nothing bills.** About 10 minutes after the queue empties:

```bash
AWS_PROFILE=relval sh scripts/aws_idle_check.sh
```

Expected: no unfinished jobs, compute environment at 0 desired vCPUs, no EC2/EBS/EIP/NAT/interface
endpoint/load balancer/ECS service. Only S3 and ECR storage remain (cents per month).

On Windows, if `docker login` fails from PowerShell 5.1 (HTTP 400) or the Windows credential
store rejects the token, write `{"auths":{"<registry>":{"auth":"<base64 of AWS:token>"}}}` to a
temporary `config.json`, point `DOCKER_CONFIG` at its folder for the push, then delete it.

The SSO session lasts about 12 hours. Batch keeps running when it expires; only monitoring from
the laptop stops until `aws sso login --profile relval` is run again.

### Time and cost (measured, 2026-11-27/29)

One 4-vCPU Spot instance, children one after another, about 0.10 USD per instance-hour.
Compute time is the sum of the 30 children; report and compare jobs add 1-2 minutes each.

| Run | Compute | Cost |
|---|---|---|
| Quick check `e2_w12` 2018-2019 | 0.2 h | 0.02 USD |
| `e1_l1` | 3.1 h | 0.31 USD |
| `e1_huber` | 2.0 h | 0.20 USD |
| `e2_w12` | 2.5 h | 0.25 USD |
| `e2_w12_aligned` | 2.6 h | 0.26 USD |
| `e2_firmblocks_w1` | 2.1 h | 0.21 USD |
| `e2_w12_firmblocks` | 2.7 h | 0.27 USD |
| `e2_w12_leaky` | 15 h | 1.5 USD |
| **Total** | **≈ 30 h** | **≈ 3.0 USD** |

Late years dominate (2017-2019 take 10-20 times longer than 1990). `e2_w12_leaky` is slow
because the leak lets early stopping keep improving on validation (about 1,150 trees per model
against about 110).

### Results (one seed, 1990-2019, all 421,392 firm-months)

med(|ε|), with the change against the baseline. `improves` follows the reading rule above.

| Experiment | m2b | v2a | v2s | Improves |
|---|---|---|---|---|
| Replication (baseline) | 0.2759 | 0.2909 | 0.3080 | |
| `e1_l1` | 0.2693 (−0.0066) | 0.2871 (−0.0038) | 0.3015 (−0.0065) | 3 of 3 |
| `e1_huber` | 0.2722 (−0.0037) | 0.2896 (−0.0013) | 0.3043 (−0.0037) | 3 of 3 |
| `e2_w12` | 0.2744 (−0.0015) | 0.2880 (−0.0029) | 0.3029 (−0.0050) | 2 of 3 |
| `e2_w12_aligned` | 0.2720 (−0.0039) | 0.2870 (−0.0039) | 0.3034 (−0.0046) | 3 of 3 |
| `e2_firmblocks_w1` | 0.2755 (−0.0004) | 0.2906 (−0.0003) | 0.3088 (+0.0008) | 0 of 3 |
| `e2_w12_firmblocks` (vs `e2_firmblocks_w1`) | 0.2749 (−0.0006) | 0.2892 (−0.0015) | 0.3035 (−0.0052) | 1 of 3 |
| `e2_w12_leaky` (diagnostic, invalid) | 0.0847 | 0.0864 | 0.0875 | |

Full tables: `relval compare` writes `reports/experiments/comparison/`.

### Results E3 and E4 (one seed, 1990-2019, run 2026-11-30/12-01)

E4, random forest (all 421,392 firm-months, paired with the replication):

| Model | vs GBM (replication) | vs CART (replication) | Improves on GBM |
|---|---|---|---|
| `RF_lnm2b` | 0.2759 → 0.2723 (−0.0037) | 0.3389 → 0.2723 | yes |
| `RF_lnv2a` | 0.2909 → 0.2889 (−0.0021) | 0.3734 → 0.2889 | yes |
| `RF_lnv2s` | 0.3080 → 0.3098 (+0.0018) | 0.4227 → 0.3098 | no |

The forest gains most in the 1990s (lnm2b −0.0105) and in size quintiles 2-3, and loses in the
smallest quintile and in the 2010s for lnv2s. `e1_l1` (GBM with L1 loss) is still lower in all
three targets (0.2693 / 0.2871 / 0.3015).

E3, data-driven industries. GBM (all firm-months): `add` +0.0006 to +0.0009 (CI includes zero:
no effect); `replace` +0.0013 to +0.0023 (CI above zero: FF49 carries information the ratios do
not). Benchmarks, `replace` (common firm-months; coverage = experiment rows / baseline rows):

| Model | Coverage | Common sample | Everything valued |
|---|---|---|---|
| IND m2b / v2a / v2s | ×1.46 (all firms) | 0.397→0.358 / 0.454→0.407 / 0.577→0.525 | 0.366 / 0.398 / 0.516 |
| BL m2b / v2a / v2s | ×1.60 | 0.562→0.525 / 0.533→0.482 / 0.582→0.535 | 0.511 / 0.461 / 0.531 |
| RRV | ×2.30 | 0.287→0.285 (no change) | 0.320 |

Five seeds (`e1_l1_5s`, `e4_rf_5s`, run 2026-12-01/04; seed 1 copied from `e1_l1` / `e4_rf`
and reproduced exactly). Each seed paired with the same seed of the replication's GBM
(`comparison/seed_summary`):

| Model | Mean difference of med(\|eps\|) | Range over seeds | Seeds that improve |
|---|---|---|---|
| RF lnm2b / lnv2a / lnv2s | −0.0039 / −0.0022 / +0.0012 | all of one sign per target | 5 / 5 / 0 |
| GBM L1 lnm2b / lnv2a / lnv2s | −0.0073 / −0.0039 / −0.0062 | all negative | 5 / 5 / 5 |

`fill`: IND predictions on the common sample are identical by construction, coverage ×1.37;
BL improves (−0.009 to −0.020) because its pooled regression gains rows; RRV gains only 5%
coverage (clusters of firms without SIC rarely reach 30 firms).

### Results E5, offline blends (one seed, run locally 2026-12-05, no training)

Complete-case firm-months (55,043), weight 0.5 fixed before the run. Difference of med(|eps|)
against each component on the same firm-months; CI = bootstrap of the mean monthly difference.

| Blend | vs | m2b | v2a | v2s |
|---|---|---|---|---|
| `BLEND_NM` | `GBM_NM` | 0.2803 → 0.2789 (−0.0014) | 0.2749 → 0.2749 (0.0000) | 0.3009 → 0.2833 (−0.0176) |
| `BLEND_NM` | `LASSO_NM` | 0.3145 → 0.2789 (−0.0356) | 0.3030 → 0.2749 (−0.0281) | 0.3126 → 0.2833 (−0.0294) |
| `BLEND_MLLASSO` | `ML` (all-firm GBM) | 0.2449 → 0.2621 (+0.0172) | 0.2379 → 0.2563 (+0.0184) | 0.2493 → 0.2606 (+0.0113) |

- Averaging the two complete-case models helps clearly in V/S (−0.018, better in 74% of months),
  slightly in M/B and not in V/A. GBM and LASSO log errors correlate 0.62-0.71, so there is room.
- The GBM trained on every firm is already much better on these same firms (0.245 against
  0.280 for the complete-case GBM): more training rows matter more than a second model, and a
  fixed 50/50 average with the LASSO makes it worse in all three targets.
- The blends inherit the LASSO's exploding predictions: rmse_y rises from ~0.4 to 90-210. The
  median is not affected, the dollar metrics are. `e5_gbm_lasso_val` winsorises the LASSO's
  inputs and lets validation choose the weight, which can fall back to the GBM.

### Results E5 and E6 (one seed, 1990-2019, all 421,392 firm-months, run 2026-12-05/06)

Every model is paired with the two references on the same firm-months: GBM L2 (`replication`) and
GBM L1 (`experiments/e1_l1_5s`). Cell: med(|ε|) of the model (difference against the reference;
share of months better; label). Labels: **robust** = CI below zero, pooled difference negative and
larger than the reference's five-seed spread (L2 0.0004 / 0.0009 / 0.0013, L1 0.0011 / 0.0008 /
0.0009 for m2b / v2a / v2s); **none** = no improvement. Full table for E1-E6:
`results/final_e1_e6.md` (made by `scripts/final_comparison.py` from the snapshot
`comparison/history/20261206T151234Z`, copied in `results/comparison_20261206/`). Jobs, images and
cost: `results/e5_e6_runs.md`.

| Model | m2b vs L2 (0.2759) | m2b vs L1 (0.2693) | v2a vs L2 (0.2909) | v2a vs L1 (0.2871) | v2s vs L2 (0.3080) | v2s vs L1 (0.3015) |
|---|---|---|---|---|---|---|
| `e6_gbm_tuned` | 0.2662 (−0.0097; 89%; robust) | −0.0031; 64%; robust | 0.2790 (−0.0119; 91%; robust) | −0.0081; 78%; robust | 0.2929 (−0.0151; 91%; robust) | −0.0086; 77%; robust |
| `e6_catboost` (`CB`) | 0.2676 (−0.0083; 82%; robust) | −0.0017; 57%; none (CI high +0.0001) | 0.2831 (−0.0078; 80%; robust) | −0.0040; 69%; robust | 0.2953 (−0.0127; 88%; robust) | −0.0062; 77%; robust |
| `e5_gbm_lasso_val` (`GBMLASSO`) | 0.2731 (−0.0028; 70%; robust) | +0.0038; none | 0.2872 (−0.0037; 74%; robust) | +0.0001; none | 0.3038 (−0.0042; 74%; robust) | +0.0023; none |
| `e5_gbm_lasso_val` (`LASSOALL`) | 0.3182 (+0.0423; none) | +0.0489; none | 0.3387 (+0.0478; none) | +0.0516; none | 0.3803 (+0.0723; none) | +0.0788; none |

RMSE of y (references L2 / L1): m2b 0.5638 / 0.5616, v2a 0.4311 / 0.4273, v2s 0.4652 / 0.4699.
Tuned GBM 0.5598 / 0.4180 / 0.4492; CatBoost 0.5540 / 0.4215 / 0.4524; GBMLASSO 0.5570 / 0.4250 /
0.4588. All three lower `rmse_y` (in logs) as well as the median error; for the tail of |ε| itself
see the audit below (it is not lower than L1's in every target).

- **Tuned GBM (E6a).** Validation chose config 24 with L1 for m2b and config 21 with L2 for v2a
  and v2s (`results/e6_tune/chosen.yaml`). On the months not used by the search the differences
  are the same (vs L2 −0.0099 / −0.0118 / −0.0147, vs L1 −0.0031 / −0.0081 / −0.0087, all robust),
  so the gain is not an artefact of picking on those months. Best in all three targets.
- **CatBoost (E6b).** Defaults only (depth 6, learning rate 0.05, RMSE), not tuned. Second in all
  three targets; against L1 it is robust in v2a and v2s, not in m2b. Training costs about 6x the
  GBM (7.9 h against 1.2 h for 30 years).
- **GBM + LASSO (E5).** Validation picks a GBM weight of 0.80 in all three targets (grid 0-1 by
  0.05, one weight per target). It beats the paper's L2 GBM but not the L1 GBM, so the gain is of
  the same size as switching the GBM loss to L1 and does not add to it. The LASSO alone is far
  worse (+0.04 to +0.08). The L1 + LASSO blend was not run: `e1_l1_5s` did not store validation
  predictions, so a fair weight cannot be chosen without retraining.
- **Bias** (`med_eps`) stays within ±0.01 for every model except v2a of GBMLASSO (0.012) and
  LASSOALL (0.014). **By decade** the largest gains of the
  tuned GBM and CatBoost over L2 are in the 1990s, the thinnest period.
- NW p-values (12 lags) are below 0.001 for every improvement above; Holm-adjusted values are in
  the leaderboard. They do not change the labels.
- **Label changes in E1-E4 after the `improves` fix: none** (all 80 old rows identical,
  `results/label_changes_e1_e4.csv` is empty). The only row the fix changes is the exploratory
  `BLEND_NM_lnv2a` (difference +0.000003 with CI high −0.0004), which the old rule would have
  labelled an improvement.
- The one-seed results above say nothing about CatBoost or GBMLASSO on other seeds; the tuned GBM
  was repeated on five seeds (next section). CatBoost and GBMLASSO were repeated on five seeds on
  2026-12-10/12 (section "CatBoost and GBM + LASSO on five seeds").

### Results E6, tuned GBM on five seeds (run 2026-12-06/07)

`e6_gbm_tuned_5s`: the same frozen configurations (24 with L1 for m2b, 21 with L2 for v2a and
v2s), seeds 20230301-20230305; seed 1 copied from `e6_gbm_tuned` (reproduced exactly), the other
four trained. Each seed is paired with the same seed of each reference. Difference of med(|ε|)
per seed (s1 ... s5) and seeds where the reading rule holds; full table in
`results/final_e1_e6.md` and `results/final_five_seeds.csv`.

| Target | Reference | s1 | s2 | s3 | s4 | s5 | Mean | Seeds that improve | RMSE ref → tuned (mean) |
|---|---|---|---|---|---|---|---|---|---|
| m2b | L1 (`e1_l1_5s`) | −0.0031 | −0.0020 | −0.0021 | −0.0016 | −0.0015 | −0.0021 | 5 / 5 | 0.5618 → 0.5601 |
| m2b | L2 (`replication`) | −0.0097 | −0.0093 | −0.0095 | −0.0094 | −0.0089 | −0.0094 | 5 / 5 | 0.5644 → 0.5601 |
| v2a | L2 | −0.0119 | −0.0119 | −0.0117 | −0.0116 | −0.0114 | −0.0117 | 5 / 5 | 0.4309 → 0.4180 |
| v2a | L1 | −0.0081 | −0.0082 | −0.0073 | −0.0070 | −0.0083 | −0.0078 | 5 / 5 | 0.4273 → 0.4180 |
| v2s | L2 | −0.0151 | −0.0150 | −0.0147 | −0.0150 | −0.0140 | −0.0147 | 5 / 5 | 0.4650 → 0.4494 |
| v2s | L1 | −0.0086 | −0.0083 | −0.0086 | −0.0091 | −0.0082 | −0.0086 | 5 / 5 | 0.4708 → 0.4494 |

- Without the search months the counts are the same (5 / 5 in every row; means −0.0021, −0.0094,
  −0.0117, −0.0079, −0.0146, −0.0087).
- The weakest case is m2b against L1, as expected: −0.0015 to −0.0031, above the L1 spread
  (0.0011) on every seed; on seed 5 the tuned GBM is better in 56% of months only.
- The tuned GBM's own spread over the five seeds is small (m2b 0.2662-0.2673, v2a 0.2787-0.2793,
  v2s 0.2929-0.2939), and so is its bias (med(ε) 0.005-0.009).
- With five seeds on both sides, the tuned GBM is the best GBM in the three targets. (CatBoost and
  GBMLASSO were one-seed results at the time; their five-seed runs are in the next section.)
- Cost: 5.95 h of container time (31 jobs, no retries), about 0.64 USD.

### Results CatBoost and GBM + LASSO on five seeds (run 2026-12-10/12)

`e6_catboost_5s` and `e5_gbm_lasso_val_5s`: the same settings as the one-seed runs, seeds
20230301-20230305; seed 1 copied in S3 from `e6_catboost` / `e5_gbm_lasso_val` and reproduced
exactly (max difference of med(|ε|) and RMSE 0; the blend recomputed seed 1 from the copied parts),
the other four trained. With these two runs every model compared against the references has five
seeds: GBM L2, GBM L1, random forest, tuned GBM, CatBoost and GBM + LASSO. Snapshot
`results/comparison_20261212/` (from `reports/experiments/comparison` of the compare job
2bf0b4d1); five-seed table `results/final_20261212/final_five_seeds.csv` (made by
`scripts/final_comparison.py --out docs/experiments/results/final_20261212 --leaderboard
docs/experiments/results/comparison_20261212/leaderboard.csv`). The one-seed table of that folder is
identical to `results/final_e1_e6.csv` (105 rows, difference 0). Earlier snapshots are untouched; in
the new leaderboard only `nw_p_holm` of the older rows changes, because the Holm families now hold
more tests.

| Model | Target | Reference | s1 | s2 | s3 | s4 | s5 | Mean | Seeds better / improve | RMSE ref → model (mean) |
|---|---|---|---|---|---|---|---|---|---|---|
| CatBoost | m2b | L2 | −0.0083 | −0.0076 | −0.0081 | −0.0081 | −0.0079 | −0.0080 | 5 / 5 | 0.5644 → 0.5543 |
| CatBoost | m2b | L1 | −0.0017 | −0.0003 | −0.0007 | −0.0003 | −0.0006 | −0.0007 | 5 / **0** | 0.5618 → 0.5543 |
| CatBoost | v2a | L2 | −0.0078 | −0.0076 | −0.0076 | −0.0079 | −0.0069 | −0.0076 | 5 / 5 | 0.4309 → 0.4220 |
| CatBoost | v2a | L1 | −0.0040 | −0.0039 | −0.0032 | −0.0032 | −0.0038 | −0.0036 | 5 / 5 | 0.4273 → 0.4220 |
| CatBoost | v2s | L2 | −0.0127 | −0.0135 | −0.0121 | −0.0132 | −0.0117 | −0.0126 | 5 / 5 | 0.4650 → 0.4528 |
| CatBoost | v2s | L1 | −0.0062 | −0.0069 | −0.0060 | −0.0073 | −0.0059 | −0.0065 | 5 / 5 | 0.4708 → 0.4528 |
| GBMLASSO | m2b | L2 | −0.0028 | −0.0021 | −0.0028 | −0.0023 | −0.0028 | −0.0026 | 5 / 5 | 0.5644 → 0.5575 |
| GBMLASSO | m2b | L1 | +0.0038 | +0.0053 | +0.0046 | +0.0055 | +0.0045 | +0.0047 | 0 / 0 | 0.5618 → 0.5575 |
| GBMLASSO | v2a | L2 | −0.0037 | −0.0039 | −0.0033 | −0.0039 | −0.0040 | −0.0037 | 5 / 5 | 0.4309 → 0.4249 |
| GBMLASSO | v2a | L1 | +0.0001 | −0.0001 | +0.0011 | +0.0008 | −0.0009 | +0.0002 | 2 / 0 | 0.4273 → 0.4249 |
| GBMLASSO | v2s | L2 | −0.0042 | −0.0042 | −0.0037 | −0.0041 | −0.0039 | −0.0040 | 5 / 5 | 0.4650 → 0.4588 |
| GBMLASSO | v2s | L1 | +0.0023 | +0.0024 | +0.0024 | +0.0017 | +0.0019 | +0.0022 | 0 / 0 | 0.4708 → 0.4588 |

- The one-seed conclusions hold on every seed. CatBoost beats L2 in the three targets and L1 in v2a
  and v2s; against L1 in m2b it is lower on all five seeds but never by more than the L1 spread
  (0.0011), so it is not an improvement under the rule. GBMLASSO beats L2 in the three targets and
  never beats L1.
- Validation picks a GBM weight of 0.80 for every target and seed (15 of 15); the GBM component
  equals the replication's GBM of the same seed (max difference 0).
- Own spread over the five seeds: CatBoost m2b 0.2676-0.2686, v2a 0.2831-0.2834, v2s
  0.2952-0.2962; GBMLASSO 0.2731-0.2742, 0.2861-0.2877, 0.3038-0.3047. Bias (med(ε)): CatBoost
  −0.007 to +0.006, GBMLASSO −0.004 to +0.012 (v2a the highest).
- Share of months better than L2: CatBoost 81-84% / 75-82% / 86-88%, GBMLASSO 70-72% / 69-75% /
  73-76% (m2b / v2a / v2s, range over seeds).
- Ranking with five seeds (mean difference against L2): tuned GBM −0.0094 / −0.0117 / −0.0147,
  CatBoost −0.0080 / −0.0076 / −0.0126, GBMLASSO −0.0026 / −0.0037 / −0.0040. The tuned GBM stays the
  best model in the three targets; CatBoost, with its defaults and no search, is second. The tuned
  GBM had a 32-configuration search and CatBoost none, so the comparison favours the GBM.
- Cost: 39.0 h of container time (6.4 h GBM + LASSO, 31.9 h CatBoost, 0.7 h compare; no
  retries), about 4 USD. Jobs and image in `results/e5_e6_runs.md`.

### Results E7, E8 and E9: XGBoost and neural networks, five seeds (run 2026-12-17/21)

All 421,392 firm-months. Each seed is paired with the same seed of each reference. med(|ε|), mean
of the five seeds, and in brackets the difference against the replication's GBM (positive = worse).

| Model | m2b | v2a | v2s |
|---|---|---|---|
| GBM L2 (replication) | 0.2761 | 0.2907 | 0.3082 |
| GBM L1 (`e1_l1_5s`) | 0.2688 | 0.2868 | 0.3021 |
| Tuned GBM (`e6_gbm_tuned_5s`) | 0.2668 | 0.2790 | 0.2935 |
| XGBoost (`e7_xgboost`) | 0.2770 (+0.0009) | 0.2917 (+0.0010) | 0.3083 (+0.0001) |
| Dense network (`e8_mlp`) | 0.2948 (+0.0187) | 0.3084 (+0.0176) | 0.3342 (+0.0260) |
| LSTM (`e9_lstm`) | 0.2978 (+0.0217) | 0.3161 (+0.0253) | 0.3408 (+0.0326) |

Reading, with the rules written in each YAML before training:

- **E7, XGBoost.** No seed improves on any GBM except 3 of 5 against the replication in v2s. Against
  the replication v2s is equivalent; m2b and v2a are worse on 5 of 5 seeds, by about 0.001 (about
  the seed spread of the reference: 0.0004 and 0.0009). Worse than the L1 GBM (+0.0049 to +0.0082)
  and the tuned GBM (+0.0102 to +0.0148). The paper's result does not depend on the boosting
  library; the gains come from tuning and the loss.
- **E8, dense network.** Worse than the three GBMs on 5 of 5 seeds in the three targets (+0.018 to
  +0.026 against the replication, +0.028 to +0.041 against the tuned GBM). The hypothesis said the
  gap would be larger in the 1990s (smaller months): **it is not**. Against the replication it is
  +0.021 / +0.012 / +0.017 (m2b / v2a / v2s) in the 1990s and +0.019 / +0.018 / +0.029 in the 2010s.
- **E9, LSTM.** Against the dense network (same inputs, preparation and training; the difference is
  the history) it is worse on 5 of 5 seeds in the three targets (+0.0030 / +0.0077 / +0.0066) and in
  every decade: two years of the firm's own ratios add nothing that these networks can use.
- The counts and means are the same without the 36 search months of the tuned GBM
  (`comparison/seed_summary`, `subset`).
- **Limits.** The networks and XGBoost were run with settings fixed beforehand (three or two
  architectures chosen on validation; XGBoost at LightGBM's defaults), not tuned with the tuned
  GBM's budget. They were not tried on a pooled multi-month training set, where a network would have
  far more rows. These are results of these configurations, not of neural networks in general.
- Cost: 28.8 h of container time on one 4-vCPU Spot instance (E7 11.1 h, E8 7.4 h, E9 10.3 h), no
  retries, about 3 USD.

### Results E8b and E9b: tuned neural networks, five seeds (run 2026-12-21/23)

Search as for the tuned GBM (12 configurations on the validation blocks of the 36 search months, one
seed), training windows of up to 60 months, then 360 months on five seeds. All 421,392 firm-months.
med(|ε|), mean of the five seeds. `experiments/e8_mlp_tuned`, `experiments/e9_lstm_tuned`.

| Model | m2b | v2a | v2s |
|---|---|---|---|
| GBM L2 (replication) | 0.2761 | 0.2907 | 0.3082 |
| GBM L1 (`e1_l1_5s`) | 0.2688 | 0.2868 | 0.3021 |
| Tuned GBM (`e6_gbm_tuned_5s`) | 0.2668 | 0.2790 | 0.2935 |
| Dense network, tuned (`e8_mlp_tuned`) | 0.2680 | 0.2804 | 0.2976 |
| LSTM, tuned (`e9_lstm_tuned`) | 0.2712 | 0.2829 | 0.3000 |
| Dense network, untuned (`e8_mlp`) | 0.2948 | 0.3084 | 0.3342 |
| LSTM, untuned (`e9_lstm`) | 0.2978 | 0.3161 | 0.3408 |

Reading, with the rule written in each YAML before training:

- **Against their untuned versions** both networks are better on 5 of 5 seeds in the three targets
  (-0.027 to -0.041).
- **Against the replication's GBM** both are better on 5 of 5 seeds in the three targets (-0.005 to
  -0.011).
- **Against the L1 GBM** the dense network is better in v2a and v2s; in m2b its median is lower on 5
  seeds but the rule holds on 1. The LSTM is better in v2a, worse in m2b, and in v2s the rule holds
  on 4 of 5 seeds (1 of 5 without the search months), so no claim is made there.
- **Against the tuned GBM** both are worse on 5 of 5 seeds in the three targets (dense +0.0012 /
  +0.0013 / +0.0041; LSTM +0.0044 / +0.0039 / +0.0065). The tuned GBM remains the best model.
- **LSTM against dense** it is worse on 5 of 5 seeds (+0.0025 to +0.0032): the history adds nothing.
- The conclusions hold without the 36 search months, except the v2s count above.
- **Limits.** The search used one seed and 12 configurations per network. The gain over `e8_mlp` and
  `e9_lstm` mixes tuning, loss, input scaling and the longer window: it is not attributed to one.

### Long-short portfolios as in the paper (2026-12-12, stored predictions only)

`scripts/paper_portfolios.py` → `results/portfolios_20261212/` (README there): the paper's section
4.3 specification (NYSE quintiles of ε of month t, Q5 − Q1 held in t+1, value and equal weights,
Newey-West 3 lags, FF6) on 359 holding months, February 1990 – December 2019, for the paper's GBM
and the tuned GBM (M6a) on five seeds, the other five-seed models and the benchmarks; by decade,
without the E6a search months, a paired test M6a − paper GBM, and robustness for delisting returns
(0% / −30%), all-firm breakpoints, the +300% guard and missing returns. The 13-factor model of the
paper cannot be run (cluster series not published). Main results: value-weighted means 0.13-0.23%
(two GBMs; 0.10-0.30% for the other models) a month, not significant on any seed of any model (paper
0.35-0.42%***); equal-weighted FF6 alphas significant on 5 of 5 seeds for every model and target,
0.29-0.38% for the two GBMs; M6a minus the paper's GBM +0.02 to +0.07% a month, not
significant; 2000-2009 carries the result.

### 2020-2025: prepared, not run (2026-12-12)

The test period is computed once, with the frozen portfolio specification (formation January
2020 – November 2025, 71 holding months). Nothing has been run on AWS yet; the run is waiting for
the team's OK.

- **Panel.** `oos/panel_2015_2025.yaml` (panel `panel_oos`, January 2015 – December 2025),
  built and checked locally.
  - 275,443 firm-months in the sample. Its 2015–2019 rows are identical to the replication
    panel: 126,805 rows, 0 of 157 columns differ.
  - Firm-months per year grow from 24,366 in 2020 to 29,939 in 2025.
  - The firms delisted in 2020–2023 are missing (survivorship).
- **Protocol A** (`oos/a_*.yaml`): the paper's monthly protocol on 2020–2025 for the six
  five-seed models. The GBM + LASSO weight is fixed at 0.80 (`blend.fixed_weight_gbm`), not chosen
  again. `oos/a_replication.yaml` also trains the references IND, BL and RRV.
- **Protocol C** (`oos/c_*.yaml`, `relval train-temporal`, Batch stage `temporal`): each model is
  trained once on January 2015 – December 2019.
  - Each firm sits in one of five blocks, from a hash of its id and the seed. For each held-out
    block, 3 blocks train and 1 validates.
  - The held-out block is predicted over 2020–2025, rotating through the five blocks.
  - A test checks that a firm never appears in the training or validation rows of the model that
    predicts it.
  - C uses A's references, which use same-month information.
- **Frozen settings.** `ml/tests/test_oos_configs.py` checks that every A and C config keeps the
  hyperparameters and seeds of its design config.
- **Portfolio sources.** `test_a` and `test_c` in `ml/configs/portfolios/sources.yaml`.
- **Estimate.** About 70 h on the 4-vCPU queue, about 7–8 USD of jobs:
  - A, about 44 h, scaled from the measured 2015–2019 yearly jobs;
  - C, about 21–31 h, from local timings of one fit per model;
  - the random forest takes about 41 of the 70 hours.

  One C fit takes 5–8 s for a GBM, 125 s for CatBoost and 963 s for the random forest on 4 threads
  (forests run one at a time with their trees in parallel, to stay within the job's memory).
  Steps and commands: `docs/replication/PROGRESS.md` ("Next") and `docs/REPRODUCE.md`.

### Portfolios: the seven families A–G (2026-12-30, preliminary, stored predictions only)

Closes the portfolio phase on 1990–2019. The sample has almost no delisted firm, the accounts are restated and 702
specifications had already been computed on the same months, so nothing here is confirmatory. The frozen catalog
(next section) and its results are untouched, and 2020–2025 was not read.

**Roles**, set by the team for the economic aims of the thesis, not by past alpha (but after seeing results):

| Role | Choice |
|---|---|
| Main signal | ML Ensemble Value: four models, three multiples |
| Academic reference | ML Value original: the paper's GBM |
| Financial benchmark | Traditional Value: M/B, V/A, V/S and combined |
| Reference management | Monthly |
| Alternative management | Buy/hold band 20/40; valuation-driven |

**Conclusions**

1. No statistical evidence that AI beats Traditional Value. With monthly management the net alpha difference is positive in 7 of 8 comparisons; the smallest Holm p is 0.33. With the two alternatives it is positive in all 16, none significant after correction.
2. No detectable gain from combining multiples, with AI or without it.
3. The alternatives cut turnover by up to 75% without a significant improvement over monthly management.
4. Averaging seeds before sorting is the clearest gain (t 8.0 EW, 9.6 VW): 27–31% less turnover, so lower costs.
5. Long-only beats the US market, but mostly because of the sample: every eligible firm together does too. Against them, what the signal adds is positive and not significant ("Against the US market", below).
6. The survivorship bias has not been measured. Any of these conclusions can change with delisted firms (`docs/REPRODUCE.md`, section 6).

**How to read the numbers.** FF6 alpha in % a month, Newey-West 3 lags, 359 holding months (t in brackets). *Net* =
25 bp on every traded dollar, no borrowing cost. Turnover = dollars traded a month per dollar of capital, both legs.
A *test* is one of the 60 fixed in writing before computing; everything else is descriptive, its t is not corrected
and it must not be used to pick a portfolio. *Evidence* = measured here; *interpretation* = the economic reading we
find most reasonable; *hypothesis* = not tested, or not testable yet.

| Where | What |
|---|---|
| `carteras_v3_especificacion_20261230.md`, `carteras_valor_ia_especificacion_20261230.md` | Rules and tests, fixed beforehand. Do not edit: the manifests store their hash |
| `ml/configs/portfolios_v3/spec.yaml`, `ml/src/relval/portfolios_v3/` | Parameters and code: `run.py` (v3), `incremental.py` (AI against Traditional Value), `analysis.py` (tables below) |
| `results/carteras_v3_20261230/` | The 34 tests, policies, robustness, decades |
| `results/carteras_valor_ia_20261230/` | The 26 tests of AI against Traditional Value |
| `results/carteras_v3_catalogo_20261231/` | Catalogue of the web, from `scripts/gen_catalog_metrics.py`: `metricas.csv` (return, risk, costs and alpha of the 124 v3 portfolios), `referencias.csv` (against their benchmarks), `sin_duplicadas.csv` (without the companies that are twice) |
| `results/mercado_y_seleccion_20270101/` | Long-only, universe and US market on the same terms; sides, quintiles and the gap of the universe (`scripts/market_comparison.py`) |
| `results/carteras_v3_analisis_20261230/` | `tabla_consolidada.csv` (786 portfolios, gross and net, with their role), `contrastes_60.csv`, and the ensemble, confidence, weight and SHAP tables |

#### Rules

Signal: predicted log multiple → equity value → ε = estimated / market − 1; cheap = high ε. The v3 engine averages the
**predictions** over seeds and models and then sorts by S, the mean percentile of ε over the three multiples; the
frozen catalog sorts each seed and averages the **returns**. Both use NYSE quintile breakpoints and, for EW, a size
floor (NYSE 20th percentile) at purchase.

v3 only: a purchase needs the return and the market value of month t; a missing return of t+1 earns the market return
and never moves a weight (`gapfill` in the catalog needs later months to know that a gap is inside the history); at
most 5% per firm and leg; each leg between 95% and 105% of capital. All policies buy the cheap quintile and short the
dear one. **The policy codes are not the family letters.**

| Policy (code) | Sells when | Weights |
|---|---|---|
| Monthly (A) | Leaves the quintile | Reset every month |
| Overlapping, 3 months (B) | The tranche expires | Drift |
| Quarterly (Q) | Review in January, April, July, October | Drift between reviews |
| Band 20/40 (C) | Leaves the cheapest 40% | Drift within limits |
| Valuation-driven (D) | No longer cheap in 2 of 3 multiples (in its own, for a single-multiple signal) | Drift within limits |
| Valuation, yearly review (D12) | Same, and every 12 months it must be in the quintile | Drift within limits |
| Valuation, confidence filter (DK) | Same as D; does not buy the third with most model disagreement | Drift within limits |
| Auxiliary (A_N, D_R) | Monthly with D's number of firms; D with monthly resets | Reset. They only separate mechanisms |

#### Companies that are twice

Found on 2026-12-31 while checking identifiers. The LSEG download has four companies under two codes with the same prices, and
both copies count in the v3 portfolios (each can take a position):

| Company | Codes | Months in common |
|---|---|---|
| LiveRamp | `RAMP.N`, `RAMP.N^K26` | 356 |
| MGP Ingredients | `MGPI.OQ`, `CASK.OQ` | 325 |
| CBIZ | `CBZ.N`, `CBZ.N^K26` | 217 |
| Supernus | `SUPN.OQ`, `SUPN.OQ^K26` | 12. The accounts under `SUPN.OQ` are not the company's |

Effect of leaving one copy of each out of the 124 portfolios, with the stored predictions: at most 0.19 points a year of alpha,
0.16 of annualised return, 0.015 of Sharpe and 0.16 of t. None crosses |t| = 1.96.

*The copies in training, validation and test.* Blocks are drawn every month by row, so the copies of a company are separated by
chance. Over the five seeds, when one copy is in the test block the other is in training 60% of the months, in validation 20%
and in test 20%. In LiveRamp, MGP and CBIZ prices and accounts are identical, so in those 60% the model has already seen the
answer. Median |log error| of the copy in the test block (three multiples, stored predictions, nothing retrained):

| Model | Other copy in test | In validation | In training |
|---|---|---|---|
| Paper's GBM | 0.245 | 0.250 | 0.037 |
| Tuned GBM (M6a) | 0.235 | 0.234 | 0.039 |
| GBM L1 | 0.229 | 0.236 | 0.003 |
| GBM + LASSO | 0.234 | 0.238 | 0.073 |
| CatBoost | 0.228 | 0.230 | 0.076 |
| Random forest | 0.232 | 0.229 | 0.090 |

- *Published errors.* The six identifiers are 0.45% of the firm-months. Without them the median error rises by less than 0.001
  (paper's GBM, P/B: 0.2816 to 0.2824) and R² moves by less than 0.001. The order of the models does not change.
- *These firms' own valuations* look too accurate, so they enter the extreme quintiles less often than they should.
- *Other firms.* A repeated company weighs double in training and in the choice of the number of trees and of M6a's
  hyperparameters. It is 3 firms of about 1,170 a month, so we expect little, but only retraining would measure it.
- *Splits by firm do not protect.* `firm_blocks` (E2) and protocol C assign blocks by identifier, and the copies have different ones.

*Other identifiers with data of another company*, found in the same check (they are not copies):

| Company | What is wrong | Effect |
|---|---|---|
| Viatris `VTRS.OQ` | Carries the market value of Virtus (`VRTS.N`) in its 132 months, 2009–2019: its multiples are far too low | Without it, at most 0.03 points a year of alpha in the 124 portfolios; none crosses 1.96 |
| Herc `HRI.N`, Hertz `HTZ.OQ` | Both carry the value of the old Hertz from March 2012 to June 2016, with the accounts of each successor | No returns in those months, so in no portfolio. Only in training |
| Supernus `SUPN.OQ` | Carries the accounts of Indivior (`INDV.OQ`) | 13 months in the sample |

Without all of these the paper's GBM has R² 0.557 instead of 0.554 in P/B and the same median error to 0.001.

**Decision (2026-12-31):** the published results and models stay frozen. All of it is corrected when the panel is rebuilt with the
delisted firms (`docs/REPRODUCE.md`, section 6), before training.

#### Status by family

| Family | Implemented | Missing |
|---|---|---|
| A. ML Value original | 522 frozen specifications; the paper's GBM by multiple in v3 | — |
| B. Traditional Value | M/B, V/A, V/S and combined with the three core policies; the combined signal with every v3 policy but the filter; the paper's references (IND, BL, RRV) in the catalog | — |
| C. ML Multi-Multiple Value | Two models in the catalog; signal S in v3 | — |
| D. ML Ensemble Value | Consensus by rank and by votes (catalog); four and six models (v3) | A point-in-time version of the six-model ensemble |
| E. ML Value Low Turnover | Horizons and rebalancing (catalog); policies B, Q, C, D, D12 (v3) | — |
| F. ML Confidence Value | Disagreement filter and its description | A confidence measure that is not a proxy for the type of firm |
| G. Explainable ML Value | SHAP reading of the positions; not a portfolio | SHAP of the ensemble (only the paper's GBM, one seed, has it) |

Missing in all: delisted firms, accounts as first published, borrowing costs.

**A.** Q5 − Q1, 18 portfolios per row (six models × three multiples), frozen catalog:

| | Gross alpha | Turnover | Net alpha |
|---|---|---|---|
| EW | 0.29 to 0.39 (2.5 to 3.6) | 0.96–1.56 | −0.09 to 0.12 (−0.8 to 1.0) |
| VW | 0.10 to 0.30 (0.7 to 2.0) | 0.97–1.68 | −0.29 to −0.01 (−2.2 to −0.1) |

Exploratory variants: terciles, deciles, top 50 or 100, sector-neutral, by sector, by size, value + quality, single
legs. The highest net alphas are in the smallest size tercile (VW 0.50 to 0.74), where real costs and survivorship
matter most. In v3 (the paper's GBM, monthly) net alpha by M/B, V/A, V/S is 0.02, 0.04, −0.02 EW and 0.06, 0.00, −0.11 VW.

**B.** "Fair" multiple = the market's median of the month. Long-short, net:

| | M/B | V/A | V/S | Combined |
|---|---|---|---|---|
| Monthly, EW | −0.02 (−0.2) | −0.19 (−1.6) | −0.06 (−0.5) | −0.07 (−0.7) |
| Band 20/40, EW | −0.21 (−2.2) | −0.28 (−2.3) | −0.14 (−1.3) | −0.26 (−2.6) |
| Valuation, EW | −0.23 (−2.4) | −0.29 (−2.6) | −0.21 (−1.9) | −0.24 (−2.3) |
| Monthly, VW | 0.07 (0.6) | −0.12 (−1.1) | 0.05 (0.3) | −0.03 (−0.2) |
| Band 20/40, VW | −0.06 (−0.6) | −0.09 (−0.9) | −0.06 (−0.5) | −0.14 (−1.2) |
| Valuation, VW | −0.10 (−1.0) | −0.13 (−1.3) | −0.12 (−1.1) | −0.17 (−1.4) |

The paper's references (14 catalog portfolios) give −0.35 to 0.06 EW and −0.39 to −0.07 VW. Holding longer makes it
worse, above all in EW.

**C.** Combined minus the average of the three single-multiple portfolios, monthly, net: AI +0.03 EW (1.2), +0.02 VW
(0.7); Traditional Value +0.02 (0.3), −0.03 (−0.4). In the catalog (paper's GBM, M6a): gross EW 0.34 and 0.39, net 0.02
and 0.11; net VW −0.19 and −0.11. Combining avoids having to choose one multiple; it does not detectably pay.

**D.** Four models (main): paper's GBM, GBM L1, random forest, CatBoost, whose settings were not searched on our data.
Six models (parallel): adds M6a and GBM + LASSO, whose settings or weight used months of all 1990–2019, so it could not
have been traded. Monthly, long-short:

| | Gross EW | Net EW | Gross VW | Net VW |
|---|---|---|---|---|
| Consensus by rank, 3 multiples | 0.32 to 0.39 | 0.03 to 0.12 (0.3 to 1.1) | 0.16 to 0.22 | −0.14 to −0.06 (−1.0 to −0.4) |
| Consensus by votes, 3 multiples | 0.36 to 0.41 | 0.06 to 0.08 (0.5 to 0.7) | 0.15 to 0.23 | −0.20 to −0.09 (−1.3 to −0.6) |
| v3, four models | 0.32 | 0.11 (0.96) | 0.26 | 0.07 (0.62) |
| v3, six models | 0.33 | 0.12 (1.00) | 0.26 | 0.07 (0.62) |

What averaging does (monthly; each row averages one more source **before** sorting):

| Level | Rank autocorrelation, 1 month | Turnover EW | Net EW | Turnover VW | Net VW |
|---|---|---|---|---|---|
| One seed, model and multiple | 0.85 | 1.26 | −0.02 | 1.24 | −0.10 |
| + five seeds | 0.92 | 0.92 | 0.05 | 0.86 | 0.02 |
| + four models | 0.94 | 0.85 | 0.08 | 0.77 | 0.05 |
| + three multiples | 0.94 | 0.84 | 0.11 | 0.76 | 0.07 |
| Total | | −33% | +0.13 (4.6) | −39% | +0.17 (4.2) |

Gross, the total gain is not significant (+0.03 and +0.05; t 1.0 and 1.2): the net gain is mostly lower turnover, which
we read as fewer trades caused by model noise. Seeds give half of it in EW and 70% in VW (two seeds share 66% of the
cheap quintile, intersection over union). Models are alike (rank correlation 0.94); multiples differ most (0.83). Only
the seed step was a test. Even so, net alpha is not distinguishable from zero.

**E.** Four models, long-short:

| | Gross EW | Turnover | Net EW | Gross VW | Turnover | Net VW |
|---|---|---|---|---|---|---|
| Monthly (reference) | 0.32 | 0.84 | 0.11 (0.96) | 0.26 | 0.76 | 0.07 (0.62) |
| Overlapping, 3 months | 0.16 | 0.45 | 0.05 (0.45) | 0.18 | 0.42 | 0.07 (0.69) |
| Quarterly | 0.15 | 0.47 | 0.03 (0.28) | 0.19 | 0.43 | 0.08 (0.77) |
| Band 20/40 | 0.10 | 0.29 | 0.03 (0.25) | 0.20 | 0.24 | 0.14 (1.37) |
| Valuation-driven | 0.03 | 0.23 | −0.03 (−0.29) | 0.13 | 0.19 | 0.08 (0.86) |
| Valuation, yearly review | 0.11 | 0.30 | 0.03 (0.31) | 0.16 | 0.27 | 0.09 (0.89) |

- *Band 20/40.* Names replaced in the EW long leg fall from 18.9% to 5.3% a month; the mean holding at sale rises from 5 to 17 months. Against monthly: −0.09 EW (−1.33), +0.07 VW (1.04).
- *Valuation-driven.* 4.0% replaced, 22 months. Against monthly: −0.14 EW (−1.73), +0.01 VW (0.17). The EW difference splits into number of firms −0.01, sale rule **+0.13** (3.22, Holm 0.012), drifting weights **−0.26** (−3.73, Holm 0.002); in VW all three are about zero. The alpha is in the first three months of a position (gross 0.82 EW, 1.08 VW; t 3.2 and 3.5); later it is about zero.
- *Catalog.* Holding 12 months brings turnover to 0.2 and gross alpha to zero.
- *Long-only, valuation-driven.* +0.20 against the market in EW (BH 0.03), but +0.05 (1.0) against all eligible firms: the excess seems to come from the sample more than from the selection.

**F.** Doubt = percentile of the disagreement between the four models. The filter changes the net alpha of the
valuation-driven policy by +0.02 EW (0.53, BH 0.77) and −0.04 VW (−1.31, BH 0.37).

| Doubt | SD between models | Median \|log error\| | Median market value, USD m | Negative ROE | Error closed in 12 months |
|---|---|---|---|---|---|
| Low | 0.037 | 0.17 | 1,245 | 5% | 38% |
| Middle | 0.056 | 0.22 | 1,156 | 12% | 38% |
| High | 0.086 | 0.31 | 963 | 25% | 38% |

- *Evidence.* Doubtful firms are smaller, lose money more often and have larger errors, which close at the same pace. The filter delays more than it excludes: it removes 36–43% of the candidates but only 11–13% of the names held. Gross EW long-short alpha is 0.30, 0.30 and −0.12 from low to high doubt, with no pattern in VW; with high doubt both legs go up.
- *Interpretation.* Doubt marks firms that are hard to value, not useless predictions.
- *Hypothesis.* That this pattern is survivorship.

**G.** SHAP of the valuation-driven positions (EW). Mispricing against the month's average = low observed multiple +
high estimated multiple; SHAP splits the second part. Logs, mean of the three multiples:

| Positions | Mispricing | Low observed | High estimated | Of it, profitability |
|---|---|---|---|---|
| AI longs | 0.37 | 0.39 | −0.02 | 0.01 |
| New purchases | 0.39 | 0.21 | 0.18 | 0.08 |
| AI shorts | −0.42 | −0.62 | 0.20 | 0.09 |
| Traditional Value longs | 0.26 | 0.64 | −0.38 | −0.21 |
| Longs only in AI | 0.35 | 0.05 | 0.30 | 0.19 |
| Longs only in Traditional Value | 0.01 | 0.53 | −0.51 | −0.30 |

- *Evidence.* Firms bought only by AI trade near the average, and the model gives them a higher multiple, mostly for their profitability. For those bought only by Traditional Value it estimates a multiple almost as low as the observed one. Profitability and growth weigh most; size, industry, payout and beta hardly count. Between purchase and rule-based sale (median 13 months) the observed multiple closes 42% of the gap in longs and 61% in shorts; in longs, the rest is the model lowering its estimate (profitability −0.15, growth −0.07).
- *Interpretation.* AI resembles buying quality at a normal price. A gap that closes does not mean the market proved the model right.
- *Hypotheses.* That the firms AI avoids are value traps (their returns were not tested), and that profitability causes the higher multiple (SHAP splits a prediction among correlated ratios).
- *Limits.* Paper's GBM, one seed; its gap correlates 0.93–0.95 with the ensemble's and has the same sign in 92–93% of positions. Base + SHAP reproduces the prediction (maximum error 1e-6).

#### What AI adds to Traditional Value

Same firms (387,436 firm-months), multiple, weighting, management and costs; only the source of the "fair" multiple
changes. Net alpha of AI − Traditional Value:

| | M/B | V/A | V/S | Combined |
|---|---|---|---|---|
| Monthly, EW | 0.08 (0.7) | 0.31 (2.0) | 0.12 (0.9) | 0.19 (1.7) |
| Monthly, VW | 0.04 (0.3) | 0.15 (1.0) | −0.04 (−0.4) | 0.10 (0.9) |
| Band 20/40, EW | 0.18 (1.7) | 0.29 (2.2) | 0.12 (1.1) | 0.28 (2.8) |
| Band 20/40, VW | 0.21 (2.0) | 0.15 (1.1) | 0.07 (0.5) | 0.28 (2.5) |
| Valuation, EW | 0.19 (2.1) | 0.31 (2.6) | 0.14 (1.2) | 0.21 (2.3) |
| Valuation, VW | 0.21 (1.9) | 0.24 (1.9) | 0.10 (0.8) | 0.25 (2.4) |

Exact split of AI combined under each policy minus the average single-multiple Traditional Value, monthly: using AI
+0.17 EW (1.6), +0.05 VW (0.5); combining +0.03 (1.2), +0.02 (0.7); band instead of monthly −0.09 (−1.3), +0.07 (1.0);
valuation instead of monthly −0.14 (−1.7), +0.01 (0.2). Combining first, the AI part is +0.19 and +0.10.

- *Evidence.* None of the 8 monthly tests passes Holm; of the 14 with other policies the closest three reach BH 0.058; the two valuation-driven combined ones, tested in v3, have Holm 0.12 and 0.10 and hold at 10 and 50 bp. Costs matter: AI trades more (0.84 against 0.53, EW combined), and without costs the monthly combined difference is 0.26 (2.5) EW and 0.19 (1.7) VW. It needs a fresh signal: one month late it falls to 0.08 and 0.03. It is not stable: 0.40 and 0.52 in 2000–2009, negative in all eight monthly comparisons in 2010–2019 (none significant). It is a difference in alpha, not in mean return: in V/S Traditional Value earns more on average (0.26 against 0.14 EW), with betas of 0.77 on RMW and 0.45 on SMB. Controlling for the Traditional Value portfolio too, AI's alpha is 0.16 (1.6) and 0.09 (0.9).
- *Interpretation.* The signs suggest that AI may add information, above all in V/A with EW, but the data do not show it. With slow management part of the gap is Traditional Value falling. Failing to reject is not proof of no effect: the sample only detects reliably differences of about 0.35% a month.
- *Hypotheses.* That the advantage vanished in 2010–2019 because the market became more efficient (it may be chance); and that delisted firms change the comparison, in either direction.

#### Why resetting weights beats drifting in EW

Same firms of the valuation-driven policy, gross, only the weights change. Difference: 0.21% a month (2.7), alpha 0.28 (4.2).

| Weights reset | Alpha EW | Alpha VW |
|---|---|---|
| Every month | 0.31 (3.45) | 0.07 (0.52) |
| Every month, one month late | 0.31 (3.42) | 0.06 (0.53) |
| Every 3 months | 0.30 (3.40) | 0.07 (0.56) |
| Every 12 months | 0.21 (2.51) | 0.08 (0.63) |
| Never | 0.03 (0.35) | 0.10 (0.86) |

| Explanation | Evidence | Status |
|---|---|---|
| Implementation error | Three calculations agree. The difference stays at 0.20–0.28 (t ≥ 3.6) without imputed returns, moves above 100%, price bounces, mismatched market values, extremes or the smallest third of firms | None found, which is not proof that there is none |
| Price noise that corrects within a month | Same result one month late; the short-term reversal factor does not reduce it (0.29) | Not supported by the data |
| Longer-lived price errors | None | Not tested |
| Concentration in winners | Drifting moves weight to the firms that rose most (arithmetic). Months 2–12 momentum accounts for about 0.18 of the 0.21 points and size for 0.02 (descriptive, same data). Traditional Value shows it too (0.22 against 0.28); all eligible firms, 0.05 | Most coherent reading, not a demonstrated cause |
| Survivorship | In the long leg, firms down more than 50% are 5% of the names and give 0.09 of its 0.16 points; those that failed are not in the sample | Sign and size not measured |

By decade: 0.45 (3.0), 0.11 (0.7), 0.08 (1.4). Two calculations give an order of magnitude and are **assumptions, not
evidence about our data**: in a simulation without any skill and 3% of failures a year, seeing only survivors adds about
0.09 points per leg, partly offset in long-short; and cancelling the whole difference would need about 9% of the deep
losers to fail every month (3% to cancel only their part of the long leg).

The auxiliary portfolio (valuation-driven with monthly resets: net 0.23 EW, t 2.57; 0.07 VW, t 0.72) measures a
mechanism. Choosing it now would be selection after the fact.

#### Against the US market, and what the signal adds as a stock picker (2027-01-01)

*Scope.* Descriptive, on the portfolios as they are: nothing was fitted, no rule is new, 2020–2025 was not read. The t are nominal and
belong to no family of tests. Code: `scripts/market_comparison.py`; figures: `results/mercado_y_seleccion_20270101/`. All in % a year,
February 1990 to December 2019. ML = ensemble of four models, TV = Traditional Value, both on three multiples.

*Audit (2026-12-31).* Nine portfolios were recomputed as a dollar account (shares, cash, margin loan, short proceeds, T-bill interest,
fees): same equity as the engine, to 1e-15 (`backend/tests/test_portfolios.py`). The benchmark is Mkt-RF + RF of Kenneth French's library:
every US common stock of NYSE, AMEX and NASDAQ in CRSP, value weights, dividends reinvested. It is not the S&P 500.

**Answer in short**

1. *Long-short* ends below the market because it holds no net equity: it does not earn the equity premium (8.4). It is to be read against T-bills, the same rules without AI, and HML.
2. *Long-only* does beat the market (ML monthly EW 15.7 net against 10.4), but so does buying every eligible firm (14.0). Most of the gap is the sample, not the signal.
3. Against the eligible universe, the right benchmark for stock picking, ML adds 2.2 points EW (t 1.55) and 1.8 VW (t 0.97) after costs. The sign is always positive; the evidence is weak, and most of it comes from 2000–2009.
4. As a long-only picker ML is not better than Traditional Value (−0.2 EW, −1.2 VW). Where it differs is on the expensive side: it does not take good expensive firms for overvalued ones as often as a plain multiple does.

**Long-only, universe and market on the same terms**

Net of 25 bp on every traded dollar, the universe too; the market index pays nothing. TE and IR: against the universe of the same weights.

| Net | CAGR | Volatility | Sharpe | Max. drawdown | Beta | FF6 alpha (t) | Over the universe (t) | TE | IR | FF6 alpha of that difference (t) |
|---|---|---|---|---|---|---|---|---|---|---|
| US market, VW | 10.4 | 14.6 | 0.57 | −50 | 1 | – | – | – | – | – |
| Universe, EW | 14.0 | 16.0 | 0.74 | −51 | 1.04 | 1.4 (2.3) | – | – | – | – |
| ML monthly, EW | 15.7 | 20.2 | 0.70 | −64 | 1.20 | 3.5 (2.9) | 2.2 (1.55) | 7.0 | 0.32 | 2.1 (1.98) |
| ML band, EW | 15.6 | 17.5 | 0.77 | −55 | 1.06 | 2.7 (3.1) | 1.7 (1.77) | 4.4 | 0.37 | 1.3 (1.89) |
| ML valuation-driven, EW | 15.5 | 17.0 | 0.78 | −55 | 1.03 | 2.3 (2.8) | 1.4 (1.76) | 3.9 | 0.37 | 0.9 (1.53) |
| TV monthly, EW | 15.8 | 21.2 | 0.67 | −66 | 1.19 | 3.1 (2.9) | 2.5 (1.45) | 9.0 | 0.28 | 1.7 (1.91) |
| Universe, VW | 12.0 | 14.1 | 0.69 | −49 | 0.95 | 0.9 (2.5) | – | – | – | – |
| ML monthly, VW | 13.4 | 17.4 | 0.66 | −57 | 1.04 | 1.6 (1.5) | 1.8 (0.97) | 8.7 | 0.21 | 0.8 (0.68) |
| TV monthly, VW | 14.3 | 19.6 | 0.64 | −65 | 1.10 | 2.1 (1.9) | 3.0 (1.29) | 11.4 | 0.26 | 1.2 (1.03) |

- *Evidence.* Costs take 1.35 points a year from ML monthly EW and 0.3 from valuation-driven. Before costs the alpha over the universe is 3.1 (t 2.99) EW and 1.9 (t 1.75) VW. With ten net variants (five managements, EW and VW) the largest t is 1.98: nothing survives a correction.
- *Evidence.* Monthly long-only has more volatility, beta and drawdown than the universe, and a lower Sharpe. Only the two low-turnover versions improve it, slightly.
- The FF6 alpha against the market mixes the signal with the sample (the universe already has 1.4). It must not be quoted as the value of the models.
- Quarterly, overlapping and gross figures, and tracking error and IR against the market, are in `comparacion.csv`.

**Where the predictive power is: cheap or expensive firms**

Return of the shares of each side against the universe, monthly management, before costs. The two sides add up to long minus short.

| FF6 alpha (t) | ML, EW | TV, EW | ML − TV, EW | ML, VW | TV, VW | ML − TV, VW |
|---|---|---|---|---|---|---|
| Cheap firms − universe | 3.1 (3.0) | 2.3 (2.6) | 0.8 (0.8) | 1.9 (1.7) | 1.9 (1.6) | 0.0 (0.0) |
| Universe − expensive firms | 0.8 (1.4) | −1.6 (−2.8) | 2.4 (3.9) | 1.2 (1.7) | −1.0 (−2.1) | 2.2 (2.9) |
| Long − short | 3.9 (2.7) | 0.7 (0.6) | 3.2 (2.5) | 3.2 (2.3) | 0.9 (0.6) | 2.3 (1.7) |

- *Evidence.* ML ranks better at the cheap end: 80% of its EW spread and 61% of the VW one. The expensive firms of ML lag the universe little and not significantly.
- *Evidence.* By decade the cheap side of ML gives an alpha of 2.5 / 4.9 / 0.1 EW and −1.7 / 7.6 / −0.3 VW in the 1990s, 2000s and 2010s. The whole-period figure is mostly 2000–2009.
- *Interpretation.* The firms that a plain multiple calls expensive did well for their risk; ML keeps part of them out because it explains their multiple by growth and profitability. This is the clearest difference between the two signals, but it was found after seeing the data and it does not change the 26 tests fixed beforehand, none of them significant after correction.
- *Interpretation.* Shorting adds little to ML: about 0.8 points of alpha before its costs, and stock loans are not charged.

**The five quintiles** (NYSE breakpoints, before costs)

| Return over T-bills | Q1 expensive | Q2 | Q3 | Q4 | Q5 cheap | Q5 − Q1 | p (not increasing) |
|---|---|---|---|---|---|---|---|
| ML, EW | 11.0 | 10.3 | 12.3 | 13.2 | 15.5 | 4.5 | 0.27 |
| TV, EW | 12.7 | 10.3 | 11.5 | 12.6 | 15.3 | 2.6 | 0.76 |
| ML, VW | 9.7 | 9.1 | 8.8 | 11.3 | 12.1 | 2.4 | 0.19 |
| TV, VW | 10.6 | 9.2 | 8.8 | 10.0 | 12.7 | 2.1 | 0.40 |
| ML, EW, FF6 alpha | 0.9 | −0.2 | 2.0 | 2.8 | 5.0 | 4.1 | 0.75 |
| TV, EW, FF6 alpha | 3.3 | −0.5 | 1.0 | 1.3 | 4.1 | 0.8 | 1.00 |

The p is that of Patton and Timmermann (2010), stationary bootstrap, 5,000 draws; a small one would accept that return grows from Q1 to Q5.

- *Evidence.* No signal is monotonic: Q1 earns more than Q2 in all. From Q2 up ML EW does rise at every step. TV has a U: its two ends earn the most, which is why its long-short has no alpha.

**Why the universe compounds 14.4 and the market 10.4**

Return over T-bills, before costs. The CRSP portfolios by size, and by size and book to market (Kenneth French), do hold the firms that later
disappeared, so they separate the kind of firm from which firms are in our sample.

| Step | EW | VW |
|---|---|---|
| US market | 8.4 | 8.4 |
| Firm size: CRSP firms with our mix of sizes and our weights | +1.2 | −0.1 |
| Value tilt: the same with book to market | +0.4 | +0.1 |
| Our firms against CRSP firms of the same size and book to market (t) | **+2.2 (3.7)** | **+1.4 (4.9)** |
| Eligible universe | 12.1 | 9.8 |

- *Weighting.* Going from VW to EW adds 4.3 points and the size floor takes back 1.9: 2.4 in all. With CRSP firms of the same sizes the same change gives 1.3. So about half of what EW pays here is that our smaller firms are not like those of CRSP.
- *Filters.* Nothing: every US firm of the download, VW, earns 9.75; those that can be valued and traded, 9.77.
- *Composition.* What is left, 2.2 of the 3.8 points EW and all of the VW gap, is that our firms did better than similar ones.
- *Survivorship.* That remainder behaves as survivorship would: by NYSE size quintile it is 6.7 / 4.6 / 3.5 / 2.5 / 1.8 EW, from small to large, and by decade 2.3 / 3.2 / 1.1, lowest when our sample already holds most of the market (40% of the CRSP value in 1990, 52% in 1999, 78% in 2009, 92% in 2019).
- *Hypothesis.* That survivorship is most of it. It is not measured: the remainder also holds any difference between LSEG and CRSP (returns, missing months, listings). Only a panel with delisted firms can tell (`docs/REPRODUCE.md`, section 6).
- *What it means for the signal.* The comparison against the universe takes out the part that is common to all our firms, not the part that depends on being cheap: cheap firms that failed are missing, which may flatter Q5.

**Use for equity management**

- As a *ranking* tool: an aid to shorten a list, with a low-turnover rule. The cheapest quintile returns the most in EW and VW, and band or valuation-driven management keep most of the gain after costs.
- As a *replacement of the index*, or as a stand-alone long-short: not supported. The advantage over the universe is not significant, is absent in 2010–2019, and rests on a sample of survivors.
- Against *simple multiples*: no better for choosing cheap firms, apparently better at not rejecting expensive ones. The models do value firms more accurately (sections above); that accuracy has not turned into more return.
- What would change this reading: a panel with delisted firms, and 2020–2025, still unread. Both with the rules as they are.

Long-short, main portfolio (ML monthly EW), from T-bills to the result: 2.7 + longs over T-bills 15.4 − shorts 11.1 − costs 2.5 → 3.9 compound,
volatility 11.1, beta 0.11, FF6 alpha 1.4 (t 0.96). The firms it shorts also rose more than the market.

#### Count of tests

| Block | Tests | Correction |
|---|---|---|
| Frozen catalog | 702 specifications | By family (next section) |
| v3 | 34: main 6, mechanisms 10, secondary 18 | Holm, Holm, BH |
| AI against Traditional Value | 26: monthly 8, other management 14, combining 4 | Holm, BH, Holm |

- Four of the 34 were added to the approved protocol of 30, before computing: quarterly − monthly and confidence filter − valuation-driven, EW and VW. They only enlarge the secondary family from 14 to 18, and no conclusion changes at 5% (long-only against the market, EW: 0.023 → 0.030).
- The 26 were pushed in commit `03f4e3d` before computing. Six are not blind, because their value could be deduced from published tables; the specification lists them.
- With Holm over the 60 together only the seed averaging (EW and VW) and the drifting weights in EW (0.011) stay below 5%.
- No correction accounts for the 702 earlier specifications.

**Data treatment.** The LSEG files have total return and market value, but no price, shares or corporate actions, so a
missing return cannot be rebuilt (at most 0.2% of a leg on average). 26 returns exceed +300%, 6 of them not confirmed
by the market value and treated as missing. **Checks.** With the old rules the engine reproduces 12 series of
`portfolios_20261212` to 5e-7; erasing everything after January 2005 changes no earlier decision; the loader refuses
`oos` files and dates after 2019-12.

**Reproduce:** `docs/REPRODUCE.md`, section 4. Monthly portfolio series are not published until the LSEG licence terms
are confirmed (`docs/replication/BLOCKERS.md`, section 8).

### Financial analysis with cross-evaluated models: A, B, C and D (2026-12-29/30, stored models, no AWS)

Model: tuned GBM (M6a), headline seed; 41 hypotheses written before computing (`pilotos_A_B_hipotesis.md`, with dated additions): **33 held**
(3 with a nuance), **8 did not**. `relval.explain.crosseval` rebuilds the five models of every month (difference with the stored
predictions: 0.0) and values the firms of any month with the model of another, f_t(x_s). Shown in the tool, section "Estudio".

| Study | Question | Result | Rejected |
|---|---|---|---|
| A. Composition or repricing | Do multiples rise because firms change or because the market pays more for the same? | Mostly repricing: 86–92% of the months of 1998–2000 against 1990; more than half of the rise of 2015–2019 against 2010 in 95–100% of the months. By category it is the base level, not one group of inputs | – |
| B. Convergence | Do mispricings close? | Cheap firms close 0.23–0.28 of the log residual in 12 months, expensive ones the opposite, monotonic, in 99.7–100% of the months. Less in 2007–2019. Not only reversion to the mean: fundamentals move too (t ≈ −11 and +14 to +17) | HB2: only 38–51% of it is the price rising, the rest is worse fundamentals. HB7: return Q1 − Q5 at 12 months +5.5 to +6.0 points, t 1.5–2.0 |
| C. Audit: repay debt with cash | Does the model respect Modigliani–Miller? | At the median yes (0.0 to +0.2%); 15–25% of firms move more than 10%. Moving one debt ratio alone changes nothing. Not a causal test | HC2, HC4 (no pattern by distress) |
| D. Error by group | Where does it fail, against a 10-variable OLS? | The GBM wins in 99–100% of the cells (31–44% less median error). More error with losses (0.46 against 0.28 in M/B) and in small firms (37–39% with error above 50%, against about 20%) | HD4: its advantage is smaller with high R&D |

Extensions: five seeds change almost nothing (HR3 partial: the price share of M/B stays at 0.506). Growth-driven mispricings close more (0.25–0.27
against 0.16–0.20), with no distinguishable return. With the 12-month window (E2), A and B hold; HE3 rejected (correlation of the mean prediction 0.84–0.96).
Gaps that no plausible change of accounts can close do not converge more (HG2 rejected), so they are no filter.

**Can be said:** the model finds gaps that close monotonically, largely through fundamentals; the rise of multiples is mostly a change of level of
the market; the GBM improves on OLS almost everywhere. **Cannot be said:** that the gap is exploitable, or anything causal from C or from the categories.
Cautions: survivors, restated accounts, one seed in most analyses, "fundamentals" are the 97 inputs (some are market data), and C and the closable gap use 330–3,000 firm-months.

Results: `results/{ab_completo,ab_semillas,a_categorias,d_subgrupos,c_auditoria,desajuste_explicacion}_20261229`, `results/{e2_sin_entrenar,e2_cruzado,brecha_cerrable}_20261230`.
Code: `ml/src/relval/explain/{crosseval,pilots,fullrun,fullcat}.py` (`python -m relval.explain.fullrun --workers 13`, 25 minutes) and
`scripts/{analyze_ab,analyze_d,analyze_c,analyze_quality,audit_c,ols_bench,gap_closable}.py`. This is a summary. The documents
of the study, in Spanish, are the reference: `plan_analisis_financiero.md` (design, rules of method, decisions, literature), `informe_fases_0_5_20261229.md`
(interim report) and `resumen_final_20261230.md` (all the results and the 41 hypotheses one by one). Open from that plan: references by Jiang et al. (2026), Majdabadi and Mostofi (2026),
Lashkevich and Zelenkov (2026) and Cheng et al. (2025) were **never verified**: check that they exist before citing them.

### Why the multiples change, any two months (2026-12-31, stored models only)

Analysis A (`pilotos_A_B_hipotesis.md`) split the change of the typical multiple into firms (composition, "efecto fundamentales" in the
web) and valuation function (repricing, "efecto valoración") from four starting months. `relval.explain.crossmonths` values the firms of
every month with the model of every month, so the same formula covers any pair. The paper does not do this split; it trains one model a
month, which makes it possible. Results in `results/matriz_meses_20261231`.

- **Model.** The matrix uses the paper's GBM (headline seed), whose models are stored; those of M6a are not on disk. Its diagonal equals the
  stored out-of-sample predictions (largest difference 2e-16). Against the published M6a figures the larger effect is the same in 97% of the
  changes of 5% or more; the valuation effect differs by 0.010 in logs on average and 0.080 at most.
- **Tests.** With this model HA4 holds in 83–92% of the months, HA5 in 95–100% and HA6 in 96–100%: same verdicts as with M6a.
- **HA5 depends on its first month.** June 2010, fixed in advance, was a low of the market. From June to September the valuation effect is
  more than half of the rise in at least 90% of the months of 2015–2019; from January to April, only in 23–55% for M/B and 42–52% for V/S
  (67–90% for V/A). HA5 stands as registered, but "since 2010 it is mostly repricing" is not robust for M/B and V/S.
- **Units.** The first version of the page labelled log changes as percent (0.45 is +57%, not +45%). The page now converts them.

### Portfolio specification frozen (2026-12-12)

`results/portfolios_design_20261212/` (README there) is the design run the specification was
frozen on (`ml/configs/portfolios/FROZEN.yaml`: catalogs, code hashes, rules, treatments). Main
treatment of missing returns `gapfill` (gaps inside a firm's return history filled with the change
in equity value, months before its first return excluded), robustness `exclude` and `mvfill`.
Q5 − Q1 FF6 alpha: VW 0.10-0.30, none after Holm; EW 0.29-0.39, 18 of 18 with p < 0.05 and 7 of 18
after Holm; by decade only VW 2000-2009 survives; M6a − GBM not significant. 2020-2025 runs only
with the frozen specification (`relval portfolios --period test_a|test_c`). How to rerun
everything on another panel: `docs/REPRODUCE.md`.

### Portfolio catalogs, design period (2026-12-12, stored predictions only)

`relval portfolios --catalog main,exploratory --period design` → `results/portfolios_catalog_20261212/`
(README there). Declarative catalogs (`ml/configs/portfolios/`), one `spec_id` per portfolio, 652
portfolios on 359 months, tests on the seed-mean series. The "exclude" treatment reproduces
`portfolios_20261212` exactly. Main treatment of the missing returns, provisionally, the
market-value fill (`missing_returns_20261212`: the decision rule fails for Random forest v2a and v2s).
Q5 − Q1 FF6 alpha: VW 0.13-0.32, none after Holm; EW 0.35-0.45, 18 of 18 after Holm (6 of 18
with "exclude"); only VW 2000-2009 survives by decade; M6a − GBM not significant. Exploratory: the
spread is in small firms and the long leg, decays within 3-6 months and does not survive 25 bp of
costs. Superseded by the design run of the frozen specification (above); kept as it was.

### Audit of E1-E6 (2026-12-07, stored predictions only, nothing retrained)

`scripts/audit_e1_e6.py` → `results/audit_20261207/`: `block_ci.csv` (every comparison),
`block_ci_label_changes.csv|md`, `e5_crossfit.csv|md`, `tail_metrics.csv|md`,
`negative_equity_by_decade.csv`. Earlier snapshots are untouched.

**Metric.** Confirmed in the code: eps = Mhat / M - 1 on the equity value (section "What is
measured"). Earlier text in this file that called it a log error was wrong; `rmse_y` is in logs.

**Block bootstrap.** 224 comparisons (the 182 rows of `comparison_20261207` plus the 42 rows of
`final_e1_e6` against GBM L1 that the leaderboard does not have). The published difference and
IID CI are reproduced exactly. The block CIs are wider (median width ×1.5 with 12-month blocks,
×1.7 with 24), as expected with autocorrelated monthly errors. Labels that would differ under some
block CI (the published `improves` is unchanged):

| Experiment, model | vs | Δ | IID CI high | Mean, 12 / 24 m | Pooled, 12 / 24 m | Published → block |
|---|---|---|---|---|---|---|
| `e2_w12` lnv2a | L2 | −0.0029 | −0.0003 | +0.0027 / +0.0037 | +0.0012 / +0.0024 | robust → none (all block CIs) |
| `e2_w12` lnv2s | L2 | −0.0050 | −0.0008 | +0.0008 / +0.0016 | −0.0020 / −0.0012 | robust → none with the mean estimator; robust with the pooled one |
| `e2_w12_firmblocks` lnv2s | `e2_firmblocks_w1` | −0.0052 | −0.0001 | +0.0020 / +0.0023 | −0.0018 / −0.0015 | same pattern (noise not measured) |
| `e2_w12_firmblocks` lnv2s | L2 | −0.0045 | +0.0005 | +0.0027 / +0.0032 | −0.0010 / −0.0003 | none → robust with the pooled estimator only |
| `e6_catboost` lnm2b | L1 | −0.0017 | +0.0001 | +0.0002 / +0.0002 | −0.0008 / −0.0008 | none → robust with the pooled estimator only |

Every other label holds under all four block CIs, in particular E1 (L1 and Huber), E4, `GBMLASSO`
against L2 and every tuned-GBM row (one and five seeds, all months and the 324 months outside the
search; the least favourable, m2b against L1, has a pooled 24-month CI high of −0.0021). E2's
gains in V/A and V/S are the fragile ones. The pooled block CI needs the predictions: it is
missing for `e6_gbm_tuned_5s` (stored in S3 only; its seed 1 is `e6_gbm_tuned`, which has it) and
the diagnostic `e2_w12_leaky`; those rows get the mean-estimator block CIs from `monthly.csv`.

**E5 cross-fitted by year parity.** The GBM weight chosen on the validation predictions of even
years is applied to the test predictions of odd years and the other way round, so no test
firm-month helps choose its own weight. Weights: m2b 0.80 / 0.75, v2a 0.75 / 0.80, v2s 0.80 / 0.80
(published: 0.80). Cross-fitted against L2: −0.0025 / −0.0035 / −0.0042 (robust); against L1:
+0.0041 / +0.0003 / +0.0023 (no improvement): the same conclusion as the published blend. The
blend is a weighted average of log multiples, i.e. a weighted geometric mean of the two multiples.
The LASSO penalty is chosen by validation MSE of y, the weight by the mean monthly validation
med(|ε|). E5 stays a secondary result.

**E6 reading.** The main result is the 324 months not used by the search. Even there the
selection is retrospective: one configuration per target was chosen on validation predictions
spread over 1990-2019, so this is an out-of-sample comparison across firms within a historical
sample, not a model that could have been chosen in real time at each date (that would need a
walk-forward search). The search scored the mean of monthly validation medians of |ε| (the same
ε, each month weighted equally); the tables report the pooled median.

**Tails** (headline seed, the 421,392 firm-months every model values; `tail_metrics.md`). The
tuned GBM lowers p90 and p95 of |ε| against L2 in the three targets, and against L1 in v2a and
v2s; in m2b it ties L1 (p90 0.857 both, p95 1.347 against 1.343). Mean |ε| is dominated by a few
firms with very small equity (1.0 / 2.0 / 3.1): the tuned GBM is below L2 in all three, but above
L1 in m2b and v2a. CatBoost has the lightest tail in m2b. Negative predicted equity (V/A, V/S):
L2 2,613 / 5,383, L1 2,296 / 6,404, tuned GBM 2,371 / 4,989 firm-months (0.6% / 1.2%).

**Checked, no change needed.** `e6_tune.yaml` (space, 32 configurations, 36 months) was committed
in 953b876 before the search ran with image `git-953b876`; its months equal `search_months.txt` and
`e6_gbm_tuned`'s `search_months`; the frozen parameters equal `chosen.yaml`; `e6_gbm_tuned_5s` uses
the same `gbm` block. E3's clustering uses no target and no test row (fitted on the training and
validation rows of each block). Sector (current SIC) and restatements: `docs/replication/DEVIATIONS.md`.

**Not done.** SHAP of the tuned and L1 GBMs (stored in S3 only), a walk-forward search and a
second search seed: possible extensions, not run.
