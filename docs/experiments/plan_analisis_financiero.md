# Plan de acción: análisis financiero a partir de la explicabilidad (M6a)

Documento de trabajo para poder retomar el proyecto en otra sesión. Escrito el 29 de diciembre de 2026.
Estado: **plan aprobado en lo esencial, ninguna fase empezada.** Nada de este plan está implementado todavía.

## 1. Qué queremos hacer

Usar lo construido (explicación de cada valoración, contrafactual contablemente consistente y
agregación por grupos) para contrastar hipótesis económicas, en lugar de limitarnos a describir qué
variables importan.

Las cuatro propuestas partieron de una lista de ideas. Tras analizarlas, el orden de trabajo es:

| Fase | Qué | Veredicto | Esfuerzo estimado |
|---|---|---|---|
| 0 | Preparación: hipótesis por escrito y medir el coste de un reentreno | Imprescindible | medio día |
| 1 | **Motor de evaluación cruzada** de modelos | Base de A y B | 1 día |
| 2 | **B**: convergencia del residuo de valoración | La mejor | 2–3 días |
| 3 | **A**: composición frente a repricing | Muy buena, la más sólida en teoría | 3–4 días |
| 4 | **D**: error por subgrupos | Complemento rápido | medio día |
| 5 | **C**: auditoría del contrafactual (reformulada) | Buena si se reformula | 1–2 días |
| 6 | Extras y robustez | Opcional | según el caso |

Los esfuerzos son estimaciones, no medidas. Coste en AWS: 0 € si todo se hace en local. Si se pasa a AWS
(5 semillas, 360 meses × 3 múltiplos), hay que estimar el coste en € **antes** de lanzar nada y pedir permiso.

## 2. Estado de partida (lo que ya existe)

- **Rama de trabajo:** `feature/explicabilidad`, con `main` integrado. Local en `057e87c`; en GitHub la rama sigue en `8a9195a`, sin subir (el usuario pidió no hacer push hasta nuevo aviso).
- **Modelo explicado:** M6a, el GBM ajustado, `ml/configs/experiments/e6_gbm_tuned.yaml`. Semilla principal 20230301.
- **Datos locales (git-ignorados):**
  - `data/predictions/experiments/e6_gbm_tuned` (semilla principal) y `..._5s` (cinco semillas);
  - `data/artifacts/experiments/e6_gbm_tuned/shap` (SHAP solo de la semilla principal);
  - `data/processed/panel_lseg.parquet` (494.076 filas, 421.392 en muestra);
  - `data/derived/explain_groups/valuations_<target>.parquet` (una fila por empresa-mes, SHAP por variable y por categoría).
- **Código de explicabilidad** (`ml/src/relval/explain/`):
  - `firm.py`: descomposición de una valoración (log, %, veces de múltiplo con reparto de Shapley exacto, millones de USD).
  - `store.py`, `accounts.py`: acceso a predicciones, SHAP y registros contables.
  - `levers.py`, `counterfactual.py`: palancas con sentido económico y «qué debería cambiar»; `firm_model()` reconstruye el modelo de un mes de forma determinista.
  - `groups.py`: agregación por grupos, múltiplo agregado, comparación de grupos.
  - `app.py`, `firm_app.html`, `groups_dashboard.html`: app local (`python scripts/explain_app.py`, puerto 8765).
- **Documentación:** `docs/experiments/explainability.md` y resultados en `docs/experiments/results/explain_20261213/`.
- **Resumen en PDF** (solo local): `reports/explain/resumen_explicabilidad.pdf`.

## 3. Hechos que condicionan todo (comprobados en el código y la documentación)

