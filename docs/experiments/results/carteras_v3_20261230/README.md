# Portfolios v3, 1990–2019 (preliminary)

Rules and 34 tests fixed beforehand: [`carteras_v3_especificacion_20261230.md`](../../carteras_v3_especificacion_20261230.md).
Results and reading: [`docs/experiments/README.md`](../../README.md), "Portfolios: the seven families A–G".

| File | Content |
|---|---|
| `contrastes.csv` | The 34 tests, with their correction by family |
| `politicas.csv` | Every policy: four models, six models, Traditional Value; long-short and long-only; net, with turnover by cause |
| `robustez.csv`, `decadas.csv` | The six main tests with other costs, lagged signal, reversal factor, six models; by decade |
| `posiciones_D.csv` | Valuation-driven positions by age and by whether the monthly policy would have sold them |
| `semillas.csv` | Averaging seeds before or after sorting |
| `diagnostico_sin_retornos.csv` | Holdings, replacement and holding periods; uses no return |
| `manifest.json` | Hashes of the specification and code as run, and the validation checks |

Policy codes (A, B, Q, C, D, D12, DK, A_N, D_R) are defined in the specification; they are not the family letters. A
stock can exceed the 5% cap in months when it cannot be traded (maximum seen 8%). In B a firm can be long and short in
different tranches.

`retornos_mensuales_netos.csv` is written here too but stays local (`BLOCKERS.md`, section 8).
Reproduce: `docs/REPRODUCE.md`, section 4. Tests: `ml/tests/test_portfolios_v3.py`.
