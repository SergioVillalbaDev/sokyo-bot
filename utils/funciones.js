// 🎛️ Interruptores de funciones (2.7.27): los PROPIETARIOS del bot (utils/propietarios.js, no los admins de cada
// servidor) pueden poner en pausa una función en todo Sokyo sin desplegar, por si algo falla o no les convence.
// Se cambian en el panel (Propietario → «Interruptores de funciones») o con `/propietario funciones`.
//
// Cada función tiene tres estados:
//   · 'activa'  → funciona en todos los servidores (lo normal, y lo que vale si no hay nada guardado);
//   · 'pruebas' → solo en los servidores de pruebas (utils/servidorPruebas.js), para probarla antes de abrirla;
//   · 'apagada' → en pausa en todos los servidores.
// En pausa: sus comandos «/» y «!», botones, menús y ventanas contestan con un aviso amable (solo lo ve quien lo usa),
// sus eventos y tareas programadas no actúan, las rutas del panel que guardan dan un error claro, la sección del panel
// sale con un aviso «En pausa» y /ayuda, /menu y la lista de funciones no la ofrecen. NUNCA se borra nada.
//
// Se guarda en Mongo (models/InterruptorFuncion.js) con caché en memoria que se refresca cada pocos segundos; si
// no hay registro o falla la BD, todo «Activa» (nunca se apaga nada por error).
//
// ⚠️ Función, comando, botón o sección del panel NUEVOS: apúntalos aquí (test/funciones.test.js avisa si falta algo).
const { esPruebas } = require('./servidorPruebas.js');
const { t } = require('./i18n.js');

const ESTADOS = ['activa', 'pruebas', 'apagada'];
const REFRESCO_MS = 10 * 1000;
// Si la BD lleva este rato sin contestar, se vuelve a «todo activo» (mejor que dejar algo apagado a ciegas).
const CADUCA_MS = 5 * 60 * 1000;
const MAX_HISTORIAL = 30;

const GRUPOS = {
    staff: { emoji: '🛡️', es: 'Moderación y soporte', en: 'Moderation and support' },
    entrada: { emoji: '🚪', es: 'Llegada y roles', en: 'Arrivals and roles' },
    participacion: { emoji: '🙋', es: 'Participación', en: 'Participation' },
    comunidad: { emoji: '🏘️', es: 'Comunidad', en: 'Community' },
    juegos: { emoji: '🎮', es: 'Juegos y economía', en: 'Games and economy' },
    mascotas: { emoji: '🐾', es: 'Mascotas', en: 'Pets' },
    musica: { emoji: '🎵', es: 'Música y voz', en: 'Music and voice' },
    crecimiento: { emoji: '🚀', es: 'Crecimiento', en: 'Growth' },
    mensajes: { emoji: '📢', es: 'Mensajes', en: 'Messages' },
};

// Cada función: id, grupo, emoji, nombre {es,en}, frase {es,en} (qué es, una línea), y lo que le pertenece:
//   comandos → nombres de comando (el «/» en inglés, los de clic derecho y los «!»; los de dentro de las puertas jugar, mascotas
//              y comunidad, por su comando de siempre: chest, card…), botones → prefijos de customId,
//   tabs → secciones del panel, rutas → rutas de la API que guardan (sin /api), modulos → ids de utils/catalogo.js.
const R = (s) => new RegExp(`^/config/[^/]+/${s}(/|$)`); // /api/config/<servidor>/…
const M = (s) => R(`modulos/${s}`);                       // /api/config/<servidor>/modulos/…

