// ============================================================================
// CANALES DE VOZ TEMPORALES (Join-to-Create)
//   • Al entrar a un canal "generador" se crea un canal de voz propio.
//   • Al quedarse vacío, se borra solo.
//   • Un panel de botones en un chat de texto deja al dueño gestionar su sala.
// Config en ServidorConfig.vozTemporal · estado vivo en modelo CanalVozTemporal.
// ============================================================================
const path = require('path');
const {
    ChannelType, PermissionsBitField, EmbedBuilder, ActionRowBuilder,
    ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
    UserSelectMenuBuilder, AttachmentBuilder,
} = require('discord.js');
const { getConfigCached } = require('./config.js');
const { t } = require('./i18n.js');
const { cuantos } = require('./numeros.js');
const { esPro } = require('./billing.js');
const { aplicarPieMarca } = require('./marca.js');
const CanalVozTemporal = require('../models/CanalVozTemporal.js');
const PreferenciaVozUsuario = require('../models/PreferenciaVozUsuario.js');

const Flags = PermissionsBitField.Flags;

// Config de voz temporal del servidor (con defaults seguros).
async function getVozCfg(guildId) {
    const cfg = await getConfigCached(guildId);
    return cfg?.vozTemporal || null;
}

// ¿El servidor tiene plan de pago? (gatea las funciones Pro de esta característica).
async function esGuildPro(guildId) {
    const cfg = await getConfigCached(guildId);
    return esPro(cfg);
}

// Lee las preferencias guardadas de un usuario (solo se aplican en servidores Pro).
async function getPref(guildId, userId) {
    return PreferenciaVozUsuario.findOne({ guildId, userId }).catch(() => null);
}

// Guarda/actualiza un trozo de las preferencias de un usuario (Pro). Silencioso si falla.
async function guardarPref(guildId, userId, patch) {
    try {
        if (!(await esGuildPro(guildId))) return;
        await PreferenciaVozUsuario.findOneAndUpdate(
            { guildId, userId }, { $set: patch }, { upsert: true, returnDocument: 'after' },
        );
    } catch (e) { console.error('voz-temporal pref:', e.message); }
}

// Rellena la plantilla del nombre. {user} = nombre · {count} = nº de su canal.
function nombreCanal(plantilla, member, count) {
    return String(plantilla || '🔊 {user}')
        .replace(/{user}/g, () => member.displayName || member.user.username)
        .replace(/{count}/g, String(count))
        .slice(0, 100);
}

// ---------------------------------------------------------------------------
// CREACIÓN / BORRADO (lo llama voiceStateUpdate)
// ---------------------------------------------------------------------------

// Punto de entrada desde el evento voiceStateUpdate.
async function manejarVoz(oldState, newState, client) {
    const guild = newState.guild || oldState.guild;
    const vcfg = await getVozCfg(guild.id);
    // 2.7.27: en pausa por los propietarios (utils/funciones.js) = como apagado: no se crean salas, las vacías se limpian.
    if (!vcfg || !vcfg.activo || !require('./funciones.js').activa('vozTemporal', guild.id)) {
        // Aun apagado, si dejó vacío un canal temporal conocido, lo limpiamos.
        if (oldState.channelId && oldState.channelId !== newState.channelId) {
            await borrarSiVacio(oldState.guild, oldState.channelId).catch(() => {});
        }
        return;
    }

    // ¿Entró a un canal generador? → crear su sala.
    if (newState.channelId && newState.channelId !== oldState.channelId) {
        const gen = (vcfg.generadores || []).find((g) => g.canalId === newState.channelId);
        if (gen && newState.member && !newState.member.user.bot) {
            await crearCanalTemporal(newState.member, gen, vcfg).catch((e) =>
                console.error('voz-temporal crear:', e.message));
        }
    }

    // ¿Salió de un canal (o cambió)? → si era temporal y quedó vacío, borrarlo.
    if (oldState.channelId && oldState.channelId !== newState.channelId) {
        await borrarSiVacio(oldState.guild, oldState.channelId).catch(() => {});
    }
}

// Serializa las creaciones DEL MISMO usuario dentro de este proceso: si dos
// eventos voiceStateUpdate llegan casi a la vez (reconexión rápida/flaky), la
// segunda espera a que la primera termine antes de comprobar su cupo, así no
// se salta el límite `maxPorUsuario` por una comprobación-y-creación no atómica.
const bloqueosCreacion = new Map();

