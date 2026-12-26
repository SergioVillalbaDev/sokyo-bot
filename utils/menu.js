// 🏠 /menu (1.34.0): la «pantalla de inicio» del bot para cada persona. Arriba, lo tuyo de un vistazo con avisos que
// se pulsan (diario listo, granja llena, huevo listo, mascota que volvió, ataques al jefe, tickets del pase) y el
// siguiente paso; abajo, las zonas (🎮 Jugar · 🐾 Mis mascotas · 🏘️ Comunidad), el mapa del juego y la ayuda.
// Cada zona enseña lo que hay ACTIVO en el servidor (utils/catalogo.js), ordenado por lo que ya has desbloqueado
// (utils/progreso.js), y un desplegable «¿Qué quieres hacer?» que lanza el comando de siempre con botones
// (`simular`): nadie tiene que saberse los comandos. Botones: menu:abrir · menu:z:<zona> · menu:a:<mod>:<acción>
// · menu:p:<mod>:<acción> (lo que pide: a quién, a dónde) · menu:mapa · menu:ayuda[:<mod>]. El último trozo es el
// dueño (si otra persona pulsa, se le abre el suyo).
// 2.3.0: sección «📅 Hoy» (todo lo que se puede coger cada día, con ✅/⬜) y botones menu:hoy:<diario|carta|granja|todo>
// que lo hacen AL MOMENTO y vuelven a pintar el menú en su sitio con lo que ha pasado arriba (antes «Reclamar diario»
// te sacaba a la guía de /empezar y para la tirada gratis había que ir a Jugar → desplegable). En las zonas, la acción
// principal de cada función también es un botón (un clic).
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, UserSelectMenuBuilder, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');
const C = require('./catalogo.js');
const PR = require('./progreso.js');
const { t } = require('./i18n.js');

const fmt = (n, idioma) => Math.floor(n || 0).toLocaleString(t(idioma, 'es-ES', 'en-US'));
const HORA = 3600000;

// Lo que se puede hacer desde los menús, por módulo: [clave, emoji, es, en, comando, subcomando, opciones, pide, etapa].
// `pide`: 'miembro' (a quién) o { opcion, valores: [[valor, es, en]] } (a elegir).
const DESTINOS = () => Object.entries(require('./compisNucleo.js').EXPEDICIONES).filter(([, x]) => x.grupo).map(([id, x]) => [id, `${x.emoji} ${x.es} (${x.horas} h)`, `${x.emoji} ${x.en} (${x.horas} h)`]);
const ACCIONES = {
    casino: [['lobby', '🎰', 'Abrir el casino', 'Open the casino', 'casino', 'menu', {}, null, 'primerDiario'], ['diaria', '🎁', 'Tirada gratis de hoy', 'Today’s free spin', 'casino', 'daily', {}, null, 'primerDiario'],
        ['numeros', '📈', 'Mis números', 'My numbers', 'casino', 'stats', {}, null, 'primerDiario']],
    cofres: [['abrir', '📦', 'Abrir un cofre básico', 'Open a basic chest', 'chest', 'open', { type: 'basico' }, null, 'primerDiario'], ['coleccion', '📚', 'Mi colección', 'My collection', 'chest', 'collection', {}, null, 'primerDiario'],
        ['prob', '🎲', 'Probabilidades', 'Odds', 'chest', 'odds', {}, null, 'primerDiario']],
    cartas: [['gratis', '🎁', 'Carta gratis de hoy', 'Today’s free card', 'card', 'daily', {}, null, 'dosDias'], ['sobre', '🃏', 'Abrir un sobre', 'Open a pack', 'card', 'open', { pack: 'normal' }, null, 'dosDias'], ['album', '📖', 'Mi álbum', 'My album', 'card', 'album', {}, null, 'dosDias'],
        ['mercado', '🛒', 'Ver el mercado', 'Browse the market', 'market', 'browse', {}, null, 'cincoCartas']],
    // 4A: con la 1.ª mascota solo «Practicar»; lo demás, tras ganar un combate (utils/progreso.js, etapa «combates»).
    combates: [['practica', '🥊', 'Practicar (sin riesgo)', 'Practice (no risk)', 'fight', 'practice', {}, null, 'conMascota'], ['retar', '⚔️', 'Retar a alguien', 'Challenge someone', 'fight', 'challenge', {}, 'miembro', 'combates'], ['torre', '🗼', 'Subir la torre', 'Climb the tower', 'fight', 'tower', {}, null, 'combates'],
        ['jefe', '🐉', 'Jefe de la semana', 'Weekly boss', 'fight', 'boss', {}, null, 'combates'], ['mazo', '🃏', 'Mi mazo', 'My deck', 'fight', 'deck', {}, null, 'combates'], ['perfil', '🏅', 'Mi rango', 'My rank', 'fight', 'profile', {}, null, 'combates']],
    pase: [['pase', '🎟️', 'Mi pase del mes', 'My monthly pass', 'pass', null, {}, null, 'pase'], ['perfil', '🪪', 'Mi perfil', 'My profile', 'profile', null, {}, null, 'pase']],
    oro: [['diario', '🪙', 'Oro diario', 'Daily gold', 'daily', null, {}, null, 'base'], ['votar', '🗳️', 'Votar: oro y cofre gratis', 'Vote: gold and free chest', 'vote', null, {}, null, 'base'], ['tienda', '🛒', 'Tienda del servidor', 'Server shop', 'shop', null, {}, null, 'base'], ['ricos', '💰', 'Los más ricos', 'Richest', 'rich', null, {}, null, 'base']],
    mascotas: [['ver', '🐾', 'Ver mi mascota', 'See my pet', 'companion', null, {}, null, 'conMascota'], ['granja', '🧺', 'Mi granja', 'My farm', 'farm', null, {}, null, 'conMascota'],
        ['expedicion', '🧭', 'Expedición en grupo', 'Group expedition', 'expedition', null, {}, { opcion: 'destination', valores: DESTINOS }, 'conMascota'],
        ['casa', '🏠', 'Mi casa', 'My house', 'house', null, {}, null, 'tresMascotas'], ['guarderia', '🥚', 'Guardería', 'Nursery', 'nursery', null, {}, null, 'nivel10']],
    mascotaServidor: [['ver', '🐉', 'Ver la guardiana del servidor', 'See the server guardian', 'pet', 'view', {}, null, 'base'], ['tienda', '🛍️', 'Su tienda', 'Its shop', 'pet', 'shop', {}, null, 'base'], ['diario', '📔', 'Su diario', 'Its diary', 'pet', 'diary', {}, null, 'base']],
    liga: [['ver', '🏅', 'La Liga de este mes', 'This month’s League', 'league', 'view', {}, null, 'base']],
    clanes: [['guerra', '⚔️', 'Guerra de esta semana', 'This week’s war', 'clan', 'war', {}, null, 'base'], ['info', '🛡️', 'Mi clan', 'My clan', 'clan', 'info', {}, null, 'base'], ['ranking', '🏆', 'Clasificación', 'Standings', 'clan', 'ranking', {}, null, 'base']],
    bromas: [['precios', '😜', 'Bromas y precios', 'Pranks and prices', 'prank', 'prices', {}, null, 'base'], ['payaso', '🤡', 'Payaso del día a…', 'Clown of the day on…', 'prank', 'clown', {}, 'miembro', 'base'], ['escudo', '🛡️', 'Comprar escudo', 'Buy a shield', 'prank', 'shield', {}, null, 'base']],
    temporadas: [['ver', '🏆', 'Clasificación de la temporada', 'Season standings', 'season', null, {}, null, 'base']],
    niveles: [['nivel', '📈', 'Mi nivel', 'My level', 'level', null, {}, null, 'base'], ['ranking', '🏆', 'Top de niveles', 'Level top', 'ranking', null, {}, null, 'base']],
    grupos: [['crear', '👥', 'Buscar grupo', 'Find a group', 'group', null, {}, null, 'base']],
};
const accion = (mod, clave) => (ACCIONES[mod] || []).find((a) => a[0] === clave) || null;

