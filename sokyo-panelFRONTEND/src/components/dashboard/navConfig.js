// Estructura de navegación del panel (solo estructura, iconos y palabras clave).
// Los TEXTOS salen de i18n: dashboard.nav.sections.<id>, dashboard.nav.groups.<id>,
// dashboard.nav.groupDesc.<id>, dashboard.nav.items.<tab> y dashboard.meta.<key>.
// Cada `tab` coincide con los valores de activeTab (y con la URL #dashboard/<tab>).
//
// Orden pensado para que nadie se pierda: primero lo del día a día (tickets y
// moderación), luego todo lo que hace la comunidad (llegada, roles, actividades,
// crecimiento, música, mensajes) y al final la administración (datos y ajustes).
//
// `area` = el área de permisos de "Acceso y permisos" que da acceso a ese ítem
// (las mismas claves que el backend: api/server.js → AREAS). Sin `area`, lo ve
// todo el staff. `kw` = sinónimos para el buscador (español e inglés).
import {
  Ticket, Inbox, Users, SlidersHorizontal, ShieldAlert, Gavel, Bot, Flag, History, ListChecks,
  DoorOpen, UserCheck, Sparkles, UserPlus, UsersRound, UserCog, MousePointerClick,
  PartyPopper, TrendingUp, Gift, CalendarDays, BarChart2, Lightbulb, ClipboardList, Gamepad2,
  Rocket, Send, ChevronsUp, Globe2, Radio, Music, Mic2, Megaphone, LayoutTemplate, MessagesSquare,
  BarChart3, Mail, ScrollText, Settings, FolderTree, Smile, KeyRound, Type, DatabaseBackup, Crown, Smartphone, CircleUserRound,
  Stethoscope, FileClock, Cake, ClipboardCheck, Star, Shield, MessageSquareHeart, Moon, Pin, Hash, Dices,
  Vote, Handshake, Trophy, Award, Laugh, PawPrint, Medal, Coins, Heart, LifeBuoy,
  ShoppingBag, Palette, ToggleRight, Volume2,
} from 'lucide-react';
import { getStaffSession } from '../../lib/api';

export const navSections = [
  { id: 'diario', groups: ['tickets', 'moderacion'] },
  { id: 'comunidad', groups: ['entrada', 'roles', 'participacion', 'comunidad', 'diversion', 'crecimiento', 'musica', 'mensajes'] },
  { id: 'admin', groups: ['datos', 'config', 'propietario'] },
];

