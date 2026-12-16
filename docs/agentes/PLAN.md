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

## Dónde lo dejamos (16-12-2026, versión 2.7.8)
**Hecho en la vuelta 2B (panel):** «¿Qué quieres hacer?» en Inicio con 8 objetivos y filtro del menú; grupo Participación y
«Juegos y economía»; tutorial corto (5 pasos) y arreglado que no salía; verificación con vista previa y plantillas; sorteos con
plantillas. Detalle en `docs/agentes/intuicion.md` → «Vuelta 2B».

**Pendiente de 2B:** automod (ejemplo por regla y vista previa del aviso), «Crear mensaje» único para anuncios/embeds/fijos/
auto-respuestas, analítica, copia de seguridad, reportes/solicitudes, directos, bromas (reglas visibles), Liga, referidos y la
landing («Guardiana del servidor», móvil y animaciones).

**Siguientes pasos, en este orden:**
1. Agente que **apaga la IA de momento** (decisión del dueño): quitarla de la landing, planes, panel, `/ayuda` y términos; las
   funciones siguen funcionando sin IA; el código queda apagado con un interruptor, no borrado; Pro se vende por lo demás.
2. Terminar lo pendiente de 2B (lista de arriba).
3. Probador + novato y nueva tabla de notas en `decisiones.md`.
4. Seguir el bucle hasta que todas las funciones tengan 8 o más.

**Pendiente del dueño:** crear los precios de Pro en Stripe (modo real).
