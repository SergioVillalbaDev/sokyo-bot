# CLAUDE.md — sokyo-bot

Contexto para retomar el trabajo en un chat nuevo sin repasar el historial.
Mantenlo al día cuando cambie algo de lo que pone aquí.

## Cómo trabajar con el dueño del proyecto
- Habla español: responde en español, claro y sin tecnicismos.
- Quiere las cosas bien hechas y sin fallos, con un aspecto profesional y muy
  intuitivo («que cualquiera sepa dónde está cada cosa»).
- **Al terminar cualquier cambio, siempre:** subirlo a la Raspberry Pi y subir la
  versión del bot para que salga el aviso «Bot actualizado» (ver *Desplegar*).
  Comprobar después que la Pi lo ha desplegado.
- Cada versión lleva su lista «qué probar» en `utils/novedades.js` (`PROBAR`, pasos cortos sin tecnicismos); a los
  propietarios les llega por privado con las novedades.
- Antes de subir: `npm test`, lint y build del panel, pruebas en el navegador
  (móvil y escritorio) y una revisión del propio cambio (skill `code-review`).
- Si se acaban los tokens a mitad, seguir donde se quedó al volver.


## Revisión total con varios agentes (diciembre 2026)
Hay (o hubo) una revisión con 4 agentes en el PC del dueño: Principal (el único que cambia código y despliega), Probador,
Producto y Calidad. Protocolo en `revision/README.md` y `revision/prompts/`; informes en la rama aparte `revision-informes`
(la Pi no la despliega); si tocas código durante la revisión, mira `principal/estado.md` de esa rama.

## Qué es cada parte
- **Bot** (discord.js): `index.js`, `events/`, `slash/`, `comandos/`, `utils/`, `models/` (Mongoose 9, MongoDB).
  `deploy-commands.js` registra los slash.
- **API** (Express 5): `api/server.js` (+ `api/routes/*`, `api/comunidadRoutes.js`, `api/crecimientoRoutes.js`,
  `api/paginaPublica.js`). Sirve el panel compilado (`sokyo-panelFRONTEND/dist`) y las páginas públicas `/s/<slug>`,
  `/servidores` (`utils/paginaPublica.js`), `/estado` y `/novedades` (`utils/paginasEstado.js`).
- **Web** (`sokyo-panelFRONTEND/`): React 19 + Vite + Tailwind v4 + i18next. `/` landing · `#dashboard` o `/panel` panel de
  admin (`components/dashboard/`, menú en `navConfig.js`) · `/cuenta` «Mi cuenta» (`src/Portal.jsx`, `components/portal/`).
- **App Android** (`app-android/`): Trusted Web Activity `studio.sokyo.panel` que abre `/panel`. `app-android/README.md`
  explica cómo recompilar; la clave de firma NO está en el repo (la tiene el dueño). La APK vive en
  `sokyo-panelFRONTEND/public/descargas/sokyo-panel.apk`; si cambia, actualizar `versionCode`/`versionName` y
  `src/lib/appMovil.js`. Huella en `api/server.js` (`ANDROID_CERT_SHA256`).
- **Música**: Lavalink (`lavalink/`, `scripts/lavalink.js`, pm2 `lavalink`), `utils/musica.js`, `utils/cuentaYoutube.js`.
- Otros documentos: `README.md`, `COBRO.md` (Stripe), `DESPLIEGUE-SPRINTS.md`, `RESUMEN-SESION.md` (antiguo).
- **Historial y detalle de cada función**: `HISTORIAL.md` (copia del antiguo CLAUDE.md, por versiones «2.x.y …»). No lo leas
  entero: búscalo con `grep -n -i "tema" HISTORIAL.md` solo si hace falta.
- **Plan de trabajo con agentes**: `docs/agentes/PLAN.md`.

## Desplegar (Raspberry Pi, dashboard.sokyo.studio detrás de Cloudflare)
- Un cron en la Pi ejecuta `deploy/deploy.sh` cada 5 min: trae `feature/frontend-redesign`, compila el panel y reinicia el
  proceso pm2 `bot`. Si no arranca, vuelve solo a la versión anterior. Hace `sync` antes de reiniciar.
