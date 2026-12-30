# Carteras v3: resultados preliminares (1990-2019)

Especificación fijada antes de calcular: [`carteras_v3_especificacion_20261230.md`](../../carteras_v3_especificacion_20261230.md).
Alfas FF6 en % mensual, Newey-West 3 retardos, netos de 25 pb salvo que se diga «bruto». 359 meses, 2.204 empresas.

**Preliminares.** Muestra casi solo de supervivientes, cuentas reexpresadas y un periodo sobre el que ya se habían
calculado 702 especificaciones. No es evidencia confirmatoria ni una estrategia que se habría podido ejecutar.

## Conclusión
**Ninguno de los seis contrastes principales supera Holm.** D reduce mucho la rotación (0,84 → 0,23 en EW), pero no
obtiene alfa neto. La ventaja sobre Traditional Value es la señal más favorable (0,21 y 0,25; p sin ajustar 0,024 y
0,016), pero no supera la corrección (0,12 y 0,10).

| Principal | EW | t | p Holm | VW | t | p Holm |
|---|---|---|---|---|---|---|
| D | −0,03 | −0,29 | 1,00 | 0,08 | 0,86 | 1,00 |
| D − A | −0,14 | −1,73 | 0,33 | 0,01 | 0,17 | 1,00 |
| D(IA) − D(Traditional Value) | 0,21 | 2,25 | 0,12 | 0,25 | 2,41 | 0,10 |

## Políticas (largo-corto, cuatro modelos)
| Política | EW bruto | Rotación | EW neto | t | VW bruto | Rotación | VW neto | t |
|---|---|---|---|---|---|---|---|---|
| A mensual | 0,32 | 0,84 | 0,11 | 0,96 | 0,26 | 0,76 | 0,07 | 0,62 |
| B solapada 3 meses | 0,16 | 0,45 | 0,05 | 0,45 | 0,18 | 0,42 | 0,07 | 0,69 |
| Q trimestral | 0,15 | 0,47 | 0,03 | 0,28 | 0,19 | 0,43 | 0,08 | 0,77 |
| C banda 20/40 | 0,10 | 0,29 | 0,03 | 0,25 | 0,20 | 0,24 | 0,14 | 1,37 |
| D valoración | 0,03 | 0,23 | −0,03 | −0,29 | 0,13 | 0,19 | 0,08 | 0,86 |
| D12 | 0,11 | 0,30 | 0,03 | 0,31 | 0,16 | 0,27 | 0,09 | 0,89 |
| DK confianza | 0,05 | 0,22 | −0,01 | −0,06 | 0,09 | 0,19 | 0,04 | 0,42 |

Con seis modelos los resultados son casi iguales (`politicas.csv`), así que la selección no causal de M6a y GBM + LASSO no los explica.

## Por qué D no mejora a A (EW)
D − A = −0,14 = número de posiciones (−0,01) + criterio de venta (**+0,13**, Holm 0,012) + pesos flexibles (**−0,26**, Holm 0,002).
- **El criterio de venta ayuda** a igual número de empresas, sobre todo por ahorro de costes (bruto 0,31 frente a 0,27).
- **Dejar fluctuar los pesos perjudica en EW**, no en VW (+0,01). Comprobado con un cálculo independiente (bruto: 0,31 con pesos restablecidos, 0,03 fluctuando). Se concentra en los noventa (−0,50) y en el lado largo. Analizado después en [`carteras_familias_A_G.md`](../../carteras_familias_A_G.md), sección 6: los datos no apoyan el ruido que se corrige en un mes; el sesgo de supervivencia sigue sin medirse.
- **D_R (D con pesos restablecidos) da 0,23 neto en EW (t 2,57). Es una cartera auxiliar, no un contraste**: elegirla ahora sería selección retrospectiva. En VW da 0,07 (t 0,72).

## Qué ocurre con las posiciones retenidas (descriptivo, bruto, largo-corto)
| Posiciones de D | EW | t | VW | t |
|---|---|---|---|---|
| Todavía en el quintil de compra | 0,17 | 1,34 | 0,25 | 2,13 |
| Retenidas que A ya habría vendido | −0,09 | −0,96 | −0,04 | −0,32 |
| Antigüedad 1-3 meses | 0,82 | 3,23 | 1,08 | 3,52 |
| 4-12 meses | 0,03 | 0,24 | −0,08 | −0,49 |
| 13-36 meses | 0,02 | 0,11 | 0,14 | 0,97 |
| Más de 36 meses | −0,26 | −1,55 | 0,06 | 0,35 |

El alfa está en los tres primeros meses. Seguir barata según el modelo no anticipa alfa adicional.

## Secundarios (18, BH)
- **Promediar semillas antes de ordenar:** +0,07 EW y +0,12 VW (t 8,0 y 9,6). Baja la rotación un 27-31 %; el ahorro de costes explica todo el efecto en EW y la mayor parte en VW.
- **Long-only D frente al mercado:** +0,20 EW (q 0,03), +0,10 VW (n. s.). Frente al universo elegible, solo +0,05 (t 1,0) y +0,02: el exceso es casi todo de la muestra, no de la selección. El universo EW por sí solo tiene alfa 0,15 (t 2,7).
- **Long-only D frente a Traditional Value:** +0,11 y +0,10, no significativo.
- B, C, Q frente a A; D12 y DK frente a D: ninguno significativo tras corregir.

## Robustez de los principales
- La ventaja sobre Traditional Value se mantiene con costes de 10 y 50 pb, reversión y seis modelos (0,19-0,26; t 2,0-2,6), pero baja a 0,14 y 0,17 (t 1,6-1,7) con la señal retrasada un mes. Está casi toda en 1990-2009; en 2010-2019 es −0,04 y 0,06.
- D − A mejora si los costes suben: a 50 pb es 0,01 EW y 0,16 VW (t 1,96). El tratamiento de los retornos ausentes no cambia nada.
- D en VW depende de una década: 0,54 (t 3,2) en 2000-2009, −0,26 y 0,03 en las otras.

## Datos e imputaciones
- Los originales de LSEG solo tienen retorno total (`TR.TotalReturn`) y capitalización. Sin precio, acciones ni operaciones corporativas mensuales, un retorno ausente no se puede reconstruir: se asigna el del mercado. Pesa como mucho un 0,2 % de cada lado, de media.
- 26 retornos superiores al +300 %; 6 no los confirma la capitalización y se tratan como ausentes.
- Un valor puede superar el tope del 5 % los meses en que no se puede operar (máximo observado: 8 %).
- Los préstamos de acciones no se cobran. En B una empresa puede estar a la vez larga y corta en tramos distintos.

## Validación
- Con las reglas antiguas, el motor reproduce 12 series congeladas (diferencia máxima 5e-7, el redondeo del fichero).
- Con datos reales, borrar todo lo posterior a enero de 2005 no cambia ninguna decisión anterior.
- El cargador rechaza ficheros `oos` y fechas posteriores a 2019-12. La especificación congelada no se ha tocado.

## Ficheros
`contrastes.csv` (34), `politicas.csv`, `robustez.csv`, `decadas.csv`, `posiciones_D.csv`, `semillas.csv`, `diagnostico_sin_retornos.csv`, `manifest.json`.
`retornos_mensuales_netos.csv` (serie mensual de cada cartera) no se sube al repositorio, que es público; lo genera el comando siguiente y lo necesita `analysis --part table`.
Reproducir: `python -m relval.portfolios_v3.run --out <carpeta nueva>`. Tests: `ml/tests/test_portfolios_v3.py`.
