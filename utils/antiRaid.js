// ============================================================================
// antiRaid — Defensa frente a oleadas de entradas (raids) y filtrado de
// cuentas nuevas / multicuentas (alts) en el momento de entrar al servidor.
// Lo invoca events/guildMemberAdd.js. Reutiliza el motor de moderación y el
// helper de alertas del automod.
// ============================================================================
const { EmbedBuilder } = require('discord.js');
const { aplicarSancion } = require('./moderationManager.js');
const { enviarAlerta } = require('./automod.js');
const { enviarWebhook } = require('./webhooks.js');
const { t } = require('./i18n.js');

// Entradas recientes por servidor (ventana deslizante en memoria).
const entradas = new Map();   // guildId -> [timestamps]
// Bloqueos activos por raid.
const lockdown = new Map();   // guildId -> expira (ms)

// Limpieza periódica de estructuras en memoria.
setInterval(() => {
    const corte = Date.now() - 120000;
    for (const [g, arr] of entradas) {
        const vivos = arr.filter((t) => t > corte);
        if (vivos.length) entradas.set(g, vivos); else entradas.delete(g);
    }
    for (const [g, hasta] of lockdown) if (hasta <= Date.now()) lockdown.delete(g);
}, 60000).unref();

function enRaid(guildId) {
    const hasta = lockdown.get(guildId);
    return !!(hasta && hasta > Date.now());
}

// Rol de cuarentena con permisos de staff: no se da y se avisa en el registro (Seguridad),
// como mucho una vez cada 6 h por servidor para no llenarlo en una oleada de entradas.
const avisosRolPeligroso = new Map(); // guildId -> último aviso (ms)
async function avisarRolPeligroso(client, guild, peligro) {
    const ultimo = avisosRolPeligroso.get(guild.id) || 0;
    if (Date.now() - ultimo < 6 * 3600000) return;
    avisosRolPeligroso.set(guild.id, Date.now());
    await require('./accesoPanel.js').alertaSeguridad(client, guild.id, {
        accion: ['⚠️ Rol de cuarentena no dado', '⚠️ Quarantine role not given'], usuario: 'Sokyo',
        detalles: [`${peligro}\nCámbialo en el panel → Automod → «Cuentas nuevas / multicuentas».`, `The quarantine role has staff permissions, so the bot won’t give it to new members. Change it in the panel → Automod → “New accounts / alts”.`],
    });
}

// Edad de la cuenta en horas.
function edadHoras(user) {
    return (Date.now() - user.createdTimestamp) / 3600000;
}

// Acción directa contra un raider (sin DM ni registro individual: en un raid
// pueden ser cientos de cuentas y saturaría logs/MD).
async function actuarRaid(member, accion, timeoutMin, cfg) {
    const motivo = t(cfg, 'Anti-raid: oleada de entradas detectada', 'Anti-raid: join surge detected');
    try {
        if (accion === 'ban') return member.ban({ reason: motivo, deleteMessageSeconds: 3600 }).catch(() => {});
        if (accion === 'timeout') return member.timeout(Math.min(timeoutMin || 60, 40320) * 60000, motivo).catch(() => {});
        return member.kick(motivo).catch(() => {}); // kick por defecto
    } catch (e) { console.error('Anti-raid acción:', e.message); }
}

// Sanción individual (con registro + MD) para el filtro de cuentas nuevas.
async function sancionarMiembro(client, member, accion, motivo, timeoutMin) {
    const map = { kick: 'expulsion', ban: 'ban', timeout: 'timeout' };
    try {
        await aplicarSancion(client, {
            guildId: member.guild.id,
            usuarioId: member.id,
            tipo: { nombre: 'Automod', accion: map[accion] || 'timeout', duracionMin: accion === 'timeout' ? (timeoutMin || 60) : 0 },
            motivo: `[Automod] ${motivo}`,
            moderador: { id: client.user.id, tag: 'Automod' },
        });
    } catch (e) { console.error('Automod (cuenta nueva):', e.message); }
}

