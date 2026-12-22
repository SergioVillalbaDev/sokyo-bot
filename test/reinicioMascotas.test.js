// 2.7.26: empezar de cero con las mascotas (utils/reinicioMascotas.js). Qué se borra y qué NO, la copia y el
// «Deshacer», el límite de 30 días para uno mismo, el reinicio de todo el servidor y los permisos (Discord y API).
// Lo que toca la base de datos usa MongoDB local (base propia `sokyo_t_reinicio`); sin MongoDB se salta.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');

const URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/sokyo_t_reinicio?replicaSet=rs0';
let hayMongo = false;
const consola = { error: console.error, warn: console.warn };
before(async () => {
    console.error = () => {}; console.warn = () => {};
    try {
        await mongoose.connect(URL, { serverSelectionTimeoutMS: 2500 });
        await mongoose.connection.db.dropDatabase();
        hayMongo = true;
    } catch { hayMongo = false; }
});
after(async () => {
    console.error = consola.error; console.warn = consola.warn;
    if (hayMongo) await mongoose.connection.db.dropDatabase().catch(() => {});
    await mongoose.disconnect().catch(() => {});
});
const conMongo = (t) => { if (!hayMongo) { t.skip('sin MongoDB'); return false; } return true; };

const RM = require('../utils/reinicioMascotas.js');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');
const CopiaMascotas = require('../models/CopiaMascotas.js');
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const G = '900000000000000001';
let sig = 0;
const nuevoId = () => String(800000000000000000n + BigInt(++sig));
// Una colección con de todo: mascotas, huevos, casa, granja, armario… y también cartas, mazo, pase, logros, tickets.
const llena = (userId, extra = {}) => ColeccionMascotas.create({
    guildId: G, userId,
    mascotas: [{ id: 'gato', estrellas: 3, afinidad: 500, apodo: 'Michi', cuidados: 12, exp: { tipo: 'bosque', desde: new Date(), hasta: new Date(Date.now() + 3600000) } }, { id: 'perro', estrellas: 1 }],
    equipada: 'gato', huevos: [{ uid: 'h1', rareza: 'rara', padres: ['gato', 'perro'], listo: new Date(), creado: new Date() }], criados: 2,
    casa: { muebles: ['sofa'], puestos: { sofa: 1 }, papel: 'flores', papeles: ['flores'], likes: 3 }, armario: ['gorro'],
    granja: { desde: new Date(Date.now() - 3600000) }, oroGranja: 900, racha: 5, ultimoDiaCuidado: '2026-12-20',
    abiertos: 7, sinEpica: 4, gastado: 3500,
    cartas: [{ id: 'naruto', estrellas: 2 }], mazo: ['naruto'], polvo: 50, holos: ['naruto'],
    pase: { temp: '2026-12', xp: 300 }, tickets: { cofre_basico: 1 }, logros: ['primerCofre'], hitosAlbum: ['3'], etapasVistas: ['primerDiario', 'conMascota'],
    cbt: { victorias: 4, torre: 2, jefe: 1 },
    ...extra,
});

describe('Reinicio de mascotas · reglas puras', () => {
    it('solo borra campos de mascotas (nada de cartas, mazo, pase, logros, tickets ni combate)', () => {
        for (const k of ['mascotas', 'equipada', 'huevos', 'casa', 'armario', 'granja']) assert.ok(RM.CAMPOS.includes(k), k);
        for (const k of ['cartas', 'mazo', 'polvo', 'holos', 'pase', 'tickets', 'logros', 'hitosAlbum', 'cbt', 'abiertos', 'sinEpica', 'mercadoHoy', 'tituloPase', 'etapasVistas', 'expHoy', 'mjHoy', 'poderUsado']) {
            assert.ok(!RM.CAMPOS.includes(k), k);
        }
    });
    it('deshacer junta lo de antes con lo conseguido después, sin perder nada', () => {
        const antes = { mascotas: [{ id: 'gato', estrellas: 3 }], equipada: 'gato', huevos: [{ uid: 'a' }], armario: ['gorro'], oroGranja: 100, racha: 4, ultimoDiaCuidado: '2026-12-01', granja: { desde: new Date(0) }, casa: { muebles: ['sofa'] } };
        const ahora = { mascotas: [{ id: 'gato', estrellas: 1 }, { id: 'zorro', estrellas: 1 }], equipada: 'zorro', huevos: [], armario: ['gafas'], oroGranja: 10, racha: 1, ultimoDiaCuidado: '2026-12-05' };
        const f = RM.fusionar(antes, ahora, new Date(5000));
        assert.deepStrictEqual(f.mascotas.map((m) => [m.id, m.estrellas]), [['gato', 3], ['zorro', 1]]);
        assert.strictEqual(f.equipada, 'gato');
        assert.deepStrictEqual(f.armario.sort(), ['gafas', 'gorro']);
        assert.strictEqual(f.oroGranja, 110);
        assert.strictEqual(f.racha, 4);
        assert.strictEqual(f.ultimoDiaCuidado, '2026-12-05');
        // La granja vuelve a contar desde ahora (no cobra los días sin mascotas).
        assert.strictEqual(new Date(f.granja.desde).getTime(), 5000);
        assert.deepStrictEqual(f.casa.muebles, ['sofa']);
        // La mascota repetida se queda con lo mejor de las dos, y los muebles nuevos no se pierden.
        const g = RM.fusionar({ mascotas: [{ id: 'gato', estrellas: 1, afinidad: 50, apodo: 'Michi' }], casa: { muebles: ['sofa'] } }, { mascotas: [{ id: 'gato', estrellas: 2, afinidad: 10 }], casa: { muebles: ['lampara'] } });
        assert.deepStrictEqual(g.mascotas, [{ id: 'gato', estrellas: 2, afinidad: 50, apodo: 'Michi', cuidados: 0 }]);
        assert.deepStrictEqual(g.casa.muebles.sort(), ['lampara', 'sofa']);
    });
});

