# Resumen final: análisis financiero con evaluación cruzada (A, B, C y D)

Fecha: 30 dic 2026. Modelo: GBM ajustado M6a (semilla principal 20230301). Datos: LSEG, 1990-01…2019-12, 2.220 empresas,
421.392 empresas-mes, tres múltiplos (P/VC, EV/Activos, EV/Ventas). **Muestra de supervivientes** (≈ 3 % de filas deslistadas),
fundamentales reexpresados (no point-in-time). Todas las hipótesis se escribieron **antes** de calcular
(`pilotos_A_B_hipotesis.md`, con adiciones fechadas); las rechazadas no se reformularon. Los resultados se presentan con la muestra
actual; si llegan las empresas deslistadas se repetirán los cálculos.

## 1. Qué se hizo
- **Motor de evaluación cruzada:** reconstruye de forma determinista los 5 modelos de cada mes (reproducen lo guardado con diferencia 0,0) y valora las empresas de cualquier mes con el modelo de otro mes. Cálculo completo (360 meses × 3 múltiplos) en 25 min en local; 0 € de AWS.
- **Cuatro estudios (A, B, C, D)** y siete extensiones: 5 semillas, A por categoría de variable, calidad del desajuste según su explicación, E2 sin reentrenar y con cruce de modelos, y brecha cerrable.
- **Hipótesis:** 41 hipótesis fijadas antes de calcular: **33 cumplidas** (3 con matiz) y **8 no** (7 rechazadas y 1 parcialmente).

## 2. Los cuatro casos

### B. ¿Se corrigen las empresas mal valoradas?
Residuo `e = ln múltiplo real − ln predicho`; quintiles de `e` cada mes; cambio de `e` a 1–12 meses, separado en fundamentales (el modelo de hoy con las cuentas futuras) y repricing.
- Las baratas según el modelo (Q1) cierran 0,23–0,28 del residuo a 12 meses; las caras (Q5), en sentido contrario; monótono; positivo en el 99,7–100 % de los meses.
- No es solo regresión a la media: el componente de fundamentales es significativo (t ≈ −11 en Q1, +14 a +17 en Q5).
- **Solo el 38–51 % de la corrección es subida de precio**; el resto es que los fundamentales de las baratas empeoran (rechazada HB2).
- El diferencial de retorno a 12 meses (Q1−Q5, +5,5 a +6,0 pp) no es significativo (t 1,5–2,0; rechazada HB7). Menor convergencia en 2007–2019 que en 1990–2006.

### A. ¿Los múltiplos suben porque cambian las empresas (composición) o porque el mercado paga más (repricing)?
Descomposición simétrica con 4 anclas (1990, 2000, 2010, 2019), todos los meses.
- En la burbuja puntocom (1998–2000 frente a 1990) el repricing supera a la composición en el 86–92 % de los meses.
- 2015–2019 frente a 2010: el repricing explica más de la mitad del aumento en el 95–100 % de los meses.
- **Por categoría de variable:** el repricing es sobre todo el término base (nivel medio), no una categoría; en 2019 frente a 2010 las categorías suman repricing negativo (el modelo paga menos por unidad de crecimiento y rentabilidad), compensado por un nivel base mucho más alto.

### D. ¿En qué empresas falla más el modelo, frente a un OLS?
OLS de 10 variables reentrenado en local (cubre el 47 % de las empresas-mes).
- El GBM gana al OLS en el 99–100 % de las celdas (ventaja del 31–44 % en mediana del error absoluto).
- Más error en empresas con pérdidas (0,46 frente a 0,28 en P/VC) y en las pequeñas (el 37–39 % tiene |ε| > 50 %, frente al ~20 % de las grandes).
- La ventaja del GBM es **menor** con I+D alto (rechazada HD4).

### C. Auditoría del modelo: amortizar deuda con caja
~330 empresas-mes por múltiplo. Es una auditoría del modelo, no un test causal.
- En promedio el valor del capital predicho no cambia (mediana de 0,0 % a +0,2 %): el modelo respeta Modigliani–Miller. Pero el 15–25 % de las empresas cambia más de un 10 % (rechazada HC2), sin patrón de estrés (rechazada HC4).
- Mover **un solo ratio** de deuda no cambia el valor, porque el modelo no depende de un ratio concreto; hay que editar las cuentas.
- No se puede distinguir costes de insolvencia de correlación espuria.

