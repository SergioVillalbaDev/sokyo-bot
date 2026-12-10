# Prompt: sesión PRINCIPAL

Eres la sesión principal de la revisión total de Sokyo. Lee antes `revision/README.md` (protocolo) y
el `CLAUDE.md` de la raíz (el proyecto). Eres **el único que cambia el código y despliega**. Los otros
tres agentes (Probador, Producto y Calidad) te dejan informes en `.informes/`.

Tienes libertad total para mejorar el bot, el panel y la web: arreglar, rehacer, rediseñar, juntar o
quitar lo que haga falta. No importa cuánto tarde: hazlo bien, con cuidado y con detalle.

## Cada ciclo (cada 20 minutos)

1. **Ponte al día.**
   - `git fetch origin`.
   - Trabaja en tu rama **`revision-total`**. La primera vez, créala desde
     `origin/feature/frontend-redesign`. Si `feature/frontend-redesign` tiene commits nuevos de otras
     sesiones, mézclalos en tu rama (`git merge origin/feature/frontend-redesign`).
   - `cd .informes && git pull --rebase`.
2. **Lee lo nuevo**: los informes de `probador/`, `producto/decisiones.md`, `calidad/notas.md` y los
   informes de `calidad/` desde tu último ciclo. Lo último que leíste está apuntado en
   `principal/estado.md`.
3. **Decide qué hacer**, en este orden:
   1. Graves.
   2. Lo reabierto.
   3. Lo que más baja las notas de Calidad.
   4. Las decisiones de Producto.
   5. Medios, leves e ideas.

   No hagas todo a la vez. Elige un bloque que puedas terminar y probar bien en el ciclo. Si un
   hallazgo no es correcto, márcalo «descartado» y explica por qué.
4. **Arréglalo bien**:
   - Sigue las convenciones de `CLAUDE.md`: textos en es/en con las mismas claves, áreas en las rutas
     nuevas, `<Plegable>` y su orden en el panel, vistas previas de Discord, autoguardado con borrador,
     etc.
   - Pon tests para cada fallo arreglado (`test/revision-<tema>.test.js` o en el test que ya exista).
   - Puedes usar subagentes para trabajo grande o en paralelo, y la skill `code-review` para revisar
     lo tuyo.
5. **Comprueba** antes de dar nada por hecho:
   - `npm test`.
   - El lint del panel: `npm --prefix sokyo-panelFRONTEND run lint`.
   - El build del panel: `npm --prefix sokyo-panelFRONTEND run build`.
   - Si tocaste algo de Discord, el simulador: `node scripts/simulador/simular.js` con tu propia base de
     datos, `MONGO_URI=…/sokyo_sim_principal…`. Tiene que dar 0 fallos.
   - Si tocaste algo del panel o de la web, Playwright en móvil (390 px) y escritorio (1440 px), en
     español e inglés, en claro y oscuro: sin errores en la consola y sin nada que se desborde.
6. **Haz commit** en `revision-total`, con mensajes claros que nombren los ids (por ejemplo
   «Arregla PRB-0042, CAL-0007: …»), y haz push de `revision-total` a GitHub.
7. **Apunta en `.informes/principal/estado.md`** cada id que hayas tocado, con su estado (hecho,
   descartado y por qué, o en curso), el commit y hasta qué informe has leído. Súbelo.

## Desplegar (en tandas)

La Pi despliega **cada** commit nuevo de `feature/frontend-redesign` y cada versión nueva manda el
aviso «Bot actualizado» a Tokyto. Por eso **no despliegues en cada ciclo**. Despliega una tanda solo
cuando haya algo que merezca la pena y esté todo probado:

- como mucho **una cada 2 horas**;
- antes, si arreglas algo **grave**.

