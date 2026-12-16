# Informe del probador (3 de 8) — versión 2.6.8

Rama `claude/blissful-gauss-clbpwf` (+ `feature/frontend-redesign`, ya al día). No se ha tocado el bot.

## Resultados generales
- `npm test`: **1275 ok, 0 fallos, 24 omitidos** (1299). Lint del panel: limpio. Build del panel: ok.
- Simulador (`node scripts/simulador/simular.js`): **1349 interacciones, 62 comandos, 15 «fallos» = 2 tipos** (ver ⚠️ abajo). El
  recorrido clásico (comandos + botones/menús/ventanas en cadena como usuario nuevo y con oro) da **0 fallos**.
- Ampliado en esta pasada (`scripts/simulador/eventos.js`, lo lanza `simular.js`; `SIM_EVENTOS=0` lo salta; resultado por prueba
  en `scripts/simulador/cobertura.txt`): 177 pruebas nuevas — 172 ✅, 2 ❌ (ambas ⚠️ de abajo), 1 ⚠️, 2 informativas.
- Panel (`scripts/simulador/panel.js`, usa `scripts/demo-panel/demo.js`): 69 secciones × (móvil 390 + escritorio 1440) + páginas
  públicas. Sin desbordes horizontales, sin textos cortados, sin pantallas vacías. Capturas: ninguna (no hubo fallos de aspecto).

## ❌ Fallos graves
1. **Panel · Bromas de oro se rompe al abrirla** (`com-bromas`, móvil y escritorio): sale «No se ha podido cargar esta parte».
   Consola: `TypeError: Cannot read properties of null (reading 'duracionMin')`. Causa: `form` es `null` mientras carga y la línea 27 lee
   `form.duracionMin` antes del `if (!datos)`. Reproducir: `#dashboard/com-bromas` en un servidor con la configuración recién cargada.
   Archivo: `sokyo-panelFRONTEND/src/components/dashboard/views/BromasView.jsx:27` (usar `form?.duracionMin`). El mismo error
   aparece al pasar por Economía e Invitaciones porque la vista de Bromas se precarga.
   **Nota:** ninguno de los otros fallos del bot, el simulador y los tests lo detectan; solo el navegador.

(No he encontrado más fallos graves: todos los comandos, botones, eventos y caminos tontos responden sin excepciones.)

## ⚠️ Raros / mejorables
1. **Botón o menú antiguo/desconocido no contesta nada** (Discord enseña «La aplicación no ha respondido»): `events/interactionCreate.js`
   no tiene respuesta final para un `custom_id` que nadie reconoce (p. ej. un botón de un mensaje de una versión anterior).
   Reproducir: pulsar un botón con id inventado (`x`, `tk:cerrar:123`, `shop:buy:zzz`). Propuesta: al final del manejador,
   `interaction.reply({ content: 'Este botón ya no vale, ábrelo de nuevo con /menu', flags: 64 })`.
2. **Panel · «Colores»**: pulsar el botón de añadir color y salir sin escribir nombre manda `PUT /api/config/…/modulos/colores` con 400
   («Cada color necesita un nombre.»). Prueba: `roles-paneles` (clic en sus primeros botones). Probablemente el autoguardado
   no debería enviar filas vacías (`ColoresView` / `useAutoguardado`).
3. **Panel · pantallas de Propietario por URL** (`#dashboard/owner-soporte`, `owner-subs`, `owner-entrada`, `config-perfil-bot`) abiertas
   por alguien que no es propietario: la pantalla se pinta entera y la API contesta 403 en cada petición. No se ven en el menú, pero
   por enlace se llega. Mejor: mostrar «solo para el propietario del bot».
4. **Reacción a un mensaje que ya no existe**: `messageReactionAdd` deja `console.error: Error en reacción (añadir rol): Unknown Message`
   (solo ruido en el log; no rompe nada). `events/messageReactionAdd.js`.
