# The analyst tool (Relval)

https://d13igx7xdgs5.cloudfront.net (anyone can register with an e-mail address). What it does, how it is built and how to run it.

| Section | What the analyst does |
|---|---|
| Valorar | Values a firm of the base in any month, a company listed today with its last 10-K (SEC), or typed / pasted accounts. Shows the multiple, its usual error, the exact split over the 97 inputs, lets the user move any input, account or business decision and see the answer at once, and finds the smallest set of decisions that would take the model to a given value |
| Explorar | Ranks every firm of a month by how cheap the model sees it, with filters |
| Mercado | How often, how much and why multiples change: for the whole market and by sector, industry, size, profitability, growth and debt |
| Carteras → Catálogo | The seven families A–G and, for each, its reference portfolios, chosen by the role the study gave them and never by result. The 124 portfolios of the study are one click away, in a table with filters and optional columns; the 660 earlier specifications, in the archive at the end. Everywhere in Carteras a portfolio is called by its family, with its models, multiples, management, weighting and exposure under the name (`frontend/src/lib/naming.ts`). Published aggregates, so it is open to everyone |
| Carteras → Simulador | One portfolio of the study, or a variant of it. A summary (capital, six measures against the benchmark, drawdown) and a tab for each subject: return and its attribution, risk and factors, exposure and financing with the two sides apart, costs and turnover. The rules open on request |
| Carteras → Composición | The firms: positions of the period with a timeline, the exact portfolio of any month (weight, dollars, observed and estimated multiple, agreement between models, contribution, reason), sectors and their contribution, and the SHAP of the paper's GBM. Any firm opens in Valorar in that month |
| Carteras → Operaciones | Every order with its reason: purchase or sale on a Long position, short sale or buy-back on a Short one; opening, increase, reduction or close; and the weight before and after. And every position from opening to close |
| Carteras → Comparador | Up to six portfolios over the same months, from a ready-made comparison or chosen one by one: evolution and measures in one tab, differences with an interval, decades and correlation in the other |
| Carteras → Evidencia | The conclusions of the study first; the tests, robustness, costs, earlier specifications and limits folded below. Published aggregates only, so it is open to everyone |
| Carteras → Exploración: Estrategia propia, Combinar estrategias | Free strategies on the tuned GBM with filters on the accounts. Exploratory, outside the portfolio study |
| El modelo | Error by year, size and sector, against other methods, and limits |

## How it is built

- **The model runs in the browser** (`frontend/src/engine`). The trees of the tuned GBM (M6a, headline seed) are exported as
  flat arrays; predictions, TreeSHAP, the split in units of the multiple and the 95 accounting ratios are TypeScript ports,
  checked against Python by `frontend/test/engine.test.ts`. A slider needs no server.
- **Which model values a firm.** A firm of the base: the model of its month that never saw it (its test block), so the number
  equals the stored out-of-sample prediction. Any other company: the mean of the five models of December 2019.
- **API** (`backend/tool`): one Lambda. "Estrategia propia" is matrix operations on the stored predictions, with numpy only.
- **Portfolio simulator** (`backend/tool/portfolios.py`). It runs the engine of the study itself (`relval.portfolios_v3.engine`,
  unchanged) on request; `portfolios_v3/interactive.py` reads its positions to tell trades, reasons, contributions and
  investments. No result is stored: the private export holds only the engine's inputs, and exporting reruns the 82 published
  policies and stops if one differs. The browser draws; it computes no measure. The line behind the period
  selector is always the US market of Fama and French (dividends in, no costs, log scale), whatever the portfolio; every time
  axis takes its labels from `frontend/src/lib/axis.ts`.
- **Infrastructure** (`infra/tool.yaml`, CloudFormation stack `relval-tool`): CloudFront, a private bucket, API Gateway with a
  Cognito JWT authorizer, Lambda, DynamoDB for what users save. It is separate from the Terraform environments, whose
  always-on design (load balancer, Fargate) would cost about 20 USD a month idle; this costs cents.
- **Licensed data.** Registration is open to any confirmed e-mail address (`AllowAdminCreateUserOnly` in `infra/tool.yaml`
  closes it again); every API call needs a valid token; responses are aggregates, one page of 25 firms
  or one firm. The static files hold no data.
