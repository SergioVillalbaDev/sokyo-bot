// Diagnóstico «¿Algo no funciona?» del panel: repasa lo que suele fallar sin
// que nadie lo note (permisos del bot, canales o roles borrados, roles que el bot
// no puede dar, módulos a medio configurar, la música) y dice cómo arreglarlo.
// Algunos problemas se arreglan con un botón (quitar un canal que ya no existe,
// volver a invitar al bot con los permisos que le faltan).
const { PermissionsBitField, ChannelType } = require('discord.js');
const { t } = require('./i18n.js');

const P = PermissionsBitField.Flags;

// Permisos que usa el bot y para qué (si le falta uno, lo que deja de ir).
const PERMISOS = [
    ['ViewChannel', 'Ver canales', 'View channels', 'todo', 'everything'],
    ['SendMessages', 'Enviar mensajes', 'Send messages', 'responder y avisar', 'replying and notices'],
    ['EmbedLinks', 'Insertar enlaces', 'Embed links', 'los mensajes con formato', 'formatted messages'],
    ['AttachFiles', 'Adjuntar archivos', 'Attach files', 'las tarjetas de nivel y las transcripciones', 'level cards and transcripts'],
    ['ReadMessageHistory', 'Leer el historial', 'Read message history', 'los tickets y las encuestas', 'tickets and polls'],
    ['ManageChannels', 'Gestionar canales', 'Manage channels', 'crear tickets y salas de voz', 'creating tickets and voice rooms'],
    ['ManageRoles', 'Gestionar roles', 'Manage roles', 'dar roles (autorol, niveles, verificación)', 'giving roles (autorole, levels, verification)'],
    ['ManageMessages', 'Gestionar mensajes', 'Manage messages', 'que el automod borre mensajes', 'the automod deleting messages'],
    ['ModerateMembers', 'Aislar miembros', 'Timeout members', 'aislar', 'timeouts'],
    ['KickMembers', 'Expulsar miembros', 'Kick members', 'expulsar', 'kicks'],
    ['BanMembers', 'Banear miembros', 'Ban members', 'banear', 'bans'],
    ['ManageGuild', 'Gestionar servidor', 'Manage server', 'contar las invitaciones', 'tracking invites'],
    ['ViewAuditLog', 'Ver el registro de auditoría', 'View audit log', 'saber quién borró o cambió algo en los logs', 'knowing who deleted or changed things in logs'],
    ['Connect', 'Conectar (voz)', 'Connect (voice)', 'la música', 'music'],
    ['Speak', 'Hablar (voz)', 'Speak (voice)', 'la música', 'music'],
    ['MoveMembers', 'Mover miembros', 'Move members', 'las salas de voz temporales', 'temporary voice rooms'],
    ['AddReactions', 'Añadir reacciones', 'Add reactions', 'las reacciones de las sugerencias', 'suggestion reactions'],
];

