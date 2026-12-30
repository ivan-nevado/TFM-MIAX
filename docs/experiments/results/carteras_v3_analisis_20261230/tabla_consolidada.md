# Tabla consolidada de carteras (1990-2019, preliminar)

Generada por `relval.portfolios_v3.analysis --part table`; no editar a mano. Exceso mensual en %, alfa FF6 en % mensual, Newey-West 3 retardos. Neto = 25 pb por dólar negociado, sin coste de préstamo. Rotación = dólares negociados al mes por dólar de capital. Los t no están corregidos por pruebas múltiples: las p corregidas están en [`contrastes_60.csv`](contrastes_60.csv). Las 786 filas, con el papel de cada cartera, volatilidad, p, ratio de información y betas, están en [`tabla_consolidada.csv`](tabla_consolidada.csv).

## Núcleo: IA (señal principal)

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C+D | Mensual | IA, 4 modelos | combinado | EW | largo-corto | 0,36 | 0,38 | 0,32 | 2,74 | 0,15 | 0,16 | 0,11 | 0,96 | −52 | 0,84 | 104 | 174 |
| E | Banda 20/40 | IA, 4 modelos | combinado | EW | largo-corto | 0,15 | 0,18 | 0,10 | 0,98 | 0,08 | 0,09 | 0,03 | 0,25 | −65 | 0,29 | 168 | 246 |
| E | Salida por valoración | IA, 4 modelos | combinado | EW | largo-corto | 0,12 | 0,14 | 0,03 | 0,35 | 0,06 | 0,07 | −0,03 | −0,29 | −65 | 0,23 | 194 | 277 |
| C+D | Mensual | IA, 4 modelos | combinado | VW | largo-corto | 0,26 | 0,28 | 0,26 | 2,30 | 0,07 | 0,08 | 0,07 | 0,62 | −64 | 0,76 | 238 | 229 |
| E | Banda 20/40 | IA, 4 modelos | combinado | VW | largo-corto | 0,22 | 0,28 | 0,20 | 2,00 | 0,16 | 0,21 | 0,14 | 1,37 | −56 | 0,24 | 328 | 313 |
| E | Salida por valoración | IA, 4 modelos | combinado | VW | largo-corto | 0,18 | 0,25 | 0,13 | 1,37 | 0,13 | 0,18 | 0,08 | 0,86 | −57 | 0,19 | 369 | 352 |
| D | Mensual | IA, 4 modelos | M/B | EW | largo-corto | 0,26 | 0,28 | 0,27 | 2,34 | 0,04 | 0,05 | 0,06 | 0,50 | −51 | 0,85 | 103 | 170 |
| D | Banda 20/40 | IA, 4 modelos | M/B | EW | largo-corto | 0,05 | 0,06 | 0,04 | 0,39 | −0,02 | −0,03 | −0,04 | −0,33 | −66 | 0,30 | 166 | 239 |
| D | Salida por valoración | IA, 4 modelos | M/B | EW | largo-corto | 0,06 | 0,07 | 0,03 | 0,28 | −0,00 | −0,00 | −0,03 | −0,36 | −65 | 0,24 | 188 | 276 |
| D | Mensual | IA, 4 modelos | M/B | VW | largo-corto | 0,28 | 0,31 | 0,30 | 2,74 | 0,08 | 0,09 | 0,11 | 0,97 | −57 | 0,77 | 239 | 222 |
| D | Banda 20/40 | IA, 4 modelos | M/B | VW | largo-corto | 0,18 | 0,22 | 0,22 | 2,17 | 0,11 | 0,14 | 0,15 | 1,50 | −56 | 0,26 | 328 | 304 |
| D | Salida por valoración | IA, 4 modelos | M/B | VW | largo-corto | 0,12 | 0,16 | 0,16 | 1,61 | 0,07 | 0,10 | 0,10 | 1,08 | −55 | 0,20 | 365 | 350 |
| D | Mensual | IA, 4 modelos | V/A | EW | largo-corto | 0,36 | 0,40 | 0,33 | 2,98 | 0,15 | 0,17 | 0,12 | 1,09 | −48 | 0,83 | 104 | 171 |
| D | Banda 20/40 | IA, 4 modelos | V/A | EW | largo-corto | 0,16 | 0,18 | 0,09 | 0,91 | 0,08 | 0,10 | 0,01 | 0,15 | −65 | 0,28 | 167 | 244 |
| D | Salida por valoración | IA, 4 modelos | V/A | EW | largo-corto | 0,15 | 0,18 | 0,08 | 0,81 | 0,10 | 0,11 | 0,02 | 0,20 | −64 | 0,23 | 191 | 276 |
| D | Mensual | IA, 4 modelos | V/A | VW | largo-corto | 0,24 | 0,28 | 0,22 | 1,82 | 0,05 | 0,06 | 0,03 | 0,23 | −61 | 0,76 | 234 | 229 |
| D | Banda 20/40 | IA, 4 modelos | V/A | VW | largo-corto | 0,16 | 0,20 | 0,12 | 1,14 | 0,10 | 0,12 | 0,06 | 0,57 | −59 | 0,24 | 324 | 314 |
| D | Salida por valoración | IA, 4 modelos | V/A | VW | largo-corto | 0,18 | 0,25 | 0,15 | 1,50 | 0,13 | 0,18 | 0,10 | 1,02 | −53 | 0,19 | 365 | 355 |
| D | Mensual | IA, 4 modelos | V/S | EW | largo-corto | 0,35 | 0,38 | 0,28 | 2,36 | 0,14 | 0,15 | 0,06 | 0,52 | −50 | 0,85 | 102 | 170 |
| D | Banda 20/40 | IA, 4 modelos | V/S | EW | largo-corto | 0,15 | 0,17 | 0,05 | 0,55 | 0,07 | 0,08 | −0,02 | −0,27 | −62 | 0,29 | 165 | 242 |
| D | Salida por valoración | IA, 4 modelos | V/S | EW | largo-corto | 0,10 | 0,12 | −0,02 | −0,21 | 0,04 | 0,05 | −0,08 | −0,86 | −64 | 0,23 | 192 | 273 |
| D | Mensual | IA, 4 modelos | V/S | VW | largo-corto | 0,26 | 0,28 | 0,20 | 1,70 | 0,07 | 0,07 | 0,00 | 0,04 | −69 | 0,79 | 232 | 234 |
| D | Banda 20/40 | IA, 4 modelos | V/S | VW | largo-corto | 0,14 | 0,19 | 0,06 | 0,67 | 0,08 | 0,10 | 0,00 | 0,00 | −59 | 0,25 | 320 | 318 |
| D | Salida por valoración | IA, 4 modelos | V/S | VW | largo-corto | 0,13 | 0,17 | 0,02 | 0,23 | 0,08 | 0,11 | −0,03 | −0,28 | −57 | 0,19 | 363 | 357 |

## Núcleo: Traditional Value (benchmark financiero)

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | Mensual | Traditional Value | combinado | EW | largo-corto | 0,21 | 0,17 | 0,06 | 0,60 | 0,08 | 0,06 | −0,07 | −0,74 | −68 | 0,53 | 83 | 209 |
| B | Banda 20/40 | Traditional Value | combinado | EW | largo-corto | 0,02 | 0,02 | −0,21 | −2,19 | −0,02 | −0,02 | −0,26 | −2,59 | −77 | 0,16 | 145 | 286 |
| B | Salida por valoración | Traditional Value | combinado | EW | largo-corto | 0,02 | 0,01 | −0,20 | −2,00 | −0,02 | −0,02 | −0,24 | −2,35 | −77 | 0,14 | 159 | 313 |
| B | Mensual | Traditional Value | combinado | VW | largo-corto | 0,22 | 0,19 | 0,07 | 0,63 | 0,12 | 0,10 | −0,03 | −0,25 | −68 | 0,40 | 215 | 251 |
| B | Banda 20/40 | Traditional Value | combinado | VW | largo-corto | 0,09 | 0,09 | −0,11 | −0,96 | 0,05 | 0,06 | −0,14 | −1,23 | −66 | 0,12 | 299 | 332 |
| B | Salida por valoración | Traditional Value | combinado | VW | largo-corto | 0,04 | 0,05 | −0,14 | −1,20 | 0,02 | 0,02 | −0,17 | −1,44 | −67 | 0,10 | 325 | 363 |
| B | Mensual | Traditional Value | M/B | EW | largo-corto | 0,12 | 0,10 | 0,12 | 1,12 | −0,02 | −0,01 | −0,02 | −0,22 | −68 | 0,55 | 90 | 195 |
| B | Banda 20/40 | Traditional Value | M/B | EW | largo-corto | −0,09 | −0,08 | −0,17 | −1,73 | −0,13 | −0,12 | −0,21 | −2,15 | −76 | 0,17 | 156 | 277 |
| B | Salida por valoración | Traditional Value | M/B | EW | largo-corto | −0,08 | −0,08 | −0,19 | −1,98 | −0,12 | −0,11 | −0,23 | −2,36 | −75 | 0,15 | 174 | 318 |
| B | Mensual | Traditional Value | M/B | VW | largo-corto | 0,16 | 0,13 | 0,17 | 1,60 | 0,05 | 0,04 | 0,07 | 0,62 | −63 | 0,42 | 240 | 228 |
| B | Banda 20/40 | Traditional Value | M/B | VW | largo-corto | −0,01 | −0,01 | −0,03 | −0,31 | −0,04 | −0,04 | −0,06 | −0,62 | −65 | 0,12 | 344 | 317 |
| B | Salida por valoración | Traditional Value | M/B | VW | largo-corto | −0,04 | −0,04 | −0,07 | −0,72 | −0,06 | −0,07 | −0,10 | −0,97 | −64 | 0,10 | 380 | 365 |
| B | Mensual | Traditional Value | V/A | EW | largo-corto | 0,02 | 0,02 | −0,08 | −0,71 | −0,08 | −0,07 | −0,19 | −1,58 | −64 | 0,41 | 116 | 207 |
| B | Banda 20/40 | Traditional Value | V/A | EW | largo-corto | −0,09 | −0,08 | −0,24 | −2,05 | −0,13 | −0,11 | −0,28 | −2,35 | −70 | 0,14 | 174 | 291 |
| B | Salida por valoración | Traditional Value | V/A | EW | largo-corto | −0,09 | −0,08 | −0,26 | −2,32 | −0,12 | −0,11 | −0,29 | −2,59 | −68 | 0,13 | 188 | 329 |
| B | Mensual | Traditional Value | V/A | VW | largo-corto | 0,03 | 0,02 | −0,05 | −0,48 | −0,04 | −0,03 | −0,12 | −1,06 | −60 | 0,26 | 262 | 253 |
| B | Banda 20/40 | Traditional Value | V/A | VW | largo-corto | 0,01 | 0,01 | −0,06 | −0,64 | −0,01 | −0,01 | −0,09 | −0,88 | −41 | 0,09 | 335 | 342 |
| B | Salida por valoración | Traditional Value | V/A | VW | largo-corto | −0,03 | −0,04 | −0,11 | −1,12 | −0,05 | −0,06 | −0,13 | −1,34 | −45 | 0,08 | 361 | 386 |
| B | Mensual | Traditional Value | V/S | EW | largo-corto | 0,37 | 0,38 | 0,05 | 0,43 | 0,26 | 0,27 | −0,06 | −0,45 | −56 | 0,44 | 87 | 189 |
| B | Banda 20/40 | Traditional Value | V/S | EW | largo-corto | 0,24 | 0,25 | −0,11 | −1,01 | 0,21 | 0,21 | −0,14 | −1,29 | −68 | 0,12 | 152 | 289 |
| B | Salida por valoración | Traditional Value | V/S | EW | largo-corto | 0,16 | 0,18 | −0,19 | −1,65 | 0,13 | 0,15 | −0,21 | −1,89 | −69 | 0,11 | 191 | 298 |
| B | Mensual | Traditional Value | V/S | VW | largo-corto | 0,39 | 0,41 | 0,13 | 0,99 | 0,30 | 0,32 | 0,05 | 0,35 | −62 | 0,34 | 211 | 298 |
| B | Banda 20/40 | Traditional Value | V/S | VW | largo-corto | 0,25 | 0,31 | −0,04 | −0,35 | 0,22 | 0,28 | −0,06 | −0,54 | −53 | 0,09 | 287 | 398 |
| B | Salida por valoración | Traditional Value | V/S | VW | largo-corto | 0,19 | 0,25 | −0,10 | −0,91 | 0,17 | 0,22 | −0,12 | −1,09 | −53 | 0,07 | 351 | 408 |

