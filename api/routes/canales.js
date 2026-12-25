// ============================================================================
// Rutas de gestión de CATEGORÍAS y CANALES del servidor (texto, voz, anuncios,
// foro, escenario), con las opciones que permite Discord: tema, NSFW, modo
// lento, bitrate, límite de usuarios, posición y permisos por rol/canal.
// El middleware global de server.js ya acota el acceso por /config/:guildId.
// ============================================================================
const express = require('express');
const { ChannelType, PermissionsBitField } = require('discord.js');

// Tipos de canal que el panel puede crear/editar (clave en español -> tipo real).
const TIPOS = {
    texto: ChannelType.GuildText,
    voz: ChannelType.GuildVoice,
    anuncios: ChannelType.GuildAnnouncement,
    foro: ChannelType.GuildForum,
    escenario: ChannelType.GuildStageVoice,
};
const TIPO_DE_VALOR = Object.fromEntries(Object.entries(TIPOS).map(([k, v]) => [v, k]));

// Canales que Discord coloca en la lista del servidor: todos menos categorías e
// hilos (los de tipos que el panel no edita, como los de medios, salen como 'otro').
const HILOS = new Set([ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread]);
const esOrdenable = (c) => !!c && c.type !== ChannelType.GuildCategory && !HILOS.has(c.type);
// Orden en que Discord los enseña: dentro de cada categoría, primero los de texto
// y después los de voz (cada grupo por su posición; a igualdad, el más antiguo).
const VOZ = new Set([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
const ordenDiscord = (a, b) => (VOZ.has(a.type) - VOZ.has(b.type))
    || (a.rawPosition - b.rawPosition)
    || (a.id.length - b.id.length) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Todos los permisos que Discord deja poner "por canal" (overwrite), agrupados
// como en Discord. Los del servidor entero (banear, gestionar el servidor…) no
// tienen sentido aquí: están en PERMISOS_CATALOGO, el de los roles.
const PERMISOS_CANAL = [
    { grupo: 'General', permisos: ['ViewChannel', 'ManageChannels', 'ManageRoles', 'ManageWebhooks', 'CreateInstantInvite'] },
    { grupo: 'Texto', permisos: [
        'SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'CreatePrivateThreads', 'EmbedLinks', 'AttachFiles',
        'AddReactions', 'UseExternalEmojis', 'UseExternalStickers', 'MentionEveryone', 'ManageMessages', 'PinMessages',
        'ManageThreads', 'ReadMessageHistory', 'SendTTSMessages', 'SendVoiceMessages', 'SendPolls', 'BypassSlowmode',
    ] },
    { grupo: 'Apps', permisos: ['UseApplicationCommands', 'UseEmbeddedActivities', 'UseExternalApps'] },
    { grupo: 'Voz', permisos: [
        'Connect', 'Speak', 'Stream', 'UseSoundboard', 'UseExternalSounds', 'UseVAD', 'PrioritySpeaker',
        'MuteMembers', 'DeafenMembers', 'MoveMembers', 'SetVoiceChannelStatus', 'RequestToSpeak',
    ] },
    { grupo: 'Eventos', permisos: ['CreateEvents', 'ManageEvents'] },
].map((g) => ({ ...g, permisos: g.permisos.filter((f) => PermissionsBitField.Flags[f] !== undefined) }));
const FLAGS_VALIDOS = new Set(PERMISOS_CANAL.flatMap((g) => g.permisos));

// Anuncios y escenario solo existen en servidores con la Comunidad activada:
// en los demás Discord rechaza el tipo de canal sin decir por qué.
const SOLO_COMUNIDAD = new Set([ChannelType.GuildAnnouncement, ChannelType.GuildStageVoice]);
const esComunidad = (guild) => (guild.features || []).includes('COMMUNITY');
// En los de anuncios no hay modo lento (Discord no lo admite en ese tipo).
const CON_MODO_LENTO = new Set([ChannelType.GuildText, ChannelType.GuildForum]);

// `exigeArea` (de server.js): los cambios piden el área "config" de Acceso al
// panel, la misma que muestra "Categorías y canales" en el menú.
const pasar = () => (req, res, next) => next();
module.exports = ({ client, exigeArea = pasar, exigeConfirmacion = pasar }) => {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas: «/CONFIG/…» no es «/config/…» (CAL-0002)
    const puedeEditar = exigeArea('config');

    // Saca del body una lista de overwrites {id, allow, deny} ya validada
    // (solo flags conocidos, máximo 50 entradas para no reventar la API).
    // Cada overwrite lleva su tipo (0 = rol, 1 = miembro): sin él, discord.js intenta
    // deducirlo de su caché y, si esa persona no está en caché (lo normal tras reiniciar
    // el bot), falla con «not a cached User or Role» y no se guarda nada.
    const TIPO = { rol: 0, miembro: 1 };
    function construirOverwrites(lista) {
        if (!Array.isArray(lista)) return undefined;
        const limpiar = (arr) => (Array.isArray(arr) ? arr.filter((f) => FLAGS_VALIDOS.has(f)) : []);
        return lista
            .filter((o) => o && o.id)
            .slice(0, 50)
            .map((o) => ({
                id: String(o.id), allow: limpiar(o.allow), deny: limpiar(o.deny),
                ...(o.tipo in TIPO ? { type: TIPO[o.tipo] } : {}),
            }));
    }

    // Overwrites finales al guardar desde el panel: los que se editan ahí, sin tocar
    // los de MIEMBRO que no se tocan (p. ej. el acceso del creador de un ticket o del
    // dueño de una sala de voz temporal), que gestionan otros sistemas del bot.
    // `quitarMiembros`: los de miembro que se han quitado a mano (modo avanzado).
    function overwritesConLosDeMiembro(canalOCategoria, lista, quitarMiembros = []) {
        const nuevos = construirOverwrites(lista) || [];
        const idsNuevos = new Set(nuevos.map((o) => o.id));
        const quitar = new Set(Array.isArray(quitarMiembros) ? quitarMiembros.map(String) : []);
        const miembrosPrevios = canalOCategoria.permissionOverwrites.cache
            .filter((ov) => ov.type === 1 && !idsNuevos.has(ov.id) && !quitar.has(ov.id))
            .map((ov) => ({ id: ov.id, type: 1, allow: ov.allow.toArray(), deny: ov.deny.toArray() }));
        return [...nuevos, ...miembrosPrevios];
    }
    // ¿Son los mismos permisos que ya tiene? (para no mandar a Discord lo que no cambia)
    const firmaPermisos = (lista) => lista
        .map((o) => `${o.id}:${PermissionsBitField.resolve(o.allow)}:${PermissionsBitField.resolve(o.deny)}`)
        .sort().join('|');
    const mismosPermisos = (canalOCategoria, lista) => firmaPermisos(lista)
        === firmaPermisos(canalOCategoria.permissionOverwrites.cache.map((ov) => ({ id: ov.id, allow: ov.allow.bitfield, deny: ov.deny.bitfield })));

    // Discord solo deja cambiar el NOMBRE (o el tema) de un mismo canal 2 veces
    // cada 10 minutos. Si se pasa, discord.js deja la petición esperando hasta 10
    // minutos y el panel se quedaba en «Guardando…». Se lleva la cuenta de los
    // cambios de nombre hechos desde aquí para avisar antes con el tiempo que falta.
    const VENTANA_NOMBRE = 10 * 60 * 1000;
    const cambiosDeNombre = new Map(); // id del canal -> [instantes]
    function esperaParaRenombrar(id) {
        const ahora = Date.now();
        const recientes = (cambiosDeNombre.get(id) || []).filter((t) => ahora - t < VENTANA_NOMBRE);
        cambiosDeNombre.set(id, recientes);
        return recientes.length >= 2 ? recientes[0] + VENTANA_NOMBRE - ahora : 0;
    }
    const anotarCambioDeNombre = (id) => cambiosDeNombre.set(id, [...(cambiosDeNombre.get(id) || []), Date.now()]);

    // Aplica en Discord, en UNA sola petición, solo lo que cambia. Si Discord la
    // retiene (su límite de cambios), se responde igual a los pocos segundos: el
    // cambio se aplica solo en cuanto Discord lo permita. Devuelve el aviso para
    // el panel (null si todo ha ido normal).
    const ESPERA_MAXIMA = Number(process.env.CANALES_ESPERA_MS) || 8000;
    async function guardarEnDiscord(canal, cambios) {
        let aviso = null;
        const tocaNombre = cambios.name !== undefined || cambios.topic !== undefined;
        if (tocaNombre) {
            const espera = esperaParaRenombrar(canal.id);
            if (espera > 0) {
                delete cambios.name; delete cambios.topic;
                aviso = { aviso: 'limite_nombre', minutos: Math.max(1, Math.ceil(espera / 60000)) };
            }
        }
        if (!Object.keys(cambios).length) return aviso;
        if (cambios.name !== undefined || cambios.topic !== undefined) anotarCambioDeNombre(canal.id);
        const peticion = canal.edit(cambios);
        let temporizador;
        const plazo = new Promise((resolve) => { temporizador = setTimeout(() => resolve('en-cola'), ESPERA_MAXIMA); });
        const resultado = await Promise.race([peticion.then(() => 'hecho'), plazo]).finally(() => clearTimeout(temporizador));
        if (resultado === 'en-cola') {
            peticion.catch((e) => console.error(`Cambio pendiente en Discord (canal ${canal.id}):`, e.message));
            return { aviso: 'en_cola' };
        }
        return aviso;
    }

    // Permisos del bot en el servidor (todos si es administrador). Discord solo le
    // deja permitir o denegar en un canal lo que él mismo tiene.
    const F = PermissionsBitField.Flags;
    function permisosDelBot(guild) {
        const yo = guild.members.me;
        if (!yo) return [...FLAGS_VALIDOS];
        if (yo.permissions.has(F.Administrator)) return [...FLAGS_VALIDOS];
        return [...FLAGS_VALIDOS].filter((f) => yo.permissions.has(F[f]));
    }

    // Antes de mandar a Discord un canal o una categoría: ¿puede el bot hacerlo?
    // Devuelve { status, cuerpo } con el motivo para el panel, o null si puede.
    // `previos`: overwrites que ya tenía (al editar solo cuenta lo que se añade);
    // `tocar`: canales o categorías que el bot debe poder gestionar.
    function comprobarAntes(guild, { overwrites, previos = [], tocar = [] } = {}) {
        const yo = guild.members.me;
        if (!yo) return null;
        if (!yo.permissions.has(F.ManageChannels)) {
            return { status: 403, cuerpo: { error: 'El bot no tiene "Gestionar canales" en el servidor', codigo: 'sin_permiso_servidor' } };
        }
        const bloqueados = tocar.filter((c) => c && !puedeGestionar(c, yo)).map((c) => c.name);
        if (bloqueados.length) {
            return { status: 403, cuerpo: { error: 'El bot no tiene permiso en ese canal o categoría', codigo: 'sin_permiso', canales: bloqueados } };
        }
        const lista = construirOverwrites(overwrites);
        if (lista && !yo.permissions.has(F.Administrator)) {
            const ya = new Set(previos.flatMap((o) => [...(o.allow || []), ...(o.deny || [])].map((f) => `${o.id}:${f}`)));
            const faltan = new Set();
            for (const o of lista) {
                for (const f of [...o.allow, ...o.deny]) if (!ya.has(`${o.id}:${f}`) && !yo.permissions.has(F[f])) faltan.add(f);
            }
            if (faltan.size) return { status: 403, cuerpo: { error: 'El bot no puede dar permisos que él no tiene', codigo: 'permisos_bot', permisos: [...faltan] } };
        }
        return null;
    }
    const previosDe = (canal) => canal.permissionOverwrites.cache.map((ov) => ({ id: ov.id, allow: ov.allow.toArray(), deny: ov.deny.toArray() }));

    // Qué cambia en los permisos de un canal o categoría, para cualquier rol o miembro
    // (también @everyone y los que se quitan enteros). `nuevos`: lista final que se manda a
    // Discord; `canalOCategoria`: el que ya existe (null al crear). Devuelve:
    //  - toca: si cambia algo (permitir, denegar o dejar neutro),
    //  - abre: los permisos que se DAN de más: los que pasan a «permitido» y los que dejan de
    //    estar denegados (quitar un «Ver canal» denegado abre un canal privado).
    function cambiosDePermisos(canalOCategoria, nuevos = []) {
        const bits = (x) => PermissionsBitField.resolve(x || 0n);
        const antes = new Map();
        if (canalOCategoria) {
            for (const ov of canalOCategoria.permissionOverwrites.cache.values()) antes.set(ov.id, { allow: bits(ov.allow.bitfield), deny: bits(ov.deny.bitfield) });
        }
        const despues = new Map(nuevos.map((o) => [String(o.id), { allow: bits(o.allow), deny: bits(o.deny) }]));
        let toca = false;
        let abre = 0n;
        for (const id of new Set([...antes.keys(), ...despues.keys()])) {
            const a = antes.get(id) || { allow: 0n, deny: 0n };
            const d = despues.get(id) || { allow: 0n, deny: 0n };
            if (a.allow !== d.allow || a.deny !== d.deny) toca = true;
            abre |= (d.allow & ~a.allow) | (a.deny & ~d.deny);
        }
        return { toca, abre: new PermissionsBitField(abre).toArray() };
    }

    // CAL-0007: la PERSONA que guarda (no solo el bot) tiene que poder tocar esos permisos,
    // como en Discord: sin «Gestionar roles» no se tocan permisos de canal, y no se puede dar
    // (ni dejar de denegar) un permiso que uno mismo no tiene. Se mira en el servidor (como
    // `errorJerarquiaStaff` en Roles) y en el canal o la categoría donde se hace (`contexto`):
    // así nadie se abre un canal privado que no ve ni se da «Gestionar webhooks» o
    // «Mencionar @everyone» ahí. Sin límite: el dueño del servidor, los administradores, los
    // propietarios del bot y la API key (sin `req.staff`), igual que en errorJerarquiaStaff.
    // Devuelve { status, cuerpo } para el panel, o null si puede.
    async function comprobarPersona(req, guild, { canalOCategoria = null, nuevos, contexto = null } = {}) {
        const staff = req.staff;
        if (!staff || staff.owner) return null;
        const { toca, abre } = cambiosDePermisos(canalOCategoria, nuevos || []);
        if (!toca) return null;
        const member = await guild.members.fetch(staff.id).catch(() => null);
        if (!member) return { status: 403, cuerpo: { error: 'No eres miembro de ese servidor', codigo: 'no_miembro' } };
        if (guild.ownerId === member.id || member.permissions.has(F.Administrator)) return null;
        const enCanal = (contexto && typeof contexto.permissionsFor === 'function' && contexto.permissionsFor(member)) || null;
        const tiene = (f) => member.permissions.has(F[f]) && (!enCanal || enCanal.has(F[f]));
        if (!tiene('ManageRoles')) {
            return { status: 403, cuerpo: { error: 'Para cambiar los permisos de un canal necesitas «Gestionar roles»', codigo: 'persona_sin_gestionar_roles' } };
        }
        const faltan = abre.filter((f) => !tiene(f));
        if (faltan.length) {
            return { status: 403, cuerpo: { error: 'No puedes dar permisos que tú no tienes', codigo: 'permisos_persona', permisos: faltan } };
        }
        return null;
    }

    // Overwrites de un canal/categoría en formato panel (con nombre para mostrar).
    function serializarOverwrites(canal, guild) {
        return canal.permissionOverwrites.cache.map((ov) => ({
            id: ov.id,
            nombre: ov.id === guild.id
                ? '@everyone'
                : (guild.roles.cache.get(ov.id)?.name || guild.members.cache.get(ov.id)?.displayName || ov.id),
            tipo: ov.type === 0 ? 'rol' : 'miembro',
            allow: ov.allow.toArray(),
            deny: ov.deny.toArray(),
        }));
    }

    function serializarCanal(canal, guild) {
        return {
            id: canal.id,
            nombre: canal.name,
            tipo: TIPO_DE_VALOR[canal.type] || 'otro',
            categoriaId: canal.parentId,
            posicion: canal.position,
            topic: canal.topic || null,
            nsfw: !!canal.nsfw,
            slowmode: canal.rateLimitPerUser || 0,
            bitrate: canal.bitrate || null,
            userLimit: canal.userLimit || null,
            overwrites: serializarOverwrites(canal, guild),
        };
    }

    function serializarCategoria(categoria, guild) {
        return {
            id: categoria.id,
            nombre: categoria.name,
            posicion: categoria.position,
            overwrites: serializarOverwrites(categoria, guild),
            canales: guild.channels.cache
                .filter((c) => c.parentId === categoria.id && esOrdenable(c))
                .sort(ordenDiscord)
                .map((c) => serializarCanal(c, guild)),
        };
    }

    // Catálogo de permisos por canal (para pintar los toggles del editor).
    router.get('/servidor/permisos-canal', (req, res) => res.json(PERMISOS_CANAL));

    // Árbol completo: categorías con sus canales + los canales sin categoría.
    router.get('/config/:guildId/canales/estructura', async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.json({ categorias: [], sinCategoria: [] });

            const categorias = guild.channels.cache
                .filter((c) => c.type === ChannelType.GuildCategory)
                .sort(ordenDiscord)
                .map((c) => serializarCategoria(c, guild));

            const sinCategoria = guild.channels.cache
                .filter((c) => !c.parentId && esOrdenable(c))
                .sort(ordenDiscord)
                .map((c) => serializarCanal(c, guild));

            // Para que el panel avise antes de guardar: si el servidor tiene la
            // Comunidad (anuncios, escenario) y qué permisos puede dar el bot.
            const sinMover = sinMoverRecientes.get(guild.id);
            const ordenSinMover = sinMover && sinMover.hasta > Date.now() ? sinMover.nombres : [];
            res.json({ categorias, sinCategoria, comunidad: esComunidad(guild), permisosBot: permisosDelBot(guild), ordenSinMover });
        } catch (error) {
            console.error('Error al obtener la estructura de canales:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Crear una categoría.
    router.post('/config/:guildId/canales/categorias', puedeEditar, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const nombre = String(req.body.nombre || '').trim().slice(0, 100);
            if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
            const antes = comprobarAntes(guild, { overwrites: req.body.overwrites })
                || await comprobarPersona(req, guild, { nuevos: construirOverwrites(req.body.overwrites) });
            if (antes) return res.status(antes.status).json(antes.cuerpo);

            const categoria = await guild.channels.create({
                name: nombre,
                type: ChannelType.GuildCategory,
                permissionOverwrites: construirOverwrites(req.body.overwrites),
            });
            res.json({ success: true, categoria: serializarCategoria(categoria, guild) });
        } catch (error) {
            console.error('Error al crear categoría:', error);
            responderError(res, error, 'No se pudo crear la categoría');
        }
    });

    // Editar una categoría (nombre, posición, permisos).
    router.patch('/config/:guildId/canales/categorias/:id', puedeEditar, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const categoria = guild.channels.cache.get(req.params.id);
            if (!categoria || categoria.type !== ChannelType.GuildCategory) return res.status(404).json({ error: 'Categoría no encontrada' });

            const cuerpo = req.body || {};
            const cambios = {};
            const nombre = cuerpo.nombre !== undefined ? String(cuerpo.nombre).trim().slice(0, 100) : '';
            if (nombre && nombre !== categoria.name) cambios.name = nombre;
            if (cuerpo.posicion !== undefined) {
                const posicion = Math.max(0, parseInt(cuerpo.posicion, 10) || 0);
                if (posicion !== categoria.position) cambios.position = posicion;
            }
            if (Array.isArray(cuerpo.overwrites)) {
                const permisos = overwritesConLosDeMiembro(categoria, cuerpo.overwrites, cuerpo.quitarMiembros);
                if (!mismosPermisos(categoria, permisos)) cambios.permissionOverwrites = permisos;
            }
            const antes = comprobarAntes(guild, { overwrites: cambios.permissionOverwrites ? cuerpo.overwrites : undefined, previos: previosDe(categoria), tocar: [categoria] })
                || (cambios.permissionOverwrites && await comprobarPersona(req, guild, { canalOCategoria: categoria, nuevos: cambios.permissionOverwrites, contexto: categoria }));
            if (antes) return res.status(antes.status).json(antes.cuerpo);
            const aviso = await guardarEnDiscord(categoria, cambios);

            res.json({ success: true, ...aviso, categoria: serializarCategoria(categoria, guild) });
        } catch (error) {
            console.error('Error al editar categoría:', error);
            responderError(res, error, 'No se pudo editar la categoría');
        }
    });

    // Eliminar una categoría (sus canales quedan sin categoría, como en Discord).
    router.delete('/config/:guildId/canales/categorias/:id', puedeEditar, exigeConfirmacion('borrar-categoria'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const categoria = guild.channels.cache.get(req.params.id);
            if (!categoria || categoria.type !== ChannelType.GuildCategory) return res.status(404).json({ error: 'Categoría no encontrada' });

            await categoria.delete();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar categoría:', error);
            responderError(res, error, 'No se pudo eliminar la categoría');
        }
    });

    // ¿Puede el bot mover este canal o categoría? Discord exige "Ver canal" y
    // "Gestionar canales" en CADA canal que se toca (los permisos del canal
    // pueden quitárselos aunque los tenga en el servidor).
    function puedeGestionar(canal, yo) {
        if (!yo || typeof canal.permissionsFor !== 'function') return true;
        const permisos = canal.permissionsFor(yo);
        return !!permisos && permisos.has([F.ViewChannel, F.ManageChannels]);
    }

    // Error de Discord -> respuesta para el panel, con un código que el panel
    // traduce a un mensaje claro (y el texto de Discord para lo que no se espera).
    function respuestaDeError(error, mensaje = 'No se pudo guardar el orden') {
        if (error && error.code === 50013) return { status: 403, cuerpo: { error: 'Al bot le faltan permisos en Discord', codigo: 'sin_permiso' } };
        if (error && (error.status === 429 || error.name === 'RateLimitError')) return { status: 429, cuerpo: { error: 'Discord está limitando los cambios', codigo: 'limite', segundos: segundosDeEspera(error) } };
        if (error && error.code === 30013) return { status: 400, cuerpo: { error: 'El servidor ya tiene el máximo de canales', codigo: 'max_canales' } };
        if (error && typeof error.code === 'number') {
            return { status: 502, cuerpo: { error: 'Discord ha rechazado el cambio', codigo: 'discord', detalle: String(error.message || '').slice(0, 300) } };
        }
        return { status: 500, cuerpo: { error: mensaje, codigo: 'error' } };
    }
    const responderError = (res, error, mensaje) => { const { status, cuerpo } = respuestaDeError(error, mensaje); res.status(status).json(cuerpo); };

    // Canales que Discord no dejó mover cuando el orden se aplicó en segundo plano
    // (respuesta «en cola»): servidor -> { nombres, hasta }.
    const sinMoverRecientes = new Map();

    // Tiempo que pide Discord antes de volver a intentarlo (en segundos).
    const segundosDeEspera = (error) => {
        const ms = Number(error?.retryAfter ?? error?.timeToReset ?? (error?.rawError?.retry_after ?? NaN) * 1000);
        return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.ceil(ms / 1000)) : 60;
    };

    // Aplica un orden en Discord: primero TODO en una sola petición (lo normal, y
    // así no se topa con su límite). Si Discord la rechaza por permisos (50013,
    // que tumba la petición entera aunque falle un solo canal), se prueba por
    // partes: las categorías y cada categoría con sus canales; en la parte que
    // vuelva a fallar, canal a canal. Así se guarda todo lo posible y se sabe
    // qué canal exacto no se ha podido mover.
    // Devuelve { hechos, fallidos: [nombres], error } (error: el que cortó, si lo hubo).
    async function aplicarOrden(guild, lote) {
        const cache = guild.channels.cache;
        // discord.js, al terminar, solo apunta en su memoria la POSICIÓN nueva de cada canal, no su categoría (llega
        // más tarde, cuando Discord avisa). Sin esto el panel, que vuelve a pedir la estructura nada más guardar,
        // veía el canal en su categoría de antes y, al mover otra cosa enseguida, lo devolvía allí (bug 2.7.25).
        const mandar = async (partes) => {
            await guild.channels.setPositions(partes);
            for (const p of partes) {
                const canal = cache.get(p.channel);
                if (canal && p.parent !== undefined) canal.parentId = p.parent || null;
            }
            return partes.length;
        };
        const esPermiso = (e) => e && e.code === 50013;
        try {
            return { hechos: await mandar(lote), fallidos: [] };
        } catch (error) {
            if (!esPermiso(error) || lote.length === 1) {
                return { hechos: 0, fallidos: esPermiso(error) ? [cache.get(lote[0].channel)?.name || lote[0].channel] : [], error: esPermiso(error) ? null : error };
            }
        }
        const grupos = new Map();
        for (const p of lote) {
            const canal = cache.get(p.channel);
            const clave = canal?.type === ChannelType.GuildCategory ? '#categorias' : (p.parent !== undefined ? p.parent || '' : canal?.parentId || '');
            if (!grupos.has(clave)) grupos.set(clave, []);
            grupos.get(clave).push(p);
        }
        let hechos = 0;
        const fallidos = [];
        for (const grupo of grupos.values()) {
            // Si todo era de un solo grupo, ese ya falló entero: directamente canal a canal.
            const intentos = grupos.size === 1 ? grupo.map((p) => [p]) : [grupo];
            while (intentos.length) {
                const partes = intentos.shift();
                try {
                    hechos += await mandar(partes);
                } catch (error) {
                    if (!esPermiso(error)) return { hechos, fallidos, error };
                    if (partes.length > 1) intentos.unshift(...partes.map((p) => [p]));
                    else fallidos.push(cache.get(partes[0].channel)?.name || partes[0].channel);
                }
            }
        }
        return { hechos, fallidos };
    }

    // Reordenar de golpe (arrastrar y soltar en el panel): el orden de las
    // categorías y, en el orden final, cada canal con la categoría donde queda.
    // Todo va en UNA llamada a Discord, así no se topa con su límite de cambios.
    // Solo se mandan las listas que cambian (las categorías si cambia su orden y,
    // de cada categoría, todos sus canales si cambia algo en ella): Discord
    // rechaza la petición entera si el bot no puede tocar uno solo de los canales,
    // así que un canal privado de otra categoría ya no impide ordenar el resto.
    router.put('/config/:guildId/canales/orden', puedeEditar, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const cuerpo = req.body || {}; // sin cuerpo JSON, Express 5 lo deja sin definir
            const cats = Array.isArray(cuerpo.categorias) ? cuerpo.categorias.map(String) : [];
            const lista = Array.isArray(cuerpo.canales) ? cuerpo.canales : [];
            if (cats.length > 100 || lista.length > 500) return res.status(400).json({ error: 'Demasiados canales' });

            // Lo que ya no existe en Discord (una sala de voz temporal que se cerró,
            // un ticket borrado… mientras se ordenaba) se salta: no hay nada que
            // colocar y no debe impedir guardar el resto. Lo que existe pero no es
            // del tipo correcto es una petición mal hecha (400).
            const esCategoria = (id) => guild.channels.cache.get(id)?.type === ChannelType.GuildCategory;
            const existe = (id) => guild.channels.cache.has(id);
            if (new Set(cats).size !== cats.length || !cats.every((id) => esCategoria(id) || !existe(id))) {
                return res.status(400).json({ error: 'Categoría no válida' });
            }
            let ignorados = 0;
            const catsVivas = cats.filter(esCategoria);
            ignorados += cats.length - catsVivas.length;

            // Orden pedido: categoría ('' = sin categoría) -> canales en orden.
            const pedido = new Map();
            const vistos = new Set();
            for (const it of lista) {
                const id = String(it && it.id);
                if (vistos.has(id)) return res.status(400).json({ error: 'Canal no válido' });
                vistos.add(id);
                const canal = guild.channels.cache.get(id);
                if (canal && !esOrdenable(canal)) return res.status(400).json({ error: 'Canal no válido' });
                const parent = it.categoriaId ? String(it.categoriaId) : '';
                if (parent && !esCategoria(parent) && existe(parent)) return res.status(400).json({ error: 'Categoría no válida' });
                // Canal borrado, o categoría de destino borrada: se salta.
                if (!canal || (parent && !esCategoria(parent))) { ignorados++; continue; }
                if (!pedido.has(parent)) pedido.set(parent, []);
                pedido.get(parent).push(id);
            }

            // Lo que hay ahora en Discord, en el orden en que lo enseña (solo lo pedido).
            const actuales = (filtro) => guild.channels.cache.filter(filtro).sort(ordenDiscord).map((c) => c.id);
            const iguales = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);

            const posiciones = [];
            const catsActuales = actuales((c) => c.type === ChannelType.GuildCategory && catsVivas.includes(c.id));
            if (!iguales(catsVivas, catsActuales)) catsVivas.forEach((id, i) => posiciones.push({ channel: id, position: i }));
            for (const [parent, ids] of pedido) {
                const antes = actuales((c) => (c.parentId || '') === parent && esOrdenable(c) && ids.includes(c.id));
                if (iguales(ids, antes)) continue;
                ids.forEach((id, i) => {
                    const nueva = { channel: id, position: i };
                    // Al cambiar de categoría NO se copian los permisos de la nueva:
                    // el canal conserva los suyos (como al editarlo a mano).
                    if ((guild.channels.cache.get(id).parentId || '') !== parent) Object.assign(nueva, { parent: parent || null, lockPermissions: false });
                    posiciones.push(nueva);
                });
            }
            if (!posiciones.length) return res.json({ success: true, sinCambios: true, ignorados });

            // Antes de llamar a Discord: ¿puede el bot tocar lo que se mueve (y las
            // categorías que reciben canales)? Discord rechaza la petición ENTERA si
            // falla uno solo, y con muchos cambios a la vez casi siempre caía algún
            // canal privado (staff, tickets…): no se guardaba nada y solo se podía
            // ir de uno en uno (bug 2.8.1). Ahora lo que no puede tocar se aparta,
            // se guarda el resto y el panel dice qué se ha quedado sin mover.
            const yo = guild.members.me;
            if (yo && !yo.permissions.has(F.ManageChannels)) {
                return res.status(403).json({ error: 'El bot no tiene "Gestionar canales" en el servidor', codigo: 'sin_permiso_servidor' });
            }
            const sinPermiso = new Set(); // nombres de lo que el bot no puede tocar
            const lote = posiciones.filter((p) => {
                const canal = guild.channels.cache.get(p.channel);
                if (!puedeGestionar(canal, yo)) { sinPermiso.add(canal.name); return false; }
                const destino = p.parent && guild.channels.cache.get(p.parent);
                if (destino && !puedeGestionar(destino, yo)) { sinPermiso.add(`${canal.name} → ${destino.name}`); return false; }
                return true;
            });
            if (!lote.length) {
                return res.status(403).json({ error: 'El bot no tiene permiso en algunos canales', codigo: 'sin_permiso', canales: [...sinPermiso].slice(0, 10) });
            }

            // Si Discord la retiene (su límite de cambios), se responde igual a los
            // pocos segundos: el orden se aplica solo en cuanto Discord lo permita.
            sinMoverRecientes.delete(guild.id);
            const peticion = aplicarOrden(guild, lote);
            let temporizador;
            const plazo = new Promise((resolve) => { temporizador = setTimeout(() => resolve('en-cola'), ESPERA_MAXIMA); });
            const resultado = await Promise.race([peticion, plazo]).finally(() => clearTimeout(temporizador));
            const noMovidos = (extra = []) => [...new Set([...sinPermiso, ...extra])].slice(0, 15);
            if (resultado === 'en-cola') {
                // Lo que Discord rechace ya en segundo plano se guarda un rato: el panel lo enseña al volver a pedir la estructura.
                peticion.then((r) => {
                    if (r.error) console.error(`Orden pendiente en Discord (servidor ${guild.id}):`, r.error.message);
                    if (r.fallidos.length) sinMoverRecientes.set(guild.id, { nombres: noMovidos(r.fallidos), hasta: Date.now() + 3 * 60 * 1000 });
                });
                return res.json({ success: true, aviso: 'en_cola', ignorados, noMovidos: noMovidos() });
            }
            // Nada se ha podido aplicar: el error de Discord tal cual (límite, permisos…).
            if (!resultado.hechos) {
                if (resultado.error) throw resultado.error;
                return res.status(403).json({ error: 'El bot no tiene permiso en algunos canales', codigo: 'sin_permiso', canales: noMovidos(resultado.fallidos) });
            }
            const respuesta = { success: true, ignorados, noMovidos: noMovidos(resultado.fallidos) };
            // Se aplicó una parte y luego Discord cortó (p. ej. su límite): se dice para volver a guardar.
            if (resultado.error) {
                const { codigo, segundos, detalle } = respuestaDeError(resultado.error).cuerpo;
                Object.assign(respuesta, { aviso: 'incompleto', codigo, segundos, detalle });
            }
            res.json(respuesta);
        } catch (error) {
            console.error('Error al reordenar canales:', error);
            const { status, cuerpo } = respuestaDeError(error);
            res.status(status).json(cuerpo);
        }
    });

    // Crear un canal (texto, voz, anuncios, foro o escenario).
    router.post('/config/:guildId/canales', puedeEditar, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });

            const { tipo, nombre, categoriaId, topic, nsfw, slowmode, bitrate, userLimit, overwrites } = req.body;
            const tipoDiscord = TIPOS[tipo];
            if (tipoDiscord === undefined) return res.status(400).json({ error: 'Tipo de canal no válido' });
            const nombreLimpio = String(nombre || '').trim().slice(0, 100);
            if (!nombreLimpio) return res.status(400).json({ error: 'El nombre es obligatorio' });
            if (SOLO_COMUNIDAD.has(tipoDiscord) && !esComunidad(guild)) {
                return res.status(400).json({ error: 'Ese tipo de canal solo existe en servidores con la Comunidad activada', codigo: 'requiere_comunidad' });
            }
            const categoria = categoriaId ? guild.channels.cache.get(String(categoriaId)) : null;
            if (categoriaId && categoria?.type !== ChannelType.GuildCategory) return res.status(400).json({ error: 'Categoría no válida' });
            const antes = comprobarAntes(guild, { overwrites, tocar: [categoria] })
                || await comprobarPersona(req, guild, { nuevos: construirOverwrites(overwrites), contexto: categoria });
            if (antes) return res.status(antes.status).json(antes.cuerpo);

            const opciones = {
                name: nombreLimpio,
                type: tipoDiscord,
                parent: categoriaId || undefined,
                permissionOverwrites: construirOverwrites(overwrites),
            };
            if ([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(tipoDiscord)) {
                if (topic !== undefined) opciones.topic = String(topic || '').slice(0, 1024);
                if (nsfw !== undefined) opciones.nsfw = !!nsfw;
                if (slowmode !== undefined && CON_MODO_LENTO.has(tipoDiscord)) opciones.rateLimitPerUser = Math.min(21600, Math.max(0, parseInt(slowmode, 10) || 0));
            }
            if ([ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(tipoDiscord)) {
                if (bitrate !== undefined) opciones.bitrate = Math.min(guild.maximumBitrate || 96000, Math.max(8000, parseInt(bitrate, 10) || 64000));
                if (userLimit !== undefined) opciones.userLimit = Math.min(99, Math.max(0, parseInt(userLimit, 10) || 0));
            }

            const canal = await guild.channels.create(opciones);
            res.json({ success: true, canal: serializarCanal(canal, guild) });
        } catch (error) {
            console.error('Error al crear canal:', error);
            responderError(res, error, 'No se pudo crear el canal');
        }
    });

    // Editar un canal (cualquier campo, incluida su categoría o sus permisos).
    router.patch('/config/:guildId/canales/:id', puedeEditar, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(req.params.id);
            if (!canal || canal.type === ChannelType.GuildCategory) return res.status(404).json({ error: 'Canal no encontrado' });

            const { nombre, categoriaId, posicion, topic, nsfw, slowmode, bitrate, userLimit, overwrites } = req.body || {};
            // Solo lo que cambia de verdad (el nombre y el tema tienen límite en Discord).
            const cambios = {};
            const poner = (clave, valor, actual) => { if (valor !== actual) cambios[clave] = valor; };
            if (nombre !== undefined && String(nombre).trim()) poner('name', String(nombre).trim().slice(0, 100), canal.name);
            if (categoriaId !== undefined) poner('parent', categoriaId || null, canal.parentId || null);
            if (posicion !== undefined) poner('position', Math.max(0, parseInt(posicion, 10) || 0), canal.position);
            if (topic !== undefined) poner('topic', String(topic || '').slice(0, 1024), canal.topic || '');
            if (nsfw !== undefined) poner('nsfw', !!nsfw, !!canal.nsfw);
            if (slowmode !== undefined && CON_MODO_LENTO.has(canal.type)) poner('rateLimitPerUser', Math.min(21600, Math.max(0, parseInt(slowmode, 10) || 0)), canal.rateLimitPerUser || 0);
            if (bitrate !== undefined) poner('bitrate', Math.min(guild.maximumBitrate || 96000, Math.max(8000, parseInt(bitrate, 10) || 64000)), canal.bitrate);
            if (userLimit !== undefined) poner('userLimit', Math.min(99, Math.max(0, parseInt(userLimit, 10) || 0)), canal.userLimit || 0);
            if (Array.isArray(overwrites)) {
                const permisos = overwritesConLosDeMiembro(canal, overwrites, req.body?.quitarMiembros);
                if (!mismosPermisos(canal, permisos)) cambios.permissionOverwrites = permisos;
            }
            const destino = cambios.parent ? guild.channels.cache.get(String(cambios.parent)) : null;
            if (cambios.parent && destino?.type !== ChannelType.GuildCategory) return res.status(400).json({ error: 'Categoría no válida' });
            const antes = comprobarAntes(guild, { overwrites: cambios.permissionOverwrites ? overwrites : undefined, previos: previosDe(canal), tocar: [canal, destino] })
                || (cambios.permissionOverwrites && await comprobarPersona(req, guild, { canalOCategoria: canal, nuevos: cambios.permissionOverwrites, contexto: canal }));
            if (antes) return res.status(antes.status).json(antes.cuerpo);
            const aviso = await guardarEnDiscord(canal, cambios);

            res.json({ success: true, ...aviso, canal: serializarCanal(canal, guild) });
        } catch (error) {
            console.error('Error al editar canal:', error);
            responderError(res, error, 'No se pudo editar el canal');
        }
    });

    // Eliminar un canal.
    router.delete('/config/:guildId/canales/:id', puedeEditar, exigeConfirmacion('borrar-canal'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(req.params.id);
            if (!canal || canal.type === ChannelType.GuildCategory) return res.status(404).json({ error: 'Canal no encontrado' });

            await canal.delete();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar canal:', error);
            responderError(res, error, 'No se pudo eliminar el canal');
        }
    });

    return router;
};
