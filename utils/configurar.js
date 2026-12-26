// ⚙️ /configurar (1.34.0): encender y apagar funciones desde Discord (admins: «Gestionar servidor»). Sale del catálogo
// (utils/catalogo.js): cada función con su estado (🟢/⚪), qué hace y un botón. «⚡ Activar» usa el mismo setup rápido
// que el panel (deja canales y todo listo) o pone su ajuste a true; «⏸️ Apagar» lo pone a false. Lo que necesita más
// (elegir canales, textos…) lleva a su sección del panel. Cada cambio se apunta en el historial («Deshacer» en el
// panel) y los comandos del servidor y la guía automática se ponen al día solos. Botones: cfg:ver · cfg:z:<zona> ·
// cfg:m (desplegable) · cfg:on:<mod> · cfg:off:<mod> · cfg:guia (canal «📖 Cómo funciona»). Último trozo = quien abrió.
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelSelectMenuBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const C = require('./catalogo.js');
const { urlPanel } = require('./enlacesPanel.js');
const { t } = require('./i18n.js');

const ZONAS_CFG = ['jugar', 'mascotas', 'comunidad', 'musica', 'crecimiento', 'staff'];
const conmutable = (m) => !!m.campo;

// 🟢 encendida · ⚪ apagada · ⏸️ encendida pero en pausa en todo Sokyo (utils/funciones.js).
const icono = (x, cfg) => (x.activoBase(cfg) ? (x.activo(cfg) ? '🟢' : '⏸️') : '⚪');
function vista(cfg, idioma, userId, zona = null, modId = null, aviso = '') {
    const e = new EmbedBuilder().setColor('#64748b').setTitle(t(idioma, '⚙️ Configurar el bot', '⚙️ Set up the bot'));
    const filas = [];
    const m = modId ? C.modulo(modId) : null;
    if (m) {
        const on = m.activoBase(cfg); // lo que ha elegido el admin (aunque esté en pausa en todo Sokyo)
        const enPausa = on && !m.activo(cfg);
        if (enPausa) aviso = [aviso, t(idioma, '⏸️ Ahora está en pausa en todo Sokyo por mantenimiento; vuelve sola, con todo como estaba.', '⏸️ It’s paused across Sokyo for maintenance right now; it’ll come back on its own, with everything as it was.')].filter(Boolean).join('\n');
        e.setTitle(`${m.emoji} ${t(idioma, m.es, m.en)} · ${on ? t(idioma, '🟢 encendido', '🟢 on') : t(idioma, '⚪ apagado', '⚪ off')}`)
            .setDescription([aviso, t(idioma, m.frase.es, m.frase.en), '', ...t(idioma, m.pasos.es, m.pasos.en).map((l) => `• ${l}`)].filter((x) => x !== null).join('\n'));
        const b = [];
        if (!on && m.activar) b.push(new ButtonBuilder().setCustomId(`cfg:on:${m.id}:${userId}`).setEmoji('⚡').setLabel(t(idioma, 'Activar con lo recomendado', 'Turn on with the defaults')).setStyle(ButtonStyle.Success));
        if (on && conmutable(m)) b.push(new ButtonBuilder().setCustomId(`cfg:off:${m.id}:${userId}`).setEmoji('⏸️').setLabel(t(idioma, 'Apagar', 'Turn off')).setStyle(ButtonStyle.Danger));
        if (m.tab) b.push(new ButtonBuilder().setURL(urlPanel(m.tab)).setEmoji('🛠️').setLabel(t(idioma, on || !m.activar ? 'Ajustarlo en el panel' : 'Elegir yo los detalles', on || !m.activar ? 'Adjust it in the panel' : 'Choose the details myself')).setStyle(ButtonStyle.Link));
        b.push(new ButtonBuilder().setCustomId(`cfg:z:${m.zona}:${userId}`).setEmoji('↩️').setLabel(t(idioma, 'Volver', 'Back')).setStyle(ButtonStyle.Secondary));
        filas.push(new ActionRowBuilder().addComponents(b));
    } else {
        // 2.9.2: la portada solo enseña las zonas y cuántas funciones hay encendidas en cada una; las funciones salen al
        // elegir zona, una por línea. Antes era un bloque denso de iconos de todas las zonas a la vez.
        const deZona = (z) => C.MODULOS.filter((x) => x.zona === z);
        const leyenda = t(idioma, '-# 🟢 encendida · ⚪ apagada · ⏸️ en pausa por mantenimiento', '-# 🟢 on · ⚪ off · ⏸️ paused for maintenance');
        if (!zona) {
            // 2.8.7: aquí es donde se configura desde Discord; se dice para qué está cada otra puerta.
            const puertas = t(idioma, '-# ¿Primera vez? `/setup-rapido` crea canales y roles con unas preguntas. Para textos, canales y permisos, el panel.', '-# First time? `/quicksetup` creates channels and roles from a few questions. For texts, channels and permissions, use the panel.');
            const resumen = ZONAS_CFG.map((z) => {
                const mods = deZona(z);
                const on = mods.filter((x) => x.activoBase(cfg)).length;
                return `${C.ZONAS[z].emoji} **${t(idioma, C.ZONAS[z].es, C.ZONAS[z].en)}** · 🟢 ${t(idioma, `${on} de ${mods.length}`, `${on} of ${mods.length}`)}`;
            });
            e.setDescription([aviso, t(idioma, 'Elige una zona para ver sus funciones y encenderlas o apagarlas. 🟢 = cuántas tienes encendidas.', 'Pick an area to see its features and turn them on or off. 🟢 = how many are on.'), '', ...resumen, '', puertas].filter((x) => x !== null && x !== undefined).join('\n'));
        } else {
            const lista = deZona(zona).map((x) => `${icono(x, cfg)} ${t(idioma, x.es, x.en)}`);
            e.setTitle(`${C.ZONAS[zona].emoji} ${t(idioma, C.ZONAS[zona].es, C.ZONAS[zona].en)}`)
                .setDescription([aviso, t(idioma, 'Elige una función en el menú para ver qué hace y encenderla o apagarla.', 'Pick a feature in the menu to see what it does and turn it on or off.'), '', ...lista, '', leyenda].filter((x) => x !== null && x !== undefined).join('\n'));
            const mods = deZona(zona).filter((x) => conmutable(x) || x.activar || x.tab);
            if (mods.length) {
                filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`cfg:m:${userId}`).setPlaceholder(t(idioma, 'Elige una función…', 'Pick a feature…'))
                    .addOptions(mods.slice(0, 25).map((x) => ({ value: x.id, emoji: x.emoji, label: `${icono(x, cfg)} ${t(idioma, x.es, x.en)}`.slice(0, 100), description: t(idioma, x.frase.es, x.frase.en).slice(0, 100) })))));
            }
        }
        // Las seis zonas en dos filas de tres (antes «Staff» no tenía botón).
        const botonZona = (z) => new ButtonBuilder().setCustomId(`cfg:z:${z}:${userId}`).setEmoji(C.ZONAS[z].emoji).setLabel(t(idioma, C.ZONAS[z].es, C.ZONAS[z].en).slice(0, 80)).setStyle(z === zona ? ButtonStyle.Primary : ButtonStyle.Secondary);
        for (let k = 0; k < ZONAS_CFG.length; k += 3) filas.push(new ActionRowBuilder().addComponents(ZONAS_CFG.slice(k, k + 3).map(botonZona)));
        const ultima = [];
        if (zona) ultima.push(new ButtonBuilder().setCustomId(`cfg:ver:${userId}`).setEmoji('↩️').setLabel(t(idioma, 'Todas las zonas', 'All areas')).setStyle(ButtonStyle.Secondary));
        ultima.push(
            new ButtonBuilder().setCustomId(`cfg:guia:${userId}`).setEmoji('📖').setLabel(cfg?.guiaCanal?.activo ? t(idioma, 'Canal «Cómo funciona» (encendido)', '“How it works” channel (on)') : t(idioma, 'Crear el canal «Cómo funciona»', 'Create the “How it works” channel')).setStyle(cfg?.guiaCanal?.activo ? ButtonStyle.Secondary : ButtonStyle.Success),
            new ButtonBuilder().setURL(urlPanel('funciones')).setEmoji('🛠️').setLabel(t(idioma, 'Todo en el panel', 'Everything in the panel')).setStyle(ButtonStyle.Link));
        filas.push(new ActionRowBuilder().addComponents(ultima));
    }
    return { embeds: [e], components: filas };
}

