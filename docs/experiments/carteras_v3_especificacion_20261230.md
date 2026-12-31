# Carteras v3: especificación fijada antes de calcular (30 dic 2026)

Escrita antes de obtener ningún retorno de estas carteras. Parámetros en
`ml/configs/portfolios_v3/spec.yaml`; código en `ml/src/relval/portfolios_v3/`. No sustituye ni
modifica la especificación congelada del 12-12-2026 (`ml/configs/portfolios/FROZEN.yaml`).

**Estado de los resultados: preliminares.** La muestra es casi solo de supervivientes, las cuentas son
reexpresadas y ya se habían calculado 702 especificaciones sobre estos mismos meses. Los contrastes son
preespecificados, no confirmatorios.

## Datos
- Formación 1990-01 a 2019-11, tenencia 1990-02 a 2019-12 (359 meses). El cargador rechaza rutas `oos` y fechas posteriores a 2019-12.
- `ret` = `TR.TotalReturn` (retorno total) y `mv` = `TR.CompanyMarketCap`. En los originales no hay precio, acciones, dividendo por acción ni operaciones corporativas mensuales, así que un retorno ausente no se puede reconstruir.
- **Decisión en t:** solo se compra con retorno y capitalización observados en t. Si capitalización y retorno de t difieren en más del doble, ese mes no se compra ni se vende por valoración.
- **Retorno ausente en t+1:** se asigna el del mercado; los pesos no se reasignan. Sensibilidad: media de su lado. Un retorno > +300 % se acepta solo si la capitalización lo confirma (entre la mitad y el doble).

## Señal
- Se promedia el log-múltiplo predicho entre semillas y modelos; de ahí el valor del capital y ε por múltiplo. S = media del rango percentil de ε en los tres múltiplos (mínimo dos).
- **Cuatro modelos (principal):** GBM del paper, GBM L1, Random Forest, CatBoost. Configuración no buscada en nuestros datos.
- **Seis modelos (en paralelo):** añade M6a y GBM + LASSO, cuyos hiperparámetros o peso usan meses de todo 1990-2019. No es causal; se publica aparte.
- **Traditional Value:** la predicción es la mediana mensual del log-múltiplo; el resto es idéntico.

## Políticas (compra común: quintil barato con cortes NYSE; cortos simétricos; EW exige tamaño ≥ p20 NYSE al comprar)
| Política | Venta | Pesos |
|---|---|---|
| A mensual | sale del quintil | se restablecen |
| B solapada 3 meses | vence su tramo (tres tramos) | fluctúan en el tramo |
| Q trimestral | cada tres meses (ene, abr, jul, oct) | fluctúan entre fechas |
| C banda 20/40 | sale del 40 % | fluctúan con límites |
| D valoración | deja de estar barata en ≥ 2 de 3 múltiplos | fluctúan con límites |
| A_N | como A, con tantas empresas como D | se restablecen |
| D_R | como D | se restablecen |
| D12 | D y, cada 12 meses, debe estar en el quintil | fluctúan con límites |
| DK confianza | D sin comprar el tercio con más desacuerdo entre modelos | fluctúan con límites |

- Con dos múltiplos: se compra si coinciden y se vende si ninguno la da barata.
- Sin valoración: C y D esperan 3 meses y venden; A vende. Sin retorno en t: no se opera; a los 3 meses se cierra.
- Límites: cada lado entre 95 % y 105 % del capital (si no, al 100 %); máximo 5 % por empresa y lado. En long-only, entre 95 % y 100 %.
- Coste: 25 pb sobre cada dólar negociado, incluidos financiación, exposición y tope. Retorno en exceso = L(r_L − r_f) − S(r_S − r_f) − costes. Sin coste de préstamo de acciones.

## Contrastes (EW y VW; alfa FF6 neto, Newey-West 3, bilateral, señal de cuatro modelos)
| Familia | Contrastes | N.º | Corrección |
|---|---|---|---|
| Principal | D; D − A; D(IA) − D(Traditional Value) | 6 | Holm |
| Mecanismos | A_N − A; D_R − A_N; D − D_R; D − B; D − C | 10 | Holm |
| Secundaria | B − A; C − A; Q − A; D12 − D; DK − D; semillas antes − después de ordenar (A); long-only D frente a TV, universo y mercado | 18 | BH |

Respecto a la v3 aprobada se añaden Q (petición expresa) y DK (idea «Confidence» del brief): 34 contrastes en vez de 30.
Robustez de los seis principales (no puede rescatar un resultado): costes 10 y 50 pb, señal retrasada un mes, FF6 + reversión a corto plazo, seis modelos, retorno ausente = media de su lado.
«Rentabilidad neta» exige alfa neto > 0, Holm < 5 % y t > 3. Antigüedad, posiciones retenidas, décadas y long-only de A, B y C son descriptivos.

## Familias A-G
No hay una lista A-G escrita en el proyecto. Correspondencia usada: Multi-Multiple y Ensemble = señal S; Low Turnover = B, Q, C, D;
Confidence = DK; Traditional Value = comparador; long-only = versión de D. Explainable (SHAP) no se calcula como cartera.
