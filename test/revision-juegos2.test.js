// Revisión total (diciembre 2026), juegos 2: CAL-0032 (clanes: entrar a última hora y cobrar), CAL-0033 (bromas: salir
// para que no te la devuelvan), CAL-0034 (temporadas: reactivarlas cerraba una al momento), CAL-0035 (votación del
// nombre de la mascota), CAL-0037 (sobres del pase que no se abren y /empezar atascado), CAL-0038 (rendirse a propósito),
// CAL-0039 (mercado para pasar oro) y los leves 0059-0075 que se pueden comprobar sin Discord.
// Las pruebas con base de datos usan un MongoDB local (base sokyo_t_juegos); si no hay, se saltan.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');

const clanes = require('../utils/clanes.js');
const bromas = require('../utils/bromas.js');
const C = require('../utils/combateNucleo.js');
const X = require('../utils/paseNucleo.js');
const E = require('../utils/empezar.js');
const mercado = require('../utils/mercado.js');
const liga = require('../utils/liga.js');
const K = require('../utils/cofresNucleo.js');

const URL = process.env.SOKYO_TEST_MONGO || 'mongodb://127.0.0.1:27017/sokyo_t_juegos?directConnection=true';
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

const H = 3600000;
const G = 'g-juegos2'; // nunca el servidor de pruebas (ahí el oro no se acaba)

describe('CAL-0032: clanes, solo cobra quien ya estaba', () => {
    it('antigüedad mínima antes del cierre; sin fecha = veterano', () => {
        const cierre = new Date('2026-12-14T00:00:00Z');
        const clan = { miembros: ['a', 'b', 'c'], entradas: { b: new Date(cierre - 2 * H), c: new Date(cierre - (clanes.ANTIGUEDAD_PREMIO_H + 1) * H) } };
        assert.strictEqual(clanes.cobraPremio(clan, 'a', cierre), true);
        assert.strictEqual(clanes.cobraPremio(clan, 'b', cierre), false);
        assert.strictEqual(clanes.cobraPremio(clan, 'c', cierre), true);
        assert.deepStrictEqual(clanes.conPremio(clan, cierre), ['a', 'c']);
        // También con el Map de un documento de mongoose.
        assert.deepStrictEqual(clanes.conPremio({ ...clan, entradas: new Map(Object.entries(clan.entradas)) }, cierre), ['a', 'c']);
    });

    it('CAL-0072: /clan info no corta menciones por la mitad', () => {
        const ids = Array.from({ length: 60 }, (_, i) => String(100000000000000000n + BigInt(i)));
        const v = clanes.listaMenciones(ids, 'es');
        assert.ok(v.length <= 1024, `largo ${v.length}`);
        for (const parte of v.split(' ').filter((x) => x.startsWith('<'))) assert.match(parte, /^<@\d+>$/);
        assert.match(v, /y \d+ más$/);
        assert.strictEqual(clanes.listaMenciones(['1', '2'], 'en'), '<@1> <@2>');
    });

    it('al entrar se apunta la fecha; al cerrar la semana, quien acaba de entrar no cobra', conMongo(async () => {
        const Clan = require('../models/Clan.js');
        const { Monedero } = require('../utils/economia.js');
        const cfg = { guildId: G, clanes: { activo: true, maxMiembros: 10, premioOro: 500, premioXp: 0 } };
        const c = await clanes.crear(G, 'lider', cfg, 'Lobos', '🐺', 'es');
        assert.ok(c.ok);
        // El líder lleva días; el nuevo entra ahora.
        await Clan.updateOne({ _id: c.clan._id }, { $set: { 'entradas.lider': new Date(Date.now() - 5 * 24 * H), puntosSemana: 100 } });
        const u = await clanes.unirse(G, 'nuevo', cfg, 'lobos', 'es');
        assert.ok(u.ok);
        assert.ok(u.clan.entradas.get('nuevo') instanceof Date);
        const client = { guilds: { cache: new Map() } };
        await clanes.cerrarSemana(client, cfg, '2026-W50');
        const oro = async (id) => (await Monedero.findOne({ guildId: G, discordId: id }).lean())?.balance || 0;
        assert.strictEqual(await oro('lider'), 500);
        assert.strictEqual(await oro('nuevo'), 0);
        // El +15 % del campeón en /diario: el nuevo tampoco.
        const dNuevo = await require('../utils/economia.js').en(G).reclamarDaily('nuevo');
        const dLider = await require('../utils/economia.js').en(G).reclamarDaily('lider');
        assert.ok(!dNuevo.extraClan, JSON.stringify(dNuevo));
        assert.ok(dLider.extraClan > 0 || dLider.total > dNuevo.total, JSON.stringify(dLider));
        // Salir quita la fecha (y volver a entrar vuelve a empezar la cuenta).
        await clanes.salir(G, 'nuevo', 'es');
        const doc = await Clan.findById(c.clan._id);
        assert.strictEqual(doc.entradas.get('nuevo'), undefined);
        assert.deepStrictEqual(doc.miembros, ['lider']);
    }));
});

