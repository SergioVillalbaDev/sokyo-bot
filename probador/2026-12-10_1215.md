# Probador · ciclo 1 · 2026-12-10 12:15

## Resumen
- Simulador de Discord: **632 interacciones, 62 comandos, 0 fallos**. No se rompe nada, pero un usuario nuevo
  sin oro recibe varias veces «consigue X con `/jugar cofre abrir`» cuando eso cuesta 🪙 500 que no tiene.
- Los números salen en formato inglés en muchos sitios de Discord en español (`200,000`, `6.5 %`, `×3.13`).
- `/menu` sigue ofreciendo el casino a quien acaba de pedir una pausa con `/casino pausa` (juego responsable).
- Panel: es/en tienen las mismas claves (0 faltan), pero hay textos escritos a mano que no se traducen
  (aviso de error de conexión y confirmaciones de tickets siempre en inglés, fechas siempre en español…).
- **Grave:** Pro se vende con «🎨 el bot con tu marca» (web, `/premium` y novedad 2.4.0), pero desde la 2.5.3 esa
  sección es solo de los propietarios del bot: un cliente que paga no puede usarla (PRB-0027).
- Web: claves sin traducir en el mapa de la landing, `**` y comillas invertidas sin convertir en /novedades, /ayuda sin
  enlace desde la landing, directorio /servidores vacío pero anunciado, botones de precios que solo invitan al bot.

## Hallazgos nuevos

### PRB-0001 · medio · Discord: mascotas/combate · Te mandan a comprar un cofre que no puedes pagar
- **Qué pasa:** usuario nuevo con 🪙 0 (antes de `/diario`). `/compi`, `/mascotas ver`, `/mascotas granja`,
  `/mascotas guarderia`, `/mascotas expedicion`, `/jugar combate retar|torre|practicar` dicen «Consigue el primero
  con `/jugar cofre abrir`». Al hacerlo: «❌ No tienes 🪙 500 para el cofre básico». Da vueltas sin salida.
- **Qué se esperaba:** que diga cómo conseguir el primero GRATIS: «Usa `/diario`: el primero trae un cofre gratis»
  (es lo que de verdad pasa) o un botón «Conseguir mi primera mascota» que lleve a `/empezar`.
- **Dónde:** textos en `utils/compis.js`, `utils/granja.js`, `utils/guarderia.js`, `utils/combate.js`, `utils/casa.js`
  (buscar «jugar cofre»). Transcripción del simulador: `/companion`, `/pets *`, `/games fight *`.
- **Propuesta:** un único texto común «Aún no tienes mascota → `/diario` te regala un cofre (o tu ticket de cofre)»,
  usando `empezar.siguientePaso` para decir lo que de verdad le toca.

### PRB-0002 · medio · Discord: casino / menú · `/menu` anima a jugar al casino a quien se ha puesto una pausa
- **Qué pasa:** `/casino pausa` → «No podrás jugar hasta …». Después `/menu` sigue enseñando «🔓 Nuevo para ti: 🎰 El
  casino y los cofres…», la línea «🎰 Tirada gratis del casino» en «Hoy» y, cuando toca, el botón «Tirada gratis».
- **Qué se esperaba:** con la pausa activa, el menú no debería invitar al casino (y la tirada no debería contar en «Hoy»).
- **Dónde:** `utils/menu.js:84-99` (estado `casino`) y `:154`, `:179`: no miran la pausa de `PerfilCasino`.
- **Propuesta:** si está en pausa, quitar la línea y el botón, o poner «🧘 Casino en pausa hasta <fecha>».

### PRB-0003 · leve · Discord: varios · Números con formato inglés en los mensajes en español
- **Qué pasa:** `/ricos` → «🪙 200,000» y «🪙 197,094»; `/jugar cofre probabilidades` → «Épica 6.5 %», «Mítica 0.19 %»;
  `/jugar carta probabilidades` → «Legendaria 0.9 %»; botones de la carrera «×3.13», «×3.76»; crash «×1.84».
- **Qué se esperaba:** en español «200.000», «6,5 %», «×3,13».
- **Dónde:** `slash/ricos.js:23` (`toLocaleString('en-US')` fijo), `utils/cofres.js:296`, `utils/cartas.js:407`
  (`${p} %`), `utils/casino.js:500-501` (`toFixed(2)`) y las cuotas de la carrera.
