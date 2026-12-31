// 2.9.24: perfil de «Mi cuenta» (utils/perfilUsuario.js + api/routes/perfil.js). Solo el propio perfil,
// límites y tipos de las fotos, roles que vienen del servidor, orden de los widgets y «Mis mascotas»
// solo para los propietarios del bot. Lo que toca la base de datos usa MongoDB local (`sokyo_t_perfil`).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sokyo-perfil-'));
process.env.PERFIL_DIR = DIR;
const P = require('../utils/perfilUsuario.js');
const PerfilUsuario = require('../models/PerfilUsuario.js');

const URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/sokyo_t_perfil?replicaSet=rs0';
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
const conMongo = (t) => { if (!hayMongo) { t.skip('sin MongoDB'); return false; } return true; };

// PNG de verdad (con @napi-rs/canvas) y cabeceras falsas para probar los límites sin crear archivos enormes.
async function png(ancho, alto) {
    const { createCanvas } = require('@napi-rs/canvas');
    const c = createCanvas(ancho, alto);
    c.getContext('2d').fillRect(0, 0, ancho, alto);
    return c.encode('png');
}
function cabeceraPng(ancho, alto) {
    const b = Buffer.alloc(64);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
    b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(ancho, 16); b.writeUInt32BE(alto, 20);
    return b;
}
const gifMinimo = () => Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'); // 1×1, un fotograma
const dataUrl = (b, mime = 'image/png') => `data:${mime};base64,${b.toString('base64')}`;

