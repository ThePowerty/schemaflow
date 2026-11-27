# ADR 0001 · Estudio estático y persistencia local

**Estado** Aceptado · Core 0.1.0

## Contexto

El estudio debe desplegarse en GitHub Pages y mantener los esquemas en el dispositivo. El modelo relacional debe conservar sus referencias independientemente de la representación gráfica.

## Decisión

Usar Angular con componentes standalone y rutas hash. Separar el modelo del layout y almacenar los proyectos en IndexedDB mediante Dexie. Validar el formato JSON v1 con Zod y ofrecer respaldo portable. Usar HTML y SVG para el lienzo y CDK para listas reordenables. Cargar Monaco y las rutas de forma diferida.

Lucide Static proporciona los iconos sin dependencia de Angular. Las fuentes y el editor se sirven desde el mismo origen. El contrato de dialectos aísla la generación de PostgreSQL del editor.

## Consecuencias

El despliegue solo necesita archivos estáticos. Los datos se vinculan al origen y al perfil de navegador. El guardado automático reduce pérdida accidental y el respaldo permite mover los proyectos. El control de concurrencia entre dispositivos se reserva para una posible integración futura.
