# Probador · ciclo 2 · 2026-12-10 14:30

Código probado: `feature/frontend-redesign` en `0e9d66b` (v2.6.3). Panel probado por fin por dentro con la demo
(`scripts/demo-panel/`, puerto 3101): 4 revisores × ~18 secciones × (1440/390 px × es/en), sesiones `dueno`,
`mod` y `propietario`, Nébula Gaming (Pro, es) y Otro servidor (Free, en). Además, un revisor de trampas con el
simulador (dobles clics, botones ajenos, apuestas raras, pausas).

## Resumen
- **3 graves nuevos:**
  - Pulsar «🤗 Mimar» en `/compi` sin parar da XP del pase, misiones y oro sin límite (PRB-0046).
  - Se puede dar el rol Admin a todo el que entra, desde Verificación o Roles al entrar, sin aviso (PRB-0047).
  - Bromas, Temporadas, Casino y Mascota del servidor no ofrecen canales ni roles si entras directo (PRB-0048).
- Con el tema **Oscuro** (gratis) los botones principales de ~30 secciones son blanco sobre blanco (PRB-0049).
- La tanda 1 está bien en la web en vivo y en Discord (`/premium`). En el panel, el saludo «Mi Servidor» sigue.
- Sin errores de consola ni 4xx/5xx inesperados en las 69 secciones; sin desbordamiento horizontal; sin claves en
  crudo dentro de las secciones. El simulador: 635 interacciones, 0 fallos.

## Hallazgos nuevos

### PRB-0046 · grave · Discord /compi · «🤗 Mimar» sin límite da XP del pase, misiones y oro
- **Qué pasa:** con una mascota, `/compi` → pulsar 🤗 Mimar (`cmp:mimar:<yo>:<mascota>`) una y otra vez. La espera de
  10 min solo quita la afinidad: cada pulsación cuenta como «cuidar». Con 60 pulsaciones: pase de 30 a 390 XP
  (nivel 0→3), misión semanal «Cuida 40 veces» cumplida (+400 de oro), misión diaria de mimar cumplida, oro 100→730
  (la afinidad solo 3→18). 20 pulsaciones = 1 nivel: con ~1.000 se saca el pase entero (sobres, cofres, legendarios,
  título); pasado el 50, 75 de oro cada 20 pulsaciones, sin fin.
- **Qué se esperaba:** mimar durante la espera no suma XP, misiones ni cuidados.
- **Dónde:** `utils/compisNucleo.js:140-141` (con espera solo `gana = 0`, sin fallo) y `utils/compis.js:102-113`
  (siempre `m.cuidados++`, `semAcc = 'cuidar'`, `sumarMision(que)`), luego `:334` → `pase.registrar`.
- **Propuesta:** en espera, devolver fallo `espera` con los minutos que faltan (como las interacciones con `cds`), o
  al menos no sumar nada si `r.afinidad === 0`.

### PRB-0047 · grave · Panel Verificación / Roles al entrar / paneles de roles · Se puede dar Admin a todo el que entra
- **Qué pasa:** `dueno`: Verificación → Lo básico → «Rol verificado» = **Admin** (permiso Administrador) + canal +
  «Verificación activa» → `PUT /config/…/verificacion` 200, «Cambios guardados». Roles al entrar → ficha «Admin» en
  «Cuando entra una persona» → `PUT /config/…/autoroles` 200. Los mismos roles (Admin, Staff) se ofrecen en «Al
  verificarse → Roles que se le dan», «Sin verificar» y en los paneles de roles.
- **Qué se esperaba:** rechazarlo o un aviso claro, como ya pasa con votos, campeón, tienda y payaso.
- **Dónde:** `api/server.js:2121` (verificación) y `:3279` (autorol): solo `errorRolesNuevos` (jerarquía), nunca
  `errorRolPeligroso` (no aparece en `server.js`).
- **Propuesta:** `errorRolPeligroso` en todo lo que da roles a cualquiera (verificación, doble bienvenida, autorol,
  opciones de entrada, roles de las preguntas, paneles de roles); en los desplegables, marcar «⚠️ tiene permisos de
  staff». Capturas: `panel-seg-verificacion-rol-admin-aceptado-escritorio-es.png`, `panel-roles-autorol-admin-a-todos-escritorio-es.png`.

### PRB-0048 · grave · Panel Bromas, Temporadas, Casino, Mascota del servidor · Sin canales ni roles para elegir
- **Qué pasa:** entrar al panel y pulsar Diversión → Bromas (o recargar en ella): «Canal de las bromas» solo tiene
  «Donde se use el comando» y «➕ Crear canal nuevo…», «Rol del payaso» solo «Sin rol», «Roles intocables»: «No hay
  roles.». Igual en Temporadas (canal del podio, rol de campeón, roles que no compiten), Casino (canal del casino,
  de grandes premios, del jefe) y Mascota → Ajustes («Canal donde vive»). Solo salen si antes visitaste otra
  sección que los cargue. Un dueño nuevo no puede elegir el canal del casino ni proteger al staff de las bromas.
- **Dónde:** `sokyo-panelFRONTEND/src/hooks/useDashboard.js:1712-1724`: `com-temporadas`, `com-bromas`, `com-casino`
  y `com-mascota` no están en ninguna rama que llame a `cargarCanales`/`cargarRoles`.
- **Propuesta:** añadirlas a la lista de la línea 1719. Captura: `panel-com-bromas-sin-roles-ni-canales-escritorio-es.png`.

### PRB-0049 · medio · Panel (todo, tema Oscuro) · Botones principales blanco sobre blanco
- **Qué pasa:** tema «Oscuro» (gratis), cualquier idioma y ancho: no se leen «Crear rol», «Guardar automod», «Guardar
  autorol», «Guardar» (Reportes, Bienvenida, Registro, Acceso, Sugerencias), «Enviar ahora» (Creador), «Programar»
  (Anuncios), «Guardar cambios» (Respuestas automáticas, Música), «Publicar / actualizar panel» (Voz temporal),
  «Crear categoría», «Modo simple» elegido, «Descargar copia»/«Copiar» (Backup), «Aplicar» (Suscripciones), «Añadir
  producto» (Tienda), «Abrir el huevo ya» y la pestaña elegida (Mascota), «Color a mi gusto», «Todo guardado»
  (Mensaje de entrada). Parecen desactivados. En Aurora se leen.