- Flujo: rama `claude/…` → PR (o push directo si el dueño lo autoriza) a **`feature/frontend-redesign`** (nunca a `main`).
  La Pi lo aplica en ~1 min. Comprobar con `curl https://dashboard.sokyo.studio/api/health` (el `uptime` vuelve a empezar).
- El check **Vercel** de los PR falla siempre por la configuración de Vercel, no por el código; basta comentarlo una vez.
- **«Bot actualizado»**: `utils/anuncioActualizacion.js` lo manda una vez por versión (`version` de `package.json`) al
  servidor `ANUNCIO_SERVIDOR` (por defecto «Tokyto»). Para que salga hay que subir la versión:
  `npm version X.Y.Z --no-git-tag-version`. **Versión actual: 2.9.34.**
- `utils/novedades.js`: al subir de versión, apunta ahí lo nuevo, en pocas palabras y sin tecnicismos. Cada novedad es
  `{ es, en, tab }` (sale en el aviso, en la ventana «Novedades» del panel y en `/novedades`). Un test exige que la versión de
  `package.json` tenga novedades.
- El `.env` de la Pi no es accesible desde aquí. Lo que deba valer en la Pi sin tocarlo va en código (p. ej.
  `utils/propietarios.js`: `OWNER_IDS` + ids fijos; para quitar a alguien, borrarlo de ese archivo).
- Si la Pi se apaga justo tras desplegar y deja archivos vacíos («Invalid package config»): en la Pi `git checkout -- .` +
  `sync`, reinstalar `node_modules` del panel y recompilar con el bot parado; `vcgencmd get_throttled` debe dar `0x0`.
- Si cambia `utils/cuentaYoutube.js`, reiniciar también Lavalink. Desde la nube no se puede probar el sonido (YouTube bloquea).

## Cómo se prueba
- `npm test` (node:test, `test/*.test.js`). Los tests no escriben por stdout (rompe el ejecutor).
- `npm --prefix sokyo-panelFRONTEND run lint` y `npm --prefix sokyo-panelFRONTEND run build`.
- **Simulador de Discord** (`scripts/simulador/`): lanza cada comando como usuario nuevo y con oro, pulsa botones/menús y valida
  los límites de Discord. Necesita MongoDB en Docker (Docker Hub da 429, por eso `mirror.gcr.io`; si el demonio no está,
  `dockerd &`). Pásalo antes de cada versión. Informe en `scripts/simulador/informe.txt`; `SIM_TRANSCRIPCION=1` escribe
  `transcripcion.txt`.
  ```
  docker run -d --name mongo7 -p 27017:27017 mirror.gcr.io/library/mongo:7 --replSet rs0
  # + rs.initiate (conjunto de réplicas de un nodo)
  node scripts/simulador/simular.js
  ```
- Pruebas por API de «Crear mensaje», auto-respuestas y copias: `DEMO_PUERTO=3150 node scripts/simulador/crearMensaje.js` (contra la demo
  `scripts/demo-panel/demo.js`). Vídeos de la landing: `scripts/demo-panel/grabarVideo.js <id>` (ffmpeg; mp4+webm+póster).
- Seguridad de la API: `utils/areasRutas.js` (tabla de áreas por ruta) y `test/areasRutas.test.js` vigilan las rutas nuevas.
- Prueba real: `api/server.js` con cliente de Discord simulado + Mongo en Docker y Playwright (instalado) en móvil y escritorio.

## Trampas y reglas vigentes (una línea cada una)
- Rutas que GUARDAN en una sección con `area`: comprobar con `exigeArea` o `sinArea(req,res,guildId,area)` (`api/server.js`).
  Las plantillas `/api/anuncios/presets` NO llevan área (las comparten varias secciones).
- Reglas de acceso al panel (`calcularAcceso`) están DOS veces: `utils/accesoPanel.js` y `src/lib/accesoPanel.js`; cambia las dos.
- Textos: mismas claves en `src/i18n/locales/{es,en}.js` y `{es,en}.panel.js`.
- Sección nueva del panel: vista en `views/`, entrada en `CARGAR_VISTA` y `renderView` (`Dashboard.jsx`), ítem en `navConfig.js`
  y textos. Todo en `<Plegable>` en orden lógico, con `resumen`/`estado` (`DeUnVistazo.jsx`, `lib/bloques.js`).
