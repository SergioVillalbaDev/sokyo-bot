// 2.7.28: «Tu sesión ha caducado» a los pocos segundos de volver a entrar en el panel.
// Causa: el navegador guardaba en caché las respuestas de /api con su X-Sokyo-Token y, al revalidarlas (304),
// devolvía la cabecera vieja; el panel la tomaba por una renovación y se quedaba con una sesión caducada.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const express = require('express');
const { firmarToken } = require('../utils/auth.js');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const SECRETO = 'secreto-de-prueba';
const DIA = 24 * 60 * 60;

describe('API: nada de caché del navegador ni 304', () => {
    let base;
    let srv;
    before(async () => {
        const { sinCacheApi } = require('../utils/sinCacheApi.js');
        const app = express();
        app.use('/api', sinCacheApi);
        app.get('/api/ping', (req, res) => { res.set('X-Sokyo-Token', 'renovada'); res.json({ ping: 1 }); });
        app.get('/api/imagen', (req, res) => { res.set('Cache-Control', 'private, max-age=60'); res.json({ ok: 1 }); });
        await new Promise((r) => { srv = http.createServer(app).listen(0, r); });
        base = `http://127.0.0.1:${srv.address().port}`;
    });
    after(() => srv && srv.close());

    it('cada respuesta de /api lleva Cache-Control: no-store', async () => {
        const r = await fetch(`${base}/api/ping`);
        assert.strictEqual(r.headers.get('cache-control'), 'no-store');
    });
    it('una revalidación (If-None-Match) recibe la respuesta entera con su cabecera, nunca un 304', async () => {
        const r1 = await fetch(`${base}/api/ping`);
        const etag = r1.headers.get('etag');
        assert.ok(etag);
        const r2 = await fetch(`${base}/api/ping`, { headers: { 'If-None-Match': etag } });
        assert.strictEqual(r2.status, 200);
        assert.strictEqual(r2.headers.get('x-sokyo-token'), 'renovada');
    });
    it('una ruta puede poner su propia caché (p. ej. una imagen)', async () => {
        const r = await fetch(`${base}/api/imagen`);
        assert.strictEqual(r.headers.get('cache-control'), 'private, max-age=60');
    });
    it('api/server.js lo pone antes de cualquier ruta de /api', () => {
        const s = leer('api/server.js');
        const i = s.indexOf("require('../utils/sinCacheApi.js').sinCacheApi");
        assert.ok(i > 0);
        assert.ok(i < s.indexOf("app.get('/api/health'"));
        assert.ok(i < s.indexOf('// --- AUTENTICACIÓN del panel de staff ---'));
    });
});

describe('Panel: qué renovación se acepta y qué cierra la sesión', () => {
    let S;
    before(async () => {
        S = await import(pathToFileURL(path.join(RAIZ, 'sokyo-panelFRONTEND', 'src', 'lib', 'sesionStaff.js')).href);
    });
    const tk = (id, duraSeg) => firmarToken({ id, username: 'x', staff: true }, SECRETO, duraSeg);

    it('lee lo que lleva el token (y nada si no es un token)', () => {
        assert.strictEqual(S.leerToken(tk('1', DIA)).id, '1');
        assert.strictEqual(S.leerToken('basura'), null);
        assert.strictEqual(S.leerToken(''), null);
        assert.strictEqual(S.leerToken(null), null);
    });
    it('acepta una renovación del mismo usuario que dura más', () => {
        assert.strictEqual(S.aceptarRenovacion(tk('1', 28 * DIA), tk('1', 30 * DIA)), true);
    });
    it('rechaza una sesión vieja (la de la caché): dura menos que la recién iniciada', () => {
        const vieja = tk('1', -2 * DIA); // ya caducada
        const nueva = tk('1', 30 * DIA);
        assert.strictEqual(S.aceptarRenovacion(nueva, vieja), false);
        assert.strictEqual(S.aceptarRenovacion(nueva, tk('1', 20 * DIA)), false);
    });
    it('rechaza la sesión de otra persona aunque dure más', () => {
        assert.strictEqual(S.aceptarRenovacion(tk('1', 10 * DIA), tk('2', 30 * DIA)), false);
    });
    it('rechaza lo que no es un token o es la misma sesión', () => {
        const t = tk('1', 10 * DIA);
        assert.strictEqual(S.aceptarRenovacion(t, t), false);
        assert.strictEqual(S.aceptarRenovacion(t, 'nada'), false);
        assert.strictEqual(S.aceptarRenovacion('', tk('1', 30 * DIA)), false);
        assert.strictEqual(S.aceptarRenovacion(t, ''), false);
    });
    it('la barra de la landing sabe si hay una sesión sin caducar (panel o Mi cuenta)', () => {
        assert.strictEqual(S.sesionVigente([tk('1', DIA)]), true);
        assert.strictEqual(S.sesionVigente(['', tk('1', DIA)]), true);
        assert.strictEqual(S.sesionVigente([tk('1', -DIA)]), false);
        assert.strictEqual(S.sesionVigente(['basura', null, '']), false);
        assert.strictEqual(S.sesionVigente([]), false);
        assert.strictEqual(S.sesionVigente(undefined), false);
    });
    it('un 401 de verdad de la sesión de ahora sí la da por caducada', () => {
        assert.strictEqual(S.esSesionCaducada({ code: 'session_invalid', tokenUsado: 'A' }, 'A'), true);
        assert.strictEqual(S.esSesionCaducada({ code: 'session_invalid' }, 'A'), true);
    });
    it('un 401 de una sesión anterior (otra pestaña ya ha vuelto a entrar) no cierra la nueva', () => {
        assert.strictEqual(S.esSesionCaducada({ code: 'session_invalid', tokenUsado: 'VIEJA' }, 'NUEVA'), false);
    });
    it('un 401 o 403 de una ruta que no es la de sesión (Spotify, área, pausa 423) no cierra la sesión', () => {
        assert.strictEqual(S.esSesionCaducada(new Error('Conecta tu Spotify primero.'), 'A'), false);
        assert.strictEqual(S.esSesionCaducada(Object.assign(new Error('HTTP 403'), { status: 403 }), 'A'), false);
        assert.strictEqual(S.esSesionCaducada(Object.assign(new Error('HTTP 423'), { status: 423 }), 'A'), false);
        assert.strictEqual(S.esSesionCaducada(null, 'A'), false);
    });
    it('el panel usa estas reglas (apiFetch sin caché, renovación vigilada y banner solo con la sesión de ahora)', () => {
        const api = leer('sokyo-panelFRONTEND/src/lib/api.js');
        assert.match(api, /cache: 'no-store'/);
        assert.match(api, /aceptarRenovacion\(token, renovada\)/);
        assert.match(api, /err\.tokenUsado = res\.tokenUsado/);
        const dash = leer('sokyo-panelFRONTEND/src/hooks/useDashboard.js');
        assert.match(dash, /esSesionCaducada\(err, getStaffToken\(\)\)/);
        const portal = leer('sokyo-panelFRONTEND/src/Portal.jsx');
        assert.match(portal, /aceptarRenovacion\(token, renovada\)/);
        assert.match(portal, /cache: 'no-store'/);
    });
});
