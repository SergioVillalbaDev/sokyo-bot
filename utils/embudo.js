// ============================================================================
// Embudo de Bienvenida · Test A/B de retención.
//
// Dos responsabilidades:
//  1) CAPTURA DE DATOS: asignar variante al entrar y anotar los hitos
//     (verificación, participación, salida). Lo usan los eventos.
//  2) FLUJO EN DISCORD: mostrar la variante (panel o MD), captcha, conceder el
//     rol. Lo orquesta interactionCreate.
//
// Variante A = reglas en texto plano + captcha. Variante B = embed visual con
// botones interactivos. Para que el flujo funcione igual por panel y por MD, los
// customId llevan el guildId incrustado (`embudo_x:<guildId>`): así los handlers
// resuelven el servidor y el miembro aunque la interacción venga de un MD.
// ============================================================================
const {
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
} = require('discord.js');
const EmbudoCohorte = require('../models/EmbudoCohorte.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const path = require('path');
const { generarCaptcha } = require('./captcha.js');
const { esPro } = require('./billing.js');
const { t } = require('./i18n.js');
const { construirMensaje, embedTieneContenido, estiloBoton } = require('./embeds.js');
const { mencionarEnMensaje } = require('./mencionesCanal.js');

// Carpeta de imágenes subidas (para el embed personalizado del panel con imagen/GIF).
const UPLOADS_DIR = path.join(__dirname, '..', 'api', 'uploads');

// ----------------------------------------------------------------------------
// 1) CAPTURA DE DATOS
// ----------------------------------------------------------------------------

// Asigna una variante (A/B) a un usuario que entra y crea/recupera su ficha.
// Reparto equilibrado: se asigna a la variante con menos miembros (empate = azar),
// para que en servidores pequeños el test no quede sesgado. Devuelve la ficha o
// null si el embudo no está activo. No vuelve a crear la ficha si ya existe.
async function asignarCohorte(member, cfg) {
    const e = cfg && cfg.embudoAB;
    if (!e || !e.activo) return null;
    if (!esPro(cfg)) return null; // función Pro: si el servidor ya no es Pro, no reparte

    const guildId = member.guild.id;
    const userId = member.id;

    // ¿Ya tiene ficha? (p. ej. salió y volvió a entrar) — la reutilizamos.
    const existente = await EmbudoCohorte.findOne({ guildId, userId });
    if (existente) {
        if (!existente.sigueEnServidor) {
            existente.sigueEnServidor = true;
            existente.fechaSalida = null;
            await existente.save();
        }
        return existente;
    }

    // Reparto equilibrado entre A y B.
    const [nA, nB] = await Promise.all([
        EmbudoCohorte.countDocuments({ guildId, variante: 'A' }),
        EmbudoCohorte.countDocuments({ guildId, variante: 'B' }),
    ]);
    let variante;
    if (nA < nB) variante = 'A';
    else if (nB < nA) variante = 'B';
    else variante = Math.random() < 0.5 ? 'A' : 'B';

    try {
        return await EmbudoCohorte.create({
            guildId, userId,
            usuarioTag: member.user.username,
            variante,
            entrega: e.entrega === 'md' ? 'md' : 'panel', // 'ambos' se registra como panel; el MD es un extra
        });
    } catch (err) {
        // Carrera: otra ejecución la creó a la vez. Recuperamos la existente.
        if (err && err.code === 11000) return EmbudoCohorte.findOne({ guildId, userId });
        throw err;
    }
}

// Marca que el usuario participó (su primer mensaje). Solo escribe la primera vez.
async function marcarParticipacion(guildId, userId) {
    await EmbudoCohorte.updateOne(
        { guildId, userId, participo: false },
        { $set: { participo: true, fechaPrimerMensaje: new Date() } },
    );
}

// Marca que el usuario completó el onboarding (consiguió el rol verificado).
async function marcarVerificado(guildId, userId) {
    await EmbudoCohorte.updateOne(
        { guildId, userId, verificado: false },
        { $set: { verificado: true, fechaVerificado: new Date() } },
    );
}

// Marca que el usuario salió del servidor (para la retención).
async function marcarSalida(guildId, userId) {
    await EmbudoCohorte.updateOne(
        { guildId, userId },
        { $set: { sigueEnServidor: false, fechaSalida: new Date() } },
    );
}

// ----------------------------------------------------------------------------
// 2) FLUJO EN DISCORD
// ----------------------------------------------------------------------------

// Captchas pendientes del embudo: `${guildId}:${userId}` -> { codigo, expira }
const captchasPendientes = new Map();
setInterval(() => {
    const ahora = Date.now();
    for (const [k, v] of captchasPendientes) if (v.expira <= ahora) captchasPendientes.delete(k);
}, 60000).unref();

// Concede el rol del embudo al miembro. Devuelve un texto de error o null si OK.
async function conceder(member, e, cfg) {
    const rid = e && e.rolVerificadoId;
    if (!rid) return t(cfg, '❌ El embudo no tiene rol configurado. Avisa a un administrador.', '❌ The funnel has no role set up. Let an administrator know.');
    const rol = member.guild.roles.cache.get(rid);
    if (!rol) return t(cfg, '❌ El rol del embudo ya no existe.', '❌ The funnel role no longer exists.');
    if (!rol.editable) return t(cfg, '❌ No puedo asignar ese rol (mi rol debe estar por encima). Avisa a un administrador.', '❌ I can’t assign that role (my role must be higher). Let an administrator know.');
    if (!(await member.roles.add(rid).then(() => true, () => false))) {
        return t(cfg, '❌ No he podido darte el rol ahora mismo. Inténtalo otra vez en un momento o avisa a un administrador.', '❌ I couldn’t give you the role right now. Try again in a moment or let an administrator know.');
    }
    // Al verificarse (1.9.15): roles de más, quitar «Sin verificar», privado y registro.
    await require('./puertaEntrada.js').trasVerificarse(member, cfg);
    return null;
}

// Resuelve el contexto de una interacción del embudo: guildId (del customId, con
// respaldo en interaction.guildId), la config y el miembro. Funciona por panel
// (hay guild) y por MD (no hay guild; lo sacamos del customId y lo buscamos).
async function resolverContexto(interaction, client) {
    const gid = (interaction.customId.split(':')[1]) || interaction.guildId;
    if (!gid) return { error: t(null, '❌ No se pudo identificar el servidor.', '❌ Couldn’t identify the server.') };
    const cfg = await ServidorConfig.findOne({ guildId: gid });
    const e = cfg && cfg.embudoAB;
    const { sinTerminar } = require('./verificacion.js');
    if (!e || !e.activo) return { error: sinTerminar(cfg, 'apagada') };
    if (!esPro(cfg)) return { error: t(cfg, '❌ El embudo de bienvenida no está disponible ahora mismo.', '❌ The welcome funnel isn’t available right now.') };
    const guild = client.guilds.cache.get(gid);
    if (!guild) return { error: t(cfg, '❌ Servidor no encontrado.', '❌ Server not found.') };
    const motivo = require('./verificacion.js').queImpide(e, guild);
    if (motivo) return { error: sinTerminar(cfg, motivo) };
    const member = await guild.members.fetch(interaction.user.id).catch(() => null);
    if (!member) return { error: t(cfg, '❌ Ya no estás en ese servidor.', '❌ You’re no longer in that server.') };
    return { gid, cfg, e, guild, member };
}

// ¿El miembro ya completó el onboarding (tiene el rol)?
function yaTieneAcceso(member, e) {
    return !!(e.rolVerificadoId && member.roles.cache.has(e.rolVerificadoId));
}

// Construye los botones de captcha (variante A) embebiendo el guildId.
function filaCaptcha(gid, cfg) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`embudo_captcha:${gid}`).setLabel(t(cfg, '⌨️ Introducir código', '⌨️ Enter code')).setStyle(ButtonStyle.Primary),
    );
}