5. **Panel · botones sin efecto visible** (pulsados y no cambian nada ni piden nada): `Sancionar`/`Reportar mensaje` (chips de «cómo
   se ve» en Miembros y Reportes), `Todas` (Registro), `Todos` (Acceso), `Bienvenida`, `Mensual` (Plan), `Twitch` (Directos),
   `Subir`/`Subir archivo` (Canales, Copia), `⏱️ Duración` (Sorteos). Casi seguro son pestañas ya activas o selectores sin hueco; revisar
   que se note el estado.
6. **Panel · botones tapados**: en `roles-gestion` (filas «Admin/Staff/VIP … miembro(s)») y `mod-centro` («Crea tu primer tipo de
   sanción») no se pueden pulsar tal como se ven en la demo (los tapa otro elemento o están fuera de pantalla). Revisar en un móvil real.
7. **Lentas** (8–15 s en la demo, con ~37 miembros): `roles-gestion` 14 s, `com-dinamicas` 9 s, `tickets-config` 9 s, `datos-analitica` 9 s.
8. **Automod con los valores del setup rápido**: borra enlaces de invitación y `@everyone`, pero deja pasar mayúsculas gritadas,
   enlaces cualquiera y 80 palabras de relleno. Puede ser intencional (Free/valores suaves); solo se anota.
9. **Auto-respuestas**: el setup rápido no deja ninguna, así que no se ha probado una real por mensaje.
10. Demo sin Discord: `/panel` sin sesión → 500 «El login con Discord no está configurado» (esperado en la demo, no en la Pi).

## Por función (nombres de `decisiones.md`)
Leyenda: ✅ funciona · ❌ falla · ⚠️ raro (número = punto de arriba). «sim» = simulador (comandos + botones en cadena), «ev» = eventos y
caminos tontos, «web» = Playwright (secciones del panel).

- ✅ **Tickets** (+ IA, por privado, ayuda previa): sim, mensaje en canal `ticket-…`, mensaje por privado, web (3 secciones).
- ✅ **Moderación y sanciones, registro**: sim (`/ban /kick /timeout /warn /sanction /history`), `!ban`…, sin permisos (16 comandos de
  admin como miembro normal: todos rechazados), web. ⚠️ 5, 6.
- ✅ **Automod + anti-raid + IA**: mensajes con enlace/@everyone/spam, 15 entradas de cuentas nuevas a la vez, web. ⚠️ 8.
- ✅ **Verificación y entrada**: `guildMemberAdd` (normal, cuenta nueva, bot, oleada), web.
- ✅ **Bienvenidas, autorol, paneles de roles, colores**: `guildMemberAdd`, `guildMemberUpdate`, reacciones, web. ⚠️ 2.
- ✅ **Reportes, solicitudes, sugerencias, encuestas**: sim, canal de sugerencias (texto y vacío), web.
- ✅ **Anuncios, embeds, mensajes fijos, auto-respuestas**: sim, web, mensaje fijo al escribir. ⚠️ 9.
- ✅ **Registros, analítica, parte diario, uso de funciones**: web (4 secciones). ⚠️ 7.
- ✅ **Copia de seguridad**: web (`seg-backup`). Restaurar/borrar no se pulsaron (peligroso).
- ✅ **Panel web + Acceso por roles + app Android (página de descarga)**: 69 secciones en móvil y escritorio. ⚠️ 3, 5, 6.
- ✅ **Mi cuenta** (`/cuenta`, `/account`, `/account-panel`): sim y página `/cuenta` (HTTP 200, sin desbordes).
- ✅ **Actividad de Discord** (`/activity`, `!activity`): sim y `!`.
- ✅ **Invitaciones, bump, página pública, directorio, Red**: sim, `inviteCreate/Delete`, mensaje de DISBOARD, `/`, `/servidores`,
  `/s/<slug>` (404 correcto si no existe), `/estado`, `/novedades`.
