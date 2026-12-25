const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const { enviarConReintento, ventanaConfesion } = require('../utils/confesiones.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /confesar [texto]: una confesión anónima en el canal de confesiones del servidor. Sin texto (2.8.3) se abre una
// ventana para escribirla con calma; si no sale (espera, palabra prohibida…), «Cambiarla y reenviar» la reabre con el texto.
module.exports = {
    data: new SlashCommandBuilder()
        .setName('confess')
        .setNameLocalizations(ES('confesar'))
        .setDescription('Send an anonymous confession')
        .setDescriptionLocalizations(ES('Envía una confesión anónima'))
        .setContexts(InteractionContextType.Guild)
        .addStringOption((o) => o.setName('text').setNameLocalizations(ES('texto'))
            .setDescription('Your confession (or leave it empty to write it in a window)')
            .setDescriptionLocalizations(ES('Tu confesión (o déjalo vacío para escribirla en una ventana)'))
            .setRequired(false).setMinLength(10).setMaxLength(1500)),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        const texto = interaction.options.getString('text');
        if (!texto) {
            if (!cfg?.confesiones?.activo || !cfg.confesiones.canalId) {
                return interaction.reply({ content: await enviarConReintento(interaction, cfg, '', idioma).then((r) => r.content), flags: 64 });
            }
            return interaction.showModal(ventanaConfesion(idioma));
        }
        await interaction.deferReply({ flags: 64 });
        await interaction.editReply(await enviarConReintento(interaction, cfg, texto, idioma));
    },
};
