# Tables of the portfolio families, 1990–2019 (preliminary)

Descriptive, aggregates only; their t-statistics are not corrected. Reading: [`docs/experiments/README.md`](../../README.md),
"Portfolios: the seven families A–G".

| File | Content |
|---|---|
| `tabla_consolidada.csv` | 786 portfolios, gross and net, with family, role (`role`) and source. Omits 36 frozen specifications that repeat a portfolio at another cost and 6 by sector with fewer than 60 months |
| `contrastes_60.csv` | The 60 tests. `added` and `q_without_added`: the four added to the approved protocol and the BH q without them. `p_holm_34`, `p_holm_60`: Holm over v3 and over all |
| `ensemble_escalera.csv`, `ensemble_acuerdo.csv` | Averaging seeds, models and multiples; agreement between signals |
| `confianza_perfil.csv`, `confianza_filtro.csv`, `confianza_posiciones.csv` | What doubt measures, what the filter removes, positions by doubt |
| `pesos_frecuencia.csv` | Same firms, different reset frequency |
| `pesos_errores.csv` | The difference without suspicious observations |
| `pesos_factores.csv`, `pesos_caracteristicas.csv`, `pesos_quien_recibe.csv` | Factors, characteristics and firms that receive the weight |
| `pesos_quiebras_necesarias.csv`, `pesos_simulacion_supervivencia.csv` | Survivorship under assumptions; not a measure of the bias |
| `shap_posiciones.csv`, `shap_ventas.csv`, `shap_decadas.csv`, `shap_controles.csv` | SHAP reading of the positions and its checks. `low_multiple` and `estimated_value` are logs against the month's average |

Checks: the v3 series equal those of `carteras_v3_20261230`, and 618 alphas those of the frozen catalog (6 digits).
Reproduce: `docs/REPRODUCE.md`, section 4. Tests: `ml/tests/test_portfolios_v3_analysis.py`.
