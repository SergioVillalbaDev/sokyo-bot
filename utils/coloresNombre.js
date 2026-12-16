// 🎨 Colores de nombre (2.5.8). Un mensaje con un botón por color: al pulsarlo, tu nombre sale de ese color en el
// servidor. Gratis y para cualquiera (o solo para quien tenga un rol, si el servidor quiere: p. ej. los boosters).
//
// Cada color es un ROL sin permisos que crea el bot al publicar («🎨 Rojo»). Se colocan justo DEBAJO del rol de staff
// más bajo: así se ven por encima de los roles normales (Discord pinta el nombre con el color del rol más alto que tenga
// color) pero nunca ponen a nadie por encima de un moderador (si no, no le podrían sancionar). Uno a la vez: pulsar otro
// color quita el anterior; pulsar el tuyo (o «Quitar color») lo quita.
//
// Panel: Roles → Colores de nombre (ColoresNombreView.jsx; rutas en api/routes/modulos.js, `colores`).
// Guardar no toca Discord; «Publicar» crea/actualiza los roles, los ordena, borra los de colores quitados y publica o
// reedita el mensaje. Botones: `colnom:<id>` y `colnom:-` (quitar).
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionsBitField } = require('discord.js');
const crypto = require('crypto');
const ServidorConfig = require('../models/ServidorConfig.js');
const { t } = require('./i18n.js');

const MAX_COLORES = 20;              // 4 filas de 5 botones + la fila de «Quitar color»
const PREFIJO = '🎨 ';               // así se reconocen los roles en Ajustes del servidor → Roles
const HEX = /^#[0-9a-f]{6}$/i;

// Paleta de partida (el panel la ofrece con un clic). Probados sobre el fondo oscuro y el claro de Discord.
const PALETA = [
    { hex: '#ef4444', es: 'Rojo', en: 'Red' },
    { hex: '#f97316', es: 'Naranja', en: 'Orange' },
    { hex: '#facc15', es: 'Amarillo', en: 'Yellow' },
    { hex: '#84cc16', es: 'Lima', en: 'Lime' },
    { hex: '#22c55e', es: 'Verde', en: 'Green' },
    { hex: '#14b8a6', es: 'Turquesa', en: 'Teal' },
    { hex: '#06b6d4', es: 'Cian', en: 'Cyan' },
    { hex: '#3b82f6', es: 'Azul', en: 'Blue' },
    { hex: '#6366f1', es: 'Índigo', en: 'Indigo' },
    { hex: '#a855f7', es: 'Morado', en: 'Purple' },
    { hex: '#ec4899', es: 'Rosa', en: 'Pink' },
    { hex: '#f43f5e', es: 'Frambuesa', en: 'Raspberry' },
    { hex: '#b45309', es: 'Marrón', en: 'Brown' },
    { hex: '#fbbf24', es: 'Dorado', en: 'Gold' },
    { hex: '#e5e7eb', es: 'Blanco', en: 'White' },
    { hex: '#6b7280', es: 'Gris', en: 'Grey' },
];

// El círculo de color de Discord más parecido (los botones no pueden ser de cualquier color: llevan este emoji).
const CIRCULOS = [['🔴', 239, 68, 68], ['🟠', 249, 115, 22], ['🟡', 250, 204, 21], ['🟢', 34, 197, 94], ['🔵', 59, 130, 246],
    ['🟣', 168, 85, 247], ['🟤', 146, 64, 14], ['⚫', 40, 40, 40], ['⚪', 235, 235, 235]];
