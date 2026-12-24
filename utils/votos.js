// Votos en top.gg (1.10.0). top.gg avisa de cada voto por un webhook
// (POST /api/topgg/voto, ver api/server.js) con la clave TOPGG_WEBHOOK_AUTH. Por cada
// voto: oro (1.30.0: en cada servidor con premios por votar donde esté; el doble en fin de semana) y, en cada servidor
// con «Crecimiento → Votos» activo donde esté quien vota, un rol temporal, XP y un
// mensaje de gracias. Con TOPGG_TOKEN, además, se publica en top.gg cuántos
// servidores tiene el bot (sale en la ficha y ayuda a subir en la lista).
const crypto = require('crypto');
const Voto = require('../models/Voto.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const RolTemporal = require('../models/RolTemporal.js');
const RecordatorioVoto = require('../models/RecordatorioVoto.js');
const { t } = require('./i18n.js');

const HORAS_ENTRE_VOTOS = 12; // lo que deja top.gg
const ORO_POR_VOTO = () => Math.max(0, parseInt(process.env.ORO_POR_VOTO, 10) || 300);

const urlVoto = (botId) => `https://top.gg/bot/${botId}/vote`;
const urlFicha = (botId) => `https://top.gg/bot/${botId}`;
const webhookConfigurado = () => !!process.env.TOPGG_WEBHOOK_AUTH;

// ¿La cabecera Authorization del webhook es la nuestra? (tiempo constante)
function autorizacionValida(cabecera) {
    const esperada = process.env.TOPGG_WEBHOOK_AUTH || '';
    if (!esperada || typeof cabecera !== 'string') return false;
    const a = crypto.createHash('sha256').update(cabecera).digest();
    const b = crypto.createHash('sha256').update(esperada).digest();
    return crypto.timingSafeEqual(a, b);
}

// Valida el cuerpo del webhook de top.gg. Devuelve { userId, finde, prueba } o null.
function leerVoto(cuerpo) {
    const b = cuerpo || {};
    const userId = String(b.user || '');
    if (!/^\d{17,20}$/.test(userId)) return null;
    return { userId, finde: b.isWeekend === true, prueba: b.type === 'test' };
}

// Último voto y cuándo puede volver a votar.
async function estadoVoto(userId) {
    const ultimo = await Voto.findOne({ userId }).sort({ fecha: -1 }).lean();
    const proximo = ultimo ? new Date(ultimo.fecha.getTime() + HORAS_ENTRE_VOTOS * 3600 * 1000) : null;
    return { ultimo, proximo: proximo && proximo > new Date() ? proximo : null, total: await Voto.countDocuments({ userId }) };
}

function rellenar(plantilla, datos) {
    return String(plantilla || '')
        .replaceAll('{mention}', `<@${datos.userId}>`)
        .replaceAll('{user}', datos.nombre)
        .replaceAll('{gold}', datos.oro.toLocaleString('es-ES'))
        .replaceAll('{extra}', datos.extra)
        .replaceAll('{next}', `<t:${Math.floor(datos.proximo.getTime() / 1000)}:R>`)
        .replaceAll('{server}', datos.servidor);
}

// 2.0.0: lo que da CADA voto, en CADA servidor con Sokyo donde juega quien vota (no hace falta
// que el servidor active nada): oro (el doble en fin de semana), un cofre básico gratis con el
// primer voto del día y un cofre épico cada 7 días seguidos votando, y XP del pase.
const premioVoto = ({ oro, primeroDelDia, racha }) => ({
    oro,
    cofre: primeroDelDia ? 'cofre_basico' : null,
    epico: primeroDelDia && racha > 0 && racha % 7 === 0 ? 'cofre_epico' : null,
});
const diaUTC = (d) => Math.floor(new Date(d).getTime() / 86400000);
// Días seguidos (UTC) con al menos un voto, contando hoy.
async function rachaVotos(userId, ahora = new Date()) {
    const votos = await Voto.find({ userId, fecha: { $gt: new Date(ahora.getTime() - 60 * 86400000) } }).select('fecha').lean();
    const dias = new Set(votos.map((v) => diaUTC(v.fecha)));
    let n = 0;
    for (let d = diaUTC(ahora); dias.has(d); d--) n++;
    return n;
}
// Servidores donde juega (tiene oro, nivel o mascotas) y donde sigue: ahí van los premios.
async function servidoresDe(client, userId) {
    const [a, b, c] = await Promise.all([
        require('../models/Monedero.js').find({ discordId: userId }).select('guildId').lean().catch(() => []),
        require('../models/ActividadUsuario.js').find({ userId }).select('guildId').lean().catch(() => []),
        require('../models/ColeccionMascotas.js').find({ userId }).select('guildId').lean().catch(() => []),
    ]);
    const ids = [...new Set([...a, ...b, ...c].map((x) => x.guildId).filter((g) => g && client.guilds.cache.has(g)))];
    const out = [];
    for (const id of ids.slice(0, 50)) {
        const member = await client.guilds.cache.get(id).members.fetch(userId).catch(() => null);
        if (member && !member.user.bot) out.push(member);
    }
    return out;
}
async function premioBase(member, premio) {
    const guildId = member.guild.id;
    if (premio.oro > 0) await require('./economia.js').en(guildId).darOro(member.id, premio.oro).catch((e) => console.error('Votos · oro:', e.message));
    const inc = {};
    if (premio.cofre) inc[`tickets.${premio.cofre}`] = 1;
    if (premio.epico) inc[`tickets.${premio.epico}`] = (inc[`tickets.${premio.epico}`] || 0) + 1;
    if (Object.keys(inc).length) await require('../models/ColeccionMascotas.js').updateOne({ guildId, userId: member.id }, { $inc: inc }, { upsert: true }).catch(() => {});
    await require('./pase.js').registrar(guildId, member.id, [['voto', 1]], { logros: false }).catch(() => {});
}

// Extras de un servidor con «Crecimiento → Votos» activo: oro de más, rol temporal, XP y gracias en su canal.
async function premiarEnServidor(client, cfg, userId, oro, proximo) {
    const v = cfg.crecimiento?.votos;
    const guild = client.guilds.cache.get(cfg.guildId);
    if (!v?.activo || !guild) return false;
    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member || member.user.bot) return false;

    const extras = [];
    // El oro base del voto ya lo da premioBase; aquí solo el extra de este servidor (con tope).
    const oroExtra = require('./limites.js').topeOro('crecimiento.votos.oroExtra', v.oroExtra);
    if (oroExtra > 0) await require('./economia.js').en(guild.id).darOro(userId, oroExtra).catch((e) => console.error('Votos · oro:', e.message));
    // El rol se comprueba también ahora: si alguien le añadió permisos de staff, no se da.
    const rolVoto = v.rolId ? guild.roles.cache.get(v.rolId) : null;
    if (rolVoto && require('./permisos.js').errorRolPeligroso(rolVoto)) {
        console.error(`Votos · ${guild.id}: el rol ${rolVoto.id} tiene permisos de staff, no se reparte.`);
    } else if (rolVoto) {
        const ok = await member.roles.add(v.rolId, 'Ha votado por el bot en top.gg').then(() => true).catch(() => false);
        if (ok) {
            const horas = Math.max(1, Math.min(168, v.horasRol || 12));
            await RolTemporal.findOneAndUpdate(
                { guildId: guild.id, userId, roleId: v.rolId },
                { $set: { expiraEn: new Date(Date.now() + horas * 3600 * 1000) } },
                { upsert: true },
            );
            extras.push(t(cfg, `el rol **${guild.roles.cache.get(v.rolId).name}** ${horas} h`, `the **${guild.roles.cache.get(v.rolId).name}** role for ${horas} h`));
        }
    }
    if (v.xp > 0 && cfg.nivelesActivo) {
        const canal = v.canalId ? guild.channels.cache.get(v.canalId) : null;
        await require('./niveles.js').aplicarXp(guild, member, v.xp, cfg, canal).catch((e) => console.error('Votos · XP:', e.message));
        extras.push(`${v.xp} XP`);
    }
    if (v.canalId) {
        const canal = guild.channels.cache.get(v.canalId);
        if (canal?.isTextBased()) {
            const extra = extras.length ? t(cfg, ` y ${extras.join(' y ')}`, ` and ${extras.join(' and ')}`) : '';
            const texto = rellenar(v.mensaje, { userId, nombre: member.displayName, oro: oro + oroExtra, extra, proximo, servidor: guild.name });
            await canal.send({ content: texto.slice(0, 2000), allowedMentions: { users: v.mencionar === false ? [] : [userId] } }).catch(() => {});
        }
    }
    return true;
}

