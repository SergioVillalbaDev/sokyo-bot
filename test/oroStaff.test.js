// 2.9.11: «Dar o quitar oro» desde el panel (utils/oroStaff.js): tope de 10.000 cada vez, nunca por debajo de 0,
// área exigida, función con interruptor, freno por servidor y registro escrito. Las pruebas con base de datos usan un
// MongoDB local (base sokyo_t_orostaff); si no hay, se saltan.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const OS = require('../utils/oroStaff.js');

const URL = process.env.SOKYO_TEST_MONGO_ORO || 'mongodb://127.0.0.1:27017/sokyo_t_orostaff?directConnection=true';
let hayMongo = false;
before(async () => {
    try {
        await mongoose.connect(URL, { serverSelectionTimeoutMS: 1500 });
        await mongoose.connection.db.dropDatabase();
        hayMongo = true;
    } catch { hayMongo = false; }
});
after(async () => { if (hayMongo) await mongoose.connection.db.dropDatabase().catch(() => {}); await mongoose.disconnect().catch(() => {}); });
const conMongo = (fn) => async (t) => (hayMongo ? fn(t) : t.skip('sin MongoDB'));

const USER = '123456789012345678';
const guildFalso = (id, { mensajes = [], privadosCerrados = false } = {}) => ({
    id, name: 'Servidor de prueba',
    members: {
        fetch: async (uid) => (uid === USER ? {
            id: uid, user: { id: uid, bot: false },
            send: async (m) => { if (privadosCerrados) throw new Error('Cannot send messages to this user'); mensajes.push(m); },
        } : Promise.reject(new Error('Unknown Member'))),
    },
});

describe('validar lo que llega del panel', () => {
    it('la cantidad es un entero entre 1 y 10.000', () => {
        assert.strictEqual(OS.MAX_VEZ, 10000);
        assert.ok(OS.validar({ userId: USER, tipo: 'dar', cantidad: 10000 }).ok);
        assert.ok(OS.validar({ userId: USER, tipo: 'quitar', cantidad: 1 }).ok);
        for (const cantidad of [0, -5, 10001, 2.5, 'mucho', null, 1e9]) {
            assert.strictEqual(OS.validar({ userId: USER, tipo: 'dar', cantidad }).codigo, 'cantidad', String(cantidad));
        }
    });
    it('miembro y tipo obligatorios; motivo corto; aviso encendido por defecto', () => {
        assert.strictEqual(OS.validar({ userId: 'x', tipo: 'dar', cantidad: 5 }).codigo, 'miembro');
        assert.strictEqual(OS.validar({ userId: USER, tipo: 'robar', cantidad: 5 }).codigo, 'tipo');
        const v = OS.validar({ userId: USER, tipo: 'dar', cantidad: 5, motivo: 'a'.repeat(500) });
        assert.strictEqual(v.motivo.length, OS.MAX_MOTIVO);
        assert.strictEqual(v.aviso, true);
        assert.strictEqual(OS.validar({ userId: USER, tipo: 'dar', cantidad: 5, aviso: false }).aviso, false);
    });
});

describe('freno por servidor', () => {
    beforeEach(() => OS.reiniciarFreno());
    it(`como mucho ${OS.MAX_HORA} por hora, y luego vuelve`, () => {
        const ahora = Date.now();
        for (let i = 0; i < OS.MAX_HORA; i++) { assert.ok(OS.freno('g1', ahora).ok); OS.apuntarUso('g1', ahora); }
        const f = OS.freno('g1', ahora);
        assert.strictEqual(f.ok, false);
        assert.ok(f.esperaMin >= 1);
        assert.ok(OS.freno('g2', ahora).ok, 'otro servidor no se ve afectado');
        assert.ok(OS.freno('g1', ahora + 60 * 60 * 1000 + 1).ok, 'pasada la hora');
    });
});

