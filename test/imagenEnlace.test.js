// 2.9.29: foto o portada del perfil desde un enlace (utils/imagenEnlace.js + utils/redSegura.js) y
// vídeos MP4/WebM como foto (utils/perfilUsuario.js). Sin red de verdad: un servidor local (con la
// red de pruebas `_red`) y respuestas simuladas.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const dns = require('dns');
const red = require('../utils/redSegura.js');
const E = require('../utils/imagenEnlace.js');
const P = require('../utils/perfilUsuario.js');

const gif = () => Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]);
const HASH = '8f/0e/0b/8f0e0bc17919d7f791480ac893ec132b';
const OTRO = 'd5/3b/01/d53b014d86a6b6761bf649a0ed813c2b';
// Lo esencial de la página real de un pin con un GIF (og:image en JPG pequeño, el GIF en el JSON
// escapado) y otra imagen de un pin relacionado antes, para que no se coja la que no es.
const HTML_PIN = `<html><head><meta content="https://i.pinimg.com/736x/${HASH}.jpg" data-app="true" name="og:image" property="og:image"/>
<script>{"related":"https:\\/\\/i.pinimg.com\\/originals\\/${OTRO}.gif","images":{"orig":{"width":288,"height":408,"url":"https:\\/\\/i.pinimg.com\\/originals\\/${HASH}.gif"}}}</script></head></html>`;

// Respuestas simuladas por dirección: { url: { status, bytes, url } | Error }.
function simulada(mapa) {
    const pedidas = [];
    const pedir = async (u, opc) => {
        pedidas.push({ u, opc });
        const r = mapa[u];
        if (!r) return { status: 404, url: u, bytes: Buffer.from('no') };
        if (r instanceof Error) throw r;
        return { status: 200, url: u, ...r };
    };
    return { pedir, pedidas };
}

describe('Foto desde un enlace · seguridad', () => {
    it('solo https', async () => {
        assert.strictEqual((await E.imagenDeEnlace('http://ejemplo.com/a.gif')).codigo, 'noHttps');
        assert.strictEqual((await E.imagenDeEnlace('ftp://ejemplo.com/a.gif')).codigo, 'noEnlace');
        assert.strictEqual((await E.imagenDeEnlace('no es un enlace')).codigo, 'noEnlace');
        assert.strictEqual((await E.imagenDeEnlace('')).codigo, 'noEnlace');
    });
    it('sin IPs privadas, locales ni de enlace local (también por nombre)', async () => {
        for (const u of ['https://127.0.0.1/a.gif', 'https://10.0.0.5/a.gif', 'https://192.168.1.1/a.gif', 'https://169.254.169.254/latest/meta-data',
            'https://[::1]/a.gif', 'https://[::ffff:127.0.0.1]/a.gif', 'https://[fe80::1]/a.gif', 'https://0.0.0.0/a.gif', 'https://localhost/a.gif',
            // IPv4 escondidas en IPv6 (::7f00:1, NAT64, 6to4) y el resto de fe80::/10 y fec0::/10
            'https://[::127.0.0.1]/a.gif', 'https://[64:ff9b::7f00:1]/a.gif', 'https://[2002:c0a8:101::]/a.gif', 'https://[::ffff:0:7f00:1]/a.gif',
            'https://[fe90::1]/a.gif', 'https://[fec0::1]/a.gif', 'https://198.18.0.1/a.gif']) {
            assert.strictEqual((await E.imagenDeEnlace(u)).codigo, 'noPermitido', u);
        }
    });
    it('una redirección a una IP privada o a http se corta antes de pedirla', async () => {
        for (const [destino, code] of [['https://192.168.0.10/x.gif', 'EPRIVADA'], ['https://[::1]/x', 'EPRIVADA'], ['https://[64:ff9b::a00:1]/x', 'EPRIVADA'], ['http://ejemplo.com/x.gif', 'EPROTOCOLO']]) {
            const pedidas = [];
            const _get = async (url) => { pedidas.push(url.toString()); return { status: 302, location: destino, bytes: Buffer.alloc(0) }; };
            await assert.rejects(red.pedirSeguro('https://ejemplo.com/a.gif', { soloHttps: true, _get }), { code }, destino);
            assert.deepStrictEqual(pedidas, ['https://ejemplo.com/a.gif'], 'no se llega a pedir la segunda');
        }
        // Un nombre que resuelve a una IP local se para al conectar (la IP que se mira es la que se usa).
        const _get = async (url, opc) => (url.hostname === 'ejemplo.com' ? { status: 301, location: 'https://localhost:9/x.gif', bytes: Buffer.alloc(0) } : red.getUnaVez(url, opc));
        await assert.rejects(red.pedirSeguro('https://ejemplo.com/a.gif', { soloHttps: true, _get }), { code: 'EPRIVADA' });
    });
    it('como mucho 3 redirecciones', async () => {
        let n = 0;
        const _get = async () => { n++; return { status: 302, location: `https://ejemplo.com/${n}`, bytes: Buffer.alloc(0) }; };
        await assert.rejects(red.pedirSeguro('https://ejemplo.com/0', { soloHttps: true, _get }), { code: 'EREDIRECCIONES' });
        assert.strictEqual(n, 4); // la primera y tres saltos
    });
    it('las IPs públicas siguen valiendo', () => {
        for (const ip of ['8.8.8.8', '151.101.1.1', '2a00:1450:4001:80b::200e', '::ffff:8.8.8.8', '64:ff9b::808:808']) assert.strictEqual(red.ipEnRangoPrivado(ip), false, ip);
    });
    it('sin usuario ni contraseña en el enlace', async () => {
        await assert.rejects(red.pedirSeguro('https://yo:clave@ejemplo.com/a.gif', { soloHttps: true, _get: async () => assert.fail('no se pide') }), { code: 'EPROTOCOLO' });
    });
});

