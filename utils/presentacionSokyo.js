// 👋 «Presentación de Sokyo»: el mensaje fijo que el staff deja en un canal (panel → Mi cuenta de los miembros, o
// `/ayuda publicar:Sí`). Lo ve todo el mundo; lo que se abre desde él (una zona del menú o «🏠 Abrir mi menú») sale
// solo para quien lo pide y en su idioma. Sus textos son los de la portada de /ayuda (utils/ayuda.js).
// Se mantiene al día solo: cada minuto se vuelve a armar y, si ha cambiado (funciones encendidas o apagadas,
// interruptores de los propietarios, idioma, versión nueva), se edita el mensaje.
const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, RESTJSONErrorCodes, PermissionsBitField } = require('discord.js');
const { t } = require('./i18n.js');

const CADA_MS = 60 * 1000;
const NO_EXISTE = [RESTJSONErrorCodes.UnknownMessage, RESTJSONErrorCodes.UnknownChannel];
const SIN_PERMISO = [RESTJSONErrorCodes.MissingAccess, RESTJSONErrorCodes.MissingPermissions];

// Además de poder escribir, «Leer el historial»: sin él no se puede encontrar el mensaje para ponerlo al día.
function puedePublicar(canal) {
    return require('./cuenta.js').puedePublicar(canal)
        && !!canal.permissionsFor(canal.guild.members.me)?.has(PermissionsBitField.Flags.ReadMessageHistory);
}

// El mensaje, en el idioma del bot en el servidor. Como lo ve un miembro: sin lo apagado.
function contenido(cfg) {
    const A = require('./ayuda.js');
    const idioma = t(cfg, 'es', 'en');
    const embed = new EmbedBuilder().setColor('#a855f7')
        .setTitle(t(idioma, '👋 Te presento a Sokyo', '👋 Meet Sokyo'))
        .setDescription(`${t(idioma, 'El bot de este servidor: juegos, mascotas, comunidad y ayuda, casi todo con botones.', 'This server’s bot: games, pets, community and help, almost all with buttons.')}\n\n${A.textoPortada(idioma)}`)
        .addFields(A.camposZonas(idioma, cfg))
        .setFooter({ text: t(idioma, '👀 Lo que abras desde aquí solo lo ves tú.', '👀 Whatever you open from here only you can see.') });
    const zonas = A.zonasVisibles(cfg);
    const filas = [];
    if (zonas.length) {
        filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
            .setCustomId('sokyopres:zona')
            .setPlaceholder(t(idioma, 'Elige una zona…', 'Pick a zone…'))
            .addOptions(A.opcionesZonas(idioma, zonas))));
    }
    filas.push(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('menu:abrir:').setEmoji('🏠').setLabel(t(idioma, 'Abrir mi menú', 'Open my menu')).setStyle(ButtonStyle.Success),
    ));
    return { embeds: [embed], components: filas, allowedMentions: { parse: [] } };
}

const firmaDe = (payload) => crypto.createHash('sha1').update(JSON.stringify({
    e: payload.embeds.map((x) => x.toJSON()), c: payload.components.map((x) => x.toJSON()),
})).digest('hex');

async function guardar(guildId, datos) {
    const ServidorConfig = require('../models/ServidorConfig.js');
    const set = Object.fromEntries(Object.entries(datos).map(([k, v]) => [`presentacionSokyo.${k}`, v]));
    await ServidorConfig.updateOne({ guildId }, { $set: set }, { upsert: true });
    require('./config.js').invalidateConfig(guildId);
}

// El mensaje publicado, o null si lo han borrado. Cualquier otro fallo (red, permisos) se lanza: no es «no está».
async function buscar(canal, mensajeId, opciones = {}) {
    try {
        return await canal.messages.fetch({ message: mensajeId, ...opciones });
    } catch (e) {
        if (NO_EXISTE.includes(e.code)) return null;
        throw e;
    }
}