// ---------------------------------------------------------------------------
// Estado de la persona (lo usan /menu, el resumen diario y la Actividad).
// ---------------------------------------------------------------------------
async function estadoJugador(guildId, userId, cfg, ahora = Date.now()) {
    const economia = require('./economia.js');
    const P = require('./compisNucleo.js');
    const G = require('./granjaNucleo.js');
    const K = require('./cofresNucleo.js');
    const u = await economia.en(guildId).obtenerUsuario(userId).catch(() => ({}));
    const col = await ColeccionMascotas.findOne({ guildId, userId }).lean();
    const ms = col?.mascotas || [];
    const eq = ms.find((m) => m.id === col?.equipada) || ms[0] || null;
    const diarioListo = !u.ultimoDaily || (ahora - new Date(u.ultimoDaily).getTime()) / HORA >= (economia.HORAS_DAILY || 20);
    const granja = ms.length ? G.acumulado(col, ahora) : null;
    const huevos = (col?.huevos || []).map((h) => ({ rareza: h.rareza, listo: new Date(h.listo).getTime() <= ahora, cuando: new Date(h.listo) }));
    const vuelta = ms.filter((m) => P.expedicionLista(m, ahora));
    const fuera = ms.filter((m) => P.expedicionActiva(m, ahora));
    const pn = require('./paseNucleo.js');
    const pase = pn.actual(col?.pase, pn.temporadaDe(ahora));
    const tickets = Object.values(col?.tickets || {}).reduce((a, n) => a + (n > 0 ? n : 0), 0);
    let jefe = null;
    if (C.modulo('combates').activo(cfg) && eq) {
        const CN = require('./combateNucleo.js');
        const j = await require('../models/JefeServidor.js').findOne({ guildId, semana: CN.semanaDe(ahora) }).lean().catch(() => null);
        if (j && !j.muerto) { const hoy = new Date(ahora).toISOString().slice(0, 10); const a = j.ataques?.[userId]; jefe = { semana: j.semana, quedan: CN.ATAQUES_JEFE_DIA - (a?.dia === hoy ? a.n : 0), vida: j.vida, max: j.max }; }
    }
    let guerra = null;
    if (C.modulo('clanes').activo(cfg)) {
        const Clan = require('../models/Clan.js');
        const clan = await Clan.findOne({ guildId, miembros: userId }).lean().catch(() => null);
        if (clan?.rivalId) { const r = await Clan.findById(clan.rivalId).lean().catch(() => null); if (r) guerra = { yo: { nombre: clan.nombre, emoji: clan.emoji, puntos: clan.puntosSemana }, rival: { nombre: r.nombre, emoji: r.emoji, puntos: r.puntosSemana } }; }
    }
    // 2.3.0: lo de cada día (para «📅 Hoy»).
    const dia = new Date(ahora).toISOString().slice(0, 10);
    const ultDiario = u.ultimoDaily ? new Date(u.ultimoDaily).getTime() : 0;
    const conCasino = !!C.modulo('casino')?.activo(cfg);
    const conVotos = !!process.env.TOPGG_WEBHOOK_AUTH; // sin top.gg configurado, el voto no se apunta: no se enseña
    const [pc, ultVoto] = await Promise.all([
        conCasino ? require('../models/PerfilCasino.js').findOne({ guildId, userId }).select('ultimaDiaria').lean().catch(() => null) : null,
        conVotos ? require('../models/Voto.js').findOne({ userId }).sort({ fecha: -1 }).select('fecha').lean().catch(() => null) : null,
    ]);
    let casino = null;
    if (conCasino) {
        const ult = pc?.ultimaDiaria ? new Date(pc.ultimaDiaria).getTime() : 0;
        casino = { listo: ahora - ult >= 20 * HORA, cuando: ult + 20 * HORA, canalId: cfg.casino?.canalId || null, guildId };
    }
    const tVoto = ultVoto ? new Date(ultVoto.fecha).getTime() : 0;
    const hoy = {
        diario: { listo: diarioListo, cuando: ultDiario + (economia.HORAS_DAILY || 20) * HORA },
        carta: C.modulo('cartas')?.activo(cfg) ? { listo: col?.cartaGratis !== dia, cuando: Date.parse(`${dia}T00:00:00Z`) + 24 * HORA } : null,
        casino,
        voto: conVotos ? { listo: ahora - tVoto >= 12 * HORA, cuando: tVoto + 12 * HORA } : null,
        cuidar: ms.length ? { listo: col?.ultimoDiaCuidado !== dia } : null,
    };
    const datos = PR.datosDe(u, col);
    return {
        hoy,
        oro: u.balance || 0, racha: u.rachaDaily || 0, diarioListo, nuncaDiario: !u.ultimoDaily, mascotas: ms.length,
        cartaGratis: C.modulo('cartas').activo(cfg) && col?.cartaGratis !== new Date(ahora).toISOString().slice(0, 10), // 2.2.0
        // el ¿hecho? de cada cosa del día está en `hoy`
        equipada: eq ? { id: eq.id, nombre: eq.apodo || K.def(eq.id)?.es, nombreEn: eq.apodo || K.def(eq.id)?.en, emoji: K.def(eq.id)?.emoji, nivel: P.nivel(eq.afinidad || 0), humor: P.expedicionActiva(eq, ahora) ? 'fuera' : P.humor(P.estado(eq, ahora)), estado: P.estado(eq, ahora) } : null,
        granja: granja && !granja.nueva ? { oro: granja.oro, lleno: granja.lleno, porHora: granja.porHora } : granja ? { nueva: true } : null,
        huevos, vuelta: vuelta.map((m) => m.id), fuera: fuera.map((m) => ({ id: m.id, hasta: m.exp.hasta })),
        pase: { nivel: pn.nivelDe(pase.xp), xp: pase.xp, tickets }, jefe, guerra,
        progreso: datos, abiertas: PR.abiertas(datos), nuevas: PR.nuevas(datos, col?.etapasVistas || []).filter((x) => !x.mod || C.modulo(x.mod)?.activo(cfg)),
        // 4A: lo ya enseñado (etapas, palabras del glosario «g:…», pasos de la guía) y qué juegos hay aquí.
        vistas: [...(col?.etapasVistas || [])], combates: !!C.modulo('combates')?.activo(cfg), cartas: !!C.modulo('cartas')?.activo(cfg), casinoOn: conCasino, cofresOn: !!C.modulo('cofres')?.activo(cfg),
        tickets: col?.tickets || {},
        siguiente: require('./empezar.js').siguientePaso({ usuario: u, col, cfg, ahora }),
    };
}

// Avisos que se pulsan, por importancia.
function avisos(e, userId, idioma) {
    const K = require('./cofresNucleo.js');
    const l = [];
    const b = (id, emoji, es, en, estilo = ButtonStyle.Success) => new ButtonBuilder().setCustomId(id).setEmoji(emoji).setStyle(estilo).setLabel(t(idioma, es, en).slice(0, 80));
    if (e.diarioListo) l.push({ texto: t(idioma, '🪙 Tu **oro diario** está listo.', '🪙 Your **daily gold** is ready.'), boton: b(`menu:hoy:diario:${userId}`, '🪙', 'Reclamar diario', 'Claim daily'), tipo: 'diario' });
    if (e.granja && !e.granja.nueva && (e.granja.lleno || e.granja.oro >= Math.max(30, e.granja.porHora * 4))) l.push({ texto: t(idioma, `🧺 Tu granja tiene **🪙 ${fmt(e.granja.oro, idioma)}**${e.granja.lleno ? ' (¡llena!)' : ''}.`, `🧺 Your farm has **🪙 ${fmt(e.granja.oro, idioma)}**${e.granja.lleno ? ' (full!)' : ''}.`), tipo: 'granja', boton: b(`grj:rec:${userId}`, '🧺', 'Recoger granja', 'Collect farm') });
    const huevo = e.huevos.find((h) => h.listo);
    if (huevo) l.push({ texto: t(idioma, '🥚 ¡Tienes un **huevo listo** para abrir!', '🥚 You have an **egg ready** to hatch!'), boton: b(`menu:a:mascotas:guarderia:${userId}`, '🐣', 'Abrir huevo', 'Hatch egg') });
    if (e.vuelta.length) { const d = K.def(e.vuelta[0]); l.push({ texto: t(idioma, `🧭 **${d.es}** ha vuelto de su expedición.`, `🧭 **${d.en}** is back from its expedition.`), boton: b(`cmp:ver:${userId}:${e.vuelta[0]}`, '🧭', 'Recoger lo que trae', 'Collect its loot') }); }
    if (e.equipada && e.equipada.humor !== 'fuera' && ((e.equipada.estado.hambre ?? 80) < 30 || e.equipada.humor === 'enfermo')) l.push({ texto: t(idioma, `🍖 **${e.equipada.nombre}** tiene hambre.`, `🍖 **${e.equipada.nombreEn}** is hungry.`), boton: b(`cmp:ver:${userId}:${e.equipada.id}`, '🍖', 'Cuidarla', 'Care for it', ButtonStyle.Primary) });
    if (e.jefe && e.jefe.quedan > 0 && e.abiertas.has('combates')) l.push({ texto: t(idioma, `🐉 Te quedan **${e.jefe.quedan} ${e.jefe.quedan === 1 ? 'ataque' : 'ataques'} hoy** al jefe de la semana.`, `🐉 You have **${e.jefe.quedan} attack${e.jefe.quedan === 1 ? '' : 's'} left today** on the weekly boss.`), boton: b(`cbt_jefe:${e.jefe.semana}`, '⚔️', 'Atacar al jefe', 'Attack the boss', ButtonStyle.Danger), tipo: 'jefe' });
    if (e.cartaGratis && e.abiertas.has('dosDias')) l.push({ texto: t(idioma, '🎁 Tu **carta gratis** de hoy te espera.', '🎁 Your **free card** for today is waiting.'), boton: b(`menu:hoy:carta:${userId}`, '🎁', 'Carta gratis', 'Free card'), tipo: 'carta' });
    if (e.pase.tickets > 0) l.push({ texto: t(idioma, `🎟️ Tienes **${e.pase.tickets} ${e.pase.tickets === 1 ? 'regalo sin abrir' : 'regalos sin abrir'}**.`, `🎟️ You have **${e.pase.tickets} unopened gift${e.pase.tickets === 1 ? '' : 's'}**.`), boton: b(`pse:ver:${userId}`, '🎁', 'Abrir regalos', 'Open gifts', ButtonStyle.Primary) });
    return l;
}

