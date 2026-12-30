# ¿Qué añade la IA a Traditional Value? Especificación fijada antes de calcular (30 dic 2026)

Escrita y subida al repositorio **antes** de calcular las carteras por múltiplo individual. Amplía la
[especificación v3](carteras_v3_especificacion_20261230.md) sin modificarla: no cambian ni el motor, ni las reglas, ni los costes.
**Resultados preliminares** hasta incorporar las empresas deslistadas. No se usa 2020-2025.

## Papel de cada cartera
| Papel | Elección | Motivo |
|---|---|---|
| Señal principal | ML Ensemble Value (cuatro modelos) | Es la estimación de valor menos dependiente de un modelo o una semilla |
| Referencia académica | ML Value original (GBM del paper) | Es el modelo de Geertsema y Lu |
| Benchmark financiero | Traditional Value | Es value investing sin IA |
| Gestión de referencia | Mensual | Es la del paper |
| Alternativas de gestión | Banda 20/40 y valoración | Menos rotación; mantener mientras siga barata |

La elección responde a los objetivos económicos del TFM. **Se hace después de haber visto los resultados de la v3**, así que no convierte ninguna cartera en confirmatoria.

## Pregunta y diseño
Separar tres efectos: usar IA, combinar múltiplos y cambiar la gestión.

- **Señales:** M/B, V/A, V/S y la combinación de los tres, cada una con IA y con Traditional Value.
- **IA:** media de las predicciones de cuatro modelos y cinco semillas. **Traditional Value:** mediana mensual del mismo múltiplo en el mercado.
- **Todo lo demás es idéntico:** valor del capital, ε = valor estimado / mercado − 1, quintiles con cortes NYSE, elegibilidad, límites y 25 pb. Las dos señales puntúan las mismas 387.436 empresas-mes, siempre con los tres múltiplos (comprobado sin usar retornos).
- **Regla de valoración con un solo múltiplo:** se mantiene mientras siga barata en **ese** múltiplo. Con tres, sigue siendo en al menos dos. Es la única regla que había que definir.
- **Solo largo-corto**, en EW y VW. No se prueban otras políticas, parámetros ni combinaciones.

## Contrastes nuevos: 26
Alfa FF6 neto, Newey-West con 3 retardos, bilateral, 359 meses.

| Familia | Contraste | N.º | Corrección |
|---|---|---|---|
| I. Valor de la IA (**la que responde a la pregunta**) | IA − Traditional Value, gestión mensual: 4 señales × EW/VW | 8 | Holm |
| II. ¿Se mantiene con otra gestión? | IA − Traditional Value, banda 20/40 y valoración: 4 señales × 2 políticas × EW/VW, menos los 2 ya contrastados en la v3 | 14 | BH |
| III. Efecto de combinar | Combinada − media de las tres individuales, gestión mensual: IA y Traditional Value × EW/VW | 4 | Holm |

**Recuento.** v3: 34. Ahora: 34 + 26 = **60**, además de las 702 especificaciones del catálogo. Los 34 anteriores conservan sus correcciones. Se publicará también Holm sobre los 60.

**Seis contrastes no son ciegos**, porque su valor ya se podía conocer:
- IA − Traditional Value con la señal combinada, mensual y banda 20/40, EW y VW (4): la diferencia se deduce de la tabla ya publicada (mensual +0,19 y +0,10; banda +0,28 y +0,28).
- Efecto de combinar en la IA, EW y VW (2): ya calculado como descriptivo (+0,03 y +0,02).

## Cómo se interpretará
- **Evidencia de información incremental:** diferencia positiva con p de Holm < 5 % en la familia I. Será sólida solo si además t > 3 y se mantiene con la señal retrasada un mes.
- **No rechazar no demuestra que la IA no añada nada.** Con el error típico conocido (0,09-0,10), la familia I solo detecta con fiabilidad (80 %) diferencias de unos 0,35 % al mes.
- Las familias II y III no pueden rescatar un resultado negativo de la I.

## Robustez y descripción (sin contraste, no pueden rescatar)
- Familia I: costes de 0 y 50 pb, señal retrasada un mes, FF6 + reversión, por décadas, y alfa de la IA controlando además por la cartera de Traditional Value del mismo múltiplo.
- ML Value original (cinco semillas promediadas antes de ordenar), por múltiplo, gestión mensual.
- Descomposición exacta: IA combinada con cada gestión − media de Traditional Value individual mensual = efecto IA + efecto combinar + efecto gestión. Depende del orden, así que se dan los dos órdenes.

## Con las empresas deslistadas
Se repetirán los 60 contrastes con estas mismas reglas y se publicará el antes y el después, salga lo que salga.
