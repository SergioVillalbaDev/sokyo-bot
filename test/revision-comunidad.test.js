// ============================================================================
// Revisión total, Calidad: Comunidad y moderación (CAL-0016, 0017, 0018, 0030, 0031,
// 0040, 0041, 0042, 0043, 0045, 0046, 0047, 0048, 0058, 0064, 0073). Lo que toca la base
// de datos usa MongoDB local (base propia `sokyo_t_comunidad`, se borra al acabar); si no
// hay MongoDB, esas pruebas se saltan.
// ============================================================================
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const mongoose = require('mongoose');
const { PermissionsBitField } = require('discord.js');

const URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/sokyo_t_comunidad?replicaSet=rs0';
let hayMongo = false;
// Lo que el código apunta en la consola (fallos esperados) no se enseña al pasar las pruebas.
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

const bits = (flags) => new PermissionsBitField(flags);
const fallo = (code) => Object.assign(new Error(`Discord ${code}`), { code });
let n = 0;
const nuevoId = () => `9${String(Date.now()).slice(-9)}${String(++n).padStart(8, '0')}`;

// ---------------------------------------------------------------------------
describe('CAL-0016: «Revocar» y «Deshacer» solo dicen que está hecho si Discord lo quita', () => {
    const Sancion = require('../models/Sancion.js');
    const { revocarSancion } = require('../utils/moderationManager.js');
    const cliente = (gid, unban) => ({ guilds: { cache: new Map([[gid, { id: gid, members: { unban, fetch: async () => null } }]]) } });

    it('si Discord no deja quitar el ban (sin permiso), da error y la sanción sigue activa', async (t) => {
        if (!conMongo(t)) return;
        const gid = nuevoId();
        const s = await Sancion.create({ guildId: gid, usuarioId: 'u1', accion: 'ban', activa: true });
        await assert.rejects(revocarSancion(cliente(gid, async () => { throw fallo(50013); }), s._id, { tag: 'mod' }), /Banear miembros|Ban Members/);
        const otra = await Sancion.findById(s._id);
        assert.strictEqual(otra.revocada, false);
        assert.strictEqual(otra.activa, true);
    });
    it('si ya no estaba baneado (10026), cuenta como hecho', async (t) => {
        if (!conMongo(t)) return;
        const gid = nuevoId();
        const s = await Sancion.create({ guildId: gid, usuarioId: 'u1', accion: 'ban', activa: true });
        await revocarSancion(cliente(gid, async () => { throw fallo(10026); }), s._id, { tag: 'mod' });
        assert.strictEqual((await Sancion.findById(s._id)).revocada, true);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0017: el privado de la sanción no llega si la sanción no se aplica', () => {
    const { aplicarSancion, permisoQueFalta } = require('../utils/moderationManager.js');
    const montar = ({ permisos, ban = async () => {}, timeout = async () => {} }) => {
        const gid = nuevoId();
        const privados = [];
        const usuario = { id: 'u2', username: 'alex', send: async (p) => { privados.push(p); }, displayAvatarURL: () => null };
        const member = { id: 'u2', user: usuario, manageable: true, moderatable: true, kickable: true, bannable: true, roles: { highest: { position: 1 } }, timeout, kick: async () => {} };
        const guild = { id: gid, name: 'Nébula', ownerId: 'dueno', members: { me: { permissions: bits(permisos) }, fetch: async () => member, ban } };
        const client = { user: { id: 'bot' }, guilds: { cache: new Map([[gid, guild]]) }, channels: { fetch: async () => null } };
        return { gid, client, privados };
    };

    it('sin «Banear miembros» no se manda nada y se explica qué falta', async (t) => {
        if (!conMongo(t)) return;
        const { gid, client, privados } = montar({ permisos: [] });
        await assert.rejects(aplicarSancion(client, { guildId: gid, usuarioId: 'u2', tipo: { accion: 'ban', duracionMin: 0 } }), /Banear miembros|Ban Members/);
        assert.strictEqual(privados.length, 0);
    });
    it('si Discord rechaza el ban después del aviso, llega una corrección', async (t) => {
        if (!conMongo(t)) return;
        const { gid, client, privados } = montar({ permisos: ['BanMembers'], ban: async () => { throw fallo(50013); } });
        await assert.rejects(aplicarSancion(client, { guildId: gid, usuarioId: 'u2', tipo: { accion: 'ban', duracionMin: 0 } }));
        assert.strictEqual(privados.length, 2);
        assert.match(privados[1].content, /Ignora el aviso anterior|ignore the previous notice/);
    });
    it('el aislamiento avisa DESPUÉS de ponerlo: si falla, no hay privado', async (t) => {
        if (!conMongo(t)) return;
        const { gid, client, privados } = montar({ permisos: ['ModerateMembers'], timeout: async () => { throw fallo(50013); } });
        await assert.rejects(aplicarSancion(client, { guildId: gid, usuarioId: 'u2', tipo: { accion: 'timeout', duracionMin: 10 } }));
        assert.strictEqual(privados.length, 0);
    });
    it('permisoQueFalta mira permiso y jerarquía de cada acción', () => {
        const g = (p) => ({ members: { me: { permissions: bits(p) } } });
        assert.strictEqual(permisoQueFalta(g([]), null, 'aviso', null), null);
        assert.match(permisoQueFalta(g([]), {}, 'expulsion', 'es'), /Expulsar/);
        assert.match(permisoQueFalta(g(['KickMembers']), { kickable: false }, 'expulsion', 'es'), /jerarqu/);
        assert.strictEqual(permisoQueFalta(g(['ModerateMembers']), { moderatable: true }, 'timeout', null), null);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0018: el autorol no salta la verificación', () => {
    const { autoRolesSinAcceso } = require('../utils/puertaEntrada.js');
    it('con la verificación encendida, el rol de acceso no se da al entrar', () => {
        const cfg = { verificacion: { activo: true, rolVerificadoId: 'acceso' } };
        assert.deepStrictEqual(autoRolesSinAcceso(cfg, ['acceso', 'color']), { dar: ['color'], quitados: ['acceso'] });
    });
    it('con la verificación apagada, el autorol da todo como siempre', () => {
        const cfg = { verificacion: { activo: false, rolVerificadoId: 'acceso' } };
        assert.deepStrictEqual(autoRolesSinAcceso(cfg, ['acceso', 'color']).dar, ['acceso', 'color']);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0030 y CAL-0031: confesiones', () => {
    const conf = require('../utils/confesiones.js');
    it('si el canal de revisión falla, NO se publica: queda sin revisar para el panel', async (t) => {
        if (!conMongo(t)) return;
        const Confesion = require('../models/Confesion.js');
        const gid = nuevoId();
        let publicadas = 0;
        const canalPublico = { id: 'pub', isTextBased: () => true, send: async () => { publicadas++; return { id: 'm' }; } };
        const guild = { id: gid, channels: { cache: new Map([['pub', canalPublico]]) } };
        const ctx = { guildId: gid, guild, user: { id: 'autor' }, client: { guilds: { cache: new Map([[gid, guild]]) } } };
        const cfg = { guildId: gid, confesiones: { activo: true, canalId: 'pub', canalRevisionId: 'borrado' } };
        const r = await conf.enviar(ctx, cfg, 'Esto es una confesión de prueba', 'es');
        assert.match(r, /^📨/);
        assert.strictEqual(publicadas, 0);
        const doc = await Confesion.findOne({ guildId: gid });
        assert.strictEqual(doc.estado, 'pendiente');
    });
    it('escribir en el canal: se borra EN BLOQUE con un mensaje del bot (el registro de auditoría no dice quién)', async () => {
        const llamadas = [];
        const canal = {
            send: async () => ({ id: 'relleno', delete: async () => llamadas.push('borrar-relleno') }),
            bulkDelete: async (ids) => { llamadas.push(['bloque', ...ids]); },
        };
        const msg = { id: 'autor-msg', channel: canal, delete: async () => llamadas.push('suelto') };
        assert.strictEqual(await conf.borrarSinAutor(msg), 'bloque');
        assert.deepStrictEqual(llamadas, [['bloque', 'autor-msg', 'relleno']]);
        assert.strictEqual(conf.esBorradoPorConfesion('relleno'), true); // su borrado tampoco va al registro
    });
    it('si el borrado en bloque falla, se borra suelto (y se quita el mensaje del bot)', async () => {
        const llamadas = [];
        const canal = {
            send: async () => ({ id: 'relleno2', delete: async () => llamadas.push('borrar-relleno') }),
            bulkDelete: async () => { throw fallo(50034); },
        };
        const msg = { id: 'autor-msg2', channel: canal, delete: async () => llamadas.push('suelto') };
        assert.strictEqual(await conf.borrarSinAutor(msg), 'suelto');
        assert.deepStrictEqual(llamadas, ['borrar-relleno', 'suelto']);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0040: sin top.gg configurado, Discord no promete premios por votar', () => {
    const vote = require('../slash/vote.js');
    const { pasoUI } = require('../utils/empezar.js');
    it('/votar no habla de oro ni cofres si los votos no llegan al bot', async (t) => {
        if (!conMongo(t)) return;
        const antes = process.env.TOPGG_WEBHOOK_AUTH;
        delete process.env.TOPGG_WEBHOOK_AUTH;
        try {
            let enviado = null;
            const interaction = { user: { id: 'u3' }, locale: 'es-ES', options: { getBoolean: () => null }, reply: async (p) => { enviado = p; } };
            await vote.execute(interaction, { user: { id: 'bot' } }, { idioma: 'es' });
            const texto = enviado.embeds[0].data.description;
            assert.doesNotMatch(texto, /cofre|🪙/);
            assert.match(texto, /no dan premios/);
        } finally { if (antes !== undefined) process.env.TOPGG_WEBHOOK_AUTH = antes; }
    });
    it('/empezar no manda a votar como atajo si no está configurado', () => {
        const antes = process.env.TOPGG_WEBHOOK_AUTH;
        delete process.env.TOPGG_WEBHOOK_AUTH;
        try {
            assert.doesNotMatch(pasoUI({ id: 'ahorrar', falta: 100 }, 'u', 'es').texto, /votar/);
            process.env.TOPGG_WEBHOOK_AUTH = 'x';
            assert.match(pasoUI({ id: 'ahorrar', falta: 100 }, 'u', 'es').texto, /votar/);
        } finally { if (antes === undefined) delete process.env.TOPGG_WEBHOOK_AUTH; else process.env.TOPGG_WEBHOOK_AUTH = antes; }
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0041: «Repetir sorteo» no vuelve a sacar a quien ya ganó', () => {
    const comunidad = require('../utils/comunidad.js');
    const clienteVacio = { guilds: { cache: new Map() }, channels: { fetch: async () => null }, users: { fetch: async () => null } };
    it('con 2 participantes, repetir saca al otro y después ya no queda nadie', async (t) => {
        if (!conMongo(t)) return;
        const Sorteo = require('../models/Sorteo.js');
        const s = await Sorteo.create({
            guildId: nuevoId(), canalId: 'c', nombre: 'Nitro', premio: 'Nitro', ganadores: 1, activo: false,
            participantes: ['a', 'b'], ganadoresSeleccionados: [{ id: 'a', tag: 'a' }], fechaFin: new Date(),
        });
        assert.strictEqual(comunidad.quedanParaRepetir(s), true);
        const g = await comunidad.finalizarSorteo(clienteVacio, s, { reroll: true });
        assert.deepStrictEqual(g.map((x) => x.id), ['b']);
        const guardado = await Sorteo.findById(s._id);
        assert.deepStrictEqual([...guardado.ganadoresAnteriores], ['a']);
        assert.strictEqual(comunidad.quedanParaRepetir(guardado), false);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0042: crear sorteo o encuesta no dice «Creado» si no sale en Discord', () => {
    let server; let base; let gid;
    before(async () => {
        if (!hayMongo) return;
        gid = nuevoId();
        const canal = { id: 'canal', isTextBased: () => true, send: async () => { throw fallo(50013); } };
        const guild = { id: gid, channels: { cache: new Map([['canal', canal]]) } };
        const client = { guilds: { cache: new Map([[gid, guild]]) }, channels: { fetch: async () => canal }, user: { id: 'bot' } };
        const app = express();
        app.use(express.json());
        require('../api/comunidadRoutes.js')(app, client);
        await new Promise((ok) => { server = app.listen(0, '127.0.0.1', ok); });
        base = `http://127.0.0.1:${server.address().port}`;
    });
    after(() => server && server.close());
    const post = (ruta, cuerpo) => fetch(base + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const manana = () => new Date(Date.now() + 86400000).toISOString();

    it('sorteo: error con el motivo y no queda nada creado', async (t) => {
        if (!conMongo(t)) return;
        const r = await post('/api/sorteos', { guildId: gid, canalId: 'canal', nombre: 'X', premio: 'Y', fechaFin: manana() });
        assert.strictEqual(r.status, 400);
        assert.strictEqual((await r.json()).codigo, 'sin_discord');
        assert.strictEqual(await require('../models/Sorteo.js').countDocuments({ guildId: gid }), 0);
    });
    it('encuesta: igual', async (t) => {
        if (!conMongo(t)) return;
        const r = await post('/api/encuestas', { guildId: gid, canalId: 'canal', pregunta: '¿Sí?', opciones: ['sí', 'no'], fechaFin: manana() });
        assert.strictEqual(r.status, 400);
        assert.strictEqual(await require('../models/Encuesta.js').countDocuments({ guildId: gid }), 0);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0043: presentaciones que se apagan y botones viejos que dejan de valer', () => {
    const { presentacionAbierta, quitarPanelPresentacion } = require('../utils/comunidad.js');
    const pres = { activo: true, canalIntro: 'nuevo' };
    it('el botón solo vale encendidas y en el canal donde están ahora', () => {
        assert.strictEqual(presentacionAbierta(pres, { channelId: 'nuevo' }), true);
        assert.strictEqual(presentacionAbierta(pres, { channelId: 'viejo' }), false);
        assert.strictEqual(presentacionAbierta({ ...pres, activo: false }, { channelId: 'nuevo' }), false);
        assert.strictEqual(presentacionAbierta(pres, { channelId: 'viejo' }, { comprobarCanal: false }), true);
    });
    it('quitar el mensaje «Preséntate» viejo lo borra de Discord', async () => {
        let borrado = false;
        const client = { channels: { fetch: async () => ({ messages: { fetch: async () => ({ delete: async () => { borrado = true; } }) } }) } };
        assert.strictEqual(await quitarPanelPresentacion(client, 'viejo', 'msg'), true);
        assert.strictEqual(borrado, true);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0045: renombrar la sala temporal (2 cada 10 min)', () => {
    const { renombreLibreEn, apuntarRenombre } = require('../utils/vozTemporal.js');
    it('el 3.º renombre en 10 minutos espera y dice cuándo', () => {
        const t0 = 1_000_000_000_000;
        assert.strictEqual(renombreLibreEn('sala', t0), null);
        apuntarRenombre('sala', t0);
        apuntarRenombre('sala', t0 + 60_000);
        assert.strictEqual(renombreLibreEn('sala', t0 + 120_000), t0 + 600_000);
        assert.strictEqual(renombreLibreEn('sala', t0 + 600_001), null); // el primero ya ha salido de la ventana
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0046: emojis inventados en solicitudes y la gota', () => {
    const { esEmojiValido } = require('../utils/embeds.js');
    const { mensajePanel } = require('../utils/solicitudes.js');
    it('solo emojis de verdad o del servidor', () => {
        for (const e of ['📝', '⭐', '👍🏽', '🏳️‍🌈', '<:pepe:123456789012345678>', '<a:baila:123456789012345678>']) assert.ok(esEmojiValido(e), e);
        for (const e of ['hola', ':pepe:', '📝📝', '<:x:1>', '']) assert.ok(!esEmojiValido(e), e);
    });
    it('el mensaje de solicitudes no lleva un emoji que Discord rechazaría', () => {
        const cfg = { solicitudes: { titulo: 'S', formularios: [{ id: 'f1', nombre: 'Staff', emoji: 'hola', abierto: true, preguntas: ['¿?'] }] } };
        const boton = mensajePanel(cfg).components[0].components[0];
        assert.strictEqual(boton.data.emoji, undefined);
        assert.doesNotMatch(mensajePanel(cfg).embeds[0].data.description, /hola/);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0047: anuncios que no salen', () => {
    const { enviarAnunciosPendientes, motivoFalloAnuncio } = require('../utils/scheduler.js');
    it('motivoFalloAnuncio', () => {
        assert.strictEqual(motivoFalloAnuncio(fallo(50013)), 'permisos');
        assert.strictEqual(motivoFalloAnuncio(fallo(50035)), 'contenido');
        assert.strictEqual(motivoFalloAnuncio(new Error('x')), 'otro');
    });
    it('uno de una vez que falla queda «fallido» con su motivo (no «enviado») y no se reintenta solo', async (t) => {
        if (!conMongo(t)) return;
        const A = require('../models/AnuncioProgramado.js');
        const gid = nuevoId();
        const pasado = new Date(Date.now() - 60000);
        const [sinCanal, sinPermiso, bien, semanal] = await A.create([
            { guildId: gid, canalId: 'no-existe', contenido: 'a', fechaEnvio: pasado },
            { guildId: gid, canalId: 'cerrado', contenido: 'b', fechaEnvio: pasado },
            { guildId: gid, canalId: 'abierto', contenido: 'c', fechaEnvio: pasado },
            { guildId: gid, canalId: 'cerrado', contenido: 'd', fechaEnvio: pasado, repetir: 'semanal' },
        ]);
        let enviados = 0;
        const canales = {
            cerrado: { isTextBased: () => true, send: async () => { throw fallo(50013); } },
            abierto: { isTextBased: () => true, send: async () => { enviados++; } },
        };
        const client = { channels: { fetch: async (id) => canales[id] || null } };
        await enviarAnunciosPendientes(client);
        await enviarAnunciosPendientes(client); // la segunda pasada no reintenta los fallidos
        const v = async (d) => A.findById(d._id).lean();
        assert.deepStrictEqual([(await v(sinCanal)).fallido, (await v(sinCanal)).error, (await v(sinCanal)).enviado], [true, 'canal', false]);
        assert.deepStrictEqual([(await v(sinPermiso)).fallido, (await v(sinPermiso)).error], [true, 'permisos']);
        assert.deepStrictEqual([(await v(bien)).enviado, (await v(bien)).fallido], [true, false]);
        const s = await v(semanal);
        assert.strictEqual(s.fallido, false);
        assert.strictEqual(s.error, 'permisos');
        assert.ok(new Date(s.fechaEnvio) > new Date());
        assert.strictEqual(enviados, 1);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0048: el directorio no lista servidores para adultos', () => {
    const pagina = require('../utils/paginaPublica.js');
    it('esParaAdultos: nsfwLevel 1 y 3', () => {
        assert.deepStrictEqual([0, 1, 2, 3].map((nsfwLevel) => pagina.esParaAdultos({ nsfwLevel })), [false, true, false, true]);
    });
    it('datosDirectorio se salta los marcados para adultos', async (t) => {
        if (!conMongo(t)) return;
        const ServidorConfig = require('../models/ServidorConfig.js');
        const normal = nuevoId(); const adultos = nuevoId();
        const pag = (slug) => ({ crecimiento: { pagina: { activo: true, listado: true, slug } } });
        await ServidorConfig.create([{ guildId: normal, ...pag(`normal${normal}`) }, { guildId: adultos, ...pag(`adultos${adultos}`) }]);
        const g = (id, nsfwLevel) => [id, { id, name: id, nsfwLevel, memberCount: 10, description: '', iconURL: () => null }];
        const client = { guilds: { cache: new Map([g(normal, 0), g(adultos, 3)]) } };
        pagina.olvidarDirectorio();
        const lista = await pagina.datosDirectorio(client);
        assert.ok(lista.some((s) => s.slug === `normal${normal}`));
        assert.ok(!lista.some((s) => s.slug === `adultos${adultos}`));
        pagina.olvidarDirectorio();
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0058: dos avisos del mismo voto a la vez solo pagan uno', () => {
    it('procesarVoto en paralelo: uno «ok» y otro «repetido»', async (t) => {
        if (!conMongo(t)) return;
        const votos = require('../utils/votos.js');
        const client = { guilds: { cache: new Map() }, users: { fetch: async () => null } };
        const userId = nuevoId();
        const r = await Promise.all([votos.procesarVoto(client, { userId }), votos.procesarVoto(client, { userId })]);
        assert.deepStrictEqual(r.map((x) => x.estado).sort(), ['ok', 'repetido']);
        assert.strictEqual(await require('../models/Voto.js').countDocuments({ userId }), 1);
    });
});

// ---------------------------------------------------------------------------
describe('CAL-0073: el loro y el motivo de ausente sin enlaces ni palabras prohibidas', () => {
    const { sinEnlaces } = require('../utils/bromas.js');
    const { motivoVisible } = require('../utils/ausente.js');
    const cfg = { automod: { activo: true, palabras: { activo: true, lista: ['tonto'] } } };
    it('quita enlaces e invitaciones', () => {
        assert.strictEqual(sinEnlaces('mira https://x.com/a y discord.gg/abc'), 'mira 🔗 y 🔗');
    });
    it('el motivo con una palabra prohibida no se enseña', () => {
        assert.strictEqual(motivoVisible('qué tonto soy', cfg), '');
        assert.strictEqual(motivoVisible('cenando, vuelvo en www.ejemplo.com', cfg), 'cenando, vuelvo en 🔗');
    });
});
