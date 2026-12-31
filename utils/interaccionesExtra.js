// Botones, menús y ventanas de las funciones nuevas de Discord: la ayuda por
// categorías, el clic derecho (Sancionar / Reportar), las confirmaciones de
// !ban y !kick con «Deshacer», las preferencias y los recordatorios.
// manejar() devuelve true si la interacción era suya.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const { getConfigCached } = require('./config.js');
const { idiomaInteraccion } = require('./preferencias.js');
const { respuestaError } = require('./erroresDiscord.js');
const { miembroPuedeModerar } = require('./permisos.js');
const { t } = require('./i18n.js');
const { faltaPermiso } = require('./sinPermiso.js');

const DESHACER_MS = 15 * 60 * 1000; // «Deshacer» vale 15 minutos
const ETIQUETAS = { aviso: ['Aviso puesto', 'Warning given'], timeout: ['Aislado', 'Timed out'], expulsion: ['Expulsado', 'Kicked'], ban: ['Baneado', 'Banned'] };
const FLAG = { aviso: 'ModerateMembers', timeout: 'ModerateMembers', expulsion: 'KickMembers', ban: 'BanMembers' };

const botonDeshacer = (sancionId, idioma) => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`desh:${sancionId}`).setStyle(ButtonStyle.Secondary).setEmoji('↩️').setLabel(t(idioma, 'Deshacer', 'Undo')),
);

// Aplica una sanción y devuelve el texto de «hecho» con su «Deshacer».
async function aplicarYContar(client, interaction, idioma, { usuarioId, usuarioNombre, tipo, motivo }) {
    const { aplicarSancion, duracionTexto } = require('./moderationManager.js');
    const sancion = await aplicarSancion(client, {
        guildId: interaction.guildId, usuarioId, tipo, motivo,
        moderador: { id: interaction.user.id, tag: interaction.user.username },
    });
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const [es, en] = ETIQUETAS[tipo.accion] || ['Hecho', 'Done'];
    const dur = tipo.duracionMin > 0 ? ` (${duracionTexto(tipo.duracionMin, cfg)})` : '';
    const nota = tipo.accion === 'expulsion' ? t(idioma, ' Puede volver con una invitación.', ' They can come back with an invite.') : '';
    const puedeDeshacer = tipo.accion === 'ban' || tipo.accion === 'timeout';
    return {
        content: `✅ ${t(idioma, es, en)}: **${usuarioNombre}**${dur}.${nota}${puedeDeshacer ? t(idioma, '\n¿Te has equivocado? Tienes 15 minutos para deshacerlo.', '\nMade a mistake? You have 15 minutes to undo it.') : ''}`,
        components: puedeDeshacer ? [botonDeshacer(sancion._id, idioma)] : [],
    };
}