## Núcleo: ML Value original, GBM del paper (referencia académica)

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | Mensual | GBM del paper | M/B | EW | largo-corto | 0,28 | 0,33 | 0,28 | 2,40 | 0,02 | 0,03 | 0,02 | 0,19 | −50 | 1,02 | 105 | 167 |
| A | Mensual | GBM del paper | M/B | VW | largo-corto | 0,25 | 0,29 | 0,30 | 2,78 | 0,01 | 0,01 | 0,06 | 0,53 | −53 | 0,96 | 239 | 221 |
| A | Mensual | GBM del paper | V/A | EW | largo-corto | 0,34 | 0,39 | 0,30 | 2,74 | 0,08 | 0,09 | 0,04 | 0,40 | −49 | 1,02 | 107 | 166 |
| A | Mensual | GBM del paper | V/A | VW | largo-corto | 0,25 | 0,29 | 0,25 | 2,15 | −0,00 | −0,00 | −0,00 | −0,02 | −58 | 0,99 | 236 | 226 |
| A | Mensual | GBM del paper | V/S | EW | largo-corto | 0,29 | 0,34 | 0,26 | 2,17 | 0,02 | 0,03 | −0,02 | −0,13 | −53 | 1,08 | 104 | 166 |
| A | Mensual | GBM del paper | V/S | VW | largo-corto | 0,19 | 0,21 | 0,15 | 1,24 | −0,07 | −0,08 | −0,11 | −0,94 | −70 | 1,04 | 234 | 231 |

## Otras carteras v3: cuatro modelos

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C+D | Mensual | IA, 4 modelos | combinado | EW | solo largo | 1,28 | 0,76 | 0,40 | 4,00 | 1,17 | 0,70 | 0,29 | 2,90 | −65 | 0,45 | 104 | – |
| E | Solapada 3 meses | IA, 4 modelos | combinado | EW | largo-corto | 0,20 | 0,21 | 0,16 | 1,51 | 0,08 | 0,09 | 0,05 | 0,45 | −55 | 0,45 | 137 | 220 |
| E | Solapada 3 meses | IA, 4 modelos | combinado | EW | solo largo | 1,19 | 0,72 | 0,31 | 3,70 | 1,13 | 0,69 | 0,26 | 3,01 | −64 | 0,23 | 137 | – |
| E | Trimestral | IA, 4 modelos | combinado | EW | largo-corto | 0,19 | 0,20 | 0,15 | 1,49 | 0,07 | 0,07 | 0,03 | 0,28 | −55 | 0,47 | 103 | 173 |
| E | Trimestral | IA, 4 modelos | combinado | EW | solo largo | 1,16 | 0,70 | 0,28 | 3,41 | 1,10 | 0,67 | 0,22 | 2,68 | −65 | 0,23 | 103 | – |
| E | Banda 20/40 | IA, 4 modelos | combinado | EW | solo largo | 1,16 | 0,79 | 0,26 | 3,52 | 1,12 | 0,77 | 0,23 | 3,08 | −57 | 0,13 | 168 | – |
| E | Salida por valoración | IA, 4 modelos | combinado | EW | solo largo | 1,13 | 0,80 | 0,22 | 3,16 | 1,11 | 0,78 | 0,20 | 2,81 | −57 | 0,10 | 194 | – |
| auxiliar | Auxiliar: mensual con N de valoración | IA, 4 modelos | combinado | EW | largo-corto | 0,31 | 0,44 | 0,27 | 3,19 | 0,13 | 0,19 | 0,10 | 1,18 | −40 | 0,69 | 194 | 277 |
| auxiliar | Auxiliar: valoración con pesos restablecidos | IA, 4 modelos | combinado | EW | largo-corto | 0,33 | 0,45 | 0,31 | 3,45 | 0,26 | 0,35 | 0,23 | 2,57 | −37 | 0,31 | 194 | 277 |
| E | Valoración con revisión anual | IA, 4 modelos | combinado | EW | largo-corto | 0,16 | 0,19 | 0,11 | 1,09 | 0,09 | 0,10 | 0,03 | 0,31 | −63 | 0,30 | 168 | 248 |
| F | Valoración con filtro de confianza | IA, 4 modelos | combinado | EW | largo-corto | 0,15 | 0,19 | 0,05 | 0,56 | 0,10 | 0,12 | −0,01 | −0,06 | −59 | 0,22 | 173 | 245 |
| C+D | Mensual | IA, 4 modelos | combinado | VW | solo largo | 1,06 | 0,73 | 0,24 | 2,65 | 0,96 | 0,66 | 0,14 | 1,49 | −59 | 0,42 | 238 | – |
| E | Solapada 3 meses | IA, 4 modelos | combinado | VW | largo-corto | 0,19 | 0,21 | 0,18 | 1,70 | 0,09 | 0,10 | 0,07 | 0,69 | −58 | 0,42 | 304 | 291 |
| E | Solapada 3 meses | IA, 4 modelos | combinado | VW | solo largo | 1,00 | 0,72 | 0,20 | 2,48 | 0,94 | 0,68 | 0,14 | 1,77 | −57 | 0,23 | 304 | – |
| E | Trimestral | IA, 4 modelos | combinado | VW | largo-corto | 0,22 | 0,24 | 0,19 | 1,77 | 0,11 | 0,13 | 0,08 | 0,77 | −58 | 0,43 | 237 | 228 |
| E | Trimestral | IA, 4 modelos | combinado | VW | solo largo | 1,02 | 0,71 | 0,19 | 2,23 | 0,96 | 0,67 | 0,14 | 1,59 | −60 | 0,22 | 237 | – |
| E | Banda 20/40 | IA, 4 modelos | combinado | VW | solo largo | 1,01 | 0,78 | 0,18 | 2,33 | 0,98 | 0,76 | 0,14 | 1,92 | −50 | 0,12 | 328 | – |
| E | Salida por valoración | IA, 4 modelos | combinado | VW | solo largo | 0,96 | 0,78 | 0,12 | 1,57 | 0,94 | 0,76 | 0,10 | 1,26 | −49 | 0,09 | 369 | – |
| auxiliar | Auxiliar: mensual con N de valoración | IA, 4 modelos | combinado | VW | largo-corto | 0,23 | 0,29 | 0,20 | 1,83 | 0,07 | 0,09 | 0,05 | 0,41 | −60 | 0,63 | 369 | 352 |
| auxiliar | Auxiliar: valoración con pesos restablecidos | IA, 4 modelos | combinado | VW | largo-corto | 0,18 | 0,24 | 0,13 | 1,34 | 0,12 | 0,16 | 0,07 | 0,72 | −56 | 0,24 | 369 | 352 |
| E | Valoración con revisión anual | IA, 4 modelos | combinado | VW | largo-corto | 0,21 | 0,26 | 0,16 | 1,55 | 0,14 | 0,17 | 0,09 | 0,89 | −58 | 0,27 | 333 | 319 |
| F | Valoración con filtro de confianza | IA, 4 modelos | combinado | VW | largo-corto | 0,17 | 0,23 | 0,09 | 0,92 | 0,12 | 0,17 | 0,04 | 0,42 | −54 | 0,19 | 329 | 307 |

## Otras carteras v3: Traditional Value

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | Mensual | Traditional Value | combinado | EW | solo largo | 1,27 | 0,72 | 0,34 | 3,71 | 1,19 | 0,67 | 0,26 | 2,88 | −67 | 0,31 | 83 | – |
| B | Solapada 3 meses | Traditional Value | combinado | EW | largo-corto | 0,16 | 0,14 | −0,00 | −0,04 | 0,08 | 0,07 | −0,08 | −0,90 | −67 | 0,31 | 100 | 232 |
| B | Solapada 3 meses | Traditional Value | combinado | EW | solo largo | 1,22 | 0,71 | 0,29 | 3,55 | 1,18 | 0,68 | 0,25 | 3,03 | −67 | 0,17 | 100 | – |
| B | Trimestral | Traditional Value | combinado | EW | largo-corto | 0,10 | 0,09 | −0,06 | −0,60 | 0,02 | 0,02 | −0,15 | −1,41 | −70 | 0,33 | 83 | 208 |
| B | Trimestral | Traditional Value | combinado | EW | solo largo | 1,17 | 0,68 | 0,22 | 2,40 | 1,12 | 0,65 | 0,18 | 1,94 | −68 | 0,17 | 83 | – |
| B | Banda 20/40 | Traditional Value | combinado | EW | solo largo | 1,07 | 0,71 | 0,09 | 1,13 | 1,05 | 0,70 | 0,07 | 0,93 | −62 | 0,06 | 145 | – |
| B | Salida por valoración | Traditional Value | combinado | EW | solo largo | 1,06 | 0,73 | 0,10 | 1,26 | 1,05 | 0,72 | 0,09 | 1,10 | −59 | 0,05 | 159 | – |
| B | Auxiliar: mensual con N de valoración | Traditional Value | combinado | EW | largo-corto | 0,20 | 0,22 | 0,04 | 0,47 | 0,08 | 0,09 | −0,08 | −0,98 | −55 | 0,44 | 159 | 313 |
| B | Auxiliar: valoración con pesos restablecidos | Traditional Value | combinado | EW | largo-corto | 0,19 | 0,21 | 0,01 | 0,09 | 0,14 | 0,15 | −0,05 | −0,56 | −57 | 0,22 | 159 | 313 |
| B | Valoración con revisión anual | Traditional Value | combinado | EW | largo-corto | 0,07 | 0,06 | −0,13 | −1,35 | 0,02 | 0,02 | −0,18 | −1,87 | −77 | 0,20 | 128 | 257 |
| B | Mensual | Traditional Value | combinado | VW | solo largo | 1,12 | 0,68 | 0,24 | 2,54 | 1,05 | 0,64 | 0,17 | 1,85 | −66 | 0,26 | 215 | – |
| B | Solapada 3 meses | Traditional Value | combinado | VW | largo-corto | 0,17 | 0,15 | 0,03 | 0,24 | 0,11 | 0,09 | −0,04 | −0,34 | −68 | 0,25 | 248 | 279 |
| B | Solapada 3 meses | Traditional Value | combinado | VW | solo largo | 1,07 | 0,68 | 0,20 | 2,27 | 1,03 | 0,66 | 0,16 | 1,83 | −64 | 0,15 | 248 | – |
| B | Trimestral | Traditional Value | combinado | VW | largo-corto | 0,18 | 0,15 | 0,03 | 0,25 | 0,11 | 0,09 | −0,04 | −0,32 | −68 | 0,26 | 215 | 250 |
| B | Trimestral | Traditional Value | combinado | VW | solo largo | 1,07 | 0,66 | 0,18 | 1,92 | 1,03 | 0,64 | 0,14 | 1,51 | −67 | 0,15 | 215 | – |
| B | Banda 20/40 | Traditional Value | combinado | VW | solo largo | 0,95 | 0,67 | 0,03 | 0,28 | 0,94 | 0,66 | 0,01 | 0,14 | −62 | 0,05 | 299 | – |
| B | Salida por valoración | Traditional Value | combinado | VW | solo largo | 0,92 | 0,67 | 0,01 | 0,08 | 0,91 | 0,66 | −0,00 | −0,05 | −59 | 0,04 | 325 | – |
| B | Auxiliar: mensual con N de valoración | Traditional Value | combinado | VW | largo-corto | 0,18 | 0,17 | 0,01 | 0,11 | 0,10 | 0,09 | −0,07 | −0,67 | −58 | 0,33 | 325 | 363 |
| B | Auxiliar: valoración con pesos restablecidos | Traditional Value | combinado | VW | largo-corto | 0,02 | 0,02 | −0,17 | −1,45 | −0,02 | −0,02 | −0,21 | −1,78 | −69 | 0,15 | 325 | 363 |
| B | Valoración con revisión anual | Traditional Value | combinado | VW | largo-corto | 0,11 | 0,11 | −0,05 | −0,47 | 0,07 | 0,07 | −0,09 | −0,84 | −68 | 0,16 | 272 | 303 |