- **Dónde:** ~38 sitios con `bg-gradient-brand … text-white` o `bg-brand text-white` (p. ej. `AnunciosView.jsx`,
  `AutoRespuestasView.jsx`, `MusicaView.jsx`, `LogsView.jsx`, `RolesView.jsx`, `CanalesView.jsx`, `BackupView.jsx`,
  `AccesoView.jsx`, `OwnerEntradaView.jsx`, `SelectorModoPermisos.jsx`, `MascotaView.jsx:157, 315, 341, 494`,
  `TiendaView.jsx:55`, `DinamicasView.jsx:472`, `EmbedsView.jsx:206`). El tema dark tiene marca `#fafafa`
  (`lib/themes.js:6`); ya existe `--on-brand: #0b0c0e` (`index.css:78`).
- **Propuesta:** `text-on-brand` en todos (y una regla de lint/test que prohíba `text-white` junto a `bg-*brand`).
  Capturas: `panel-roles-gestion-crear-rol-ilegible-…`, `panel-prod-embeds-boton-principal-ilegible-…`,
  `panel-seg-backup-botones-ilegibles-…`, `panel-com-mascota-pestana-y-boton-ilegibles-…`, `panel-com-tienda-anadir-producto-ilegible-…`.

### PRB-0050 · medio · Discord granja · Recoger cada minuto da XP y misión; lo producido cuenta hacia atrás
- **Qué pasa:** (1) se puede recoger con 1 de oro acumulado y cada recogida da 10 XP del pase y cuenta para «Recoge la
  granja 6 veces»: 7 recogidas en 7 minutos (7 de oro) cumplieron la misión (+400 oro, +50 XP) y +70 XP del pase.
  (2) Con 1 común 12 h había 38 de oro; al equipar 1 divina + 2 míticas justo antes de recoger cobré 972, como si
  hubieran estado 12 h. Igual al volver de una expedición de 8 h (556→972) o al darles de comer antes de recoger.
- **Dónde:** `utils/granja.js:64` (mínimo 1 de oro), `:65-70` (misión y XP en cada recogida);
  `utils/granjaNucleo.js:83-90` (`acumulado` = producción de AHORA × todas las horas).
- **Propuesta:** XP y misión solo si `a.horas >= 1` (o tope diario); producción por tramos (recalcular al cambiar
  equipo, volver de expedición o comer).

### PRB-0051 · medio · Panel Automod · Aplicar un preset borra el «Canal de alertas»
- **Qué pasa:** canal de alertas en `#📋・registro-sokyo`; pulsar «Relajado» o «Equilibrado» → «Sin canal», y se
  guarda solo. **Dónde:** `AutomodView.jsx` (aplicar preset). **Propuesta:** mezclar el preset con lo que hay
  (conservar `canalAlertas`, exenciones…). Captura: `panel-mod-automod-preset-borra-canal-alertas-escritorio-es.png`.

### PRB-0052 · medio · Panel Reportes · En español dice al revés quién reporta a quién
- **Qué pasa:** mario reportó a pablo; la bandeja (es) dice «pablo · reporta mario» (en inglés bien: «reported by
  mario»). La etiqueta dice «Pendientes» con un solo reporte. **Dónde:** `es.panel.js:2026` (`reportes_v.by:
  'reporta'`). **Propuesta:** «reportado por». Captura: `panel-mod-reportes-reporta-al-reves-escritorio-es.png`.

### PRB-0053 · medio · Panel Ajustes de tickets · Urgencias en inglés con el panel en español
- **Qué pasa:** «Urgent / High / Normal / Low» en la lista, las etiquetas de motivos y los desplegables (la Bandeja sí
  las traduce). **Dónde:** `TicketsAjustesView.jsx:311-366` (`u.nombre` tal cual). **Propuesta:** `nombrePrioridad(t, …)`.
  Captura: `panel-tickets-config-urgencias-en-ingles-escritorio-es.png`.

### PRB-0054 · medio · Panel (secciones con `CabeceraTarjeta`) · «Activado» junto a un interruptor apagado
- **Qué pasa:** arriba «Apagado ahora mismo · … no está funcionando» y en la tarjeta «Activado» con el interruptor en
  off. Visto en Colores de nombre, Solicitudes, Invitaciones, Bump, Página pública, Directos, Votos, Red y Liga.
- **Dónde:** `views/crecimientoShared.jsx:25` (`crec_v.enable` fijo). **Propuesta:** etiqueta según el estado
  («Encendido»/«Apagado») o un verbo («Activar»). Capturas: `panel-roles-colores-activado-con-interruptor-apagado-…`,
  `panel-com-solicitudes-apagado-dice-activado-…`, `panel-crec-invitaciones-activado-con-interruptor-apagado-movil-es.png`.

### PRB-0055 · medio · Panel Inicio · Con `mod`, la instalación guiada deja hacer 7 pasos y el error no se ve
- **Qué pasa:** `mod` → «Deja Sokyo listo» → 7 pasos → «¡Déjalo listo!»: 403 «Necesitas ser administrador», pero el
  texto queda debajo de la lista, fuera de la vista; parece que no pasa nada (pulsado 6 veces).
- **Propuesta:** avisar desde el primer paso o no enseñar la tarjeta a quien no es admin; el error junto al botón.
  Captura: `panel-inicio-instalacion-mod-error-oculto-escritorio-es.png`.

### PRB-0056 · medio · Panel Inicio / Usuarios y valoraciones · Fechas mes/día con el panel en español
- **Qué pasa:** «Actividad reciente» del Inicio: «12/10/2026, 12/9/2026…»; Usuarios: «12/8/2026».
- **Dónde:** `InicioView.jsx:330`, `UsersView.jsx:74` (`toLocaleDateString()` sin idioma), `RegistroVerificaciones.jsx:63`
  (`undefined`). **Propuesta:** `i18n.language`. Captura: `panel-inicio-fechas-formato-eeuu-escritorio-es.png`.

### PRB-0057 · medio · Panel Miembros · Aislar/Expulsar/Banear activos sobre el bot, el dueño y uno mismo
- **Qué pasa:** las filas de @Sokyo y @dueno tienen la casilla desactivada pero los tres botones activos: abren «Ban ·
  Permanente» sobre el propio bot. Con `mod`, «No puedes sancionar al dueño» solo sale tras rellenar y pulsar
  Aplicar; su propia fila (@mod) tiene casilla y botones activos. La ventana de expulsión dice «Expulsión · Permanente».
