const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /mascotas menu (2.7.5): todo lo de tus mascotas en un solo sitio, con botones (utils/menu.js → vistaMascotas).
// Va dentro de la puerta /mascotas (utils/catalogo.js, `partes`); por eso no se registra suelto.
module.exports = {
    data: new SlashCommandBuilder()
        .setName('petsmenu')
        .setNameLocalizations(ES('menu-mascotas'))
        .setDescription('🐾 Everything about your pets in one place, with buttons')
        .setDescriptionLocalizations(ES('🐾 Todo lo de tus mascotas en un solo sitio, con botones'))
        .setContexts(InteractionContextType.Guild),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        await interaction.deferReply({ flags: 64 });
        return interaction.editReply(await require('../utils/menu.js').vistaMascotas(interaction, cfg || {}, idioma));
    },
};