describe('Foto desde un enlace · descarga', () => {
    let servidor; let base;
    const redLocal = { lookup: dns.lookup };
    before(async () => {
        servidor = http.createServer((req, res) => {
            if (req.url === '/grande') {
                // Sin Content-Length y sin parar de mandar: se tiene que cortar al pasar del límite.
                res.writeHead(200, { 'Content-Type': 'image/gif' });
                const trozo = Buffer.alloc(256 * 1024, 1);
                const mandar = () => { while (res.write(trozo)) { /* llena */ } };
                res.on('drain', mandar);
                mandar();
                return;
            }
            if (req.url === '/lenta') return; // no contesta nunca
            res.writeHead(200, { 'Content-Type': 'image/gif' });
            res.end(gif());
        });
        servidor.keepAliveTimeout = 1;
        await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
        base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(() => { servidor.closeAllConnections?.(); servidor.close(); });

    it('corta por tamaño mientras lee (no espera al final ni mira Content-Length)', async () => {
        const antes = Date.now();
        await assert.rejects(red.getUnaVez(new URL(`${base}/grande`), { maxBytes: 1024 * 1024, timeoutMs: 5000, _red: redLocal }), { code: 'EGRANDE' });
        assert.ok(Date.now() - antes < 4000);
    });
    it('tiempo límite para toda la petición', async () => {
        await assert.rejects(red.getUnaVez(new URL(`${base}/lenta`), { maxBytes: 1024, timeoutMs: 60000, hasta: Date.now() + 300, _red: redLocal }), { code: 'ETIEMPO' });
    });
    it('sin la red de pruebas, el servidor local no se puede pedir', async () => {
        await assert.rejects(red.getUnaVez(new URL(`${base}/gif`), { maxBytes: 1024, timeoutMs: 2000 }), { code: 'EPRIVADA' });
    });
    it('lo grande y lo que no es imagen se explica claro', async () => {
        const grande = Object.assign(new Error('x'), { code: 'EGRANDE' });
        let r = await E.imagenDeEnlace('https://ejemplo.com/a.gif', simulada({ 'https://ejemplo.com/a.gif': grande }));
        assert.deepStrictEqual(r, { error: 'Pesa demasiado (máx. 8 MB).', codigo: 'grande' });
        r = await E.imagenDeEnlace('https://ejemplo.com/pagina', simulada({ 'https://ejemplo.com/pagina': { bytes: Buffer.from('<html>hola</html>') } }));
        assert.deepStrictEqual(r, { error: 'Ese enlace no es una imagen.', codigo: 'noImagen' });
        r = await E.imagenDeEnlace('https://ejemplo.com/no-esta.gif', simulada({}));
        assert.strictEqual(r.error, 'No se pudo abrir el enlace.');
    });
    it('acepta un GIF y lo pide con las reglas seguras', async () => {
        const s = simulada({ 'https://ejemplo.com/a.gif': { bytes: gif() } });
        const r = await E.imagenDeEnlace('  https://ejemplo.com/a.gif ', s);
        assert.ok(r.buffer.equals(gif()));
        const opc = s.pedidas[0].opc;
        assert.strictEqual(opc.soloHttps, true);
        assert.ok(opc.limiteMs <= E.LIMITE_MS);
        assert.strictEqual(opc.maxBytes, 8 * 1024 * 1024);
        assert.strictEqual(P.revisarImagen(r.buffer, 'avatar').ext, 'gif');
    });
});

describe('Foto desde un enlace · Pinterest', () => {
    it('saca el GIF original del pin (no el de un pin relacionado)', () => {
        const lista = E.imagenesDePin(HTML_PIN);
        assert.strictEqual(lista[0], `https://i.pinimg.com/originals/${HASH}.gif`);
        assert.ok(!lista.some((u) => u.includes(OTRO)));
        assert.ok(lista.includes(`https://i.pinimg.com/736x/${HASH}.jpg`), 'la pequeña queda de reserva');
        // Sin el JSON: se construye el original desde og:image.
        assert.strictEqual(E.imagenesDePin(`<meta property="og:image" content="https://i.pinimg.com/564x/${HASH}.jpg">`)[0], `https://i.pinimg.com/originals/${HASH}.gif`);
        assert.deepStrictEqual(E.imagenesDePin('<html>nada</html>'), []);
    });
    it('un pin se descarga entero: la página y luego el GIF', async () => {
        const pin = 'https://es.pinterest.com/pin/2744449767530894/';
        const s = simulada({ [pin]: { bytes: Buffer.from(HTML_PIN) }, [`https://i.pinimg.com/originals/${HASH}.gif`]: { bytes: gif() } });
        const r = await E.imagenDeEnlace(pin, s);
        assert.ok(r.buffer.equals(gif()));
        assert.deepStrictEqual(s.pedidas.map((p) => p.u), [pin, `https://i.pinimg.com/originals/${HASH}.gif`]);
        assert.ok(s.pedidas.every((p) => p.opc.soloHttps));
    });
    it('i.pinimg.com en .jpg: si existe el GIF en originals, se prefiere', async () => {
        const jpgUrl = `https://i.pinimg.com/736x/${HASH}.jpg`;
        let r = await E.imagenDeEnlace(jpgUrl, simulada({ [`https://i.pinimg.com/originals/${HASH}.gif`]: { bytes: gif() }, [jpgUrl]: { bytes: jpg() } }));
        assert.strictEqual(P.revisarImagen(r.buffer, 'avatar').ext, 'gif');
        // Si no hay GIF (403/404), vale la que se pegó.
        r = await E.imagenDeEnlace(jpgUrl, simulada({ [jpgUrl]: { bytes: jpg() } }));
        assert.ok(r.buffer.equals(jpg()));
    });
    it('pin.it que no acaba en Pinterest, o pin sin imagen, no vale', async () => {
        const pedir = async () => ({ status: 200, url: 'https://otra-web.com/', bytes: Buffer.from(HTML_PIN) });
        assert.strictEqual((await E.imagenDeEnlace('https://pin.it/abc123', { pedir })).codigo, 'noAbre');
        const vacia = simulada({ 'https://www.pinterest.com/pin/1/': { bytes: Buffer.from('<html></html>') } });
        assert.strictEqual((await E.imagenDeEnlace('https://www.pinterest.com/pin/1/', vacia)).codigo, 'pinSinImagen');
        // Una página que no es de pin no se trata como Pinterest.
        assert.ok(!E.esPinterest('pinterest.com.evil.com'));
        assert.ok(E.esPinterest('es.pinterest.com') && E.esPinterest('pinterest.co.uk') && E.esPinterest('pin.it'));
    });
});

// MP4 mínimo hecho a mano: ftyp + moov/mvhd con la duración (segundos × escala).
function mp4(segundos, marca = 'isom', relleno = 0) {
    const caja = (tipo, cuerpo) => { const c = Buffer.alloc(8); c.writeUInt32BE(8 + cuerpo.length); c.write(tipo, 4, 'ascii'); return Buffer.concat([c, cuerpo]); };
    const ftyp = caja('ftyp', Buffer.concat([Buffer.from(marca, 'ascii'), Buffer.alloc(4), Buffer.from(marca, 'ascii')]));
    const mvhd = Buffer.alloc(100);
    mvhd.writeUInt32BE(1000, 12);
    mvhd.writeUInt32BE(Math.round(segundos * 1000), 16);
    return Buffer.concat([ftyp, caja('moov', caja('mvhd', mvhd)), relleno ? caja('mdat', Buffer.alloc(relleno)) : Buffer.alloc(0)]);
}
function webm(segundos) {
    const cab = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, ...Buffer.from('webm')]);
    const dur = Buffer.alloc(4); dur.writeFloatBE(segundos * 1000);
    return Buffer.concat([cab, Buffer.from([0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, 0x44, 0x89, 0x84]), dur, Buffer.alloc(16)]);
}

