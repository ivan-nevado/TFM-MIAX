# Carteras: las siete familias A-G

Estado a 30 de diciembre de 2026. Periodo 1990-2019. **Todos los resultados son preliminares**: faltan las empresas
deslistadas, las cuentas son las reexpresadas y ya se habían calculado 702 especificaciones sobre estos mismos meses.
No se ha usado la muestra reservada 2020-2025 ni se ha modificado ningún resultado congelado.

## 1. Lo esencial

### Papel de cada cartera

| Papel | Elección |
|---|---|
| Señal principal | **ML Ensemble Value**: cuatro modelos, tres múltiplos |
| Referencia académica | ML Value original: GBM del paper |
| Benchmark financiero | Traditional Value: M/B, V/A, V/S y combinado |
| Gestión de referencia | Mensual |
| Alternativas de gestión | Banda 20/40 y basada en valoración |

La elección responde a los objetivos económicos del TFM, no al alfa histórico. Aun así, se hizo después de ver resultados, así que no es una prueba confirmatoria.

### Conclusiones

1. **No hay evidencia estadística de que la IA bata a Traditional Value con gestión mensual.** La diferencia de alfa es positiva en 7 de 8 comparaciones, pero ninguna supera la corrección (la menor p corregida es 0,33).
2. **Con la banda 20/40 y la valoración, la diferencia es positiva en las 16 comparaciones**, tampoco significativa tras corregir. En parte se debe a que Traditional Value empeora.
3. **Combinar múltiplos no aporta una mejora detectable**, ni con IA ni sin ella.
4. **Las alternativas de gestión reducen la rotación hasta un 75 %**, pero no mejoran de forma significativa a la mensual.
5. **Promediar semillas antes de ordenar es la mejora más clara** (t de 8,0 y 9,6): menos rotación y menos costes.
6. **El sesgo de supervivencia no se ha medido.** Cualquier conclusión puede cambiar al añadir las empresas deslistadas.

### Tres niveles de afirmación

- **Evidencia**: lo que se ha medido en estos datos.
- **Interpretación**: la lectura económica que nos parece más razonable. Otras son posibles.
- **Hipótesis**: lo que no se ha contrastado, o no se puede contrastar todavía.

## 2. Cómo leer los resultados

- **Alfa**: exceso mensual en % respecto a los seis factores FF6. El t usa Newey-West con 3 retardos. 359 meses, de febrero de 1990 a diciembre de 2019.
- **Neto**: se restan 25 pb por cada dólar negociado. No incluye el coste de tomar acciones prestadas.
- **EW / VW**: mismo peso por empresa / peso según capitalización.
- **Rotación**: dólares negociados al mes por dólar de capital, sumando los dos lados.
- **Contraste**: uno de los 60 fijados antes de calcular (34 de la v3 y 26 sobre el valor de la IA; sección 7). Todo lo demás es **descriptivo**: su t no está corregido y no sirve para elegir carteras.

> **Nombres.** Las letras A-G son familias. La especificación v3 también usa letras para sus políticas (A, B, C, D…). Para evitar
> confusiones, aquí las políticas se nombran con palabras; el código de la especificación aparece en la tabla de la sección 3.

Tabla con todas las carteras, en bruto y en neto: [`tabla_consolidada.md`](results/carteras_v3_analisis_20261230/tabla_consolidada.md)
(786 filas en el [CSV](results/carteras_v3_analisis_20261230/tabla_consolidada.csv)).

## 3. Reglas comunes

**Señal.** El modelo predice el logaritmo de tres múltiplos (M/B, V/A y V/S). De cada predicción sale un valor estimado del capital y
un error ε = valor estimado / valor de mercado − 1. Un ε alto significa «barata según el modelo».

**Dos motores.**

| | Catálogo congelado (12-12-2026) | Motor v3 (30-12-2026) |
|---|---|---|
| Qué contiene | 702 especificaciones | 9 políticas con la señal de 4 modelos, la de 6 y Traditional Value; además, las tres gestiones del núcleo por múltiplo |
| Señal | Un ε por modelo, múltiplo y semilla; se promedian los **retornos** de las cinco semillas | Se promedian las **predicciones** y después se ordena |
| Orden | Quintiles de ε con cortes NYSE, cada mes | Quintiles de S (media de los percentiles de ε en los tres múltiplos) con cortes NYSE |
| Retorno ausente | `gapfill`: se rellena con el cambio de capitalización dentro del historial | Se asigna el retorno del mercado, sin cambiar los pesos |
| Para comprar | – | Retorno y capitalización observados en el mes de decisión |
| Límites | – | 5 % por empresa y lado; exposición de cada lado entre 95 % y 105 % |

En ambos, EW exige al comprar un tamaño superior al percentil 20 del NYSE. `gapfill` tiene una limitación: para saber si un hueco está «dentro
del historial» hay que conocer meses posteriores. La v3 lo corrige.

