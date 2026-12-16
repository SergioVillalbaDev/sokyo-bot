# Agente de intuición (6 de 8) — versiones 2.7.0 a 2.7.2

## Qué se ha cambiado, por función
- **Todos los comandos citados** (bot): cualquier «/menu», «`/jugar cofre abrir`», «/clan salir»… que mande el bot por una
  interacción se cambia solo por una mención `</comando sub:id>` (azul, se pulsa y sale en el idioma de cada uno).
  `utils/menciones.js` (`preparar` en `events/interactionCreate.js`; ids de `guild.commands` y de los globales, que se leen
  al arrancar). Si no hay id, el texto se queda igual. Test: `test/menciones.test.js`.
- **Errores y avisos**: «No tienes 🪙…», «No tienes permiso», «Algo ha ido mal» llevan siempre una línea 💡 con qué hacer
  (`pistas` en el mismo archivo). Los ❌ ya traían el botón «¿Cómo funciona?» (`utils/navegacion.js`).
- **Vocabulario único**:
  - Tus animales = **mascotas** (fuera «compañero/compi»; «equipada» → «la que llevas contigo»; botón «Llevar conmigo»).
    `/compi` ya no se registra suelto: es `/mascotas ver` (sigue igual por dentro, `EN_PUERTA`).
  - La del servidor = **Guardiana del servidor**, `/comunidad guardiana` (`RENOMBRE.pet` en `utils/puertas.js`; el
    comando interno sigue siendo `pet` y la BD no cambia).
  - «Tickets gratis» del pase = **regalos** (cofres y sobres sin abrir; «Abrir regalos»). «Ticket» solo para soporte
    («Pedir ayuda con esto» en el clic derecho). Claves de BD (`tickets.*`, `pse:*`) sin tocar.
  - «Afinidad» → **cariño** (solo en español). «ELO» → «puntos de rango» en la guía de combates.
- **Inicio**: `/menu` es la casa. Quien no tiene mascotas ve arriba «👋 ¿Primera vez?» + botón verde «Empieza aquí»
  (abre la guía de `/empezar`). «Mapa» → «Todo lo que hay». `/ayuda` ya no habla del prefijo «!».
- **Muros de texto**: `utils/guiasPorPasos.js` parte una guía en pasos de ~500 letras con «◀ Anterior / Siguiente ▶» en el
  mismo mensaje (botón `guia:<clave>:<paso>`). Aplicado a la guía de combates. Probabilidades de cofres empiezan con 3 frases.
- **Liga**: campo «❓ Cómo gana puntos vuestro servidor» (votos, impulsos, combates de la guardiana).
- **Guardería**: si aún no se puede usar, lo primero es «🔒 Necesitas 2 mascotas de nivel 10 (tienes N; la más alta va por…)».
- **Referidos (panel)**: tarjeta «Invita y gana 7 días de Pro» en Plan con el código para copiar y 3 pasos
  (`InvitaYGana.jsx`, `GET /api/referidos/mio`).
- **Panel**: lo elegido se ve (clases `sk-chip-activo` y `sk-pestana-activa` en `dashboard.css`, 30 componentes; y
  `[role=tab][aria-selected=true]` subrayado). Aviso de pagos sin «Stripe/.env».

## Pendiente
- Pasar `guiasPorPasos` a más guías largas (cartas lleva imagen; casino y cofres están bien de tamaño).
- «Staff» sale ~140 veces; para miembros sería mejor «equipo del servidor» (solo se cambió en abrir ticket).
- Menciones clicables solo en respuestas a interacciones (no en mensajes que el bot manda solo a canales, ni en pies de
  embed: Discord no las pinta ahí).
- Panel general (69 secciones): sigue haciendo falta un recorrido «¿qué quieres hacer?» por objetivo.
- Actividad congelada (sin cambios); bromas ya explican escudo y salir — sin cambios.
