// Revisión total (diciembre 2026), tanda 4: leves CAL-0138…0144, Diagnóstico (CAL-0022), Guía de comandos (CAL-0025),
// CSP (CAL-0049), bloques en las vistas (CAL-0056), copia de seguridad (CAL-0092/0093), textos (CAL-0090) y errores en
// inglés (CAL-0109). Las pruebas con base de datos usan un MongoDB local (base sokyo_t_tanda4); si no hay, se saltan.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { PermissionsBitField, Collection } = require('discord.js');

const RAIZ = path.join(__dirname, '..');
const leerArchivo = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');

const URL = process.env.SOKYO_TEST_MONGO_T4 || 'mongodb://127.0.0.1:27017/sokyo_t_tanda4?directConnection=true';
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

const DIA = 86400000;

describe('CAL-0138: el estado de la temporada lo lleva el bot', () => {
    const { esInterno } = require('../utils/camposInternos.js');
    it('número, inicio, fin y campeón no se deshacen ni se importan', () => {
        for (const r of ['temporadas.numero', 'temporadas.inicio', 'temporadas.fin', 'temporadas.campeonId']) assert.ok(esInterno(r), r);
        assert.ok(!esInterno('temporadas.activo'));
        assert.ok(!esInterno('temporadas.duracion'));
    });
    it('encenderlas al deshacer o importar empieza la temporada (no solo al guardar)', async () => {
        const T = require('../utils/temporadas.js');
        assert.strictEqual(await T.siSeEncendieron('g', { activo: true }, { temporadas: { activo: true } }), null);
        assert.strictEqual(await T.siSeEncendieron('g', { activo: false }, { temporadas: { activo: false } }), null);
        assert.match(leerArchivo('utils/historialCambios.js'), /siSeEncendieron/);
        assert.match(leerArchivo('api/server.js'), /siSeEncendieron\(guildId/);
    });
});

describe('CAL-0139: el mercado no devuelve la carta barata', () => {
    const mercado = require('../utils/mercado.js');
    const K = require('../utils/cofresNucleo.js');
    it('precio mínimo = la cuarta parte del máximo (nunca menos de 10)', () => {
        const leg = Object.keys(K.COMPANEROS).find((id) => K.def(id).rareza === 'legendaria');
        assert.strictEqual(mercado.precioMin(leg), Math.floor(mercado.precioMax(leg) / 4));
        assert.ok(mercado.precioMin(leg) > 10);
        const comun = Object.keys(K.COMPANEROS).find((id) => K.def(id).rareza === 'comun');
        assert.ok(mercado.precioMin(comun) >= 10);
    });
    it('vender por debajo del mínimo no se deja; quien te compró no te puede vender a ti', conMongo(async () => {
        const ColeccionMascotas = require('../models/ColeccionMascotas.js');
        const OfertaMercado = require('../models/OfertaMercado.js');
        const economia = require('../utils/economia.js');
        const g = 'g-t4-mkt';
        const id = 'gato';
        await ColeccionMascotas.create({ guildId: g, userId: 'a', cartas: [{ id, estrellas: 3, primera: new Date() }] });
        const barata = await mercado.vender(g, 'a', id, 10, 'es');
        if (mercado.precioMin(id) > 10) assert.ok(barata.error, 'por debajo del mínimo');
        // «b» le compró algo a «a» hace un día: ahora «a» no puede comprarle a «b».
        await OfertaMercado.create({ guildId: g, vendedor: 'a', comprador: 'b', carta: id, precio: 100, estado: 'vendida', cerrada: new Date(Date.now() - DIA) });
        assert.ok(await mercado.esVuelta(g, 'a', 'b'));
        assert.ok(!(await mercado.esVuelta(g, 'a', 'c')));
        const vuelta = await OfertaMercado.create({ guildId: g, vendedor: 'b', carta: id, precio: 100 });
        await economia.en(g).darOro('a', 1000);
        const r = await mercado.comprar(g, 'a', vuelta._id, 'es');
        assert.ok(r.error, 'la carta no va y viene');
        assert.strictEqual((await economia.en(g).obtenerUsuario('a')).balance, 1000);
    }));
});

describe('CAL-0140 / CAL-0079: referidos sin cuentas repetidas y con el oro donde se está', () => {
    const R = require('../utils/referidos.js');
    const vieja = (id) => ({ user: { id, bot: false, createdTimestamp: Date.now() - 400 * DIA } });
    it('las cuentas que ya contaron no vuelven a contar', () => {
        const miembros = ['1', '2', '3', '4'].map(vieja);
        assert.strictEqual(R.contarValidos(miembros), 4);
        assert.deepStrictEqual(R.idsValidos(miembros, Date.now(), new Set(['2', '3'])), ['1', '4']);
        assert.strictEqual(R.contarValidos(miembros, Date.now(), new Set(['1'])), 3);
    });
    it('el oro va al servidor de destino si está ahí; si no, al recomendado; si en ninguno, null', async () => {
        const g = (id, miembros) => ({ id, members: { cache: new Map(miembros.map((m) => [m, {}])), fetch: async () => { throw new Error('no'); } } });
        const destino = g('d', ['u1']);
        const recomendado = g('r', ['u2']);
        assert.strictEqual((await R.servidorParaOro(destino, recomendado, 'u1')).id, 'd');
        assert.strictEqual((await R.servidorParaOro(destino, recomendado, 'u2')).id, 'r');
        assert.strictEqual(await R.servidorParaOro(destino, recomendado, 'u3'), null);
        assert.strictEqual((await R.servidorParaOro(null, recomendado, 'u2')).id, 'r');
    });
});

describe('CAL-0141: días de plan a mano', () => {
    const billing = require('../utils/billing.js');
    for (const dias of [99999999, 1.5, -1, 'abc', 3651]) {
        it(`${dias} días no vale`, async () => {
            await assert.rejects(billing.darPlanAMano('g-t4-plan', { plan: 'pro', dias }), (e) => e.codigo === 'dias_invalidos');
        });
    }
});

describe('CAL-0144: un anuncio único que falla por algo pasajero se reintenta', () => {
    it('a los 5 y a los 15 min; luego, fallido', conMongo(async () => {
        const AnuncioProgramado = require('../models/AnuncioProgramado.js');
        const { enviarAnunciosPendientes, REINTENTOS_ANUNCIO } = require('../utils/scheduler.js');
        assert.deepStrictEqual(REINTENTOS_ANUNCIO, [5, 15]);
        const canal = { isTextBased: () => true, send: async () => { throw new Error('Internal Server Error'); } };
        const client = { channels: { fetch: async () => canal } };
        const a = await AnuncioProgramado.create({ guildId: 'g-t4-anu', canalId: 'c', contenido: 'hola', fechaEnvio: new Date(Date.now() - 1000) });
        const errorOriginal = console.error;
        console.error = () => {};
        try {
            for (let i = 0; i < 3; i++) {
                await AnuncioProgramado.updateOne({ _id: a._id }, { fechaEnvio: new Date(Date.now() - 1000) });
                await enviarAnunciosPendientes(client);
                const d = await AnuncioProgramado.findById(a._id).lean();
                if (i < 2) {
                    assert.strictEqual(d.fallido, false, `intento ${i}`);
                    assert.strictEqual(d.intentos, i + 1);
                    assert.ok(d.fechaEnvio.getTime() > Date.now() + (REINTENTOS_ANUNCIO[i] - 1) * 60000);
                } else {
                    assert.strictEqual(d.fallido, true);
                }
            }
            // Sin permisos no se arregla solo: fallido al momento.
            const canal2 = { isTextBased: () => true, send: async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); } };
            const b = await AnuncioProgramado.create({ guildId: 'g-t4-anu', canalId: 'c', contenido: 'hola', fechaEnvio: new Date(Date.now() - 1000) });
            await enviarAnunciosPendientes({ channels: { fetch: async () => canal2 } });
            const db = await AnuncioProgramado.findById(b._id).lean();
            assert.strictEqual(db.fallido, true);
            assert.strictEqual(db.error, 'permisos');
        } finally { console.error = errorOriginal; }
    }));
});

