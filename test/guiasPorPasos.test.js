// 2.7.0: las guías largas salen por pasos (utils/guiasPorPasos.js).
const test = require('node:test');
const assert = require('node:assert');
const G = require('../utils/guiasPorPasos.js');

test('la guía de combates sale en pasos cortos con Siguiente', () => {
    const p = require('../utils/combate.js').ayuda('es');
    const d = p.embeds[0].toJSON();
    assert.ok(d.description.length <= G.MAX);
    assert.match(d.footer.text, /Paso 1 de \d/);
    const b = p.components[0].toJSON().components;
    assert.ok(b[0].disabled && !b[1].disabled);
    assert.match(b[1].custom_id, /^guia:combate:1:/);
});
test('un texto corto no se parte', () => {
    assert.deepStrictEqual(G.partir('hola\n\nadiós'), ['hola\n\nadiós']);
});
