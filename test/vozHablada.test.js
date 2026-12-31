// 2.9.22: «Bot que habla» (utils/vozHablada.js) y sus bots ayudantes (utils/ayudantesVoz.js, api/routes/voz.js).
// Limpieza del texto, cola, elegir bot libre, lectura solo si quien escribe está en la llamada, cifrado de tokens
// (va y vuelve; otra clave no lo lee), la API nunca devuelve tokens y solo los propietarios añaden o quitan ayudantes.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'secreto-de-prueba-para-los-tests-de-voz-123456';
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { ChannelType, PermissionFlagsBits } = require('discord.js');

const V = require('../utils/vozHablada.js');
const A = require('../utils/ayudantesVoz.js');

const TOKEN = `${Buffer.from('987654321098765432').toString('base64')}.GabcDE.abcdefghijklmnopqrstuvwxyz0123456789AB`;

describe('limpieza del texto', () => {
    const resolver = { usuario: (id) => ({ 1: 'Ana' })[id], rol: () => 'Moderación', canal: () => 'general' };
    const limpiar = (t, o = {}) => V.limpiarTexto(t, { resolver, ...o });
    it('menciones de personas, roles y canales → su nombre', () => {
        assert.strictEqual(limpiar('hola <@1>, <@!1> y <@&2> en <#3>'), 'hola Ana , Ana y Moderación en general');
    });
    it('enlaces → «un enlace» (o «a link» en inglés); [texto](enlace) → el texto', () => {
        assert.strictEqual(limpiar('mira https://youtube.com/watch?v=abc ya'), 'mira un enlace ya');
        assert.strictEqual(limpiar('look www.example.com now', { idioma: 'en' }), 'look a link now');
        assert.strictEqual(limpiar('pulsa [aquí](https://x.com/a) vale'), 'pulsa aquí vale');
    });
    it('emojis (normales, del servidor y :escritos:) fuera; solo emojis = nada que leer', () => {
        assert.strictEqual(limpiar('hola 😀🔥 <:pepe:123456> <a:baile:654321> :smile: ok'), 'hola ok');
        assert.strictEqual(limpiar('😀😀 🇪🇸'), '');
        assert.strictEqual(limpiar('<:pepe:123>'), '');
    });
    it('formato, spoilers, código, citas, fechas y repeticiones', () => {
        assert.strictEqual(limpiar('**hola** ||final de la peli|| ```js\nx()```'), 'hola spoiler código');
        assert.strictEqual(limpiar('> una cita\n# Título'), 'una cita Título');
        assert.strictEqual(limpiar('quedamos <t:1700000000:R>'), 'quedamos');
        assert.strictEqual(limpiar('holaaaaaaa!!!!!'), 'holaaa!');
        assert.strictEqual(limpiar('@everyone a cenar'), 'everyone a cenar');
    });
    it('máximo de caracteres (cortando por una palabra)', () => {
        const t = limpiar('uno dos tres cuatro cinco seis siete ocho', { max: 20 });
        assert.ok(t.length <= 20, t);
        assert.strictEqual(t, 'uno dos tres cuatro');
        assert.ok(limpiar('x'.repeat(5000), { max: 99999 }).length <= 1800);
    });
    it('frase con nombre («Ana dice: …») o sin él, en el idioma de la voz', () => {
        assert.strictEqual(V.frase('Ana', 'hola', { leerNombre: true, idioma: 'es' }), 'Ana dice: hola');
        assert.strictEqual(V.frase('Ana', 'hi', { leerNombre: true, idioma: 'en' }), 'Ana says: hi');
        assert.strictEqual(V.frase('Ana', 'hola', { leerNombre: false, idioma: 'es' }), 'hola');
        assert.strictEqual(V.nombreLegible({ displayName: '✨ Ana ✨', user: { username: 'ana' } }), 'Ana');
        assert.strictEqual(V.nombreLegible({ displayName: '🔥🔥', user: { username: 'ana_99' } }), 'ana 99');
    });
    it('la petición a Lavalink va codificada (ni «?», ni «/», ni «#» rompen nada)', () => {
        const q = V.consultaTts('¿qué? 50% #1 / a&b', V.VOCES.es[0].id);
        assert.ok(q.startsWith(encodeURIComponent('¿qué? 50% #1 / a&b') + '?voice='));
        assert.ok(!/[\s#/&]/.test(q.split('?')[0]));
        assert.match(q, /audio_format=mp3/);
    });
});

describe('la música no puede leer textos con la voz', () => {
    const M = require('../utils/musica.js');
    it('«/play ftts:texto» (y speak:, tts:) no se busca nunca desde la música', async () => {
        for (const q of ['ftts:hola', ' FTTS:hola', 'flowery:hola', 'flowerytts:x', 'speak:hola', 'tts:hola']) assert.ok(M.esConsultaVoz(q), q);
        for (const q of ['despacito', 'https://youtu.be/x', 'artista: canción']) assert.ok(!M.esConsultaVoz(q), q);
        let buscado = false;
        const r = await M.buscarMusica({ search: async () => { buscado = true; return { tracks: [{}] }; } }, 'ftts:insulto', null);
        assert.strictEqual(buscado, false);
        assert.strictEqual(r.tracks.length, 0);
    });
    it('el reproductor de la voz no cuenta como música', () => {
        const voz = { getData: (k) => k === 'sokyoVoz' };
        const musica = { getData: () => undefined };
        assert.strictEqual(M.playerMusica({ lavalink: { getPlayer: () => voz } }, 'g'), undefined);
        assert.strictEqual(M.playerMusica({ lavalink: { getPlayer: () => musica } }, 'g'), musica);
    });
    it('textos en otros alfabetos se recortan para que quepan codificados', () => {
        assert.ok(V.consultaTts('日本語'.repeat(400), 'v').split('?')[0].length <= 1800);
    });
});

describe('ajustes', () => {
    it('lo raro se arregla y los números van dentro de sus límites', () => {
        const c = V.normalizarConfig({ activo: 1, idioma: 'xx', voz: 'no-existe', canales: ['123456', 'abc', '123456'], rolId: 'x', maxCaracteres: 99999, minutosSalir: 0 });
        assert.strictEqual(c.activo, true);
        assert.strictEqual(c.idioma, 'es');
        assert.strictEqual(c.voz, V.VOCES.es[0].id);
        assert.deepStrictEqual(c.canales, ['123456']);
        assert.strictEqual(c.rolId, null);
        assert.strictEqual(c.maxCaracteres, 500);
        assert.strictEqual(c.minutosSalir, 1);
        assert.strictEqual(V.normalizarConfig({ idioma: 'en' }).voz, V.VOCES.en[0].id);
        assert.strictEqual(V.normalizarConfig({}).activo, false);
    });
});

describe('cola', () => {
    it('por orden y con tope', () => {
        const c = new V.ColaVoz(3);
        assert.ok(c.añadir({ texto: 'a' }) && c.añadir({ texto: 'b' }) && c.añadir({ texto: 'c' }));
        assert.strictEqual(c.añadir({ texto: 'd' }), false, 'la cuarta no entra');
        assert.strictEqual(c.size, 3);
        assert.deepStrictEqual([c.siguiente().texto, c.siguiente().texto], ['a', 'b']);
        assert.strictEqual(c.vaciar(), 1);
        assert.strictEqual(c.siguiente(), null);
    });
});

describe('elegir bot libre', () => {
    const v = (id, extra = {}) => ({ id, principal: false, listo: true, enServidor: true, puedeEntrar: true, conMusica: false, musicaCanalId: null, ...extra });
    const P = (extra = {}) => v('principal', { principal: true, ...extra });
    it('si ya hay uno en la llamada, ese', () => {
        assert.deepStrictEqual(V.elegirVoz({ canalId: 'c1', voces: [P(), v('h1')], sesiones: [{ vozId: 'h1', canalId: 'c1' }] }), { vozId: 'h1', motivo: 'ya' });
    });
    it('primero un ayudante libre y el principal al final', () => {
        assert.strictEqual(V.elegirVoz({ canalId: 'c1', voces: [P(), v('h1'), v('h2')], sesiones: [] }).vozId, 'h1');
        assert.strictEqual(V.elegirVoz({ canalId: 'c2', voces: [P(), v('h1'), v('h2')], sesiones: [{ vozId: 'h1', canalId: 'c1' }] }).vozId, 'h2');
        assert.strictEqual(V.elegirVoz({ canalId: 'c3', voces: [P(), v('h1')], sesiones: [{ vozId: 'h1', canalId: 'c1' }] }).vozId, 'principal');
    });
    it('no vale el que no está en el servidor, no está listo o no puede entrar', () => {
        const r = V.elegirVoz({ canalId: 'c1', voces: [P({ puedeEntrar: false }), v('h1', { enServidor: false }), v('h2', { listo: false }), v('h3')], sesiones: [] });
        assert.strictEqual(r.vozId, 'h3');
    });
    it('el principal con música no cuenta: lee un ayudante; si no hay, «musica» o «ocupadas»', () => {
        assert.strictEqual(V.elegirVoz({ canalId: 'c1', voces: [P({ conMusica: true, musicaCanalId: 'c1' }), v('h1')], sesiones: [] }).vozId, 'h1');
        assert.deepStrictEqual(V.elegirVoz({ canalId: 'c1', voces: [P({ conMusica: true, musicaCanalId: 'c1' })], sesiones: [] }), { vozId: null, motivo: 'musica' });
        assert.deepStrictEqual(V.elegirVoz({ canalId: 'c2', voces: [P({ conMusica: true, musicaCanalId: 'c1' })], sesiones: [] }), { vozId: null, motivo: 'ocupadas' });
        assert.deepStrictEqual(V.elegirVoz({ canalId: 'c2', voces: [P(), v('h1')], sesiones: [{ vozId: 'h1', canalId: 'c1' }, { vozId: 'principal', canalId: 'c3' }] }), { vozId: null, motivo: 'ocupadas' });
    });
});

describe('lectura solo si quien escribe está en la llamada', () => {
    const cfg = V.normalizarConfig({ activo: true });
    const canal = { id: 'v1', type: ChannelType.GuildVoice };
    const miembro = (canalId, { roles = [], admin = false, bot = false } = {}) => ({
        user: { bot }, voice: { channelId: canalId }, roles: { cache: new Set(roles) },
        permissions: { has: (p) => admin && p === PermissionFlagsBits.Administrator },
    });
    it('dentro de la llamada sí; fuera, en otra o un bot, no', () => {
        assert.strictEqual(V.motivoNoLeer({ cfg, canal, miembro: miembro('v1') }), null);
        assert.strictEqual(V.motivoNoLeer({ cfg, canal, miembro: miembro(null) }), 'fueraDeLlamada');
        assert.strictEqual(V.motivoNoLeer({ cfg, canal, miembro: miembro('v2') }), 'fueraDeLlamada');
        assert.strictEqual(V.motivoNoLeer({ cfg, canal, miembro: miembro('v1', { bot: true }) }), 'bot');
    });
    it('apagado, canal que no está en la lista, chat normal y rol', () => {
        assert.strictEqual(V.motivoNoLeer({ cfg: { ...cfg, activo: false }, canal, miembro: miembro('v1') }), 'apagado');
        assert.strictEqual(V.motivoNoLeer({ cfg: { ...cfg, canales: ['v9'] }, canal, miembro: miembro('v1') }), 'canal');
        assert.strictEqual(V.motivoNoLeer({ cfg, canal: { id: 't', type: ChannelType.GuildText }, miembro: miembro('t') }), 'noEsVoz');
        const conRol = { ...cfg, rolId: 'r1' };
        assert.strictEqual(V.motivoNoLeer({ cfg: conRol, canal, miembro: miembro('v1') }), 'rol');
        assert.strictEqual(V.motivoNoLeer({ cfg: conRol, canal, miembro: miembro('v1', { roles: ['r1'] }) }), null);
        assert.strictEqual(V.motivoNoLeer({ cfg: conRol, canal, miembro: miembro('v1', { admin: true }) }), null);
    });
    it('alMensaje no hace nada si quien escribe no está en la llamada (ni entra ningún bot)', async () => {
        const msg = { guild: { id: 'g1' }, guildId: 'g1', author: { bot: false, id: 'u1' }, content: 'hola', channel: canal, member: miembro(null) };
        await V.alMensaje(msg, { vozHablada: { activo: true } });
        assert.strictEqual(V._sesiones.size, 0);
    });
});

// ---------------------------------------------------------------------------
// Ayudantes: cifrado, API y permisos (modelo de Mongo falso).
// ---------------------------------------------------------------------------
function modeloFalso() {
    const docs = [];
    const consulta = (lista) => { const q = { sort: () => q, limit: () => q, select: () => q, lean: async () => lista.map((d) => ({ ...d })) }; return q; };
    return {
        docs, creados: 0,
        find() { return consulta(docs); },
        async countDocuments() { return docs.length; },
        async exists(f) { return docs.some((d) => d.botId === f.botId) ? { _id: 1 } : null; },
        async create(d) { this.creados++; const doc = { ...d, creado: new Date() }; docs.push(doc); return { ...doc, toObject: () => ({ ...doc }) }; },
        async deleteOne(f) { const i = docs.findIndex((d) => d.botId === f.botId); if (i >= 0) docs.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    };
}
const clienteFalso = (id = '987654321098765432') => ({
    user: { id, username: 'Voz Uno', displayAvatarURL: () => 'https://cdn/avatar.png' },
    guilds: { cache: new Map([['g1', { id: 'g1' }]]) },
    destroy: async () => {},
});

describe('tokens cifrados', () => {
    it('van y vuelven; con otra clave o tocados no se leen', () => {
        const c = A.cifrar(TOKEN);
        assert.ok(c.startsWith('v1:'));
        assert.ok(!c.includes(TOKEN) && !c.includes(TOKEN.slice(-10)));
        assert.notStrictEqual(A.cifrar(TOKEN), c, 'cada vez con su iv');
        assert.strictEqual(A.descifrar(c), TOKEN);
        assert.strictEqual(A.descifrar(c, 'otro-secreto-distinto'), null);
        const partes = c.split(':'); partes[3] = partes[3].slice(0, -2) + (partes[3].endsWith('AA') ? 'BB' : 'AA');
        assert.strictEqual(A.descifrar(partes.join(':')), null);
        assert.strictEqual(A.descifrar('basura'), null);
    });
    it('el token se limpia y se reconoce su bot', () => {
        assert.strictEqual(A.limpiarToken(`  Bot ${TOKEN} `), TOKEN);
        assert.strictEqual(A.limpiarToken('hola'), null);
        assert.strictEqual(A.idDelToken(TOKEN), '987654321098765432');
        assert.match(A.urlInvitar('987654321098765432', 'g1'), /client_id=987654321098765432.*permissions=3146752.*guild_id=g1/);
    });
});

describe('API de los ayudantes', () => {
    let servidor, url, modelo;
    const quien = { actual: { owner: true, id: 'p1' } };
    before(async () => {
        const SC = require('../models/ServidorConfig.js');
        SC.findOne = () => ({ select: () => ({ lean: async () => null }) }); // sin Mongo
        const app = express();
        app.use(express.json());
        app.use((req, res, next) => { req.staff = quien.actual; next(); });
        const guild = { id: 'g1', channels: { cache: new Map([['900000000000001', { id: '900000000000001', type: 2, name: 'Charla' }]]) }, roles: { cache: new Map() } };
        app.use('/api', require('../api/routes/voz.js')({ client: { user: { id: '111111111111111111', username: 'Sokyo', displayAvatarURL: () => null }, guilds: { cache: new Map([['g1', guild]]) } } }));
        await new Promise((r) => { servidor = app.listen(0, '127.0.0.1', r); });
        url = `http://127.0.0.1:${servidor.address().port}/api`;
    });
    after(() => { servidor?.close(); A._probar({ modelo: null, arrancar: null, principal: null, pedir: null }); });
    const cambios = [];
    const pedirFalso = async (token, ruta, cuerpo) => { cambios.push({ ruta, cuerpo }); return cuerpo.avatar ? { avatar: 'abc123' } : {}; };
    beforeEach(() => { cambios.length = 0; modelo = modeloFalso(); A._probar({ modelo, arrancar: async () => clienteFalso(), principal: { user: { id: '111111111111111111' } }, pedir: pedirFalso }); quien.actual = { owner: true, id: 'p1' }; });
    const pedir = (ruta, metodo = 'GET', cuerpo) => fetch(`${url}${ruta}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined })
        .then(async (r) => ({ status: r.status, texto: await r.text() }));

    it('un propietario lo añade: se guarda cifrado y la respuesta no lleva el token', async () => {
        const r = await pedir('/owner/voces', 'POST', { token: TOKEN });
        assert.strictEqual(r.status, 200, r.texto);
        assert.ok(!r.texto.includes(TOKEN) && !r.texto.includes('tokenCifrado') && !r.texto.includes(TOKEN.slice(0, 30)));
        const j = JSON.parse(r.texto);
        assert.strictEqual(j.ayudante.id, '987654321098765432');
        assert.strictEqual(j.ayudante.ultimos4, TOKEN.slice(-4));
        assert.strictEqual(modelo.docs.length, 1);
        assert.notStrictEqual(modelo.docs[0].tokenCifrado, TOKEN);
        assert.strictEqual(A.descifrar(modelo.docs[0].tokenCifrado), TOKEN);
        // La lista y la sección del servidor tampoco lo llevan.
        for (const ruta of ['/owner/voces', '/config/g1/modulos/voz']) {
            const l = await pedir(ruta);
            assert.strictEqual(l.status, 200, l.texto);
            assert.ok(!l.texto.includes(TOKEN) && !l.texto.includes('tokenCifrado') && !l.texto.includes(modelo.docs[0].tokenCifrado), ruta);
        }
        const sec = JSON.parse((await pedir('/config/g1/modulos/voz')).texto);
        assert.strictEqual(sec.ayudantes[0].enServidor, true);
        assert.strictEqual(sec.config.activo, false);
        assert.match(sec.ayudantes[0].invitar, /guild_id=g1/);
    });
    it('al añadirlo, Sokyo le pone nombre, foto y descripción él solo', async () => {
        const r = JSON.parse((await pedir('/owner/voces', 'POST', { token: TOKEN })).texto);
        assert.strictEqual(r.ayudante.nombre, 'Sokyo Voz 1');
        assert.deepStrictEqual(r.avisos, []);
        assert.match(r.ayudante.avatar, /avatars\/987654321098765432\/abc123\.png/);
        assert.ok(cambios.some((c) => c.ruta === '/users/@me' && c.cuerpo.username === 'Sokyo Voz 1'));
        assert.ok(cambios.some((c) => c.ruta === '/users/@me' && c.cuerpo.avatar?.startsWith('data:image/png;base64,iVBOR')));
        assert.ok(cambios.some((c) => c.ruta === '/applications/@me' && c.cuerpo.description === 'Voz de Sokyo'));
        const l = JSON.parse((await pedir('/owner/voces')).texto);
        assert.deepStrictEqual(l.ayudantes[0].invitaciones.map((i) => [i.guildId, i.dentro]), [['g1', true]]);
        assert.match(l.ayudantes[0].invitaciones[0].url, /guild_id=g1/);
    });
    it('«Sokyo Voz N» elige el primer número libre', () => {
        assert.strictEqual(A.nombreLibre([]), 'Sokyo Voz 1');
        assert.strictEqual(A.nombreLibre(['Sokyo Voz 1', 'Sokyo Voz 3', 'Otro']), 'Sokyo Voz 2');
        assert.strictEqual(A.nombreLibre(['Sokyo Voz 1'], 'Sokyo Voz 4'), 'Sokyo Voz 4', 'el suyo, si está libre');
        assert.strictEqual(A.nombreLibre(['Sokyo Voz 1'], 'Sokyo Voz 1'), 'Sokyo Voz 2');
    });
    it('si Discord no deja cambiar el nombre, se añade igual y lo avisa', async () => {
        A._probar({ pedir: async (token, ruta, cuerpo) => { if (cuerpo.username) throw new Error('Discord 429'); return pedirFalso(token, ruta, cuerpo); } });
        const r = await pedir('/owner/voces', 'POST', { token: TOKEN });
        assert.strictEqual(r.status, 200, r.texto);
        assert.deepStrictEqual(JSON.parse(r.texto).avisos, ['nombre']);
        assert.strictEqual(modelo.docs.length, 1);
        assert.notStrictEqual(modelo.docs[0].nombre, 'Sokyo Voz 1');
    });
    it('quien no es propietario no puede añadir, ver ni quitar ayudantes', async () => {
        quien.actual = { owner: false, id: 'admin1', guilds: ['g1'] };
        assert.strictEqual((await pedir('/owner/voces', 'POST', { token: TOKEN })).status, 403);
        assert.strictEqual(modelo.creados, 0, 'ni lo intenta');
        assert.strictEqual((await pedir('/owner/voces')).status, 403);
        modelo.docs.push({ botId: '987654321098765432', tokenCifrado: A.cifrar(TOKEN) });
        assert.strictEqual((await pedir('/owner/voces/987654321098765432', 'DELETE')).status, 403);
        assert.strictEqual(modelo.docs.length, 1);
        quien.actual = null;
        assert.strictEqual((await pedir('/owner/voces', 'POST', { token: TOKEN })).status, 403);
    });
    it('token raro, el del propio Sokyo, repetido o pasado del máximo: no se guarda', async () => {
        assert.strictEqual((await pedir('/owner/voces', 'POST', { token: 'hola' })).status, 400);
        const propio = `${Buffer.from('111111111111111111').toString('base64')}.GabcDE.abcdefghijklmnopqrstuvwxyz0123456789AB`;
        assert.strictEqual(JSON.parse((await pedir('/owner/voces', 'POST', { token: propio })).texto).codigo, 'principal');
        assert.strictEqual((await pedir('/owner/voces', 'POST', { token: TOKEN })).status, 200);
        assert.strictEqual(JSON.parse((await pedir('/owner/voces', 'POST', { token: TOKEN })).texto).codigo, 'repetido');
        for (let i = 0; i < A.MAX_AYUDANTES; i++) modelo.docs.push({ botId: `5000000000000000${i}`, tokenCifrado: 'x' });
        const otro = `${Buffer.from('222222222222222222').toString('base64')}.GabcDE.abcdefghijklmnopqrstuvwxyz0123456789AB`;
        assert.strictEqual((await pedir('/owner/voces', 'POST', { token: otro })).status, 409);
        assert.strictEqual(modelo.creados, 1);
    });
    it('Discord no acepta el token: error claro y nada guardado', async () => {
        A._probar({ arrancar: async () => { throw new Error('An invalid token was provided.'); } });
        const r = await pedir('/owner/voces', 'POST', { token: TOKEN });
        assert.strictEqual(r.status, 400);
        assert.strictEqual(JSON.parse(r.texto).codigo, 'login');
        assert.strictEqual(modelo.docs.length, 0);
    });
    it('ajustes del servidor: rol nuevo que no existe = error; el guardado que borraron en Discord pasa a «todos»', async () => {
        const SC = require('../models/ServidorConfig.js');
        let guardado = null;
        SC.findOneAndUpdate = async (f, cambio) => { guardado = cambio.$set.vozHablada; return { vozHablada: guardado }; };
        assert.strictEqual((await pedir('/config/g1/modulos/voz', 'PUT', { activo: true, rolId: '999999999' })).status, 400);
        SC.findOne = () => ({ select: () => ({ lean: async () => ({ vozHablada: { activo: true, rolId: '999999999' } }) }) });
        const r = await pedir('/config/g1/modulos/voz', 'PUT', { activo: false, rolId: '999999999', canales: ['900000000000001', '900000000000002'] });
        assert.strictEqual(r.status, 200, r.texto);
        assert.strictEqual(guardado.rolId, null);
        assert.strictEqual(guardado.activo, false);
        assert.deepStrictEqual(guardado.canales, ['900000000000001']);
        SC.findOne = () => ({ select: () => ({ lean: async () => null }) });
    });
    it('un propietario lo quita', async () => {
        await pedir('/owner/voces', 'POST', { token: TOKEN });
        assert.strictEqual((await pedir('/owner/voces/987654321098765432', 'DELETE')).status, 200);
        assert.strictEqual(modelo.docs.length, 0);
        assert.strictEqual((await pedir('/owner/voces/987654321098765432', 'DELETE')).status, 404);
    });
});