describe('CAL-0033: bromas, salir no te libra de la devolución', () => {
    const cfg = { bromas: { activo: true, tipos: { apodo: { activo: true, precio: 300 } } } };
    const base = { cfg, tipo: 'apodo', autorId: 'a', objetivoId: 'b', objetivoBot: false };
    it('la devolución se salta el «no juego» de quien la gastó; una broma normal, no', () => {
        assert.strictEqual(bromas.comprobar({ ...base, perfilObjetivo: { fuera: true } }), 'objetivoFuera');
        assert.strictEqual(bromas.comprobar({ ...base, devolucion: true, perfilObjetivo: { fuera: true } }), null);
    });
});

describe('CAL-0034: temporadas', () => {
    it('al encenderlas empieza una nueva desde cero y no se cierra al momento', conMongo(async () => {
        const T = require('../utils/temporadas.js');
        const ServidorConfig = require('../models/ServidorConfig.js');
        const ActividadUsuario = require('../models/ActividadUsuario.js');
        const g = `${G}-temp`;
        const viejoFin = new Date(Date.now() - 10 * 24 * H);
        await ServidorConfig.create({ guildId: g, temporadas: { activo: false, numero: 4, inicio: new Date(Date.now() - 40 * 24 * H), fin: viejoFin } });
        await ActividadUsuario.create({ guildId: g, userId: 'u1', xpTemporada: 999 });
        const antes = (await ServidorConfig.findOne({ guildId: g }).lean()).temporadas;
        const nueva = await T.alEncender(g, antes, 'mensual');
        assert.strictEqual(nueva.temporadas.numero, 5);
        assert.ok(nueva.temporadas.fin > new Date(), 'el fin está en el futuro');
        assert.strictEqual((await ActividadUsuario.findOne({ guildId: g, userId: 'u1' }).lean()).xpTemporada, 0);
    }));

    it('con las temporadas apagadas, la XP no suma a la temporada', conMongo(async () => {
        const niveles = require('../utils/niveles.js');
        const ActividadUsuario = require('../models/ActividadUsuario.js');
        const g = `${G}-xp`;
        const guild = { id: g, members: { cache: new Map() }, channels: { cache: new Map() }, roles: { cache: new Map() } };
        const member = { id: 'u1', user: { username: 'u1', bot: false }, roles: { cache: new Map() } };
        const aplicar = niveles.aplicarXp || niveles._aplicarXp;
        if (!aplicar) return;
        await aplicar(guild, member, 10, { guildId: g, dificultad: 1, temporadas: { activo: false } }, null).catch(() => {});
        let doc = await ActividadUsuario.findOne({ guildId: g, userId: 'u1' }).lean();
        assert.strictEqual(doc.xp, 10);
        assert.ok(!doc.xpTemporada);
        await aplicar(guild, member, 10, { guildId: g, dificultad: 1, temporadas: { activo: true } }, null).catch(() => {});
        doc = await ActividadUsuario.findOne({ guildId: g, userId: 'u1' }).lean();
        assert.strictEqual(doc.xpTemporada, 10);
    }));

    it('CAL-0075: el podio dice el rol del campeón y los números van en el idioma del servidor', () => {
        const T = require('../utils/temporadas.js');
        const guild = { name: 'S', iconURL: () => null, roles: { cache: new Map([['r1', { id: 'r1' }]]) } };
        const cfg = { idioma: 'en', temporadas: { oro: [1000, 0, 0], rolCampeonId: 'r1' } };
        const e = T.embedPodio(cfg, guild, [{ userId: 'u1', xpTemporada: 4210 }], 3).toJSON();
        assert.match(e.description, /4,210 XP/);
        assert.match(e.description, /<@&r1>/);
    });
});