1. **Cómo se entrena:** cada mes con la sección cruzada de ese mes, en 5 bloques de empresas. La empresa a predecir nunca está en el entrenamiento de su modelo (diseño de Geertsema y Lu). Hay una extensión E2 que entrena solo con meses pasados, útil como robustez.
2. **Retraso contable:** los datos contables se usan con 3 meses de retraso (Hou, Xue y Zhang, 2018).
3. **Un modelo por bloque:** en cada mes hay 5 modelos, no uno. Para «el modelo del mes» hay que promediar los 5.
4. **Reentrenar es determinista:** reproduce exactamente las predicciones guardadas (comprobado en 96 reentrenos). Por eso se puede evaluar el modelo de cualquier mes sobre cualquier conjunto de empresas.
5. **Los modelos no se guardan** (`save_models: false`). Hay que reentrenarlos (unos segundos por modelo; **medir**).
6. **Sesgo de supervivencia:** solo ~3 % de las filas son empresas deslistadas. Documentado en `docs/experiments/README.md`.
7. **Fundamentales de LSEG:** no está verificado que sean *point-in-time* (reexpresiones). Comprobarlo antes de afirmar nada sobre trading.
8. **No hay** medida de capital intangible (solo I+D/ventas y gastos generales), ni fecha de salida a bolsa.
9. **Estabilidad del SHAP entre semillas:** estable por **categoría** (misma principal en 74–84 %), no por variable concreta (~52 %). Las conclusiones se formulan por categoría.
10. **El EV del proyecto es capitalización + deuda bruta** (`V = M + D`), sin restar la caja.

## 4. Decisión abierta: empresas deslistadas

Si se consiguen datos con deslistadas (por ejemplo CRSP/Compustat; el adaptador está especificado como stub en `ml/src/relval/data/wrds.py`, sin suscripción):

- La explicabilidad **gana interés**: B se vuelve creíble (hoy el sesgo favorece «el precio sube»), y C y D tienen empresas cerca de la insolvencia y las burbujas.
- **Hay que recalcular todo**: modelos, predicciones, SHAP, validación, grupos y app. Los resultados actuales pasan a llamarse «muestra de supervivientes».
- **El código no cambia.** Solo cambia la configuración de datos.
- **Coste:** reentrenar en AWS tiene coste. Estimarlo en € y pedir permiso antes.

**Pauta acordada:** construir el motor (fase 1) y hacer pilotos de B y A con los datos actuales; **no dar por finales** los resultados de B ni las conclusiones de la tesis hasta tener los datos nuevos. Si no van a llegar, presentar B como «muestra de supervivientes» y señalar el sesgo.

## 5. Reglas de método (obligatorias)

- **Hipótesis y regla de lectura por escrito antes de ejecutar** cada experimento, con fecha, como hace el equipo en los YAML de `ml/configs/experiments/`.
- **El bloque de test no influye en nada.** No ajustar nada para acercarse a un resultado deseado. No fabricar resultados.
- **Carteras congeladas:** el trabajo de carteras del equipo (1990–2019) no se toca. Un condicionamiento nuevo es otra hipótesis y se fija antes.
- **Comparaciones múltiples:** fijar de antemano los cortes (sectores, décadas, horizontes) que se contrastan.
- **Inferencia:** los 360 meses están muy autocorrelacionados. Usar errores Newey-West o bootstrap por empresas.
- **Datos con licencia:** no subir a git, no enviar a servicios externos, no pegar filas en ninguna herramienta externa. Resultados en el repositorio solo agregados.
- **Permisos:** no hacer push, commit, `terraform apply` ni entrenamientos en AWS sin que el usuario lo pida y sin dar antes el coste en €.
- **Idioma:** responder al usuario en español.

## 6. Fases

### Fase 0. Preparación (medio día)

- [ ] Medir cuánto tarda reentrenar un bloque (`fit_gbm_block`) y estimar horas para 360 meses × 5 bloques × 3 múltiplos.
- [ ] Escribir **hipótesis y regla de lectura** de B y A en un documento fechado, antes de ver ningún resultado.
- [ ] Comprobar si los fundamentales de LSEG son *point-in-time* y anotar el resultado.
- [ ] Decidir horizontes de B (por ejemplo 1, 3, 6 y 12 meses) y años base de A (por ejemplo 1990, 2000, 2010, 2019).

### Fase 1. Motor de evaluación cruzada (1 día)

**Qué:** evaluar el modelo de un mes `t` sobre las empresas de otro mes `s`: `f_t(x_s)`.

- [ ] Módulo nuevo, por ejemplo `ml/src/relval/explain/crosseval.py`, apoyado en `fit_gbm_block` y `firm_model` (`counterfactual.py`).
- [ ] Para cada mes: reentrenar los 5 bloques y **promediar** sus predicciones. Trabajar en logaritmos.
- [ ] Caché en `data/derived/` (git-ignorado) para no reentrenar dos veces.
- [ ] **Comprobación obligatoria:** `f_t(x_t)` debe reproducir las predicciones guardadas (diferencia 0 para la empresa de cada bloque).
- [ ] Tests sintéticos en `ml/tests/` (patrón de `test_explain_firm.py`).
- [ ] Ejecución local en paralelo. Si se pasa a AWS: coste en € antes y permiso.