## Carteras v3: seis modelos (no causal)

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C+D | Mensual | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,37 | 0,39 | 0,33 | 2,82 | 0,15 | 0,16 | 0,12 | 1,00 | −50 | 0,85 | 104 | 173 |
| C+D | Mensual | IA, 6 modelos (no causal) | combinado | EW | solo largo | 1,29 | 0,76 | 0,40 | 4,01 | 1,17 | 0,69 | 0,29 | 2,89 | −65 | 0,45 | 104 | – |
| E | Solapada 3 meses | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,20 | 0,22 | 0,17 | 1,59 | 0,08 | 0,09 | 0,05 | 0,51 | −53 | 0,46 | 138 | 220 |
| E | Solapada 3 meses | IA, 6 modelos (no causal) | combinado | EW | solo largo | 1,19 | 0,72 | 0,32 | 3,75 | 1,14 | 0,69 | 0,26 | 3,06 | −64 | 0,24 | 138 | – |
| E | Trimestral | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,19 | 0,21 | 0,16 | 1,56 | 0,07 | 0,08 | 0,03 | 0,34 | −52 | 0,48 | 103 | 172 |
| E | Trimestral | IA, 6 modelos (no causal) | combinado | EW | solo largo | 1,16 | 0,71 | 0,28 | 3,43 | 1,10 | 0,67 | 0,22 | 2,71 | −65 | 0,23 | 103 | – |
| E | Banda 20/40 | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,15 | 0,18 | 0,10 | 0,98 | 0,08 | 0,09 | 0,02 | 0,25 | −65 | 0,29 | 169 | 245 |
| E | Banda 20/40 | IA, 6 modelos (no causal) | combinado | EW | solo largo | 1,16 | 0,80 | 0,27 | 3,51 | 1,13 | 0,77 | 0,23 | 3,08 | −57 | 0,13 | 169 | – |
| E | Salida por valoración | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,11 | 0,13 | 0,04 | 0,42 | 0,05 | 0,06 | −0,02 | −0,21 | −66 | 0,23 | 194 | 276 |
| E | Salida por valoración | IA, 6 modelos (no causal) | combinado | EW | solo largo | 1,11 | 0,79 | 0,21 | 2,92 | 1,09 | 0,77 | 0,18 | 2,58 | −56 | 0,10 | 194 | – |
| auxiliar | Auxiliar: mensual con N de valoración | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,30 | 0,44 | 0,27 | 3,22 | 0,13 | 0,18 | 0,09 | 1,13 | −38 | 0,70 | 194 | 276 |
| auxiliar | Auxiliar: valoración con pesos restablecidos | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,32 | 0,43 | 0,30 | 3,34 | 0,24 | 0,33 | 0,22 | 2,47 | −40 | 0,31 | 194 | 276 |
| E | Valoración con revisión anual | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,15 | 0,18 | 0,10 | 0,97 | 0,08 | 0,09 | 0,02 | 0,20 | −64 | 0,30 | 169 | 247 |
| F | Valoración con filtro de confianza | IA, 6 modelos (no causal) | combinado | EW | largo-corto | 0,13 | 0,17 | 0,08 | 0,77 | 0,08 | 0,10 | 0,02 | 0,21 | −61 | 0,22 | 172 | 238 |
| C+D | Mensual | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,27 | 0,28 | 0,26 | 2,36 | 0,08 | 0,08 | 0,07 | 0,62 | −63 | 0,76 | 239 | 228 |
| C+D | Mensual | IA, 6 modelos (no causal) | combinado | VW | solo largo | 1,06 | 0,73 | 0,24 | 2,64 | 0,96 | 0,66 | 0,13 | 1,47 | −59 | 0,42 | 239 | – |
| E | Solapada 3 meses | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,18 | 0,20 | 0,17 | 1,65 | 0,07 | 0,08 | 0,06 | 0,61 | −59 | 0,43 | 306 | 291 |
| E | Solapada 3 meses | IA, 6 modelos (no causal) | combinado | VW | solo largo | 0,99 | 0,71 | 0,19 | 2,37 | 0,93 | 0,67 | 0,13 | 1,66 | −58 | 0,23 | 306 | – |
| E | Trimestral | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,22 | 0,24 | 0,19 | 1,72 | 0,11 | 0,12 | 0,08 | 0,71 | −58 | 0,43 | 237 | 227 |
| E | Trimestral | IA, 6 modelos (no causal) | combinado | VW | solo largo | 1,01 | 0,70 | 0,20 | 2,26 | 0,96 | 0,66 | 0,14 | 1,62 | −60 | 0,22 | 237 | – |
| E | Banda 20/40 | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,21 | 0,26 | 0,19 | 1,89 | 0,15 | 0,18 | 0,12 | 1,24 | −59 | 0,25 | 330 | 311 |
| E | Banda 20/40 | IA, 6 modelos (no causal) | combinado | VW | solo largo | 0,99 | 0,76 | 0,15 | 2,08 | 0,96 | 0,74 | 0,12 | 1,65 | −51 | 0,12 | 330 | – |
| E | Salida por valoración | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,14 | 0,19 | 0,11 | 1,06 | 0,09 | 0,12 | 0,06 | 0,56 | −58 | 0,19 | 370 | 350 |
| E | Salida por valoración | IA, 6 modelos (no causal) | combinado | VW | solo largo | 0,93 | 0,75 | 0,10 | 1,27 | 0,90 | 0,73 | 0,07 | 0,97 | −49 | 0,09 | 370 | – |
| auxiliar | Auxiliar: mensual con N de valoración | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,23 | 0,30 | 0,22 | 1,87 | 0,07 | 0,09 | 0,06 | 0,50 | −61 | 0,64 | 370 | 350 |
| auxiliar | Auxiliar: valoración con pesos restablecidos | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,14 | 0,19 | 0,11 | 1,10 | 0,08 | 0,11 | 0,05 | 0,48 | −59 | 0,24 | 370 | 350 |
| E | Valoración con revisión anual | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,17 | 0,20 | 0,14 | 1,30 | 0,10 | 0,12 | 0,07 | 0,63 | −59 | 0,27 | 334 | 317 |
| F | Valoración con filtro de confianza | IA, 6 modelos (no causal) | combinado | VW | largo-corto | 0,15 | 0,20 | 0,09 | 0,93 | 0,10 | 0,13 | 0,04 | 0,44 | −55 | 0,19 | 324 | 299 |

## Referencia: todas las empresas elegibles, sin costes

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| referencia | Universo elegible | – | – | EW | solo largo | 1,01 | 0,76 | 0,15 | 2,73 | 1,01 | 0,76 | 0,15 | 2,73 | −53 | – | – | – |
| referencia | Universo elegible | – | – | VW | solo largo | 0,81 | 0,69 | 0,08 | 2,69 | 0,81 | 0,69 | 0,08 | 2,69 | −50 | – | – | – |