describe('Perfil · reglas puras', () => {
    it('lo que no se reconoce no se guarda (tampoco otro userId)', () => {
        const set = P.limpiarCambios({ userId: '123456789012345678', _id: 'x', nombre: { texto: '  Hola\u0000 mundo  ', fuente: 'medieval', c1: '#abcdef', c2: 'rojo' } });
        assert.ok(!('userId' in set) && !('_id' in set));
        assert.strictEqual(set['nombre.texto'], 'Hola mundo');
        assert.strictEqual(set['nombre.fuente'], 'medieval');
        assert.strictEqual(set['nombre.c1'], '#abcdef');
        assert.ok(!('nombre.c2' in set), 'un color que no es #rrggbb no se guarda');
        assert.strictEqual(P.limpiarCambios({ nombre: { fuente: 'comic-sans' } })['nombre.fuente'], 'normal');
    });
    it('encuadre y zoom dentro de sus límites', () => {
        const set = P.limpiarCambios({ avatar: { x: 150, y: -3, zoom: 9 }, portada: { zoom: 'x' } });
        assert.deepStrictEqual([set['avatar.x'], set['avatar.y'], set['avatar.zoom'], set['portada.zoom']], [100, 0, 3, 1]);
    });
    it('estado: emoji de texto o imagen del CDN de Discord, nada más', () => {
        assert.strictEqual(P.limpiarCambios({ estado: { emoji: '🌸' } })['estado.emoji'], '🌸');
        assert.strictEqual(P.limpiarCambios({ estado: { emoji: 'hola' } })['estado.emoji'], '');
        const bueno = 'https://cdn.discordapp.com/emojis/123456789012345678.gif?size=64';
        assert.strictEqual(P.limpiarCambios({ estado: { imagen: bueno } })['estado.imagen'], bueno);
        assert.strictEqual(P.limpiarCambios({ estado: { imagen: 'https://malo.example/emojis/123456789012345678.png' } })['estado.imagen'], '');
        assert.strictEqual(P.limpiarCambios({ estado: { texto: 'x'.repeat(200) } })['estado.texto'].length, 60);
    });
    it('etiquetas propias: como mucho 8, sin vacías', () => {
        const set = P.limpiarCambios({ etiquetas: [{ texto: 'ella' }, { texto: ' ' }, ...Array.from({ length: 12 }, (_, i) => ({ texto: `t${i}`, color: '#112233' }))] });
        assert.strictEqual(set.etiquetas.length, 8);
        assert.strictEqual(set.etiquetas[0].texto, 'ella');
    });
    it('orden de widgets: se respeta, sin repetidos ni desconocidos; vacío vale', () => {
        assert.deepStrictEqual(P.widgetsValidos(['musica', 'tarjeta', 'musica', 'hackeo', 'tickets']), ['musica', 'tarjeta', 'tickets']);
        assert.deepStrictEqual(P.widgetsValidos([]), []);
        assert.deepStrictEqual(P.widgetsValidos('x'), P.WIDGETS_DE_FABRICA);
        assert.deepStrictEqual(P.limpiarCambios({ widgets: ['tienda', 'tarjeta'] }).widgets, ['tienda', 'tarjeta']);
    });
    it('«Mis mascotas»: no sale de fábrica y solo lo guardan los propietarios', () => {
        assert.ok(!P.WIDGETS_DE_FABRICA.includes('mascotas'));
        assert.deepStrictEqual(P.widgetsValidos(['mascotas', 'tienda']), ['tienda']);
        assert.deepStrictEqual(P.widgetsValidos(['mascotas', 'tienda'], { owner: true }), ['mascotas', 'tienda']);
        assert.ok(!P.widgetsDisponibles().includes('mascotas'));
        assert.ok(P.widgetsDisponibles({ owner: true }).includes('mascotas'));
        assert.deepStrictEqual(P.limpiarCambios({ widgets: ['mascotas'] }).widgets, []);
    });
    it('roles del servidor: sin @everyone ni de bots, del más alto al más bajo, con su color', () => {
        const rol = (id, name, position, extra = {}) => ({ id, name, position, color: 0, managed: false, ...extra });
        const member = { guild: { id: 'G' }, roles: { cache: new Map([
            ['G', rol('G', '@everyone', 0)],
            ['1', rol('1', 'Miembro', 1)],
            ['2', rol('2', 'Moderación', 5, { color: 0xff8800 })],
            ['3', rol('3', 'Bot', 9, { managed: true })],
        ]) } };
        assert.deepStrictEqual(P.rolesDeMiembro(member), [{ id: '2', nombre: 'Moderación', color: '#ff8800' }, { id: '1', nombre: 'Miembro', color: '' }]);
        assert.deepStrictEqual(P.rolesDeMiembro(null), []);
    });
    it('etiquetas: roles (menos los quitados, con sus cambios) y luego las propias', () => {
        const e = P.etiquetasDePerfil({
            roles: [{ id: '2', nombre: 'Moderación', color: '#ff8800' }, { id: '1', nombre: 'Miembro', color: '' }],
            ocultos: ['1'], cambios: [{ id: '2', texto: 'Mod', color: '' }], propias: [{ texto: 'ella', color: '#ff00ff' }],
        });
        assert.deepStrictEqual(e, [{ origen: 'rol', id: '2', texto: 'Mod', color: '#ff8800' }, { origen: 'propia', texto: 'ella', color: '#ff00ff' }]);
    });
});

