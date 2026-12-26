// ============================================================================
// moderationManager — toda la lógica de moderación del Centro de Mando.
// Aplica la acción en Discord (aviso/timeout/expulsión/ban), guarda el registro
// completo, avisa por DM al usuario, lo publica en el canal de mod-logs y
// gestiona la expiración automática de los bans temporales.
// ============================================================================
const { EmbedBuilder } = require('discord.js');
const Sancion = require('../models/Sancion.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const { enviarWebhook } = require('./webhooks.js');
const { t } = require('./i18n.js');

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000; // límite nativo de Discord: 28 días

function metaFor(cfg) {
    return {
        aviso: { etiqueta: t(cfg, 'Aviso', 'Warning'), color: 0xf1c40f, emoji: '⚠️' },
        timeout: { etiqueta: t(cfg, 'Timeout', 'Timeout'), color: 0xe67e22, emoji: '🔇' },
        expulsion: { etiqueta: t(cfg, 'Expulsión', 'Kick'), color: 0xe74c3c, emoji: '👢' },
        ban: { etiqueta: t(cfg, 'Ban', 'Ban'), color: 0x992d22, emoji: '🔨' },
    };
}
// Metadatos por defecto (inglés) para los sitios que aún no tienen cfg a mano
// (p. ej. claves internas / fallback de tipoNombre en la BD).
const META = {
    aviso: { etiqueta: 'Warning', color: 0xf1c40f, emoji: '⚠️' },
    timeout: { etiqueta: 'Timeout', color: 0xe67e22, emoji: '🔇' },
    expulsion: { etiqueta: 'Kick', color: 0xe74c3c, emoji: '👢' },
    ban: { etiqueta: 'Ban', color: 0x992d22, emoji: '🔨' },
};

// Texto legible de la duración (para DMs y logs).
function duracionTexto(min, cfg) {
    if (!min || min <= 0) return t(cfg, 'permanente', 'permanent');
    if (min < 60) return `${min} min`;
    if (min < 1440) return t(cfg, `${Math.round(min / 60)} h`, `${Math.round(min / 60)} h`);
    const d = Math.round(min / 1440);
    return t(cfg, d === 1 ? '1 día' : `${d} días`, d === 1 ? '1 day' : `${d} days`);
}

// Aplica una sanción completa. `tipo` puede ser un TipoSancion o un objeto suelto.
// Devuelve el documento Sancion creado.
// El motivo que ve Discord (registro de auditoría): como mucho 512 letras o rechaza la sanción entera.
const razonDiscord = (x) => (x ? String(x).slice(0, 500) : undefined);

async function aplicarSancion(client, { guildId, usuarioId, tipo, motivo = '', pruebas = [], moderador = null }) {
    // Cargamos la config primero (solo necesitamos el guildId) para poder
    // traducir también los mensajes de error que vienen a continuación.
    const cfg = await ServidorConfig.findOne({ guildId });

    const guild = client.guilds.cache.get(guildId);
    if (!guild) throw new Error(t(cfg, 'Servidor no encontrado', 'Server not found'));

    const member = await guild.members.fetch(usuarioId).catch(() => null);
    const usuario = member ? member.user : await client.users.fetch(usuarioId).catch(() => null);
    if (!usuario) throw new Error(t(cfg, 'Usuario no encontrado', 'User not found'));

    // Protecciones de jerarquía/seguridad.
    if (usuarioId === guild.ownerId) throw new Error(t(cfg, 'No puedes sancionar al dueño del servidor', 'You can’t sanction the server owner'));
    if (member && !member.manageable && tipo.accion !== 'aviso') {
        throw new Error(t(cfg, 'El bot no puede sancionar a este usuario (jerarquía de roles)', 'The bot can’t sanction this user (role hierarchy)'));
    }

    // Como en Discord: nadie puede sancionar a quien tenga un rol igual o superior al
    // suyo, ni a sí mismo (si no, un moderador podía echar a un administrador a
    // través del bot). No aplica al propio bot (automod) ni a los propietarios del
    // bot desde el panel (moderador.sinLimite).
    if (moderador && moderador.id && moderador.id !== client.user.id && !moderador.sinLimite) {
        if (moderador.id === usuarioId) throw new Error(t(cfg, 'No puedes sancionarte a ti mismo', 'You can’t sanction yourself'));
        if (member && moderador.id !== guild.ownerId) {
            const mod = await guild.members.fetch(moderador.id).catch(() => null);
            if (!mod || member.roles.highest.position >= mod.roles.highest.position) {
                throw new Error(t(cfg, 'No puedes sancionar a alguien con un rol igual o superior al tuyo', 'You can’t sanction someone whose role is equal to or higher than yours'));
            }
        }
    }

    const expiraEn = tipo.duracionMin > 0 ? new Date(Date.now() + tipo.duracionMin * 60000) : null;

    // CAL-0017: antes de avisarle por privado se mira que el bot PUEDE hacerlo (permiso y jerarquía); si no, el
    // aviso llegaba y la sanción fallaba después.
    if ((tipo.accion === 'timeout' || tipo.accion === 'expulsion') && !member) {
        throw new Error(t(cfg, 'El usuario no está en el servidor', 'The user is not in the server'));
    }
    const falta = permisoQueFalta(guild, member, tipo.accion, cfg);
    if (falta) throw new Error(falta);

    const avisar = cfg?.dmSancion !== false;
    // Expulsar o banear: el privado va ANTES (después ya no se le puede escribir). Si aun así Discord la rechaza, se
    // le manda una corrección para que no crea que está sancionado.
    const avisoAntes = tipo.accion === 'expulsion' || tipo.accion === 'ban';
    let avisado = false;
    if (avisar && avisoAntes) {
        avisado = await enviarDM(guild, usuario, tipo, motivo, cfg).then(() => true, () => false);
    }

    // Acción en Discord.
    try {
        if (tipo.accion === 'timeout') {
            const ms = Math.min((tipo.duracionMin || 0) * 60000 || 60000, MAX_TIMEOUT_MS);
            await member.timeout(ms, razonDiscord(motivo || tipo.nombre));
        } else if (tipo.accion === 'expulsion') {
            await member.kick(razonDiscord(motivo || tipo.nombre));
        } else if (tipo.accion === 'ban') {
            await guild.members.ban(usuarioId, {
                reason: razonDiscord(motivo || tipo.nombre),
                deleteMessageSeconds: Math.min((tipo.borrarMensajesHoras || 0) * 3600, 604800),
            });
        }
    } catch (e) {
        if (avisado) await enviarCorreccionDM(guild, usuario, cfg).catch(() => {});
        throw e;
    }
    // 'aviso' no hace nada en Discord: solo registro + DM. El aviso y el aislamiento se avisan cuando ya están puestos.
    if (avisar && !avisoAntes) await enviarDM(guild, usuario, tipo, motivo, cfg).catch(() => {});

    try { require('./mascota.js').registrarIncidente(guildId); } catch { /* opcional */ }
    const sancion = await Sancion.create({
        guildId,
        usuarioId,
        usuarioTag: usuario.username,
        usuarioAvatar: usuario.displayAvatarURL?.({ size: 64 }) || null,
        moderadorId: moderador?.id || null,
        moderadorTag: moderador?.tag || 'Web Panel',
        tipoNombre: tipo.nombre || metaFor(cfg)[tipo.accion]?.etiqueta,
        accion: tipo.accion,
        motivo,
        duracionMin: tipo.duracionMin || 0,
        pruebas: Array.isArray(pruebas) ? pruebas.slice(0, 10) : [],
        expiraEn,
        activa: tipo.accion === 'ban', // los bans quedan "activos" para poder revocarlos / expirarlos
    });

    await registrarEnCanal(client, guild, sancion).catch(() => {});

    // Webhook saliente (Pro): avisa a un endpoint externo de la sanción.
    const meta = META[sancion.accion] || META.aviso;
    enviarWebhook(cfg, 'sancion', {
        text: `${meta.emoji} ${meta.etiqueta}: ${sancion.usuarioTag} (${sancion.usuarioId})${motivo ? `: ${motivo}` : ''}`,
        data: {
            usuarioId: sancion.usuarioId, usuarioTag: sancion.usuarioTag, accion: sancion.accion,
            motivo, duracionMin: sancion.duracionMin, moderador: sancion.moderadorTag, sancionId: String(sancion._id),
        },
    }).catch(() => {});

    return sancion;
}

// Aplica la MISMA sanción a varios usuarios a la vez (limpieza de raids, oleadas
// de spam, etc.). Reutiliza aplicarSancion por cada uno, así cada acción queda
// registrada por separado en el historial (auditoría completa). No se corta al
// primer fallo: devuelve el resumen de aplicadas y fallidas.
async function aplicarSancionMasiva(client, { guildId, usuarioIds = [], tipo, motivo = '', moderador = null }) {
    const unicos = [...new Set((usuarioIds || []).map((s) => String(s).trim()).filter(Boolean))];
    const aplicadas = [];
    const fallidas = [];
    for (const usuarioId of unicos) {
        try {
            const s = await aplicarSancion(client, { guildId, usuarioId, tipo, motivo, moderador });
            aplicadas.push({ usuarioId, sancionId: String(s._id) });
        } catch (e) {
            fallidas.push({ usuarioId, error: e.message || 'Error' });
        }
    }
    return { aplicadas, fallidas, total: unicos.length };
}

// Revoca una sanción: quita el ban / levanta el timeout y marca el registro.
async function revocarSancion(client, sancionId, moderador = null) {
    const s = await Sancion.findById(sancionId);
    if (!s) throw new Error('Sanction not found');
    const cfg = await ServidorConfig.findOne({ guildId: s.guildId });
    if (s.revocada) throw new Error(t(cfg, 'Esta sanción ya había sido revocada', 'This sanction was already revoked'));

    // Primero en Discord: si no deja quitarla (falta el permiso, jerarquía…), se dice y el registro no se toca
    // (antes se ignoraba el fallo y «Revocar»/«Deshacer» decían que estaba hecho con la persona aún baneada).
    // Solo cuenta como hecho si ya no estaba (10026: sin ban; 10007: ya no está en el servidor).
    const guild = client.guilds.cache.get(s.guildId);
    if (guild) {
        try {
            if (s.accion === 'ban') {
                await guild.members.unban(s.usuarioId, `Revoked by ${moderador?.tag || 'Web Panel'}`);
            } else if (s.accion === 'timeout') {
                const m = await guild.members.fetch(s.usuarioId).catch(() => null);
                if (m) await m.timeout(null);
            }
        } catch (e) {
            if (e?.code !== 10026 && e?.code !== 10007) {
                const err = new Error(e?.code === 50013
                    ? (s.accion === 'ban'
                        ? t(cfg, 'Discord no ha dejado quitar el ban: el bot necesita el permiso «Banear miembros».', 'Discord didn’t let the bot remove the ban: it needs the “Ban Members” permission.')
                        : t(cfg, 'Discord no ha dejado quitar el aislamiento: el bot necesita «Aislar temporalmente a miembros» y estar por encima de su rol.', 'Discord didn’t let the bot remove the timeout: it needs “Timeout Members” and to be above their role.'))
                    : t(cfg, `Discord no ha dejado quitarla, así que sigue puesta. Inténtalo otra vez en un momento. (${e?.message || 'error'})`, `Discord didn’t let the bot remove it, so it’s still in place. Try again in a moment. (${e?.message || 'error'})`));
                err.code = e?.code;
                throw err;
            }
        }
    }

    s.activa = false;
    s.revocada = true;
    s.revocadaPor = moderador?.tag || 'Web Panel';
    s.revocadaFecha = new Date();
    await s.save();
    return s;
}

// Barredor: desbanea los bans temporales que ya expiraron. Lo llama ready.js.
async function barrerSancionesVencidas(client) {
    const vencidas = await Sancion.find({ accion: 'ban', activa: true, expiraEn: { $ne: null, $lte: new Date() } }).limit(50);
    for (const s of vencidas) {
        // 2.5.2: solo se da por terminado si se ha quitado de verdad (o ya no estaba, o el bot ya no está en el
        // servidor). Si Discord no deja (falta el permiso), se reintenta en la siguiente pasada en vez de dejarlo
        // baneado para siempre sin que nadie lo sepa.
        let hecho = true;
        try {
            const guild = client.guilds.cache.get(s.guildId);
            if (guild) {
                await guild.members.unban(s.usuarioId, 'Temporary ban expired').catch((e) => {
                    if (e?.code !== 10026) { hecho = false; console.warn(`Ban temporal de ${s.usuarioId} en ${s.guildId}: no se ha podido quitar (${e?.message})`); }
                });
            }
        } catch (e) { hecho = false; console.error('Error desbaneando (expiración):', e.message); }
        if (!hecho) continue;
        s.activa = false;
        await s.save().catch((e) => console.error('Ban temporal (guardar):', e.message));
    }
}

// --- Helpers ---

// Lo que le falta al bot para hacer esa acción con esa persona (texto para enseñar) o null si puede.
function permisoQueFalta(guild, member, accion, cfg) {
    const yo = guild.members?.me;
    if (!yo || accion === 'aviso') return null;
    const { PermissionsBitField } = require('discord.js');
    const F = PermissionsBitField.Flags;
    if (accion === 'timeout') {
        if (!yo.permissions.has(F.ModerateMembers)) return t(cfg, 'Al bot le falta el permiso «Aislar temporalmente a miembros»', 'The bot is missing the “Timeout Members” permission');
        if (member && member.moderatable === false) return t(cfg, 'El bot no puede aislar a este usuario (es administrador o tiene un rol por encima del bot)', 'The bot can’t time out this user (they’re an admin or have a role above the bot)');
    } else if (accion === 'expulsion') {
        if (!yo.permissions.has(F.KickMembers)) return t(cfg, 'Al bot le falta el permiso «Expulsar miembros»', 'The bot is missing the “Kick Members” permission');
        if (member && member.kickable === false) return t(cfg, 'El bot no puede expulsar a este usuario (jerarquía de roles)', 'The bot can’t kick this user (role hierarchy)');
    } else if (accion === 'ban') {
        if (!yo.permissions.has(F.BanMembers)) return t(cfg, 'Al bot le falta el permiso «Banear miembros»', 'The bot is missing the “Ban Members” permission');
        if (member && member.bannable === false) return t(cfg, 'El bot no puede banear a este usuario (jerarquía de roles)', 'The bot can’t ban this user (role hierarchy)');
    }
    return null;
}

// Si el aviso salió antes y luego Discord no dejó sancionar: que la persona sepa que no va en serio.
async function enviarCorreccionDM(guild, usuario, cfg) {
    await usuario.send({
        content: t(cfg,
            `↩️ Ignora el aviso anterior de **${guild.name}**: la sanción no se ha podido aplicar.`,
            `↩️ Please ignore the previous notice from **${guild.name}**: the sanction couldn’t be applied.`),
    });
}

async function enviarDM(guild, usuario, tipo, motivo, cfg) {
    const meta = metaFor(cfg)[tipo.accion] || metaFor(cfg).aviso;
    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(t(cfg, `${meta.emoji} Has recibido una sanción en ${guild.name}`, `${meta.emoji} You’ve received a sanction in ${guild.name}`))
        .addFields(
            // "Acción" solo aporta algo si el tipo tiene nombre propio (p. ej. "Spam leve").
            { name: t(cfg, 'Tipo', 'Type'), value: tipo.nombre || meta.etiqueta, inline: true },
            ...(tipo.nombre && tipo.nombre !== meta.etiqueta ? [{ name: t(cfg, 'Acción', 'Action'), value: meta.etiqueta, inline: true }] : []),
            ...(tipo.duracionMin ? [{ name: t(cfg, 'Duración', 'Duration'), value: duracionTexto(tipo.duracionMin, cfg), inline: true }] : []),
            { name: t(cfg, 'Motivo', 'Reason'), value: String(motivo || t(cfg, '_Sin motivo indicado_', '_No reason given_')).slice(0, 1024) },
        )
        .setTimestamp();
    await usuario.send({ embeds: [embed] });
}

async function registrarEnCanal(client, guild, sancion) {
    const cfg = await ServidorConfig.findOne({ guildId: guild.id });
    if (!cfg?.canalModLogId) return;
    const canal = guild.channels.cache.get(cfg.canalModLogId);
    if (!canal) return;

    const meta = metaFor(cfg)[sancion.accion] || metaFor(cfg).aviso;
    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setAuthor({ name: `${meta.emoji} ${meta.etiqueta} · ${sancion.tipoNombre || ''}`.trim() })
        .setThumbnail(sancion.usuarioAvatar || null)
        .addFields(
            { name: t(cfg, 'Usuario', 'User'), value: `<@${sancion.usuarioId}> (\`${sancion.usuarioId}\`)`, inline: false },
            { name: t(cfg, 'Moderador', 'Moderator'), value: sancion.moderadorTag || 'Web Panel', inline: true },
            { name: t(cfg, 'Duración', 'Duration'), value: duracionTexto(sancion.duracionMin, cfg), inline: true },
            { name: t(cfg, 'Motivo', 'Reason'), value: String(sancion.motivo || t(cfg, '_Sin motivo_', '_No reason_')).slice(0, 1024) },
        )
        .setFooter({ text: `ID: ${sancion._id}` })
        .setTimestamp(sancion.fecha);
    if (sancion.pruebas?.length) {
        // Discord solo puede enlazar URLs públicas; las pruebas subidas (rutas
        // relativas) se ven en el panel web. Aquí enlazamos solo las absolutas.
        const enlazables = sancion.pruebas.filter((p) => /^https?:\/\//i.test(p));
        const valor = enlazables.length
            ? enlazables.map((p, i) => `[${t(cfg, 'Prueba', 'Evidence')} ${i + 1}](${p})`).join(' · ')
            : t(cfg, sancion.pruebas.length === 1 ? '1 archivo adjunto, mira el panel' : `${sancion.pruebas.length} archivos adjuntos, mira el panel`, sancion.pruebas.length === 1 ? '1 attachment, see the panel' : `${sancion.pruebas.length} attachments, see the panel`);
        embed.addFields({ name: t(cfg, 'Pruebas', 'Evidence'), value: valor });
    }
    await canal.send({ embeds: [embed] }).catch(() => {});
}

module.exports = { aplicarSancion, aplicarSancionMasiva, revocarSancion, barrerSancionesVencidas, duracionTexto, metaFor, permisoQueFalta };
