# A por categoría de variable (29 dic 2026)

Hipótesis HK1–HK4 fijadas antes de calcular (`pilotos_A_B_hipotesis.md`, adición «A por categoría» y su nota).
Método: reparto **exacto** con TreeSHAP del cambio de A en composición y repricing por categoría (más un término
`base`). Meses calculados: todos los junios, 1998–2000 y 2015–2019 (el SHAP sobre todas las empresas es lento).
Código: `ml/src/relval/explain/fullcat.py`, `scripts/analyze_cat.py`. Semilla 20230301, supervivientes.
Archivos: `puntocom_vs_1990.csv`, `2019_vs_2010.csv`, `base_puntocom.csv`, `base_2019.csv`.
Es una atribución del modelo, no el efecto causal de cada categoría.

## Hipótesis
- **HK1 (identidad): confirmada**, error máximo 2,5e-14 en todos los meses y anclas.
- **HK2 (dos categorías suman > 50 % del |repricing| por categoría, 2019 vs 2010): confirmada** (79 %, 51 %, 71 %; EV/Activos justo).
- **HK3 (misma categoría principal en la puntocom en ≥ 2 de 3): confirmada**: Rentabilidad (P/VC y EV/Activos) y Crecimiento (EV/Ventas), con valores pequeños (+0,02–0,03).
- **HK4 (categoría principal distinta en 2019 vs 2010): confirmada según la regla (Payout, Solidez financiera, Liquidez), pero vacía**: esas «categorías principales» tienen un repricing positivo ≈ 0; la regla elegía el máximo positivo cuando casi todas son negativas.

## Lectura (lo importante)
**El repricing es sobre todo el término `base`, no las categorías.**
| | Repricing total | Término base | Suma de categorías |
|---|---|---|---|
| Puntocom 1998–2000 vs 1990 (P/VC, EV/A, EV/V) | 0,157 / 0,153 / 0,169 | 0,151 / 0,131 / 0,264 | +0,006 / +0,022 / −0,095 |
| 2019 vs 2010 | 0,271 / 0,207 / 0,229 | 0,404 / 0,238 / 0,400 | −0,132 / −0,032 / −0,171 |

- El mercado pagó más por todo (el nivel medio de la valoración del modelo subió) y **no** una prima mayor por una categoría concreta.
- En 2019 frente a 2010 las categorías suman repricing **negativo**: el modelo paga *menos* por unidad de crecimiento (−0,02 a −0,04) y rentabilidad (hasta −0,07 en EV/Ventas) que en 2010, compensado por un nivel base mucho más alto.
- La composición por categoría es pequeña y positiva en crecimiento y rentabilidad (empresas de 2019 con más crecimiento y rentabilidad: +0,03 a +0,07).
- En EV/Ventas la categoría «eficiencia» aporta composición positiva (+0,05 a +0,07) y repricing negativo (−0,03 a −0,05), de signo opuesto.

## Cautelas
- El `base` de SHAP es la media del modelo del mes: un «nivel» mide el desplazamiento de toda la sección cruzada, y depende de cómo se reparte entre `base` y variables.
- La hipótesis de intangibles (Lev y Srivastava) solo se contrasta de forma indirecta; esto no la prueba.
- Una semilla, supervivientes. HK4 se anota como cumplida solo según la regla escrita.
