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

// 2.9.2 (fallos A, B, C y D de la vuelta 4).
test('por() pone la coma en español y el punto en inglés', () => {
    const { por } = require('../utils/numeros.js');
    assert.strictEqual(por(3.13, 'es'), '×3,13');
    assert.strictEqual(por(3.13, 'en'), '×3.13');
    assert.strictEqual(por(2, 'es'), '×2');
    assert.strictEqual(por(1.2345, 'es'), '×1,23');
});

test('la guía de la carrera y de Minas no usa punto decimal en español', () => {
    const ayuda = require('../utils/casinoAyuda.js');
    const C = require('../utils/casinoNucleo.js');
    for (const juego of ['carrera', 'minas']) {
        const [es, en] = ayuda.GUIA[juego].paga();
        assert.ok(!/×\d+\.\d/.test(es), es);
        assert.ok(!/×\d+,\d/.test(en), en);
    }
    assert.ok(C.CORREDORES.some((c) => !Number.isInteger(C.cuota(c.id))));
});

test('no quedan cuotas ni plurales fijos de la vuelta 4 en el código', () => {
    const fs = require('fs');
    const path = require('path');
    const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const casos = [
        ['utils/casino.js', /×\$\{C\.cuota\(/],
        ['utils/casino.js', /×\$\{mult\}/],
        ['utils/casinoAyuda.js', /×\$\{C\.cuota\(/],
        ['utils/casinoAyuda.js', /×\$\{C\.multMinas\(/],
        ['slash/league.js', /\+\$\{r\.puntos\}\*\* puntos/],
        ['slash/league.js', /ya sois/],
        ['utils/casinoExtra.js', /\$\{fmt\(l\.total[^}]*\)\} boletos/],
        ['utils/liga.js', /\$\{mio\.puntos\} puntos/],
        ['utils/resumenDiario.js', /\$\{mod\.reportesPendientes\} reportes/],
        ['utils/vozTemporal.js', /\*\*\$\{n\}\*\* personas/],
    ];
    for (const [f, re] of casos) assert.ok(!re.test(leer(f)), `${f} ${re}`);
    // Sin oro para el cofre o el sobre: dice cuánto te falta.
    for (const f of ['utils/cofres.js', 'utils/cartas.js']) assert.ok(/te faltan 🪙/.test(leer(f)), f);
});
