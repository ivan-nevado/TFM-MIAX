# Per-firm explainability of the tuned GBM (M6a)

For one firm in one month: which inputs raise or lower its multiple and by how much, and what the
firm would have to change in its accounts, within plausible limits, for the model to value it at
its market price.

Model: the tuned GBM (`experiments/e6_gbm_tuned`, M6a in the thesis), headline seed 20230301.
Code: `ml/src/relval/explain/{firm,store,accounts,levers,counterfactual,report,groups}.py`.
Tests: `ml/tests/test_explain_firm.py`, `ml/tests/test_explain_groups.py`.
Scripts:
- `scripts/explain_firm.py <id or name> <YYYY-MM>` writes the Spanish report of one firm to `reports/explain/`;
- `scripts/explain_validate.py` runs the validation below;
- `scripts/explain_groups.py` builds the explanations by group (section 5) and the local page `reports/explain/grupos.html`.

`python scripts/explain_app.py` serves both views at http://127.0.0.1:8765 (local only, licensed data): one firm-month
(company and month drop-downs, the three multiples, history and "what would have to change") and the groups page.
Code: `ml/src/relval/explain/app.py`, `app_shell.html`, `firm_app.html`; tests: `ml/tests/test_explain_app.py`.

Example notebooks: `notebooks/explicabilidad_m6a.ipynb` (one firm), `notebooks/explicabilidad_grupos.ipynb` (groups).

## 1. Contributions of each input

The model predicts the log multiple, and TreeSHAP (LightGBM `pred_contrib`, exact, tree-path
dependent) splits each prediction exactly:

    yhat = base + phi_1 + ... + phi_97

`base` is the model's expected prediction over the month's training firms. Three readings are
reported:

| Reading | Formula | Use |
|---|---|---|
| Log points | `phi_j` | exact and additive; what SHAP gives |
| Factor | `exp(phi_j)`, effect `exp(phi_j) - 1` | "the ROE multiplies the multiple by 1.64 (+64%)" |
| Units of multiple | `c_j`, below | "the ROE adds 2.96 turns to the P/B" |
| USD millions of value | `c_j * scale` (B, A or S) | "the ROE adds 268 bn USD to the value" |

**Units of multiple.** The multiple is `exp(base) * prod_j exp(phi_j)`, a product. So the share of
each input in `mhat - exp(base)` depends on the order in which the inputs are switched on. We use the
Shapley value of the game `v(S) = exp(base + sum_{k in S} phi_k)`, which averages over every order:

    c_j = exp(base) * (exp(phi_j) - 1) * integral_0^1 prod_{k != j} (1 - t + t * exp(phi_k)) dt

The integral is the Shapley weighting written as a Beta integral. Its integrand is a polynomial of
degree n - 1, so Gauss-Legendre quadrature with about n/2 nodes is exact. No sampling is needed.

Properties, tested:
- the `c_j` add up to `mhat - exp(base)`;
- each `c_j` has the sign of `phi_j`;
- inputs with `phi_j = 0` get 0;
- equal `phi` get equal amounts;
- the result equals the brute-force average over all n! orders (tested up to n = 6).

For V/A and V/S the debt is subtracted once, from the base: `Mhat = (exp(base) * scale - D) + sum_j c_j * scale`.

**Groups.** Category or economic concept: contributions add up exactly in logs and in units.
`concept` merges the four exact duplicate pairs of the paper, whose internal split is arbitrary.

**Context.** Each input is also shown as a percentile among the month's sample firms. For example,
"ROE 0.61, P97".

**Caveat.** Tree-path-dependent SHAP attributes an effect along the paths the trees actually use.
With correlated inputs (several profitability ratios, several debt ratios) the split among them is
partly arbitrary. That is why the category and concept views exist, and why section 2 never adds
up SHAP values to answer "what if".

## 2. What would have to change to reach the real multiple

