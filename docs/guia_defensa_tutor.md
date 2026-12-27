# Guía para explicar el TFM al tutor

Documento vivo: se amplía a medida que se revisa el código archivo a archivo.
Cada sección tiene tres partes: **qué hace**, **qué decir al tutor** y **puntos débiles** (lo que conviene reconocer antes de que lo pregunten).

Estado de la revisión (marca con [x] lo ya cubierto):

- [x] 0. Visión general y resultados
- [x] 1. `ml/configs/replication.yaml` y `config.py`
- [x] 2. `io.py`
- [x] 3. `data/schemas.py` y `data/adapter.py`
- [x] 4. `data/lseg.py`
- [x] 5. `panel/records.py`
- [x] 6. `panel/book_equity.py`
- [x] 7. `panel/build.py`
- [x] 8. `features/registry.py` y `features/accounting.py`
- [x] 9. `targets/multiples.py`
- [x] 10. `splits/blocks.py` y `models/gbm.py`
- [ ] 11. `explain/peer_weights.py`
- [ ] 12. `models/runner.py`, `models/specs.py`
- [ ] 13. `models/benchmarks/*`, `lasso.py`, `cart.py`
- [ ] 14. `evaluation/*`
- [ ] 15. `explain/shap_values.py`
- [ ] 16. `reporting/*`, `pipelines/*`, backend, frontend, terraform

---

## 0. Visión general

### El paper en un minuto
**Geertsema & Lu (2023), Journal of Accounting Research 61(1), 329–376.**

- **Pregunta:** ¿puede el aprendizaje automático valorar una empresa en relación con sus pares mejor que los métodos tradicionales?
- **Método:** cada mes, un LightGBM entrena con 97 variables contables (ninguna usa el precio, salvo la beta CAPM) y predice un múltiplo de valoración en logaritmos:

| Múltiplo | Definición | Valor predicho |
|---|---|---|
| m2b | valor de mercado / patrimonio contable | M̂ = e^ŷ · B |
| v2a | valor de empresa / activos | M̂ = e^ŷ · A − D |
| v2s | valor de empresa / ventas | M̂ = e^ŷ · S − D |

- **Error:** ε = M̂ / M − 1. Si ε < 0 la empresa cotiza "cara" según el modelo; si ε > 0, "barata".
- **Hallazgos del paper:**
  1. Error mediano |ε| ≈ 0,29–0,32, mejor que todos los métodos tradicionales (0,40–0,86), en prácticamente todos los meses.
  2. La mejora viene sobre todo de usar logaritmos y de pasar de regresión lineal a boosting; más variables ayudan sobre todo en v2s.
  3. Los errores predicen retornos futuros: las acciones "baratas" suben y las "caras" bajan, luego el valor del modelo se comporta como valor fundamental.
  4. SHAP muestra que el modelo aprende lo que predice la teoría de valoración.
  5. Toda predicción del GBM es una media ponderada de los múltiplos de las empresas de entrenamiento: esos pesos sirven para elegir pares de forma objetiva.

### Qué hicimos nosotros
Replicamos el paper con datos de **LSEG Workspace (Refinitiv)** en lugar de CRSP/Compustat (no hay acceso a WRDS), 1990–2019 en vez de 1980–2019. Todo el código está en el paquete `relval` (`ml/src/relval/`), con un backend FastAPI, un frontend React y Terraform para AWS.

### Etapas del pipeline

| Etapa | Comando | Qué hace | Carpeta |
|---|---|---|---|
| 1 | `relval ingest` | Lee los zips de LSEG y los pone en formato estándar | `data/` |
| 2 | `relval panel` | Una fila por empresa y mes, con 97 entradas y 3 objetivos | `panel/`, `features/`, `targets/` |
| 3 | `relval train` | Entrena todos los modelos mes a mes y guarda predicciones | `models/`, `splits/` |
| 4 | `relval peers` | Descompone predicciones en pesos de pares | `explain/` |
| 5 | `relval report` | Tablas frente al paper, figuras, informe | `evaluation/`, `reporting/` |
| 6 | `relval visual` | Informe visual con 93 contrastes (añadido por los compañeros) | `reporting/visual/` |

**Regla de diseño:** todas las cifras de todas las tablas salen de **una sola tabla de predicciones fuera de muestra** (una fila por modelo, empresa y mes).

### Resultados principales (ejecución completa en AWS)

| Modelo | \|ε\| mediano (paper) | ε mediano | R² del valor (paper) |
|---|---|---|---|
| GBM m2b | 0,276 (0,29) | −0,003 | 0,81 (0,78) |
| GBM v2a | 0,291 (0,30) | 0,010 | 0,82 (0,77) |
| GBM v2s | 0,308 (0,32) | 0,005 | 0,78 (0,76) |
| IND | 0,40 / 0,45 / 0,58 (0,42 / 0,47 / 0,64) | | |
| BL | 0,56 / 0,53 / 0,58 (0,52 / 0,67 / 0,68) | | |
| BG (aprox.) | 1,02 (0,86) | | |

