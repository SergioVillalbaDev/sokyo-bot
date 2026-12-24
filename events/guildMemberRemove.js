const { Events } = require('discord.js');
const Log = require('../models/Log.js');
const { getConfig, logActivo } = require('../utils/config.js');
const { marcarSalida } = require('../utils/embudo.js');
const { registrarSalida } = require('../utils/invitaciones.js');
const { enviarDespedida } = require('../utils/bienvenida.js');
const { enviarLogADiscord } = require('../utils/logsManager.js');
const { t } = require('../utils/i18n.js');

module.exports = {
    name: Events.GuildMemberRemove,
    async execute(member, client) {
        // --- Embudo de bienvenida A/B: anotar la salida para la retención ---
        try {
            await marcarSalida(member.guild.id, member.id);
        } catch (error) { console.error('Error marcando salida de embudo:', error.message); }

        // --- Crecimiento: si su invitación aún no contaba, ya no contará ---
        registrarSalida(member.guild.id, member.id).catch((e) => console.error('Error registrando salida (invitaciones):', e.message));

        let cfg;
        try {
            cfg = await getConfig(member.guild.id);
        } catch (error) { console.error('Error obteniendo config en guildMemberRemove:', error.message); return; }

        // --- Mensaje de despedida en el canal (editable, con embed/GIFs) ---
        if (!member.user.bot && require('../utils/funciones.js').activa('bienvenidas', member.guild.id)) {
            try {
                const r = await enviarDespedida(member, cfg);
                // Encendida pero no ha podido salir: que el staff lo vea en el Registro.
                if (r && r.error && cfg?.despedida?.activo) {
                    const log = await Log.create({
                        guildId: member.guild.id,
                        categoria: 'Salidas',
                        accion: t(cfg, '⚠️ No se pudo mandar la despedida', '⚠️ The goodbye message failed'),
                        usuario: member.user.username,
                        detalles: r.error,
                        color: '#e67e22'
                    });
                    await enviarLogADiscord(client, log);
                }
            } catch (error) { console.error('Error en mensaje de despedida:', error.message); }
        }

        try {
            if (!logActivo(cfg, 'salidas')) return;
            // Si el miembro no estaba en caché (partial) no sabemos sus roles.
            const roles = member.partial ? '?' : Math.max(0, member.roles.cache.size - 1);
            const log = await Log.create({
                guildId: member.guild.id,
                categoria: 'Salidas',
                accion: t(cfg, '🚶‍♂️ El usuario se ha ido', '🚶‍♂️ User left'),
                usuario: member.user.username,
                detalles: t(cfg, `Roles que tenía: ${roles}`, `Roles they had: ${roles}`),
                color: '#95a5a6'
            });
            await enviarLogADiscord(client, log);
        } catch (error) { console.error('Error guardando log Leave:', error); }
    }
};