function rgb(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function circuloDe(hex) {
    const [r, g, b] = rgb(hex);
    let mejor = CIRCULOS[0]; let d = Infinity;
    for (const c of CIRCULOS) {
        const x = (c[1] - r) ** 2 + (c[2] - g) ** 2 + (c[3] - b) ** 2;
        if (x < d) { d = x; mejor = c; }
    }
    return mejor[0];
}

// Limpia la lista que manda el panel. Los `rolId` solo se respetan si ya eran de ESE color (el panel no puede decir
// «este color es el rol de Administrador»). Devuelve { colores, sobrantes } o { error }.
function sanearColores(lista, previos = [], idioma = 'es') {
    if (!Array.isArray(lista)) return { error: t(idioma, 'Lista de colores no válida.', 'Invalid colour list.') };
    if (lista.length > MAX_COLORES) return { error: t(idioma, `Como mucho ${MAX_COLORES} colores.`, `${MAX_COLORES} colours at most.`) };
    const antes = new Map((previos || []).map((c) => [c.id, c]));
    const ids = new Set();
    const colores = [];
    for (const c of lista) {
        const nombre = String(c?.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        if (!nombre) return { error: t(idioma, 'Cada color necesita un nombre.', 'Every colour needs a name.') };
        const hex = String(c?.hex || '').trim().toLowerCase();
        if (!HEX.test(hex)) return { error: t(idioma, `${nombre}: el color tiene que ser como #ff0000.`, `${nombre}: the colour must look like #ff0000.`) };
        let id = String(c?.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 10);
        if (!id || ids.has(id)) { do { id = crypto.randomBytes(4).toString('hex').slice(0, 6); } while (ids.has(id)); }
        ids.add(id);
        colores.push({ id, nombre, hex, rolId: antes.get(id)?.rolId || null });
    }
    // Los roles de los colores quitados se borran al publicar.
    const sobrantes = (previos || []).filter((p) => p.rolId && !colores.some((c) => c.id === p.id)).map((p) => p.rolId);
    return { colores, sobrantes };
}

// Lo que se ve en el mensaje (si cambia, hay cambios sin publicar).
function hashDe(c) {
    const datos = { k: c?.canalId || '', t: c?.titulo || '', d: c?.descripcion || '', r: c?.rolRequeridoId || '', c: (c?.colores || []).map((x) => [x.id, x.nombre, x.hex]) };
    return crypto.createHash('sha1').update(JSON.stringify(datos)).digest('hex').slice(0, 16);
}

// Imagen de muestra: cada nombre escrito en su color sobre el fondo oscuro de Discord (como se verá en el chat).
function imagenMuestra(colores) {
    if (!colores.length) return null;
    try {
        const { createCanvas } = require('@napi-rs/canvas');
        const { FUENTE } = require('./fonts.js');
        const cols = colores.length > 8 ? 4 : colores.length > 3 ? 2 : 1;
        const filas = Math.ceil(colores.length / cols);
        const ancho = 880; const alto = 36 + filas * 58;
        const lienzo = createCanvas(ancho, alto);
        const ctx = lienzo.getContext('2d');
        ctx.fillStyle = '#313338';
        ctx.beginPath(); ctx.roundRect(0, 0, ancho, alto, 22); ctx.fill();
        const anchoCol = (ancho - 40) / cols;
        colores.forEach((c, i) => {
            const x = 20 + (i % cols) * anchoCol; const y = 18 + Math.floor(i / cols) * 58;
            ctx.fillStyle = 'rgba(255,255,255,0.04)';
            ctx.beginPath(); ctx.roundRect(x + 4, y + 4, anchoCol - 8, 50, 14); ctx.fill();
            ctx.fillStyle = c.hex;
            ctx.beginPath(); ctx.arc(x + 30, y + 29, 12, 0, Math.PI * 2); ctx.fill();
            ctx.font = `bold 24px ${FUENTE}`; ctx.textBaseline = 'middle';
            let texto = c.nombre;
            while (ctx.measureText(texto).width > anchoCol - 70 && texto.length > 1) texto = texto.slice(0, -1);
            ctx.fillText(texto === c.nombre ? texto : `${texto}…`, x + 52, y + 30);
        });
        return lienzo.toBuffer('image/png');
    } catch (e) {
        console.warn('Colores de nombre (imagen):', e.message);
        return null;
    }
}

// El mensaje con los botones. Solo salen los colores que ya tienen su rol (los publicados).
function contenidoPanel(cfg, guild = null) {
    const c = cfg?.coloresNombre || {};
    const colores = (c.colores || []).filter((x) => x.rolId && (!guild || guild.roles.cache.has(x.rolId))).slice(0, MAX_COLORES);
    const e = new EmbedBuilder()
        .setColor(colores[0]?.hex || cfg?.colorEmbed || '#a855f7')
        .setTitle((c.titulo || t(cfg, '🎨 Elige el color de tu nombre', '🎨 Pick your name colour')).slice(0, 256))
        .setDescription((c.descripcion || t(cfg,
            'Pulsa un color y tu nombre saldrá así en todo el servidor. Puedes cambiarlo cuando quieras; pulsa el tuyo otra vez (o **Quitar color**) para volver al de siempre.',
            'Press a colour and your name will show like that across the server. Change it whenever you like; press yours again (or **Remove colour**) to go back to normal.'))
            + (c.rolRequeridoId ? t(cfg, `\n\n🔒 Solo para quien tenga <@&${c.rolRequeridoId}>.`, `\n\n🔒 Only for members with <@&${c.rolRequeridoId}>.`) : ''));
    const png = imagenMuestra(colores);
    if (png) e.setImage('attachment://colores.png');
    require('./marca.js').aplicarPieMarca(e, cfg);
    const filas = [];
    for (let i = 0; i < colores.length; i += 5) {
        filas.push(new ActionRowBuilder().addComponents(colores.slice(i, i + 5).map((x) => new ButtonBuilder()
            .setCustomId(`colnom:${x.id}`).setStyle(ButtonStyle.Secondary).setEmoji(circuloDe(x.hex)).setLabel(x.nombre.slice(0, 80)))));
    }
    if (colores.length) {
        filas.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('colnom:-').setStyle(ButtonStyle.Danger)
            .setEmoji('🚫').setLabel(t(cfg, 'Quitar color', 'Remove colour'))));
    }
    return { embeds: [e], components: filas, files: png ? [new AttachmentBuilder(png, { name: 'colores.png' })] : [], allowedMentions: { parse: [] } };
}