function crearCanalTemporal(member, gen, vcfg) {
    const clave = `${member.guild.id}:${member.id}`;
    const previo = bloqueosCreacion.get(clave) || Promise.resolve();
    const actual = previo.then(
        () => crearCanalTemporalInterno(member, gen, vcfg),
        () => crearCanalTemporalInterno(member, gen, vcfg),
    );
    bloqueosCreacion.set(clave, actual.catch(() => {}));
    return actual;
}

// Crea el canal de voz para `member` a partir del generador `gen`.
async function crearCanalTemporalInterno(member, gen, vcfg) {
    const guild = member.guild;

    // Anti-abuso: máximo de canales simultáneos por persona.
    const max = Math.max(1, vcfg.maxPorUsuario || 1);
    const suyos = await CanalVozTemporal.find({ guildId: guild.id, ownerId: member.id });
    const vivos = suyos.filter((d) => guild.channels.cache.has(d.canalId));
    if (vivos.length >= max) {
        // Ya tiene su cupo: lo movemos a su canal existente en vez de crear otro.
        const existente = guild.channels.cache.get(vivos[0].canalId);
        if (existente) await member.voice.setChannel(existente).catch(() => {});
        return;
    }

    const categoriaId = gen.categoriaId || guild.channels.cache.get(gen.canalId)?.parentId || null;
    const count = (await CanalVozTemporal.countDocuments({ guildId: guild.id })) + 1;

    // PRO: preferencias guardadas del usuario (nombre/límite/bloqueo/oculto/listas).
    const pro = await esGuildPro(guild.id);
    const pref = pro ? await getPref(guild.id, member.id) : null;

    const nombre = pref?.nombre
        ? nombreCanal(pref.nombre, member, count)
        : nombreCanal(gen.nombre || '🔊 {user}', member, count);
    const limite = Math.max(0, Math.min(99, (pref && pref.limite != null) ? pref.limite : (gen.limite || 0)));
    const bloqueado = pref ? !!pref.bloqueado : !!gen.bloqueadoPorDefecto;
    const oculto = pref ? !!pref.oculto : !!gen.ocultoPorDefecto;

    const me = guild.members.me;
    const maxBitrate = guild.maximumBitrate || 96000;
    const bitrate = Math.min(maxBitrate, Math.max(8000, (gen.bitrate || 64) * 1000));

    // Permisos: el dueño manda en su canal; @everyone según los ajustes/preferencias.
    const overwrites = [
        {
            id: member.id, type: 1,
            allow: [Flags.Connect, Flags.ViewChannel, Flags.Speak, Flags.Stream, Flags.MoveMembers],
        },
        { id: me.id, type: 1, allow: [Flags.Connect, Flags.ViewChannel, Flags.ManageChannels, Flags.MoveMembers] },
    ];
    const denyEveryone = [];
    if (bloqueado) denyEveryone.push(Flags.Connect);
    if (oculto) denyEveryone.push(Flags.ViewChannel);
    if (denyEveryone.length) overwrites.push({ id: guild.id, type: 0, deny: denyEveryone });
    // PRO: invitados y vetados recordados del usuario. Cada permiso lleva `type` (1 = miembro): sin él, discord.js
    // busca a la persona en caché y, si no está, Discord no crea la sala.
    for (const uid of (pref?.permitidos || [])) overwrites.push({ id: uid, type: 1, allow: [Flags.Connect, Flags.ViewChannel] });
    for (const uid of (pref?.bloqueados || [])) overwrites.push({ id: uid, type: 1, deny: [Flags.Connect] });

    const canal = await guild.channels.create({
        name: nombre,
        type: ChannelType.GuildVoice,
        parent: categoriaId || undefined,
        userLimit: limite,
        bitrate,
        permissionOverwrites: overwrites,
        reason: `Canal de voz temporal de ${member.user.tag}`,
    });

    await CanalVozTemporal.create({
        guildId: guild.id,
        canalId: canal.id,
        ownerId: member.id,
        generadorId: gen.canalId,
        nombre,
        bloqueado,
        oculto,
        limite,
        permitidos: pref?.permitidos || [],
        bloqueados: pref?.bloqueados || [],
    });

    // El dueño pudo desconectarse (conexión inestable) mientras se creaba el canal
    // (guild.channels.create tarda). Si ya no está en ninguna voz, nadie más entrará
    // nunca a este canal nuevo y `borrarSiVacio` jamás se dispararía para él: quedaría
    // huérfano hasta el próximo reinicio. Lo comprobamos y limpiamos aquí mismo.
    if (!member.voice?.channelId) {
        await canal.delete('Dueño desconectado antes de entrar a su sala').catch(() => {});
        await CanalVozTemporal.deleteOne({ canalId: canal.id });
        return null;
    }

    // Mover a la persona a su nuevo canal.
    await member.voice.setChannel(canal).catch(() => {});
    return canal;
}