- **Propuesta:** usar el `fmt(n, idioma)` que ya existe (o uno para decimales) en todos.

### PRB-0004 · leve · Discord: varios · Plurales mal: «1 jugadas», «1 cartas»
- **Qué pasa:** `/casino bote` → «📊 Tú: 1 jugadas · apostado…»; `/empezar` → «0 mascotas · 1 cartas».
- **Dónde:** `utils/casino.js:1017`, `utils/casinoLobby.js:288`, `utils/empezar.js:280`.
- **Propuesta:** singular/plural según el número.

### PRB-0005 · leve · Discord: diario · «Ábrelo … o en `/jugar pase`» no se entiende
- **Qué pasa:** primer `/diario`: «🎁 ¡Bienvenido! Te regalo un cofre… Ábrelo con el botón de abajo o en `/jugar pase`».
  Un usuario nuevo no relaciona «pase» con abrir un cofre.
- **Propuesta:** «Ábrelo con el botón de abajo (o más tarde en `/menu` → Usar tickets)», que es lo que enseña `/menu`.

### PRB-0006 · leve · Discord: casino · Ranking con «+🪙 0» y títulos que no coinciden
- **Qué pasa:** `/casino menu` y `/casino bote` sin jugadas ganadas enseñan «🥇 @leo +🪙 0» como «Los que más ganan».
  El mismo bloque se llama «Los que más ganan» en el lobby y «Los que más han ganado» en `/casino bote`.
- **Propuesta:** no listar a quien ha ganado 0 («Aún no ha ganado nadie») y un solo título.

### PRB-0007 · leve · Discord: ayuda · `/ayuda` repite el nombre de la zona y usa ⚪ sin explicar
- **Qué pasa:** `/ayuda` tiene campos «✨ Lo básico: Lo básico», «🐾 Mis mascotas: Mis mascotas», «🎵 Música: Música».
  «⚪ Invitaciones», «⚪ Reportes» llevan un círculo blanco que no se explica (¿apagado?). Y «También funcionan con
  **!** delante, como siempre»: «como siempre» no significa nada para alguien nuevo.
- **Dónde:** `utils/catalogo.js` (zonas con un solo módulo) y el armado de `/ayuda`.
- **Propuesta:** en zonas de un solo módulo poner los comandos (o la frase del módulo); leyenda «⚪ = apagado en este
  servidor»; quitar «como siempre».

### PRB-0008 · leve · Discord: pase · Título «Pase de temporada · 2026-12» y dos botones ❔
- **Qué pasa:** `/jugar pase` → título «🎟️ Pase de temporada · 2026-12» (fecha de máquina). Tiene dos «❔» (uno en su fila
  con Logros/Granja/🔄 y otro en la fila Menú/❔).
- **Dónde:** `utils/pase.js:99`.
- **Propuesta:** «Pase de diciembre 2026» y un solo ❔.

### PRB-0009 · leve · Discord: varios · «Premium» y «Pro» para lo mismo
- **Qué pasa:** `/premium` habla de «Sokyo **Pro**» y Free/Pro; `/referidos ver` promete «7 días de **Premium**».
  Un usuario no sabe si son planes distintos.
- **Dónde:** `utils/referidos.js` (textos) y otros que digan «Premium».
- **Propuesta:** usar «Pro» en todos los textos que ve el usuario.

### PRB-0010 · leve · Discord: comunidad · Mensajes de error con estilos distintos en el mismo comando
- **Qué pasa:** en `/comunidad mascota *` sin mascota, unos dicen «❌ Todavía no hay mascota… (¿Cómo funciona?)» y
  `tienda`/`diario` dicen lo mismo sin ❌ ni botón. En `/comunidad broma`, solo `escudo` lleva «¿Cómo funciona?».
  `/clan unirme` → «Sal de él primero con /clan salir» (sin formato de comando, el resto sí).
  `/jugar combate perfil` no lleva la fila «Menú · ❔» que llevan los demás.
- **Propuesta:** mismo formato en todos (❌ + botón de ayuda; comandos entre comillas invertidas).

