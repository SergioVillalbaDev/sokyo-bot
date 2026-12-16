// ============================================================================
// reportes — Sistema de reportes de usuarios. Un miembro reporta a otro (o a un
// mensaje) y el reporte llega a un canal de staff con botones de gestión, además
// de quedar registrado para el panel web.
// ============================================================================
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Reporte = require('../models/Reporte.js');
const { miembroPuedeModerar } = require('./permisos.js');
const { crearTicket } = require('./ticketManager.js');
const { t } = require('./i18n.js');

// ¿Se oculta quién reportó en el aviso del staff? (por defecto, sí)
const autorOculto = (cfg) => !(cfg && cfg.reportes && cfg.reportes.ocultarAutor === false);

// Botón «Ver quién reportó»: se queda también cuando el reporte ya está gestionado.
const botonVerAutor = (cfg, id) => new ButtonBuilder()
    .setCustomId(`rep_autor:${id}`).setLabel(t(cfg, '👁️ Ver quién reportó', '👁️ See who reported')).setStyle(ButtonStyle.Secondary);

// Quién puede ver al autor de un reporte: administradores (o «Gestionar servidor")
// y los roles elegidos en el panel. Nadie más, tampoco el resto del staff.
function puedeVerAutor(member, cfg) {
    if (!member) return false;
    const F = PermissionsBitField.Flags;
    if (member.permissions?.has(F.Administrator) || member.permissions?.has(F.ManageGuild)) return true;
    const roles = (cfg && cfg.reportes && cfg.reportes.rolesVerAutor) || [];
    return roles.some((id) => member.roles?.cache?.has(id));
}

// Reportes listos para mandar al panel (CAL-0005): a quien no puede ver al autor se le
// quita quién reportó (`reportanteId`, `reportanteTag`) y se marca `autorOculto`. TODA
// respuesta de la API que devuelva reportes pasa por aquí (lista, cambiar estado, ticket).
// `staff` = req.staff (sin él, o propietario del bot, lo ve todo). Devuelve objetos planos.
async function reportesParaPanel(client, staff, docs, { cargarCfg } = {}) {
    const lista = (docs || []).map((d) => (d && typeof d.toObject === 'function' ? d.toObject() : { ...d }));
    if (!staff || staff.owner) return lista;
    const leerCfg = cargarCfg || ((guildId) => ServidorConfig.findOne({ guildId }).select('reportes').lean().catch(() => null));
    const permitido = new Map(); // guildId -> ¿puede verlo?
    for (const d of lista) {
        if (!permitido.has(d.guildId)) {
            const cfgR = await leerCfg(d.guildId);
            let ok = !autorOculto(cfgR);
            if (!ok) {
                const guild = client && client.guilds.cache.get(d.guildId);
                const member = guild && await guild.members.fetch(staff.id).catch(() => null);
                ok = puedeVerAutor(member, cfgR);
            }
            permitido.set(d.guildId, ok);
        }
        if (!permitido.get(d.guildId)) { d.reportanteId = null; d.reportanteTag = ''; d.autorOculto = true; }
    }
    return lista;
}

// Crea un reporte y lo publica en el canal de staff. Devuelve el documento.
async function crearReporte(client, { guildId, reportante, reportado, canalId, mensaje, motivo }) {
    const cfg = await ServidorConfig.findOne({ guildId });
    if (!cfg || !cfg.reportes || !cfg.reportes.activo) throw new Error(t(cfg, 'El sistema de reportes no está activado.', 'The report system is not active.'));

    const doc = await Reporte.create({
        guildId,
        reportanteId: reportante.id,
        reportanteTag: reportante.username,
        reportadoId: reportado ? reportado.id : null,
        reportadoTag: reportado ? reportado.username : '',
        reportadoAvatar: reportado && reportado.displayAvatarURL ? reportado.displayAvatarURL({ size: 64 }) : null,
        canalId: canalId || null,
        mensajeId: mensaje ? mensaje.id : null,
        mensajeContenido: mensaje && mensaje.content ? mensaje.content.slice(0, 1000) : '',
        motivo: (motivo || '').slice(0, 1000),
    });

    await publicarEnStaff(client, cfg, doc).catch((e) => console.error('Reporte (publicar):', e.message));
    return doc;
}

