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
function camposZonas(idioma, cfg, staff = false, quien = quienLee({ staff })) {
    const on = (m) => !cfg || m.activoBase(cfg);
    return zonasVisibles(cfg, staff, quien).map((z) => {
        const ms = modulosDeZona(z, cfg, staff, quien);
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

// 2.8.2: quién lo lee. Los comandos de los propietarios (/sistema, /propietario) solo los ven ellos; los que piden un
// permiso (los de Discord, `default_member_permissions`, o los de PERMISO_AYUDA) solo quien lo tiene.
const SOLO_PROPIETARIOS = new Set(['system', 'owner']);
const F_ = PermissionsBitField.Flags;
const PERMISO_AYUDA = { ban: F_.BanMembers, unban: F_.BanMembers, kick: F_.KickMembers, timeout: F_.ModerateMembers, warn: F_.ModerateMembers, sanction: F_.ModerateMembers, history: F_.ModerateMembers, user: F_.ModerateMembers };
// quien = { permisos, propietario }. Sin `permisos` = un miembro sin permisos especiales.
function quienLee({ permisos = null, usuarioId = null, staff = false } = {}) {
    const { OWNER_IDS } = require('./propietarios.js');
    return { permisos, todos: !permisos && staff, propietario: !!usuarioId && OWNER_IDS.has(usuarioId) };
}
function puedeVer(cmd, quien) {
    if (!quien) return !SOLO_PROPIETARIOS.has(cmd);
    if (SOLO_PROPIETARIOS.has(cmd)) return quien.propietario;
    if (quien.todos) return true;
    const m = require('./puertas.js').comandos().get(cmd);
    const dmp = m?.data?.toJSON?.().default_member_permissions;
    const hace = [dmp ? BigInt(dmp) : null, PERMISO_AYUDA[cmd] ?? null].filter((x) => x !== null && x !== 0n);
    if (!hace.length) return true;
    return !!quien.permisos?.has && hace.every((p) => quien.permisos.has(p));
}
// Los comandos de una función que ve esta persona (nombres de catálogo); los de algo en pausa no salen.
function comandosVisibles(m, guildId = null, quien = null) {
    const lista = [...(m.comandos || []), ...(m.partes || []).map(([, c]) => c).filter((c) => !(m.comandos || []).includes(c))];
    const F = require('./funciones.js');
    return [...new Set(lista.filter((c) => F.activa(F.deComando(c), guildId) && puedeVer(c, quien)))];
}
// Los comandos de una función, ya escritos en el idioma de quien lee.
function comandosDe(m, idioma, guildId = null, quien = null) {
    return [...new Set(comandosVisibles(m, guildId, quien).map((c) => nombreComando(c, idioma)).filter(Boolean))];
}
// 2.8.2: cada comando con sus subcomandos, una línea cada uno con lo que hace.
function lineasComando(cmd, idioma) {
    const nombre = nombreComando(cmd, idioma);
    if (!nombre) return [];
    const j = require('./puertas.js').comandos().get(cmd)?.data?.toJSON?.();
    const desc = (o) => t(idioma, o?.description_localizations?.['es-ES'] || o?.description || '', o?.description || '');
    const nom = (o) => t(idioma, o.name_localizations?.['es-ES'] || o.name, o.name);
    const corto = (x) => (x.length > 90 ? `${x.slice(0, 89)}…` : x);
    if (!j || j.type === 2 || j.type === 3) return [nombre];
    const base = nombre.replace(/`/g, '');
    const subs = [];
    for (const o of j.options || []) {
        if (o.type === 1) subs.push([`${base} ${nom(o)}`, desc(o)]);
        else if (o.type === 2) for (const s2 of o.options || []) if (s2.type === 1) subs.push([`${base} ${nom(o)} ${nom(s2)}`, desc(s2)]);
    }
    if (!subs.length) return [`${nombre}${desc(j) ? ` — ${corto(desc(j))}` : ''}`];
    return subs.map(([r, d]) => `\`${r}\`${d ? ` — ${corto(d)}` : ''}`);
}

// ¿Quién puede ver lo que está apagado en el servidor? Quien tiene «Gestionar servidor».
const esStaff = (permisos) => !!permisos?.has?.(PermissionsBitField.Flags.ManageGuild);

// Las funciones de una zona que ve esta persona: las pausadas por los propietarios no salen para nadie; las apagadas
// en el servidor, solo para el staff (`activoBase` = lo que ha elegido el servidor).
// 2.8.2: con `quien`, tampoco las que solo tienen comandos que esta persona no puede usar (Moderación para un miembro).
function modulosDeZona(zona, cfg, staff = false, quien = null) {
    const F = require('./funciones.js');
    return C.MODULOS.filter((m) => m.zona === zona && F.activa(F.deModulo(m.id), cfg?.guildId) && (staff || !cfg || m.activoBase(cfg))
        && (!quien || !(m.comandos || []).length || comandosVisibles(m, cfg?.guildId, quien).length));
}
const zonasVisibles = (cfg, staff = false, quien = null) => ZONAS_AYUDA.filter((z) => modulosDeZona(z, cfg, staff, quien).length);

// Las páginas de una zona (2.8.2): cada función con todos sus comandos y subcomandos, una línea cada uno. Se parte en
// páginas de hasta TAM_PAGINA letras (Discord deja 4096 en la descripción).
const TAM_PAGINA = 3600;
function paginasZona(zona, idioma, cfg, staff, quien) {
    const on = (m) => !cfg || m.activoBase(cfg);
    const lineas = [];
    for (const m of modulosDeZona(zona, cfg, staff, quien)) {
        if (lineas.length) lineas.push('');
        lineas.push(`**${m.emoji} ${t(idioma, m.es, m.en)}**${on(m) ? '' : t(idioma, ' · ⚪ apagado aquí', ' · ⚪ off here')} — ${t(idioma, m.frase.es, m.frase.en)}`);
        const cmds = comandosVisibles(m, cfg?.guildId, quien).flatMap((c) => lineasComando(c, idioma));
        const vistos = new Set();
        for (const l of cmds) if (!vistos.has(l)) { vistos.add(l); lineas.push(`• ${l}`); }
        // Sin comandos propios (p. ej. Votos): cómo se usa, en una línea.
        if (!cmds.length && m.pasos) lineas.push(`💡 ${t(idioma, m.pasos.es[0], m.pasos.en[0])}`);
    }
    const paginas = [];
    let actual = '';
    for (const l of lineas) {
        const linea = l.slice(0, TAM_PAGINA);
        if (actual && actual.length + linea.length + 1 > TAM_PAGINA) { paginas.push(actual.trimEnd()); actual = ''; }
        if (!actual && linea === '') continue;
        actual += `${linea}\n`;
    }
    if (actual.trim()) paginas.push(actual.trimEnd());
    return paginas.length ? paginas : [''];
}

// 2.8.3: buscador «¿qué quieres hacer?»: las líneas de comando (de lo que esta persona ve) que más se parecen a lo
// escrito, buscando en el comando, su descripción y la función a la que pertenece. Sin tildes ni mayúsculas.
const normal = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const raiz = (w) => (w.length > 4 ? w.replace(/(es|s)$/, '') : w);
// Palabras que no dicen nada («abrir un ticket» busca «abrir» y «ticket»).
const VACIAS = new Set('de del la las el los lo un una unos unas en y o a al con para por que como mi mis tu tus su se me te es quiero puedo hacer the to an of in on and or for with my your how can do want'.split(' '));
function resultadosBusqueda(consulta, idioma, cfg, staff, quien, max = 12) {
    const palabras = [...new Set(normal(consulta).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 3 && !VACIAS.has(w)).map(raiz))];
    if (!palabras.length) return [];
    const out = [];
    const vistos = new Set();
    for (const zona of zonasVisibles(cfg, staff, quien)) {
        for (const m of modulosDeZona(zona, cfg, staff, quien)) {
            const textoModulo = normal([m.es, m.en, m.frase?.es, m.frase?.en, ...(m.pasos?.es || []), ...(m.pasos?.en || [])].join(' '));
            for (const linea of comandosVisibles(m, cfg?.guildId, quien).flatMap((c) => lineasComando(c, idioma))) {
                if (vistos.has(linea)) continue;
                const l = normal(linea);
                let puntos = 0; let todas = true;
                for (const w of palabras) {
                    if (l.includes(w)) puntos += 3; else if (textoModulo.includes(w)) puntos += 1; else todas = false;
                }
                if (!puntos) continue;
                vistos.add(linea);
                out.push({ linea, puntos: puntos + (todas ? 5 : 0), modulo: m });
            }
        }
    }
    return out.sort((a, b) => b.puntos - a.puntos).slice(0, max);
}
function mensajeBusqueda(consulta, idioma, { cfg = null, staff = false, permisos = null, usuarioId = null } = {}) {
    const quien = quienLee({ permisos, usuarioId, staff });
    const res = resultadosBusqueda(consulta, idioma, cfg, staff, quien);
    const q = String(consulta || '').slice(0, 80);
    const embed = new EmbedBuilder().setColor('#a855f7').setTitle(t(idioma, `🔎 «${q}»`, `🔎 “${q}”`));
    if (!res.length) {
        embed.setDescription(t(idioma, 'No he encontrado ningún comando para eso. Prueba con otra palabra (por ejemplo «oro», «mascota», «música» o «sorteo»), o elige una zona en el menú.', 'I couldn’t find a command for that. Try another word (e.g. “gold”, “pet”, “music” or “giveaway”), or pick a zone in the menu.'));
    } else {
        embed.setDescription(res.map((r) => `• ${r.linea} · ${r.modulo.emoji}`).join('\n').slice(0, 4000))
            .setFooter({ text: t(idioma, 'Escribe el comando en el chat para usarlo. «Buscar otra cosa» para probar otra palabra.', 'Type the command in the chat to use it. “Search again” to try another word.') });
    }
    const zonas = zonasVisibles(cfg, staff, quien);
    const menu = new StringSelectMenuBuilder().setCustomId('ayuda:cat').setPlaceholder(t(idioma, 'O mira una zona entera…', 'Or browse a whole zone…'))
        .addOptions([{ label: t(idioma, 'Portada', 'Overview'), value: 'inicio', emoji: '📖' }, ...opcionesZonas(idioma, zonas, null)]);
    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(menu), new ActionRowBuilder().addComponents(botonBuscar(idioma, true))] };
}
const botonBuscar = (idioma, otra = false) => new ButtonBuilder().setCustomId('ayuda:buscar').setEmoji('🔎')
    .setLabel(otra ? t(idioma, 'Buscar otra cosa', 'Search again') : t(idioma, '¿Qué quieres hacer?', 'What do you want to do?')).setStyle(ButtonStyle.Primary);