- El error del GBM es estadísticamente equivalente al del paper (test TOST, margen ±0,05) en los tres múltiplos.
- El GBM supera a IND, BL y BG en 99,7–100 % de los meses.
- **Tabla 4 se cumple:** logaritmos, GBM y 97 variables reducen el error cada uno de forma significativa. GBM con las 10 variables de BL: 0,329 / 0,345 / 0,408 (paper 0,33 / 0,34 / 0,39).
- Robustez: CART 0,34 / 0,37 / 0,42; 80:20 con 20 árboles 0,28 / 0,32 / 0,34. Ninguna semilla ni sensibilidad cambia el error de forma significativa (dispersión ≤ 0,0005).
- SHAP: m2b lo lidera `roe_wr` (Rentabilidad, luego Crecimiento); v2s lo lidera `opleverage_an` con correlación −0,83 (paper −0,82). Correlación de Spearman del ranking de categorías con el del paper: 0,81 / 0,95 / 0,95.
- Pesos de pares: reproducen cada predicción con error 8×10⁻⁹. Moderna (dic-2019): real 1,65, predicho 1,27 (paper 1,66 / 1,36); 7 de sus 10 pares más cercanos son del mismo sector (paper: 8).

**Diferencias y su explicación**

| Diferencia | Explicación |
|---|---|
| Nuestros errores algo menores que los del paper | Muestra de supervivientes: empresas grandes y sanas, más fáciles de valorar |
| Industria pesa mucho menos en SHAP (≈2 % vs 6–9 %) | LSEG no tiene código sectorial para el 27 % de los empresa-mes |
| En v2a, Solvencia es 2ª y no Crecimiento | Las variables de apalancamiento pesan más en nuestra muestra; la teoría es ambigua en el signo |
| Carteras ponderadas por valor: +0,12–0,18 %/mes **no significativo** (paper 0,35–0,42 %) | Sesgo de supervivencia: faltan las empresas "caras" que luego colapsaron |
| Carteras equiponderadas: alfa FF6 0,27–0,35 %/mes, **significativo** | Confirma la señal en la muestra equiponderada |
| RRV iguala o supera al GBM en v2a y v2s | RRV solo valora el 38 % de las empresas-mes (industrias con ≥30 empresas). En la muestra común el GBM gana (0,29–0,30 vs 0,36) |
| Métricas en dólares de BL absurdas | Unas pocas empresas-mes con entradas miles de veces fuera de rango hacen explotar la regresión; la mediana del error es correcta |

### Preguntas probables y respuestas cortas

- **¿Por qué no CRSP/Compustat?** No hay acceso a WRDS. El método es idéntico y la fuente de datos está detrás de un módulo intercambiable; las diferencias están en `DEVIATIONS.md`.
- **¿Cómo sabéis que no hay filtración de datos del futuro?**
  - Ninguna entrada usa el precio salvo la beta, que solo usa retornos pasados.
  - Los datos contables se usan 3 meses después de su fecha.
  - El enlace contabilidad–mes usa `merge_asof` hacia atrás.
  - El filtro de tamaño usa magnitudes contables, no capitalización.
  - El bloque de test nunca interviene en el entrenamiento ni en la parada temprana.
  - Los estadísticos de industria de los benchmarks solo usan las empresas de ajuste.
  - Hay pruebas automáticas de cada punto.
- **¿Por qué logaritmos?** Una hoja predice una media; los múltiplos extremos distorsionan las medias y los logaritmos los domestican. La Tabla 4 lo confirma: solo con logaritmos el error baja 0,12–0,15.
- **¿Por qué os sale mejor que al paper?** Sesgo de supervivencia. Es una limitación, no un mérito.
- **¿La ventaja del GBM es real?** Sí: significativa en contrastes pareados mensuales frente a IND, BL y BG, en casi todos los meses, y frente a LASSO en m2b y v2a.
- **¿Qué aprende el GBM?** Lo que predice la teoría de valoración de Gordon (rentabilidad y crecimiento para m2b; eficiencia operativa para v2s).

### Limitaciones globales (decirlas tú primero)
1. **Supervivencia:** solo 77 empresas deslistadas con datos útiles de unas 2.200. El paper incluye todas las que existieron.
2. **Muestra más pequeña:** 1.170 empresas por mes frente a 3.775, y 360 meses frente a 480.
3. **Bolsa actual, no histórica:** afecta a los cortes NYSE de las carteras.
4. **Sector ausente en el 27 %** de los empresa-mes.
5. **Benchmarks no replicables:** HP (necesita datos TNIC con identificador Compustat), el modelo de 13 factores (factores no públicos). BG usa 16 de sus 28 partidas.
6. **BL con explosiones en métricas en dólares** (propuesta: winsorizar sus 10 entradas al 1–99 %, elegido en validación, documentado como desviación).

---

## 1. `ml/configs/replication.yaml` y `config.py`

### Qué hace
Es el **archivo de parámetros**, no un pipeline. Reúne todos los valores que el paper deja abiertos y todas nuestras decisiones. El **orden de las etapas** está en el código (`pipelines/cli.py`); el YAML solo da las **cantidades**.

| Qué | Dónde |
|---|---|
| Qué pasos hay y en qué orden | Código: `pipelines/cli.py` |
| Cómo se hace cada paso | Código: `panel/`, `models/`, `evaluation/`… |
| Con qué valores | **YAML** |

Mecánica (`config.py`):
- `load_config()` lee el YAML. `extends:` permite que un experimento herede el base y cambie solo una clave (`_deep_merge` fusiona por claves anidadas). Ejemplo: `smoke.yaml` solo cambia `period`.
- `Config.get("gbm.params.num_leaves")` lee con ruta con puntos; `cfg.panel_path()`, `cfg.predictions_dir(model, seed)` construyen las rutas.
- Variables de entorno que mandan sobre el YAML: `RELVAL_ROOT` y `RELVAL_N_JOBS`.