**Políticas de la v3.** Todas compran el quintil barato y venden en corto el caro.

| Política | Código | Cuándo vende | Pesos |
|---|---|---|---|
| Mensual | A | Al salir del quintil | Se restablecen cada mes |
| Solapada 3 meses | B | A los tres meses (tres tramos) | Fluctúan |
| Trimestral | Q | Revisión en enero, abril, julio y octubre | Fluctúan entre revisiones |
| Banda 20/40 | C | Al salir del 40 % más barato | Fluctúan, con límites |
| Valoración | D | Al dejar de estar barata en al menos 2 de 3 múltiplos (en el suyo, si la señal usa uno solo) | Fluctúan, con límites |
| Valoración con revisión anual | D12 | Como la anterior y, cada 12 meses, debe seguir en el quintil | Fluctúan, con límites |
| Valoración con filtro de confianza | DK | Como valoración, sin comprar el tercio con más desacuerdo entre modelos | Fluctúan, con límites |
| Auxiliar: mensual con N de valoración | A_N | Como mensual, con tantas empresas como valoración | Se restablecen |
| Auxiliar: valoración con pesos restablecidos | D_R | Como valoración | Se restablecen |

Las dos auxiliares existen solo para separar mecanismos. Reglas completas: [especificación v3](carteras_v3_especificacion_20261230.md) y [especificación del valor de la IA](carteras_valor_ia_especificacion_20261230.md).

## 4. Familia por familia

| Familia | Implementado | Falta |
|---|---|---|
| A. ML Value original | 522 especificaciones congeladas; GBM del paper por múltiplo en la v3 | Nada esencial |
| B. Traditional Value | M/B, V/A, V/S y combinado con las tres gestiones del núcleo; referencias del paper | Nada esencial |
| C. ML Multi-Multiple | Dos modelos en el catálogo; señal S en la v3 | Nada esencial |
| D. ML Ensemble | Consenso por rango y por votos; señales de 4 y 6 modelos | Versión causal del conjunto de seis |
| E. ML Low Turnover | Horizontes y rebalanceo (catálogo); solapada, trimestral, banda, valoración (v3) | Nada esencial |
| F. ML Confidence | Filtro por desacuerdo y descripción | Una medida de confianza que no dependa del tipo de empresa |
| G. Explainable ML | Lectura SHAP de las posiciones | SHAP del conjunto de modelos (solo existe para el GBM del paper) |

Falta en todas: empresas deslistadas, cuentas tal como se publicaron y coste de los préstamos de acciones.

### A. ML Value original
**Reglas.** Un modelo y un múltiplo. Cada mes, comprar el quintil con mayor ε y vender en corto el de menor.
**Variantes.** Seis modelos × tres múltiplos × EW/VW, con tres tratamientos de retornos ausentes. Exploratorias: terciles, deciles, 50 o 100 empresas por lado,
neutral al sector, por sector, por tamaño, valor con calidad y cada lado por separado.

| Quintil 5 − quintil 1 (18 carteras por fila) | Alfa bruto | t | Rotación | Alfa neto | t |
|---|---|---|---|---|---|
| EW | 0,29 a 0,39 | 2,5 a 3,6 | 0,96 a 1,56 | −0,09 a 0,12 | −0,8 a 1,0 |
| VW | 0,10 a 0,30 | 0,7 a 2,0 | 0,97 a 1,68 | −0,29 a −0,01 | −2,2 a −0,1 |

**Lectura.** Hay señal bruta en EW y muy poca en VW. Cambiar más del 100 % del capital cada mes la consume. Las variantes con alfa neto más alto son las del tercio de
empresas más pequeñas (VW: 0,50 a 0,74), donde los costes reales y el sesgo de supervivencia pesan más. Son exploratorias.

**Con el motor v3** (GBM del paper, cinco semillas promediadas antes de ordenar, gestión mensual), el alfa neto en M/B, V/A y V/S es 0,02, 0,04 y −0,02 en EW, y 0,06, 0,00 y −0,11 en VW. Ninguno se distingue de cero.

### B. Traditional Value
**Reglas.** Las de la IA, pero el múltiplo «justo» no sale de un modelo. En la v3 es la mediana de todas las empresas ese mes; en el catálogo son las referencias del
paper: mediana del sector (IND), regresión de Bhojraj y Lee (BL) y la descomposición de Rhodes-Kropf y otros (RRV).

