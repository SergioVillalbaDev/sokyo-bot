const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /mascotas reiniciar (2.7.26): empezar de cero con las mascotas (utils/reinicioMascotas.js). Sin @ son las tuyas
// (lo mismo que /mascotas menu → ⚙️ Ajustes); con @, las de otra persona (solo el staff: Gestionar servidor o el
// área Comunidad del panel). Va dentro de la puerta /mascotas (utils/catalogo.js, `partes`).
module.exports = {
    data: new SlashCommandBuilder()
        .setName('petsreset')
        .setNameLocalizations(ES('reiniciar-mascotas'))
        .setDescription('🔄 Start over with your pets (staff: someone else’s). Can be undone for 7 days')
        .setDescriptionLocalizations(ES('🔄 Empezar de cero con tus mascotas (staff: las de otra persona). Se deshace en 7 días'))
        .setContexts(InteractionContextType.Guild)
        .addUserOption((o) => o.setName('user').setNameLocalizations(ES('usuario')).setDescription('Staff only: whose pets to reset').setDescriptionLocalizations(ES('Solo staff: a quién reiniciarle las mascotas')).setRequired(false)),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        return require('../utils/reinicioMascotas.js').comando(interaction, cfg || {}, idioma);
    },
};
