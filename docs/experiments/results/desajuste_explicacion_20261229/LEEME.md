# Calidad del desajuste según su explicación (29 dic 2026)

Hipótesis HQ1–HQ2 fijadas antes de calcular (`pilotos_A_B_hipotesis.md`). Código: `scripts/analyze_quality.py`.
«Explicación» = categoría con mayor |SHAP| de la predicción. Terciles de `e_t` dentro de cada mes y categoría
(T1 = más baratas frente al modelo). Horizonte 12 meses, NW 12 retardos. Supervivientes, una semilla, retornos
brutos. Tabla completa: `desajuste_por_explicacion.csv`.

- **HQ1 (diferencial de retorno mayor con Rentabilidad que con Crecimiento, ≥ 2 de 3): cumple la regla** (P/VC +4,2 frente a −0,3 pp; EV/Activos +5,5 frente a +0,6 pp; en EV/Ventas al revés, +3,5 frente a +6,2 pp). **Pero ninguna de estas cifras es significativa** (|t| < 2,3; la de Rentabilidad en EV/Activos t = 2,3 y la de Solidez/Solvencia en EV/Activos t = 2,4): la regla se cumple por signos, no hay evidencia firme de que la explicación cambie el retorno del desajuste.
- **HQ2 (`Δe` de T1 mayor en Crecimiento que en Rentabilidad, ≥ 2 de 3): confirmada en los 3** (0,249 frente a 0,203; 0,273 frente a 0,164; 0,262 frente a 0,174; todos con t > 9). Los desajustes de las empresas dominadas por crecimiento se corrigen más (en 12 meses), no solo en retorno.

**Lectura:** la corrección del residuo sí depende de qué explique la predicción (más en crecimiento); el retorno que acompaña a esa corrección no se distingue de forma fiable entre categorías con esta muestra. Con deslistadas y más semillas podría cambiar.

Cautelas: categorías dominantes muy desiguales en tamaño (Rentabilidad domina 180–280 mil empresas-mes; otras < 5 mil); `ret_h` bruto, sin costes; no es una estrategia; supervivientes.
