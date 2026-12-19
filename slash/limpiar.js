const { SlashCommandBuilder, InteractionContextType, PermissionFlagsBits } = require('discord.js');
const L = require('../utils/limpiarMensajes.js');
const { miembroPuedeModerar } = require('../utils/permisos.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /limpiar cantidad [usuario] [solo_bots] [contiene] (2.7.25): borra de golpe los últimos mensajes del canal, en vez de
// uno por uno. La lógica (filtros, límite de 14 días, registro) está en utils/limpiarMensajes.js.
module.exports = {
    data: new SlashCommandBuilder()
        .setName('clear')
        .setNameLocalizations(ES('limpiar'))
        .setDescription('Delete the latest messages in this channel at once')
        .setDescriptionLocalizations(ES('Borra de golpe los últimos mensajes de este canal'))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .setContexts(InteractionContextType.Guild)
        .addIntegerOption((o) => o.setName('amount').setNameLocalizations(ES('cantidad'))
            .setDescription('How many messages to delete (1-100)').setDescriptionLocalizations(ES('Cuántos mensajes borrar (1-100)'))
            .setMinValue(1).setMaxValue(L.MAX).setRequired(true))
        .addUserOption((o) => o.setName('user').setNameLocalizations(ES('usuario'))
            .setDescription('Only messages from this person (optional)').setDescriptionLocalizations(ES('Solo los mensajes de esta persona (opcional)')))
        .addBooleanOption((o) => o.setName('bots').setNameLocalizations(ES('solo_bots'))
            .setDescription('Only messages from bots (optional)').setDescriptionLocalizations(ES('Solo los mensajes de bots (opcional)')))
        .addStringOption((o) => o.setName('contains').setNameLocalizations(ES('contiene'))
            .setDescription('Only messages that contain this text (optional)').setDescriptionLocalizations(ES('Solo los mensajes que contengan este texto (opcional)'))
            .setMaxLength(100)),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        if (!miembroPuedeModerar(interaction.member, cfg, PermissionFlagsBits.ManageMessages)) {
            return interaction.reply({ content: t(idioma, '❌ Necesitas el permiso **Gestionar mensajes** para limpiar el canal.', '❌ You need the **Manage Messages** permission to clear the channel.'), flags: 64 });
        }
        const canal = interaction.channel;
        if (!canal?.messages || !canal.bulkDelete) {
            return interaction.reply({ content: t(idioma, '❌ Aquí no se pueden borrar mensajes en bloque.', '❌ Messages can’t be bulk-deleted here.'), flags: 64 });
        }
        if (!L.botPuede(canal)) {
            return interaction.reply({ content: t(idioma, '❌ Me falta el permiso **Gestionar mensajes** (o **Leer el historial**) en este canal.', '❌ I’m missing **Manage Messages** (or **Read Message History**) in this channel.'), flags: 64 });
        }
        const usuario = interaction.options.getUser('user');
        const filtros = {
            usuarioId: usuario?.id || null,
            usuarioTag: usuario ? (usuario.globalName || usuario.username) : null,
            soloBots: !!interaction.options.getBoolean('bots'),
            texto: (interaction.options.getString('contains') || '').trim() || null,
        };
        await interaction.deferReply({ flags: 64 });
        try {
            const { mensajes, fijados } = await L.juntar(canal, { cantidad: interaction.options.getInteger('amount') || 10, filtros });
            if (!mensajes.length) {
                return interaction.editReply({ content: t(idioma, '🔎 No he encontrado mensajes que borrar con esos filtros.', '🔎 I couldn’t find any messages to delete with those filters.') + (fijados ? `\n${L.resumen(idioma, { borrados: 0, viejos: 0, fallidos: 0, fijados }).split('\n').slice(1).join('\n')}` : '') });
            }
            const r = await L.borrar(canal, mensajes);
            await interaction.editReply({ content: L.resumen(idioma, { ...r, fijados }) });
            if (r.borrados) await L.apuntar(client, interaction.guildId, { moderador: interaction.user, canal, ...r, filtros, cfg });
        } catch (e) {
            const sinPermiso = e?.code === 50013 || e?.code === 50001;
            await interaction.editReply({ content: sinPermiso
                ? t(idioma, '❌ Discord no me deja borrar aquí: me falta el permiso **Gestionar mensajes**.', '❌ Discord won’t let me delete here: I’m missing **Manage Messages**.')
                : t(idioma, '❌ No he podido limpiar el canal. Inténtalo otra vez en un momento.', '❌ I couldn’t clear the channel. Try again in a moment.') }).catch(() => {});
        }
    },
};
