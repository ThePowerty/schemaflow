# Importación y exportación

Un proyecto JSON de SchemaFlow v1 conserva estructura, metadatos y posiciones. El respaldo completo usa el campo `kind` con valor `schemaflow-backup`, una lista `projects` y preferencias opcionales de idioma y tema.

El gestor admite un máximo de 10 MB por archivo y valida el esquema y los identificadores internos. La importación asigna un nuevo ID a cada proyecto y conserva los IDs de los objetos de su modelo. Las copias existentes permanecen disponibles.

**SVG** incluye tablas, columnas, tipos y relaciones. Es adecuado para documentación visual. **SQL** representa DDL físico y no incluye posiciones ni metadatos del gestor. Core importa JSON. La ingeniería inversa de SQL y la conversión DBML se incorporan en Design.
