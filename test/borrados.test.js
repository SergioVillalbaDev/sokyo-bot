// Registro de mensajes borrados (2.7.25): quién lo escribió y quién lo borró (utils/quienBorro.js), y borrar mensajes
// en bloque con /limpiar y «Borrar desde aquí hacia abajo» (utils/limpiarMensajes.js).
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { Collection, AuditLogEvent } = require('discord.js');
const Q = require('../utils/quienBorro.js');
const L = require('../utils/limpiarMensajes.js');

const ahora = Date.now();
const entrada = (id, { target = 'u1', canal = 'c1', count = 1, hace = 1000, executor = { id: 'mod', username: 'mod' } } = {}) =>
    ({ id, targetId: target, extra: { channel: { id: canal }, count }, createdTimestamp: ahora - hace, executor, executorId: executor.id });
const col = (...es) => new Collection(es.map((e) => [e.id, e]));

describe('quién borró un mensaje (registro de auditoría)', () => {
    beforeEach(() => Q._reiniciar());

    it('una entrada nueva del mismo autor y canal → la borró su ejecutor', () => {
        assert.strictEqual(Q.elegirEntrada(col(entrada('e1')), { autorId: 'u1', canalId: 'c1', ahora })?.id, 'e1');
    });
    it('otro canal u otro autor no cuentan → lo borró su autor', () => {
        assert.strictEqual(Q.elegirEntrada(col(entrada('e1', { canal: 'c2' }), entrada('e2', { target: 'u2' })), { autorId: 'u1', canalId: 'c1', ahora }), null);
    });
    it('una entrada vieja que no habíamos visto no se atribuye (puede ser de otro borrado)', () => {
        assert.strictEqual(Q.elegirEntrada(col(entrada('e1', { hace: 120000, count: 2 })), { autorId: 'u1', canalId: 'c1', ahora }), Q.DUDA, 'no se sabe seguro');
        // …pero si después sube su `count`, esa subida sí es este borrado.
        assert.strictEqual(Q.elegirEntrada(col(entrada('e1', { hace: 120000, count: 3 })), { autorId: 'u1', canalId: 'c1', ahora })?.id, 'e1');
    });
    it('Discord agrupa varios borrados en una entrada: cada subida de `count` es un borrado', () => {
        const e = entrada('e1', { count: 3 });
        const op = { autorId: 'u1', canalId: 'c1', ahora };
        assert.ok(Q.elegirEntrada(col(e), op));
        assert.ok(Q.elegirEntrada(col(e), op));
        assert.ok(Q.elegirEntrada(col(e), op));
        assert.strictEqual(Q.elegirEntrada(col(e), op), null, 'el cuarto borrado lo hizo su autor');
    });
    it('mensaje antiguo sin autor: solo si hay una candidata, y sin gastarla', () => {
        const op = { autorId: null, canalId: 'c1', ahora };
        assert.strictEqual(Q.elegirEntrada(col(entrada('e1'), entrada('e2', { target: 'u2' })), op), Q.DUDA, 'dos candidatas: no se adivina');
        const e = entrada('e3', { target: 'u3' });
        assert.strictEqual(Q.elegirEntrada(col(e), op)?.id, 'e3');
        assert.strictEqual(Q.elegirEntrada(col(e), { autorId: 'u3', canalId: 'c1', ahora })?.id, 'e3', 'sigue libre para el borrado que sí sabe de quién es');
    });
    it('el borrado en bloque no se atribuye al propio bot (sus limpiezas no pasan por aquí)', () => {
        const mio = { id: 'b1', targetId: 'c1', extra: { count: 5 }, createdTimestamp: ahora, executorId: 'yo' };
        const otro = { id: 'b2', targetId: 'c1', extra: { count: 3 }, createdTimestamp: ahora, executorId: 'carl' };
        assert.strictEqual(Q.elegirEntradaBloque(col(mio, otro), { canalId: 'c1', ahora, excluirEjecutor: 'yo' })?.id, 'b2');
    });
    it('sin permiso «Ver registro de auditoría» lo dice y no consulta', async () => {
        let consultado = false;
        const guild = { id: 'g', members: { me: { permissions: { has: () => false } } }, fetchAuditLogs: async () => { consultado = true; } };
        assert.deepStrictEqual(await Q.quienBorro(guild, { autorId: 'u1', canalId: 'c1', esperaMs: 0 }), { tipo: 'sinPermiso' });
        assert.strictEqual(consultado, false);
    });
    it('pide el tipo correcto y devuelve el ejecutor; si Discord falla, no rompe', async () => {
        let tipo = null;
        const guild = { id: 'g2', fetchAuditLogs: async (o) => { tipo = o.type; return { entries: col({ ...entrada('e9'), createdTimestamp: Date.now() }) }; } };
        const r = await Q.quienBorro(guild, { autorId: 'u1', canalId: 'c1', esperaMs: 0 });
        assert.strictEqual(tipo, AuditLogEvent.MessageDelete);
        assert.strictEqual(r.tipo, 'otro');
        assert.strictEqual(r.ejecutor.id, 'mod');
        const roto = { id: 'g3', fetchAuditLogs: async () => { throw Object.assign(new Error('x'), { code: 50013 }); } };
        assert.strictEqual((await Q.quienBorro(roto, { autorId: 'u1', canalId: 'c1', esperaMs: 0 })).tipo, 'sinPermiso');
    });
    it('el nombre sale con su @usuario y su id', () => {
        assert.strictEqual(Q.nombrePersona({ id: '1', username: 'ana', globalName: 'Ana' }), 'Ana (@ana · 1)');
        assert.strictEqual(Q.nombrePersona({ id: '2' }), '<@2> (2)');
    });
});

