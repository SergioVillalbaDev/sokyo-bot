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

# Vuelta 2A (bot en Discord) — versiones 2.7.5 y 2.7.6

## Hecho, por función
- **Inicio (/menu, /empezar, /ayuda)**: `/menu` es la única puerta. Quien empieza ve «¿Primera vez? Son 3 pasos» con ✅/⬜
  (oro del día → primera mascota con «Empieza aquí» → volver cada día). `/empezar` abre `/menu` (misma vista); `/ayuda`
  empieza por «Todo empieza en /menu» con el botón verde «Abrir mi menú». Textos que mandaban a `/empezar` → `/menu`.
- **Mascotas**: nuevo `/mascotas menu` (`slash/petsMenu.js`, nombre interno `petsmenu`, dentro de la puerta) =
  `vistaMascotas` en `utils/menu.js`, también al pulsar «🐾 Mis mascotas» en `/menu`. Junta ver/cuidar, granja,
  expediciones, huevos, cofre, combates (práctica) y cartas; casa y guardería solo salen cuando se pueden usar, y
  «Se abre más adelante» dice qué falta (3/3 mascotas, nivel N/10…). En la ficha de la mascota, el desplegable ya no
  ofrece casa/guardería antes de tiempo. `/mascotas casa` sin 3 mascotas dice primero qué falta y para qué sirve.
  Primer cofre con mascota: mini guía de 3 pasos (cuidarla, granja, `/mascotas menu`).
- **Actividad de Discord: QUITADA** (nunca se activó en el portal, repetía /menu y Mi cuenta). Fuera `src/Actividad.jsx`,
  `api/routes/actividad.js`, su test, `ACTIVIDAD.md`, la excepción de marco en `api/server.js`, los textos `actividad.*`
  y `@discord/embedded-app-sdk`. No guardaba datos propios (usaba la sesión de Mi cuenta). `deploy-commands.js` sigue
  respetando un posible botón de entrada (tipo 4) por si alguien lo activa en el portal.
- **Cartas**: guía por pasos (`guiasPorPasos`, clave `cartas`; imagen guardada por idioma) con 1️⃣ qué son (no es un juego
  aparte) 2️⃣ cómo se consiguen 3️⃣ usarlas 4️⃣ repetidas. `guiasPorPasos` carga solo el archivo de la guía tras reiniciar.
- **Combates**: «puntos de rango» en vez de «ELO» (español), qué es ⚡, «turno», y «¿Tu primer combate? Practica sin
  riesgo»; acción «🥊 Practicar» la primera en menús.
- **Pase**: una frase en `/menu` («todo lo que haces suma puntos; cada nivel trae un regalo») hasta el nivel 2.
- **Referidos**: `/referidos` en 3 pasos, «has traído N · días de Pro ganados» y botón para añadir Sokyo.
- **Liga**: ejemplo de un mes con la cuenta de puntos.
- **Guardiana**: si es huevo, botón «🗳️ Ir a votar» directo al mensaje de la votación.
- **Confesiones**: botón 🚩 «Avisar al equipo» en cada confesión nueva (a Reportes si están activos; si no, al canal de
  revisión). `conf_rep:<id>`.
- **Ausente / recordatorios / traducir**: ejemplos en `/ayuda` (catálogo).
- **Grupos**: la ventana se titula «🎮 Busca gente para jugar contigo».
- **Sorteos (Discord)**: campo «👉 Cómo participar» y aviso de que se menciona al ganador.
- **«Staff» → «equipo del servidor»** en ~40 textos que ven los miembros (verificación, tickets por privado, reportes,
  confesiones, solicitudes, presentaciones, grupos, bromas…); la zona de `/ayuda` es «Moderación (equipo del servidor)».
  En inglés sigue «staff». Textos solo para admins (diagnóstico, panel) sin tocar.
- `/configurar` comprueba «Gestionar servidor» también dentro del bot (antes solo lo filtraba Discord).

