# Arquitectura

## Modelo canónico

`src/app/domain/model.ts` define `DatabaseProject`, `DatabaseModel`, tablas, columnas, relaciones, restricciones y layout. Zod valida la representación portable. El formato de intercambio es `format: 1`. El nombre físico puede cambiar sin modificar las referencias, que usan IDs estables.

- Un proyecto identifica el dialecto, la versión de destino, fechas, revisión y metadatos.
- Una tabla pertenece a un esquema por nombre. Las claves primarias se derivan de las columnas marcadas y respetan su orden. Las claves UNIQUE compuestas usan IDs de columnas.
- Una relación referencia los IDs de dos tablas y un conjunto ordenado de pares de columnas. N:M se representa mediante dos claves foráneas y una tabla intermedia.
- El layout mantiene una posición por tabla. El DDL depende exclusivamente del modelo estructural. El cambio de posición se registra en el historial de sesión.

## Capas

| Ruta | Responsabilidad |
| --- | --- |
| `domain/` | Tipos, formato, fábricas, modelo de ejemplo |
| `engines/` | Dialecto PostgreSQL, validación estructural y geometría ER |
| `core/` | Repositorio Dexie, historial, archivos y preferencias |
| `features/` | Rutas lazy del dashboard y diseñador, diálogos reactivos |
| `shared/` | Diálogo modal, iconos y carga diferida de Monaco |

El repositorio usa dos almacenes Dexie y siembra E-commerce en una transacción de primera apertura. Las escrituras del editor usan debounce de 450 ms y se serializan por proyecto dentro de cada sesión. Restaurar un respaldo importa las copias en una sola transacción. El estado de guardado admite reintento.

La aplicación usa las APIs HTML y SVG para el lienzo. CDK se encarga de la reordenación de columnas. Las posiciones y relaciones se convierten en elementos gráficos sin acoplarse a una biblioteca de diagramas. Angular Router usa rutas hash para recarga directa en hosting estático.

## Verificación de Core

- Crear y reabrir un proyecto conserva esquema y posiciones.
- Las relaciones y restricciones se validan por IDs, nombres y propiedades de columnas.
- El SQL crea primero tablas y después claves foráneas.
- Deshacer/rehacer cubre la estructura y el layout de la sesión.
- Los JSON válidos pueden volver a importarse sin sobrescribir proyectos.
- El sitio estático reproduce los flujos principales bajo la ruta base de GitHub Pages.

## Decisiones y extensiones

Consulta [ADR-0001](docs/adr/0001-local-first.md) para la estrategia local. Los próximos motores implementarán el contrato de [dialectos](DATABASE_DIALECTS.md). Reglas avanzadas, SQL importado, snapshots, migraciones y demás objetos amplían el modelo en sus fases respectivas.
