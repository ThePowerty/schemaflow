# Roadmap

| Fase | Alcance |
| --- | --- |
| 1 · Core 0.1.0 | Angular, proyectos IndexedDB, lienzo ER, PostgreSQL físico, PK/FK, restricciones básicas, DDL, JSON, SVG, historial de sesión, temas, ES/EN, CI y Pages |
| 2 · Design | Modelos conceptual y lógico, transformación con vista previa, MySQL, SQLite, SQL Server, índices, vistas, importación SQL y DBML, diccionario, PWA |
| 3 · Advisor | Análisis ampliado, recomendaciones, correcciones con vista previa y normalización basada en dependencias hasta BCNF |
| 4 · Evolution | Snapshots, ramas locales, comparador de esquemas, migraciones y conversiones |
| 5 · Developer | Datos sintéticos, laboratorio SQLite local aislado, CodeGen y empaquetado |
| 6 · Data Architecture | Modelado dimensional, gobierno del dato, catálogo, glosario y linaje |
| 7 · Education | Plantillas educativas, ejercicios y evaluación local |
| 8 · Estable 1.0 | Auditorías, pruebas de escala, consolidación de dialectos y publicación estable |

## Límites actuales de Core

La validación aplica reglas estructurales básicas. El historial de deshacer se reinicia al cambiar de proyecto. Los borradores de Monaco viven en la sesión o en el archivo descargado. Las operaciones de escritura se serializan por sesión. Si editas un proyecto en distintas pestañas, usa una sola pestaña para guardar.

La optimización para cientos de tablas, los workers de análisis, las métricas ECharts y la disponibilidad offline gestionada se incorporarán conforme avance el roadmap. Las integraciones con otros productos NXDLabs usan el formato canónico como frontera futura, sin dependencias de ejecución entre aplicaciones.