- Autoguardado (`hooks/useAutoguardado.js`): `guardar` debe devolver `false`/`{ok:false}` si falla; secciones nuevas pasan
  `borrador` y `restaurar`; tras algo lento llamar a `marcarInteraccion()`.
- Ajustes de una sección: se guardan solos (`useAutoguardado` con su `guardar`); `manual: true` solo si guardar toca algo delicado (Acceso, Página pública), y entonces su fila «Guardar» lleva `BARRA_PEGADA` + `data-pegado-movil` con cambios sin guardar.
- Copiar config del servidor al formulario con `useDesdeServidor` (`hooks/`), NO con `useEffect([configServidor])` (pisa lo escrito).
- `esPremium` empieza en `null` («cargando») en `useDashboard`: nunca tratarlo como Free.
- Tailwind v4: CSS propio sin capa gana a las utilidades; clases propias en `@layer components` (`src/dashboard.css`).
- Landing: solo animar `transform`/`opacity` (Lighthouse) y quieto con «reducir movimiento»; imágenes con `VERSION` que hay que subir si se rehacen (`piezas.jsx` para `public/pastel/`, `Funciones.jsx` para `public/juegos/` y la captura de `public/landing/`). Sin framer-motion en la landing.
- Landing: desde 2.9.18 es la «PASTEL» de la maqueta de una propietaria (estilo `.lp-*` en `src/landing.css`, piezas en `components/landing/piezas.jsx`): blanco, lila, lavanda, rosa y azul hielo; Fredoka (títulos) + Poppins (texto) en `public/fonts`; modo noche `.lp-noche` (`modoNoche.js`, se recuerda en `localStorage`); Sokyo Music es un reproductor de MUESTRA (`Musica.jsx`, no suena ni se pulsa; el funcional será el del panel). Textos en `landing.*` (es/en), cortos y directos. La de cristal (2.9.16) sigue en el historial de git.
- Barra de la landing (2.9.34, `Navbar.jsx`, `.lp-barra-cabecera`): con sesión sin caducar (`sesionVigente` de `lib/sesionStaff.js`: `sokyoStaffToken`/`portalToken`) sale «Panel de control» con rombos animados y el botón de perfil (/cuenta); sin sesión, «Añadir a Discord» e «Iniciar sesión». El minificador CSS convierte `animation:` SIN nombre en `none`: usa las propiedades por partes.
- ESLint `react-hooks` estricto: sin `setState` en efectos ni mutar en el render.
- Todo comando `!` de `comandos/` necesita su `/` en `slash/` (`utils/puenteSlash.js`; `test/puenteSlash.test.js` falla si no);
  comando nuevo → apuntarlo en `utils/catalogo.js` (`/ayuda`).
