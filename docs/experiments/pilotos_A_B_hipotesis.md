# Pilotos de A y B: hipótesis y reglas de lectura (escritas antes de ejecutarlos)

Fecha: 29 de diciembre de 2026. Escrito **antes** de ejecutar ningún piloto, siguiendo la regla del
plan (`docs/experiments/plan_analisis_financiero.md`, sección 5; hoy en el historial, commit `99ca34d`).

**Estatus:** pilotos para **depurar el método**, no para sacar conclusiones. Muestra de
**supervivientes** (3 % de filas deslistadas), una sola semilla (20230301), modelo M6a. Los resultados
finales de B y las conclusiones de la tesis esperan a los datos con empresas deslistadas. Si no llegan,
se presentarán explícitamente como «muestra de supervivientes».

## Hechos medidos en la fase 0 (antes de los pilotos)

- Reentrenar un mes con 5 bloques tarda ≈10–12 s por múltiplo en 1995 (691 empresas) y ≈50–75 s en
  2019 (1.948 empresas). Los 360 meses × 3 múltiplos serían unas 10 h en un solo proceso.
- Los reentrenos reproducen las predicciones guardadas con diferencia máxima **0,0** (1995-06 y 2019-06,
  los tres múltiplos).
- Los fundamentales de LSEG son valores **reexpresados**, no *point-in-time* (documentado en
  `docs/replication/DEVIATIONS.md`): hay algo de look-ahead. Esto vale para todos los pilotos.
- Los bloques se reparten al azar cada mes: una empresa cambia de bloque de un mes a otro.

## Diseño común

- Meses de los pilotos: los **30 meses de junio** (1990-06 … 2019-06). Una cada año.
- Los tres múltiplos (P/VC, EV/Activos, EV/Ventas). Logaritmos del múltiplo, `y = ln(M real)`,
  `ŷ = ln(M predicho)`, residuo `e = y − ŷ`.
- `f_t` = modelo del mes `t`. Se evalúa de dos formas:
  - **bloque propio**: una empresa se evalúa con el modelo del bloque en el que era test en `t`
    (así `f_t(x_t)` es exactamente la predicción guardada);
  - **promedio de bloques**: para evaluar un conjunto de empresas ajenas a `t` (A), se promedian
    en logaritmos los 5 modelos.
- Nada se ajusta mirando los resultados: horizontes, anclas y cortes están fijados aquí.

## Piloto A: composición frente a repricing

**Anclas:** 1990-06, 2000-06, 2010-06, 2019-06 (cuatro, fijadas ahora).

**Descomposición** (media de logaritmos, `G(a, b) = E_{x_b}[f_a]`, media sobre las empresas del mes `b`).
Cambio desde la ancla `t0` hasta `t`:

- total = `G(t,t) − G(t0,t0)`
- composición = ½ [ (`G(t,t) − G(t,t0)`) + (`G(t0,t) − G(t0,t0)`) ]
- repricing = ½ [ (`G(t,t0) − G(t0,t0)`) + (`G(t,t) − G(t0,t)`) ]

### Comprobaciones de método (si fallan, hay un error y se arregla antes de seguir)
1. composición + repricing = total, con error < 1e-9, para todo `t`, ancla y múltiplo.
2. En `t = t0`, composición y repricing valen 0.
3. `G(t,t)` coincide con la media de las predicciones guardadas del mes `t` (diferencia < 1e-9).
4. Cambiar el signo del eje (intercambiar `t` y `t0`) cambia el signo de los tres términos.

### Hipótesis (con su regla de lectura)
- **HA1 (dot-com).** Entre la ancla 1990-06 y los junios 1998–2000, el **repricing** de P/VC y de
  EV/Ventas es **positivo y mayor en valor absoluto que la composición** en al menos 2 de los 3 años.
  *Se rechaza* si ocurre en menos de 2 de los 3 años, para cualquiera de los dos múltiplos.
- **HA2 (la última década).** Entre la ancla 2010-06 y 2019-06, el repricing explica **más de la mitad**
  del cambio total del múltiplo predicho típico (cociente repricing/total > 0,5), siempre que el total
  sea positivo, en **al menos 2 de los 3 múltiplos**. *Se rechaza* en caso contrario.
- **HA3 (robustez a la ancla).** El signo del repricing acumulado de 2019 respecto a cada una de las
  anclas anteriores (1990, 2000, 2010) coincide en las tres anclas para al menos 2 de los 3 múltiplos.
  *Se rechaza* si el signo cambia con la elección de la ancla para 2 o más múltiplos (el resultado
  dependería de una elección arbitraria).

