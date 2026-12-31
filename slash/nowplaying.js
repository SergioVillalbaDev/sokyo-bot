const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { formatDuration, COLOR_MUSICA } = require('../utils/musica.js');
const { t } = require('../utils/i18n.js');
const ES = (v) => ({ 'es-ES': v, 'es-419': v }); // nombres y textos en español

module.exports = {
    data: new SlashCommandBuilder()
        .setName('nowplaying')
        .setNameLocalizations(ES('sonando'))
        .setDescription('Show the song that’s playing right now')
        .setDescriptionLocalizations(ES('Lo que suena ahora, con sus botones')),

    async execute(interaction, client, cfg) {
        const player = require('../utils/musica.js').playerMusica(client, interaction.guildId);
        const track = player?.queue.current;
        if (!player || !track) {
            return interaction.reply({ content: t(cfg, '⏹️ Ahora mismo no hay nada sonando. Empieza con `/play` y el nombre de una canción.', '⏹️ Nothing is playing right now. Start with `/play` and a song name.'), flags: 64 });
        }

        // Barra de progreso visual.
        const total = track.info.duration || 0;
        const pos = player.position || 0;
        let barra = '';
        if (total > 0) {
            const longitud = 18;
            const lleno = Math.min(longitud, Math.round((pos / total) * longitud));
            barra = '▬'.repeat(lleno) + '🔘' + '▬'.repeat(Math.max(0, longitud - lleno));
            barra = `\n\`${formatDuration(pos)}\` ${barra} \`${formatDuration(total)}\``;
        }

        const embed = new EmbedBuilder()
            .setColor(COLOR_MUSICA)
            .setAuthor({ name: t(cfg, '🎶 Sonando ahora', '🎶 Now playing') })
            .setTitle(track.info.title)
            .setURL(track.info.uri || null)
            .setDescription(`**${track.info.author || t(cfg, 'Desconocido', 'Unknown')}**${barra}`);

        if (track.info.artworkUrl) embed.setThumbnail(track.info.artworkUrl);
        if (track.requester?.username) embed.setFooter({ text: t(cfg, `Pedido por ${track.requester.username}`, `Requested by ${track.requester.username}`) });

        return interaction.reply({ embeds: [embed] });
    },
};