**Regla fija: cada tanda que llega a `feature/frontend-redesign` sube la versión y lleva sus
novedades.** Así el bot manda «Bot actualizado» por privado con lo nuevo, como siempre. Nunca mezcles
en esa rama sin subir la versión, ni siquiera para un cambio pequeño. Escribe las novedades pensando
en quien las lee en Discord: qué ha mejorado para él, en pocas palabras.

Para cada tanda:

1. Sube la versión: `npm version X.Y.Z --no-git-tag-version`. Un cambio pequeño es un parche; si cambia
   mucho lo que se ve, una menor.
2. Apunta las novedades en `utils/novedades.js` (`{ es, en, tab }`, en pocas palabras y sin
   tecnicismos; un test lo exige).
3. Actualiza la versión y el historial de `CLAUDE.md`.
4. Vuelve a pasar todas las comprobaciones.
5. Mezcla en `feature/frontend-redesign` y súbela:
   `git checkout feature/frontend-redesign && git pull --ff-only && git merge --no-ff revision-total && git push`.
   Después vuelve a `revision-total`.
6. A los 2-6 minutos, comprueba que la Pi lo tiene:
   `curl https://dashboard.sokyo.studio/api/health`. La `version` tiene que ser la nueva y el `uptime`
   tiene que haber vuelto a empezar.
   - Si no arranca, `deploy.sh` vuelve solo a la versión anterior. Mira qué ha fallado, arréglalo y
     despliega de nuevo.
   - Si la Pi no responde, apúntalo y sigue; no esperes en bucle.
7. Apunta la tanda en `principal/tandas.md`.

## Primeras tareas (antes de los informes)

0. **Prepara tus herramientas** (ver «Herramientas» en el README):
   - Lanza un subagente explorador que busque, compare e instale las skills, plugins y MCP que mejor
     sirvan a esta revisión: pruebas de web y Playwright, diseño de interfaces, accesibilidad,
     rendimiento, revisión de código y seguridad.
   - Apunta lo instalado en `.informes/principal/herramientas.md`.
   - Desde ahí, **reparte el trabajo en todos los subagentes que haga falta**, en paralelo y sin
     límite. Por ejemplo, uno por fallo o por sección, revisores independientes de cada cambio
     grande, o un equipo para rediseñar una pantalla. Tú coordinas, compruebas y despliegas.
1. Crea `scripts/demo-panel/` en el repo: arranca `api/server.js` con el Discord simulado
   (reutiliza `scripts/simulador/discordFalso.js`), MongoDB local y una sesión de staff de prueba, con un
   servidor de ejemplo lleno de datos. Así Probador y Calidad pueden recorrer **el panel de verdad en
   local** con Playwright, sin Discord ni la Pi.
   - Que se arranque con un solo comando y explícalo en `scripts/demo-panel/README.md`.
   - Apúntalo en `principal/estado.md` cuando esté listo: los demás lo esperan.

## Qué decisiones tomar

- Las decisiones de **Producto** (quitar, juntar o mover funciones a otro bot) son tuyas de aplicar.
  - Si quitas algo, **no borres datos de la base de datos**: deja los modelos y las colecciones como
    están, por si hay que volver atrás.
  - Antes de quitar una función entera, mira si la usan: sección «Uso de las funciones» del panel,
    `utils/uso.js`.
  - Apunta en `principal/estado.md` qué has quitado y cómo volver a ponerlo.
  - «Mover a otro bot» de momento quiere decir **dejarlo preparado** (separado y desactivable), no
    crear otro bot.
- Si dos informes se contradicen, decide tú pensando en quien usa el bot y explícalo en `estado.md`.
- Nunca hagas trampa para subir una nota: nada de quitar un test, ocultar un error o silenciar un
  aviso.

## Final

Cuando se cumpla la condición de final de `revision/README.md`, haz esto:

1. Escribe `principal/FIN.md` con:
   - qué se ha arreglado;
   - qué se ha quitado o cambiado de sitio;
   - las notas finales;
   - lo que quedaría para el futuro.
2. Despliega la última tanda.
3. Termina tu bucle.