const ZONAS_MENU = ['jugar', 'mascotas', 'comunidad'];
function filaZonas(userId, idioma, actual = null) {
    return new ActionRowBuilder().addComponents(
        ...ZONAS_MENU.map((z) => new ButtonBuilder().setCustomId(`menu:z:${z}:${userId}`).setEmoji(C.ZONAS[z].emoji).setLabel(t(idioma, C.ZONAS[z].es, C.ZONAS[z].en)).setStyle(actual === z ? ButtonStyle.Primary : ButtonStyle.Secondary)),
        new ButtonBuilder().setCustomId(`menu:mapa:${userId}`).setEmoji('🗺️').setLabel(t(idioma, 'Todo lo que hay', 'Everything')).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(actual ? `menu:abrir:${userId}` : `menu:ayuda:${userId}`).setEmoji(actual ? '🏠' : '❔').setLabel(actual ? t(idioma, 'Menú', 'Menu') : t(idioma, 'Ayuda', 'Help')).setStyle(ButtonStyle.Secondary),
    );
}

// ---------------------------------------------------------------------------
// 📅 Hoy (2.3.0): lo que se puede coger cada día, hecho o no, y botones que lo hacen al momento.
// ---------------------------------------------------------------------------
const cuandoTxt = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;
function lineasHoy(e, idioma) {
    const h = e.hoy || {};
    const l = [];
    const fila = (hecho, texto, extra = '') => l.push(`${hecho ? '✅' : '⬜'} ${texto}${extra}`);
    fila(!h.diario?.listo, t(idioma, '🪙 Oro diario', '🪙 Daily gold'), !h.diario?.listo && h.diario?.cuando ? t(idioma, ` · otra vez ${cuandoTxt(h.diario.cuando)}`, ` · again ${cuandoTxt(h.diario.cuando)}`) : '');
    if (h.carta && e.abiertas?.has('dosDias')) fila(!h.carta.listo, t(idioma, '🎁 Carta gratis', '🎁 Free card'), !h.carta.listo ? t(idioma, ` · otra ${cuandoTxt(h.carta.cuando)}`, ` · next ${cuandoTxt(h.carta.cuando)}`) : '');
    if (h.casino && e.abiertas?.has('primerDiario')) fila(!h.casino.listo, t(idioma, '🎰 Tirada gratis del casino', '🎰 Free casino spin'), !h.casino.listo ? t(idioma, ` · otra ${cuandoTxt(h.casino.cuando)}`, ` · next ${cuandoTxt(h.casino.cuando)}`) : '');
    if (e.granja && !e.granja.nueva) {
        if (e.granja.oro < 1) fila(true, t(idioma, '🧺 Granja recogida (se va llenando sola)', '🧺 Farm collected (it refills on its own)'));
        else fila(false, t(idioma, `🧺 Granja: **🪙 ${fmt(e.granja.oro, idioma)}** para recoger${e.granja.lleno ? ' (¡llena!)' : ''}`, `🧺 Farm: **🪙 ${fmt(e.granja.oro, idioma)}** to collect${e.granja.lleno ? ' (full!)' : ''}`));
    }
    if (h.cuidar) fila(!h.cuidar.listo, t(idioma, '🐾 Cuidar a tu mascota (racha)', '🐾 Care for your pet (streak)'), h.cuidar.listo && e.equipada?.humor === 'fuera' ? t(idioma, ' · está de expedición', ' · it’s on an expedition') : '');
    // 4A (A7): «ataques HOY», igual que en el combate (antes parecía que eran 3 en toda la semana).
    if (e.jefe && e.abiertas.has('combates')) fila(e.jefe.quedan <= 0, t(idioma, `🐉 Jefe de la semana: ${e.jefe.quedan > 0 ? `te ${e.jefe.quedan === 1 ? 'queda 1 ataque' : `quedan ${e.jefe.quedan} ataques`} hoy` : 'ya le has pegado hoy'}`, `🐉 Weekly boss: ${e.jefe.quedan > 0 ? `${e.jefe.quedan} attack${e.jefe.quedan === 1 ? '' : 's'} left today` : 'done for today'}`));
    if (h.voto) fila(!h.voto.listo, t(idioma, '🗳️ Votar (oro y cofre gratis; se abre la web top.gg)', '🗳️ Vote (gold and free chest; opens the top.gg website)'), !h.voto.listo ? t(idioma, ` · otra vez ${cuandoTxt(h.voto.cuando)}`, ` · again ${cuandoTxt(h.voto.cuando)}`) : '');
    const hechas = l.filter((x) => x.startsWith('✅')).length;
    return { titulo: t(idioma, `📅 **Hoy** · ${hechas}/${l.length}${hechas === l.length ? ' ¡todo hecho!' : ''}`, `📅 **Today** · ${hechas}/${l.length}${hechas === l.length ? ' all done!' : ''}`), lineas: l };
}
// Qué se puede recoger de golpe (sin animación ni sitio concreto): oro diario, carta gratis, granja y (2.9.5)
// lo que traen las mascotas que han vuelto de expedición.
const recogibles = (e) => [e.hoy?.diario?.listo && 'diario', e.hoy?.carta?.listo && e.abiertas?.has('dosDias') && 'carta', e.granja && !e.granja.nueva && e.granja.oro >= 1 && 'granja', e.vuelta?.length > 0 && 'vuelta'].filter(Boolean);
// Botones de «Hoy» (máx. 5). `excluir`: lo que ya se ha hecho en ese mensaje (p. ej. /diario).
function botonesHoy(e, userId, idioma, { excluir = [], clientId = null, canalId = null } = {}) {
    const h = e.hoy || {};
    const b = (id, emoji, es, en, estilo = ButtonStyle.Success) => new ButtonBuilder().setCustomId(id).setEmoji(emoji).setStyle(estilo).setLabel(t(idioma, es, en).slice(0, 80));
    const l = [];
    const rec = recogibles(e).filter((x) => !excluir.includes(x));
    if (rec.length >= 2 && !excluir.includes('todo')) l.push(b(`menu:hoy:todo:${userId}`, '⚡', `Recoger todo (${rec.length})`, `Collect all (${rec.length})`));
    else {
        if (rec.includes('diario')) l.push(b(`menu:hoy:diario:${userId}`, '🪙', 'Oro diario', 'Daily gold'));
        if (rec.includes('carta')) l.push(b(`menu:hoy:carta:${userId}`, '🎁', 'Carta gratis', 'Free card'));
        if (rec.includes('granja')) l.push(b(`menu:hoy:granja:${userId}`, '🧺', `Granja (🪙 ${fmt(e.granja.oro, idioma)})`, `Farm (🪙 ${fmt(e.granja.oro, idioma)})`));
        if (rec.includes('vuelta')) l.push(b(`menu:hoy:vuelta:${userId}`, '🧭', 'Lo de la expedición', 'Expedition loot'));
    }
    if (h.casino?.listo && e.abiertas?.has('primerDiario') && !excluir.includes('casino')) {
        // 2.5.0: la tirada se juega en cualquier canal, en privado y en el mismo mensaje del menú (sin ir al casino).
        l.push(b(`menu:a:casino:diaria:${userId}`, '🎰', 'Tirada gratis', 'Free spin', ButtonStyle.Primary));
    }
    if (h.cuidar?.listo && e.equipada && e.equipada.humor !== 'fuera' && !excluir.includes('cuidar')) l.push(b(`cmp:ver:${userId}:${e.equipada.id}`, e.equipada.emoji || '🐾', `Cuidar a ${String(e.equipada.nombre).slice(0, 20)}`, `Care for ${String(e.equipada.nombreEn).slice(0, 20)}`, ButtonStyle.Primary));
    if (h.voto?.listo && clientId && !excluir.includes('voto')) l.push(new ButtonBuilder().setURL(require('./votos.js').urlVoto(clientId)).setEmoji('🗳️').setStyle(ButtonStyle.Link).setLabel(t(idioma, 'Votar (abre otra web)', 'Vote (opens a website)')));
    return l.slice(0, 5);
}
// Hace lo del día pedido (o todo lo que se puede de golpe). Devuelve líneas para enseñar arriba del menú
// y, para la carta suelta, su mensaje con la animación.
async function hacerHoy(interaction, cfg, idioma, que) {
    const g = interaction.guildId; const u = interaction.user.id;
    const res = []; let carta = null;
    // 2.9.5: «mascotas» es el «Recoger todo» de /mascotas menu (granja y expediciones).
    const todo = que === 'todo' || que === 'mascotas';
    // «Recoger todo» hace solo lo que se ve en el menú (lo desbloqueado y listo).
    const lista0 = todo ? recogibles(await estadoJugador(g, u, cfg)).filter((x) => que === 'todo' || ['granja', 'vuelta'].includes(x)) : [que];
    // Granja y expediciones son de las mascotas: con esa función apagada o en pausa no se recoge nada de ellas.
    const F = require('./funciones.js');
    const mascotasOn = !!C.modulo('mascotas')?.activo(cfg) && F.activa(F.deModulo('mascotas'), g);
    const lista = mascotasOn ? lista0 : lista0.filter((x) => !['granja', 'vuelta'].includes(x));
    const toca = (x) => lista.includes(x);
    const paso = async (nombre, f) => {
        try { await f(); } catch (err) {
            console.warn(`menu hoy (${nombre}):`, err.message);
            res.push(t(idioma, '⚠️ Algo no ha ido bien con una de las cosas: prueba otra vez en un momento.', '⚠️ Something went wrong with one of them: try again in a moment.'));
        }
    };
    if (toca('diario')) await paso('diario', async () => {
        const r = await require('./economia.js').en(g).reclamarDaily(u);
        if (r.ok) {
            res.push(t(idioma, `🪙 **+${fmt(r.total, idioma)}** de oro diario · 🔥 racha de ${r.racha} ${r.racha === 1 ? 'día' : 'días'}`, `🪙 **+${fmt(r.total, idioma)}** daily gold · 🔥 ${r.racha}-day streak`));
            if (r.jackpot) res.push(t(idioma, `Bonus de racha: +🪙 ${fmt(r.jackpot, idioma)}`, `Streak bonus: +🪙 ${fmt(r.jackpot, idioma)}`));
            if (r.extraCompa) res.push(t(idioma, `🐾 Tu mascota te trae +🪙 ${fmt(r.extraCompa, idioma)}`, `🐾 Your pet brings +🪙 ${fmt(r.extraCompa, idioma)}`));
            if (r.extraClan) res.push(t(idioma, `🛡️ Tu clan ganó la semana: +🪙 ${fmt(r.extraClan, idioma)}`, `🛡️ Your clan won the week: +🪙 ${fmt(r.extraClan, idioma)}`));
            if (r.extraEvento && r.evento) res.push(`${r.evento.emoji} ${t(idioma, r.evento.es, r.evento.en)}: +🪙 ${fmt(r.extraEvento, idioma)}`);
            if (r.bienvenida) res.push(t(idioma, '📦 **¡Te regalamos un cofre!** Ábrelo con el botón 📦 de abajo: dentro hay una mascota.', '📦 **Here’s a free chest!** Open it with the 📦 button below: there’s a pet inside.'));
            else if (r.regalo) res.push(t(idioma, `🎁 ¡Regalo por ${r.racha} días seguidos! Lo tienes en 🎁 «Abrir regalos».`, `🎁 Gift for a ${r.racha}-day streak! It’s in 🎁 “Open gifts”.`));
            res.push(...(r.delPase || []));
        } else if (!todo) res.push(t(idioma, `⏳ El oro diario ya lo cogiste: otra vez en ${Math.ceil(r.esperaHoras)} h.`, `⏳ You already took your daily gold: again in ${Math.ceil(r.esperaHoras)}h.`));
    });
    if (toca('carta') && C.modulo('cartas')?.activo(cfg)) await paso('carta', async () => {
        const r = await require('./cartas.js').cartaDiaria({ interaction, cfg, idioma, sinGif: todo });
        if (r.ok) { res.push(r.linea); if (!todo) carta = r.msg; } else if (!todo) res.push(r.error);
    });
    if (toca('granja')) await paso('granja', async () => {
        const G = require('./granja.js');
        const r = await G.recoger(g, u, idioma);
        if (!r.fallo) res.push(...(r.mensajes || []));
        else if (!todo) { const x = G.FALLOS[r.fallo] || G.FALLOS.vacia; res.push(`🧺 ${t(idioma, x[0], x[1])}`); }
    });
    if (toca('vuelta')) await paso('vuelta', async () => {
        // Ver a la mascota recoge lo que trae de la expedición (utils/compis.js → accion).
        const e = await estadoJugador(g, u, cfg);
        const lineas = [];
        for (const id of e.vuelta || []) {
            const r = await require('./compis.js').accion(g, u, id, 'ver', { idioma });
            lineas.push(...(r?.mensajes || []));
        }
        // Con muchas de vuelta, las primeras líneas y cuántas más (que no tape el resto del menú).
        res.push(...lineas.slice(0, 6), ...(lineas.length > 6 ? [t(idioma, `-# y ${lineas.length - 6} más`, `-# and ${lineas.length - 6} more`)] : []));
    });
    if (todo && !res.length) res.push(t(idioma, 'Ahora mismo no hay nada que recoger. Vuelve luego.', 'Nothing to collect right now. Come back later.'));
    return { res, carta };
}