## Catálogo congelado: familia A

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | Q5-Q1 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,16 | 0,19 | 0,20 | 1,60 | −0,22 | −0,26 | −0,18 | −1,45 | −69 | 1,51 | 237 | 219 |
| A | Q5-Q1 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,30 | 0,37 | 0,32 | 3,06 | −0,06 | −0,08 | −0,04 | −0,35 | −50 | 1,43 | 110 | 169 |
| A | Q5-Q1 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,13 | 0,17 | 0,16 | 1,39 | −0,26 | −0,33 | −0,24 | −2,16 | −71 | 1,59 | 234 | 223 |
| A | Q5-Q1 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,38 | 0,45 | 0,35 | 3,32 | 0,01 | 0,01 | −0,01 | −0,13 | −52 | 1,47 | 112 | 166 |
| A | Q5-Q1 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,14 | 0,17 | 0,13 | 1,01 | −0,28 | −0,32 | −0,29 | −2,23 | −76 | 1,68 | 232 | 227 |
| A | Q5-Q1 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,35 | 0,43 | 0,30 | 2,89 | −0,04 | −0,05 | −0,09 | −0,83 | −53 | 1,56 | 110 | 165 |
| A | Q5-Q1 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,23 | 0,25 | 0,28 | 2,04 | −0,07 | −0,08 | −0,02 | −0,13 | −65 | 1,20 | 238 | 221 |
| A | Q5-Q1 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,32 | 0,36 | 0,35 | 3,29 | 0,03 | 0,04 | 0,06 | 0,55 | −48 | 1,15 | 107 | 173 |
| A | Q5-Q1 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,16 | 0,20 | 0,14 | 1,17 | −0,16 | −0,19 | −0,18 | −1,42 | −72 | 1,28 | 234 | 224 |
| A | Q5-Q1 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,42 | 0,47 | 0,39 | 3,53 | 0,11 | 0,13 | 0,09 | 0,80 | −48 | 1,22 | 110 | 169 |
| A | Q5-Q1 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,18 | 0,20 | 0,12 | 0,88 | −0,17 | −0,18 | −0,22 | −1,67 | −78 | 1,37 | 232 | 228 |
| A | Q5-Q1 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,39 | 0,45 | 0,33 | 2,98 | 0,06 | 0,07 | −0,00 | −0,00 | −51 | 1,30 | 108 | 167 |
| A | Q5-Q1 | GBM L1 | lnm2b | VW | largo-corto | 0,10 | 0,11 | 0,17 | 1,17 | −0,23 | −0,25 | −0,16 | −1,16 | −71 | 1,30 | 236 | 221 |
| A | Q5-Q1 | GBM L1 | lnm2b | EW | largo-corto | 0,30 | 0,34 | 0,32 | 2,98 | −0,01 | −0,01 | 0,01 | 0,09 | −50 | 1,24 | 107 | 173 |
| A | Q5-Q1 | GBM L1 | lnv2a | VW | largo-corto | 0,16 | 0,19 | 0,15 | 1,32 | −0,20 | −0,24 | −0,21 | −1,88 | −68 | 1,42 | 231 | 228 |
| A | Q5-Q1 | GBM L1 | lnv2a | EW | largo-corto | 0,37 | 0,42 | 0,34 | 3,58 | 0,04 | 0,04 | 0,01 | 0,07 | −51 | 1,33 | 109 | 172 |
| A | Q5-Q1 | GBM L1 | lnv2s | VW | largo-corto | 0,31 | 0,33 | 0,23 | 1,59 | −0,06 | −0,07 | −0,14 | −0,96 | −74 | 1,47 | 230 | 230 |
| A | Q5-Q1 | GBM L1 | lnv2s | EW | largo-corto | 0,40 | 0,46 | 0,32 | 3,07 | 0,06 | 0,06 | −0,02 | −0,20 | −52 | 1,37 | 107 | 168 |
| A | Q5-Q1 | Random forest | lnm2b | VW | largo-corto | 0,17 | 0,17 | 0,20 | 1,46 | −0,07 | −0,07 | −0,04 | −0,32 | −71 | 0,97 | 238 | 220 |
| A | Q5-Q1 | Random forest | lnm2b | EW | largo-corto | 0,28 | 0,30 | 0,29 | 2,49 | 0,04 | 0,04 | 0,05 | 0,41 | −53 | 0,98 | 105 | 176 |
| A | Q5-Q1 | Random forest | lnv2a | VW | largo-corto | 0,20 | 0,22 | 0,14 | 1,00 | −0,05 | −0,05 | −0,11 | −0,79 | −71 | 0,98 | 230 | 228 |
| A | Q5-Q1 | Random forest | lnv2a | EW | largo-corto | 0,39 | 0,40 | 0,36 | 3,13 | 0,15 | 0,16 | 0,12 | 1,03 | −53 | 0,96 | 106 | 175 |
| A | Q5-Q1 | Random forest | lnv2s | VW | largo-corto | 0,23 | 0,24 | 0,10 | 0,71 | −0,02 | −0,02 | −0,15 | −1,05 | −77 | 1,01 | 227 | 234 |
| A | Q5-Q1 | Random forest | lnv2s | EW | largo-corto | 0,40 | 0,42 | 0,30 | 2,51 | 0,15 | 0,16 | 0,05 | 0,44 | −53 | 1,00 | 103 | 175 |
| A | Q5-Q1 | CatBoost | lnm2b | VW | largo-corto | 0,21 | 0,22 | 0,30 | 1,90 | −0,10 | −0,11 | −0,01 | −0,07 | −71 | 1,22 | 239 | 219 |
| A | Q5-Q1 | CatBoost | lnm2b | EW | largo-corto | 0,33 | 0,39 | 0,36 | 3,21 | 0,05 | 0,05 | 0,07 | 0,61 | −50 | 1,15 | 110 | 170 |
| A | Q5-Q1 | CatBoost | lnv2a | VW | largo-corto | 0,18 | 0,21 | 0,16 | 1,22 | −0,13 | −0,16 | −0,15 | −1,16 | −71 | 1,26 | 233 | 226 |
| A | Q5-Q1 | CatBoost | lnv2a | EW | largo-corto | 0,41 | 0,47 | 0,39 | 3,43 | 0,11 | 0,13 | 0,10 | 0,85 | −46 | 1,18 | 110 | 169 |
| A | Q5-Q1 | CatBoost | lnv2s | VW | largo-corto | 0,17 | 0,19 | 0,10 | 0,76 | −0,18 | −0,20 | −0,25 | −1,94 | −74 | 1,38 | 233 | 228 |
| A | Q5-Q1 | CatBoost | lnv2s | EW | largo-corto | 0,39 | 0,45 | 0,33 | 2,98 | 0,07 | 0,08 | 0,01 | 0,08 | −52 | 1,27 | 109 | 167 |
| A | Q5-Q1 | GBM + LASSO | lnm2b | VW | largo-corto | 0,15 | 0,17 | 0,19 | 1,43 | −0,19 | −0,22 | −0,15 | −1,16 | −69 | 1,36 | 241 | 218 |
| A | Q5-Q1 | GBM + LASSO | lnm2b | EW | largo-corto | 0,31 | 0,38 | 0,33 | 3,04 | −0,02 | −0,02 | −0,00 | −0,03 | −47 | 1,31 | 109 | 170 |
| A | Q5-Q1 | GBM + LASSO | lnv2a | VW | largo-corto | 0,14 | 0,17 | 0,16 | 1,40 | −0,22 | −0,28 | −0,20 | −1,83 | −73 | 1,43 | 237 | 221 |
| A | Q5-Q1 | GBM + LASSO | lnv2a | EW | largo-corto | 0,36 | 0,43 | 0,34 | 3,13 | 0,03 | 0,03 | 0,01 | 0,06 | −51 | 1,33 | 111 | 167 |
| A | Q5-Q1 | GBM + LASSO | lnv2s | VW | largo-corto | 0,18 | 0,21 | 0,16 | 1,20 | −0,19 | −0,22 | −0,22 | −1,75 | −76 | 1,51 | 234 | 226 |
| A | Q5-Q1 | GBM + LASSO | lnv2s | EW | largo-corto | 0,39 | 0,46 | 0,35 | 3,16 | 0,04 | 0,04 | −0,01 | −0,06 | −51 | 1,42 | 108 | 166 |
| A | long-only Q5 | GBM paper (L2) | lnm2b | VW | solo largo | 0,96 | 0,71 | 0,19 | 2,15 | 0,75 | 0,55 | −0,02 | −0,28 | −57 | 0,86 | 237 | – |
| A | long-only Q5 | GBM paper (L2) | lnm2b | EW | solo largo | 1,25 | 0,75 | 0,40 | 4,66 | 1,06 | 0,64 | 0,21 | 2,42 | −65 | 0,78 | 110 | – |
| A | long-only Q5 | GBM paper (L2) | lnv2a | VW | solo largo | 0,89 | 0,64 | 0,09 | 1,20 | 0,67 | 0,48 | −0,12 | −1,57 | −62 | 0,87 | 234 | – |
| A | long-only Q5 | GBM paper (L2) | lnv2a | EW | solo largo | 1,28 | 0,76 | 0,40 | 4,60 | 1,09 | 0,65 | 0,21 | 2,39 | −66 | 0,77 | 112 | – |
| A | long-only Q5 | GBM paper (L2) | lnv2s | VW | solo largo | 0,94 | 0,68 | 0,16 | 1,85 | 0,71 | 0,51 | −0,08 | −0,91 | −58 | 0,96 | 232 | – |
| A | long-only Q5 | GBM paper (L2) | lnv2s | EW | solo largo | 1,29 | 0,77 | 0,40 | 4,76 | 1,08 | 0,65 | 0,20 | 2,31 | −66 | 0,83 | 110 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnm2b | VW | solo largo | 1,04 | 0,75 | 0,28 | 2,55 | 0,86 | 0,62 | 0,11 | 0,97 | −53 | 0,69 | 238 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnm2b | EW | solo largo | 1,28 | 0,75 | 0,44 | 4,78 | 1,13 | 0,66 | 0,28 | 3,06 | −66 | 0,63 | 107 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnv2a | VW | solo largo | 0,92 | 0,67 | 0,09 | 1,13 | 0,74 | 0,54 | −0,08 | −1,03 | −56 | 0,70 | 234 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnv2a | EW | solo largo | 1,30 | 0,76 | 0,41 | 4,62 | 1,14 | 0,67 | 0,25 | 2,84 | −66 | 0,63 | 110 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnv2s | VW | solo largo | 0,98 | 0,72 | 0,15 | 1,79 | 0,79 | 0,58 | −0,04 | −0,48 | −56 | 0,78 | 232 | – |
| A | long-only Q5 | GBM tuned (M6a) | lnv2s | EW | solo largo | 1,32 | 0,78 | 0,42 | 4,77 | 1,14 | 0,68 | 0,24 | 2,78 | −66 | 0,70 | 108 | – |
| A | long-only Q1 | GBM paper (L2) | lnm2b | VW | solo caras | 0,80 | 0,62 | −0,01 | −0,11 | 0,64 | 0,49 | −0,17 | −2,59 | −66 | 0,65 | – | 219 |
| A | long-only Q1 | GBM paper (L2) | lnm2b | EW | solo caras | 0,95 | 0,67 | 0,08 | 1,10 | 0,79 | 0,55 | −0,08 | −1,13 | −55 | 0,66 | – | 169 |
| A | long-only Q1 | GBM paper (L2) | lnv2a | VW | solo caras | 0,76 | 0,57 | −0,06 | −0,85 | 0,58 | 0,44 | −0,24 | −3,31 | −72 | 0,72 | – | 223 |
| A | long-only Q1 | GBM paper (L2) | lnv2a | EW | solo caras | 0,91 | 0,64 | 0,05 | 0,63 | 0,73 | 0,52 | −0,13 | −1,82 | −56 | 0,70 | – | 166 |
| A | long-only Q1 | GBM paper (L2) | lnv2s | VW | solo caras | 0,80 | 0,59 | 0,03 | 0,37 | 0,62 | 0,46 | −0,15 | −1,95 | −73 | 0,72 | – | 227 |
| A | long-only Q1 | GBM paper (L2) | lnv2s | EW | solo caras | 0,93 | 0,66 | 0,10 | 1,40 | 0,75 | 0,53 | −0,08 | −1,18 | −55 | 0,73 | – | 165 |
| A | long-only Q1 | GBM tuned (M6a) | lnm2b | VW | solo caras | 0,81 | 0,62 | −0,00 | −0,06 | 0,68 | 0,52 | −0,13 | −1,96 | −66 | 0,51 | – | 221 |
| A | long-only Q1 | GBM tuned (M6a) | lnm2b | EW | solo caras | 0,96 | 0,67 | 0,09 | 1,19 | 0,83 | 0,58 | −0,04 | −0,58 | −54 | 0,52 | – | 173 |
| A | long-only Q1 | GBM tuned (M6a) | lnv2a | VW | solo caras | 0,76 | 0,57 | −0,05 | −0,68 | 0,61 | 0,46 | −0,20 | −2,56 | −72 | 0,57 | – | 224 |
| A | long-only Q1 | GBM tuned (M6a) | lnv2a | EW | solo caras | 0,88 | 0,62 | 0,02 | 0,25 | 0,74 | 0,52 | −0,13 | −1,76 | −56 | 0,58 | – | 169 |
| A | long-only Q1 | GBM tuned (M6a) | lnv2s | VW | solo caras | 0,81 | 0,59 | 0,04 | 0,43 | 0,66 | 0,48 | −0,11 | −1,37 | −75 | 0,59 | – | 228 |
| A | long-only Q1 | GBM tuned (M6a) | lnv2s | EW | solo caras | 0,93 | 0,65 | 0,09 | 1,30 | 0,78 | 0,55 | −0,06 | −0,86 | −56 | 0,60 | – | 167 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,43 | 0,22 | 0,53 | 1,75 | −0,05 | −0,03 | 0,04 | 0,15 | −78 | 1,94 | 44 | 45 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,26 | 0,21 | 0,30 | 1,78 | −0,14 | −0,12 | −0,12 | −0,70 | −68 | 1,64 | 46 | 47 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,13 | 0,08 | 0,09 | 0,37 | −0,41 | −0,25 | −0,45 | −1,86 | −88 | 2,15 | 44 | 45 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,41 | 0,32 | 0,37 | 2,31 | −0,01 | −0,01 | −0,05 | −0,35 | −73 | 1,68 | 46 | 46 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,36 | 0,21 | 0,27 | 0,98 | −0,20 | −0,12 | −0,29 | −1,03 | −83 | 2,23 | 44 | 45 |
| A | top-k minus bottom-k k=50 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,46 | 0,41 | 0,37 | 2,31 | 0,02 | 0,02 | −0,08 | −0,48 | −66 | 1,78 | 46 | 46 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,40 | 0,18 | 0,48 | 1,32 | 0,02 | 0,01 | 0,10 | 0,27 | −84 | 1,52 | 44 | 46 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,29 | 0,21 | 0,29 | 1,74 | −0,03 | −0,02 | −0,03 | −0,21 | −69 | 1,31 | 46 | 47 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,38 | 0,22 | 0,30 | 1,04 | −0,08 | −0,05 | −0,16 | −0,54 | −74 | 1,84 | 44 | 45 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,36 | 0,27 | 0,34 | 2,08 | 0,00 | 0,00 | −0,02 | −0,12 | −70 | 1,43 | 46 | 46 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,52 | 0,30 | 0,35 | 1,33 | 0,05 | 0,03 | −0,13 | −0,49 | −81 | 1,91 | 44 | 45 |
| A | top-k minus bottom-k k=50 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,48 | 0,39 | 0,38 | 2,42 | 0,10 | 0,08 | 0,00 | 0,00 | −68 | 1,50 | 46 | 46 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,14 | 0,11 | 0,17 | 0,93 | −0,30 | −0,24 | −0,27 | −1,49 | −79 | 1,77 | 90 | 91 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,26 | 0,27 | 0,26 | 2,28 | −0,12 | −0,12 | −0,11 | −0,99 | −56 | 1,50 | 94 | 93 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,12 | 0,09 | 0,07 | 0,36 | −0,35 | −0,27 | −0,40 | −2,03 | −82 | 1,89 | 90 | 91 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,37 | 0,39 | 0,32 | 2,76 | −0,01 | −0,01 | −0,06 | −0,55 | −56 | 1,53 | 93 | 93 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,20 | 0,15 | 0,07 | 0,39 | −0,32 | −0,24 | −0,45 | −2,53 | −80 | 2,06 | 90 | 90 |
| A | top-k minus bottom-k k=100 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,36 | 0,40 | 0,27 | 2,40 | −0,05 | −0,05 | −0,14 | −1,24 | −57 | 1,63 | 94 | 93 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,34 | 0,22 | 0,46 | 2,14 | −0,03 | −0,02 | 0,10 | 0,45 | −62 | 1,45 | 90 | 92 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,26 | 0,25 | 0,26 | 2,20 | −0,04 | −0,04 | −0,04 | −0,37 | −56 | 1,20 | 94 | 94 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,22 | 0,16 | 0,15 | 0,69 | −0,18 | −0,13 | −0,26 | −1,23 | −67 | 1,60 | 90 | 91 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,39 | 0,38 | 0,33 | 2,70 | 0,07 | 0,07 | 0,01 | 0,09 | −54 | 1,27 | 93 | 93 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,19 | 0,14 | 0,05 | 0,28 | −0,25 | −0,18 | −0,38 | −2,02 | −81 | 1,73 | 89 | 90 |
| A | top-k minus bottom-k k=100 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,38 | 0,39 | 0,28 | 2,38 | 0,04 | 0,04 | −0,06 | −0,49 | −57 | 1,36 | 93 | 93 |
| A | terciles T3-T1 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,09 | 0,13 | 0,18 | 1,48 | −0,23 | −0,33 | −0,14 | −1,13 | −65 | 1,27 | 381 | 355 |
| A | terciles T3-T1 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,26 | 0,42 | 0,27 | 3,43 | −0,05 | −0,08 | −0,04 | −0,46 | −42 | 1,22 | 196 | 269 |
| A | terciles T3-T1 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,15 | 0,23 | 0,20 | 1,65 | −0,17 | −0,25 | −0,13 | −1,09 | −65 | 1,30 | 381 | 360 |
| A | terciles T3-T1 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,32 | 0,52 | 0,31 | 3,80 | 0,01 | 0,01 | 0,00 | 0,01 | −41 | 1,25 | 198 | 267 |
| A | terciles T3-T1 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,14 | 0,19 | 0,10 | 0,94 | −0,21 | −0,29 | −0,24 | −2,17 | −68 | 1,38 | 376 | 365 |
| A | terciles T3-T1 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,27 | 0,43 | 0,22 | 2,91 | −0,07 | −0,11 | −0,11 | −1,41 | −47 | 1,32 | 197 | 266 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,18 | 0,25 | 0,24 | 2,03 | −0,07 | −0,10 | −0,01 | −0,10 | −58 | 1,00 | 380 | 357 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,27 | 0,42 | 0,29 | 3,66 | 0,02 | 0,03 | 0,04 | 0,56 | −37 | 0,99 | 191 | 275 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,13 | 0,18 | 0,15 | 1,14 | −0,13 | −0,19 | −0,11 | −0,81 | −67 | 1,05 | 380 | 361 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,36 | 0,54 | 0,35 | 3,91 | 0,10 | 0,15 | 0,09 | 0,98 | −38 | 1,03 | 195 | 271 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,16 | 0,21 | 0,13 | 1,04 | −0,12 | −0,17 | −0,16 | −1,32 | −68 | 1,13 | 377 | 364 |
| A | terciles T3-T1 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,29 | 0,45 | 0,24 | 3,01 | 0,02 | 0,03 | −0,04 | −0,45 | −46 | 1,10 | 194 | 269 |
| A | deciles D10-D1 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,14 | 0,13 | 0,17 | 1,10 | −0,29 | −0,26 | −0,26 | −1,66 | −76 | 1,74 | 127 | 116 |
| A | deciles D10-D1 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,36 | 0,31 | 0,39 | 2,48 | −0,05 | −0,05 | −0,02 | −0,10 | −59 | 1,63 | 50 | 91 |
| A | deciles D10-D1 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,23 | 0,21 | 0,24 | 1,54 | −0,24 | −0,22 | −0,23 | −1,51 | −73 | 1,90 | 121 | 118 |
| A | deciles D10-D1 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,44 | 0,37 | 0,42 | 2,90 | 0,02 | 0,02 | 0,00 | 0,03 | −63 | 1,67 | 51 | 87 |
| A | deciles D10-D1 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,23 | 0,21 | 0,16 | 0,92 | −0,28 | −0,25 | −0,35 | −2,06 | −80 | 2,02 | 120 | 120 |
| A | deciles D10-D1 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,46 | 0,42 | 0,42 | 2,64 | 0,01 | 0,01 | −0,03 | −0,16 | −59 | 1,77 | 49 | 85 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,21 | 0,17 | 0,32 | 1,90 | −0,15 | −0,12 | −0,03 | −0,19 | −69 | 1,42 | 127 | 118 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,38 | 0,29 | 0,42 | 2,42 | 0,05 | 0,04 | 0,08 | 0,49 | −57 | 1,32 | 48 | 94 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,22 | 0,20 | 0,18 | 1,02 | −0,18 | −0,17 | −0,22 | −1,27 | −73 | 1,59 | 120 | 120 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,47 | 0,38 | 0,46 | 2,92 | 0,12 | 0,10 | 0,11 | 0,68 | −59 | 1,41 | 50 | 90 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,21 | 0,18 | 0,10 | 0,60 | −0,21 | −0,19 | −0,32 | −1,86 | −79 | 1,68 | 120 | 122 |
| A | deciles D10-D1 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,49 | 0,41 | 0,44 | 2,76 | 0,11 | 0,10 | 0,06 | 0,41 | −60 | 1,49 | 48 | 88 |
| A | sector-neutral TRBC | GBM paper (L2) | lnm2b | VW | largo-corto | 0,18 | 0,23 | 0,19 | 1,52 | −0,26 | −0,33 | −0,26 | −2,13 | −68 | 1,79 | 217 | 219 |
| A | sector-neutral TRBC | GBM paper (L2) | lnm2b | EW | largo-corto | 0,35 | 0,45 | 0,34 | 3,25 | −0,04 | −0,05 | −0,05 | −0,46 | −44 | 1,56 | 99 | 166 |
| A | sector-neutral TRBC | GBM paper (L2) | lnv2a | VW | largo-corto | 0,22 | 0,29 | 0,21 | 1,89 | −0,23 | −0,30 | −0,25 | −2,20 | −64 | 1,83 | 216 | 219 |
| A | sector-neutral TRBC | GBM paper (L2) | lnv2a | EW | largo-corto | 0,43 | 0,53 | 0,39 | 3,59 | 0,04 | 0,05 | −0,00 | −0,04 | −43 | 1,59 | 102 | 163 |
| A | sector-neutral TRBC | GBM paper (L2) | lnv2s | VW | largo-corto | 0,19 | 0,23 | 0,13 | 1,07 | −0,29 | −0,35 | −0,35 | −2,93 | −71 | 1,92 | 217 | 218 |
| A | sector-neutral TRBC | GBM paper (L2) | lnv2s | EW | largo-corto | 0,39 | 0,51 | 0,34 | 3,14 | −0,03 | −0,04 | −0,09 | −0,80 | −44 | 1,68 | 102 | 159 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,26 | 0,30 | 0,33 | 2,55 | −0,10 | −0,12 | −0,03 | −0,26 | −54 | 1,46 | 217 | 219 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,40 | 0,45 | 0,41 | 3,45 | 0,08 | 0,09 | 0,09 | 0,75 | −40 | 1,28 | 96 | 170 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,22 | 0,29 | 0,21 | 1,95 | −0,16 | −0,21 | −0,18 | −1,67 | −58 | 1,53 | 216 | 219 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,47 | 0,55 | 0,44 | 3,88 | 0,13 | 0,16 | 0,10 | 0,90 | −38 | 1,34 | 100 | 165 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,17 | 0,21 | 0,10 | 0,81 | −0,23 | −0,27 | −0,30 | −2,54 | −69 | 1,60 | 216 | 219 |
| A | sector-neutral TRBC | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,42 | 0,50 | 0,34 | 3,10 | 0,06 | 0,08 | −0,01 | −0,12 | −44 | 1,41 | 100 | 161 |
| A | sector-neutral FF12 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,28 | 0,31 | 0,36 | 2,29 | −0,17 | −0,19 | −0,10 | −0,64 | −59 | 1,82 | 160 | 163 |
| A | sector-neutral FF12 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,33 | 0,41 | 0,33 | 2,81 | −0,07 | −0,09 | −0,07 | −0,57 | −49 | 1,60 | 75 | 123 |
| A | sector-neutral FF12 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,23 | 0,28 | 0,25 | 1,80 | −0,24 | −0,28 | −0,21 | −1,52 | −65 | 1,88 | 160 | 163 |
| A | sector-neutral FF12 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,37 | 0,44 | 0,34 | 2,92 | −0,04 | −0,05 | −0,07 | −0,61 | −51 | 1,62 | 77 | 121 |
| A | sector-neutral FF12 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,34 | 0,41 | 0,30 | 2,06 | −0,15 | −0,18 | −0,19 | −1,32 | −63 | 1,97 | 161 | 162 |
| A | sector-neutral FF12 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,36 | 0,46 | 0,30 | 2,52 | −0,08 | −0,10 | −0,13 | −1,11 | −52 | 1,73 | 77 | 118 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,39 | 0,41 | 0,47 | 3,02 | 0,02 | 0,02 | 0,09 | 0,58 | −51 | 1,51 | 160 | 163 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,42 | 0,47 | 0,42 | 3,35 | 0,08 | 0,10 | 0,08 | 0,68 | −40 | 1,33 | 72 | 125 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,33 | 0,37 | 0,36 | 2,42 | −0,07 | −0,08 | −0,03 | −0,21 | −55 | 1,58 | 160 | 163 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,42 | 0,49 | 0,39 | 3,12 | 0,08 | 0,09 | 0,04 | 0,34 | −43 | 1,38 | 75 | 122 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,30 | 0,36 | 0,26 | 1,64 | −0,11 | −0,13 | −0,16 | −1,01 | −62 | 1,65 | 160 | 163 |
| A | sector-neutral FF12 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,35 | 0,43 | 0,28 | 2,39 | −0,02 | −0,02 | −0,08 | −0,68 | −50 | 1,46 | 76 | 119 |
| A | size x eps size_group=1 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,91 | 0,84 | 1,02 | 5,14 | 0,51 | 0,47 | 0,62 | 3,16 | −40 | 1,60 | 109 | 106 |
| A | size x eps size_group=1 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,73 | 0,56 | 0,79 | 3,20 | 0,26 | 0,20 | 0,32 | 1,30 | −48 | 1,90 | 18 | 39 |
| A | size x eps size_group=1 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,96 | 0,92 | 1,04 | 5,15 | 0,55 | 0,52 | 0,63 | 3,14 | −41 | 1,64 | 110 | 106 |
| A | size x eps size_group=1 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,85 | 0,63 | 0,87 | 3,32 | 0,37 | 0,27 | 0,39 | 1,50 | −55 | 1,93 | 18 | 37 |
| A | size x eps size_group=1 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,88 | 0,93 | 0,93 | 4,67 | 0,44 | 0,47 | 0,50 | 2,52 | −46 | 1,73 | 109 | 106 |
| A | size x eps size_group=1 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,75 | 0,62 | 0,77 | 3,08 | 0,25 | 0,20 | 0,27 | 1,08 | −60 | 2,02 | 18 | 35 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,94 | 0,78 | 1,04 | 5,05 | 0,61 | 0,51 | 0,71 | 3,48 | −41 | 1,32 | 109 | 106 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,87 | 0,58 | 0,91 | 3,43 | 0,46 | 0,31 | 0,50 | 1,89 | −51 | 1,65 | 16 | 42 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 1,02 | 0,95 | 1,10 | 5,45 | 0,66 | 0,62 | 0,74 | 3,72 | −36 | 1,44 | 109 | 107 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,92 | 0,67 | 0,96 | 3,52 | 0,49 | 0,36 | 0,53 | 1,95 | −50 | 1,73 | 17 | 38 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,99 | 0,99 | 1,02 | 4,99 | 0,62 | 0,62 | 0,65 | 3,19 | −38 | 1,49 | 108 | 107 |
| A | size x eps size_group=1 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,93 | 0,71 | 0,91 | 3,26 | 0,48 | 0,37 | 0,45 | 1,65 | −54 | 1,80 | 18 | 36 |
| A | size x eps size_group=2 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,27 | 0,29 | 0,26 | 1,84 | −0,11 | −0,12 | −0,12 | −0,85 | −54 | 1,52 | 53 | 66 |
| A | size x eps size_group=2 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,26 | 0,29 | 0,24 | 1,78 | −0,12 | −0,13 | −0,15 | −1,16 | −55 | 1,54 | 53 | 66 |
| A | size x eps size_group=2 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,40 | 0,41 | 0,38 | 2,67 | 0,01 | 0,01 | −0,01 | −0,07 | −51 | 1,54 | 53 | 66 |
| A | size x eps size_group=2 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,37 | 0,39 | 0,31 | 2,32 | −0,02 | −0,02 | −0,09 | −0,64 | −53 | 1,57 | 53 | 66 |
| A | size x eps size_group=2 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,36 | 0,38 | 0,29 | 2,18 | −0,05 | −0,06 | −0,12 | −0,90 | −52 | 1,64 | 52 | 67 |
| A | size x eps size_group=2 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,35 | 0,38 | 0,25 | 1,96 | −0,07 | −0,07 | −0,16 | −1,28 | −52 | 1,66 | 52 | 67 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,26 | 0,26 | 0,30 | 2,04 | −0,05 | −0,05 | −0,01 | −0,09 | −53 | 1,25 | 53 | 67 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,27 | 0,27 | 0,26 | 1,85 | −0,05 | −0,05 | −0,06 | −0,43 | −54 | 1,28 | 53 | 67 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,44 | 0,43 | 0,40 | 2,77 | 0,11 | 0,11 | 0,07 | 0,52 | −46 | 1,30 | 52 | 67 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,42 | 0,42 | 0,35 | 2,56 | 0,08 | 0,09 | 0,02 | 0,12 | −48 | 1,33 | 52 | 67 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,38 | 0,38 | 0,30 | 2,15 | 0,03 | 0,04 | −0,05 | −0,33 | −50 | 1,38 | 51 | 68 |
| A | size x eps size_group=2 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,40 | 0,41 | 0,29 | 2,23 | 0,05 | 0,05 | −0,06 | −0,47 | −50 | 1,41 | 51 | 68 |
| A | size x eps size_group=3 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,04 | 0,04 | 0,12 | 0,89 | −0,35 | −0,40 | −0,26 | −1,91 | −77 | 1,53 | 53 | 61 |
| A | size x eps size_group=3 | GBM paper (L2) | lnm2b | EW | largo-corto | −0,00 | −0,00 | 0,06 | 0,60 | −0,36 | −0,42 | −0,30 | −2,87 | −78 | 1,42 | 53 | 61 |
| A | size x eps size_group=3 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,08 | 0,09 | 0,12 | 0,87 | −0,33 | −0,39 | −0,28 | −2,01 | −76 | 1,62 | 52 | 61 |
| A | size x eps size_group=3 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,03 | 0,03 | 0,04 | 0,37 | −0,34 | −0,39 | −0,33 | −2,96 | −76 | 1,46 | 52 | 61 |
| A | size x eps size_group=3 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,09 | 0,09 | 0,07 | 0,50 | −0,33 | −0,36 | −0,34 | −2,35 | −78 | 1,66 | 51 | 61 |
| A | size x eps size_group=3 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,03 | 0,03 | −0,01 | −0,12 | −0,36 | −0,41 | −0,40 | −3,70 | −78 | 1,53 | 51 | 61 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,13 | 0,14 | 0,20 | 1,42 | −0,17 | −0,18 | −0,10 | −0,71 | −69 | 1,20 | 52 | 62 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,00 | 0,00 | 0,04 | 0,37 | −0,28 | −0,31 | −0,25 | −2,32 | −72 | 1,13 | 52 | 62 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,08 | 0,09 | 0,11 | 0,73 | −0,25 | −0,28 | −0,22 | −1,42 | −75 | 1,31 | 52 | 61 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,05 | 0,05 | 0,05 | 0,41 | −0,25 | −0,29 | −0,26 | −2,25 | −70 | 1,21 | 52 | 61 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,12 | 0,12 | 0,11 | 0,73 | −0,23 | −0,23 | −0,23 | −1,47 | −79 | 1,37 | 51 | 62 |
| A | size x eps size_group=3 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,02 | 0,02 | −0,01 | −0,13 | −0,30 | −0,32 | −0,33 | −2,98 | −75 | 1,26 | 51 | 62 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,24 | 0,25 | 0,24 | 1,50 | −0,17 | −0,18 | −0,17 | −1,06 | −73 | 1,64 | 91 | 219 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,31 | 0,40 | 0,33 | 2,44 | −0,07 | −0,09 | −0,05 | −0,39 | −54 | 1,51 | 40 | 169 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,24 | 0,27 | 0,23 | 1,65 | −0,18 | −0,20 | −0,19 | −1,33 | −71 | 1,68 | 94 | 223 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,44 | 0,54 | 0,44 | 3,27 | 0,06 | 0,07 | 0,05 | 0,41 | −49 | 1,52 | 43 | 166 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,25 | 0,27 | 0,23 | 1,39 | −0,19 | −0,20 | −0,20 | −1,22 | −73 | 1,74 | 93 | 227 |
| A | value + quality Q5-Q1 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,44 | 0,57 | 0,40 | 3,21 | 0,04 | 0,05 | −0,00 | −0,00 | −45 | 1,60 | 42 | 165 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,32 | 0,30 | 0,34 | 1,88 | −0,02 | −0,02 | 0,00 | 0,02 | −72 | 1,34 | 89 | 221 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,39 | 0,46 | 0,40 | 2,89 | 0,08 | 0,09 | 0,09 | 0,63 | −49 | 1,24 | 38 | 173 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,32 | 0,33 | 0,27 | 1,74 | −0,03 | −0,03 | −0,07 | −0,46 | −70 | 1,38 | 95 | 224 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,47 | 0,55 | 0,44 | 3,28 | 0,15 | 0,17 | 0,12 | 0,90 | −50 | 1,28 | 43 | 169 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,23 | 0,23 | 0,16 | 0,93 | −0,13 | −0,13 | −0,20 | −1,13 | −77 | 1,45 | 94 | 228 |
| A | value + quality Q5-Q1 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,46 | 0,56 | 0,41 | 3,18 | 0,12 | 0,15 | 0,07 | 0,58 | −49 | 1,35 | 42 | 167 |
| A | value + quality long-only Q5 | GBM paper (L2) | lnm2b | VW | solo largo | 1,04 | 0,72 | 0,23 | 1,79 | 0,79 | 0,55 | −0,01 | −0,11 | −47 | 1,00 | 91 | – |
| A | value + quality long-only Q5 | GBM paper (L2) | lnm2b | EW | solo largo | 1,26 | 0,78 | 0,41 | 3,32 | 1,05 | 0,65 | 0,19 | 1,59 | −64 | 0,85 | 40 | – |
| A | value + quality long-only Q5 | GBM paper (L2) | lnv2a | VW | solo largo | 1,00 | 0,69 | 0,17 | 1,50 | 0,76 | 0,53 | −0,07 | −0,60 | −52 | 0,96 | 94 | – |
| A | value + quality long-only Q5 | GBM paper (L2) | lnv2a | EW | solo largo | 1,34 | 0,83 | 0,48 | 4,02 | 1,14 | 0,71 | 0,27 | 2,30 | −64 | 0,82 | 43 | – |
| A | value + quality long-only Q5 | GBM paper (L2) | lnv2s | VW | solo largo | 1,05 | 0,74 | 0,26 | 2,08 | 0,80 | 0,56 | 0,01 | 0,07 | −47 | 1,01 | 93 | – |
| A | value + quality long-only Q5 | GBM paper (L2) | lnv2s | EW | solo largo | 1,37 | 0,87 | 0,50 | 4,51 | 1,15 | 0,73 | 0,28 | 2,55 | −60 | 0,87 | 42 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnm2b | VW | solo largo | 1,12 | 0,78 | 0,34 | 2,16 | 0,91 | 0,63 | 0,13 | 0,82 | −42 | 0,83 | 89 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnm2b | EW | solo largo | 1,36 | 0,83 | 0,49 | 3,71 | 1,18 | 0,72 | 0,30 | 2,34 | −62 | 0,72 | 38 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnv2a | VW | solo largo | 1,07 | 0,74 | 0,22 | 1,82 | 0,87 | 0,60 | 0,02 | 0,17 | −46 | 0,81 | 95 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnv2a | EW | solo largo | 1,35 | 0,83 | 0,46 | 3,78 | 1,18 | 0,72 | 0,28 | 2,35 | −63 | 0,70 | 43 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnv2s | VW | solo largo | 1,04 | 0,72 | 0,20 | 1,53 | 0,82 | 0,57 | −0,01 | −0,11 | −46 | 0,86 | 94 | – |
| A | value + quality long-only Q5 | GBM tuned (M6a) | lnv2s | EW | solo largo | 1,39 | 0,88 | 0,50 | 4,31 | 1,21 | 0,76 | 0,32 | 2,72 | −60 | 0,75 | 42 | – |

