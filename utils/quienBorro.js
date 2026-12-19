// 🕵️ ¿Quién borró este mensaje? (2.7.25). Discord no lo dice en el evento de borrado: solo lo apunta en el registro de
// auditoría del servidor, y SOLO cuando lo borra otra persona (o un bot). Si lo borra su autor, no queda nada.
// Así que, tras una espera corta (Discord tarda un poco en escribirlo), se mira el registro:
//   · una entrada «mensaje eliminado» del mismo autor (target) y del mismo canal (extra.channel) → la borró su ejecutor;
//   · OJO: Discord agrupa los borrados seguidos de la misma persona al mismo autor en el mismo canal en UNA entrada y
//     solo le sube `count`. Por eso se recuerda cuántos borrados de cada entrada ya se han usado: si `count` ha subido,
//     esa subida es este borrado; si la entrada es nueva, tiene que ser de hace muy poco. (Tras reiniciar el bot no se
//     sabe qué subidas ya se usaron: con una entrada agrupada de antes del reinicio se dice que no se sabe seguro.)
//   · sin entrada → lo borró el propio autor.
// Si al bot le falta «Ver registro de auditoría» no se adivina: se dice que no se sabe y por qué.
// Los borrados de un mismo servidor se miran en fila (si no, dos a la vez se quitarían la misma subida de `count`).
const { AuditLogEvent, PermissionFlagsBits } = require('discord.js');

const ESPERA_MS = 1500;
const RECIENTE_MS = 15000;
const DUDA = Object.freeze({ duda: true }); // hay una entrada suya, pero vieja y sin ver: no se puede saber si es esta      // una entrada que no habíamos visto solo cuenta si es así de nueva
const MAX_RECORDADAS = 300;

const usados = new Map();        // id de entrada → cuántos borrados de ella ya se han atribuido
const filas = new Map();         // guildId → promesa de la última consulta (para ir en fila)
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function recordar(id, n) {
    usados.delete(id);
    usados.set(id, n);
    while (usados.size > MAX_RECORDADAS) usados.delete(usados.keys().next().value);
}

const puedeVerAuditoria = (guild) => {
    const yo = guild?.members?.me;
    if (!yo?.permissions?.has) return true; // sin datos (pruebas): se intenta y, si falla, se dice
    return yo.permissions.has(PermissionFlagsBits.ViewAuditLog);
};

// Elige la entrada que corresponde a este borrado (y la marca como usada). `ahora` = cuándo se borró (el evento), no
// cuándo se mira: si hay muchos borrados en fila, los últimos se miran bastante después. Exportada para los tests.
// Sin `autorId` (mensaje antiguo que Discord ya no tenía en memoria) solo vale si hay UNA candidata en el canal (con
// varias no se sabe cuál), y no se marca: puede ser la de otro borrado que aún espera su turno (y esa sí sabe de quién es).
function elegirEntrada(entradas, { autorId, canalId, ahora = Date.now() }) {
    const lista = [...(entradas?.values?.() || entradas || [])];
    const nueva = (e) => ahora - e.createdTimestamp <= RECIENTE_MS;
    if (!autorId) {
        const candidatas = lista.filter((e) => (e.extra?.channel?.id || e.extra?.channelId) === canalId)
            .filter((e) => { const visto = usados.get(e.id); return visto === undefined ? nueva(e) : (Number(e.extra?.count) || 1) > visto; });
        return candidatas.length === 1 ? candidatas[0] : candidatas.length ? DUDA : null;
    }
    let elegida = null; let duda = false;
    for (const e of lista) {
        const canal = e.extra?.channel?.id || e.extra?.channelId || null;
        const objetivo = e.targetId || e.target?.id || null;
        const count = Number(e.extra?.count) || 1;
        const visto = usados.get(e.id);
        if (canal !== canalId || objetivo !== autorId) {
            // Las viejas que no son nuestras se apuntan tal cual: así se nota cuando su `count` vuelva a subir.
            if (visto === undefined && !nueva(e)) recordar(e.id, count);
            continue;
        }
        if (elegida) continue;
        if (visto === undefined) {
            if (nueva(e)) { elegida = e; recordar(e.id, 1); } else { recordar(e.id, count); duda = true; }
        } else if (count > visto) { elegida = e; recordar(e.id, visto + 1); }
    }
    return elegida || (duda ? DUDA : null);
}

