# TFM-MIAX: relative valuation with machine learning

Master's thesis. It starts from the replication of **Geertsema & Lu (2023), "Relative Valuation with Machine Learning"**, *Journal of
Accounting Research* 61(1), on LSEG data for 1990–2019, and adds better models, explanations of each valuation, portfolios and a web
tool. The contribution still to come is a set of qualitative scores from an LLM.

**Web tool:** https://d13igx7xdgs5.cloudfront.net (register with an e-mail address; the portfolio simulator is open to the project team only).

## Where to start

| You want | Read |
|---|---|
| The state of the project, conclusions so far and what is next | [`docs/replication/PROGRESS.md`](docs/replication/PROGRESS.md) |
| Results and decisions of every extension: models E1–E9, financial analysis, portfolios | [`docs/experiments/README.md`](docs/experiments/README.md) |
| What the web tool does, how it is built, run and deployed | [`docs/tool.md`](docs/tool.md) |
| To repeat everything, or to run it on another panel (delisted firms) | [`docs/REPRODUCE.md`](docs/REPRODUCE.md) |
| How we differ from the paper, each decision, and what is blocked | [`DEVIATIONS`](docs/replication/DEVIATIONS.md), [`DECISIONS`](docs/replication/DECISIONS.md), [`BLOCKERS`](docs/replication/BLOCKERS.md) |
| How a single valuation is explained, and its validation | [`docs/experiments/explainability.md`](docs/experiments/explainability.md) |
| A walk through the code, in Spanish, to defend the thesis | [`docs/guia_defensa_tutor.md`](docs/guia_defensa_tutor.md) |
| Rules for working here with Claude Code | [`CLAUDE.md`](CLAUDE.md) |

New results go into those files, not into new ones. `docs/experiments/results/` holds the published aggregates, one dated folder per run,
never overwritten. Files written before computing (`docs/experiments/*_especificacion_*.md`, `pilotos_A_B_hipotesis.md`) are not edited.

## The code

| Path | What |
|---|---|
| `ml/` | Package `relval`: data adapters, panel, the 97 inputs, models, evaluation, explanations, portfolios, exports for the tool |
| `frontend/` | The web tool (React). The models run in the browser |
| `backend/tool/` | API of the web tool (one Lambda) |
| `backend/app/` | Read-only API over the outputs of the replication (local) |
| `infra/tool.yaml` | AWS resources of the web tool (CloudFormation) |
| `terraform/` | AWS Batch and storage for training |
| `scripts/` | Analyses, generated files of the web, deployment |
| `data/`, `reports/` | Licensed data and every output. Git-ignored; never commit or upload them |

## Install

Requires [uv](https://docs.astral.sh/uv/), Python 3.10 and Node 22. The environment pins LightGBM 3.2.1, the version of the paper.

```bash
uv venv .venv --python 3.10
uv pip install --python .venv -e "ml[dev]" -e "backend[dev]"
cd frontend && pnpm install
```

On Windows the binaries are in `.venv/Scripts/`; on Linux and macOS, in `.venv/bin/`. Put the LSEG zips in `data/raw/lseg/`: they are read in
place, never modified.

## Run

The replication, resumable stage by stage (`relval status` says what is complete):

```bash
relval replicate            # everything: panel, models, tables, figures, report
relval external             # public files of Ken French
relval ingest               # vendor files -> standardised tables
relval panel                # firm-month panel, 97 inputs, targets, filters of Table 1
relval train --group base   # the GBMs; other groups: benchmarks, recon, robust, sensitivity
relval peers                # peer weights
relval report               # tables, figures and docs/replication/REPLICATION_REPORT.md (git-ignored: it names firms)
```

`relval replicate --config smoke.yaml` checks the plumbing on six months in a few minutes. The full run is an AWS Batch array job, one
child per year (`terraform/modules/training_batch`). Extensions and portfolios: `docs/REPRODUCE.md`.

The web tool on this machine, without AWS or sign-in (the data folder is made once: `docs/tool.md`, "Commands"):

```bash
cd backend && TOOL_DATA=../reports/app_local PYTHONPATH=../ml/src python -m tool.app    # API, port 8787
cd frontend && pnpm dev                                                                 # http://localhost:5173/app/carteras
```

## Tests and checks

```bash
python -m pytest ml/tests                                         # synthetic data only, ~6 min
cd backend && python -m pytest tests                              # those with real data run only if reports/app_local exists
ruff check ml backend scripts && ruff format --check ml backend scripts
cd frontend && pnpm build && node --test "test/*.test.ts"
make tf-validate                                                  # nothing is applied
```

CI (`.github/workflows/ci.yml`) runs them without the data.

## Rules of the project

- The licensed data never leave the machine or the private buckets. The repository is public: only aggregates, no rows by firm, no monthly series.
- No result is typed by hand: every number in a report comes from code that can be rerun.
- The method is fixed by the paper, and hypotheses and tests are written before computing. Nothing is tuned to move a number.
- The test block never influences anything. **2020–2025 is not read** until the team decides to run it, once.
- Training jobs and `terraform apply` need the team's agreement: they cost money.