## Catálogo congelado: familia B (referencias del paper)

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | Q5-Q1 benchmark | benchmark | BL_m2b | VW | largo-corto | 0,17 | 0,14 | 0,10 | 0,50 | −0,17 | −0,14 | −0,24 | −1,25 | −69 | 1,35 | 117 | 115 |
| B | Q5-Q1 benchmark | benchmark | BL_m2b | EW | largo-corto | 0,22 | 0,26 | 0,13 | 0,85 | −0,11 | −0,12 | −0,20 | −1,35 | −58 | 1,32 | 53 | 84 |
| B | Q5-Q1 benchmark | benchmark | BL_v2a | VW | largo-corto | −0,03 | −0,02 | −0,08 | −0,43 | −0,34 | −0,28 | −0,39 | −2,13 | −81 | 1,25 | 109 | 119 |
| B | Q5-Q1 benchmark | benchmark | BL_v2a | EW | largo-corto | 0,24 | 0,26 | 0,16 | 1,09 | −0,04 | −0,05 | −0,12 | −0,78 | −50 | 1,13 | 53 | 92 |
| B | Q5-Q1 benchmark | benchmark | BL_v2s | VW | largo-corto | 0,21 | 0,19 | 0,03 | 0,13 | −0,16 | −0,14 | −0,34 | −1,63 | −76 | 1,47 | 121 | 103 |
| B | Q5-Q1 benchmark | benchmark | BL_v2s | EW | largo-corto | 0,39 | 0,43 | 0,39 | 1,94 | 0,05 | 0,06 | 0,06 | 0,29 | −41 | 1,34 | 50 | 80 |
| B | Q5-Q1 benchmark | benchmark | IND_m2b | VW | largo-corto | −0,08 | −0,06 | −0,13 | −0,83 | −0,28 | −0,23 | −0,34 | −2,09 | −80 | 0,82 | 161 | 156 |
| B | Q5-Q1 benchmark | benchmark | IND_m2b | EW | largo-corto | −0,05 | −0,05 | −0,14 | −1,34 | −0,26 | −0,26 | −0,35 | −3,42 | −77 | 0,84 | 62 | 128 |
| B | Q5-Q1 benchmark | benchmark | IND_v2a | VW | largo-corto | 0,06 | 0,05 | −0,06 | −0,32 | −0,10 | −0,10 | −0,22 | −1,24 | −68 | 0,64 | 155 | 158 |
| B | Q5-Q1 benchmark | benchmark | IND_v2a | EW | largo-corto | 0,13 | 0,13 | 0,05 | 0,41 | −0,04 | −0,04 | −0,12 | −1,01 | −63 | 0,69 | 67 | 123 |
| B | Q5-Q1 benchmark | benchmark | IND_v2s | VW | largo-corto | 0,18 | 0,15 | −0,08 | −0,39 | −0,01 | −0,01 | −0,27 | −1,36 | −79 | 0,76 | 156 | 151 |
| B | Q5-Q1 benchmark | benchmark | IND_v2s | EW | largo-corto | 0,17 | 0,21 | 0,02 | 0,14 | −0,01 | −0,01 | −0,17 | −1,42 | −65 | 0,73 | 63 | 113 |
| B | Q5-Q1 benchmark | benchmark | RRV | VW | largo-corto | 0,16 | 0,12 | 0,29 | 1,16 | −0,20 | −0,15 | −0,07 | −0,27 | −76 | 1,42 | 87 | 85 |
| B | Q5-Q1 benchmark | benchmark | RRV | EW | largo-corto | 0,22 | 0,23 | 0,14 | 0,94 | −0,10 | −0,10 | −0,18 | −1,21 | −66 | 1,25 | 37 | 64 |