// Publica en `canal`; si ya estaba en ese canal, lo actualiza. Si estaba en otro, el de allí se borra.
async function publicar(canal, cfg) {
    const payload = contenido(cfg || { guildId: canal.guild.id });
    const previo = cfg?.presentacionSokyo;
    let mensaje = previo?.mensajeId && previo.canalId === canal.id ? await buscar(canal, previo.mensajeId, { force: true }) : null;
    const actualizado = !!mensaje;
    if (mensaje) await mensaje.edit(payload);
    else mensaje = await canal.send(payload);
    if (previo?.mensajeId && previo.canalId && previo.canalId !== canal.id) {
        const viejo = canal.guild.channels?.cache?.get(previo.canalId);
        const msgViejo = viejo?.messages ? await buscar(viejo, previo.mensajeId).catch(() => null) : null;
        if (msgViejo && msgViejo.author?.id === canal.client?.user?.id) await msgViejo.delete().catch(() => {});
    }
    await guardar(canal.guild.id, { canalId: canal.id, mensajeId: mensaje.id, fecha: new Date(), firma: firmaDe(payload) });
    return { mensaje, actualizado };
}

// ¿Dónde está y sigue ahí? `existe`: true, false (lo han borrado) o null (ahora no se puede saber).
async function estado(guild, cfg) {
    const p = cfg?.presentacionSokyo;
    if (!p?.mensajeId) return { publicado: false, canalId: null, mensajeId: null, existe: null };
    const base = { publicado: true, canalId: p.canalId, mensajeId: p.mensajeId };
    const canal = guild.channels.cache.get(p.canalId);
    if (!canal?.messages) return { ...base, existe: false };
    try {
        return { ...base, existe: !!(await buscar(canal, p.mensajeId, { force: true })) };
    } catch (_) {
        return { ...base, existe: null };
    }
}

// Reescribe los publicados que hayan cambiado. Solo edita: nunca publica ni mueve.
async function ponerAlDia(client) {
    const ServidorConfig = require('../models/ServidorConfig.js');
    const docs = await ServidorConfig.find({ 'presentacionSokyo.mensajeId': { $ne: null, $exists: true } }).lean();
    let editados = 0;
    for (const cfg of docs) {
        try {
            const p = cfg.presentacionSokyo;
            const canal = client.guilds.cache.get(cfg.guildId)?.channels.cache.get(p.canalId);
            if (!canal?.messages) continue;
            const payload = contenido(cfg);
            const firma = firmaDe(payload);
            if (firma === p.firma) continue;
            try {
                const mensaje = await buscar(canal, p.mensajeId);
                if (mensaje) { await mensaje.edit(payload); editados += 1; }
            } catch (e) {
                if (!SIN_PERMISO.includes(e.code)) throw e; // lo demás se reintenta en un minuto
                console.warn(`Presentación de Sokyo de ${cfg.guildId}:`, e.message);
            }
            // Borrado o sin permisos: se apunta igual para no insistir cada minuto hasta que vuelva a cambiar algo.
            await guardar(cfg.guildId, { firma });
        } catch (e) {
            console.warn(`Presentación de Sokyo de ${cfg.guildId}:`, e.message);
        }
    }
    return editados;
}

let reloj = null;
let enMarcha = false;
function iniciar(client) {
    if (reloj) return;
    const pasada = async () => {
        if (enMarcha) return;
        enMarcha = true;
        try {
            await require('./config.js').esperarMongo();
            await require('./funciones.js').cargar(); // sin esto, al arrancar saldría lo que está en pausa
            await ponerAlDia(client);
        } catch (e) {
            console.warn('Presentación de Sokyo:', e.message);
        } finally { enMarcha = false; }
    };
    pasada();
    reloj = setInterval(pasada, CADA_MS);
    reloj.unref?.();
}

module.exports = { contenido, puedePublicar, publicar, estado, ponerAlDia, iniciar, firmaDe };
