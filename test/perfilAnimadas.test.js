// 2.9.30: «No se mueve la imagen». Las fotos de perfil y portadas que se mueven (GIF, WebP animado,
// PNG animado y vídeo) se guardan TAL CUAL: nunca pasan por el lienzo, que las deja en un fotograma.
// Antes, un WebP animado (muchos «GIF» que se bajan de Discord, Tenor o Google) se convertía a WebP fijo.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sokyo-animadas-'));
process.env.PERFIL_DIR = DIR;
const P = require('../utils/perfilUsuario.js');

const URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/sokyo_t_animadas?replicaSet=rs0';
let hayMongo = false;
const consola = { error: console.error, warn: console.warn };
before(async () => {
    console.error = () => {}; console.warn = () => {};
    try {
        await mongoose.connect(URL, { serverSelectionTimeoutMS: 2500 });
        await mongoose.connection.db.dropDatabase();
        hayMongo = true;
    } catch { hayMongo = false; }
});
after(async () => {
    console.error = consola.error; console.warn = consola.warn;
    if (hayMongo) await mongoose.connection.db.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    fs.rmSync(DIR, { recursive: true, force: true });
});

// GIF animado de verdad: 3 fotogramas de 8×8 de colores distintos.
function gifAnimado(fotogramas = 3) {
    const { GifWriter } = require('omggif');
    const buf = Buffer.alloc(4096);
    const w = new GifWriter(buf, 8, 8, { loop: 0, palette: [0xff0000, 0x00ff00, 0x0000ff, 0xffffff] });
    for (let i = 0; i < fotogramas; i++) w.addFrame(0, 0, 8, 8, new Array(64).fill(i % 4), { delay: 10 });
    return buf.subarray(0, w.end());
}
// WebP animado: RIFF + VP8X (con la marca de animación) + ANIM + un ANMF por fotograma (+ EXIF si se pide).
function webpAnimado(fotogramas = 3, ancho = 40, alto = 20, { exif = false } = {}) {
    const bloque = (tipo, datos) => {
        const cab = Buffer.alloc(8); cab.write(tipo, 0, 'ascii'); cab.writeUInt32LE(datos.length, 4);
        return Buffer.concat([cab, datos, datos.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
    };
    const vp8x = Buffer.alloc(10); vp8x[0] = 0x02; vp8x.writeUIntLE(ancho - 1, 4, 3); vp8x.writeUIntLE(alto - 1, 7, 3);
    const partes = [bloque('VP8X', vp8x), bloque('ANIM', Buffer.alloc(6))];
    for (let i = 0; i < fotogramas; i++) partes.push(bloque('ANMF', Buffer.alloc(17)));
    if (exif) { vp8x[0] |= 0x08; partes[0] = bloque('VP8X', vp8x); partes.push(bloque('EXIF', Buffer.from('Exif GPS 40.4,-3.7'))); }
    const cuerpo = Buffer.concat([Buffer.from('WEBP'), ...partes]);
    const riff = Buffer.alloc(8); riff.write('RIFF', 0, 'ascii'); riff.writeUInt32LE(cuerpo.length, 4);
    return Buffer.concat([riff, cuerpo]);
}
// PNG animado (APNG): firma + IHDR + acTL antes de IDAT, un fcTL por fotograma. `dice`: lo que pone acTL.
function apng(fotogramas = 4, { dice = fotogramas, texto = false } = {}) {
    const bloque = (tipo, datos) => { const b = Buffer.alloc(12 + datos.length); b.writeUInt32BE(datos.length, 0); b.write(tipo, 4, 'ascii'); datos.copy(b, 8); return b; };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(30, 0); ihdr.writeUInt32BE(30, 4); ihdr[8] = 8; ihdr[9] = 6;
    const actl = Buffer.alloc(8); actl.writeUInt32BE(dice, 0);
    const marcos = [];
    for (let i = 0; i < fotogramas; i++) marcos.push(bloque('fcTL', Buffer.alloc(26)), bloque(i ? 'fdAT' : 'IDAT', Buffer.alloc(4)));
    const extra = texto ? [bloque('tEXt', Buffer.from('GPS\u000040.4,-3.7'))] : [];
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloque('IHDR', ihdr), ...extra, bloque('acTL', actl), ...marcos, bloque('IEND', Buffer.alloc(0))]);
}
const fotogramasGif = (b) => new (require('omggif').GifReader)(new Uint8Array(b)).numFrames();