| Largo-corto, alfa neto (t) | M/B | V/A | V/S | Combinado |
|---|---|---|---|---|
| Mensual, EW | −0,02 (−0,2) | −0,19 (−1,6) | −0,06 (−0,5) | −0,07 (−0,7) |
| Banda 20/40, EW | −0,21 (−2,2) | −0,28 (−2,3) | −0,14 (−1,3) | −0,26 (−2,6) |
| Valoración, EW | −0,23 (−2,4) | −0,29 (−2,6) | −0,21 (−1,9) | −0,24 (−2,3) |
| Mensual, VW | 0,07 (0,6) | −0,12 (−1,1) | 0,05 (0,3) | −0,03 (−0,2) |
| Banda 20/40, VW | −0,06 (−0,6) | −0,09 (−0,9) | −0,06 (−0,5) | −0,14 (−1,2) |
| Valoración, VW | −0,10 (−1,0) | −0,13 (−1,3) | −0,12 (−1,1) | −0,17 (−1,4) |

Las referencias del paper (14 carteras del catálogo) dan un alfa neto de −0,35 a 0,06 en EW y de −0,39 a −0,07 en VW.

**Lectura.** Ordenar por un múltiplo sin más no da alfa neto positivo y significativo en este periodo. Mantener las empresas más tiempo lo empeora, sobre todo en EW. La comparación con la IA está en la sección 5.4.

### C. ML Multi-Multiple Value
**Reglas.** Combina los tres múltiplos para que una empresa no parezca barata por un solo denominador. En el catálogo se combinan las señales de un mismo modelo;
en la v3, S es la media de los percentiles, con un mínimo de dos múltiplos.
**Resultados.** Catálogo (GBM del paper y M6a): alfa bruto EW de 0,34 y 0,39, neto de 0,02 y 0,11; VW neto de −0,19 y −0,11.
**Efecto de combinar** (combinada menos media de las tres individuales, mensual, neto): con IA, +0,03 EW (t 1,2) y +0,02 VW (0,7); con Traditional Value, +0,02 (0,3) y −0,03 (−0,4). Ninguno es significativo.
**Lectura.** Los múltiplos son la fuente con más diversidad (sección 5.1), pero no se detecta que combinarlos mejore el resultado. Sirve para no depender de elegir uno.

### D. ML Ensemble Value
**Reglas.** Catálogo: consenso por rango medio de los modelos, o por votos (al menos 5 modelos de acuerdo). v3: se promedian las predicciones de semillas y modelos.
- **Cuatro modelos (principal)**: GBM del paper, GBM L1, Random Forest y CatBoost. Su configuración no se buscó en nuestros datos.
- **Seis modelos (paralelo)**: añade M6a y GBM + LASSO. Sus hiperparámetros o pesos se eligieron con meses de todo 1990-2019, así que **no se podría haber usado en su momento**.

| Mensual, largo-corto | Bruto EW | Neto EW | t | Bruto VW | Neto VW | t |
|---|---|---|---|---|---|---|
| Consenso por rango (tres múltiplos) | 0,32 a 0,39 | 0,03 a 0,12 | 0,3 a 1,1 | 0,16 a 0,22 | −0,14 a −0,06 | −1,0 a −0,4 |
| Consenso por votos (tres múltiplos) | 0,36 a 0,41 | 0,06 a 0,08 | 0,5 a 0,7 | 0,15 a 0,23 | −0,20 a −0,09 | −1,3 a −0,6 |
| v3, cuatro modelos | 0,32 | 0,11 | 0,96 | 0,26 | 0,07 | 0,62 |
| v3, seis modelos | 0,33 | 0,12 | 1,00 | 0,26 | 0,07 | 0,62 |

**Lectura.** Cuatro y seis modelos dan prácticamente lo mismo. La elección no causal de dos modelos no explica los resultados.

### E. ML Value Low Turnover
**Reglas.** Las políticas de la sección 3. En el catálogo: mantener 3, 6 o 12 meses, y rebalanceo trimestral o anual.

| Cuatro modelos, largo-corto | Bruto EW | Rotación | Neto EW | t | Bruto VW | Rotación | Neto VW | t |
|---|---|---|---|---|---|---|---|---|
| Mensual (referencia) | 0,32 | 0,84 | 0,11 | 0,96 | 0,26 | 0,76 | 0,07 | 0,62 |
| Solapada 3 meses | 0,16 | 0,45 | 0,05 | 0,45 | 0,18 | 0,42 | 0,07 | 0,69 |
| Trimestral | 0,15 | 0,47 | 0,03 | 0,28 | 0,19 | 0,43 | 0,08 | 0,77 |
| Banda 20/40 | 0,10 | 0,29 | 0,03 | 0,25 | 0,20 | 0,24 | 0,14 | 1,37 |
| Valoración | 0,03 | 0,23 | −0,03 | −0,29 | 0,13 | 0,19 | 0,08 | 0,86 |
| Valoración con revisión anual | 0,11 | 0,30 | 0,03 | 0,31 | 0,16 | 0,27 | 0,09 | 0,89 |

**Lectura.** La rotación baja hasta un 75 %. En EW el alfa bruto cae tanto o más; en VW cae menos, y por eso el neto sube algo. Ninguna política mejora de forma significativa a la mensual. En el catálogo ocurre lo mismo:
con 12 meses la rotación es 0,2 y el alfa bruto, cero.

