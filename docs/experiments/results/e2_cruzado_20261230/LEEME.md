# E2 (ventana de 12 meses) con cruce de modelos frente a M6a (30 dic 2026)

Hipótesis HE4–HE6 fijadas antes de calcular (`pilotos_A_B_hipotesis.md`). A y B completos con el GBM de `e2_w12`
(GBM del paper **sin ajustar**, ventana de 12 meses, empresas de test y validación excluidas del pasado), semilla 20230301,
360 meses, 3 múltiplos, supervivientes. Reentrenado en local (reproduce las predicciones guardadas con diferencia 0,0),
32,5 min con 15 procesos, 0 € de AWS. Código: `crosseval.py`/`fullrun.py` (`--seeds -1`), `scripts/analyze_e2_cross.py`,
`scripts/analyze_e2_light.py`. Tabla: `e2_vs_m6a.csv`. Aparte, `e2_sin_entrenar_20261230/` (comparación con predicciones guardadas).

| | P/VC | EV/Activos | EV/Ventas |
|---|---|---|---|
| `Δe` Q1, h=12: M6a / E2 | 0,283 / 0,331 | 0,229 / 0,256 | 0,245 / 0,273 |
| `Δe` Q5: M6a / E2 | −0,303 / −0,353 | −0,241 / −0,271 | −0,260 / −0,287 |
| Fundamentales Q1 (t): M6a / E2 | −0,134 (−11) / −0,146 (−13) | −0,123 / −0,126 | −0,103 / −0,110 |
| `Δy/Δe` Q1: M6a / E2 | 0,506 / **0,408** | 0,381 / 0,325 | 0,477 / 0,402 |
| Retorno Q1−Q5 (t): M6a / E2 | +5,5 pp (1,5) / +5,5 pp (1,6) | +5,6 (1,8) / +4,6 (1,5) | +6,0 (2,0) / +5,3 (1,7) |

- **HE4: confirmada.** Con E2, Q1 `Δe` > 0, monotonía Q1→Q5, y fundamentales Q1 negativo y Q5 positivo, significativos, en los 3 múltiplos.
- **HE5: confirmada, por poco.** La razón `Δy/Δe` difiere de la de M6a en 0,098, 0,056 y 0,074 (< 0,10); en P/VC está en el límite.
- **HE6: confirmada.** HA4 100 % de meses en los 3 múltiplos; HA5 88 %, 100 %, 82 % (≥ 80 %); HA6 ≥ 100 %.

## Lectura
- Las conclusiones de A y B **no dependen** del modelo (M6a ajustado, contemporáneo, o E2 sin ajustar con ventana de 12 meses).
- E2 deja residuos algo mayores (más `Δe`), como cabe esperar de un modelo peor, y baja la parte de convergencia atribuible al precio: `Δy/Δe` < 0,5 en los **tres** múltiplos con E2 (con M6a, P/VC queda en 0,506). Con E2, «menos de la mitad es subida de precio» vale en los 3.
- El diferencial de retorno Q1−Q5 sigue sin ser significativo con E2.
- Cautelas: una semilla, supervivientes; E2 mezcla dos cambios frente a M6a (ventana y modelo sin ajustar), así que esta comparación no aísla el efecto de la ventana.
