// Auto-respuestas / triggers: si un mensaje coincide con un patrón configurado,
// el bot responde automáticamente (FAQs automáticas). Se engancha en
// messageCreate solo para mensajes que NO son comandos.
const { construirMensaje } = require('./embeds.js');

// Cooldown en memoria por (guild:patron) para no spamear si varios escriben a la vez.
const ultimas = new Map();
const COOLDOWN_MS = 8000;

// CAL-0114: «Contiene» busca la palabra o frase ENTERA: «hola» salta con «hola, qué tal» pero no con «cholas».
// Solo se mira el borde donde el patrón empieza o acaba en letra o número (así «?» o «:)» siguen valiendo pegados).
const LETRA = /[\p{L}\p{N}_]/u;
function contienePalabra(texto, patron) {
    const bordeIni = LETRA.test(patron[0]);
    const bordeFin = LETRA.test(patron[patron.length - 1]);
    for (let i = texto.indexOf(patron); i !== -1; i = texto.indexOf(patron, i + 1)) {
        const antes = i > 0 ? texto[i - 1] : '';
        const despues = texto[i + patron.length] || '';
        if ((!bordeIni || !antes || !LETRA.test(antes)) && (!bordeFin || !despues || !LETRA.test(despues))) return true;
    }
    return false;
}

function coincide(texto, patron, tipo) {
    if (!patron) return false;
    if (tipo === 'exacto') return texto === patron;
    if (tipo === 'empieza') return texto.startsWith(patron);
    return contienePalabra(texto, patron); // 'contiene' (por defecto)
}

// Devuelve true si alguna auto-respuesta coincidió (haya respondido o esté en cooldown).
async function revisarAutoRespuestas(message, cfg) {
    if (!cfg || !Array.isArray(cfg.autoRespuestas) || cfg.autoRespuestas.length === 0) return false;
    const texto = (message.content || '').toLowerCase().trim();
    if (!texto) return false;

    for (const ar of cfg.autoRespuestas) {
        if (!ar || !ar.activo || !ar.patron || !ar.respuesta) continue;
        if (!coincide(texto, String(ar.patron).toLowerCase().trim(), ar.tipo)) continue;

        const clave = `${message.guildId}:${ar.patron}`;
        const ahora = Date.now();
        if (ahora - (ultimas.get(clave) || 0) < COOLDOWN_MS) return true; // en cooldown
        ultimas.set(clave, ahora);

        try {
            const payload = ar.comoEmbed
                ? construirMensaje('', { descripcion: ar.respuesta, color: '#5865F2' }, undefined, cfg)
                : construirMensaje(String(ar.respuesta), null, undefined, cfg);
            await message.channel.send(payload);
            if (ar.eliminarMensaje) await message.delete().catch(() => {});
        } catch (e) {
            console.error('Error en auto-respuesta:', e.message);
        }
        return true; // solo dispara la primera coincidencia
    }
    return false;
}

module.exports = { revisarAutoRespuestas, coincide };