describe('Reinicio de mascotas · base de datos', () => {
    it('borra lo de mascotas, deja todo lo demás y guarda una copia', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u);
        const r = await RM.reiniciar(G, u, { tipo: 'propio', porId: u, porNombre: 'Ana' });
        assert.ok(r.ok);
        assert.strictEqual(r.mascotas, 2);
        const c = await ColeccionMascotas.findOne({ guildId: G, userId: u }).lean();
        assert.deepStrictEqual(c.mascotas, []);
        assert.strictEqual(c.equipada, null);
        assert.deepStrictEqual(c.huevos, []);
        assert.deepStrictEqual(c.armario, []);
        assert.ok(!c.casa?.muebles?.length);
        assert.ok(!c.granja?.desde);
        assert.strictEqual(c.oroGranja, 0);
        // Lo que NO se toca.
        assert.strictEqual(c.cartas.length, 1);
        assert.deepStrictEqual(c.mazo, ['naruto']);
        assert.strictEqual(c.polvo, 50);
        assert.strictEqual(c.pase.xp, 300);
        assert.strictEqual(c.tickets.cofre_basico, 1);
        assert.deepStrictEqual(c.logros, ['primerCofre']);
        assert.deepStrictEqual(c.hitosAlbum, ['3']);
        assert.strictEqual(c.cbt.victorias, 4);
        assert.strictEqual(c.abiertos, 7);
        assert.strictEqual(c.sinEpica, 4);
        assert.ok(c.reinicio.ultimo);
        const copia = await CopiaMascotas.findById(r.copia._id).lean();
        assert.strictEqual(copia.tipo, 'propio');
        assert.strictEqual(copia.datos.mascotas.length, 2);
        assert.strictEqual(copia.datos.mascotas[0].apodo, 'Michi');
    });

    it('tras reiniciar sale el recorrido de recién llegado (primer cofre) y no regala cofres', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u, { tickets: {} });
        await RM.reiniciar(G, u, { tipo: 'propio' });
        const c = await ColeccionMascotas.findOne({ guildId: G, userId: u }).lean();
        const paso = require('../utils/empezar.js').siguientePaso({ usuario: { ultimoDaily: new Date(), balance: 1000 }, col: c, cfg: { casino: { activo: true } } });
        assert.strictEqual(paso.id, 'primerCofre');
        assert.deepStrictEqual(c.tickets, {});
    });

    it('uno mismo: una vez cada 30 días (el staff no tiene ese límite)', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u);
        assert.ok((await RM.reiniciar(G, u, { tipo: 'propio' })).ok);
        await ColeccionMascotas.updateOne({ guildId: G, userId: u }, { $push: { mascotas: { id: 'zorro' } } });
        const otra = await RM.reiniciar(G, u, { tipo: 'propio' });
        assert.strictEqual(otra.fallo, 'espera');
        assert.ok(otra.cuando > new Date(Date.now() + 29 * 24 * 3600000));
        assert.ok((await RM.reiniciar(G, u, { tipo: 'admin', porNombre: 'Staff' })).ok);
        // A los 30 días, ya puede.
        await ColeccionMascotas.updateOne({ guildId: G, userId: u }, { $set: { 'reinicio.ultimo': new Date(Date.now() - 31 * 24 * 3600000) }, $push: { mascotas: { id: 'zorro' } } });
        assert.ok((await RM.reiniciar(G, u, { tipo: 'propio' })).ok);
    });

    it('sin mascotas no hay nada que reiniciar, y no se toca a nadie en combate', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await ColeccionMascotas.create({ guildId: G, userId: u, cartas: [{ id: 'x' }] });
        assert.strictEqual((await RM.reiniciar(G, u, { tipo: 'propio' })).fallo, 'nada');
        const v = nuevoId();
        await llena(v);
        await require('../models/CombatePvP.js').create({ guildId: G, a: v, b: nuevoId(), apuesta: 100 });
        assert.strictEqual((await RM.reiniciar(G, v, { tipo: 'admin' })).fallo, 'combate');
        assert.strictEqual((await ColeccionMascotas.findOne({ guildId: G, userId: v }).lean()).mascotas.length, 2);
    });

    it('deshacer devuelve todo (una sola vez) y respeta lo nuevo; un miembro solo deshace lo suyo', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u);
        const r = await RM.reiniciar(G, u, { tipo: 'propio' });
        await ColeccionMascotas.updateOne({ guildId: G, userId: u }, { $push: { mascotas: { id: 'zorro', estrellas: 1 } } });
        assert.strictEqual((await RM.deshacer(G, r.copia._id, { soloDe: nuevoId() })).fallo, 'ajena');
        const d = await RM.deshacer(G, r.copia._id, { soloDe: u, porNombre: 'Ana' });
        assert.ok(d.ok);
        const c = await ColeccionMascotas.findOne({ guildId: G, userId: u }).lean();
        assert.deepStrictEqual(c.mascotas.map((m) => m.id), ['gato', 'perro', 'zorro']);
        assert.strictEqual(c.mascotas[0].apodo, 'Michi');
        assert.strictEqual(c.equipada, 'gato');
        assert.strictEqual(c.huevos.length, 1);
        assert.deepStrictEqual(c.casa.muebles, ['sofa']);
        assert.deepStrictEqual(c.armario, ['gorro']);
        assert.strictEqual(c.cartas.length, 1);
        assert.strictEqual((await RM.deshacer(G, r.copia._id, { soloDe: u })).fallo, 'noEsta');
        // Un reinicio del staff no lo deshace el propio miembro (solo el staff).
        const a = await RM.reiniciar(G, u, { tipo: 'admin', porNombre: 'Staff' });
        assert.strictEqual((await RM.deshacer(G, a.copia._id, { soloDe: u })).fallo, 'noEsta');
        assert.ok((await RM.deshacer(G, a.copia._id, { porNombre: 'Staff' })).ok);
    });

    it('pasados los 7 días ya no se puede deshacer', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u);
        const r = await RM.reiniciar(G, u, { tipo: 'admin' });
        await CopiaMascotas.updateOne({ _id: r.copia._id }, { $set: { creada: new Date(Date.now() - 8 * 24 * 3600000) } });
        assert.strictEqual((await RM.deshacer(G, r.copia._id)).fallo, 'noEsta');
    });

    it('todo el servidor: reinicia a todos, se deshace de una vez y no deja dos a la vez', async (t) => {
        if (!conMongo(t)) return;
        const G2 = '900000000000000002';
        const ids = [nuevoId(), nuevoId(), nuevoId()];
        for (const id of ids) await llena(id, { guildId: G2 });
        const deOtro = nuevoId();
        await llena(deOtro); // en otro servidor: no se toca
        await ColeccionMascotas.create({ guildId: G2, userId: nuevoId(), cartas: [{ id: 'x' }] }); // sin mascotas: no cuenta
        const r = await RM.reiniciarServidor(G2, { porNombre: 'Admin' });
        assert.ok(r.ok);
        assert.strictEqual(r.personas, 3);
        assert.strictEqual(r.mascotas, 6);
        assert.strictEqual(await ColeccionMascotas.countDocuments({ guildId: G2, 'mascotas.0': { $exists: true } }), 0);
        assert.strictEqual((await RM.reiniciarServidor(G2, {})).fallo, 'yaHay');
        const lote = await RM.loteVigente(G2);
        assert.strictEqual(lote.personas, 3);
        // El otro servidor no se ha tocado.
        assert.strictEqual((await ColeccionMascotas.findOne({ guildId: G, userId: deOtro }).lean()).mascotas.length, 2);
        const d = await RM.deshacerServidor(G2, r.lote, { porNombre: 'Admin' });
        assert.strictEqual(d.personas, 3);
        assert.strictEqual(await ColeccionMascotas.countDocuments({ guildId: G2, 'mascotas.1': { $exists: true } }), 3);
        assert.strictEqual(await RM.loteVigente(G2), null);
    });
});