describe('CAL-0090: los textos del bot se comprueban al guardar', () => {
    const { errorTextos } = require('../utils/textosConfig.js');
    it('largos, botón vacío, prefijo y color', () => {
        assert.strictEqual(errorTextos({ mensajeSoporteTitulo: 'Hola' }), null);
        assert.ok(errorTextos({ mensajeSoporteTitulo: 'x'.repeat(300) }));
        assert.ok(errorTextos({ textoBoton: '' }));
        assert.ok(errorTextos({ prefijo: 'con espacio' }));
        assert.strictEqual(errorTextos({ prefijo: '!' }), null);
        assert.ok(errorTextos({ colorEmbed: 'rojo' }));
    });
    it('la ruta lo usa', () => {
        assert.match(leerArchivo('api/server.js'), /errorTextos\(cambios\)/);
    });
});

describe('CAL-0109: errores de Eventos y Directos en inglés', () => {
    const { traducirError, middlewareErrores } = require('../utils/erroresApi.js');
    it('textos fijos y con partes que cambian', () => {
        assert.strictEqual(traducirError('El bot necesita el permiso «Gestionar eventos» en el servidor'), 'The bot needs the “Manage Events” permission on the server');
        assert.strictEqual(traducirError('Discord no ha aceptado el evento (Invalid Form Body)'), 'Discord didn’t accept the event (Invalid Form Body)');
        assert.strictEqual(traducirError('Twitch respondió 503'), 'Twitch answered 503');
        assert.strictEqual(traducirError('Como mucho 20 fuentes por servidor'), 'At most 20 sources per server');
        assert.strictEqual(traducirError('Algo que no conozco'), 'Algo que no conozco');
    });
    it('el middleware traduce también errorDiscord', () => {
        let enviado = null;
        const res = { json: (c) => { enviado = c; return res; } };
        middlewareErrores({ get: (h) => (h.toLowerCase() === 'x-sokyo-lang' ? 'en' : undefined), headers: { 'x-sokyo-lang': 'en' } }, res, () => {});
        res.json({ ok: true, errorDiscord: 'Elige un canal de voz para el evento de Discord' });
        assert.strictEqual(enviado.errorDiscord, 'Pick a voice channel for the Discord event');
    });
    it('la Red Sokyo escribe los miembros con el formato del idioma', () => {
        assert.doesNotMatch(leerArchivo('utils/redSokyo.js'), /memberCount \|\| 0\)\.toLocaleString\('es-ES'\)/);
    });
});

