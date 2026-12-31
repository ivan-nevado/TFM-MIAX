# The analyst tool (Relval)

https://d13igx7xdgs5.cloudfront.net (anyone can register with an e-mail address). What it does, how it is built and how to run it.

| Section | What the analyst does |
|---|---|
| Valorar | Values a firm of the base in any month, a company listed today with its last 10-K (SEC), or typed / pasted accounts. Shows the multiple, its usual error, the exact split over the 97 inputs, lets the user move any input, account or business decision and see the answer at once, and finds the smallest set of decisions that would take the model to a given value |
| Explorar | Ranks every firm of a month by how cheap the model sees it, with filters |
| Mercado | How often, how much and why multiples change: for the whole market and by sector, industry, size, profitability, growth and debt |
| Backtesting → Simulador | Runs any portfolio of the study (families A–G) or a variant of it on 1990–2019: models, multiples, management, weights, long-short or long-only, costs, capital, period, sectors. Growth against the market and the same rules without AI, risk, factors, costs, composition, every position and trade of every month with its reason, and the SHAP of the paper's GBM |
| Backtesting → Comparar | Up to six portfolios over the same months: measures, differences with an interval, decades, correlation |
| Backtesting → Evidencia | What the study tested and what survived the corrections. Published aggregates only, so it is open to everyone |
| Backtesting → Una estrategia, Combinar varias | Free strategies on the tuned GBM with filters on the accounts. Exploratory, outside the portfolio study |
| El modelo | Error by year, size and sector, against other methods, and limits |

## How it is built

- **The model runs in the browser** (`frontend/src/engine`). The trees of the tuned GBM (M6a, headline seed) are exported as
  flat arrays; predictions, TreeSHAP, the split in units of the multiple and the 95 accounting ratios are TypeScript ports,
  checked against Python by `frontend/test/engine.test.ts`. A slider needs no server.
- **Which model values a firm.** A firm of the base: the model of its month that never saw it (its test block), so the number
  equals the stored out-of-sample prediction. Any other company: the mean of the five models of December 2019.
- **API** (`backend/tool`): one Lambda. "Una estrategia" is matrix operations on the stored predictions, with numpy only.
- **Portfolio simulator** (`backend/tool/portfolios.py`). It runs the engine of the study itself (`relval.portfolios_v3.engine`,
  unchanged) on request; `portfolios_v3/interactive.py` reads its positions to tell trades, reasons, contributions and
  investments. No result is stored: the private export holds only the engine's inputs, and exporting reruns the 82 published
  policies and stops if one differs. The browser draws; it computes no measure.
- **Infrastructure** (`infra/tool.yaml`, CloudFormation stack `relval-tool`): CloudFront, a private bucket, API Gateway with a
  Cognito JWT authorizer, Lambda, DynamoDB for what users save. It is separate from the Terraform environments, whose
  always-on design (load balancer, Fargate) would cost about 20 USD a month idle; this costs cents.
- **Licensed data.** Registration is open to any confirmed e-mail address (`AllowAdminCreateUserOnly` in `infra/tool.yaml`
  closes it again); every API call needs a valid token; responses are aggregates, one page of 25 firms
  or one firm. The static files hold no data.
- **The simulator is closed on AWS.** It shows positions and returns by firm, so `Portfolios` in `infra/tool.yaml` is `off` until
  the licence is confirmed (`docs/replication/BLOCKERS.md`, section 8). `group` opens it to the Cognito group `portfolios`, `on`
  to every signed-in user. While closed the API answers 403 and the page opens on "Una estrategia", as before.

## Things to know

- Changing an input under "Variables" moves only that input. Under "Cuentas" the ratios that use the account are recomputed,
  but the other accounts do not adjust. Under "Decisiones" (sales growth, margin, debt, working capital) the accounts move
  together: a port of `relval/explain/levers.py`, with the ranges of the firm's industry, checked against Python. "¿Qué
  tendría que cambiar?" is the search of `relval/explain/counterfactual.py`, on the browser's models.
- "Mercado" compares groups with the split of `relval/explain/groups.py` (means in logs, exact). Every month has its own
  model, so what changes for all firms at once is always in "Nivel del mercado", never in the variables.
- "La del artículo" in Backtesting (NYSE breakpoints, value weights) reproduces the monthly series of
  `docs/experiments/results/portfolios_20261212` for M6a: 359 months, largest difference 5e-7 with the paper's rule on the raw
  error; the tool ranks by percentile, which can move a firm at the edge of a group.
- The band around a value is the 10th-90th percentile of the model's past error (2010-2019) for firms of that sector and size.
- Prices end in December 2019: today's accounts are valued with that month's multiples.
- Some market values in the source are wrong (e.g. renamed firms). Differences above +300% are marked as doubtful.
- Survivorship: few firms in the base failed before 2020, so backtests look better than reality.
- The SEC serves accounts to a generic client but its ticker index only to one that gives a contact address: set `SEC_CONTACT`
  when deploying to turn on the ticker search. Without it the user types the CIK.

- Simulator: a portfolio is formed at the close of a month and earns the return of the next one. A shorter period starts from
  scratch, with its first purchases. "Cartera del estudio" appears only with exactly the rules, costs and months of the study;
  anything else is "Simulación tuya", with the list of what changes and its significance marked as exploratory.
- Simulator, measures: growth, volatility and falls are those of the whole account, with the interest of the cash; Sharpe, Sortino
  and alpha use the return over the risk-free rate, Newey-West with 3 lags, as in the study. The study's drawdown is on the
  excess return, so it is another number (`excessDrawdown` in the API). Rotation of 100% is renewing the portfolio once a year.
- Simulator, SHAP: only the paper's GBM (one seed) has stored values. They describe the company, and only approximately the signal of
  an ensemble; the page says so.
- The tuned GBM and GBM + LASSO were configured with months of the whole period. The simulator marks them.

## Commands

```bash
export AWS_PROFILE=... AWS_DEFAULT_REGION=eu-west-1
python -m relval.serving.export   s3://<artifacts bucket>/app/v1   # refits the 5,400 models; resumes; ~2 h on 6 cores
python -m relval.serving.assemble s3://<artifacts bucket>/app/v1
(cd frontend && pnpm build) && python scripts/deploy_tool.py       # needs boto3
python scripts/deploy_tool.py invite someone@example.com
aws cloudformation delete-stack --stack-name relval-tool            # removes it (users and saved items are kept)
```

For the simulator, also `python -m relval.serving.portfolios <folder>` (about two minutes, reads the stored predictions), upload the
folder to `<bucket>/app/v1/portfolios/` and deploy with `PORTFOLIOS=group` or `on`. Only after the licence is confirmed.

Local, without sign-in and without AWS, from the predictions and boosters on this machine (nothing is trained):

```bash
python -m relval.serving.local      reports/app_local              # once, ~20 min; resumes. The paper's GBM instead of the tuned one
python -m relval.serving.portfolios reports/app_local/portfolios   # once, ~2 min
cd backend && TOOL_DATA=../reports/app_local python -m tool.app    # API, port 8787
cd frontend && pnpm dev                                            # http://localhost:5173/app/backtesting
```

`reports/` is git-ignored: these folders hold licensed data and must not be committed. With the export of the tuned GBM, use
`TOOL_DATA=../reports/app_export` and put the `portfolios` folder inside it.
