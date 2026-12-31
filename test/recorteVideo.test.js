// 2.9.31: tramo de los vídeos del perfil (utils/recorteVideo.js + rutas /portal/perfil/video y /tramo).
// Con ffmpeg se corta sin recodificar; sin él se guarda entero con su inicio y fin. Las pruebas que
// necesitan ffmpeg (para crear el vídeo de prueba) se saltan si no está.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const express = require('express');
const mongoose = require('mongoose');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sokyo-tramo-'));
process.env.PERFIL_DIR = DIR;
const P = require('../utils/perfilUsuario.js');
const R = require('../utils/recorteVideo.js');

const hayFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
// Vídeo H.264 de prueba (`segundos` de largo, un fotograma clave por segundo; con ruido si se pide mucho peso).
function video(segundos, kbps = 300, gop = 25) {
    const f = path.join(DIR, `prueba-${segundos}-${kbps}-${gop}.mp4`);
    spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=320x240:rate=25:duration=${segundos}`, ...(kbps > 1000 ? ['-vf', 'noise=alls=80:allf=t'] : []), '-c:v', 'libx264', '-b:v', `${kbps}k`, '-minrate', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${kbps}k`, '-g', String(gop), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', f]);
    return fs.readFileSync(f);
}

const URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/sokyo_t_tramo?replicaSet=rs0';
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
    delete process.env.FFMPEG_PATH; R._olvidar();
    if (hayMongo) await mongoose.connection.db.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    fs.rmSync(DIR, { recursive: true, force: true });
});

describe('Tramo de vídeo · reglas', () => {
    it('acota el tramo a 15 s y al vídeo', () => {
        assert.deepStrictEqual(R.tramoValido({ inicio: 5, fin: 40 }, 60), { inicio: 5, fin: 20 });
        assert.deepStrictEqual(R.tramoValido({ inicio: -3, fin: 4 }, 60), { inicio: 0, fin: 4 });
        assert.deepStrictEqual(R.tramoValido({ inicio: 58, fin: 70 }, 60), { inicio: 58, fin: 60 });
        assert.deepStrictEqual(R.tramoValido({ inicio: 0 }, 30), { inicio: 0, fin: 15 });
        assert.strictEqual(R.tramoValido({ inicio: 10, fin: 10.1 }, 60), null, 'menos de medio segundo no vale');
        assert.strictEqual(R.tramoValido(null, 60), null);
        assert.deepStrictEqual(R.tramoValido({ inicio: 'x', fin: '3' }, 60), { inicio: 0, fin: 3 });
    });
    it('el vídeo entero no es un tramo', () => {
        assert.ok(R.esEntero({ inicio: 0, fin: 10 }, 10));
        assert.ok(!R.esEntero({ inicio: 1, fin: 10 }, 10));
        assert.ok(R.esEntero(null, 10));
    });
});

describe('Tramo de vídeo · corte con ffmpeg', () => {
    it('corta sin recodificar y el trozo dura lo pedido', { skip: !hayFfmpeg && 'sin ffmpeg' }, async () => {
        R._olvidar();
        const original = video(30);
        assert.match(P.revisarImagen(original, 'portada').error, /15 segundos/, 'sin tramo, 30 s no vale');
        assert.strictEqual(P.revisarImagen(original, 'portada', { conTramo: true }).segundos, 30);
        const cortado = await R.recortar(original, 'mp4', { inicio: 5, fin: 12 });
        assert.ok(cortado && cortado.length < original.length);
        const dur = P.duracionVideo(cortado, 'mp4');
        assert.ok(dur > 6 && dur < 8.5, `dura ${dur}`);
        assert.strictEqual(P.tipoArchivo(cortado), 'mp4');
    });
    it('si ffmpeg no está, no corta (y no rompe)', async () => {
        process.env.FFMPEG_PATH = path.join(DIR, 'no-existe-ffmpeg');
        R._olvidar();
        assert.strictEqual(R.hayFfmpeg(), false);
        assert.strictEqual(await R.recortar(Buffer.from('x'), 'mp4', { inicio: 0, fin: 3 }), null);
        delete process.env.FFMPEG_PATH;
        R._olvidar();
    });
});