- Cada overwrite de permisos que se manda a Discord lleva `type` (0 rol, 1 miembro) o falla en caché (`api/routes/canales.js`).
- Canales: Discord limita nombre/tema a 2 cambios/10 min; `guardarEnDiscord` manda una sola petición; 50013 rechaza el orden entero.
- `guild.channels.setPositions` de discord.js NO actualiza `parentId` en caché: la ruta de orden lo apunta a mano (si no, el canal «vuelve»).
- Orden de canales: lo que el bot no puede tocar se aparta y se guarda el resto (`noMovidos`); si Discord da 50013 al lote, `aplicarOrden` reintenta por categorías y luego canal a canal. Nunca rechazar todo por un canal.
- Mensajes borrados: autor del mensaje en caché y quién lo borró por auditoría (`utils/quienBorro.js`); lo que borra `/limpiar` lo marca `utils/limpiarMensajes.js` para no apuntarlo dos veces.
- Reiniciar mascotas: `utils/reinicioMascotas.js` (solo `CAMPOS` de ColeccionMascotas; copia en `CopiaMascotas`, 7 días; uno mismo 1×/30 días). Campo nuevo de mascotas → ¿va en `CAMPOS`? Rutas `compis/reinicio*`, `/mascotas reiniciar`, botón `rmc:`.
- Panel «Preséntate»/«Nueva sugerencia»: panel fijo nuevo → `utils/panelMensaje.js` + apuntar en `utils/panelesPublicados.js`.
- `/ayuda` y la presentación fija (`utils/presentacionSokyo.js`, se edita sola cada minuto si cambia): lo apagado en el servidor solo lo ve el staff y solo en privado; textos compartidos en `utils/ayuda.js`.
- Campos que lleva el bot por su cuenta: `utils/camposInternos.js` (no se deshacen, copian ni importan).
- Sesión del panel: `/api` va con `no-store` y sin 304 (`utils/sinCacheApi.js`); la caché devolvía una `X-Sokyo-Token` vieja y cerraba la sesión. Renovar solo con `aceptarRenovacion` (`src/lib/sesionStaff.js`: mismo usuario y dura más).
- Panel en el móvil: espaciado y toques de 44 px con CSS sin capa al final de `src/dashboard.css` (no sección a sección); gestos del menú en `hooks/useGestoMenu.js` (abrir NUNCA desde el filo izquierdo, `FILO` 40 px; `<main>` no cuenta como zona de scroll de lado: es el «atrás» de Safari/Android y no se puede bloquear; se abre deslizando desde dentro, `zonaAbrir`; zona que no deba abrirlo: `data-sin-gesto`; barra pegajosa necesaria en el móvil: `data-pegado-movil`; botón pequeño a propósito: `data-sin-minimo`). Tailwind v4 mueve con `translate`, no `transform`.
- Textos del servidor o la gente en el panel: `overflow-wrap: anywhere` común para todo `.sk-dash main` (también ventanas `role="dialog"` y `.gx-marco main` en Mi cuenta) al final de `src/dashboard.css`; `<main>` lleva `overflow-x: hidden` de red. No añadas `min-w-0`/`break-words` sección a sección; comprueba con `scripts/demo-panel/anchoMovil.js` (demo en marcha).
- `messageReactionAdd/Remove`: discord.js manda `(reaction, user, detalles)`; el `client` va 4.º.
- Botones nuevos de comunidad pasan por `utils/interaccionesComunidad.js`; extras por `utils/interaccionesExtra.js`.
- Direcciones escritas por el staff o la gente: pedirlas SIEMPRE con `redSegura.pedirSeguro` (`utils/redSegura.js`: IP mirada al conectar, cada redirección, 3 saltos, tiempo límite; `metodo`/`cuerpo`/`secretas` para POST), nunca `fetch` tras `urlEsSegura` (eso solo avisa al guardar). Webhooks: `mandarWebhook` de `utils/webhooks.js`.
- Lavalink: el token de YouTube NO va en `lavalink/application.yml` (uno caducado tumba el arranque); DAVE exige Lavalink 4.2+.
- Interruptores de funciones (propietarios, `utils/funciones.js`): función, comando `/`/`!`, prefijo de botón, sección del panel, ruta que guarda o tarea NUEVOS → apuntarlos en su función del mapa (o en `NUCLEO_*`); `test/funciones.test.js` avisa. En pausa NUNCA se borra nada; tareas y eventos miran `F.activa(id, guildId)`.
- **IA apagada de momento**: interruptor `IA_ACTIVA` en `utils/ia.js` (se enciende con `IA_ACTIVA=1` en el `.env`). Todo el bot y el panel cuelgan de `ia.iaDisponible()` / `iaActiva`; no prometer IA en ningún texto mientras esté apagada.
- Pro nunca da oro, cofres, cartas ni ventajas de juego; el oro es virtual (no se compra). Premios de oro con `limites.TOPES_ORO`/`topeOro()`.
- Propietarios (`utils/propietarios.js`): oro infinito y sin límites en sus pruebas; rutas de propietario exigen `req.staff.owner`.
- Borrar en listas del panel (sorteos, eventos, encuestas, anuncios, sugerencias, presentaciones, trivia): `borrarDiferido` en `useDashboard` → `lib/borrarConDeshacer.js` + `AvisoBorrado.jsx` (sin «¿Seguro?»: se oculta, «Deshacer» 6 s y luego DELETE; las recargas filtran con `sinPendientes`). Lista nueva con borrar → igual.
- «Te falta un permiso» (bot): siempre `faltaPermiso(cfg, 'ManageGuild')` de `utils/sinPermiso.js` (con `{ rolModeracion: true }` si vale el rol de moderación); `test/vuelta5Arreglos.test.js` lo vigila.
- Números que ve la gente (oro, cantidades): `cifra(n, idioma)` de `utils/numeros.js`, nunca `toLocaleString('en-US')` fijo; plurales con `cuantos(n, sing, plur, idioma)` y multiplicadores con `por(n, idioma)` («×3,13»).
- `/ayuda`: `utils/ayuda.js` lista cada comando y subcomando por zona en páginas (`ayuda:pag:<zona>:<n>`) y filtra por quién lee (`permisos`, `usuarioId`; `/sistema` y `/propietario` solo propietarios; permisos extra en `PERMISO_AYUDA`).
- Panel: buscador común `components/ui/CajaBusqueda.jsx` + `coincide()` de `lib/busqueda.js`; «qué falta» bajo un botón gris con `QueFalta.jsx`; fechas de duplicar en `lib/fechas.js`.
- Cambiar varios a la vez (2.8.3: tickets `ticketsEnLote`, sugerencias, emojis): botón «Elegir varios» + barra pegajosa; las funciones de `useDashboard` aceptan `{ recargar: false }` y se recarga una vez al final. Duplicar = abrir el formulario de crear con todo copiado y sin id.
- Discord, «cuando falta algo, botón que lo resuelva» (2.8.4): sin oro → `casino.respuestaError()` (botones `eco_diario` y tirada gratis); sin clan → `utils/clanesBotones.js` (`cln_`); carta que no tienes → `cartas.elegirCarta()` (`crt_elegir:`); confesión que no sale → borrador en memoria y «Cambiarla y reenviar» (`conf_editar`/`conf_modal`). Buscador de /ayuda: `ayuda:buscar`/`ayuda:modal` (`mensajeBusqueda`).
- Mercado (2.8.7): vender con botones `mkt_vender[:carta]` → `mkt_elegir` → ventana `mkt_precio:<carta>` (precio sugerido `precioSugerido`); `cartas.verCarta(..., { vender: true })` solo para cartas propias. Configurar desde Discord: la puerta es `/configurar`; en otros mensajes, `configurar.botonConfigurar()`.
- Fórmula de XP copiada en el panel (`src/lib/nivelesXp.js`, «cuánto se tarda»): si cambia `xpDeNivel` en `utils/niveles.js`, cambiar las dos (`test/nivelesXpPanel.test.js`). CSV del panel con `lib/csv.js`; tipos habituales de sanción con `hooks/useTiposHabituales.js`.
- Textos para la gente (bot y panel): sin raya larga, sin emojis de adorno (máx. uno por mensaje) y sin «¡Listo!»/eslóganes; guía en `docs/agentes/textos.md` (`test/estiloTextos.test.js`). Si cambias un texto de fábrica, apunta el viejo en `ANTERIORES` (`utils/textosPorDefecto.js`).
- Código, comentarios y nombres en español, con el estilo del código de alrededor.
- «No tienes 🪙…» sin botones lleva solo «Recompensa diaria»/tirada gratis (`conBotonesOro` en `utils/menciones.js`; reply/followUp o el primer editReply tras defer). `ensureVoice` devuelve `components` (enlaces a canales de voz): pásalos. `/cola` quita/sube con `cola:quitar|subir:<pág>`.
- Automod: las reglas de texto están en `primeraRegla()` (`utils/automod.js`), que usan el bot y «Probar un mensaje» (`POST /config/:g/automod/probar`); regla nueva de texto → ahí. `/api/servidor/canales` quita los canales de tickets (`?todos=1` los da).
- Plurales con contador que puede valer 1: `cuantos(n, 'jugada', 'jugadas', idioma)` de `utils/numeros.js`. Los ids de carta llevan «:» (`a:127691`): en un customId, léelos con `split(':').slice(n).join(':')`.
- Botón «Guardar» en secciones con autoguardado: solo si `!seGuardaSolo(estado)` (`hooks/useAutoguardado.js`; `BotonGuardar` acepta `autoguardado`). Botones de oro tras la fila «❔»: `conBotonesOro` ignora las filas `menu:`.
- Casino (2.9.8): el resultado tapado va con `ocultoSi(texto, await destapadoPara(userId))` (`utils/casino.js`), no con `oculto()` (eso solo en juegos de varios); preferencia `casinoDestapado` (`/preferencias`, Mi cuenta). `/play` sin voz recuerda lo pedido (`recordarPedido`, botón `music_pend`).
- Dar o quitar oro desde el panel (2.9.11, `utils/oroStaff.js`, `POST /config/:g/economia/oro`, área comunidad, función `economia`): tope `MAX_VEZ` 10.000 por vez (cópialo en `DarQuitarOro.jsx` si cambia), nunca bajo 0, nadie a sí mismo (salvo propietarios), 30 por hora y servidor (se apunta antes de cualquier await), siempre a Registros.
- Privado de cada versión SOLO a propietarios (`utils/avisoPruebas.js`, `partesPrivado`): novedades + `PROBAR[version]` (test obligatorio), una vez por versión y persona (`AvisoEnviado`); el aviso «Bot actualizado» no les manda el suyo por privado.
- Buzón de propietarios (2.9.17, `utils/buzon.js`, `models/BuzonPropietario.js`, `api/routes/buzon.js`): lo que un propietario escribe al bot por privado (no comandos conocidos ni con ticket por privado abierto) se guarda con 📥 y un «Recibido» por tanda; también enlaces y embeds (GIFs de Tenor/Giphy se bajan; los que llegan luego van por `messageUpdate`). Adjuntos en `datos/buzon/<id>` (fuera de git; la Pi va justa: 50 MB/archivo, 500 MB total, los leídos se borran del disco a los 3 días; si no cabe, «mándalo más corto»). Rutas `/api/soporte/buzon` (lista, `estado`, `propietarios`, `archivo/:id`, `leidos`, `responder` solo a `OWNER_IDS`), montadas antes de `soporte.js`. Claude lo usa con `node scripts/buzon.js pendientes|estado|propietarios|responder|leidos`.
- Bot que habla (2.9.22, `utils/vozHablada.js`, `comandos/voz.js` + `/voz`, sección `voz-hablada`, `api/routes/voz.js`): lee el chat de los canales de voz con Flowery TTS (`ftts://` de LavaSrc, activado en `lavalink/application.yml`; voces en `VOCES`). Varias llamadas = bots ayudantes (`utils/ayudantesVoz.js`, `models/AyudanteVoz.js`, máx. 5, cliente y LavalinkManager propios); token cifrado AES-GCM con clave del JWT_SECRET (nunca sale por la API; solo propietarios, `owner-voces`). El reproductor de voz del principal lleva `sokyoVoz`: lo de música usa `playerMusica()` y, antes de crear reproductor, `cederPrincipal()` (la música manda).
- Perfil de «Mi cuenta» (2.9.24, maqueta de una propietaria): `components/perfil/` (`PerfilCompleto` en el inicio de /cuenta y `VentanaPerfil` en el panel solo en PC; editor y tutorial van con `createPortal` al body porque la ventanita lleva transform). API `api/routes/perfil.js` (solo el propio perfil: id de `req.usuario.id`), reglas en `utils/perfilUsuario.js`, modelo `PerfilUsuario`. Fotos en `datos/perfil` (fuera de git, `/perfil-img`): tipo por bytes, 4 MB (GIF 8 MB, se guarda tal cual), las fijas a WebP. Letras (`public/fonts/perfil`, OFL) y widgets copiados en `perfilDatos.js`; `mascotas` solo propietarios (`SOLO_PROPIETARIOS`, también en la API). 2.9.29: foto/portada desde un enlace (`POST /portal/perfil/imagen-enlace`, `utils/imagenEnlace.js`: solo https vía `redSegura.pedirSeguro`, 10 s, 8 MB, 3 saltos; pines de Pinterest → GIF de `originals`) y vídeos MP4/WebM (≤15 s, 8 MB, tal cual; la web los pone con `<video muted loop>` en `Foto`, quietos con «reducir movimiento»). 2.9.28: /cuenta en todos los anchos es SOLO el perfil (nada debajo); «Actividad» es widget opcional (`ActividadPortal`, vista `#actividad`); ventanita `compacto` 336 px; estados apagados con `ESTADOS_ACTIVOS` (`perfilDatos.js`, datos y ruta siguen); el único interruptor de noche es el del perfil y la barra de /cuenta no es sticky.
- Perfil a lo ancho y visor (2.9.25): en PC (`usePc`, ≥1024) el inicio de /cuenta es `PerfilAncho` (portada ancha + tarjeta de la recompensa + widgets con visor); en el móvil y en la ventanita sigue la estrecha (`TarjetaPerfil`). El visor (`VisorWidget.jsx`) enseña las pantallas de Mi cuenta dentro del cuadro lila con `CompactoContext` (`components/portal/compacto.js`: sin `TituloVista` y rejillas que caben) y colores Lavanda propios (`.pf-visor-cuerpo`); widget nuevo → su caso en `Contenido`, y `cabeEnVisor` si necesita algo más. Último widget en `localStorage` (`sokyoPerfilVisor`). La ventanita del panel ya no tiene botón flotante: la abre «Mi perfil» de `MenuPerfil` (`abrirVentanaPerfil` de `lib/miCuenta.js`), abajo a la izquierda pegada al menú; su foto lleva a /cuenta. Modo noche (2.9.26-27): el interruptor de la landing (`components/landing/InterruptorNoche.jsx`, estado por `aria-checked`) en la barra de /cuenta y junto al lápiz; `useNochePerfil` usa la MISMA preferencia que la landing (`sokyoLandingNoche`) y sincroniza la pestaña; clase `.pf-noche`. Desde 2.9.27 /cuenta entera va en la paleta del perfil: raíz `.pf-pagina lp` (+`lp-noche pf-pagina-noche`) que redefine los tokens `--gx-*`/`--text-*`, barra `.lp-barra` con «Inicio», a todo el ancho, sin fondo de estrellas ni barra de abajo (se vuelve con «Volver a tu perfil»); el selector de temas de Ajustes ya no sale en /cuenta. Iconos de widgets animados en `IconoWidget.jsx` (`.pfi-*`, se mueven siempre, también en modo ligero; quietos con «reducir movimiento»). Las anulaciones de `text-[#…]` y de colores de Tailwind van fuera de capa.
- Fotos que se mueven del perfil (2.9.30, «no se mueve la imagen»): WebP/PNG animados se guardan tal cual como los GIF (`fotogramasAnimados` en `utils/perfilUsuario.js`; antes el lienzo los dejaba en un fotograma) y los vídeos de `Foto` (`TarjetaPerfil.jsx`) se reproducen SIEMPRE, también con «reducir movimiento» o ahorro de datos (contenido elegido, no adorno); el recorte es solo CSS. Nunca pasar una foto animada por `@napi-rs/canvas`.
- Tramo de los vídeos del perfil (2.9.31, `utils/recorteVideo.js`, `TramoVideo.jsx`): rutas `POST /portal/perfil/video` (archivo en crudo, `?tipo&inicio&fin`, 30 MB si hay ffmpeg, si no 8) y `/portal/perfil/tramo`. Con ffmpeg en el servidor se corta con `-c copy` (lo que sobra delante del fotograma clave se salta con `inicio`/`fin`); sin ffmpeg se guarda entero con `avatar|portada.inicio/fin` y `VideoFoto` solo enseña ese tramo. `limpiarCambios` NO toca inicio/fin. `limites.recorte` dice si hay ffmpeg.
- Perfil a la altura de la pantalla (2.9.33): `PerfilAncho` mide dónde empieza (`--pf-arriba`, con offsetTop) y ocupa `100dvh` menos eso; portada y foto con `clamp(...dvh)` y los bloques de abajo en lo que queda (solo se desplazan por dentro servidores, columna de widgets y visor). La ventanita (`VentanaPerfil`) se aprieta en pantallas bajas (`.pf-c-*` fuera de capa en `perfil.css`) y si aún no cabe usa `zoom` (mín. `ZOOM_MINIMO` 0.86), medido con offsetHeight (la animación de entrada lleva transform).