**No se concluye nada sobre intangibles** (Lev y Srivastava) con este piloto: se mira la divergencia
entre P/VC y EV/Ventas solo de forma descriptiva.

## Piloto B: convergencia del residuo

Horizontes: **h = 1, 3, 6 y 12 meses**. Solo se incluyen empresas presentes en `t` y en `t+h`
(condicionado a supervivencia: **sesgo conocido**, favorece «el precio sube»).

**Cortes:** quintiles de `e` dentro de cada mes (Q1 = más barata frente al modelo, `e` más
negativo; Q5 = más cara).

**Descomposición** del cambio del residuo `Δe = e_{t+h} − e_t`:

- `Δe = Δy − Δŷ`, con `Δy = y_{t+h} − y_t` (lado del mercado).
- `Δŷ = fundamentales + repricing`, con
  fundamentales = `f_t^k(x_{t+h}) − f_t^k(x_t)` y repricing = `ŷ_{t+h} − f_t^k(x_{t+h})`,
  donde `k` es el bloque propio de la empresa en `t` y `ŷ_{t+h}` la predicción guardada en `t+h`.
- Además, el retorno compuesto de las acciones de `t` a `t+h` para ver el componente de precio.

### Comprobaciones de método
1. `Δe = Δy − fundamentales − repricing` exactamente (< 1e-9) para cada empresa-mes.
2. `f_t^k(x_t)` coincide con la predicción guardada (diferencia < 1e-9).
3. La media de `e_t` en cada mes está cerca de 0 (|media| < 0,1 en el 90 % de los meses); si no, hay un
   problema de nivel.

### Hipótesis
- **HB1 (reversión existe).** En Q1, la media de `Δe` es positiva para los cuatro horizontes y en los
  tres múltiplos. *Se rechaza* (y se busca un error antes de seguir) si alguna celda es negativa.
- **HB2 (el cierre viene del mercado).** En Q1 y a h = 12, el lado del mercado explica **más de la
  mitad** del cierre: `media(Δy) / media(Δe) > 0,5`, en los tres múltiplos. Con la nota previa de que
  el sesgo de supervivencia empuja a favor de esta hipótesis.
- **HB3 (los fundamentales de las baratas empeoran).** En Q1 y a h = 12, la media del componente de
  fundamentales es **negativa** para al menos 2 de los 3 múltiplos.
- **HB4 (ralentización tras 2007).** La media de `Δe` en Q1 a h = 12 es **menor** en los meses de
  2007–2019 que en los de 1990–2006, para al menos 2 de los 3 múltiplos.

Los pilotos solo describen. La inferencia (Newey-West o bootstrap por empresas) queda para la fase
completa.

## Qué se hace con el resultado
- Una hipótesis rechazada en el piloto **no** se reformula para que salga: se anota como rechazada.
- Las comprobaciones de método que fallen se arreglan antes de mirar las hipótesis.
- Cualquier corte, horizonte o ancla nuevos que se quiera añadir después se escribe aquí como una
  adición fechada, indicando que es posterior a haber visto los resultados.

## Adición fechada: 29 dic 2026 — fase completa (360 meses, 3 múltiplos, una semilla)

**Esta adición es posterior a haber visto los resultados de los pilotos** y de una primera tabla de
medias de `Δe` por quintil a h = 12 con los 360 meses (Q1 ≈ +0,22…+0,28, Q5 ≈ −0,24…−0,30, centro ≈ 0).
Por eso las hipótesis siguientes se escriben antes de mirar nada más (componentes, inferencia,
retornos, robustez de A) y se marcan como **confirmatorias de la fase completa, no de la tesis**.
Siguen siendo «muestra de supervivientes».

Inferencia: medias mensuales por quintil; error estándar Newey-West sobre la serie mensual con
`max(h, 6)` retardos (los horizontes solapan). «Significativo» = |t| > 2.

**B**
- **HB5 (no es solo regresión a la media).** Si la convergencia fuera solo ruido de medición del
  precio, el componente de *fundamentales* sería ≈ 0. Hipótesis: a h = 12, en Q1 el componente de
  fundamentales es negativo y en Q5 positivo, significativos, en los 3 múltiplos.
- **HB6 (monotonía).** A h = 12, `Δe` medio decrece de Q1 a Q5 de forma estrictamente monótona en los 3
  múltiplos.
- **HB7 (retorno).** A h = 12, `ret_h(Q1) − ret_h(Q5) > 0` y significativo en los 3 múltiplos. Es
  descriptivo de la utilidad del residuo, no una estrategia (sin costes, con sesgo de supervivencia).