// Si el canal es temporal y se quedó sin humanos, lo borra (y limpia el registro).
async function borrarSiVacio(guild, canalId) {
    const doc = await CanalVozTemporal.findOne({ canalId });
    if (!doc) return;
    const canal = guild.channels.cache.get(canalId);
    if (!canal) { await CanalVozTemporal.deleteOne({ canalId }); return; }
    const humanos = canal.members.filter((m) => !m.user.bot).size;
    if (humanos > 0) return;
    await canal.delete('Empty temporary voice channel').catch(() => {});
    await CanalVozTemporal.deleteOne({ canalId });
}

// Barrido al arrancar: borra canales temporales que quedaron vacíos o que ya no
// existen (por un reinicio). Lo llama ready.js.
async function barrerCanales(client) {
    const docs = await CanalVozTemporal.find({});
    for (const doc of docs) {
        const guild = client.guilds.cache.get(doc.guildId);
        if (!guild) { await CanalVozTemporal.deleteOne({ _id: doc._id }); continue; }
        const canal = guild.channels.cache.get(doc.canalId);
        if (!canal) { await CanalVozTemporal.deleteOne({ _id: doc._id }); continue; }
        const humanos = canal.members.filter((m) => !m.user.bot).size;
        if (humanos === 0) {
            await canal.delete('Limpieza de canales temporales al arrancar').catch(() => {});
            await CanalVozTemporal.deleteOne({ _id: doc._id });
        }
    }
}

// ---------------------------------------------------------------------------
// PANEL DE CONTROL (botones en un chat de texto)
// ---------------------------------------------------------------------------

// Catálogo de botones: clave de control → definición del botón (label bilingüe).
const BOTONES = {
    renombrar: { id: 'vt:renombrar', label: { es: 'Renombrar', en: 'Rename' }, emoji: '✏️', style: ButtonStyle.Secondary },
    limite: { id: 'vt:limite', label: { es: 'Límite', en: 'Limit' }, emoji: '👥', style: ButtonStyle.Secondary },
    bloquear: { id: 'vt:bloquear', label: { es: 'Bloquear/Desbloquear', en: 'Lock/Unlock' }, emoji: '🔒', style: ButtonStyle.Secondary },
    ocultar: { id: 'vt:ocultar', label: { es: 'Ocultar/Mostrar', en: 'Hide/Show' }, emoji: '👁️', style: ButtonStyle.Secondary },
    bitrate: { id: 'vt:bitrate', label: { es: 'Calidad', en: 'Quality' }, emoji: '🎚️', style: ButtonStyle.Secondary },
    invitar: { id: 'vt:invitar', label: { es: 'Invitar', en: 'Invite' }, emoji: '➕', style: ButtonStyle.Success },
    expulsar: { id: 'vt:expulsar', label: { es: 'Expulsar', en: 'Kick' }, emoji: '🚫', style: ButtonStyle.Danger },
    reclamar: { id: 'vt:reclamar', label: { es: 'Reclamar', en: 'Claim' }, emoji: '👑', style: ButtonStyle.Primary },
    transferir: { id: 'vt:transferir', label: { es: 'Transferir', en: 'Transfer' }, emoji: '🔄', style: ButtonStyle.Primary },
    eliminar: { id: 'vt:eliminar', label: { es: 'Eliminar', en: 'Delete' }, emoji: '🗑️', style: ButtonStyle.Danger },
};

// Orden en que se muestran los botones en el panel.
const ORDEN = ['renombrar', 'limite', 'bloquear', 'ocultar', 'bitrate',
    'invitar', 'expulsar', 'reclamar', 'transferir', 'eliminar'];

const panelTituloDef = (idioma) => t(idioma, '🔊 Tu canal de voz', '🔊 Your voice channel');
const panelDescDef = (idioma) => t(idioma, 'Entra al canal generador para crear tu sala. Luego usa estos botones para gestionarla.', 'Join the generator channel to create your room. Then use these buttons to manage it.');
const UPLOADS_DIR = path.join(__dirname, '..', 'api', 'uploads');

