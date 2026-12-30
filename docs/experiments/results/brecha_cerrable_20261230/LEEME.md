# Brecha cerrable (30 dic 2026)

Hipótesis HG1–HG3 fijadas antes de calcular (`pilotos_A_B_hipotesis.md`). Búsqueda de «qué debería cambiar» (4 palancas,
rangos plausibles del grupo) sobre 150 meses al azar de 1990–2018 × 20 empresas (semilla 11): 2.934 empresas-mes por múltiplo
con datos a 12 meses, 0 errores en 9.000 búsquedas. M6a, semilla 20230301, supervivientes. **Cerrable** = alguna palanca o
combinación dentro de rangos iguala el valor de mercado. **Convergencia** (12 m) = `−signo(e_t)·Δe`, separada en precio,
fundamentales y repricing. Diferencias no cerrables − cerrables con control por tercil de `|e_t|`; IC95 bootstrap.
Código: `scripts/gap_closable.py`, `scripts/analyze_gap.py`. Tablas: `brecha_cerrable.csv`, `cerrables_por_tamano_brecha.csv`.

| | P/VC | EV/Activos | EV/Ventas |
|---|---|---|---|
| % cerrables, error pequeño (\|ε\| ≤ 20 %) | 90 % | 91 % | 96 % |
| % cerrables, error grande (\|ε\| > 50 %) | 21 % | 26 % | 37 % |
| Convergencia: no cerrables − cerrables | −0,041 [−0,077; −0,003] | −0,021 [−0,050; +0,006] | −0,088 [−0,140; −0,039] |
| …por precio | +0,056 [+0,010; +0,099] | +0,039 [+0,013; +0,069] | −0,023 [−0,066; +0,026] |
| …por fundamentales | −0,104 [−0,132; −0,081] | −0,061 [−0,082; −0,038] | −0,047 [−0,077; −0,015] |

- **HG1 (sanidad): confirmada.** Las brechas grandes se cierran mucho menos.
- **HG2: rechazada.** Las no cerrables **no** convergen más; convergen algo *menos* (IC excluye 0 en P/VC y EV/Ventas, en el sentido contrario al previsto).
- **HG3: confirmada.** El componente de fundamentales es menor en las no cerrables en los 3 múltiplos (IC95 excluyen 0).
- Hallazgo no previsto: en P/VC y EV/Activos las no cerrables corrigen **más por precio** (+0,04 a +0,06), pero pierden más por fundamentales, y el total es algo menor.

## Lectura
Una brecha que el modelo no puede explicar con cuentas plausibles no es un «desajuste puro» que el precio corrija más: se corrige más por precio y menos por mejora de fundamentales, con menor corrección total. Las brechas cerrables son aquellas en que los fundamentales se mueven hacia lo que el precio ya descontaba (el precio estaba «anticipando» una mejora plausible). No se puede usar «no cerrable» como filtro de desajuste informativo.

## Cautelas
Muestra de 2.934 por múltiplo (IC amplios; las muestras no cerrables son 0,9–1,1 mil); «cerrable» depende de los rangos plausibles elegidos (caja mínima P25 del grupo, topes ±10 pp de margen, ±25 % de ventas, ±50 % de capital circulante); solo 4 palancas; una semilla; supervivientes.