// CAL-0058: dos avisos de top.gg a la vez (reintento mientras el primero aún trabaja) pasaban los dos el «¿ya votó?»
// antes de que ninguno lo apuntara, y se pagaba dos veces. Los votos de la misma persona van en fila (la API y el bot
// son el mismo proceso): el segundo ya ve el voto apuntado y sale como «repetido».
const enFila = new Map();
function procesarVoto(client, datos) {
    const k = String(datos?.userId || '');
    const antes = enFila.get(k) || Promise.resolve();
    const este = antes.catch(() => {}).then(() => procesarVotoYa(client, datos));
    const cola = este.catch(() => {});
    enFila.set(k, cola);
    cola.then(() => { if (enFila.get(k) === cola) enFila.delete(k); });
    return este;
}

// Un voto que llega de top.gg. Devuelve qué se hizo (para el registro y los tests).
async function procesarVotoYa(client, { userId, finde, prueba }) {
    if (prueba) return { estado: 'prueba' };
    // top.gg reintenta el webhook si tardamos: un voto de la misma persona en las
    // últimas horas es el mismo (no se puede votar más de una vez cada 12 h).
    const hace = new Date(Date.now() - (HORAS_ENTRE_VOTOS - 1) * 3600 * 1000);
    if (await Voto.exists({ userId, fecha: { $gt: hace } })) return { estado: 'repetido' };

    const oro = ORO_POR_VOTO() * (finde ? 2 : 1);
    const ahora = new Date();
    const primeroDelDia = !(await Voto.exists({ userId, fecha: { $gte: new Date(diaUTC(ahora) * 86400000) } }));
    await Voto.create({ userId, finde, oro });
    const racha = await rachaVotos(userId, ahora);
    const premio = premioVoto({ oro, primeroDelDia, racha });

    const proximo = new Date(Date.now() + HORAS_ENTRE_VOTOS * 3600 * 1000);
    const miembros = await servidoresDe(client, userId).catch(() => []);
    for (const m of miembros) await premioBase(m, premio).catch((e) => console.error('Votos · premio:', e.message));
    // Los extras de «Crecimiento → Votos» (rol, XP, gracias): en cada servidor que los tenga donde sea miembro,
    // aunque aún no haya jugado allí (premiarEnServidor comprueba que es miembro).
    const cfgs = await ServidorConfig.find({ 'crecimiento.votos.activo': true });
    let servidores = 0;
    for (const cfg of cfgs) {
        if (await premiarEnServidor(client, cfg, userId, oro, proximo).catch((e) => { console.error('Votos · servidor:', e.message); return false; })) servidores++;
    }
    // Gracias por privado con lo que ha ganado (solo si juega en algún servidor).
    if (miembros.length) await agradecer(client, userId, premio, racha, miembros.length).catch(() => {});
    // Liga Sokyo: cada voto suma puntos a los servidores de la Liga donde esté quien vota.
    await require('./liga.js').alVotar(client, userId).catch((e) => console.error('Votos · Liga:', e.message));
    // «Recordarme votar»: el aviso sale cuando se pueda volver a votar.
    await RecordatorioVoto.updateOne({ userId, activo: true }, { $set: { proximoAviso: proximo } }).catch(() => {});
    return { estado: 'ok', oro, servidores, premiados: miembros.length, racha, premio };
}

