# B y A completos (fase completa, 29 dic 2026)

**Qué es:** 360 meses (1990-01…2019-12), 3 múltiplos (P/VC `lnm2b`, EV/Activos `lnv2a`, EV/Ventas
`lnv2s`), semilla 20230301, **muestra de supervivientes** (~3 % de filas son deslistadas; sin
las empresas que desaparecieron antes). Hipótesis escritas antes de mirar: `docs/experiments/pilotos_A_B_hipotesis.md`
(incluida la adición fechada del 29 dic 2026, posterior a los pilotos). Código: `ml/src/relval/explain/{crosseval,pilots,fullrun}.py`,
`scripts/analyze_ab.py`. Resultados finales de B y conclusiones de la tesis: **pendientes de los datos con deslistadas.**

Inferencia: medias mensuales, error estándar Newey-West con `max(h,6)` retardos. Una sola semilla: no
hay incertidumbre por semilla.

## Veredicto de las hipótesis
| Hipótesis | Resultado |
|---|---|
| HB1 `Δe`>0 en Q1, todos los horizontes | Confirmada (t NW entre 14 y 36) |
| HB2 más de la mitad de `Δe` es subida de precio (h=12) | **Rechazada**: `Δy/Δe` = 0,51 / 0,38 / 0,48 (solo P/VC pasa por poco) |
| HB3 fundamentales de las baratas empeoran | Confirmada en los 3 (−0,10…−0,13, t≈−11) |
| HB4 convergencia menor en 2007–19 | Confirmada en los 3 (P/VC 0,31→0,25; EV/A 0,25→0,20; EV/V 0,27→0,21) |
| HB5 no es solo regresión a la media (fundamentales: Q1 negativo, Q5 positivo, significativos) | Confirmada (Q1 t −11…−12; Q5 t +14…+17) |
| HB6 `Δe` estrictamente decreciente de Q1 a Q5 | Confirmada en los 3 |
| HB7 retorno Q1−Q5 a h=12 >0 y significativo | **Rechazada**: +5,5 / +5,6 / +6,0 pp pero t = 1,5 / 1,8 / 2,0 (no pasa |t|>2 en ninguno; a h=1–6 sí para EV/A y EV/V) |
| HB8 `Δe`>0 en ≥80 % de meses | Confirmada (99,7–100 %) |
| HA4 puntocom: repricing > composición ≥75 % de meses 1998–2000 | Confirmada (92 % / 92 % / 86 %) |
| HA5 2010→2015-19: repricing >½ del total ≥80 % de meses | Confirmada (100 % / 100 % / 95 %) |
| HA6 repricing acumulado de 2018–19 positivo ≥90 % de meses | Confirmada (mínimo 96 %) |

## Lectura
- Las empresas baratas según el modelo (Q1) ven cerrarse unos 0,23–0,28 log puntos del residuo en 12 meses; las caras (Q5), unos 0,24–0,30 en sentido contrario. El patrón es monótono.
- **No es solo ruido.** Con ruido puro de medición del precio, el componente de fundamentales sería ≈ 0; es significativo y con el signo que acerca el valor del modelo al precio.
- **Pero tampoco es «el precio converge».** Solo el 38–51 % de `Δe` es movimiento del precio; el resto es que los fundamentales de las baratas empeoran (y los de las caras mejoran). Las «baratas» eran en parte empresas cuyo deterioro ya estaba en el precio.
- El diferencial de retorno a 12 meses es positivo pero no significativo con esta muestra.
- A: en la burbuja puntocom y en 2010–2019 el aumento de múltiplos viene sobre todo del *repricing* (mismas características, pagadas más), no de un cambio de composición de empresas.

## Cautelas
- Muestra de supervivientes (favorece subidas de precio de las empresas que siguen).
- Una semilla; fundamentales de LSEG **reexpresados** (no point-in-time).
- «Fundamentales» = cambio de las 97 variables de entrada. Algunas son de mercado (p. ej. momentum, beta), así que el componente no es puramente contable; el cambio en inputs también incluye ruido contable transitorio que revierte.
- A solo usa 4 anclas; la descomposición por categoría de variable no está hecha.
- El retorno `ret_h` es bruto (sin costes) y no es una estrategia.

Archivos: `B_quintiles.csv`, `B_return_spread.csv`, `B_q1_h12_por_periodo.csv`, `A_todos_los_meses.csv`.