**Target.** The model's equity value equals the market value: `Mhat = M`, i.e. `eps = 0`. For M/B,
and for levers that leave book equity unchanged, this is the same as the predicted multiple equal
to the real one.

**Fixed model.** The model is the one that valued the firm: the month's model whose test block
holds it. It is rebuilt locally and deterministically, and reproduces the stored prediction exactly.
Only the firm's accounts change.

**Economic levers, not free inputs.** The 97 inputs are ratios of about 30 accounting items, and one
decision moves several of them at once. A lever edits the items of the firm's current record
coherently. The record is rebuilt from the fundamentals with the panel's own code, so that the
unedited record reproduces the panel's inputs exactly. The 95 accounting inputs are then
recomputed, and the firm is valued again with the model. Year-ago items, the industry and the beta
stay as they are.

| Lever | "Up" means | Items edited | Plausible range |
|---|---|---|---|
| Operating margin | lower operating costs | cogs and xsga (pro rata) down; ebit, oibdp, pi up; taxes at the firm's effective rate; ib, ibadj, ocf up | EBIT margin between the industry's P10 and P90 in the month (never narrower than the current value), at most ±10 pp |
| Sales | more sales at the same operating margin | sale, cogs, xsga, xrd, ebit, oibdp scaled; profit flows as above | sales growth between the industry's P10 and P90, at most ±25% of sales |
| Debt | repay debt with cash ("down": borrow and keep the cash) | dltt/dlc, che, act, at, lt (and lct) down by the same amount; interest at the firm's own rate; profit up | repay at most the cash above the industry P25 of cash/assets, never more than the debt; borrow at most up to the industry P90 of debt/assets |
| Working capital | collect receivables and cut inventory faster | rect and invt down, che and ocf up by the cash freed | receivables/sales and inventory/sales between the industry's P25 and P75, at most ±50% of each item |

Notes on the levers:
- **Industry.** The FF49 industry of the firm in the same month (at least 15 firms); otherwise the whole month.
- **Debt cannot be removed for free.** It is repaid only with cash the firm has, above a minimum.
- **Direction.** If the model values the firm below the market (`eps < 0`), levers only move in the
  "up" (improving) direction: which improvement would justify the price? If it values the firm
  above the market, they move down: which deterioration is the market pricing in?
- **Search.** Each lever alone runs on a 41-point grid and is refined by bisection on the exact
  model. Every pair runs on a 21 × 21 grid, and all usable levers together on a 7^k grid. Effort is
  the Euclidean norm of the share of each range used. The answer is the least-effort combination
  that closes the gap or, if none does, how much of the gap the best one closes.
- **The full curve** of the valuation error along each lever's range is kept (an ICE curve in value
  terms).

**Reading.** When no plausible change closes the gap, the model says that the firm's fundamentals
do not explain the market price. That is the mispricing the paper's long-short portfolios trade on.
Such a result is a finding, not a failure.

## 3. Validation (2026-12-13)

Made by `scripts/explain_validate.py` from the stored outputs of M6a and local refits. No training
on AWS. Aggregated results are in `docs/experiments/results/explain_20261213/`, with no firm rows.

**Reproduction.**
- The month models rebuilt locally reproduce the stored predictions exactly (difference 0.0):
  - the headline seed, in the three months checked by hand and in the 90 firm-months of the batch below;
  - seeds 2-5, in all 96 refits of the stability study (`seed_refit_checks.csv`);
  - their TreeSHAP values match the stored ones to 1e-8 (float32 storage).
- Rebuilding the accounting record from the fundamentals reproduces the panel's items and its 95
  accounting inputs exactly in 300 random firm-months (same missing pattern, relative difference 0).

**Identities on every firm-month** (421,392 per target, `identities.csv`):

| Target | max \|base + Σφ − ŷ\| | max relative error of Σ c_j | contributions with the wrong sign |
|---|---|---|---|
| lnm2b | 1.0e-7 | 7e-15 | 0 |
| lnv2a | 9.5e-8 | 3e-14 | 0 |
| lnv2s | 1.0e-7 | 6e-14 | 0 |