### Secciones y valores clave

| Sección | Valores importantes | Origen |
|---|---|---|
| `period` | 1990-01 a 2019-12 | Nuestra (LSEG sin trimestrales antes de 1989) |
| `panel.availability_lag_months` | 3 | Hou, Xue & Zhang (2018) / paper |
| `panel.max_age_months_quarterly/annual` | 12 / 18 | **Nuestra** (el paper no dice nada) |
| `panel.lag_tolerance_months` | 1 | **Nuestra** (calendarios 52/53 semanas) |
| `panel.size_filter_quantile` | 0,10 | Paper (Tabla 1) |
| `panel.max_monthly_return` | 3,0 | **Nuestra** (guarda de calidad, 219 casos) |
| `panel.beta` | ventana 60, mínimo 60 | Ventana del paper; mínimo **nuestro** |
| `panel.definitions` | interruptores LSEG→Compustat | **Nuestra**, elegidos por cobertura vs Tabla IA.4 |
| `splits` | 5 bloques; semilla base 20230301 | Esquema del paper; semillas nuestras |
| `gbm.params` | lr 0,1; 31 hojas; mín. 20 por hoja | Paper (valores por defecto de LightGBM 3.2.1) |
| `gbm.early_stopping_rounds` | 50 | **Nuestra** |
| `gbm.fixed_rounds_80_20` | 20 | Paper (apéndice IA.6.3) |
| `benchmarks` | IND ≥5 empresas; RRV ≥30; BG 16 partidas | **Nuestras** salvo las fórmulas |
| `portfolios` | quintiles, NW 3 retardos, EW descarta <p20 NYSE | Paper / nuestro |
| `thresholds` | tolerancia 0,05, etc. (15 controles) | **Nuestros**, fijados antes de ejecutar |

**Interruptores de `definitions` (traducción LSEG → Compustat)**
- `zero_fill_items [dltt, dlc, pstk, invt, dv]`: LSEG deja en blanco lo que Compustat guarda como 0.
- `opcost_from_ebitda: true`: LSEG mete la depreciación en el coste de ventas; el coste operativo se reconstruye como ventas − EBITDA.
- `dpr_positive_income_only` y `efftax_positive_pi_only`: convención de WRDS; la cobertura coincide con la Tabla IA.4 (77 % y 78 %).
- Los demás (`dp_adjustment`, `ebit_constructed`, `xsga_add_xrd`, `lt_includes_mib`, `nopi_spi_from_pretax`) se probaron y quedaron apagados por peor cobertura.

### Qué decir al tutor
> "Todos los supuestos que el paper no especifica están en un único YAML, comentados y justificados en `DECISIONS.md`. Cada prueba de sensibilidad es un YAML pequeño que cambia una sola clave. Las definiciones de variables se eligieron comparando la cobertura de cada variable con la Tabla IA.4 del paper, nunca mirando el error de los modelos. Los umbrales de aprobado se fijaron antes de ejecutar."

### Puntos débiles
- Los parámetros marcados `# paper silent` son nuestros; hay que poder justificarlos.
- Los interruptores `definitions` condicionan la comparabilidad con Compustat.

---

## 2. `io.py`

### Qué hace
Herramientas de bajo nivel para guardar y leer archivos y dejar constancia de cómo se ejecutó cada etapa.

- **`write_parquet` (escritura atómica):** escribe en `archivo.parquet.tmp` y solo al terminar lo renombra. Si el proceso muere (instancia Spot interrumpida, corte de sesión), nunca queda un archivo a medias que parezca terminado. El pipeline decide qué saltarse mirando qué archivos existen, así que esto hace seguro reanudar.
- **`read_partitioned`:** concatena los parquet por año de un modelo y semilla.
- **`write_table`:** guarda cada tabla como `.csv` y `.md` con el mismo nombre.
- **`git_commit` y `library_versions`:** anotan el commit y las versiones (especialmente LightGBM, la 3.2.1 del paper).
- **`manifest`:** gestor de contexto que, al terminar cada etapa, escribe un JSON con etapa, hora, commit, versiones, **el YAML completo**, recuentos de filas, estado (`ok` o `failed: …`) y duración. Lo escribe también si la etapa falla (`finally`), y relanza el error.

### Qué decir al tutor
> "Cada etapa deja un manifiesto con el commit, las versiones de las librerías y el YAML completo, de modo que cualquier tabla se puede rastrear hasta el código y los parámetros que la produjeron. Las escrituras son atómicas, así que una interrupción en una instancia Spot no corrompe resultados."

### Puntos débiles
- La imagen de AWS no incluía el commit (el informe visual lo señala como error): `git_commit` devuelve `"unknown"` dentro del contenedor.

---

## 3. `data/schemas.py` y `data/adapter.py`

### Qué hacen
Definen el **contrato** entre los datos y el resto del código: cada proveedor se traduce a cuatro tablas estándar.

```
Zips LSEG ──► LsegAdapter ─┐
                           ├─► RawTables ──► panel ──► modelos
Datos WRDS ─► WrdsAdapter ─┘
```

- `adapter.py`: `SourceAdapter` (un `Protocol`: `name` y `load()`) y `get_adapter(source, raw_dir)`, que elige el adaptador según `source` del YAML. Cambiar de proveedor solo exige escribir `wrds.py` y poner `source: wrds`.
- `schemas.py`:
  - **Partidas con nombres de Compustat.** 15 de balance (stocks, se usa el último trimestre) y 19 de flujo (se anualizan sumando 4 trimestres).
  - **Cuatro tablas:**