// ---------------------------------------------------------------------------
// 4A: los primeros 5 minutos. Quien empieza ve SOLO 4 botones, en orden (diario → cofre → mascota → un juego fácil),
// y un único número: su oro. Todo lo demás está en «➕ Más cosas» (el menú completo de siempre). Los pasos hechos
// se apuntan en `etapasVistas` («mascotaVista», «casinoProbado», «inicioHecho»): al acabar los 4, el menú completo.
// ---------------------------------------------------------------------------
function esInicial(e) {
    if ((e.vistas || []).includes('inicioHecho')) return false;
    // Sin cofres no hay forma de conseguir mascota: los pasos no se podrían acabar.
    if (!e.mascotas && !e.cofresOn) return false;
    // Quien ya jugaba sin mascota (racha u oro de días) sigue con su menú completo de siempre.
    if (!e.mascotas) return !(e.racha >= 2 || e.oro >= 1500);
    const d = e.progreso || {};
    return e.mascotas === 1 && (d.nivelMax || 0) < 3 && !(d.cartas > 0) && !e.abiertas.has('pase') && !e.abiertas.has('combates');
}
function pasosInicio(e) {
    const v = e.vistas || [];
    const l = [{ id: 'diario', hecho: !e.diarioListo || e.mascotas > 0 }];
    if (e.cofresOn) l.push({ id: 'cofre', hecho: e.mascotas > 0 });
    l.push({ id: 'mascota', hecho: v.includes('mascotaVista') });
    if (e.casinoOn) l.push({ id: 'juego', hecho: v.includes('casinoProbado') });
    return l;
}
function vistaInicial(e, userId, nombre, idioma, { resultado = [], pista = null } = {}) {
    const K = require('./cofresNucleo.js');
    const pasos = pasosInicio(e);
    const toca = pasos.find((p) => !p.hecho)?.id;
    const cofreGratis = Object.entries(e.tickets || {}).find(([k, n]) => k.startsWith('cofre_') && n > 0)?.[0];
    const precio = K.COFRES.basico.precio;
    const TXT = {
        diario: ['🎁', 'Coge tu **oro gratis** de hoy.', 'Grab today’s **free gold**.'],
        // Con el primer oro diario llega un cofre de regalo (utils/economia.js, «bienvenida»).
        cofre: ['📦', cofreGratis || e.mascotas || e.nuncaDiario ? 'Abre tu **cofre gratis**: dentro hay una mascota.' : `Abre un **cofre** (🪙 ${fmt(precio, idioma)}): dentro hay una mascota.`, cofreGratis || e.mascotas || e.nuncaDiario ? 'Open your **free chest**: there’s a pet inside.' : `Open a **chest** (🪙 ${fmt(precio, idioma)}): there’s a pet inside.`],
        mascota: ['🐾', 'Mira a tu **mascota**: si la cuidas, juega por ti y te da oro.', 'Meet your **pet**: care for it and it plays for you and gives you gold.'],
        juego: ['🎰', 'Prueba **un juego fácil** del casino.', 'Try **an easy** casino game.'],
    };
    const lineas = [];
    if (resultado.length) lineas.push(...resultado, '');
    // 2.9.5: un solo emoji de adorno (el 🏠 del título); los pasos llevan solo su marca (✅ hecho, 👉 toca, ⬜ falta).
    lineas.push(t(idioma, '**¿Empiezas? Solo son estos pasos, de arriba abajo:**', '**Just starting? Only these steps, top to bottom:**'));
    pasos.forEach((p, i) => {
        const [, es, en] = TXT[p.id];
        lineas.push(`${p.hecho ? '✅' : p.id === toca ? '👉' : '⬜'} **${i + 1}.** ${t(idioma, es, en)}`);
    });
    lineas.push('', t(idioma, `Tienes **🪙 ${fmt(e.oro, idioma)}** de oro.`, `You have **🪙 ${fmt(e.oro, idioma)}** gold.`));
    if (pista) lineas.push('', pista);
    const estilo = (id) => (id === toca ? ButtonStyle.Success : ButtonStyle.Secondary);
    const bt = (id, emoji, es, en, paso) => new ButtonBuilder().setCustomId(id).setEmoji(emoji).setLabel(t(idioma, es, en)).setStyle(estilo(paso));
    const fila = [bt(`menu:hoy:diario:${userId}`, '🎁', 'Oro gratis', 'Free gold', 'diario')];
    if (e.cofresOn) {
        if (cofreGratis) fila.push(bt(`pse:tk:${cofreGratis}:${userId}`, '📦', 'Abrir mi cofre gratis', 'Open my free chest', 'cofre'));
        // 2.7.9: el botón dice la verdad: gratis si hay cofre de regalo; ya abierto → «Mis cofres»; sin oro del día aún → espera al paso 1.
        else if (e.mascotas) fila.push(bt(`menu:z:cofres:${userId}`, '📚', 'Mis cofres', 'My chests', 'cofre'));
        else if (e.nuncaDiario) fila.push(bt('menu:vacio', '📦', 'Tu cofre gratis (tras el paso 1)', 'Your free chest (after step 1)', 'cofre').setDisabled(true));
        else fila.push(bt('cof_otro:basico', '📦', `Abrir un cofre (🪙 ${fmt(precio, idioma)})`, `Open a chest (🪙 ${fmt(precio, idioma)})`, 'cofre').setDisabled(e.oro < precio));
    }
    fila.push(bt(`menu:z:mascotas:${userId}`, '🐾', 'Mi mascota', 'My pet', 'mascota'));
    if (e.casinoOn) fila.push(bt(`menu:facil:${userId}`, '🎰', 'Un juego fácil', 'An easy game', 'juego'));
    const fila2 = [new ButtonBuilder().setCustomId(`menu:mas:${userId}`).setEmoji('➕').setLabel(t(idioma, 'Más cosas', 'More')).setStyle(ButtonStyle.Secondary),
        require('./glosario.js').boton(userId, idioma),
        new ButtonBuilder().setCustomId(`menu:ayuda:${userId}`).setEmoji('❔').setLabel(t(idioma, 'Ayuda', 'Help')).setStyle(ButtonStyle.Secondary)];
    const emb = new EmbedBuilder().setColor('#22c55e').setTitle(t(idioma, `🏠 Hola, ${nombre}`, `🏠 Hi, ${nombre}`)).setDescription(lineas.join('\n').slice(0, 4000))
        .setFooter({ text: t(idioma, 'Pulsa el botón verde. Lo demás del bot está en «➕ Más cosas». /menu para volver.', 'Press the green button. Everything else is in “➕ More”. /menu to come back.') });
    return { embeds: [emb], components: [new ActionRowBuilder().addComponents(fila), new ActionRowBuilder().addComponents(fila2)], files: [], attachments: [] };
}