## Pendiente
- Perfil con tarjeta de imagen; tutorial guiado de verdad del primer combate (hoy: botón de práctica y guía).
- Bromas: reglas de protección al activarlas (es del panel, parte B). Landing/FAQ con «Guardiana» (parte B).
- Confesiones ya publicadas antes de 2.7.5 no tienen el botón 🚩 (solo las nuevas).
- Casa/guardería siguen como subcomandos de `/mascotas` (Discord no deja esconder un subcomando por persona); al usarlos
  antes de tiempo explican qué falta.

# Vuelta 2B (panel web y landing) — versiones 2.7.7 a 2.7.11

## Hecho
- **Panel general**: tarjeta «¿Qué quieres hacer?» arriba del Inicio (`QueQuieresHacer.jsx`): 8 objetivos (moderar, bienvenida,
  tickets, juegos y economía, música, participar, anuncios, crecer) con sus 2-3 secciones de arranque; «Ver todo» filtra el
  menú lateral (evento `sokyo:objetivo`; en móvil abre el menú). En el menú, desplegable de objetivos (antes 3 pastillas),
  grupos abiertos al filtrar y botón para quitar el filtro. `OBJETIVOS` en `navConfig.js` (con `destacados`).
- **Menú**: grupo nuevo **Participación** (sorteos, sugerencias, encuestas, eventos, solicitudes); «Diversión» → «Juegos y
  economía»; Comunidad queda con niveles, Mi cuenta, presentaciones, cumpleaños, grupos, clanes, salón, confesiones, temporadas.
- **Tutorial**: de 16 pasos a 5 (bienvenida, «¿Qué quieres hacer?», buscador, servidor, ayuda). Arreglado que no se lanzaba
  nunca (el temporizador se cancelaba al repetirse el efecto en `Dashboard.jsx`).
- **Verificación**: vista previa del mensaje + «qué hace el nuevo» paso a paso en la tarjeta del modo; 3 plantillas.
- **Sorteos**: 4 plantillas de un clic encima del formulario (la vista previa ya existía).

## Hecho en 2.7.10-2.7.11 (segunda parte de 2B)
- **Automod**: cada regla enseña «🚫 Ejemplo: esto se bloquearía» y, encendida, el aviso del canal como en Discord (`EjemploRegla`
  en `AutomodView.jsx`; textos `automod_v.ej.*`, iguales a los de `utils/automod.js`).
- **Crear mensaje** (`prod-crear`, `views/CrearMensajeView.jsx`): elegir tipo con ejemplo → su sección (plantillas, vista previa,
  publicar). `PasosMensaje` arriba de anuncios, mensajes con diseño (antes «Creador de mensajes»), fijos y respuestas automáticas.
- **Copia de seguridad**: copias automáticas semanales de los servidores Pro (`utils/copiasServidor.js`, modelo `CopiaServidor`,
  las 4 últimas; rutas `GET /api/config/:id/copias[/:copia]`), descargar o «Volver a esta»; importar eligiendo partes
  (`soloAreas`, por `utils/areasConfig.js`). La exportación lleva `areas`.
- **Analítica**: «Lo más importante» (miembros nuevos, crecimiento, mensajes) con comparativa con el periodo anterior
  (`resumen.anterior` en `utils/analitica.js`; sin comparar si ya no quedan mensajes de entonces).
- **Solicitudes**: 4 plantillas (staff, alianza, creador, torneo). **Reportes/anuncios/auto-respuestas/fijos**: vacío con
  explicación y botón (`Vacio` acepta `accion`). **Bromas**: reglas con los números actuales. **Liga**: «Cómo funciona» en 4 pasos.
  **Inicio**: acceso a «Invita y gana Pro». **Directos/sorteos/plan/registro/bienvenida**: pestañas con `aria-pressed` (el probador
  ya no las apunta como «botón sin efecto»).
- **Agencia**: fuera del JSON-LD de `index.html`; `/api/billing/checkout` y `/cambiar-plan` la rechazan si no se tiene.
- **Landing**: «Guardiana del servidor» y «Mascotas de los miembros» en `landing.map`; `observar.js` pinta lo que se salta con
  un scroll rápido.
- **El 500 de /panel**: era el login de Discord en la demo (sin `DISCORD_CLIENT_ID`): ahora 503 y el probador lo ignora. En
  producción responde 302 a Discord: no era un fallo real.

