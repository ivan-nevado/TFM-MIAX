# Análisis de las carteras v3 (1990-2019, preliminar)

Tablas de [`carteras_familias_A_G.md`](../../carteras_familias_A_G.md). Son descriptivas: no añaden políticas ni contrastes a los de
[`carteras_v3_20261230/`](../carteras_v3_20261230/README.md) (34) y [`carteras_valor_ia_20261230/`](../carteras_valor_ia_20261230/README.md) (26), y sus t no están corregidos por pruebas múltiples.
Solo contienen agregados: ni empresas, ni identificadores, ni predicciones individuales.

| Fichero | Contenido |
|---|---|
| `tabla_consolidada.md`, `.csv` | Todas las carteras, en bruto y en neto |
| `contrastes_60.csv` | Los 34 contrastes de la v3 y los 26 del valor de la IA, con Holm sobre todos |
| `contrastes_anadidos.csv` | Contrastes secundarios con los 14 originales y con los 18 |
| `contrastes_34_en_una_familia.csv` | Los 34 contrastes corregidos juntos con Holm |
| `ensemble_escalera.csv`, `ensemble_acuerdo.csv` | Efecto de promediar semillas, modelos y múltiplos; parecido entre señales |
| `confianza_perfil.csv`, `confianza_filtro.csv`, `confianza_posiciones.csv` | Qué mide la duda, qué descarta el filtro y posiciones por nivel de duda |
| `pesos_frecuencia.csv` | Las mismas empresas con distinta frecuencia de restablecimiento |
| `pesos_errores.csv` | La diferencia sin observaciones sospechosas |
| `pesos_factores.csv`, `pesos_caracteristicas.csv`, `pesos_quien_recibe.csv` | Factores, características y empresas que reciben el peso |
| `pesos_quiebras_necesarias.csv`, `pesos_simulacion_supervivencia.csv` | Sesgo de supervivencia: quiebras necesarias y simulación. Son supuestos, no una medida del sesgo |
| `shap_posiciones.csv`, `shap_ventas.csv`, `shap_decadas.csv`, `shap_controles.csv` | Lectura SHAP de las posiciones y sus comprobaciones |

En las tablas SHAP, `low_multiple` es cuánto más bajo es el múltiplo observado que la media del mes, y `estimated_value`, cuánto más alto es el estimado. Ambos en logaritmos.

Comprobaciones: las series netas de la v3 coinciden con las publicadas (5e-9), y 618 alfas del catálogo congelado, con las 6 cifras de sus ficheros.

Del catálogo congelado se omiten 36 especificaciones que repiten una cartera con otro coste y 6 por sector con menos de 60 meses.

Reproducir: `python -m relval.portfolios_v3.analysis --part <table|ensemble|confidence|weights|shap> --out <carpeta>`. Tests: `ml/tests/test_portfolios_v3_analysis.py`.
