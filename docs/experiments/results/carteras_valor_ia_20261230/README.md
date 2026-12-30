# IA frente a Traditional Value por múltiplo (1990-2019, preliminar)

Reglas y 26 contrastes fijados en [`carteras_valor_ia_especificacion_20261230.md`](../../carteras_valor_ia_especificacion_20261230.md),
subida en el commit `03f4e3d` antes de calcular. Lectura completa: [`carteras_familias_A_G.md`](../../carteras_familias_A_G.md), sección 5.4.

**Resultado: ningún contraste supera su corrección.** Con gestión mensual, la diferencia de alfa neto a favor de la IA es positiva en 7 de 8 casos (p de Holm mínima: 0,33).
Con banda 20/40 y valoración es positiva en los 14 contrastes nuevos (q mínima: 0,058). Combinar múltiplos no aporta una mejora detectable.
La diferencia baja mucho con la señal retrasada un mes y es negativa en 2010-2019. Falta de significación no equivale a ausencia de efecto.

| Fichero | Contenido |
|---|---|
| `contrastes.csv` | Los 26 contrastes. `known_before`: su valor se podía deducir antes. `p_holm_60`: Holm junto con los 34 de la v3 |
| `carteras.csv` | Las 54 carteras: IA y Traditional Value por múltiplo y gestión, y el GBM del paper con gestión mensual |
| `robustez.csv` | Costes, retraso, reversión, control por Traditional Value y décadas (familia I, descriptivo) |
| `descomposicion.csv` | Efecto IA, combinar y gestión, en los dos órdenes |
| `manifest.json` | Commit, huella de la especificación y comprobaciones |

Comprobaciones: todas las señales puntúan las mismas 387.436 empresas-mes, las 12 carteras combinadas coinciden con las publicadas y borrar los datos posteriores a enero de 2005 no cambia ninguna decisión anterior.
Solo agregados: las series mensuales se guardan en `data/`, fuera del repositorio.

Reproducir: `python -m relval.portfolios_v3.incremental --out <carpeta nueva>`. Tests: `ml/tests/test_portfolios_v3_incremental.py`.
