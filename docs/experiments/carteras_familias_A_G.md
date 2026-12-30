# Carteras: las siete familias A-G

Estado a 30 de diciembre de 2026. Periodo 1990-2019. **Todos los resultados son preliminares**: faltan las empresas
deslistadas, las cuentas son las reexpresadas y ya se habían calculado 702 especificaciones sobre estos mismos meses.
No se ha usado la muestra reservada 2020-2025 ni se ha modificado ningún resultado congelado.

## 1. Lo esencial

1. **Las siete familias están cubiertas.** A-E tienen carteras, F tiene un filtro y una descripción, y G es una interpretación de las posiciones, no una cartera.
2. **Ninguno de los seis contrastes principales supera la corrección por pruebas múltiples.** Hay alfa bruto en EW, pero los costes se lo llevan casi todo en las carteras largo-corto.
3. **Lo más favorable es la ventaja sobre Traditional Value**: +0,21 % al mes en EW y +0,25 % en VW (p corregida 0,12 y 0,10). Es un indicio, no una prueba.
4. **Promediar semillas antes de ordenar es la mejora más clara** (t de 8,0 y 9,6). Reduce la rotación un 27-31 %; casi todo el beneficio es ahorro de costes.
5. **Restablecer los pesos en EW gana a dejarlos fluctuar por razones que no son un error de cálculo.** Al fluctuar, la cartera se carga de las empresas que ya subieron. El sesgo de supervivencia probablemente infla la diferencia, y sin las deslistadas no se puede medir cuánto.
6. **SHAP distingue a la IA de Traditional Value.** Las empresas que solo compra Traditional Value son baratas, pero el modelo atribuye casi todo su descuento a su baja rentabilidad.

## 2. Cómo leer los resultados

- **Alfa**: exceso mensual en % respecto a los seis factores FF6. El t usa Newey-West con 3 retardos. 359 meses, de febrero de 1990 a diciembre de 2019.
- **Neto**: se restan 25 pb por cada dólar negociado. No incluye el coste de tomar acciones prestadas.
- **EW / VW**: mismo peso por empresa / peso según capitalización.
- **Rotación**: dólares negociados al mes por dólar de capital, sumando los dos lados.
- **Contraste**: uno de los 34 fijados antes de calcular. Todo lo demás es **descriptivo**: su t no está corregido y no sirve para elegir carteras.

> **Nombres.** Las letras A-G son familias. La especificación v3 también usa letras para sus políticas (A, B, C, D…). Para evitar
> confusiones, aquí las políticas se nombran con palabras; el código de la especificación aparece en la tabla de la sección 3.

Tabla con todas las carteras, en bruto y en neto: [`tabla_consolidada.md`](results/carteras_v3_analisis_20261230/tabla_consolidada.md)
(744 filas en el [CSV](results/carteras_v3_analisis_20261230/tabla_consolidada.csv)).

## 3. Reglas comunes

**Señal.** El modelo predice el logaritmo de tres múltiplos (M/B, V/A y V/S). De cada predicción sale un valor estimado del capital y
un error ε = valor estimado / valor de mercado − 1. Un ε alto significa «barata según el modelo».

**Dos motores.**

| | Catálogo congelado (12-12-2026) | Motor v3 (30-12-2026) |
|---|---|---|
| Qué contiene | 702 especificaciones | 9 políticas, señal de 4 y de 6 modelos y Traditional Value |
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
| Valoración | D | Al dejar de estar barata en al menos 2 de 3 múltiplos | Fluctúan, con límites |
| Valoración con revisión anual | D12 | Como la anterior y, cada 12 meses, debe seguir en el quintil | Fluctúan, con límites |
| Valoración con filtro de confianza | DK | Como valoración, sin comprar el tercio con más desacuerdo entre modelos | Fluctúan, con límites |
| Auxiliar: mensual con N de valoración | A_N | Como mensual, con tantas empresas como valoración | Se restablecen |
| Auxiliar: valoración con pesos restablecidos | D_R | Como valoración | Se restablecen |

Las dos auxiliares existen solo para separar mecanismos. Regla completa: [especificación](carteras_v3_especificacion_20261230.md).

## 4. Familia por familia

| Familia | Implementado | Falta |
|---|---|---|
| A. ML Value original | 522 especificaciones congeladas | Repetirla con el tratamiento causal de los datos de la v3 |
| B. Traditional Value | Referencias del paper por múltiplo; señal combinada con todas las políticas v3 salvo el filtro | Mediana de mercado por múltiplo individual en la v3 |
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

### B. Traditional Value
**Reglas.** Las de la IA, pero el múltiplo «justo» no sale de un modelo. En la v3 es la mediana de todas las empresas ese mes; en el catálogo son las referencias del
paper: mediana del sector (IND), regresión de Bhojraj y Lee (BL) y la descomposición de Rhodes-Kropf y otros (RRV).