### F. ML Confidence Value
**Reglas.** «Duda» = percentil del desacuerdo entre los cuatro modelos sobre la misma empresa y mes. El filtro impide comprar el tercio con más duda, pero no obliga a vender.

| Frente a valoración sin filtro | Alfa neto | t | q (BH) |
|---|---|---|---|
| EW | +0,02 | 0,53 | 0,77 |
| VW | −0,04 | −1,31 | 0,37 |

**Qué mide la duda** ([perfil](results/carteras_v3_analisis_20261230/confianza_perfil.csv)):

| Tercio | Desviación entre modelos | Error mediano (log) | Capitalización mediana (M$) | ROE negativo | Error corregido en 12 meses |
|---|---|---|---|---|---|
| Poca duda | 0,037 | 0,17 | 1.245 | 5 % | 38 % |
| Media | 0,056 | 0,22 | 1.156 | 12 % | 38 % |
| Mucha duda | 0,086 | 0,31 | 963 | 25 % | 38 % |

- **Evidencia:** las empresas con más duda son más pequeñas, tienen más pérdidas y errores mayores, y su error se cierra al mismo ritmo. **Interpretación:** la duda señala empresas difíciles de valorar más que predicciones poco útiles.
- **El filtro retrasa más que excluye.** Descarta el 36-43 % de las candidatas, pero la cartera solo pierde un 11-13 % de empresas: muchas entran cuando baja la duda. Al final, el peso con mucha duda pasa solo del 32 al 26 % en los largos y del 40 al 33 % en los cortos (EW).
- **Descriptivo, sin valor de selección.** En EW, el alfa bruto largo-corto es 0,30 con poca duda, 0,30 con duda media y −0,12 con mucha. En VW no hay patrón (0,11; 0,29; 0,06). Con mucha duda suben más **tanto** las compradas **como** las vendidas en corto (EW: +0,43 y +0,55). **Hipótesis sin contrastar:** podría reflejar el sesgo de supervivencia, porque son empresas con más riesgo de desaparecer.

### G. Explainable ML Value
**Qué es.** Una lectura financiera de las posiciones de la política de valoración (EW). No se han buscado carteras ni retornos con SHAP.
**Cómo.** El desajuste de cada empresa, respecto a la media del mes, se divide en dos partes:

> desajuste = múltiplo observado bajo + múltiplo estimado alto

SHAP reparte la segunda parte entre categorías de ratios. Cifras en logaritmos, media de los tres múltiplos
([detalle](results/carteras_v3_analisis_20261230/shap_posiciones.csv)).

| Posiciones | Desajuste | Múltiplo observado bajo | Múltiplo estimado alto | De él, rentabilidad |
|---|---|---|---|---|
| Largos de la IA | 0,37 | 0,39 | −0,02 | 0,01 |
| Compras nuevas | 0,39 | 0,21 | 0,18 | 0,08 |
| Cortos de la IA | −0,42 | −0,62 | 0,20 | 0,09 |
| Largos de Traditional Value | 0,26 | 0,64 | −0,38 | −0,21 |
| Solo en la IA (largos) | 0,35 | 0,05 | 0,30 | 0,19 |
| Solo en Traditional Value (largos) | 0,01 | 0,53 | −0,51 | −0,30 |

**Evidencia** (qué hace el modelo):
- Las empresas que solo compra la IA cotizan casi como la media. El modelo les estima un múltiplo mayor, sobre todo por sus ratios de rentabilidad.
- Las que solo compra Traditional Value tienen múltiplos bajos, y el modelo les estima un múltiplo casi igual de bajo.
- A los cortos el modelo les estima un múltiplo superior a la media, pero el observado es mucho mayor.
- Las categorías que más pesan son rentabilidad y crecimiento. Tamaño, sector, dividendo y beta apenas cuentan.

**Interpretación** (lectura económica):
- La IA se parece a comprar calidad a un precio normal; Traditional Value, a comprar lo barato sin preguntar por qué lo es.
- Parte de lo que compra Traditional Value podría ser barato «con motivo».

**Hipótesis no contrastadas:**
- Que las empresas descartadas por la IA sean *trampas de valor*. Habría que comprobar que rinden peor, y no se ha hecho. La comparación de carteras (sección 5.4) no da una prueba significativa.
- Que la rentabilidad **cause** el mayor múltiplo. SHAP reparte la predicción entre ratios correlacionados; no identifica causas.

**Cómo se cierra el desajuste entre la compra y la venta** (2.393 ventas de largos y 3.348 cierres de cortos, 13 meses de mediana):

| | Cambio del múltiplo observado | Cambio del múltiplo estimado | Parte que cierra el múltiplo observado |
|---|---|---|---|
| Largos | +0,20 | −0,27 | 42 % |
| Cortos | −0,33 | +0,21 | 61 % |