async function agradecer(client, userId, premio, racha, n) {
    // Respeta «no quiero privados del bot» (/preferencias → avisos).
    const pref = await require('../models/PreferenciasMiembro.js').findOne({ userId }).lean().catch(() => null);
    if (pref?.dms?.anuncios === false) return;
    const user = await client.users.fetch(userId).catch(() => null);
    if (!user) return;
    const idioma = await require('./preferencias.js').idiomaMiembro(userId, {}).catch(() => 'en');
    const cosas = [`🪙 **${premio.oro}**`];
    if (premio.cofre) cosas.push(t(idioma, '📦 un **cofre básico** gratis', '📦 a free **basic chest**'));
    if (premio.epico) cosas.push(t(idioma, '💜 un **cofre épico** por tu racha', '💜 an **epic chest** for your streak'));
    const donde = n === 1 ? t(idioma, 'en tu servidor', 'on your server') : t(idioma, `en cada uno de tus ${n} servidores`, `on each of your ${n} servers`);
    const siguiente = 7 - (racha % 7 || 7);
    await user.send(t(idioma,
        `🗳️ **¡Gracias por votar!** Has ganado ${cosas.join(' + ')} ${donde}. Racha: **${racha} ${racha === 1 ? 'día' : 'días'}**${siguiente ? ` · cofre épico en ${siguiente} ${siguiente === 1 ? 'día' : 'días'}` : ''}.\n-# Abre los cofres con \`/jugar pase\`. Puedes volver a votar en 12 h.`,
        `🗳️ **Thanks for voting!** You got ${cosas.join(' + ')} ${donde}. Streak: **${racha} day${racha === 1 ? '' : 's'}**${siguiente ? ` · epic chest in ${siguiente} day${siguiente === 1 ? '' : 's'}` : ''}.\n-# Open the chests with \`/games pass\`. You can vote again in 12 h.`)).catch(() => {});
}