## Catálogo congelado: familia C

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| C | Q5-Q1 | GBM paper (L2) | combined | VW | largo-corto | 0,14 | 0,16 | 0,15 | 1,07 | −0,20 | −0,22 | −0,19 | −1,42 | −74 | 1,36 | 237 | 223 |
| C | Q5-Q1 | GBM paper (L2) | combined | EW | largo-corto | 0,36 | 0,42 | 0,34 | 3,02 | 0,03 | 0,04 | 0,02 | 0,15 | −50 | 1,29 | 111 | 171 |
| C | Q5-Q1 | GBM tuned (M6a) | combined | VW | largo-corto | 0,20 | 0,21 | 0,18 | 1,34 | −0,09 | −0,10 | −0,11 | −0,85 | −74 | 1,15 | 237 | 224 |
| C | Q5-Q1 | GBM tuned (M6a) | combined | EW | largo-corto | 0,41 | 0,45 | 0,39 | 3,56 | 0,13 | 0,15 | 0,11 | 1,01 | −50 | 1,11 | 109 | 174 |
| C | long-only Q5 | GBM paper (L2) | combined | VW | solo largo | 0,95 | 0,72 | 0,13 | 1,34 | 0,76 | 0,57 | −0,06 | −0,60 | −51 | 0,78 | 237 | – |
| C | long-only Q5 | GBM paper (L2) | combined | EW | solo largo | 1,27 | 0,77 | 0,39 | 4,35 | 1,09 | 0,66 | 0,21 | 2,40 | −65 | 0,70 | 111 | – |
| C | long-only Q5 | GBM tuned (M6a) | combined | VW | solo largo | 0,98 | 0,73 | 0,14 | 1,45 | 0,82 | 0,61 | −0,02 | −0,24 | −50 | 0,65 | 237 | – |
| C | long-only Q5 | GBM tuned (M6a) | combined | EW | solo largo | 1,31 | 0,78 | 0,43 | 4,76 | 1,16 | 0,69 | 0,28 | 3,12 | −65 | 0,60 | 109 | – |
| C | long-only Q1 | GBM paper (L2) | combined | VW | solo caras | 0,81 | 0,62 | −0,01 | −0,18 | 0,66 | 0,51 | −0,16 | −2,25 | −66 | 0,58 | – | 223 |
| C | long-only Q1 | GBM paper (L2) | combined | EW | solo caras | 0,91 | 0,65 | 0,05 | 0,65 | 0,76 | 0,54 | −0,10 | −1,39 | −54 | 0,59 | – | 171 |
| C | long-only Q1 | GBM tuned (M6a) | combined | VW | solo caras | 0,78 | 0,60 | −0,04 | −0,49 | 0,66 | 0,50 | −0,16 | −2,18 | −70 | 0,50 | – | 224 |
| C | long-only Q1 | GBM tuned (M6a) | combined | EW | solo caras | 0,90 | 0,64 | 0,04 | 0,62 | 0,77 | 0,55 | −0,09 | −1,20 | −55 | 0,51 | – | 174 |