describe('CAL-0035: votación del nombre de la mascota', () => {
    const preparar = async () => {
        const Mascota = require('../models/Mascota.js');
        const g = `${G}-masc-${Math.random().toString(36).slice(2, 8)}`;
        return Mascota.create({ guildId: g, estado: 'huevo', votacion: { fin: new Date(Date.now() + H), especies: [], nombres: [] } });
    };

    it('muchos votos a la vez: no se pierde ninguno', conMongo(async () => {
        const M = require('../utils/mascota.js');
        const m = await preparar();
        assert.strictEqual((await M.proponerNombre(m._id, 'p1', 'Bolita')).fallo, null);
        assert.strictEqual((await M.proponerNombre(m._id, 'p2', 'Nube')).fallo, null);
        await Promise.all(Array.from({ length: 30 }, (_, i) => M.votarNombre(m._id, `v${i}`, i % 2 ? 'bolita' : 'nube')));
        await Promise.all(Array.from({ length: 20 }, (_, i) => M.votarEspecie(m._id, `v${i}`, 'gato')));
        const doc = await require('../models/Mascota.js').findById(m._id).lean();
        const votos = Object.fromEntries(doc.votacion.nombres.map((x) => [x.clave, x.votos.length]));
        assert.deepStrictEqual(votos, { bolita: 16, nube: 16 });
        assert.strictEqual(doc.votacion.especies.length, 20);
        // Cambiar el voto lo mueve (no lo duplica).
        await M.votarNombre(m._id, 'v1', 'nube');
        const d2 = await require('../models/Mascota.js').findById(m._id).lean();
        assert.deepStrictEqual(Object.fromEntries(d2.votacion.nombres.map((x) => [x.clave, x.votos.length])), { bolita: 15, nube: 17 });
        await M.votarEspecie(m._id, 'v1', 'perro');
        const d3 = await require('../models/Mascota.js').findById(m._id).lean();
        assert.strictEqual(d3.votacion.especies.filter((x) => x.userId === 'v1').length, 1);
    }));

    it('proponer otro nombre no borra el anterior si otros lo votaron; repetido y raro no cambian nada', conMongo(async () => {
        const M = require('../utils/mascota.js');
        const m = await preparar();
        await M.proponerNombre(m._id, 'p1', 'Bolita');
        await M.votarNombre(m._id, 'amiga', 'bolita');
        assert.strictEqual((await M.proponerNombre(m._id, 'p1', 'Copito')).fallo, null);
        let doc = await require('../models/Mascota.js').findById(m._id).lean();
        const porClave = Object.fromEntries(doc.votacion.nombres.map((x) => [x.clave, x.votos]));
        assert.deepStrictEqual(porClave, { bolita: ['amiga'], copito: ['p1'] });
        // Sin votos de nadie más, la propuesta vieja sí se quita.
        await M.proponerNombre(m._id, 'p1', 'Pelusa');
        doc = await require('../models/Mascota.js').findById(m._id).lean();
        assert.deepStrictEqual(doc.votacion.nombres.map((x) => x.clave).sort(), ['bolita', 'pelusa']);
        assert.strictEqual((await M.proponerNombre(m._id, 'otra', 'BOLITA')).fallo, 'repetido');
        // Un nombre que empieza por «$» se guarda tal cual (no se toma como un campo).
        assert.strictEqual((await M.proponerNombre(m._id, 'otra', '$votos')).fallo, null);
        doc = await require('../models/Mascota.js').findById(m._id).lean();
        assert.ok(doc.votacion.nombres.some((x) => x.nombre === '$votos'));
        // Votar un nombre que ya no está no quita tu voto.
        assert.strictEqual(await M.votarNombre(m._id, 'amiga', 'noexiste'), null);
    }));

    it('el menú vota por nombre (no por posición)', conMongo(async () => {
        const M = require('../utils/mascota.js');
        const m = await preparar();
        await M.proponerNombre(m._id, 'p1', 'Bolita');
        const doc = await require('../models/Mascota.js').findById(m._id);
        const msg = M.mensajeVotacion(doc, 'es');
        const menu = msg.components.map((f) => f.toJSON()).find((f) => f.components[0].custom_id === 'mas_vnom');
        assert.strictEqual(menu.components[0].options[0].value, 'n:bolita');
    }));
});

