// 🔄 Empezar de cero con las mascotas (2.7.26). Tres formas:
// · cada miembro a sí mismo: /mascotas menu → ⚙️ Ajustes → «Empezar de cero» (dos pasos), una vez cada 30 días;
// · el staff a UN miembro: panel (Mascotas de los miembros → Empezar de cero) o `/mascotas reiniciar usuario:@x`
//   (con «Gestionar servidor» o el área Comunidad del panel), confirmando con su nombre;
// · el staff a TODO el servidor («temporada nueva»): solo desde el panel, escribiendo el nombre del servidor.
// Solo se borra lo de las mascotas de ColeccionMascotas (CAMPOS): las mascotas (con sus niveles, cuidados y
// expediciones), equipada, huevos de la guardería, casa, armario, granja y la racha de cuidados. NO se tocan las
// cartas, el mazo, combates y rango (PerfilCombate), el mercado, el oro (Monedero/Usuario), casino, pase, logros,
// tickets, niveles ni la guardiana del servidor (Mascota, CuidadoMascota, CompaneroServidor). Los logros y los
// hitos del álbum ya premiados se quedan: así reiniciar no vuelve a dar premios.
// Antes de borrar se guarda una copia (models/CopiaMascotas.js, 7 días) y se puede deshacer; queda en el registro.
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits } = require('discord.js');
const crypto = require('crypto');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');
const CopiaMascotas = require('../models/CopiaMascotas.js');
const { t } = require('./i18n.js');

const DIA = 24 * 3600 * 1000;
const ESPERA_PROPIO_MS = 30 * DIA;  // un miembro puede empezar de cero una vez cada 30 días
const DESHACER_MS = 7 * DIA;        // y deshacerlo (él o el staff) durante 7 días
const COMBATE_RECIENTE_MS = 30 * 60 * 1000;

// Lo que se borra (y se guarda en la copia).
const CAMPOS = ['mascotas', 'equipada', 'huevos', 'criados', 'casa', 'armario', 'granja', 'oroGranja', 'racha', 'ultimoDiaCuidado', 'potencia'];
const VACIO = { mascotas: [], equipada: null, huevos: [], criados: 0, armario: [], oroGranja: 0, racha: 0, ultimoDiaCuidado: null };
const QUITAR = { casa: '', granja: '', potencia: '' };
// Solo quien tiene algo de mascotas (si no, no hay nada que reiniciar).
const CON_ALGO = [{ 'mascotas.0': { $exists: true } }, { 'huevos.0': { $exists: true } }, { 'armario.0': { $exists: true } }, { 'casa.muebles.0': { $exists: true } }, { 'granja.desde': { $ne: null, $exists: true } }];

const tieneAlgo = (col) => !!col && ((col.mascotas || []).length > 0 || (col.huevos || []).length > 0 || (col.armario || []).length > 0 || (col.casa?.muebles || []).length > 0 || !!col.granja?.desde);
const copiar = (col) => Object.fromEntries(CAMPOS.map((k) => [k, col?.[k] === undefined ? null : col[k]]));
const proximoPropio = (col) => (col?.reinicio?.ultimo ? new Date(new Date(col.reinicio.ultimo).getTime() + ESPERA_PROPIO_MS) : null);
const vigente = (copia, ahora = Date.now()) => !!copia && !copia.deshecha && new Date(copia.creada).getTime() + DESHACER_MS > ahora;