// Genera y guarda un reto de captcha; devuelve el payload (imagen + botón).
function retoCaptcha(gid, userId, varA, cfg) {
    const { codigo, buffer } = generarCaptcha();
    captchasPendientes.set(`${gid}:${userId}`, { codigo, expira: Date.now() + 5 * 60000 });
    const payload = {
        content: `🧩 **${varA.titulo || t(cfg, 'Verificación', 'Verification')}**\n\n${varA.reglas || ''}\n\n${t(cfg, 'Resuelve el captcha y pulsa **Introducir código** (caduca en 5 min).', 'Solve the captcha and click **Enter code** (expires in 5 min).')}`,
        components: [filaCaptcha(gid, cfg)],
    };
    if (buffer) payload.files = [new AttachmentBuilder(buffer, { name: 'captcha.png' })];
    else payload.content += t(cfg, `\n\nCódigo: \`${codigo}\``, `\n\nCode: \`${codigo}\``); // fallback sin canvas
    return payload;
}

// Construye el contenido de la variante asignada para mostrar al usuario.
// `cohorte.variante` decide A o B. Devuelve un payload listo para enviar (MD) o
// responder (ephemeral en panel).
function contenidoVariante(gid, userId, e, variante, cfg) {
    if (variante === 'A') {
        const a = e.varianteA || {};
        if (a.captcha !== false) return retoCaptcha(gid, userId, a, cfg);
        // Variante A sin captcha: reglas + botón de aceptar.
        return {
            content: `📋 **${a.titulo || t(cfg, 'Normas', 'Rules')}**\n\n${a.reglas || ''}`,
            components: [new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`embudo_aceptar:${gid}`).setLabel(a.textoBoton || t(cfg, '✅ Aceptar y acceder', '✅ Accept and enter')).setStyle(ButtonStyle.Success),
            )],
        };
    }
    // Variante B: embed visual con botones.
    const b = e.varianteB || {};
    const embed = new EmbedBuilder()
        .setColor(b.color || '#5865F2')
        .setTitle(b.titulo || t(cfg, '👋 ¡Bienvenido!', '👋 Welcome!'))
        .setDescription(b.descripcion || t(cfg, 'Pulsa **Unirme** para acceder al servidor.', 'Click **Join** to access the server.'));
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`embudo_reglas:${gid}`).setLabel(t(cfg, '📜 Ver normas', '📜 View rules')).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`embudo_aceptar:${gid}`).setLabel(b.textoBoton || t(cfg, '🎉 Unirme', '🎉 Join')).setStyle(ButtonStyle.Success),
    );
    return { embeds: [embed], components: [row] };
}