- **Evidencia:** en los largos, más de la mitad del cierre se debe a que el modelo rebaja su estimación, asociada a peor rentabilidad (−0,15) y crecimiento (−0,07). En los cortos, el M/B relativo cae 0,41, pero la capitalización relativa solo 0,07: el resto es contable. Son solo las posiciones que llegaron a venderse por la regla.
- **Interpretación:** que el desajuste desaparezca no significa que el mercado haya dado la razón al modelo.
- **Hipótesis:** esto podría explicar por qué mantener hasta ese momento no genera más alfa. No se ha contrastado.

**Límites.** SHAP explica el GBM del paper con una semilla, no el conjunto. Su desajuste tiene una correlación de 0,93-0,95 con el del conjunto y el mismo signo en el 92-93 % de las posiciones. La suma de SHAP
reproduce la predicción (error máximo 1e-6 en 387.436 empresas-mes por múltiplo). SHAP describe el modelo; no demuestra causas económicas.

## 5. Resultados principales

### 5.1 Ensemble: por qué ayuda
Escalera con la política mensual. Cada nivel promedia una fuente más **antes** de ordenar las empresas.

| Nivel | Rango estable de un mes a otro | Rotación EW | Neto EW | Rotación VW | Neto VW |
|---|---|---|---|---|---|
| Una semilla, un modelo, un múltiplo | 0,85 | 1,26 | −0,02 | 1,24 | −0,10 |
| + cinco semillas | 0,92 | 0,92 | 0,05 | 0,86 | 0,02 |
| + cuatro modelos | 0,94 | 0,85 | 0,08 | 0,77 | 0,05 |
| + tres múltiplos | 0,94 | 0,84 | 0,11 | 0,76 | 0,07 |
| **Total** | | **−33 %** | **+0,13** (t 4,6) | **−39 %** | **+0,17** (t 4,2) |

- **En bruto, la mejora total no es significativa** (+0,03 y +0,05; t 1,0 y 1,2). El beneficio neto procede casi todo de la menor rotación. Lo interpretamos como menos operaciones causadas por ruido del modelo.
- **Semillas:** la mitad de la mejora en EW y el 70 % en VW. Dos semillas del mismo modelo solo coinciden en el 66 % del quintil barato (intersección sobre unión).
- **Modelos:** se parecen mucho (correlación 0,94) y añaden poco.
- **Múltiplos:** son los más distintos (0,83), pero su aportación no es significativa.

Solo el paso de las semillas era un contraste. El resto es descriptivo. Aun con toda la mejora, el alfa neto no se distingue de cero.

### 5.2 Banda 20/40
Se compra en el 20 % más barato y se vende al salir del 40 %. La sustitución mensual en los largos EW baja del 18,9 al 5,3 % y la permanencia media al vender sube de 5 a 17 meses.
Frente a la mensual: −0,09 EW (t −1,33) y +0,07 VW (t 1,04), no significativo. En VW es la política largo-corto con mayor alfa neto no auxiliar (0,14; t 1,37), pero tampoco se distingue de cero.
El bruto se conserva mejor en VW (0,26 → 0,20) que en EW (0,32 → 0,10). La sección 6 analiza una posible razón.

### 5.3 Gestión basada en valoración
Es la política más cercana al value investing: mantener mientras siga barata. Es la que menos opera (4,0 % de sustitución, 22 meses de media).

| Valoración − mensual, neto | EW | t | VW | t |
|---|---|---|---|---|
| Diferencia total | −0,14 | −1,73 | +0,01 | 0,17 |
| Por número de empresas | −0,01 | −0,22 | −0,02 | −0,34 |
| Por criterio de venta | **+0,13** | 3,22 | +0,03 | 0,55 |
| Por dejar fluctuar los pesos | **−0,26** | −3,73 | +0,01 | 0,40 |

- **El criterio de venta ayuda en EW** (p corregida 0,012), sobre todo porque ahorra costes.
- **Dejar fluctuar los pesos perjudica en EW** (p corregida 0,002) y borra esa mejora.
- **El alfa está al principio.** Posiciones de 1 a 3 meses: 0,82 EW (t 3,2) y 1,08 VW (t 3,5). Después, cerca de cero. Las retenidas que la mensual ya habría vendido dan −0,09 y −0,04.

### 5.4 Qué añade la IA a Traditional Value
Cada señal se compara con su equivalente: mismo múltiplo, empresas, ponderación, gestión y costes. Solo cambia de dónde sale el múltiplo «justo»: de los modelos o de la mediana del mercado.
Los 26 contrastes se fijaron [por escrito](carteras_valor_ia_especificacion_20261230.md) y se subieron al repositorio antes de calcular.

**IA − Traditional Value, alfa neto (t):**