| Largo-corto, neto | EW | t | VW | t |
|---|---|---|---|---|
| Mensual | −0,07 | −0,73 | −0,03 | −0,25 |
| Banda 20/40 | −0,26 | −2,59 | −0,14 | −1,23 |
| Valoración | −0,24 | −2,35 | −0,17 | −1,44 |
| Referencias del paper (14 carteras) | −0,35 a 0,06 | −3,4 a 0,3 | −0,39 a −0,07 | −2,1 a −0,3 |

**Lectura.** Comprar barato sin más no da alfa en este periodo. La comparación con la IA está en la sección 5.4.

### C. ML Multi-Multiple Value
**Reglas.** Combina los tres múltiplos para que una empresa no parezca barata por un solo denominador. En el catálogo se combinan las señales de un mismo modelo;
en la v3, S es la media de los percentiles, con un mínimo de dos múltiplos.
**Resultados.** Catálogo (GBM del paper y M6a): alfa bruto EW de 0,34 y 0,39, neto de 0,02 y 0,11; VW neto de −0,19 y −0,11.
**Lectura.** Los múltiplos son la fuente con más diversidad (sección 5.1), pero combinarlos añade poco: +0,03 EW y +0,02 VW netos, no significativo.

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

- **Señala empresas difíciles, no predicciones peores.** Son más pequeñas, con más pérdidas y errores mayores, pero su error se cierra al mismo ritmo.
- **El filtro retrasa más que excluye.** Descarta el 36-43 % de las candidatas, pero la cartera solo pierde un 11-13 % de empresas: muchas entran cuando baja la duda. Al final, el peso con mucha duda pasa solo del 32 al 26 % en los largos y del 40 al 33 % en los cortos (EW).
- **Descriptivo, sin valor de selección.** En EW, el alfa bruto largo-corto es 0,30 con poca duda, 0,30 con duda media y −0,12 con mucha. En VW no hay patrón (0,11; 0,29; 0,06). Con mucha duda suben más **tanto** las compradas **como** las vendidas en corto (EW: +0,43 y +0,55). Eso encaja con un tipo de empresa muy expuesto al sesgo de supervivencia, no con falta de fiabilidad del modelo.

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

- **Lo que la IA añade: buenas empresas a precio normal.** Las que solo compra la IA cotizan casi como la media, pero su rentabilidad justificaría un múltiplo mayor.
- **Lo que la IA evita: baratas con motivo.** En las que solo compra Traditional Value, el modelo considera merecido casi todo el descuento.
- **Los cortos no son malas empresas.** Según el modelo son mejores que la media, pero su múltiplo va mucho más allá de lo que el modelo justifica.
- **Dominan la rentabilidad y el crecimiento.** Tamaño, sector, dividendo y beta apenas cuentan.

**Cómo se cierra el desajuste entre la compra y la venta** (2.393 ventas de largos y 3.348 cierres de cortos, 13 meses de mediana):

| | Cambio del múltiplo observado | Cambio del múltiplo estimado | Parte que cierra el múltiplo observado |
|---|---|---|---|
| Largos | +0,20 | −0,27 | 42 % |
| Cortos | −0,33 | +0,21 | 61 % |

En los largos, **más de la mitad de la «corrección» no es que el mercado dé la razón al modelo, sino que el modelo rebaja su estimación** porque empeoran la rentabilidad (−0,15) y el crecimiento (−0,07).
En los cortos, el M/B relativo cae 0,41, pero la capitalización relativa solo 0,07: sobre todo crece el valor contable. Ayuda a entender por qué vender al desaparecer el desajuste no genera más alfa.

**Límites.** SHAP explica el GBM del paper con una semilla, no el conjunto. Su desajuste tiene una correlación de 0,93-0,95 con el del conjunto y el mismo signo en el 92-93 % de las posiciones. La suma de SHAP
reproduce la predicción (error máximo 1e-6 en 387.436 empresas-mes por múltiplo). SHAP describe el modelo; no demuestra causas económicas.

## 5. Los cuatro resultados que más importan

### 5.1 Ensemble: por qué ayuda
Escalera con la política mensual. Cada nivel promedia una fuente más **antes** de ordenar las empresas.

| Nivel | Rango estable de un mes a otro | Rotación EW | Neto EW | Rotación VW | Neto VW |
|---|---|---|---|---|---|
| Una semilla, un modelo, un múltiplo | 0,85 | 1,26 | −0,02 | 1,24 | −0,10 |
| + cinco semillas | 0,92 | 0,92 | 0,05 | 0,86 | 0,02 |
| + cuatro modelos | 0,94 | 0,85 | 0,08 | 0,77 | 0,05 |
| + tres múltiplos | 0,94 | 0,84 | 0,11 | 0,76 | 0,07 |
| **Total** | | **−33 %** | **+0,13** (t 4,6) | **−39 %** | **+0,17** (t 4,2) |

