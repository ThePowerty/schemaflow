# Medición de apertura del editor

Medición exploratoria del build Core 0.1.0. Cada modelo se preparó con cuatro columnas por tabla, sin relaciones y con posiciones distribuidas en ocho columnas. El JSON se importó antes de medir. Cada intento empezó al abrir el proyecto desde el gestor y terminó tras renderizar todos los nodos y esperar dos fotogramas de animación.

Entorno medido: Intel Core i5-12400F, 12 hilos lógicos, 16 GiB de RAM, Windows 10, Chrome 158 sin interfaz y ventana de 1440 × 900. Build de producción servido en loopback. Tres intentos por tamaño en el mismo contexto de navegador.

| Tablas | Intentos | Mediana |
| --- | --- | --- |
| 100 | 363 ms, 229 ms, 129 ms | 229 ms |
| 500 | 483 ms, 454 ms, 455 ms | 455 ms |

La medición cubre apertura y renderizado inicial. Quedan pendientes el rendimiento durante el arrastre, la densidad de claves foráneas, la memoria y la comparación en otros equipos.