- **Propuesta:** botones desactivados con el motivo en el tooltip, como la casilla; quitar «Permanente» de la expulsión.

### PRB-0058 · medio · Panel Ajustes de tickets · Mensajes contradictorios y vista previa incompleta
- **Qué pasa:** arriba «Los cambios se guardan automáticamente al instante», pero hay «Guardar cambios» y «Guardar
  urgencias y motivos». La vista previa del panel solo tiene «Abrir un ticket» aunque se publica con «Ver mis
  tickets» también. Dice «cuando ejecutes !sokyo» y justo debajo «Ya no hace falta escribir !sokyo». El resumen de
  «Motivos y urgencias» promete «cuánto tiempo tiene el staff para responder», y dentro solo hay niveles.
- **Propuesta:** una sola forma de guardar, el segundo botón en la vista previa, quitar `!sokyo`, resumen veraz.

### PRB-0059 · medio · Panel Analítica · Cifras que se contradicen y periodo que no afecta a todo
- **Qué pasa (en, 30 d):** «Net growth 0 · in 30 days» y a la vez «You've grown from 27 to 37 members»; «Messages 0»
  pero «92 % active members» y «Most active users» (dueno 2025…); con 7d/90d «Most active users» no cambia; «Peak:
  0h» sin datos. Subtítulo de la cabecera: «Ticket metrics: volume, urgencies…» (es: «Métricas de tus tickets…»),
  cuando la sección es de todo el servidor. (Confirma lo que vio el Principal.)
- **Dónde:** `utils/analitica.js:93` (neto por registros) vs `:384` (tendencia por fotos diarias); `:57, :104`
  (`mensajesTotal`); `*.panel.js:199`. Ojo: «Messages 0» es en parte por la demo; la mezcla de fuentes es real.
- **Propuesta:** una sola fuente; activos del periodo; «—» sin datos; subtítulo «Crecimiento, actividad, niveles,
  moderación y tickets». Captura: `panel-datos-analitica-cifras-contradictorias-escritorio-en.png`.

### PRB-0060 · medio · Panel Parte diario · En Free se enciende y dice «Guardado», pero nunca se manda
- **Qué pasa:** Otro servidor (Free): encender → 200, «Saved automatically», «Changes saved · Undo». «Send a test now»
  → 400 «The daily report is a Pro feature.». **Dónde:** `ResumenView.jsx`; `PUT /api/config/:g/resumen` acepta
  `activo` en Free. **Propuesta:** candado «Subir a Pro» como en Analítica y que la API no acepte `activo: true` en
  Free. Captura: `panel-datos-resumen-free-sin-candado-escritorio-en.png`.

### PRB-0061 · medio · Panel Directos · Los errores al añadir un canal salen siempre en español
- **Qué pasa:** panel en inglés → Twitch → «!!» → Add: «Escribe el nombre del canal de Twitch o su enlace…».
- **Dónde:** `throw new Error('…')` de `utils/directos.js` (140-643), ninguno en `utils/erroresApi.js` (el test de
  `erroresApi` no los ve). **Propuesta:** traducciones o códigos. Captura: `panel-crec-directos-error-sin-traducir-escritorio-en.png`.

### PRB-0062 · medio · Panel (móvil 390) · Textos aplastados y el botón del vídeo tapa la lupa
- **Qué pasa:** Liga: la cabecera («LIGA DE DICIEMBRE DE 2026», «Faltan 200 para Plata») sale palabra por palabra por
  la pastilla «Quedan 22 días». Música: etiquetas y explicación de «Canal de música», «Rol DJ», «Autoplay…» en
  columnas de una palabra junto al desplegable. En Analítica, Mi cuenta, Niveles, Sorteos (todas las que tienen
  «Ver cómo se hace») el botón ▶ queda encima de la lupa de buscar.
- **Dónde:** `Header.jsx:298` (`botonVideo` `shrink-0` dentro del título). Capturas: `panel-crec-liga-cabecera-apretada-movil-es.png`,
  `panel-musica-etiquetas-apretadas-movil-es.png`, `panel-com-sorteos-boton-video-tapa-buscar-movil-es.png`.

### PRB-0063 · medio · Panel Respuestas automáticas · Una regla nueva se pierde sin avisar
- **Qué pasa:** «Añadir regla» → escribir «horario» y la respuesta → ir a Mensajes fijos → volver: «Reglas (0)», sin
  aviso ni borrador. **Propuesta:** `useAutoguardado` con `borrador`, o `manual: true` («Cambios sin guardar»).

### PRB-0064 · medio · Panel (vistas previas) · Ponen siempre «Nébula Gaming» y 1.280 miembros
- **Qué pasa:** en Otro servidor, la vista previa del Parte diario dice «Server report · Nébula Gaming», «1280
  members». Es texto fijo: cualquier dueño real lo verá.
- **Dónde:** `en.panel.js:2322` (`prevName`), `CrecBumpView.jsx:91`, `CrecInvitacionesView.jsx:84`, `CrecRedView.jsx:84`,
  `CrecVotosView.jsx:85`; también Bienvenida, Cumpleaños, Solicitudes, Tipos de sanción, Dinámicas.
- **Propuesta:** el nombre (y nº de miembros) del servidor elegido.

### PRB-0065 · medio · Panel/Discord Juegos y retos · Los mensajes de las dinámicas vienen en inglés en un servidor en español
- **Qué pasa:** «Gota de oro»: «React with {emoji} to grab **{xp} XP**! Only the first one gets it. Quick!», «grabbed
  the drop», «Nobody grabbed it in time…». Igual en Pregunta del día, Contador, Trivia, Reto diario («day(s)»),
  Palabra secreta, Miembro de la semana y Logros. Son los textos de fábrica: los miembros los verían en inglés.
  «Gota de oro» lleva 🪙 pero da XP, no oro.
- **Dónde:** `DinamicasView.jsx:26-34`, `models/ServidorConfig.js:540-559`. **Propuesta:** vacíos por defecto (el bot
  ya tiene es/en en `utils/dinamicas.js`), vista previa en el idioma del bot; «Lluvia de XP» o premio en oro.
  Captura: `panel-com-dinamicas-textos-en-ingles-escritorio-es.png`.

