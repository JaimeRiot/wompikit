## Descripción del Cambio

<!-- Explica qué cambia este PR y por qué es necesario. -->

## Tipo de Cambio

- [ ] `feat`: Nueva funcionalidad
- [ ] `fix`: Corrección de un error
- [ ] `docs`: Cambios en documentación
- [ ] `test`: Pruebas añadidas o actualizadas
- [ ] `refactor`: Refactorización sin cambio de comportamiento
- [ ] `chore`: Tareas de build, dependencias o mantenimiento

## Checklist de Calidad y Principios WompiKit

- [ ] El código sigue las reglas de TypeScript estricto (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- [ ] `pnpm lint` y `pnpm typecheck` pasan sin errores ni advertencias.
- [ ] Se incluyeron pruebas unitarias / de integración con cobertura apropiada.
- [ ] **Principio P7 (Ética):** No se introducen patrones oscuros, escasez artificial ni tácticas manipulativas.
- [ ] Se generó un changeset si el paquete es publicable (`pnpm changeset`).
- [ ] No se exponen datos sensibles (tokens, secretos, números de tarjeta o CVV) en logs o errores.