// Resuelve la imagen/GIF del panel a una referencia usable por el embed.
// Acepta una URL externa (http/https) o una ruta /uploads/… subida desde el
// panel (se adjunta como archivo → attachment://, funciona también en local).
function refImagenPanel(valor, files) {
    if (!valor || typeof valor !== 'string') return null;
    if (/^https?:\/\//i.test(valor)) return valor;
    const nombre = path.basename(valor);
    // Solo un archivo de verdad dentro de /uploads (nada de «..» ni archivos ocultos).
    const ruta = require('./embeds.js').rutaSubida(UPLOADS_DIR, nombre);
    if (ruta) {
        files.push(new AttachmentBuilder(ruta, { name: nombre }));
        return `attachment://${nombre}`;
    }
    return null;
}

// Construye {embeds, components, files} del panel según los controles activos.
// La personalización (título, descripción, color e imagen/GIF) es Pro: en Free
// se fuerzan los textos por defecto y se garantiza la marca "Powered by Sokyo".
function construirPanel(vcfg, cfg) {
    const ctrl = vcfg.controles || {};
    const activos = ORDEN.filter((k) => ctrl[k] !== false);
    const pro = esPro(cfg);
    const files = [];
    const tituloDef = panelTituloDef(cfg);
    const descDef = panelDescDef(cfg);

    const embed = new EmbedBuilder()
        .setColor(pro ? (vcfg.panelColor || '#5865F2') : '#5865F2')
        .setTitle(pro ? (vcfg.panelTitulo || tituloDef) : tituloDef)
        .setDescription(pro ? (vcfg.panelDescripcion || descDef) : descDef);
    if (pro) {
        const img = refImagenPanel(vcfg.panelImagen, files);
        if (img) embed.setImage(img);
    }
    aplicarPieMarca(embed, cfg); // Free: "Powered by Sokyo" · Pro: su marca o ninguna

    const rows = [];
    for (let i = 0; i < activos.length; i += 5) {
        const fila = new ActionRowBuilder();
        for (const k of activos.slice(i, i + 5)) {
            const b = BOTONES[k];
            fila.addComponents(new ButtonBuilder()
                .setCustomId(b.id).setLabel(t(cfg, b.label.es, b.label.en)).setEmoji(b.emoji).setStyle(b.style));
        }
        rows.push(fila);
    }
    return { embeds: [embed], components: rows, files };
}

// Publica (o reedita) el panel en el canal configurado. Devuelve el id del mensaje.
async function publicarPanel(client, guildId) {
    const ServidorConfig = require('../models/ServidorConfig.js');
    const cfg = await ServidorConfig.findOne({ guildId });
    const vcfg = cfg?.vozTemporal;
    if (!vcfg?.panelCanalId) throw new Error('sin-canal');
    const guild = client.guilds.cache.get(guildId);
    const canal = guild?.channels.cache.get(vcfg.panelCanalId);
    if (!canal?.isTextBased()) throw new Error('canal-invalido');

    const payload = construirPanel(vcfg, cfg);

    // Dejar el canal del panel en solo-lectura (o restaurarlo) según el ajuste.
    await aplicarBloqueoCanalPanel(canal, guild, !!vcfg.panelBloquearCanal).catch(() => {});

    // Intentar reeditar el panel anterior; si no existe, publicar uno nuevo.
    if (vcfg.panelMensajeId) {
        const antiguo = await canal.messages.fetch(vcfg.panelMensajeId).catch(() => null);
        // attachments: [] limpia el adjunto anterior para que no se acumulen al reeditar.
        if (antiguo) { await antiguo.edit({ ...payload, attachments: [] }); return antiguo.id; }
    }
    const msg = await canal.send(payload);
    cfg.vozTemporal.panelMensajeId = msg.id;
    await cfg.save();
    return msg.id;
}

// Bloquea (solo-lectura) o restaura el canal de texto del panel para @everyone.
// El bot conserva permiso de escritura para poder publicar/editar el panel.
async function aplicarBloqueoCanalPanel(canal, guild, bloquear) {
    const restriccion = {
        SendMessages: bloquear ? false : null,
        AddReactions: bloquear ? false : null,
        CreatePublicThreads: bloquear ? false : null,
        CreatePrivateThreads: bloquear ? false : null,
        SendMessagesInThreads: bloquear ? false : null,
    };
    await canal.permissionOverwrites.edit(guild.id, restriccion, { reason: 'Canal del panel de voz temporal' });
    if (bloquear) {
        // Asegurar que el bot sí puede escribir aunque @everyone esté bloqueado.
        await canal.permissionOverwrites.edit(guild.members.me.id, {
            SendMessages: true, ViewChannel: true,
        }, { reason: 'El bot debe poder publicar el panel' });
    }
}

// ---------------------------------------------------------------------------
// MANEJO DE INTERACCIONES (botones / modales / selección de usuario)
// ---------------------------------------------------------------------------

// Localiza el canal temporal en el que está el miembro y comprueba que pueda
// gestionarlo (es el dueño o es admin). Devuelve { canal, doc } o un mensaje de error.
async function contextoMiembro(interaction, { permitirReclamar = false } = {}) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const member = interaction.member;
    const canalId = member.voice?.channelId;
    if (!canalId) return { error: t(cfg, '⚠️ Tienes que estar conectado a tu canal de voz para usar esto.', '⚠️ You need to be connected to your voice channel to use this.') };
    const doc = await CanalVozTemporal.findOne({ canalId });
    if (!doc) return { error: t(cfg, '⚠️ Tu canal de voz actual no es una sala temporal.', '⚠️ Your current voice channel isn’t a temporary room.') };
    const canal = interaction.guild.channels.cache.get(canalId);
    if (!canal) return { error: t(cfg, '⚠️ No encuentro tu canal de voz.', '⚠️ I can’t find your voice channel.') };

    const esAdmin = member.permissions.has(Flags.ManageChannels);
    const esDueno = doc.ownerId === member.id;
    if (!esDueno && !esAdmin && !permitirReclamar) {
        return { error: t(cfg, '⛔ Solo el dueño del canal puede usar este control.', '⛔ Only the channel owner can use this control.') };
    }
    return { canal, doc, esDueno, esAdmin };
}

