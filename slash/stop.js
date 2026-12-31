const { SlashCommandBuilder } = require('discord.js');
const { gateMusica } = require('../utils/musica.js');
const { t } = require('../utils/i18n.js');
const ES = (v) => ({ 'es-ES': v, 'es-419': v }); // nombres y textos en español

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stop')
        .setNameLocalizations(ES('parar'))
        .setDescription('Stop the music, clear the queue and leave the voice channel')
        .setDescriptionLocalizations(ES('Parar la música, vaciar la cola y salir del canal de voz')),

    async execute(interaction, client, cfg) {
        const voz = await gateMusica(interaction);
        if (!voz.ok) return interaction.reply({ content: voz.error, components: voz.components || [], flags: 64 });

        const player = require('../utils/musica.js').playerMusica(client, interaction.guildId);
        if (!player) {
            return interaction.reply({ content: t(cfg, '⏹️ No hay nada que detener.', '⏹️ There’s nothing to stop.'), flags: 64 });
        }

        await player.destroy();
        return interaction.reply(t(cfg, '⏹️ Música detenida y cola vaciada. ¡Hasta la próxima!', '⏹️ Music stopped and queue cleared. See you next time!'));
    },
};