### PRB-0011 · leve · Discord: comunidad · `/comunidad broma payaso` se ofrece pero «no está disponible»
- **Qué pasa:** el comando ofrece «payaso»; al usarlo: «❌ Esa broma no está disponible en este servidor» (y
  `/comunidad broma precios` ni la nombra). No se dice por qué ni qué hacer.
- **Propuesta:** decir «El staff no ha elegido el rol del payaso (panel → Bromas)» o no ofrecerla en ese servidor.

### PRB-0012 · leve · Discord: cartas · Campo con el emoji repetido
- **Qué pasa:** `/jugar carta probabilidades` → campo «🔥» con valor «🔥 Serie de la semana: **Naruto**…».
- **Dónde:** `utils/cartas.js` (cerca de la línea 400).
- **Propuesta:** nombre del campo «🔥 Serie de la semana» y valor sin repetir.

### PRB-0013 · medio · Panel · El aviso «no conecta» sale siempre en inglés y con datos técnicos
- **Qué pasa:** si una carga falla, la barra roja dice «Couldn’t connect to the API at https://… — HTTP 500» también
  con el panel en español.
- **Dónde:** `sokyo-panelFRONTEND/src/hooks/useDashboard.js:207`, pintado en `Dashboard.jsx:451-454`.
- **Propuesta:** clave `dashboard.errorConexion` (es/en) con un texto normal; la dirección y el código, solo en consola.

### PRB-0014 · medio · Panel: tickets · Confirmaciones de Cerrar/Reabrir/Ocultar siempre en inglés
- **Qué pasa:** en Tickets, al pulsar Cerrar sale «Close ticket in Discord?» (también «Reopen this ticket in Discord?»
  y «Hide from the web panel?»), con el panel en español.
- **Dónde:** `src/hooks/useDashboard.js:1498, 1509, 1520`.
- **Propuesta:** pasarlas por `t()`.

### PRB-0015 · medio · Panel · Fechas siempre en formato español en 8 sitios
- **Qué pasa:** con el panel en inglés, Anuncios, Centro de mando (3), Eventos, Registro de actividad, Historial de
  sanciones y Reportes enseñan «10 dic 2026».
- **Dónde:** `views/AnunciosView.jsx:67`, `CentroMandoView.jsx:19, 20, 217`, `EventosView.jsx:90`, `LogsView.jsx:203`,
  `RegistroSancionesView.jsx:148`, `ReportesView.jsx:48` (`'es-ES'` fijo).
- **Propuesta:** `i18n.language`, como en las otras 27 llamadas.

### PRB-0016 · medio · Panel · Estado del ticket sin traducir («Abierto», «Cerrado»)
- **Dónde:** `views/InicioView.jsx:311` (`{tk.estado}`) y `Header.jsx:391` (campana).
- **Propuesta:** traducir con una clave, como en Sugerencias.

### PRB-0017 · medio · Panel: paneles de roles · Un panel nuevo empieza con el título en inglés
- **Qué pasa:** «Crear» rellena «🎭 Choose your roles» / «Click to assign or remove a role.» aunque el panel esté en
  español; si no se cambia, se publica así en Discord. El valor de fábrica del modelo es «🎭 Elige tus roles».
- **Dónde:** `views/PanelesView.jsx:120-121`.
- **Propuesta:** texto inicial según el idioma del bot, o vacío para que ponga el de fábrica.

### PRB-0018 · medio · Panel: voz temporal · Plantillas con nombres de sala en inglés
- **Qué pasa:** plantillas «📚 Estudio» / «🔒 Privada» ponen «📚 Alex studying», «🔒 Alex's room» con el panel en español.
- **Dónde:** `views/VozTemporalView.jsx:64-68`.

### PRB-0019 · leve · Panel: presentaciones · Tres opciones del desplegable solo en español
- **Qué pasa:** «🔇 Aislar (timeout 1h)», «👢 Expulsar», «🔨 Banear» no cambian en inglés (las otras dos sí).
- **Dónde:** `views/PresentacionesView.jsx:422-424`.