async function publicarEnStaff(client, cfg, doc) {
    const canalId = cfg.reportes.canalId;
    if (!canalId) return;
    const guild = client.guilds.cache.get(doc.guildId);
    const canal = guild && guild.channels.cache.get(canalId);
    if (!canal) return;

    const embed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle(t(cfg, '🚩 Nuevo reporte', '🚩 New report'))
        .setThumbnail(doc.reportadoAvatar || null)
        .addFields(
            { name: t(cfg, 'Reportado', 'Reported'), value: doc.reportadoId ? `<@${doc.reportadoId}> (\`${doc.reportadoId}\`)` : '—', inline: true },
            { name: t(cfg, 'Reportado por', 'Reported by'), value: autorOculto(cfg) ? t(cfg, '🔒 Oculto · «Ver quién reportó»', '🔒 Hidden · “See who reported”') : `<@${doc.reportanteId}>`, inline: true },
            ...(doc.canalId ? [{ name: t(cfg, 'Canal', 'Channel'), value: `<#${doc.canalId}>`, inline: true }] : []),
            { name: t(cfg, 'Motivo', 'Reason'), value: doc.motivo || t(cfg, '_Sin motivo_', '_No reason_') },
            ...(doc.mensajeContenido ? [{ name: t(cfg, 'Mensaje reportado', 'Reported message'), value: doc.mensajeContenido.slice(0, 1000) }] : []),
        )
        .setFooter({ text: `ID: ${doc._id}` })
        .setTimestamp(doc.fecha);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`rep_resolver:${doc._id}`).setLabel(t(cfg, '✅ Resolver', '✅ Resolve')).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`rep_ticket:${doc._id}`).setLabel(t(cfg, '🎫 Abrir ticket', '🎫 Open ticket')).setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`rep_descartar:${doc._id}`).setLabel(t(cfg, '🗑️ Descartar', '🗑️ Dismiss')).setStyle(ButtonStyle.Secondary),
        ...(autorOculto(cfg) ? [botonVerAutor(cfg, doc._id)] : []),
    );
    await canal.send({ embeds: [embed], components: [row] });
}

// Abre un ticket a raíz de un reporte. Marca el reporte como resuelto y lo enlaza.
// Devuelve { canalId, reporte } o lanza error.
// Dos clics a la vez en «Abrir ticket» esperan al mismo (antes salían dos tickets del mismo reporte).
const abriendo = new Map();
function abrirTicketDesdeReporte(client, reporteId, autorTag) {
    const clave = String(reporteId);
    if (!abriendo.has(clave)) abriendo.set(clave, abrirTicketReporte(client, reporteId, autorTag).finally(() => abriendo.delete(clave)));
    return abriendo.get(clave);
}
async function abrirTicketReporte(client, reporteId, autorTag) {
    const doc = await Reporte.findById(reporteId);
    if (!doc) throw new Error('Reporte no encontrado');
    if (doc.canalTicketId) return { canalId: doc.canalTicketId, reporte: doc, yaExistia: true };

    const { getConfigCached } = require('./config.js');
    const cfg = await getConfigCached(doc.guildId);

    const reportado = doc.reportadoId ? await client.users.fetch(doc.reportadoId).catch(() => null) : null;
    const creador = reportado
        ? { id: reportado.id, username: reportado.username, avatar: reportado.displayAvatarURL ? reportado.displayAvatarURL({ size: 128 }) : null }
        : null;

    // El contexto del reporte va en la descripción (sin revelar quién reportó).
    let descripcion = t(cfg, 'Ticket abierto a partir de un reporte.', 'Ticket opened from a report.');
    if (doc.motivo) descripcion += t(cfg, `\n**Motivo del reporte:** ${doc.motivo}`, `\n**Report reason:** ${doc.motivo}`);
    if (doc.mensajeContenido) descripcion += t(cfg, `\n**Mensaje reportado:** ${doc.mensajeContenido}`, `\n**Reported message:** ${doc.mensajeContenido}`);

    const res = await crearTicket(client, {
        guildId: doc.guildId,
        creador,
        motivo: t(cfg, 'Reporte de usuario', 'User report'),
        titulo: t(cfg, `Reporte: ${doc.reportadoTag || 'usuario'}`, `Report: ${doc.reportadoTag || 'user'}`),
        descripcion,
        prioridad: 'High',
    });
    if (!res.ok) throw new Error(res.error || t(cfg, 'No se ha podido crear el ticket', 'Could not create the ticket'));

    doc.canalTicketId = res.canal.id;
    doc.estado = 'resuelto';
    doc.resueltoPor = autorTag || 'System';
    doc.resueltoFecha = new Date();
    await doc.save();
    return { canalId: res.canal.id, reporte: doc };
}

