// 🧹 Borrar mensajes en bloque (2.7.25): `/limpiar` y el clic derecho «Borrar desde aquí hacia abajo».
// En vez de borrar uno por uno, se juntan los mensajes que tocan (con filtros: de alguien, solo de bots, que contengan un
// texto) y se borran de una vez con el borrado en bloque de Discord. Reglas de Discord que hay que respetar:
//   · en bloque solo se pueden borrar mensajes de menos de 14 días: los más viejos se cuentan y se avisa (no se borran);
//   · como mucho 100 por vez.
// Los fijados no se tocan. Lo que se borra aquí lo apunta este archivo (quién limpió, cuántos, de quién): los eventos de
// borrado (events/messageDelete.js, events/messageDeleteBulk.js) se lo saltan para no apuntarlo dos veces.
const { PermissionFlagsBits } = require('discord.js');
const { t } = require('./i18n.js');

const MAX = 100;
const CATORCE_DIAS = 14 * 24 * 3600 * 1000 - 5 * 60 * 1000; // con 5 min de margen (Discord rechaza el bloque entero si uno se pasa)
const MAX_REVISAR = 500;   // con filtros, cuántos mensajes recientes se miran como mucho para encontrar los que tocan

// Ids que está borrando una limpieza: los eventos de borrado no los apuntan. Se olvidan solos al minuto.
const enLimpieza = new Set();
const esDeLimpieza = (id) => enLimpieza.has(id);
function marcar(ids) {
    for (const id of ids) enLimpieza.add(id);
    setTimeout(() => { for (const id of ids) enLimpieza.delete(id); }, 60000).unref?.();
}

// ¿Este mensaje entra con estos filtros? (los fijados se apartan después)
function pasaFiltros(m, { usuarioId = null, soloBots = false, texto = null } = {}) {
    if (usuarioId && m.author?.id !== usuarioId) return false;
    if (soloBots && !m.author?.bot && !m.webhookId) return false;
    if (texto) {
        const buscar = String(texto).toLowerCase();
        const dentro = [m.content || '', ...(m.embeds || []).flatMap((e) => [e.title || '', e.description || ''])].join('\n').toLowerCase();
        if (!dentro.includes(buscar)) return false;
    }
    return true;
}

// Junta los mensajes a borrar: los `cantidad` más recientes que pasen los filtros, o (con `desde`) ese mensaje y todos
// los que vinieron después, hasta 100.
async function juntar(canal, { cantidad = 10, desde = null, filtros = {}, excluir = [] } = {}) {
    const elegidos = [];
    const fijados = { n: 0 };
    const quitar = new Set(excluir);
    const apuntar = (m) => {
        if (quitar.has(m.id)) return;
        if (!pasaFiltros(m, filtros)) return;
        if (m.pinned) fijados.n++; else elegidos.push(m);
    };
    if (desde) {
        apuntar(desde);
        let despues = desde.id;
        while (elegidos.length < MAX) {
            const lote = await canal.messages.fetch({ after: despues, limit: 100 });
            if (!lote?.size) break;
            // `after` los da del más nuevo al más viejo: se recorren del más viejo hacia abajo.
            const orden = [...lote.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
            for (const m of orden) { if (elegidos.length >= MAX) break; apuntar(m); }
            despues = orden[orden.length - 1].id;
            if (lote.size < 100) break;
        }
        return { mensajes: elegidos.slice(0, MAX), fijados: fijados.n };
    }
    const objetivo = Math.min(MAX, Math.max(1, cantidad));
    const conFiltros = !!(filtros.usuarioId || filtros.soloBots || filtros.texto);
    let antes = null; let revisados = 0;
    while (elegidos.length < objetivo && revisados < (conFiltros ? MAX_REVISAR : objetivo + 100)) {
        const lote = await canal.messages.fetch({ limit: 100, ...(antes ? { before: antes } : {}) });
        if (!lote?.size) break;
        const orden = [...lote.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1)); // del más nuevo al más viejo
        for (const m of orden) { if (elegidos.length >= objetivo) break; apuntar(m); }
        revisados += lote.size;
        antes = orden[orden.length - 1].id;
        if (lote.size < 100) break;
    }
    return { mensajes: elegidos.slice(0, objetivo), fijados: fijados.n };
}

// Borra lo juntado. → { borrados, viejos, fallidos, autores: Map(nombre → n) }
async function borrar(canal, mensajes, { ahora = Date.now() } = {}) {
    const recientes = mensajes.filter((m) => ahora - (m.createdTimestamp || 0) < CATORCE_DIAS);
    const viejos = mensajes.length - recientes.length;
    const autores = new Map();
    let borrados = 0; let fallidos = 0; let hechos = null;
    marcar(recientes.map((m) => m.id));
    if (recientes.length === 1) {
        try { await recientes[0].delete(); borrados = 1; } catch { fallidos = 1; }
    } else if (recientes.length > 1) {
        try {
            const r = await canal.bulkDelete(recientes.map((m) => m.id), true);
            if (r?.has) hechos = r;
            borrados = typeof r?.size === 'number' ? r.size : recientes.length;
            fallidos = recientes.length - borrados;
        } catch (e) {
            if (e?.code === 50013 || e?.code === 50001) throw e;
            fallidos = recientes.length;
        }
    }
    if (borrados) {
        for (const m of recientes.filter((x) => !hechos || hechos.has(x.id))) {
            const n = m.author?.username || '?';
            autores.set(n, (autores.get(n) || 0) + 1);
        }
    }
    return { borrados, viejos, fallidos, autores };
}