### PRB-0020 · leve · Panel · Errores de reserva mezclan español e inglés
- **Qué pasa:** ~70 textos fijos en `useDashboard.js`: 23 «Network error» y «The AI didn't respond» (inglés) junto a
  «No se pudo crear», «Fallo de conexión», «Selecciona un servidor» (español). También `CentroMandoView.jsx:484`,
  `MusicaView.jsx:379`, `PlanesView.jsx:100-101`, `lib/api.js:85, 90`.
- **Propuesta:** grupo `dashboard.errores.*`.

### PRB-0021 · leve · Panel · Ejemplos (placeholder) en el idioma equivocado
- **Dónde:** `TicketsAjustesView.jsx:110, 131, 140` («🎫 Support is open», «📩 Open a ticket» en español;
  «🗄️ Tickets Archivados» en inglés), `PresentacionesView.jsx:232` y `SugerenciasView.jsx:123` (siempre en inglés).

### PRB-0022 · leve · Panel · Palabras en inglés y plurales «(s)» en los textos en español
- **Qué pasa:** «Rating Medio», «Total Tickets», «Última Actividad» (`users_v`), «Cooldown (s)» (Niveles), «Presets»
  (Automod), «Autoplay al acabar la cola» (Música). Plurales «1 miembro(s) · 3 permiso(s)» (Roles),
  «rol(es)», «abierto(s)», «día(s)», «pregunta(s)», «directo(s) programado(s)»; en inglés «member(s)», «category(ies)».
- **Dónde:** `es.panel.js` (`users_v.*`, `niveles_v.cooldown`, `automod_v.presetsTitle`, `music_v.autoplayLabel`,
  `roles_v.memberCount/permCount`, `paneles_v.roleCount`, `users_v.openCount`, `ownersubs_v.expires`,
  `dinamicas_v.qotdQuestionsHint`, `crec_v.directos.scheduled`, `verif_v.lock.categories`, `mod_v.bulkCount`,
  `voztemporal_v.connected`).
- **Propuesta:** «Valoración media», «Tickets en total», «Espera (s)», «Ajustes rápidos», «Reproducción automática»;
  plurales con `_one`/`_other`.

### PRB-0023 · leve · Panel: menú · Nombres que se confunden
- **Qué pasa:** en Diversión, «Juegos y retos» y «Juegos y economía» juntos; en inglés «Reports» y «Daily report»;
  «Registro de actividad» y «Actividad del staff»; «Historial de cambios» e «Historial de sanciones»; el grupo
  «Comunidad» dentro del bloque «Tu comunidad». La descripción de Diversión no nombra mascota, casino, tienda, bromas
  ni temporadas.
- **Dónde:** `navConfig.js`, `dashboard.nav.items.*`, `nav.groups.*`, `nav.groupDesc.diversion`.
- **Propuesta:** p. ej. «Minijuegos en el chat» y «Resumen del oro»; en inglés «Daily stats DM».

### PRB-0024 · leve · Panel: menú · El nombre del menú no coincide con el título de la sección
- **Qué pasa:** «Miembros y baneos» → cabecera «Miembros»; «Mascotas de los miembros» → «…y cartas»; «Bump de
  DISBOARD» → «Recordatorio de bump».
- **Dónde:** `nav.items` frente a `meta.<tab>.title` (`mod-miembros`, `com-compis`, `crec-bump`).

### PRB-0025 · leve · Panel: Centro de funciones · Una tarjeta sin descripción y 4 secciones sin ayuda (?)
- **Qué pasa:** la tarjeta «Registro de actividad» sale sin descripción (busca `meta.logs-todos.subtitle`, el texto está
  en `meta.logs`). «Mi cuenta de los miembros», «Juegos y economía», «Uso de las funciones» y «Perfil del bot» no tienen
  botón (?) (sin `sectionHelp` ni recorrido).
- **Dónde:** `views/FuncionesView.jsx:43` (usar `metaKey(it.tab)`); faltan `dashboard.sectionHelp.{com-micuenta,
  com-economia, datos-uso, config-perfil-bot}`.