### PRB-0066 · medio · Panel Mi cuenta de los miembros · Dice «no está funcionando» y luego «ya funcionan»
- **Qué pasa:** «APAGADO AHORA MISMO · Mi cuenta de los miembros no está funcionando» y más abajo «Otras formas de
  entrar (ya funcionan, sin configurar nada)». «Encenderlo aquí abajo» resalta «Botón de la web», que ya estaba
  encendido. El estado solo mira si el mensaje está publicado.
- **Dónde:** `useDashboard.js:1797`, `AvisoApagado.jsx`. **Propuesta:** «El botón aún no está publicado en ningún
  canal» y que lleve a «Canal donde publicarlo».

### PRB-0067 · medio · Panel Presentaciones · La explicación describe algo que el bot no hace
- **Qué pasa:** intro: «Pide a los nuevos miembros que se presenten **antes de acceder al servidor**»; nota: «Cuando
  alguien entra, **el bot le envía el formulario por DM**». Lo que configura la pantalla es un mensaje con botón
  «Preséntate» en un canal; no hay ningún privado al entrar (`events/guildMemberAdd.js`). Con «Sin canal» no avisa de
  que no funciona, y la tira dice «Aprobación del staff · Activo».
- **Dónde:** `es.panel.js:2682-2683` (`presentaciones_v.intro`, `note`) y en. **Propuesta:** texto veraz y aviso sin canal.

### PRB-0068 · medio · Panel Mascotas de los miembros / Casino · Las mascotas dependen del casino sin decirlo
- **Qué pasa:** en Free, «Activar» Mascotas de los miembros dice «Crea el canal 🎰・casino (solo se juega ahí). Publica
  la guía…»: enciende el casino. En Nébula, «Cofres de mascotas» está dentro de Casino y apagarlo apaga las mascotas.
  Y el casino se contradice: «solo se juega ahí» vs «Fuera, cada uno juega en privado».
- **Dónde:** `lib/activar.js:12` (`'com-compis': 'casino'`), `useDashboard.js:1813`, `es.panel.js:2751`
  (`activar.que.casino`). Captura: `panel-com-compis-activar-crea-casino-escritorio-es.png`.
- **Propuesta:** texto propio para mascotas («no hace falta jugar al casino»), quitar «(solo se juega ahí)».

### PRB-0069 · medio · Panel menú Diversión · Secciones que se solapan (amplía PRB-0023)
- **Qué pasa:** «Combates» en tres sitios (pestaña Combate de la Mascota del servidor, «Combates de mascotas» dentro
  de Casino, «Liga Sokyo» en Crecimiento); tres «temporadas» (Temporadas de XP, Pase de temporada, Liga mensual);
  «mascota/compañero/compi» mezclados en Mascotas de los miembros; «Se queda la casa (7 días)» repetido en Casino y
  Juegos y economía (mismo icono de monedas).
- **Propuesta:** «Mascota común del servidor» / «Mascotas de cada miembro» y solo «mascota»; mover «Combates» y
  «Cofres de mascotas» a Mascotas de los miembros; «Retos del chat» y «Resumen del oro».

### PRB-0070 · medio · Panel Acceso al panel · La ficha de una persona sale tapada en escritorio
- **Qué pasa:** 1440, «Quién puede entrar al panel» → pulsar «mod»: la ventana queda dentro de su tarjeta; la cabecera
  tapa la ✕ y «Acceso por persona» tapa el final. Solo se cierra con Escape o pulsando fuera (en móvil bien).
- **Dónde:** `QuienAccede.jsx:67, :225` (velo `fixed` dentro de una tarjeta con `backdrop-filter`). **Propuesta:**
  portal, como `RecortarImagen`. Captura: `panel-config-acceso-ficha-tapada-escritorio-es.png`.

### PRB-0071 · medio · Panel · Una sección que no existe enseña claves en crudo
- **Qué pasa:** `#dashboard/una-seccion-que-no-existe` (enlace o recarga, es/en): título
  `dashboard.meta.una-seccion-que-no-existe.title` y subtítulo igual, el Inicio debajo y la dirección sin cambiar.
  (Confirma lo que vio el Principal.) **Dónde:** `useDashboard.js:28-31` (acepta cualquier pestaña).
  **Propuesta:** validar con `navConfig` e ir a `inicio`. Captura: `panel-seccion-inexistente-claves-en-crudo-escritorio-es.png`.

### PRB-0072 · medio · Panel Plan / Acceso · Sin conexión, el plan dice «Free» y sale «Failed to fetch»
- **Qué pasa:** Nébula (Pro), cortar `/api` y cambiar de sección: el aviso general sale bien traducido, pero Plan y
  facturación dice «Tu plan actual: **Free**» (el menú «Premium plan»), Acceso al panel enseña dos veces «Failed to
  fetch» (en inglés con el panel en español) y 0 en todas las áreas.
- **Propuesta:** plan `null` hasta saberlo (la regla «cargando ≠ Free») y un texto de error propio.
  Capturas: `panel-cuenta-plan-sin-conexion-dice-free-escritorio-en.png`, `panel-config-acceso-failed-to-fetch-movil-es.png`.

### PRB-0073 · medio · Panel Buscador (Ctrl+K) · Resultados que llevan a donde no está el ajuste
- **Qué pasa:** «bienvenida» → «Bienvenida · En Historial de cambios»; «prefijo» → «Prefijo · En Historial de
  cambios»; en inglés «gold» → «Gold per invite · In Change history» (no resalta nada); «welcome» → «Welcome message
  (when a ticket opens) · In Commands & prefix» (allí no está); «ban» → primero «Bandeja de tickets» y «Banco de
  preguntas»; «oro» → «Roles al entrar» (autorol) y «Categorías y canales» (foro).
- **Dónde:** `lib/indiceAjustes.js:20` (`cambios: 'config-cambios'` mete los nombres del historial) y `:17` (`texts_v`
  → `config-textos`). **Propuesta:** sacar `cambios.campos` del índice, textos de tickets a `tickets-config` y puntuar
  más el principio de palabra.

### PRB-0074 · medio · Panel Comandos y prefijo · Guía de comandos desfasada y en inglés
- **Qué pasa:** en es lista `/play /queue /daily /shop /rich /vote /system`, `!ban !kick !timeout !sanction`… en
  inglés; faltan tickets, casino, mascotas…; dice que los «!» son solo de prefijo (todos tienen «/»); en Miembros se
  enseña `/banear /expulsar /aislar`. «con el comando sokyolanguage» sin «!».
