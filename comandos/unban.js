const { PermissionsBitField } = require('discord.js');
const { primeraMencion } = require('../utils/mencion.js');
const Sancion = require('../models/Sancion.js');
const { revocarSancion } = require('../utils/moderationManager.js');
const { getConfigCached } = require('../utils/config.js');
const { miembroPuedeModerar } = require('../utils/permisos.js');
const { t } = require('../utils/i18n.js');
const { faltaPermiso } = require('../utils/sinPermiso.js');

module.exports = {
    name: 'unban',
    aliases: ['desbanear'], // en español también
    description: 'Removes a user’s ban. Usage: !unban <id or @user>',

    async execute(message, args, client) {
        const cfg = await getConfigCached(message.guild.id);
        if (!miembroPuedeModerar(message.member, cfg, PermissionsBitField.Flags.BanMembers)) {
            return message.reply(faltaPermiso(cfg, 'BanMembers', { rolModeracion: true }));
        }

        // El usuario está fuera del servidor: por mención o por ID en bruto.
        let userId = primeraMencion(message)?.id;
        if (!userId && /^\d{15,20}$/.test(args[0] || '')) userId = args[0];
        if (!userId) return message.reply(t(cfg, '❌ Indica a quién o su ID. Ej.: `/desbanear id-usuario: 123456789012345678`', '❌ Say who or give their ID. e.g. `/unban user-id: 123456789012345678`'));

        try {
            // Si hay un ban activo registrado, lo revocamos (desbanea + actualiza el registro).
            const activa = await Sancion.findOne({ guildId: message.guild.id, usuarioId: userId, accion: 'ban', activa: true, revocada: false });
            if (activa) {
                await revocarSancion(client, activa._id, { id: message.author.id, tag: message.author.username });
                return message.reply(t(cfg, '✅ Usuario desbaneado y registro actualizado.', '✅ User unbanned and record updated.'));
            }
            // Sin registro: desbaneo directo.
            await message.guild.members.unban(userId, t(cfg, `Desbaneado por ${message.author.username}`, `Unban by ${message.author.username}`));
            return message.reply(t(cfg, '✅ Usuario desbaneado.', '✅ User unbanned.'));
        } catch (e) {
            return message.reply(t(cfg, `❌ No se ha podido desbanear (¿estaba baneado?). ${e.message}`, `❌ Couldn’t unban (were they banned?). ${e.message}`));
        }
    },
};