| Tabla | Una fila por | Para qué |
|---|---|---|
| `fund_q` | empresa y trimestre | Contabilidad trimestral |
| `fund_a` | empresa y año | Respaldo anual (hasta 18 meses) |
| `market` | empresa y mes | `ret`, `mv`, `in_universe`, `nyse` |
| `static` | empresa | nombre, SIC, bolsa, `is_us`, `is_reit`, `is_financial` |

  - **`validate`:** comprueba columnas, duplicados, ausencia de infinitos y **órdenes de magnitud**: mediana de activos y de valor de mercado entre 1 y 1.000.000 (millones de USD), mediana del retorno absoluto entre 0 y 0,5 (decimal), fechas de mercado a fin de mes, y que todo `id` de mercado tenga ficha estática.

### Qué decir al tutor
> "Los datos entran por un adaptador que los traduce a cuatro tablas con esquema fijo: millones de dólares, retornos en decimal y nombres de partidas de Compustat. Un validador comprueba estructura, duplicados y órdenes de magnitud antes de seguir. Cambiar de proveedor solo requiere un adaptador nuevo."

### Puntos débiles
- El validador detecta errores **sistemáticos** de unidades (con medianas), no un valor aislado raro. Para eso está `max_monthly_return` en el panel.

---

## 4. `data/lseg.py`

### Qué hace
Adaptador de LSEG. Lee los zips **sin descomprimirlos ni modificarlos**.

- **Descarga:** zips de trimestrales, anuales, mercado de cotizadas hoy (`final`) y mercado de deslistadas (`desl`) con los códigos SIC.
- **`_fundamentals`:** renombra `fecha`→`datadate`; crea `mii = ni_antes_mi − ni_despues_mi` y `oibdp = ebitda_lseg`; **elimina las filas de relleno** (dos tercios de lo descargado tienen todas las partidas vacías); convierte a millones; sustituye infinitos; elimina duplicados.
- **`_static`:** une cotizadas y deslistadas, pega el SIC y calcula:
  - `is_us`: ISIN empieza por `US` (o, sin ISIN, CUSIP empieza por dígito).
  - `is_reit`: TRBC 601020 o el nombre contiene "REIT".
  - `is_financial`: SIC 6000–6999 o, sin SIC, sector TRBC Financials/Real Estate (solo para saber a quién le faltará `cash2assets_an`; **no se excluyen** del análisis).
  - `exchange`: del sufijo del RIC (`.N` NYSE, `.A` AMEX, `.OQ`/`.O` NASDAQ).
- **`_market`:** las dos poblaciones llegan en **unidades distintas**:

| | Cotizadas hoy | Deslistadas |
|---|---|---|
| Valor de mercado | millones USD | USD → ÷1e6 |
| Retorno | decimal | % → ÷100 |
| Fecha | fin de mes | último día de negociación → fin de mes |

  Calcula `in_universe = is_us & ~is_reit & exchange.notna()` (sustituto de `shrcd` 10/11 y `exchcd` 1/2/3 de CRSP) y `nyse`.

### Qué decir al tutor
> "El adaptador lee los zips originales sin tocarlos, descarta las filas de relleno, unifica unidades y construye el universo con ISIN, TRBC y el sufijo del RIC. Cotizadas y deslistadas venían en unidades distintas y se normalizan aquí."

### Puntos débiles
1. **Bolsa actual (o última), no histórica:** afecta a los cortes NYSE de las carteras.
2. **Universo aproximado:** un ISIN `US` puede incluir ADR americanos o fondos que CRSP excluiría con `shrcd`.
3. **REIT por TRBC o por nombre:** un REIT sin esas señales se colaría.
4. **Supervivencia:** 77 empresas deslistadas con datos útiles.

---

## 5. `panel/records.py`

### Qué hace
Convierte los estados contables en registros listos para calcular ratios (apéndice A.1 del paper).

- **`period_month`:** convierte la fecha en un entero de mes (`año·12 + mes − 1`) restando antes 10 días, para que los trimestres de calendarios 52/53 semanas (que acaban el 25 de sep. o el 4 de oct.) caigan en el mes correcto.
- **`_lag_positions`:** busca, para cada fila, la posición del registro de la misma empresa N meses antes (exacto primero, luego ±1 mes).
- **`apply_definitions`:** aplica los interruptores del YAML **antes** de sumar o retardar. `zero_fill_items` rellena con 0 **solo si la empresa tiene balance**.
- **`build_records`:**
  - **Flujos:** `sale(t) + sale(t−3m) + sale(t−6m) + sale(t−9m)`. **Se exigen los cuatro trimestres** (si falta uno, NaN).
  - **Saldos:** el del último trimestre.
  - **Retardos `l_`:** valores de hace 12 meses de todas las partidas.

Ejemplo: trimestre de dic-2018 → `sale` = suma de Q1–Q4 de 2018; `at` = activos de dic-2018; `l_sale` = ventas de 2017; crecimiento = `sale / l_sale − 1`.

### Qué decir al tutor
> "Los flujos se anualizan sumando cuatro trimestres consecutivos y se exigen los cuatro; los saldos son los del último trimestre. Cada registro incorpora los valores de hace un año para los crecimientos. Las diferencias de calendario fiscal se absorben con una tolerancia de un mes."