describe('CAL-0037: tickets del pase que se pueden abrir', () => {
    const sinCartas = { casino: { activo: true }, compis: { anime: false } };
    const conCartas = { casino: { activo: true }, compis: { anime: true } };
    it('sin cartas de anime, un sobre pasa a su cofre', () => {
        assert.strictEqual(X.ticketParaServidor('sobre_normal', sinCartas), 'cofre_basico');
        assert.strictEqual(X.ticketParaServidor('sobre_brillante', sinCartas), 'cofre_epico');
        assert.strictEqual(X.ticketParaServidor('sobre_legendario', sinCartas), 'cofre_epico');
        assert.strictEqual(X.ticketParaServidor('sobre_normal', conCartas), 'sobre_normal');
        assert.strictEqual(X.ticketParaServidor('cofre_epico', sinCartas), 'cofre_epico');
        assert.strictEqual(X.ticketUsable('sobre_normal', sinCartas), false);
        assert.strictEqual(X.ticketUsable('cofre_basico', { casino: { activo: true, cofres: false } }), false);
    });
    it('/empezar no se atasca en un sobre que no se puede abrir', () => {
        const AHORA = Date.UTC(2026, 11, 10, 12);
        const m = { id: 'gato', estrellas: 1, hambre: 90, alegria: 90, energia: 100, afinidad: 0, actualizado: new Date(AHORA) };
        const col = { mascotas: [m], equipada: 'gato', tickets: { sobre_normal: 2 } };
        const usuario = { ultimoDaily: new Date(AHORA - H), balance: 900 };
        assert.notStrictEqual(E.siguientePaso({ usuario, col, cfg: sinCartas, ahora: AHORA }).id, 'tickets');
        assert.strictEqual(E.siguientePaso({ usuario, col, cfg: conCartas, ahora: AHORA }).id, 'tickets');
    });
    it('CAL-0065: /empezar cuenta todos los regalos de racha (también el del día 21)', () => {
        const txt = E.textoTema('rutina', 'es', {});
        for (const d of Object.keys(require('../utils/economia.js').REGALOS_RACHA)) assert.ok(txt.includes(d), d);
        assert.match(E.textoTema('rutina', 'en', {}), /21 and 30 days/);
    });
    it('el pase da cofres en vez de sobres y cambia los sobres guardados', conMongo(async () => {
        const pase = require('../utils/pase.js');
        const ServidorConfig = require('../models/ServidorConfig.js');
        const ColeccionMascotas = require('../models/ColeccionMascotas.js');
        const g = `${G}-pase`;
        await ServidorConfig.create({ guildId: g, casino: { activo: true }, compis: { anime: false } });
        // 4 niveles y 99 XP: la siguiente acción sube al 5 (que trae un sobre).
        await ColeccionMascotas.create({ guildId: g, userId: 'u1', pase: { temp: X.temporadaDe(Date.now()), xp: 5 * X.XP_NIVEL - 1, max: 4 }, tickets: { sobre_brillante: 2 } });
        await pase.registrar(g, 'u1', 'cuidar', { logros: false });
        let col = await ColeccionMascotas.findOne({ guildId: g, userId: 'u1' }).lean();
        assert.ok(!col.tickets.sobre_normal, JSON.stringify(col.tickets));
        assert.strictEqual(col.tickets.cofre_basico, 1);
        await pase.vistaPase(g, 'u1', 'es').catch(() => null);
        col = await ColeccionMascotas.findOne({ guildId: g, userId: 'u1' }).lean();
        assert.strictEqual(col.tickets.sobre_brillante, 0);
        assert.strictEqual(col.tickets.cofre_epico, 2);
    }));
});