describe('Perfil · fotos (tipo real y límites)', () => {
    it('el tipo se mira por los bytes, no por el nombre', () => {
        assert.match(P.revisarImagen(Buffer.from('esto es un texto que dice ser png'), 'avatar').error, /no es una imagen/);
        assert.match(P.revisarImagen(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'portada').error, /no es una imagen/);
        assert.strictEqual(P.revisarImagen(gifMinimo(), 'avatar').ext, 'gif');
        assert.match(P.revisarImagen(gifMinimo(), 'fondo').error, /Tipo/);
    });
    it('4 MB las fijas y 8 MB los GIF', () => {
        assert.match(P.revisarImagen(Buffer.concat([cabeceraPng(100, 100), Buffer.alloc(P.LIMITE_IMAGEN)]), 'avatar').error, /4 MB/);
        assert.match(P.revisarImagen(Buffer.concat([gifMinimo(), Buffer.alloc(P.LIMITE_GIF)]), 'avatar').error, /8 MB/);
    });
    it('una imagen enorme (en píxeles) no se abre', () => {
        assert.match(P.revisarImagen(cabeceraPng(20000, 20000), 'portada').error, /demasiado grande/);
        assert.deepStrictEqual(P.dimensiones(cabeceraPng(640, 480), 'png'), { ancho: 640, alto: 480 });
    });
    it('las fijas se reducen y pasan a WebP; los GIF se quedan como están', async () => {
        const r = await P.prepararImagen(await png(1200, 600), 'avatar');
        assert.strictEqual(r.ext, 'webp');
        const img = await require('@napi-rs/canvas').loadImage(r.buffer);
        assert.strictEqual(Math.max(img.width, img.height), P.MAX_LADO.avatar);
        assert.strictEqual((await P.prepararImagen(gifMinimo(), 'portada')).ext, 'gif');
    });
});