| | M/B | V/A | V/S | Combinado |
|---|---|---|---|---|
| **Mensual, EW** | 0,08 (0,7) | 0,31 (2,0) | 0,12 (0,9) | 0,19 (1,7) |
| **Mensual, VW** | 0,04 (0,3) | 0,15 (1,0) | −0,04 (−0,4) | 0,10 (0,9) |
| Banda 20/40, EW | 0,18 (1,7) | 0,29 (2,2) | 0,12 (1,1) | 0,28 (2,8) |
| Banda 20/40, VW | 0,21 (2,0) | 0,15 (1,1) | 0,07 (0,5) | 0,28 (2,5) |
| Valoración, EW | 0,19 (2,1) | 0,31 (2,6) | 0,14 (1,2) | 0,21 (2,3) |
| Valoración, VW | 0,21 (1,9) | 0,24 (1,9) | 0,10 (0,8) | 0,25 (2,4) |

**Los tres efectos, por separado** (alfa neto):

| Efecto | EW | t | VW | t |
|---|---|---|---|---|
| Usar IA (media de los tres múltiplos, mensual) | +0,17 | 1,6 | +0,05 | 0,5 |
| Combinar múltiplos (con IA) | +0,03 | 1,2 | +0,02 | 0,7 |
| Gestión: banda 20/40 en vez de mensual | −0,09 | −1,3 | +0,07 | 1,0 |
| Gestión: valoración en vez de mensual | −0,14 | −1,7 | +0,01 | 0,2 |

La suma es exacta: IA combinada con cada gestión menos la media de Traditional Value individual mensual. El reparto entre IA y combinar cambia algo si se combina primero (IA: +0,19 y +0,10).

**Evidencia**
- **Mensual (8 contrastes, Holm):** ninguno es significativo. La p corregida más baja es 0,33 (V/A en EW).
- **Banda y valoración (14, BH):** ninguno baja del 5 %; los tres más cercanos quedan en 0,058. Los dos de valoración combinada se contrastaron en la v3 (p corregida 0,12 y 0,10).
- **Combinar (4, Holm):** ninguno es significativo.
- **Los costes cuentan.** Con gestión mensual la IA opera más (0,84 frente a 0,53 en EW combinado). Sin costes, la diferencia combinada sube a 0,26 en EW (t 2,5) y 0,19 en VW (t 1,7).
- **La diferencia depende de una señal reciente.** Con un mes de retraso baja a 0,08 en EW y 0,03 en VW (combinada).
- **No es estable.** En 2000-2009 es 0,40 en EW y 0,52 en VW (t 2,3 y 2,5). En 2010-2019 es negativa en las ocho comparaciones, aunque ninguna es significativa.
- **Es una diferencia de alfa, no de rentabilidad media.** Ninguna diferencia de retorno medio mensual es significativa, y en V/S Traditional Value rinde más que la IA (0,26 frente a 0,14 en EW). Su alfa es menor porque está muy expuesto a empresas rentables y pequeñas (betas de 0,77 en RMW y 0,45 en SMB). En los demás casos, lo está sobre todo al factor value (HML).
- **Controlando también por la cartera de Traditional Value**, el alfa de la IA combinada es 0,16 en EW (t 1,6) y 0,09 en VW (t 0,9).

**Interpretación**
- Los signos apuntan a que la IA puede aportar información, sobre todo en V/A con EW, pero estos datos no lo demuestran.
- Con las gestiones lentas, parte de la ventaja aparece porque Traditional Value cae (de −0,07 a −0,26 en EW con la banda), no porque la IA gane.
- No rechazar no equivale a «la IA no aporta nada»: con esta muestra solo se detectan con fiabilidad diferencias de unos 0,35 % al mes o más.

**Hipótesis no contrastadas**
- Que la ventaja haya desaparecido en 2010-2019 porque el mercado sea más eficiente. También puede ser azar.
- Que las deslistadas cambien la comparación. Podría ser en cualquier sentido: si las empresas baratas y poco rentables que solo compra Traditional Value quebraron más, hoy se estaría sobrevalorando el benchmark.

Resultados: [`carteras_valor_ia_20261230/`](results/carteras_valor_ia_20261230/README.md). En solo largo, valoración con IA frente a Traditional Value da +0,11 EW (t 1,7) y +0,10 VW (t 1,5).
Esa cartera bate al mercado en EW (+0,20; q 0,03), pero no al conjunto de empresas elegibles (+0,05; t 1,0): el exceso parece venir de la muestra más que de la selección.

## 6. Por qué restablecer los pesos gana a dejarlos fluctuar en EW

Se comparan **las mismas empresas** de la política de valoración, en bruto y sin límites, cambiando solo los pesos. La diferencia largo-corto es de 0,21 % al mes (t 2,7), o 0,28 de alfa (t 4,2).