- **The simulator is only for the project team.** It shows positions and returns by firm, and the licence is not confirmed
  (`docs/replication/BLOCKERS.md`, section 8). `Portfolios` in `infra/tool.yaml` is `group` on AWS: only the Cognito group
  `portfolios` can open it. `off` closes it to everyone and `on` opens it to every signed-in user. Without permission the API
  answers 403; the catalogue, with the published figures, and the evidence stay open. Its data are in the private bucket, under
  `app/v1/portfolios/`. The Lambda has 3,008 MB for it and is paid per use.

## Things to know

- The section was called Backtesting: `/app/backtesting` and its old addresses lead to the matching tab of `/app/carteras`.
- Changing an input under "Variables" moves only that input. Under "Cuentas" the ratios that use the account are recomputed,
  but the other accounts do not adjust. Under "Decisiones" (sales growth, margin, debt, working capital) the accounts move
  together: a port of `relval/explain/levers.py`, with the ranges of the firm's industry, checked against Python. "¿Qué
  tendría que cambiar?" is the search of `relval/explain/counterfactual.py`, on the browser's models.
- "Estudio", part A, splits the change of a multiple between any two months of 1990–2019 in the browser, with the formula of analysis A
  (`explain/pilots.decompose`). It needs the mean multiple of the firms of every month under the model of every month: a table of
  3 × 360 × 360 aggregates (`crossMonths.bin`), from `relval.explain.crossmonths` and `scripts/gen_cross_months.py`. The effects are
  computed in logs and shown in turns and percent through the logarithmic mean of both ends, which keeps signs, shares and the sum. It
  uses the paper's GBM; the pre-registered tests on that page are M6a's.
- "Mercado" compares groups with the split of `relval/explain/groups.py` (means in logs, exact). Every month has its own
  model, so what changes for all firms at once is always in "Nivel del mercado", never in the variables.
- "Long-Short del artículo" in "Estrategia propia" (NYSE breakpoints, value weights) reproduces the monthly series of
  `docs/experiments/results/portfolios_20261212` for M6a: 359 months, largest difference 5e-7 with the paper's rule on the raw
  error; the tool ranks by percentile, which can move a firm at the edge of a group.
- The band around a value is the 10th-90th percentile of the model's past error (2010-2019) for firms of that sector and size.
- Prices end in December 2019: today's accounts are valued with that month's multiples.
- Some market values in the source are wrong (e.g. renamed firms). Differences above +300% are marked as doubtful.
- Survivorship: few firms in the base failed before 2020, so backtests look better than reality.
- The SEC serves accounts to a generic client but its ticker index only to one that gives a contact address: set `SEC_CONTACT`
  when deploying to turn on the ticker search. Without it the user types the CIK.
- Portfolios are formed at the close of a month and earn the return of the next one. The period on screen is in months of return.
- One period for every view of Carteras, from one month to 1990–2019, in two ways. "Analizar el tramo" reads those months of the
  portfolio that started in 1990, with the positions it carried (`a` and `b` in the API). "Simular desde el inicio del periodo" invests the
  capital from cash in the first month and pays for all the purchases (`from` and `to` in the rules).
- Short periods: nothing is annualised under 12 months (volatility under 6) and there is no alpha under 24. The page says so.
- Benchmarks. Long-short: the same rules without AI, HML and T-bills; market and universe only as context. Long-only: the eligible
  universe (equal or value weights, as the portfolio), the same rules without AI and the market. "Mercado EE. UU. (Fama-French)" is
  Mkt-RF + RF (CRSP, NYSE, AMEX and NASDAQ, value weights, dividends), not the S&P 500. Universe and factors pay no costs. Why
  long-short ends below the market: `docs/experiments/README.md`.
- Exposure, over the capital of each month: gross = long + short, net = long − short, cash = 1 − net. Long-short holds about 100% on
  each side and all the capital in T-bills. Assumed: cash earns and debt pays the 1-month bill, every share can be borrowed at no
  fee and is never recalled, no margin calls. A real account would earn less.
- Zero net exposure is equal money on both sides, not market neutrality. The page gives the market beta of the period with its t
  (one factor, Newey-West with 3 lags) and never calls a portfolio neutral.
- Consensus is how many of the chosen models, each by itself, see the firm cheap (or dear) in most of the chosen multiples (2 of 3;
  both of 2). It decides no trade. Agreement between models comes from the standard deviation of their log multiples: percentile of
  the month by multiple, mean over the multiples, percentile again. The page cuts it in thirds; 2/3 is the limit of the study's
  filter (DK), 1/3 only a label. Neither is a probability of being right.
- "Diferencia de valoración" is the estimated multiple against the observed one that month. It is relative to the other firms and
  has no horizon: not a forecast of return.
