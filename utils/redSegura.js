// Peticiones a direcciones que escribe el staff (webhooks, webs con RSS, fondo de la tarjeta) o la gente (foto de perfil desde un enlace): solo a
// internet. Se rechazan las IP privadas, locales y de enlace local, también tras
// cada redirección, para que nadie use el bot para asomarse a la red de la casa
// donde está la Raspberry Pi. Usa SIEMPRE pedirSeguro: la IP que se comprueba es la misma
// a la que se conecta (sin una segunda consulta al DNS que pudiera dar otra). urlEsSegura
// solo sirve para avisar al guardar; nunca basta para luego pedir con fetch.
const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');

// IPv6 → sus 8 bloques de 16 bits (admite «::» y una IPv4 al final). null si no se entiende.
function bloquesIpv6(ip) {
    let texto = String(ip).toLowerCase().replace(/%.*$/, ''); // sin el «%eth0» de zona
    const v4 = texto.match(/(\d+\.\d+\.\d+\.\d+)$/);
    if (v4) {
        if (net.isIP(v4[1]) !== 4) return null;
        const [a, b, c, d] = v4[1].split('.').map(Number);
        texto = texto.slice(0, -v4[1].length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
    }
    const partes = texto.split('::');
    if (partes.length > 2) return null;
    const lado = (x) => (x ? x.split(':') : []);
    const izq = lado(partes[0]);
    const der = partes.length === 2 ? lado(partes[1]) : [];
    const faltan = 8 - izq.length - der.length;
    if (partes.length === 2 ? faltan < 1 : faltan !== 0) return null;
    const bloques = [...izq, ...Array(partes.length === 2 ? faltan : 0).fill('0'), ...der].map((h) => (/^[0-9a-f]{1,4}$/.test(h) ? parseInt(h, 16) : NaN));
    return bloques.length === 8 && bloques.every(Number.isFinite) ? bloques : null;
}
const ipv4DeBloques = (x, y) => `${x >> 8}.${x & 255}.${y >> 8}.${y & 255}`;

function ipEnRangoPrivado(ip) {
    if (net.isIP(ip) === 4) {
        const [a, b, c] = ip.split('.').map(Number);
        return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
            || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || (a === 192 && b === 0 && (c === 0 || c === 2))
            || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a >= 224;
    }
    if (net.isIP(String(ip).replace(/%.*$/, '')) === 6) {
        const h = bloquesIpv6(ip);
        if (!h) return true;
        const ceros = (desde, hasta) => h.slice(desde, hasta).every((x) => x === 0);
        // Una IPv4 metida en la IPv6: ::a.b.c.d, ::ffff:a.b.c.d, ::ffff:0:a.b.c.d, 64:ff9b::a.b.c.d (NAT64) y 2002:ab:cd:: (6to4).
        if (ceros(0, 5) && (h[5] === 0 || h[5] === 0xffff)) return (h[6] === 0 && h[7] <= 1) || ipEnRangoPrivado(ipv4DeBloques(h[6], h[7]));
        if (ceros(0, 4) && h[4] === 0xffff && h[5] === 0) return ipEnRangoPrivado(ipv4DeBloques(h[6], h[7]));
        if (h[0] === 0x64 && h[1] === 0xff9b) return !ceros(2, 6) || ipEnRangoPrivado(ipv4DeBloques(h[6], h[7]));
        if (h[0] === 0x2002) return ipEnRangoPrivado(ipv4DeBloques(h[1], h[2]));
        if (h[0] === 0x2001 && h[1] === 0) return true;                 // Teredo (lleva otra IPv4 escondida)
        if (h[0] === 0x2001 && h[1] === 0xdb8) return true;             // de documentación
        // Solo direcciones de internet (2000::/3): fuera fc00::/7, fe80::/10, fec0::/10, ff00::/8 y el resto.
        return (h[0] & 0xe000) !== 0x2000;
    }
    return true; // no es una IP reconocible: por precaución, la tratamos como no segura
}

// ¿La dirección es http(s) y su servidor está en internet (no en una red privada)?
async function urlEsSegura(urlStr) {
    let url;
    try { url = new URL(urlStr); } catch { return false; }
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host)) return !ipEnRangoPrivado(host);
    try {
        const direcciones = await dns.promises.lookup(host, { all: true });
        return direcciones.length > 0 && direcciones.every((d) => !ipEnRangoPrivado(d.address));
    } catch { return false; }
}

const noPermitida = () => Object.assign(new Error('Esa dirección no está permitida'), { code: 'EPRIVADA' });
const demasiadoGrande = () => Object.assign(new Error('La respuesta es demasiado grande'), { code: 'EGRANDE' });
const noHttps = () => Object.assign(new Error('Esa dirección no está permitida'), { code: 'EPROTOCOLO' });
const tardaDemasiado = () => Object.assign(new Error('La web tarda demasiado en responder'), { code: 'ETIEMPO' });

// Búsqueda DNS para la conexión: si alguna IP es privada, no se conecta.
function lookupSeguro(hostname, opciones, cb) {
    dns.lookup(hostname, { ...opciones, all: true }, (err, direcciones) => {
        if (err) return cb(err);
        if (!direcciones.length || direcciones.some((d) => ipEnRangoPrivado(d.address))) return cb(noPermitida());
        if (opciones && opciones.all) return cb(null, direcciones);
        return cb(null, direcciones[0].address, direcciones[0].family);
    });
}