const FUNCIONES = [
    // ---------------- 🛡️ Moderación y soporte ----------------
    { id: 'tickets', grupo: 'staff', emoji: '🎫', es: 'Tickets', en: 'Tickets',
        frase: { es: 'Abrir, atender y cerrar tickets de soporte (también por privado).', en: 'Open, handle and close support tickets (also by DM).' },
        comandos: ['support-panel', 'Open ticket about this', 'user', 'sokyo'],
        botones: ['create_ticket', 'reclamar_ticket', 'add_user_', 'close_ticket', 'csat_', 'seleccionar_motivo_ticket', 'modal_abrir_ticket_', 'tkpriv_', 'tkayuda_'],
        tabs: ['tickets-gestion', 'tickets-usuarios', 'tickets-config'], modulos: ['tickets'],
        rutas: [/^\/tickets\//, /^\/mensajes\//, /^\/portal\/tickets\//, R('(tickets|motivos|urgencias|macros)')] },
    { id: 'moderacion', grupo: 'staff', emoji: '⚖️', es: 'Sanciones', en: 'Sanctions',
        frase: { es: 'Banear, expulsar, aislar y avisar, con su historial.', en: 'Ban, kick, timeout and warn, with their history.' },
        comandos: ['ban', 'kick', 'timeout', 'warn', 'sanction', 'unban', 'history', 'Sanction'],
        botones: ['csan'], tabs: ['mod-miembros', 'mod-centro', 'mod-registro', 'mod-tipos'],
        rutas: [/^\/sanciones\/(?!upload)/, /^\/servidor\/baneos\//, R('modlog')], modulos: ['moderacion'] },
    { id: 'automod', grupo: 'staff', emoji: '🤖', es: 'Automod', en: 'Automod',
        frase: { es: 'Borra solo el spam, los enlaces y las palabras prohibidas.', en: 'Removes spam, links and banned words on its own.' },
        tabs: ['mod-automod'], rutas: [R('automod')] },
    { id: 'reportes', grupo: 'staff', emoji: '🚩', es: 'Reportes', en: 'Reports',
        frase: { es: 'Avisar al equipo de un mensaje o de alguien.', en: 'Tell the staff about a message or someone.' },
        comandos: ['report', 'Report message'], botones: ['rep_', 'crep_'], tabs: ['mod-reportes'],
        rutas: [/^\/reportes\//, R('reportes')], modulos: ['reportes'] },
    { id: 'limpiar', grupo: 'staff', emoji: '🧹', es: 'Limpiar mensajes', en: 'Clear messages',
        frase: { es: 'Borrar muchos mensajes de golpe (/limpiar y «Borrar desde aquí»).', en: 'Delete many messages at once (/clear and “Delete from here down”).' },
        comandos: ['clear', 'Delete from here down'] },
    // ---------------- 🚪 Llegada y roles ----------------
    { id: 'verificacion', grupo: 'entrada', emoji: '✅', es: 'Verificación', en: 'Verification',
        frase: { es: 'Botón o captcha para entrar, y las preguntas de entrada.', en: 'Button or captcha to get in, and the entry questions.' },
        botones: ['verif_', 'embudo_', 'entq', 'entv_'], tabs: ['seg-verificacion'],
        // /seguridad/<id>/cierre (cerrar el servidor en un raid) NO: eso nunca se pausa.
        rutas: [R('(verificacion|embudo)'), /^\/seguridad\/[^/]+\/(verificacion|verificaciones|verificar|preguntas|opciones)(\/|$)/, /^\/embudo\//] },
    { id: 'bienvenidas', grupo: 'entrada', emoji: '👋', es: 'Bienvenidas y despedidas', en: 'Welcomes and goodbyes',
        frase: { es: 'El mensaje al entrar y al salir del servidor.', en: 'The message when someone joins or leaves.' },
        tabs: ['prod-bienvenidas'], rutas: [R('bienvenidas'), /^\/bienvenidas\//] },
    { id: 'roles', grupo: 'entrada', emoji: '🎭', es: 'Roles automáticos y paneles de roles', en: 'Auto roles and role panels',
        frase: { es: 'El rol al entrar, los paneles para elegir roles y los colores de nombre.', en: 'The join role, the role panels and the name colours.' },
        botones: ['rp_', 'colnom:'], tabs: ['roles-autorol', 'roles-paneles', 'roles-colores'],
        rutas: [/^\/paneles(?!\/upload)(\/|$)/, R('autoroles'), M('colores')] },
    { id: 'presentaciones', grupo: 'entrada', emoji: '📝', es: 'Presentaciones', en: 'Introductions',
        frase: { es: 'El formulario para presentarse al llegar.', en: 'The form to introduce yourself when you arrive.' },
        botones: ['intro_'], tabs: ['com-presentaciones'], rutas: [/^\/presentaciones\//, R('presentaciones')] },
    { id: 'solicitudes', grupo: 'entrada', emoji: '📋', es: 'Solicitudes', en: 'Applications',
        frase: { es: 'Formularios para pedir entrar al equipo, con su revisión.', en: 'Forms to apply to the staff team, with their review.' },
        botones: ['sol_'], tabs: ['com-solicitudes'], rutas: [M('solicitudes')] },
    // ---------------- 🙋 Participación ----------------
    { id: 'sugerencias', grupo: 'participacion', emoji: '💡', es: 'Sugerencias', en: 'Suggestions',
        frase: { es: 'Ideas de los miembros con votos a favor y en contra.', en: 'Members’ ideas with up and down votes.' },
        botones: ['sug_'], tabs: ['com-sugerencias'], rutas: [/^\/sugerencias\//, R('sugerencias')] },
    { id: 'encuestas', grupo: 'participacion', emoji: '📊', es: 'Encuestas', en: 'Polls',
        frase: { es: 'Votaciones con botones y su resultado.', en: 'Votes with buttons and their result.' },
        botones: ['enc_'], tabs: ['com-encuestas'], rutas: [/^\/encuestas(\/|$)/] },
    { id: 'sorteos', grupo: 'participacion', emoji: '🎁', es: 'Sorteos', en: 'Giveaways',
        frase: { es: 'Sorteos con botón para participar y ganadores al azar.', en: 'Giveaways with a join button and random winners.' },
        botones: ['sorteo_'], tabs: ['com-sorteos'], rutas: [/^\/sorteos(\/|$)/] },
    { id: 'eventos', grupo: 'participacion', emoji: '📅', es: 'Eventos', en: 'Events',
        frase: { es: 'Eventos con aviso a quien se apunta.', en: 'Events with a reminder for whoever signs up.' },
        botones: ['evento_'], tabs: ['com-eventos'], rutas: [/^\/eventos(\/|$)/] },
    { id: 'dinamicas', grupo: 'participacion', emoji: '🎲', es: 'Dinámicas del chat', en: 'Chat activities',
        frase: { es: 'Trivia, contador, palabra secreta, reto y pregunta del día.', en: 'Trivia, counting, secret word, challenge and question of the day.' },
        botones: ['trivia_'], tabs: ['com-dinamicas'], rutas: [R('dinamicas'), /^\/trivia(\/|$)/] },
    // ---------------- 🏘️ Comunidad ----------------
    { id: 'niveles', grupo: 'comunidad', emoji: '📈', es: 'Niveles', en: 'Levels',
        frase: { es: 'XP por escribir y por voz, subidas de nivel y ranking.', en: 'XP for chatting and voice, level-ups and leaderboard.' },
        comandos: ['level', 'ranking', 'xp'], tabs: ['config-niveles'], rutas: [R('niveles')], modulos: ['niveles'] },
    { id: 'cumpleanos', grupo: 'comunidad', emoji: '🎂', es: 'Cumpleaños', en: 'Birthdays',
        frase: { es: 'Felicitar a cada uno el día de su cumpleaños.', en: 'Wish everyone a happy birthday on their day.' },
        comandos: ['birthday'], botones: ['cump_'], tabs: ['com-cumpleanos'], rutas: [M('cumpleanos'), /^\/portal\/cumple(\/|$)/], modulos: ['cumpleanos'] },
    { id: 'confesiones', grupo: 'comunidad', emoji: '🤫', es: 'Confesiones', en: 'Confessions',
        frase: { es: 'Mensajes anónimos con revisión del equipo.', en: 'Anonymous messages with staff review.' },
        comandos: ['confess'], botones: ['conf_ok:', 'conf_rep:', 'conf_editar', 'conf_modal'], tabs: ['com-confesiones'], rutas: [M('confesiones')], modulos: ['confesiones'] },
    { id: 'grupos', grupo: 'comunidad', emoji: '👥', es: 'Buscar grupo', en: 'Find a group',
        frase: { es: 'Buscar gente para jugar, con sala propia.', en: 'Find people to play with, with their own room.' },
        comandos: ['group'], botones: ['grp_'], tabs: ['com-grupos'], rutas: [M('grupos')], modulos: ['grupos'] },
    { id: 'clanes', grupo: 'comunidad', emoji: '🛡️', es: 'Clanes', en: 'Clans',
        frase: { es: 'Equipos que compiten cada semana.', en: 'Teams that compete every week.' },
        comandos: ['clan'], botones: ['cln_'], tabs: ['com-clanes'], rutas: [M('clanes')], modulos: ['clanes'] },
    { id: 'temporadas', grupo: 'comunidad', emoji: '🏆', es: 'Temporadas', en: 'Seasons',
        frase: { es: 'Ranking del mes o de la semana con premios.', en: 'Monthly or weekly leaderboard with prizes.' },
        comandos: ['season'], tabs: ['com-temporadas'], rutas: [M('temporadas')], modulos: ['temporadas'] },
    { id: 'salon', grupo: 'comunidad', emoji: '⭐', es: 'Salón de la fama', en: 'Hall of fame',
        frase: { es: 'Los mensajes con más estrellas, en su canal.', en: 'The messages with the most stars, in their channel.' },
        tabs: ['com-salon'], rutas: [M('salon')] },
    { id: 'ausente', grupo: 'comunidad', emoji: '💤', es: 'Modo ausente', en: 'Away mode',
        frase: { es: 'Avisar de que no estás cuando te mencionan.', en: 'Let people know you’re away when they mention you.' },
        comandos: ['afk'], tabs: ['prod-ausente'], rutas: [M('ausente')], modulos: ['ausente'] },
    { id: 'bromas', grupo: 'comunidad', emoji: '😜', es: 'Bromas de oro', en: 'Gold pranks',
        frase: { es: 'Bromas que se pagan con oro: apodo, payaso, loro…', en: 'Pranks paid with gold: nickname, clown, parrot…' },
        comandos: ['prank'], botones: ['brm_'], tabs: ['com-bromas'], rutas: [M('bromas')], modulos: ['bromas'] },
    { id: 'guardiana', grupo: 'comunidad', emoji: '🐉', es: 'Guardiana del servidor', en: 'Server guardian',
        frase: { es: 'La mascota de todo el servidor, que cuidáis entre todos.', en: 'The whole server’s pet, looked after by everyone.' },
        comandos: ['pet'], botones: ['mas_'], tabs: ['com-mascota'], rutas: [M('mascota')], modulos: ['mascotaServidor'] },
    // ---------------- 🎮 Juegos y economía ----------------
    { id: 'economia', grupo: 'juegos', emoji: '🪙', es: 'Oro, diario y tienda', en: 'Gold, daily and shop',
        frase: { es: 'El diario, los más ricos y la tienda de roles del servidor.', en: 'The daily reward, the richest and the server’s role shop.' },
        comandos: ['daily', 'shop', 'rich'], botones: ['tnd_', 'eco_diario'], tabs: ['com-tienda', 'com-economia'],
        rutas: [R('economia'), M('tienda'), /^\/portal\/(daily|tienda)(\/|$)/], modulos: ['oro'] },
    { id: 'casino', grupo: 'juegos', emoji: '🎰', es: 'Casino', en: 'Casino',
        frase: { es: 'Tragaperras, ruleta, blackjack, póker, bingo y más.', en: 'Slots, roulette, blackjack, poker, bingo and more.' },
        comandos: ['casino'], botones: ['cas_', 'pkr_'], tabs: ['com-casino'], rutas: [M('casino')], modulos: ['casino'] },
    { id: 'cofres', grupo: 'juegos', emoji: '🎁', es: 'Cofres de mascotas', en: 'Pet chests',
        frase: { es: 'Abrir cofres con oro para conseguir mascotas.', en: 'Open chests with gold to get pets.' },
        comandos: ['chest'], botones: ['cof_'], tabs: ['com-compis'], modulos: ['cofres'] },
    { id: 'cartas', grupo: 'juegos', emoji: '🃏', es: 'Cartas y mercado', en: 'Cards and market',
        frase: { es: 'Sobres de cartas, el álbum y el mercado entre miembros.', en: 'Card packs, the album and the members’ market.' },
        comandos: ['card', 'market'], botones: ['crt_', 'mkt_', 'carta:', 'sobre:'], tabs: ['com-compis'], rutas: [M('compis/anime')], modulos: ['cartas'] },
    { id: 'combates', grupo: 'juegos', emoji: '⚔️', es: 'Combates', en: 'Battles',
        frase: { es: 'Retos, torre y jefe semanal con tu mascota.', en: 'Challenges, tower and weekly boss with your pet.' },
        comandos: ['fight'], botones: ['cbt_'], tabs: ['com-casino'], modulos: ['combates'] },
    { id: 'pase', grupo: 'juegos', emoji: '🎟️', es: 'Pase y perfil', en: 'Pass and profile',
        frase: { es: 'El pase de temporada gratis y la tarjeta de jugador.', en: 'The free season pass and the player card.' },
        comandos: ['pass', 'profile'], botones: ['pse:'], modulos: ['pase'] },
    // ---------------- 🐾 Mascotas ----------------
    { id: 'mascotas', grupo: 'mascotas', emoji: '🐾', es: 'Mis mascotas', en: 'My pets',
        frase: { es: 'Cuidar a tus mascotas y mandarlas de expedición.', en: 'Care for your pets and send them on expeditions.' },
        comandos: ['companion', 'petsmenu', 'expedition'], botones: ['cmp', 'expg_', 'exp:', 'acc:', 'comida:', 'int:', 'mj:', 'truco:', 'jugar_'],
        tabs: ['com-compis'], rutas: [M('compis')], modulos: ['mascotas'] },
    { id: 'granja', grupo: 'mascotas', emoji: '🏡', es: 'Granja, casa y guardería', en: 'Farm, house and nursery',
        frase: { es: 'La granja que da oro, la casa de mascotas y los huevos.', en: 'The farm that makes gold, the pet house and the eggs.' },
        comandos: ['farm', 'house', 'nursery'], botones: ['grj:', 'casa_', 'grd_'], tabs: ['com-compis'] },
    { id: 'reiniciarMascotas', grupo: 'mascotas', emoji: '🔄', es: 'Reiniciar mascotas', en: 'Reset pets',
        frase: { es: 'Empezar de cero con las mascotas (con copia para deshacer).', en: 'Start over with your pets (with a copy to undo).' },
        comandos: ['petsreset'], botones: ['rmc:'], tabs: ['com-compis'], rutas: [M('compis/reinicio')] },
    // ---------------- 🎵 Música y voz ----------------
    { id: 'musica', grupo: 'musica', emoji: '🎵', es: 'Música', en: 'Music',
        frase: { es: 'Poner música en un canal de voz, colas y playlists.', en: 'Play music in a voice channel, queues and playlists.' },
        comandos: ['play', 'queue', 'nowplaying', 'skip', 'lyrics', 'pause', 'resume', 'stop', 'volume', 'filter', '247'],
        botones: ['music_', 'cola:'], tabs: ['musica'],
        rutas: [R('musica'), /^\/portal\/(musica|playlists|spotify)(\/|$)/, /^\/musica\//], modulos: ['musica'] },
    { id: 'vozTemporal', grupo: 'musica', emoji: '🎙️', es: 'Salas de voz temporales', en: 'Temporary voice rooms',
        frase: { es: 'Entrar en un canal crea tu propia sala de voz.', en: 'Joining a channel creates your own voice room.' },
        botones: ['vt:', 'vt_'], tabs: ['voz-temporal'], rutas: [R('voztemporal')] },
    { id: 'voz', grupo: 'musica', emoji: '🗣️', es: 'Bot que habla', en: 'Talking bot',
        frase: { es: 'Lee en voz alta lo que se escribe en el chat de una llamada, con bots ayudantes para varias llamadas.', en: 'Reads aloud what people write in a call’s chat, with helper bots for several calls.' },
        comandos: ['voice'], tabs: ['voz-hablada'], rutas: [M('voz')], modulos: ['voz'] },
    // ---------------- 🚀 Crecimiento ----------------
    { id: 'invitaciones', grupo: 'crecimiento', emoji: '📨', es: 'Invitaciones', en: 'Invites',
        frase: { es: 'Quién invita a quién y sus premios.', en: 'Who invites whom and their rewards.' },
        comandos: ['invites'], tabs: ['crec-invitaciones'], rutas: [M('invitaciones')], modulos: ['invitaciones'] },
    { id: 'votos', grupo: 'crecimiento', emoji: '🗳️', es: 'Votos', en: 'Votes',
        frase: { es: 'Votar por el bot con premio y recordatorio.', en: 'Vote for the bot with a reward and a reminder.' },
        comandos: ['vote'], tabs: ['crec-votos'], rutas: [M('votos'), R('crecimiento/votos')], modulos: ['votos'] },
    { id: 'liga', grupo: 'crecimiento', emoji: '🏅', es: 'Liga Sokyo', en: 'Sokyo League',
        frase: { es: 'Los servidores compiten cada mes con su guardiana.', en: 'Servers compete every month with their guardian.' },
        comandos: ['league'], botones: ['liga_'], tabs: ['crec-liga'], rutas: [M('liga')], modulos: ['liga'] },
    { id: 'referidos', grupo: 'crecimiento', emoji: '🤝', es: 'Recomendar Sokyo', en: 'Recommend Sokyo',
        frase: { es: 'Premios por traer Sokyo a otros servidores.', en: 'Rewards for bringing Sokyo to other servers.' },
        comandos: ['referrals'], modulos: ['referidos'] },
    { id: 'bump', grupo: 'crecimiento', emoji: '⏫', es: 'Recordatorio de bump', en: 'Bump reminder',
        frase: { es: 'Avisa cuando toca hacer /bump en DISBOARD.', en: 'Reminds you when it’s time to /bump on DISBOARD.' },
        tabs: ['crec-bump'], rutas: [M('bump'), R('crecimiento/bump')] },
    { id: 'directos', grupo: 'crecimiento', emoji: '📡', es: 'Directos y publicaciones', en: 'Streams and posts',
        frase: { es: 'Avisos de Twitch, YouTube, Kick, Reddit y RSS.', en: 'Alerts from Twitch, YouTube, Kick, Reddit and RSS.' },
        tabs: ['crec-directos'], rutas: [M('directos')] },
    { id: 'contadores', grupo: 'crecimiento', emoji: '🔢', es: 'Contadores en canales', en: 'Channel counters',
        frase: { es: 'Canales que enseñan cuántos sois.', en: 'Channels that show how many you are.' },
        tabs: ['crec-contadores'], rutas: [M('contadores')] },
    { id: 'red', grupo: 'crecimiento', emoji: '🌐', es: 'Red Sokyo', en: 'Sokyo Network',
        frase: { es: 'Promoción entre servidores que usan Sokyo.', en: 'Cross-promotion between servers using Sokyo.' },
        tabs: ['crec-red'], rutas: [M('red')] },
    { id: 'paginaPublica', grupo: 'crecimiento', emoji: '🌍', es: 'Página pública', en: 'Public page',
        frase: { es: 'La web del servidor en el directorio de Sokyo.', en: 'The server’s page in the Sokyo directory.' },
        tabs: ['crec-pagina'], rutas: [M('pagina')] },
    // ---------------- 📢 Mensajes ----------------
    { id: 'anuncios', grupo: 'mensajes', emoji: '📣', es: 'Anuncios programados', en: 'Scheduled announcements',
        frase: { es: 'Mensajes que salen solos a su hora.', en: 'Messages that go out on their own at their time.' },
        tabs: ['prod-anuncios'], rutas: [/^\/anuncios(?!\/presets)(\/|$)/] },
    { id: 'autorespuestas', grupo: 'mensajes', emoji: '💬', es: 'Auto-respuestas', en: 'Auto-replies',
        frase: { es: 'Respuestas automáticas a palabras clave.', en: 'Automatic replies to keywords.' },
        tabs: ['prod-autorespuestas'], rutas: [R('autorespuestas')] },
    { id: 'fijos', grupo: 'mensajes', emoji: '📌', es: 'Mensajes fijos', en: 'Sticky messages',
        frase: { es: 'Un mensaje que siempre queda abajo del canal.', en: 'A message that always stays at the bottom of the channel.' },
        tabs: ['prod-fijos'], rutas: [M('fijos')] },
    { id: 'recordatorios', grupo: 'mensajes', emoji: '⏰', es: 'Recordatorios', en: 'Reminders',
        frase: { es: '/recordar: el bot te avisa a la hora que digas.', en: '/remind: the bot pings you when you say.' },
        comandos: ['remind', 'reminders'], botones: ['rec_'] },
];

// Lo que NO se puede pausar (lo básico del bot y del panel): así nadie se queda sin /menu, sin configurar ni sin
// poder volver a encender algo. El test exige que todo comando y sección esté en una función o aquí.
const NUCLEO_COMANDOS = new Set([
    'menu', 'start', 'help', 'account', 'preferences', 'Translate', 'invite', 'premium', 'configure', 'ping', 'activity',
    'role', 'emoji', 'sticker', 'language', 'setup', 'quicksetup', 'system', 'account-panel', 'View profile', 'owner',
    'games', 'pets', 'community', // las puertas: cada parte de dentro va con su función
    'sokyolanguage', 'accountpanel', // los «!» de idioma y del panel de cuenta
]);
// Prefijos de botón y menú de lo básico: la presentación fija de Sokyo (es ayuda, como /ayuda).
const NUCLEO_BOTONES = new Set(['ayuda:', 'sokyopres:', 'menu:']);
const NUCLEO_TABS = new Set([
    'com-micuenta', 'prod-crear', 'prod-embeds', 'roles-gestion', 'datos-analitica', 'datos-resumen', 'datos-uso', 'datos-staff',
    'logs-todos', 'config-diagnostico', 'config-canales', 'config-expresiones', 'config-acceso', 'config-perfil-bot', 'config-textos',
    'config-cambios', 'seg-backup', 'cuenta-plan', 'config-app', 'owner-subs', 'owner-soporte', 'owner-entrada', 'owner-funciones', 'owner-voces',
]);

const POR_ID = new Map(FUNCIONES.map((f) => [f.id, f]));
const POR_COMANDO = new Map();
for (const f of FUNCIONES) for (const c of f.comandos || []) POR_COMANDO.set(c, f.id);
// Prefijos de botón, del más largo al más corto (así «conf_ok:» gana a uno más general).
const PREFIJOS = FUNCIONES.flatMap((f) => (f.botones || []).map((p) => [p, f.id])).sort((a, b) => b[0].length - a[0].length);
// Rutas, de la más concreta a la más general (compis/reinicio antes que compis).
const RUTAS = FUNCIONES.flatMap((f) => (f.rutas || []).map((re) => [re, f.id])).sort((a, b) => b[0].source.length - a[0].source.length);
const DE_MODULO = new Map();
for (const f of FUNCIONES) for (const m of f.modulos || []) DE_MODULO.set(m, f.id);

const funcion = (id) => POR_ID.get(id) || null;
const nombre = (f, idioma) => (f ? t(idioma, f.es, f.en) : '');

// ---------------------------------------------------------------------------
// Estado: caché en memoria con refresco desde Mongo
// ---------------------------------------------------------------------------
let estados = new Map(); // id → { estado, motivo, porId, porNombre, fecha }
let ultimaCarga = 0;     // última vez que la BD contestó bien
let modelo = null;       // models/InterruptorFuncion.js (se puede cambiar en los tests)
let temporizador = null;
const Modelo = () => modelo || (modelo = require('../models/InterruptorFuncion.js'));

// Lee todos los interruptores de la BD. Si falla, se queda con lo último bueno (si es reciente). Devuelve true si leyó.
async function cargar() {
    try {
        const docs = await Modelo().find({}).select('funcion estado motivo porId porNombre fecha').lean();
        const nuevo = new Map();
        for (const d of docs || []) {
            if (!POR_ID.has(d.funcion) || !ESTADOS.includes(d.estado) || d.estado === 'activa') continue;
            nuevo.set(d.funcion, { estado: d.estado, motivo: d.motivo || '', porId: d.porId || null, porNombre: d.porNombre || null, fecha: d.fecha || null });
        }
        estados = nuevo;
        ultimaCarga = Date.now();
        return true;
    } catch (e) {
        console.warn('Interruptores de funciones (se quedan como estaban):', e.message);
        return false;
    }
}
// Arranca el refresco (cada 10 s). Lo llama events/ready.js y la API; llamarlo dos veces no hace nada.
function iniciar() {
    if (temporizador) return;
    cargar().catch(() => {});
    temporizador = setInterval(() => { cargar().catch(() => {}); }, REFRESCO_MS);
    temporizador.unref?.();
}

// Estado guardado de una función: 'activa' | 'pruebas' | 'apagada'. Sin datos, o con la BD caída hace rato: 'activa'.
function estadoDe(id) {
    if (!ultimaCarga || Date.now() - ultimaCarga > CADUCA_MS) return 'activa';
    return estados.get(id)?.estado || 'activa';
}
// ¿Funciona esta función en este servidor? (síncrono: sirve en cualquier parte). Función desconocida o null: sí.
function activa(id, guildId) {
    if (!id || !POR_ID.has(id)) return true;
    const e = estadoDe(id);
    if (e === 'apagada') return false;
    if (e === 'pruebas') return esPruebas(guildId);
    return true;
}
const pausada = (id, guildId) => !activa(id, guildId);
// Las funciones en pausa en un servidor (para el panel): [{ id, estado, motivo }].
function pausadasEn(guildId) {
    return FUNCIONES.filter((f) => pausada(f.id, guildId)).map((f) => ({ id: f.id, estado: estadoDe(f.id), motivo: estados.get(f.id)?.motivo || '' }));
}

// ---------------------------------------------------------------------------
// ¿De qué función es…?
// ---------------------------------------------------------------------------
const deComando = (nombreCmd) => POR_COMANDO.get(nombreCmd) || null;
function deCustomId(customId) {
    const id = String(customId || '');
    return PREFIJOS.find(([p]) => id.startsWith(p))?.[1] || null;
}
const deModulo = (modId) => DE_MODULO.get(modId) || null;
function deTab(tab) { return FUNCIONES.filter((f) => (f.tabs || []).includes(tab)).map((f) => f.id); }
// Función de una ruta de la API que guarda (método y ruta, con o sin /api).
function deRuta(metodo, ruta) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(metodo || '').toUpperCase())) return null;
    const p = String(ruta || '').replace(/^\/api(?=\/)/i, '').toLowerCase();
    if (/^\/owner\//.test(p)) return null; // lo de los propietarios nunca se bloquea
    return RUTAS.find(([re]) => re.test(p))?.[1] || null;
}
// Función de una interacción de Discord: comando (también lo de dentro de las puertas jugar, mascotas y comunidad) o botón.
function deInteraccion(interaction) {
    try {
        if (interaction.isChatInputCommand?.() || interaction.isAutocomplete?.()) {
            const n = interaction.commandName;
            const P = require('./puertas.js');
            const puerta = Object.entries(P.PUERTAS).find(([, x]) => x.en === n)?.[0];
            if (puerta) {
                const elegido = interaction.options.getSubcommandGroup(false) || interaction.options.getSubcommand(false);
                const parte = P.partesDe(puerta).find((p) => p.nombre === elegido);
                return parte ? deComando(parte.cmd) : null;
            }
            return deComando(n);
        }
        if (interaction.isUserContextMenuCommand?.() || interaction.isMessageContextMenuCommand?.()) return deComando(interaction.commandName);
        if (interaction.customId) return deCustomId(interaction.customId);
    } catch (_) { /* si algo no cuadra, no se bloquea nada */ }
    return null;
}

// ---------------------------------------------------------------------------
// Avisos
// ---------------------------------------------------------------------------
function textoPausa(id, idioma) {
    const f = funcion(id);
    const n = f ? `${f.emoji} **${nombre(f, idioma)}**` : t(idioma, 'Esta función', 'This feature');
    return t(idioma, `⏸️ ${n} está en pausa por mantenimiento; vuelve pronto. Tus datos siguen guardados.`,
        `⏸️ ${n} is paused for maintenance; it’ll be back soon. Your data is still saved.`);
}
// Texto fijo (utils/erroresApi.js lo traduce); el panel pone el nombre de la función con `funcion`.
const errorApi = (id) => ({ error: 'Esta función está en pausa por mantenimiento: ahora no se puede guardar. Vuelve a intentarlo más tarde; no se ha perdido nada.', codigo: 'funcion-pausada', funcion: id });

// Si la interacción es de una función en pausa en ese servidor, contesta el aviso (solo lo ve quien la usa) y
// devuelve true. Lo llama events/interactionCreate.js antes de nada.
// Por privado no hay servidor: algunos botones lo llevan dentro (embudo_inicio:<servidor>, tkpriv_abrir:<servidor>).
function servidorDe(interaction) {
    if (interaction.guildId) return interaction.guildId;
    const m = String(interaction.customId || '').match(/^(?:embudo_|tkpriv_)[a-z]+:(\d{17,20})/);
    return m ? m[1] : null;
}
async function bloquearInteraccion(interaction, cfg = null) {
    const id = deInteraccion(interaction);
    if (!id || activa(id, servidorDe(interaction))) return false;
    if (interaction.isAutocomplete?.()) { await interaction.respond([]).catch(() => {}); return true; }
    const idioma = await require('./preferencias.js').idiomaInteraccion(interaction, cfg).catch(() => 'es');
    const contenido = textoPausa(id, idioma);
    if (interaction.replied || interaction.deferred) await interaction.followUp({ content: contenido, flags: 64 }).catch(() => {});
    else await interaction.reply({ content: contenido, flags: 64 }).catch(() => {});
    return true;
}
// Lo mismo para los «!comando». Devuelve true si estaba en pausa (y ya se ha avisado).
async function bloquearMensaje(message, command, cfg = null) {
    const id = deComando(command?.name);
    if (!id || activa(id, message.guildId)) return false;
    const idioma = await require('./preferencias.js').idiomaMiembro(message.author.id, { cfg }).catch(() => cfg);
    await message.reply({ content: textoPausa(id, idioma), allowedMentions: { repliedUser: false } }).catch(() => {});
    return true;
}

// Middleware de la API: las rutas que guardan de una función en pausa en ese servidor dan 423 con un texto claro.
// `resolver(req)` (opcional, lo pone api/server.js): servidores del recurso cuando la petición no lo dice (un sorteo por
// su id, un ticket por su canal). Solo hace falta con «solo pruebas»: apagada vale para todos.
function middlewareApi({ resolver = null } = {}) {
    return async (req, res, next) => {
        const id = deRuta(req.method, req.path);
        if (!id) return next();
        const AR = require('./areasRutas.js');
        let servidores = AR.servidoresDeRuta(req).todos;
        if (!servidores.length && resolver && estadoDe(id) === 'pruebas') servidores = (await Promise.resolve(resolver(req)).catch(() => [])) || [];
        // Sin servidor en la petición (p. ej. editar un sorteo por su id): solo se frena si está apagada del todo.
        const ok = servidores.length ? servidores.every((g) => activa(id, g)) : estadoDe(id) !== 'apagada';
        if (ok) return next();
        return res.status(423).json(errorApi(id));
    };
}

// ---------------------------------------------------------------------------
// Cambiar (solo propietarios: lo comprueban la API y /propietario)
// ---------------------------------------------------------------------------
async function cambiar(id, estado, { motivo = '', porId = null, porNombre = null } = {}) {
    if (!POR_ID.has(id)) throw new Error('Función desconocida');
    if (!ESTADOS.includes(estado)) throw new Error('Estado no válido');
    const limpio = String(motivo || '').trim().slice(0, 300);
    const fecha = new Date();
    const cambio = { estado, motivo: limpio, porId, porNombre, fecha };
    await Modelo().updateOne(
        { funcion: id },
        { $set: { estado, motivo: limpio, porId, porNombre, fecha }, $push: { historial: { $each: [cambio], $position: 0, $slice: MAX_HISTORIAL } } },
        { upsert: true },
    );
    // Al momento en este proceso (los demás lo ven en el próximo refresco).
    const nuevo = new Map(estados);
    if (estado === 'activa') nuevo.delete(id); else nuevo.set(id, { estado, motivo: limpio, porId, porNombre, fecha });
    estados = nuevo;
    if (!ultimaCarga) ultimaCarga = Date.now();
    return cambio;
}
// Todas las funciones con su estado y su historial (para el panel del propietario).
async function listaCompleta() {
    const docs = await Modelo().find({}).lean().catch(() => []);
    const porFuncion = new Map((docs || []).map((d) => [d.funcion, d]));
    return FUNCIONES.map((f) => {
        const d = porFuncion.get(f.id);
        return {
            id: f.id, grupo: f.grupo, emoji: f.emoji, es: f.es, en: f.en, frase: f.frase, tabs: f.tabs || [],
            estado: d && ESTADOS.includes(d.estado) ? d.estado : 'activa', motivo: d?.motivo || '',
            porNombre: d?.porNombre || null, fecha: d?.fecha || null,
            historial: (d?.historial || []).slice(0, MAX_HISTORIAL).map((h) => ({ estado: h.estado, motivo: h.motivo || '', porNombre: h.porNombre || null, fecha: h.fecha })),
        };
    });
}

// Solo para los tests.
function _probar({ modelo: m, estados: e, ultimaCarga: u } = {}) {
    if (m !== undefined) modelo = m;
    if (e !== undefined) estados = new Map(Object.entries(e).map(([k, v]) => [k, typeof v === 'string' ? { estado: v, motivo: '' } : v]));
    if (u !== undefined) ultimaCarga = u;
}

module.exports = {
    ESTADOS, GRUPOS, FUNCIONES, NUCLEO_COMANDOS, NUCLEO_BOTONES, NUCLEO_TABS, REFRESCO_MS, CADUCA_MS,
    funcion, nombre, cargar, iniciar, estadoDe, activa, pausada, pausadasEn,
    deComando, deCustomId, deModulo, deTab, deRuta, deInteraccion, servidorDe,
    textoPausa, errorApi, bloquearInteraccion, bloquearMensaje, middlewareApi, cambiar, listaCompleta, _probar,
};