- **HB8 (estabilidad temporal).** El signo de `Δe` en Q1 a h = 12 es positivo en al menos el 80 % de
  los meses, en los 3 múltiplos.
- HB1–HB4 se reevalúan con la muestra completa con las mismas reglas que en el piloto (HB2 ya
  rechazada en el piloto; se informa su resultado completo sin reformularla).

**A** (anclas 1990-06, 2000-06, 2010-06, 2019-06; todos los meses)
- **HA4 (puntocom, todos los meses).** Frente al ancla 1990-06, en los meses 1998-01…2000-12 el
  repricing supera a la composición en al menos el 75 % de los meses, para P/VC y EV/Ventas.
- **HA5 (2019 robusto al mes).** Frente al ancla 2010-06, en 2015-01…2019-12 el repricing explica más
  de la mitad del cambio total (cuando es positivo) en al menos el 80 % de los meses, en al menos 2
  de 3 múltiplos.
- **HA6 (signo del repricing acumulado).** En 2018-01…2019-12 el repricing frente a cada una de las
  tres anclas anteriores es positivo en al menos el 90 % de los meses en al menos 2 de 3 múltiplos.
- No se hace aún la descomposición por categoría de variable (exige más cómputo) ni inferencia para
  A: sus agregados son deterministas sobre la muestra; la incertidumbre por semilla queda para
  cuando se corra con más semillas.

## Adición fechada: 29 dic 2026 — D (error por subgrupos), escrita antes de calcularla

Comparación del GBM ajustado (M6a, semilla 20230301) con el OLS de referencia `OLSLOG_BL_<múltiplo>`
(10 variables, mismo reparto en bloques, reentrenado en local porque sus predicciones no se guardaron),
sobre las empresas-mes en las que ambos predicen. Métrica: mediana del error absoluto en logs
`|y − ŷ|` (MdAE). «Celda» = un valor de una agrupación (sector, tamaño, década…) con ≥ 1.000
empresas-mes; se excluyen las agrupaciones circulares (`error_modelo`) y `estado`.

- **HD1.** El GBM tiene menor MdAE que el OLS en al menos el 90 % de las celdas, en cada uno de los 3 múltiplos.
- **HD2.** El MdAE del GBM es mayor para empresas con pérdidas que con beneficios, en los 3 múltiplos.
- **HD3.** El MdAE del GBM es mayor en el quintil de menor tamaño (Q1) que en el de mayor (Q5), en los 3 múltiplos.
- **HD4.** La ventaja relativa (1 − MdAE_GBM / MdAE_OLS) es mayor en las empresas con I+D alto que en las de I+D bajo, en al menos 2 de 3 múltiplos.

## Adición fechada: 29 dic 2026 — C (auditoría del contrafactual), escrita antes de calcularla

Diseño: 120 meses al azar (semilla 7) × 6 empresas al azar por mes, de las que se conservan las que
pueden amortizar deuda con caja (`repay_max > 0`). Para cada una y cada múltiplo se amortiza el 100 %
de lo que permite la palanca «deuda» (`s = 1`) y el 50 % (`s = 0,5`) y se mide el cambio relativo del
**valor del capital predicho** `Mhat1/Mhat0 − 1`:
- **Consistente:** se editan las cuentas (deuda, caja, activo, pasivo, intereses, beneficio) y se
  recalculan los 97 ratios.
- **Ingenuo:** solo se cambia un ratio, `debt_at_wr` (deuda/activos), al valor que toma tras la edición
  consistente, con el resto de entradas y cuentas sin tocar (lo que haría el modo «Variables» de la web).
- Referencia Modigliani–Miller sin fricciones: el valor del capital no cambia (cambio = 0).
- «Angustiadas» = tercil inferior de cobertura de intereses (`EBIT / gastos financieros`, solo con
  gastos > 0) dentro de la muestra; «holgadas» = tercil superior.

Hipótesis (a `s = 1`):
- **HC1.** La mediana del cambio consistente está en ±5 % en los 3 múltiplos (el modelo respeta MM en promedio).
- **HC2.** Aun así, en al menos 2 de 3 múltiplos más del 20 % de las empresas tiene un cambio consistente de valor del capital mayor que ±10 % (el modelo no respeta MM empresa a empresa).
- **HC3.** El ingenuo y el consistente difieren: la mediana de `|Δ_ingenuo − Δ_consistente|` supera 3 puntos porcentuales en al menos 2 de 3 múltiplos.
- **HC4.** La mediana del cambio consistente es mayor en las angustiadas que en las holgadas en al menos 2 de 3 múltiplos (el modelo asocia menos deuda con más valor donde hay estrés). Sin interpretación causal: no distingue costes de insolvencia de correlación espuria.
Se informa el intervalo de bootstrap (empresas-mes) de las medianas.