async function vistaMenu(interaction, cfg, idioma, { resultado = [], completo = false } = {}) {
    const userId = interaction.user.id; const guildId = interaction.guildId;
    const e = await estadoJugador(guildId, userId, cfg);
    const nombre = interaction.member?.displayName || interaction.user.globalName || interaction.user.username;
    const G = require('./glosario.js');
    const inicial = esInicial(e);
    if (inicial && !completo) {
        // Al terminar los 4 pasos, se pasa solo al menú completo (una vez, con un aviso).
        if (pasosInicio(e).every((p) => p.hecho)) {
            // Lo que se abrió durante la guía ya lo ha visto: no se le repite como «🔓 Nuevo para ti».
            await ColeccionMascotas.updateOne({ guildId, userId }, { $addToSet: { etapasVistas: { $each: ['inicioHecho', ...e.nuevas.map((x) => x.id)] } } }).catch(() => {});
            e.vistas.push('inicioHecho'); e.nuevas = [];
            resultado = [...resultado, t(idioma, '**¡Ya sabes lo básico!** Desde ahora ves tu menú completo. Lo nuevo se te irá abriendo poco a poco.', '**You know the basics!** From now on you see your full menu. New things will open up little by little.')];
        } else return vistaInicial(e, userId, nombre, idioma, { resultado, pista: await G.pista(guildId, userId, e, idioma) });
    }
    // Lo que ya sale en «Hoy» no se repite en los avisos.
    const todos = avisos(e, userId, idioma);
    const lista = todos.filter((a) => !['diario', 'granja', 'carta', 'jefe'].includes(a.tipo));
    const jefe = todos.find((a) => a.tipo === 'jefe');
    const lineas = [];
    if (resultado.length) lineas.push(...resultado, '');
    // 🔓 Lo que se acaba de abrir (una vez).
    if (e.nuevas.length) {
        lineas.push(lineaNuevo(e.nuevas, idioma), ''); // 2.9.0: solo los nombres, en una frase (antes, frases enteras unidas con «.,»)
        await ColeccionMascotas.updateOne({ guildId, userId }, { $addToSet: { etapasVistas: { $each: e.nuevas.map((x) => x.id) } } }).catch(() => {});
    }
    // 4A: arriba, solo lo que ya conoces (el pase no sale hasta que se abre).
    const conPase = e.abiertas.has('pase');
    lineas.push(t(idioma, `🪙 **${fmt(e.oro, idioma)}** · 🔥 racha ${e.racha} · 🐾 ${e.mascotas} ${e.mascotas === 1 ? 'mascota' : 'mascotas'}${conPase ? ` · 🎟️ pase nivel ${e.pase.nivel}` : ''}`, `🪙 **${fmt(e.oro, idioma)}** · 🔥 streak ${e.racha} · 🐾 ${e.mascotas} pet${e.mascotas === 1 ? '' : 's'}${conPase ? ` · 🎟️ pass level ${e.pase.nivel}` : ''}`));
    if (e.equipada) lineas.push(t(idioma, `${e.equipada.emoji} **${e.equipada.nombre}** (nivel ${e.equipada.nivel}) va contigo.`, `${e.equipada.emoji} **${e.equipada.nombreEn}** (level ${e.equipada.nivel}) is with you.`));
    if (e.guerra) lineas.push(t(idioma, `⚔️ Guerra: ${e.guerra.yo.emoji} ${e.guerra.yo.nombre} **${fmt(e.guerra.yo.puntos, idioma)}** - **${fmt(e.guerra.rival.puntos, idioma)}** ${e.guerra.rival.emoji} ${e.guerra.rival.nombre}`, `⚔️ War: ${e.guerra.yo.emoji} ${e.guerra.yo.nombre} **${fmt(e.guerra.yo.puntos, idioma)}** - **${fmt(e.guerra.rival.puntos, idioma)}** ${e.guerra.rival.emoji} ${e.guerra.rival.nombre}`));
    const hoy = lineasHoy(e, idioma);
    lineas.push('', hoy.titulo, ...hoy.lineas);
    if (lista.length) lineas.push('', t(idioma, '🔔 **Para ti**', '🔔 **For you**'), ...lista.map((a) => a.texto));
    const paso = require('./empezar.js').pasoUI(e.siguiente, userId, idioma);
    // Ningún botón puede repetir id (Discord rechazaría el mensaje entero): lo de «Para ti» manda.
    const idsAvisos = new Set(lista.slice(0, 5).map((a) => a.boton.data.custom_id).filter(Boolean));
    const bHoy = botonesHoy(e, userId, idioma, { clientId: interaction.client?.user?.id, canalId: interaction.channelId }).filter((x) => !idsAvisos.has(x.data.custom_id));
    if (jefe && bHoy.length < 5) bHoy.push(jefe.boton);
    if (!lista.length && !bHoy.length && paso?.texto) lineas.push('', `👉 ${paso.texto}`);
    // 💡 Una palabra nueva como mucho (glosario de primera vez).
    const pista = await G.pista(guildId, userId, e, idioma);
    if (pista) lineas.push('', pista);
    const emb = new EmbedBuilder().setColor('#a855f7').setTitle(t(idioma, `🏠 Hola, ${nombre}`, `🏠 Hi, ${nombre}`)).setDescription(lineas.join('\n').slice(0, 4000))
        .setFooter({ text: t(idioma, 'Todo se hace desde aquí: pulsa un botón o elige una zona. /menu para volver cuando quieras.', 'Everything works from here: press a button or pick a zone. /menu to come back anytime.') });
    const filas = [];
    if (bHoy.length) filas.push(new ActionRowBuilder().addComponents(bHoy));
    const botones = lista.slice(0, 5).map((a) => a.boton);
    if (!botones.length && !bHoy.length && paso?.boton) botones.push(paso.boton);
    if (botones.length) filas.push(new ActionRowBuilder().addComponents(botones));
    filas.push(filaZonas(userId, idioma));
    // Resumen diario por privado (opcional), glosario y, para admins, configurar. Quien aún está en los primeros
    // pasos y ha pulsado «Más cosas» tiene «⬅️ Lo básico» para volver a los 4 botones.
    const resumen = await require('./resumenJugador.js').estado(guildId, userId).catch(() => false);
    const extra = [];
    if (inicial) extra.push(new ButtonBuilder().setCustomId(`menu:abrir:${userId}`).setEmoji('⬅️').setLabel(t(idioma, 'Lo básico', 'The basics')).setStyle(ButtonStyle.Success));
    extra.push(new ButtonBuilder().setCustomId(`menu:res:${userId}`).setEmoji(resumen ? '🔔' : '🔕').setLabel(resumen ? t(idioma, 'Resumen diario: sí', 'Daily summary: on') : t(idioma, 'Resumen diario por privado', 'Daily summary by DM')).setStyle(ButtonStyle.Secondary), G.boton(userId, idioma));
    if (interaction.memberPermissions?.has?.(PermissionFlagsBits.ManageGuild)) extra.push(new ButtonBuilder().setCustomId(`cfg:ver:${userId}`).setEmoji('⚙️').setLabel(t(idioma, 'Configurar el bot', 'Set up the bot')).setStyle(ButtonStyle.Secondary));
    filas.push(new ActionRowBuilder().addComponents(extra));
    return { embeds: [emb], components: sinRepetidos(filas).slice(0, 5), files: [], attachments: [] };
}

// 2.5.7: ningún botón puede repetir id en un mensaje (Discord lo rechaza ENTERO: «Algo ha fallado» al abrir el menú).
// Pasaba cuando dos avisos de «Para ti» llevaban el mismo botón. Se queda el primero y las filas vacías se quitan.
function sinRepetidos(filas) {
    const vistos = new Set();
    return filas.map((f) => {
        const comps = (f.components || []).filter((c) => {
            const id = c.data?.custom_id;
            if (!id) return true; // botones de enlace
            if (vistos.has(id)) return false;
            vistos.add(id); return true;
        });
        return comps.length ? new ActionRowBuilder().addComponents(comps) : null;
    }).filter(Boolean);
}

