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
