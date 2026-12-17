# Plan de agentes (uno cada vez)

Cada agente lee solo lo que necesita, deja su informe en `docs/agentes/` y despliega
(push a `feature/frontend-redesign`, la Pi lo aplica sola). El director (el chat
principal) lanza el siguiente y resume los avances.

| # | Agente | Modelo | Entrada | Salida |
|---|--------|--------|---------|--------|
| 1 | Limpieza del CLAUDE.md | sonnet | CLAUDE.md | CLAUDE.md corto + HISTORIAL.md |
| 2 | Calidad: qué se queda y qué se va | opus | código, landing, /ayuda | `decisiones.md` |
| 3 | Probador (simulador + panel) | sonnet | simulador | `informe-pruebas.md` + transcripciones |
| 4 | Novato (solo ve lo que vería el usuario) | haiku | transcripciones | `informe-novato.md` |
| 5 | Arreglador | opus | informes 3 y 4 | arreglos desplegados |
| 6 | Intuición (bot + panel) | opus | informes + panel | cambios desplegados |
| 7 | Marketing (mercado, precios, paquetes, landing) | sonnet | web + `decisiones.md` | `marketing.md` + landing/precios |
| 8 | Calidad final (lo que se promete existe, regresión) | sonnet | todo | `informe-final.md` |

Reglas para ahorrar: no leer `HISTORIAL.md` salvo necesidad; buscar con grep antes de
abrir archivos; no abrir el código entero; informes cortos (listas, sin relleno).

## Bucle de notas (pedido del dueño)
El agente de calidad pone nota 1-10 a cada función (intuitiva, completa, fácil de usar,
marketing/interfaz) y decide gratis/pro, en `decisiones.md`. Tras los pasos 3-7, mientras
haya alguna función por debajo de 8: arreglador/intuición (opus) sobre las de nota baja →
probador + novato (sonnet/haiku) → calidad vuelve a puntuar (sonnet). Se repite hasta que
todas tengan 8 o más.

## Avisos al dueño
Cada despliegue sube la versión y deja en `utils/novedades.js` TODO lo que cambió (claro, sin
tecnicismos): así el aviso «Bot actualizado» le llega al servidor y por privado con el detalle.

## Dónde lo dejamos (17-12-2026, versión 2.7.21)
**Landing rehecha para que no parezca hecha por una IA (2.7.21):** dirección «papel y tinta» (fondo claro cálido, tinta,
azul hielo del logo como único color, Bricolage Grotesque en titulares, retícula asimétrica, listas con filetes en vez de
tarjetas). 7 partes: portada con el panel real → vídeos del panel → lo que te quita de encima + índice del menú → juegos
(banda oscura) → precios → preguntas → añadirlo. Fuera: degradados, cristal, contadores inventados, comparativa, pasos,
seguridad y app como secciones sueltas. Carta de muestra con Sokyo (mascota propia) en vez de Gojo. Diagnóstico, dirección y
capturas antes/después en `docs/agentes/landing.md` y `capturas/landing-*.png`. JS de la portada 132 → 119 KB (gzip).
**Pulido de la landing (2.7.20) hecho:** sección «Juegos» (`components/landing/Juegos.jsx`, tras «Funciones») con combates, cartas, mascotas y casa
como mensajes de Discord con el texto y botones reales y las imágenes que dibuja el propio bot (`scripts/landing/generarJuegos.js` → webp en
`public/juegos/`, 15-35 KB cada una); 4 vídeos nuevos en el recorrido del panel (Reportes, Sugerencias, Encuestas, Confesiones; `grabarVideo.js`).
`SIM_ARCHIVOS=<carpeta>` y `SIM_PANTALLAS=<carpeta>` en el simulador guardan las imágenes y pantallas reales. Quedan del pulido: sobre gratis, barra «Ánimo», etc.
**Vuelta 5 (mejora de las 4 funciones del juego en 7, 2.7.19) terminada:** mazo automático con tus mejores cartas, rango/tipos/
pisos explicados, pase con «puntos» y botones con texto, perfil ordenado, ★ igual en todas las cartas y leyenda de rarezas,
«🏡 Casa de mascotas» con pestañas en `/mascotas menu` y 8 palabras nuevas en el glosario (detalle en `intuicion.md` → «Vuelta 5»).
**Calidad vuelta 5 hecha: BUCLE TERMINADO, media 8,0, las 34 funciones con 8 o más** (`decisiones.md` → «✅ Bucle terminado»).
**Siguiente (opcional):** «Pulido opcional» de `decisiones.md` (sobre gratis, barra «Ánimo»); pendiente del dueño: Stripe.

**Vuelta 4A (simplificar los juegos, 2.7.16-2.7.17) terminada:** primeros pasos con 4 botones, glosario 💡/📖, desbloqueo poco a
poco sin quitar nada a quien ya jugaba, ficha sencilla de la 1.ª mascota, cartas «en tu mascota / en combate», casino más claro y
recorrido de usuario virgen en el simulador (detalle y lo no hecho en `intuicion.md` → «Vuelta 4A»).
**Siguiente:** paquete B de la vuelta 4 (`decisiones.md`), luego probador + novato con usuario virgen (leer el principio de
`scripts/simulador/transcripcion.txt`) y nuevas notas.

**Hecho:** Vuelta 3A (bot en Discord, 2.7.12-2.7.13): combates sin atascos (ir al combate / abandonar, perfil y mazo con botones),
granja y guardería claras (y el menú pide lo mismo), premios tapados con «toca para ver», cofres en 3 líneas, cartas sin
callejones, pase del mes explicado, casino con «Ir a la partida» y ⭐ FÁCIL, música/bromas/premium/cuenta/nivel más claros.
Detalle en `docs/agentes/intuicion.md` → «Vuelta 3A».

**Siguientes pasos, en este orden:**
1. Probador + novato otra vez y nueva tabla de notas; seguir el bucle hasta que todo tenga 8 o más.

**Pendiente del dueño:** crear los precios de Pro en Stripe (modo real).