// Deshacer: junta lo de la copia con lo que haya conseguido después (no se pierde nada de lo nuevo).
// Pura (test/reinicioMascotas.test.js). Devuelve el $set para ColeccionMascotas.
function fusionar(antes = {}, ahora = {}, fecha = new Date()) {
    // La misma mascota en las dos (la ha vuelto a sacar): se queda la de antes con lo mejor de cada una.
    const nuevas = new Map((ahora.mascotas || []).map((m) => [m.id, m]));
    const viejas = (antes.mascotas || []).map((m) => {
        const n = nuevas.get(m.id);
        if (!n) return m;
        return { ...m, estrellas: Math.max(m.estrellas || 1, n.estrellas || 1), afinidad: Math.max(m.afinidad || 0, n.afinidad || 0), cuidados: Math.max(m.cuidados || 0, n.cuidados || 0) };
    });
    const ids = new Set(viejas.map((m) => m.id));
    const mascotas = [...viejas, ...(ahora.mascotas || []).filter((m) => !ids.has(m.id))];
    const uids = new Set((antes.huevos || []).map((h) => h.uid));
    const set = {
        mascotas,
        equipada: (antes.equipada && mascotas.some((m) => m.id === antes.equipada)) ? antes.equipada : (ahora.equipada || mascotas[0]?.id || null),
        huevos: [...(antes.huevos || []), ...(ahora.huevos || []).filter((h) => !uids.has(h.uid))],
        criados: Math.max(antes.criados || 0, ahora.criados || 0),
        armario: [...new Set([...(antes.armario || []), ...(ahora.armario || [])])],
        oroGranja: (antes.oroGranja || 0) + (ahora.oroGranja || 0),
        racha: Math.max(antes.racha || 0, ahora.racha || 0),
        ultimoDiaCuidado: [antes.ultimoDiaCuidado, ahora.ultimoDiaCuidado].filter(Boolean).sort().pop() || null,
    };
    // Casa: la de antes, con los muebles y papeles comprados después también.
    const conAlgo = (c) => !!c && Object.values(c).some((v) => v !== undefined && v !== null);
    if (conAlgo(antes.casa)) {
        set.casa = { ...antes.casa };
        for (const k of ['muebles', 'papeles']) if (antes.casa[k] || ahora.casa?.[k]) set.casa[k] = [...new Set([...(antes.casa[k] || []), ...(ahora.casa?.[k] || [])])];
    } else if (conAlgo(ahora.casa)) set.casa = ahora.casa;
    // La granja vuelve a producir desde ahora (no cobra el tiempo en que no había mascotas).
    if (ahora.granja?.desde) set.granja = ahora.granja; else if (antes.granja?.desde) set.granja = { desde: fecha };
    if (ahora.potencia?.valor) set.potencia = ahora.potencia; else if (antes.potencia?.valor) set.potencia = antes.potencia;
    return set;
}

// ¿Está en un combate con apuesta ahora mismo? (el oro está en juego: se espera a que acabe)
async function enCombate(guildId, userId) {
    const CombatePvP = require('../models/CombatePvP.js');
    return !!(await CombatePvP.exists({ guildId, estado: 'en_curso', $or: [{ a: userId }, { b: userId }], creado: { $gt: new Date(Date.now() - COMBATE_RECIENTE_MS) } }));
}

// Reinicia a una persona. `tipo`: 'propio' | 'admin' | 'servidor'. Devuelve { ok, copia, mascotas } o { fallo, cuando? }.
// fallo: 'nada' (no tiene mascotas) · 'espera' (ya lo hizo hace menos de 30 días; `cuando` = desde qué día puede) · 'combate'.
async function reiniciar(guildId, userId, { tipo = 'propio', porId = null, porNombre = '', lote = null } = {}) {
    if (await enCombate(guildId, userId)) return { fallo: 'combate' };
    const ahora = new Date();
    const filtro = { guildId, userId, $and: [{ $or: CON_ALGO }] };
    if (tipo === 'propio') filtro.$and.push({ $or: [{ 'reinicio.ultimo': null }, { 'reinicio.ultimo': { $exists: false } }, { 'reinicio.ultimo': { $lte: new Date(ahora.getTime() - ESPERA_PROPIO_MS) } }] });
    const set = { ...VACIO, ...(tipo === 'propio' ? { 'reinicio.ultimo': ahora } : {}) };
    // Atómico: lo que se borra es justo lo que se copia (si a la vez entra una mascota nueva, o se borra o se queda entera).
    const antes = await ColeccionMascotas.findOneAndUpdate(filtro, { $set: set, $unset: QUITAR }, { returnDocument: 'before' }).lean();
    if (!antes) {
        const col = await ColeccionMascotas.findOne({ guildId, userId }).lean();
        if (!tieneAlgo(col)) return { fallo: 'nada' };
        return { fallo: 'espera', cuando: proximoPropio(col) };
    }
    const datos = copiar(antes);
    const n = (antes.mascotas || []).length;
    try {
        const copia = await CopiaMascotas.create({ guildId, userId, tipo, lote, porId, porNombre: String(porNombre || '').slice(0, 100), mascotas: n, datos });
        return { ok: true, copia, mascotas: n, huevos: (antes.huevos || []).length };
    } catch (e) {
        // Sin copia no se borra nada: se deja como estaba.
        const vuelta = { ...Object.fromEntries(CAMPOS.filter((k) => datos[k] !== null).map((k) => [k, datos[k]])) };
        const fuera = Object.fromEntries(CAMPOS.filter((k) => datos[k] === null && QUITAR[k] !== undefined).map((k) => [k, '']));
        if (tipo === 'propio') vuelta['reinicio.ultimo'] = antes.reinicio?.ultimo || null;
        await ColeccionMascotas.updateOne({ guildId, userId }, { $set: vuelta, ...(Object.keys(fuera).length ? { $unset: fuera } : {}) }).catch(() => {});
        throw e;
    }
}