- Not strictly point-in-time. Prices are of the day and accounts lag three months, but they are the restated ones, almost every firm
  is a survivor, each month's model learns from the firms of that same month, and two models were configured on the whole period.
- Names, tickers and sectors are today's; the source keeps no history of them. A position is identified by its LSEG code (in the
  exports). Tickers of retired codes are read from the code and marked "retirada". Four companies are in the source under two codes,
  both count and the page marks them "duplicada": see `docs/experiments/README.md`, "Companies that are twice".
- What reconciles, checked by `backend/tests/test_portfolios.py`: capital = start + bills + long + short − costs; the sum of the
  contributions by firm, plus the cost of the firms sold in the first month of a stretch, = the excess return of the portfolio;
  trades = turnover = costs; long side + short side = total, for mean, alpha and beta. Volatility, Sharpe and drawdown do not add up.
- "Cartera del estudio" appears only with exactly the rules, costs and months of the study;
  anything else is "Simulación tuya", with the list of what changes and its significance marked as exploratory.
- Contributions by firm are after costs, except in the portfolio of one month (weight × return).
- Simulator, measures: growth, volatility and falls are those of the whole account, with the interest of the cash; Sharpe, Sortino
  and alpha use the return over the risk-free rate, Newey-West with 3 lags, as in the study. The study's drawdown is on the
  excess return, so it is another number (`excessDrawdown` in the API). Rotation of 100% is renewing the portfolio once a year.
- Simulator, SHAP: only the paper's GBM (one seed) has stored values. They describe the company, and only approximately the signal of
  an ensemble; the page says so.
- The tuned GBM and GBM + LASSO were configured with months of the whole period. The simulator marks them.
- Which model is where. Every page names it:

| Pages | Model |
|---|---|
| Valorar, Explorar, Mercado, El modelo, "Estrategia propia" | Tuned GBM (M6a), headline seed. Fixed: it is the only one with exported boosters |
| Carteras, main portfolios | Ensemble: mean of four models. The simulator and the comparison let the user choose any of the six, or Traditional Value |
| Estudio, part A | Paper's GBM (its monthly boosters are stored). Parts B, C and D: M6a |
| SHAP of the portfolios, family A | Paper's GBM |

## Commands

```bash
PYTHONPATH="backend;ml/src" python scripts/gen_catalog_metrics.py   # figures of the catalogue, from the local simulator folder
python scripts/gen_study_data.py                                   # frontend/src/views/portfolioData.ts
export AWS_PROFILE=... AWS_DEFAULT_REGION=eu-west-1
python -m relval.serving.export   s3://<artifacts bucket>/app/v1   # refits the 5,400 models; resumes; ~2 h on 6 cores
python -m relval.serving.assemble s3://<artifacts bucket>/app/v1
(cd frontend && pnpm build) && python scripts/deploy_tool.py       # needs boto3
python scripts/deploy_tool.py invite someone@example.com
aws cloudformation delete-stack --stack-name relval-tool            # removes it (users and saved items are kept)
```

For the simulator, also `python -m relval.serving.portfolios <folder>` (about two minutes, reads the stored predictions), upload the
folder to `<bucket>/app/v1/portfolios/` and deploy. A deployment keeps who may use the simulator unless `PORTFOLIOS` is given.
To go back to an earlier version, check out its commit (`git worktree add ../relval-old <commit>`), build there and run the same script: it
updates the same stack and bucket, and the Lambda package of that commit is still in `<bucket>/code/`.

To give access to a member of the team, who then signs out and in again:

```bash
aws cognito-idp admin-add-user-to-group --user-pool-id <UserPoolId> --username <e-mail> --group-name portfolios
```

Local, without sign-in and without AWS, from the predictions and boosters on this machine (nothing is trained):

```bash
python -m relval.serving.local      reports/app_local              # once, ~20 min; resumes. The paper's GBM instead of the tuned one
python -m relval.serving.portfolios reports/app_local/portfolios   # once, ~2 min
python -m relval.explain.crossmonths data/derived/cross_months     # only to remake part A of the study; ~20 min with numba, hours without
python scripts/gen_cross_months.py                                 # writes crossMonths.bin and .ts
cd backend && TOOL_DATA=../reports/app_local python -m tool.app    # API, port 8787
cd frontend && pnpm dev                                            # http://localhost:5173/app/carteras
```

`reports/` is git-ignored: these folders hold licensed data and must not be committed. With the export of the tuned GBM, use
`TOOL_DATA=../reports/app_export` and put the `portfolios` folder inside it.