### Puntos débiles
- Exigir los cuatro trimestres reduce muestra, pero evita anualizaciones falsas.
- La tolerancia de ±1 mes es nuestra.
- **Este archivo no aplica el retardo de 3 meses de disponibilidad**: eso se hace en `build.py`.

---

## 6. `panel/book_equity.py`

### Qué hace
- **Operaciones al estilo Stata/SAS** (el código original del paper):

| Función | Comportamiento |
|---|---|
| `nz(x)` | NaN cuenta como 0 |
| `sas_sum(a, b…)` | Ignora NaN; NaN solo si todos son NaN |
| `rowtotal(a, b…)` | NaN cuenta como 0 (0 si todos son NaN) |
| `div(num, den)` | NaN si el denominador es 0 o NaN; **nunca ±inf** |

- **`EPSILON = 1e-9` en `div`:** al sumar cuatro trimestres que se cancelan queda un residuo de coma flotante (≈1e-16); dividir por él daba un crecimiento de ventas de **2e16**. Cualquier denominador menor que 1e-9 (una décima de céntimo, en millones) cuenta como cero.
- **`derive`:** calcula cantidades derivadas para el periodo actual y el retardado.

| Variable | Definición |
|---|---|
| `seq` | `ceq + pstk`; si falta `ceq`, `at − lt − mib` |
| **`be`** | **`seq + txditc − pstk`** (Davis, Fama & French 2000) |
| `ebitda` | `ebit + dp`; si falta `dp`, el EBITDA reportado |
| `icapt` | `ceq + dltt + pstk + mib` |
| `earnat` | `ppent + act` |
| `noa` | `ppent + act − lct` |
| `ibcom` | `ibadj`, o `ib − prefdiv` |

Por qué `be` se define así: se suman los impuestos diferidos (son en parte capital) y se resta la acción preferente (no pertenece a los accionistas comunes), porque el valor de mercado `M` es solo de comunes.

### Qué decir al tutor
> "El patrimonio contable sigue la definición de Davis, Fama y French (2000): patrimonio más impuestos diferidos menos acciones preferentes. Las operaciones replican las de Stata y SAS del código original, y la división trata los denominadores casi nulos como cero, tras detectar un error por residuos de coma flotante."

### Puntos débiles
- `be` puede ser negativo o cero; entonces `m2b` no existe y la empresa-mes desaparece (parte de la caída de 547.642 a 494.076 filas).

---

## 7. `panel/build.py`

### Qué hace
Es el **director del panel**: une mercado y contabilidad, calcula variables y objetivos, aplica los filtros de la Tabla 1 y devuelve el dataset.

```
mercado ─► limpiar retornos ─► ret_next ─► betas ─► meses válidos (universo)
                                                          │
contab. trimestral ─► registros + variables ─► _link ────┤  (último dato disponible)
contab. anual ──────► (respaldo si falta el trimestral) ─┤
                                                          ▼
                    + beta + industria ─► objetivos ─► filtros Tabla 1 ─► panel
```

1. **Mercado:** los retornos > +300 % pasan a NaN (`n_extreme`, 219 casos). Se calcula `ret_next` (retorno del mes siguiente), que usan las carteras. Se calculan las betas (60 meses y variantes de sensibilidad 24/36/48).
2. **Meses válidos:** solo 1990-01 a 2019-12, empresas del universo y con valor de mercado.
3. **`_records_with_features`:** construye registros, se queda con los que tienen `at` y `sale`, calcula las 95 variables y guarda las partidas originales con prefijo `acc_`. Calcula **`avail = pm + 3`**: el mes desde el que ese dato es utilizable (**aquí se aplica el retardo de 3 meses**).
4. **`_link`:** `pd.merge_asof(direction="backward")` por empresa: a cada empresa-mes le asigna el registro más reciente con `avail ≤ mes`. **Nunca mira al futuro.** Descarta el dato si `mes − pm > 12` (trimestral) o `> 18` (anual).

   | Registro | Fin | Disponible desde | ¿Se usa en junio-2018? |
   |---|---|---|---|
   | Q4-2017 | dic-2017 | mar-2018 | No, hay uno más reciente |
   | **Q1-2018** | mar-2018 | jun-2018 | **Sí** |
   | Q2-2018 | jun-2018 | sep-2018 | No, aún no existe para el mercado |

5. **Respaldo anual:** si no hay trimestral válido pero sí anual, usa el anual; la columna `fuente` lo marca.
6. **Magnitudes:** `M` = valor de mercado, `B` = patrimonio contable, `A` = activos, `S` = ventas anualizadas. Después `add_targets` calcula `lnm2b`, `lnv2a`, `lnv2s`, `D` y `V`.
7. **Filtros de la Tabla 1:** `has_targets` (los tres objetivos presentes, y positivos por ser logaritmos); el percentil 10 de activos, patrimonio y ventas se calcula **cada mes**, entre empresas con objetivos; `in_sample = has_targets & las tres magnitudes ≥ su corte`. Las filas con objetivos que no pasan el corte **se conservan** con `in_sample = False`.

**Tabla 1 (filas empresa-mes / empresas)**

| Paso | Paper (480 meses) | Nosotros (360 meses) |
|---|---|---|
| Universo | 2.361.860 / 19.697 | 547.642 / 2.716 |
| Objetivos positivos | 2.162.501 / 19.041 | 494.076 / 2.523 |
| Muestra final | 1.811.786 / 16.201 | **421.392 / 2.220** |