## Catálogo congelado: familia D

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D | Q5-Q1 | consensus_rank | lnm2b | VW | largo-corto | 0,18 | 0,19 | 0,22 | 1,55 | −0,10 | −0,10 | −0,06 | −0,43 | −71 | 1,09 | 238 | 219 |
| D | Q5-Q1 | consensus_rank | lnm2b | EW | largo-corto | 0,31 | 0,34 | 0,32 | 2,96 | 0,04 | 0,04 | 0,05 | 0,47 | −50 | 1,07 | 107 | 172 |
| D | Q5-Q1 | consensus_rank | lnv2a | VW | largo-corto | 0,17 | 0,20 | 0,16 | 1,28 | −0,11 | −0,13 | −0,13 | −1,05 | −72 | 1,15 | 234 | 225 |
| D | Q5-Q1 | consensus_rank | lnv2a | EW | largo-corto | 0,41 | 0,46 | 0,39 | 3,60 | 0,14 | 0,15 | 0,11 | 1,06 | −48 | 1,10 | 110 | 171 |
| D | Q5-Q1 | consensus_rank | lnv2s | VW | largo-corto | 0,23 | 0,25 | 0,17 | 1,20 | −0,07 | −0,08 | −0,14 | −1,04 | −78 | 1,23 | 231 | 228 |
| D | Q5-Q1 | consensus_rank | lnv2s | EW | largo-corto | 0,40 | 0,44 | 0,32 | 2,88 | 0,10 | 0,12 | 0,03 | 0,29 | −50 | 1,16 | 107 | 170 |
| D | Q5-Q1 | consensus_votes | lnm2b | VW | largo-corto | 0,18 | 0,18 | 0,22 | 1,55 | −0,13 | −0,12 | −0,09 | −0,60 | −69 | 1,24 | 186 | 170 |
| D | Q5-Q1 | consensus_votes | lnm2b | EW | largo-corto | 0,34 | 0,34 | 0,36 | 2,83 | 0,04 | 0,04 | 0,06 | 0,48 | −51 | 1,20 | 79 | 135 |
| D | Q5-Q1 | consensus_votes | lnv2a | VW | largo-corto | 0,17 | 0,18 | 0,15 | 1,12 | −0,16 | −0,17 | −0,19 | −1,46 | −70 | 1,33 | 180 | 170 |
| D | Q5-Q1 | consensus_votes | lnv2a | EW | largo-corto | 0,43 | 0,41 | 0,39 | 3,10 | 0,12 | 0,11 | 0,08 | 0,66 | −53 | 1,23 | 81 | 130 |
| D | Q5-Q1 | consensus_votes | lnv2s | VW | largo-corto | 0,23 | 0,22 | 0,15 | 0,96 | −0,12 | −0,11 | −0,20 | −1,28 | −80 | 1,38 | 171 | 168 |
| D | Q5-Q1 | consensus_votes | lnv2s | EW | largo-corto | 0,47 | 0,46 | 0,41 | 3,09 | 0,15 | 0,14 | 0,08 | 0,61 | −54 | 1,30 | 75 | 126 |
| D | long-only Q5 | consensus_rank | lnm2b | VW | solo largo | 0,99 | 0,71 | 0,20 | 1,85 | 0,83 | 0,60 | 0,04 | 0,40 | −55 | 0,63 | 238 | – |
| D | long-only Q5 | consensus_rank | lnm2b | EW | solo largo | 1,27 | 0,75 | 0,42 | 4,62 | 1,13 | 0,67 | 0,27 | 3,01 | −66 | 0,58 | 107 | – |
| D | long-only Q5 | consensus_rank | lnv2a | VW | solo largo | 0,94 | 0,68 | 0,11 | 1,24 | 0,79 | 0,57 | −0,05 | −0,54 | −55 | 0,63 | 234 | – |
| D | long-only Q5 | consensus_rank | lnv2a | EW | solo largo | 1,31 | 0,78 | 0,42 | 4,63 | 1,17 | 0,69 | 0,28 | 3,06 | −66 | 0,57 | 110 | – |
| D | long-only Q5 | consensus_rank | lnv2s | VW | solo largo | 1,04 | 0,77 | 0,20 | 2,06 | 0,87 | 0,64 | 0,02 | 0,22 | −49 | 0,70 | 231 | – |
| D | long-only Q5 | consensus_rank | lnv2s | EW | solo largo | 1,32 | 0,79 | 0,42 | 4,54 | 1,16 | 0,69 | 0,26 | 2,84 | −65 | 0,63 | 107 | – |
| D | long-only Q1 | consensus_rank | lnm2b | VW | solo caras | 0,81 | 0,62 | −0,01 | −0,17 | 0,70 | 0,53 | −0,13 | −1,83 | −66 | 0,46 | – | 219 |
| D | long-only Q1 | consensus_rank | lnm2b | EW | solo caras | 0,97 | 0,68 | 0,10 | 1,30 | 0,85 | 0,59 | −0,03 | −0,35 | −54 | 0,49 | – | 172 |
| D | long-only Q1 | consensus_rank | lnv2a | VW | solo caras | 0,77 | 0,58 | −0,05 | −0,68 | 0,64 | 0,49 | −0,18 | −2,48 | −70 | 0,52 | – | 225 |
| D | long-only Q1 | consensus_rank | lnv2a | EW | solo caras | 0,90 | 0,63 | 0,03 | 0,46 | 0,77 | 0,54 | −0,10 | −1,42 | −55 | 0,53 | – | 171 |
| D | long-only Q1 | consensus_rank | lnv2s | VW | solo caras | 0,81 | 0,60 | 0,03 | 0,40 | 0,68 | 0,50 | −0,10 | −1,29 | −72 | 0,53 | – | 228 |
| D | long-only Q1 | consensus_rank | lnv2s | EW | solo caras | 0,93 | 0,65 | 0,09 | 1,30 | 0,79 | 0,56 | −0,04 | −0,61 | −55 | 0,54 | – | 170 |

## Catálogo congelado: familia E