export const navGroups = [
  {
    id: 'tickets',
    icon: Ticket,
    color: '#60a5fa',
    items: [
      { tab: 'tickets-gestion', icon: Inbox, area: 'tickets', kw: 'tickets soporte bandeja chat responder ayuda support inbox reply' },
      { tab: 'tickets-usuarios', icon: Users, area: 'tickets', kw: 'usuarios clientes valoraciones csat satisfaccion users customers ratings' },
      { tab: 'tickets-config', icon: SlidersHorizontal, area: 'tickets', kw: 'panel de tickets categorias urgencias sla respuestas rapidas cierre transcripcion ticket settings categories priority' },
    ],
  },
  {
    id: 'moderacion',
    icon: ShieldAlert,
    color: '#f87171',
    items: [
      { tab: 'mod-miembros', icon: Users, area: 'moderacion', kw: 'miembros usuarios lista todos gente banear ban expulsar kick aislar timeout desbanear unban baneados members users people' },
      { tab: 'mod-centro', icon: Gavel, area: 'moderacion', kw: 'sancionar ban expulsar kick aislar timeout mute avisar warn buscar usuario punish' },
      { tab: 'mod-automod', icon: Bot, area: 'moderacion', kw: 'automod filtro palabras prohibidas enlaces spam menciones mayusculas insultos ia filter links' },
      { tab: 'mod-reportes', icon: Flag, area: 'moderacion', kw: 'reportes denuncias quejas report' },
      { tab: 'mod-registro', icon: History, area: 'moderacion', kw: 'historial sanciones registro auditoria bans revocar history log' },
      { tab: 'mod-tipos', icon: ListChecks, area: 'moderacion', kw: 'tipos de sancion plantillas duracion sanction types' },
    ],
  },
  {
    id: 'entrada',
    icon: DoorOpen,
    color: '#34d399',
    items: [
      { tab: 'seg-verificacion', icon: UserCheck, area: 'entrada', kw: 'verificacion captcha antibots raid nuevos verify verification' },
      { tab: 'prod-bienvenidas', icon: Sparkles, area: 'entrada', kw: 'bienvenida despedida welcome goodbye mensaje de entrada imagen' },
      { tab: 'roles-autorol', icon: UserPlus, area: 'entrada', kw: 'autorol rol automatico al entrar autorole join role' },
    ],
  },
  {
    id: 'roles',
    icon: UsersRound,
    color: '#a78bfa',
    items: [
      { tab: 'roles-gestion', icon: UserCog, area: 'roles', kw: 'roles permisos crear rol colores asignar quitar roles permissions' },
      { tab: 'roles-paneles', icon: MousePointerClick, area: 'roles', kw: 'paneles de roles reaccion botones menu autoasignar self roles reaction roles' },
      { tab: 'roles-colores', icon: Palette, area: 'roles', kw: 'colores de nombre color del nombre colorear nick nombre de color boton name colour color roles colour picker' },
    ],
  },
  {
    // 2.7.7: lo que pide la opinión o la participación de los miembros, junto (antes repartido en Comunidad).
    id: 'participacion',
    icon: Lightbulb,
    color: '#facc15',
    items: [
      { tab: 'com-sugerencias', icon: Lightbulb, area: 'comunidad', kw: 'sugerencias ideas votos suggestions' },
      { tab: 'com-encuestas', icon: BarChart2, area: 'comunidad', kw: 'encuestas votaciones polls vote' },
      { tab: 'com-sorteos', icon: Gift, area: 'comunidad', kw: 'sorteos giveaway premios ganadores' },
      { tab: 'com-eventos', icon: CalendarDays, area: 'comunidad', kw: 'eventos calendario quedadas recordatorio events' },
      { tab: 'com-solicitudes', icon: ClipboardCheck, area: 'roles', kw: 'solicitudes postulaciones formulario entrar al staff moderador candidatos aplicar applications apply staff form' },
    ],
  },
  {
    id: 'comunidad',
    icon: PartyPopper,
    color: '#f472b6',
    items: [
      { tab: 'com-micuenta', icon: CircleUserRound, area: 'config', kw: 'mi cuenta portal web de usuarios miembros boton abrir mi cuenta acceso /cuenta panel de usuario my account members portal button presentacion de sokyo presentar el bot que hace ayuda introduction meet sokyo help', sub: 'conocerse' },
      { tab: 'com-presentaciones', icon: ClipboardList, area: 'comunidad', kw: 'presentaciones formulario conocerse introductions', sub: 'conocerse' },
      { tab: 'com-cumpleanos', icon: Cake, area: 'comunidad', kw: 'cumpleanos cumple felicitar fecha nacimiento birthday birthdays', sub: 'conocerse' },
      { tab: 'com-confesiones', icon: MessageSquareHeart, area: 'comunidad', kw: 'confesiones anonimo anonimas secretos confess confessions anonymous', sub: 'conocerse' },
      { tab: 'com-grupos', icon: Users, area: 'comunidad', kw: 'buscar grupo jugar partida equipo gente lfg looking for group party', sub: 'juntos' },
      { tab: 'com-clanes', icon: Shield, area: 'comunidad', kw: 'clanes clan equipos competicion semanal puntos ranking teams', sub: 'juntos' },
      { tab: 'config-niveles', icon: TrendingUp, area: 'entrada', kw: 'niveles xp experiencia ranking rango tarjeta subir de nivel levels leaderboard rank', sub: 'competir' },
      { tab: 'com-temporadas', icon: Trophy, area: 'comunidad', kw: 'temporadas temporada ranking mensual semanal premios podio campeon season leaderboard monthly', sub: 'competir' },
      { tab: 'com-salon', icon: Star, area: 'comunidad', kw: 'salon de la fama estrellas destacados mejores mensajes starboard hall of fame', sub: 'competir' },
    ],
  },
  {
    id: 'diversion',
    icon: Dices,
    color: '#fb923c',
    items: [
      { tab: 'com-dinamicas', icon: Gamepad2, area: 'comunidad', kw: 'dinamicas juegos trivia reto diario racha minijuegos games' },
      { tab: 'com-mascota', icon: PawPrint, area: 'comunidad', kw: 'mascota pet tamagotchi huevo dragon zorro cuidar alimentar oro combates criatura egg creature feed' },
      { tab: 'com-compis', icon: Heart, area: 'comunidad', kw: 'compañeros compi companion tamagotchi personajes anime cuidar expediciones misiones racha coleccion cofres fotos propios characters care expeditions missions streak reiniciar empezar de cero temporada nueva deshacer reset start over new season undo' },
      { tab: 'com-casino', icon: Coins, area: 'comunidad', kw: 'casino tragaperras slots ruleta roulette blackjack crash minas mines apuestas gambling bote jackpot cofres lootbox mascotas carrera duelo coinflip moneda' },
      { tab: 'com-tienda', icon: ShoppingBag, area: 'roles', kw: 'tienda shop roles colores comprar oro vender vip titulo colour color buy sell' },
      { tab: 'com-economia', icon: Coins, area: 'comunidad', kw: 'economia economy oro gold resumen juegos casino cofres ricos top circulacion' },
      { tab: 'com-bromas', icon: Laugh, area: 'comunidad', kw: 'bromas broma apodo payaso loro reaccion escudo oro gastar pranks prank nickname clown parrot shield gold' },
    ],
  },
  {
    id: 'crecimiento',
    icon: Rocket,
    color: '#fbbf24',
    items: [
      { tab: 'crec-invitaciones', icon: Send, area: 'crecimiento', kw: 'invitaciones invites quien invito recompensas invitar' },
      { tab: 'crec-bump', icon: ChevronsUp, area: 'crecimiento', kw: 'bump disboard recordatorio' },
      { tab: 'crec-pagina', icon: Globe2, area: 'crecimiento', kw: 'pagina publica web directorio servidores landing public page' },
      { tab: 'crec-directos', icon: Radio, area: 'crecimiento', kw: 'directos twitch youtube kick reddit rss noticias blog streams videos alertas live feed' },
      { tab: 'crec-contadores', icon: Hash, area: 'crecimiento', kw: 'contadores estadisticas canal nombre miembros cuantos somos counter stats channel member count' },
      { tab: 'crec-votos', icon: Vote, area: 'crecimiento', kw: 'votos votar top.gg topgg lista de bots recompensa vote votes bot list' },
      { tab: 'crec-red', icon: Handshake, area: 'crecimiento', kw: 'red sokyo alianzas partners promocion otros servidores network partnership cross promotion' },
      { tab: 'crec-liga', icon: Medal, area: 'crecimiento', kw: 'liga sokyo clasificacion ranking servidores divisiones impulsar combates podio destacado league ranking divisions boost battles podium' },
    ],
  },
  {
    id: 'musica',
    icon: Music,
    color: '#ec4899',
    items: [
      { tab: 'musica', icon: Music, area: 'musica', kw: 'musica reproductor canciones dj cola spotify youtube music player' },
      { tab: 'voz-temporal', icon: Mic2, area: 'musica', kw: 'voz temporal salas privadas canales de voz crear sala temp voice' },
      { tab: 'voz-hablada', icon: Volume2, area: 'musica', kw: 'bot que habla texto a voz leer mensajes en voz alta llamada tts lector narrador talking bot text to speech read aloud call' },
    ],
  },
  {
    id: 'mensajes',
    icon: Megaphone,
    color: '#22d3ee',
    items: [
      { tab: 'prod-crear', icon: Sparkles, area: 'mensajes', kw: 'crear mensaje nuevo publicar escribir enviar plantilla create message post new' },
      { tab: 'prod-anuncios', icon: Megaphone, area: 'mensajes', kw: 'anuncios programados repetir publicar announcements schedule' },
      { tab: 'prod-embeds', icon: LayoutTemplate, area: 'mensajes', kw: 'embeds creador de mensajes plantillas embed builder' },
      { tab: 'prod-autorespuestas', icon: MessagesSquare, area: 'mensajes', kw: 'auto respuestas faq respuestas automaticas palabras clave autoresponder' },
      { tab: 'prod-fijos', icon: Pin, area: 'mensajes', kw: 'mensaje fijo abajo siempre visible normas pegado sticky pinned message' },
      { tab: 'prod-ausente', icon: Moon, area: 'mensajes', kw: 'ausente afk fuera no estoy mencion traducir traductor idioma translate away' },
    ],
  },
  {
    id: 'datos',
    icon: BarChart3,
    color: '#818cf8',
    items: [
      { tab: 'datos-analitica', icon: BarChart3, area: 'datos', premium: true, kw: 'analitica estadisticas graficas metricas analytics stats' },
      { tab: 'datos-resumen', icon: Mail, area: 'datos', premium: true, kw: 'resumen diario parte informe md daily report' },
      { tab: 'datos-uso', icon: BarChart3, area: 'datos', kw: 'uso funciones estadisticas comandos que se usa no lo entiendo ayuda usage features stats commands' },
      { tab: 'datos-staff', icon: Award, area: 'datos', kw: 'actividad staff equipo moderadores ranking tickets atendidos tiempo respuesta valoracion sanciones staff activity team leaderboard' },
      { tab: 'logs-todos', icon: ScrollText, area: 'logs', kw: 'logs registro eventos mensajes borrados editados entradas salidas auditoria audit' },
    ],
  },
  {
    id: 'config',
    icon: Settings,
    color: '#94a3b8',
    items: [
      { tab: 'config-diagnostico', icon: Stethoscope, kw: 'diagnostico por que no funciona no va error fallo problema permisos arreglar ayuda roto troubleshoot not working broken fix diagnose' },
      { tab: 'config-canales', icon: FolderTree, area: 'config', kw: 'canales categorias crear canal voz texto foro channels categories' },
      { tab: 'config-expresiones', icon: Smile, area: 'config', kw: 'emojis stickers expresiones' },
      { tab: 'config-acceso', icon: KeyRound, area: 'config', kw: 'acceso permisos staff quien entra al panel roles del panel access permissions' },
      { tab: 'config-perfil-bot', icon: Palette, area: 'config', soloOwner: true, kw: 'perfil del bot foto avatar banner descripcion bio apodo nombre marca blanca personalizar bot profile picture avatar banner bio nickname branding white label' },
      { tab: 'config-textos', icon: Type, area: 'config', kw: 'comandos prefijo idioma textos marca blanca commands prefix language' },
      { tab: 'config-cambios', icon: FileClock, area: 'config', kw: 'historial de cambios quien cambio deshacer volver atras restaurar como estaba auditoria change history undo revert who changed' },
      { tab: 'seg-backup', icon: DatabaseBackup, area: 'config', premium: true, kw: 'copia de seguridad backup exportar importar' },
      { tab: 'cuenta-plan', icon: Crown, area: 'cuenta', kw: 'plan premium pro suscripcion pagar factura precio billing subscription' },
      { tab: 'config-app', icon: Smartphone, kw: 'app movil android apk iphone ipad ios descargar instalar telefono celular mobile phone download install' },
    ],
  },
  {
    // SOLO PROPIETARIOS DEL BOT (OWNER_IDS). El menú lo oculta a los demás.
    id: 'propietario',
    icon: Crown,
    color: '#f59e0b',
    owner: true,
    items: [
      { tab: 'owner-subs', icon: Crown, kw: 'suscripciones servidores propietario owner' },
      { tab: 'owner-soporte', icon: LifeBuoy, kw: 'soporte acceso clave token api configuracion servidores revisar propietario owner support access key' },
      { tab: 'owner-entrada', icon: MessageSquareHeart, kw: 'mensaje de entrada bienvenida al entrar el bot servidor nuevo onboarding propietario owner entry message welcome join' },
      { tab: 'owner-voces', icon: Bot, kw: 'bots ayudantes de voz texto a voz varias llamadas token aplicacion discord propietario owner helper bots voice tts' },
      { tab: 'owner-funciones', icon: ToggleRight, kw: 'interruptores funciones pausar apagar desactivar activar mantenimiento quitar probar servidores de prueba propietario owner feature switches flags pause disable enable maintenance kill switch' },
    ],
  },
];