### PRB-0026 · leve · Panel · Nombres sueltos en un idioma fijo
- **Qué pasa:** saludo «Hi, servidor! 👋» en inglés mientras carga (`Header.jsx:261`); en la Instalación guiada «I'll
  speak español.» / «Hablaré en English.» (`InstalacionGuiada.jsx:293`; existe `dashboard.idiomaBot.nombres.*`);
  historial de cambios «Equipo de Sokyo» también en inglés (`api/server.js:331`). Etiquetas para lector de pantalla
  solo en español: «Cerrar», «Quitar», «Eliminar», «adjunto» (`AnaliticaView.jsx:209`, `ChatView.jsx:219, 266, 299`,
  `TicketsAjustesView.jsx:419`, `VozTemporalView.jsx:359`).

### PRB-0027 · grave · Web precios + Discord `/premium` · Pro promete «el bot con tu marca», pero solo lo pueden usar los propietarios del bot
- **Qué pasa:** la tarjeta «Sokyo Pro» de https://dashboard.sokyo.studio/#pricing (es/en), `/premium` en Discord («🎨 **El
  bot con tu marca**: su foto, banner y descripción solo en tu servidor») y /novedades 2.4.0 lo venden como ventaja de
  Pro. Pero /novedades 2.5.3 dice que la sección es solo de los propietarios de Sokyo, y es así: las rutas
  `/api/config/:g/perfil-bot` responden 403 a quien no es propietario y el ítem del menú lleva `soloOwner: true`.
- **Qué se esperaba:** que quien paga Pro pueda usar lo que se le promete, o que no se le prometa.
- **Dónde:** `sokyo-panelFRONTEND/src/i18n/locales/es.js:351` y `en.js:351`, `api/routes/perfilBot.js:12-23`,
  `components/dashboard/navConfig.js:167`, texto de `/premium` (`slash/premium.js`), `utils/novedades.js` (2.4.0).
- **Propuesta:** (a) abrir foto/banner/«Sobre mí» por servidor a los servidores Pro (el perfil GENERAL, solo
  propietarios), o (b) quitar la promesa de la web, de `/premium` y de «Mi plan».

### PRB-0028 · medio · Web landing «Así está organizado» · Claves de traducción en crudo
- **Qué pasa:** https://dashboard.sokyo.studio/#mapa (móvil y escritorio, es y en) enseña `landing.map.items.datos-uso`,
  `landing.map.items.config-perfil-bot`, `landing.map.items.roles-colores`, `landing.map.items.com-tienda` y
  `landing.map.items.com-economia`. Además «Perfil del bot» es solo de propietarios y no debería salir en público.
- **Dónde:** `src/components/landing/Mapa.jsx:35` y `:10` (filtra grupos `owner`, no ítems `soloOwner`); faltan las 5
  claves en `landing.map.items` de `es.js`/`en.js`. Captura: `capturas/web-landing-mapa-claves-en-crudo-es.png`.
- **Propuesta:** añadir las claves, filtrar `soloOwner` y un test que compare `navConfig` con `landing.map.items`.