// /votar recordar: activa o quita el aviso. Si ya puede votar, el primero sale enseguida.
async function ponerRecordatorio(userId, activo) {
    if (!activo) { await RecordatorioVoto.deleteOne({ userId }); return false; }
    const { proximo } = await estadoVoto(userId);
    await RecordatorioVoto.updateOne({ userId }, { $set: { activo: true, proximoAviso: proximo || null } }, { upsert: true });
    return true;
}
const tieneRecordatorio = async (userId) => !!(await RecordatorioVoto.exists({ userId, activo: true }));

// Programador: privado a quien pidió que le recordaran votar y ya puede.
async function avisarRecordatorios(client) {
    if (!client.user) return;
    const vencidos = await RecordatorioVoto.find({ activo: true, proximoAviso: { $ne: null, $lte: new Date() } }).limit(100);
    const { idiomaMiembro } = require('./preferencias.js');
    for (const r of vencidos) {
     if (!require('./funciones.js').activa('votos', r.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        // Se marca antes de enviar: nunca se manda dos veces el mismo aviso.
        const ok = await RecordatorioVoto.updateOne({ _id: r._id, proximoAviso: r.proximoAviso }, { $set: { proximoAviso: null } });
        if (!ok.modifiedCount) continue;
        const user = await client.users.fetch(r.userId).catch(() => null);
        if (!user) continue;
        const idioma = await idiomaMiembro(r.userId, {}).catch(() => 'en');
        await user.send(t(idioma,
            `🗳️ ¡Ya puedes volver a votar por Sokyo y ganar oro! ${urlVoto(client.user.id)}
-# Para no recibir más avisos: \`/votar recordar:no\``,
            `🗳️ You can vote for Sokyo again and earn gold! ${urlVoto(client.user.id)}
-# To stop these reminders: \`/vote remind:no\``)).catch(() => {});
        await new Promise((res) => setTimeout(res, 250));
    }
}

// Publica en top.gg el número de servidores (si hay TOPGG_TOKEN).
async function publicarEstadisticas(client) {
    const token = process.env.TOPGG_TOKEN;
    if (!token || !client.user) return false;
    const r = await fetch(`https://top.gg/api/bots/${client.user.id}/stats`, {
        method: 'POST',
        headers: { Authorization: token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ server_count: client.guilds.cache.size }),
        signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`top.gg respondió ${r.status}`);
    return true;
}

// Para el panel: votos de los miembros de este servidor en los últimos 30 días.
async function resumenServidor(guild) {
    const hace = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const votos = await Voto.find({ fecha: { $gt: hace } }).sort({ fecha: -1 }).limit(2000).select('userId fecha').lean();
    const aqui = votos.filter((v) => guild.members.cache.has(v.userId));
    const porPersona = new Map();
    for (const v of aqui) porPersona.set(v.userId, (porPersona.get(v.userId) || 0) + 1);
    const top = [...porPersona.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([id, n]) => { const m = guild.members.cache.get(id); return { userId: id, nombre: m?.displayName || id, avatar: m?.user.displayAvatarURL({ size: 64 }) || null, votos: n }; });
    return { total30d: aqui.length, top };
}

module.exports = {
    HORAS_ENTRE_VOTOS, ORO_POR_VOTO, premioVoto, rachaVotos, urlVoto, urlFicha, webhookConfigurado,
    autorizacionValida, leerVoto, estadoVoto, rellenar, procesarVoto, publicarEstadisticas, resumenServidor,
    ponerRecordatorio, tieneRecordatorio, avisarRecordatorios,
};
