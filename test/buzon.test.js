// 2.9.16: buzón de los propietarios (utils/buzon.js, api/routes/buzon.js). Sin base de datos: un modelo de mentira.
const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
process.env.BUZON_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'buzon-test-'));
const { OWNER_IDS } = require('../utils/propietarios.js');
const B = require('../utils/buzon.js');
const A = require('../utils/accesoSoporte.js');

const DUENO = [...OWNER_IDS][0];
const OTRO = '999999999999999999';

// Modelo en memoria con lo justo que usa utils/buzon.js.
function modeloFalso() {
    const docs = [];
    const consulta = (valor) => {
        const q = { sort: () => q, select: () => q, limit: () => q, lean: () => Promise.resolve(valor) };
        return q;
    };
    const casa = (d, filtro) => Object.entries(filtro || {}).every(([k, v]) => d[k] === v);
    return {
        docs,
        countDocuments: async (f) => docs.filter((d) => casa(d, f)).length,
        create: async (d) => { const x = { _id: String(docs.length + 1).padStart(24, 'a'), leido: false, ...d }; docs.push(x); return x; },
        findOne: (f) => consulta([...docs].reverse().find((d) => casa(d, f)) || null),
        findById: (id) => consulta(docs.find((d) => d._id === id) || null),
        find: () => consulta([]),
        updateOne: async (f, u) => {
            const d = docs.find((x) => x._id === f._id);
            if (!d) return {};
            Object.assign(d, u.$set || {});
            for (const [k, v] of Object.entries(u.$push || {})) d[k] = [...(d[k] || []), ...v.$each];
            return { modifiedCount: 1 };
        },
    };
}

const clienteFalso = (enviados = []) => ({
    commands: new Map([['ayuda', { aliases: ['help'] }]]),
    users: { fetch: async (id) => ({ id, send: async (m) => { enviados.push({ id, ...m }); return { id: String(enviados.length) }; } }) },
});
const mensaje = (o = {}) => {
    const hecho = { reacciones: [], respuestas: [] };
    return Object.assign(hecho, {
        id: '111111111111111111', guild: null, guildId: null, content: 'hola', createdAt: new Date(),
        author: { id: DUENO, username: 'duena', bot: false }, attachments: new Map(),
        react: async (e) => { hecho.reacciones.push(e); }, reply: async (r) => { hecho.respuestas.push(r); },
    }, o);
};

