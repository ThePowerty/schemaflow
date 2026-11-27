# Seguridad y privacidad

SchemaFlow procesa los proyectos en el navegador y usa IndexedDB para la persistencia local. Los datos de esquema no salen del dispositivo durante el uso normal. Se cargan archivos estáticos del sitio al abrir la interfaz y el editor de SQL. La aplicación no solicita credenciales de bases de datos.

Los JSON se validan contra el formato versionado y tienen un límite de 10 MB. Angular renderiza nombres y comentarios como texto. La exportación SVG escapa contenido XML. Las expresiones SQL se incluyen en el archivo descargado y la aplicación no las ejecuta.

Exporta respaldos con regularidad. Borrar el almacenamiento del sitio o cerrar una sesión privada puede eliminar los proyectos. Comparte un modelo de ejemplo sin datos sensibles al informar de un fallo.

Para notificar un problema de seguridad, usa el canal privado de reporte de vulnerabilidades del repositorio si está habilitado, o contacta al mantenedor de NXDLabs sin adjuntar esquemas confidenciales.