describe('Reinicio de mascotas · permisos y API', () => {
    it('las rutas llevan el área Comunidad (tabla y exigeArea)', () => {
        const AR = require('../utils/areasRutas.js');
        for (const [m, r] of [['GET', 'compis/reinicio'], ['POST', 'compis/reinicio/miembro'], ['POST', 'compis/reinicio/servidor'], ['POST', 'compis/reinicio/deshacer']]) {
            assert.strictEqual(AR.areaDeRuta(m, `/config/1/modulos/${r}`)?.area, 'comunidad', r);
        }
        const s = leer('api/routes/modulos.js');
        for (const r of ['compis/reinicio', 'compis/reinicio/miembro', 'compis/reinicio/servidor', 'compis/reinicio/deshacer']) {
            assert.match(s, new RegExp(`router\\.(get|post)\\(ruta\\('${r.replace(/\//g, '\\/')}'\\), areaComunidad`), r);
        }
    });

    it('en Discord, reiniciar a otro pide Gestionar servidor o el área Comunidad', async () => {
        const { PermissionsBitField } = require('discord.js');
        const sinNada = { guildId: G, user: { id: '1' }, memberPermissions: new PermissionsBitField(0n), member: null };
        assert.strictEqual(await RM.puedeReiniciarOtros(sinNada, {}), false);
        const gestor = { ...sinNada, memberPermissions: new PermissionsBitField(PermissionsBitField.Flags.ManageGuild) };
        assert.strictEqual(await RM.puedeReiniciarOtros(gestor, {}), true);
    });

    it('la API pide el nombre exacto para confirmar (miembro y servidor)', async (t) => {
        if (!conMongo(t)) return;
        const u = nuevoId();
        await llena(u);
        const miembro = { id: u, displayName: 'Lucía', user: { id: u, username: 'lucia_99', globalName: 'Lucía', bot: false, displayAvatarURL: () => null } };
        const cache = new Map([[u, miembro]]);
        cache.filter = (fn) => { const arr = [...cache.values()].filter(fn); return { first: (n) => arr.slice(0, n) }; };
        const guild = { id: G, name: 'Mi Servidor', members: { cache, fetch: async (id) => cache.get(id) || null } };
        const client = { guilds: { cache: new Map([[G, guild]]) }, users: { fetch: async () => null }, channels: { cache: new Map() } };
        let areaPedida = null;
        const exigeArea = (area) => (req, res, next) => { areaPedida = area; if (req.get('x-sin-area')) return res.status(403).json({ error: 'No' }); return next(); };
        const app = express();
        app.use(express.json());
        app.use((req, _res, next) => { req.staff = { id: 's1', username: 'Staff' }; next(); });
        app.use('/api', require('../api/routes/modulos.js')({ client, exigeArea, tieneAreaAcceso: async () => true }));
        const srv = app.listen(0);
        const base = `http://127.0.0.1:${srv.address().port}/api/config/${G}/modulos/compis/reinicio`;
        const post = (r, body, h = {}) => fetch(`${base}${r}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body) });
        try {
            assert.strictEqual((await post('/miembro', { userId: u, confirmar: 'Lucía' }, { 'x-sin-area': '1' })).status, 403);
            assert.strictEqual(areaPedida, 'comunidad');
            assert.strictEqual((await post('/miembro', { userId: u, confirmar: 'otra' })).status, 400);
            assert.strictEqual((await ColeccionMascotas.findOne({ guildId: G, userId: u }).lean()).mascotas.length, 2);
            const ok = await post('/miembro', { userId: u, confirmar: ' lucía ' });
            assert.strictEqual(ok.status, 200);
            const j = await ok.json();
            assert.strictEqual(j.mascotas, 2);
            const lista = await (await fetch(base)).json();
            assert.ok(lista.copias.some((c) => c.id === j.copia && c.tipo === 'admin'));
            assert.strictEqual((await post('/servidor', { confirmar: 'Otro' })).status, 400);
            assert.strictEqual((await post('/deshacer', { id: j.copia })).status, 200);
            assert.strictEqual((await ColeccionMascotas.findOne({ guildId: G, userId: u }).lean()).mascotas.length, 2);
            const log = await require('../models/Log.js').find({ guildId: G }).lean();
            assert.ok(log.some((l) => /reiniciad/.test(l.accion)));
            assert.ok(log.some((l) => /deshecho/.test(l.accion)));
        } finally { srv.close(); }
    });

    it('el comando está en /mascotas y en la ayuda, y el menú lo lleva en ⚙️ Ajustes', () => {
        const C = require('../utils/catalogo.js');
        assert.ok(C.MODULOS.find((m) => m.id === 'mascotas').partes.some(([p, c]) => p === 'mascotas' && c === 'petsreset'));
        assert.match(leer('utils/puertas.js'), /petsreset: \{ en: 'reset', es: 'reiniciar' \}/);
        assert.match(leer('utils/menu.js'), /rmc:aj:\$\{userId\}/);
        assert.match(leer('utils/interaccionesComunidad.js'), /startsWith\('rmc:'\)/);
    });
});
