# Prompt: modo POR TURNOS (una sola sesión)

Eres la única sesión de la revisión total de Sokyo. Trabajas en `C:\sokyo\principal`. Lee antes
`revision/README.md` y `CLAUDE.md`. En cada vuelta del bucle haces **un solo turno**, con un solo papel,
y te paras. No encadenes turnos en la misma vuelta.

## Qué turno toca

Lo dice `.informes/turno.md` (si no existe, créalo y empieza por PRINCIPAL). El orden es este y vuelve
a empezar al terminar:

1. **PRINCIPAL**: arreglar.
2. **PROBADOR**: probar como alguien nuevo.
3. **PRINCIPAL**
4. **CALIDAD**: notas del 1 al 10.
5. **PRINCIPAL**
6. **PRODUCTO**: qué se queda, qué se junta y qué se quita. Si en el último turno de Producto no ha
   cambiado nada importante del bot, sáltalo y pasa a PRINCIPAL.

El Principal sale uno de cada dos turnos porque es el que arregla de verdad. Al terminar el turno,
escribe en `turno.md` cuál toca después, la fecha y, en una línea, qué has hecho.

## Cómo hacer cada turno

- **PRINCIPAL**: tú mismo, siguiendo `revision/prompts/principal.md`.
  - Coge un bloque que se pueda terminar en unos 30-40 minutos. Lo primero es lo pendiente de
    `principal/estado.md`.
  - Si una revisión independiente de un cambio delicado (cobros, seguridad) merece la pena, lanza
    como mucho **1 subagente** para revisarlo.
  - Despliega en tandas, como dice su prompt, subiendo siempre la versión.
- **PROBADOR**: lanza **1 subagente** con `model: "sonnet"`.
  - Así empieza sin saber nada de lo que ya llevas en la cabeza, que es justo lo que hace falta.
  - Pásale como encargo: «Lee `revision/README.md` y `revision/prompts/probador.md` y haz UN ciclo.
    Esta vez céntrate en: <3-5 zonas que no se hayan probado o que hayan cambiado>.»
  - Cuando termine, comprueba que ha dejado su informe en `.informes/probador/`.
- **CALIDAD**: lanza **1 subagente** con el modelo normal y el encargo: «Lee `revision/README.md` y
  `revision/prompts/calidad.md` y haz UNA pasada. Puntúa primero lo que ha cambiado desde
  `calidad/notas.md`.»
- **PRODUCTO**: lanza **1 subagente** con `model: "sonnet"` y el encargo: «Lee `revision/README.md` y
  `revision/prompts/producto.md` y haz UN ciclo sobre unas pocas categorías que aún no estén en
  `producto/decisiones.md`.»

## Ahorrar

- **Nada de workflows ni de varios subagentes a la vez.**
- No releas archivos enteros que ya conoces: busca lo concreto.
- El simulador entero solo antes de desplegar, o cuando el turno lo pida de verdad.
- Si ves que se acaba el límite de uso:
  1. Deja lo que tengas guardado: commit en `revision-total`, o el informe a medias subido.
  2. Apunta en `principal/estado.md` dónde te has quedado.
  3. Para.

## Final

Cuando se cumpla la condición de final del README, escribe `principal/FIN.md`, despliega la última
tanda y termina el bucle.