The log error is the float32 rounding of the stored SHAP values. The allocation in units of
multiple is exact to machine precision. The median firm-month uses all 97 inputs.

**Economic direction** (`direction.csv`). For the inputs that weigh most, this is the within-month
rank correlation between the input and its own SHAP value:
- Profitability raises every multiple (0.70 to 0.88), as do sales growth (0.75 to 0.81) and R&D/sales (0.72 to 0.79).
- CAPM beta lowers M/B (−0.33), as the paper expects.
- In V/S, efficiency lowers the multiple (operating leverage −0.91, asset turnover −0.91): the
  sign the paper reports (Table 8, rho −0.82 for the category).
- In V/A, debt ratios go both ways. More debt/assets raises V/A (0.87), mechanically, since V
  includes D, while total liabilities/assets (−0.67) and debt/equity (−0.73) lower it.

**Stability across seeds** (`seed_stability.csv`). Seeds 2-5 against seed 1, all firms of 8 months
(1991-06 to 2019-06, every four years), 38,280 firm-seed pairs per target. Means:

| Level | Target | Pearson of φ | Rank corr. of \|φ\| | top-k overlap | Same largest input | Same sign of the largest |
|---|---|---|---|---|---|---|
| Variable (97, k = 5) | lnm2b | 0.78 | 0.53 | 0.60 | 52% | 98.7% |
| Variable | lnv2a | 0.81 | 0.58 | 0.60 | 54% | 99.1% |
| Variable | lnv2s | 0.85 | 0.59 | 0.69 | 51% | 99.3% |
| Category (11, k = 3) | lnm2b | 0.89 | 0.70 | 0.73 | 84% | 98.1% |
| Category | lnv2a | 0.90 | 0.78 | 0.79 | 74% | 99.1% |
| Category | lnv2s | 0.94 | 0.76 | 0.81 | 84% | 99.2% |

Reading:
- The direction of what drives a firm's valuation is stable across seeds. The largest
  contribution keeps its sign 99% of the time, and the whole SHAP vector correlates 0.78-0.85.
- Which single ratio comes out on top is not stable: in half the cases another seed names a
  different variable. The reason is the correlated ratios. The ROE, the profitability of equity and
  the after-tax returns measure nearly the same thing, and the trees use one or another depending
  on the random blocks.
- Categories are much more stable. The leading category is the same in 74-84% of firm-seed pairs
  (against 51-54% for the leading variable), and the category vector correlates 0.89-0.94.
- So the reports lead with categories and treat the ranking of individual ratios inside a category
  as indicative. The Spanish report shows the categories first, then the variables.

**"What would have to change", robustness** (`counterfactual_coverage.csv`). 30 random firm-months
× 3 targets = 90 cases:
- none failed, and every rebuilt model reproduced the stored prediction exactly;
- the median time is 5 s per firm and target.

Share of cases where some plausible combination of levers reaches the market value:

| \|ε\| of the model | Cases | Gap closed | Median share of the gap closed |
|---|---|---|---|
| < 10% | 20 | 100% | 100% |
| 10-25% | 21 | 95% | 100% |
| 25-50% | 27 | 67% | 100% |
| > 50% | 22 | 18% | 49% |
| all | 90 | 69% | 100% |

Small gaps can always be explained by a plausible change in the accounts. Large ones mostly cannot,
which is where the model points to a price the fundamentals do not justify.

## 4. Limitations

- **The model is fixed.** The answers say what M6a would need to see, not what the market will do.
  They inherit every limit of the model: survivor sample, today's SIC code, LSEG data.
- **Ranges are a choice.** The plausible ranges (industry percentiles, caps, minimum cash) are
  modelling choices. They were fixed in the code before the 90-case batch and the validation were run, and are printed with every answer. One rule was changed after the first example (Apple, 2019-12): levers now move only in the direction that serves the goal, because the first version used "more receivables and inventory" to raise the value.
