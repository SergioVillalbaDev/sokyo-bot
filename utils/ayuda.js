// Ayuda interactiva (/ayuda y !help). Desde 1.34.0 sale del catálogo de funciones (utils/catalogo.js), igual que
// /menu, el botón ❔, la guía automática y la web /ayuda: un menú con las zonas; al elegir una, sus funciones con qué
// son, sus comandos de verdad (en el idioma de quien lo lee) y si están encendidas en este servidor.
const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const { botonPanel } = require('./enlacesPanel.js');
const { botonAbrirCuenta } = require('./cuenta.js');
const C = require('./catalogo.js');
const { t } = require('./i18n.js');

const ZONAS_AYUDA = ['basico', 'jugar', 'mascotas', 'comunidad', 'musica', 'crecimiento', 'staff'];

// Cómo se escribe un comando del catálogo en el idioma de quien lo lee.
function nombreComando(nombre, idioma) {
    const P = require('./puertas.js');
    const ruta = P.rutaDe(nombre, idioma);
    if (ruta) return `\`${ruta}\``;
    const m = P.comandos().get(nombre);
    if (!m) return null;
    const j = m.data.toJSON();
    if (j.type === 2 || j.type === 3) return `🖱️ ${t(idioma, j.name_localizations?.['es-ES'] || j.name, j.name)}`;
    return `\`/${t(idioma, j.name_localizations?.['es-ES'] || j.name, j.name)}\``;
}
// La portada (la misma en /ayuda y en la presentación fija, utils/presentacionSokyo.js).
function textoPortada(idioma) {
    return t(idioma,
        `🏠 **Todo empieza en /menu** (botón verde «🏠 Abrir mi menú» de abajo): lo tuyo, lo que tienes listo y botones para todo. Si es tu primera vez, te enseña solo 4 botones, uno detrás de otro.\n🎮 **/jugar** · 🐾 **/mascotas** · 🏘️ **/comunidad** — escribe una y Discord te enseña todo lo de dentro.\n\nElige una zona en el menú de abajo.`,
        `🏠 **Everything starts at /menu** (green «🏠 Open my menu» button below): your stuff, what’s ready and buttons for everything. First time? It shows you just 4 buttons, one after another.\n🎮 **/games** · 🐾 **/pets** · 🏘️ **/community** — type one and Discord shows everything inside.\n\nPick a zone in the menu below.`);
}
// Un campo por zona con lo que hay dentro.
function camposZonas(idioma, cfg, staff = false) {
    const on = (m) => !cfg || m.activoBase(cfg);
    return zonasVisibles(cfg, staff).map((z) => {
        const ms = modulosDeZona(z, cfg, staff);
        const nombreZona = t(idioma, C.ZONAS[z].es, C.ZONAS[z].en);
        // 2.6.9: una zona con una sola función del mismo nombre («Lo básico: Lo básico») enseña su frase.
        const solo = ms.length === 1 && t(idioma, ms[0].es, ms[0].en) === nombreZona;
        const valor = solo ? `${on(ms[0]) ? '' : '⚪ '}${t(idioma, ms[0].frase.es, ms[0].frase.en)}` : (() => { // 2.7.14: el ⚪ sale una sola vez por zona («⚪ apagado: A, B»), no delante de cada nombre
            const nom = (m) => t(idioma, m.es, m.en);
            const encendidas = ms.filter(on).map(nom).join(' · ');
            const apagadas = ms.filter((m) => !on(m)).map(nom).join(', ');
            return [encendidas, apagadas && `⚪ ${t(idioma, 'apagado', 'off')}: ${apagadas}`].filter(Boolean).join(' · ');
        })();
        return { name: `${C.ZONAS[z].emoji} ${nombreZona}`, value: valor.slice(0, 1024), inline: false };
    });
}
// Las opciones del menú de zonas.
const opcionesZonas = (idioma, zonas, elegida = null) => zonas.map((z) => ({ label: t(idioma, C.ZONAS[z].es, C.ZONAS[z].en), value: z, emoji: C.ZONAS[z].emoji, default: elegida === z }));

// Los comandos de una función; los de algo en pausa por los propietarios no salen.
function comandosDe(m, idioma, guildId = null) {
    const lista = [...(m.comandos || []), ...(m.partes || []).map(([, c]) => c).filter((c) => !(m.comandos || []).includes(c))];
    const F = require('./funciones.js');
    return [...new Set(lista.filter((c) => F.activa(F.deComando(c), guildId)).map((c) => nombreComando(c, idioma)).filter(Boolean))];
}

// ¿Quién puede ver lo que está apagado en el servidor? Quien tiene «Gestionar servidor».
const esStaff = (permisos) => !!permisos?.has?.(PermissionsBitField.Flags.ManageGuild);

