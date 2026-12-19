const { ContextMenuCommandBuilder, ApplicationCommandType, InteractionContextType, PermissionFlagsBits } = require('discord.js');
const L = require('../utils/limpiarMensajes.js');
const { miembroPuedeModerar } = require('../utils/permisos.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');

// Clic derecho en un mensaje → Apps → «Borrar desde aquí hacia abajo» (2.7.25): borra ese mensaje y todos los que
// vinieron después en el canal (hasta 100). Para limpiar una conversación sin contar cuántos mensajes son.
module.exports = {
    data: new ContextMenuCommandBuilder()
        .setName('Delete from here down')
        .setNameLocalizations({ 'es-ES': 'Borrar desde aquí hacia abajo', 'es-419': 'Borrar desde aquí hacia abajo' })
        .setType(ApplicationCommandType.Message)
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        if (!miembroPuedeModerar(interaction.member, cfg, PermissionFlagsBits.ManageMessages)) {
            return interaction.reply({ content: t(idioma, '❌ Necesitas el permiso **Gestionar mensajes** para borrar mensajes.', '❌ You need the **Manage Messages** permission to delete messages.'), flags: 64 });
        }
        const canal = interaction.channel;
        if (!canal?.messages || !canal.bulkDelete) {
            return interaction.reply({ content: t(idioma, '❌ Aquí no se pueden borrar mensajes en bloque.', '❌ Messages can’t be bulk-deleted here.'), flags: 64 });
        }
        if (!L.botPuede(canal)) {
            return interaction.reply({ content: t(idioma, '❌ Me falta el permiso **Gestionar mensajes** (o **Leer el historial**) en este canal.', '❌ I’m missing **Manage Messages** (or **Read Message History**) in this channel.'), flags: 64 });
        }
        await interaction.deferReply({ flags: 64 });
        try {
            const { mensajes, fijados } = await L.juntar(canal, { desde: interaction.targetMessage });
            const r = await L.borrar(canal, mensajes);
            const tope = mensajes.length >= L.MAX ? t(idioma, `\nℹ️ Como mucho se borran ${L.MAX} de una vez: si quedan más, repítelo.`, `\nℹ️ At most ${L.MAX} are deleted at once: if there are more, do it again.`) : '';
            await interaction.editReply({ content: L.resumen(idioma, { ...r, fijados }) + tope });
            if (r.borrados) await L.apuntar(client, interaction.guildId, { moderador: interaction.user, canal, ...r, desde: true, cfg });
        } catch (e) {
            const sinPermiso = e?.code === 50013 || e?.code === 50001;
            await interaction.editReply({ content: sinPermiso
                ? t(idioma, '❌ Discord no me deja borrar aquí: me falta el permiso **Gestionar mensajes**.', '❌ Discord won’t let me delete here: I’m missing **Manage Messages**.')
                : t(idioma, '❌ No he podido borrar los mensajes. Inténtalo otra vez en un momento.', '❌ I couldn’t delete the messages. Try again in a moment.') }).catch(() => {});
        }
    },
};