describe('Perfil · fotos que se mueven', () => {
    it('cuenta los fotogramas de WebP y PNG animados (y 1 si son fijos)', () => {
        assert.strictEqual(P.fotogramasAnimados(webpAnimado(5), 'webp'), 5);
        assert.strictEqual(P.fotogramasAnimados(apng(4), 'png'), 4);
        const ihdrSolo = apng(1);
        assert.strictEqual(P.fotogramasAnimados(ihdrSolo, 'png'), 1);
    });
    it('el GIF animado se guarda tal cual, con todos sus fotogramas', async () => {
        const g = gifAnimado(3);
        assert.strictEqual(g.toString('ascii', 0, 6), 'GIF89a');
        const r = await P.prepararImagen(g, 'avatar');
        assert.strictEqual(r.ext, 'gif');
        assert.strictEqual(r.animada, true);
        assert.ok(r.buffer.equals(g));
        assert.strictEqual(fotogramasGif(r.buffer), 3);
    });
    it('el WebP y el PNG animados NO se pasan a WebP fijo', async () => {
        const w = webpAnimado(3);
        const rw = await P.prepararImagen(w, 'portada');
        assert.deepStrictEqual([rw.ext, rw.animada, rw.buffer.equals(w)], ['webp', true, true]);
        const a = apng(4);
        const ra = await P.prepararImagen(a, 'avatar');
        assert.deepStrictEqual([ra.ext, ra.animada, ra.buffer.equals(a)], ['png', true, true]);
    });
    it('cuenta los fotogramas que trae el PNG, no solo los que dice traer', () => {
        assert.strictEqual(P.fotogramasAnimados(apng(700, { dice: 2 }), 'png'), 700);
        assert.match(P.revisarImagen(apng(700, { dice: 2 }), 'avatar').error, /demasiado larga/);
    });
    it('a las animadas se les quitan la ubicación y los datos de la cámara', async () => {
        const w = await P.prepararImagen(webpAnimado(3, 40, 20, { exif: true }), 'avatar');
        assert.ok(!w.buffer.includes('GPS') && !w.buffer.includes('EXIF'));
        assert.strictEqual(w.buffer[20] & 0x08, 0, 'sin la marca de EXIF');
        assert.strictEqual(w.buffer.readUInt32LE(4), w.buffer.length - 8, 'tamaño RIFF bien');
        assert.strictEqual(P.fotogramasAnimados(w.buffer, 'webp'), 3);
        const a = await P.prepararImagen(apng(3, { texto: true }), 'avatar');
        assert.ok(!a.buffer.includes('GPS') && !a.buffer.includes('tEXt'));
        assert.strictEqual(P.fotogramasAnimados(a.buffer, 'png'), 3);
    });
    it('las animadas tienen los límites de los GIF (8 MB, 1600 px)', () => {
        assert.match(P.revisarImagen(webpAnimado(3, 2000, 100), 'portada').error, /1600 px/);
        assert.ok(!P.revisarImagen(Buffer.concat([webpAnimado(3), Buffer.alloc(5 * 1024 * 1024)]), 'portada').error, '5 MB animada vale');
    });
});

describe('Perfil · la ruta guarda el archivo que se mueve', () => {
    it('subir un GIF animado y un WebP animado deja el mismo archivo en disco', async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        const portalAuth = (req, res, next) => { req.usuario = { id: '777', username: 'u' }; next(); };
        const client = { guilds: { cache: new Map() }, users: { cache: new Map(), fetch: async () => null } };
        const app = express();
        app.use(express.json({ limit: '12mb' }));
        app.use('/api', require('../api/routes/perfil.js')({ portalAuth, client, limiteSubidas: { permitir: () => null } }));
        const srv = app.listen(0);
        try {
            const base = `http://127.0.0.1:${srv.address().port}/api`;
            for (const [buffer, ext] of [[gifAnimado(3), 'gif'], [webpAnimado(3), 'webp']]) {
                const res = await fetch(`${base}/portal/perfil/imagen`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'avatar', datos: `data:image/${ext};base64,${buffer.toString('base64')}` }) });
                assert.strictEqual(res.status, 200);
                const r = await res.json();
                assert.strictEqual(r.animada, true);
                assert.match(r.url, new RegExp(`\\.${ext}$`));
                const guardado = fs.readFileSync(path.join(DIR, path.basename(r.url)));
                assert.ok(guardado.equals(buffer), `${ext}: se guarda tal cual`);
                if (ext === 'gif') assert.strictEqual(fotogramasGif(guardado), 3);
            }
        } finally { srv.close(); }
    });
});
