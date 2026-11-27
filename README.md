# <img src="public/brand.svg" width="36" height="36" alt=""> SchemaFlow

**Database Design Studio by NXDLabs** · Core 0.1.0

SchemaFlow es un estudio de diseño relacional para PostgreSQL. Permite modelar un esquema en un lienzo ER, revisar la estructura y descargar el DDL. Los proyectos, las relaciones y sus posiciones se guardan en IndexedDB en el navegador.

[Demo de GitHub Pages](https://thepowerty.github.io/schemaflow/)

![Editor de SchemaFlow con el modelo E-commerce, explorador, propiedades y SQL generado](docs/screenshots/studio.png)

## Funcionalidades

- Proyectos independientes con búsqueda, etiquetas, duplicación, archivo, plantilla E-commerce y respaldo JSON.
- Editor ER con arrastre, desplazamiento, cuadrícula, minimapa, selección múltiple, atajos y deshacer/rehacer.
- Tablas y columnas con claves primarias, claves foráneas, restricciones CHECK y UNIQUE compuestas, valores predeterminados e identidad.
- Relaciones 1:1, 1:N y autorreferenciales. Las relaciones N:M generan una tabla intermedia con claves foráneas y clave primaria compuesta.
- Vista SQL con resaltado, edición bajo demanda con Monaco, copia y descarga. Exportación visual SVG.
- Interfaz en castellano e inglés y temas claro y oscuro.

## Inicio local

Se recomienda Node 24.15.0, indicado en `.nvmrc`.

```sh
npm ci
npm start
```

Abre `http://localhost:4200/`. El primer arranque crea un proyecto de ejemplo. El enlace **Proyectos** abre el gestor de proyectos.

```sh
npm test
npm run build -- --base-href /schemaflow/
npx playwright install chromium
npm run test:e2e
```

La última orden sirve el build de producción bajo `/schemaflow/` y verifica sus rutas hash, activos locales e IndexedDB. La [medición de rendimiento](docs/PERFORMANCE.md) describe la apertura de modelos de 100 y 500 tablas.

## GitHub Pages

El workflow [SchemaFlow](.github/workflows/pages.yml) ejecuta pruebas de dominio, aplica el SQL de ejemplo en PostgreSQL 17 y comprueba el build con Playwright. Publica desde `main` usando GitHub Actions como fuente de Pages. El nombre del repositorio determina la ruta base. Define la variable de repositorio `SCHEMAFLOW_BASE_HREF` como `/` para un dominio dedicado o como la ruta del prefijo que corresponda.

## Motor y formatos

| Motor | Versiones de destino | Diagramas | Generar DDL | Importar DDL |
| --- | --- | --- | --- | --- |
| PostgreSQL | 15–18 | Sí | Sí | Fase 2 |
| MySQL, SQLite, SQL Server | Fase 2 | Planificado | Planificado | Planificado |
| MariaDB, Oracle Database | Futuro | Planificado | Planificado | Planificado |

| Formato | Importación | Exportación |
| --- | --- | --- |
| JSON SchemaFlow v1 | Proyecto o respaldo | Proyecto o respaldo |
| PostgreSQL SQL | Fase 2 | DDL y edición local |
| SVG | — | Diagrama |
| DBML | Fase 2 | Fase 2 |

## Privacidad y límites

La aplicación no requiere cuenta, conexión a motores externos ni backend. El código, las fuentes, Monaco y los iconos se sirven con la aplicación. Exporta respaldos antes de limpiar los datos del navegador. La navegación privada puede eliminar los proyectos al cerrar la sesión.

Core genera DDL para instalaciones nuevas. La validación es estructural. Las expresiones SQL predeterminadas y CHECK se conservan como texto y requieren revisión antes de ejecutar el script. Las herramientas de normalización, comparación y laboratorio SQL se describen en el roadmap.

## Tecnología y contribuciones

Angular 22.3, TypeScript estricto, Signals, Router, formularios reactivos, CDK, Tailwind CSS, Lucide Static, Dexie, Zod, Monaco y Playwright. La arquitectura separa el modelo canónico de Angular, IndexedDB y la geometría del lienzo.

- [Arquitectura y modelo canónico](ARCHITECTURE.md)
- [Dialectos](DATABASE_DIALECTS.md) · [Generación SQL](SQL_GENERATOR.md) · [Importación](IMPORT_FORMATS.md)
- [Roadmap](ROADMAP.md) · [Cambios](CHANGELOG.md) · [Contribuciones](CONTRIBUTING.md) · [Seguridad](SECURITY.md)

Código de SchemaFlow bajo [MIT](LICENSE). [Licencias de los recursos de terceros](public/licenses/).

Desarrollado por **NXDLabs**.