describe('CAL-0038: rendirse a propósito', () => {
    it('reglas: rendición antes de la ronda 3 o nadie juega = sin premios', () => {
        assert.strictEqual(C.victoriaPremiada({ ronda: 1, fin: { motivo: 'rendicion' } }), false);
        assert.strictEqual(C.victoriaPremiada({ ronda: C.RONDAS_MIN_PREMIO, fin: { motivo: 'rendicion' } }), true);
        assert.strictEqual(C.victoriaPremiada({ ronda: 5, fin: { motivo: 'abandono' } }), false);
        assert.strictEqual(C.victoriaPremiada({ ronda: 1, fin: { motivo: 'ko' } }), true);
    });
    it('premiosPvP con rendición temprana: ni oro, ni victorias, ni ELO', conMongo(async () => {
        const combate = require('../utils/combate.js');
        const PerfilCombate = require('../models/PerfilCombate.js');
        const { Monedero } = require('../utils/economia.js');
        const g = `${G}-cbt`;
        const p = { guildId: g, idioma: 'es', jugadores: { a: 'ga', b: 'pb' }, c: { ronda: 1, fin: { ganador: 'a', motivo: 'rendicion' }, a: {}, b: {} }, apuesta: 0 };
        const lineas = await combate.premiosPvP(p, 'a', 'b');
        assert.match(lineas.join('\n'), /no cuenta/);
        assert.strictEqual(await Monedero.countDocuments({ guildId: g }), 0);
        assert.strictEqual(await PerfilCombate.countDocuments({ guildId: g, victorias: { $gt: 0 } }), 0);
    }));
});

describe('CAL-0039: el mercado no pasa oro entre cuentas', () => {
    it('precio máximo por rareza (×2 holo)', () => {
        const comun = Object.keys(K.COMPANEROS).find((id) => K.def(id).rareza === 'comun');
        assert.strictEqual(mercado.precioMax(comun), mercado.PRECIO_MAX_RAREZA.comun);
        assert.strictEqual(mercado.precioMax(comun, true), mercado.PRECIO_MAX_RAREZA.comun * 2);
        assert.ok(mercado.PRECIO_MAX_RAREZA.divina * 2 <= 200000, 'cabe en el máximo del comando');
    });
    it('vender caro no se deja; comprar una oferta vieja carísima tampoco; tope de ventas por pareja y día', conMongo(async () => {
        const ColeccionMascotas = require('../models/ColeccionMascotas.js');
        const OfertaMercado = require('../models/OfertaMercado.js');
        const economia = require('../utils/economia.js');
        const g = `${G}-mkt`;
        const id = 'gato'; // común; «Gato» / «Cat»
        assert.strictEqual(K.def(id).rareza, 'comun');
        await ColeccionMascotas.create({ guildId: g, userId: 'vend', cartas: [{ id, estrellas: 5, primera: new Date() }] });
        const caro = await mercado.vender(g, 'vend', id, 1000000, 'es');
        assert.ok(caro.error);
        // Oferta de antes del tope: no se puede comprar.
        const vieja = await OfertaMercado.create({ guildId: g, vendedor: 'vend', carta: id, precio: 1000000 });
        await economia.en(g).darOro('comp', 2000000);
        assert.ok((await mercado.comprar(g, 'comp', vieja._id, 'es')).error);
        assert.strictEqual((await economia.en(g).obtenerUsuario('comp')).balance, 2000000);
        // Tope por pareja: VENTAS_PAREJA_DIA compras salen y la siguiente no (ni a la vez).
        const ofertas = await Promise.all(Array.from({ length: mercado.VENTAS_PAREJA_DIA + 2 }, () => OfertaMercado.create({ guildId: g, vendedor: 'vend', carta: id, precio: 100 })));
        const r = await Promise.all(ofertas.map((o) => mercado.comprar(g, 'comp', o._id, 'es')));
        assert.strictEqual(r.filter((x) => x.ok).length, mercado.VENTAS_PAREJA_DIA);
        assert.strictEqual(await OfertaMercado.countDocuments({ guildId: g, estado: 'activa', precio: 100 }), 2);
        // CAL-0062: el mercado en inglés enseña los nombres en inglés.
        const en = JSON.stringify(await mercado.vista(g, 'otro', 'en'));
        assert.ok(en.includes('Cat') && !en.includes('Gato'), en.slice(0, 300));
    }));
});

describe('Leves', () => {
    it('CAL-0070: la Liga dice el mes con palabras y no «1.º con 0 puntos»', () => {
        assert.strictEqual(liga.nombreMes('2026-11', 'es'), 'noviembre de 2026');
        assert.strictEqual(liga.nombreMes('2026-11', 'en'), 'November 2026');
        const e = liga.embedClasificacion([], 'es', { mio: { puntos: 0, posicion: 1, doc: null } }).toJSON();
        assert.ok(!/1\.º/.test(JSON.stringify(e.fields)), JSON.stringify(e.fields));
    });
});
