const { EmbedBuilder, ActionRowBuilder } = require('discord.js');
const { primeraMencion } = require('../utils/mencion.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const { progreso, adjuntoTarjeta } = require('../utils/niveles.js');
const { getConfigCached } = require('../utils/config.js');
const { t } = require('../utils/i18n.js');
const { botonWeb } = require('../utils/cuenta.js');
const { cifra } = require('../utils/numeros.js');

// 2.9.5: sin XP no hay puesto (antes salía «puesto #1» con el ranking vacío).
const puestoDe = async (guildId, xp) => (xp > 0 ? (await ActividadUsuario.countDocuments({ guildId, xp: { $gt: xp } })) + 1 : null);

module.exports = {
    name: 'level',
    aliases: ['nivel'], // en español también
    description: 'Show your level card. Usage: !level [@user]',

    async execute(message) {
        const cfg = await getConfigCached(message.guild.id);
        if (!cfg?.nivelesActivo) return message.reply(t(cfg, 'ℹ️ El sistema de niveles no está activado en este servidor.', 'ℹ️ The leveling system isn’t enabled on this server.'));

        const target = primeraMencion(message) || message.author;
        const member = await message.guild.members.fetch(target.id).catch(() => null);
        const dif = cfg.dificultad || 1;

        const doc = await ActividadUsuario.findOne({ guildId: message.guild.id, userId: target.id });
        const xp = doc?.xp || 0;
        const { nivel, actual, necesaria } = progreso(xp, dif);
        const rank = await puestoDe(message.guild.id, xp);
        const idi = t(cfg, 'es', 'en');
        const n = (v) => cifra(v, idi);

        // Tarjeta (imagen/GIF) si está disponible.
        if (cfg.tarjetaActiva !== false) {
            const adjunto = await adjuntoTarjeta(target.id, cfg, {
                avatarURL: target.displayAvatarURL({ extension: 'png', size: 256 }),
                nombre: member ? member.displayName : target.username,
                nivel, rank, xpActual: actual, xpNecesaria: necesaria,
            });
            // 3A: una línea de texto con lo esencial (por si la imagen no carga) y qué es la XP.
            if (adjunto) return message.reply({ content: t(cfg, `📈 **Nivel ${nivel}** · ${n(actual)}/${n(necesaria)} XP para el siguiente · ${rank ? `puesto #${n(rank)}` : 'aún sin puesto'}\n-# La XP se gana hablando en el servidor y en canales de voz.`, `📈 **Level ${nivel}** · ${n(actual)}/${n(necesaria)} XP to the next · ${rank ? `rank #${n(rank)}` : 'no rank yet'}\n-# XP is earned by chatting in the server and in voice channels.`), files: [adjunto], components: filaTarjeta(cfg, target, message), allowedMentions: { parse: [] } });
        }

        // Respaldo en embed.
        const llenos = Math.round((actual / necesaria) * 12);
        const barra = '█'.repeat(llenos) + '░'.repeat(12 - llenos);
        const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setAuthor({ name: t(cfg, `Nivel de ${target.username}`, `${target.username}’s level`), iconURL: target.displayAvatarURL() })
            .addFields(
                { name: t(cfg, 'Puesto', 'Rank'), value: rank ? `**#${n(rank)}**` : t(cfg, 'Aún sin puesto', 'No rank yet'), inline: true },
                { name: t(cfg, 'Nivel', 'Level'), value: `**${nivel}**`, inline: true },
                { name: t(cfg, 'XP total', 'Total XP'), value: `**${n(xp)}**`, inline: true },
                { name: t(cfg, 'Progreso', 'Progress'), value: `${barra}\n${n(actual)} / ${n(necesaria)} XP` },
            );
        await message.reply({ embeds: [embed], components: filaTarjeta(cfg, target, message) });
    },
};

// Con tu propia tarjeta, un botón para personalizarla en la web.
function filaTarjeta(cfg, target, message) {
    if (target.id !== message.author.id) return [];
    return [new ActionRowBuilder().addComponents(botonWeb(cfg, 'tarjeta', t(cfg, 'Personalizar mi tarjeta', 'Customise my card')))];
}
