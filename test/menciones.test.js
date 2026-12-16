// 2.7.0: los «/comando» de los textos se cambian por menciones que se pueden pulsar (utils/menciones.js).
const test = require('node:test');
const assert = require('node:assert');
const P = require('../utils/puertas.js');
const M = require('../utils/menciones.js');

const f = (o) => ({ ...o, nameLocalizations: o.name_localizations, options: (o.options || []).map(f) });
const lista = [...[...P.comandos()].map(([, m]) => m.data.toJSON()), ...Object.keys(P.PUERTAS).map((p) => P.jsonPuerta(p))].filter(Boolean);
const cache = new Map(lista.map((j, i) => [String(i), { ...f(j), id: String(1000 + i) }]));
const mapa = M.indice(cache);

test('nombres en español e inglés, con subcomandos, se vuelven menciones', () => {
    assert.match(M.enlazar('Prueba /clan salir.', [mapa]), /^Prueba <\/clan leave:\d+>\.$/);
    assert.match(M.enlazar('Abre `/jugar cofre abrir`', [mapa]), /^Abre <\/games chest open:\d+>$/);
    assert.match(M.enlazar('Usa /menu.', [mapa]), /^Usa <\/menu:\d+>\.$/);
    assert.match(M.enlazar('/casino y gana', [mapa]), /^<\/casino:\d+> y gana$/);
});
test('lo que no es un comando se queda igual', () => {
    for (const s of ['https://x.com/menu', '`/recordar cuando:10m`', '/inexistente', 'a/b', 'sin barra']) assert.strictEqual(M.enlazar(s, [mapa]), s);
    const una = M.enlazar('/menu', [mapa]);
    assert.strictEqual(M.enlazar(una, [mapa]), una);
});
test('transforma contenido, descripción y campos de los embeds', () => {
    const p = M.transformar({ content: '/menu', embeds: [{ title: '/menu', description: '/ayuda', fields: [{ name: 'x', value: '/empezar' }] }] }, [mapa]);
    assert.match(p.content, /^<\/menu:/);
    assert.strictEqual(p.embeds[0].title, '/menu');
    assert.match(p.embeds[0].description, /^<\/help:/);
    assert.match(p.embeds[0].fields[0].value, /^<\/start:/);
});
test('los avisos de falta de oro o de permiso dicen qué hacer', () => {
    assert.match(M.pistas('❌ No tienes 🪙 500 para el cofre básico.'), /\/diario/);
    assert.match(M.pistas('❌ You don’t have 🪙 500.'), /\/daily/);
    assert.match(M.pistas('❌ No tienes permiso para esta acción.'), /admin/);
    assert.strictEqual(M.pistas('No tienes 🪙 5. Consigue oro con /diario'), 'No tienes 🪙 5. Consigue oro con /diario');
});
