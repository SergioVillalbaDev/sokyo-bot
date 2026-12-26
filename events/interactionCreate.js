const { Events, ActionRowBuilder, StringSelectMenuBuilder, ChannelSelectMenuBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder } = require('discord.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Ticket = require('../models/Ticket.js');
const RolePanel = require('../models/RolePanel.js');
const { cerrarTicket, registrarLogTicket, permisosCanalTicket, categoriaAbiertos } = require('../utils/ticketManager.js');
const { toggleRol, aplicarSeleccionMenu } = require('../utils/rolePanelManager.js');
const verificacion = require('../utils/verificacion.js');
const reportes = require('../utils/reportes.js');
const embudo = require('../utils/embudo.js');
const { getConfigCached } = require('../utils/config.js');
const { t } = require('../utils/i18n.js');
const { adaptarTextosAlIdioma, nombreUrgencia } = require('../utils/textosPorDefecto.js');
const { botonWeb, botonAbrirCuenta, responderBotonCuenta } = require('../utils/cuenta.js');
const { responderError } = require('../utils/erroresDiscord.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');

// --- Paneles de roles: botón de rol o de verificación ---
async function manejarBotonRol(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const [tipo, panelId, roleId] = interaction.customId.split(':');
        const panel = await RolePanel.findById(panelId);
        if (!panel) return interaction.reply({ content: t(cfg, '❌ Este panel ya no existe.', '❌ This panel no longer exists.'), flags: 64 });

        // Verificación: simplemente concede el rol (no se quita).
        if (tipo === 'rp_verify') {
            const rid = panel.items[0]?.roleId;
            if (!rid) return interaction.reply({ content: t(cfg, '❌ Este panel no tiene ningún rol configurado.', '❌ This panel has no role set up.'), flags: 64 });
            if (interaction.member.roles.cache.has(rid)) return interaction.reply({ content: t(cfg, '✅ Ya estás verificado.', '✅ You’re already verified.'), flags: 64 });
            const dado = await interaction.member.roles.add(rid).then(() => true).catch(() => false);
            if (!dado) return interaction.reply({ content: t(cfg, '❌ No he podido darte el rol. Avisa a un admin: el rol de Sokyo tiene que estar por encima del de verificado.', '❌ I couldn’t give you the role. Tell an admin: Sokyo’s role must be above the verified role.'), flags: 64 });
            return interaction.reply({ content: t(cfg, '✅ ¡Verificado! Ya tienes acceso al servidor.', '✅ Verified! You now have access to the server.'), flags: 64 });
        }

        const estado = await toggleRol(interaction.member, panel, roleId);
        const rol = interaction.guild.roles.cache.get(roleId);
        const nombre = rol ? rol.name : t(cfg, 'rol', 'role');
        const msg = estado === 'añadido' ? t(cfg, `✅ Has conseguido el rol **${nombre}**.`, `✅ You got the **${nombre}** role.`)
            : estado === 'quitado' ? t(cfg, `➖ Se ha quitado el rol **${nombre}**.`, `➖ The **${nombre}** role was removed.`)
            : estado === 'limite' ? t(cfg, '⚠️ Has alcanzado el máximo de roles de este panel.', '⚠️ You’ve reached the maximum number of roles for this panel.')
            : estado === 'fuera' ? t(cfg, '⌛ Ese rol ya no está en este panel.', '⌛ That role is no longer on this panel.')
            : t(cfg, `Ya tienes **${nombre}**.`, `You already have **${nombre}**.`);
        return interaction.reply({ content: msg, flags: 64 });
    } catch (e) {
        console.error('Error en botón de rol:', e);
        if (!interaction.replied) interaction.reply({ content: t(cfg, '❌ Algo ha ido mal.', '❌ Something went wrong.'), flags: 64 }).catch(() => {});
    }
}

// --- Paneles de roles: menú desplegable ---
async function manejarMenuRol(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const panelId = interaction.customId.split(':')[1];
        const panel = await RolePanel.findById(panelId);
        if (!panel) return interaction.reply({ content: t(cfg, '❌ Este panel ya no existe.', '❌ This panel no longer exists.'), flags: 64 });
        const { puestos, quitados } = await aplicarSeleccionMenu(interaction.member, panel, interaction.values);
        return interaction.reply({ content: t(cfg, `✅ Roles actualizados: ${puestos} añadidos, ${quitados} quitados.`, `✅ Roles updated: ${puestos} added, ${quitados} removed.`), flags: 64 });
    } catch (e) {
        console.error('Error en menú de rol:', e);
        if (!interaction.replied) interaction.reply({ content: t(cfg, '❌ Algo ha ido mal.', '❌ Something went wrong.'), flags: 64 }).catch(() => {});
    }
}

// ¿El miembro puede gestionar tickets? (rol de staff configurado O permiso de
// gestionar canales / administrador). Si no hay rol configurado, se mantiene el
// comportamiento anterior (solo el permiso ManageChannels).
function esStaff(interaction, config) {
    const tienePerm = interaction.member.permissions.has(PermissionsBitField.Flags.ManageChannels);
    const tieneRol = config && config.rolStaffId ? interaction.member.roles.cache.has(config.rolStaffId) : false;
    return tienePerm || tieneRol;
}