// Apunta el cambio en el historial del panel (para «Deshacer») con quién lo hizo.
async function apuntar(guildId, user, antes, despues) {
    const H = require('./historialCambios.js');
    const claves = H.diferencias(antes, despues);
    if (!claves.length) return;
    const leer = (o, k) => k.split('.').reduce((x, p) => (x == null ? x : x[p]), o);
    await require('../models/CambioPanel.js').create({ guildId, usuarioId: user.id, usuarioNombre: user.username, secciones: [...new Set(claves.map(H.seccionDe))], claves, antes: claves.map((k) => leer(antes, k) ?? null), despues: claves.map((k) => leer(despues, k) ?? null) }).catch(() => {});
}

async function cambiar(interaction, client, modId, encender, idioma) {
    const ServidorConfig = require('../models/ServidorConfig.js');
    const m = C.modulo(modId);
    if (!m) return t(idioma, '❌ Esa función no existe.', '❌ That feature doesn’t exist.');
    const antes = await ServidorConfig.findOne({ guildId: interaction.guildId }).lean() || {};
    if (encender && String(m.activar).startsWith('setup:')) {
        const setup = require('./setupRapido.js');
        const clave = m.activar.slice(6);
        const { respuestas, error } = setup.validar({ uno: true, modulos: [clave], idioma: antes.idioma === 'es' ? 'es' : 'en' }, interaction.guild);
        if (error) return `❌ ${error}`;
        if (!setup.puedePasar(interaction.guildId, Date.now(), clave)) return t(idioma, '⏳ Un momento, ya se está preparando.', '⏳ One moment, it’s already being set up.');
        const r = await setup.aplicar(client, interaction.guild, respuestas, { idiomaTextos: idioma });
        const fallos = (r?.pasos || []).filter((p) => p.estado === 'error');
        if (fallos.length) return t(idioma, `⚠️ No se ha podido del todo: ${fallos.map((f) => f.detalle).join(' · ')}`.slice(0, 500), `⚠️ It couldn’t be fully done: ${fallos.map((f) => f.detalle).join(' · ')}`.slice(0, 500));
    } else if (m.campo) {
        await ServidorConfig.updateOne({ guildId: interaction.guildId }, { $set: { [m.campo]: !!encender } }, { upsert: true });
    } else return t(idioma, '🛠️ Esto se configura en el panel.', '🛠️ This is set up in the panel.');
    let despues = await ServidorConfig.findOne({ guildId: interaction.guildId }).lean() || {};
    // El setup no toca lo ya encendido: si la función tiene su propio interruptor apagado (p. ej. los cofres con el
    // casino ya encendido), se enciende también.
    if (encender && !m.activoBase(despues) && m.campo && m.activar !== 'campo') {
        await ServidorConfig.updateOne({ guildId: interaction.guildId }, { $set: { [m.campo]: true } });
        despues = await ServidorConfig.findOne({ guildId: interaction.guildId }).lean() || {};
    }
    await apuntar(interaction.guildId, interaction.user, antes, despues);
    // Lo que depende de otra función (los combates, de los cofres): se dice qué falta en vez de «encendido».
    if (encender && !m.activoBase(despues)) {
        const falta = m.necesita ? C.modulo(m.necesita) : null;
        return falta
            ? t(idioma, `⚠️ **${m.es}** necesita que antes esté encendido **${falta.emoji} ${falta.es}**. Enciéndelo y se activará solo.`, `⚠️ **${m.en}** needs **${falta.emoji} ${falta.en}** to be on first. Turn it on and this will work too.`)
            : t(idioma, `⚠️ **${m.es}** aún no está del todo encendido: termina de configurarlo en el panel.`, `⚠️ **${m.en}** isn’t fully on yet: finish setting it up in the panel.`);
    }
    return encender
        ? t(idioma, `✅ **${m.es}** encendido. Sus comandos aparecerán en unos segundos (escribe «/» para verlos).`, `✅ **${m.en}** turned on. Its commands will show up in a few seconds (type “/” to see them).`)
        : t(idioma, `⏸️ **${m.es}** apagado. Puedes deshacerlo en el panel → Historial de cambios.`, `⏸️ **${m.en}** turned off. You can undo it in the panel → Change history.`);
}