// Una petición (sin seguir redirecciones) que no pasa de `maxBytes` de respuesta (se corta al pasarse, sin
// fiarse de Content-Length). GET por defecto; `metodo` y `cuerpo` para los POST (webhooks). `hasta`: hora
// límite para toda la petición (no solo el tiempo sin datos). La IP se comprueba al conectar (lookupSeguro).
// `_red` solo lo cambian las pruebas (para hablar con un servidor local); pedirSeguro nunca lo pasa.
function getUnaVez(url, { metodo = 'GET', cuerpo = null, cabeceras, maxBytes, timeoutMs, hasta = null, _red = null }) {
    return new Promise((resolve, reject) => {
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (!_red && net.isIP(host) && ipEnRangoPrivado(host)) return reject(noPermitida());
        const quedan = hasta ? hasta - Date.now() : Infinity;
        if (quedan <= 0) return reject(tardaDemasiado());
        const modulo = url.protocol === 'https:' ? https : http;
        let reloj = null;
        let hecho = false; // el primer motivo es el que cuenta (al cortar llegan también «aborted» y «error»)
        const fin = (fn, valor) => { if (hecho) return; hecho = true; clearTimeout(reloj); fn(valor); };
        const datos = cuerpo == null ? null : Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.from(String(cuerpo));
        const headers = { 'Accept-Encoding': 'identity', ...cabeceras, ...(datos ? { 'Content-Length': datos.length } : {}) };
        const peticion = modulo.request(url, { method: metodo, headers, lookup: _red ? _red.lookup : lookupSeguro, timeout: Math.min(timeoutMs, quedan) }, (res) => {
            const partes = [];
            let total = 0;
            res.on('data', (trozo) => {
                total += trozo.length;
                if (total > maxBytes) { fin(reject, demasiadoGrande()); res.destroy(); peticion.destroy(); return; }
                partes.push(trozo);
            });
            res.on('end', () => { const bytes = Buffer.concat(partes); fin(resolve, { status: res.statusCode, location: res.headers.location, bytes }); });
            res.on('error', (e) => fin(reject, e));
            res.on('aborted', () => fin(reject, new Error('La conexión se ha cortado')));
        });
        if (Number.isFinite(quedan)) reloj = setTimeout(() => peticion.destroy(tardaDemasiado()), quedan);
        peticion.on('timeout', () => peticion.destroy(tardaDemasiado()));
        peticion.on('error', (e) => fin(reject, e));
        peticion.end(datos || undefined);
    });
}

// GET a una dirección pública, siguiendo como mucho 3 redirecciones (comprobando
// cada una) y leyendo como mucho `maxBytes`. Devuelve { status, url, texto }.
async function pedirTextoSeguro(urlStr, opciones = {}) {
    const r = await pedirSeguro(urlStr, opciones);
    return { status: r.status, url: r.url, texto: r.bytes.toString('utf8') };
}

// LA petición segura para toda dirección escrita por el staff o la gente. Devuelve los bytes tal cual:
// { status, url, bytes }. Cada salto se comprueba (una IP escrita, aquí; un nombre, al conectar).
// `metodo`/`cuerpo`: para un POST (webhooks). Con 301/302/303 un POST sigue como GET sin cuerpo (igual
// que los navegadores); con 307/308 sigue igual, pero solo dentro del mismo sitio (a otra web, EREDIRECCIONES). `secretas`: cabeceras que no se mandan a otra web si una
// redirección cambia de sitio. `soloHttps`: rechaza http también en las redirecciones.
// `limiteMs`: tiempo para todo (saltos incluidos).
// Errores con `code`: EPRIVADA (red privada), EPROTOCOLO (no http(s) o con usuario), EGRANDE, ETIEMPO, EREDIRECCIONES.
async function pedirSeguro(urlStr, { metodo = 'GET', cuerpo = null, cabeceras = {}, secretas = [], maxBytes = 2 * 1024 * 1024, timeoutMs = 12000, soloHttps = false, limiteMs = null, maxRedirecciones = 3, _get = getUnaVez } = {}) {
    const protocolos = soloHttps ? ['https:'] : ['http:', 'https:'];
    const hasta = limiteMs ? Date.now() + limiteMs : null;
    let actual = urlStr;
    let origen = null;
    let cab = { ...cabeceras };
    for (let salto = 0; salto <= maxRedirecciones; salto++) {
        let url;
        try { url = new URL(actual); } catch { throw noPermitida(); }
        if (!protocolos.includes(url.protocol) || url.username || url.password) throw noHttps();
        // Una IP escrita tal cual se mira aquí (también la de cada redirección); un nombre, al conectar.
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (net.isIP(host) && ipEnRangoPrivado(host)) throw noPermitida();
        // Un POST con su cuerpo (307/308) no se reenvía a otra web: solo dentro del mismo sitio.
        if (origen && url.origin !== origen && cuerpo != null) throw Object.assign(new Error('Redirección a otra web'), { code: 'EREDIRECCIONES' });
        if (origen && url.origin !== origen && secretas.length) {
            const fuera = new Set(secretas.map((c) => c.toLowerCase()));
            cab = Object.fromEntries(Object.entries(cab).filter(([k]) => !fuera.has(k.toLowerCase())));
        }
        origen = origen || url.origin;
        const r = await _get(url, { metodo, cuerpo, cabeceras: cab, maxBytes, timeoutMs, hasta });
        if (r.status >= 300 && r.status < 400 && r.location) {
            actual = new URL(r.location, actual).toString();
            if (r.status !== 307 && r.status !== 308 && metodo !== 'GET' && metodo !== 'HEAD') {
                metodo = 'GET'; cuerpo = null;
                cab = Object.fromEntries(Object.entries(cab).filter(([k]) => !/^content-/i.test(k)));
            }
            continue;
        }
        return { status: r.status, url: actual, bytes: r.bytes };
    }
    throw Object.assign(new Error('Demasiadas redirecciones'), { code: 'EREDIRECCIONES' });
}

module.exports = { ipEnRangoPrivado, urlEsSegura, pedirTextoSeguro, pedirSeguro, getUnaVez, lookupSeguro };
