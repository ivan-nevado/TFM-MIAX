# Working on TFM-MIAX

Master's thesis: valuation multiples with machine learning on LSEG data, 1990–2019. Read `docs/replication/PROGRESS.md` first: state, conclusions
and next steps. `README.md` says which document holds what.

## Do not

- **Read or compute anything after 2019-12** (the 2020–2025 sample, files with `oos` in the name). It is run once, when the team decides.
- Change `ml/configs/portfolios/` or `ml/src/relval/portfolios/` (frozen, hashes checked), the engine and specification of `portfolios_v3`, or the published
  folders of `docs/experiments/results/`. If a real error appears, report it and wait.
- Edit `docs/experiments/*_especificacion_*.md` (the manifests store their hash) or the hypotheses of `pilotos_A_B_hipotesis.md`.
- Delete, summarise or restructure a document written by another member of the team without asking first. `git log --format="%an" -- <file>` says whose it is.
- Commit licensed data. The repository is public: no rows by firm, no monthly return series, no credentials. `data/` and `reports/` are ignored.
- Start a training job, run `terraform apply` or delete AWS resources without an explicit OK.
- Rewrite shared history or force-push. Leave `feature/visual-report` alone until the team decides.

## Do

- Write hypotheses and tests before computing. What is computed afterwards is descriptive, and the text says so.
- Say what the numbers support. Today there is no significant evidence that AI beats Traditional Value or the eligible universe; long-only
  beats the market mostly because of the sample (survivors).
- Compare like with like: long-short against T-bills, the same rules without AI and HML; long-only against the eligible universe, then the market.
- Record progress, decisions, results and pending tasks in the documents that already exist (`PROGRESS.md`, `docs/experiments/README.md`, `docs/tool.md`, and
  `README.md` when needed): add to them, do not reorganise them, and do not create new Markdown files.
- Every figure of the web comes from a script or the API: `scripts/gen_catalog_metrics.py`, `scripts/gen_study_data.py`. Never type one.

## Web tool

- Interface in Spanish, professional financial terms. Names of portfolios, models and multiples come from `frontend/src/lib/naming.ts`, time axes from `lib/axis.ts`.
- The v3 engine is the only source of portfolio figures: the API runs it, the browser only draws.
- After a change in `frontend/`: `npx tsc --noEmit`, `node --test "test/*.test.ts"`, `npx vite build`, and look at it at 1440 and 390 px.
- Deployment and access: `docs/tool.md`, "Commands".

## Checks before a commit

`ruff check` and `ruff format --check` on `ml backend scripts`, `pytest ml/tests` (~6 min; split the files to run them in parallel), `pytest tests` from `backend/`, and the frontend checks.
On Windows, Python is `.venv/Scripts/python.exe`.