- **Dónde:** `TextsView.jsx:12-25` (lista fija), `es.panel.js:2244`. **Propuesta:** sacarla de `GET /api/catalogo` en el
  idioma del panel. Captura: `panel-config-textos-guia-comandos-en-ingles-escritorio-es.png`.

### PRB-0075 · medio · Panel · «Premium»/«Pro» y «Propietario»/«Dueño» mezclados (amplía PRB-0009)
- **Qué pasa:** menú bajo el servidor «Plan Premium»; Inicio → «Memoria del plan» insignia «Premium»; selector de tema
  grupo «PREMIUM» + «Sokyo Pro»; Backup «estado premium»; Plan «Sokyo Pro» y «temas premium»; botón «Subir a Pro»;
  Suscripciones «PRO». Con `propietario`, bajo el servidor «Propietario» en vez del plan y la cabecera «Cuenta de
  Dueño»; el dueño del servidor también es «dueño»; Diagnóstico «avisa al dueño del bot».
- **Dónde:** `es.panel.js:62` (`plan.premium`, `ownerBadge`), `Sidebar.jsx:142`, `InicioView.jsx:190`,
  `ThemePicker.jsx:94`, `LogsView.jsx:143`, `es.panel.js:2032`. **Propuesta:** siempre «Pro»; «Propietario de Sokyo»
  para el del bot; el plan visible también para propietarios.

### PRB-0076 · leve · Discord bromas · Varias bromas a la vez se saltan la espera
- **Qué pasa:** `/comunidad broma apodo` a 3 personas a la vez: salen las 3 (3 × 300), aunque la espera es de 10 min.
- **Dónde:** `utils/bromas.js:166-171` y `:66` leen `ultimaBroma`, que no se guarda hasta `:218` (tras cobrar).
- **Propuesta:** reservar la espera de forma atómica antes de cobrar y deshacerla si falla.

### PRB-0077 · leve · Discord casino · La pausa no bloquea la tirada gratis (amplía PRB-0002)
- **Qué pasa:** `/casino pausa días:1` → `/casino diaria` juega y gana +100. Todo lo demás sí queda bloqueado.
- **Dónde:** `utils/casino.js:991-1003` (`diaria` no mira `pausaHasta`). **Propuesta:** `textoFallo({ fallo: 'pausa' })`.

### PRB-0078 · leve · Discord casino · El tope de pérdidas diario se supera con partidas abiertas
- **Qué pasa:** tope 20.000, apuesta máx. 5.000: 13 minas abiertas a la vez → se abren 9 (45.000 en juego; pérdidas
  del día 40.000); una tras otra sin cerrar, 6 (30.000). Además la suma al acabar lee y escribe el total: dos partidas
  que acaban a la vez pueden perder una suma.
- **Dónde:** `utils/casinoNucleo.js:197-200`, `utils/casino.js:107-111`. **Propuesta:** sumar la apuesta al apostar,
  atómico y con el tope en el filtro; restar lo ganado al cobrar.

### PRB-0079 · leve · Discord combates · Dejarse ganar entre amigos da los 120 de oro de las 3 victorias del día
- **Qué pasa (por código, sin jugar un combate entero):** el límite de 3 combates por pareja frena el ELO pero no el
  oro. **Dónde:** `utils/combate.js:270-271, 292`. **Propuesta:** el oro también solo contra rivales distintos o con
  tope por pareja.

### PRB-0080 · leve · Discord cartas · Intercambio: la restauración pisa el álbum entero (sospecha)
- **Qué pasa:** si falla la segunda escritura, `utils/cartas.js:387` restaura el álbum con la copia leída al
  principio; si justo entonces regala o vende otra carta, la recuperaría. 150 intentos: 1 restauración, 0 duplicados
  (no confirmado). **Propuesta:** restaurar solo lo que cambió (`$inc`/`arrayFilters`).

### PRB-0081 · leve · Panel Registro de sanciones · «Revocar» en sanciones ya terminadas
- **Qué pasa:** un aislamiento de 1 h de hace 6 días sigue con «Revocar»; fichas «Aviso Aviso» sin tipo propio; el
  Centro de mando cuenta «0 Bans activos» con un ban con «Revocar» en la lista (puede ser de la demo).
- **Dónde:** la vista solo mira `!s.revocada`; `moderationManager.js:178-193`. **Propuesta:** «Revocar» solo si
  `activa` y `expiraEn` no ha pasado.

### PRB-0082 · leve · Panel Usuarios y valoraciones · Tabla
- **Qué pasa:** «Sin valorar 0.0» (dice las dos cosas), «4.0» con punto en español, el orden de filas cambia entre
  cargas, y en móvil la tabla se desplaza de lado sin pista (no se ven valoración, fecha ni «Ver en moderación»).
  Captura: `panel-tickets-usuarios-fechas-plural-rating-escritorio-es.png`.

### PRB-0083 · leve · Panel · Mayúsculas a la inglesa y anglicismos (amplía PRB-0022)
- **Qué pasa (es):** «Ver Conversación», «Cerrar Ticket», «Asunto Inicial», «Notas Internas», «Guardar Nota», «Vista
  Previa (Discord)», «Transcript HTML/PDF», «PIE DE PÁGINA (FOOTER)», «Categorías del Menú», «CSAT», «round-robin»,
  categoría por defecto «Archived Tickets» en un servidor en español, «Bans activos», «Ver logs», «Antirraid» y
  «Anti-raid», Verificación «1 días». (en): «Participants: alex · **Creador**» (`useDashboard.js:1619`), «Name
  colours» frente a «Color» en el resto.

### PRB-0084 · leve · Panel · Demasiados indicadores de guardado
- **Qué pasa:** al guardar salen a la vez «Guardado automáticamente», «✓ Guardado» y «Cambios guardados · Deshacer»;
  «Guardar» desactivado siempre junto a «Se guarda solo» (Automod, Roles al entrar, Reportes, Bienvenida).

### PRB-0085 · leve · Panel campana · Fondo transparente
- **Qué pasa:** se lee lo de detrás («Support team», el aviso de idioma); «Reportes pendientes» solo dice «pablo»
  (el reportado), sin motivo. Captura: `panel-inicio-campana-transparente-escritorio-en.png`.