describe('Vídeo como foto o portada', () => {
    it('MP4 y WebM por los bytes; MOV y HEIC no', () => {
        assert.strictEqual(P.tipoArchivo(mp4(3)), 'mp4');
        assert.strictEqual(P.tipoArchivo(mp4(3, 'mp42')), 'mp4');
        assert.strictEqual(P.tipoArchivo(mp4(3, 'avc1')), 'mp4');
        assert.strictEqual(P.tipoArchivo(webm(3)), 'webm');
        assert.strictEqual(P.tipoArchivo(mp4(3, 'qt  ')), null);
        assert.strictEqual(P.tipoArchivo(mp4(3, 'heic')), null);
        assert.strictEqual(P.tipoArchivo(Buffer.from('....ftypisom')), null, 'muy corto');
    });
    it('hasta 15 segundos y 8 MB', () => {
        assert.deepStrictEqual(P.revisarImagen(mp4(3), 'avatar'), { ext: 'mp4', segundos: 3 });
        assert.strictEqual(P.revisarImagen(webm(4), 'portada').ext, 'webm');
        assert.match(P.revisarImagen(mp4(30), 'portada').error, /15 segundos/);
        assert.match(P.revisarImagen(webm(40), 'portada').error, /15 segundos/);
        assert.match(P.revisarImagen(mp4(3, 'isom', P.LIMITE_VIDEO), 'avatar').error, /8 MB/);
        const sinMoov = mp4(3).subarray(0, 20);
        assert.match(P.revisarImagen(Buffer.concat([sinMoov, Buffer.alloc(20)]), 'avatar').error, /leer el vídeo/);
    });
    it('se guarda tal cual, sin recodificar', async () => {
        const v = mp4(2);
        const r = await P.prepararImagen(v, 'portada');
        assert.strictEqual(r.ext, 'mp4');
        assert.ok(r.buffer.equals(v));
    });
    it('un vídeo por enlace también vale', async () => {
        const r = await E.imagenDeEnlace('https://ejemplo.com/v.mp4', simulada({ 'https://ejemplo.com/v.mp4': { bytes: mp4(5) } }));
        assert.strictEqual(P.revisarImagen(r.buffer, 'avatar').ext, 'mp4');
    });
});
