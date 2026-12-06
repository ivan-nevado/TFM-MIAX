# E5 and E6: what was run (2026-12-05/06)

Account 364694604800, eu-west-1, queue `relval-dev-training`, one Spot compute environment
(4 vCPUs, so every job ran one after another; the Spot quota of 32 vCPUs is approved but the
compute environment was not changed). Seed 20230301 (headline seed of the replication).

## Images and job definitions

| Image tag | Digest | Commit | Job definition |
|---|---|---|---|
| `git-953b876` | `sha256:5f71b7d669221037e6783f10b1f5a1f083e0886bf29621594efcd468ee6463ee` | 953b876 | `relval-dev-pipeline:7` |
| `git-b118ff9` | `sha256:a6f12632b2d03e1a7534a85e9afc96b51012b88d021fd1d46e4e0770c954ff50` | b118ff9 | `relval-dev-pipeline:8` |

Terraform: `terraform apply -target=module.training_batch` twice; each plan was
`0 to add, 1 to change, 0 to destroy` on `aws_batch_job_definition.pipeline` (new image; the
environment variables are the same five, reordered). Nothing else changed.

## Batch jobs

| Job | ID | Image | Status | Container time |
|---|---|---|---|---|
| e6_tune search (array 6) | 44409544-b33c-4a14-8cc5-3d15c657dc8c | git-953b876 | SUCCEEDED | 4.58 h |
| e6_tune summarize | 68f5ae21-0f10-4a89-a2c3-a176439f51f3 | git-953b876 | SUCCEEDED | 0.00 h |
| e5_gbm_lasso_val train (array 30) | 6aa10499-9608-4fc8-a690-959c557865b9 | git-953b876 | SUCCEEDED | 1.63 h |
| e5_gbm_lasso_val blend | bda3367b-4813-48c1-b9a2-2c4d5eac2c27 | git-953b876 | FAILED (entry point did not download the parts; fixed in b118ff9) | 0.01 h |
| e6_catboost train (array 30) | 6b1268a7-e3a8-440a-996d-45ae1bfeba96 | git-953b876 | SUCCEEDED | 7.90 h |
| e5_blend_nm blend | 245fc870-e405-4362-bd97-d15899772fa8 | git-953b876 | SUCCEEDED | 0.01 h |
| e5_blend_ml_lasso blend | 829fe616-9f81-49cb-b5a9-1cacf468d4c1 | git-953b876 | SUCCEEDED | 0.01 h |
| compare | afb54a8a-f717-4cb0-a406-76dc00e1dd19 | git-953b876 | FAILED (dependency failed; never ran) | 0.00 h |
| e5_gbm_lasso_val blend (rerun) | c0c2456b-e201-4ec2-9de4-852b734c1a71 | git-b118ff9 | SUCCEEDED | 0.01 h |
| e6_gbm_tuned train (array 30) | 214120e5-0ff5-47c4-bab9-fa208d745648 | git-b118ff9 | SUCCEEDED | 1.22 h |
| e6_gbm_tuned report | 1e2815c8-dcf1-44ee-9fff-2dc8090a4ae0 | git-b118ff9 | SUCCEEDED | 0.01 h |
| compare (final; snapshot 20261206T151234Z) | 31a955f4-c1df-47f6-8d31-eda41268dc0b | git-b118ff9 | SUCCEEDED | 0.05 h |

Total container time 15.4 h, about 1.7 USD (Spot m5/m6 xlarge ~0.10 USD/h plus the public IPv4).
Idle check afterwards: no job, 0 desired vCPUs, no instance, volume, IP, NAT, endpoint, load balancer
or ECS task; only S3 and ECR storage.

## Local checks before submitting

Image `git-953b876` run locally on 2019 with the real panel: CB_lnm2b 152 s, LASSOALL_lnm2b 37 s,
blend weight 0.90 on 2019 with the GBM component equal to the replication's (max difference 0.0),
one search month (2019-08, 32 x 3 x 5 fits) 17.6 min. The full blend was also checked locally on the
Batch outputs before the rerun (same weights, 0.80).
