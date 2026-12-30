# Informe: análisis financiero con evaluación cruzada (fases 0–5), 29 dic 2026

Escrito para: el equipo del TFM (visión de conjunto de lo hecho y de lo que significa).
Todo es **muestra de supervivientes** (~3 % de las filas son deslistadas, sin las empresas que
desaparecieron), **semilla 20230301**, fundamentales de LSEG **reexpresados** (no point-in-time).
Datos con licencia: solo agregados en `docs/`. Nada está en git todavía (archivos nuevos sin seguimiento).

## 1. Qué se hizo
1. **Motor de evaluación cruzada** (`ml/src/relval/explain/crosseval.py`): reconstruye de forma determinista
   los 5 modelos de cada mes (reproducen las predicciones guardadas con diferencia 0,0) y valora las
   empresas de cualquier otro mes con el modelo de un mes: `f_t(x_s)`. Los modelos no se guardan.
2. **Cálculo completo** (`fullrun.py`): 360 meses × 3 múltiplos (P/VC, EV/Activos, EV/Ventas), en 25 min
   con 13 procesos. Salida en `data/derived/full_ab/` (git ignorado).
3. **Hipótesis escritas antes de cada análisis** en `docs/experiments/pilotos_A_B_hipotesis.md`, con
   adiciones fechadas y la anotación de qué se escribió después de ver resultados.

## 2. Resultados

### B: convergencia del residuo (`results/ab_completo_20261229/`)
`e = ln múltiplo real − ln múltiplo predicho`. Quintiles de `e` en cada mes; cambio de `e` a 1, 3, 6 y 12
meses, descompuesto en **fundamentales** (el modelo de hoy evaluado con las cuentas futuras) y **repricing**.
- Las baratas según el modelo (Q1) cierran 0,23–0,28 del residuo en 12 meses; las caras (Q5) en sentido contrario; monótono; positivo en 99,7–100 % de los meses.
- **No es solo regresión a la media:** el componente de fundamentales es significativo (t ≈ −11 en Q1, +14 a +17 en Q5).
- **Rechazada (HB2):** solo el 38–51 % de la convergencia es subida de precio; el resto es que los fundamentales de las baratas empeoran.
- **Rechazada (HB7):** el diferencial de retorno Q1−Q5 a 12 meses es +5,5 a +6,0 pp, pero no significativo (t 1,5–2,0).
- La convergencia es menor en 2007–2019 que en 1990–2006 (HB4).

### A: composición frente a repricing
`G(a,b)` = media del log del múltiplo de las empresas del mes `b` valoradas con el modelo del mes `a`;
descomposición simétrica; 4 anclas (1990-06, 2000-06, 2010-06, 2019-06), todos los meses.
- Burbuja puntocom: el repricing supera a la composición en el 86–92 % de los meses 1998–2000 (HA4).
- 2010→2015–19: el repricing explica más de la mitad del aumento en el 95–100 % de los meses (HA5).
- Repricing acumulado de 2018–19 positivo frente a las tres anclas anteriores (HA6). Pendiente: descomposición por categoría de variable.

### D: error por subgrupos frente a OLS (`results/d_subgrupos_20261229/`)
OLS de 10 variables reentrenado en local (cubre el 47 % de las empresas-mes).
- El GBM gana en el 99–100 % de las celdas (HD1); más error con pérdidas (HD2) y en pequeñas (HD3).
- **Rechazada (HD4):** la ventaja del GBM es *menor* con I+D alto.
- El 37–39 % de las pequeñas tiene |ε| > 50 % frente a ~20 % de las grandes: el botón «qué debería cambiar» es menos fiable justo ahí.

### C: auditoría del modelo ante «amortizar deuda con caja» (`results/c_auditoria_20261229/`)
~330 empresas-mes por múltiplo. En promedio el valor del capital predicho no cambia (±0,2 %: el modelo
respeta Modigliani–Miller), con dispersión del 15–25 % de empresas con cambios > 10 % (HC2 rechazada).
Mover un solo ratio de deuda no cambia nada (el modelo no lo usa; hay muchos ratios redundantes).
Sin patrón de estrés (HC4 rechazada). **No se puede distinguir costes de insolvencia de correlación espuria.**

## 3. Lo que no se puede concluir todavía
- Conclusiones finales de B y de la tesis: esperan a los datos con empresas deslistadas.
- Una semilla (robustez en marcha, ver fase 6).
- «Fundamentales» son las 97 variables de entrada, algunas de mercado (momentum, beta).
- Los retornos son brutos, sin costes ni estrategia.

## 4. Fase 6 (en marcha)
5 semillas en A y B → A por categoría de variable → calidad del desajuste según su explicación → comprobar
si existe en local la variante E2 antes de lanzarla (por ahora, en `data/predictions/` solo están `e6_gbm_tuned`,
`e6_gbm_tuned_5s` y `replication`).

## 5. Cómo reproducir
`.venv/Scripts/python.exe -X utf8 -m relval.explain.fullrun --workers 13` (reanudable);
`scripts/analyze_ab.py`, `scripts/ols_bench.py`, `scripts/analyze_d.py`, `scripts/audit_c.py`, `scripts/analyze_c.py`.
