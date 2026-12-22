---
"@wompikit/fraud-rules": patch
---

Corrección del conteo de `VelocityTracker` cuando las marcas de tiempo llegan desordenadas (#30).

- **`VelocityTracker.count()` evalúa todos los eventos de la clave.** El recorrido anterior se detenía en el primer timestamp fuera de la ventana asumiendo orden cronológico; con marcas desordenadas (por ejemplo, un evento reciente seguido de uno anterior dentro de la ventana) el conteo se interrumpía antes de tiempo. Ahora se recorre la lista completa y se cuenta cada evento con `timestamp >= threshold`, conservando el límite inclusivo de la ventana.
- **`isExceeded()` y las reglas de velocidad usan el conteo corregido.** Se añade una prueba de regresión con inserciones fuera de orden que cubre `count()` e `isExceeded()`.