// Pestañas que comparten la entrada de otra en el menú (los filtros del registro).
const ALIAS = { 'seg-reportes': 'mod-reportes' };
export const tabDeMenu = (tab) => (tab && tab.startsWith('logs-') ? 'logs-todos' : (ALIAS[tab] || tab));

// Grupo e ítem del menú de una pestaña (para la ruta "Grupo › Sección").
export function ubicacion(tab) {
  const t = tabDeMenu(tab);
  for (const g of navGroups) {
    const item = g.items.find((it) => it.tab === t);
    if (item) return { group: g, item };
  }
  return null;
}

// ¿Existe esta sección? (PRB-0071: una dirección con una sección inventada enseñaba las claves de
// los textos en crudo.) Inicio y el Centro de funciones no están en el menú.
export const tabConocida = (tab) => tab === 'inicio' || tab === 'funciones' || !!ubicacion(tab);

// ¿Puede ver este ítem? Propietario: todo. Si no, según su área de permisos.
// `soloOwner` (2.5.3): solo para los propietarios del bot (p. ej. el perfil del bot), aunque estén en otro grupo.
export const itemVisible = (item, permisos) => (!item.soloOwner || !!getStaffSession()?.owner)
  && (!item.area || !permisos || permisos[item.area] !== false);

// ¿Es una sección solo de los propietarios del bot? (2.6.9: abierta por enlace por un admin se pintaba
// entera y cada petición daba 403; ahora el panel enseña «solo para el propietario».)
export const esSoloPropietario = (tab) => { const u = ubicacion(tab); return !!u && (!!u.group.owner || !!u.item.soloOwner); };
export const puedeVerPropietario = () => !!getStaffSession()?.owner;

