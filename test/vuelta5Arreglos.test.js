// Arreglos de la vuelta 5 de comodidad (2.9.5): que no vuelvan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const panel = (f) => fs.readFileSync(path.join(__dirname, '../sokyo-panelFRONTEND/src', f), 'utf8');

test('/casino stats: nunca «Últimas 1 partidas»', () => {
    const { resumenPartidas } = require('../utils/casinoExtra.js');
    assert.strictEqual(resumenPartidas(1, 'es'), 'Tu última partida');
    assert.strictEqual(resumenPartidas(1, 'en'), 'Your last game');
    assert.strictEqual(resumenPartidas(12, 'es'), 'Últimas 12 partidas');
    assert.strictEqual(resumenPartidas(15000, 'es'), 'Últimas 15.000 partidas');
    assert.strictEqual(resumenPartidas(2, 'en'), 'Last 2 games');
});

test('Salas de voz se guarda sola (no solo con el botón de abajo)', () => {
    const v = panel('components/dashboard/views/VozTemporalView.jsx');
    const llamada = v.match(/useAutoguardado\(f, ([^,]+),/);
    assert.ok(llamada, 'no encuentro useAutoguardado en VozTemporalView');
    assert.notStrictEqual(llamada[1].trim(), 'null');
    assert.ok(!/borrador: 'voz-temporal'[^)]*manual: true/.test(v), 'Salas de voz no debe ser `manual`');
    assert.ok(/useDesdeServidor\(configServidor/.test(v), 'copiar la configuración con useDesdeServidor');
});

test('/nivel sin XP no da puesto', () => {
    const c = fs.readFileSync(path.join(__dirname, '../comandos/nivel.js'), 'utf8');
    assert.match(c, /xp > 0 \?/);
});

test('las cifras de XP del panel usan el idioma del panel', () => {
    for (const f of ['NivelesView.jsx', 'TemporadasView.jsx', 'AnaliticaView.jsx']) {
        const v = panel(`components/dashboard/views/${f}`);
        assert.ok(!/\{u\.xp\} XP|\.xp\.toLocaleString\(\)/.test(v), `${f}: XP sin el formato del idioma`);
    }
});

test('vista previa del mensaje de entrada: solo los botones que hay', () => {
    const v = panel('components/dashboard/views/OwnerEntradaView.jsx');
    assert.ok(!/p\.botones\[3\]/.test(v));
});