- ✅ **Directos, contadores, sorteos, votos**: sim y web (`crec-directos`, `crec-contadores`, `com-sorteos`, `crec-votos`).
- ✅ **Liga Sokyo · Referidos** (`/referrals`): sim y web.
- ✅ **Niveles y tarjetas** (`/level`, `/ranking`, XP al charlar): ev (3 mensajes + 12 de spam) y `!level !ranking !xp`.
- ❌ **Comunidad: Bromas de oro** — grave 1 (panel). El bot en sí (comandos/mensajes) ✅.
- ✅ **Comunidad: cumpleaños, grupos, clanes, salón de la fama, eventos, temporadas, voz temporal, presentaciones**: sim, web, reacción ⭐ (salón),
  voz (entrar/cambiar/salir, bot que se queda solo sale).
- ✅ **Confesiones**: `/confess`, escribir directo en el canal de confesiones.
- ✅ **Ausente, traducir, recordatorios**: `/afk`, mención de un ausente, `!remind`, clic derecho «Traducir» y «Reportar mensaje».
- ✅ **Música** (`/play /queue /skip /pause …`): responde sin Lavalink (sin sonido); el bot se va si se queda solo. El sonido real no se puede probar.
- ✅ **Oro, diario, tienda del servidor** (`/daily /rich /shop`): sim, usuario nuevo sin oro (1.000.000 de apuesta: rechazado), tienda.
- ✅ **Casino + cofres** (17 juegos): sim en cadena como leo (nuevo) y ana (con oro), doble pulsación a la vez, apuestas absurdas, sin oro.
- ✅ **Mascotas de los miembros, granja, expediciones, casa y guardería**: sim (`/companion /pets`), botones en cadena (hasta 6 niveles).
- ✅ **Cartas + mercado, combates, torre, jefe**: sim en cadena (álbum, ver carta, jefe, perfil).
- ✅ **Pase y perfil**, **Mascota del servidor** (`/community`): sim.
- ✅ **Planes y cobro** (`/premium`, `cuenta-plan`): sim y web. Stripe no configurado en la demo.
- ✅ **Entrada del bot a un servidor** (`guildCreate`, también repetido): crea configuración y los 7 días de Pro.
- ✅ **Mensajes**: vacío, 4000 letras, emojis/markdown/caracteres raros, mención al bot (saludo con botones), otro bot, por privado,
  editar (`messageUpdate`), borrar (`messageDelete`, también sin guardar), `typingStart`.
- ✅ **Comandos «!»** (`comandos/*.js`, 25 comandos × miembro y staff × 5 formas de uso, incluido `@everyone`, números gigantes y 1900 letras): 50/50 sin errores.
- ✅ **Caminos tontos**: datos absurdos en todas las opciones de texto y número de los 62 comandos (70 pruebas), pulsar dos veces
  a la vez (comandos y botones de `/menu`, `/casino`, `/companion`, `/shop`, `/pets`, `/start`), ventanas enviadas vacías/enormes/con
  `@everyone`, botones inventados. ⚠️ 1.
- ⚠️ No probado a fondo: **volver atrás** más allá de lo que hace la cadena automática (los botones «Volver» se pulsan, pero no
  se comprueba que lleven al sitio anterior); **Spotify/YouTube/Twitch/Stripe/IA** (necesitan servicios de fuera).

## Cómo repetirlo
```
docker run -d --name mongo7 -p 27017:27017 mirror.gcr.io/library/mongo:7 --replSet rs0   # + rs.initiate (CLAUDE.md)
SIM_TRANSCRIPCION=1 node scripts/simulador/simular.js          # 2 min; informe.txt, cobertura.txt, transcripcion.txt
DEMO_PUERTO=3150 node scripts/demo-panel/demo.js &             # panel con Discord simulado
DEMO_PUERTO=3150 PANEL_VISTAS=movil node scripts/simulador/panel.js &      # ~7 min; en paralelo:
DEMO_PUERTO=3150 PANEL_VISTAS=escritorio node scripts/simulador/panel.js   # → panel-informe-<vista>.txt
```
Transcripción de lo que ve el usuario nuevo: `docs/agentes/transcripcion.txt` (137 pantallas, 27 KB).