| Los pesos se restablecen… | Alfa EW | t | Alfa VW | t |
|---|---|---|---|---|
| Cada mes | 0,31 | 3,45 | 0,07 | 0,52 |
| Cada mes, con un mes de retraso | 0,31 | 3,42 | 0,06 | 0,53 |
| Cada 3 meses | 0,30 | 3,40 | 0,07 | 0,56 |
| Cada 12 meses | 0,21 | 2,51 | 0,08 | 0,63 |
| Nunca | 0,03 | 0,35 | 0,10 | 0,86 |

### 6.1 Evidencia
**Sobre posibles errores**
- Dos cálculos independientes del motor dan el mismo resultado (0,31 y 0,03).
- La diferencia sigue entre 0,20 y 0,28 (t ≥ 3,6) sin retornos imputados, sin movimientos de más del 100 %, sin rebotes de precio, sin capitalizaciones discordantes, recortando extremos y sin el tercio de empresas más pequeñas.

**Sobre el ruido de precios**
- Restablecer con un mes de retraso da el mismo alfa. Añadir el factor de reversión a corto plazo no lo reduce (0,29).

**Sobre quién recibe el peso**
- Al fluctuar, el peso se desplaza a las empresas que más han subido desde la compra. Es aritmética, no una estimación.
- En los largos, las que habían perdido más del 50 % son el 5 % de los nombres y aportan 0,09 de los 0,16 puntos de ese lado.
- En una descomposición por características, el retorno de los meses 2 a 12 recoge unos 0,18 de los 0,21 puntos (t de 2,2 y 2,3 en largos y cortos) y el tamaño, 0,02. Es descriptiva y usa los mismos datos.
- Con Traditional Value la diferencia de alfa es parecida (0,22 frente a 0,28). Con todas las empresas elegibles es 0,05. En VW no aparece.
- Se ha ido reduciendo: 0,45 % al mes en los noventa (t 3,0), 0,11 en los 2000 (t 0,7) y 0,08 en los 2010 (t 1,4).

### 6.2 Interpretación
- **Error de cálculo:** no hemos encontrado ninguno. No es lo mismo que demostrar que no existe.
- **Ruido de precios:** el que se corrige en un mes, como el rebote entre compra y venta, no parece ser la causa. Los errores que duran varios meses no quedan descartados.
- **Mecanismo financiero:** la lectura más coherente es que fluctuar equivale a apostar por las ganadoras. Eso perjudicó en los dos lados: las baratas más hundidas rebotaron y las caras que subían siguieron subiendo. Es una asociación observada en esta muestra, no una causa demostrada.
- **No parece específico de la IA**, porque ocurre también con Traditional Value.

### 6.3 Hipótesis no contrastadas
- **Por qué rebotaron las más hundidas.** Puede ser sobrerreacción del mercado, una compensación por riesgo de quiebra o que solo vemos a las que sobrevivieron. Con estos datos no se distinguen.
- **Supervivencia.** El mayor beneficio está en empresas hundidas que se recuperaron, y las que quebraron faltan en la muestra. Por eso esperamos que el sesgo favorezca a restablecer, pero **no hemos medido ni su signo ni su tamaño**.

Dos cálculos ayudan a pensar en el orden de magnitud. **No son evidencia sobre nuestros datos**, porque dependen de supuestos:
- *Simulación* con retornos sin ninguna ventaja y un 3 % anual de desapariciones: observar solo a las supervivientes añade unos 0,09 puntos por lado, que en largo-corto se compensan en parte.
- *Punto de equilibrio:* para anular toda la diferencia tendría que quebrar cada mes cerca del 9 % de las posiciones que ya habían perdido más de la mitad. Para anular solo lo que aportan esas empresas en los largos, un 3 %. La primera cifra parece muy alta; la segunda, menos en una crisis. Es un juicio, no un contraste.

### 6.4 Resumen

| Explicación | Evidencia | Estado |
|---|---|---|
| Error de implementación | Tres cálculos coinciden; seis filtros de datos no lo cambian | No encontrado |
| Ruido que se corrige en un mes | Con un mes de retraso, igual | Los datos no lo apoyan |
| Errores de precio más duraderos | Ninguna prueba | Sin contrastar |
| Concentración en ganadoras | El peso se desplaza y la descomposición lo asocia a la mayor parte de la diferencia | Interpretación más coherente |
| Supervivencia | Solo indicios y simulación | Sin contrastar hasta tener las deslistadas |

**La cartera auxiliar no es una ganadora.** Valoración con pesos restablecidos da 0,23 neto en EW (t 2,57), pero se creó para medir un mecanismo, su t no está corregido y en VW se queda en 0,07 (t 0,72).
Elegirla ahora sería selección retrospectiva. No forma parte de las carteras principales.

## 7. Recuento de contrastes