// Canales y roles que guarda la configuración: [ruta, tipo, pestaña, nombre es, nombre en, ¿solo si…?].
// tipo: 'texto' (un canal donde escribe), 'categoria' o 'rol' / 'rolDar' (un rol que el bot da).
const activo = (ruta) => (cfg) => !!leer(cfg, ruta);
const REFERENCIAS = [
    ['categoriaTicketsId', 'categoria', 'tickets-config', 'la categoría de los tickets', 'the tickets category'],
    ['rolStaffId', 'rol', 'tickets-config', 'el rol del staff de tickets', 'the ticket staff role'],
    ['rolSoporteId', 'rol', 'tickets-config', 'el rol al que se avisa de tickets nuevos', 'the role pinged for new tickets', activo('pingSoporte')],
    ['canalLogsId', 'texto', 'logs-todos', 'el canal de logs', 'the logs channel'],
    ['canalModLogId', 'texto', 'mod-registro', 'el canal del registro de sanciones', 'the sanctions log channel'],
    ['canalNivelesId', 'texto', 'config-niveles', 'el canal de las subidas de nivel', 'the level-up channel', activo('nivelesActivo')],
    ['musica.canalMusicaId', 'texto', 'musica', 'el canal de la música', 'the music channel'],
    ['musica.djRolId', 'rol', 'musica', 'el rol de DJ', 'the DJ role'],
    ['automod.canalAlertasId', 'texto', 'mod-automod', 'el canal de alertas del automod', 'the automod alerts channel', activo('automod.activo')],
    ['automod.cuentasNuevas.asignarRolId', 'rolDar', 'mod-automod', 'el rol de cuarentena', 'the quarantine role', activo('automod.cuentasNuevas.activo')],
    ['verificacion.canalId', 'texto', 'seg-verificacion', 'el canal de verificación', 'the verification channel', activo('verificacion.activo')],
    ['verificacion.rolVerificadoId', 'rolDar', 'seg-verificacion', 'el rol de verificado', 'the verified role', activo('verificacion.activo')],
    ['embudoAB.canalId', 'texto', 'seg-verificacion', 'el canal de la bienvenida guiada', 'the guided welcome channel', activo('embudoAB.activo')],
    ['embudoAB.rolVerificadoId', 'rolDar', 'seg-verificacion', 'el rol de la bienvenida guiada', 'the guided welcome role', activo('embudoAB.activo')],
    // Verificación (1.9.13 y 1.9.15)
    ['preguntasEntrada.canalRevisionId', 'texto', 'seg-verificacion', 'el canal donde el staff acepta las verificaciones', 'the channel where the staff accepts verifications', (cfg) => !!(leer(cfg, 'preguntasEntrada.aprobacion') || ['siempre', 'sospechosos'].includes(leer(cfg, 'preguntasEntrada.aprobacionModo')))],
    ['preguntasEntrada.rolAvisoId', 'rol', 'seg-verificacion', 'el rol al que se avisa de las verificaciones', 'the role notified about verifications'],
    ['opcionesEntrada.rolNoVerificadoId', 'rolDar', 'seg-verificacion', 'el rol «Sin verificar»', 'the “Unverified” role'],
    ['opcionesEntrada.canalRegistroId', 'texto', 'seg-verificacion', 'el canal del registro de la verificación', 'the verification log channel'],
    ['bienvenida.canalId', 'texto', 'prod-bienvenidas', 'el canal de bienvenidas', 'the welcome channel', activo('bienvenida.activo')],
    ['despedida.canalId', 'texto', 'prod-bienvenidas', 'el canal de despedidas', 'the goodbye channel', activo('despedida.activo')],
    ['reportes.canalId', 'texto', 'mod-reportes', 'el canal de reportes', 'the reports channel', activo('reportes.activo')],
    ['canalSugerencias', 'texto', 'com-sugerencias', 'el canal de sugerencias', 'the suggestions channel'],
    ['presentaciones.canalIntro', 'texto', 'com-presentaciones', 'el canal de presentaciones', 'the intros channel', activo('presentaciones.activo')],
    ['presentaciones.canalStaff', 'texto', 'com-presentaciones', 'el canal del staff de presentaciones', 'the intros staff channel', activo('presentaciones.activo')],
    ['resumenDiario.canalId', 'texto', 'datos-resumen', 'el canal del resumen diario', 'the daily summary channel', activo('resumenDiario.activo')],
    ['vozTemporal.panelCanalId', 'texto', 'voz-temporal', 'el canal del panel de salas de voz', 'the voice rooms panel channel', activo('vozTemporal.activo')],
    ['crecimiento.invitaciones.canalAvisosId', 'texto', 'crec-invitaciones', 'el canal de avisos de invitaciones', 'the invites notice channel', activo('crecimiento.invitaciones.activo')],
    ['crecimiento.bump.canalId', 'texto', 'crec-bump', 'el canal del aviso de bump', 'the bump reminder channel', activo('crecimiento.bump.activo')],
    ['crecimiento.directos.canalId', 'texto', 'crec-directos', 'el canal de avisos de directos', 'the live alerts channel', activo('crecimiento.directos.activo')],
    ['cumpleanos.canalId', 'texto', 'com-cumpleanos', 'el canal de los cumpleaños', 'the birthdays channel', activo('cumpleanos.activo')],
    ['cumpleanos.rolId', 'rolDar', 'com-cumpleanos', 'el rol de cumpleaños', 'the birthday role', activo('cumpleanos.activo')],
    ['salonFama.canalId', 'texto', 'com-salon', 'el canal del salón de la fama', 'the hall of fame channel', activo('salonFama.activo')],
    ['grupos.canalId', 'texto', 'com-grupos', 'el canal de buscar grupo', 'the looking-for-group channel', activo('grupos.activo')],
    ['grupos.categoriaId', 'categoria', 'com-grupos', 'la categoría de las salas de los grupos', 'the group rooms category', activo('grupos.crearSala')],
    ['clanes.canalId', 'texto', 'com-clanes', 'el canal del clan de la semana', 'the clan of the week channel', activo('clanes.activo')],
    ['confesiones.canalId', 'texto', 'com-confesiones', 'el canal de las confesiones', 'the confessions channel', activo('confesiones.activo')],
    ['confesiones.canalRevisionId', 'texto', 'com-confesiones', 'el canal donde el staff revisa las confesiones', 'the confessions review channel', activo('confesiones.activo')],
    ['confesiones.canalEscrituraId', 'texto', 'com-confesiones', 'el canal donde se escriben las confesiones', 'the channel where confessions are written', (cfg) => !!(cfg?.confesiones?.activo && cfg.confesiones.escribirEnCanal)],
    ['solicitudes.canalId', 'texto', 'com-solicitudes', 'el canal de las solicitudes', 'the applications channel', activo('solicitudes.activo')],
    ['solicitudes.canalRevisionId', 'texto', 'com-solicitudes', 'el canal donde el staff revisa las solicitudes', 'the applications review channel', activo('solicitudes.activo')],
    // CAL-0022: las funciones de juegos y crecimiento más nuevas.
    ['casino.canalId', 'texto', 'com-casino', 'el canal del casino', 'the casino channel', activo('casino.activo')],
    ['casino.anunciosId', 'texto', 'com-casino', 'el canal de los premios gordos del casino', 'the casino big wins channel', activo('casino.activo')],
    ['combate.canalId', 'texto', 'com-casino', 'el canal del jefe semanal', 'the weekly boss channel', (cfg) => !!(cfg?.casino?.activo && cfg?.combate?.activo !== false)],
    ['mascota.canalId', 'texto', 'com-mascota', 'el canal de la guardiana del servidor', 'the server guardian channel', activo('mascota.activo')],
    ['mascota.rolCuidadorId', 'rolDar', 'com-mascota', 'el rol del cuidador del mes', 'the carer of the month role', activo('mascota.activo')],
    ['temporadas.canalId', 'texto', 'com-temporadas', 'el canal del podio de las temporadas', 'the seasons podium channel', activo('temporadas.activo')],
    ['temporadas.rolCampeonId', 'rolDar', 'com-temporadas', 'el rol del campeón de la temporada', 'the season champion role', activo('temporadas.activo')],
    ['liga.canalId', 'texto', 'crec-liga', 'el canal de la Liga Sokyo', 'the Sokyo League channel', activo('liga.activo')],
    ['bromas.canalId', 'texto', 'com-bromas', 'el canal de las bromas', 'the pranks channel', activo('bromas.activo')],
    ['bromas.rolPayasoId', 'rolDar', 'com-bromas', 'el rol de payaso de las bromas', 'the prank clown role', activo('bromas.activo')],
    ['coloresNombre.canalId', 'texto', 'roles-colores', 'el canal de los colores de nombre', 'the name colours channel', activo('coloresNombre.activo')],
    ['coloresNombre.rolRequeridoId', 'rol', 'roles-colores', 'el rol que hace falta para elegir color', 'the role needed to pick a colour', activo('coloresNombre.activo')],
    ['crecimiento.votos.canalId', 'texto', 'crec-votos', 'el canal de las gracias por votar', 'the vote thanks channel', activo('crecimiento.votos.activo')],
    ['crecimiento.votos.rolId', 'rolDar', 'crec-votos', 'el rol de quien vota', 'the voter role', activo('crecimiento.votos.activo')],
    ['crecimiento.red.canalId', 'texto', 'crec-red', 'el canal de la Red Sokyo', 'the Sokyo Network channel', activo('crecimiento.red.activo')],
];
// CAL-0022: roles que el bot da a CUALQUIERA (al entrar, al votar, al ganar…). Con permisos de staff no los reparte.
const ROLES_PARA_CUALQUIERA = [
    ['automod.cuentasNuevas.asignarRolId', 'mod-automod', 'el rol de cuarentena', 'the quarantine role', activo('automod.cuentasNuevas.activo')],
    ['crecimiento.votos.rolId', 'crec-votos', 'el rol de quien vota', 'the voter role', activo('crecimiento.votos.activo')],
    ['temporadas.rolCampeonId', 'com-temporadas', 'el rol del campeón de la temporada', 'the season champion role', activo('temporadas.activo')],
    ['bromas.rolPayasoId', 'com-bromas', 'el rol de payaso de las bromas', 'the prank clown role', activo('bromas.activo')],
    ['mascota.rolCuidadorId', 'com-mascota', 'el rol del cuidador del mes', 'the carer of the month role', activo('mascota.activo')],
    ['cumpleanos.rolId', 'com-cumpleanos', 'el rol de cumpleaños', 'the birthday role', activo('cumpleanos.activo')],
];
// Listas de roles que el bot da: [ruta de la lista, campo del id (o null), pestaña, nombre es, nombre en, ¿vaciar?].
// Con «vaciar», arreglarlo deja el elemento sin rol en vez de quitarlo de la lista
// (un formulario de solicitudes sigue sirviendo sin dar rol).
const LISTAS_ROLES = [
    ['autoRoles', null, 'roles-autorol', 'un rol del autorol', 'an autorole role'],
    ['autoRolesBots', null, 'roles-autorol', 'un rol del autorol de bots', 'a bot autorole role'],
    ['recompensasNivel', 'rolId', 'config-niveles', 'un rol de recompensa por nivel', 'a level reward role'],
    ['crecimiento.invitaciones.recompensas', 'rolId', 'crec-invitaciones', 'un rol de recompensa por invitar', 'an invite reward role'],
    ['solicitudes.formularios', 'rolId', 'com-solicitudes', 'un rol que se da al aceptar una solicitud', 'a role given when an application is accepted', true],
    ['opcionesEntrada.rolesExtra', null, 'seg-verificacion', 'un rol de más que se da al verificarse', 'an extra role given on verification'],
    ['tienda.productos', 'rolId', 'com-tienda', 'un rol que se vende en la tienda', 'a role sold in the shop'],
];

