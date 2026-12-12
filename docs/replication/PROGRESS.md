# Progress

Read this first when starting or resuming. Then `relval status` for the exact state of the runs.

## Where the project stands (2026-12-09)

- The replication is finished (table below, results from 2026-11-16).
- Six families of model changes were run on top of it (repository names E1–E6; see
  "Extensions" below and `docs/experiments/README.md`). The best model is the tuned GBM (E6a).
- **Not started:** the thesis's main contribution (LLM qualitative scores, E2 of the team's
  plan), the 2020–2025 period (E0 of the plan), the combination of the three
  multiples (E4 of the plan), a model without `CAPMbeta` for unlisted firms, and the use cases.
  There is no code for any of them yet.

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

## Extensions (2026-11-27 to 2026-12-07)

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

Every model compared against the references now has five seeds (GBM L2, GBM L1, random forest,
tuned GBM, CatBoost, GBM + LASSO). Huber, E2 and E3 stay on one seed (none of them improves).
Not run: `e12_l1_w12` (configured), the L1 GBM + LASSO blend (needs the L1 GBM retrained with its
validation predictions stored).

AWS time and cost: E1/E2 ≈ 30 h and ≈ 3.0 USD; E5/E6 15.4 h and ≈ 1.7 USD; tuned GBM seeds 2–5
5.95 h and ≈ 0.64 USD; CatBoost and GBM + LASSO seeds 2–5 39.0 h and ≈ 4 USD
(`docs/experiments/results/e5_e6_runs.md`). Idle check clean after each
round. The time and cost of E3, E4 and the five-seed L1 and RF runs were not recorded.

## Next

1. Push and merge `experiments/blend-tuning-catboost` and `feature/visual-report` into `main`;
   delete the branches already merged.
2. Decide and write down the reference model for the LLM contribution before starting it. The
   plan's section 13 uses the 97 variables with the paper's hyperparameters (A0) and, as a second
   version, hyperparameters re-tuned for each arm; the tuned GBM (E6a) is the strongest model
   without LLM scores. Reporting both is consistent with the plan.
3. Start the LLM contribution: decide what information the LLM scores and how each score is dated
   (so no firm-month uses later information), then a pilot to fix the scoring format and the cost.
4. Train a model without `CAPMbeta` (needed to value unlisted firms).
5. SHAP of the tuned GBM against the L2 and L1 GBMs (the values are in S3).
6. Diagnose the BL extreme predictions (above).
7. When the team wants to show results: apply the load balancer, API and frontend hosting.

## Running on AWS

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