// Requisitos de la verificación (1.9.15): edad de la cuenta, foto y rato de espera. Se
// miran en cada paso que da el acceso (por privado no se pasa por «Empezar»). Devuelve
// true si no los cumple (y ya se le ha contestado por qué).
async function frenarPorRequisitos(interaction, member, cfg) {
    const puerta = require('./puertaEntrada.js');
    const falla = puerta.requisitoQueFalla(member, cfg);
    if (!falla) return false;
    await puerta.registrarBloqueo(member.guild, cfg, member.user, falla.tipo);
    await interaction.reply({ content: falla.texto, flags: 64 });
    return true;
}

// Construye el panel público (entrega = panel): un único botón "Empezar".
// Todo se personaliza en el panel (`embudoAB.panel`): texto de encima, embed con
// imágenes/GIF y el botón (texto y color). Sin embed propio, sale el de siempre.
// «#reglas» se convierte en el enlace al canal si se pasa `guild`.
function contenidoPanel(gid, e, cfg, guild) {
    const p = (e && e.panel) || {};
    const { contenido, embed: propio } = mencionarEnMensaje(p.contenido, p.embed, guild);
    let payload;
    if (propio && embedTieneContenido(propio)) {
        payload = construirMensaje(contenido, propio, UPLOADS_DIR);
    } else {
        const embed = new EmbedBuilder()
            .setColor((e.varianteB && e.varianteB.color) || '#5865F2')
            .setTitle(t(cfg, '👋 ¡Bienvenido al servidor!', '👋 Welcome to the server!'))
            .setDescription(t(cfg, 'Pulsa el botón para empezar y acceder a todos los canales.', 'Click the button to get started and access all channels.'));
        payload = { embeds: [embed] };
        if (contenido) payload.content = String(contenido).slice(0, 2000);
    }
    const etiqueta = String(p.textoBoton || '').trim().slice(0, 80) || t(cfg, 'Empezar', 'Get started');
    payload.components = [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`embudo_inicio:${gid}`).setLabel(etiqueta).setStyle(estiloBoton(p.estiloBoton)),
    )];
    // Un panel fijo no debe avisar a nadie aunque lleve @menciones.
    payload.allowedMentions = { parse: [] };
    return payload;
}

