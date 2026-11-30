// 🖼️ Imágenes de los mensajes borrados (2.5.5). El enlace de Discord de un adjunto deja de funcionar cuando se borra
// el mensaje, así que en el registro solo quedaba un enlace roto. Ahora, al borrarse, el bot descarga cada imagen al
// momento y guarda una copia PEQUEÑA (WebP de 640 px como mucho, ~30-60 KB):
//   · en el canal de registro va adjunta (la guarda Discord: no ocupa nada en la Pi);
//   · para el panel se guarda en `cache/registro/<servidor>/` y se borra sola: 7 días en Free, 30 en Pro, con un tope
//     por servidor y otro para todo el bot (`REGISTRO_IMAGENES_MB`, 2048 por defecto). Se borra lo más viejo primero.
// Solo imágenes (no vídeos ni archivos), como mucho 4 por mensaje y de 15 MB. Los GIF se guardan con su primer fotograma.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'cache', 'registro');
const MAX_POR_MENSAJE = 4;
const MAX_DESCARGA = 15 * 1024 * 1024;
const LADO = 640;
const CALIDAD = 70;
const DIAS = { free: 7, pro: 30 };
const MB_SERVIDOR = { free: 50, pro: 300 };
const MB_TOTAL = () => Math.max(50, Number(process.env.REGISTRO_IMAGENES_MB) || 2048);
const ARCHIVO = /^[a-f0-9]{24}\.webp$/;
const GUILD = /^\d{17,20}$/;

let canvas = null;
try { canvas = require('@napi-rs/canvas'); } catch { canvas = null; }

const esImagen = (a) => /^image\//i.test(a?.contentType || '') || /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(a?.name || a?.url || '');
const planDe = (cfg) => (require('./billing.js').esPro(cfg || {}) ? 'pro' : 'free');
const rutaDe = (guildId, archivo) => (GUILD.test(String(guildId)) && ARCHIVO.test(String(archivo)) ? path.join(DIR, String(guildId), String(archivo)) : null);

// Encoge una imagen a WebP (lado mayor ≤ 640 px). null si no se puede leer.
async function encoger(buffer) {
    if (!canvas) return null;
    const img = await canvas.loadImage(buffer).catch(() => null);
    if (!img || !img.width || !img.height) return null;
    const esc = Math.min(1, LADO / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * esc)); const h = Math.max(1, Math.round(img.height * esc));
    const c = canvas.createCanvas(w, h);
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c.encode('webp', CALIDAD);
}

async function descargar(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const largo = Number(r.headers.get('content-length') || 0);
    if (largo > MAX_DESCARGA) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > MAX_DESCARGA ? null : b;
}

// Copias de las imágenes de un mensaje borrado. Devuelve { copias: [{ archivo, buffer, nombre }], otros: [nombres] }.
// `guardar` = también en disco para el panel (si no, solo el buffer para mandarlo al canal de registro).
async function copiar(guildId, adjuntos, { guardar = true } = {}) {
    const lista = [...(adjuntos?.values?.() || adjuntos || [])];
    const imagenes = lista.filter(esImagen).slice(0, MAX_POR_MENSAJE);
    const otros = lista.filter((a) => !imagenes.includes(a)).map((a) => a.name || 'archivo');
    const copias = [];
    for (const a of imagenes) {
        try {
            if (a.size && a.size > MAX_DESCARGA) { otros.push(a.name || 'imagen'); continue; }
            // El proxy de Discord suele seguir sirviéndola un rato después de borrar el mensaje.
            const bruto = await descargar(a.proxyURL || a.url).catch(() => null) || (a.proxyURL ? await descargar(a.url).catch(() => null) : null);
            const buffer = bruto ? await encoger(bruto) : null;
            if (!buffer) { otros.push(a.name || 'imagen'); continue; }
            const archivo = `${crypto.randomBytes(12).toString('hex')}.webp`;
            if (guardar && GUILD.test(String(guildId))) {
                const dir = path.join(DIR, String(guildId));
                await fs.promises.mkdir(dir, { recursive: true });
                await fs.promises.writeFile(path.join(dir, archivo), buffer);
            }
            copias.push({ archivo, buffer, nombre: `borrada-${copias.length + 1}.webp` });
        } catch (e) { console.warn('Imagen borrada:', e.message); otros.push(a.name || 'imagen'); }
    }
    return { copias, otros };
}

// Lo que el panel enseña de una copia (la ruta exige el área de registros).
const urlPanel = (guildId, archivo) => `/api/logs/${guildId}/imagen/${archivo}`;

// Limpieza: lo caducado de cada servidor, su tope y el tope de todo el bot. Una vez por hora como mucho.
let ultimaLimpieza = 0;
async function limpiar({ forzar = false, ahora = Date.now() } = {}) {
    if (!forzar && ahora - ultimaLimpieza < 3600000) return 0;
    ultimaLimpieza = ahora;
    let servidores = [];
    try { servidores = (await fs.promises.readdir(DIR)).filter((g) => GUILD.test(g)); } catch { return 0; }
    const ServidorConfig = require('../models/ServidorConfig.js');
    const cfgs = new Map((await ServidorConfig.find({ guildId: { $in: servidores } }).select('guildId plan esPremium premiumHasta premiumDePorVida').lean().catch(() => [])).map((c) => [c.guildId, c]));
    let borrados = 0; const quedan = [];
    for (const g of servidores) {
        const plan = planDe(cfgs.get(g));
        const dir = path.join(DIR, g);
        const archivos = [];
        for (const f of await fs.promises.readdir(dir).catch(() => [])) {
            const st = await fs.promises.stat(path.join(dir, f)).catch(() => null);
            if (st?.isFile()) archivos.push({ ruta: path.join(dir, f), t: st.mtimeMs, bytes: st.size });
        }
        archivos.sort((a, b) => b.t - a.t); // lo más nuevo primero
        let usado = 0;
        for (const a of archivos) {
            usado += a.bytes;
            if (ahora - a.t > DIAS[plan] * 86400000 || usado > MB_SERVIDOR[plan] * 1048576) { await fs.promises.unlink(a.ruta).catch(() => {}); borrados++; } else quedan.push(a);
        }
        if (!archivos.length || archivos.length === borrados) await fs.promises.rmdir(dir).catch(() => {});
    }
    // Tope de todo el bot: fuera lo más viejo de cualquier servidor.
    let total = quedan.reduce((s, a) => s + a.bytes, 0);
    const tope = MB_TOTAL() * 1048576;
    if (total > tope) {
        for (const a of quedan.sort((x, y) => x.t - y.t)) {
            if (total <= tope) break;
            await fs.promises.unlink(a.ruta).catch(() => {}); total -= a.bytes; borrados++;
        }
    }
    return borrados;
}

module.exports = { copiar, encoger, esImagen, urlPanel, rutaDe, limpiar, DIR, DIAS, MB_SERVIDOR, LADO };