### PRB-0029 · medio · Web /novedades · Se ven los `**` y las comillas invertidas
- **Qué pasa:** https://dashboard.sokyo.studio/novedades (es/en, móvil y escritorio): «👋 \*\*Presentaciones
  ordenadas\*\*: …», «\`/premium\`» (~98 líneas con `**`, ~40 con comillas invertidas).
- **Dónde:** `utils/paginasEstado.js:86` (`<li>${esc(n.texto)}</li>`). Captura: `capturas/web-novedades-markdown-en-crudo-movil-es.png`.
- **Propuesta:** tras `esc()`, `**x**` → `<strong>` y `` `x` `` → `<code>`. Y la fecha de cada versión.

### PRB-0030 · medio · Web /novedades · Novedades internas y contradictorias en público
- **Qué pasa:** salen la 2.5.6 («el servidor de pruebas del equipo tiene oro ilimitado, Pro…»), 2.5.9 y 2.5.10 (cosas
  de los propietarios). La 2.4.0 («el bot con tu marca (Pro)») y la 2.5.3 («solo para los propietarios») se contradicen.
- **Dónde:** `utils/novedades.js`.
- **Propuesta:** marcar entradas como internas (`publica: false`) y no sacarlas en la web ni en «Bot actualizado».

### PRB-0031 · medio · Web precios · «Subir a Pro» y «Quiero Agencia» solo invitan al bot
- **Qué pasa:** en #pricing los tres botones llevan al mismo enlace de invitación de Discord. Quien ya tiene el bot y
  quiere pagar, o quiere hablar del plan Agencia, acaba en «Añadir a un servidor».
- **Propuesta:** «Subir a Pro» → `/panel` (Plan y facturación); «Quiero Agencia» → contacto.

### PRB-0032 · medio · Web landing · /ayuda no está enlazada desde la web principal
- **Qué pasa:** ni la barra, ni el menú del móvil, ni el pie («Legal y ayuda»: Estado, Novedades, Términos, Privacidad,
  Escríbenos) enlazan a /ayuda. Solo se llega por el sitemap o desde Discord.
- **Propuesta:** «Cómo funciona / Ayuda» → `/ayuda` en el pie y en el menú (con `?lang=en` en inglés).

### PRB-0033 · medio · Web /servidores · Directorio vacío pero anunciado en la barra
- **Qué pasa:** /servidores solo dice «Todavía no hay servidores en el directorio», pero la landing lo tiene en la barra
  («Servidores») y las páginas del servidor en el pie («Explorar», «Explorar servidores»).
- **Dónde:** `utils/paginaPublica.js`. Captura: `capturas/web-servidores-directorio-vacio-movil-es.png`.
- **Propuesta:** esconder el enlace con menos de N servidores, o una página «Sé el primero» con el paso a paso.

### PRB-0034 · medio · Web / y /cuenta en inglés · `lang="es"` y título de la pestaña en español
- **Qué pasa:** con el navegador en inglés o eligiendo «English», el texto cambia pero `<html lang>` sigue en `es` y la
  pestaña dice «Sokyo | Bot de Discord todo en uno…»; /cuenta, «Sokyo · Mi cuenta».
- **Dónde:** `sokyo-panelFRONTEND/index.html:2,9`, `src/i18n/index.js` (`cambiarIdioma`), `src/Portal.jsx:75`.
- **Propuesta:** en `languageChanged`, poner `document.documentElement.lang` y `document.title` desde una clave.

### PRB-0035 · medio · Web privacidad · No nombra servicios ni datos que el bot usa
- **Qué pasa:** #legal/privacidad dice que solo se comparten datos con Discord, MongoDB Atlas, Stripe y Anthropic. Pero
  «Traducir» manda el texto a MyMemory (`utils/traducir.js:3,37`) y el registro guarda copias de las imágenes de
  mensajes borrados 7/30 días (novedad 2.5.5), que la política no menciona.
- **Dónde:** textos `legal` de `src/i18n/locales/{es,en}.js`.
- **Propuesta:** añadir MyMemory, las copias de imágenes y los mensajes borrados/editados del registro con sus plazos;
  revisar si «MongoDB Atlas» sigue siendo cierto.

### PRB-0036 · leve · Web landing · La etiqueta «Nuevo · El panel, también en app para Android» lleva a otra sección
- **Dónde:** `src/components/landing/Hero.jsx:21` (`href="#panel"`). **Propuesta:** `#app`.

### PRB-0037 · leve · Web /ayuda · Títulos repetidos y fichas escuetas
- **Qué pasa:** «✨ Lo básico / ✨ Lo básico», «🐾 Mis mascotas / 🐾 Mis mascotas», «🎵 Música / 🎵 Música» (como en
  `/ayuda`, PRB-0007). 🛡️ a la vez para Clanes, «Staff y moderación» y Moderación. La ficha del casino no dice qué juegos
  hay (la landing promete «17 juegos»).
- **Dónde:** `utils/ayudaWeb.js` / `utils/catalogo.js`.
- **Propuesta:** sin cabecera de grupo si tiene una sola ficha; otro emoji para Moderación; lista de juegos y comandos.

### PRB-0038 · leve · Web /estado, /ayuda, /novedades, /servidores · Pie de «página de un servidor»
- **Qué pasa:** pie «Página creada con Sokyo» (como si fuera la página de un cliente), cabecera «Explorar» sin decir qué,
  /servidores enlaza a sí mismo, sin selector de idioma ni enlace claro a la web principal.
