const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /empezar (1.29.0). 2.7.5: una sola puerta: abre /menu (que a quien empieza le enseña los primeros pasos y el botón
// «Empieza aquí» con la guía de utils/empezar.js).
module.exports = {
    data: new SlashCommandBuilder()
        .setName('start')
        .setNameLocalizations(ES('empezar'))
        .setDescription('👋 New here? Opens your menu with the first steps (same as /menu)')
        .setDescriptionLocalizations(ES('👋 ¿Nuevo? Abre tu menú con los primeros pasos (igual que /menu)'))
        .setContexts(InteractionContextType.Guild),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        await interaction.deferReply({ flags: 64 });
        return interaction.editReply(await require('../utils/menu.js').vistaMenu(interaction, cfg || {}, idioma));
    },
};