**Hecho cuando:** reproduce las predicciones guardadas y existe una función `predict(f_t, x_s)` por múltiplo.

### Fase 2. B: convergencia del residuo (2–3 días)

**Pregunta:** cuando una empresa cotiza por debajo de lo que predice el modelo, ¿la brecha se cierra porque **sube el precio** o porque **bajan los fundamentales**? Y: ¿se ralentiza la reversión tras 2007 cuando «barato» se define frente al múltiplo predicho por 97 variables y no frente al P/VC bruto?

- Residuo: `e = ln M_real − ln M_predicho`. Cambio de `e` a horizonte `h` = cambio de precio − cambio de predicción.
- Cambio de predicción = `[f_t(x_{t+h}) − f_t(x_t)]` (**fundamentales**) + `[f_{t+h}(x_{t+h}) − f_t(x_{t+h})]` (**repricing del mercado**). Necesita la fase 1.
- Cortes por cuantil de `e`, por década y por categoría que explica la predicción.
- [ ] Piloto en pocos meses (por ejemplo 1 de cada 12) antes de lanzar completo.
- [ ] Precio y retorno: separar el cambio del precio de la emisión de acciones y del valor contable.
- [ ] Retornos de deslistado y empresas que desaparecen durante el horizonte: decidir el tratamiento **antes** (y anotarlo).
- [ ] Inferencia Newey-West o bootstrap.

**Cautela:** con solo supervivientes, el sesgo favorece «sube el precio». **No fijar conclusiones finales** hasta tener deslistadas (ver sección 4).

### Fase 3. A: composición frente a repricing (3–4 días)

**Pregunta:** ¿los múltiplos subieron porque las empresas mejoraron (composición) o porque el mercado cambió su función de valoración (repricing)?

- Descomposición simétrica de la serie mensual (promedio de las dos direcciones, para evitar el problema del año base):
  `ΔM = [E_{x_t} f_t − E_{x_t0} f_t] + [E_{x_t0} f_t − E_{x_t0} f_{t0}]`.
- En logaritmos (media geométrica). Para el **múltiplo agregado** hay que ponderar.
- Cruzar los tres múltiplos. Comparar las sensibilidades marginales (rentabilidad, crecimiento, apalancamiento) entre décadas con el SHAP agregado y la página de grupos.
- [ ] Años base: los de la fase 0. Probar la robustez a su elección.
- [ ] Rupturas candidatas: 2000, 2008, tras 2010.
- [ ] Inferencia Newey-West o bootstrap.

**Cautela:** el «repricing» incluye el precio del riesgo, pero también la inestabilidad del modelo con pocas empresas (501 en enero de 1990). La hipótesis de intangibles de Lev y Srivastava solo se puede contrastar **de forma indirecta** (divergencia P/VC frente a EV/Ventas y sensibilidad a I+D/ventas y gastos generales). No presentarla como prueba.

### Fase 4. D: error por subgrupos (medio día)

- [ ] Error mediano por pérdidas, I+D, tamaño, estilo, década y sector: la página de grupos ya da casi todo. Añadir una tabla ordenada para la tesis.
- [ ] Comparar con OLS **por categoría**, no por variable (el orden de variables sueltas es inestable). Comprobar antes si ya hay OLS con atribuciones comparables.
- [ ] **Descartado:** «recién salidos a bolsa» (no hay fecha de salida; la muestra empieza en 1990) y el orden de drivers secundarios por variable.
- [ ] Usarlo para acotar el botón «qué debo cambiar» (cobertura 18 % cuando |ε| > 50 %).

### Fase 5. C: auditoría del contrafactual (1–2 días)

**Reformulada:** no es un test de finanzas corporativas, es una **auditoría del modelo**.