// Dónde van los roles de color: justo debajo del rol de staff más bajo (y siempre debajo del de Sokyo).
function techoDe(guild, cfg) {
    const { PERMISOS_PELIGROSOS } = require('./permisos.js');
    const staff = new Set([cfg?.rolStaffId, ...(cfg?.rolesModeracion || []), ...(cfg?.rolesPanelAcceso || [])].filter(Boolean));
    const yo = guild.members.me?.roles.highest;
    let techo = yo || null;
    for (const r of guild.roles.cache.values()) {
        if (r.id === guild.id || r.managed) continue;
        const esStaff = staff.has(r.id) || PERMISOS_PELIGROSOS.some((p) => r.permissions.has(PermissionsBitField.Flags[p]));
        if (esStaff && (!techo || r.comparePositionTo(techo) < 0)) techo = r;
    }
    return techo;
}

// Pone los roles de color (en el orden de la lista, el primero arriba) justo debajo de `techo`. Solo manda a Discord
// las posiciones que cambian.
async function ordenar(guild, cfg, rolIds) {
    const techo = techoDe(guild, cfg);
    if (!techo || !rolIds.length) return;
    const nuestros = new Set(rolIds);
    const orden = [...guild.roles.cache.values()].filter((r) => r.id !== guild.id).sort((a, b) => a.comparePositionTo(b));
    const resto = orden.filter((r) => !nuestros.has(r.id));
    const i = resto.findIndex((r) => r.id === techo.id);
    const colores = rolIds.map((id) => guild.roles.cache.get(id)).filter(Boolean).reverse(); // de abajo arriba
    const nuevo = [...resto.slice(0, i), ...colores, ...resto.slice(i)];
    const cambios = nuevo.map((r, n) => ({ role: r.id, position: n + 1, antes: r.rawPosition })).filter((x) => x.position !== x.antes);
    if (!cambios.length) return;
    // Discord no deja mover roles que están por encima del de Sokyo: esos no se tocan (no deberían cambiar).
    const yo = guild.members.me?.roles.highest;
    const validos = cambios.filter((x) => !yo || guild.roles.cache.get(x.role).comparePositionTo(yo) < 0);
    if (validos.length) await guild.roles.setPositions(validos.map(({ role, position }) => ({ role, position })));
}

