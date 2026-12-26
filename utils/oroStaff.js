// 2.9.11: el staff puede dar o quitar oro a un miembro desde el panel (Juegos y economía → «Dar o quitar oro»).
// Es una herramienta del staff de cada servidor, no un premio de Pro: el oro sigue siendo virtual y de ese servidor.
//   · Como mucho MAX_VEZ (10.000) cada vez, para dar y para quitar.
//   · Quitar nunca deja el saldo por debajo de 0: quita lo que haya y lo dice.
//   · Freno por servidor: MAX_HORA cambios por hora (en memoria; se reinicia con el bot).
//   · Nadie se cambia el oro a sí mismo (salvo los propietarios del bot).
//   · Cada cambio se apunta (quién, a quién, cuánto, motivo, saldo antes y después) en el registro del servidor
//     (Registros del panel y el canal de logs) y, si se quiere, se avisa al miembro por privado.
// Ruta: POST /api/config/:guildId/economia/oro (api/routes/experiencia.js), área «comunidad», función «economia».
const Monedero = require('../models/Monedero.js');
const economia = require('./economia.js');
const { t } = require('./i18n.js');
const { cifra, cuantos } = require('./numeros.js');

const MAX_VEZ = 10000;
const MAX_HORA = 30;
const HORA_MS = 60 * 60 * 1000;
const MAX_MOTIVO = 200;

// ---- Freno por servidor (ventana deslizante de una hora)
const usos = new Map(); // guildId → [marcas de tiempo]
function vigentes(guildId, ahora = Date.now()) {
    const l = (usos.get(guildId) || []).filter((x) => ahora - x < HORA_MS);
    if (l.length) usos.set(guildId, l); else usos.delete(guildId);
    return l;
}
// ¿Se puede hacer otro cambio ahora? { ok, quedan, esperaMin }.
function freno(guildId, ahora = Date.now()) {
    const l = vigentes(guildId, ahora);
    if (l.length < MAX_HORA) return { ok: true, quedan: MAX_HORA - l.length };
    return { ok: false, quedan: 0, esperaMin: Math.max(1, Math.ceil((HORA_MS - (ahora - l[0])) / 60000)) };
}
function apuntarUso(guildId, ahora = Date.now()) { const l = vigentes(guildId, ahora); l.push(ahora); usos.set(guildId, l); }
function quitarUso(guildId, marca) {
    const l = usos.get(guildId) || [];
    const i = l.lastIndexOf(marca);
    if (i >= 0) l.splice(i, 1);
}
const reiniciarFreno = () => usos.clear(); // para los tests

// Comprueba lo que llega del panel. Devuelve { ok, userId, cantidad, tipo, motivo, aviso } o { ok:false, codigo }.
function validar(b = {}) {
    const userId = String(b.userId || '');
    if (!/^\d{17,20}$/.test(userId)) return { ok: false, codigo: 'miembro' };
    const tipo = b.tipo === 'quitar' ? 'quitar' : b.tipo === 'dar' ? 'dar' : null;
    if (!tipo) return { ok: false, codigo: 'tipo' };
    const n = Number(b.cantidad);
    if (!Number.isInteger(n) || n < 1 || n > MAX_VEZ) return { ok: false, codigo: 'cantidad' };
    const motivo = String(b.motivo || '').replace(/\s+/g, ' ').trim().slice(0, MAX_MOTIVO);
    return { ok: true, userId, cantidad: n, tipo, motivo, aviso: b.aviso !== false };
}

// Cambia el saldo de forma atómica. Devuelve { antes, despues, cambio } (cambio: lo que de verdad se dio o quitó).
async function cambiarSaldo(guildId, userId, tipo, cantidad) {
    await economia.en(guildId).obtenerUsuario(userId); // crea el monedero si no lo tiene
    if (tipo === 'dar') {
        const u = await Monedero.findOneAndUpdate({ guildId, discordId: userId }, { $inc: { balance: cantidad } }, { returnDocument: 'after' });
        return { antes: u.balance - cantidad, despues: u.balance, cambio: cantidad };
    }
    // Quitar: nunca por debajo de 0 (lo calcula la propia BD, así dos cambios a la vez no se pisan).
    const u = await Monedero.findOneAndUpdate(
        { guildId, discordId: userId },
        [{ $set: { balance: { $max: [0, { $subtract: [{ $ifNull: ['$balance', 0] }, cantidad] }] } } }],
        { returnDocument: 'before', updatePipeline: true },
    );
    const antes = Math.max(0, u?.balance || 0);
    const despues = Math.max(0, antes - cantidad);
    return { antes, despues, cambio: antes - despues };
}