const reply = (interaction, content) =>
    interaction.reply({ content, flags: 64 }).catch(() => {});

// Despacha los botones del panel (customId que empieza por `vt:`).
async function manejarBoton(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const accion = interaction.customId.split(':')[1];

    // Reclamar tiene su propia comprobación (el dueño debe estar ausente).
    if (accion === 'reclamar') return reclamar(interaction);

    // Botones que abren un modal.
    if (accion === 'renombrar') return abrirModal(interaction, 'renombrar', t(cfg, 'Nuevo nombre', 'New name'), t(cfg, 'Nombre del canal', 'Channel name'), TextInputStyle.Short);
    if (accion === 'limite') return abrirModal(interaction, 'limite', t(cfg, 'Límite de usuarios', 'User limit'), t(cfg, 'Número (0 = sin límite)', 'Number (0 = no limit)'), TextInputStyle.Short);
    if (accion === 'bitrate') return abrirModal(interaction, 'bitrate', t(cfg, 'Calidad (kbps)', 'Quality (kbps)'), t(cfg, 'p. ej. 64, 96, 128', 'e.g. 64, 96, 128'), TextInputStyle.Short);

    // Botones que abren un selector de usuario.
    if (accion === 'invitar') return abrirSelectorUsuario(interaction, 'invitar', t(cfg, '➕ Elige a quién dar acceso', '➕ Choose who to give access'));
    if (accion === 'expulsar') return abrirSelectorUsuario(interaction, 'expulsar', t(cfg, '🚫 Elige a quién expulsar y banear', '🚫 Choose who to kick and ban'));
    if (accion === 'transferir') return abrirSelectorUsuario(interaction, 'transferir', t(cfg, '🔄 Elige el nuevo dueño', '🔄 Choose the new owner'));

    // Botones de acción directa.
    const ctx = await contextoMiembro(interaction);
    if (ctx.error) return reply(interaction, ctx.error);

    if (accion === 'bloquear') return alternarBloqueo(interaction, ctx);
    if (accion === 'ocultar') return alternarOculto(interaction, ctx);
    if (accion === 'eliminar') {
        await ctx.canal.delete('Deleted by its owner from the panel').catch(() => {});
        await CanalVozTemporal.deleteOne({ canalId: ctx.canal.id });
        return reply(interaction, t(cfg, '🗑️ Canal eliminado.', '🗑️ Channel deleted.'));
    }
    return reply(interaction, t(cfg, '❔ Acción desconocida.', '❔ Unknown action.'));
}