Salidas de control: `table1`, `variables` (cobertura, media, mediana, p1, p99 frente a la Tabla IA.4), `targets` (frente al paper), `by_year` (incluye % de datos anuales) y `notes`.

### Qué decir al tutor
> "El panel enlaza cada empresa-mes con el último registro contable ya publicado mediante un enlace hacia atrás que impide mirar al futuro. Los datos contables se usan tres meses después de su fecha y no más de doce meses desde ella. Los filtros de tamaño usan magnitudes contables, no capitalización, para no introducir información del precio. El resultado reproduce la Tabla 1 con 421.392 empresas-mes."

### Preguntas probables
- **¿Cómo sabes que no hay look-ahead?** Retardo de 3 meses (`avail`), `merge_asof` hacia atrás y beta con retornos solo anteriores; hay pruebas.
- **¿Por qué el filtro de tamaño no usa capitalización?** Porque usaría el precio, que es lo que el modelo predice.
- **¿Por qué hay más datos anuales al principio?** Los trimestrales de LSEG son más escasos antes de 1995 (`by_year` lo muestra).
- **¿Por qué se guardan filas fuera de muestra?** Para hacer sensibilidades sin reconstruir el panel.

### Puntos débiles
- Percentiles calculados sobre una muestra más pequeña y de supervivientes: el corte absoluto es más alto que en el paper.
- Descartar registros de más de 12 meses es criterio nuestro.
- Medianas de objetivos más altas que las del paper (lnm2b 0,65 vs 0,48; lnv2a 0,08 vs −0,03; lnv2s 0,63 vs 0,35): consecuencia de la supervivencia.

---

## 8. `features/registry.py` y `features/accounting.py`

### 97 = 95 + 2
| Parte | Variables | Dónde |
|---|---|---|
| Contables | 95 | `accounting.py` |
| `CAPMbeta` | 1 | `beta.py` |
| `industry` (FF49) | 1 | `industry.py` |

Un `assert` en `registry.py` comprueba que son exactamente 97 y no hay repetidas.

### `registry.py` (el catálogo)
- **11 categorías** del paper: Profitability 22, Growth 17, Financial soundness 16, Efficiency 15, Liquidity 8, Solvency 8, Capitalization 4, Size 4, Industry 1, Payout 1, CAPMbeta 1. Las usan las tablas SHAP.
- **Sufijos:** `_wr` (52 ratios financieros de WRDS) y `_an` (39 variables de la literatura de anomalías).
- **Cuatro pares duplicados** (misma fórmula, una `_wr` y otra `_an`): `gpm_wr`/`grossmargin_an`, `gprof_wr`/`grossprofit_an`, `opmbd_wr`/`ebitda2revenue_an`, `at_turn_wr`/`assetturnover_an`. Se mantienen ambas como entradas, como el paper; la importancia SHAP del concepto se reparte entre las dos, y por eso las tablas SHAP también muestran los pares sumados.
- **`REVERSED`/`ORIENTATION`:** para la correlación de rangos por categoría (Tabla 8). El paper invierte el orden de algunas variables pero **no dice cuáles**; la lista es **nuestra interpretación** (más deuda = menos solidez/solvencia/capitalización). Documentado en `DECISIONS.md`.
- **`EXPECTED_SIGN`:** signo esperado por categoría (Tabla 6): Rentabilidad, Crecimiento y Eficiencia `+`; Tamaño, beta y payout `−`; el resto ambiguo; en v2s, Eficiencia es `−`.

### `accounting.py` (la receta)
Atajos: `c("x")` valor actual, `lag("x")` hace un año, `chg("x")` = `x − l_x` (el `d_x` del paper). `opcost` = `sale − ebitda` (interruptor activo).

Convenciones: denominador cero o ausente → NaN; condición no cumplida (p. ej. "si be > 0") → NaN; ciertas partidas ausentes cuentan como 0 donde WRDS lo hace (marcadas `# zero-fill`).

| Familia | Ejemplos de fórmula |
|---|---|
| Rentabilidad | `roe_wr = ib/be` (si `be>0`); `roa_wr = ebitda/at`; `npm_wr = ib/sale`; `gpm_wr = (sale−cogs)/sale`; `efftax_wr = txt/pi` (si `pi>0`); `roic_an = (ebit−nopi)/(ceq+lt−che)` |
| Crecimiento | `salesgrowth_an = sale/l_sale − 1`; `assetgrowth_an = (at−l_at)/l_at`; `capexgrowth_an`; `rd_sale_wr = xrd/sale` (≥0) |
| Solidez financiera | `Accrual_wr = (ocf−ib)/at`; `debt_ebitda_wr = (dltt+dlc)/ebitda`; `cash_debt_wr = ocf/lt`; `lt_ppent_wr = lt/ppent` |
| Eficiencia | `assetturnover_an = sale/at`; **`opleverage_an = opcost/at`**; `invturn_wr = cogs/inventario medio`; `sales2cash_an = sale/che` |
| Liquidez / Solvencia / Capitalización | ratios corrientes, deuda/activos, **`debt_capital_wr`**; `cash2assets_an` es NaN para financieras |
| Tamaño y reparto | `assets`, `book` (= `be`), `debt_book_value`, `sale_ac`, `dpr_wr = dv/ibadj` (si `ibadj>0`) |

Variables que dominan SHAP: `roe_wr` (m2b), `debt_capital_wr` y `roic_an` (v2a), `opleverage_an` (v2s).

