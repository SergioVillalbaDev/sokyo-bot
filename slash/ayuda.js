const { SlashCommandBuilder, ChannelType } = require('discord.js');
const { mensajeAyuda, mensajeBusqueda, esStaff } = require('../utils/ayuda.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');

const es = (texto) => ({ 'es-ES': texto, 'es-419': texto });

// /ayuda: qué puede hacer el bot, por categorías (solo lo ve quien lo pide). Con «publicar» o «canal», quien tiene
// «Gestionar servidor» deja la presentación fija en un canal (utils/presentacionSokyo.js).
async function publicarPresentacion(interaction, idioma) {
    const decir = (texto) => interaction.editReply({ content: texto });
    await interaction.deferReply({ flags: 64 });
    if (!interaction.guildId) return decir(t(idioma, '❌ La presentación se publica desde un canal de tu servidor.', '❌ Post the introduction from a channel in your server.'));
    if (!esStaff(interaction.memberPermissions)) {
        return decir(t(idioma, '❌ Para publicar la presentación necesitas el permiso «Gestionar servidor». Para ver la ayuda, escribe /ayuda sin nada más.', '❌ You need the “Manage Server” permission to post the introduction. For help, type /help on its own.'));
    }
    const canal = interaction.options.getChannel('channel') || interaction.channel;
    const { puedePublicar } = require('../utils/presentacionSokyo.js');
    if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(canal?.type) || !puedePublicar(canal)) {
        return decir(t(idioma, '❌ Ahí no puedo escribir. Elige un canal de texto donde pueda ver, leer el historial, enviar mensajes e insertar enlaces.', '❌ I can’t post there. Pick a text channel where I can view, read history, send messages and embed links.'));
    }
    const ServidorConfig = require('../models/ServidorConfig.js');
    const cfg = await ServidorConfig.findOne({ guildId: interaction.guildId }).lean();
    const { mensaje, actualizado } = await require('../utils/presentacionSokyo.js').publicar(canal, cfg || { guildId: interaction.guildId });
    return decir(actualizado
        ? t(idioma, `✅ Presentación actualizada en <#${canal.id}>: ${mensaje.url}`, `✅ Introduction updated in <#${canal.id}>: ${mensaje.url}`)
        : t(idioma, `✅ Presentación publicada en <#${canal.id}>: ${mensaje.url}`, `✅ Introduction posted in <#${canal.id}>: ${mensaje.url}`));
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('help')
        .setNameLocalizations(es('ayuda'))
        .setDescription('What Sokyo can do, explained by category')
        .setDescriptionLocalizations(es('Qué puede hacer Sokyo, explicado por categorías'))
        .addStringOption((o) => o.setName('search').setNameLocalizations(es('buscar'))
            .setDescription('What do you want to do? (e.g. earn gold, play music)')
            .setDescriptionLocalizations(es('¿Qué quieres hacer? (por ejemplo: ganar oro, poner música)'))
            .setMaxLength(80))
        .addBooleanOption((o) => o.setName('publish').setNameLocalizations(es('publicar'))
            .setDescription('Staff: post Sokyo’s introduction in a channel for everyone')
            .setDescriptionLocalizations(es('Staff: deja la presentación de Sokyo en un canal, para todos')))
        .addChannelOption((o) => o.setName('channel').setNameLocalizations(es('canal'))
            .setDescription('Staff: where to post it (empty: this channel)')
            .setDescriptionLocalizations(es('Staff: dónde publicarla (vacío: este canal)'))
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        const publicar = interaction.options?.getBoolean('publish');
        if (publicar === true || (publicar !== false && interaction.options?.getChannel('channel'))) return publicarPresentacion(interaction, idioma);
        const busca = interaction.options?.getString?.('search');
        const quien = { cfg: interaction.guildId ? cfg || { guildId: interaction.guildId } : null, staff: !!interaction.guildId && esStaff(interaction.memberPermissions), permisos: interaction.memberPermissions || null, usuarioId: interaction.user.id };
        if (busca && busca.trim()) return interaction.reply({ ...mensajeBusqueda(busca, idioma, quien), flags: 64 });
        await interaction.reply({ ...mensajeAyuda(idioma, (cfg && cfg.prefijo) || '!', { cfg: interaction.guildId ? cfg || { guildId: interaction.guildId } : null, staff: !!interaction.guildId && esStaff(interaction.memberPermissions), permisos: interaction.memberPermissions || null, usuarioId: interaction.user.id }), flags: 64 });
    },
};