## Arreglado (agente arreglador, 5 de 8 — versión 2.6.9)
- ❌1 Bromas de oro rompía el panel → `BromasView.jsx` lee `form?.duracionMin`; la sección abre bien.
- ⚠️1 Botón/menú desconocido sin respuesta → `events/interactionCreate.js`: si nadie contesta en ~2 s, aviso efímero «Este botón es de una versión antigua… vuelve a abrir el menú (`/menu`)». Simulador: 0 fallos (antes 14).
- ⚠️2 Colores autoguardaba filas sin nombre → `useModulo(…, { limpiar })` + `soloCompletos` en `ColoresNombreView.jsx`: solo se envían colores completos.
- ⚠️3 Secciones de propietario por URL → `Dashboard.jsx` pinta «Esta sección es solo para el propietario del bot» + «Volver al inicio» (`esSoloPropietario` en `navConfig.js`); ya no hay 403 en cadena.
- ⚠️4 `Unknown Message` en reacciones → `messageReactionAdd/Remove` ignoran 10008/10007 sin ensuciar el registro.
- ⚠️5 Botones «sin efecto» → no arreglado: son pestañas ya activas, vistas previas de Discord o «Subir archivo» (abre el selector del sistema, que Playwright no cuenta). Que el estado activo se note más es trabajo del agente de intuición.
- ⚠️6 Botones tapados (`roles-gestion`, `mod-centro`) → la causa era la ventana que abre el primer botón («Crear rol», «Acción masiva») y que no se cerraba con Escape. Nuevo `hooks/useCerrarConEscape.js` en las 7 ventanas de Roles, Centro de mando, Canales, Paneles y Tipos de sanción. Repetido con `panel.js`: 0 tapados.
- ⚠️7 Secciones lentas → no lo eran: `panel.js` contaba como «carga» también los clics de los botones (cada botón tapado sumaba 2 s). Ahora mide hasta que la sección deja de decir «Cargando»: todas < 1 s en la demo. La precarga de vistas ya es de una en una y en ratos libres.
- ⚠️8–10 (automod suave, auto-respuestas, login en la demo) → informativos, sin cambio.
- Novato · comandos sugeridos (/clan salir, /cumple guardar, /votar, /casino diaria, /referidos canjear, /comunidad mascota tienda) → todos EXISTEN con ese nombre en Discord en español (es-ES y es-419); el novato los vio en inglés porque su Discord estaba en inglés. Nuevo test en `test/referenciasComandos.test.js` que comprueba cada subcomando nombrado en los textos de TODOS los comandos (no solo las puertas): 0 incorrectos. Pendiente (intuición): usar menciones clicables `</comando:id>`, que Discord traduce al idioma de cada uno.
- Novato · cofre «gratis» que pedía 🪙 500 → `utils/cofres.js#abrir` usa primero un cofre gratis del mismo tipo (bienvenida, voto, pase) antes de cobrar; el mensaje dice «Era un cofre gratis: no te ha costado oro».
- Novato · «Lo básico: Lo básico» en /ayuda → si la zona tiene una sola función con su mismo nombre, sale su frase. `{🔥: 🔥 Serie…}` en la guía de cartas → campo «📅 Esta semana». /cuenta dice a dónde entras («tu cuenta de la web de Sokyo»).
- Novato · `<t:…:R>`, «VENTANA Buscar grupo», `/level` solo con botones, «…»/«---» → no son fallos: en Discord salen como fecha relativa, ventana emergente e imagen; la transcripción no los pinta.
- Tests: `test/arreglos269.test.js` (7 pruebas) + el de comandos. `npm test` 1307 ok · lint y build ok · simulador 1347 interacciones, 0 fallos.