### Idea clave
Todas las fórmulas son **ratios de partidas contables**; ninguna usa el precio (salvo la beta, que usa retornos pasados). Por eso el modelo se interpreta como: "¿qué múltiplo corresponde a una empresa con este perfil de rentabilidad, crecimiento, eficiencia y deuda?".

### Qué decir al tutor
> "Las 97 entradas son 95 ratios contables, la beta CAPM y la industria, agrupadas en 11 categorías como en el paper. Todas parten de partidas del balance y la cuenta de resultados, anualizadas con cuatro trimestres, salvo la beta. Un denominador nulo da valor ausente y no se imputa nada, porque LightGBM maneja los NaN."

### Puntos débiles
1. **Ratios con denominador casi nulo explotan** (`salesgrowth_an`, `pretret_noa_wr`): es el origen de las explosiones de BL. Al GBM no le afecta (divide por umbrales); a una regresión lineal sí.
2. **Sin winsorización ni recorte**: decisión del paper.
3. **Cinco partidas con relleno de ceros** (`xsga`, `xint`, `invt`, `nopi`, `spi`): supuesto de equivalencia con Compustat, validado por cobertura.
4. **Cuatro pares duplicados** reparten la importancia SHAP.
5. **Algunas fórmulas son interpretación nuestra** donde el código original no estaba disponible (`DECISIONS.md`).

---

## 9. `targets/multiples.py`

### Qué hace
Define **qué se predice**, cómo se convierte la predicción en **valor de mercado** y cómo se mide el **error ε**. Es la métrica central de todo el TFM.

**Magnitudes**
- `M` = valor de mercado de las acciones; `B` = patrimonio contable (`be`); `A` = activos totales; `S` = ventas anualizadas.
- `D = rowtotal(dltt, dlc, pstk)` = deuda en libros (largo plazo + corto plazo + acciones preferentes).
- `V = M + D` = valor de la empresa (*enterprise value*).

**Objetivos (en logaritmos)**

| Objetivo | Fórmula | Valor predicho M̂ |
|---|---|---|
| `lnm2b` | ln(M / B) | e^ŷ · B |
| `lnv2a` | ln((M + D) / A) | e^ŷ · A − D |
| `lnv2s` | ln((M + D) / S) | e^ŷ · S − D |

- En v2a y v2s se predice el valor de la **empresa** (incluye deuda). Para volver al valor de las **acciones** hay que **restar D**; en m2b no hace falta, porque M/B ya es de acciones.
- `add_targets`: un objetivo es NaN salvo que numerador y denominador sean positivos (no existe el logaritmo de un número ≤ 0). Para v2a y v2s se exige además `M > 0`.
- **`to_equity_value`** hace la conversión de arriba, y `valuation_error` calcula **ε = M̂ / M − 1**.
- Ejemplo (B = 2.000, M = 6.000, ŷ = 0,95): M̂ = e^0,95 · 2.000 = 5.171; ε = 5.171 / 6.000 − 1 = −13,8 %, es decir, el modelo valora la empresa un 13,8 % por debajo del mercado ("cara").
- `TARGET_INFO` y `target_values` también soportan los objetivos alternativos del apéndice (m2b sin logaritmos, ln M, M) para las pruebas de robustez.

### Qué decir al tutor
> "Predecimos el logaritmo del múltiplo y lo devolvemos a dólares multiplicando por la escala (patrimonio, activos o ventas) y restando la deuda en los múltiplos de valor de empresa. El error ε es la diferencia relativa entre el valor del modelo y el de mercado: negativo significa que el modelo valora la empresa por debajo del mercado. Todas las métricas del trabajo parten de este ε."

### Puntos clave que pueden preguntar
- **Sin corrección de retransformación.** Al hacer e^ŷ de una predicción en logs, e^ŷ estima la **mediana** del múltiplo, no la media. El paper no aplica ninguna corrección, nosotros tampoco. Por eso el **ε mediano** es casi cero (−0,003 / 0,010 / 0,005) pero el medio sería positivo.
- **ε es asimétrico.** Un error simétrico en logs se vuelve asimétrico en ε: sobrevalorar al doble da ε = +100 %, infravalorar a la mitad da ε = −50 %. Por eso el paper usa la **mediana** de |ε| como métrica principal.
- **El límite inferior.** Si M̂ ≥ 0, entonces ε ≥ −1 (−100 %).
- **M̂ puede ser negativo.** En v2a y v2s, `e^ŷ · A − D` es negativo si la deuda supera el valor de empresa predicho. Esas observaciones **se mantienen y se cuentan**, porque el paper no dice qué hacer. Para ellas ε < −1.
- **Por qué `D` usa valores en libros.** Es lo que hace el paper y no hay precio de mercado de la deuda.

### Puntos débiles
1. **Valor de empresa aproximado:** `V = M + D` ignora la caja (no se resta) y los minoritarios.
2. **M̂ negativo** en algunas empresas muy endeudadas; no se corrige ni se descarta.
3. **Empresas con patrimonio contable negativo desaparecen** de m2b (log de número negativo), de ahí parte de la caída de la Tabla 1.

---

## 10. `splits/blocks.py` y `models/gbm.py` (el corazón del método)

### `blocks.py`: el reparto en cinco bloques
**Qué hace.** Cada mes, las empresas se reparten al azar en **5 bloques** de igual tamaño (±1). Se entrenan **5 modelos por mes**; en cada uno:

| Papel | Bloques | Peso |
|---|---|---|
| **Test** | bloque k | 20 % |
| **Validación** | bloque (k+1) mod 5 | 20 % |
| **Entrenamiento** | los otros 3 | 60 % |