describe('Perfil · rutas', () => {
    // Sesión de mentira: la cabecera dice quién eres (como haría portalAuth con el token).
    const portalAuth = (req, res, next) => { const id = req.get('x-usuario'); if (!id) return res.status(401).end(); req.usuario = { id, username: `u${id}` }; next(); };
    const client = { guilds: { cache: new Map() }, users: { cache: new Map(), fetch: async () => null } };
    let frenos = 0;
    const limiteSubidas = { permitir: () => (frenos-- > 0 ? 'Has subido muchas imágenes seguidas. Espera un rato.' : null) };
    const propietarios = new Set(['999']);
    let base; let servidor;
    before(async () => {
        const app = express();
        app.use(express.json({ limit: '12mb' }));
        app.use('/api', require('../api/routes/perfil.js')({ portalAuth, client, limiteSubidas, propietarios }));
        await new Promise((r) => { servidor = app.listen(0, r); });
        base = `http://127.0.0.1:${servidor.address().port}/api`;
    });
    after(() => servidor?.close());
    const pedir = (ruta, quien, opc = {}) => fetch(`${base}${ruta}`, { ...opc, headers: { 'Content-Type': 'application/json', ...(quien ? { 'x-usuario': quien } : {}) } });
    const subir = (quien, tipo, datos) => pedir('/portal/perfil/imagen', quien, { method: 'POST', body: JSON.stringify({ tipo, datos }) });

    it('sin sesión, nada', async () => {
        assert.strictEqual((await pedir('/portal/perfil')).status, 401);
        assert.strictEqual((await pedir('/portal/perfil', null, { method: 'PUT', body: '{}' })).status, 401);
    });
    it('solo se cambia el propio perfil, aunque el cuerpo diga otro usuario', async (t) => {
        if (!conMongo(t)) return;
        const r = await pedir('/portal/perfil', '111', { method: 'PUT', body: JSON.stringify({ userId: '222', nombre: { texto: 'Soy 111' }, widgets: ['musica', 'tarjeta'] }) });
        assert.strictEqual(r.status, 200);
        const d = await r.json();
        assert.strictEqual(d.perfil.nombre.texto, 'Soy 111');
        assert.deepStrictEqual(d.perfil.widgets, ['musica', 'tarjeta']);
        assert.strictEqual(await PerfilUsuario.countDocuments({ userId: '222' }), 0);
        const otro = await (await pedir('/portal/perfil', '222')).json();
        assert.strictEqual(otro.perfil.nombre.texto, '');
        assert.deepStrictEqual(otro.perfil.widgets, P.WIDGETS_DE_FABRICA);
    });
    it('«Mis mascotas» solo para propietarios, también en la API', async (t) => {
        if (!conMongo(t)) return;
        const normal = await (await pedir('/portal/perfil', '111', { method: 'PUT', body: JSON.stringify({ widgets: ['mascotas', 'tienda'] }) })).json();
        assert.deepStrictEqual(normal.perfil.widgets, ['tienda']);
        assert.ok(!normal.widgetsDisponibles.includes('mascotas'));
        assert.strictEqual((await pedir('/portal/mascotas', '111')).status, 403);
        const dueno = await (await pedir('/portal/perfil', '999', { method: 'PUT', body: JSON.stringify({ widgets: ['mascotas', 'tienda'] }) })).json();
        assert.deepStrictEqual(dueno.perfil.widgets, ['mascotas', 'tienda']);
        assert.ok(dueno.widgetsDisponibles.includes('mascotas'));
        assert.strictEqual((await pedir('/portal/mascotas', '999')).status, 200);
    });
    it('subidas: tipo real, límite, freno por persona y la foto vieja se borra', async (t) => {
        if (!conMongo(t)) return;
        assert.strictEqual((await subir('111', 'avatar', dataUrl(Buffer.from('MZ ejecutable que dice ser png')))).status, 400);
        assert.strictEqual((await subir('111', '../../x', dataUrl(await png(10, 10)))).status, 400);
        for (const raro of ['toString', 'constructor', '__proto__']) assert.strictEqual((await subir('111', raro, dataUrl(gifMinimo(), 'image/gif'))).status, 400, raro);
        assert.strictEqual((await pedir('/portal/perfil/imagen/toString', '111', { method: 'DELETE' })).status, 400);
        assert.strictEqual((await subir('111', 'avatar', dataUrl(Buffer.concat([cabeceraPng(10, 10), Buffer.alloc(P.LIMITE_IMAGEN)])))).status, 400);
        const ok = await subir('111', 'avatar', dataUrl(await png(900, 900), 'application/octet-stream'));
        assert.strictEqual(ok.status, 200);
        const { url } = await ok.json();
        assert.match(url, /^\/perfil-img\/111-avatar-\d+\.webp$/);
        assert.ok(fs.existsSync(path.join(DIR, path.basename(url))));
        const otra = await (await subir('111', 'avatar', dataUrl(await png(50, 50)))).json();
        assert.ok(!fs.existsSync(path.join(DIR, path.basename(url))), 'la anterior se borra del disco');
        assert.ok(fs.existsSync(path.join(DIR, path.basename(otra.url))));
        frenos = 1;
        assert.strictEqual((await subir('111', 'portada', dataUrl(await png(50, 50)))).status, 429);
        assert.strictEqual((await pedir('/portal/perfil/imagen/avatar', '111', { method: 'DELETE' })).status, 200);
        assert.ok(!fs.existsSync(path.join(DIR, path.basename(otra.url))));
        assert.strictEqual((await PerfilUsuario.findOne({ userId: '111' }).lean()).avatar.url, null);
    });
    it('foto desde un enlace (2.9.29): solo el propio perfil, sin sesión nada y con las mismas reglas', async (t) => {
        if (!conMongo(t)) return;
        const red = require('../utils/redSegura.js');
        const original = red.pedirSeguro;
        const pedidas = [];
        red.pedirSeguro = async (u, opc) => { pedidas.push({ u, opc }); return { status: 200, url: u, bytes: u.endsWith('.gif') ? gifMinimo() : Buffer.from('<html></html>') }; };
        const enlace = (quien, cuerpo) => pedir('/portal/perfil/imagen-enlace', quien, { method: 'POST', body: JSON.stringify(cuerpo) });
        try {
            assert.strictEqual((await enlace(null, { tipo: 'portada', url: 'https://ejemplo.com/a.gif' })).status, 401);
            assert.strictEqual((await enlace('444', { tipo: 'toString', url: 'https://ejemplo.com/a.gif' })).status, 400);
            const http = await enlace('444', { tipo: 'portada', url: 'http://ejemplo.com/a.gif' });
            assert.strictEqual(http.status, 400);
            assert.strictEqual((await http.json()).codigo, 'noHttps');
            const html = await enlace('444', { tipo: 'portada', url: 'https://ejemplo.com/pagina' });
            assert.strictEqual((await html.json()).error, 'Ese enlace no es una imagen.');
            const ok = await enlace('444', { tipo: 'portada', url: 'https://ejemplo.com/a.gif', userId: '555' });
            assert.strictEqual(ok.status, 200);
            const { url, animada } = await ok.json();
            assert.match(url, /^\/perfil-img\/444-portada-\d+\.gif$/);
            assert.ok(animada);
            assert.ok(fs.readFileSync(path.join(DIR, path.basename(url))).equals(gifMinimo()), 'el GIF se guarda tal cual');
            assert.strictEqual((await PerfilUsuario.findOne({ userId: '444' }).lean()).portada.url, url);
            assert.strictEqual(await PerfilUsuario.countDocuments({ userId: '555' }), 0);
            assert.ok(pedidas.every((p) => p.opc.soloHttps));
            frenos = 1; // los mismos frenos que las subidas
            assert.strictEqual((await enlace('444', { tipo: 'avatar', url: 'https://ejemplo.com/b.gif' })).status, 429);
        } finally { red.pedirSeguro = original; frenos = 0; }
    });
    it('vídeo MP4 como portada (2.9.29): se guarda tal cual', async (t) => {
        if (!conMongo(t)) return;
        const caja = (tipo, cuerpo) => { const c = Buffer.alloc(8); c.writeUInt32BE(8 + cuerpo.length); c.write(tipo, 4, 'ascii'); return Buffer.concat([c, cuerpo]); };
        const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(4000, 16);
        const video = Buffer.concat([caja('ftyp', Buffer.from('isom\0\0\0\0isom', 'ascii')), caja('moov', caja('mvhd', mvhd))]);
        const r = await subir('666', 'portada', dataUrl(video, 'video/mp4'));
        assert.strictEqual(r.status, 200);
        const d = await r.json();
        assert.match(d.url, /\.mp4$/);
        assert.ok(d.video);
        assert.ok(fs.readFileSync(path.join(DIR, path.basename(d.url))).equals(video));
    });
    it('roles del servidor en el perfil, y los quitados no salen', async (t) => {
        if (!conMongo(t)) return;
        const G = '900000000000000009';
        const rol = (id, name, position) => ({ id, name, position, color: 0, managed: false });
        const member = { guild: { id: G }, permissions: { has: () => false }, roles: { cache: new Map([[G, rol(G, '@everyone', 0)], ['700000000000000001', rol('700000000000000001', 'Artista', 3)], ['700000000000000002', rol('700000000000000002', 'Nivel 10', 2)]]) } };
        const g = { id: G, name: 'Tokyto', ownerId: 'nadie', memberCount: 5, iconURL: () => null, members: { cache: new Map([['333', member]]), fetch: async () => member }, voiceStates: { cache: new Map() }, emojis: { cache: new Map() }, stickers: { cache: new Map() } };
        client.guilds.cache.set(G, g);
        try {
            let d = await (await pedir('/portal/perfil', '333')).json();
            assert.deepStrictEqual(d.etiquetas.map((e) => e.texto), ['Artista', 'Nivel 10']);
            assert.strictEqual(d.servidorActual.nombre, 'Tokyto');
            d = await (await pedir('/portal/perfil', '333', { method: 'PUT', body: JSON.stringify({ roles: { ocultos: ['700000000000000002'] }, etiquetas: [{ texto: 'ella' }] }) })).json();
            assert.deepStrictEqual(d.etiquetas.map((e) => e.texto), ['Artista', 'ella']);
            assert.strictEqual(d.rolesServidor.roles.length, 2, 'los quitados se pueden volver a poner');
        } finally { client.guilds.cache.delete(G); }
    });
});