async function enFila(guildId, tarea) {
    const antes = filas.get(guildId) || Promise.resolve();
    const esta = antes.catch(() => {}).then(tarea);
    filas.set(guildId, esta);
    try { return await esta; } finally { if (filas.get(guildId) === esta) filas.delete(guildId); }
}

// → { tipo: 'autor' | 'otro' | 'desconocido' | 'sinPermiso' | 'error', ejecutor?: User, objetivoId?: string }
// La espera va ANTES de la fila (cada borrado espera lo suyo a la vez), y en la fila solo la consulta.
async function quienBorro(guild, { autorId = null, canalId, esperaMs = ESPERA_MS, momento = Date.now() } = {}) {
    if (!guild?.fetchAuditLogs) return { tipo: 'error' };
    if (!puedeVerAuditoria(guild)) return { tipo: 'sinPermiso' };
    if (esperaMs) await dormir(esperaMs);
    return enFila(guild.id, async () => {
        try {
            const r = await guild.fetchAuditLogs({ type: AuditLogEvent.MessageDelete, limit: 10 });
            const e = elegirEntrada(r?.entries, { autorId, canalId, ahora: momento });
            if (!e) return { tipo: 'autor' };
            if (e === DUDA) return { tipo: 'desconocido' };
            return { tipo: 'otro', ejecutor: e.executor || (e.executorId ? { id: e.executorId } : null), objetivoId: e.targetId || e.target?.id || null };
        } catch (err) {
            if (err?.code === 50013) return { tipo: 'sinPermiso' };
            return { tipo: 'error' };
        }
    });
}

// Borrado masivo: la entrada «mensajes eliminados en bloque» de ese canal, nueva (Discord también le sube `count`).
// Las del propio bot no cuentan: lo que borra en bloque (/limpiar, confesiones) no pasa por aquí y las dejaría sin usar.
function elegirEntradaBloque(entradas, { canalId, ahora = Date.now(), excluirEjecutor = null }) {
    for (const e of [...(entradas?.values?.() || entradas || [])]) {
        if ((e.targetId || e.target?.id) !== canalId) continue;
        if (excluirEjecutor && (e.executorId || e.executor?.id) === excluirEjecutor) continue;
        const count = Number(e.extra?.count ?? e.extra) || 1;
        const clave = `bloque:${e.id}`;
        const visto = usados.get(clave);
        if (visto === undefined ? ahora - e.createdTimestamp <= RECIENTE_MS : count > visto) { recordar(clave, count); return e; }
    }
    return null;
}

async function quienBorroBloque(guild, { canalId, esperaMs = ESPERA_MS, momento = Date.now(), excluirEjecutor = null } = {}) {
    if (!guild?.fetchAuditLogs) return { tipo: 'error' };
    if (!puedeVerAuditoria(guild)) return { tipo: 'sinPermiso' };
    if (esperaMs) await dormir(esperaMs);
    return enFila(guild.id, async () => {
        try {
            const r = await guild.fetchAuditLogs({ type: AuditLogEvent.MessageBulkDelete, limit: 5 });
            const e = elegirEntradaBloque(r?.entries, { canalId, ahora: momento, excluirEjecutor });
            return e ? { tipo: 'otro', ejecutor: e.executor || (e.executorId ? { id: e.executorId } : null) } : { tipo: 'error' };
        } catch (err) { return { tipo: err?.code === 50013 ? 'sinPermiso' : 'error' }; }
    });
}

// Texto de una persona para el registro: «nombre (@usuario · id)».
function nombrePersona(u) {
    if (!u?.id) return null;
    if (!u.username) return `<@${u.id}> (${u.id})`;
    const nombre = u.globalName || u.username;
    return `${nombre}${u.bot ? ' 🤖' : ''} (@${u.username} · ${u.id})`;
}

const _reiniciar = () => { usados.clear(); filas.clear(); };

module.exports = { DUDA, quienBorro, quienBorroBloque, elegirEntrada, elegirEntradaBloque, nombrePersona, puedeVerAuditoria, _reiniciar, RECIENTE_MS };
