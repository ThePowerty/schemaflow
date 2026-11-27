# Contribuir

Instala la versión de Node de `.nvmrc` y ejecuta `npm ci`. Usa `npm test` para pruebas de dominio y `npm run build -- --base-href /schemaflow/` seguido de `npm run test:e2e` para probar la aplicación. Instala Chromium mediante `npx playwright install chromium`.

Usa Conventional Commits. Para cada cambio, describe el flujo afectado, añade casos de regresión relevantes y documenta las decisiones arquitectónicas duraderas en `docs/adr/`. Las capturas deben proceder de la aplicación en ejecución y usar datos de ejemplo.

## Añadir una regla de validación

1. Declara el identificador en `Rule` y añade un caso a `validate` en `src/app/engines/validation.ts`.
2. Devuelve la gravedad, el ID de tabla y el objeto afectado.
3. Añade los mensajes castellano e inglés en la capa de presentación.
4. Incluye en `tests/domain.test.ts` un modelo que cumpla la regla y otro que reproduzca el problema.

Las reglas deben operar sobre el modelo canónico. Los cambios visuales y las traducciones se gestionan en el editor.
