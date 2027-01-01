// ============================================================================
// Webhooks SALIENTES (Pro). Avisan a un endpoint externo (Slack, Discord, n8n,
// Zapier o uno propio) cuando pasa algo en el servidor: ticket nuevo, sanción o
// raid. Para comunidades/empresas que quieren integrar Sokyo con sus flujos.
//
// El payload sirve para todos sin configurar formato:
//   - Slack  lee  "text"
//   - Discord lee "content"
//   - n8n / propio reciben el objeto completo (event, guildId, data...)
//
// Es "fire and forget": nunca bloquea la acción que lo dispara (timeout de 5s).
// Se manda con redSegura.pedirSeguro: solo https y solo a internet, comprobando la IP al
// conectar y cada redirección (como mucho 3), para que nadie lo use contra la red de la Pi.
// Solo se envía si el servidor tiene plan Pro y el evento está activado.
// ============================================================================
const { esPro } = require('./billing.js');

const red = require('./redSegura.js');

const LIMITE_MS = 5000;

// Manda `payload` por POST a `url` (solo https y solo a internet). Devuelve { ok, status } o lanza
// un error (con `code` EPRIVADA/EPROTOCOLO/ETIEMPO… si la dirección no vale). Lo usa también la
// prueba del panel. `_get` solo lo cambian las pruebas.
async function mandarWebhook(url, payload, { secret = '', _get } = {}) {
    const cabeceras = { 'Content-Type': 'application/json', 'User-Agent': 'SokyoBot-Webhook/1.0' };
    if (secret) cabeceras['X-Sokyo-Secret'] = secret;       // verificación opcional
    const r = await red.pedirSeguro(url, {
        metodo: 'POST', cuerpo: JSON.stringify(payload), cabeceras, secretas: ['X-Sokyo-Secret'],
        soloHttps: true, limiteMs: LIMITE_MS, timeoutMs: LIMITE_MS, maxBytes: 256 * 1024, ...(_get ? { _get } : {}),
    });
    return { ok: r.status >= 200 && r.status < 300, status: r.status };
}

// Dispara un webhook para un evento. `cfg` = ServidorConfig del servidor.
// No usar await en quien lo llama: se ignora el resultado a propósito.
async function enviarWebhook(cfg, evento, { text = '', data = {} } = {}, { _get } = {}) {
    const w = cfg && cfg.webhooksSalientes;
    if (!w || !w.activo || !w.url) return;
    if (!esPro(cfg)) return;                                  // gate de plan Pro
    if (w.eventos && w.eventos[evento] === false) return;     // evento desactivado
    if (!/^https:\/\//i.test(w.url)) return;                  // solo https
    // Nunca hacia la red local (CAL-0006: una URL importada a mano no pasaba por su sección): lo
    // comprueba pedirSeguro en el momento de conectar, también tras cada redirección.

    const payload = {
        event: evento,
        guildId: cfg.guildId,
        text,            // Slack
        content: text,   // Discord
        data,            // n8n / endpoint propio
        timestamp: new Date().toISOString(),
    };
    try {
        return await mandarWebhook(w.url, payload, { secret: w.secret, _get });
    } catch (e) {
        console.error('Webhook saliente:', e.message);
    }
}

module.exports = { enviarWebhook, mandarWebhook };