describe('Tramo de vídeo · rutas', () => {
    let srv, base;
    before(() => {
        const portalAuth = (req, res, next) => { const id = req.get('x-usuario'); if (!id) return res.status(401).end(); req.usuario = { id, username: `u${id}` }; next(); };
        const client = { guilds: { cache: new Map() }, users: { cache: new Map(), fetch: async () => null } };
        const app = express();
        app.use(express.json({ limit: '12mb' }));
        app.use('/api', require('../api/routes/perfil.js')({ portalAuth, client, limiteSubidas: { permitir: () => null } }));
        srv = app.listen(0);
        srv.keepAliveTimeout = 120000; // crear los vídeos de prueba tarda: que no se cierre la conexión entre medias
        base = `http://127.0.0.1:${srv.address().port}/api`;
    });
    after(() => srv?.close());
    const subirVideo = (quien, tipo, buffer, q = {}) => fetch(`${base}/portal/perfil/video?${new URLSearchParams({ tipo, ...q })}`, { method: 'POST', headers: { 'x-usuario': quien, 'Content-Type': 'video/mp4' }, body: buffer });
    const ponerTramo = (quien, cuerpo) => fetch(`${base}/portal/perfil/tramo`, { method: 'POST', headers: { 'x-usuario': quien, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const guardado = (url) => fs.readFileSync(path.join(DIR, path.basename(url)));

    it('sin sesión nada, y solo vídeos', async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        assert.strictEqual((await fetch(`${base}/portal/perfil/video?tipo=avatar`, { method: 'POST', body: 'x' })).status, 401);
        assert.strictEqual((await subirVideo('801', 'avatar', Buffer.from('GIF89a no es un vídeo'))).status, 400);
        assert.strictEqual((await subirVideo('801', 'toString', Buffer.from('x'))).status, 400);
    });
    it('con ffmpeg: un vídeo de 30 s con tramo se guarda cortado', { skip: !hayFfmpeg && 'sin ffmpeg' }, async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        R._olvidar();
        const original = video(30);
        const res = await subirVideo('802', 'portada', original, { inicio: '3', fin: '10' });
        assert.strictEqual(res.status, 200);
        const r = await res.json();
        assert.deepStrictEqual([r.video, r.inicio, r.fin], [true, null, null]);
        const dur = P.duracionVideo(guardado(r.url), 'mp4');
        assert.ok(dur > 6 && dur < 8.5, `dura ${dur}`);
        // Cambiar el tramo del ya guardado: se corta otra vez y la anterior se borra.
        const t2 = await ponerTramo('802', { tipo: 'portada', inicio: 1, fin: 4 });
        assert.strictEqual(t2.status, 200);
        const r2 = await t2.json();
        assert.notStrictEqual(r2.url, r.url);
        assert.ok(!fs.existsSync(path.join(DIR, path.basename(r.url))), 'el vídeo anterior se borra');
        const d2 = P.duracionVideo(guardado(r2.url), 'mp4');
        assert.ok(d2 > 2 && d2 < 4.6, `dura ${d2}`);
        // Otra persona no toca este vídeo.
        assert.strictEqual((await ponerTramo('803', { tipo: 'portada', inicio: 0, fin: 2 })).status, 400);
    });
    it('con ffmpeg: lo que sobra delante (fotograma clave anterior) se salta al reproducir', { skip: !hayFfmpeg && 'sin ffmpeg' }, async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        R._olvidar();
        const r = await (await subirVideo('807', 'avatar', video(30, 300, 1000), { inicio: '5', fin: '12' })).json();
        const dur = P.duracionVideo(guardado(r.url), 'mp4');
        assert.ok(r.inicio > 4 && r.inicio < 6, `inicio ${r.inicio}`);
        assert.ok(Math.abs(r.fin - dur) < 0.05 && Math.abs(r.fin - r.inicio - 7) < 0.6, `${r.inicio}-${r.fin} de ${dur}`);
    });
    it('con ffmpeg: si el tramo sigue pasando de 8 MB, lo dice', { skip: !hayFfmpeg && 'sin ffmpeg' }, async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        R._olvidar();
        const pesado = video(16, 5000); // ~10 MB
        assert.ok(pesado.length > P.LIMITE_VIDEO);
        const r = await subirVideo('804', 'avatar', pesado, { inicio: '0', fin: '15' });
        assert.strictEqual(r.status, 400);
        assert.match((await r.json()).error, /tramo/);
        const ok = await subirVideo('804', 'avatar', pesado, { inicio: '0', fin: '5' });
        assert.strictEqual(ok.status, 200);
        assert.ok(guardado((await ok.json()).url).length <= P.LIMITE_VIDEO);
    });
    it('desde un enlace: un vídeo largo se queda con los 15 primeros segundos', { skip: !hayFfmpeg && 'sin ffmpeg' }, async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        R._olvidar();
        const original = video(30);
        const red = require('../utils/redSegura.js');
        const antes = red.pedirSeguro;
        red.pedirSeguro = async (u) => ({ status: 200, url: u, bytes: original });
        try {
            const res = await fetch(`${base}/portal/perfil/imagen-enlace`, { method: 'POST', headers: { 'x-usuario': '806', 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'portada', url: 'https://ejemplo.com/v.mp4' }) });
            assert.strictEqual(res.status, 200);
            const r = await res.json();
            assert.strictEqual(r.video, true);
            const dur = P.duracionVideo(guardado(r.url), 'mp4');
            assert.ok(dur > 14 && dur < 16.5, `dura ${dur}`);
        } finally { red.pedirSeguro = antes; }
    });
    it('sin ffmpeg: se guarda entero con su inicio y fin (y más de 8 MB no vale)', { skip: !hayFfmpeg && 'sin ffmpeg para crear el vídeo' }, async (t) => {
        if (!hayMongo) return t.skip('sin MongoDB');
        const original = video(30);
        const pesado = video(16, 5000);
        process.env.FFMPEG_PATH = path.join(DIR, 'no-existe-ffmpeg');
        R._olvidar();
        try {
            const res = await subirVideo('805', 'avatar', original, { inicio: '4', fin: '30' });
            assert.strictEqual(res.status, 200);
            const r = await res.json();
            assert.deepStrictEqual([r.inicio, r.fin], [4, 19], 'acotado a 15 s');
            assert.ok(guardado(r.url).equals(original), 'el archivo, tal cual');
            const doc = await require('../models/PerfilUsuario.js').findOne({ userId: '805' }).lean();
            assert.deepStrictEqual([doc.avatar.inicio, doc.avatar.fin], [4, 19]);
            // Cambiar el tramo: solo se apunta.
            const r2 = await (await ponerTramo('805', { tipo: 'avatar', inicio: 10, fin: 12 })).json();
            assert.deepStrictEqual([r2.url, r2.inicio, r2.fin], [r.url, 10, 12]);
            // Sin tramo, un vídeo largo se queda con los 15 primeros segundos.
            const r3 = await (await subirVideo('805', 'portada', original)).json();
            assert.deepStrictEqual([r3.inicio, r3.fin], [0, 15]);
            const grande = await subirVideo('805', 'avatar', pesado, { inicio: '0', fin: '5' });
            assert.strictEqual(grande.status, 413, 'se corta antes de leerlo entero');
            assert.match((await grande.json()).error, /8 MB/);
        } finally {
            delete process.env.FFMPEG_PATH;
            R._olvidar();
        }
    });
});