// Texto del registro (en el idioma del servidor).
function textoRegistro(cfg, { porNombre, userId, tipo, cambio, pedido, antes, despues, motivo }) {
    const oro = (n) => `${cifra(n, cfg)} ${t(cfg, 'de oro', 'gold')}`; // el emoji ya va en el título
    const partes = [
        tipo === 'dar'
            ? t(cfg, `${porNombre} ha dado ${oro(cambio)} a <@${userId}> desde el panel.`, `${porNombre} gave ${oro(cambio)} to <@${userId}> from the dashboard.`)
            : t(cfg, `${porNombre} ha quitado ${oro(cambio)} a <@${userId}> desde el panel.`, `${porNombre} took ${oro(cambio)} from <@${userId}> from the dashboard.`),
    ];
    if (tipo === 'quitar' && cambio < pedido) partes.push(t(cfg, `Se pidió quitar ${cifra(pedido, cfg)}, pero solo tenía ${cifra(antes, cfg)}.`, `${cifra(pedido, cfg)} was asked, but they only had ${cifra(antes, cfg)}.`));
    partes.push(t(cfg, `Saldo: ${cifra(antes, cfg)} → ${cifra(despues, cfg)}.`, `Balance: ${cifra(antes, cfg)} → ${cifra(despues, cfg)}.`));
    partes.push(motivo ? t(cfg, `Motivo: ${motivo}`, `Reason: ${motivo}`) : t(cfg, 'Sin motivo.', 'No reason given.'));
    return partes.join('\n');
}

// Aviso por privado al miembro. Si tiene los privados cerrados, no pasa nada (devuelve false).
async function avisarMiembro(miembro, cfg, { tipo, cambio, despues, motivo, servidor }) {
    try {
        const oro = (n) => cuantos(n, t(cfg, 'de oro', 'gold'), t(cfg, 'de oro', 'gold'), cfg);
        const linea = tipo === 'dar'
            ? t(cfg, `El staff de **${servidor}** te ha dado 🪙 ${oro(cambio)}.`, `The staff of **${servidor}** gave you 🪙 ${oro(cambio)}.`)
            : t(cfg, `El staff de **${servidor}** te ha quitado ${oro(cambio)}.`, `The staff of **${servidor}** took ${oro(cambio)} from you.`);
        const texto = [linea, t(cfg, `Ahora tienes ${oro(despues)} en ese servidor.`, `You now have ${oro(despues)} in that server.`)];
        if (motivo) texto.push(t(cfg, `Motivo: ${motivo}`, `Reason: ${motivo}`));
        await miembro.send({ content: texto.join('\n'), allowedMentions: { parse: [] } });
        return true;
    } catch { return false; }
}

// Todo junto: valida, frena, cambia el saldo, lo apunta y avisa. Devuelve { ok, ... } o { ok:false, codigo, ... }.
// `deps` permite cambiar el registro en los tests ({ crearLog, enviarLog }).
async function aplicar({ client, guild, cfg, staff, cuerpo }, deps = {}) {
    const v = validar(cuerpo);
    if (!v.ok) return v;
    // A uno mismo no (sería saltarse la tienda y su área «roles»); los propietarios del bot sí, para sus pruebas.
    if (staff?.id && staff.id === v.userId && !staff.owner) return { ok: false, codigo: 'propio' };
    const f = freno(guild.id);
    if (!f.ok) return { ok: false, codigo: 'freno', esperaMin: f.esperaMin };
    const marca = Date.now();
    apuntarUso(guild.id, marca); // antes de cualquier await: así varias peticiones a la vez no se cuelan por el freno
    const miembro = await guild.members.fetch(v.userId).catch(() => null);
    if (!miembro || miembro.user?.bot) { quitarUso(guild.id, marca); return { ok: false, codigo: 'miembro' }; }
    const r = await cambiarSaldo(guild.id, v.userId, v.tipo, v.cantidad);
    const porNombre = staff?.username || 'Panel Web';
    const detalles = textoRegistro(cfg || {}, { porNombre, userId: v.userId, tipo: v.tipo, cambio: r.cambio, pedido: v.cantidad, antes: r.antes, despues: r.despues, motivo: v.motivo });
    const accion = v.tipo === 'dar' ? t(cfg || {}, '🪙 Oro dado a un miembro', '🪙 Gold given to a member') : t(cfg || {}, '🪙 Oro quitado a un miembro', '🪙 Gold taken from a member');
    let registrado = false;
    try {
        const crear = deps.crearLog || ((d) => require('../models/Log.js').create(d));
        const log = await crear({ guildId: guild.id, categoria: 'Comunidad', accion, usuario: porNombre, detalles, color: v.tipo === 'dar' ? '#22c55e' : '#f59e0b' });
        registrado = true;
        const enviar = deps.enviarLog || ((c, l) => require('./logsManager.js').enviarLogADiscord(c, l));
        if (client) Promise.resolve(enviar(client, log)).catch(() => {});
    } catch (e) { console.error('Registro de oro del staff:', e.message); }
    const avisado = v.aviso && r.cambio > 0
        ? await avisarMiembro(miembro, cfg || {}, { tipo: v.tipo, cambio: r.cambio, despues: r.despues, motivo: v.motivo, servidor: guild.name })
        : false;
    return { ok: true, tipo: v.tipo, pedido: v.cantidad, cambio: r.cambio, antes: r.antes, despues: r.despues, avisado, registrado, quedan: Math.max(0, f.quedan - 1) };
}

module.exports = { MAX_VEZ, MAX_HORA, MAX_MOTIVO, validar, freno, apuntarUso, reiniciarFreno, cambiarSaldo, textoRegistro, avisarMiembro, aplicar };
