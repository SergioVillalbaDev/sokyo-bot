const { Events } = require('discord.js');
const RolePanel = require('../models/RolePanel.js');
const { toggleRol, emojiDeReaccion } = require('../utils/rolePanelManager.js');

module.exports = {
    name: Events.MessageReactionAdd,
    async execute(reaction, user, _detalles, client) {
        if (user.bot) return;
        try {
            // El mensaje puede no estar en caché (partial): lo traemos.
            if (reaction.partial) await reaction.fetch();
            // Salón de la fama: cuenta las estrellas del mensaje.
            if (require('../utils/funciones.js').activa('salon', reaction.message.guildId)) await require('../utils/salonFama.js').alReaccionar(reaction, user, client).catch((e) => console.error('Salón de la fama:', e.message));
            const panel = await RolePanel.findOne({ messageId: reaction.message.id, tipo: 'reaccion' });
            if (!panel || !require('../utils/funciones.js').activa('roles', reaction.message.guildId)) return;

            const emoji = emojiDeReaccion(reaction);
            const item = panel.items.find((i) => i.emoji === emoji || i.emoji === reaction.emoji.name);
            if (!item) return;

            const member = await reaction.message.guild.members.fetch(user.id);
            // Reaccionar = añadir (soloAñadir: no alterna al reaccionar).
            await toggleRol(member, panel, item.roleId, { soloAñadir: true });
        } catch (e) {
            // 2.6.9: mensaje o miembro que ya no existe (10008 / 10007): nada que hacer, sin ensuciar el registro.
            if (e?.code === 10008 || e?.code === 10007) return;
            console.error('Error en reacción (añadir rol):', e.message);
        }
    },
};