## Pendiente (para el probador + novato)
- Otros 20 `Vacio` del panel aún sin botón de empezar (añadir `accion` donde tenga sentido).
- Botones de muestra en vistas previas («Sancionar», «Reportar mensaje») y «Subir» en canales/copia siguen saliendo en el probador.
- IA: NO tocar (apagada por decisión del dueño).

## Vuelta 3A (bot en Discord, 2.7.12-2.7.13)
**Hecho:**
- Combates: «Ya estás en un combate» trae «⚔️ Ir al combate» + «🏳️ Abandonar» (torre, práctica, retos); la torre se explica en una
  frase; 🏳️ con texto «Rendirse»; perfil de combate siempre con rango/victorias en texto y, si está vacío, «Practicar»/«Subir la
  torre»; `/jugar combate mazo` con desplegable de tus cartas (`cbt_mz:<userId>`). Simulador: prueba de abandonar la torre a medias.
- Granja: frase «qué es y qué hacer», botón «Empezar a producir» / «Recoger» (sin «Recoger 🪙 0»), 🔄/❔ con texto.
- Guardería en 3 pasos; el menú y el desbloqueo (`utils/progreso.js`, `nivel10`) piden DOS mascotas de nivel 10 (como ella).
- Premios tapados con «👆 toca para ver» (`tapado()` en `utils/i18n.js`); probabilidades de cofres en 3 líneas + «📋 Ver todo» (`cof_prob`).
- Cartas: «No tienes esa carta» / «No encuentro esa carta» con la salida; mercado vacío explica cómo vender.
- Pase → «Pase del mes» con qué da subir y XP que falta; «Leyenda del pase»; perfil explica cada cifra; ⚡ y ✨ brillante explicados;
  «Va contigo» en vez de «Equipado»; «vuelta del casino» explicada.
- Casino: botón «🧵 Ir a la partida» en partidas en hilo; «⭐ FÁCIL» en el desplegable; `/casino pausa` → `/casino descanso` (solo el nombre en español).
- Música: sin nada sonando, todos dicen «empieza con `/play`». Bromas: la apagada dice cuáles hay; «salir» explicado.
- `/premium` avisa a miembros de que es para administradores; `/cuenta` con título; `/nivel` con una línea de texto y qué es la XP;
  `/referidos` aclara que los días de Pro van al servidor que elijas; `/ayuda` nombra el botón «🏠 Abrir mi menú»; «guardiana del servidor».
- `/actividad`: NO se borra. Es la herramienta del equipo (mensajes/voz/invitaciones de un miembro), no la «Actividad de Discord»
  retirada; ahora solo la ve quien puede moderar (`permisos: ModerateMembers`).

**Pendiente:**
- Menciones clicables: ya existían (`utils/menciones.js`); falta comprobar en Discord real que salen en azul en todos los mensajes.
- «…» al principio de algunas respuestas (deferReply) en la transcripción: revisar si es del simulador o real.
- Nombres mezclados en inglés (/Translate, /account-panel, /quicksetup…) y el mismo icono ⚪ para cosas distintas en `/ayuda`.
- Directos, contadores, sorteos y reportes/solicitudes en Discord: sin quejas del novato; su parte de panel va en el paquete B.

## Vuelta 3B (panel web, 2.7.14)
**Hecho:**
- 15 estados vacíos de configuración con botón (`irA()` en `src/lib/irA.js` lleva a la tarjeta de ajustes y la resalta; tienda → «+ Añadir producto»;
  mascota apagada → abre «Ajustes»). Rankings/historiales vacíos (casino, bromas, mascota) con frase de «aparecerá cuando…».
- Chips 🖱️ («Sancionar», «Reportar mensaje», «Pedir ayuda…»): en la cabecera de cada sección y en «Comandos y prefijo» se pulsan y explican
  «clic derecho → Apps → …» (`src/lib/menuClic.js`); antes copiaban el texto. «Preséntate»: la opción elegida lleva marca «✓ activo».