- **Accounting identities are simplified.**
  - Profit changes are taxed at the firm's effective rate, and interest follows debt at the firm's own rate.
  - The balance sheet is not updated for retained profit within the year.
  - Lagged items stay as they are, so growth inputs respond to today's change only.
- **Tree-path-dependent SHAP** splits effects among correlated inputs somewhat arbitrarily (see
  the stability above). Interventional SHAP against a peer background is not implemented.
- **Coverage.** Only the headline seed has stored SHAP values. Other seeds are refitted on demand.

## 5. Explanations by group

The per-valuation explanations are aggregated over groups of firm-months to study how multiples
behave, and why, by year, industry, size, style and so on. Nothing is refitted: the inputs are the
stored predictions and SHAP values of the headline seed.

**Typical multiple and its split.** Within a group the identity holds for the means:
`mean(yhat) = mean(base) + sum_c mean(phi_c)`. The typical predicted multiple is the geometric mean
`exp(mean yhat)`. Category `c` changes it by `exp(mean phi_c) - 1` percent, and the Shapley split of
`exp(mean base + ...)` gives its contribution in turns of multiple. These contributions add up to
`exp(mean yhat) - exp(mean base)` exactly: the largest gap over every group is 2e-7, which is float32
rounding. Means are taken in logs so that a few firms with huge multiples do not drive the group.

**Level of the group.** The group's level is described by:
- the median actual and predicted multiple;
- the aggregate multiple, `sum(numerator) / sum(scale)`:
  - P/VC: total market value over total book equity;
  - EV/Assets and EV/Sales: total market value plus debt over total assets or total sales.

The aggregate multiple is weighted by value and is descriptive only. Nothing is valued with it.

**Comparing two groups.** The difference of the typical predicted multiples is split exactly between:
- the shift of the base, i.e. the general level of the market in the months of each group;
- the difference of each category.

The split is the Shapley value of `v(S) = exp(mean yhat_A + sum_{k in S} delta_k)`.

**Groupings** (`relval.explain.groups.GROUPINGS`):

| Grouping | Definition |
|---|---|
| Time | year, decade, market phase (S&P 500 peaks and troughs: 1998-01 to 2000-03 dot-com bubble, 2000-04 to 2002-09 crash, 2007-11 to 2009-02 financial crisis…), NBER recession months |
| Industry | Fama-French 12 and 49 (27% of firm-months have no SIC in LSEG: "Sin clasificar"), LSEG sector, exchange |
| Size and style | market-cap and B/M quintiles with NYSE breakpoints of the month |
| Fundamentals | monthly quintiles of ROE, debt/assets and CAPM beta; R&D intensity terciles; loss-making firms; dividend payers |
| Sample | delisted firms; quintile of the model error of the month |

**Outputs**, all git-ignored because they derive from licensed data:
- `data/derived/explain_groups/valuations_<target>.parquet`: one row per firm-month, for the notebook.
- `reports/explain/grupos.html`: a self-contained page with no server. It holds only groups of at
  least 10 valuations, by one grouping or a pair of groupings. Its views are:
  - a table of groups;
  - the split of the selected group;
  - its main inputs;
  - the comparison of two groups;
  - a heat map of one grouping against another;
  - lines over time.

  The page recomputes the Shapley split in JavaScript. It matches the Python one to 3e-15.

**Example (P/VC).** By FF12 industry, the typical predicted multiple and the effect of profitability are:

| Industry | Predicted | Profitability effect |
|---|---|---|
| Healthcare | 3.05x | +12% |
| Utilities | 1.37x | −21% |

Utilities against technology: the 1.37x → 2.75x gap splits into +0.53x from profitability, +0.39x
from growth and +0.20x from financial soundness. Small caps (first NYSE size quintile) have a typical P/VC of
1.71x against 2.09x for the whole sample. Almost all of the gap comes from lower profitability
(−0.28x).

