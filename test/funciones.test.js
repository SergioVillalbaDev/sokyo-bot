// 2.7.27: interruptores de funciones de los propietarios (utils/funciones.js). Estados (activa / solo pruebas /
// apagada), servidores de pruebas, fallo de la BD = todo activo, comando / botón / «!» / ruta bloqueados, nada se
// borra y solo los propietarios los cambian. Y que todo comando y sección del panel esté en una función (o en el núcleo).
const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const F = require('../utils/funciones.js');
const C = require('../utils/catalogo.js');
const { FIJOS: PRUEBAS } = require('../utils/servidorPruebas.js');
const { OWNER_IDS } = require('../utils/propietarios.js');

const RAIZ = path.join(__dirname, '..');
const PRUEBA = PRUEBAS[0];
const NORMAL = '999999999999999999';
const consola = { warn: console.warn };

// Modelo falso: guarda lo que se le pide (para ver que nunca se borra nada).
function modeloFalso(docs = [], { falla = false } = {}) {
    const llamadas = [];
    return {
        llamadas,
        find() { llamadas.push('find'); const q = { select: () => q, lean: async () => { if (falla) throw new Error('BD caída'); return docs; } }; return q; },
        async updateOne(filtro, cambio, op) { llamadas.push(['updateOne', filtro, cambio, op]); return { acknowledged: true }; },
        deleteOne() { llamadas.push('deleteOne'); }, deleteMany() { llamadas.push('deleteMany'); }, findOneAndDelete() { llamadas.push('delete'); },
    };
}
beforeEach(() => { F._probar({ modelo: modeloFalso(), estados: {}, ultimaCarga: Date.now() }); });
after(() => { console.warn = consola.warn; F._probar({ modelo: null, estados: {}, ultimaCarga: 0 }); });

describe('estados de una función', () => {
    it('activa en todas partes por defecto (sin nada guardado)', () => {
        for (const f of F.FUNCIONES) { assert.ok(F.activa(f.id, NORMAL)); assert.ok(F.activa(f.id, PRUEBA)); }
        assert.ok(F.activa('noExiste', NORMAL));
        assert.ok(F.activa(null, NORMAL));
    });
    it('«solo servidores de prueba»: sí en los de pruebas, no en los demás', () => {
        F._probar({ estados: { casino: 'pruebas' } });
        assert.strictEqual(F.activa('casino', PRUEBA), true);
        assert.strictEqual(F.activa('casino', NORMAL), false);
        assert.strictEqual(F.activa('casino', null), false);
        assert.strictEqual(F.activa('cartas', NORMAL), true, 'las demás siguen igual');
    });
    it('«apagada»: en ningún servidor, tampoco en los de pruebas', () => {
        F._probar({ estados: { musica: 'apagada' } });
        assert.strictEqual(F.activa('musica', PRUEBA), false);
        assert.strictEqual(F.activa('musica', NORMAL), false);
        assert.deepStrictEqual(F.pausadasEn(NORMAL).map((p) => p.id), ['musica']);
    });
});

describe('si la BD falla, todo activo (nunca se apaga por error)', () => {
    it('sin ninguna lectura buena: activa aunque hubiera algo en memoria', () => {
        F._probar({ estados: { casino: 'apagada' }, ultimaCarga: 0 });
        assert.ok(F.activa('casino', NORMAL));
    });
    it('una lectura que falla no apaga nada', async () => {
        console.warn = () => {};
        F._probar({ modelo: modeloFalso([], { falla: true }), estados: {}, ultimaCarga: 0 });
        assert.strictEqual(await F.cargar(), false);
        assert.ok(F.activa('casino', NORMAL));
        console.warn = consola.warn;
    });
    it('la BD lleva mucho sin contestar: vuelve a todo activo', () => {
        F._probar({ estados: { casino: 'apagada' }, ultimaCarga: Date.now() - F.CADUCA_MS - 1000 });
        assert.ok(F.activa('casino', NORMAL));
    });
    it('lee lo guardado e ignora lo raro', async () => {
        F._probar({ modelo: modeloFalso([{ funcion: 'casino', estado: 'apagada' }, { funcion: 'cartas', estado: 'raro' }, { funcion: 'inventada', estado: 'apagada' }]), ultimaCarga: 0 });
        assert.strictEqual(await F.cargar(), true);
        assert.strictEqual(F.activa('casino', NORMAL), false);
        assert.strictEqual(F.activa('cartas', NORMAL), true);
    });
});

