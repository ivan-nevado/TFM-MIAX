# C: auditoría del modelo ante «amortizar deuda con caja» (29 dic 2026)

Hipótesis fijadas antes de calcular: `docs/experiments/pilotos_A_B_hipotesis.md` (adición «C» y su nota).
Código: `scripts/audit_c.py`, `scripts/analyze_c.py`. Muestra: 120 meses al azar × 6 empresas (semilla 7),
las que pueden amortizar deuda con caja: unas 330 empresas-mes por múltiplo. Una semilla; supervivientes.
**Es una auditoría del modelo, no un test causal de finanzas corporativas.** Archivo: `C_resumen.csv`.
Control: el registro reconstruido reproduce la predicción guardada con diferencia 0,0.

Medida: cambio relativo del **valor del capital predicho** al amortizar toda la deuda posible (`s=1`) con
caja. Referencia Modigliani–Miller sin fricciones: 0.

| | P/VC | EV/Activos | EV/Ventas |
|---|---|---|---|
| Mediana del cambio (consistente) | 0,0 % (IC95 −0,2 a +0,1) | +0,2 % (0,0 a +0,7) | +0,1 % (−0,1 a +0,3) |
| % empresas con \|cambio\| > 10 % | 15 % | 18 % | 25 % |
| Brecha ingenuo vs consistente (mediana, pp) | 3,0 | 3,4 | 3,7 |
| Mediana angustiadas / holgadas | −0,5 % / 0,0 % | +0,8 % / +0,9 % | +0,8 % / +0,2 % |

## Hipótesis
- **HC1 (mediana dentro de ±5 %): confirmada** en los 3. En promedio el modelo respeta MM.
- **HC2 (más del 20 % con cambio > ±10 % en ≥ 2 de 3): rechazada.** Solo EV/Ventas lo supera (25 %); P/VC 15 %, EV/Activos 18 %. Aun así, entre el 15 % y el 25 % de las empresas se mueve más de un 10 %, aunque en promedio no.
- **HC3 (ingenuo y consistente difieren > 3 pp): confirmada** en los 3, P/VC por muy poco (3,03). **Pero la lectura es trivial:** el ingenuo (`debt_at_wr` solo) da cambio 0 en todas las empresas, porque el modelo no usa ese ratio (hay muchos ratios de deuda redundantes), así que la brecha es simplemente el cambio consistente. El ingenuo-2 exploratorio (todos los ratios de apalancamiento) también da mediana 0 y la brecha es de 2,5–3,5 pp: confirma en 1 de 3.
- **HC4 (más cambio positivo en angustiadas): rechazada** (solo EV/Ventas: +0,8 % frente a +0,2 %). No hay evidencia de que el modelo «pague» más por reducir deuda donde hay estrés.

## Lectura
- En promedio, amortizar deuda con caja no cambia el valor del capital que el modelo predice: se comporta como MM. La **dispersión** sí existe (15–25 % de empresas con cambios > 10 %), pero sin patrón de estrés y de signo mixto.
- Mover **un solo ratio de deuda** en la web no cambia el valor: el modelo no depende de un ratio concreto, sino de la combinación (caja, activo, rentabilidad que se mueven a la vez). Para mostrar efectos de deuda hay que editar las cuentas (modo «qué debería cambiar»), no el ratio.
- No se puede decir si las respuestas vienen de costes de insolvencia o de correlación espuria: el modelo recoge asociaciones del corte transversal.

## Cautelas
- Unas 330 empresas-mes (IC amplios en los quintiles de estrés: 95 por grupo). Una semilla. Rangos de la palanca según el diseño de la herramienta (caja mínima P25 del grupo).
- Solo existe la palanca de deuda con caja; no hay ampliación de capital ni venta de activos.
