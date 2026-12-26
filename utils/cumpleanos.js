// Cumpleaños: cada uno guarda su día (sin el año) con /cumple o en «Mi cuenta», y
// vale en todos los servidores con Sokyo. A la hora elegida (UTC), cada servidor
// con los cumpleaños activados felicita a los miembros que cumplen hoy, les da el
// rol del día (si hay uno; se quita solo a las 24 h) y el regalo de oro o XP.
const Cumpleanos = require('../models/Cumpleanos.js');
const RolTemporal = require('../models/RolTemporal.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const { t } = require('./i18n.js');

const MESES = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // febrero con el 29: se celebra el 28 los años normales
const MAX_FELICITADOS = 15; // más de esto en un día: un solo mensaje con todos

const fechaValida = (dia, mes) => Number.isInteger(dia) && Number.isInteger(mes) && mes >= 1 && mes <= 12 && dia >= 1 && dia <= DIAS_MES[mes - 1];
const textoFecha = (dia, mes, idioma) => (t(idioma, 'es', 'en') === 'es' ? `${dia} de ${MESES.es[mes - 1]}` : `${MESES.en[mes - 1]} ${dia}`);
const esBisiesto = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// 2.0.0: la fecha se puede corregir el mismo día que se pone; después, solo cada 180 días.
// Antes, cambiarla a «hoy» cada día daba el regalo de oro a diario. Borrarla no reinicia la espera.
const DIA_MS = 86400000;
const CAMBIO_LIBRE_MS = DIA_MS;
const ESPERA_CAMBIO_MS = 180 * DIA_MS;
function puedeCambiar(doc, dia, mes, ahora = Date.now()) {
    if (!doc || !doc.fijadoEn) return { ok: true };
    if (doc.dia === dia && doc.mes === mes) return { ok: true };
    const desde = ahora - new Date(doc.fijadoEn).getTime();
    if (desde < CAMBIO_LIBRE_MS || desde >= ESPERA_CAMBIO_MS) return { ok: true };
    return { ok: false, motivo: 'espera', hasta: new Date(new Date(doc.fijadoEn).getTime() + ESPERA_CAMBIO_MS) };
}
async function guardarCumple(userId, dia, mes) {
    dia = parseInt(dia, 10); mes = parseInt(mes, 10);
    if (!fechaValida(dia, mes)) return { ok: false, error: 'fecha' };
    const doc = await Cumpleanos.findOne({ userId }).lean();
    const p = puedeCambiar(doc, dia, mes);
    if (!p.ok) return p;
    const nuevo = !doc || !doc.fijadoEn || Date.now() - new Date(doc.fijadoEn).getTime() >= ESPERA_CAMBIO_MS;
    await Cumpleanos.findOneAndUpdate({ userId }, { $set: { dia, mes, ...(nuevo ? { fijadoEn: new Date() } : {}) } }, { upsert: true });
    return { ok: true, dia, mes };
}
const borrarCumple = (userId) => Cumpleanos.updateOne({ userId }, { $set: { dia: null, mes: null } });

// ¿Puede llevarse el regalo de este servidor? Uno al año como mucho (apunta la fecha si sí).
async function apuntarPremio(userId, guildId, ahora = new Date()) {
    const r = await Cumpleanos.updateOne(
        { userId, $or: [{ [`premios.${guildId}`]: { $exists: false } }, { [`premios.${guildId}`]: { $lte: new Date(ahora.getTime() - 300 * DIA_MS) } }] },
        { $set: { [`premios.${guildId}`]: ahora } },
    ).catch(() => null);
    return !!r?.modifiedCount;
}
const cumpleDe = (userId) => Cumpleanos.findOne({ userId }).lean();

// Días que faltan para el próximo cumpleaños (0 = hoy), en UTC.
function diasHasta(dia, mes, hoy = new Date()) {
    const y = hoy.getUTCFullYear();
    const base = Date.UTC(y, hoy.getUTCMonth(), hoy.getUTCDate());
    const fecha = (anio) => Date.UTC(anio, mes - 1, mes === 2 && dia === 29 && !esBisiesto(anio) ? 28 : dia);
    let f = fecha(y);
    if (f < base) f = fecha(y + 1);
    return Math.round((f - base) / 86400000);
}

// Quién cumple hoy (UTC): los del 29 de febrero, el 28 en los años normales.
async function cumplenHoy(hoy = new Date()) {
    const dia = hoy.getUTCDate();
    const mes = hoy.getUTCMonth() + 1;
    const filtros = [{ dia, mes }];
    if (mes === 2 && dia === 28 && !esBisiesto(hoy.getUTCFullYear())) filtros.push({ dia: 29, mes: 2 });
    return Cumpleanos.find({ $or: filtros }).lean();
}

// Miembros del servidor de una lista de ids (de 100 en 100, como pide Discord).
async function miembrosDe(guild, ids) {
    const out = new Map();
    for (let i = 0; i < ids.length; i += 100) {
        const lote = ids.slice(i, i + 100);
        try {
            const col = await guild.members.fetch({ user: lote });
            col.forEach((m) => out.set(m.id, m));
        } catch {
            lote.forEach((id) => { const m = guild.members.cache.get(id); if (m) out.set(id, m); });
        }
    }
    return out;
}

// Los próximos cumpleaños de los miembros de un servidor (para /cumple lista y el panel).
// Se parte de la lista de miembros del servidor (no de todos los cumpleaños guardados).
const LISTA_COMPLETA = 20000; // en servidores más grandes, con los miembros que ya conoce el bot
async function proximos(guild, limite = 10) {
    if (guild.members.cache.size < guild.memberCount && guild.memberCount <= LISTA_COMPLETA) await guild.members.fetch().catch(() => {});
    const ids = [...guild.members.cache.keys()];
    const todos = [];
    for (let i = 0; i < ids.length; i += 5000) {
        todos.push(...await Cumpleanos.find({ userId: { $in: ids.slice(i, i + 5000) }, dia: { $ne: null } }).select('userId dia mes').lean());
    }
    const miembros = guild.members.cache;
    return todos
        .filter((c) => miembros.has(c.userId) && !miembros.get(c.userId).user.bot)
        .map((c) => ({ ...c, faltan: diasHasta(c.dia, c.mes), member: miembros.get(c.userId) }))
        .sort((a, b) => a.faltan - b.faltan)
        .slice(0, limite);
}

function rellenar(plantilla, member, guild) {
    return String(plantilla || '')
        .replace(/{mention}/g, () => `<@${member.id}>`)
        .replace(/{user}/g, () => member.displayName || member.user.username)
        .replace(/{server}/g, () => guild.name);
}

// Felicita a quien cumple hoy en un servidor. `cfg` es la configuración entera.
async function felicitarServidor(client, guild, cfg, cumpleaneros) {
    const c = cfg.cumpleanos;
    const canal = c.canalId ? guild.channels.cache.get(c.canalId) : null;
    if (!canal || !canal.isTextBased()) return 0;
    const miembros = [...(await miembrosDe(guild, cumpleaneros.map((x) => x.userId))).values()].filter((m) => !m.user.bot);
    if (!miembros.length) return 0;

    const plantilla = c.mensaje || t(cfg, '🎂 ¡Feliz cumpleaños, {mention}!', '🎂 Happy birthday {mention}!');
    const regalo = [c.oro > 0 ? `🪙 ${c.oro}` : '', c.xp > 0 && cfg.nivelesActivo ? `✨ ${c.xp} XP` : ''].filter(Boolean).join(' · ');
    const lineaRegalo = regalo ? t(cfg, `\n🎁 Regalo de cumpleaños: ${regalo}`, `\n🎁 Birthday gift: ${regalo}`) : '';
    if (miembros.length <= MAX_FELICITADOS) {
        for (const m of miembros) {
            await canal.send({ content: `${rellenar(plantilla, m, guild)}${lineaRegalo}`.slice(0, 2000), allowedMentions: { users: [m.id] } }).catch(() => {});
        }
    } else {
        const lista = miembros.map((m) => `<@${m.id}>`).join(' ');
        await canal.send({ content: t(cfg, `🎂 ¡Hoy es el cumpleaños de ${miembros.length} miembros! Felicidades a ${lista} 🎉${lineaRegalo}`, `🎂 It’s ${miembros.length} members’ birthday today! Happy birthday ${lista} 🎉${lineaRegalo}`).slice(0, 2000), allowedMentions: { parse: [] } }).catch(() => {});
    }

    const rol = c.rolId ? guild.roles.cache.get(c.rolId) : null;
    // Nunca un rol con permisos de staff (CAL-0029): cualquiera puede poner su cumpleaños.
    const rolSeguro = rol && !rol.managed && !require('./permisos.js').errorRolPeligroso(rol);
    const { darRecompensa } = require('./dinamicas.js');
    for (const m of miembros) {
        if (rolSeguro) {
            const ok = await m.roles.add(rol, t(cfg, 'Cumpleaños', 'Birthday')).then(() => true).catch(() => false);
            if (ok) await RolTemporal.create({ guildId: guild.id, userId: m.id, roleId: rol.id, expiraEn: new Date(Date.now() + 24 * 3600 * 1000) }).catch(() => {});
        }
        if ((c.oro > 0 || (c.xp > 0 && cfg.nivelesActivo)) && await apuntarPremio(m.id, guild.id)) {
            await darRecompensa(guild, m, { oro: require('./limites.js').topeOro('cumpleanos.oro', c.oro), xp: cfg.nivelesActivo ? c.xp : 0 }, cfg, canal).catch(() => {});
        }
    }
    return miembros.length;
}

// Barrido del programador: una vez al día por servidor, a partir de su hora (UTC).
async function barrerCumpleanos(client) {
    const ahora = new Date();
    const hoy = ahora.toISOString().slice(0, 10);
    const cfgs = await ServidorConfig.find({ 'cumpleanos.activo': true, 'cumpleanos.lastDia': { $ne: hoy } }).lean();
    if (!cfgs.length) return;
    let cumpleaneros = null;
    for (const cfg of cfgs) {
     if (!require('./funciones.js').activa('cumpleanos', cfg.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        if (ahora.getUTCHours() < (cfg.cumpleanos.hora ?? 9)) continue;
        const guild = client.guilds.cache.get(cfg.guildId);
        if (!guild) continue;
        // Primero se apunta el día: si algo falla a medias, no se felicita dos veces.
        const r = await ServidorConfig.updateOne({ guildId: cfg.guildId, 'cumpleanos.lastDia': { $ne: hoy } }, { $set: { 'cumpleanos.lastDia': hoy } });
        if (!r.modifiedCount) continue;
        if (!cumpleaneros) cumpleaneros = await cumplenHoy(ahora);
        if (!cumpleaneros.length) continue;
        try { await felicitarServidor(client, guild, cfg, cumpleaneros); } catch (e) { console.error(`Cumpleaños ${cfg.guildId}:`, e.message); }
    }
}

// 2.9.4: la respuesta al guardar (la usan /cumple guardar y la ventana del botón «Cambiar mi cumpleaños»).
function textoGuardado(r, idioma, servidorSinFelicitar = false) {
    const { t } = require('./i18n.js');
    if (!r.ok && r.motivo === 'espera') return t(idioma, `⏳ Ya pusiste tu cumpleaños. Para que nadie se lo cambie cada día para cobrar el regalo, se puede cambiar de nuevo <t:${Math.floor(r.hasta.getTime() / 1000)}:R>. Si te equivocaste, pide al staff que te ayude.`, `⏳ You already set your birthday. So nobody changes it every day to collect the gift, you can change it again <t:${Math.floor(r.hasta.getTime() / 1000)}:R>. If you made a mistake, ask the staff for help.`);
    if (!r.ok) return t(idioma, '❌ Esa fecha no existe. Revisa el día y el mes.', '❌ That date doesn’t exist. Check the day and month.');
    const aviso = servidorSinFelicitar
        ? t(idioma, '\n-# Este servidor aún no tiene las felicitaciones activadas; los que sí, te felicitarán.', '\n-# This server hasn’t turned on birthday wishes yet; the ones that have will congratulate you.')
        : '';
    return t(idioma, `🎂 Apuntado: tu cumpleaños es el **${textoFecha(r.dia, r.mes, 'es')}**. Vale en todos los servidores con Sokyo.${aviso}`, `🎂 Saved: your birthday is **${textoFecha(r.dia, r.mes, 'en')}**. It works on every server with Sokyo.${aviso}`);
}

// Botón «Guardar/Cambiar mi cumpleaños» (cump_poner) y su ventana (cump_modal: día y mes).
function filaCumple(idioma, tiene) {
    const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
    const { t } = require('./i18n.js');
    return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('cump_poner').setStyle(tiene ? ButtonStyle.Secondary : ButtonStyle.Primary).setEmoji('🎂')
        .setLabel(tiene ? t(idioma, 'Cambiar mi cumpleaños', 'Change my birthday') : t(idioma, 'Guardar mi cumpleaños', 'Save my birthday')));
}
async function manejarBoton(interaction) {
    const { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
    const { t } = require('./i18n.js');
    const { getConfigCached } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = interaction.guildId ? await getConfigCached(interaction.guildId).catch(() => null) : null;
    const idioma = await idiomaInteraccion(interaction, cfg);
    if (interaction.isButton() && interaction.customId === 'cump_poner') {
        const mio = await cumpleDe(interaction.user.id);
        // Si aún no se puede cambiar, se dice ya (antes de rellenar la ventana para nada).
        const p = puedeCambiar(mio, 0, 0);
        if (mio?.dia && !p.ok) { await interaction.reply({ content: textoGuardado(p, idioma), flags: 64 }); return true; }
        const campo = (id, et, ej, valor) => {
            const c = new TextInputBuilder().setCustomId(id).setLabel(et).setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(2).setPlaceholder(ej);
            if (valor) c.setValue(String(valor));
            return new ActionRowBuilder().addComponents(c);
        };
        await interaction.showModal(new ModalBuilder().setCustomId('cump_modal').setTitle(t(idioma, '🎂 Tu cumpleaños', '🎂 Your birthday')).addComponents(
            campo('dia', t(idioma, 'Día (1-31)', 'Day (1-31)'), '14', mio?.dia),
            campo('mes', t(idioma, 'Mes (1-12)', 'Month (1-12)'), '3', mio?.mes)));
        return true;
    }
    if (interaction.isModalSubmit() && interaction.customId === 'cump_modal') {
        const dia = parseInt(interaction.fields.getTextInputValue('dia'), 10);
        const mes = parseInt(interaction.fields.getTextInputValue('mes'), 10);
        const r = Number.isInteger(dia) && Number.isInteger(mes) ? await guardarCumple(interaction.user.id, dia, mes) : { ok: false };
        await interaction.reply({ content: textoGuardado(r, idioma, interaction.guildId && !cfg?.cumpleanos?.activo), flags: 64 });
        return true;
    }
    return false;
}

module.exports = { textoGuardado, filaCumple, manejarBoton, puedeCambiar, apuntarPremio, guardarCumple, borrarCumple, cumpleDe, proximos, diasHasta, cumplenHoy, felicitarServidor, barrerCumpleanos, fechaValida, textoFecha, rellenar };