// ¿Está bloqueado por el plan? (función de pago en un servidor Free; el propietario lo ve todo).
// `esPremium === null` = aún cargando: no se bloquea (nunca tratar «cargando» como Free).
export const bloqueadoPorPlan = (item, esPremium, esOwner) => !!item.premium && esPremium === false && !esOwner;

// Modo sencillo (1.26.0): el menú enseña solo lo que usa casi todo el mundo. Lo demás sigue
// en «Ver todas las secciones», en el buscador (Ctrl K) y en el Centro de funciones.
export const BASICOS = new Set([
  'tickets-gestion', 'tickets-config', 'mod-miembros', 'mod-automod', 'seg-verificacion', 'prod-bienvenidas',
  'roles-gestion', 'roles-colores', 'config-niveles', 'com-sugerencias', 'com-sorteos', 'com-mascota', 'com-compis', 'com-casino',
  'musica', 'prod-anuncios', 'logs-todos', 'config-diagnostico', 'config-cambios', 'cuenta-plan',
]);
export const esBasico = (tab) => BASICOS.has(tab);

// Grupos visibles con solo los ítems a los que se tiene acceso (los vacíos fuera).
// `sencillo`: solo los básicos (y los de `extra`, p. ej. la sección abierta y las favoritas).
// Elegir por objetivo (1.34.0): «¿Qué quieres hacer?» y el menú enseña solo las secciones de eso.
// 2.7.7: ocho objetivos con palabras de la calle. `destacados` = las 3 secciones por las que empieza casi todo el mundo
// (salen como botones en la tarjeta de Inicio); `tabs` = todo lo de ese objetivo (filtra el menú lateral).
export const OBJETIVOS = {
  moderar: { emoji: '🛡️', color: '#f87171', destacados: ['mod-automod', 'mod-miembros', 'mod-centro'], tabs: ['mod-miembros', 'mod-centro', 'mod-automod', 'mod-reportes', 'mod-registro', 'mod-tipos', 'seg-verificacion', 'logs-todos', 'config-acceso', 'seg-backup', 'config-diagnostico', 'datos-staff', 'config-cambios'] },
  bienvenida: { emoji: '👋', color: '#34d399', destacados: ['prod-bienvenidas', 'seg-verificacion', 'roles-autorol'], tabs: ['prod-bienvenidas', 'seg-verificacion', 'roles-autorol', 'roles-paneles', 'roles-colores', 'roles-gestion', 'com-presentaciones', 'com-micuenta'] },
  tickets: { emoji: '🎫', color: '#60a5fa', destacados: ['tickets-config', 'tickets-gestion', 'prod-autorespuestas'], tabs: ['tickets-gestion', 'tickets-usuarios', 'tickets-config', 'prod-autorespuestas', 'datos-staff'] },
  juegos: { emoji: '🎮', color: '#fb923c', destacados: ['config-niveles', 'com-casino', 'com-mascota'], tabs: ['config-niveles', 'com-dinamicas', 'com-mascota', 'com-compis', 'com-casino', 'com-tienda', 'com-economia', 'com-bromas', 'com-clanes', 'com-temporadas', 'com-grupos', 'roles-colores', 'crec-liga'] },
  musica: { emoji: '🎵', color: '#ec4899', destacados: ['musica', 'voz-temporal', 'voz-hablada'], tabs: ['musica', 'voz-temporal', 'voz-hablada'] },
  participar: { emoji: '🙋', color: '#facc15', destacados: ['com-sorteos', 'com-sugerencias', 'com-encuestas'], tabs: ['com-sugerencias', 'com-encuestas', 'com-sorteos', 'com-eventos', 'com-solicitudes', 'mod-reportes', 'com-cumpleanos', 'com-salon', 'com-confesiones'] },
  mensajes: { emoji: '📢', color: '#22d3ee', destacados: ['prod-crear', 'prod-anuncios', 'prod-embeds'], tabs: ['prod-crear', 'prod-anuncios', 'prod-embeds', 'prod-autorespuestas', 'prod-fijos', 'prod-ausente'] },
  crecer: { emoji: '🚀', color: '#fbbf24', destacados: ['crec-invitaciones', 'crec-pagina', 'crec-directos'], tabs: ['crec-invitaciones', 'crec-bump', 'crec-pagina', 'crec-directos', 'crec-contadores', 'crec-votos', 'crec-red', 'crec-liga', 'datos-analitica', 'datos-resumen', 'datos-uso'] },
};
export function gruposVisibles(permisos, esOwner, { sencillo = false, extra = null, objetivo = null } = {}) {
  const deObjetivo = objetivo && OBJETIVOS[objetivo] ? new Set(OBJETIVOS[objetivo].tabs) : null;
  return navGroups
    .filter((g) => !g.owner || esOwner)
    .map((g) => ({ ...g, items: g.items.filter((it) => itemVisible(it, permisos) && (deObjetivo
      ? g.owner || deObjetivo.has(it.tab) || (extra && extra.has(it.tab))
      : (!sencillo || g.owner || BASICOS.has(it.tab) || (extra && extra.has(it.tab))))) }))
    .filter((g) => g.items.length > 0);
}

// Clave de i18n para el título/subtítulo del header según la pestaña activa.
// Los logs (logs-todos, logs-tickets…) comparten la misma cabecera "logs".
export const metaKey = (tab) => (tab.startsWith('logs') ? 'logs' : tab);

// Texto sin tildes y en minúsculas, para buscar "musica" y encontrar "Música".
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
