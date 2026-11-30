const { Events } = require('discord.js');
const Log = require('../models/Log.js');
const { getConfig, logActivo } = require('../utils/config.js');
const { enviarLogADiscord } = require('../utils/logsManager.js');
const { t } = require('../utils/i18n.js');

module.exports = {
    name: Events.MessageDelete,
    async execute(message, client) {
        // Por privado no hay registro de servidor (antes se guardaba el mensaje privado en los logs, sin servidor).
        if (!message.guildId || message.author?.bot) return;
        // Lo borra el bot al convertirlo en confesión: apuntarlo diría quién la escribió.
        if (require('../utils/confesiones.js').esBorradoPorConfesion(message.id)) return;
        try {
            const cfg = await getConfig(message.guildId);
            if (!logActivo(cfg, 'mensajesBorrados')) return;
            const contenido = message.content ? `"${message.content}"` : t(cfg, '*(Mensaje antiguo / no está en caché)*', '*(Old message / not cached)*');
            const nombreCanal = message.channel?.name ? `#${message.channel.name}` : t(cfg, `Canal ${message.channelId}`, `Channel ${message.channelId}`);
            // 2.5.5: las imágenes se copian al momento (el enlace de Discord deja de valer al borrar el mensaje), pequeñas
            // y con caducidad (utils/imagenesBorradas.js). Lo que no es imagen o no se pudo bajar, se nombra.
            const adjuntos = message.attachments ? [...message.attachments.values()] : [];
            const { copias, otros } = adjuntos.length ? await require('../utils/imagenesBorradas.js').copiar(message.guildId, adjuntos) : { copias: [], otros: [] };
            const imagenes = copias.map((c) => require('../utils/imagenesBorradas.js').urlPanel(message.guildId, c.archivo));
            const sinContenido = !message.content && adjuntos.length;
            const contenidoFinal = sinContenido ? t(cfg, '*(solo adjuntos)*', '*(attachments only)*') : contenido;
            const extra = otros.length ? t(cfg, `\nAdjuntos sin copia: ${otros.join(', ').slice(0, 300)}`, `\nAttachments without a copy: ${otros.join(', ').slice(0, 300)}`) : '';
            const log = await Log.create({
                guildId: message.guildId,
                categoria: 'Mensajes Borrados',
                accion: t(cfg, '🗑️ Mensaje eliminado', '🗑️ Message deleted'),
                usuario: message.author?.username || t(cfg, 'Desconocido', 'Unknown'),
                detalles: t(cfg, `Canal: ${nombreCanal}\nContenido: ${contenidoFinal}`, `Channel: ${nombreCanal}\nContent: ${contenidoFinal}`) + extra,
                imagenes,
                color: '#e74c3c'
            });
            await enviarLogADiscord(client, log, { archivos: copias });
        } catch (error) { console.error('Error guardando log Delete:', error); }
    }
};