- **Dónde:** `utils/paginasEstado.js` (`documento`), `utils/paginaPublica.js:254`, `utils/ayudaWeb.js`.

### PRB-0039 · leve · Web /estado · Hora de «Comprobado» sin zona horaria
- **Qué pasa:** /estado?lang=en: «Checked 12:16 PM» con la hora de España, sin decirlo.
- **Dónde:** `utils/paginasEstado.js:66` (sin `timeZone`). **Propuesta:** «12:16 CET» o formatear en el navegador.

### PRB-0040 · leve · Web · Rutas que no existen responden 200
- **Qué pasa:** /ayuda/noexiste → 200 con el índice; /pagina-que-no-existe → 200 con la landing. /s/noexiste sí da 404.
- **Dónde:** `utils/ayudaWeb.js` (`/ayuda/:id`) y el comodín de la SPA en `api/server.js`.

### PRB-0041 · leve · Web términos · Frase rara
- **Qué pasa:** punto 4: «Salvo los pagos de pago único, las suscripciones se renuevan…».
- **Propuesta:** «Salvo los pagos únicos (de por vida), las suscripciones se renuevan…».

### PRB-0042 · leve · Web landing · Términos → Atrás no vuelve al pie
- **Qué pasa:** (1440 px) bajar al pie, «Términos de servicio», «Atrás» del navegador: vuelve a ~1281 px, no al pie.

### PRB-0043 · leve · Web landing (móvil) · La tabla «Un bot, no cinco» esconde dos columnas sin avisar
- **Qué pasa:** a 390 px la tabla (560 px) se desplaza de lado dentro de 348 px; solo se ven «Sokyo» y «Bot de tickets»
  y nada indica que hay más. **Propuesta:** degradado/«desliza →» o una tarjeta por fila.

### PRB-0044 · idea · Web · La invitación pide Administrador (`permissions=8`) sin explicar por qué
- **Propuesta:** pedir solo lo necesario o una pregunta frecuente «¿Por qué pide administrador?».

### PRB-0045 · idea · Web /estado · «En 5 servidores» resta confianza junto al directorio vacío
- **Propuesta:** quitar la cifra mientras sea pequeña o poner solo «Conectado».

## Siguen
(primer ciclo: nada anterior)

## Reabiertos
(ninguno: aún no hay `principal/estado.md`)

## Comprobado y bien
- Simulador: 0 fallos en 632 interacciones; 0 mensajes privados nuevos al pulsar dentro de un privado.
- Textos del panel: es/en con las mismas claves (681 web, 5.482 panel), mismas variables, 0 claves usadas que no existan.
- Mensajes de permiso claros para un miembro normal (`/ban`, `/warn`, `/system`, `/referidos destino`…).
- `/empezar`, `/votar`, `/invitar`, `/preferencias` y `/recordar` se entienden bien a la primera.
- Web: 7 páginas × (1440/390 px × es/en): 0 errores de consola propios, 0 peticiones 4xx/5xx, 0 imágenes rotas, 0
  desbordamientos. 28 fichas de /ayuda existen y llevan `?lang=en`. Vídeos del recorrido, FAQ, menú del móvil, «Copiar
  /cuenta», APK (206, tipo Android), `assetlinks.json`, `robots.txt`, `sitemap.xml` (31) bien. Versión 2.6.2 igual en
  /estado y /novedades; precios 0/7/25 € y 7 días de prueba iguales en cabecera, tarjetas y términos. /s/noexiste → 404.

## Qué no he podido probar y por qué
- **Panel con sesión** (móvil/escritorio): no existe `scripts/demo-panel/`. Los hallazgos del panel salen de leer los
  textos y el código, no de verlo. Cuando el Principal lo prepare, lo recorro con Playwright.
- **Simulador con oro**: la transcripción solo guarda lo que ve el usuario nuevo; la pasada con oro solo cuenta fallos (0).
- **Música real, Discord real**: no hay Lavalink ni Discord aquí.
- **/panel por dentro y «Entrar con Discord»**: sin sesión salta al login de Discord; no se inicia sesión.
- El bot se reinició durante la prueba de la web (uptime 260 s a las 12:14); probablemente un despliegue del Principal.
