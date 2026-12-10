// Revisión total, tanda 6 (modo lento): errores de la API con su motivo en el panel, /estado sin recarga automática
// y /ayuda con 404 de verdad y caché por idioma.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

const leer = (r) => fs.readFileSync(path.join(__dirname, '..', r), 'utf8');

test('apiFetch: un 4xx lleva el texto de la API (no «HTTP 400») y su código', () => {
    const src = leer('sokyo-panelFRONTEND/src/lib/api.js');
    const bloque = src.slice(src.indexOf('if (!res.ok)'));
    assert.match(bloque, /cuerpo\.error/);
    assert.match(bloque, /err\.codigo = cuerpo\.codigo/);
    assert.match(bloque, /err\.status = res\.status/);
});

test('/estado: sin <meta refresh> ni la versión de Lavalink, con enlace para recargar', () => {
    const src = leer('utils/paginasEstado.js');
    assert.doesNotMatch(src, /http-equiv="refresh"/);
    assert.doesNotMatch(src, /`Lavalink \$\{/);
    assert.match(src, /href="\/estado/);
});

async function pedir(app, ruta, cabeceras = {}) {
    const srv = app.listen(0);
    try {
        const r = await fetch(`http://127.0.0.1:${srv.address().port}${ruta}`, { headers: cabeceras, redirect: 'manual' });
        return { status: r.status, cache: r.headers.get('cache-control') || '', vary: r.headers.get('vary') || '' };
    } finally { srv.close(); }
}

test('/ayuda/<algo que no existe> → 404 (con el índice) y caché por idioma', async () => {
    const app = express();
    require('../utils/ayudaWeb.js').montar(app);
    const no = await pedir(app, '/ayuda/noexiste');
    assert.strictEqual(no.status, 404);
    const sinLang = await pedir(app, '/ayuda', { 'Accept-Language': 'en' });
    assert.strictEqual(sinLang.status, 200);
    assert.match(sinLang.cache, /private/);
    assert.match(sinLang.vary, /Accept-Language/);
    const conLang = await pedir(app, '/ayuda?lang=en');
    assert.match(conLang.cache, /public/);
});