// Deshace una copia (la marca primero, así dos clics no la aplican dos veces). Devuelve { ok, copia } o { fallo }.
// fallo: 'noEsta' (no existe, ya se deshizo o han pasado los 7 días) · 'ajena' (no es tuya).
async function deshacer(guildId, copiaId, { porNombre = '', soloDe = null } = {}) {
    if (!/^[0-9a-f]{24}$/i.test(String(copiaId || ''))) return { fallo: 'noEsta' };
    const filtro = { _id: copiaId, guildId, deshecha: null, creada: { $gt: new Date(Date.now() - DESHACER_MS) } };
    if (soloDe) Object.assign(filtro, { userId: soloDe, tipo: 'propio' });
    const copia = await CopiaMascotas.findOneAndUpdate(filtro, { $set: { deshecha: new Date(), deshechaPor: String(porNombre || '').slice(0, 100) } }, { returnDocument: 'after' }).lean();
    if (!copia) {
        if (soloDe && await CopiaMascotas.exists({ _id: copiaId, guildId, deshecha: null, userId: { $ne: soloDe } })) return { fallo: 'ajena' };
        return { fallo: 'noEsta' };
    }
    try {
        // Sin pisar lo que entre a la vez (un cofre, un huevo): se escribe solo si las mascotas y los huevos siguen
        // como se leyeron; si no, se vuelve a leer y a juntar.
        let hecho = false;
        for (let intento = 0; intento < 5 && !hecho; intento++) {
            const ahora = await ColeccionMascotas.findOne({ guildId, userId: copia.userId }).lean();
            const set = fusionar(copia.datos || {}, ahora || {});
            if (!ahora) { await ColeccionMascotas.updateOne({ guildId, userId: copia.userId }, { $set: set }, { upsert: true }); hecho = true; break; }
            // Directo a la colección: Mongoose rellenaría el filtro con valores por defecto y nunca coincidiría.
            const guarda = { _id: ahora._id, mascotas: ahora.mascotas === undefined ? { $exists: false } : ahora.mascotas, huevos: ahora.huevos === undefined ? { $exists: false } : ahora.huevos };
            const r = await ColeccionMascotas.collection.updateOne(guarda, { $set: set });
            hecho = r.matchedCount > 0;
        }
        if (!hecho) throw new Error('La colección cambia sin parar: no se pudo deshacer');
    } catch (e) {
        await CopiaMascotas.updateOne({ _id: copia._id }, { $set: { deshecha: null, deshechaPor: null } }).catch(() => {});
        throw e;
    }
    return { ok: true, copia };
}

// Todo el servidor. Un reinicio de servidor a la vez, y no otro mientras el anterior se pueda deshacer.
const enMarcha = new Set();
async function reiniciarServidor(guildId, { porId = null, porNombre = '' } = {}) {
    if (enMarcha.has(guildId)) return { fallo: 'enMarcha' };
    const previo = await loteVigente(guildId);
    if (previo) return { fallo: 'yaHay', lote: previo };
    enMarcha.add(guildId);
    try {
        const lote = crypto.randomBytes(8).toString('hex');
        let personas = 0; let mascotas = 0; let saltados = 0;
        const uno = async (userId) => {
            const r = await reiniciar(guildId, userId, { tipo: 'servidor', porId, porNombre, lote }).catch((e) => { console.error('Reinicio de mascotas:', e.message); return { fallo: 'error' }; });
            if (r.ok) { personas++; mascotas += r.mascotas; } else if (r.fallo !== 'nada') saltados++;
        };
        // De 10 en 10 (en un servidor grande, uno a uno tardaría demasiado para el panel).
        const cursor = ColeccionMascotas.find({ guildId, $or: CON_ALGO }).select('userId').lean().cursor();
        let tanda = [];
        for await (const c of cursor) {
            tanda.push(c.userId);
            if (tanda.length >= 10) { await Promise.all(tanda.map(uno)); tanda = []; }
        }
        if (tanda.length) await Promise.all(tanda.map(uno));
        return { ok: true, lote, personas, mascotas, saltados };
    } finally { enMarcha.delete(guildId); }
}