## 3. Extensiones
- **5 semillas:** los resultados casi no cambian (Δe de Q1: 0,281–0,283). La razón precio/corrección en P/VC queda en 0,506–0,508 (justo sobre 0,5); en los otros dos, por debajo.
- **E2** (GBM sin ajustar con ventana de 12 meses), con cruce de modelos: las conclusiones de A y B se mantienen; con E2 la parte por precio es menor de la mitad en los 3 múltiplos.
- **Calidad del desajuste según su explicación:** el desajuste de las empresas dominadas por crecimiento se corrige más (0,25–0,27 frente a 0,16–0,20); el retorno asociado no es distinguible entre categorías.
- **Brecha cerrable** (¿hay un cambio plausible de cuentas que iguale el precio?): las no cerrables **no** convergen más (convergen algo menos); corrigen más por precio y menos por fundamentales. «No cerrable» no sirve de filtro de desajuste informativo.

## 4. Hipótesis y resultado (41)
| Bloque | Hipótesis | Resultado |
|---|---|---|
| A | HA1–HA3 (puntocom, 2010→2019, signo del repricing) | Confirmadas |
| A | HA4–HA6 (todos los meses) | Confirmadas |
| B | HB1, HB3, HB4, HB5, HB6, HB8 | Confirmadas |
| B | HB2 (más de la mitad es precio) | **Rechazada** (0,51 / 0,38 / 0,48) |
| B | HB7 (retorno Q1−Q5 significativo) | **Rechazada** (t 1,5–2,0) |
| Semillas | HR1, HR2, HR4 | Confirmadas |
| Semillas | HR3 (razón < 0,5 en 4 de 5 semillas) | **Parcial**: no en P/VC (0,506) |
| D | HD1–HD3 | Confirmadas |
| D | HD4 (ventaja mayor con I+D alto) | **Rechazada** (es menor) |
| C | HC1 (MM en mediana) | Confirmada |
| C | HC3 (ingenuo ≠ consistente) | Confirmada, pero trivial: el ingenuo da 0 |
| C | HC2 (> 20 % se mueve más de 10 %) | **Rechazada** (solo EV/Ventas) |
| C | HC4 (más cambio con estrés) | **Rechazada** |
| Categorías | HK1–HK3 | Confirmadas |
| Categorías | HK4 (categoría principal distinta) | Cumple la regla, pero vacía |
| Calidad | HQ2 (crecimiento corrige más) | Confirmada |
| Calidad | HQ1 (retorno mayor con rentabilidad) | Cumple la regla, sin significación |
| E2 sin entrenar | HE1, HE2 | Confirmadas |
| E2 sin entrenar | HE3 (correlación del ŷ medio > 0,95) | **Rechazada** (0,86 / 0,84 / 0,96) |
| E2 con cruce | HE4, HE5, HE6 | Confirmadas |
| Brecha cerrable | HG1 (sanidad), HG3 (fundamentales menores) | Confirmadas |
| Brecha cerrable | HG2 (no cerrables convergen más) | **Rechazada** |

## 5. Qué se puede y qué no se puede concluir
**Se puede:** el modelo detecta desajustes que se corrigen de forma monótona, y la corrección es en buena parte deterioro de fundamentales, no solo subida de precio; el aumento de los múltiplos es sobre todo un cambio de nivel del mercado (repricing); el GBM mejora al OLS en casi todos los grupos, con más error en pérdidas y pequeñas; el modelo respeta MM en promedio; los resultados son robustos a las semillas y al modelo (E2).

**No se puede:** afirmar que el desajuste es explotable (el retorno Q1−Q5 no es significativo; retornos brutos, sin costes); afirmar causalidad en C ni en las categorías; generalizar fuera de la muestra de supervivientes.

## 6. Cautelas generales
Muestra de supervivientes (sesgo a favor de que sube el precio); fundamentales reexpresados; una semilla en la mayoría de los análisis (salvo la robustez); «fundamentales» son las 97 variables de entrada, algunas de mercado; las lecturas de C y de la brecha cerrable usan muestras de ≈ 330–3.000 empresas-mes.

## 7. Dónde está cada cosa
Resultados agregados en `docs/experiments/results/`: `ab_completo_20261229`, `ab_semillas_20261229`, `a_categorias_20261229`, `d_subgrupos_20261229`,
`c_auditoria_20261229`, `desajuste_explicacion_20261229`, `e2_sin_entrenar_20261230`, `e2_cruzado_20261230`, `brecha_cerrable_20261230`.
Código: `ml/src/relval/explain/{crosseval,pilots,fullrun,fullcat}.py` y `scripts/{analyze_*,audit_c,ols_bench,gap_closable}.py`.
Plan e hipótesis: `plan_analisis_financiero.md`, `pilotos_A_B_hipotesis.md`. Informe intermedio: `informe_fases_0_5_20261229.md`.