describe('CAL-0022: el Diagnóstico mira también las funciones nuevas', () => {
    const { diagnosticar, REFERENCIAS } = require('../utils/diagnostico.js');
    const P = PermissionsBitField.Flags;
    const guild = ({ roles = [] } = {}) => ({
        id: 'g1', members: { me: { permissions: new PermissionsBitField([P.Administrator]), roles: { highest: { position: 50 } } } },
        channels: { cache: new Collection() },
        roles: { cache: new Collection(roles.map((r) => [r.id, r])) },
    });
    const cliente = (g) => ({ guilds: { cache: new Map([[g.id, g]]) } });
    it('canales y roles de casino, mascota, temporadas, liga, bromas, colores y votos', () => {
        const rutas = REFERENCIAS.map((r) => r[0]);
        for (const r of ['casino.canalId', 'mascota.canalId', 'temporadas.canalId', 'temporadas.rolCampeonId', 'liga.canalId', 'bromas.rolPayasoId', 'coloresNombre.canalId', 'crecimiento.votos.rolId', 'crecimiento.red.canalId']) assert.ok(rutas.includes(r), r);
    });
    it('un canal borrado del casino sale como error', async () => {
        const r = await diagnosticar(cliente(guild()), 'g1', { rolStaffId: null, casino: { activo: true, canalId: '999' } }, 'es');
        assert.ok(r.problemas.some((x) => x.id === 'falta:casino.canalId'), JSON.stringify(r.problemas.map((x) => x.id)));
    });
    it('a medio configurar y roles con permisos de staff que el bot daría a cualquiera', async () => {
        const admin = { id: 'r1', name: 'Payaso', position: 1, managed: false, permissions: new PermissionsBitField([P.BanMembers]) };
        const r = await diagnosticar(cliente(guild({ roles: [admin] })), 'g1', {
            mascota: { activo: true }, temporadas: { activo: true }, tienda: { activo: true, productos: [] }, bromas: { activo: true, rolPayasoId: 'r1' },
        }, 'es');
        const ids = r.problemas.map((x) => x.id);
        for (const id of ['medio:mascota', 'medio:temporadas', 'medio:temporadas-niveles', 'medio:tienda', 'peligro:bromas.rolPayasoId']) assert.ok(ids.includes(id), `${id}: ${ids}`);
    });
});

describe('CAL-0092 / CAL-0093 / CAL-0143: copia de seguridad', () => {
    const fuente = leerArchivo('api/server.js');
    it('no exporta cobros, plan ni secretos', () => {
        for (const c of ['stripeCustomerId', 'stripeSubscriptionId', 'premiumCancelaAlFinal', 'iaUsos']) assert.ok(fuente.includes(`'${c}'`), c);
        assert.match(fuente, /limpiarBackup = \(cfg\)/);
        assert.match(fuente, /webhooksSalientes\.secret/);
    });
    it('es de Pro y quita roles peligrosos al importar', () => {
        assert.match(fuente, /exigeProBackup = async/);
        assert.ok((fuente.match(/exigeProBackup\(req, res,/g) || []).length >= 3);
        assert.match(fuente, /quitarRolesPeligrosos\(planos/);
        assert.match(leerArchivo('utils/erroresApi.js'), /'La copia de seguridad es una función Pro\.'/);
    });
});

describe('CAL-0049: cabecera CSP en las páginas', () => {
    it('helmet con política propia y scripts en línea solo donde hacen falta', () => {
        const fuente = leerArchivo('api/server.js');
        assert.match(fuente, /contentSecurityPolicy:\s*\{/);
        assert.match(fuente, /CON_SCRIPT_PROPIO/);
        assert.match(fuente, /objectSrc: \["'none'"\]/);
        assert.match(fuente, /frameAncestors/);
    });
});

describe('CAL-0025: la Guía de comandos sale del catálogo', () => {
    it('sin lista fija en la vista', () => {
        const v = leerArchivo('sokyo-panelFRONTEND/src/components/dashboard/views/TextsView.jsx');
        assert.match(v, /useCatalogo/);
        assert.doesNotMatch(v, /const GUIA = \[/);
    });
});

describe('CAL-0056: las secciones grandes tienen su tira «En esta sección»', () => {
    const vistas = ['MusicaView', 'ReportesView', 'SorteosView', 'EventosView', 'EncuestasView', 'AutoRolView', 'AnunciosView', 'SugerenciasView', 'AnaliticaView'];
    for (const v of vistas) {
        it(v, () => {
            const s = leerArchivo(`sokyo-panelFRONTEND/src/components/dashboard/views/${v}.jsx`);
            assert.ok(/<EnVistazo|<Plegable/.test(s), v);
        });
    }
});
