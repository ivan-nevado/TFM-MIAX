# D: error del GBM ajustado (M6a) frente al OLS por subgrupos (29 dic 2026)

Hipótesis escritas antes de calcular: `docs/experiments/pilotos_A_B_hipotesis.md` (adición fechada «D»).
Código: `scripts/ols_bench.py` (reentrena el OLS `OLSLOG_BL_*`, mismo reparto en bloques y semilla),
`scripts/analyze_d.py`. Métrica: mediana del error absoluto en logs (MdAE). Una semilla; muestra de
supervivientes. Archivos: `D_subgrupos.csv`, `D_cobertura.csv`.

**Muestra común:** el OLS necesita las 10 variables completas, así que solo predice el **47 %** de las
empresas-mes (197.268 de 421.392). Es una submuestra con datos más completos, probablemente más fácil:
los errores de abajo no se pueden leer como los de toda la muestra.

| | P/VC | EV/Activos | EV/Ventas |
|---|---|---|---|
| MdAE GBM | 0,298 | 0,230 | 0,239 |
| MdAE OLS | 0,436 | 0,344 | 0,428 |
| Ventaja del GBM (1 − GBM/OLS) | 31 % | 33 % | 44 % |
| % empresas-mes con \|ε\| > 50 % | 28 % | 27 % | 29 % |

## Hipótesis
- **HD1 (GBM mejor que OLS en ≥ 90 % de celdas): confirmada.** 99,2 % / 100 % / 100 %. Excepciones: P/VC en el tercil 3 de estilo (B/M medio; OLS mejor, −13 %) y la ventaja casi nula en energía y petróleo (P/VC 6 %, EV/Activos 7 %).
- **HD2 (más error con pérdidas): confirmada.** MdAE 0,455 frente a 0,275 (P/VC), 0,305 / 0,217, 0,327 / 0,224.
- **HD3 (más error en pequeñas): confirmada.** Q1 0,353 frente a Q5 0,263 (P/VC); 0,269 / 0,198; 0,283 / 0,204.
- **HD4 (ventaja relativa mayor con I+D alto): rechazada**, y en sentido contrario: la ventaja es la *menor* en I+D alto (P/VC 24 % frente a 30 % con I+D bajo; EV/Activos 26 % frente a 33 %; EV/Ventas 34 % frente a 42 %).

## Otras lecturas (descriptivas, no hipótesis)
- La ventaja del GBM sobre el OLS crece con la década (P/VC 25 % en los 90, 30 % en los 2000 y 34 % en los 2010).
- Es menor en energía, telecomunicaciones y en empresas cuyo SHAP lo dominan «tamaño», «industria» o «financial_soundness»; mayor en finanzas y cuando manda la rentabilidad.
- El error es muy desigual: el 37–39 % de las empresas pequeñas (Q1) tiene \|ε\| > 50 %, frente al 19–20 % de las grandes. El botón «qué debería cambiar» (cobertura baja con \|ε\| > 50 %) es por tanto menos fiable justo donde más se necesita (pequeñas, pérdidas).

## Cautelas
- Muestra común del 47 % (OLS con datos completos); OLS de 10 variables es un listón bajo.
- Comparar por «categoría» se ha hecho agrupando las empresas por la categoría SHAP dominante del GBM, no con atribuciones del OLS (que no tiene SHAP): es una descripción de en qué tipo de empresas falla cada modelo, no una comparación de lo que usa cada uno.
- Una semilla. Supervivientes.