- **En bruto, la mejora total no es significativa** (+0,03 y +0,05; t 1,0 y 1,2). El beneficio viene de no operar por ruido.
- **Semillas:** la mitad de la mejora en EW y el 70 % en VW. Dos semillas del mismo modelo solo coinciden en el 66 % del quintil barato (intersección sobre unión).
- **Modelos:** se parecen mucho (correlación 0,94) y añaden poco.
- **Múltiplos:** son los más distintos (0,83), pero su aportación no es significativa.

Solo el paso de las semillas era un contraste. El resto es descriptivo. Aun con toda la mejora, el alfa neto no se distingue de cero.

### 5.2 Banda 20/40
Se compra en el 20 % más barato y se vende al salir del 40 %. La sustitución mensual en los largos EW baja del 18,9 al 5,3 % y la permanencia media al vender sube de 5 a 17 meses.
Frente a la mensual: −0,09 EW (t −1,33) y +0,07 VW (t 1,04), no significativo. En VW es la política largo-corto con mayor alfa neto no auxiliar (0,14; t 1,37), pero tampoco se distingue de cero.
El bruto se conserva mejor en VW (0,26 → 0,20) que en EW (0,32 → 0,10); la sección 6 explica la razón.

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

### 5.4 Comparación con Traditional Value

| IA − Traditional Value, neto | EW | t | VW | t |
|---|---|---|---|---|
| Valoración, largo-corto (**contraste principal**) | +0,21 | 2,25 | +0,25 | 2,41 |
| Valoración, solo largo (contraste secundario) | +0,11 | 1,72 | +0,10 | 1,46 |

- **A favor:** resiste costes de 10 y 50 pb, el factor de reversión y los seis modelos (0,19 a 0,26).
- **En contra:** p corregida de 0,12 y 0,10. Baja a 0,14 y 0,17 si la señal se retrasa un mes. En 2010-2019 desaparece (−0,04 y 0,06).
- **Matiz importante:** gran parte de la diferencia es que Traditional Value pierde (−0,24 y −0,17), no que la IA gane (−0,03 y 0,08).
- **Solo largo:** la cartera de valoración bate al mercado en EW (+0,20; q 0,03), pero no al conjunto de empresas elegibles (+0,05; t 1,0). El exceso viene de la muestra, no de la selección.

## 6. Por qué restablecer los pesos gana a dejarlos fluctuar en EW

Se comparan **las mismas empresas** de la política de valoración, en bruto y sin límites, cambiando solo los pesos. La diferencia largo-corto es de 0,21 % al mes (t 2,7), o 0,28 de alfa (t 4,2).

| Los pesos se restablecen… | Alfa EW | t | Alfa VW | t |
|---|---|---|---|---|
| Cada mes | 0,31 | 3,45 | 0,07 | 0,52 |
| Cada mes, con un mes de retraso | 0,31 | 3,42 | 0,06 | 0,53 |
| Cada 3 meses | 0,30 | 3,40 | 0,07 | 0,56 |
| Cada 12 meses | 0,21 | 2,51 | 0,08 | 0,63 |
| Nunca | 0,03 | 0,35 | 0,10 | 0,86 |

### 6.1 ¿Es un error? No se ha encontrado ninguno
- Dos cálculos independientes del motor dan el mismo resultado (0,31 y 0,03).
- No depende de datos sospechosos. Queda entre 0,20 y 0,28 (t ≥ 3,6) sin retornos imputados, sin movimientos de más del 100 %, sin rebotes de precio, sin capitalizaciones discordantes, recortando extremos y sin el tercio de empresas más pequeñas.
- **No es ruido de precios ni reversión a un mes.** Si lo fuera, restablecer con un mes de retraso lo eliminaría, y no cambia nada. Añadir el factor de reversión tampoco (0,29). Esto descarta una de las hipótesis del primer informe.

### 6.2 El mecanismo financiero
Una cartera EW que fluctúa deja de ser EW: con los meses se concentra en las que más han subido. Restablecer hace lo contrario.

- **En los largos**, da más peso a las que han caído desde la compra, que después rebotaron. Las que habían perdido más del 50 % son el 5 % de los nombres y aportan 0,09 de los 0,16 puntos del lado largo.
- **En los cortos**, reduce las que han subido. Al fluctuar, las caras que siguen subiendo pesan cada vez más, justo donde se pierde. Más de la mitad del efecto de los noventa viene de aquí.
- **El momentum explica la mayor parte.** El retorno de los meses 2 a 12 aporta unos 0,18 de los 0,21 puntos, sumando los dos lados; el tamaño, 0,02. El factor UMD no lo recoge porque la exposición es casi igual en los largos y en los cortos y se anula al restarlos.
- **No es mérito de la IA.** Con Traditional Value la diferencia de alfa es parecida (0,22 frente a 0,28). Con todas las empresas elegibles, solo 0,05.
- **En VW no aparece**, porque los pesos por capitalización ya se mueven con los precios.
- **Se ha ido reduciendo:** 0,45 % al mes en los noventa (t 3,0), 0,11 en los 2000 (t 0,7) y 0,08 en los 2010 (t 1,4).

