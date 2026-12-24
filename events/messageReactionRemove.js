const { Events } = require('discord.js');
const RolePanel = require('../models/RolePanel.js');
const { emojiDeReaccion } = require('../utils/rolePanelManager.js');
const RolTemporal = require('../models/RolTemporal.js');

module.exports = {
    name: Events.MessageReactionRemove,
    async execute(reaction, user, _detalles, client) {
        if (user.bot) return;
        try {
            if (reaction.partial) await reaction.fetch();
            // Salón de la fama: si se quita una estrella, se actualiza el número.
            if (require('../utils/funciones.js').activa('salon', reaction.message.guildId)) await require('../utils/salonFama.js').alReaccionar(reaction, user, client).catch((e) => console.error('Salón de la fama:', e.message));
            const panel = await RolePanel.findOne({ messageId: reaction.message.id, tipo: 'reaccion' });
            if (!panel || !require('../utils/funciones.js').activa('roles', reaction.message.guildId)) return;
            if (panel.permitirQuitar === false) return; // este panel no permite quitarse el rol

            const emoji = emojiDeReaccion(reaction);
            const item = panel.items.find((i) => i.emoji === emoji || i.emoji === reaction.emoji.name);
            if (!item) return;

            const member = await reaction.message.guild.members.fetch(user.id);
            await member.roles.remove(item.roleId).catch(() => {});
            await RolTemporal.deleteMany({ guildId: panel.guildId, userId: member.id, roleId: item.roleId });
        } catch (e) {
            // 2.6.9: mensaje o miembro que ya no existe (10008 / 10007): nada que hacer, sin ensuciar el registro.
            if (e?.code === 10008 || e?.code === 10007) return;
            console.error('Error en reacción (quitar rol):', e.message);
        }
    },
};
