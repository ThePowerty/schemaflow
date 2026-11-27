# Dialectos de base de datos

PostgreSQL es el dialecto de Core. Las versiones de destino 15–18 usan el mismo subconjunto de DDL. El adaptador no ofrece funciones cuya sintaxis difiera entre esas versiones.

| Familia | Implementación Core |
| --- | --- |
| Números | SMALLINT, INTEGER, BIGINT, NUMERIC, REAL, DOUBLE PRECISION |
| Cadenas | CHAR, VARCHAR, TEXT |
| Temporales | DATE, TIME, TIMESTAMP, TIMESTAMPTZ |
| Otros | UUID, BOOLEAN, JSON, JSONB, BYTEA |

La identidad solo se admite para tipos enteros. El adaptador escapa los identificadores con comillas dobles, conserva mayúsculas y limita los nombres a 63 bytes conforme a PostgreSQL.

## Añadir un dialecto

1. Implementa `SqlDialect` desde `src/app/engines/postgres.ts` con los tipos, DDL y reglas del motor.
2. Declara el motor y versiones compatibles en el formato canónico. Introduce una migración interna cuando cambie la representación versionada.
3. Selecciona el adaptador desde la configuración del proyecto y ajusta controles y validación según sus capacidades.
4. Añade fixtures de DDL y ejecútalos en el motor de destino dentro de CI.
