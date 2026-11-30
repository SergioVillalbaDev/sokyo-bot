// 2.5.6: servidor de pruebas (Tokyto): oro que no se acaba, Pro, sin topes diarios del casino y fuera de la Liga.
const { describe, it } = require('node:test');
const assert = require('node:assert');
console.log = () => {}; // los tests no escriben por stdout
const P = require('../utils/servidorPruebas.js');
const Monedero = require('../models/Monedero.js');
const TOKYTO = '1489043524509761588';
const OTRO = '1563318016106823802';

// Monedero falso en memoria con lo justo de findOneAndUpdate.
function monederoFalso() {
    const docs = new Map();
    Monedero.findOneAndUpdate = async (f, u) => {
        const k = `${f.guildId}:${f.discordId}`;
        let d = docs.get(k);
        if (!d) { if (u.$setOnInsert || u.$max) { d = { guildId: f.guildId, discordId: f.discordId, balance: 0 }; docs.set(k, d); } else return null; }
        if (f.balance && d.balance < f.balance.$gte) return null;
        if (u.$inc) d.balance += u.$inc.balance;
        if (u.$max) d.balance = Math.max(d.balance, u.$max.balance);
        return { ...d };
    };
    return docs;
}

describe('servidor de pruebas', () => {
    it('Tokyto es de pruebas; los demás no', () => {
        assert.ok(P.esPruebas(TOKYTO));
        assert.ok(!P.esPruebas(OTRO));
        assert.ok(!P.esPruebas(null));
    });
    it('el oro no se acaba en Tokyto, y en otro servidor sí', async () => {
        monederoFalso();
        const eco = require('../utils/economia.js');
        assert.strictEqual((await eco.en(TOKYTO).obtenerUsuario('U')).balance, P.SALDO);
        for (let i = 0; i < 3; i++) assert.ok(await eco.en(TOKYTO).cobrar('U', 400_000_000) >= P.RELLENO);
        assert.strictEqual((await eco.en(OTRO).obtenerUsuario('U')).balance, 0);
        assert.strictEqual(await eco.en(OTRO).cobrar('U', 10), null);
    });
    it('Tokyto tiene Pro sin pagar; los demás según su plan', () => {
        const B = require('../utils/billing.js');
        assert.ok(B.esPro({ guildId: TOKYTO }));
        assert.ok(!B.esPro({ guildId: OTRO }));
    });
});
