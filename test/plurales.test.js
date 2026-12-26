// 2.9.0 (fallos B y F de la vuelta 3): plurales con 1 y «Nuevo para ti» sin «.,».
const test = require('node:test');
const assert = require('node:assert');
const { cuantos } = require('../utils/numeros.js');

test('cuantos pone singular con 1 y plural con el resto', () => {
    assert.strictEqual(cuantos(1, 'jugada', 'jugadas', 'es'), '1 jugada');
    assert.strictEqual(cuantos(0, 'jugada', 'jugadas', 'es'), '0 jugadas');
    assert.strictEqual(cuantos(25000, 'play', 'plays', 'en'), '25,000 plays');
    assert.strictEqual(cuantos(25000, 'jugada', 'jugadas', 'es'), '25.000 jugadas');
});

test('«Nuevo para ti» lista solo los nombres, sin «.,»', () => {
    const { lineaNuevo } = require('../utils/menu.js');
    const { ETAPAS } = require('../utils/progreso.js');
    const nuevas = ETAPAS.filter((e) => e.es).slice(0, 3);
    const es = lineaNuevo(nuevas, 'es');
    assert.ok(!es.includes('.,'), es);
    assert.ok(!es.includes('**'), es);
    assert.ok(!/primera mascota/.test(es), es);
    assert.ok(es.endsWith('.'));
    assert.ok(!lineaNuevo(nuevas, 'en').includes('.,'));
});

test('no quedan plurales fijos con contadores que pueden valer 1', () => {
    const fs = require('fs');
    const path = require('path');
    const casos = [
        ['utils/casino.js', /\$\{fmt\(yo\.jugadas, idioma\)\} jugadas/],
        ['utils/cartas.js', /\$\{col\.sobresAbiertos \|\| 0\} sobres/],
        ['utils/cofres.js', /\$\{col\.abiertos\} cofres/],
    ];
    for (const [f, re] of casos) assert.ok(!re.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f);
});

// 2.9.0: los ids de carta llevan «:» (a:127691): el botón «Vender en el mercado» y la ventana del precio los cortaban.
test('mercado lee la carta entera del customId', () => {
    const fs = require('fs');
    const src = fs.readFileSync(require('path').join(__dirname, '..', 'utils', 'mercado.js'), 'utf8');
    assert.ok(!/const carta = id\.split\(':'\)\[1\]/.test(src));
    const K = require('../utils/cofresNucleo.js');
    const id = [...K.ANIME.keys()][0];
    assert.ok(id.includes(':'));
    assert.strictEqual(`mkt_precio:${id}`.split(':').slice(1).join(':'), id);
});