describe('textos del registro de borrados', () => {
    const { textoBorradoPor } = require('../events/messageDelete.js');
    it('dice quién lo borró, que fue su autor o por qué no se sabe', () => {
        assert.match(textoBorradoPor('es', { tipo: 'otro', ejecutor: { id: '9', username: 'mod' } }, {}), /Borrado por: mod \(@mod · 9\)/);
        assert.match(textoBorradoPor('es', { tipo: 'autor' }, {}), /su propio autor/);
        assert.match(textoBorradoPor('es', { tipo: 'sinPermiso' }, {}), /Ver registro de auditoría/);
        assert.match(textoBorradoPor('es', { tipo: 'desconocido' }, {}), /no se sabe seguro/);
    });
});

// Canal falso con mensajes: id creciente = más nuevo.
function canalCon(mensajes) {
    const borrados = [];
    const canal = {
        id: 'c1', name: 'general', borrados,
        messages: {
            fetch: async ({ limit = 50, before, after } = {}) => {
                let l = [...mensajes].sort((a, b) => Number(b.id) - Number(a.id)); // del más nuevo al más viejo, como Discord
                if (before) l = l.filter((m) => Number(m.id) < Number(before));
                if (after) l = l.filter((m) => Number(m.id) > Number(after)).reverse().slice(0, limit).reverse();
                return new Collection(l.slice(0, limit).map((m) => [m.id, m]));
            },
        },
        bulkDelete: async (ids) => { borrados.push(...ids); return new Collection(ids.map((id) => [id, {}])); },
    };
    return canal;
}
const msg = (id, { autor = 'ana', bot = false, texto = 'hola', dias = 0, fijado = false } = {}) => ({
    id: String(id), content: texto, author: { id: autor, username: autor, bot }, pinned: fijado,
    createdTimestamp: ahora - dias * 86400000, embeds: [], delete: async () => {},
});

describe('/limpiar: borrar mensajes en bloque', () => {
    it('borra los N más recientes de golpe y se salta los fijados', async () => {
        const c = canalCon([msg(1), msg(2), msg(3, { fijado: true }), msg(4), msg(5)]);
        const { mensajes, fijados } = await L.juntar(c, { cantidad: 3 });
        assert.deepStrictEqual(mensajes.map((m) => m.id), ['5', '4', '2']);
        assert.strictEqual(fijados, 1);
        const r = await L.borrar(c, mensajes, { ahora });
        assert.strictEqual(r.borrados, 3);
        assert.deepStrictEqual(c.borrados, ['5', '4', '2']);
        assert.ok(L.esDeLimpieza('5'), 'el registro normal se lo salta');
    });
    it('filtros: de alguien, solo bots o que contengan un texto', async () => {
        const lista = [msg(1, { autor: 'leo' }), msg(2, { autor: 'bot', bot: true }), msg(3, { texto: 'SPAM aquí' }), msg(4)];
        assert.deepStrictEqual((await L.juntar(canalCon(lista), { cantidad: 10, filtros: { usuarioId: 'leo' } })).mensajes.map((m) => m.id), ['1']);
        assert.deepStrictEqual((await L.juntar(canalCon(lista), { cantidad: 10, filtros: { soloBots: true } })).mensajes.map((m) => m.id), ['2']);
        assert.deepStrictEqual((await L.juntar(canalCon(lista), { cantidad: 10, filtros: { texto: 'spam' } })).mensajes.map((m) => m.id), ['3']);
    });
    it('los de más de 14 días no se pueden borrar en bloque: se cuentan y se avisa', async () => {
        const c = canalCon([msg(1, { dias: 20 }), msg(2, { dias: 15 }), msg(3), msg(4)]);
        const { mensajes } = await L.juntar(c, { cantidad: 10 });
        const r = await L.borrar(c, mensajes, { ahora });
        assert.strictEqual(r.borrados, 2);
        assert.strictEqual(r.viejos, 2);
        assert.deepStrictEqual(c.borrados, ['4', '3']);
        assert.match(L.resumen('es', { ...r, fijados: 0 }), /2\*\* no se han podido borrar: tienen más de 14 días/);
    });
    it('«Borrar desde aquí hacia abajo»: ese mensaje y los que vinieron después', async () => {
        const lista = Array.from({ length: 8 }, (_, i) => msg(i + 1));
        const c = canalCon(lista);
        const { mensajes } = await L.juntar(c, { desde: lista[4] });
        assert.deepStrictEqual(mensajes.map((m) => m.id), ['5', '6', '7', '8']);
    });
    it('como mucho 100 de una vez', async () => {
        const lista = Array.from({ length: 250 }, (_, i) => msg(i + 1));
        assert.strictEqual((await L.juntar(canalCon(lista), { cantidad: 500 })).mensajes.length, 100);
        assert.strictEqual((await L.juntar(canalCon(lista), { desde: lista[0] })).mensajes.length, 100);
    });
});