// Crea el ticket con lo que se ha escrito en el formulario (motivo, asunto y
// descripción). La interacción ya está respondida con «Procesando…»: aquí solo se
// edita esa respuesta. Lo usan el formulario y el «No, abrir el ticket» de la
// ayuda previa (utils/interaccionesComunidad.js).
async function abrirTicketFormulario(interaction, client, { motivo, asunto, descripcion }) {
    const cfgCrear = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        let config = await ServidorConfig.findOne({ guildId: interaction.guildId });
        const listaMotivos = (config && config.motivos && config.motivos.length > 0) ? config.motivos : [];
        const listaUrgencias = (config && config.urgencias && config.urgencias.length > 0) ? config.urgencias : [];
        const urgencia = listaMotivos.find(m => String(m.nombre || '').trim() === motivo)?.urgencia || 'Normal';
        const colorHex = listaUrgencias.find(u => u.nombre === urgencia)?.color || '#3498db';

        // Límite de tickets abiertos por usuario (0 = sin límite).
        const maxAbiertos = (config && config.maxTicketsAbiertos) || 0;
        if (maxAbiertos > 0) {
            const abiertos = await Ticket.countDocuments({ guildId: interaction.guild.id, creadorId: interaction.user.id, estado: 'Abierto' });
            if (abiertos >= maxAbiertos) {
                return await interaction.editReply({ content: t(config, maxAbiertos === 1 ? '❌ Solo se puede tener **un ticket** abierto a la vez. Cierra el tuyo antes de abrir otro.' : `❌ Has llegado al límite de **${maxAbiertos} tickets** abiertos a la vez. Cierra uno antes de abrir otro.`, maxAbiertos === 1 ? '❌ You can only have **one ticket** open at a time. Close yours before opening another.' : `❌ You’ve reached the limit of **${maxAbiertos} open tickets** at once. Close one before opening another.`) });
            }
        }

        // Categoría de los tickets abiertos (la elegida o «🎫 Tickets abiertos», que crea el bot).
        const parentId = await categoriaAbiertos(interaction.guild, config);

        const canalTicket = await interaction.guild.channels.create({
            name: `ticket-${interaction.user.username}`,
            type: ChannelType.GuildText,
            ...(parentId ? { parent: parentId } : {}),
            permissionOverwrites: permisosCanalTicket(interaction.guild, config, interaction.user.id)
        });

        // AQUÍ ES DONDE DEBE IR LA FOTO:
        const creadorAvatar = interaction.user.displayAvatarURL({ extension: 'png', size: 128 });

        const nuevoTicket = await Ticket.create({
            guildId: interaction.guild.id,
            canalId: canalTicket.id,
            creadorId: interaction.user.id,
            creadorNombre: interaction.user.username,
            creadorAvatar: creadorAvatar, // FOTO GUARDADA CORRECTAMENTE EN LA BASE DE DATOS
            motivo: motivo,
            titulo: asunto,
            descripcion: descripcion,
            prioridad: urgencia,
            estado: 'Abierto',
            esperaRespuesta: true, ultimoMensajeUsuario: new Date(),
            participantes: [{ id: interaction.user.id, username: interaction.user.username, avatar: creadorAvatar, rol: 'Creador' }],
            visibleWeb: true
        });

        await registrarLogTicket(client, nuevoTicket, '🎫 Ticket opened', '#2ecc71', interaction.user.username);

        const notaBienvenida = (config && config.mensajeBienvenida) || t(config, 'Un miembro del equipo lo revisará en breve.', 'A team member will review it shortly.');
        // 2.9.8: cuánto suele tardar el equipo (mediana de los últimos 30 días; sin datos, nada).
        const TR = require('../utils/tiempoRespuesta.js');
        const espera = TR.textoEspera(await TR.tipicoDe(interaction.guild.id, Date.now(), canalTicket.id), config);
        const pieEspera = espera ? `\n⏱️ ${espera}` : '';
        const embedBienvenida = new EmbedBuilder().setTitle(`🎫 ${asunto}`).setDescription(t(config, `**Motivo:** ${motivo}\n\n**Descripción del usuario:**\n${descripcion}\n\n*${notaBienvenida}*${pieEspera}`, `**Reason:** ${motivo}\n\n**User’s description:**\n${descripcion}\n\n*${notaBienvenida}*${pieEspera}`)).setColor(colorHex).addFields({ name: t(config, '🚨 Prioridad', '🚨 Priority'), value: `**${nombreUrgencia(t(config, 'es', 'en'), urgencia)}**`, inline: true });
        const rowBotones = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('reclamar_ticket').setLabel(t(config, '🙋‍♂️ Reclamar ticket', '🙋‍♂️ Claim ticket')).setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('add_user_prompt').setLabel(t(config, '➕ Añadir usuario', '➕ Add user')).setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId('close_ticket').setLabel(t(config, '🔒 Cerrar ticket', '🔒 Close ticket')).setStyle(ButtonStyle.Danger),
            // Quien lo abre puede seguirlo también desde su cuenta en la web.
            botonWeb(config, 'tickets', t(config, 'Seguir en la web', 'Follow on the web'), canalTicket.id),
        );

        await canalTicket.send({ content: require('../utils/ticketManager.js').saludoTicket(config, interaction.user.id), embeds: [embedBienvenida], components: [rowBotones] });

        // Aviso opcional al rol de soporte (configurable desde el panel).
        if (config && config.pingSoporte && config.rolSoporteId) {
            await canalTicket.send({
                content: t(config, `🔔 <@&${config.rolSoporteId}> nuevo ticket de **${interaction.user.username}** (${motivo}).`, `🔔 <@&${config.rolSoporteId}> new ticket from **${interaction.user.username}** (${motivo}).`),
                allowedMentions: { roles: [config.rolSoporteId] }
            }).catch(() => {});
        }

        // Asignación automática (round-robin) entre los miembros del rol de soporte.
        if (config && config.autoAsignar && config.rolStaffId) {
            try {
                const miembros = await interaction.guild.members.fetch();
                const agentes = [...miembros.values()].filter(m => !m.user.bot && m.roles.cache.has(config.rolStaffId));
                if (agentes.length > 0) {
                    const idx = (config.autoAsignarIndex || 0) % agentes.length;
                    const agente = agentes[idx];
                    await ServidorConfig.updateOne({ guildId: interaction.guildId }, { $set: { autoAsignarIndex: idx + 1 } });

                    const avatarAgente = agente.user.displayAvatarURL({ extension: 'png', size: 128 });
                    nuevoTicket.asignadoA = agente.id;
                    nuevoTicket.asignadoNombre = agente.user.username;
                    nuevoTicket.ultimaInteractStaff = new Date();
                    if (!nuevoTicket.participantes.some(p => p.id === agente.id)) {
                        nuevoTicket.participantes.push({ id: agente.id, username: agente.user.username, avatar: avatarAgente, rol: 'Staff' });
                    }
                    await nuevoTicket.save();
                    await registrarLogTicket(client, nuevoTicket, '🤖 Auto-assigned', '#3498db', agente.user.username);
                    await canalTicket.send({ content: t(config, `🙋 Asignado automáticamente a <@${agente.id}>.`, `🙋 Automatically assigned to <@${agente.id}>.`), allowedMentions: { users: [agente.id] } }).catch(() => {});
                }
            } catch (e) { console.error('Error en auto-asignación:', e); }
        }

        await interaction.editReply({ content: t(config, `✅ Tu ticket se ha creado correctamente: <#${canalTicket.id}>`, `✅ Your ticket was created successfully: <#${canalTicket.id}>`) + (espera ? ` ${espera}` : '') });
        setTimeout(() => interaction.deleteReply().catch(console.error), 5000);

    } catch (error) { console.error(error); await interaction.editReply({ content: t(cfgCrear, '❌ Algo ha ido mal.', '❌ Something went wrong.') }).catch(() => {}); }
}

