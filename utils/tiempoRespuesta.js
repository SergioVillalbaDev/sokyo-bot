// 2.9.8: cuánto suele tardar el equipo en dar la primera respuesta a un ticket, para decírselo
// a quien acaba de abrir uno («El equipo suele responder en unos 20 min»). Mediana de los tickets de los
// últimos 30 días; con menos de 3 respondidos no se dice nada (sería inventar).
const Ticket = require('../models/Ticket.js');
const Mensaje = require('../models/Mensaje.js');
const { t } = require('./i18n.js');

const SNOWFLAKE = /^\d{17,20}$/;
const DIAS = 30;
const MINIMO = 3;
const CACHE_MS = 30 * 60 * 1000;
const cache = new Map(); // guildId -> { ts, min }

// Pura (la prueban los tests): minutos de la mediana de la primera respuesta, o null.
// `tickets`: [{ canalId, creadorId, estado, fechaCreacion, participantes }]; `mensajes`: [{ ticketId, usuarioId, fecha }] por fecha.
// Los abiertos que aún esperan cuentan con lo que llevan esperando (si no, la cifra saldría más baja de lo real);
// los cerrados sin respuesta no cuentan (los suele cerrar quien lo abrió). `excluir`: canal del ticket que se está
// abriendo ahora (contaría como «0 min esperando» y bajaría la cifra).
function medianaPrimeraRespuesta(tickets = [], mensajes = [], ahora = Date.now(), excluir = null) {
    if (excluir) tickets = tickets.filter((x) => x.canalId !== excluir);
    const porCanal = new Map(tickets.map((x) => [x.canalId, x]));
    const delUsuario = (tk, id) => id === tk.creadorId || (tk.participantes || []).some((p) => p && p.id === id && p.rol === 'Invitado');
    const vistos = new Set();
    const tiempos = [];
    for (const m of mensajes) {
        const tk = porCanal.get(m.ticketId);
        if (!tk || vistos.has(m.ticketId) || !SNOWFLAKE.test(String(m.usuarioId || '')) || delUsuario(tk, m.usuarioId)) continue;
        vistos.add(m.ticketId);
        tiempos.push(Math.max(0, new Date(m.fecha) - new Date(tk.fechaCreacion)));
    }
    if (tiempos.length < MINIMO) return null;
    for (const tk of tickets) {
        if (!vistos.has(tk.canalId) && tk.estado !== 'Cerrado') tiempos.push(Math.max(0, ahora - new Date(tk.fechaCreacion)));
    }
    if (tiempos.length < MINIMO) return null;
    tiempos.sort((a, b) => a - b);
    const mitad = Math.floor(tiempos.length / 2);
    const ms = tiempos.length % 2 ? tiempos[mitad] : (tiempos[mitad - 1] + tiempos[mitad]) / 2;
    return Math.round(ms / 60000);
}

// Frase corta para el ticket. Más de 2 días no se dice (no ayuda a nadie).
function textoEspera(min, idioma) {
    if (min == null || min > 48 * 60) return null;
    if (min < 5) return t(idioma, 'El equipo suele responder en pocos minutos.', 'The team usually replies within a few minutes.');
    if (min < 60) { const n = Math.max(5, Math.round(min / 5) * 5); return t(idioma, `El equipo suele responder en unos ${n} min.`, `The team usually replies in about ${n} min.`); }
    const h = Math.round(min / 60);
    return t(idioma, h === 1 ? 'El equipo suele responder en 1 hora más o menos.' : `El equipo suele responder en unas ${h} horas.`, h === 1 ? 'The team usually replies in about 1 hour.' : `The team usually replies in about ${h} hours.`);
}

// `excluir`: canal del ticket recién abierto, que no debe contar.
async function tipicoDe(guildId, ahora = Date.now(), excluir = null) {
    const c = cache.get(guildId);
    if (c && ahora - c.ts < CACHE_MS) return c.min;
    let min = null;
    try {
        const tickets = (await Ticket.find({ guildId, fechaCreacion: { $gte: new Date(ahora - DIAS * 86400000) } })
            .sort({ fechaCreacion: -1 }).limit(61).select('canalId creadorId estado fechaCreacion participantes').lean())
            .filter((x) => x.canalId !== excluir).slice(0, 60);
        if (tickets.length >= MINIMO) {
            // La primera respuesta de cada ticket (de alguien que no sea quien lo abrió ni sus invitados), una a una
            // con el índice ticketId + fecha: así no se queda fuera ninguna por un tope de mensajes.
            const primeras = await Promise.all(tickets.map((tk) => Mensaje.findOne({
                ticketId: tk.canalId,
                usuarioId: { $nin: [tk.creadorId, ...(tk.participantes || []).filter((p) => p && p.rol === 'Invitado').map((p) => p.id)], $regex: SNOWFLAKE },
            }).sort({ fecha: 1 }).select('ticketId usuarioId fecha').lean().catch(() => null)));
            min = medianaPrimeraRespuesta(tickets, primeras.filter(Boolean).sort((a, b) => new Date(a.fecha) - new Date(b.fecha)), ahora, excluir);
        }
    } catch { /* sin base de datos: no se dice nada */ }
    if (cache.size > 5000) cache.clear();
    cache.set(guildId, { ts: ahora, min });
    return min;
}

module.exports = { medianaPrimeraRespuesta, textoEspera, tipicoDe };