// Las funciones de una zona que ve esta persona: las pausadas por los propietarios no salen para nadie; las apagadas
// en el servidor, solo para el staff (`activoBase` = lo que ha elegido el servidor).
function modulosDeZona(zona, cfg, staff = false) {
    const F = require('./funciones.js');
    return C.MODULOS.filter((m) => m.zona === zona && F.activa(F.deModulo(m.id), cfg?.guildId) && (staff || !cfg || m.activoBase(cfg)));
}
const zonasVisibles = (cfg, staff = false) => ZONAS_AYUDA.filter((z) => modulosDeZona(z, cfg, staff).length);

// Portada o una zona. `cfg` dice qué está encendido aquí (sin cfg, todo como encendido). `staff` solo en respuestas
// privadas: enseña también lo apagado.
function mensajeAyuda(idioma, prefijo = '!', { categoria = null, cfg = null, staff = false } = {}) {
    const zonas = zonasVisibles(cfg, staff);
    const zona = zonas.includes(categoria) ? categoria : null; // una zona que se ha quedado vacía lleva a la portada
    const on = (m) => !cfg || m.activoBase(cfg);
    let hayApagadas = false;
    const embed = new EmbedBuilder().setColor(zona ? C.ZONAS[zona].color : '#a855f7');
    if (!zona) {
        embed.setTitle(t(idioma, '📖 ¿Qué puedo hacer?', '📖 What can I do?'))
            .setDescription(textoPortada(idioma))
            .addFields(camposZonas(idioma, cfg, staff));
        hayApagadas = zonas.some((z) => modulosDeZona(z, cfg, staff).some((m) => !on(m)));
    } else {
        const ms = modulosDeZona(zona, cfg, staff);
        hayApagadas = ms.some((m) => !on(m));
        const bloques = ms.map((m) => [
            `**${m.emoji} ${t(idioma, m.es, m.en)}**${on(m) ? '' : t(idioma, ' · ⚪ apagado aquí', ' · ⚪ off here')} — ${t(idioma, m.frase.es, m.frase.en)}`,
            comandosDe(m, idioma, cfg?.guildId).join(' · '),
        ].filter(Boolean).join('\n'));
        embed.setTitle(`${C.ZONAS[zona].emoji} ${t(idioma, C.ZONAS[zona].es, C.ZONAS[zona].en)}`)
            .setDescription(bloques.join('\n\n').slice(0, 4096));
    }
    if (staff && hayApagadas) embed.setFooter({ text: t(idioma, '⚪ = apagado en este servidor (los miembros no lo ven). Actívalo en el panel o con /configurar.', '⚪ = off on this server (members don’t see it). Turn it on in the panel or with /configure.') });
    const menu = new StringSelectMenuBuilder()
        .setCustomId('ayuda:cat')
        .setPlaceholder(t(idioma, 'Elige una zona…', 'Pick a zone…'))
        .addOptions([
            { label: t(idioma, 'Portada', 'Overview'), value: 'inicio', emoji: '📖', default: !zona },
            ...opcionesZonas(idioma, zonas, zona),
        ]);
    const filas = [new ActionRowBuilder().addComponents(menu)];
    const tab = zona ? C.MODULOS.find((m) => m.zona === zona && m.tab)?.tab : null;
    // «Mi menú» solo en un servidor (cfg): por privado no hay menú.
    const botones = [...(cfg ? [new ButtonBuilder().setCustomId('menu:abrir:').setEmoji('🏠').setLabel(t(idioma, 'Abrir mi menú', 'Open my menu')).setStyle(ButtonStyle.Success)] : []), botonAbrirCuenta(idioma),
        botonPanel(idioma, tab || null, tab ? t(idioma, 'Configurarlo en el panel', 'Set it up in the panel') : t(idioma, 'Panel de control', 'Control panel'))];
    // 4A: las palabras del juego (oro, mazo, pase…) en una frase cada una.
    if (cfg) botones.splice(1, 0, new ButtonBuilder().setCustomId('menu:glo:').setEmoji('📖').setLabel(t(idioma, 'Glosario', 'Glossary')).setStyle(ButtonStyle.Secondary));
    const web = require('./ayudaWeb.js').enlace(null, idioma);
    if (web && botones.length < 5) botones.push(new ButtonBuilder().setURL(web).setEmoji('🌐').setLabel(t(idioma, 'Guía en la web', 'Web guide')).setStyle(ButtonStyle.Link));
    // 2.3.1: añadir Sokyo a otro servidor.
    const inv = require('./invitar.js').urlInvitar();
    const bInv = inv ? new ButtonBuilder().setURL(inv).setEmoji('➕').setLabel(t(idioma, 'Añadir a otro servidor', 'Add to another server')).setStyle(ButtonStyle.Link) : null;
    if (bInv && botones.length < 5) botones.push(bInv);
    filas.push(new ActionRowBuilder().addComponents(botones));
    if (bInv && !botones.includes(bInv)) filas.push(new ActionRowBuilder().addComponents(bInv));
    return { embeds: [embed], components: filas };
}

module.exports = { mensajeAyuda, textoPortada, camposZonas, zonasVisibles, opcionesZonas, esStaff, comandosDe, nombreComando, ZONAS_AYUDA };
