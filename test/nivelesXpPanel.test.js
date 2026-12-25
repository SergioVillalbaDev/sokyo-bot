// La vista «cuánto se tarda en subir» del panel copia la fórmula de XP del bot: deben ser la misma.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('la fórmula de XP del panel es la del bot', () => {
    const formula = (txt) => (txt.match(/xpDeNivel = \(n, dif = 1\) => (Math\.round\([^;]+\));/) || [])[1];
    const bot = formula(fs.readFileSync(path.join(__dirname, '../utils/niveles.js'), 'utf8'));
    const panel = formula(fs.readFileSync(path.join(__dirname, '../sokyo-panelFRONTEND/src/lib/nivelesXp.js'), 'utf8'));
    assert.ok(bot, 'no encuentro xpDeNivel en utils/niveles.js');
    assert.strictEqual(panel, bot);
});