### 6.3 El sesgo de supervivencia: probable, sin medir
El mayor beneficio está en las empresas hundidas que se recuperaron. Las que se hundieron y quebraron no están en la muestra, así que el sesgo empuja a favor de restablecer.

- **Simulación** con retornos sin ninguna ventaja y un 3 % anual de desapariciones. Sin quiebras, la diferencia es 0,00. Mirando solo a las supervivientes, +0,04; con todas, −0,05. El sesgo sería de unos 0,09 puntos **por lado**, y en largo-corto se compensa en parte. Es un orden de magnitud: depende de los supuestos.
- **¿Podría explicarlo todo?** Haría falta que cada mes quebrara cerca del 9 % de las posiciones que ya habían perdido más de la mitad. No parece verosímil. Para borrar solo lo que aportan esas empresas en los largos bastaría un 3 % mensual (30 % anual), todavía alto pero menos descartable en una crisis.

### 6.4 Conclusión

| Explicación | Veredicto | Por qué |
|---|---|---|
| Error de implementación | No se ha encontrado | Tres cálculos coinciden y seis filtros de datos no lo cambian |
| Ruido o reversión a un mes | Descartada | Con un mes de retraso, igual |
| Concentración en ganadoras | Explicación principal | Explica la mayor parte de la diferencia, con IA y con Traditional Value |
| Supervivencia | Abierta | Va en la dirección que infla el resultado; no se puede medir sin las deslistadas |

**La cartera auxiliar no es una ganadora.** Valoración con pesos restablecidos da 0,23 neto en EW (t 2,57), pero se creó para medir un mecanismo, su t no está corregido y en VW se queda en 0,07 (t 0,72).
Elegirla ahora sería selección retrospectiva. Si el equipo quiere estudiarla, debe fijarse por escrito antes de añadir las deslistadas y contrastarse con los datos nuevos.

## 7. Los cuatro contrastes añadidos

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

**Prueba más exigente.** Con Holm sobre los 34 a la vez siguen por debajo del 5 % las semillas (EW y VW), los pesos fluctuantes en EW (0,006) y el criterio de venta en EW (0,040). «Solo largo − mercado» deja de serlo (0,15).
Ninguna corrección tiene en cuenta las 702 especificaciones anteriores. Por eso son contrastes **preespecificados, no confirmatorios**.
Detalle: [`contrastes_anadidos.csv`](results/carteras_v3_analisis_20261230/contrastes_anadidos.csv) y [`contrastes_34_en_una_familia.csv`](results/carteras_v3_analisis_20261230/contrastes_34_en_una_familia.csv).

## 8. Limitaciones y siguientes pasos

1. **Empresas deslistadas.** Es lo que más puede cambiar los resultados, sobre todo EW, empresas pequeñas y pesos restablecidos. Al incorporarlas habría que repetir la v3 **sin tocar sus reglas** y comparar antes y después.
2. **Cuentas reexpresadas.** El modelo usa datos contables corregidos más tarde, que un inversor no tenía. También afecta a la lectura SHAP.
3. **Costes.** 25 pb iguales para todas las empresas y sin coste de préstamo favorecen a las pequeñas y a los cortos.
4. **Muestra reservada 2020-2025.** Sin usar. Antes de abrirla hay que fijar por escrito qué cartera se evalúa.

**Para decidir en la revisión:** qué cartera se declara principal antes de tener las deslistadas, y si interesa Traditional Value por múltiplo individual con el motor v3.

## 9. Reproducir

| Qué | Dónde |
|---|---|
| Motor, contrastes y análisis | `ml/src/relval/portfolios_v3/` (`engine.py`, `run.py`, `analysis.py`) |
| Resultados de la v3 | [`results/carteras_v3_20261230/`](results/carteras_v3_20261230/README.md) |
| Tablas de este documento | [`results/carteras_v3_analisis_20261230/`](results/carteras_v3_analisis_20261230/README.md) |
| Catálogo congelado | [`results/portfolios_design_20261212/`](results/portfolios_design_20261212/README.md) |

Cada parte tarda alrededor de un minuto: `python -m relval.portfolios_v3.analysis --part table --out <carpeta>` (también `ensemble`, `confidence`, `weights` y `shap`).
Hacen falta los datos con licencia, que no están en el repositorio.