| Bloque | Contrastes | Cuándo se fijaron | Corrección |
|---|---|---|---|
| Catálogo congelado | 702 especificaciones | 12-12-2026 | Holm o BH por familia |
| v3 | 34 (30 aprobados + 4 añadidos) | Antes de calcular la v3 | Holm (6 y 10) y BH (18) |
| Valor de la IA | 26 | Antes de calcular, commit `03f4e3d` | Holm (8 y 4) y BH (14) |

Los 60 contrastes de los dos últimos bloques están en [`contrastes_60.csv`](results/carteras_v3_analisis_20261230/contrastes_60.csv).
Con Holm sobre los 60 a la vez solo quedan por debajo del 5 % el promedio de semillas (EW y VW) y el efecto de los pesos fluctuantes en EW (0,011).

**Los 26 nuevos no son todos ciegos.** El valor de seis se podía deducir de tablas ya publicadas: IA − Traditional Value combinada, mensual y banda (4), y el efecto de combinar con IA (2). Se declaró en la especificación.

### Los cuatro añadidos a la v3

El protocolo aprobado tenía 30 contrastes y se calcularon 34. Los cuatro nuevos son dos comparaciones, en EW y VW:

| Añadido | Motivo | Resultado EW | Resultado VW |
|---|---|---|---|
| Trimestral − mensual | Petición expresa de incluir el rebalanceo trimestral | −0,09 (p 0,17) | +0,01 (p 0,79) |
| Filtro de confianza − valoración | Cubrir la familia F | +0,02 (p 0,60) | −0,04 (p 0,19) |

**Cuándo.** Se escribieron en la especificación antes de calcular ningún retorno; el `manifest.json` de los resultados guarda la huella del fichero.

**Dónde.** Solo en la familia secundaria, que pasó de 14 a 18 contrastes con corrección de Benjamini-Hochberg. Las familias principal (6) y de mecanismos (10), con corrección de Holm, no cambian.

**Efecto.** Ninguna conclusión cambia al 5 %. Al añadirlos, las p corregidas de los contrastes originales con resultado relevante suben un poco:

| Contraste secundario | Con 14 | Con 18 |
|---|---|---|
| Semillas antes − después (EW y VW) | < 0,001 | < 0,001 |
| Solo largo, valoración − mercado, EW | 0,023 | 0,030 |
| Valoración con revisión anual − valoración, EW | 0,158 | 0,203 |
| Solo largo, valoración − Traditional Value, EW | 0,238 | 0,306 |

**Prueba más exigente, solo con la v3.** Con Holm sobre los 34 a la vez siguen por debajo del 5 % las semillas (EW y VW), los pesos fluctuantes en EW (0,006) y el criterio de venta en EW (0,040). «Solo largo − mercado» deja de serlo (0,15).
Ninguna corrección tiene en cuenta las 702 especificaciones anteriores. Por eso son contrastes **preespecificados, no confirmatorios**.
Detalle: [`contrastes_anadidos.csv`](results/carteras_v3_analisis_20261230/contrastes_anadidos.csv) y [`contrastes_34_en_una_familia.csv`](results/carteras_v3_analisis_20261230/contrastes_34_en_una_familia.csv).

## 8. Limitaciones y siguientes pasos

1. **Empresas deslistadas.** Es lo que más puede cambiar los resultados. Al incorporarlas se repetirán los 60 contrastes **con las mismas reglas** y se publicará el antes y el después, salga lo que salga.
2. **Cuentas reexpresadas.** El modelo usa datos contables corregidos más tarde, que un inversor no tenía. También afecta a la lectura SHAP.
3. **Costes.** 25 pb iguales para todas las empresas y sin coste de préstamo favorecen a las pequeñas y a los cortos.
4. **Muestra reservada 2020-2025.** Sin usar. Antes de abrirla hay que fijar por escrito qué cartera se evalúa.

5. **Series mensuales.** No se publican hasta confirmar las condiciones de la licencia de LSEG. `.gitignore` bloquea los ficheros `retornos_mensuales*.csv`.

## 9. Reproducir

| Qué | Dónde |
|---|---|
| Motor, contrastes y análisis | `ml/src/relval/portfolios_v3/` (`engine.py`, `run.py`, `incremental.py`, `analysis.py`) |
| Resultados de la v3 | [`results/carteras_v3_20261230/`](results/carteras_v3_20261230/README.md) |
| IA frente a Traditional Value | [`results/carteras_valor_ia_20261230/`](results/carteras_valor_ia_20261230/README.md) |
| Tablas de este documento | [`results/carteras_v3_analisis_20261230/`](results/carteras_v3_analisis_20261230/README.md) |
| Catálogo congelado | [`results/portfolios_design_20261212/`](results/portfolios_design_20261212/README.md) |

Cada parte tarda alrededor de un minuto: `python -m relval.portfolios_v3.analysis --part table --out <carpeta>` (también `ensemble`, `confidence`, `weights` y `shap`).
Hacen falta los datos con licencia, que no están en el repositorio.