describe('a qué función pertenece cada cosa', () => {
    it('comandos, también los de dentro de las puertas y los de clic derecho', () => {
        assert.strictEqual(F.deComando('casino'), 'casino');
        assert.strictEqual(F.deComando('petsreset'), 'reiniciarMascotas');
        assert.strictEqual(F.deComando('clear'), 'limpiar');
        assert.strictEqual(F.deComando('Delete from here down'), 'limpiar');
        assert.strictEqual(F.deComando('menu'), null);
    });
    it('botones por prefijo (el más largo gana)', () => {
        assert.strictEqual(F.deCustomId('cas_slots:1'), 'casino');
        assert.strictEqual(F.deCustomId('rmc:ok:1'), 'reiniciarMascotas');
        assert.strictEqual(F.deCustomId('conf_ok:abc'), 'confesiones');
        assert.strictEqual(F.deCustomId('conf_no:abc'), null, 'compartido con las confirmaciones de moderación: no se bloquea');
        assert.strictEqual(F.deCustomId('menu:abrir:1'), null);
        assert.strictEqual(F.deCustomId('close_ticket'), 'tickets');
    });
    it('rutas que guardan (las de leer nunca)', () => {
        assert.strictEqual(F.deRuta('PUT', '/api/config/1/modulos/casino'), 'casino');
        assert.strictEqual(F.deRuta('PUT', '/config/1/modulos/compis/anime'), 'cartas');
        assert.strictEqual(F.deRuta('POST', '/config/1/modulos/compis/reinicio/servidor'), 'reiniciarMascotas');
        assert.strictEqual(F.deRuta('PUT', '/config/1/modulos/compis'), 'mascotas');
        assert.strictEqual(F.deRuta('DELETE', '/api/sorteos/64b000000000000000000000'), 'sorteos');
        assert.strictEqual(F.deRuta('GET', '/api/sorteos'), null);
        assert.strictEqual(F.deRuta('PUT', '/api/owner/funciones/casino'), null, 'lo del propietario nunca se bloquea');
        assert.strictEqual(F.deRuta('POST', '/api/anuncios/presets'), null);
        assert.strictEqual(F.deRuta('POST', '/api/seguridad/1/cierre'), null, 'cerrar el servidor en un raid nunca se pausa');
        assert.strictEqual(F.deRuta('POST', '/api/seguridad/1/verificacion/publicar'), 'verificacion');
    });
    it('cada módulo del catálogo con función, salvo lo básico y las herramientas', () => {
        for (const m of C.MODULOS) {
            if (['basico', 'herramientas'].includes(m.id)) continue;
            assert.ok(F.deModulo(m.id), `módulo «${m.id}» sin función en utils/funciones.js`);
        }
    });
});