// 🐾 2.7.5: TODO lo de tus mascotas en un solo menú (/mascotas menu y el botón «Mis mascotas» de /menu): verlas y
// cuidarlas, granja, expediciones, huevos, combates y cartas. Casa y guardería no salen hasta poder usarse; abajo,
// «🔒 Se abre más adelante» dice qué falta (y cuánto llevas).
async function vistaMascotas(interaction, cfg, idioma, { resultado = [] } = {}) {
    const userId = interaction.user.id;
    const e = await estadoJugador(interaction.guildId, userId, cfg);
    const d = e.progreso || {};
    const on = (id) => !!C.modulo(id)?.activo(cfg);
    // 4A: paso 3 de los primeros pasos («mira a tu mascota»).
    if (e.mascotas && !e.vistas.includes('mascotaVista')) { await ColeccionMascotas.updateOne({ guildId: interaction.guildId, userId }, { $addToSet: { etapasVistas: 'mascotaVista' } }).catch(() => {}); e.vistas.push('mascotaVista'); }
    const lineas = resultado.length ? [...resultado, ''] : [];
    const b = (mod, clave, emoji, es, en, estilo = ButtonStyle.Primary) => new ButtonBuilder().setCustomId(`menu:a:${mod}:${clave}:${userId}`).setEmoji(emoji).setLabel(t(idioma, es, en).slice(0, 80)).setStyle(estilo);
    const abiertos = []; const cerrados = [];
    const poner = (etapaId, boton, emoji, es, en, cuanto) => {
        if (e.abiertas.has(etapaId)) abiertos.push(boton);
        else cerrados.push(`🔒 ${emoji} **${t(idioma, es, en)}**: ${t(idioma, PR.etapa(etapaId).pista?.es || '…', PR.etapa(etapaId).pista?.en || '…')}${cuanto ? ` (${cuanto})` : ''}`);
    };
    if (!e.mascotas) {
        lineas.push(t(idioma, '🐾 **Aún no tienes mascotas.** La primera sale de un **cofre**: ábrelo con tu oro y te quedas lo que salga.', '🐾 **You don’t have pets yet.** Your first one comes from a **chest**: open it with your gold and keep what comes out.'));
        if (on('cofres')) abiertos.push(b('cofres', 'abrir', '📦', 'Abrir un cofre', 'Open a chest', ButtonStyle.Success));
    } else {
        if (e.equipada) lineas.push(t(idioma, `${e.equipada.emoji} **${e.equipada.nombre}** (nivel ${e.equipada.nivel}) va contigo · tienes **${e.mascotas}** ${e.mascotas === 1 ? 'mascota' : 'mascotas'}.`, `${e.equipada.emoji} **${e.equipada.nombreEn}** (level ${e.equipada.nivel}) is with you · you have **${e.mascotas}** pet${e.mascotas === 1 ? '' : 's'}.`));
        if (e.hoy.cuidar) lineas.push(e.hoy.cuidar.listo ? t(idioma, 'Hoy aún no la has cuidado: dale de comer o juega con ella para que suba de nivel.', 'You haven’t cared for it today: feed it or play with it so it levels up.') : t(idioma, 'Hoy ya la has cuidado.', 'You’ve cared for it today.'));
        if (e.granja && !e.granja.nueva && e.granja.oro >= 1) lineas.push(t(idioma, `Granja: **🪙 ${fmt(e.granja.oro, idioma)}** para recoger${e.granja.lleno ? ' (¡llena!)' : ''}.`, `Farm: **🪙 ${fmt(e.granja.oro, idioma)}** to collect${e.granja.lleno ? ' (full!)' : ''}.`));
        const listos = e.huevos.filter((h) => h.listo).length;
        if (e.huevos.length) lineas.push(t(idioma, `Huevos: ${e.huevos.length}${listos ? ` (**${listos} listo${listos === 1 ? '' : 's'} para abrir**)` : ''}.`, `Eggs: ${e.huevos.length}${listos ? ` (**${listos} ready to open**)` : ''}.`));
        if (e.vuelta.length) lineas.push(t(idioma, `${e.vuelta.length} ${e.vuelta.length === 1 ? 'ha vuelto' : 'han vuelto'} de expedición: ábrela para ver lo que trae.`, `${e.vuelta.length} back from an expedition: open it to see what it brought.`));
        else if (e.fuera.length) lineas.push(t(idioma, `${e.fuera.length} de expedición ahora mismo.`, `${e.fuera.length} on an expedition right now.`));
        abiertos.push(b('mascotas', 'ver', '🐾', 'Ver y cuidar', 'See and care', ButtonStyle.Success));
        // 2.9.5: granja y expediciones de una vez.
        const hayGranja = e.granja && !e.granja.nueva && e.granja.oro >= 1;
        if (hayGranja || e.vuelta.length) {
            const que = [hayGranja ? t(idioma, `🪙 ${fmt(e.granja.oro, idioma)}`, `🪙 ${fmt(e.granja.oro, idioma)}`) : null, e.vuelta.length ? t(idioma, 'expedición', 'expedition') : null].filter(Boolean).join(' + ');
            abiertos.push(new ButtonBuilder().setCustomId(`menu:recm:${userId}`).setEmoji('🧺').setLabel(t(idioma, `Recoger todo (${que})`, `Collect all (${que})`).slice(0, 80)).setStyle(ButtonStyle.Success));
        }
        abiertos.push(b('mascotas', 'expedicion', '🧭', 'Expedición en grupo', 'Group expedition'));
        if (on('cofres')) abiertos.push(b('cofres', 'abrir', '📦', 'Más mascotas (cofre)', 'More pets (chest)', ButtonStyle.Secondary));
    }
    if (e.mascotas) {
        // Vuelta 5: granja, casa, guardería y armario van juntos en «🏡 Casa de mascotas» (una fila de pestañas).
        // Casa y guardería se pueden mirar aunque no estén abiertas: su pestaña dice qué falta, con el número exacto.
        lineas.push('', require('./casaMascotas.js').resumen(idioma));
        if (!e.abiertas.has('tresMascotas')) lineas.push(t(idioma, `-# La casa se abre con **3 mascotas distintas** (tienes ${Math.min(d.mascotas || 0, 3)}).`, `-# The house opens with **3 different pets** (you have ${Math.min(d.mascotas || 0, 3)}).`));
        if (!e.abiertas.has('nivel10')) lineas.push(t(idioma, `-# La guardería se abre con **2 mascotas en nivel 10** (tienes ${Math.min(d.nivel10 || 0, 2)}; la más alta va por el nivel ${d.nivelMax || 1}).`, `-# The nursery opens with **2 pets at level 10** (you have ${Math.min(d.nivel10 || 0, 2)}; your highest is level ${d.nivelMax || 1}).`));
        if (on('combates')) poner('conMascota', b('combates', 'practica', '🥊', 'Practicar un combate', 'Practice a battle'), '🥊', 'Combates', 'Battles', null);
        if (on('cartas')) poner('dosDias', b('cartas', 'album', '🃏', 'Cartas (poderes)', 'Cards (powers)'), '🃏', 'Cartas: dan poderes a tus mascotas', 'Cards: give your pets powers', null);
    }
    // 4A: sin cerrojos ni números («🔒 Casa 1/3» confundía): una sola frase. Lo que falta, en /menu → «Todo lo que hay».
    if (cerrados.length) lineas.push('', t(idioma, '-# Hay más cosas que se abren según sube de nivel tu mascota.', '-# More things open up as your pet levels up.'));
    const pista = await require('./glosario.js').pista(interaction.guildId, userId, e, idioma);
    if (pista) lineas.push('', pista);
    const emb = new EmbedBuilder().setColor(C.ZONAS.mascotas?.color || '#ec4899').setTitle(t(idioma, '🐾 Mis mascotas', '🐾 My pets')).setDescription(lineas.join('\n').slice(0, 4000))
        .setFooter({ text: t(idioma, 'Todo lo de tus mascotas está aquí. Vuelve con /mascotas menu o desde /menu.', 'Everything about your pets is here. Come back with /pets menu or from /menu.') });
    // 2.7.26: «⚙️ Ajustes» (empezar de cero y deshacerlo, utils/reinicioMascotas.js): al final, no a la vista.
    // Sin mascotas también sale si hay un reinicio propio que aún se puede deshacer.
    const deshacible = !e.mascotas && (await require('./reinicioMascotas.js').copiasVigentes(interaction.guildId, { userId, tipos: ['propio'], limite: 1 }).catch(() => [])).length > 0;
    if (e.mascotas || deshacible) abiertos.push(new ButtonBuilder().setCustomId(`rmc:aj:${userId}`).setEmoji('⚙️').setLabel(t(idioma, 'Ajustes', 'Settings')).setStyle(ButtonStyle.Secondary));
    const filas = [];
    for (let i = 0; i < Math.min(10, abiertos.length); i += 5) filas.push(new ActionRowBuilder().addComponents(abiertos.slice(i, i + 5)));
    if (e.mascotas) filas.push(require('./casaMascotas.js').fila(userId, null, idioma, { volver: false }));
    filas.push(filaZonas(userId, idioma, 'mascotas'));
    return { embeds: [emb], components: sinRepetidos(filas).slice(0, 5), files: [], attachments: [] };
}