| Fam. | Cartera | Señal | Múltiplo | Pesos | Lados | Media bruta | Sharpe br. | Alfa bruto | t | Media neta | Sharpe neto | Alfa neto | t | Caída máx. neta | Rotación | N largos | N cortos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| E | horizon hold=3 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,07 | 0,09 | 0,11 | 0,93 | −0,08 | −0,09 | −0,04 | −0,35 | −62 | 0,58 | 356 | 331 |
| E | horizon hold=3 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,14 | 0,18 | 0,18 | 1,89 | −0,01 | −0,01 | 0,03 | 0,35 | −49 | 0,59 | 177 | 252 |
| E | horizon hold=3 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,08 | 0,11 | 0,06 | 0,59 | −0,07 | −0,09 | −0,09 | −0,87 | −63 | 0,60 | 353 | 344 |
| E | horizon hold=3 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,24 | 0,30 | 0,23 | 2,47 | 0,09 | 0,11 | 0,08 | 0,89 | −47 | 0,59 | 177 | 254 |
| E | horizon hold=3 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,09 | 0,11 | 0,05 | 0,40 | −0,07 | −0,08 | −0,11 | −0,92 | −67 | 0,63 | 359 | 355 |
| E | horizon hold=3 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,21 | 0,28 | 0,18 | 1,93 | 0,06 | 0,07 | 0,02 | 0,23 | −46 | 0,62 | 181 | 255 |
| E | horizon hold=3 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,12 | 0,14 | 0,17 | 1,36 | −0,00 | −0,01 | 0,04 | 0,35 | −61 | 0,49 | 328 | 306 |
| E | horizon hold=3 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,15 | 0,17 | 0,19 | 1,91 | 0,02 | 0,02 | 0,06 | 0,62 | −51 | 0,51 | 158 | 239 |
| E | horizon hold=3 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,10 | 0,12 | 0,06 | 0,48 | −0,03 | −0,04 | −0,07 | −0,61 | −64 | 0,51 | 331 | 323 |
| E | horizon hold=3 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,26 | 0,30 | 0,24 | 2,39 | 0,12 | 0,15 | 0,11 | 1,08 | −48 | 0,53 | 162 | 241 |
| E | horizon hold=3 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,13 | 0,15 | 0,06 | 0,45 | −0,01 | −0,01 | −0,08 | −0,57 | −68 | 0,54 | 335 | 332 |
| E | horizon hold=3 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,24 | 0,29 | 0,19 | 1,96 | 0,10 | 0,12 | 0,05 | 0,55 | −48 | 0,55 | 164 | 241 |
| E | horizon hold=6 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,04 | 0,05 | 0,07 | 0,63 | −0,05 | −0,06 | −0,01 | −0,12 | −60 | 0,33 | 448 | 419 |
| E | horizon hold=6 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,07 | 0,09 | 0,09 | 1,05 | −0,02 | −0,03 | 0,00 | 0,06 | −51 | 0,35 | 232 | 317 |
| E | horizon hold=6 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,06 | 0,08 | 0,04 | 0,39 | −0,02 | −0,03 | −0,05 | −0,46 | −60 | 0,34 | 446 | 439 |
| E | horizon hold=6 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,17 | 0,23 | 0,16 | 1,86 | 0,09 | 0,11 | 0,07 | 0,84 | −49 | 0,35 | 231 | 322 |
| E | horizon hold=6 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,07 | 0,09 | 0,03 | 0,28 | −0,02 | −0,02 | −0,06 | −0,50 | −63 | 0,35 | 456 | 456 |
| E | horizon hold=6 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,14 | 0,18 | 0,10 | 1,12 | 0,05 | 0,06 | 0,00 | 0,06 | −48 | 0,36 | 237 | 326 |
| E | horizon hold=6 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,08 | 0,09 | 0,10 | 0,88 | 0,00 | 0,01 | 0,03 | 0,25 | −62 | 0,29 | 403 | 376 |
| E | horizon hold=6 | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,07 | 0,09 | 0,10 | 1,03 | −0,01 | −0,01 | 0,02 | 0,17 | −55 | 0,32 | 201 | 292 |
| E | horizon hold=6 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,08 | 0,10 | 0,04 | 0,34 | 0,00 | 0,00 | −0,04 | −0,31 | −61 | 0,30 | 409 | 402 |
| E | horizon hold=6 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,18 | 0,23 | 0,16 | 1,75 | 0,10 | 0,13 | 0,08 | 0,88 | −51 | 0,32 | 205 | 299 |
| E | horizon hold=6 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,10 | 0,11 | 0,04 | 0,30 | 0,02 | 0,02 | −0,04 | −0,32 | −66 | 0,31 | 417 | 414 |
| E | horizon hold=6 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,17 | 0,21 | 0,11 | 1,27 | 0,09 | 0,11 | 0,03 | 0,34 | −51 | 0,33 | 211 | 300 |
| E | horizon hold=12 | GBM paper (L2) | lnm2b | VW | largo-corto | 0,00 | 0,00 | 0,01 | 0,05 | −0,05 | −0,06 | −0,04 | −0,38 | −59 | 0,19 | 562 | 531 |
| E | horizon hold=12 | GBM paper (L2) | lnm2b | EW | largo-corto | 0,01 | 0,02 | −0,02 | −0,23 | −0,04 | −0,06 | −0,07 | −0,90 | −53 | 0,21 | 302 | 399 |
| E | horizon hold=12 | GBM paper (L2) | lnv2a | VW | largo-corto | 0,02 | 0,03 | −0,03 | −0,31 | −0,03 | −0,03 | −0,08 | −0,80 | −59 | 0,19 | 558 | 557 |
| E | horizon hold=12 | GBM paper (L2) | lnv2a | EW | largo-corto | 0,10 | 0,14 | 0,04 | 0,49 | 0,04 | 0,06 | −0,02 | −0,20 | −49 | 0,20 | 298 | 406 |
| E | horizon hold=12 | GBM paper (L2) | lnv2s | VW | largo-corto | 0,03 | 0,04 | −0,02 | −0,20 | −0,02 | −0,02 | −0,07 | −0,64 | −62 | 0,20 | 571 | 577 |
| E | horizon hold=12 | GBM paper (L2) | lnv2s | EW | largo-corto | 0,09 | 0,13 | 0,00 | 0,04 | 0,04 | 0,05 | −0,05 | −0,68 | −49 | 0,21 | 308 | 412 |
| E | horizon hold=12 | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,05 | 0,06 | 0,03 | 0,26 | 0,00 | 0,00 | −0,02 | −0,13 | −59 | 0,18 | 501 | 470 |
| E | horizon hold=12 | GBM tuned (M6a) | lnm2b | EW | largo-corto | −0,00 | −0,00 | −0,04 | −0,53 | −0,05 | −0,07 | −0,10 | −1,13 | −56 | 0,20 | 260 | 363 |
| E | horizon hold=12 | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,04 | 0,05 | −0,03 | −0,24 | −0,01 | −0,01 | −0,07 | −0,61 | −61 | 0,18 | 508 | 506 |
| E | horizon hold=12 | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,10 | 0,13 | 0,03 | 0,37 | 0,05 | 0,07 | −0,02 | −0,24 | −52 | 0,19 | 263 | 374 |
| E | horizon hold=12 | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,04 | 0,05 | −0,05 | −0,38 | −0,01 | −0,01 | −0,10 | −0,75 | −65 | 0,18 | 519 | 519 |
| E | horizon hold=12 | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,10 | 0,14 | −0,00 | −0,04 | 0,05 | 0,07 | −0,05 | −0,69 | −52 | 0,20 | 271 | 376 |
| E | rebalancing quarterly | GBM paper (L2) | lnm2b | VW | largo-corto | 0,10 | 0,12 | 0,11 | 0,92 | −0,04 | −0,05 | −0,04 | −0,33 | −61 | 0,57 | 236 | 218 |
| E | rebalancing quarterly | GBM paper (L2) | lnm2b | EW | largo-corto | 0,11 | 0,15 | 0,14 | 1,58 | −0,04 | −0,05 | −0,01 | −0,07 | −48 | 0,59 | 110 | 167 |
| E | rebalancing quarterly | GBM paper (L2) | lnv2a | VW | largo-corto | 0,09 | 0,11 | 0,08 | 0,72 | −0,06 | −0,08 | −0,08 | −0,72 | −62 | 0,60 | 233 | 222 |
| E | rebalancing quarterly | GBM paper (L2) | lnv2a | EW | largo-corto | 0,24 | 0,30 | 0,22 | 2,50 | 0,09 | 0,11 | 0,07 | 0,81 | −46 | 0,59 | 111 | 165 |
| E | rebalancing quarterly | GBM paper (L2) | lnv2s | VW | largo-corto | 0,09 | 0,11 | 0,06 | 0,46 | −0,06 | −0,07 | −0,10 | −0,69 | −70 | 0,62 | 231 | 226 |
| E | rebalancing quarterly | GBM paper (L2) | lnv2s | EW | largo-corto | 0,19 | 0,25 | 0,15 | 1,75 | 0,04 | 0,05 | −0,00 | −0,03 | −47 | 0,62 | 110 | 164 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,11 | 0,12 | 0,14 | 1,19 | −0,02 | −0,02 | 0,02 | 0,15 | −59 | 0,48 | 236 | 219 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnm2b | EW | largo-corto | 0,11 | 0,13 | 0,16 | 1,63 | −0,01 | −0,02 | 0,03 | 0,29 | −50 | 0,51 | 106 | 172 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,12 | 0,15 | 0,06 | 0,49 | −0,00 | −0,00 | −0,07 | −0,61 | −60 | 0,50 | 233 | 223 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,23 | 0,28 | 0,20 | 2,07 | 0,10 | 0,12 | 0,06 | 0,66 | −48 | 0,52 | 110 | 168 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,15 | 0,17 | 0,08 | 0,58 | 0,02 | 0,02 | −0,06 | −0,40 | −66 | 0,53 | 231 | 227 |
| E | rebalancing quarterly | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,20 | 0,24 | 0,14 | 1,54 | 0,06 | 0,08 | 0,00 | 0,03 | −49 | 0,54 | 108 | 167 |
| E | rebalancing annual | GBM paper (L2) | lnm2b | VW | largo-corto | −0,01 | −0,02 | −0,05 | −0,47 | −0,06 | −0,07 | −0,10 | −0,84 | −59 | 0,18 | 232 | 213 |
| E | rebalancing annual | GBM paper (L2) | lnm2b | EW | largo-corto | −0,01 | −0,01 | −0,11 | −1,17 | −0,06 | −0,08 | −0,16 | −1,71 | −58 | 0,20 | 108 | 164 |
| E | rebalancing annual | GBM paper (L2) | lnv2a | VW | largo-corto | 0,01 | 0,01 | −0,07 | −0,54 | −0,04 | −0,05 | −0,11 | −0,90 | −62 | 0,18 | 229 | 218 |
| E | rebalancing annual | GBM paper (L2) | lnv2a | EW | largo-corto | 0,05 | 0,07 | −0,07 | −0,81 | 0,00 | 0,00 | −0,12 | −1,35 | −53 | 0,19 | 110 | 163 |
| E | rebalancing annual | GBM paper (L2) | lnv2s | VW | largo-corto | −0,03 | −0,04 | −0,11 | −0,91 | −0,08 | −0,10 | −0,15 | −1,29 | −69 | 0,19 | 226 | 222 |
| E | rebalancing annual | GBM paper (L2) | lnv2s | EW | largo-corto | 0,01 | 0,01 | −0,15 | −1,79 | −0,04 | −0,05 | −0,20 | −2,39 | −59 | 0,20 | 107 | 161 |
| E | rebalancing annual | GBM tuned (M6a) | lnm2b | VW | largo-corto | 0,04 | 0,04 | −0,02 | −0,15 | −0,01 | −0,01 | −0,06 | −0,49 | −59 | 0,17 | 232 | 216 |
| E | rebalancing annual | GBM tuned (M6a) | lnm2b | EW | largo-corto | −0,06 | −0,07 | −0,16 | −1,57 | −0,10 | −0,12 | −0,21 | −2,03 | −61 | 0,19 | 104 | 170 |
| E | rebalancing annual | GBM tuned (M6a) | lnv2a | VW | largo-corto | 0,02 | 0,02 | −0,08 | −0,62 | −0,03 | −0,03 | −0,12 | −0,92 | −61 | 0,17 | 229 | 219 |
| E | rebalancing annual | GBM tuned (M6a) | lnv2a | EW | largo-corto | 0,06 | 0,07 | −0,09 | −0,92 | 0,01 | 0,02 | −0,14 | −1,39 | −56 | 0,19 | 108 | 165 |
| E | rebalancing annual | GBM tuned (M6a) | lnv2s | VW | largo-corto | 0,00 | 0,00 | −0,12 | −0,92 | −0,04 | −0,05 | −0,16 | −1,24 | −69 | 0,17 | 227 | 222 |
| E | rebalancing annual | GBM tuned (M6a) | lnv2s | EW | largo-corto | 0,05 | 0,06 | −0,14 | −1,48 | −0,00 | −0,00 | −0,18 | −1,99 | −60 | 0,19 | 106 | 164 |