async function manejar(interaction, client) {
    const id = interaction.customId || '';
    if (!id.startsWith('cfg:')) return false;
    const { getConfigCached, invalidateConfig } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    let cfg = await getConfigCached(interaction.guildId).catch(() => null) || {};
    const idioma = await idiomaInteraccion(interaction, cfg);
    const partes = id.split(':');
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: t(idioma, '⚙️ Solo los admins (con «Gestionar servidor») pueden configurar el bot.', '⚙️ Only admins (with “Manage server”) can set up the bot.'), flags: 64 });
        return true;
    }
    const tipo = partes[1]; const userId = interaction.user.id;
    const enviar = (v) => (interaction.message?.flags?.has?.(64) ? interaction.update(v) : interaction.reply({ ...v, flags: 64 }));
    if (tipo === 'ver') { await enviar(vista(cfg, idioma, userId)); return true; }
    if (tipo === 'z') { await enviar(vista(cfg, idioma, userId, partes[2])); return true; }
    if (tipo === 'm') { await enviar(vista(cfg, idioma, userId, null, interaction.values[0])); return true; }
    if (tipo === 'on' || tipo === 'off') {
        await interaction.deferUpdate().catch(() => {});
        const aviso = await cambiar(interaction, client, partes[2], tipo === 'on', idioma).catch((e) => `❌ ${e.message}`);
        invalidateConfig?.(interaction.guildId);
        cfg = await require('../models/ServidorConfig.js').findOne({ guildId: interaction.guildId }).lean() || {};
        await interaction.editReply(vista(cfg, idioma, userId, null, partes[2], aviso));
        return true;
    }
    if (tipo === 'guia') {
        if (interaction.isChannelSelectMenu?.()) {
            await interaction.deferUpdate();
            const r = await require('./guiaServidor.js').activar(interaction.guild, interaction.values[0], interaction.user).catch((e) => ({ error: e.message }));
            cfg = await require('../models/ServidorConfig.js').findOne({ guildId: interaction.guildId }).lean() || {};
            await interaction.editReply(vista(cfg, idioma, userId, null, null, r.error ? `❌ ${r.error}` : t(idioma, `📖 Listo: <#${interaction.values[0]}> explica todo lo que hay activo y se pone al día solo.`, `📖 Done: <#${interaction.values[0]}> explains everything that’s on and keeps itself up to date.`)));
            return true;
        }
        await enviar({ embeds: [new EmbedBuilder().setColor('#a855f7').setTitle(t(idioma, '📖 Canal «Cómo funciona»', '📖 “How it works” channel'))
            .setDescription(t(idioma, 'El bot escribe en ese canal una guía con **todo lo que hay encendido** (qué es, cómo se usa y con qué botón) y la **reescribe sola** cuando enciendes o apagas algo. Lo ideal: un canal donde solo escriba el bot.', 'The bot writes a guide in that channel with **everything that’s on** (what it is, how to use it and which button) and **rewrites it by itself** when you turn something on or off. Ideally a channel only the bot writes in.'))],
        components: [new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId(`cfg:guia:${userId}`).setChannelTypes(ChannelType.GuildText).setPlaceholder(t(idioma, 'Elige el canal…', 'Pick the channel…')))] });
        return true;
    }
    return false;
}

// Botón para abrir esta vista desde otros mensajes (/setup, /setup-rapido, «Qué está activo»).
const botonConfigurar = (idioma, userId) => new ButtonBuilder().setCustomId(`cfg:ver:${userId}`).setEmoji('⚙️').setLabel(t(idioma, 'Encender o apagar aquí', 'Turn things on or off here')).setStyle(ButtonStyle.Primary);

module.exports = { vista, cambiar, manejar, apuntarCambio: apuntar, botonConfigurar };