// El último reinicio de servidor que aún se puede deshacer: { lote, fecha, personas, mascotas, porNombre, caduca } o null.
async function loteVigente(guildId) {
    const desde = new Date(Date.now() - DESHACER_MS);
    const r = await CopiaMascotas.aggregate([
        { $match: { guildId, tipo: 'servidor', deshecha: null, creada: { $gt: desde } } },
        { $group: { _id: '$lote', fecha: { $min: '$creada' }, personas: { $sum: 1 }, mascotas: { $sum: '$mascotas' }, porNombre: { $first: '$porNombre' } } },
        { $sort: { fecha: -1 } }, { $limit: 1 },
    ]);
    if (!r.length) return null;
    return { lote: r[0]._id, fecha: r[0].fecha, personas: r[0].personas, mascotas: r[0].mascotas, porNombre: r[0].porNombre, caduca: new Date(new Date(r[0].fecha).getTime() + DESHACER_MS) };
}

async function deshacerServidor(guildId, lote, { porNombre = '' } = {}) {
    const copias = await CopiaMascotas.find({ guildId, lote: String(lote || ''), tipo: 'servidor', deshecha: null, creada: { $gt: new Date(Date.now() - DESHACER_MS) } }).select('_id').lean();
    if (!copias.length) return { fallo: 'noEsta' };
    let personas = 0; let mascotas = 0;
    for (let i = 0; i < copias.length; i += 10) {
        await Promise.all(copias.slice(i, i + 10).map(async (c) => {
            const r = await deshacer(guildId, c._id, { porNombre }).catch(() => ({ fallo: 'error' }));
            if (r.ok) { personas++; mascotas += r.copia.mascotas || 0; }
        }));
    }
    return { ok: true, personas, mascotas };
}

// Copias de miembros (propias o del staff) que aún se pueden deshacer, las más nuevas primero.
async function copiasVigentes(guildId, { userId = null, tipos = ['propio', 'admin'], limite = 30 } = {}) {
    const f = { guildId, tipo: { $in: tipos }, deshecha: null, creada: { $gt: new Date(Date.now() - DESHACER_MS) } };
    if (userId) f.userId = userId;
    return CopiaMascotas.find(f).select('-datos').sort({ creada: -1 }).limit(limite).lean();
}

// Al registro del servidor (Registros del panel y el canal de logs).
async function apuntar(client, guildId, { accion, usuario, detalles, color = '#f59e0b' }) {
    try {
        const log = await require('../models/Log.js').create({ guildId, categoria: 'Comunidad', accion, usuario: usuario || 'Sokyo', detalles, color });
        if (client) require('./logsManager.js').enviarLogADiscord(client, log).catch(() => {});
    } catch (e) { console.error('Registro del reinicio de mascotas:', e.message); }
}

// ¿Puede reiniciar las mascotas de otra persona desde Discord? «Gestionar servidor» o el área Comunidad del panel.
async function puedeReiniciarOtros(interaction, cfg) {
    if (interaction.memberPermissions?.has?.(PermissionFlagsBits.ManageGuild)) return true;
    const miembro = interaction.member;
    if (!miembro?.roles?.cache || !miembro.permissions?.has) return false;
    try {
        const acceso = require('./accesoPanel.js');
        const { OWNER_IDS } = require('./propietarios.js');
        const c = await require('../models/AccesoPersona.js').findOne({ guildId: interaction.guildId, userId: interaction.user.id }).lean().catch(() => null);
        return !!acceso.calcularAcceso(acceso.datosMiembro(miembro, { ownerIds: OWNER_IDS }), cfg || {}, c).areas.comunidad;
    } catch { return false; }
}

