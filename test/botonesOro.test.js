// 2.8.8: un «No tienes 🪙…» suelto (cofres, cartas, bromas, liga) lleva los botones para conseguir oro.
const test = require('node:test');
const assert = require('node:assert');
const { conBotonesOro } = require('../utils/menciones.js');

const enServidor = { guildId: '1' };
test('añade los botones a un aviso de falta de oro sin botones', () => {
    const p = conBotonesOro({ content: '❌ No tienes 🪙 500 para el cofre.', flags: 64 }, 'reply', enServidor);
    assert.strictEqual(p.components.length, 1);
    const ids = p.components[0].components.map((b) => b.data.custom_id);
    assert.deepStrictEqual(ids, ['eco_diario', 'cas_lb:diaria']);
});
test('no toca lo que ya trae botones, embeds, ediciones ni privados', () => {
    const conBotones = { content: 'No tienes 🪙 5.', components: [{}] };
    assert.strictEqual(conBotonesOro(conBotones, 'reply', enServidor), conBotones);
    const conEmbed = { content: 'No tienes 🪙 5.', embeds: [{}] };
    assert.strictEqual(conBotonesOro(conEmbed, 'followUp', enServidor), conEmbed);
    const edicion = { content: 'No tienes 🪙 5.' };
    assert.strictEqual(conBotonesOro(edicion, 'update', enServidor), edicion);
    assert.strictEqual(conBotonesOro(edicion, 'reply', { guildId: null }), edicion);
    const otro = { content: 'Hola' };
    assert.strictEqual(conBotonesOro(otro, 'reply', enServidor), otro);
});
test('en inglés también', () => {
    const p = conBotonesOro({ content: 'You don’t have 🪙 20.' }, 'followUp', enServidor);
    assert.strictEqual(p.components[0].components[0].data.label, 'Daily reward');
});
test('editReply solo justo tras un deferReply', () => {
    const p = { content: 'No tienes 🪙 5.' };
    assert.strictEqual(conBotonesOro(p, 'editReply', { guildId: '1', deferred: true, replied: false, isChatInputCommand: () => true }).components.length, 1);
    assert.strictEqual(conBotonesOro(p, 'editReply', { guildId: '1', deferred: true, replied: true, isChatInputCommand: () => true }), p);
    assert.strictEqual(conBotonesOro(p, 'editReply', { guildId: '1', deferred: true, replied: false, isChatInputCommand: () => false }), p); // deferUpdate de un botón
});
