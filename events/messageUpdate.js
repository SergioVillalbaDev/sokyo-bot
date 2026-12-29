const { Events } = require('discord.js');
const Log = require('../models/Log.js');
const { getConfig, logActivo } = require('../utils/config.js');
const { enviarLogADiscord } = require('../utils/logsManager.js');
const { t } = require('../utils/i18n.js');
const bump = require('../utils/bump.js');

module.exports = {
    name: Events.MessageUpdate,
    async execute(oldMessage, newMessage, client) {
        try {
            // Si el mensaje nuevo no está en caché (partial), lo pedimos a Discord
            if (newMessage.partial) {
                try { newMessage = await newMessage.fetch(); } catch { return; }
            }

            // Crecimiento: DISBOARD edita su "pensando…" con el resultado del /bump.
            if (newMessage.author?.id === bump.DISBOARD_ID) {
                await bump.procesarMensaje(newMessage).catch((e) => console.error('Bump (DISBOARD):', e.message));
                return;
            }
            // 2.9.16: la vista previa de un enlace (un GIF de Tenor o Giphy) en el privado de un propietario va a su buzón.
            if (!newMessage.guildId && !newMessage.author?.bot) {
                await require('../utils/buzon.js').alActualizar(newMessage, client).catch((e) => console.error('Buzón (embeds):', e.message));
                return;
            }
            if (newMessage.author?.bot || !newMessage.guildId) return;
            // Discord también emite "update" al cargar la vista previa de un enlace;
            // solo las ediciones reales tienen editedTimestamp.
            if (!newMessage.editedTimestamp) return;
            // Evita registrar cuando solo se carga un enlace/imagen (mismo contenido).
            // Si el mensaje viejo era partial no tenemos su contenido, así que dejamos pasar.
            if (!oldMessage.partial && oldMessage.content === newMessage.content) return;

            const cfg = await getConfig(newMessage.guildId);
            // 2.5.2: lo editado pasa también por el automod (antes se escribía «hola» y luego se cambiaba por el enlace).
            // Sin saber quién es (no está en memoria tras un reinicio) no se sabría si es staff: se pide antes y, si no
            // llega, no se revisa (mejor eso que borrarle un mensaje a un admin).
            if (!newMessage.member && newMessage.guild) await newMessage.guild.members.fetch(newMessage.author.id).catch(() => null);
            const { revisarMensaje } = require('../utils/automod.js');
            if (newMessage.member && await revisarMensaje(newMessage, cfg, client, { edicion: true }).catch(() => false)) return;
            if (!logActivo(cfg, 'mensajesEditados')) return;

            const viejo = oldMessage.partial ? t(cfg, '*(No está en caché)*', '*(Not cached)*') : (oldMessage.content || t(cfg, '*(Vacío)*', '*(Empty)*'));
            const nuevo = newMessage.content || t(cfg, '*(Vacío)*', '*(Empty)*');
            const nombreCanal = newMessage.channel?.name ? `#${newMessage.channel.name}` : t(cfg, `Canal ${newMessage.channelId}`, `Channel ${newMessage.channelId}`);
            const imagenes = newMessage.attachments ? [...newMessage.attachments.values()].map((a) => a.url) : [];

            const log = await Log.create({
                guildId: newMessage.guildId,
                categoria: 'Mensajes Editados',
                accion: t(cfg, '✏️ Mensaje editado', '✏️ Message edited'),
                usuario: newMessage.author?.username || t(cfg, 'Desconocido', 'Unknown'),
                detalles: t(cfg, `Canal: ${nombreCanal}\n**Antes:** ${viejo}\n**Después:** ${nuevo}`, `Channel: ${nombreCanal}\n**Before:** ${viejo}\n**After:** ${nuevo}`),
                imagenes,
                color: '#f1c40f'
            });
            await enviarLogADiscord(client, log);
        } catch (error) { console.error('Error guardando log Update:', error); }
    }
};