```
modelo 1: test = B1 | validación = B2 | entrena = B3, B4, B5
modelo 2: test = B2 | validación = B3 | entrena = B4, B5, B1
...  (cada empresa-mes es test exactamente una vez)
```

- `assign_blocks`: semilla = `base_seed + yyyymm`; se genera una permutación aleatoria y se reparte **por turnos** (round-robin), así los bloques difieren como mucho en una empresa.
- `add_blocks`: **ordena por `id`** antes de asignar, así el reparto no depende del orden de las filas y es reproducible.
- `roles`: devuelve las máscaras de entrenamiento, validación y test.
- Todos los modelos y benchmarks usan **los mismos bloques**: la comparación es justa y permite contrastes pareados.

**Resultado:** cada empresa-mes recibe exactamente **una predicción de un modelo que no la vio** (ni en entrenamiento ni en validación).

### `gbm.py`: LightGBM
**Gradient boosting en una frase:** se construyen árboles de decisión uno tras otro, y cada árbol nuevo corrige el error que dejaron los anteriores; la suma de todos los árboles (con cada uno reducido por la tasa de aprendizaje 0,1) es la predicción.

- **Hiperparámetros por defecto** (`gbm.params` del YAML): objetivo `regression` (error cuadrático), tasa de aprendizaje 0,1, 31 hojas por árbol, mínimo 20 empresas por hoja. **No se ajusta ninguno.**
- **Lo único que se elige es el número de árboles**, por **parada temprana**: se añaden árboles hasta que el error en validación no mejora durante 50 rondas seguidas (`early_stopping_rounds`), con tope de 10.000. Se usa la mejor iteración (`best_iteration`).
- **`fit_gbm`:** entrena un modelo. Con `fixed_rounds` (variante 80:20, sin validación) construye exactamente 20 árboles. `industry` se pasa como variable **categórica**.
- **`lgb_params`:** añade semilla y, si `deterministic`, `num_threads=1` y `force_row_wise` para que el resultado sea exactamente repetible. El paralelismo se hace **entre meses**, no dentro de un modelo.
- **`GbmFit`** (el modelo entrenado) ofrece cuatro cosas:
  - `predict`: predicción con la mejor iteración.
  - `shap`: valores SHAP exactos (`pred_contrib`), la última columna es el valor base.
  - `leaves`: en qué hoja cae cada observación en cada árbol (`pred_leaf`), que se usa para los **pesos de pares**.
  - `to_string`: el modelo en texto, para guardarlo y recargarlo (`load_gbm`).

**Cuántos modelos:** 5 bloques × 360 meses × 3 objetivos = **5.400 por semilla** para el GBM base; con 5 semillas y todas las variantes, 112.896 en total.

### Qué decir al tutor
> "Cada mes se valora a cada empresa con modelos que no la han visto: las empresas se reparten al azar en cinco bloques; cada bloque es test una vez, otro hace de validación para decidir cuándo parar de añadir árboles, y tres entrenan. Usamos los hiperparámetros por defecto de LightGBM 3.2.1, como el paper; lo único que se elige es el número de árboles, con parada temprana en validación. El bloque de test no interviene en ninguna decisión."

### Preguntas probables
- **¿Por qué un modelo por mes y no uno para todo el periodo?** Es un modelo de **corte transversal**: relaciona los múltiplos con las características de las empresas **en ese mes**, así se adapta a cómo el mercado valora en cada momento. No es un modelo de series temporales.
- **¿Hay fuga de información?** El test nunca se usa para entrenar ni para elegir árboles. Las demás empresas del mismo mes son información disponible ese mes (el modelo valora una empresa relativa a sus pares contemporáneos); es el diseño del paper.
- **¿Por qué 5 semillas?** La semilla cambia el reparto en bloques. Con los hiperparámetros por defecto, LightGBM no usa submuestreo de filas ni de columnas, así que la única aleatoriedad es el reparto. La dispersión del error entre semillas es ≤ 0,0005: el resultado no depende del reparto.
- **¿Por qué no ajustáis hiperparámetros?** Es el diseño del paper (valores por defecto); ajustarlos sin cuidado reabriría el riesgo de sobreajuste al test.

### Puntos débiles
1. **La validación es solo el 20 % del mes.** En los primeros años (≈500 empresas por mes) son unas 100 filas, así que el número de árboles elegido es ruidoso.
2. **21 modelos (0,08 %)** llegaron al tope de 10.000 árboles, sobre todo v2s en los años 90. No cambia los resultados.
3. **Fuera de muestra en empresas, no en el tiempo:** el test son empresas no vistas **del mismo mes**, no meses futuros. Es lo que el paper llama valoración relativa; no es un contraste de predicción temporal.
4. **`min_train_rows = 40`:** un bloque-mes con menos de 40 filas de entrenamiento se salta y se registra.
5. **Las curvas de aprendizaje** de los modelos guardados acaban en el árbol elegido, porque solo se guarda hasta `best_iteration`.

---

## Pendiente (se añadirá a medida que se revise)

- `explain/peer_weights.py`: la matemática de los pesos de pares.
- `models/runner.py`, `specs.py`, benchmarks, LASSO, CART.
- `evaluation/*`: métricas, Tabla 4, carteras.
- `explain/shap_values.py`.
- Reporting, pipelines, backend, frontend, Terraform y la ejecución en AWS.