### PRB-0086 · leve · Panel Bandeja de tickets · Prioridad desconocida invisible y al final
- **Qué pasa:** tickets con prioridad que no está en la lista (en la demo «Alta»/«Baja»; pasaría al borrar una
  urgencia) salen con etiqueta casi invisible (#34495e sobre oscuro), sin traducir y por detrás de los cerrados.

### PRB-0087 · leve · Panel Verificación / Bienvenida · Vistas previas que no enseñan lo que se manda
- **Qué pasa:** «Mensaje del panel» con embed vacío dice «Rellena algún campo para ver la vista previa» aunque el
  texto dice «Déjalo vacío para un panel básico» (debería enseñar el básico). En Bienvenida la vista previa del texto
  solo sale al abrir «Embed (opcional)».

### PRB-0088 · leve · Panel Centro de mando / Centro de funciones · Cifras y textos que no cuadran
- **Qué pasa:** «0 Tipos disponibles» junto a 4 acciones rápidas. Centro de funciones: «Pulsa «Activar»…» y no hay
  ningún «Activar» (54 «Abrir», 11 «Configurar»); la tarjeta del canal «Cómo funciona» sale antes del título.

### PRB-0089 · leve · Panel (móvil) · La tira «En esta sección» ocupa toda la primera pantalla
- **Qué pasa:** Verificación (10 fichas) y Ajustes de tickets (7) a 390 px: no se ve nada de la sección sin bajar.
- **Propuesta:** en móvil, fila con desplazamiento lateral o plegada. Captura: `panel-seg-verificacion-tira-ocupa-pantalla-movil-es.png`.

### PRB-0090 · leve · Panel · Ventanas que no se cierran con Escape ni son `role="dialog"`
- **Dónde:** ventanas de sanción, «Nuevo canal», «Nueva categoría».

### PRB-0091 · leve · Panel (temas oscuros) · Controles del navegador en claro
- **Qué pasa:** el icono de calendario de «Fecha y hora» (Anuncios) negro sobre negro; casillas blancas en Respuestas
  automáticas. **Dónde:** el panel no declara `color-scheme` (solo `landing.css`, `portal.css`). **Propuesta:**
  `color-scheme: dark` en los temas oscuros. Captura: `panel-prod-anuncios-icono-calendario-invisible-escritorio-en.png`.

### PRB-0092 · leve · Panel Analítica · Textos sin traducir y plurales
- **Qué pasa:** en inglés «Nivel 0», tipos «aviso / timeout / expulsion / ban», urgencias «Alta / Normal / Baja»; en
  español «timeout» y «expulsion» sin tilde; «Tienes 1 reporte(s) pendiente(s)» (`utils/analitica.js`); el título de
  las recomendaciones lleva icono y además 💡.

### PRB-0093 · leve · Panel Registro · Entradas en el idioma del bot, filtros incompletos y tres nombres
- **Qué pasa:** con el panel en inglés las entradas salen en español («Miembro nuevo», «Mensaje borrado»); hay
  entradas de Moderación y Seguridad sin filtro; la pantalla se llama «Registro de actividad» (menú), «Registros de
  auditoría» (ajustes) y «Audit Log» (lista); los ajustes dicen «se registran en la pestaña Logs» estando en ella.
  Captura: `panel-logs-todos-entradas-en-espanol-escritorio-en.png`.

### PRB-0094 · leve · Panel Anuncios programados · Borrar sin confirmar, sin zona horaria
- **Qué pasa:** la papelera borra al momento (sin confirmar, sin Deshacer, sin `aria-label`); «Fecha y hora» no dice
  la zona (la del navegador; el Parte diario va en UTC); «Cada mes» con día 31 no explica que pasa al último día.

### PRB-0095 · leve · Panel Anuncios / Creador · Lo mismo con dos nombres
- **Qué pasa:** «Presets guardados» / «Guardar como preset» en Anuncios y «Mensajes guardados» en el Creador (cuyo
  subtítulo dice «guárdalos como preset»). **Propuesta:** «Mensajes guardados» en todas partes.

### PRB-0096 · leve · Panel (vistas previas) · Siguen el idioma del panel, no el del bot
- **Qué pasa:** Nébula (bot en español), panel en inglés: Bump «¡Gracias por el bump, @Alex! Próximo bump in 2 hours.»,
  Votos «…Puedes volver a votar in 12 hours.», Directos texto en español con «Watch stream»/«Playing», Música
  «▶️ Now playing», Tipos de sanción y panel de roles en inglés; Mi cuenta y Solicitudes salen en español sin el aviso
  `AvisoIdiomaBot` que sí tiene Presentaciones. En inglés, Ausente «has been away since 2 hours ago»
  (`utils/ausente.js:94`). Capturas: `panel-crec-bump-vista-previa-mezcla-idiomas-escritorio-en.png`,
  `panel-crec-votos-vista-previa-mezcla-idiomas-escritorio-en.png`.
- **Propuesta:** las vistas previas (y los textos que se guardan) en el idioma del bot; `AvisoIdiomaBot` en todos los editores.

### PRB-0097 · leve · Panel · Subtítulos y nombres del menú cortados
- **Qué pasa:** a 1440 se cortan con «…» los subtítulos de Actividad del staff, Contadores, Voz temporal y Creador (y
  el párrafo de debajo repite lo mismo; también en Canales, Acceso, Backup). Menú: «Messages & announce…», «Scheduled
  announcements», «Members’ My account», «Temporary voice rooms» (en, escritorio); «Mascotas de los mi…» (es, móvil);
  «Something not workin…» (en, móvil). En modo sencillo desaparece el grupo «Crecimiento» aunque arriba está el chip
  «Crecer». Captura: `panel-datos-staff-subtitulo-cortado-escritorio-en.png`.

### PRB-0098 · leve · Panel Parte diario · Se llama «diario» pero enseña 7 días
- **Qué pasa:** vista previa y envío: «Estadísticas de los últimos 7 días» (`utils/resumenDiario.js:65`): cada día casi
  las mismas cifras. **Propuesta:** añadir «Ayer» o explicarlo.

### PRB-0099 · leve · Panel Historial de cambios · Detalles
- **Qué pasa:** «Equipo de Sokyo changed…» en inglés (sigue de PRB-0026); el detalle enseña campos en crudo
  («Goodbye › mencionar»; falta `cambios.campos.mencionar`); en «deshizo un cambio», «Ver el cambio» se abre vacío; la
  página de la clave de soporte dice «with Undo» y el botón se llama «Put it back».
- **Dónde:** `CambiosView.jsx:76, 114`. Captura: `panel-config-cambios-equipo-sokyo-en-espanol-escritorio-en.png`.

### PRB-0100 · leve · Panel Mensaje de entrada · La vista previa no es igual a lo que se manda
- **Qué pasa:** 4.º botón gris vacío, «English» azul (en Discord gris); con el panel en inglés sale en español con
  «¡Gracias por añadirme a Your server!». **Dónde:** `OwnerEntradaView.jsx:99-101` (4 botones) frente a
  `utils/onboarding.js:128, 186-199` (3). Captura: `panel-owner-entrada-boton-vacio-vista-previa-escritorio-es.png`.

### PRB-0101 · leve · Panel Acceso al panel · La ficha y las áreas no cuadran con el menú
- **Qué pasa:** la ficha de «mod» marca ✓ «Perfil del bot» (solo propietarios) y «¿Quién ve cada sección?» también lo
  lista; Niveles está en el área «Llegada de miembros y niveles» (menú «Comunidad»), Tienda en «Roles», «Mi cuenta de
  los miembros» en «Servidor y ajustes»; ningún rol marcado en «Acceso al panel web» y «mod» entra (el porqué, «Rol
  del staff», solo sale dentro de la ficha). **Dónde:** `QuienAccede.jsx:64-65` (no mira `soloOwner`), `navConfig.js:81, 105`.

### PRB-0102 · leve · Panel Propietario · Cada pantalla decide distinto si eres propietario
- **Qué pasa:** Perfil del bot y Suscripciones miran `owner` en el token del navegador (en la demo no viene y un
  propietario ve «solo para propietarios»; en real, quien pase a serlo tarda un día). Con `dueno` por dirección
  directa: Acceso de soporte enseña el formulario entero y «Crear la clave» da 403; Perfil del bot da 403 en consola.
  El perfil general con propietario enseña solo «Fallo interno» (500 en la demo). «Quitar el acceso» usa `confirm()`.
- **Dónde:** `PerfilBotView.jsx:145`, `OwnerSubsView.jsx:105`; tokens `scripts/demo-panel/demo.js:175-177` (la demo
  debería poner `owner` en el de `propietario`). **Propuesta:** usar el `owner` de `mis-permisos` en todas.

### PRB-0103 · leve · Panel Categorías y canales (móvil) · Nombres cortados y botones tapados
- **Qué pasa:** 390 px: categorías «ST…», «Tic…», «SO…» (los 4 iconos se comen la fila); «volver arriba» tapa la
  papelera de la última; «2 miembro(s)» en las ventanas. Captura: `panel-config-canales-categorias-cortadas-movil-es.png`.
- **Propuesta:** acciones en un menú «⋯» en móvil.

### PRB-0104 · leve · Panel · Inglés y español cruzados fuera de los textos
- **Qué pasa:** en inglés los temas siguen en español (Claro, Oscuro, Lavanda, Océano…; `lib/themes.js:5-16`); el
  botón de idioma tiene `aria-label="Idioma"`; en Windows la bandera sale como letras («es ES», «GB EN»).

### PRB-0105 · leve · Panel Plan / Backup / Soporte · Textos técnicos para un dueño
- **Qué pasa:** Plan: «(El propietario debe configurar Stripe en el .env)» y en Free «Subir ahora» gris sin otra forma
  de pagar; Backup: «NO incluye el estado premium ni datos de identidad»; soporte: «cabecera Authorization: Bearer…».
- **Propuesta:** «Los pagos llegarán pronto; escríbenos para activar Pro», «La copia no incluye tu plan».

### PRB-0106 · leve · Panel Mascotas de los miembros · Clave sin traducir
- **Qué pasa:** «Pase de temporada, logros y guía» → «XP por cada cosa»: `dashboard.compis_v.pase.accion.voto +25`.
- **Dónde:** `CompisView.jsx:352`; falta `compis_v.pase.accion.voto` (es/en). Captura: `panel-com-compis-clave-sin-traducir-escritorio-es.png`.

### PRB-0107 · leve · Panel Eventos · «(opcional) (opcional)»
- **Dónde:** `es.panel.js:2531` (`coverUrl` ya lo lleva). Captura: `panel-com-eventos-opcional-repetido-escritorio-es.png`.

### PRB-0108 · leve · Panel Temporadas / Niveles · Cifras de XP con tres formatos
- **Qué pasa:** en es, el ranking «5,787 XP», la vista previa «4.210 XP» y Niveles «40507 XP».

### PRB-0109 · leve · Panel Presentaciones (móvil) · El filtro se sale de la tarjeta
- **Qué pasa:** en, 390 px, «Add filter»: el desplegable y la caja salen por la derecha. **Dónde:**
  `PresentacionesView.jsx:384-410`. Captura: `panel-com-presentaciones-filtro-desborda-movil-en.png`.

### PRB-0110 · leve · Panel Niveles · Comando antiguo y palabras técnicas
- **Qué pasa:** «…al subir de nivel y en **!nivel**» (la cabecera dice `/nivel`), «Cooldown (s)», «Por MD».

### PRB-0111 · leve · Panel Mascotas de los miembros · Comandos que no cuadran
- **Qué pasa:** los textos dicen «con **/compi**» y «el botón 🧺 de /compi», pero la cabecera «En Discord» solo enseña
  `/mascotas ver`; «Estilo Mudae» nombra otro bot.

### PRB-0112 · leve · Panel Mascota del servidor · Pestañas que no cambian nada mientras es un huevo
- **Qué pasa:** Aspecto, Combate y Diario enseñan el mismo huevo. **Propuesta:** desactivarlas («Cuando nazca»).

### PRB-0113 · leve · Panel Sorteos / Solicitudes · Detalles
- **Qué pasa:** Sorteos: la papelera sin nombre accesible; «Nombre del sorteo» y «Premio» piden casi lo mismo;
  «Lanzar sorteo» desactivado casi no se lee. Solicitudes: el botón se llama «Publicar en el canal» y el texto dice
  «pulsa «Actualizar el mensaje»».

### PRB-0114 · idea · Panel · Las horas se piden de cuatro formas
- Eventos «tu hora (Europe/Madrid)»; Cumpleaños en UTC con «En tu hora: 10:00»; Juegos y retos «Hora (UTC)» sin
  traducir; Mascota «(UTC)… En España, UTC + 1 en invierno…». **Propuesta:** siempre hora local.

### PRB-0115 · idea · Panel Respuestas automáticas · Las variables no funcionan y no se avisa
- La vista previa enseña «Hola {user}…»: el bot no sustituye variables (`utils/autoRespuestas.js`). **Propuesta:**
  `{user}`/`{mention}` o «sin variables».

### PRB-0116 · idea · Panel · Detalles que confunden
- Actividad del staff: «40 puntos» sin explicar. Red Sokyo: «Cada 168 horas» (mejor «Cada semana»), la vista previa
  recomienda tu propio servidor, «1.280» con punto en inglés. Liga: «Sin puntos todavía · 0 puntos»; el interruptor
  está al final. Red y Contadores sin el aviso de apagado. Voz temporal: «Preferencias por usuario ✅ Activo» con la
  sección apagada. Los selectores de canal (Invitaciones, Bump, Anuncios, Creador…) ofrecen canales de tickets.
  Emojis enseña huecos; stickers no («Stickers 0/5»).

## Siguen
PRB-0001, PRB-0002 (más PRB-0077), PRB-0003, PRB-0004, PRB-0005, PRB-0006, PRB-0007, PRB-0008, PRB-0009 (más PRB-0075),
PRB-0010, PRB-0011, PRB-0012, PRB-0020, PRB-0021, PRB-0022 (más PRB-0083), PRB-0023 (más PRB-0069), PRB-0024 (solo
queda «Mascotas de los miembros» → «…y cartas»), PRB-0025 («Registro de actividad» sigue sin descripción en el
Centro de funciones), PRB-0031, PRB-0033 (en parte, ya anotado), PRB-0034 (`lang` y título siguen en español con la
web en inglés), PRB-0035, PRB-0037…PRB-0039, PRB-0040 (ahora /ayuda/noexiste → 302 a /ayuda: mejor, pero no 404),
PRB-0041…PRB-0045.

## Reabiertos
- **Reabierto: PRB-0026** — el saludo sigue: con la API lenta sale «¡Hola, Mi Servidor! 👋» / «Hi, Mi Servidor! 👋»
  hasta que llega el nombre, porque `useDashboard.js:109` empieza con `{ nombre: 'Mi Servidor' }` y nunca entra en
  `greetingSinNombre` (captura `panel-inicio-saludo-mi-servidor-cargando-escritorio-en.png`). «Equipo de Sokyo»
  sigue en inglés (PRB-0099). Las etiquetas aria del panel sí están bien.
- **Reabierto: PRB-0018** — ahora el nombre de sala sigue el idioma del PANEL: con el panel en inglés, en un servidor
  en español, «Estudio» crea «📚 {user} studying». Debe seguir el idioma del bot del servidor
  (`VozTemporalView.jsx:135`). Además, Privada y Gaming solo se distinguen por el emoji, y la tarjeta «Generador #1»
  no dice qué plantilla tiene. Captura: `panel-voz-temporal-plantilla-idioma-escritorio-en.png`.

## Comprobado y bien
- **PRB-0027:** la web (es/en) ya no promete «el bot con tu marca», y `/premium` en Discord tampoco. El mapa no enseña
  «Perfil del bot».
- **PRB-0028:** 0 claves `landing.*` en crudo en la landing (es/en).
- **PRB-0029:** /novedades sin `**` ni comillas invertidas (es/en).
- **PRB-0030:** /novedades sin las entradas internas (servidor de pruebas, perfil del bot).
- **PRB-0032:** «Ayuda» en la barra y en el pie (`/ayuda?lang=en` en inglés).
- **PRB-0036:** la etiqueta «Nuevo · El panel, también en app» lleva a `#app`.
- **PRB-0013:** el aviso general de conexión sale traducido y sin dirección ni código (es/en).
- **PRB-0014:** «¿Cerrar el ticket en Discord?», «¿Reabrir…?», «¿Ocultarlo del panel web?» y en inglés bien.
- **PRB-0015:** fechas en inglés en Centro de mando, Reportes, Registro de sanciones y Anuncios («Jan 31, 2027, 6:30 PM»).
- **PRB-0016:** «Open/Closed» en el Inicio y la campana.
- **PRB-0017:** panel de roles nuevo en el idioma del panel. **PRB-0019:** acciones de Presentaciones traducidas.
- Trampas descartadas (dobles clics de 2-5 a la vez, botones de otra persona, apuestas negativas/0/enormes/con más
  que el saldo, todo el saldo en 4 juegos a la vez, esperas cambiando de canal/menú/web): `/diario`, tirada gratis,
  carta gratis, `menu:hoy:*`, tickets del pase, cofres ×1 y ×10, granja, crash, minas, mayor o menor, rasca,
  blackjack, mercado, tienda con stock 1, regalar carta, devolver broma, duelo, poder, trucos y minijuegos: todos un
  solo premio. La pausa bloquea todo salvo la tirada gratis.
- Panel: sorteos, cumpleaños («Probar el mensaje»), chat de tickets, prueba de bienvenida, Creador («Enviar ahora»),
  mensajes fijos, playlists, página pública, backup (descarga), App móvil (QR y copiar), clave de soporte
  (crear/caducar/quitar), «Volver a como estaba» del historial, en Free los candados dicen «Pro».
- Simulador: 635 interacciones, 62 comandos, 0 fallos.

## Qué no he podido probar y por qué
- **Recortes por área con `mod`:** en la demo `mis-permisos` le da las 12 áreas.
- **Pagar** (Stripe apagado), **perfil general del bot** (500 con el Discord simulado), importar/copiar ajustes a
  otro servidor, cambiar el idioma del bot, crear contadores, publicar página/voz/lobby (demo compartida).
- **Mascota del servidor ya nacida**, presentaciones recibidas o filtradas (la demo no tiene; por código, el motivo
  del filtro se guarda en español y con nombres internos: «Filtro: edad igual_a 12», `utils/comunidad.js:839`).
- **Sonido de la música, Discord real, concurrencia real de la Pi** (el simulador la imita en un proceso).
- Nota para el Principal: `scripts/simulador/transcripcion.txt` se AÑADE al anterior en cada pasada (está ignorado
  por git y `git clean -fd` no lo borra): conviene vaciarlo al empezar.
- En la demo quedaron: preset «Equilibrado» en el automod de Nébula, un «Sorteo de prueba B» activo, mensajes de prueba
  en #general/#anuncios, 2 pruebas del Parte diario y 2 entradas en el historial de Otro servidor.