function ventanaBuscar(idioma) {
    const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
    return new ModalBuilder().setCustomId('ayuda:modal').setTitle(t(idioma, '🔎 ¿Qué quieres hacer?', '🔎 What do you want to do?'))
        .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('q').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(2).setMaxLength(80)
            .setLabel(t(idioma, 'Escríbelo con tus palabras', 'Say it in your own words')).setPlaceholder(t(idioma, 'ganar oro, poner música, abrir un ticket…', 'earn gold, play music, open a ticket…'))));
}

// Portada o una zona. `cfg` dice qué está encendido aquí (sin cfg, todo como encendido). `staff` solo en respuestas
// privadas: enseña también lo apagado. `permisos` (los del miembro) y `usuarioId` deciden qué comandos se ven (2.8.2):
// sin ellos, los de un miembro sin permisos (salvo con `staff`, que lo ve todo menos lo de los propietarios).
function mensajeAyuda(idioma, prefijo = '!', { categoria = null, cfg = null, staff = false, permisos = null, usuarioId = null, pagina = 0 } = {}) {
    const quien = quienLee({ permisos, usuarioId, staff });
    const zonas = zonasVisibles(cfg, staff, quien);
    const zona = zonas.includes(categoria) ? categoria : null; // una zona que se ha quedado vacía lleva a la portada
    const on = (m) => !cfg || m.activoBase(cfg);
    let hayApagadas = false;
    let paginas = null;
    const embed = new EmbedBuilder().setColor(zona ? C.ZONAS[zona].color : '#a855f7');
    if (!zona) {
        embed.setTitle(t(idioma, '📖 ¿Qué puedo hacer?', '📖 What can I do?'))
            .setDescription(textoPortada(idioma))
            .addFields(camposZonas(idioma, cfg, staff, quien));
        hayApagadas = zonas.some((z) => modulosDeZona(z, cfg, staff, quien).some((m) => !on(m)));
    } else {
        hayApagadas = modulosDeZona(zona, cfg, staff, quien).some((m) => !on(m));
        paginas = paginasZona(zona, idioma, cfg, staff, quien);
        pagina = Math.min(Math.max(0, Number(pagina) || 0), paginas.length - 1);
        embed.setTitle(`${C.ZONAS[zona].emoji} ${t(idioma, C.ZONAS[zona].es, C.ZONAS[zona].en)}${paginas.length > 1 ? ` · ${pagina + 1}/${paginas.length}` : ''}`)
            .setDescription(paginas[pagina] || t(idioma, 'Nada por aquí.', 'Nothing here.'));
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
    // Varias páginas: ◀ y ▶ (customId ayuda:pag:<zona>:<página>, utils/interaccionesExtra.js).
    // 2.8.3: el buscador va en esa misma fila (o en una suya).
    if (paginas && paginas.length > 1) {
        filas.push(new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`ayuda:pag:${zona}:${pagina - 1}`).setEmoji('◀️').setLabel(t(idioma, 'Anterior', 'Previous')).setStyle(ButtonStyle.Secondary).setDisabled(pagina === 0),
            new ButtonBuilder().setCustomId(`ayuda:pag:${zona}:${pagina + 1}`).setEmoji('▶️').setLabel(t(idioma, 'Siguiente', 'Next')).setStyle(ButtonStyle.Primary).setDisabled(pagina >= paginas.length - 1),
            botonBuscar(idioma).setStyle(ButtonStyle.Secondary),
        ));
    } else filas.push(new ActionRowBuilder().addComponents(botonBuscar(idioma)));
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

module.exports = { mensajeAyuda, mensajeBusqueda, resultadosBusqueda, ventanaBuscar, paginasZona, quienLee, puedeVer, textoPortada, camposZonas, zonasVisibles, opcionesZonas, esStaff, comandosDe, nombreComando, ZONAS_AYUDA };