// Revisa una entrada de miembro. Devuelve true si el miembro fue gestionado
// por el anti-raid (para que guildMemberAdd no siga con el autorol normal).
async function revisarEntrada(member, cfg, client) {
    const am = cfg && cfg.automod;
    if (!am || !am.activo || member.user.bot) return false;
    const guild = member.guild;
    let gestionado = false;

    // --- Anti-raid ---
    if (am.antiRaid?.activo) {
        const r = am.antiRaid;
        const ahora = Date.now();
        const lista = (entradas.get(guild.id) || []).filter((t) => ahora - t < (r.enSegundos || 10) * 1000);
        lista.push(ahora);
        entradas.set(guild.id, lista);

        // ¿Se acaba de superar el umbral? Activamos el bloqueo y avisamos una vez.
        if (!enRaid(guild.id) && lista.length >= (r.uniones || 8)) {
            lockdown.set(guild.id, ahora + (r.lockdownMin || 10) * 60000);
            const embed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle(t(cfg, '🚨 Posible RAID detectado', '🚨 Possible RAID detected'))
                .setDescription(t(cfg,
                    `**${lista.length}** cuentas se unieron en ~${r.enSegundos}s.\nBloqueo activado durante **${r.lockdownMin} min** (acción: ${r.accion}).`,
                    `**${lista.length}** accounts joined in ~${r.enSegundos}s.\nLockdown enabled for **${r.lockdownMin} min** (action: ${r.accion}).`))
                .setTimestamp();
            await enviarAlerta(client, guild, am, { embeds: [embed] });
            require('./mascota.js').susto(client, guild.id).catch(() => {});
            // Webhook saliente (Pro): avisa del raid a un endpoint externo.
            enviarWebhook(cfg, 'raid', {
                text: `🚨 Possible RAID in ${guild.name}: ${lista.length} accounts in ~${r.enSegundos}s. Lockdown ${r.lockdownMin} min.`,
                data: { uniones: lista.length, enSegundos: r.enSegundos, lockdownMin: r.lockdownMin, accion: r.accion },
            }).catch(() => {});
        }

        if (enRaid(guild.id)) {
            // Filtro opcional por edad de cuenta (0 = todas).
            if (!r.edadMinHoras || edadHoras(member.user) < r.edadMinHoras) {
                await actuarRaid(member, r.accion, r.timeoutMin, cfg);
                return true; // gestionado: no seguimos con cuentas nuevas ni autorol
            }
        }
    }

    // --- Cuentas nuevas / multicuentas ---
    if (am.cuentasNuevas?.activo) {
        const c = am.cuentasNuevas;
        const edadH = edadHoras(member.user);
        const esNueva = edadH < (c.edadMinHoras || 72);
        const sinAvatar = c.sinAvatar && !member.user.avatar;

        if (esNueva || sinAvatar) {
            const razones = [];
            if (esNueva) razones.push(t(cfg,
                edadH < 1 ? `creada hace ${Math.max(1, Math.round(edadH * 60))} min` : `creada hace ${Math.round(edadH)} h`,
                edadH < 1 ? `created ${Math.max(1, Math.round(edadH * 60))} min ago` : `created ${Math.round(edadH)} h ago`));
            if (sinAvatar) razones.push(t(cfg, 'sin avatar', 'no avatar'));
            const motivo = t(cfg, `Cuenta sospechosa (${razones.join(', ')})`, `Suspicious account (${razones.join(', ')})`);

            // Rol de cuarentena opcional.
            // Nunca uno con permisos de staff (CAL-0004): se le daría a cualquiera que entre.
            if (c.asignarRolId) {
                const rol = guild.roles.cache.get(c.asignarRolId);
                const peligro = rol && require('./permisos.js').errorRolPeligroso(rol);
                if (peligro) await avisarRolPeligroso(client, guild, peligro);
                else if (rol && rol.editable) await member.roles.add(rol).catch(() => {});
            }

            if (c.accion === 'alerta') {
                const embed = new EmbedBuilder()
                    .setColor(0xf1c40f)
                    .setAuthor({ name: `⚠️ ${member.user.username}`, iconURL: member.user.displayAvatarURL?.() || undefined })
                    .setDescription(t(cfg, `<@${member.id}> acaba de entrar. ${motivo}.`, `<@${member.id}> just joined. ${motivo}.`))
                    .setFooter({ text: `ID: ${member.id}` })
                    .setTimestamp();
                await enviarAlerta(client, guild, am, { embeds: [embed] });
            } else {
                await sancionarMiembro(client, member, c.accion, motivo, c.timeoutMin);
                gestionado = true;
            }
        }
    }

    return gestionado;
}

module.exports = { revisarEntrada };