async function alternarBloqueo(interaction, ctx) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const nuevo = !ctx.doc.bloqueado;
    await ctx.canal.permissionOverwrites.edit(interaction.guild.id, { Connect: nuevo ? false : null }).catch(() => {});
    ctx.doc.bloqueado = nuevo; await ctx.doc.save();
    await guardarPref(interaction.guild.id, ctx.doc.ownerId, { bloqueado: nuevo });
    return reply(interaction, nuevo
        ? t(cfg, '🔒 Canal bloqueado: nadie nuevo puede entrar.', '🔒 Channel locked: no one new can join.')
        : t(cfg, '🔓 Canal desbloqueado: cualquiera puede entrar.', '🔓 Channel unlocked: anyone can join.'));
}

async function alternarOculto(interaction, ctx) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const nuevo = !ctx.doc.oculto;
    await ctx.canal.permissionOverwrites.edit(interaction.guild.id, { ViewChannel: nuevo ? false : null }).catch(() => {});
    ctx.doc.oculto = nuevo; await ctx.doc.save();
    await guardarPref(interaction.guild.id, ctx.doc.ownerId, { oculto: nuevo });
    return reply(interaction, nuevo
        ? t(cfg, '👁️ Canal oculto: solo lo ven los miembros invitados.', '👁️ Channel hidden: only invited members see it.')
        : t(cfg, '👁️ Canal visible para todos.', '👁️ Channel visible to everyone.'));
}

async function reclamar(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const ctx = await contextoMiembro(interaction, { permitirReclamar: true });
    if (ctx.error) return reply(interaction, ctx.error);
    if (ctx.esDueno) return reply(interaction, t(cfg, 'ℹ️ Ya eres el dueño de este canal.', 'ℹ️ You’re already the owner of this channel.'));
    // Solo se puede reclamar si el dueño actual NO está en el canal.
    const duenoPresente = ctx.canal.members.has(ctx.doc.ownerId);
    if (duenoPresente && !ctx.esAdmin) return reply(interaction, t(cfg, '⛔ No puedes reclamarlo: el dueño sigue dentro.', '⛔ You can’t claim it: the owner is still inside.'));

    const anterior = ctx.doc.ownerId;
    await ctx.canal.permissionOverwrites.edit(interaction.member.id, {
        Connect: true, ViewChannel: true, Speak: true, MoveMembers: true,
    }, { type: 1 }).catch(() => {});
    // El dueño de antes ya no puede mover ni echar a nadie (sigue pudiendo entrar).
    if (anterior && anterior !== interaction.member.id) await ctx.canal.permissionOverwrites.edit(anterior, { MoveMembers: null, Stream: null }, { type: 1 }).catch(() => {});
    ctx.doc.ownerId = interaction.member.id; await ctx.doc.save();
    return reply(interaction, t(cfg, '👑 ¡Ahora eres el dueño de este canal!', '👑 You’re now the owner of this channel!'));
}

// Renombres de cada sala en los últimos 10 min (Discord deja 2; CAL-0045).
const VENTANA_RENOMBRE = 10 * 60 * 1000;
const renombres = new Map();
function recientes(canalId, ahora = Date.now()) {
    const lista = (renombres.get(canalId) || []).filter((x) => ahora - x < VENTANA_RENOMBRE);
    if (lista.length) renombres.set(canalId, lista); else renombres.delete(canalId);
    return lista;
}
// null si se puede renombrar ya; si no, cuándo (ms).
function renombreLibreEn(canalId, ahora = Date.now()) {
    const lista = recientes(canalId, ahora);
    return lista.length >= 2 ? lista[lista.length - 2] + VENTANA_RENOMBRE : null;
}
function apuntarRenombre(canalId, ahora = Date.now()) {
    renombres.set(canalId, [...recientes(canalId, ahora), ahora]);
    if (renombres.size > 5000) renombres.clear();
}

// Abre un modal para renombrar / límite / bitrate.
function abrirModal(interaction, accion, titulo, placeholder, estilo) {
    const modal = new ModalBuilder().setCustomId(`vt_modal:${accion}`).setTitle(titulo);
    const input = new TextInputBuilder()
        .setCustomId('valor').setLabel(titulo).setStyle(estilo)
        .setPlaceholder(placeholder).setRequired(true).setMaxLength(100);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal).catch(() => {});
}