// Publica (o reedita) el panel del embudo en el canal configurado.
async function publicarPanel(client, guildId) {
    const cfg = await ServidorConfig.findOne({ guildId });
    const e = cfg && cfg.embudoAB;
    if (!e || !e.canalId) throw new Error(t(cfg, 'Configura primero el canal del panel.', 'Set up the panel channel first.'));
    const guild = client.guilds.cache.get(guildId);
    if (!guild) throw new Error('Servidor no encontrado.');
    const canal = guild.channels.cache.get(e.canalId);
    if (!canal) throw new Error(t(cfg, 'El canal del panel no existe.', 'The panel channel doesn’t exist.'));
    // Sin encender o sin rol, el botón del panel no daría acceso a nadie.
    const verificacion = require('./verificacion.js');
    const motivo = verificacion.queImpide(e, guild);
    if (motivo) throw new Error(verificacion.avisoAlPublicar(cfg, motivo));

    const contenido = contenidoPanel(guildId, e, cfg, guild);
    let mensaje = null;
    if (e.mensajeId) mensaje = await canal.messages.fetch(e.mensajeId).catch(() => null);
    // attachments: [] quita la imagen subida de antes (si no, se quedaba debajo al cambiarla).
    if (mensaje) await mensaje.edit({ ...contenido, attachments: [] });
    else mensaje = await canal.send(contenido);

    await ServidorConfig.updateOne({ guildId }, { $set: { 'embudoAB.mensajeId': mensaje.id } });
    return mensaje.id;
}

// Envía el onboarding por MD al miembro que acaba de entrar (entrega = md/ambos).
// Marca `mostrado` según haya funcionado el MD. Devuelve true si se envió.
async function enviarMD(member, e, cohorte) {
    if (!cohorte) return false;
    const cfg = await ServidorConfig.findOne({ guildId: member.guild.id });
    const payload = contenidoVariante(member.guild.id, member.id, e, cohorte.variante, cfg);
    try {
        await member.send(payload);
        cohorte.mostrado = true;
        await cohorte.save();
        return true;
    } catch {
        return false; // MDs cerrados: el panel (si lo hay) sigue disponible
    }
}

// --- Handlers de interacción (los enruta interactionCreate por prefijo) ---

// Botón "Empezar" del panel: muestra la variante asignada de forma efímera.
async function manejarInicio(interaction, client) {
    const ctx = await resolverContexto(interaction, client);
    if (ctx.error) return interaction.reply({ content: ctx.error, flags: 64 });
    const { gid, e, member, cfg } = ctx;

    if (yaTieneAcceso(member, e)) return interaction.reply({ content: t(cfg, '✅ Ya tienes acceso al servidor.', '✅ You already have access to the server.'), flags: 64 });
    // Requisitos de la verificación (1.9.15): edad de la cuenta, foto y rato de espera.
    if (await frenarPorRequisitos(interaction, member, cfg)) return;

    // Recupera la ficha (o la crea si entró antes de activar el embudo).
    let cohorte = await EmbudoCohorte.findOne({ guildId: gid, userId: member.id });
    if (!cohorte) cohorte = await asignarCohorte(member, ctx.cfg);
    if (cohorte && !cohorte.mostrado) { cohorte.mostrado = true; await cohorte.save(); }

    const payload = contenidoVariante(gid, member.id, e, cohorte ? cohorte.variante : 'B', cfg);
    payload.flags = 64; // efímero
    return interaction.reply(payload);
}