// ===================== Discord =====================
const COLOR = '#f59e0b';
const fecha = (d) => `<t:${Math.floor(new Date(d).getTime() / 1000)}:D>`;
const boton = (id, emoji, es, en, idioma, estilo = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setEmoji(emoji).setLabel(t(idioma, es, en)).setStyle(estilo);
const volver = (userId, idioma) => boton(`menu:z:mascotas:${userId}`, '🐾', 'Mis mascotas', 'My pets', idioma);

const queSeBorra = (idioma, deQuien = 'tus') => t(idioma,
    `**Se borra:** 🐾 ${deQuien} mascotas (con sus niveles, apodos y cuidados) · 🥚 huevos y guardería · 🧺 granja · 🏠 casa y muebles · 👗 armario · 🧭 expediciones en curso (lo que traigan se pierde).`,
    `**Deleted:** 🐾 ${deQuien === 'tus' ? 'your' : 'their'} pets (with their levels, nicknames and care) · 🥚 eggs and nursery · 🧺 farm · 🏠 house and furniture · 👗 wardrobe · 🧭 expeditions on the way (what they bring is lost).`);
const queSeQueda = (idioma) => t(idioma,
    '**No se toca:** 🪙 el oro · 🃏 cartas y mazo · ⚔️ combates y rango · 🛒 mercado · 🎟️ pase, logros y regalos sin abrir · ⭐ niveles del servidor · 🛡️ la guardiana del servidor.',
    '**Not touched:** 🪙 gold · 🃏 cards and deck · ⚔️ battles and rank · 🛒 market · 🎟️ pass, achievements and unopened gifts · ⭐ server levels · 🛡️ the server guardian.');

// ⚙️ Ajustes de tus mascotas (desde /mascotas menu).
async function vistaAjustes(interaction, idioma) {
    const userId = interaction.user.id;
    const [col, copias] = await Promise.all([
        ColeccionMascotas.findOne({ guildId: interaction.guildId, userId }).select('mascotas huevos armario casa granja reinicio').lean(),
        copiasVigentes(interaction.guildId, { userId, tipos: ['propio'], limite: 1 }),
    ]);
    const propia = copias.find((c) => c.tipo === 'propio');
    const prox = proximoPropio(col);
    const puede = !prox || prox.getTime() <= Date.now();
    const lineas = [t(idioma, '🔄 **Empezar de cero**', '🔄 **Start over**'),
        t(idioma, 'Borra tus mascotas y todo lo suyo para volver a empezar como alguien nuevo. Tu oro, tus cartas y lo demás se quedan.', 'Deletes your pets and everything that goes with them so you can start again like someone new. Your gold, cards and the rest stay.'),
        t(idioma, `-# Se puede una vez cada 30 días y se puede deshacer durante 7 días.`, '-# You can do it once every 30 days and undo it for 7 days.')];
    if (!tieneAlgo(col)) lineas.push('', t(idioma, '🐾 Ahora mismo no tienes mascotas: no hay nada que borrar.', '🐾 You don’t have any pets right now: there’s nothing to delete.'));
    else if (!puede) lineas.push('', t(idioma, `⏳ Ya empezaste de cero hace poco. Podrás volver a hacerlo el ${fecha(prox)}.`, `⏳ You started over recently. You can do it again on ${fecha(prox)}.`));
    if (propia) lineas.push('', t(idioma, `↩️ **¿Te arrepientes?** Puedes recuperar ${propia.mascotas === 1 ? 'la mascota que tenías' : `las ${propia.mascotas} mascotas que tenías`} hasta el ${fecha(new Date(propia.creada).getTime() + DESHACER_MS)}.`, `↩️ **Changed your mind?** You can get back ${propia.mascotas === 1 ? 'the pet you had' : `the ${propia.mascotas} pets you had`} until ${fecha(new Date(propia.creada).getTime() + DESHACER_MS)}.`));
    const emb = new EmbedBuilder().setColor(COLOR).setTitle(t(idioma, '⚙️ Ajustes de tus mascotas', '⚙️ Your pet settings')).setDescription(lineas.join('\n'));
    const fila = new ActionRowBuilder();
    if (tieneAlgo(col) && puede) fila.addComponents(boton(`rmc:p1:${userId}`, '🔄', 'Empezar de cero…', 'Start over…', idioma, ButtonStyle.Danger));
    if (propia) fila.addComponents(boton(`rmc:des:${propia._id}:${userId}`, '↩️', 'Deshacer el reinicio', 'Undo the reset', idioma, ButtonStyle.Success));
    fila.addComponents(volver(userId, idioma));
    return { embeds: [emb], components: [fila], files: [], attachments: [] };
}

// Paso 2: «¿Seguro?» con lo que se borra y lo que no.
function vistaConfirmar(userId, idioma) {
    const emb = new EmbedBuilder().setColor('#ef4444').setTitle(t(idioma, '⚠️ ¿Seguro que quieres empezar de cero?', '⚠️ Are you sure you want to start over?'))
        .setDescription([queSeBorra(idioma), '', queSeQueda(idioma), '', t(idioma, '↩️ Tendrás **7 días** para deshacerlo desde aquí mismo. Después ya no se puede.', '↩️ You’ll have **7 days** to undo it from right here. After that it can’t be undone.')].join('\n'));
    const fila = new ActionRowBuilder().addComponents(
        boton(`rmc:si:${userId}`, '🔄', 'Sí, empezar de cero', 'Yes, start over', idioma, ButtonStyle.Danger),
        boton(`rmc:aj:${userId}`, '✖️', 'Cancelar', 'Cancel', idioma),
    );
    return { embeds: [emb], components: [fila], files: [], attachments: [] };
}

const textoFallo = (r, idioma) => ({
    nada: t(idioma, '🐾 No hay mascotas que borrar.', '🐾 There are no pets to delete.'),
    espera: t(idioma, `⏳ Solo se puede empezar de cero una vez cada 30 días.${r.cuando ? ` Podrás volver a hacerlo el ${fecha(r.cuando)}.` : ''}`, `⏳ You can only start over once every 30 days.${r.cuando ? ` You can do it again on ${fecha(r.cuando)}.` : ''}`),
    combate: t(idioma, '⚔️ Hay un combate en marcha: espera a que termine y vuelve a intentarlo.', '⚔️ There’s a battle going on: wait until it ends and try again.'),
    noEsta: t(idioma, '⌛ Ya no se puede deshacer: han pasado los 7 días o ya se deshizo.', '⌛ It can’t be undone anymore: the 7 days have passed or it was already undone.'),
    ajena: t(idioma, '🔒 Eso no es tuyo.', '🔒 That isn’t yours.'),
}[r.fallo] || t(idioma, '❌ No se pudo hacer. Inténtalo de nuevo.', '❌ It couldn’t be done. Try again.'));

// Lo que sale al pedir `/mascotas reiniciar usuario:@x` (el staff): confirmar con su nombre (ventana).
function vistaAdmin(objetivo, adminId, idioma, n) {
    const nombre = objetivo.displayName || objetivo.username;
    const emb = new EmbedBuilder().setColor('#ef4444').setTitle(t(idioma, `⚠️ Reiniciar las mascotas de ${nombre}`, `⚠️ Reset ${nombre}’s pets`))
        .setDescription([t(idioma, `Tiene **${n}** ${n === 1 ? 'mascota' : 'mascotas'}.`, `They have **${n}** pet${n === 1 ? '' : 's'}.`), '', queSeBorra(idioma, 'sus'), '', queSeQueda(idioma), '',
            t(idioma, `Para confirmar, pulsa el botón y escribe su nombre: **${nombre}**. Podrás deshacerlo durante 7 días (aquí o en el panel).`, `To confirm, press the button and type their name: **${nombre}**. You can undo it for 7 days (here or on the panel).`)].join('\n'));
    const fila = new ActionRowBuilder().addComponents(boton(`rmc:adm:${objetivo.id}:${adminId}`, '🔄', `Reiniciar a ${nombre}…`.slice(0, 80), `Reset ${nombre}…`.slice(0, 80), idioma, ButtonStyle.Danger));
    return { embeds: [emb], components: [fila] };
}

// `/mascotas reiniciar` (slash/petsReset.js).
async function comando(interaction, cfg, idioma) {
    const objetivo = interaction.options.getUser('user');
    if (!objetivo || objetivo.id === interaction.user.id) return interaction.reply({ ...(await vistaAjustes(interaction, idioma)), flags: 64 });
    if (!(await puedeReiniciarOtros(interaction, cfg))) {
        return interaction.reply({ content: t(idioma, '🔒 Para reiniciar las mascotas de otra persona hace falta el permiso **Gestionar servidor** o acceso a **Comunidad** en el panel. Las tuyas las puedes reiniciar sin @: `/mascotas reiniciar`.', '🔒 To reset someone else’s pets you need **Manage Server** or access to **Community** on the panel. You can reset your own without an @: `/pets reset`.'), flags: 64 });
    }
    if (objetivo.bot) return interaction.reply({ content: t(idioma, '🤖 Los bots no tienen mascotas.', '🤖 Bots don’t have pets.'), flags: 64 });
    const col = await ColeccionMascotas.findOne({ guildId: interaction.guildId, userId: objetivo.id }).select('mascotas huevos armario casa granja').lean();
    if (!tieneAlgo(col)) return interaction.reply({ content: t(idioma, `🐾 **${objetivo.displayName || objetivo.username}** no tiene mascotas aquí: no hay nada que reiniciar.`, `🐾 **${objetivo.displayName || objetivo.username}** has no pets here: there’s nothing to reset.`), flags: 64 });
    const miembro = interaction.options.getMember?.('user');
    return interaction.reply({ ...vistaAdmin({ id: objetivo.id, username: objetivo.username, displayName: miembro?.displayName || objetivo.globalName || objetivo.username }, interaction.user.id, idioma, (col.mascotas || []).length), flags: 64 });
}

async function manejar(interaction, client) {
    const id = interaction.customId || '';
    if (!id.startsWith('rmc:')) return false;
    const { getConfigCached } = require('./config.js');
    const cfg = (await getConfigCached(interaction.guildId).catch(() => null)) || {};
    const idioma = await require('./preferencias.js').idiomaInteraccion(interaction, cfg).catch(() => 'es');
    const partes = id.split(':');
    const tipo = partes[1]; const dueno = partes[partes.length - 1];
    if (!interaction.guildId) return true;
    if (dueno !== interaction.user.id) {
        await interaction.reply({ content: t(idioma, '🔒 Esto es de otra persona. Lo tuyo está en `/mascotas menu` → ⚙️ Ajustes.', '🔒 This belongs to someone else. Yours is in `/pets menu` → ⚙️ Settings.'), flags: 64 });
        return true;
    }
    const quien = interaction.member?.displayName || interaction.user.globalName || interaction.user.username;
    const actualizar = (v) => (interaction.message?.flags?.has?.(64) ? interaction.update(v) : interaction.reply({ ...v, flags: 64 }));

    if (tipo === 'aj') { await actualizar(await vistaAjustes(interaction, idioma)); return true; }
    if (tipo === 'p1') { await actualizar(vistaConfirmar(dueno, idioma)); return true; }
    if (tipo === 'si') {
        await interaction.deferUpdate().catch(() => {});
        const r = await reiniciar(interaction.guildId, dueno, { tipo: 'propio', porId: dueno, porNombre: quien });
        if (!r.ok) { await interaction.editReply({ content: textoFallo(r, idioma), embeds: [], components: [new ActionRowBuilder().addComponents(volver(dueno, idioma))] }); return true; }
        await apuntar(client, interaction.guildId, { accion: '🔄 Mascotas reiniciadas', usuario: quien, detalles: t(cfg, `<@${dueno}> ha empezado de cero con sus mascotas (${r.mascotas}). Se puede deshacer durante 7 días.`, `<@${dueno}> started over with their pets (${r.mascotas}). It can be undone for 7 days.`) });
        const emb = new EmbedBuilder().setColor('#22c55e').setTitle(t(idioma, '🌱 Empiezas de cero', '🌱 You’re starting over'))
            .setDescription([t(idioma, `${r.mascotas === 1 ? 'Se ha guardado tu mascota' : `Se han guardado tus ${r.mascotas} mascotas`} por si cambias de idea: puedes recuperarlas durante 7 días con el botón de abajo o en ⚙️ Ajustes.`, `${r.mascotas === 1 ? 'Your pet has' : `Your ${r.mascotas} pets have`} been saved in case you change your mind: you can get them back for 7 days with the button below or in ⚙️ Settings.`),
                '', t(idioma, '📦 Tu próxima mascota sale de un **cofre**: ábrelo desde 🐾 Mis mascotas.', '📦 Your next pet comes from a **chest**: open it from 🐾 My pets.')].join('\n'));
        await interaction.editReply({ content: '', embeds: [emb], components: [new ActionRowBuilder().addComponents(boton(`rmc:des:${r.copia._id}:${dueno}`, '↩️', 'Deshacer', 'Undo', idioma, ButtonStyle.Success), volver(dueno, idioma))] });
        return true;
    }
    if (tipo === 'des') {
        await interaction.deferUpdate().catch(() => {});
        const r = await deshacer(interaction.guildId, partes[2], { porNombre: quien, soloDe: dueno });
        if (!r.ok) { await interaction.editReply({ content: textoFallo(r, idioma), embeds: [], components: [new ActionRowBuilder().addComponents(volver(dueno, idioma))] }); return true; }
        await apuntar(client, interaction.guildId, { accion: '↩️ Reinicio de mascotas deshecho', usuario: quien, detalles: t(cfg, `<@${dueno}> ha recuperado sus mascotas (${r.copia.mascotas}).`, `<@${dueno}> got their pets back (${r.copia.mascotas}).`), color: '#22c55e' });
        await interaction.editReply({ content: '', embeds: [new EmbedBuilder().setColor('#22c55e').setTitle(t(idioma, '↩️ ¡Recuperadas!', '↩️ Back again!')).setDescription(t(idioma, r.copia.mascotas === 1 ? 'Tu mascota ha vuelto, con todo lo suyo.' : `Tus ${r.copia.mascotas} mascotas han vuelto, con todo lo suyo.`, r.copia.mascotas === 1 ? 'Your pet is back, with everything it had.' : `Your ${r.copia.mascotas} pets are back, with everything they had.`))], components: [new ActionRowBuilder().addComponents(volver(dueno, idioma))] });
        return true;
    }
    // Staff: rmc:adm:<objetivo>:<admin> (abre la ventana) · rmc:admv:<objetivo>:<admin> (ventana) · rmc:admd:<copia>:<admin> (deshacer).
    if (tipo === 'adm' || tipo === 'admv' || tipo === 'admd') {
        if (!(await puedeReiniciarOtros(interaction, cfg))) { await interaction.reply({ content: t(idioma, '🔒 Ya no tienes permiso para esto.', '🔒 You no longer have permission for this.'), flags: 64 }); return true; }
        if (tipo === 'adm') {
            // Sin pedir nada a Discord: la ventana tiene que abrirse en menos de 3 s.
            const m = interaction.guild?.members.cache.get(partes[2]);
            const nombre = m?.displayName || client.users.cache.get(partes[2])?.username || partes[2];
            const ventana = new ModalBuilder().setCustomId(`rmc:admv:${partes[2]}:${dueno}`).setTitle(t(idioma, 'Confirmar el reinicio', 'Confirm the reset').slice(0, 45))
                .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('nombre').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(100)
                    .setLabel(t(idioma, `Escribe su nombre: ${nombre}`, `Type their name: ${nombre}`).slice(0, 45)).setPlaceholder(nombre.slice(0, 100))));
            await interaction.showModal(ventana);
            return true;
        }
        if (tipo === 'admv') {
            const objetivoId = partes[2];
            const m = await interaction.guild?.members.fetch(objetivoId).catch(() => null);
            const u = m?.user || (await client.users.fetch(objetivoId).catch(() => null));
            const nombres = [m?.displayName, u?.globalName, u?.username].filter(Boolean).map((x) => x.trim().toLowerCase());
            const escrito = String(interaction.fields.getTextInputValue('nombre') || '').trim().toLowerCase();
            if (!nombres.includes(escrito)) { await interaction.reply({ content: t(idioma, '✋ El nombre no coincide: no se ha borrado nada.', '✋ The name doesn’t match: nothing was deleted.'), flags: 64 }); return true; }
            await interaction.deferReply({ flags: 64 });
            const nombre = m?.displayName || u?.username || objetivoId;
            const r = await reiniciar(interaction.guildId, objetivoId, { tipo: 'admin', porId: dueno, porNombre: quien });
            if (!r.ok) { await interaction.editReply({ content: textoFallo(r, idioma) }); return true; }
            await apuntar(client, interaction.guildId, { accion: '🔄 Mascotas de un miembro reiniciadas', usuario: quien, detalles: t(cfg, `${quien} ha reiniciado las mascotas de <@${objetivoId}> (${r.mascotas}). Se puede deshacer durante 7 días.`, `${quien} reset <@${objetivoId}>’s pets (${r.mascotas}). It can be undone for 7 days.`) });
            await interaction.editReply({ content: t(idioma, `✅ Mascotas de **${nombre}** reiniciadas (${r.mascotas}). ¿Te has equivocado? Puedes deshacerlo durante 7 días aquí o en el panel.`, `✅ **${nombre}**’s pets reset (${r.mascotas}). Made a mistake? You can undo it for 7 days here or on the panel.`),
                components: [new ActionRowBuilder().addComponents(boton(`rmc:admd:${r.copia._id}:${dueno}`, '↩️', 'Deshacer', 'Undo', idioma, ButtonStyle.Success))] });
            return true;
        }
        await interaction.deferUpdate().catch(() => {});
        const r = await deshacer(interaction.guildId, partes[2], { porNombre: quien });
        if (!r.ok) { await interaction.editReply({ content: textoFallo(r, idioma), components: [] }); return true; }
        await apuntar(client, interaction.guildId, { accion: '↩️ Reinicio de mascotas deshecho', usuario: quien, detalles: t(cfg, `${quien} ha devuelto a <@${r.copia.userId}> sus mascotas (${r.copia.mascotas}).`, `${quien} gave <@${r.copia.userId}> their pets back (${r.copia.mascotas}).`), color: '#22c55e' });
        await interaction.editReply({ content: t(idioma, `↩️ Hecho: <@${r.copia.userId}> vuelve a tener ${r.copia.mascotas === 1 ? 'su mascota' : `sus ${r.copia.mascotas} mascotas`}.`, `↩️ Done: <@${r.copia.userId}> has ${r.copia.mascotas === 1 ? 'their pet' : `their ${r.copia.mascotas} pets`} back.`), components: [] });
        return true;
    }
    return false;
}

module.exports = { CAMPOS, VACIO, ESPERA_PROPIO_MS, DESHACER_MS, tieneAlgo, fusionar, vigente, proximoPropio, reiniciar, deshacer, reiniciarServidor, deshacerServidor, loteVigente, copiasVigentes, apuntar, puedeReiniciarOtros, vistaAjustes, vistaConfirmar, comando, manejar };