function leer(obj, ruta) {
    return ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function urlInvitar(guildId, permisos) {
    const id = process.env.DISCORD_CLIENT_ID;
    if (!id) return null;
    const p = new URLSearchParams({ client_id: id, scope: 'bot applications.commands', permissions: String(permisos), guild_id: guildId, disable_guild_select: 'true' });
    return `https://discord.com/oauth2/authorize?${p}`;
}

// Todos los permisos que pide el bot (para reinvitarlo con lo que le falte).
const TODOS = PERMISOS.reduce((acc, [k]) => acc | P[k], 0n);

// Devuelve { comprobados, problemas: [{ id, nivel, titulo, detalle, solucion, tab, arreglo }] }.
// ¿Se puede abrir esta dirección desde internet? (no vale localhost, IPs de casa,
// 0.0.0.0, [::1] ni nombres de la red local como «raspberrypi.local»).
function direccionPublica(url) {
    let u;
    try { u = new URL(url); } catch { return false; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host.includes('.') && !host.includes(':')) return false; // «localhost», «raspberrypi»
    if (/\.(local|lan|home|internal|localhost)$/.test(host)) return false;
    if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host)) return false;
    if (host.includes(':') && (host === '::1' || host === '::' || /^(f[cd]|fe80:)/.test(host))) return false; // IPv6 de casa
    return true;
}

