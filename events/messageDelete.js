const { Events } = require('discord.js');
const Log = require('../models/Log.js');
const { getConfig, logActivo } = require('../utils/config.js');
const { enviarLogADiscord } = require('../utils/logsManager.js');
const { t } = require('../utils/i18n.js');
const Q = require('../utils/quienBorro.js');

// Texto de «Borrado por» (2.7.25). El autor sale del mensaje (si Discord lo tenía en memoria) y quién lo borró, del
// registro de auditoría (utils/quienBorro.js).
function textoBorradoPor(cfg, quien, autor) {
    if (quien.tipo === 'otro') {
        const persona = Q.nombrePersona(quien.ejecutor) || t(cfg, 'otra persona', 'someone else');
        return t(cfg, `🗑️ Borrado por: ${persona}`, `🗑️ Deleted by: ${persona}`);
    }
    if (quien.tipo === 'autor') {
        return autor
            ? t(cfg, '🗑️ Borrado por: su propio autor', '🗑️ Deleted by: its own author')
            : t(cfg, '🗑️ Borrado por: su autor (no consta que lo borrase otra persona)', '🗑️ Deleted by: its author (no record of anyone else deleting it)');
    }
    if (quien.tipo === 'sinPermiso') return t(cfg, '🗑️ Borrado por: no se sabe (al bot le falta el permiso «Ver registro de auditoría»)', '🗑️ Deleted by: unknown (the bot is missing the “View Audit Log” permission)');
    if (quien.tipo === 'desconocido') return t(cfg, '🗑️ Borrado por: no se sabe seguro (su autor u otra persona)', '🗑️ Deleted by: not sure (its author or someone else)');
    return t(cfg, '🗑️ Borrado por: no se ha podido saber', '🗑️ Deleted by: couldn’t be found out');
}

module.exports = {
    name: Events.MessageDelete,
    textoBorradoPor,
    async execute(message, client) {
        // Por privado no hay registro de servidor (antes se guardaba el mensaje privado en los logs, sin servidor).
        if (!message.guildId || message.author?.bot) return;
        // Lo borra el bot al convertirlo en confesión: apuntarlo diría quién la escribió.
        if (require('../utils/confesiones.js').esBorradoPorConfesion(message.id)) return;
        // Lo ha borrado /limpiar: ya lo apunta él (quién limpió y cuántos).
        if (require('../utils/limpiarMensajes.js').esDeLimpieza(message.id)) return;
        try {
            const cfg = await getConfig(message.guildId);
            if (!logActivo(cfg, 'mensajesBorrados')) return;
            const contenido = message.content ? `"${message.content}"` : t(cfg, '*(Mensaje antiguo / no está en caché)*', '*(Old message / not cached)*');
            const nombreCanal = message.channel?.name ? `#${message.channel.name}` : t(cfg, `Canal ${message.channelId}`, `Channel ${message.channelId}`);
            // Quién lo borró: se mira a la vez que se copian las imágenes (las dos cosas esperan un poco).
            const guild = message.guild || client.guilds?.cache?.get(message.guildId);
            const pQuien = Q.quienBorro(guild, { autorId: message.author?.id || null, canalId: message.channelId, momento: Date.now() }).catch(() => ({ tipo: 'error' }));
            // 2.5.5: las imágenes se copian al momento (el enlace de Discord deja de valer al borrar el mensaje), pequeñas
            // y con caducidad (utils/imagenesBorradas.js). Lo que no es imagen o no se pudo bajar, se nombra.
            const adjuntos = message.attachments ? [...message.attachments.values()] : [];
            const { copias, otros } = adjuntos.length ? await require('../utils/imagenesBorradas.js').copiar(message.guildId, adjuntos) : { copias: [], otros: [] };
            const imagenes = copias.map((c) => require('../utils/imagenesBorradas.js').urlPanel(message.guildId, c.archivo));
            const quien = await pQuien;
            // Si no estaba en memoria, el registro de auditoría a veces dice de quién era (cuando lo borró otro).
            let autor = message.author || null;
            if (!autor && quien.tipo === 'otro' && quien.objetivoId) {
                autor = client.users?.cache?.get(quien.objetivoId) || await client.users?.fetch?.(quien.objetivoId).catch(() => null) || { id: quien.objetivoId };
            }
            if (autor?.bot) return;
            const escritoPor = autor
                ? t(cfg, `✍️ Escrito por: ${Q.nombrePersona(autor)}`, `✍️ Written by: ${Q.nombrePersona(autor)}`)
                : t(cfg, '✍️ Escrito por: autor desconocido (el mensaje era antiguo y Discord ya no lo tenía guardado)', '✍️ Written by: unknown author (the message was old and Discord no longer had it stored)');
            const sinContenido = !message.content && adjuntos.length;
            const contenidoFinal = sinContenido ? t(cfg, '*(solo adjuntos)*', '*(attachments only)*') : contenido;
            const extra = otros.length ? t(cfg, `\nAdjuntos sin copia: ${otros.join(', ').slice(0, 300)}`, `\nAttachments without a copy: ${otros.join(', ').slice(0, 300)}`) : '';
            const log = await Log.create({
                guildId: message.guildId,
                categoria: 'Mensajes Borrados',
                accion: t(cfg, '🗑️ Mensaje eliminado', '🗑️ Message deleted'),
                usuario: autor?.username || t(cfg, 'Desconocido', 'Unknown'),
                detalles: [
                    escritoPor,
                    textoBorradoPor(cfg, quien, autor),
                    t(cfg, `Canal: ${nombreCanal}`, `Channel: ${nombreCanal}`),
                    t(cfg, `Contenido: ${contenidoFinal}`, `Content: ${contenidoFinal}`),
                ].join('\n') + extra,
                imagenes,
                color: '#e74c3c'
            });
            await enviarLogADiscord(client, log, { archivos: copias });
        } catch (error) { console.error('Error guardando log Delete:', error); }
    }
};
