// Números con el formato del idioma (utils/numeros.js, 2.8.2).
const { test } = require('node:test');
const assert = require('node:assert');
const { cifra } = require('../utils/numeros.js');

test('cifra: punto en español, coma en inglés', () => {
    assert.strictEqual(cifra(200000, 'es'), '200.000');
    assert.strictEqual(cifra(200000, 'en'), '200,000');
    assert.strictEqual(cifra(2000, 'es'), '2000'); // la RAE: 4 cifras sin punto
    assert.strictEqual(cifra(1234567, { idioma: 'en' }), '1,234,567');
    assert.strictEqual(cifra(undefined, 'es'), '');
});

test('/ricos ya no escribe los números en inglés', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'slash', 'ricos.js'), 'utf8');
    assert.doesNotMatch(src, /toLocaleString\('en-US'\)/);
});