- `/api/owner/servidores` ya no se pide si no eres propietario (el simulador del panel ya no da 403). `/ayuda`: ⚪ una vez por zona.
- «…» al inicio de respuestas: es del simulador (`simular.js`, marcador del «pensando…»); en Discord real no existe.
- Panel simulador móvil+escritorio sin fallos nuevos; simulador del bot 0 fallos; 1313 tests OK.

**Vuelta 3B, segunda parte (2.7.15):**
- B3: pestaña «Solicitudes» en el recorrido de la landing (vídeo es/en grabado con `scripts/demo-panel/grabarVideo.js`) y «Ver cómo se hace» en la sección.
- B4: «Crear los 3 contadores más usados» de un clic; plantilla de sorteo marcada + «acaba en N días»; Twitch/Kick/YouTube confirman «vas a añadir un canal de X».
- B5: menú de Comunidad en 3 grupos (Conocerse / Jugar juntos / Competir, campo `sub` en `navConfig.js`). Las secciones ya tenían vista previa en Discord
  y las bromas ya traían su caja de reglas; NO se añadió «aviso al equipo» al activar bromas (el bot no lo hace, sería prometer algo falso).
- B6: tarjeta «Así lo ve el miembro» en el casino (lobby con los juegos encendidos); la tienda vacía enseña 2 productos de muestra.
- B7: `scripts/simulador/crearMensaje.js` (24 pruebas por API: guardar/editar/borrar mensajes, programar, auto-respuestas, exportar/restaurar, copias).
- Liga: rankings vacíos con «Encender la liga» / «Ir a los ajustes»; mascota: cuidadores vacíos con «Ver cómo se cuida».

**Pendiente:** botones «Subir»/«Subir archivo» del simulador del panel (sin efecto: son selectores de archivo, falso aviso). Captura de la landing de
Reportes/Sugerencias/Encuestas (solo está Solicitudes). Diario de mascota vacío sin botón (no hay acción útil).

## Vuelta 4A (simplificar los juegos, 2.7.16-2.7.17)
**Hecho (solo presentación; reglas, equilibrio y datos guardados igual):**
- **Primeros 5 minutos:** `/menu` y `/empezar` de quien empieza = 4 botones en orden (🎁 oro gratis → 📦 cofre gratis → 🐾 su
  mascota → 🎰 un juego fácil) + «➕ Más cosas», «📖 Glosario», «❔ Ayuda». Un solo número: el oro. El botón del paso que toca va
  en verde. Al acabar los 4 pasos pasa solo al menú completo (`menu.js`: `esInicial`, `pasosInicio`, `vistaInicial`; botones
  `menu:mas`, `menu:facil`, `menu:glo`). Pasos apuntados en `etapasVistas` («mascotaVista», «casinoProbado», «inicioHecho»).
  Quien ya jugaba (con mascota avanzada, cartas, racha ≥ 2, 1500+ de oro) o un servidor sin cofres ve el menú completo.
- **Glosario** (`utils/glosario.js`): 19 palabras en una frase; «💡» la 1.ª vez (máx. una por pantalla, se apunta como «g:<palabra>»
  en `etapasVistas`); botón en `/menu` y en `/ayuda`. Sin botón «Entendido»: se marca al enseñarla (menos botones).
- **Desbloqueo progresivo** (`utils/progreso.js`): práctica de combate con la 1.ª mascota; torre/retos/jefe/mazo tras ganar una
  práctica (`practicaGanada`) o ya combatir o nivel 5; mercado con 5 cartas; pase tras 3 días / pase nivel 2 / 2 mascotas. Lo ya
  abierto no se vuelve a cerrar («nivel5» antiguo = «combates»). Casa/guardería sin cerrojos «1/3»: una frase. Liga y temporadas
  fuera del menú de jugador (siguen en `/comunidad`, Mi cuenta y el panel).
- **Ficha de la 1.ª mascota** (`compis.js`, `sencilla`): a nivel 1 solo comer/jugar/granja y misiones que se pueden hacer ahí.
- **Cartas:** «poder/técnica» → «✨ En tu mascota / ⚔️ En combate». **Casino:** cómo apostar en 2 líneas en la mesa; el descanso
  dice cuándo acaba y que no se quita antes. **A7:** jefe «ataques hoy»; guardiana: el staff elige qué lleva puesto.