// 2.6.9: botón, menú o ventana que nadie reconoce (p. ej. de un mensaje de una versión
// antigua). Sin esto Discord enseña «La aplicación no ha respondido». Se espera un poco por si
// lo atiende alguien sin `await` (un colector), y si sigue sin respuesta se avisa con amabilidad.
const ESPERA_SIN_RESPUESTA_MS = 2200;
function avisarSiSinRespuesta(interaction, espera = ESPERA_SIN_RESPUESTA_MS) {
    const esComponente = (interaction.isMessageComponent && interaction.isMessageComponent())
        || (interaction.isModalSubmit && interaction.isModalSubmit());
    if (!esComponente) return null;
    if (interaction.replied || interaction.deferred) return Promise.resolve(false);
    return new Promise((resolve) => {
        setTimeout(async () => {
            if (interaction.replied || interaction.deferred) return resolve(false);
            const cfg = await getConfigCached(interaction.guildId).catch(() => null);
            const ok = await interaction.reply({
                content: t(cfg, '⌛ Este botón es de una versión antigua o ya no está activo. Vuelve a abrir el menú (por ejemplo con `/menu`) y pulsa de nuevo.',
                    '⌛ This button is from an older version or is no longer active. Open the menu again (for example with `/menu`) and try again.'),
                flags: 64,
            }).then(() => true).catch(() => false);
            resolve(ok);
        }, espera);
    });
}

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction, client) {
        try {
            await module.exports.manejar(interaction, client);
        } finally {
            await avisarSiSinRespuesta(interaction);
        }
    },
    async manejar(interaction, client) {
        // 2.7.0: los «/comando» de los textos se pueden pulsar (menciones de Discord, en el idioma de cada uno).
        try { require('../utils/menciones.js').preparar(interaction); } catch (e) { console.warn('Menciones:', e.message); }
        // 1.34.0: fila «🏠 Menú · ❔» en los mensajes de juegos/mascotas/comunidad y contar qué se usa.
        await require('../utils/navegacion.js').envolver(interaction).catch((e) => console.warn('Navegación:', e.message));
        // 2.5.0: lo que solo ves tú cambia en su mismo mensaje (y una ventana nueva sustituye a la anterior).
        try { require('../utils/ventana.js').preparar(interaction); } catch (e) { console.warn('Ventana:', e.message); }
        // 2.7.27: función en pausa por los propietarios del bot (utils/funciones.js): su comando, botón, menú o
        // ventana contesta un aviso amable (solo lo ve quien lo usa) y no se hace nada más.
        if (await require('../utils/funciones.js').bloquearInteraccion(interaction)) return;

        // --- SLASH COMMANDS ---
        if (interaction.isChatInputCommand()) {
            const comando = client.slashCommands.get(interaction.commandName);
            if (!comando) return;
            const cfgSlash = await getConfigCached(interaction.guildId).catch(() => null);
            try {
                await comando.execute(interaction, client, cfgSlash);
            } catch (e) {
                console.error('Error en slash command:', e);
                // Qué ha pasado en palabras normales y, si se arregla en el panel, el botón.
                await responderError(interaction, e, await idiomaInteraccion(interaction, cfgSlash).catch(() => 'es'));
            }
            return;
        }

        // --- Autocompletado de los comandos (/play, /recordar…) ---
        if (interaction.isAutocomplete()) {
            const comando = client.slashCommands.get(interaction.commandName);
            if (!comando || typeof comando.autocomplete !== 'function') return interaction.respond([]).catch(() => {});
            const cfgAuto = await getConfigCached(interaction.guildId).catch(() => null);
            try { await comando.autocomplete(interaction, client, cfgAuto); } catch (e) {
                console.warn('Autocompletado:', e.message);
                interaction.respond([]).catch(() => {});
            }
            return;
        }

        // --- Menú del clic derecho (Apps → Sancionar, Reportar mensaje…) ---
        if (interaction.isUserContextMenuCommand() || interaction.isMessageContextMenuCommand()) {
            const comando = client.slashCommands.get(interaction.commandName);
            if (!comando) return;
            const cfgCtx = await getConfigCached(interaction.guildId).catch(() => null);
            try { await comando.execute(interaction, client, cfgCtx); } catch (e) {
                console.error('Error en menú contextual:', e);
                await responderError(interaction, e, await idiomaInteraccion(interaction, cfgCtx).catch(() => 'es'));
            }
            return;
        }

        // --- Botones y ventanas de los comandos nuevos (clic derecho, ayuda, confirmar…) ---
        // --- Guías por pasos (2.7.0): «◀ Anterior» / «Siguiente ▶» ---
        if (await require('../utils/guiasPorPasos.js').manejar(interaction)) return;
        const extra = require('../utils/interaccionesExtra.js');
        if (await extra.manejar(interaction, client)) return;
        // --- Grupos, confesiones, solicitudes, ayuda antes del ticket y tickets por privado ---
        if (await require('../utils/interaccionesComunidad.js').manejar(interaction, client)) return;

        // --- TIENDA DEL SERVIDOR (2.0.0): menú y confirmar compra (tnd_*) ---
        if (await require('../utils/tiendaServidor.js').manejar(interaction)) return;

        // --- SISTEMA DE ROLES: paneles de autoasignación (se gestionan aparte) ---
        // --- MI CUENTA: botón «Abrir mi cuenta» de los mensajes públicos ---
        // Cada uno recibe, solo para él, su enlace de entrada directa.
        if (interaction.isButton() && interaction.customId.startsWith('cuenta:abrir')) {
            const cfgCuenta = await getConfigCached(interaction.guildId).catch(() => null);
            return responderBotonCuenta(interaction, cfgCuenta).catch((e) => console.error('Botón Mi cuenta:', e.message));
        }

        // --- COLORES DE NOMBRE (2.5.8): un botón por color ---
        if (await require('../utils/coloresNombre.js').manejar(interaction)) return;

        if (interaction.isButton() && (interaction.customId.startsWith('rp_btn:') || interaction.customId.startsWith('rp_verify:'))) {
            return manejarBotonRol(interaction);
        }
        if (interaction.isStringSelectMenu() && interaction.customId.startsWith('rp_menu:')) {
            return manejarMenuRol(interaction);
        }

        // --- MÚSICA: botones del panel (⏯️ ⏭️ ⏹️ 🔀 🔉 🔊) ---
        if (interaction.isButton() && interaction.customId.startsWith('music_')) {
            return require('../utils/musica.js').manejarBotonMusica(interaction, client);
        }

        // --- VOZ TEMPORAL: panel de control (botones / modales / selección de usuario) ---
        if (interaction.isButton() && interaction.customId.startsWith('vt:')) {
            return require('../utils/vozTemporal.js').manejarBoton(interaction);
        }
        if (interaction.isModalSubmit() && interaction.customId.startsWith('vt_modal:')) {
            return require('../utils/vozTemporal.js').manejarModal(interaction);
        }
        if (interaction.isUserSelectMenu() && interaction.customId.startsWith('vt_user:')) {
            return require('../utils/vozTemporal.js').manejarSelectUsuario(interaction);
        }

        // --- SEGURIDAD: verificación de entrada (botón + captcha) ---
        if (interaction.isButton() && interaction.customId === 'verif_inicio') return verificacion.manejarInicio(interaction);
        if (interaction.isButton() && interaction.customId === 'verif_introducir') return verificacion.manejarIntroducir(interaction);
        if (interaction.isButton() && interaction.customId === 'verif_normas') return verificacion.manejarNormas(interaction);
        if (interaction.isModalSubmit() && interaction.customId === 'verif_modal') return verificacion.manejarModal(interaction);

        // --- EMBUDO DE BIENVENIDA A/B (botones por panel y por MD) ---
        // Los customId llevan el guildId (`embudo_x:<gid>`), por eso funcionan en MD.
        if (interaction.isButton() && interaction.customId.startsWith('embudo_inicio:')) return embudo.manejarInicio(interaction, client);
        if (interaction.isButton() && interaction.customId.startsWith('embudo_reglas:')) return embudo.manejarReglas(interaction, client);
        if (interaction.isButton() && interaction.customId.startsWith('embudo_aceptar:')) return embudo.manejarAceptar(interaction, client);
        if (interaction.isButton() && interaction.customId.startsWith('embudo_captcha:')) return embudo.manejarCaptcha(interaction, client);
        if (interaction.isModalSubmit() && interaction.customId.startsWith('embudo_modal:')) return embudo.manejarModal(interaction, client);
        // Preguntas al entrar (1.9.12): desplegable de cada pregunta, «Atrás» y «Saltar».
        if ((interaction.isStringSelectMenu() && interaction.customId.startsWith('entq:'))
            || (interaction.isButton() && (interaction.customId.startsWith('entq_atras:') || interaction.customId.startsWith('entq_saltar:')))) {
            return require('../utils/preguntasEntrada.js').manejar(interaction, client);
        }
        // Verificación con aprobación del staff (1.9.13): «Aceptar», «Rechazar» y su motivo.
        if ((interaction.isButton() && (interaction.customId.startsWith('entv_ok:') || interaction.customId.startsWith('entv_no:')))
            || (interaction.isModalSubmit() && interaction.customId.startsWith('entv_nom:'))) {
            return require('../utils/preguntasEntrada.js').manejarRevision(interaction);
        }

        // --- SEGURIDAD: gestión de reportes (resolver / descartar / abrir ticket) ---
        if (interaction.isButton() && (interaction.customId.startsWith('rep_resolver:') || interaction.customId.startsWith('rep_descartar:') || interaction.customId.startsWith('rep_ticket:') || interaction.customId.startsWith('rep_autor:'))) {
            return reportes.manejarBoton(interaction, client);
        }

        // --- COMUNIDAD: votos, participaciones y presentaciones ---
        // CAL-0111: botón de una trivia que nadie escucha ya (el bot se reinició mientras estaba abierta).
        if (interaction.isButton() && interaction.customId.startsWith('trivia_ans:')) {
            await require('../utils/dinamicas.js').manejarTriviaSinDueno(interaction); // si sigue viva, la atiende su colector
            return;
        }
        if (interaction.isButton() && interaction.customId.startsWith('enc_vote:')) {
            return require('../utils/comunidad.js').manejarVotoEncuesta(interaction);
        }
        if (interaction.isButton() && interaction.customId.startsWith('evento_avisar:')) {
            return require('../utils/comunidad.js').manejarAvisoEvento(interaction);
        }
        if (interaction.isButton() && interaction.customId.startsWith('sorteo_join:')) {
            return require('../utils/comunidad.js').manejarEntradaSorteo(interaction);
        }
        if (interaction.isButton() && (interaction.customId.startsWith('sug_up:') || interaction.customId.startsWith('sug_down:'))) {
            return require('../utils/comunidad.js').manejarVotoSugerencia(interaction);
        }
        if (interaction.isButton() && interaction.customId.startsWith('sug_nueva:')) {
            return require('../utils/comunidad.js').abrirModalSugerencia(interaction);
        }
        if (interaction.isModalSubmit() && interaction.customId.startsWith('sug_modal:')) {
            return require('../utils/comunidad.js').procesarModalSugerencia(interaction);
        }
        if (interaction.isButton() && interaction.customId.startsWith('intro_start:')) {
            return require('../utils/comunidad.js').abrirModalPresentacion(interaction);
        }
        if (interaction.isModalSubmit() && interaction.customId.startsWith('intro_modal:')) {
            return require('../utils/comunidad.js').procesarPresentacion(interaction);
        }
        // Aprobación de presentaciones: «Aceptar», «Rechazar» y la ventana del motivo.
        if ((interaction.isButton() && (interaction.customId.startsWith('intro_ok:') || interaction.customId.startsWith('intro_no:')))
            || (interaction.isModalSubmit() && interaction.customId.startsWith('intro_nom:'))) {
            return require('../utils/comunidad.js').manejarRevisionPresentacion(interaction);
        }

        // --- ONBOARDING: botones del mensaje de bienvenida y !setup ---
        if (interaction.isButton() && interaction.customId.startsWith('setup_estado:')) {
            const guildId = interaction.customId.split(':')[1];
            try {
                const { construirEmbedEstado } = require('../utils/onboarding.js');
                const config = await ServidorConfig.findOne({ guildId });
                const guild = interaction.guild || client.guilds.cache.get(guildId);
                return interaction.reply(construirEmbedEstado(guild, config));
            } catch (e) {
                console.error('Error en setup_estado:', e);
                const cfgErr = await getConfigCached(guildId).catch(() => null);
                return interaction.reply({ content: t(cfgErr, '❌ No he podido consultar el estado.', '❌ I couldn’t fetch the status.'), flags: 64 });
            }
        }

        // 2.5.2: los botones de configurar del mensaje de entrada (idioma, publicar el panel de tickets) solo para quien
        // gestiona ese servidor: ese mensaje también sale en un canal público (y con !setup), y cualquiera podía
        // cambiar el idioma de todo el bot.
        const puedeConfigurar = async (guildId) => {
            const g = client.guilds.cache.get(guildId);
            if (!g) return false;
            if (g.ownerId === interaction.user.id || require('../utils/propietarios.js').OWNER_IDS.has(interaction.user.id)) return true;
            const m = await g.members.fetch(interaction.user.id).catch(() => null);
            return !!m?.permissions?.has(PermissionsBitField.Flags.ManageGuild);
        };
        const sinPermisoSetup = async (guildId) => {
            if (await puedeConfigurar(guildId)) return false;
            const cfgNo = await getConfigCached(guildId).catch(() => null);
            await interaction.reply({ content: t(cfgNo, '🔒 Esto solo lo puede tocar quien gestiona el servidor.', '🔒 Only people who manage the server can use this.'), flags: 64 }).catch(() => {});
            return true;
        };

        if (interaction.isButton() && interaction.customId.startsWith('setup_lang:')) {
            const [, lang, guildId] = interaction.customId.split(':');
            if (await sinPermisoSetup(guildId)) return;
            try {
                const { construirBienvenida } = require('../utils/onboarding.js');
                // El botón de idioma del asistente de bienvenida fija también el idioma
                // persistente del bot para este servidor (ServidorConfig.idioma).
                await ServidorConfig.updateOne({ guildId }, { $set: { idioma: lang === 'es' ? 'es' : 'en' } });
                await adaptarTextosAlIdioma(guildId, lang === 'es' ? 'es' : 'en').catch(() => {});
                const config = await ServidorConfig.findOne({ guildId });
                const guild = interaction.guild || client.guilds.cache.get(guildId);
                const mensaje = construirBienvenida(guild, config, lang);
                // 2.8.7: en el servidor (/setup), también «Encender o apagar aquí» (en el privado del dueño no sirve).
                if (interaction.guildId) mensaje.components = [...(mensaje.components || []), new ActionRowBuilder().addComponents(require('../utils/configurar.js').botonConfigurar(lang === 'es' ? 'es' : 'en', interaction.user.id))];
                return interaction.update(mensaje);
            } catch (e) {
                console.error('Error en setup_lang:', e);
                return interaction.reply({ content: lang === 'es' ? '❌ No se ha podido cambiar el idioma.' : '❌ Could not switch language.', flags: 64 }).catch(() => {});
            }
        }

        if (interaction.isButton() && interaction.customId.startsWith('setup_publicar:')) {
            const guildId = interaction.customId.split(':')[1];
            if (await sinPermisoSetup(guildId)) return;
            const cfgPub = await getConfigCached(guildId).catch(() => null);
            const menu = new ChannelSelectMenuBuilder()
                .setCustomId(`setup_canal:${guildId}`)
                .setPlaceholder(t(cfgPub, '📢 Elige el canal donde publicar el panel de tickets...', '📢 Pick the channel to post the ticket panel in...'))
                .addChannelTypes(ChannelType.GuildText);
            const fila = new ActionRowBuilder().addComponents(menu);
            return interaction.reply({
                content: t(cfgPub, '¿En qué canal quieres publicar el panel de tickets?\n> Los usuarios pulsarán aquí para abrir tickets.', 'Which channel do you want to post the ticket panel in?\n> Users will click here to open tickets.'),
                components: [fila],
                flags: 64,
            });
        }

        if (interaction.isChannelSelectMenu() && interaction.customId.startsWith('setup_canal:')) {
            const guildId = interaction.customId.split(':')[1];
            if (await sinPermisoSetup(guildId)) return;
            const cfgCanal = await getConfigCached(guildId).catch(() => null);
            try {
                await interaction.deferUpdate();
                const config = await ServidorConfig.findOne({ guildId });
                const canal = interaction.channels?.first() || interaction.guild?.channels.cache.get(interaction.values[0]);
                if (!canal) return interaction.editReply({ content: t(cfgCanal, '❌ Canal no encontrado.', '❌ Channel not found.'), components: [] });

                const puedeEscribir = canal.permissionsFor(interaction.guild?.members?.me)?.has(PermissionsBitField.Flags.SendMessages);
                if (!puedeEscribir) {
                    return interaction.editReply({ content: t(cfgCanal, `❌ No tengo permiso para publicar en <#${canal.id}>.`, `❌ I don’t have permission to post in <#${canal.id}>.`), components: [] });
                }

                const embedPanel = new EmbedBuilder()
                    .setTitle(config?.mensajeSoporteTitulo || t(config, '🎫 Soporte', '🎫 Support'))
                    .setDescription(config?.mensajeSoporteDescripcion || t(config, 'Pulsa el botón de abajo para abrir un ticket.', 'Click the button below to open a ticket.'))
                    .setColor(config?.colorEmbed || '#5865F2')
                    .setTimestamp();
                const { aplicarPieMarca } = require('../utils/marca.js');
                aplicarPieMarca(embedPanel, config);

                const boton = new ButtonBuilder()
                    .setCustomId('create_ticket')
                    .setLabel(config?.textoBoton || '📩 Open a ticket')
                    .setStyle(ButtonStyle.Primary);
                // Al lado, "Ver mis tickets": cada uno entra a su cuenta con un clic.
                const filaTicket = new ActionRowBuilder().addComponents(boton, botonAbrirCuenta(config, {
                    vista: 'tickets', emoji: '🗂️', estilo: ButtonStyle.Secondary, etiqueta: t(config, 'Ver mis tickets', 'See my tickets'),
                }));

                await canal.send({ embeds: [embedPanel], components: [filaTicket] });
                return interaction.editReply({
                    content: t(cfgCanal, `✅ ¡Panel publicado en <#${canal.id}>! Los usuarios ya pueden abrir tickets.`, `✅ Panel posted in <#${canal.id}>! Users can now open tickets.`),
                    components: [],
                });
            } catch (e) {
                console.error('Error en setup_canal:', e);
                return interaction.editReply({ content: t(cfgCanal, '❌ Error al publicar el panel.', '❌ Error posting the panel.'), components: [] });
            }
        }

        // --- LÓGICA DE BOTONES ---
        if (interaction.isButton()) {
            
            // ABRIR TICKET (Muestra el menú de motivos)
            if (interaction.customId === 'create_ticket') {
                let config = await ServidorConfig.findOne({ guildId: interaction.guildId });
                try {
                    const listaMotivos = (config && config.motivos && config.motivos.length > 0)
                        ? config.motivos
                        : [
                            { nombre: t(config, 'Problema técnico', 'Technical issue'), urgencia: 'Normal' },
                            { nombre: t(config, 'Reportar a un usuario', 'Report a user'), urgencia: 'High' },
                            { nombre: t(config, 'Pregunta sobre facturación', 'Billing question'), urgencia: 'Low' }
                          ];

                    // Límites de Discord: 25 opciones, textos de 100 caracteres y valores únicos.
                    const vistos = new Set();
                    const opciones = [];
                    for (const motivo of listaMotivos) {
                        const valor = String(motivo.nombre || '').trim().slice(0, 100);
                        if (!valor || vistos.has(valor)) continue;
                        vistos.add(valor);
                        opciones.push({
                            label: valor,
                            description: t(config, `Prioridad asignada: ${nombreUrgencia('es', motivo.urgencia)}`, `Assigned priority: ${motivo.urgencia}`).slice(0, 100),
                            value: valor,
                        });
                        if (opciones.length === 25) break;
                    }

                    const menuMotivos = new StringSelectMenuBuilder()
                        .setCustomId('seleccionar_motivo_ticket')
                        .setPlaceholder(t(config, '👉 Elige de qué trata tu solicitud...', '👉 Select what your request is about...'))
                        .addOptions(opciones);

                    const filaComponentes = new ActionRowBuilder().addComponents(menuMotivos);

                    await interaction.reply({
                        content: t(config, 'Elige una categoría para poder ayudarte mejor:', 'Please pick a category so we can help you better:'),
                        components: [filaComponentes],
                        flags: 64
                    });

                } catch (error) {
                    console.error('Error al mostrar menú de motivos:', error);
                    await interaction.reply({ content: t(config, '❌ Hubo un error al procesar tu solicitud.', '❌ There was an error processing your request.'), flags: 64 });
                }
            }

            // RECLAMAR TICKET (Guarda al staff en los implicados)
            if (interaction.customId === 'reclamar_ticket') {
                const configStaff = await ServidorConfig.findOne({ guildId: interaction.guildId });
                if (!esStaff(interaction, configStaff)) {
                    return await interaction.reply({ content: t(configStaff, '❌ Solo el equipo de soporte puede reclamar este ticket.', '❌ Only the support team can claim this ticket.'), flags: 64 });
                }

                const canalId = interaction.channel.id;
                const ticket = await Ticket.findOne({ canalId: canalId });

                if (!ticket) return await interaction.reply({ content: t(configStaff, '❌ No se ha encontrado este ticket en la base de datos.', '❌ This ticket wasn’t found in the database.'), flags: 64 });
                if (ticket.asignadoA) return await interaction.reply({ content: t(configStaff, `⚠️ Este ticket ya lo está atendiendo **${ticket.asignadoNombre}**.`, `⚠️ This ticket is already being handled by **${ticket.asignadoNombre}**.`), flags: 64 });

                const staffAvatar = interaction.user.displayAvatarURL({ extension: 'png', size: 128 });

                // 2.5.2: se reserva de una vez (dos del staff pulsando a la vez ya no se lo quedan los dos).
                const reservado = await Ticket.findOneAndUpdate(
                    { _id: ticket._id, $or: [{ asignadoA: null }, { asignadoA: { $exists: false } }, { asignadoA: '' }] },
                    { $set: { asignadoA: interaction.user.id, asignadoNombre: interaction.user.username, ultimaInteractStaff: new Date() } },
                    { returnDocument: 'after' },
                );
                if (!reservado) {
                    const ahora = await Ticket.findById(ticket._id).select('asignadoNombre').lean().catch(() => null);
                    return await interaction.reply({ content: t(configStaff, `⚠️ Este ticket ya lo está atendiendo **${ahora?.asignadoNombre || '?'}**.`, `⚠️ This ticket is already being handled by **${ahora?.asignadoNombre || '?'}**.`), flags: 64 });
                }
                if (!(reservado.participantes || []).some((p) => p.id === interaction.user.id)) {
                    await Ticket.updateOne({ _id: ticket._id, 'participantes.id': { $ne: interaction.user.id } }, { $push: { participantes: { id: interaction.user.id, username: interaction.user.username, avatar: staffAvatar, rol: 'Staff' } } });
                }
                const ticketFinal = await Ticket.findById(ticket._id);
                Object.assign(ticket, { asignadoA: ticketFinal.asignadoA, asignadoNombre: ticketFinal.asignadoNombre, participantes: ticketFinal.participantes });

                await registrarLogTicket(client, ticket, '🙋 Ticket claimed', '#3498db', interaction.user.username);

                const embedOriginal = interaction.message.embeds[0];
                const embedModificado = EmbedBuilder.from(embedOriginal).addFields({ name: t(configStaff, '👀 Atendido por', '👀 Handled by'), value: `🙋‍♂️ ${interaction.user.username}`, inline: true });

                const filaOriginal = interaction.message.components[0];
                const filaModificada = ActionRowBuilder.from(filaOriginal);
                filaModificada.components[0].setDisabled(true);

                await interaction.update({ embeds: [embedModificado], components: [filaModificada] });
                await interaction.followUp({ content: t(configStaff, `📢 El agente de soporte **${interaction.user.username}** se ha hecho cargo de este ticket.`, `📢 Support agent **${interaction.user.username}** has taken over this ticket.`) });
            }

            // AÑADIR USUARIO AL TICKET
            if (interaction.customId === 'add_user_prompt') {
                const configAdd = await ServidorConfig.findOne({ guildId: interaction.guildId });
                if (!esStaff(interaction, configAdd)) {
                    return await interaction.reply({ content: t(configAdd, '❌ Solo el equipo de soporte puede invitar a otras personas.', '❌ Only the support team can invite other people.'), flags: 64 });
                }

                const userSelect = new UserSelectMenuBuilder().setCustomId('add_user_select').setPlaceholder(t(configAdd, '🔍 Busca y selecciona un usuario...', '🔍 Search and select a user...')).setMinValues(1).setMaxValues(1);
                const row = new ActionRowBuilder().addComponents(userSelect);
                await interaction.reply({ content: t(configAdd, 'Elige el usuario que quieres invitar a este ticket:', 'Choose the user you want to invite to this ticket:'), components: [row], flags: 64 });
            }

            // CERRAR TICKET (transcript + CSAT + archivado, vía módulo compartido)
            if (interaction.customId === 'close_ticket') {
                const canal = interaction.channel;
                // Puede cerrar: el staff (rol/permiso) o el propio creador del ticket.
                const configClose = await ServidorConfig.findOne({ guildId: interaction.guildId });
                if (!canal) return await interaction.reply({ content: t(configClose, '❌ No se ha encontrado el canal.', '❌ The channel couldn’t be found.'), flags: 64 });

                const ticketClose = await Ticket.findOne({ canalId: canal.id });
                const esCreador = ticketClose && ticketClose.creadorId === interaction.user.id;
                if (!esStaff(interaction, configClose) && !esCreador) {
                    return await interaction.reply({ content: t(configClose, '❌ No tienes permiso para cerrar este ticket.', '❌ You don’t have permission to close this ticket.'), flags: 64 });
                }

                await interaction.reply({ content: t(configClose, '🔒 Guardando una copia y cerrando el ticket...', '🔒 Saving a backup and closing the ticket...'), flags: 64 });

                try {
                    const res = await cerrarTicket(client, canal.id, { autor: interaction.user.username });
                    if (res.yaCerrado) return await interaction.editReply({ content: t(configClose, 'ℹ️ Este ticket ya estaba cerrado.', 'ℹ️ This ticket was already closed.') });
                    if (!res.ok) return await interaction.editReply({ content: t(configClose, '❌ No se ha encontrado este ticket en la base de datos.', '❌ This ticket wasn’t found in the database.') });
                    await interaction.editReply({ content: t(configClose, '✅ Ticket cerrado y archivado correctamente.', '✅ Ticket closed and archived successfully.') });
                } catch (error) {
                    console.error('Error al cerrar:', error);
                    await interaction.editReply({ content: t(configClose, '❌ Hubo un error al cerrar el ticket.', '❌ There was an error closing the ticket.') }).catch(() => {});
                }
            }

            if (interaction.customId.startsWith('csat_')) {
                const partes = interaction.customId.split('_');
                const valoracion = Math.min(5, Math.max(1, parseInt(partes[1], 10) || 0));
                // Llega por privado (sin servidor): el idioma es el del servidor del ticket.
                let cfgCsat = await getConfigCached(interaction.guildId).catch(() => null);
                try {
                    const ticket = await Ticket.findOneAndUpdate({ canalId: partes[2] }, { valoracionCSAT: valoracion }, { returnDocument: 'after' });
                    if (!cfgCsat && ticket?.guildId) cfgCsat = await getConfigCached(ticket.guildId).catch(() => null);
                    if (ticket) await registrarLogTicket(client, ticket, `⭐ Ticket rated (${valoracion}/5)`, '#f1c40f', ticket.creadorNombre);
                    const embedGracias = new EmbedBuilder().setColor('#2ecc71').setTitle(t(cfgCsat, '💖 ¡Gracias por tu opinión!', '💖 Thanks for your feedback!')).setDescription(t(cfgCsat, `Has valorado el soporte recibido con **${valoracion} estrellas**.`, `You rated the support you received with **${valoracion} stars**.`));
                    await interaction.update({ embeds: [embedGracias], components: [] });
                } catch (e) { await interaction.reply({ content: t(cfgCsat, 'Error al guardar.', 'Error saving.'), flags: 64 }); }
            }
        }

        // --- LÓGICA DE SELECCIÓN DE USUARIO (Guardar en DB) ---
        if (interaction.isUserSelectMenu() && interaction.customId === 'add_user_select') {
            const cfgAddSel = await getConfigCached(interaction.guildId).catch(() => null);
            const userIdToAdd = interaction.values[0];
            const canal = interaction.channel;

            try {
                // `type: 1` (miembro): sin él, discord.js lo busca en caché y falla si no está.
                const okPermisos = await canal.permissionOverwrites.edit(userIdToAdd, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }, { type: 1 }).then(() => true).catch((e) => { console.warn('Añadir al ticket:', e.message); return false; });
                if (!okPermisos) return await interaction.update({ content: t(cfgAddSel, '❌ No he podido darle acceso al ticket (me falta el permiso «Gestionar canales» o «Gestionar permisos» aquí).', '❌ I couldn’t give them access to the ticket (I’m missing “Manage channels” or “Manage permissions” here).'), components: [] }).catch(() => {});
                await interaction.update({ content: t(cfgAddSel, '✅ Permisos concedidos.', '✅ Permissions granted.'), components: [] });
                await canal.send({ content: t(cfgAddSel, `👋 <@${userIdToAdd}> se ha añadido a la conversación por <@${interaction.user.id}>.`, `👋 <@${userIdToAdd}> was added to the conversation by <@${interaction.user.id}>.`) });

                const addedUser = await client.users.fetch(userIdToAdd);
                const addedAvatar = addedUser.displayAvatarURL({ extension: 'png', size: 128 });
                const ticket = await Ticket.findOne({ canalId: canal.id });
                
                if (ticket) {
                    if (!ticket.participantes) ticket.participantes = [];
                    if (!ticket.participantes.some(p => p.id === userIdToAdd)) {
                        ticket.participantes.push({ id: userIdToAdd, username: addedUser.username, avatar: addedAvatar, rol: 'Invitado' });
                        await ticket.save();
                    }
                }
            } catch (error) {
                console.error(error);
                if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: t(cfgAddSel, '❌ Algo ha ido mal.', '❌ Something went wrong.'), flags: 64 }).catch(() => {});
            }
        }

        // --- MENÚ DESPLEGABLE A MODAL ---
        if (interaction.isStringSelectMenu() && interaction.customId === 'seleccionar_motivo_ticket') {
            const cfgModalMotivo = await getConfigCached(interaction.guildId).catch(() => null);
            // Límites de Discord: customId de 100 caracteres y título del modal de 45.
            const motivoElegido = interaction.values[0];
            const titulo = `Ticket: ${motivoElegido}`;
            const modal = new ModalBuilder()
                .setCustomId(`modal_abrir_ticket_${motivoElegido}`.slice(0, 100))
                .setTitle(titulo.length > 45 ? `${titulo.slice(0, 44)}…` : titulo);
            const asuntoInput = new TextInputBuilder().setCustomId('asuntoInput').setLabel(t(cfgModalMotivo, 'Asunto del ticket', 'Ticket subject')).setPlaceholder(t(cfgModalMotivo, 'p. ej. Problema con la base de datos', 'e.g. Problem with the database')).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100);
            const descripcionInput = new TextInputBuilder().setCustomId('descripcionInput').setLabel(t(cfgModalMotivo, 'Describe tu problema con detalle', 'Describe your problem in detail')).setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000);
            modal.addComponents(new ActionRowBuilder().addComponents(asuntoInput), new ActionRowBuilder().addComponents(descripcionInput));
            await interaction.showModal(modal);
            // El menú efímero se limpia al enviar el modal (interaction.update en el handler del modal).
        }

        // --- CREACIÓN DEL TICKET DESDE EL MODAL ---
        if (interaction.isModalSubmit() && interaction.customId.startsWith('modal_abrir_ticket_')) {
            const cfgCrear = await getConfigCached(interaction.guildId).catch(() => null);
            // El customId puede venir recortado (límite de 100): se recupera el nombre completo.
            const motivoId = interaction.customId.replace('modal_abrir_ticket_', '');
            const motivosCfg = (cfgCrear && cfgCrear.motivos) || [];
            const nombreDe = (m) => String(m.nombre || '').trim();
            const motivoCfg = motivosCfg.find(m => nombreDe(m) === motivoId) || motivosCfg.find(m => nombreDe(m).startsWith(motivoId));
            const motivo = motivoCfg ? nombreDe(motivoCfg) : motivoId;
            const asunto = interaction.fields.getTextInputValue('asuntoInput');
            const descripcion = interaction.fields.getTextInputValue('descripcionInput');

            // El modal proviene del menú efímero de categorías; update() edita ese mensaje
            // y elimina el desplegable de "selecciona una categoría".
            const procesando = t(cfgCrear, '⏳ Procesando tu solicitud y creando el canal...', '⏳ Processing your request and creating the channel...');
            const ayudaActiva = !!(cfgCrear && cfgCrear.ayudaPrevia && cfgCrear.ayudaPrevia.activo);
            const primero = ayudaActiva ? t(cfgCrear, '🔎 Buscando una respuesta rápida…', '🔎 Looking for a quick answer…') : procesando;
            if (interaction.isFromMessage()) {
                await interaction.update({ content: primero, components: [], embeds: [] });
            } else {
                await interaction.reply({ content: primero, flags: 64 });
            }

            // Ayuda antes de abrir: si las respuestas del servidor lo resuelven, se pregunta
            // «¿esto resuelve tu duda?» antes de crear el canal (utils/ayudaPrevia.js).
            if (ayudaActiva) {
                const ayuda = require('../utils/ayudaPrevia.js');
                const idiomaAyuda = await idiomaInteraccion(interaction, cfgCrear);
                const sug = await ayuda.sugerencia(cfgCrear, { asunto, descripcion }, idiomaAyuda).catch(() => null);
                if (sug) {
                    const clave = ayuda.guardarPendiente({ guildId: interaction.guildId, userId: interaction.user.id, motivo, asunto, descripcion });
                    return interaction.editReply(ayuda.mensajeSugerencia(sug, clave, idiomaAyuda));
                }
                await interaction.editReply({ content: procesando });
            }
            return abrirTicketFormulario(interaction, client, { motivo, asunto, descripcion });
        }
    }
};

module.exports.abrirTicketFormulario = abrirTicketFormulario;
module.exports.avisarSiSinRespuesta = avisarSiSinRespuesta;