**Nota (29 dic 2026, tras la prueba en un mes, antes del cálculo completo):** el ingenuo definido arriba
(`debt_at_wr` solo) da cambio exactamente 0: el modelo no usa ese ratio (hay muchos ratios de deuda
redundantes). Se mantiene tal cual para HC3 y se informa, y se añade un segundo ingenuo **exploratorio**
(«ingenuo-2»): se cambian a su valor posterior **todos los ratios de apalancamiento** (nombre con
`debt`, `dltt`, `capital_ratio`, `invcap`, `de_ratio`) que la edición consistente modifica, y nada más.
Es posterior a haber visto el fallo del primero, y se presenta así.

## Adición fechada: 29 dic 2026 — robustez a las semillas, escrita antes de calcular

Se repiten A y B con las cuatro semillas restantes del GBM ajustado (20230302–20230305; predicciones en
`e6_gbm_tuned_5s`, mismo modelo y mismos hiperparámetros). Reglas, por múltiplo y para las 5 semillas:
- **HR1.** HB1 (`Δe`>0 en Q1, h = 12) y HB6 (monotonía de Q1 a Q5) se cumplen en las 5 semillas, en los 3 múltiplos.
- **HR2.** HB3 y HB5 (fundamentales: Q1 negativo, Q5 positivo) se cumplen en las 5 semillas.
- **HR3.** La razón `Δy/Δe` (Q1, h = 12) queda por debajo de 0,5 en al menos 4 de 5 semillas en cada múltiplo (HB2 sigue rechazada).
- **HR4.** HA4, HA5 y HA6 se cumplen en las 5 semillas en al menos 2 de 3 múltiplos.
Se informa la dispersión entre semillas (mín–máx) de cada cifra principal. Una hipótesis que falle en alguna semilla se anota como no robusta, no se reformula.

## Adición fechada: 29 dic 2026 — A por categoría de variable, escrita antes de calcular

Método: como `f_a(x) = base_a + Σ_j φ_j^a(x)` (TreeSHAP exacto, modelo = media de los 5 bloques), la
composición y el repricing de A se reparten **exactamente** por categoría `c` (más un término `base`):
`composición_c = ½[(φ̄_c^t(x_t) − φ̄_c^t(x_a)) + (φ̄_c^a(x_t) − φ̄_c^a(x_a))]` y
`repricing_c = ½[(φ̄_c^t(x_a) − φ̄_c^a(x_a)) + (φ̄_c^t(x_t) − φ̄_c^a(x_t))]`, con `φ̄_c^m(x_b)` la media sobre
las empresas de `b` de la suma de SHAP de las variables de la categoría `c` en el modelo `m` (`t` = el mes,
`a` = el ancla). Atribución del modelo, no efecto causal de cada categoría. Anclas y meses como en A.
- **HK1 (identidad).** La suma por categoría (más `base`) reproduce la composición y el repricing de A calculados con la media de bloques, con error < 1e-6.
- **HK2 (concentración).** En 2010-06→2019 (media de los meses 2019), las dos categorías con mayor |repricing| suman más del 50 % de la suma de |repricing_c|, en los 3 múltiplos.
- **HK3 (puntocom).** La categoría con mayor repricing positivo frente al ancla 1990-06, en la media de los meses 1998-01…2000-12, es la misma en al menos 2 de 3 múltiplos.
- **HK4 (régimen distinto).** Esa categoría principal de la puntocom (HK3) es distinta de la categoría principal del repricing 2010→2019 en al menos 2 de 3 múltiplos.

**Nota (29 dic 2026, antes de ver resultados por categoría):** el SHAP sobre todas las empresas es lento
(100–400 s por mes y múltiplo en los años recientes), así que el cálculo por categoría se limita a los meses
que las lecturas fijadas necesitan: todos los junios, 1998–2000 y 2015–2019. HK1–HK4 no cambian.

## Adición fechada: 29 dic 2026 — calidad del desajuste según su explicación, escrita antes de calcular