// Publica (o reedita) el mensaje y deja los roles al día. Devuelve { ok, mensajeUrl, avisos } o { error, codigo }.
async function publicar(guild, idioma = 'es') {
    const doc = await ServidorConfig.findOne({ guildId: guild.id });
    const cfg = doc ? doc.toObject() : {};
    const c = cfg.coloresNombre || {};
    if (!c.canalId) return { error: t(idioma, 'Elige primero el canal donde va el mensaje.', 'Pick the channel for the message first.'), codigo: 'canal' };
    const canal = guild.channels.cache.get(c.canalId);
    if (!canal?.isTextBased?.()) return { error: t(idioma, 'Ese canal ya no existe.', 'That channel no longer exists.'), codigo: 'canal' };
    if (!(c.colores || []).length) return { error: t(idioma, 'Añade al menos un color.', 'Add at least one colour.'), codigo: 'colores' };
    const yo = guild.members.me;
    if (!yo?.permissions.has(PermissionsBitField.Flags.ManageRoles)) return { error: t(idioma, 'A Sokyo le falta el permiso «Gestionar roles».', 'Sokyo is missing the “Manage Roles” permission.'), codigo: 'permisos' };
    const faltan = canal.permissionsFor(yo)?.missing(['ViewChannel', 'SendMessages', 'EmbedLinks', 'AttachFiles']) || [];
    if (faltan.length) return { error: t(idioma, `En ese canal a Sokyo le falta: ${faltan.join(', ')}.`, `In that channel Sokyo is missing: ${faltan.join(', ')}.`), codigo: 'permisos' };

    const avisos = [];
    // 1) Un rol por color (crear lo que falte; poner al día nombre y color).
    const colores = [];
    for (const x of c.colores) {
        const nombre = `${PREFIJO}${x.nombre}`.slice(0, 100);
        let rol = x.rolId ? guild.roles.cache.get(x.rolId) : null;
        try {
            if (!rol) {
                rol = await guild.roles.create({ name: nombre, colors: { primaryColor: x.hex }, permissions: [], mentionable: false, hoist: false, reason: 'Sokyo · colores de nombre' });
            } else if (rol.editable && (rol.name !== nombre || rol.hexColor.toLowerCase() !== x.hex || rol.permissions.bitfield !== 0n)) {
                // Nunca con permisos: si alguien se los puso a mano, se le quitan (lo pulsa cualquiera).
                await rol.edit({ name: nombre, colors: { primaryColor: x.hex }, permissions: [], reason: 'Sokyo · colores de nombre' });
            } else if (!rol.editable) {
                avisos.push(t(idioma, `«${rol.name}» está por encima de Sokyo: no lo puedo cambiar.`, `“${rol.name}” is above Sokyo: I can’t change it.`));
            }
        } catch (e) {
            avisos.push(t(idioma, `No he podido preparar el color «${x.nombre}» (${e.message}).`, `I couldn’t set up the “${x.nombre}” colour (${e.message}).`));
        }
        colores.push({ ...x, rolId: rol?.id || null });
    }
    // 2) Borrar los roles de los colores que se han quitado (solo si siguen siendo nuestros y sin permisos).
    for (const id of c.sobrantes || []) {
        const rol = guild.roles.cache.get(id);
        if (rol && rol.editable && rol.name.startsWith(PREFIJO.trim()) && rol.permissions.bitfield === 0n) await rol.delete('Sokyo · color quitado').catch(() => {});
    }
    // 3) Colocarlos debajo del staff.
    await ordenar(guild, cfg, colores.map((x) => x.rolId).filter(Boolean)).catch((e) => avisos.push(t(idioma, `No he podido ordenar los roles de color (${e.message}). Súbelos a mano por encima de los roles de miembros.`, `I couldn’t order the colour roles (${e.message}). Move them above member roles by hand.`)));

    // 4) El mensaje (si cambió de canal, el viejo se borra).
    const nuevaCfg = { ...cfg, coloresNombre: { ...c, colores } };
    const { editarOPublicar } = require('./panelMensaje.js');
    if (c.mensajeId && c.canalPublicadoId && c.canalPublicadoId !== canal.id) {
        const viejo = guild.channels.cache.get(c.canalPublicadoId);
        if (viejo?.isTextBased?.()) await viejo.messages.delete(c.mensajeId).catch(() => {});
    }
    const mismoCanal = c.canalPublicadoId === canal.id;
    const { mensaje } = await editarOPublicar(canal, mismoCanal ? c.mensajeId : null, contenidoPanel(nuevaCfg, guild));
    await ServidorConfig.updateOne({ guildId: guild.id }, { $set: {
        'coloresNombre.colores': colores, 'coloresNombre.sobrantes': [], 'coloresNombre.mensajeId': mensaje.id,
        'coloresNombre.canalPublicadoId': canal.id, 'coloresNombre.hash': hashDe(c), 'coloresNombre.fecha': new Date(),
    } });
    return { ok: true, mensajeUrl: mensaje.url, avisos, colores };
}