async function manejar(interaction, client) {
    const id = interaction.customId || '';
    if (!id) return false;

    // --- 2.7.27: /propietario funciones (interruptores de funciones, solo propietarios) ---
    if (id.startsWith('prop:')) return require('../slash/propietario.js').manejar(interaction);

    // --- Ayuda: cambiar de categoría ---
    // 2.8.2: también ◀ ▶ entre páginas de una zona (ayuda:pag:<zona>:<página>).
    if ((interaction.isStringSelectMenu() && id === 'ayuda:cat') || (interaction.isButton() && id.startsWith('ayuda:pag:'))) {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        const { mensajeAyuda, esStaff } = require('./ayuda.js');
        const [, , zonaPag, numPag] = id.split(':');
        const cat = interaction.isButton() ? zonaPag : (interaction.values[0] === 'inicio' ? null : interaction.values[0]);
        const pagina = interaction.isButton() ? Number(numPag) || 0 : 0;
        // Lo apagado solo lo ve el staff, y solo en mensajes privados (el de !help es público).
        const privado = !!interaction.message?.flags?.has?.(64);
        const publico = !privado && (interaction.message?.interaction || interaction.message?.mentions?.repliedUser?.id === interaction.user.id);
        const msg = mensajeAyuda(idioma, (cfg && cfg.prefijo) || '!', { categoria: cat, pagina, cfg: interaction.guildId ? cfg || { guildId: interaction.guildId } : null, staff: !publico && esStaff(interaction.memberPermissions),
            permisos: publico ? null : interaction.memberPermissions, usuarioId: publico ? null : interaction.user.id });
        // La ayuda de !help es pública: quien no la pidió recibe la suya, aparte.
        if (interaction.message?.interaction || interaction.message?.flags?.has?.(64)) await interaction.update(msg);
        else if (interaction.message?.mentions?.repliedUser?.id === interaction.user.id) await interaction.update(msg);
        else await interaction.reply({ ...msg, flags: 64 });
        return true;
    }

    // --- 2.8.3: buscador de la ayuda («¿Qué quieres hacer?»): ventana y resultados, siempre en privado ---
    if (interaction.isButton() && id === 'ayuda:buscar') {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        await interaction.showModal(require('./ayuda.js').ventanaBuscar(await idiomaInteraccion(interaction, cfg)));
        return true;
    }
    if (interaction.isModalSubmit() && id === 'ayuda:modal') {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        const { mensajeBusqueda, esStaff } = require('./ayuda.js');
        const msg = mensajeBusqueda(interaction.fields.getTextInputValue('q'), idioma, { cfg: interaction.guildId ? cfg || { guildId: interaction.guildId } : null,
            staff: !!interaction.guildId && esStaff(interaction.memberPermissions), permisos: interaction.memberPermissions || null, usuarioId: interaction.user.id });
        // Desde una ayuda privada se cambia ese mismo mensaje; si no (la presentación fija, !help), una respuesta aparte.
        if (interaction.message?.flags?.has?.(64) && interaction.isFromMessage?.()) await interaction.update(msg);
        else await interaction.reply({ ...msg, flags: 64 });
        return true;
    }

    // --- Presentación fija de Sokyo: la zona elegida, solo para quien la pide y en su idioma ---
    if ((interaction.isStringSelectMenu() && id === 'sokyopres:zona') || (interaction.isButton() && id === 'sokyopres:todo')) {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        const { mensajeAyuda, esStaff } = require('./ayuda.js');
        await interaction.reply({ ...mensajeAyuda(idioma, (cfg && cfg.prefijo) || '!', { categoria: interaction.isButton() ? null : interaction.values[0], cfg: cfg || { guildId: interaction.guildId }, staff: esStaff(interaction.memberPermissions), permisos: interaction.memberPermissions, usuarioId: interaction.user.id }), flags: 64 });
        return true;
    }

    // --- /sancionar sin tipos: «Crear los 4 habituales» (2.8.9) ---
    if (interaction.isButton() && id === 'csan_hab') {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        return require('./sancionesHabituales.js').manejar(interaction, cfg);
    }
    // --- Clic derecho «Sancionar»: botón → ventana con el motivo ---
    if (interaction.isButton() && id.startsWith('csan:')) {
        const [, accion, min, userId] = id.split(':');
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        if (!miembroPuedeModerar(interaction.member, cfg, PermissionsBitField.Flags[FLAG[accion]])) {
            await interaction.reply({ content: faltaPermiso(idioma, FLAG[accion], { rolModeracion: true }), flags: 64 });
            return true;
        }
        const { modalSancion } = require('./moderacionRapida.js');
        const objetivo = await client.users.fetch(userId).catch(() => null);
        await interaction.showModal(modalSancion(accion, Number(min) || 0, userId, objetivo?.username || userId, idioma));
        return true;
    }
    if (interaction.isModalSubmit() && id.startsWith('csan_m:')) {
        const [, accion, min, userId] = id.split(':');
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        if (!miembroPuedeModerar(interaction.member, cfg, PermissionsBitField.Flags[FLAG[accion]])) {
            await interaction.reply({ content: faltaPermiso(idioma, FLAG[accion], { rolModeracion: true }), flags: 64 });
            return true;
        }
        const objetivo = await client.users.fetch(userId).catch(() => null);
        try {
            const r = await aplicarYContar(client, interaction, idioma, {
                usuarioId: userId, usuarioNombre: objetivo?.username || userId,
                tipo: { nombre: null, accion, duracionMin: Number(min) || 0, borrarMensajesHoras: 0 },
                motivo: interaction.fields.getTextInputValue('motivo') || '',
            });
            await interaction.reply({ ...r, flags: 64 });
        } catch (e) {
            await interaction.reply({ content: `❌ ${e.message}`, flags: 64 }).catch(() => {});
        }
        return true;
    }

    // --- Deshacer un ban o un aislamiento recién puesto ---
    if (interaction.isButton() && id.startsWith('desh:')) {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        const Sancion = require('../models/Sancion.js');
        const s = await Sancion.findById(id.slice(5)).catch(() => null);
        if (!s || s.guildId !== interaction.guildId) { await interaction.reply({ content: t(idioma, '🔎 Esa sanción ya no existe.', '🔎 That sanction no longer exists.'), flags: 64 }); return true; }
        if (!miembroPuedeModerar(interaction.member, cfg, PermissionsBitField.Flags[FLAG[s.accion]])) {
            await interaction.reply({ content: t(idioma, '❌ No tienes permiso para deshacerlo.', '❌ You don’t have permission to undo it.'), flags: 64 });
            return true;
        }
        if (Date.now() - new Date(s.fecha).getTime() > DESHACER_MS) {
            await interaction.reply({ content: t(idioma, '⌛ Ya han pasado más de 15 minutos. Puedes quitarla en el panel: Moderación → Historial de sanciones.', '⌛ More than 15 minutes have passed. You can remove it in the panel: Moderation → Sanction history.'), flags: 64 });
            return true;
        }
        try {
            const { revocarSancion } = require('./moderationManager.js');
            await revocarSancion(client, s._id, { id: interaction.user.id, tag: interaction.user.username });
            await interaction.update({ content: t(idioma, `↩️ Deshecho: ${s.usuarioTag || s.usuarioId} ya no está ${s.accion === 'ban' ? 'baneado' : 'aislado'}.`, `↩️ Undone: ${s.usuarioTag || s.usuarioId} is no longer ${s.accion === 'ban' ? 'banned' : 'timed out'}.`), components: [] });
        } catch (e) {
            await interaction.reply({ content: `❌ ${e.message}`, flags: 64 }).catch(() => {});
        }
        return true;
    }

    // --- Clic derecho «Reportar mensaje»: llega el motivo ---
    if (interaction.isModalSubmit() && id.startsWith('crep_m:')) {
        const [, canalId, mensajeId] = id.split(':');
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        try {
            const canal = interaction.guild.channels.cache.get(canalId);
            const mensaje = canal ? await canal.messages.fetch(mensajeId).catch(() => null) : null;
            if (!mensaje) { await interaction.reply({ content: t(idioma, '🔎 Ese mensaje ya no existe.', '🔎 That message no longer exists.'), flags: 64 }); return true; }
            const { crearReporte } = require('./reportes.js');
            await crearReporte(client, {
                guildId: interaction.guildId, reportante: interaction.user, reportado: mensaje.author,
                canalId, mensaje, motivo: interaction.fields.getTextInputValue('motivo') || '',
            });
            await interaction.reply({ content: t(idioma, '✅ Reporte enviado al equipo del servidor. Nadie más sabe que has sido tú. ¡Gracias!', '✅ Report sent to the staff. Nobody else knows it was you. Thanks!'), flags: 64 });
        } catch (e) {
            await interaction.reply({ content: `❌ ${e.message}`, flags: 64 }).catch(() => {});
        }
        return true;
    }

    // --- !ban / !kick: confirmar o cancelar ---
    if (interaction.isButton() && (id.startsWith('conf:') || id.startsWith('conf_no:'))) {
        const { verPendiente, tomarPendiente } = require('./confirmaciones.js');
        const clave = id.split(':')[1];
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        const p = verPendiente(clave);
        if (p && p.autorId !== interaction.user.id) {
            await interaction.reply({ content: t(idioma, '🙅 Solo quien lo pidió puede confirmarlo.', '🙅 Only whoever asked can confirm it.'), flags: 64 });
            return true;
        }
        const pendiente = tomarPendiente(clave);
        if (!pendiente) { await interaction.update({ content: t(idioma, '⌛ Esto ha caducado. Vuelve a escribir el comando.', '⌛ This expired. Type the command again.'), components: [] }); return true; }
        if (id.startsWith('conf_no:')) { await interaction.update({ content: t(idioma, '👍 Cancelado, no se ha hecho nada.', '👍 Cancelled, nothing was done.'), components: [] }); return true; }
        // Banear (aviso por privado, registro, canal de logs…) puede pasar de los 3 s que da Discord: se contesta ya
        // y luego se pone el resultado en el mismo mensaje.
        await interaction.deferUpdate();
        try {
            const r = await aplicarYContar(client, interaction, idioma, pendiente.datos);
            await interaction.editReply(r);
        } catch (e) {
            await interaction.editReply({ content: `❌ ${e.message}`, components: [] }).catch(() => {});
        }
        return true;
    }

    // --- Música: quitar o adelantar una canción desde /cola (2.8.8) ---
    if (interaction.isStringSelectMenu() && /^cola:(quitar|subir):/.test(id)) {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const player = require('./musica.js').playerMusica(client, interaction.guildId);
        const [, accion, pag] = id.split(':');
        if (!player || !player.queue.current) { await interaction.update({ content: t(cfg, '📭 La música ya ha terminado.', '📭 The music has already ended.'), embeds: [], components: [] }); return true; }
        const M = require('./musica.js');
        const mcfg = await M.getMusicaConfig(interaction.guildId);
        const mismoCanal = interaction.member?.voice?.channelId && interaction.member.voice.channelId === player.voiceChannelId;
        if (!mismoCanal || !M.puedeControlar(interaction.member, mcfg)) {
            await interaction.reply({ content: t(cfg, '🎧 Para cambiar la cola tienes que estar en el canal de voz del bot (y tener el rol de DJ si lo hay).', '🎧 To change the queue you need to be in the bot’s voice channel (and have the DJ role if there is one).'), flags: 64 });
            return true;
        }
        const { clavePista } = require('./musicaExtra.js');
        const [pos, clave] = String(interaction.values[0]).split(/\|(.*)/s);
        let i = parseInt(pos, 10);
        if (clavePista(player.queue.tracks[i]) !== clave) i = player.queue.tracks.findIndex((tr) => clavePista(tr) === clave);
        const pista = i >= 0 ? player.queue.tracks[i] : null;
        let aviso = t(cfg, 'Esa canción ya no está en la cola.', 'That song is no longer in the queue.');
        if (pista) {
            await player.queue.splice(i, 1);
            if (accion === 'subir') { await player.queue.splice(0, 0, pista); aviso = t(cfg, `⏭️ «${pista.info.title.slice(0, 80)}» suena la siguiente.`, `⏭️ “${pista.info.title.slice(0, 80)}” plays next.`); }
            else aviso = t(cfg, `🗑️ Quitada: «${pista.info.title.slice(0, 80)}».`, `🗑️ Removed: “${pista.info.title.slice(0, 80)}”.`);
        }
        const { mensajeCola } = require('./musicaExtra.js');
        await interaction.update({ content: aviso, ...mensajeCola(player, Number(pag) || 0, cfg) });
        return true;
    }

    // --- Música: páginas de /cola ---
    if (interaction.isButton() && id.startsWith('cola:')) {
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const player = require('./musica.js').playerMusica(client, interaction.guildId);
        if (!player || !player.queue.current) {
            await interaction.update({ content: t(cfg, '📭 La música ya ha terminado.', '📭 The music has already ended.'), embeds: [], components: [] });
            return true;
        }
        const { mensajeCola } = require('./musicaExtra.js');
        await interaction.update(mensajeCola(player, Number(id.split(':')[1]) || 0, cfg));
        return true;
    }

    // --- Preferencias de cada miembro (/preferencias) ---
    if (id.startsWith('pref:')) {
        const { manejarPreferencias } = require('./preferenciasDiscord.js');
        await manejarPreferencias(interaction);
        return true;
    }

    // --- Recordatorios: borrar uno desde /recordatorios ---
    if (interaction.isButton() && id.startsWith('rec_borrar:')) {
        const Recordatorio = require('../models/Recordatorio.js');
        const cfg = await getConfigCached(interaction.guildId).catch(() => null);
        const idioma = await idiomaInteraccion(interaction, cfg);
        await Recordatorio.deleteOne({ _id: id.split(':')[1], userId: interaction.user.id }).catch(() => {});
        const { mensajeRecordatorios } = require('./recordatorios.js');
        await interaction.update(await mensajeRecordatorios(interaction.user.id, idioma));
        return true;
    }
    // --- Recordatorios (2.8.8): cancelar el recién creado, ver la lista, repetir el aviso y «Recordármelo» tras /diario ---
    if (interaction.isButton() && (id.startsWith('rec_cancelar:') || id === 'rec_lista' || id.startsWith('rec_rep:') || id.startsWith('rec_diario:'))) {
        const Recordatorio = require('../models/Recordatorio.js');
        const R = require('./recordatorios.js');
        const cfg = interaction.guildId ? await getConfigCached(interaction.guildId).catch(() => null) : null;
        const idioma = await idiomaInteraccion(interaction, cfg);
        if (id === 'rec_lista') { await interaction.reply({ ...(await R.mensajeRecordatorios(interaction.user.id, idioma)), flags: 64 }); return true; }
        if (id.startsWith('rec_cancelar:')) {
            const r = await Recordatorio.deleteOne({ _id: id.split(':')[1], userId: interaction.user.id, avisado: false }).catch(() => ({ deletedCount: 0 }));
            await interaction.update({ content: r.deletedCount ? t(idioma, 'Recordatorio cancelado.', 'Reminder cancelled.') : t(idioma, 'Ese recordatorio ya no está (o no es tuyo).', 'That reminder is gone (or isn’t yours).'), components: [] });
            return true;
        }
        if (id.startsWith('rec_diario:')) {
            // rec_diario:<quién lo reclamó>:<cuándo>: el aviso cuenta desde que lo reclamó, y solo para esa persona.
            const [, duenoId, cuando] = id.split(':');
            if (duenoId !== interaction.user.id) { await interaction.reply({ content: t(idioma, 'Este botón es de quien ha usado /diario. Usa el tuyo para que te avise.', 'This button belongs to whoever used /daily. Use yours to get a reminder.'), flags: 64 }); return true; }
            const Rec = require('../models/Recordatorio.js');
            if (await Rec.exists({ userId: interaction.user.id, avisado: false, mensaje: { $in: ['Ya puedes recoger tu /diario.', 'Your /daily is ready.'] } })) { await interaction.reply({ ...(await R.mensajeRecordatorios(interaction.user.id, idioma)), content: t(idioma, 'Ya te lo iba a recordar:', 'I was already going to remind you:'), flags: 64 }); return true; }
            const { HORAS_DAILY } = require('./economia.js');
            const r = await R.crearRecordatorio({ guildId: interaction.guildId, canalId: interaction.channelId, userId: interaction.user.id, userTag: interaction.user.tag, ms: HORAS_DAILY * 3600000, fechaAviso: new Date((Number(cuando) || 0) * 1000 + HORAS_DAILY * 3600000), texto: t(idioma, 'Ya puedes recoger tu /diario.', 'Your /daily is ready.'), porMD: true }, idioma);
            await interaction.reply({ content: r.ok ? R.textoCreado(r, '', true, idioma) : r.error, components: r.ok ? [R.filaCreado(r.id, idioma)] : [], flags: 64 });
            return true;
        }
        const r = await R.repetir(id.split(':')[1], interaction.user.id, idioma);
        await interaction.reply({ content: !r ? t(idioma, '🙅 Este recordatorio no es tuyo (o ya no existe).', '🙅 This reminder isn’t yours (or no longer exists).') : r.ok ? R.textoCreado(r, '', r.porMD, idioma) : r.error, components: r?.ok ? [R.filaCreado(r.id, idioma)] : [], flags: 64 });
        return true;
    }
    // --- Recordatorios: «10 min más» / «1 hora más» en el propio aviso ---
    if (interaction.isButton() && id.startsWith('rec_pos:')) {
        const [, recId, min] = id.split(':');
        const cfg = interaction.guildId ? await getConfigCached(interaction.guildId).catch(() => null) : null;
        const idioma = await idiomaInteraccion(interaction, cfg);
        const { posponer } = require('./recordatorios.js');
        const r = await posponer(recId, interaction.user.id, Number(min) || 10);
        if (!r) {
            await interaction.reply({ content: t(idioma, '🙅 Este recordatorio no es tuyo (o ya no existe).', '🙅 This reminder isn’t yours (or no longer exists).'), flags: 64 });
            return true;
        }
        const cuando = `<t:${Math.floor(r.fechaAviso.getTime() / 1000)}:R>`;
        await interaction.update({ content: `${interaction.message.content}\n💤 ${t(idioma, `Pospuesto: te lo vuelvo a recordar ${cuando}.`, `Snoozed: I’ll remind you again ${cuando}.`)}`.slice(0, 2000), components: [] });
        return true;
    }

    return false;
}

module.exports = { manejar, aplicarYContar, respuestaError };