// Procesa el envío de un modal (customId `vt_modal:<accion>`).
async function manejarModal(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const accion = interaction.customId.split(':')[1];
    const ctx = await contextoMiembro(interaction);
    if (ctx.error) return reply(interaction, ctx.error);
    const valor = interaction.fields.getTextInputValue('valor').trim();

    if (accion === 'renombrar') {
        const nombre = valor.slice(0, 100);
        if (!nombre) return reply(interaction, t(cfg, '⚠️ El nombre no puede estar vacío.', '⚠️ The name can’t be empty.'));
        if (nombre === ctx.canal.name) return reply(interaction, t(cfg, `✏️ El canal ya se llama **${nombre}**.`, `✏️ The channel is already called **${nombre}**.`));
        // CAL-0045: Discord solo deja renombrar un canal 2 veces cada 10 min y retiene el 3.º (pasaban los 3 s y salía
        // «La interacción ha fallado»). Se lleva la cuenta y se explica cuándo se podrá.
        const libre = renombreLibreEn(ctx.canal.id);
        if (libre) {
            return reply(interaction, t(cfg,
                `⏳ Discord solo deja cambiar el nombre de un canal 2 veces cada 10 minutos. Podrás volver a cambiarlo <t:${Math.ceil(libre / 1000)}:R>.`,
                `⏳ Discord only lets a channel be renamed 2 times every 10 minutes. You can rename it again <t:${Math.ceil(libre / 1000)}:R>.`));
        }
        apuntarRenombre(ctx.canal.id);
        await interaction.deferReply({ flags: 64 }).catch(() => {});
        const cambio = ctx.canal.setName(nombre).then(() => 'ok', (e) => e);
        const r = await Promise.race([cambio, new Promise((ok) => setTimeout(() => ok('espera'), 4000).unref?.())]);
        if (r !== 'ok' && r !== 'espera') {
            return interaction.editReply({ content: t(cfg, '❌ Discord no ha dejado cambiar el nombre (¿un nombre no permitido o falta el permiso «Gestionar canales»?).', '❌ Discord didn’t allow the rename (a name that isn’t allowed, or the bot is missing “Manage Channels”?).') }).catch(() => {});
        }
        ctx.doc.nombre = nombre; await ctx.doc.save();
        await guardarPref(interaction.guild.id, ctx.doc.ownerId, { nombre });
        return interaction.editReply({ content: r === 'ok'
            ? t(cfg, `✏️ Canal renombrado a **${nombre}**.`, `✏️ Channel renamed to **${nombre}**.`)
            : t(cfg, `✏️ Discord cambiará el nombre a **${nombre}** en cuanto lo deje (tiene un límite de cambios seguidos).`, `✏️ Discord will rename it to **${nombre}** as soon as it allows (it limits renames in a row).`) }).catch(() => {});
    }
    if (accion === 'limite') {
        const n = Math.max(0, Math.min(99, parseInt(valor, 10) || 0));
        await ctx.canal.setUserLimit(n).catch(() => {});
        ctx.doc.limite = n; await ctx.doc.save();
        await guardarPref(interaction.guild.id, ctx.doc.ownerId, { limite: n });
        return reply(interaction, n === 0
            ? t(cfg, '👥 Límite eliminado (sin tope).', '👥 Limit removed (no cap).')
            : t(cfg, `👥 Límite ajustado a **${cuantos(n, 'persona', 'personas', 'es')}**.`, `👥 Limit set to **${cuantos(n, 'person', 'people', 'en')}**.`));
    }
    if (accion === 'bitrate') {
        const max = (interaction.guild.maximumBitrate || 96000) / 1000;
        const kbps = Math.max(8, Math.min(max, parseInt(valor, 10) || 64));
        await ctx.canal.setBitrate(kbps * 1000).catch(() => {});
        return reply(interaction, t(cfg, `🎚️ Calidad ajustada a **${kbps} kbps**.`, `🎚️ Quality set to **${kbps} kbps**.`));
    }
    return reply(interaction, t(cfg, '❔ Acción desconocida.', '❔ Unknown action.'));
}

// Abre un selector de usuario efímero (customId `vt_user:<accion>`).
function abrirSelectorUsuario(interaction, accion, titulo) {
    const row = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder().setCustomId(`vt_user:${accion}`).setPlaceholder(titulo).setMinValues(1).setMaxValues(1));
    return interaction.reply({ content: titulo, components: [row], flags: 64 }).catch(() => {});
}