«Explicación» = categoría con mayor |SHAP| en la predicción de la empresa-mes (sin `base`). Dentro de cada
mes y cada categoría dominante se parten las empresas en terciles de `e_t` (T1 = más baratas frente al modelo,
T3 = más caras). Resultado por categoría: diferencial `ret_h(T1) − ret_h(T3)` y `Δe` medio de T1, a h = 12,
promediado sobre los meses (error estándar Newey-West, 12 retardos). Se excluyen categorías con menos de
2.000 empresas-mes. Muestra de supervivientes, una semilla, retornos brutos.
- **HQ1.** El diferencial de retorno es mayor en las empresas dominadas por *Rentabilidad* que en las dominadas por *Crecimiento*, en al menos 2 de 3 múltiplos.
- **HQ2.** El `Δe` medio de T1 (h = 12) es mayor en las dominadas por *Crecimiento* que en las dominadas por *Rentabilidad*, en al menos 2 de 3 múltiplos (el desajuste de las empresas «de crecimiento» se corrige más).
- Todo lo demás (otras categorías) se presenta como exploratorio.
Con esto termina la fase 6 acordada; la variante E2 no se lanza sin autorización expresa.

## Adición fechada: 30 dic 2026 — E2 sin reentrenar, escrita antes de calcular

Con las predicciones guardadas de `e2_w12` (GBM del paper sin ajustar, ventana de 12 meses; descargadas de S3) se repite
la parte de B y A que **no necesita cruzar modelos**: residuo `e = y − ŷ` por empresa-mes, `Δe` entre `t` y `t+h` con el
residuo propio de cada mes (sin separar fundamentales y repricing), quintiles de `e_t`, y la serie mensual de `ŷ`
medio. Se aplica el mismo código a M6a para compararlo. Retornos `ret_h` de la corrida de M6a (mismas empresas-mes).
- **HE1.** Con E2, `Δe` de Q1 a h = 12 es positivo y decrece de forma monótona de Q1 a Q5 en los 3 múltiplos.
- **HE2.** El `Δe` de Q1 (h = 12) con E2 difiere del de M6a en menos de 0,05 en los 3 múltiplos.
- **HE3.** La correlación mensual entre el `ŷ` medio de E2 y el de M6a es > 0,95 en los 3 múltiplos.
- La mediana de |ε| de E2 es mayor que la de M6a (ya documentado en el README de experimentos; no es una hipótesis).

## Adición fechada: 30 dic 2026 — E2 con cruce de modelos, escrita antes de calcular

A y B completos (360 meses, 3 múltiplos) con el GBM de `e2_w12` (sin ajustar, ventana de 12 meses), una semilla
(20230301). Mismo código y mismas lecturas que con M6a. Hipótesis de robustez al modelo:
- **HE4.** HB1, HB3, HB5 y HB6 (Q1: `Δe` > 0, fundamentales negativos, Q5 positivos, monotonía, h = 12) se cumplen con E2 en los 3 múltiplos.
- **HE5.** La razón `Δy/Δe` de Q1 (h = 12) con E2 difiere de la de M6a en menos de 0,10 en los 3 múltiplos.
- **HE6.** HA4, HA5 y HA6 (puntocom, 2015–19 frente a 2010, repricing acumulado de 2018–19) se cumplen con E2 en al menos 2 de 3 múltiplos.

## Adición fechada: 30 dic 2026 — brecha cerrable, escrita antes de calcular

Muestra: 150 meses al azar de 1990-01…2018-12 (semilla 11) × 20 empresas al azar por mes (las mismas en los 3
múltiplos), M6a, semilla 20230301. Para cada empresa-mes y múltiplo se ejecuta la búsqueda de «qué debería cambiar»
(4 palancas, rangos plausibles del grupo). **Cerrable** = alguna palanca sola o alguna combinación dentro de los rangos
iguala el valor de mercado. **Convergencia** a 12 meses = `−signo(e_t) · Δe` (positiva si el residuo se acerca a cero).
`|e_t|` en terciles dentro de la muestra (control por tamaño del error).
- **HG1 (sanidad).** La proporción de cerrables es menor con `|ε| > 50 %` que con `|ε| ≤ 20 %`, en los 3 múltiplos.
- **HG2.** Con control por tercil de `|e_t|` (diferencia media dentro de tercil, promediada), la convergencia es **mayor en las no cerrables** que en las cerrables, en al menos 2 de 3 múltiplos.
- **HG3.** En las no cerrables el componente de fundamentales de la convergencia es **menor** (menos del cambio viene de fundamentales) que en las cerrables, en al menos 2 de 3 múltiplos. (Si el precio no es compatible con cuentas plausibles, cabe esperar que sea el precio el que se mueva.)
Intervalos: bootstrap por empresa-mes. Muestra pequeña (≈ 3.000 por múltiplo): se informan intervalos, no solo medias.
