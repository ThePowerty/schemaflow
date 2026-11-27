# Generación SQL

El adaptador recibe `DatabaseModel` y opciones. Genera CREATE SCHEMA para esquemas distintos de public, CREATE TABLE con columnas y restricciones, ALTER TABLE para claves foráneas y COMMENT ON para documentación. Los identificadores se cualifican y escapan.

El orden de salida permite crear claves foráneas con dependencias circulares. Cada conjunto de columnas referenciadas requiere una clave primaria, UNIQUE simple o UNIQUE compuesta. Las relaciones 1:1 validan también la unicidad de origen.

Las opciones incluyen transacción, comentarios, claves foráneas e IF NOT EXISTS para CREATE. Para aplicar el script inicial a una base vacía, revisa primero el panel de validación. La opción IF NOT EXISTS solo afecta a CREATE y el script completo puede fallar si ya existen sus restricciones. La generación de ALTER para migrar esquemas existentes se incorpora con Diff en la fase 4.

Monaco carga desde recursos locales al activar la edición. Sus cambios forman un borrador descargable. El modelo debe editarse mediante el diseñador. Los valores DEFAULT y las expresiones CHECK se exportan como SQL escrito por el usuario.
