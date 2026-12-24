// Programa de referidos (1.10.0). Cada persona tiene un código (/referidos). Quien
// añade Sokyo a su servidor puede canjearlo (/referidos canjear) en sus primeros días;
// si a los 7 días el bot sigue allí y el servidor tiene gente, quien lo recomendó gana
// 7 días de Premium para el servidor que eligió (o oro, si ese servidor ya paga una
// suscripción o tiene Premium de por vida). Lo comprueba el programador cada hora.
// 2.6.3 (CAL-0009): para que no se pueda ganar Premium con servidores de relleno, solo cuentan las PERSONAS (no los
// bots) con una cuenta de Discord de al menos 30 días, el dueño del servidor nuevo también tiene que tener una cuenta
// de 30 días o más, y como mucho 2 premios de Premium al mes por persona (los demás, oro).
const crypto = require('crypto');
const { PermissionsBitField, SnowflakeUtil } = require('discord.js');
const Referido = require('../models/Referido.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const { t } = require('./i18n.js');

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I
const DIAS_ESPERA = 7;          // días que tiene que quedarse el bot
const DIAS_CANJE = 14;          // días desde que entra el bot para poder canjear
const MIEMBROS_MIN = 10;        // gente mínima en el servidor nuevo
const DIAS_PARA_CUMPLIR = 30;   // si en 30 días no llega a la gente mínima, se anula
const DIAS_PREMIUM = 7;
const ORO_EN_VEZ = 2000;        // si el servidor elegido ya tiene Premium que no caduca
const MAX_PREMIOS_30D = 10;
const MAX_PREMIUM_30D = 2;      // de esos, como mucho 2 con días de Premium (los demás, oro)
const DIAS_CUENTA = 30;         // antigüedad mínima de las cuentas que cuentan (y la del dueño)

const DIA = 24 * 3600 * 1000;
const PREMIO_PREMIUM = /^\d+ días Premium/; // así empieza `premio` cuando se dieron días de Premium

// Cuándo se creó una cuenta de Discord (va dentro de su id). null si el id no es de Discord.
function creadaEn(id) {
    if (!/^\d{15,22}$/.test(String(id || ''))) return null;
    try { return Number(SnowflakeUtil.timestampFrom(String(id))); } catch { return null; }
}
// ¿La cuenta tiene menos de DIAS_CUENTA días? (un id que no es de Discord no se da por nuevo)
function cuentaNueva(id, ahora = Date.now()) {
    const t = creadaEn(id);
    return t != null && ahora - t < DIAS_CUENTA * DIA;
}
// Miembros que cuentan (pura): personas, no bots, con la cuenta de al menos DIAS_CUENTA días y que no
// contaron ya para otro premio del mismo referidor (`usadas`, CAL-0140). Devuelve sus ids.
function idsValidos(miembros, ahora = Date.now(), usadas = null) {
    const ids = [];
    for (const m of miembros) {
        const u = m?.user || m;
        if (!u || u.bot) continue;
        const creada = u.createdTimestamp ?? creadaEn(u.id);
        if (creada == null || ahora - creada < DIAS_CUENTA * DIA) continue;
        if (usadas?.has(String(u.id))) continue;
        ids.push(String(u.id));
    }
    return ids;
}
const contarValidos = (miembros, ahora = Date.now(), usadas = null) => idsValidos(miembros, ahora, usadas).length;
// Los miembros del servidor que cuentan (ids). Primero con lo que hay en memoria; si no llegan, se pide la lista a Discord.
async function miembrosValidos(guild, ahora = Date.now(), usadas = null) {
    let ids = idsValidos(guild.members.cache.values(), ahora, usadas);
    if (ids.length >= MIEMBROS_MIN || guild.members.cache.size >= (guild.memberCount || 0)) return ids;
    const todos = await guild.members.fetch().catch(() => null);
    if (todos) ids = idsValidos(todos.values(), ahora, usadas);
    return ids;
}
// CAL-0140: las cuentas que ya contaron (miembros y dueño) en los premios de este referidor de los últimos 90 días.
// Así las mismas cuentas secundarias no valen para montar un servidor de relleno tras otro.
const DIAS_CUENTAS_USADAS = 90;
async function cuentasUsadas(referidorId, ahora = Date.now()) {
    const antes = await Referido.find({ tipo: 'canje', referidorId, estado: 'premiado', resueltoEn: { $gt: new Date(ahora - DIAS_CUENTAS_USADAS * DIA) } }).select('cuentas').lean();
    return new Set(antes.flatMap((c) => c.cuentas || []));
}
// CAL-0079: dónde se da el oro del premio. En un servidor donde el referidor ESTÁ: primero el que eligió con
// `/referidos destino`, luego el recomendado. Si no está en ninguno, null (se le dice que elija su servidor).
async function servidorParaOro(destino, guild, userId) {
    for (const g of [destino, guild]) {
        if (!g) continue;
        const m = g.members?.cache?.get(userId) || await g.members?.fetch?.(userId)?.catch?.(() => null);
        if (m) return g;
    }
    return null;
}
const normalizarCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

function generarCodigo(bytes = crypto.randomBytes(6)) {
    return [...bytes].map((b) => ALFABETO[b % ALFABETO.length]).join('');
}

// El código de una persona (lo crea la primera vez).
async function miCodigo(userId) {
    const hay = await Referido.findOne({ tipo: 'codigo', referidorId: userId });
    if (hay) return hay;
    for (let i = 0; i < 5; i++) {
        try { return await Referido.create({ tipo: 'codigo', codigo: generarCodigo(), referidorId: userId }); }
        catch (e) { if (e.code !== 11000) throw e; } // código repetido: otro
    }
    throw new Error('No se pudo crear el código');
}

async function fijarDestino(userId, guildId) {
    const doc = await miCodigo(userId);
    doc.destinoGuildId = guildId;
    await doc.save();
    return doc;
}

// Reglas del canje (pura, la prueban los tests). Devuelve el motivo del rechazo o null.
function errorCanje({ codigoDoc, guild, member, yaCanjeado, ahora = Date.now() }) {
    if (!codigoDoc) return 'no_existe';
    if (!member?.permissions?.has(PermissionsBitField.Flags.ManageGuild)) return 'sin_permiso';
    if (codigoDoc.referidorId === member.id || codigoDoc.referidorId === guild.ownerId) return 'propio';
    if (codigoDoc.destinoGuildId && codigoDoc.destinoGuildId === guild.id) return 'mismo_servidor';
    if (yaCanjeado) return 'ya_canjeado';
    const entro = guild.joinedTimestamp || (guild.joinedAt ? guild.joinedAt.getTime() : 0);
    if (!entro || ahora - entro > DIAS_CANJE * DIA) return 'tarde';
    if (cuentaNueva(guild.ownerId, ahora)) return 'cuenta_nueva';
    return null;
}

const TEXTOS_ERROR = {
    no_existe: ['Ese código no existe. Revisa que esté bien escrito.', 'That code doesn’t exist. Check it’s typed correctly.'],
    sin_permiso: ['Solo quien puede «Gestionar servidor» puede canjear un código aquí.', 'Only someone with “Manage Server” can redeem a code here.'],
    propio: ['No puedes canjear tu propio código (ni el del dueño del servidor).', 'You can’t redeem your own code (or the server owner’s).'],
    mismo_servidor: ['Ese código ya da sus premios a este mismo servidor.', 'That code already gives its rewards to this same server.'],
    ya_canjeado: ['Este servidor ya canjeó un código.', 'This server has already redeemed a code.'],
    tarde: [`Solo se puede canjear en los ${DIAS_CANJE} primeros días desde que entra el bot.`, `You can only redeem within the first ${DIAS_CANJE} days after the bot joins.`],
    cuenta_nueva: [`La cuenta de Discord del dueño de este servidor tiene menos de ${DIAS_CUENTA} días: aquí no se puede canjear un código.`, `The Discord account of this server’s owner is less than ${DIAS_CUENTA} days old: a code can’t be redeemed here.`],
};
const textoError = (cfg, clave) => t(cfg, ...(TEXTOS_ERROR[clave] || ['No se pudo canjear.', 'Couldn’t redeem it.']));

async function canjear(guild, member, codigo) {
    const codigoDoc = await Referido.findOne({ tipo: 'codigo', codigo: normalizarCodigo(codigo) }).lean();
    const yaCanjeado = !!(await Referido.exists({ tipo: 'canje', guildId: guild.id }));
    const err = errorCanje({ codigoDoc, guild, member, yaCanjeado });
    if (err) return { error: err };
    try {
        await Referido.create({ tipo: 'canje', codigo: codigoDoc.codigo, referidorId: codigoDoc.referidorId, guildId: guild.id, canjeadoPor: member.id, estado: 'pendiente' });
    } catch (e) {
        if (e.code === 11000) return { error: 'ya_canjeado' };
        throw e;
    }
    return { ok: true, referidorId: codigoDoc.referidorId };
}

// Suma días de Premium a un servidor. No toca suscripciones de Stripe ni Premium de por
// vida (devuelve false: entonces se da oro). Si ya tiene Premium con fecha, la alarga.
async function sumarDiasPremium(guildId, dias) {
    const billing = require('./billing.js');
    const cfg = await ServidorConfig.findOne({ guildId });
    const activo = billing.premiumActivo(cfg);
    if (activo && (cfg.stripeSubscriptionId || !cfg.premiumHasta)) return false;
    const desde = activo && cfg.premiumHasta ? cfg.premiumHasta.getTime() : Date.now();
    // De una vez y solo si nada cambió mientras tanto (p. ej. un pago que llega a la vez): si no, se da oro. Sin
    // suscripción guardada: si no, el aviso tardío de una ya cancelada le quitaría estos días.
    const hecho = await billing.activarPlan(guildId, {
        plan: activo && cfg.plan !== 'free' ? cfg.plan : 'pro',
        premiumHasta: new Date(desde + dias * DIA),
        stripeSubscriptionId: null,
        ...(cfg ? { soloSi: { plan: cfg.plan, premiumHasta: cfg.premiumHasta || null, stripeSubscriptionId: cfg.stripeSubscriptionId || null } } : {}),
    });
    return hecho !== false;
}

async function avisar(client, userId, es, en) {
    const user = await client.users.fetch(userId).catch(() => null);
    if (!user) return;
    const { idiomaMiembro } = require('./preferencias.js');
    const idioma = await idiomaMiembro(userId, {}).catch(() => 'en');
    await user.send(t(idioma, es, en)).catch(() => {});
}

// Programador: resuelve los canjes que ya han esperado sus 7 días.
let ultimaPasada = 0;
async function barrerReferidos(client, { forzar = false } = {}) {
    if (!forzar && Date.now() - ultimaPasada < 55 * 60 * 1000) return;
    ultimaPasada = Date.now();
    const ahora = Date.now();
    const pendientes = await Referido.find({ tipo: 'canje', estado: 'pendiente', fecha: { $lte: new Date(ahora - DIAS_ESPERA * DIA) } }).limit(200);
    for (const c of pendientes) {
     if (!require('./funciones.js').activa('referidos', c.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        try {
            const anular = (motivo) => Referido.updateOne({ _id: c._id, estado: 'pendiente' }, { $set: { estado: 'anulado', motivo, resueltoEn: new Date() } });
            const guild = client.guilds.cache.get(c.guildId);
            if (!guild) { await anular('El bot ya no está en el servidor'); continue; }
            // 2.6.3: el dueño (que puede haber cambiado desde el canje) tiene que tener una cuenta con su antigüedad.
            if (cuentaNueva(guild.ownerId, ahora)) { await anular(`La cuenta del dueño tiene menos de ${DIAS_CUENTA} días`); continue; }
            // 2.6.3: solo cuentan personas (no bots) con cuentas de al menos DIAS_CUENTA días. CAL-0140: y que no
            // contaron ya en otro premio de este referidor; el dueño tampoco puede ser una de esas cuentas.
            const usadas = await cuentasUsadas(c.referidorId, ahora);
            if (usadas.has(String(guild.ownerId))) { await anular('El dueño ya contó en otro servidor recomendado por la misma persona'); continue; }
            const validos = (guild.memberCount || 0) < MIEMBROS_MIN ? [] : await miembrosValidos(guild, ahora, usadas);
            if (validos.length < MIEMBROS_MIN) {
                if (ahora - c.fecha.getTime() > DIAS_PARA_CUMPLIR * DIA) await anular(`No llegó a ${MIEMBROS_MIN} personas con cuentas de ${DIAS_CUENTA}+ días (que no contaran ya en otro servidor recomendado)`);
                continue;
            }
            const hace30 = new Date(ahora - 30 * DIA);
            const premiados = await Referido.countDocuments({ tipo: 'canje', referidorId: c.referidorId, estado: 'premiado', resueltoEn: { $gt: hace30 } });
            if (premiados >= MAX_PREMIOS_30D) { await anular('Límite de premios del mes'); continue; }
            const conPremium = await Referido.countDocuments({ tipo: 'canje', referidorId: c.referidorId, estado: 'premiado', resueltoEn: { $gt: hace30 }, premio: PREMIO_PREMIUM });

            // Se reserva antes de premiar: así nunca se premia dos veces.
            const reservado = await Referido.findOneAndUpdate({ _id: c._id, estado: 'pendiente' }, { $set: { estado: 'premiado', resueltoEn: new Date(), cuentas: [String(guild.ownerId), ...validos].slice(0, 1000) } });
            if (!reservado) continue;
            const codigo = await Referido.findOne({ tipo: 'codigo', codigo: c.codigo }).lean();
            const destino = codigo?.destinoGuildId && client.guilds.cache.get(codigo.destinoGuildId);
            const topePremium = conPremium >= MAX_PREMIUM_30D;
            let premio;
            // CAL-0079: el oro, en un servidor donde está (el suyo elegido o el recomendado).
            const darOro = async () => {
                const g = await servidorParaOro(destino, guild, c.referidorId);
                if (g) await require('./economia.js').en(g.id).darOro(c.referidorId, ORO_EN_VEZ);
                return g;
            };
            const sinServidor = [`No estás en **${guild.name}** ni en un servidor tuyo elegido con \`/referidos destino\`, así que esta vez no hay oro que darte. Elige tu servidor para la próxima.`,
                `You’re not in **${guild.name}** or in one of your servers picked with \`/referrals destination\`, so there’s no gold to give you this time. Pick your server for next time.`];
            if (topePremium) {
                // Ya ganó sus días de Premium de este mes: oro.
                const g = await darOro();
                premio = g ? `${ORO_EN_VEZ} oro en ${g.name} (tope de Premium del mes)` : 'nada: no está en el servidor (tope de Premium del mes)';
                await avisar(client, c.referidorId,
                    `🎉 **${guild.name}** sigue con Sokyo gracias a tu recomendación. Este mes ya has ganado ${MAX_PREMIUM_30D} veces días de Premium (el máximo)${g ? `, así que te llevas **${ORO_EN_VEZ} de oro** para usar en **${g.name}**.` : `. ${sinServidor[0]}`}`,
                    `🎉 **${guild.name}** is still using Sokyo thanks to your referral. You’ve already earned Premium days ${MAX_PREMIUM_30D} times this month (the maximum)${g ? `, so you get **${ORO_EN_VEZ} gold** to spend in **${g.name}**.` : `. ${sinServidor[1]}`}`);
            } else if (destino && await sumarDiasPremium(destino.id, DIAS_PREMIUM)) {
                premio = `${DIAS_PREMIUM} días Premium en ${destino.name}`;
                await avisar(client, c.referidorId,
                    `🎉 **${guild.name}** sigue con Sokyo gracias a tu recomendación: **${destino.name}** tiene ${DIAS_PREMIUM} días más de Premium.`,
                    `🎉 **${guild.name}** is still using Sokyo thanks to your referral: **${destino.name}** got ${DIAS_PREMIUM} more days of Premium.`);
            } else {
                // 1.30.0: el oro es de cada servidor: se da donde está (CAL-0079).
                const g = await darOro();
                premio = g ? `${ORO_EN_VEZ} oro en ${g.name}` : 'nada: no está en el servidor';
                await avisar(client, c.referidorId,
                    g ? `🎉 **${guild.name}** sigue con Sokyo gracias a tu recomendación: te llevas **${ORO_EN_VEZ} de oro** para usar en **${g.name}**. (Elige con \`/referidos destino\` un servidor tuyo para ganar días de Premium.)` : `🎉 **${guild.name}** sigue con Sokyo gracias a tu recomendación. ${sinServidor[0]}`,
                    g ? `🎉 **${guild.name}** is still using Sokyo thanks to your referral: you get **${ORO_EN_VEZ} gold** to spend in **${g.name}**. (Pick one of your servers with \`/referrals destination\` to earn Premium days.)` : `🎉 **${guild.name}** is still using Sokyo thanks to your referral. ${sinServidor[1]}`);
            }
            await Referido.updateOne({ _id: c._id }, { $set: { premio } });
        } catch (e) { console.error('Referidos:', e.message); }
    }
}

async function resumen(userId) {
    const codigo = await miCodigo(userId);
    const canjes = await Referido.find({ tipo: 'canje', referidorId: userId }).lean();
    const cuenta = (e) => canjes.filter((c) => c.estado === e).length;
    return { codigo: codigo.codigo, destinoGuildId: codigo.destinoGuildId, pendientes: cuenta('pendiente'), premiados: cuenta('premiado'), anulados: cuenta('anulado') };
}

module.exports = {
    DIAS_ESPERA, DIAS_CANJE, MIEMBROS_MIN, DIAS_PREMIUM, ORO_EN_VEZ, MAX_PREMIOS_30D, MAX_PREMIUM_30D, DIAS_CUENTA,
    creadaEn, cuentaNueva, idsValidos, contarValidos, miembrosValidos, cuentasUsadas, servidorParaOro, DIAS_CUENTAS_USADAS,
    generarCodigo, normalizarCodigo, miCodigo, fijarDestino, errorCanje, textoError, canjear, sumarDiasPremium, barrerReferidos, resumen,
};