// Procesa la selección de usuario (customId `vt_user:<accion>`).
async function manejarSelectUsuario(interaction) {
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const accion = interaction.customId.split(':')[1];
    const ctx = await contextoMiembro(interaction);
    if (ctx.error) return interaction.update({ content: ctx.error, components: [] }).catch(() => {});
    const objetivoId = interaction.values[0];
    // Un bot no puede ser dueño de la sala, y a Sokyo no se le echa (perdería el control de la sala).
    const objetivo = interaction.users?.get?.(objetivoId) || interaction.client.users.cache.get(objetivoId);
    if (objetivoId === interaction.client.user.id || (objetivo?.bot && accion === 'transferir')) {
        return interaction.update({ content: t(cfg, '🤖 Elige a una persona (no un bot).', '🤖 Pick a person (not a bot).'), components: [] }).catch(() => {});
    }

    if (accion === 'invitar') {
        await ctx.canal.permissionOverwrites.edit(objetivoId, { Connect: true, ViewChannel: true }, { type: 1 }).catch(() => {});
        if (!ctx.doc.permitidos.includes(objetivoId)) ctx.doc.permitidos.push(objetivoId);
        ctx.doc.bloqueados = ctx.doc.bloqueados.filter((id) => id !== objetivoId);
        await ctx.doc.save();
        await guardarPref(interaction.guild.id, ctx.doc.ownerId, { permitidos: ctx.doc.permitidos, bloqueados: ctx.doc.bloqueados });
        return interaction.update({ content: t(cfg, `➕ <@${objetivoId}> ya tiene acceso a tu canal.`, `➕ <@${objetivoId}> already has access to your channel.`), components: [] }).catch(() => {});
    }
    if (accion === 'expulsar') {
        if (objetivoId === ctx.doc.ownerId) return interaction.update({ content: t(cfg, '⚠️ No puedes expulsarte a ti mismo.', '⚠️ You can’t kick yourself.'), components: [] }).catch(() => {});
        await ctx.canal.permissionOverwrites.edit(objetivoId, { Connect: false }, { type: 1 }).catch(() => {});
        // Si está dentro, desconectarlo.
        const miembro = interaction.guild.members.cache.get(objetivoId);
        if (miembro?.voice?.channelId === ctx.canal.id) await miembro.voice.disconnect().catch(() => {});
        if (!ctx.doc.bloqueados.includes(objetivoId)) ctx.doc.bloqueados.push(objetivoId);
        ctx.doc.permitidos = ctx.doc.permitidos.filter((id) => id !== objetivoId);
        await ctx.doc.save();
        await guardarPref(interaction.guild.id, ctx.doc.ownerId, { permitidos: ctx.doc.permitidos, bloqueados: ctx.doc.bloqueados });
        return interaction.update({ content: t(cfg, `🚫 <@${objetivoId}> ha sido expulsado y baneado.`, `🚫 <@${objetivoId}> has been kicked and banned.`), components: [] }).catch(() => {});
    }
    if (accion === 'transferir') {
        if (objetivoId === ctx.doc.ownerId) return interaction.update({ content: t(cfg, 'ℹ️ Ya es el dueño.', 'ℹ️ They’re already the owner.'), components: [] }).catch(() => {});
        const anterior = ctx.doc.ownerId;
        await ctx.canal.permissionOverwrites.edit(objetivoId, {
            Connect: true, ViewChannel: true, Speak: true, MoveMembers: true,
        }, { type: 1 }).catch(() => {});
        if (anterior) await ctx.canal.permissionOverwrites.edit(anterior, { MoveMembers: null, Stream: null }, { type: 1 }).catch(() => {});
        ctx.doc.ownerId = objetivoId; await ctx.doc.save();
        return interaction.update({ content: t(cfg, `🔄 Le has cedido el canal a <@${objetivoId}>.`, `🔄 You handed the channel over to <@${objetivoId}>.`), components: [] }).catch(() => {});
    }
    return interaction.update({ content: t(cfg, '❔ Acción desconocida.', '❔ Unknown action.'), components: [] }).catch(() => {});
}

module.exports = {
    manejarVoz, crearCanalTemporal, borrarSiVacio, barrerCanales,
    construirPanel, publicarPanel,
    manejarBoton, manejarModal, manejarSelectUsuario, renombreLibreEn, apuntarRenombre,
};
