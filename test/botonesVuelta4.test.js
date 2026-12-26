// 2.9.4: botones que faltaban (vuelta 4): cambiar el cumpleaños y aceptar una invitación de clan.
const test = require('node:test');
const assert = require('node:assert');

test('el cumpleaños tiene botón para guardarlo o cambiarlo', () => {
    const c = require('../utils/cumpleanos.js');
    assert.strictEqual(c.filaCumple('es', false).components[0].data.custom_id, 'cump_poner');
    assert.match(c.filaCumple('es', true).components[0].data.label, /Cambiar/);
    assert.match(c.filaCumple('en', false).components[0].data.label, /Save/);
    assert.match(c.textoGuardado({ ok: false }, 'es'), /no existe/);
    assert.match(c.textoGuardado({ ok: true, dia: 14, mes: 3 }, 'es', true), /felicitaciones/);
});

test('los botones de cumpleaños y de invitar al clan tienen su función en el mapa', () => {
    const F = require('../utils/funciones.js');
    const fn = (F.FUNCIONES || F.LISTA || []);
    const lista = Array.isArray(fn) ? fn : Object.values(fn);
    const de = (id) => lista.find((x) => x.id === id);
    assert.ok(de('cumpleanos').botones.includes('cump_'));
    assert.ok(de('clanes').botones.includes('cln_'));
});

test('/clan invitar existe', () => {
    const data = require('../slash/clan.js').data.toJSON();
    const inv = data.options.find((o) => o.name === 'invite');
    assert.ok(inv);
    assert.strictEqual(inv.name_localizations['es-ES'], 'invitar');
});