- **Simulador:** `scripts/simulador/recorrido.js` (nora, virgen) va al principio de `transcripcion.txt` con `SIM_TRANSCRIPCION=1`.

**No hecho y por qué:**
- «Ánimo» (una barra con cariño+energía): las 3 barras van dibujadas en la tarjeta (`compisArte.js`); cambiarlo es rehacer el arte.
  Se ha cubierto con el glosario («Comida, alegría y energía») y la ficha sencilla.
- Mazo automático («tus mejores cartas»): hoy sin mazo se pelea sin cartas; elegirlas solo cambiaría la fuerza en combate (regla).
- Sobre de cartas gratis con la 1.ª mascota: es un premio nuevo (equilibrio). No se da.
- «Casa de mascotas» con pestañas (casa + guardería + armario): cambio de pantallas grande; queda para otra vuelta.
- XP → «puntos» y ★ único en todo el bot: solo en el glosario y en lo tocado; el resto de pantallas sigue igual.

## Vuelta 5 (las 4 funciones del juego en 7, 2.7.19)
**Hecho (solo presentación y la elección por defecto del mazo; reglas, fórmulas, customId de siempre y BD igual):**
- **Combates:** sin mazo elegido, `luchadorDe` lleva las 3 cartas más fuertes (`combateNucleo.mejorMazo`, misma fuerza que un
  mazo a mano; no se guarda: quien elige el suyo lo conserva) y el combate dice «He elegido tu mejor mazo… cámbialo en 🃏 Mi
  mazo». «Mi mazo» sin elegir dice qué cartas lleva. Perfil de combate con un dato por línea y qué son los puntos de rango
  (solo cambian en retos). Tipos con nombre («🔥 Fuego gana a 🌿 Planta») en el combate y en el jefe («💧 = su tipo: Agua»).
- **Pase y perfil:** «puntos (XP)», «te faltan N puntos para el nivel X, que te regala 🪙 Y»; botones «🔄 Actualizar» y
  «⚡ Cómo ganar puntos»; `/perfil` con «Qué es cada número» en líneas y casilla «Puntos de rango». La fila de navegación
  pone «❔ Ayuda» con texto y no lo repite si la pantalla ya trae su ❔.
- **Cartas:** ★★★ en todas las pantallas (antes «★3» al abrir sobres/carta gratis); leyenda de rarezas en álbum y mercado;
  holográfica en el mercado dicha con palabras (🌈 chocaba con la rareza divina); serie de la semana «sus cartas salen el
  triple de a menudo hasta el lunes»; botón «Poder listo en N h».
- **Casa de mascotas** (`utils/casaMascotas.js`): en `/mascotas menu`, fila 🧺 Granja · 🏠 Casa · 🥚 Guardería · 🎀 Armario
  (`menu:casa:<pestaña>:<usuario>`) y la frase exacta de desbloqueo («3 mascotas distintas (tienes 1)», «2 mascotas en
  nivel 10»). Cada pestaña es la vista de siempre con las pestañas encima; se conservan al pulsar dentro (solo con botones
  de esa pestaña: `conPestanas` en `navegacion.js`). Los comandos sueltos siguen igual.
- **Glosario:** rango, tipo, rareza, serie, poder, mimos, criar y armario (+ mazo/torre/puntos reescritos), en dos bloques;
  `pistaDe()` pone el 💡 la 1.ª vez en práctica/torre, ficha completa, álbum y guardería. «Votar» avisa de que abre top.gg.
- **Simulador:** botones del menú contados por tipo (cubre `menu:casa`); la transcripción separa líneas con « | » y los
  campos con «▸» (antes «{…}», que el novato leía como llaves de verdad).

**No hecho y por qué:**
- Sobre o carta gratis con la 1.ª mascota: premio nuevo (equilibrio).
- Barra única «Ánimo»: rehacer el arte de la ficha.
- `/ayuda` más corta: las «llaves { }» eran del formato de la transcripción, ya arreglado; el texto no se ha recortado.
- Mazo «Avanzado»: no existe esa pantalla; el aviso manda a «🃏 Mi mazo», que es donde se cambia.