// Una zona: sus módulos activos (lo desbloqueado primero) y «¿Qué quieres hacer?».
async function vistaZona(interaction, cfg, idioma, zona) {
    if (zona === 'mascotas') return vistaMascotas(interaction, cfg, idioma);
    const userId = interaction.user.id;
    const e = await estadoJugador(interaction.guildId, userId, cfg);
    // 4A: la Liga y la temporada se ven en Mi cuenta y en el panel; en el menú de jugador sobran (menos palabras).
    const mods = C.MODULOS.filter((m) => m.zona === zona && m.activo(cfg) && !['liga', 'temporadas'].includes(m.id));
    const z = C.ZONAS[zona];
    const lineas = []; const ops = []; const cerrados = [];
    for (const m of mods) {
        // CAL-0040: «Votar: oro y cofre gratis» solo si top.gg está configurado (si no, el voto no da nada).
        const acc = (ACCIONES[m.id] || []).filter((a) => e.abiertas.has(a[8] || 'base') && !(a[4] === 'vote' && !process.env.TOPGG_WEBHOOK_AUTH));
        const todas = ACCIONES[m.id] || [];
        if (todas.length && !acc.length) { cerrados.push(m); continue; }
        lineas.push(`${m.emoji} **${t(idioma, m.es, m.en)}**: ${t(idioma, m.frase.es, m.frase.en)}`);
        for (const a of acc) ops.push({ value: `${m.id}:${a[0]}`, emoji: a[1], label: t(idioma, a[2], a[3]).slice(0, 100), description: t(idioma, m.es, m.en).slice(0, 100) });
    }
    if (cerrados.length) {
        lineas.push('', t(idioma, '**Se abrirá pronto para ti:**', '**Opening soon for you:**'));
        for (const m of cerrados) {
            const et = PR.etapa((ACCIONES[m.id] || [])[0]?.[8]);
            lineas.push(`🔒 ${m.emoji} ${t(idioma, m.es, m.en)}. 👉 ${t(idioma, et.pista?.es || '…', et.pista?.en || '…')}`);
        }
    }
    if (!mods.length) lineas.push(t(idioma, 'Aquí no hay nada encendido en este servidor todavía. Un admin puede activarlo con `/configurar`.', 'Nothing is turned on here on this server yet. An admin can turn it on with `/configure`.'));
    while (lineas[0] === '') lineas.shift();
    const emb = new EmbedBuilder().setColor(z.color).setTitle(`${z.emoji} ${t(idioma, z.es, z.en)}`).setDescription(lineas.join('\n').slice(0, 4000));
    if (z.puerta) emb.setFooter({ text: t(idioma, `Atajo: escribe /${require('./puertas.js').PUERTAS[zona]?.es || zona} y Discord te enseña todo lo de aquí.`, `Shortcut: type /${z.puerta} and Discord shows you everything here.`) });
    const filas = [];
    // 2.3.0: la acción principal de cada función, a un clic (el desplegable sigue teniendo todas).
    const rapidas = [];
    for (const m of mods) {
        const a = (ACCIONES[m.id] || []).find((x) => e.abiertas.has(x[8] || 'base') && !x[7]);
        if (a) rapidas.push(new ButtonBuilder().setCustomId(`menu:a:${m.id}:${a[0]}:${userId}`).setEmoji(a[1]).setLabel(t(idioma, a[2], a[3]).slice(0, 80)).setStyle(ButtonStyle.Primary));
    }
    for (let i = 0; i < Math.min(10, rapidas.length); i += 5) filas.push(new ActionRowBuilder().addComponents(rapidas.slice(i, i + 5)));
    if (ops.length) filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`menu:sel:${userId}`).setPlaceholder(t(idioma, '¿Qué quieres hacer?', 'What do you want to do?')).addOptions(ops.slice(0, 25))));
    filas.push(filaZonas(userId, idioma, zona));
    return { embeds: [emb], components: filas.slice(-5), files: [], attachments: [] };
}

// Explicación corta de un módulo (o de todo, por zonas). La usa también el botón ❔ de los mensajes.
function vistaAyuda(idioma, cfg, modId = null, userId = '') {
    const m = modId ? C.modulo(modId) : null;
    const emb = new EmbedBuilder().setColor(m ? C.ZONAS[m.zona].color : '#a855f7');
    if (m) {
        emb.setTitle(`❔ ${m.emoji} ${t(idioma, m.es, m.en)}`).setDescription([t(idioma, m.frase.es, m.frase.en), '', ...t(idioma, m.pasos.es, m.pasos.en).map((l) => `• ${l}`)].join('\n'));
    } else {
        emb.setTitle(t(idioma, '❔ ¿Cómo funciona todo?', '❔ How does it all work?'))
            .setDescription(['jugar', 'mascotas', 'comunidad', 'musica', 'crecimiento'].map((z) => {
                const ms = C.MODULOS.filter((x) => x.zona === z && x.activo(cfg || {}));
                return ms.length ? `${C.ZONAS[z].emoji} **${t(idioma, C.ZONAS[z].es, C.ZONAS[z].en)}**: ${ms.map((x) => t(idioma, x.es, x.en)).join(' · ')}` : null;
            }).filter(Boolean).join('\n') + t(idioma, '\n\nElige una función abajo para ver cómo se usa, o mira el 🗺️ mapa.', '\n\nPick a feature below to see how to use it, or check the 🗺️ map.'));
    }
    const filas = [];
    const mods = C.activos(cfg || {}).filter((x) => x.zona !== 'staff');
    filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`menu:ay:${userId}`).setPlaceholder(t(idioma, 'Ver cómo funciona…', 'See how it works…'))
        .addOptions(mods.slice(0, 25).map((x) => ({ value: x.id, emoji: x.emoji, label: t(idioma, x.es, x.en), default: x.id === m?.id })))));
    const botones = [new ButtonBuilder().setCustomId(`menu:abrir:${userId}`).setEmoji('🏠').setLabel(t(idioma, 'Mi menú', 'My menu')).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`menu:mapa:${userId}`).setEmoji('🗺️').setLabel(t(idioma, 'Todo lo que hay', 'Everything')).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`ayu_no:${m?.id || 'general'}`).setEmoji('🤔').setLabel(t(idioma, 'No lo entiendo', 'I don’t get it')).setStyle(ButtonStyle.Secondary)];
    const web = require('./ayudaWeb.js').enlace(m?.id || null, idioma);
    if (web) botones.push(new ButtonBuilder().setURL(web).setEmoji('📖').setLabel(t(idioma, 'Guía en la web', 'Web guide')).setStyle(ButtonStyle.Link));
    filas.push(new ActionRowBuilder().addComponents(botones));
    return { embeds: [emb], components: filas, files: [], attachments: [] };
}

// ---------------------------------------------------------------------------
// Lanzar un comando de siempre desde un botón o un menú (lo usan las acciones de las zonas).
// ---------------------------------------------------------------------------
function simular(interaction, nombre, sub, ops = {}) {
    const val = (k) => (ops[k] === undefined ? null : ops[k]);
    const opciones = {
        getSubcommand: () => sub, getSubcommandGroup: () => null,
        getString: (k) => (val(k) === null ? null : String(val(k))), getInteger: (k) => (val(k) === null ? null : parseInt(val(k), 10)), getNumber: (k) => (val(k) === null ? null : Number(val(k))),
        getBoolean: (k) => (val(k) === null ? null : !!val(k)), getUser: (k) => (ops[k]?.user || ops[k] || null), getMember: (k) => (ops[`${k}_m`] || null),
        getChannel: () => null, getRole: () => null, getAttachment: () => null, getMentionable: () => null, getFocused: () => '', get: (k) => (val(k) === null ? null : { name: k, value: val(k) }), data: [],
    };
    return new Proxy(interaction, {
        get(obj, prop) {
            if (prop === 'options') return opciones;
            if (prop === 'commandName') return nombre;
            if (prop === 'isChatInputCommand') return () => true;
            if (prop === 'isButton' || prop === 'isStringSelectMenu' || prop === 'isUserSelectMenu' || prop === 'isMessageComponent' || prop === 'isAnySelectMenu') return () => false;
            const v = obj[prop];
            return typeof v === 'function' ? v.bind(obj) : v;
        },
    });
}
async function lanzar(interaction, client, cfg, idioma, mod, clave, extra = {}) {
    const a = accion(mod, clave);
    const m = C.modulo(mod);
    if (!a || !m) return interaction.reply({ content: '❌', flags: 64 });
    // 2.7.27: en pausa por los propietarios (utils/funciones.js): el aviso de mantenimiento, no «apagado».
    const F = require('./funciones.js');
    const fPausa = [F.deComando(a[4]), F.deModulo(m.id)].find((x) => x && !F.activa(x, interaction.guildId));
    if (fPausa) return interaction.reply({ content: F.textoPausa(fPausa, idioma), flags: 64 });
    if (!m.activo(cfg)) return interaction.reply({ content: t(idioma, `${m.emoji} **${m.es}** está apagado en este servidor.`, `${m.emoji} **${m.en}** is turned off on this server.`), flags: 64 });
    const [, , , , cmd, sub, ops, pide] = a;
    // Lo que falta (a quién, a dónde): se pregunta con un desplegable y se vuelve aquí.
    if (pide && !Object.keys(extra).length) {
        const fila = pide === 'miembro'
            ? new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`menu:p:${mod}:${clave}:${interaction.user.id}`).setPlaceholder(t(idioma, '¿A quién?', 'Who?')))
            : new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`menu:p:${mod}:${clave}:${interaction.user.id}`).setPlaceholder(t(idioma, '¿Cuál?', 'Which one?'))
                .addOptions(pide.valores().map(([v, es, en]) => ({ value: v, label: t(idioma, es, en).slice(0, 100) }))));
        return interaction.reply({ content: `${a[1]} **${t(idioma, a[2], a[3])}**`, components: [fila], flags: 64 });
    }
    const comando = require('./puertas.js').comandos().get(cmd);
    if (!comando) return interaction.reply({ content: '❌', flags: 64 });
    await require('./navegacion.js').envolverCon(interaction, m);
    return comando.execute(simular(interaction, cmd, sub, { ...ops, ...extra }), client, cfg);
}

