// Foto de perfil o portada desde un enlace (2.9.29, perfil de «Mi cuenta»). Pinterest a veces baja los
// GIF como JPG; con esto se pega el enlace y se trae la imagen de verdad.
//  · Solo https y solo a internet: todo pasa por utils/redSegura.js (sin IPs privadas, locales ni de
//    enlace local, comprobando la IP a la que se conecta y cada redirección; 3 saltos como mucho).
//  · 10 s para todo y se corta al pasar de 8 MB (se lee por trozos, sin fiarse de Content-Length).
//  · El tipo se mira por los bytes después (perfilUsuario.revisarImagen), igual que en las subidas:
//    imágenes y vídeos MP4/WebM cortos.
//  · Pinterest: de un pin (pinterest.*/pin/… o pin.it/…) se saca la imagen original de la página; de
//    i.pinimg.com se prueba antes la versión GIF de «originals». El resto, solo enlaces directos.
const red = require('./redSegura.js');
const { LIMITE_GIF, LIMITE_VIDEO, tipoArchivo } = require('./perfilUsuario.js');

const LIMITE_MS = 10000;
const MAX_HTML = 4 * 1024 * 1024; // la página de un pin pesa ~1,5 MB
const MAX_URL = 2000;
const NAVEGADOR = 'Mozilla/5.0 (compatible; SokyoBot/1.0; +https://dashboard.sokyo.studio)';

// Lo que ve la persona (la web lo traduce con `codigo`; `error` va en español por si acaso).
const ERRORES = {
    noEnlace: 'Eso no parece un enlace.',
    noHttps: 'El enlace tiene que empezar por https://',
    noPermitido: 'Ese enlace no está permitido.',
    noImagen: 'Ese enlace no es una imagen.',
    grande: 'Pesa demasiado (máx. 8 MB).',
    noAbre: 'No se pudo abrir el enlace.',
    pinSinImagen: 'No se ha encontrado la imagen de ese pin.',
};
const fallo = (codigo) => ({ error: ERRORES[codigo], codigo });

// pinterest.com, es.pinterest.com, pinterest.co.uk, pinterest.es… y el acortador pin.it.
const esPinterest = (host) => host === 'pin.it' || /^(?:[a-z]{2,3}\.|www\.)?pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host);
const esPin = (url) => url.hostname === 'pin.it' || (esPinterest(url.hostname) && /^\/pin\//.test(url.pathname));
const IMG_PIN = /^https:\/\/i\.pinimg\.com\/(?:originals|\d+x(?:\d+)?(?:_[a-z]+)?)\/([0-9a-f]{2}\/[0-9a-f]{2}\/[0-9a-f]{2}\/[0-9a-f]{32})\.(gif|jpe?g|png|webp)$/i;

// Versiones a probar de una imagen de i.pinimg.com: primero el GIF original, luego el original con su
// extensión y al final la que se pegó. Si no es una de Pinterest, solo ella.
function variantesPinimg(urlStr) {
    const m = IMG_PIN.exec(urlStr);
    if (!m) return [urlStr];
    const base = `https://i.pinimg.com/originals/${m[1]}`;
    return [...new Set([`${base}.gif`, `${base}.${m[2].toLowerCase()}`, urlStr])];
}

// Imágenes de la página de un pin, de la mejor a la peor. La página trae también las de otros pines
// (relacionados), así que se parte de la del propio pin (og:image) y se busca su original.
function imagenesDePin(html) {
    const texto = String(html || '').replace(/\\u002[Ff]/g, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
    const meta = /<meta\b[^>]*\b(?:property|name)=["']og:image["'][^>]*>/i.exec(texto)?.[0] || '';
    const og = /\bcontent=["']([^"']+)["']/i.exec(meta)?.[1] || '';
    const enPagina = new Set(texto.match(/https:\/\/i\.pinimg\.com\/originals\/[0-9a-f]{2}\/[0-9a-f]{2}\/[0-9a-f]{2}\/[0-9a-f]{32}\.(?:gif|jpe?g|png|webp)/gi) || []);
    const m = IMG_PIN.exec(og);
    if (m) {
        // Las de la página con el mismo nombre que la del pin (si sale el GIF, ese el primero).
        const propias = [...enPagina].filter((u) => u.includes(m[1])).sort((a, b) => Number(/\.gif$/i.test(b)) - Number(/\.gif$/i.test(a)));
        return [...new Set([...propias, ...variantesPinimg(og)])].slice(0, 4);
    }
    // Sin og:image reconocible: el «orig» del pin, si la página lo trae.
    const orig = /"orig"\s*:\s*\{[^{}]*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/.exec(texto)?.[1];
    return orig ? variantesPinimg(orig).slice(0, 3) : [];
}

const codigoDeError = (e) => ({ EPRIVADA: 'noPermitido', EGRANDE: 'grande' })[e?.code] || 'noAbre';

// Trae la imagen de `texto` (lo que pegó la persona). { buffer, url } o { error, codigo }.
// `pedir` se cambia en las pruebas; por defecto, red.pedirSeguro (se busca al llamar).
async function imagenDeEnlace(texto, { pedir = (...a) => red.pedirSeguro(...a), limiteMs = LIMITE_MS } = {}) {
    const limpio = String(texto ?? '').trim();
    if (!limpio || limpio.length > MAX_URL) return fallo('noEnlace');
    let url;
    try { url = new URL(limpio); } catch { return fallo('noEnlace'); }
    if (url.protocol !== 'https:') return fallo(url.protocol === 'http:' ? 'noHttps' : 'noEnlace');
    const hasta = Date.now() + limiteMs;
    const opciones = (maxBytes, accept) => ({ maxBytes, soloHttps: true, limiteMs: Math.max(1, hasta - Date.now()), timeoutMs: limiteMs, cabeceras: { 'User-Agent': NAVEGADOR, Accept: accept } });

    let candidatas = [url.toString()];
    if (esPin(url)) {
        let pagina;
        try { pagina = await pedir(url.toString(), opciones(MAX_HTML, 'text/html,*/*;q=0.5')); } catch (e) { return fallo(codigoDeError(e)); }
        // pin.it lleva a la página del pin: el final tiene que seguir siendo Pinterest.
        let final;
        try { final = new URL(pagina.url); } catch { return fallo('noAbre'); }
        if (!esPinterest(final.hostname) || pagina.status !== 200) return fallo('noAbre');
        candidatas = imagenesDePin(pagina.bytes.toString('utf8'));
        if (!candidatas.length) return fallo('pinSinImagen');
    } else if (url.hostname === 'i.pinimg.com') {
        candidatas = variantesPinimg(url.toString());
    }

    let peor = 'noAbre';
    for (const c of candidatas) {
        let r;
        try { r = await pedir(c, opciones(Math.max(LIMITE_GIF, LIMITE_VIDEO), 'image/gif,image/webp,image/png,image/jpeg,video/mp4,video/webm,image/*;q=0.8')); } catch (e) {
            const codigo = codigoDeError(e);
            if (codigo !== 'noAbre') return fallo(codigo); // grande o no permitido: no se prueba otra
            if (e?.code === 'ETIEMPO') return fallo('noAbre');
            continue;
        }
        if (r.status !== 200) continue;
        if (!tipoArchivo(r.bytes)) { peor = 'noImagen'; continue; }
        return { buffer: r.bytes, url: r.url };
    }
    return fallo(peor);
}

module.exports = { imagenDeEnlace, imagenesDePin, variantesPinimg, esPinterest, ERRORES, LIMITE_MS };