// ¿Puede el bot borrar en este canal? (Gestionar mensajes + Ver historial)
function botPuede(canal) {
    const yo = canal?.guild?.members?.me;
    const p = yo && canal.permissionsFor ? canal.permissionsFor(yo) : null;
    if (!p) return true;
    return p.has(PermissionFlagsBits.ManageMessages) && p.has(PermissionFlagsBits.ReadMessageHistory) && p.has(PermissionFlagsBits.ViewChannel);
}

// Texto de la respuesta para quien limpia.
function resumen(idioma, { borrados, viejos, fallidos, fijados }) {
    const lineas = [];
    if (borrados) lineas.push(t(idioma, `🧹 **${borrados}** ${borrados === 1 ? 'mensaje borrado' : 'mensajes borrados'}.`, `🧹 **${borrados}** ${borrados === 1 ? 'message deleted' : 'messages deleted'}.`));
    else lineas.push(t(idioma, '🧹 No se ha borrado ningún mensaje.', '🧹 No messages were deleted.'));
    if (viejos) lineas.push(t(idioma, `⏳ **${viejos}** no se han podido borrar: tienen más de 14 días y Discord no deja borrarlos de golpe (bórralos a mano si hace falta).`, `⏳ **${viejos}** couldn’t be deleted: they’re older than 14 days and Discord doesn’t allow deleting those in bulk (delete them by hand if needed).`));
    if (fallidos) lineas.push(t(idioma, `⚠️ **${fallidos}** no se han podido borrar (puede que ya no existieran).`, `⚠️ **${fallidos}** couldn’t be deleted (they may no longer exist).`));
    if (fijados) lineas.push(t(idioma, `📌 Los fijados no se tocan (${fijados}).`, `📌 Pinned messages are kept (${fijados}).`));
    return lineas.join('\n');
}

// Lo apunta en el registro del servidor (panel + canal de registro): quién limpió, dónde, cuántos y de quién.
async function apuntar(client, guildId, { moderador, canal, borrados, viejos, filtros = {}, desde = false, autores = new Map(), cfg = null }) {
    try {
        const Log = require('../models/Log.js');
        const { getConfig } = require('./config.js');
        const { enviarLogADiscord } = require('./logsManager.js');
        const { nombrePersona } = require('./quienBorro.js');
        const c = cfg || await getConfig(guildId);
        const filtrosTxt = [
            filtros.usuarioTag ? t(c, `de ${filtros.usuarioTag}`, `from ${filtros.usuarioTag}`) : null,
            filtros.soloBots ? t(c, 'solo de bots', 'bots only') : null,
            filtros.texto ? t(c, `que contienen «${String(filtros.texto).slice(0, 60)}»`, `containing “${String(filtros.texto).slice(0, 60)}”`) : null,
            desde ? t(c, 'desde un mensaje hacia abajo', 'from a message down') : null,
        ].filter(Boolean).join(' · ');
        const deQuien = [...autores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([n, k]) => `${n} (${k})`).join(', ');
        const quien = nombrePersona(moderador) || moderador?.username || '?';
        const log = await Log.create({
            guildId,
            categoria: 'Mensajes Borrados',
            accion: t(c, '🧹 Limpieza de mensajes', '🧹 Messages cleared'),
            usuario: moderador?.username || '?',
            detalles: [
                t(c, `🧹 Limpiado por: ${quien}`, `🧹 Cleared by: ${quien}`),
                t(c, `Canal: #${canal?.name || canal?.id}`, `Channel: #${canal?.name || canal?.id}`),
                t(c, `Mensajes borrados: ${borrados}`, `Messages deleted: ${borrados}`) + (viejos ? t(c, ` (${viejos} sin borrar por tener más de 14 días)`, ` (${viejos} not deleted: older than 14 days)`) : ''),
                filtrosTxt ? t(c, `Filtro: ${filtrosTxt}`, `Filter: ${filtrosTxt}`) : null,
                deQuien ? t(c, `✍️ Escritos por: ${deQuien}`, `✍️ Written by: ${deQuien}`) : null,
            ].filter(Boolean).join('\n'),
            color: '#e67e22',
        });
        await enviarLogADiscord(client, log);
    } catch (e) { console.error('Error apuntando la limpieza:', e.message); }
}

module.exports = { juntar, borrar, botPuede, resumen, apuntar, pasaFiltros, esDeLimpieza, marcar, MAX, CATORCE_DIAS };