// Botones `colnom:<id>` (ese color) y `colnom:-` (quitar). Devuelve true si era suyo.
async function manejar(interaction) {
    const id = interaction.customId || '';
    if (!id.startsWith('colnom:') || !interaction.isButton()) return false;
    const { getConfigCached } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const idioma = await idiomaInteraccion(interaction, cfg);
    const responder = (content) => interaction.reply({ content, flags: 64, allowedMentions: { parse: [] } }).catch(() => {});
    const c = cfg?.coloresNombre;
    const member = interaction.member;
    if (!c?.activo || !member?.roles) { await responder(t(idioma, '🎨 Los colores de nombre no están activados ahora mismo.', '🎨 Name colours aren’t turned on right now.')); return true; }
    if (c.rolRequeridoId && !member.roles.cache.has(c.rolRequeridoId)) {
        await responder(t(idioma, `🔒 Los colores de nombre son solo para quien tenga <@&${c.rolRequeridoId}>.`, `🔒 Name colours are only for members with <@&${c.rolRequeridoId}>.`));
        return true;
    }
    const guild = interaction.guild;
    const todos = (c.colores || []).filter((x) => x.rolId && guild.roles.cache.has(x.rolId));
    const mios = todos.filter((x) => member.roles.cache.has(x.rolId)).map((x) => x.rolId);
    const elegido = id === 'colnom:-' ? null : todos.find((x) => x.id === id.slice(7));
    if (id !== 'colnom:-' && !elegido) { await responder(t(idioma, '⌛ Ese color ya no existe. Elige otro.', '⌛ That colour no longer exists. Pick another one.')); return true; }
    // Pulsar el que ya tienes lo quita.
    const quitarSolo = !elegido || mios.includes(elegido.rolId);
    try {
        const fuera = quitarSolo ? mios : mios.filter((r) => r !== elegido.rolId);
        if (fuera.length) await member.roles.remove(fuera, 'Colores de nombre');
        if (!quitarSolo) await member.roles.add(elegido.rolId, 'Colores de nombre');
    } catch (e) {
        await responder(t(idioma, '❌ No he podido cambiar tu color: avisa al equipo del servidor (el rol de Sokyo tiene que estar por encima de los de color).', '❌ I couldn’t change your colour: tell the staff (Sokyo’s role must be above the colour roles).'));
        return true;
    }
    if (quitarSolo) await responder(mios.length ? t(idioma, '✅ Listo: tu nombre vuelve a su color de siempre.', '✅ Done: your name is back to its usual colour.') : t(idioma, 'No tenías ningún color puesto.', 'You didn’t have a colour on.'));
    else await responder(t(idioma, `${circuloDe(elegido.hex)} ¡Hecho! Ahora tu nombre es **${elegido.nombre}**. Si no se nota, es que otro rol tuyo con color está más arriba.`, `${circuloDe(elegido.hex)} Done! Your name is now **${elegido.nombre}**. If you can’t see it, another coloured role of yours is higher up.`));
    return true;
}

module.exports = { PALETA, MAX_COLORES, PREFIJO, circuloDe, sanearColores, hashDe, imagenMuestra, contenidoPanel, techoDe, ordenar, publicar, manejar };