// Botones resolver / descartar / abrir ticket (solo staff) y «Ver quién reportó».
async function manejarBoton(interaction, client) {
    const [accion, id] = interaction.customId.split(':');
    const cfg = await ServidorConfig.findOne({ guildId: interaction.guildId });
    if (accion === 'rep_autor') {
        if (!puedeVerAutor(interaction.member, cfg)) {
            return interaction.reply({ content: t(cfg, '🔒 Solo los administradores y los roles elegidos en el panel pueden ver quién ha reportado.', '🔒 Only administrators and the roles chosen in the panel can see who reported.'), flags: 64 });
        }
        const doc = await Reporte.findById(id).catch(() => null);
        if (!doc) return interaction.reply({ content: t(cfg, '❌ Reporte no encontrado.', '❌ Report not found.'), flags: 64 });
        return interaction.reply({ content: t(cfg, `👁️ Lo reportó <@${doc.reportanteId}> (${doc.reportanteTag || doc.reportanteId}). Solo lo ves tú.`, `👁️ Reported by <@${doc.reportanteId}> (${doc.reportanteTag || doc.reportanteId}). Only you can see this.`), flags: 64, allowedMentions: { parse: [] } });
    }
    if (!miembroPuedeModerar(interaction.member, cfg, PermissionsBitField.Flags.ModerateMembers)) {
        return interaction.reply({ content: t(cfg, '❌ Solo el equipo del servidor puede gestionar reportes.', '❌ Only staff can manage reports.'), flags: 64 });
    }
    const doc = await Reporte.findById(id).catch(() => null);
    if (!doc) return interaction.reply({ content: t(cfg, '❌ Reporte no encontrado.', '❌ Report not found.'), flags: 64 });
    if (doc.estado !== 'pendiente') return interaction.reply({ content: t(cfg, 'ℹ️ Este reporte ya ha sido gestionado.', 'ℹ️ This report has already been handled.'), flags: 64 });

    const original = interaction.message.embeds[0];

    // Abrir ticket: crea el canal y enlaza el reporte.
    if (accion === 'rep_ticket') {
        await interaction.deferReply({ flags: 64 });
        try {
            const r = await abrirTicketDesdeReporte(client, id, interaction.user.username);
            const editado = EmbedBuilder.from(original)
                .setColor(0x3498db)
                .addFields({ name: t(cfg, '🎫 Ticket abierto', '🎫 Ticket opened'), value: `<#${r.canalId}> · ${t(cfg, 'por', 'by')} ${interaction.user.username}` });
            await interaction.message.edit({ embeds: [editado], components: filaTrasGestionar(cfg, id) }).catch(() => {});
            return interaction.editReply({ content: t(cfg, `✅ Ticket abierto: <#${r.canalId}>`, `✅ Ticket opened: <#${r.canalId}>`) });
        } catch (e) {
            return interaction.editReply({ content: `❌ ${e.message}` });
        }
    }

    // Resolver / descartar.
    doc.estado = accion === 'rep_resolver' ? 'resuelto' : 'descartado';
    doc.resueltoPor = interaction.user.username;
    doc.resueltoFecha = new Date();
    await doc.save();

    const editado = EmbedBuilder.from(original)
        .setColor(doc.estado === 'resuelto' ? 0x2ecc71 : 0x95a5a6)
        .addFields({ name: doc.estado === 'resuelto' ? t(cfg, '✅ Resuelto por', '✅ Resolved by') : t(cfg, '🗑️ Descartado por', '🗑️ Dismissed by'), value: interaction.user.username });
    await interaction.update({ embeds: [editado], components: filaTrasGestionar(cfg, id) });
}

// Tras gestionar un reporte se quitan sus botones, salvo «Ver quién reportó».
const filaTrasGestionar = (cfg, id) => (autorOculto(cfg) ? [new ActionRowBuilder().addComponents(botonVerAutor(cfg, id))] : []);

module.exports = { crearReporte, manejarBoton, abrirTicketDesdeReporte, puedeVerAutor, autorOculto, reportesParaPanel };
