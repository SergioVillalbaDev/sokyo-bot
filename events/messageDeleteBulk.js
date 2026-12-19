const { Events } = require('discord.js');
const Log = require('../models/Log.js');
const { getConfig, logActivo } = require('../utils/config.js');
const { enviarLogADiscord } = require('../utils/logsManager.js');
const { t } = require('../utils/i18n.js');
const Q = require('../utils/quienBorro.js');

// Borrado de muchos mensajes de golpe (2.7.25): lo hace un moderador con otro bot, Discord al banear con «borrar
// mensajes», etc. Se apunta UNA vez con cuántos fueron, quién lo hizo (registro de auditoría) y de quién eran.
// Los que borra /limpiar ya los apunta él (utils/limpiarMensajes.js).
module.exports = {
    name: Events.MessageBulkDelete,
    async execute(mensajes, canal, client) {
        const guildId = canal?.guildId || canal?.guild?.id;
        if (!guildId || !mensajes?.size) return;
        const L = require('../utils/limpiarMensajes.js');
        const lista = [...mensajes.values()];
        if (lista.every((m) => L.esDeLimpieza(m.id))) return;
        // Confesión: el bot la borra en bloque con un mensaje suyo para que no conste el autor. Apuntarla lo diría.
        const { esBorradoPorConfesion } = require('../utils/confesiones.js');
        if (lista.some((m) => esBorradoPorConfesion(m.id))) return;
        try {
            const cfg = await getConfig(guildId);
            if (!logActivo(cfg, 'mensajesBorrados')) return;
            const guild = canal.guild || client.guilds?.cache?.get(guildId);
            const quien = await Q.quienBorroBloque(guild, { canalId: canal.id, momento: Date.now(), excluirEjecutor: client.user?.id || null }).catch(() => ({ tipo: 'error' }));
            const borradoPor = quien.tipo === 'otro'
                ? t(cfg, `🗑️ Borrado por: ${Q.nombrePersona(quien.ejecutor) || '?'}`, `🗑️ Deleted by: ${Q.nombrePersona(quien.ejecutor) || '?'}`)
                : quien.tipo === 'sinPermiso'
                    ? t(cfg, '🗑️ Borrado por: no se sabe (al bot le falta el permiso «Ver registro de auditoría»)', '🗑️ Deleted by: unknown (the bot is missing the “View Audit Log” permission)')
                    : t(cfg, '🗑️ Borrado por: no se ha podido saber', '🗑️ Deleted by: couldn’t be found out');
            const autores = new Map(); let desconocidos = 0;
            for (const m of lista) {
                if (!m.author) { desconocidos++; continue; }
                const n = m.author.username;
                autores.set(n, (autores.get(n) || 0) + 1);
            }
            const deQuien = [...autores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([n, k]) => `${n} (${k})`);
            if (desconocidos) deQuien.push(t(cfg, `autor desconocido, mensajes antiguos (${desconocidos})`, `unknown author, old messages (${desconocidos})`));
            // Lo que se pueda leer, del más viejo al más nuevo, hasta llenar el registro.
            const textos = lista.filter((m) => m.content).sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0))
                .map((m) => `${m.author?.username || '?'}: ${m.content.replace(/\s+/g, ' ').slice(0, 150)}`);
            let contenido = '';
            for (const linea of textos) { if (contenido.length + linea.length > 2500) { contenido += '\n…'; break; } contenido += `\n${linea}`; }
            const log = await Log.create({
                guildId,
                categoria: 'Mensajes Borrados',
                accion: t(cfg, `🗑️ ${lista.length} mensajes eliminados de golpe`, `🗑️ ${lista.length} messages deleted at once`),
                usuario: autores.size === 1 ? [...autores.keys()][0] : t(cfg, 'Varios', 'Several'),
                detalles: [
                    t(cfg, `✍️ Escritos por: ${deQuien.join(', ')}`, `✍️ Written by: ${deQuien.join(', ')}`),
                    borradoPor,
                    t(cfg, `Canal: #${canal.name || canal.id}`, `Channel: #${canal.name || canal.id}`),
                    contenido ? t(cfg, `Contenido:${contenido}`, `Content:${contenido}`) : null,
                ].filter(Boolean).join('\n'),
                color: '#e74c3c',
            });
            await enviarLogADiscord(client, log);
        } catch (e) { console.error('Error guardando log de borrado en bloque:', e); }
    },
};