describe('todo está asignado (si falla: apunta lo nuevo en utils/funciones.js)', () => {
    it('cada comando «/», de clic derecho y «!» está en una función o en el núcleo', () => {
        const faltan = [];
        for (const f of fs.readdirSync(path.join(RAIZ, 'slash')).filter((x) => x.endsWith('.js'))) {
            const m = require(path.join(RAIZ, 'slash', f));
            const n = m.data?.name;
            if (n && !F.deComando(n) && !F.NUCLEO_COMANDOS.has(n)) faltan.push(`/${n} (slash/${f})`);
        }
        for (const f of fs.readdirSync(path.join(RAIZ, 'comandos')).filter((x) => x.endsWith('.js'))) {
            const n = require(path.join(RAIZ, 'comandos', f)).name;
            if (n && !F.deComando(n) && !F.NUCLEO_COMANDOS.has(n)) faltan.push(`!${n} (comandos/${f})`);
        }
        assert.deepStrictEqual(faltan, []);
    });
    it('cada sección del panel está en una función o en el núcleo', () => {
        const nav = fs.readFileSync(path.join(RAIZ, 'sokyo-panelFRONTEND/src/components/dashboard/navConfig.js'), 'utf8');
        const tabs = [...nav.matchAll(/\{ tab: '([^']+)'/g)].map((m) => m[1]);
        assert.ok(tabs.length > 40);
        const faltan = tabs.filter((tab) => !F.deTab(tab).length && !F.NUCLEO_TABS.has(tab));
        assert.deepStrictEqual(faltan, []);
        // Y al revés: lo que se apunta existe.
        const todas = new Set(tabs);
        for (const f of F.FUNCIONES) for (const tab of f.tabs || []) assert.ok(todas.has(tab), `${f.id}: la sección «${tab}» no existe`);
    });
    it('cada función tiene nombre y frase en los dos idiomas y un grupo que existe', () => {
        const ids = new Set();
        for (const f of F.FUNCIONES) {
            assert.ok(!ids.has(f.id), `id repetido ${f.id}`); ids.add(f.id);
            assert.ok(F.GRUPOS[f.grupo], `${f.id}: grupo ${f.grupo}`);
            assert.ok(f.es && f.en && f.frase?.es && f.frase?.en && f.emoji, f.id);
        }
    });
});

// Interacción falsa de Discord.
function interaccion({ comando = null, customId = null, guildId = NORMAL, userId = '1' } = {}) {
    const i = {
        guildId, user: { id: userId, username: 'ana' }, locale: 'es-ES', replied: false, deferred: false, respuestas: [], customId,
        commandName: comando,
        options: { getSubcommandGroup: () => null, getSubcommand: () => null },
        isChatInputCommand: () => !!comando, isAutocomplete: () => false, isUserContextMenuCommand: () => false, isMessageContextMenuCommand: () => false,
        isButton: () => !!customId, isStringSelectMenu: () => false, isModalSubmit: () => false,
        async reply(p) { this.replied = true; this.respuestas.push(p); },
        async followUp(p) { this.respuestas.push(p); },
    };
    return i;
}

describe('en pausa: comandos, botones, «!» y rutas', () => {
    it('el comando contesta el aviso (solo lo ve quien lo usa) y no se ejecuta', async () => {
        F._probar({ estados: { casino: 'apagada' } });
        const i = interaccion({ comando: 'casino' });
        assert.strictEqual(await F.bloquearInteraccion(i), true);
        assert.strictEqual(i.respuestas.length, 1);
        assert.strictEqual(i.respuestas[0].flags, 64);
        assert.match(i.respuestas[0].content, /pausa|paused/);
        // Activa: no se toca.
        const j = interaccion({ comando: 'cartas' });
        assert.strictEqual(await F.bloquearInteraccion(interaccion({ comando: 'card' })), false);
        assert.strictEqual(j.respuestas.length, 0);
    });
    it('lo de dentro de una puerta (/jugar cofre) también', async () => {
        F._probar({ estados: { cofres: 'apagada' } });
        const i = interaccion({ comando: 'games' });
        i.options = { getSubcommandGroup: () => 'chest', getSubcommand: () => 'open' };
        assert.strictEqual(await F.bloquearInteraccion(i), true);
        const j = interaccion({ comando: 'games' });
        j.options = { getSubcommandGroup: () => 'card', getSubcommand: () => 'open' };
        assert.strictEqual(await F.bloquearInteraccion(j), false);
    });
    it('el botón contesta el aviso; en un servidor de pruebas funciona', async () => {
        F._probar({ estados: { casino: 'pruebas' } });
        assert.strictEqual(await F.bloquearInteraccion(interaccion({ customId: 'cas_slots:1' })), true);
        assert.strictEqual(await F.bloquearInteraccion(interaccion({ customId: 'cas_slots:1', guildId: PRUEBA })), false);
    });
    it('el «!comando» también', async () => {
        F._probar({ estados: { niveles: 'apagada' } });
        const respuestas = [];
        const msg = { guildId: NORMAL, author: { id: '1' }, reply: async (p) => respuestas.push(p) };
        assert.strictEqual(await F.bloquearMensaje(msg, { name: 'level' }, { idioma: 'es' }), true);
        assert.match(respuestas[0].content, /pausa/);
        assert.strictEqual(await F.bloquearMensaje(msg, { name: 'ping' }, null), false);
    });
    it('la ruta que guarda da 423 con un texto claro; leer y otras funciones, no', () => {
        F._probar({ estados: { casino: 'apagada' } });
        const mw = F.middlewareApi();
        const llamar = (method, ruta, body = {}) => {
            let estado = 200; let cuerpo = null; let siguio = false;
            mw({ method, path: ruta, query: {}, body }, { status(s) { estado = s; return this; }, json(j) { cuerpo = j; } }, () => { siguio = true; });
            return { estado, cuerpo, siguio };
        };
        const r = llamar('PUT', '/config/1/modulos/casino');
        assert.strictEqual(r.estado, 423);
        assert.strictEqual(r.cuerpo.codigo, 'funcion-pausada');
        assert.strictEqual(r.cuerpo.funcion, 'casino');
        assert.ok(r.cuerpo.error.length > 20);
        assert.ok(llamar('GET', '/config/1/modulos/casino').siguio);
        assert.ok(llamar('PUT', '/config/1/modulos/bromas').siguio);
        // Solo pruebas: en el de pruebas se puede guardar.
        F._probar({ estados: { casino: 'pruebas' } });
        assert.ok(llamar('PUT', `/config/${PRUEBA}/modulos/casino`).siguio);
        assert.strictEqual(llamar('PUT', `/config/${NORMAL}/modulos/casino`).estado, 423);
    });
    it('con «solo pruebas», el servidor del recurso cuando la petición no lo dice', async () => {
        F._probar({ estados: { sorteos: 'pruebas' } });
        const prueba = async (gid) => {
            let estado = 200; let siguio = false;
            await F.middlewareApi({ resolver: async () => [gid] })({ method: 'PUT', path: '/sorteos/64b000000000000000000000', query: {}, body: {} },
                { status(x) { estado = x; return this; }, json() {} }, () => { siguio = true; });
            return { estado, siguio };
        };
        assert.strictEqual((await prueba(NORMAL)).estado, 423);
        assert.ok((await prueba(PRUEBA)).siguio);
    });
    it('por privado, el servidor que lleva el botón', () => {
        assert.strictEqual(F.servidorDe({ guildId: null, customId: `embudo_inicio:${PRUEBA}` }), PRUEBA);
        assert.strictEqual(F.servidorDe({ guildId: null, customId: `tkpriv_abrir:${NORMAL}` }), NORMAL);
        assert.strictEqual(F.servidorDe({ guildId: '5', customId: 'x' }), '5');
    });
    it('/ayuda, /menu y la lista no la ofrecen, pero el comando sigue registrado (contesta el aviso)', () => {
        const cfg = { guildId: NORMAL, casino: { activo: true } };
        assert.ok(C.modulo('casino').activo(cfg));
        F._probar({ estados: { casino: 'apagada' } });
        assert.strictEqual(C.modulo('casino').activo(cfg), false);
        assert.strictEqual(C.modulo('casino').activoBase(cfg), true, 'lo que eligió el admin no cambia');
        assert.strictEqual(C.comandoActivo('casino', cfg), true, 'sigue registrado en el servidor');
        assert.ok(!C.activos(cfg).some((m) => m.id === 'casino'));
    });
});

describe('cambiar: nada se borra y solo los propietarios', () => {
    it('cambiar guarda estado, motivo, quién y su historial, sin borrar nada', async () => {
        const m = modeloFalso();
        F._probar({ modelo: m });
        await F.cambiar('casino', 'apagada', { motivo: 'falla el bote', porId: '7', porNombre: 'dueño' });
        assert.strictEqual(F.activa('casino', NORMAL), false, 'surte efecto al momento');
        await F.cambiar('casino', 'activa', { porId: '7', porNombre: 'dueño' });
        assert.strictEqual(F.activa('casino', NORMAL), true);
        const ups = m.llamadas.filter((x) => Array.isArray(x));
        assert.strictEqual(ups.length, 2);
        assert.deepStrictEqual(ups[0][1], { funcion: 'casino' });
        assert.strictEqual(ups[0][2].$set.estado, 'apagada');
        assert.strictEqual(ups[0][2].$set.motivo, 'falla el bote');
        assert.strictEqual(ups[0][2].$push.historial.$each[0].porNombre, 'dueño');
        assert.ok(!m.llamadas.some((x) => typeof x === 'string' && x.startsWith('delete')), 'nunca se borra');
        await assert.rejects(() => F.cambiar('casino', 'raro'));
        await assert.rejects(() => F.cambiar('inventada', 'apagada'));
    });
    it('los interruptores solo guardan su estado: no tocan los datos de nadie', () => {
        const src = fs.readFileSync(path.join(RAIZ, 'utils/funciones.js'), 'utf8');
        assert.ok(!/delete(One|Many)|\$unset|findOneAndDelete|dropCollection/.test(src));
        assert.ok(!/ServidorConfig/.test(src), 'no toca la config de los servidores');
    });
    it('las rutas del panel exigen ser propietario', () => {
        const src = fs.readFileSync(path.join(RAIZ, 'api/server.js'), 'utf8');
        assert.match(src, /app\.get\('\/api\/owner\/funciones', exigeOwner/);
        assert.match(src, /app\.put\('\/api\/owner\/funciones\/:id', exigeOwner/);
    });
    it('/propietario funciones: a quien no es propietario le dice que no', async () => {
        const P = require('../slash/propietario.js');
        const noDueno = '42';
        assert.ok(!OWNER_IDS.has(noDueno));
        const i = interaccion({ comando: 'owner', userId: noDueno });
        await P.execute(i);
        assert.match(i.respuestas[0].content, /propietarios|owners/);
        const b = interaccion({ customId: `prop:e:casino:apagada:${noDueno}`, userId: noDueno });
        assert.strictEqual(await P.manejar(b), true);
        assert.match(b.respuestas[0].content, /propietarios|owners/);
    });
});