// Variante B — botón "Ver normas": muestra las reglas de forma efímera.
async function manejarReglas(interaction, client) {
    const ctx = await resolverContexto(interaction, client);
    if (ctx.error) return interaction.reply({ content: ctx.error, flags: 64 });
    const reglas = (ctx.e.varianteB && ctx.e.varianteB.reglas) || t(ctx.cfg, 'No hay normas configuradas.', 'No rules configured.');
    return interaction.reply({ content: `📜 **${t(ctx.cfg, 'Normas del servidor', 'Server rules')}**\n\n${reglas}`, flags: 64 });
}

// Botón "Aceptar/Unirme" (variante B y variante A sin captcha): concede el rol.
async function manejarAceptar(interaction, client) {
    const ctx = await resolverContexto(interaction, client);
    if (ctx.error) return interaction.reply({ content: ctx.error, flags: 64 });
    const { gid, e, member, cfg } = ctx;
    if (yaTieneAcceso(member, e)) return interaction.reply({ content: t(cfg, '✅ Ya tienes acceso al servidor.', '✅ You already have access to the server.'), flags: 64 });
    if (await frenarPorRequisitos(interaction, member, cfg)) return;

    // Preguntas al entrar (1.9.12): el rol se da al terminarlas.
    if (await require('./preguntasEntrada.js').siHayPreguntas(interaction, { gid, cfg, origen: 'embudo' })) return;
    const err = await conceder(member, e, cfg);
    if (!err) await marcarVerificado(gid, member.id);
    return interaction.reply({ content: err || t(cfg, '✅ Ya tienes acceso al servidor.', '✅ You now have access to the server.'), flags: 64 });
}

// Variante A — botón "Introducir código": abre el modal del captcha.
async function manejarCaptcha(interaction, client) {
    const ctx = await resolverContexto(interaction, client);
    if (ctx.error) return interaction.reply({ content: ctx.error, flags: 64 });
    if (await frenarPorRequisitos(interaction, ctx.member, ctx.cfg)) return;
    const modal = new ModalBuilder().setCustomId(`embudo_modal:${ctx.gid}`).setTitle(t(ctx.cfg, 'Verificación', 'Verification'));
    const input = new TextInputBuilder()
        .setCustomId('codigo').setLabel(t(ctx.cfg, 'Escribe el código de la imagen', 'Type the code from the image'))
        .setStyle(TextInputStyle.Short).setMinLength(5).setMaxLength(5).setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
}

// Variante A — envío del modal con el código del captcha.
async function manejarModal(interaction, client) {
    const ctx = await resolverContexto(interaction, client);
    if (ctx.error) return interaction.reply({ content: ctx.error, flags: 64 });
    const { gid, e, member, cfg } = ctx;
    if (await frenarPorRequisitos(interaction, member, cfg)) return;

    const clave = `${gid}:${member.id}`;
    const reto = captchasPendientes.get(clave);
    if (!reto || reto.expira <= Date.now()) {
        captchasPendientes.delete(clave);
        return interaction.reply({ content: t(cfg, '⏰ El captcha ha caducado. Pulsa **Empezar** de nuevo.', '⏰ The captcha expired. Click **Get started** again.'), flags: 64 });
    }
    const respuesta = (interaction.fields.getTextInputValue('codigo') || '').trim().toUpperCase();
    if (respuesta !== reto.codigo) {
        return interaction.reply({ content: t(cfg, '❌ Código incorrecto. Inténtalo de nuevo.', '❌ Wrong code. Try again.'), flags: 64 });
    }
    captchasPendientes.delete(clave);

    if (await require('./preguntasEntrada.js').siHayPreguntas(interaction, { gid, cfg, origen: 'embudo' })) return;
    const err = await conceder(member, e, cfg);
    if (!err) await marcarVerificado(gid, member.id);
    return interaction.reply({ content: err || t(cfg, '✅ Ya tienes acceso al servidor.', '✅ You now have access to the server.'), flags: 64 });
}

module.exports = {
    // Captura de datos
    asignarCohorte, marcarParticipacion, marcarVerificado, marcarSalida,
    // Flujo en Discord
    publicarPanel, contenidoPanel, enviarMD,
    manejarInicio, manejarReglas, manejarAceptar, manejarCaptcha, manejarModal,
};