describe('área y función', () => {
    it('la ruta pide el área comunidad', () => {
        const AR = require('../utils/areasRutas.js');
        assert.strictEqual(AR.areaDeRuta('POST', '/api/config/123/economia/oro')?.area, 'comunidad');
        assert.strictEqual(AR.areaDeRuta('GET', '/api/config/123/economia/oro')?.area, 'comunidad');
        const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../api/routes/experiencia.js'), 'utf8');
        assert.match(src, /router\.post\('\/config\/:guildId\/economia\/oro', exigeArea\('comunidad'\)/);
    });
    it('va con la función «economia» (si está en pausa, 423)', () => {
        const F = require('../utils/funciones.js');
        assert.strictEqual(F.deRuta('POST', '/api/config/123/economia/oro'), 'economia');
    });
});

describe('cambiar el oro de verdad', () => {
    beforeEach(() => OS.reiniciarFreno());
    const Monedero = () => require('../models/Monedero.js');

    it('dar suma, apunta el registro y avisa por privado', conMongo(async () => {
        const logs = []; const enviados = []; const mensajes = [];
        const r = await OS.aplicar({
            client: {}, guild: guildFalso('g-oro-1', { mensajes }), cfg: { idioma: 'es' }, staff: { id: '9', username: 'Ana' },
            cuerpo: { userId: USER, tipo: 'dar', cantidad: 10000, motivo: 'Ganó el torneo' },
        }, { crearLog: async (d) => { logs.push(d); return d; }, enviarLog: async (_c, l) => { enviados.push(l); } });
        assert.ok(r.ok);
        assert.deepStrictEqual([r.antes, r.despues, r.cambio], [0, 10000, 10000]);
        assert.strictEqual((await Monedero().findOne({ guildId: 'g-oro-1', discordId: USER })).balance, 10000);
        assert.strictEqual(logs.length, 1);
        assert.strictEqual(logs[0].usuario, 'Ana');
        assert.match(logs[0].detalles, /Ana ha dado/);
        assert.match(logs[0].detalles, new RegExp(`<@${USER}>`));
        assert.match(logs[0].detalles, /0 → 10\.000/);
        assert.match(logs[0].detalles, /Motivo: Ganó el torneo/);
        assert.strictEqual(enviados.length, 1, 'también al canal de logs');
        assert.strictEqual(mensajes.length, 1);
        assert.match(mensajes[0].content, /te ha dado/);
        assert.ok(r.avisado && r.registrado);
    }));

    it('quitar nunca deja el saldo por debajo de 0 y dice lo que quitó', conMongo(async () => {
        await Monedero().create({ guildId: 'g-oro-2', discordId: USER, balance: 300 });
        const logs = [];
        const r = await OS.aplicar({
            client: null, guild: guildFalso('g-oro-2', { privadosCerrados: true }), cfg: { idioma: 'es' }, staff: { username: 'Ana' },
            cuerpo: { userId: USER, tipo: 'quitar', cantidad: 5000 },
        }, { crearLog: async (d) => { logs.push(d); return d; } });
        assert.ok(r.ok);
        assert.deepStrictEqual([r.antes, r.despues, r.cambio, r.pedido], [300, 0, 300, 5000]);
        assert.strictEqual((await Monedero().findOne({ guildId: 'g-oro-2', discordId: USER })).balance, 0);
        assert.match(logs[0].detalles, /solo tenía 300/);
        assert.strictEqual(r.avisado, false, 'privados cerrados: no falla');
    }));

    it('sin aviso si se desmarca la casilla; miembro que no está, error', conMongo(async () => {
        const mensajes = [];
        const r = await OS.aplicar({ guild: guildFalso('g-oro-3', { mensajes }), cfg: {}, staff: {}, cuerpo: { userId: USER, tipo: 'dar', cantidad: 5, aviso: false } }, { crearLog: async (d) => d });
        assert.ok(r.ok);
        assert.strictEqual(mensajes.length, 0);
        const otro = await OS.aplicar({ guild: guildFalso('g-oro-3'), cfg: {}, staff: {}, cuerpo: { userId: '999999999999999999', tipo: 'dar', cantidad: 5 } });
        assert.strictEqual(otro.codigo, 'miembro');
        const mucho = await OS.aplicar({ guild: guildFalso('g-oro-3'), cfg: {}, staff: {}, cuerpo: { userId: USER, tipo: 'dar', cantidad: 10001 } });
        assert.strictEqual(mucho.codigo, 'cantidad');
        assert.strictEqual((await Monedero().findOne({ guildId: 'g-oro-3', discordId: USER })).balance, 5);
    }));

    it('nadie se da oro a sí mismo (salvo propietarios); un miembro que no está no gasta freno', conMongo(async () => {
        const propio = await OS.aplicar({ guild: guildFalso('g-oro-5'), cfg: {}, staff: { id: USER }, cuerpo: { userId: USER, tipo: 'dar', cantidad: 5 } });
        assert.strictEqual(propio.codigo, 'propio');
        const owner = await OS.aplicar({ guild: guildFalso('g-oro-5'), cfg: {}, staff: { id: USER, owner: true }, cuerpo: { userId: USER, tipo: 'dar', cantidad: 5, aviso: false } }, { crearLog: async (d) => d });
        assert.ok(owner.ok);
        await OS.aplicar({ guild: guildFalso('g-oro-5'), cfg: {}, staff: {}, cuerpo: { userId: '999999999999999999', tipo: 'dar', cantidad: 5 } });
        assert.strictEqual(OS.freno('g-oro-5').quedan, OS.MAX_HORA - 1);
    }));

    it('el freno corta el cambio 31', conMongo(async () => {
        const deps = { crearLog: async (d) => d };
        for (let i = 0; i < OS.MAX_HORA; i++) {
            assert.ok((await OS.aplicar({ guild: guildFalso('g-oro-4'), cfg: {}, staff: {}, cuerpo: { userId: USER, tipo: 'dar', cantidad: 1, aviso: false } }, deps)).ok);
        }
        const r = await OS.aplicar({ guild: guildFalso('g-oro-4'), cfg: {}, staff: {}, cuerpo: { userId: USER, tipo: 'dar', cantidad: 1 } }, deps);
        assert.strictEqual(r.codigo, 'freno');
        assert.strictEqual((await Monedero().findOne({ guildId: 'g-oro-4', discordId: USER })).balance, OS.MAX_HORA);
    }));
});