- **Brecha cambiar un ratio / cambiar las cuentas:** para una muestra (por ejemplo unos cientos de empresas-mes), comparar el efecto de mover **solo un ratio** (como el modo «Variables» de la web) con el de cambiar la **cuenta** y recalcular los 97 ratios.
- **Test tipo Modigliani–Miller:** amortizar deuda con caja. Comprobar si cambia el **valor del capital predicho** (no EV/Activos, que cambia de forma mecánica porque el EV es bruto de caja). Ver cuánto y en qué empresas (distress medido por cobertura de intereses, deuda/EBITDA).
- **Lo que no se puede concluir:** si la respuesta viene de «costes de insolvencia» o de «correlación espuria». El modelo refleja asociaciones de la sección cruzada. Decirlo en la tesis.
- [ ] Palancas nuevas solo si se justifica: ampliar capital, vender activos (hoy solo existe amortizar con caja).

### Fase 6. Extras y robustez (opcional)

1. **Calidad del desajuste según su explicación:** ¿el retorno del desajuste cambia según la categoría que explica la predicción (por ejemplo, el modelo paga caro por crecimiento frente a por rentabilidad)? Usa el SHAP por empresa y los retornos. Hipótesis fijada antes.
2. **Brecha cerrable o no:** usar el resultado de «qué debería cambiar» como filtro de desajuste «puro». Controlar por tamaño del error. Requiere guardar modelos para escalar. Fase posterior.
3. **Robustez:** repetir B y A con la variante E2 (entrenar solo con meses pasados) y con las 5 semillas.

## 7. Referencias

Existen (comprobadas por conocimiento previo, citar con datos completos tras verificar):
Rhodes-Kropf, Robinson y Viswanathan (2005, JFE); Bartram y Grinblatt (2018, JFE); Lev y Srivastava (2022, Critical Finance Review); Hou, Xue y Zhang (2018); Geertsema y Lu (2023).

**Sin verificar** (aparecieron en el texto de propuestas, fechas 2025–2026): Jiang et al. (2026), Majdabadi y Mostofi (2026), Lashkevich y Zelenkov (2026), Cheng et al. (2025). **Comprobar que existen y que dicen lo que se les atribuye antes de citarlos.**

## 8. Cómo retomar en otra sesión

1. Abrir el repositorio en `C:\Users\Joseph\Documents\MIAX\TFM-MIAX\TFM-MIAX` y comprobar la rama: `git branch --show-current` debe dar `feature/explicabilidad`.
2. Sesión de AWS (solo si hace falta): `aws sso login --profile relval`.
3. Lanzar la app local: `.venv\Scripts\python.exe scripts\explain_app.py` (http://127.0.0.1:8765).
4. Decirle a Claude: *«Lee `docs/experiments/plan_analisis_financiero.md` y retoma desde la fase que esté sin marcar. Trabaja en la rama `feature/explicabilidad`. No hagas push ni commit sin que yo lo pida.»*
5. Los resultados de cada fase se guardan en `docs/experiments/results/` (solo agregados) y se marca aquí lo hecho.

## 9. Seguimiento

| Fase | Estado | Fecha | Notas |
|---|---|---|---|
| 0 Preparación | hecha | 2026-12-29 | Tiempos medidos, hipótesis fijadas (`pilotos_A_B_hipotesis.md`) |
| 1 Motor de evaluación cruzada | hecha | 2026-12-29 | `crosseval.py`, `fullrun.py`; 360 meses × 3 múltiplos en 25 min |
| 2 B | hecha (supervivientes, 1 semilla) | 2026-12-29 | `results/ab_completo_20261229/`; HB2 y HB7 rechazadas |
| 3 A | hecha salvo descomposición por categoría | 2026-12-29 | 4 anclas; HA4–HA6 confirmadas |
| 4 D | hecha | 2026-12-29 | `results/d_subgrupos_20261229/`; HD4 rechazada |
| 5 C | hecha | 2026-12-29 | `results/c_auditoria_20261229/`; HC2 y HC4 rechazadas |
| 6 Extras | hecha | 2026-12-30 | 5 semillas (`ab_semillas_`), A por categoría (`a_categorias_`), calidad del desajuste (`desajuste_explicacion_`), E2 con cruce (`e2_cruzado_`, `e2_sin_entrenar_`). Brecha cerrable hecha (`brecha_cerrable_20261230`). Pendiente: repetir con deslistadas si llegan |
| Decisión sobre deslistadas | **abierta** | | |