// ¿Usa el servidor alguna imagen subida desde el panel que Discord tenga que descargar?
// (ajustes como los juegos o la voz temporal, sorteos activos y eventos por venir).
async function usaImagenesSubidas(guildId, cfg) {
    if (JSON.stringify(cfg || {}).includes('"/uploads/')) return true;
    try {
        const Sorteo = require('../models/Sorteo.js');
        const Evento = require('../models/Evento.js');
        const [s, e] = await Promise.all([
            Sorteo.exists({ guildId, activo: true, imagen: /^\/uploads\// }),
            Evento.exists({ guildId, fechaInicio: { $gte: new Date() }, portada: /^\/uploads\// }),
        ]);
        return !!(s || e);
    } catch { return false; }
}

async function diagnosticar(client, guildId, cfg, idioma) {
    const guild = client.guilds.cache.get(guildId);
    const problemas = [];
    let comprobados = 0;
    const add = (p) => problemas.push(p);
    if (!guild) {
        add({ id: 'sin-servidor', nivel: 'error', titulo: t(idioma, 'El bot no está en este servidor', 'The bot isn’t on this server'), detalle: t(idioma, 'Puede que lo hayan expulsado.', 'It may have been kicked.'), solucion: t(idioma, 'Vuelve a invitarlo.', 'Invite it again.'), tab: null, arreglo: urlInvitar(guildId, TODOS) ? { accion: 'invitar', url: urlInvitar(guildId, TODOS) } : null });
        return { comprobados: 1, problemas };
    }
    const me = guild.members.me || await guild.members.fetchMe().catch(() => null);
    const perms = me?.permissions;
    const admin = !!perms?.has(P.Administrator);

    // 1) Permisos generales del bot.
    comprobados++;
    if (!admin && perms) {
        const faltan = PERMISOS.filter(([k]) => !perms.has(P[k]));
        if (faltan.length) {
            add({
                id: 'permisos', nivel: faltan.some(([k]) => ['ViewChannel', 'SendMessages'].includes(k)) ? 'error' : 'aviso',
                titulo: t(idioma, `Al bot le faltan ${faltan.length} permisos`, `The bot is missing ${faltan.length} permissions`),
                detalle: faltan.map(([, es, en, paraEs, paraEn]) => `• ${t(idioma, es, en)} (${t(idioma, `para ${paraEs}`, `for ${paraEn}`)})`).join('\n'),
                solucion: t(idioma, 'Pulsa «Dar los permisos»: Discord te pedirá confirmarlo y el bot los tendrá al momento. (O dáselos a su rol en Ajustes del servidor → Roles.)', 'Press “Grant permissions”: Discord will ask you to confirm and the bot will have them right away. (Or give them to its role in Server settings → Roles.)'),
                tab: null, arreglo: urlInvitar(guildId, TODOS) ? { accion: 'invitar', url: urlInvitar(guildId, TODOS) } : null,
            });
        }
    }

    // 1.34.0: los comandos de este servidor (solo los de lo encendido) no se han podido registrar.
    comprobados++;
    if (cfg?.comandosServidor?.error) {
        const sinPermiso = cfg.comandosServidor.error === 'sin-permiso';
        add({
            id: 'comandos', nivel: 'error',
            titulo: t(idioma, 'Los comandos del bot no se han podido poner en este servidor', 'The bot’s commands couldn’t be set up on this server'),
            detalle: sinPermiso ? t(idioma, 'El bot entró con una invitación antigua que no le deja crear comandos con «/».', 'The bot joined with an old invite that doesn’t let it create “/” commands.') : String(cfg.comandosServidor.error).slice(0, 200),
            solucion: t(idioma, 'Pulsa «Dar los permisos» (vuelve a invitarlo sin echarlo): en unos segundos saldrán los comandos.', 'Press “Grant permissions” (re-invite it without kicking it): the commands will show up in a few seconds.'),
            tab: null, arreglo: urlInvitar(guildId, TODOS) ? { accion: 'invitar', url: urlInvitar(guildId, TODOS) } : null,
        });
    }

    // 2) Canales y roles guardados que ya no existen o no se pueden usar.
    const tope = me?.roles?.highest?.position ?? 0;
    const revisarRol = (rolId, ruta, tab, nombreEs, nombreEn, dar, quitar) => {
        comprobados++;
        const rol = guild.roles.cache.get(rolId);
        if (!rol) {
            add({ id: `falta:${ruta}:${rolId}`, nivel: 'error', titulo: t(idioma, `No existe ${nombreEs}`, `${nombreEn[0].toUpperCase()}${nombreEn.slice(1)} no longer exists`), detalle: t(idioma, 'Se borró en Discord, pero la configuración lo sigue usando.', 'It was deleted in Discord, but the settings still use it.'), solucion: t(idioma, 'Quítalo (con el botón) o elige otro en su sección.', 'Remove it (with the button) or pick another one in its section.'), tab, arreglo: quitar });
        } else if (dar && (rol.managed || rol.position >= tope)) {
            add({ id: `alto:${ruta}:${rolId}`, nivel: 'error', titulo: t(idioma, `El bot no puede dar el rol «${rol.name}»`, `The bot can’t give the “${rol.name}” role`), detalle: rol.managed ? t(idioma, 'Es un rol de una integración (otro bot o un booster): nadie puede darlo a mano.', 'It’s an integration role (another bot or boosters): nobody can give it manually.') : t(idioma, `Está por encima del rol del bot (o a su misma altura). Lo usas para ${nombreEs}.`, `It’s above the bot’s role (or at the same height). You use it for ${nombreEn}.`), solucion: rol.managed ? t(idioma, 'Elige otro rol en su sección.', 'Pick another role in its section.') : t(idioma, 'En Discord: Ajustes del servidor → Roles, arrastra el rol de Sokyo por encima de este.', 'In Discord: Server settings → Roles, drag Sokyo’s role above this one.'), tab, arreglo: null });
        }
    };
    for (const [ruta, tipo, tab, es, en, cond] of REFERENCIAS) {
        const id = leer(cfg, ruta);
        if (!id || (cond && !cond(cfg))) continue;
        const quitar = { accion: 'quitar', ruta };
        if (tipo === 'rol' || tipo === 'rolDar') { revisarRol(id, ruta, tab, es, en, tipo === 'rolDar', quitar); continue; }
        comprobados++;
        const canal = guild.channels.cache.get(id);
        if (!canal) {
            add({ id: `falta:${ruta}`, nivel: 'error', titulo: t(idioma, `No existe ${es}`, `${en[0].toUpperCase()}${en.slice(1)} no longer exists`), detalle: t(idioma, 'Se borró en Discord, pero la configuración lo sigue usando.', 'It was deleted in Discord, but the settings still use it.'), solucion: t(idioma, 'Quítalo (con el botón) o elige otro en su sección.', 'Remove it (with the button) or pick another one in its section.'), tab, arreglo: quitar });
            continue;
        }
        const pc = canal.permissionsFor(me);
        if (tipo === 'categoria') {
            if (canal.type !== ChannelType.GuildCategory) continue;
            if (!admin && !pc?.has([P.ViewChannel, P.ManageChannels])) add({ id: `permcanal:${ruta}`, nivel: 'error', titulo: t(idioma, `El bot no puede crear canales en «${canal.name}»`, `The bot can’t create channels in “${canal.name}”`), detalle: t(idioma, `Es ${es}. Sin «Ver canal» y «Gestionar canales» ahí, no se pueden abrir tickets.`, `It’s ${en}. Without “View channel” and “Manage channels” there, tickets can’t be opened.`), solucion: t(idioma, 'En Discord: clic derecho en la categoría → Editar categoría → Permisos, y dale esos dos al rol de Sokyo.', 'In Discord: right-click the category → Edit category → Permissions, and give Sokyo’s role those two.'), tab, arreglo: null });
        } else if (!admin && !pc?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
            add({ id: `permcanal:${ruta}`, nivel: 'error', titulo: t(idioma, `El bot no puede escribir en #${canal.name}`, `The bot can’t write in #${canal.name}`), detalle: t(idioma, `Es ${es}. Necesita «Ver canal», «Enviar mensajes» e «Insertar enlaces» ahí.`, `It’s ${en}. It needs “View channel”, “Send messages” and “Embed links” there.`), solucion: t(idioma, 'En Discord: clic derecho en el canal → Editar canal → Permisos, y dale esos permisos al rol de Sokyo.', 'In Discord: right-click the channel → Edit channel → Permissions, and give Sokyo’s role those permissions.'), tab, arreglo: null });
        }
    }
    // Bienvenidas extra encendidas: su canal y, si se mandan al recibir un rol, ese rol.
    for (const m of (cfg?.bienvenidasExtra || [])) {
        if (!m || !m.activo) continue;
        const nombre = m.nombre || '?';
        const tab = 'prod-bienvenidas';
        comprobados++;
        const canal = m.canalId && guild.channels.cache.get(m.canalId);
        if (!canal) {
            add({ id: `extra:${m.id}:canal`, nivel: 'error', titulo: t(idioma, `La bienvenida «${nombre}» no tiene canal`, `The “${nombre}” welcome has no channel`), detalle: t(idioma, 'Está encendida, pero no tiene canal o el canal se borró.', 'It’s on, but it has no channel or the channel was deleted.'), solucion: t(idioma, 'Elige su canal en Bienvenidas.', 'Choose its channel in Welcomes.'), tab, arreglo: null });
        } else if (!admin && !canal.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
            add({ id: `extra:${m.id}:permisos`, nivel: 'error', titulo: t(idioma, `El bot no puede escribir en #${canal.name}`, `The bot can’t write in #${canal.name}`), detalle: t(idioma, `Es el canal de la bienvenida «${nombre}». Necesita «Ver canal», «Enviar mensajes» e «Insertar enlaces» ahí.`, `It’s the channel of the “${nombre}” welcome. It needs “View channel”, “Send messages” and “Embed links” there.`), solucion: t(idioma, 'En Discord: clic derecho en el canal → Editar canal → Permisos, y dale esos permisos al rol de Sokyo.', 'In Discord: right-click the channel → Edit channel → Permissions, and give Sokyo’s role those permissions.'), tab, arreglo: null });
        }
        if (m.cuando === 'rol') {
            comprobados++;
            if (!m.rolId || !guild.roles.cache.get(m.rolId)) {
                add({ id: `extra:${m.id}:rol`, nivel: 'error', titulo: t(idioma, `La bienvenida «${nombre}» no tiene rol`, `The “${nombre}” welcome has no role`), detalle: t(idioma, 'Se manda al recibir un rol, pero no hay rol elegido o se borró.', 'It’s sent when someone gets a role, but no role is chosen or it was deleted.'), solucion: t(idioma, 'Elige el rol en Bienvenidas.', 'Choose the role in Welcomes.'), tab, arreglo: null });
            }
        }
    }
    for (const [ruta, campo, tab, es, en] of LISTAS_ROLES) {
        const lista = leer(cfg, ruta) || [];
        for (const item of lista) {
            const rolId = campo ? item?.[campo] : item;
            if (rolId) revisarRol(rolId, ruta, tab, es, en, true, { accion: 'quitarDeLista', ruta, campo, valor: rolId });
        }
    }

    // 3) Módulos encendidos pero a medio configurar.
    const medio = (cond, id, tab, es, en, solEs, solEn) => { comprobados++; if (cond) add({ id, nivel: 'aviso', titulo: t(idioma, es, en), detalle: '', solucion: t(idioma, solEs, solEn), tab, arreglo: null }); };
    medio(cfg?.bienvenida?.activo && !cfg?.bienvenida?.canalId, 'medio:bienvenida', 'prod-bienvenidas', 'La bienvenida está encendida pero sin canal', 'Welcomes are on but have no channel', 'Elige en qué canal se da la bienvenida.', 'Choose which channel welcomes go to.');
    medio(cfg?.verificacion?.activo && !cfg?.verificacion?.rolVerificadoId, 'medio:verificacion', 'seg-verificacion', 'La verificación está encendida pero no da ningún rol', 'Verification is on but gives no role', 'Elige el rol que se da al verificarse.', 'Choose the role given on verification.');
    medio(cfg?.reportes?.activo && !cfg?.reportes?.canalId, 'medio:reportes', 'mod-reportes', 'Los reportes están encendidos pero no llegan a ningún canal', 'Reports are on but go to no channel', 'Elige el canal del staff donde llegan.', 'Choose the staff channel where they arrive.');
    medio(cfg?.presentaciones?.activo && !cfg?.presentaciones?.canalIntro, 'medio:presentaciones', 'com-presentaciones', 'Las presentaciones están encendidas pero sin canal', 'Intros are on but have no channel', 'Elige el canal donde se presenta la gente.', 'Choose the channel where people introduce themselves.');
    medio(cfg?.crecimiento?.directos?.activo && !cfg?.crecimiento?.directos?.canalId, 'medio:directos', 'crec-directos', 'Los avisos de directos están encendidos pero sin canal', 'Live alerts are on but have no channel', 'Elige dónde avisar de los directos.', 'Choose where to post live alerts.');
    medio(cfg?.cumpleanos?.activo && !cfg?.cumpleanos?.canalId, 'medio:cumpleanos', 'com-cumpleanos', 'Los cumpleaños están encendidos pero sin canal', 'Birthdays are on but have no channel', 'Elige en qué canal se felicita.', 'Choose which channel the wishes go to.');
    medio(cfg?.salonFama?.activo && !cfg?.salonFama?.canalId, 'medio:salon', 'com-salon', 'El salón de la fama está encendido pero sin canal', 'The hall of fame is on but has no channel', 'Elige el canal del salón de la fama.', 'Choose the hall of fame channel.');
    medio(cfg?.confesiones?.activo && !cfg?.confesiones?.canalId, 'medio:confesiones', 'com-confesiones', 'Las confesiones están encendidas pero sin canal', 'Confessions are on but have no channel', 'Elige en qué canal se publican.', 'Choose which channel they’re posted in.');
    medio(cfg?.clanes?.activo && !cfg?.nivelesActivo, 'medio:clanes', 'config-niveles', 'Los clanes están encendidos pero los niveles no', 'Clans are on but levels are off', 'Los clanes suman puntos con la XP: activa los niveles.', 'Clans earn points from XP: turn on levels.');
    medio(cfg?.solicitudes?.activo && !(cfg?.solicitudes?.formularios || []).length, 'medio:solicitudes', 'com-solicitudes', 'Las solicitudes están encendidas pero no hay ningún formulario', 'Applications are on but there are no forms', 'Crea al menos un formulario con sus preguntas.', 'Create at least one form with its questions.');
    // CAL-0022: juegos y crecimiento.
    medio(cfg?.mascota?.activo && !cfg?.mascota?.canalId, 'medio:mascota', 'com-mascota', 'La guardiana del servidor está encendida pero sin canal', 'The server guardian is on but has no channel', 'Elige el canal donde vive (ahí salen la votación del huevo, los avisos y los saludos).', 'Choose the channel where it lives (the egg vote, notices and greetings go there).');
    medio(cfg?.liga?.activo && !cfg?.liga?.canalId, 'medio:liga', 'crec-liga', 'La Liga Sokyo está encendida pero sin canal', 'The Sokyo League is on but has no channel', 'Elige dónde anunciar los combates y el cierre del mes.', 'Choose where to announce the battles and the end of the month.');
    medio(cfg?.liga?.activo && cfg?.liga?.combates !== false && !cfg?.mascota?.activo, 'medio:liga-mascota', 'com-mascota', 'La Liga tiene combates pero la guardiana del servidor está apagada', 'The League has battles but the server guardian is off', 'Los combates de la Liga los hace la mascota: enciéndela o apaga los combates.', 'League battles are fought by the pet: turn it on or turn battles off.');
    medio(cfg?.temporadas?.activo && !cfg?.temporadas?.canalId, 'medio:temporadas', 'com-temporadas', 'Las temporadas están encendidas pero sin canal', 'Seasons are on but have no channel', 'Elige dónde anunciar el podio (si no, nadie se entera de quién gana).', 'Choose where to announce the podium (otherwise nobody knows who won).');
    medio(cfg?.temporadas?.activo && !cfg?.nivelesActivo, 'medio:temporadas-niveles', 'config-niveles', 'Las temporadas están encendidas pero los niveles no', 'Seasons are on but levels are off', 'Las temporadas cuentan la XP: activa los niveles.', 'Seasons count XP: turn on levels.');
    medio(cfg?.coloresNombre?.activo && !(cfg?.coloresNombre?.colores || []).length, 'medio:colores', 'roles-colores', 'Los colores de nombre están encendidos pero no hay colores', 'Name colours are on but there are no colours', 'Añade al menos un color y pulsa «Publicar».', 'Add at least one colour and press “Publish”.');
    medio(cfg?.coloresNombre?.activo && (cfg?.coloresNombre?.colores || []).length > 0 && !cfg?.coloresNombre?.mensajeId, 'medio:colores-publicar', 'roles-colores', 'Los colores de nombre no están publicados', 'Name colours aren’t published', 'Pulsa «Publicar» para que salga el mensaje con los botones.', 'Press “Publish” so the message with the buttons is posted.');
    medio(cfg?.tienda?.activo && !(cfg?.tienda?.productos || []).some((x) => x?.activo !== false), 'medio:tienda', 'com-tienda', 'La tienda está encendida pero no vende nada', 'The shop is on but sells nothing', 'Añade un producto (un rol de color o un título) con su precio.', 'Add a product (a colour or title role) with its price.');
    // Roles que el bot da a cualquiera con permisos de staff: el bot no los reparte (utils/permisos.js).
    for (const [ruta, tab, es, en, cond] of ROLES_PARA_CUALQUIERA) {
        const rol = cond(cfg) && leer(cfg, ruta) ? guild.roles.cache.get(leer(cfg, ruta)) : null;
        if (!rol) continue;
        comprobados++;
        if (require('./permisos.js').errorRolPeligroso(rol)) {
            add({ id: `peligro:${ruta}`, nivel: 'error', titulo: t(idioma, `El bot no da ${es}: «${rol.name}» tiene permisos de staff`, `The bot won’t give ${en}: “${rol.name}” has staff permissions`), detalle: t(idioma, 'Ese rol se le da a cualquiera, así que el bot no reparte uno que permita moderar o gestionar el servidor.', 'That role goes to anyone, so the bot won’t hand out one that can moderate or manage the server.'), solucion: t(idioma, 'Quítale esos permisos al rol en Discord o elige otro en su sección.', 'Remove those permissions from the role in Discord or pick another one in its section.'), tab, arreglo: null });
        }
    }
    // 2.0.0: solo si de verdad usa tickets (si no, el aviso asustaba en servidores que no los tienen).
    medio(!cfg?.rolStaffId && !!(cfg?.categoriaTicketsId || cfg?.panelTickets?.mensajeId), 'medio:staff', 'tickets-config', 'Los tickets no tienen rol de staff', 'Tickets have no staff role', 'Elige qué rol atiende los tickets (si no, solo los que pueden «Gestionar canales»).', 'Choose which role handles tickets (otherwise, only those who can “Manage channels”).');

    // 3.0) Imágenes subidas desde el panel en Eventos, Sorteos, Encuestas, Juegos y la voz
    // temporal: Discord las descarga de la dirección pública del panel (FRONTEND_URL,
    // utils/comunidad.js y dinamicas.js: urlAbs). Si no es una dirección de internet, no
    // se ven (las del Creador de mensajes y los paneles de roles van adjuntas: no les pasa).
    comprobados++;
    {
        const pub = String(process.env.FRONTEND_URL || '');
        if (!direccionPublica(pub) && await usaImagenesSubidas(guildId, cfg)) {
            add({ id: 'imagenes:url', nivel: 'aviso', titulo: t(idioma, 'Las imágenes subidas en eventos, sorteos y juegos no se verán en Discord', 'Images uploaded for events, giveaways and games won’t show in Discord'), detalle: t(idioma, `Discord las descarga de la dirección del panel, y ahora es «${pub || '(vacía)'}», que no se puede abrir desde internet.`, `Discord downloads them from the panel’s address, which is now “${pub || '(empty)'}” and can’t be opened from the internet.`), solucion: t(idioma, 'El dueño del bot: pon en FRONTEND_URL (archivo .env) la dirección pública del panel, p. ej. https://dashboard.sokyo.studio, y reinicia el bot. Mientras, usa enlaces de imágenes.', 'Bot owner: set FRONTEND_URL (.env file) to the panel’s public address, e.g. https://dashboard.sokyo.studio, and restart the bot. Meanwhile, use image links.'), tab: null, arreglo: null });
        }
    }

    // 3.a) Confesar escribiendo en el canal: el bot tiene que poder borrar el mensaje
    // (si no, se vería quién lo ha escrito y no se publica).
    {
        const cc = cfg?.confesiones;
        const idCanal = cc?.activo && cc.escribirEnCanal ? (cc.canalEscrituraId || cc.canalId) : null;
        const canal = idCanal && guild.channels.cache.get(idCanal);
        if (canal) {
            comprobados++;
            if (!admin && !canal.permissionsFor(me)?.has([P.ViewChannel, P.ManageMessages])) {
                add({ id: 'permcanal:confesiones.escritura', nivel: 'error', titulo: t(idioma, `El bot no puede borrar los mensajes de #${canal.name}`, `The bot can’t delete messages in #${canal.name}`), detalle: t(idioma, 'Ahí, escribir cuenta como confesión: el bot borra el mensaje y la publica anónima. Sin «Gestionar mensajes» no puede borrarlo, así que no la publica (se vería quién es).', 'Writing there counts as a confession: the bot deletes the message and posts it anonymously. Without “Manage messages” it can’t delete it, so it doesn’t post it (it would show who wrote it).'), solucion: t(idioma, 'En Discord: clic derecho en el canal → Editar canal → Permisos, y dale «Ver canal» y «Gestionar mensajes» al rol de Sokyo.', 'In Discord: right-click the channel → Edit channel → Permissions, and give Sokyo’s role “View channel” and “Manage messages”.'), tab: 'com-confesiones', arreglo: null });
            }
        }
    }

    // 3.b) Modo ausente con «[AFK]» delante del apodo: el bot tiene que poder cambiar apodos.
    comprobados++;
    if (cfg?.ausente?.cambiarApodo && cfg?.ausente?.activo !== false && !admin && perms && !perms.has(P.ManageNicknames)) {
        const url = urlInvitar(guildId, TODOS | P.ManageNicknames);
        add({ id: 'perm:apodos', nivel: 'aviso', titulo: t(idioma, 'El bot no puede poner «[AFK]» en los apodos', 'The bot can’t add “[AFK]” to nicknames'), detalle: t(idioma, 'Le falta el permiso «Gestionar apodos».', 'It’s missing the “Manage nicknames” permission.'), solucion: t(idioma, 'Pulsa «Dar los permisos» o apaga esa opción en «Ausente y traducir».', 'Press “Grant permissions” or turn that option off in “Away & translate”.'), tab: 'prod-ausente', arreglo: url ? { accion: 'invitar', url } : null });
    }

    // 3.c) CAL-0018: el autorol da el rol de acceso de la verificación encendida (se la saltaría). El bot ya no lo da
    // al entrar, pero el staff tiene que saberlo.
    comprobados++;
    {
        const { quitados } = require('./puertaEntrada.js').autoRolesSinAcceso(cfg, cfg?.autoRoles || []);
        if (quitados.length) {
            const nombre = guild.roles.cache.get(quitados[0])?.name || quitados[0];
            add({ id: 'autorol:acceso', nivel: 'aviso', titulo: t(idioma, `El autorol tiene el rol de acceso «${nombre}»`, `The autorole includes the access role “${nombre}”`), detalle: t(idioma, 'Ese rol es el que da la verificación. Si el autorol lo diera al entrar, cualquiera se saltaría la verificación, así que el bot NO lo da al entrar: solo al verificarse.', 'That role is the one verification gives. If the autorole gave it on join, anyone would skip verification, so the bot does NOT give it on join: only after verifying.'), solucion: t(idioma, 'Quítalo del autorol (Roles → Autorol) o apaga la verificación si no la quieres.', 'Remove it from the autorole (Roles → Autorole) or turn verification off if you don’t want it.'), tab: 'roles-autorol', arreglo: null });
        }
    }

    // 4) La música (el servidor de música lo pone en marcha el dueño del bot).
    comprobados++;
    try {
        const { estadoServidorMusica } = require('./musica.js');
        const m = estadoServidorMusica();
        if (cfg?.musica?.activo !== false && client.lavalink) {
            if (!m.conectado) add({ id: 'musica:apagada', nivel: 'aviso', titulo: t(idioma, 'El servidor de música no está conectado', 'The music server isn’t connected'), detalle: t(idioma, 'La música no sonará hasta que vuelva.', 'Music won’t play until it’s back.'), solucion: t(idioma, 'No depende de ti: avisa al dueño del bot (suele volver solo en unos minutos).', 'Not up to you: tell the bot owner (it usually comes back on its own in a few minutes).'), tab: 'musica', arreglo: null });
            else if (m.desactualizado || m.vozRechazada) add({ id: 'musica:vieja', nivel: 'aviso', titulo: t(idioma, 'Discord está rechazando el audio', 'Discord is rejecting the audio'), detalle: t(idioma, 'El servidor de música necesita actualizarse (audio cifrado de Discord).', 'The music server needs an update (Discord’s encrypted audio).'), solucion: t(idioma, 'Avisa al dueño del bot.', 'Tell the bot owner.'), tab: 'musica', arreglo: null });
            else if (m.youtubeBloqueado && m.cuentaYoutube !== 'conectada') add({ id: 'musica:youtube', nivel: 'aviso', titulo: t(idioma, 'YouTube pide iniciar sesión para dejar sonar canciones', 'YouTube is asking to sign in before it plays songs'), detalle: t(idioma, 'Algunas canciones no suenan: YouTube bloquea al servidor de música si no tiene una cuenta conectada.', 'Some songs won’t play: YouTube blocks the music server unless it has an account connected.'), solucion: t(idioma, 'El dueño del bot lo arregla en Música → «Cuenta de YouTube» (con una cuenta de Google secundaria).', 'The bot owner fixes it in Music → “YouTube account” (with a secondary Google account).'), tab: 'musica', arreglo: null });
        }
    } catch { /* sin música en este proceso */ }

    // 5) El rol del bot muy abajo: no podrá dar casi ningún rol.
    comprobados++;
    const rolesNormales = guild.roles.cache.filter((r) => !r.managed && r.id !== guild.id).size;
    if (!admin && rolesNormales >= 3 && tope <= 1) {
        add({ id: 'rol-bajo', nivel: 'aviso', titulo: t(idioma, 'El rol del bot está abajo del todo', 'The bot’s role is at the very bottom'), detalle: t(idioma, 'Solo puede dar o quitar roles que estén por debajo del suyo.', 'It can only give or remove roles below its own.'), solucion: t(idioma, 'En Discord: Ajustes del servidor → Roles, arrastra «Sokyo» hacia arriba (por encima de los roles que deba dar).', 'In Discord: Server settings → Roles, drag “Sokyo” up (above the roles it should give).'), tab: 'roles-gestion', arreglo: null });
    }

    const orden = { error: 0, aviso: 1 };
    problemas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
    return { comprobados, problemas };
}

// Arreglos con un botón: quitar de la configuración algo que ya no existe (solo
// si de verdad ya no existe: lo que sigue en el servidor no se toca desde aquí).
async function arreglar(client, guildId, arreglo) {
    const ServidorConfig = require('../models/ServidorConfig.js');
    const rutasValidas = new Set([...REFERENCIAS.map((r) => r[0]), ...LISTAS_ROLES.map((r) => r[0])]);
    if (!arreglo || !rutasValidas.has(arreglo.ruta)) return { ok: false };
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return { ok: false };
    const existe = (id) => !!id && (guild.channels.cache.has(id) || guild.roles.cache.has(id));
    if (arreglo.accion === 'quitar') {
        const cfg = await ServidorConfig.findOne({ guildId }).lean();
        if (existe(leer(cfg, arreglo.ruta))) return { ok: false };
        await ServidorConfig.updateOne({ guildId }, { $set: { [arreglo.ruta]: null } });
        return { ok: true };
    }
    if (arreglo.accion === 'quitarDeLista' && typeof arreglo.valor === 'string') {
        if (existe(arreglo.valor)) return { ok: false };
        const lista = LISTAS_ROLES.find((r) => r[0] === arreglo.ruta);
        if (lista[5]) {
            await ServidorConfig.updateOne({ guildId }, { $set: { [`${arreglo.ruta}.$[e].${lista[1]}`]: null } }, { arrayFilters: [{ [`e.${lista[1]}`]: arreglo.valor }] });
            return { ok: true };
        }
        const pull = lista[1] ? { [arreglo.ruta]: { [lista[1]]: arreglo.valor } } : { [arreglo.ruta]: arreglo.valor };
        await ServidorConfig.updateOne({ guildId }, { $pull: pull });
        return { ok: true };
    }
    return { ok: false };
}

module.exports = { diagnosticar, arreglar, PERMISOS, REFERENCIAS, urlInvitar, direccionPublica };