describe('buzón de los propietarios', () => {
    let M;
    beforeEach(() => { M = modeloFalso(); B.usarModelo(M); });
    after(() => fs.rmSync(process.env.BUZON_DIR, { recursive: true, force: true }));

    it('solo guarda lo que manda un propietario por privado', () => {
        const c = clienteFalso();
        assert.strictEqual(B.esParaBuzon(mensaje(), c), true);
        assert.strictEqual(B.esParaBuzon(mensaje({ author: { id: OTRO, bot: false } }), c), false, 'quien no es propietario');
        assert.strictEqual(B.esParaBuzon(mensaje({ guild: {}, guildId: '1' }), c), false, 'en un servidor');
        assert.strictEqual(B.esParaBuzon(mensaje({ author: { id: DUENO, bot: true } }), c), false, 'un bot');
        assert.strictEqual(B.esParaBuzon(mensaje({ content: '!ayuda' }), c), false, 'comando conocido');
        assert.strictEqual(B.esParaBuzon(mensaje({ content: '!help casino' }), c), false, 'alias de comando');
        assert.strictEqual(B.esParaBuzon(mensaje({ content: '!esto no es comando' }), c), true);
    });

    it('reacciona siempre y dice «Recibido» solo con el primero de la tanda', async () => {
        const c = clienteFalso();
        const m1 = mensaje({ id: '1'.repeat(18) });
        const m2 = mensaje({ id: '2'.repeat(18), content: 'otra cosa' });
        await Promise.all([B.alMensaje(m1, c), B.alMensaje(m2, c)]);
        assert.deepStrictEqual(m1.reacciones, [B.REACCION]);
        assert.deepStrictEqual(m2.reacciones, [B.REACCION]);
        assert.strictEqual(m1.respuestas.length, 1);
        assert.strictEqual(m1.respuestas[0].content, B.AVISO_RECIBIDO);
        assert.strictEqual(m2.respuestas.length, 0);
        assert.strictEqual(M.docs.length, 2);
        assert.strictEqual(M.docs[0].autorId, DUENO);
    });

    it('el «Recibido» va por persona: lo pendiente de otro propietario no cuenta', async () => {
        await M.create({ autorId: OTRO, fecha: new Date() });
        const m = mensaje();
        await B.alMensaje(m, clienteFalso());
        assert.strictEqual(m.respuestas[0]?.content, B.AVISO_RECIBIDO);
    });

    it('si no se puede guardar, no sale 📥 y se le pide que lo mande otra vez', async () => {
        M.create = async () => { throw new Error('sin base'); };
        const m = mensaje();
        await assert.rejects(B.alMensaje(m, clienteFalso()));
        assert.deepStrictEqual(m.reacciones, []);
        assert.strictEqual(m.respuestas[0].content, B.AVISO_FALLO);
    });

    it('reenviados y editados: guarda lo del original y el texto corregido', async () => {
        const c = clienteFalso();
        const reenviado = mensaje({ content: '', messageSnapshots: new Map([['1', { content: 'pon el fondo azul', attachments: new Map(), embeds: [] }]]) });
        const doc = await B.alMensaje(reenviado, c);
        assert.strictEqual(doc.texto, '[reenviado] pon el fondo azul');
        const m = mensaje({ id: '5'.repeat(18), content: 'pon el fondo azul' });
        await B.alMensaje(m, c);
        M.docs.at(-1).leido = true;
        const n = await B.alActualizar(mensaje({ id: '5'.repeat(18), content: 'pon el fondo negro', editedTimestamp: Date.now() }), c);
        assert.strictEqual(n, 1);
        const d = M.docs.at(-1);
        assert.strictEqual(d.texto, 'pon el fondo negro');
        assert.strictEqual(d.textoAnterior, 'pon el fondo azul');
        assert.strictEqual(d.leido, false, 'vuelve a quedar pendiente');
        // Si aún no está guardado (la edición llega antes), se reintenta y luego se rinde.
        assert.strictEqual(await B.alActualizar(mensaje({ id: '6'.repeat(18), content: 'x', editedTimestamp: 1 }), c, { esperaMs: 1 }), null);
    });

    it('responder solo escribe a propietarios', async () => {
        const enviados = [];
        const c = clienteFalso(enviados);
        const no = await B.responder(c, { usuarioId: OTRO, texto: 'hola' });
        assert.strictEqual(no.codigo, 403);
        assert.strictEqual(enviados.length, 0);
        // Sin destinatario: al autor del último mensaje, que también debe ser propietario.
        await M.create({ autorId: OTRO, mensajeId: '3'.repeat(18), fecha: new Date() });
        assert.strictEqual((await B.responder(c, { texto: 'hola' })).codigo, 403);
        await M.create({ autorId: DUENO, mensajeId: '4'.repeat(18), fecha: new Date() });
        const si = await B.responder(c, { texto: 'hola', enRespuestaA: '4'.repeat(18) });
        assert.strictEqual(si.codigo, 200);
        assert.strictEqual(enviados[0].id, DUENO);
        assert.strictEqual(enviados[0].reply.messageReference, '4'.repeat(18));
        assert.strictEqual((await B.responder(c, { texto: '   ' })).codigo, 400);
    });

    it('lista los propietarios con su nombre (y sigue si uno no se encuentra)', async () => {
        const c = { users: { fetch: async (id) => (id === DUENO ? { id, username: 'duena', globalName: 'Dueña' } : Promise.reject(new Error('no'))) } };
        const lista = await B.propietarios(c);
        assert.strictEqual(lista.length, OWNER_IDS.size);
        assert.deepStrictEqual(lista.find((p) => p.id === DUENO), { id: DUENO, nombre: 'Dueña', usuario: 'duena', encontrado: true });
        for (const p of lista) assert.ok(OWNER_IDS.has(p.id));
    });

    it('estado: disco de la Pi, lo que ocupa el buzón y pendientes', async () => {
        await M.create({ autorId: DUENO, fecha: new Date() });
        const e = await B.estado();
        assert.ok(e.disco.total > 0 && e.disco.libre >= 0 && e.disco.libre <= e.disco.total);
        assert.strictEqual(typeof e.buzon.ocupa, 'number');
        assert.strictEqual(e.buzon.maximo, 500 * 1024 * 1024);
        assert.strictEqual(e.buzon.maxArchivo, 50 * 1024 * 1024);
        assert.strictEqual(e.pendientes, 1);
    });

    it('un archivo de más de 50 MB no se guarda y se le pide más corto', async () => {
        const m = mensaje({ attachments: new Map([['1', { name: 'video.mp4', contentType: 'video/mp4', size: 60 * 1024 * 1024, url: 'https://cdn.discordapp.com/x' }]]) });
        const doc = await B.alMensaje(m, clienteFalso(), { fetchImpl: () => { throw new Error('no debería bajarlo'); } });
        assert.strictEqual(doc.adjuntos[0].guardado, false);
        assert.strictEqual(doc.adjuntos[0].motivo, 'grande');
        assert.ok(m.respuestas.some((r) => r.content === B.AVISO_GRANDE));
    });

    it('enlaces y GIFs de Tenor o Giphy: se guardan sus URLs y se baja el archivo directo', async () => {
        const tenor = { url: 'https://tenor.com/view/gato-123', data: { type: 'gifv' }, provider: { name: 'Tenor' },
            video: { url: 'https://media.tenor.com/abc/gato.mp4' }, thumbnail: { url: 'https://media.tenor.com/abc/gato.png' } };
        assert.deepStrictEqual(B.archivoDirecto(B.datosEmbed(tenor)), { url: 'https://media.tenor.com/abc/gato.mp4', name: 'gato.mp4', contentType: 'video/mp4', size: 0, redirect: 'error' });
        assert.strictEqual(B.archivoDirecto(B.datosEmbed({ image: { url: 'https://media.giphy.com/media/x/giphy.gif' } })).contentType, 'image/gif');
        // Solo https y solo de Tenor o Giphy: nada de otros servidores ni de la red de casa.
        for (const u of ['http://media.tenor.com/a.mp4', 'https://evil.com/a.mp4', 'https://media.tenor.com.evil.com/a.mp4', 'https://127.0.0.1/a.gif', 'https://media.tenor.com/a.html']) {
            assert.strictEqual(B.archivoDirecto(B.datosEmbed({ video: { url: u } })), null, u);
        }
        assert.deepStrictEqual(B.enlacesDe('mira https://tenor.com/view/x y https://a.com/b'), ['https://tenor.com/view/x', 'https://a.com/b']);
        const pedidas = [];
        const fetchImpl = async (url, o) => { pedidas.push([url, o.redirect]); return { ok: true, status: 200, body: (async function* () { yield Buffer.from('GIF89a'); })() }; };
        const m = mensaje({ content: 'https://tenor.com/view/gato-123', embeds: [tenor] });
        const doc = await B.alMensaje(m, clienteFalso(), { fetchImpl });
        assert.deepStrictEqual(pedidas, [['https://media.tenor.com/abc/gato.mp4', 'error']]);
        assert.strictEqual(doc.enlaces[0], 'https://tenor.com/view/gato-123');
        assert.strictEqual(doc.embeds[0].video, 'https://media.tenor.com/abc/gato.mp4');
        const a = doc.adjuntos[0];
        assert.strictEqual(a.guardado, true);
        assert.strictEqual(a.origen, 'https://media.tenor.com/abc/gato.mp4');
        assert.strictEqual(fs.readFileSync(B.rutaArchivo(a.id), 'utf8'), 'GIF89a');
    });

    it('la descarga no sale de la carpeta', () => {
        const base = path.resolve('/tmp/buzon-prueba');
        const bueno = 'a'.repeat(32);
        assert.strictEqual(B.rutaArchivo(bueno, base), path.join(base, bueno));
        for (const malo of ['../package.json', '..', '.', '', 'a'.repeat(31), `${'a'.repeat(32)}/../x`, '/etc/passwd', `..%2f${'a'.repeat(28)}`, 'A'.repeat(32), null, ['x']]) {
            assert.strictEqual(B.rutaArchivo(malo, base), null, String(malo));
        }
    });

    it('las partes de un mensaje largo miden menos de 2.000 caracteres', () => {
        const largo = `${'palabra '.repeat(900)}\n${'x'.repeat(4500)}\n${'😀'.repeat(1500)}`;
        const p = B.partes(largo);
        assert.ok(p.length > 3);
        for (const t of p) assert.ok(t.length < 2000, `${t.length}`);
        assert.strictEqual(p.join('').replace(/\s/g, ''), largo.replace(/\s/g, ''), 'no se pierde nada');
        assert.deepStrictEqual(B.partes('corto'), ['corto']);
        assert.deepStrictEqual(B.partes(''), []);
    });

    it('con la clave en modo «lectura» no se puede escribir', () => {
        const lectura = { modo: 'lectura' };
        assert.strictEqual(A.permiso(lectura, 'GET', '/soporte/buzon'), null);
        assert.strictEqual(A.permiso(lectura, 'GET', '/soporte/buzon/propietarios'), null);
        assert.strictEqual(A.permiso(lectura, 'POST', '/soporte/buzon/responder').codigo, 403);
        assert.strictEqual(A.permiso(lectura, 'POST', '/soporte/buzon/leidos').codigo, 403);
        assert.strictEqual(A.permiso({ modo: 'completo' }, 'POST', '/soporte/buzon/responder'), null);
        assert.strictEqual(A.permiso({ modo: 'completo' }, 'GET', '/owner/soporte').codigo, 403, 'solo /api/soporte');
        assert.strictEqual(A.permiso(null, 'GET', '/soporte/buzon').codigo, 401);
    });
});
