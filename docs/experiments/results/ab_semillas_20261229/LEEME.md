# Robustez de A y B a las semillas (29 dic 2026)

Cinco semillas del GBM ajustado (20230301–05, `e6_gbm_tuned_5s`), 360 meses, 3 múltiplos, supervivientes.
Reglas fijadas antes de calcular: adición fechada «robustez a las semillas» de `pilotos_A_B_hipotesis.md`.
Código: `scripts/analyze_seeds.py`. Tabla: `robustez_semillas.csv`.

| Hipótesis | Resultado |
|---|---|
| HR1: `Δe` Q1>0 y monotonía Q1→Q5 (h=12) en las 5 semillas | **Confirmada** en los 3 múltiplos. |
| HR2: fundamentales Q1 negativo y Q5 positivo, significativos, en las 5 semillas | **Confirmada** (|t| 11–17 en todas). |
| HR3: `Δy/Δe` < 0,5 en ≥ 4 de 5 semillas, por múltiplo | **Parcialmente rechazada:** EV/Activos (0,38) y EV/Ventas (0,47–0,48) sí; **P/VC no** (0,506–0,508 en las 5, justo por encima de 0,5). |
| HR4: HA4, HA5, HA6 en las 5 semillas | **Confirmada** en los 3 múltiplos. |

Dispersión entre semillas (mín–máx): `Δe` Q1 a 12 meses 0,281–0,283 (P/VC), 0,227–0,229 (EV/A), 0,243–0,246 (EV/V);
`Δy/Δe` varía en ±0,003. El diferencial de retorno Q1−Q5 (+5,4 a +6,0 pp) no es significativo en 14 de 15 casos
(solo EV/Ventas en la semilla 20230305, t = 2,012).

**Lectura:** las semillas apenas cambian nada (la muestra mensual es grande y el modelo tuned es estable): los resultados
son robustos al reparto en bloques y a la aleatoriedad del entrenamiento. Lo que **no** cubre esta robustez es el sesgo
de supervivencia, los fundamentales reexpresados ni la elección de las 4 anclas. Que la razón del P/VC quede en 0,51
en lugar de por debajo de 0,5 significa que, para P/VC, el precio explica algo más de la mitad: la conclusión «el
precio explica menos de la mitad» vale para EV/Activos y EV/Ventas, no para P/VC.
