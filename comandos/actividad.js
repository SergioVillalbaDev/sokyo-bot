const { PermissionsBitField, EmbedBuilder } = require('discord.js');
const { primeraMencion } = require('../utils/mencion.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const RegistroMensaje = require('../models/RegistroMensaje.js');
const { getConfigCached } = require('../utils/config.js');
const { miembroPuedeModerar } = require('../utils/permisos.js');
const { t } = require('../utils/i18n.js');
const { faltaPermiso } = require('../utils/sinPermiso.js');

module.exports = {
    name: 'activity',
    aliases: ['actividad'], // en español también
    description: 'Show a user’s activity. Usage: !activity @user',

    async execute(message, args, client) {
        // Requiere permiso de moderación (es información sensible).
        const cfg = await getConfigCached(message.guild.id);
        if (!miembroPuedeModerar(message.member, cfg, PermissionsBitField.Flags.ModerateMembers)) {
            return message.reply(faltaPermiso(cfg, 'ModerateMembers', { rolModeracion: true }));
        }

        const target = primeraMencion(message);
        if (!target) return message.reply(t(cfg, '❌ Elige a un usuario. Ej.: `/actividad usuario: @alguien`', '❌ Pick a user. e.g. `/activity user: @someone`'));

        const act = await ActividadUsuario.findOne({ guildId: message.guild.id, userId: target.id });
        const ultimos = await RegistroMensaje.find({ guildId: message.guild.id, userId: target.id }).sort({ fecha: -1 }).limit(5);

        // ¿Está en voz AHORA MISMO? (estado en vivo, no la BD)
        const member = await message.guild.members.fetch(target.id).catch(() => null);
        const canalVozAhora = member?.voice?.channelId || null;

        // <t:unix:R> = "hace X" relativo, lo renderiza Discord.
        const rel = (d) => (d ? `<t:${Math.floor(new Date(d).getTime() / 1000)}:R>` : '—');

        const voz = canalVozAhora
            ? t(cfg, `🟢 **En voz ahora** en <#${canalVozAhora}>`, `🟢 **In voice now** in <#${canalVozAhora}>`)
            : (act?.ultimaVozFecha ? t(cfg, `${rel(act.ultimaVozFecha)} en <#${act.ultimaVozCanalId}>`, `${rel(act.ultimaVozFecha)} in <#${act.ultimaVozCanalId}>`) : t(cfg, 'Sin registro', 'No record'));

        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setAuthor({ name: t(cfg, `Actividad de ${target.username}`, `${target.username}’s activity`), iconURL: target.displayAvatarURL() })
            .addFields(
                { name: t(cfg, '💬 Último mensaje', '💬 Last message'), value: act?.ultimoMensajeFecha ? t(cfg, `${rel(act.ultimoMensajeFecha)} en <#${act.ultimoMensajeCanalId}>`, `${rel(act.ultimoMensajeFecha)} in <#${act.ultimoMensajeCanalId}>`) : t(cfg, 'Sin registro', 'No record'), inline: false },
                { name: t(cfg, '📊 Mensajes', '📊 Messages'), value: String(act?.mensajesTotal || 0), inline: true },
                { name: t(cfg, '🔊 Voz', '🔊 Voice'), value: voz, inline: true },
            );

        if (ultimos.length) {
            embed.addFields({
                name: t(cfg, '🗒️ Mensajes recientes', '🗒️ Recent messages'),
                value: ultimos.map((m) => `• ${m.contenido ? m.contenido.slice(0, 80) : t(cfg, '_(adjunto / vacío)_', '_(attachment / empty)_')}`).join('\n').slice(0, 1024),
            });
        }

        await message.reply({ embeds: [embed] });
    },
};