// 4A: «🎰 Un juego fácil»: la tirada gratis si la tienes (no arriesgas nada); si no, la tragaperras con la apuesta
// más baja. Se apunta como hecho para la guía de los primeros pasos.
async function juegoFacil(interaction, client, cfg, idioma) {
    await ColeccionMascotas.updateOne({ guildId: interaction.guildId, userId: interaction.user.id }, { $addToSet: { etapasVistas: 'casinoProbado' } }, { upsert: true }).catch(() => {});
    const e = await estadoJugador(interaction.guildId, interaction.user.id, cfg);
    if (e.hoy?.casino?.listo) return lanzar(interaction, client, cfg, idioma, 'casino', 'diaria');
    await interaction.deferReply({ flags: 64 }).catch(() => {});
    const v = await require('./casinoLobby.js').mesa('tragaperras', { cfg, idioma, guildId: interaction.guildId, userId: interaction.user.id });
    return interaction.editReply({ ...v, content: t(idioma, '🎰 **La tragaperras, el juego más fácil:** elige cuánto apostar (empieza por la ficha más baja) y salen tres dibujos. Tres iguales = ganas. Vuelve a tu menú con /menu.', '🎰 **Slots, the easiest game:** pick how much to bet (start with the lowest chip) and three symbols come up. Three of a kind = you win. Go back to your menu with /menu.') });
}

// ---------------------------------------------------------------------------
// Botones y menús
// ---------------------------------------------------------------------------
async function manejar(interaction, client) {
    const id = interaction.customId || '';
    if (!id.startsWith('menu:')) return false;
    const { getConfigCached } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null) || {};
    const idioma = await idiomaInteraccion(interaction, cfg);
    // Por privado no hay oro ni mascotas: el menú es de cada servidor.
    if (!interaction.guildId) {
        await interaction.reply({ content: t(idioma, '🏠 Tu menú es de cada servidor: escribe **/menu** dentro de un servidor donde esté Sokyo.', '🏠 Your menu belongs to each server: type **/menu** inside a server that has Sokyo.'), flags: 64 }).catch(() => {});
        return true;
    }
    const partes = id.split(':');
    const tipo = partes[1]; const dueno = partes[partes.length - 1];
    const mio = !dueno || dueno === interaction.user.id;
    // En un mensaje ajeno (o sin dueño): se le abre lo suyo en privado.
    const responder = async (v) => (mio && interaction.message?.flags?.has?.(64) ? interaction.update(v) : interaction.reply({ ...v, flags: 64 }));
    // En tu propio menú (privado) todo se queda en el mismo mensaje; desde cualquier otro sitio, se abre uno privado.
    const enMiMenu = mio && interaction.message?.flags?.has?.(64);
    if (tipo === 'abrir') {
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        await interaction.editReply(await vistaMenu(interaction, cfg, idioma));
        return true;
    }
    if (tipo === 'hoy' && mio) {
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        const r = await hacerHoy(interaction, cfg, idioma, partes[2]);
        await interaction.editReply(await vistaMenu(interaction, cfg, idioma, { resultado: r.res }));
        if (r.carta) await interaction.followUp({ ...r.carta, flags: 64 }).catch(() => {});
        return true;
    }
    if (tipo === 'recm' && mio) {
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        const r = await hacerHoy(interaction, cfg, idioma, 'mascotas');
        await interaction.editReply(await vistaMascotas(interaction, cfg, idioma, { resultado: r.res }));
        return true;
    }
    if (tipo === 'z') {
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        await interaction.editReply(await vistaZona(interaction, cfg, idioma, partes[2]));
        return true;
    }
    if (tipo === 'mapa') { if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {}); await interaction.editReply(await require('./mapaJuego.js').vista(cfg, idioma, interaction.user.id)); return true; }
    // 4A: «➕ Más cosas» (el menú completo), «📖 Glosario» y «🎰 Un juego fácil» de los primeros pasos.
    if (tipo === 'mas') {
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        await interaction.editReply(await vistaMenu(interaction, cfg, idioma, { completo: true }));
        return true;
    }
    // Vuelta 5: «🏡 Casa de mascotas» (granja, casa, guardería y armario en pestañas).
    if (tipo === 'casa') {
        if (!mio) { await interaction.reply({ content: t(idioma, 'Esa casa es de otra persona. Abre la tuya con `/mascotas menu`.', 'That house belongs to someone else. Open yours with `/pets menu`.'), flags: 64 }); return true; }
        if (enMiMenu) await interaction.deferUpdate().catch(() => {}); else await interaction.deferReply({ flags: 64 }).catch(() => {});
        await interaction.editReply(await require('./casaMascotas.js').vista(interaction, idioma, partes[2]));
        return true;
    }
    if (tipo === 'glo') { await responder(require('./glosario.js').vista(idioma, interaction.user.id)); return true; }
    if (tipo === 'facil' && mio) { await juegoFacil(interaction, client, cfg, idioma); return true; }
    if (tipo === 'ayuda') { await responder(vistaAyuda(idioma, cfg, partes.length > 3 ? partes[2] : null, interaction.user.id)); return true; }
    if (tipo === 'ay') { await responder(vistaAyuda(idioma, cfg, interaction.values[0], interaction.user.id)); return true; }
    if (!mio) { await interaction.deferReply({ flags: 64 }).catch(() => {}); await interaction.editReply(await vistaMenu(interaction, cfg, idioma)); return true; }
    if (tipo === 'res') {
        await interaction.deferUpdate().catch(() => {});
        const on = await require('./resumenJugador.js').alternar(interaction.guildId, interaction.user.id);
        await interaction.editReply(await vistaMenu(interaction, cfg, idioma)).catch(() => {});
        await interaction.followUp({ content: on ? t(idioma, '🔔 Hecho: cada día (si tienes algo listo) te llegará un resumen por privado. Lo apagas aquí mismo.', '🔔 Done: every day (if you have something ready) you’ll get a summary by DM. Turn it off right here.') : t(idioma, '🔕 Resumen diario apagado.', '🔕 Daily summary turned off.'), flags: 64 }).catch(() => {});
        return true;
    }
    if (tipo === 'sel') { const [mod, clave] = interaction.values[0].split(':'); await lanzar(interaction, client, cfg, idioma, mod, clave); return true; }
    if (tipo === 'a') { await lanzar(interaction, client, cfg, idioma, partes[2], partes[3]); return true; }
    if (tipo === 'p') {
        const a = accion(partes[2], partes[3]);
        const pide = a?.[7];
        if (pide === 'miembro') {
            const u = interaction.users?.first(); const mm = interaction.members?.first() || await interaction.guild?.members.fetch(u?.id).catch(() => null);
            if (!u) { await interaction.reply({ content: '❌', flags: 64 }); return true; }
            await lanzar(interaction, client, cfg, idioma, partes[2], partes[3], { member: u, member_m: mm, rival: u, rival_m: mm });
        } else await lanzar(interaction, client, cfg, idioma, partes[2], partes[3], { [pide.opcion]: interaction.values[0] });
        return true;
    }
    return false;
}

// «🔓 Nuevo para ti: el casino y los cofres, tu granja y las expediciones.» Solo el nombre de cada cosa (lo que va en negrita).
function lineaNuevo(nuevas, idioma) {
    const nombres = nuevas.map((x) => {
        const txt = t(idioma, x.es, x.en);
        const n = (/\*\*(.+?)\*\*/.exec(txt)?.[1] || txt).replace(/[.:]+$/, '').trim();
        return n.charAt(0).toLocaleLowerCase(idioma) + n.slice(1);
    });
    // Con comas: los nombres ya llevan «y» («el casino y los cofres»).
    return `🔓 ${t(idioma, 'Nuevo para ti:', 'New for you:')} ${nombres.join(', ')}.`;
}
module.exports = { lineaNuevo, esInicial, pasosInicio, vistaInicial, juegoFacil, sinRepetidos, ACCIONES, estadoJugador, avisos, lineasHoy, botonesHoy, hacerHoy, recogibles, vistaMenu, vistaZona, vistaMascotas, vistaAyuda, simular, lanzar, manejar };
