# AI against Traditional Value by multiple, 1990–2019 (preliminary)

Rules and 26 tests fixed in [`carteras_valor_ia_especificacion_20261230.md`](../../carteras_valor_ia_especificacion_20261230.md),
pushed in commit `03f4e3d` before computing. Results and reading: [`docs/experiments/README.md`](../../README.md), "What AI adds to Traditional Value".

| File | Content |
|---|---|
| `contrastes.csv` | The 26 tests. `known_before`: its value could be deduced beforehand. `p_holm_60`: Holm with the 34 of v3 |
| `carteras.csv` | 54 portfolios: AI and Traditional Value by multiple and policy; the paper's GBM, monthly |
| `robustez.csv` | Monthly tests with other costs, lagged signal, reversal factor, control for Traditional Value, decades |
| `descomposicion.csv` | AI, combining and management effects, in both orders |
| `manifest.json` | Commit, hash of the specification and checks |

Checks: every signal scores the same 387,436 firm-months; the 12 combined portfolios equal those of `carteras_v3_20261230`.
Reproduce: `docs/REPRODUCE.md`, section 4. Tests: `ml/tests/test_portfolios_v3_incremental.py`.
