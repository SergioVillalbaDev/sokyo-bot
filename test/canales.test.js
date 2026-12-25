// ============================================================================
// Tests de "Mover y ordenar" canales (PUT /config/:guildId/canales/orden):
// qué orden se manda a Discord y qué peticiones se rechazan sin tocar nada.
// ============================================================================
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { ChannelType, Collection } = require('discord.js');
const rutasCanales = require('../api/routes/canales.js');

const GUILD = '900000000000000001';
// rawPosition como la da Discord: la voz cuenta aparte, así que se "mezcla" con el texto.
const canal = (id, type, parentId, rawPosition) => ({
    id, type, parentId, rawPosition, name: id, permissionOverwrites: { cache: new Collection() },
});
const canales = [
    canal('c-info', ChannelType.GuildCategory, null, 0),
    canal('c-comunidad', ChannelType.GuildCategory, null, 1),
    canal('t-normas', ChannelType.GuildText, 'c-info', 0),
    canal('v-charla', ChannelType.GuildVoice, 'c-comunidad', 0),
    canal('t-general', ChannelType.GuildText, 'c-comunidad', 1),
    canal('m-clips', ChannelType.GuildMedia, 'c-comunidad', 2), // tipo que el panel no edita ('otro')
    canal('f-ayuda', ChannelType.GuildForum, null, 0),
    canal('hilo', ChannelType.PublicThread, 't-general', 0), // los hilos no se ordenan
];
let llamadas = [];
const guild = {
    id: '900000000000000001',
    roles: { cache: new Collection() },
    members: { cache: new Collection() },
    channels: {
        cache: new Collection(canales.map((c) => [c.id, c])),
        setPositions: async (posiciones) => { llamadas.push(posiciones); },
    },
};
const client = { guilds: { cache: new Map([[GUILD, guild]]) } };

let servidor;
let base;
const arrancar = (opciones) => new Promise((resolve) => {
    const app = express();
    app.use(express.json());
    app.use('/api', rutasCanales({ client, ...opciones }));
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const ordenar = (cuerpo, guildId = GUILD, url = base) => fetch(`${url}/api/config/${guildId}/canales/orden`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
});

describe('ordenar canales y categorías', () => {
    before(async () => {
        servidor = await arrancar();
        base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(() => servidor.close());
    // La ruta apunta en memoria la categoría nueva de lo que mueve: cada prueba parte del servidor de arriba.
    const inicial = canales.map((c) => [c, c.parentId]);
    beforeEach(() => { llamadas = []; for (const [c, p] of inicial) c.parentId = p; });

    it('la estructura sale como la enseña Discord: texto primero y la voz debajo', async () => {
        const r = await fetch(`${base}/api/config/${GUILD}/canales/estructura`);
        const { categorias, sinCategoria } = await r.json();
        assert.deepStrictEqual(categorias.map((c) => [c.id, c.canales.map((x) => x.id)]), [
            ['c-info', ['t-normas']],
            ['c-comunidad', ['t-general', 'm-clips', 'v-charla']],
        ]);
        assert.deepStrictEqual(sinCategoria.map((c) => c.id), ['f-ayuda']);
        assert.strictEqual(categorias[1].canales[1].tipo, 'otro');
    });

    it('sin cambios no llama a Discord', async () => {
        const r = await ordenar({
            categorias: ['c-info', 'c-comunidad'],
            canales: [
                { id: 'f-ayuda', categoriaId: null },
                { id: 't-normas', categoriaId: 'c-info' },
                { id: 't-general', categoriaId: 'c-comunidad' },
                { id: 'm-clips', categoriaId: 'c-comunidad' },
                { id: 'v-charla', categoriaId: 'c-comunidad' },
            ],
        });
        assert.strictEqual(r.status, 200);
        assert.strictEqual((await r.json()).sinCambios, true);
        assert.deepStrictEqual(llamadas, []);
    });

    it('cambiar el orden de las categorías solo manda las categorías', async () => {
        const r = await ordenar({
            categorias: ['c-comunidad', 'c-info'],
            canales: [
                { id: 'f-ayuda', categoriaId: null },
                { id: 't-general', categoriaId: 'c-comunidad' },
                { id: 'm-clips', categoriaId: 'c-comunidad' },
                { id: 'v-charla', categoriaId: 'c-comunidad' },
                { id: 't-normas', categoriaId: 'c-info' },
            ],
        });
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual(llamadas, [[
            { channel: 'c-comunidad', position: 0 },
            { channel: 'c-info', position: 1 },
        ]]);
    });

    it('mover un canal de categoría manda solo esa categoría, contando por categoría', async () => {
        const r = await ordenar({
            categorias: ['c-info', 'c-comunidad'],
            canales: [
                { id: 'f-ayuda', categoriaId: null },
                { id: 't-normas', categoriaId: 'c-info' },
                { id: 't-general', categoriaId: 'c-info' },
                { id: 'm-clips', categoriaId: 'c-comunidad' },
                { id: 'v-charla', categoriaId: 'c-comunidad' },
            ],
        });
        assert.strictEqual(r.status, 200);
        // c-comunidad solo pierde un canal (el resto sigue igual): no se toca.
        assert.deepStrictEqual(llamadas, [[
            { channel: 't-normas', position: 0 },
            { channel: 't-general', position: 1, parent: 'c-info', lockPermissions: false },
        ]]);
    });

    it('reordenar dentro de una categoría manda todos sus canales, sin cambiar su categoría', async () => {
        const r = await ordenar({
            categorias: ['c-info', 'c-comunidad'],
            canales: [
                { id: 'f-ayuda', categoriaId: null },
                { id: 't-normas', categoriaId: 'c-info' },
                { id: 'm-clips', categoriaId: 'c-comunidad' },
                { id: 't-general', categoriaId: 'c-comunidad' },
                { id: 'v-charla', categoriaId: 'c-comunidad' },
            ],
        });
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual(llamadas, [[
            { channel: 'm-clips', position: 0 },
            { channel: 't-general', position: 1 },
            { channel: 'v-charla', position: 2 },
        ]]);
    });

    it('rechaza categorías repetidas o que no son categorías', async () => {
        for (const categorias of [['c-info', 'c-info'], ['t-general']]) {
            const r = await ordenar({ categorias, canales: [] });
            assert.strictEqual(r.status, 400, JSON.stringify(categorias));
        }
        assert.deepStrictEqual(llamadas, []);
    });

    it('rechaza canales repetidos, categorías o tipos que no se ordenan', async () => {
        const malos = [
            [{ id: 't-general' }, { id: 't-general' }],
            [{ id: 'c-info' }],
            [{ id: 'hilo' }],
            [{ id: 't-general', categoriaId: 't-normas' }],
        ];
        for (const lista of malos) {
            const r = await ordenar({ categorias: [], canales: lista });
            assert.strictEqual(r.status, 400, JSON.stringify(lista));
        }
        assert.deepStrictEqual(llamadas, []);
    });

    it('lo que ya no existe en Discord (sala temporal cerrada, ticket borrado…) se salta y se guarda el resto', async () => {
        const r = await ordenar({
            categorias: ['c-info', 'c-comunidad', 'cat-borrada'],
            canales: [
                { id: 'f-ayuda', categoriaId: null },
                { id: 't-normas', categoriaId: 'c-info' },
                { id: 't-general', categoriaId: 'c-info' },
                { id: 'sala-temporal-cerrada', categoriaId: 'c-comunidad' },
                { id: 'm-clips', categoriaId: 'c-comunidad' },
                { id: 'v-charla', categoriaId: 'c-comunidad' },
                { id: 'f-ayuda-2', categoriaId: 'cat-borrada' },
            ],
        });
        assert.strictEqual(r.status, 200);
        const cuerpo = await r.json();
        assert.strictEqual(cuerpo.success, true);
        assert.strictEqual(cuerpo.ignorados, 3);
        assert.deepStrictEqual(llamadas, [[
            { channel: 't-normas', position: 0 },
            { channel: 't-general', position: 1, parent: 'c-info', lockPermissions: false },
        ]]);
    });

    it('un canal existente movido a una categoría que ya no existe se queda donde estaba', async () => {
        const r = await ordenar({ categorias: [], canales: [{ id: 't-general', categoriaId: 'no-existe' }] });
        assert.strictEqual(r.status, 200);
        assert.strictEqual((await r.json()).ignorados, 1);
        assert.deepStrictEqual(llamadas, []);
    });

    it('sin cuerpo JSON no rompe: no hay nada que mover', async () => {
        const r = await fetch(`${base}/api/config/${GUILD}/canales/orden`, { method: 'PUT' });
        assert.strictEqual(r.status, 200);
        assert.deepStrictEqual(llamadas, []);
    });

    it('servidor desconocido: 404', async () => {
        const r = await ordenar({ categorias: [], canales: [] }, '1');
        assert.strictEqual(r.status, 404);
    });

    it('sin el área "config" no se puede reordenar', async () => {
        const s = await arrancar({ exigeArea: () => (req, res) => res.status(403).json({ error: 'Sin acceso' }) });
        const r = await ordenar({ categorias: ['c-info'], canales: [] }, GUILD, `http://127.0.0.1:${s.address().port}`);
        s.close();
        assert.strictEqual(r.status, 403);
        assert.deepStrictEqual(llamadas, []);
    });
});

// Guardar una categoría desde el panel: antes se mandaban a Discord dos cambios
// (nombre + permisos) aunque no cambiara nada, y con su límite de 2 cambios de
// nombre cada 10 minutos el panel se quedaba en «Guardando…».
describe('guardar una categoría', () => {
    const { PermissionsBitField } = require('discord.js');
    let ediciones = [];
    let lento = false;
    const categoria = {
        id: 'c-edit', type: ChannelType.GuildCategory, parentId: null, rawPosition: 9, position: 9, name: 'Soporte',
        permissionOverwrites: { cache: new Collection([['rol-staff', { id: 'rol-staff', type: 0, allow: new PermissionsBitField(['ViewChannel']), deny: new PermissionsBitField([]) }]]) },
        edit(cambios) {
            ediciones.push(cambios);
            if (cambios.name) this.name = cambios.name;
            return lento ? new Promise((r) => setTimeout(() => r(this), 1500)) : Promise.resolve(this);
        },
    };
    let s; let url;
    const guardar = (cuerpo) => fetch(`${url}/api/config/${GUILD}/canales/categorias/c-edit`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
    const permisos = (allow) => [{ id: 'rol-staff', allow, deny: [] }];

    before(async () => {
        guild.channels.cache.set('c-edit', categoria);
        process.env.CANALES_ESPERA_MS = '200';
        s = await arrancar();
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => { s.close(); guild.channels.cache.delete('c-edit'); delete process.env.CANALES_ESPERA_MS; });
    beforeEach(() => { ediciones = []; lento = false; });

    it('sin cambios no se manda nada a Discord', async () => {
        const r = await guardar({ nombre: 'Soporte', overwrites: permisos(['ViewChannel']) });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.success, true);
        assert.deepStrictEqual(ediciones, []);
    });

    it('cambiar solo los permisos es una sola petición y sin tocar el nombre', async () => {
        const r = await guardar({ nombre: 'Soporte', overwrites: permisos(['ViewChannel', 'SendMessages']) });
        assert.strictEqual(r.success, true);
        assert.strictEqual(ediciones.length, 1);
        assert.strictEqual(ediciones[0].name, undefined);
        assert.ok(Array.isArray(ediciones[0].permissionOverwrites));
    });

    it('el tercer cambio de nombre en 10 minutos no se manda: se avisa con el tiempo que falta', async () => {
        await guardar({ nombre: 'Soporte 1' });
        await guardar({ nombre: 'Soporte 2' });
        assert.strictEqual(ediciones.filter((e) => e.name).length, 2);
        const r = await guardar({ nombre: 'Soporte 3' });
        assert.strictEqual(r.success, true);
        assert.strictEqual(r.aviso, 'limite_nombre');
        assert.strictEqual(r.minutos, 10);
        assert.strictEqual(ediciones.length, 2, 'Discord no recibe el tercer nombre');
    });

    it('si Discord retiene el cambio, el panel recibe respuesta enseguida (en cola)', async () => {
        lento = true;
        const inicio = Date.now();
        const r = await guardar({ overwrites: permisos(['ViewChannel', 'AttachFiles']) });
        assert.ok(Date.now() - inicio < 1200, 'no espera a Discord');
        assert.strictEqual(r.success, true);
        assert.strictEqual(r.aviso, 'en_cola');
        assert.strictEqual(ediciones.length, 1);
    });
});

// Discord rechaza el orden entero si el bot no puede tocar uno solo de los
// canales. Antes el panel solo decía «no se pudo»: ahora se comprueba antes y
// se dice cuáles, y los errores de Discord llegan con un código claro.
describe('ordenar: permisos del bot y errores de Discord', () => {
    const { PermissionsBitField } = require('discord.js');
    const conPermisos = (flags) => ({ has: (pedidos) => new PermissionsBitField(flags).has(pedidos) });
    const todo = ['ViewChannel', 'ManageChannels'];
    let permisosServidor = todo;
    let fallo = null;
    let lento = false;
    let posiciones = [];
    const yo = { id: 'bot', permissions: { has: (f) => new PermissionsBitField(permisosServidor).has(f) } };
    const mk = (id, type, parentId, rawPosition, flags = todo) => ({
        id, type, parentId, rawPosition, name: id, permissionOverwrites: { cache: new Collection() },
        permissionsFor: (quien) => (quien === yo ? conPermisos(flags) : null),
    });
    const lista = [
        mk('cat-a', ChannelType.GuildCategory, null, 0),
        mk('cat-b', ChannelType.GuildCategory, null, 1),
        mk('cat-staff', ChannelType.GuildCategory, null, 2, ['ViewChannel']),
        mk('a1', ChannelType.GuildText, 'cat-a', 0),
        mk('a2', ChannelType.GuildText, 'cat-a', 1),
        mk('b1', ChannelType.GuildText, 'cat-b', 0),
        mk('privado', ChannelType.GuildText, 'cat-b', 1, []),
    ];
    const g = {
        id: '900000000000000002',
        roles: { cache: new Collection() },
        members: { cache: new Collection(), me: yo },
        channels: {
            cache: new Collection(lista.map((c) => [c.id, c])),
            setPositions: (p) => {
                posiciones.push(p);
                if (fallo) return Promise.reject(fallo);
                return lento ? new Promise((r) => setTimeout(r, 1500)) : Promise.resolve();
            },
        },
    };
    const cli = { guilds: { cache: new Map([[g.id, g]]) } };
    let s; let url;
    const pedir = (cuerpo) => fetch(`${url}/api/config/${g.id}/canales/orden`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
    // Mueve a2 encima de a1 (solo cambia cat-a); el resto, como está.
    const subirA2 = {
        categorias: ['cat-a', 'cat-b', 'cat-staff'],
        canales: [
            { id: 'a2', categoriaId: 'cat-a' }, { id: 'a1', categoriaId: 'cat-a' },
            { id: 'b1', categoriaId: 'cat-b' }, { id: 'privado', categoriaId: 'cat-b' },
        ],
    };

    before(async () => {
        process.env.CANALES_ESPERA_MS = '200';
        const app = express();
        app.use(express.json());
        app.use('/api', rutasCanales({ client: cli }));
        s = await new Promise((resolve) => { const srv = app.listen(0, '127.0.0.1', () => resolve(srv)); });
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => { s.close(); delete process.env.CANALES_ESPERA_MS; });
    beforeEach(() => { posiciones = []; fallo = null; lento = false; permisosServidor = todo; });

    it('un canal privado de OTRA categoría ya no impide ordenar', async () => {
        const r = await pedir(subirA2);
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.success, true);
        assert.deepStrictEqual(posiciones, [[{ channel: 'a2', position: 0 }, { channel: 'a1', position: 1 }]]);
    });

    it('si se mueve algo que el bot no puede tocar, guarda el resto y dice cuál se queda sin mover', async () => {
        const r = await pedir({
            categorias: ['cat-a', 'cat-b', 'cat-staff'],
            canales: [
                { id: 'a1', categoriaId: 'cat-a' }, { id: 'a2', categoriaId: 'cat-a' },
                { id: 'privado', categoriaId: 'cat-b' }, { id: 'b1', categoriaId: 'cat-b' },
            ],
        });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.success, true);
        assert.deepStrictEqual(r.noMovidos, ['privado']);
        assert.deepStrictEqual(posiciones, [[{ channel: 'b1', position: 1 }]], 'el privado no va en la petición');
    });

    it('la categoría de destino también tiene que poder gestionarla', async () => {
        const r = await pedir({
            categorias: ['cat-a', 'cat-b', 'cat-staff'],
            canales: [
                { id: 'a1', categoriaId: 'cat-a' },
                { id: 'b1', categoriaId: 'cat-b' }, { id: 'privado', categoriaId: 'cat-b' },
                { id: 'a2', categoriaId: 'cat-staff' },
            ],
        });
        assert.strictEqual(r.status, 403);
        assert.deepStrictEqual(r.canales, ['a2 → cat-staff'], 'dice qué canal no se mueve y a qué categoría');
        assert.deepStrictEqual(posiciones, []);
    });

    it('sin «Gestionar canales» en el servidor lo dice tal cual', async () => {
        permisosServidor = ['ViewChannel'];
        const r = await pedir(subirA2);
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'sin_permiso_servidor');
        assert.deepStrictEqual(posiciones, []);
    });

    it('los errores de Discord llegan al panel con un código claro', async () => {
        fallo = Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 });
        let r = await pedir(subirA2);
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'sin_permiso');

        fallo = Object.assign(new Error('Invalid Form Body\n0.position[NUMBER_TYPE_COERCE]'), { code: 50035, status: 400 });
        r = await pedir(subirA2);
        assert.strictEqual(r.status, 502);
        assert.strictEqual(r.codigo, 'discord');
        assert.match(r.detalle, /Invalid Form Body/);

        fallo = new Error('red caída');
        r = await pedir(subirA2);
        assert.strictEqual(r.status, 500);
        assert.strictEqual(r.codigo, 'error');
    });

    it('si Discord retiene el orden, el panel recibe respuesta enseguida (en cola)', async () => {
        lento = true;
        const inicio = Date.now();
        const r = await pedir(subirA2);
        assert.ok(Date.now() - inicio < 1200, 'no espera a Discord');
        assert.strictEqual(r.success, true);
        assert.strictEqual(r.aviso, 'en_cola');
    });
});

// Crear un canal: antes cualquier fallo salía en el panel como «comprueba que el
// bot tiene permiso para gestionar canales». Los de anuncios fallaban siempre en
// servidores sin la Comunidad activada, y además se les mandaba un modo lento que
// Discord no admite en ese tipo.
describe('crear canales', () => {
    const { PermissionsBitField } = require('discord.js');
    let creados = [];
    let fallo = null;
    let permisosBot = ['ManageChannels', 'ViewChannel', 'SendMessages'];
    const yo = { id: 'bot', permissions: { has: (p) => new PermissionsBitField(permisosBot).has(p) } };
    const cat = {
        id: 'cat-x', type: ChannelType.GuildCategory, parentId: null, rawPosition: 0, position: 0, name: 'Info',
        permissionOverwrites: { cache: new Collection() }, permissionsFor: () => new PermissionsBitField(permisosBot),
    };
    const g = {
        id: '900000000000000003', features: [],
        roles: { cache: new Collection() },
        members: { cache: new Collection(), me: yo },
        channels: {
            cache: new Collection([[cat.id, cat]]),
            create: async (opciones) => {
                if (fallo) throw fallo;
                creados.push(opciones);
                return { id: 'nuevo', type: opciones.type, parentId: opciones.parent || null, name: opciones.name, position: 0, permissionOverwrites: { cache: new Collection() } };
            },
        },
    };
    const cli = { guilds: { cache: new Map([[g.id, g]]) } };
    let s; let url;
    const crear = (cuerpo) => fetch(`${url}/api/config/${g.id}/canales`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

    before(async () => {
        const app = express();
        app.use(express.json());
        app.use('/api', rutasCanales({ client: cli }));
        s = await new Promise((resolve) => { const srv = app.listen(0, '127.0.0.1', () => resolve(srv)); });
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => s.close());
    beforeEach(() => { creados = []; fallo = null; g.features = []; permisosBot = ['ManageChannels', 'ViewChannel', 'SendMessages']; });

    it('anuncios sin la Comunidad activada: lo dice claro y no llama a Discord', async () => {
        const r = await crear({ tipo: 'anuncios', nombre: 'novedades', slowmode: 0 });
        assert.strictEqual(r.status, 400);
        assert.strictEqual(r.codigo, 'requiere_comunidad');
        assert.deepStrictEqual(creados, []);
    });

    it('anuncios con la Comunidad: se crea sin modo lento', async () => {
        g.features = ['COMMUNITY'];
        const r = await crear({ tipo: 'anuncios', nombre: 'novedades', categoriaId: 'cat-x', topic: 'Lo nuevo', nsfw: false, slowmode: 0 });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(creados.length, 1);
        assert.strictEqual(creados[0].type, ChannelType.GuildAnnouncement);
        assert.strictEqual(creados[0].rateLimitPerUser, undefined);
        assert.strictEqual(creados[0].topic, 'Lo nuevo');
    });

    it('un canal de texto sí lleva su modo lento', async () => {
        await crear({ tipo: 'texto', nombre: 'general', slowmode: 5 });
        assert.strictEqual(creados[0].rateLimitPerUser, 5);
    });

    it('sin «Gestionar canales» lo dice tal cual', async () => {
        permisosBot = ['ViewChannel'];
        const r = await crear({ tipo: 'texto', nombre: 'general' });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'sin_permiso_servidor');
        assert.deepStrictEqual(creados, []);
    });

    it('dar un permiso que el bot no tiene: dice cuáles', async () => {
        const r = await crear({ tipo: 'texto', nombre: 'staff', overwrites: [{ id: 'rol', allow: ['SendMessages', 'MentionEveryone'], deny: ['PinMessages'] }] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'permisos_bot');
        assert.deepStrictEqual(r.permisos.sort(), ['MentionEveryone', 'PinMessages']);
        assert.deepStrictEqual(creados, []);
    });

    it('los errores de Discord llegan con su código (no siempre «permisos»)', async () => {
        fallo = Object.assign(new Error('Maximum number of guild channels reached (500)'), { code: 30013, status: 400 });
        let r = await crear({ tipo: 'texto', nombre: 'uno-mas' });
        assert.strictEqual(r.codigo, 'max_canales');
        fallo = Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 });
        r = await crear({ tipo: 'texto', nombre: 'uno-mas' });
        assert.strictEqual(r.codigo, 'sin_permiso');
    });

    it('la estructura dice si hay Comunidad y qué permisos puede dar el bot', async () => {
        const r = await fetch(`${url}/api/config/${g.id}/canales/estructura`).then((x) => x.json());
        assert.strictEqual(r.comunidad, false);
        assert.deepStrictEqual(r.permisosBot.sort(), ['ManageChannels', 'SendMessages', 'ViewChannel']);
    });

    it('el catálogo de permisos por canal trae todos los de Discord que tienen sentido en un canal', async () => {
        const catalogo = await fetch(`${url}/api/servidor/permisos-canal`).then((x) => x.json());
        const todos = catalogo.flatMap((gr) => gr.permisos);
        for (const f of ['PinMessages', 'BypassSlowmode', 'SendVoiceMessages', 'UseSoundboard', 'SetVoiceChannelStatus', 'ManageThreads', 'CreatePrivateThreads', 'ManageWebhooks']) {
            assert.ok(todos.includes(f), f);
        }
        assert.ok(!todos.includes('BanMembers'), 'banear no es un permiso de canal');
    });
});

// 1.9.11: cada permiso va con su tipo (rol/miembro). Sin tipo, discord.js lo deduce de
// su caché y, si la persona no está (lo normal tras reiniciar), guardar fallaba con
// «not a cached User or Role». El modo avanzado del panel edita también los de miembro.
describe('permisos de miembros al guardar (modo simple y avanzado)', () => {
    const { PermissionsBitField } = require('discord.js');
    let ediciones = [];
    const ow = (id, type, allow) => [id, { id, type, allow: new PermissionsBitField(allow), deny: new PermissionsBitField([]) }];
    const categoria = {
        id: 'c-tickets', type: ChannelType.GuildCategory, parentId: null, rawPosition: 12, position: 12, name: 'Tickets',
        permissionOverwrites: { cache: new Collection([ow('rol-staff', 0, ['ViewChannel']), ow('u-ticket', 1, ['ViewChannel', 'SendMessages'])]) },
        edit(cambios) { ediciones.push(cambios); return Promise.resolve(this); },
    };
    let s; let url;
    const guardar = (cuerpo) => fetch(`${url}/api/config/${GUILD}/canales/categorias/c-tickets`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
    const enviado = () => ediciones.at(-1).permissionOverwrites;

    before(async () => {
        guild.channels.cache.set('c-tickets', categoria);
        s = await arrancar();
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => { s.close(); guild.channels.cache.delete('c-tickets'); });
    beforeEach(() => { ediciones = []; });

    it('modo simple: se mandan los de rol con su tipo y el del miembro se conserva (con tipo 1)', async () => {
        const r = await guardar({ overwrites: [{ id: 'rol-staff', tipo: 'rol', allow: ['ViewChannel', 'SendMessages'], deny: [] }] });
        assert.strictEqual(r.success, true);
        const lista = enviado();
        assert.deepStrictEqual(lista.find((o) => o.id === 'rol-staff').type, 0);
        const miembro = lista.find((o) => o.id === 'u-ticket');
        assert.ok(miembro, 'se ha perdido el acceso del creador del ticket');
        assert.strictEqual(miembro.type, 1, 'sin tipo, discord.js falla si esa persona no está en caché');
    });

    it('lo que se manda lo acepta discord.js aunque nadie esté en caché', async () => {
        const { PermissionOverwrites } = require('discord.js');
        await guardar({ overwrites: [{ id: 'rol-staff', tipo: 'rol', allow: ['ViewChannel'], deny: ['AttachFiles'] }] });
        const vacio = { roles: { resolve: () => null }, client: { users: { resolve: () => null } } };
        for (const o of enviado()) assert.doesNotThrow(() => PermissionOverwrites.resolve(o, vacio), `«${o.id}» no lleva tipo`);
    });

    it('modo avanzado: se puede añadir un miembro y quitar otro a mano', async () => {
        const r = await guardar({
            overwrites: [
                { id: 'rol-staff', tipo: 'rol', allow: ['ViewChannel'], deny: [] },
                { id: 'u-invitado', tipo: 'miembro', allow: ['ViewChannel'], deny: [] },
            ],
            quitarMiembros: ['u-ticket'],
        });
        assert.strictEqual(r.success, true);
        const lista = enviado();
        assert.strictEqual(lista.find((o) => o.id === 'u-invitado')?.type, 1);
        assert.ok(!lista.some((o) => o.id === 'u-ticket'), 'el miembro quitado sigue');
    });
});

// Bug 2.7.25 («al mover canales se deshace»): discord.js, al aplicar un orden con setPositions, solo apunta en su
// memoria la nueva POSICIÓN de cada canal, no su nueva categoría (esa llega después, cuando Discord avisa). El panel
// vuelve a pedir la estructura nada más guardar y veía el canal en su categoría de antes; y al mover otra cosa
// enseguida, mandaba ese canal de vuelta a la categoría vieja. Ahora la ruta apunta la categoría nueva al terminar.
describe('ordenar: varios movimientos seguidos (memoria de discord.js)', () => {
    const mk = (id, type, parentId, rawPosition) => ({ id, type, parentId, rawPosition, name: id, permissionOverwrites: { cache: new Collection() } });
    const lista = [
        mk('cat-a', ChannelType.GuildCategory, null, 0),
        mk('cat-b', ChannelType.GuildCategory, null, 1),
        mk('a1', ChannelType.GuildText, 'cat-a', 0),
        mk('a2', ChannelType.GuildText, 'cat-a', 1),
        mk('av', ChannelType.GuildVoice, 'cat-a', 0),
        mk('b1', ChannelType.GuildText, 'cat-b', 0),
        mk('suelto', ChannelType.GuildText, null, 0),
    ];
    let enviados = [];
    let retraso = 0;
    const g = {
        id: '900000000000000003',
        roles: { cache: new Collection() },
        members: { cache: new Collection() },
        channels: {
            cache: new Collection(lista.map((c) => [c.id, c])),
            // Como discord.js 14 (GuildChannelsPositionUpdate): solo rawPosition, la categoría NO.
            setPositions: async (p) => {
                enviados.push(p);
                if (retraso) await new Promise((r) => setTimeout(r, retraso));
                for (const x of p) { const c = g.channels.cache.get(x.channel); if (c) c.rawPosition = x.position; }
                return g;
            },
        },
    };
    const cli = { guilds: { cache: new Map([[g.id, g]]) } };
    let s; let url;
    const pedir = (cuerpo) => fetch(`${url}/api/config/${g.id}/canales/orden`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
    const estructura = () => fetch(`${url}/api/config/${g.id}/canales/estructura`).then((r) => r.json());
    // Lo que manda el panel (OrdenarCanales.jsx) a partir de la estructura que enseña.
    const cuerpoDe = (e) => ({
        categorias: e.categorias.map((c) => c.id),
        canales: [...e.sinCategoria.map((c) => ({ id: c.id, categoriaId: null })), ...e.categorias.flatMap((c) => c.canales.map((x) => ({ id: x.id, categoriaId: c.id })))],
    });
    const vista = (e) => [['', e.sinCategoria.map((c) => c.id)], ...e.categorias.map((c) => [c.id, c.canales.map((x) => x.id)])];

    before(async () => {
        process.env.CANALES_ESPERA_MS = '150';
        const app = express();
        app.use(express.json());
        app.use('/api', rutasCanales({ client: cli }));
        s = await new Promise((resolve) => { const srv = app.listen(0, '127.0.0.1', () => resolve(srv)); });
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => { s.close(); delete process.env.CANALES_ESPERA_MS; });

    it('mover a otra categoría, a sin categoría y volver a ordenar: la vista no se deshace', async () => {
        // 1) a2 pasa a cat-b (debajo de b1).
        let e = await estructura();
        let c = cuerpoDe(e);
        c.canales = c.canales.map((x) => (x.id === 'a2' ? { ...x, categoriaId: 'cat-b' } : x));
        c.canales.push(c.canales.splice(c.canales.findIndex((x) => x.id === 'a2'), 1)[0]);
        assert.strictEqual((await pedir(c)).success, true);
        e = await estructura();
        assert.deepStrictEqual(vista(e), [['', ['suelto']], ['cat-a', ['a1', 'av']], ['cat-b', ['b1', 'a2']]]);

        // 2) Enseguida, en la estructura nueva: a2 sube encima de b1. No debe volver a cat-a.
        enviados = [];
        c = cuerpoDe(e);
        const b = c.canales.filter((x) => x.categoriaId === 'cat-b');
        c.canales = [...c.canales.filter((x) => x.categoriaId !== 'cat-b'), b[1], b[0]];
        assert.strictEqual((await pedir(c)).success, true);
        assert.deepStrictEqual(enviados, [[{ channel: 'a2', position: 0 }, { channel: 'b1', position: 1 }]], 'solo se reordena cat-b, sin cambiar categorías');
        e = await estructura();
        assert.deepStrictEqual(vista(e), [['', ['suelto']], ['cat-a', ['a1', 'av']], ['cat-b', ['a2', 'b1']]]);

        // 3) a1 a «sin categoría» (debajo de suelto) y las categorías al revés, de una vez.
        enviados = [];
        c = cuerpoDe(e);
        c.categorias = ['cat-b', 'cat-a'];
        c.canales = [{ id: 'suelto', categoriaId: null }, { id: 'a1', categoriaId: null }, { id: 'av', categoriaId: 'cat-a' }, { id: 'a2', categoriaId: 'cat-b' }, { id: 'b1', categoriaId: 'cat-b' }];
        assert.strictEqual((await pedir(c)).success, true);
        assert.ok(enviados[0].some((x) => x.channel === 'a1' && x.parent === null && x.lockPermissions === false));
        e = await estructura();
        assert.deepStrictEqual(vista(e), [['', ['suelto', 'a1']], ['cat-b', ['a2', 'b1']], ['cat-a', ['av']]]);

        // 4) Lo mismo otra vez: ya no hay nada que cambiar.
        enviados = [];
        assert.strictEqual((await pedir(cuerpoDe(e))).sinCambios, true);
        assert.deepStrictEqual(enviados, []);
    });

    it('si Discord lo aplica con retraso (en cola), la categoría nueva se apunta al terminar', async () => {
        retraso = 400;
        let e = await estructura();
        const c = cuerpoDe(e);
        c.canales = c.canales.map((x) => (x.id === 'av' ? { ...x, categoriaId: 'cat-b' } : x));
        const r = await pedir(c);
        assert.strictEqual(r.aviso, 'en_cola');
        await new Promise((res) => setTimeout(res, 600));
        retraso = 0;
        e = await estructura();
        assert.deepStrictEqual(e.categorias.find((x) => x.id === 'cat-b').canales.map((x) => x.id), ['a2', 'b1', 'av']);
    });
});

// Bug 2.8.1 («solo deja guardar de uno en uno; si son muchos no deja»): Discord rechaza la petición ENTERA si
// no puede tocar uno solo de los canales, y con muchos cambios a la vez casi siempre caía alguno. Ahora se guarda
// todo lo posible y se dice qué canal exacto se ha quedado sin mover.
describe('ordenar: muchos cambios a la vez y fallos parciales', () => {
    const { PermissionsBitField } = require('discord.js');
    const todo = new PermissionsBitField(['ViewChannel', 'ManageChannels']);
    const yo = { id: 'bot', permissions: { has: () => true } };
    let llamadasLote = [];
    let rechaza = new Set(); // canales que Discord rechaza (50013) aunque el bot parezca tener permiso
    let limite = null; // error de límite de Discord a partir de la llamada n.º limite.desde
    const lista = [];
    const mk = (id, type, parentId, rawPosition) => {
        const c = { id, type, parentId, rawPosition, name: id, permissionOverwrites: { cache: new Collection() }, permissionsFor: () => todo };
        lista.push(c);
        return c;
    };
    ['k1', 'k2', 'k3'].forEach((k, i) => mk(k, ChannelType.GuildCategory, null, i));
    ['k1', 'k2', 'k3'].forEach((k) => { for (let i = 0; i < 6; i++) mk(`${k}-${i}`, i === 5 ? ChannelType.GuildVoice : ChannelType.GuildText, k, i); });
    const g = {
        id: '900000000000000007',
        roles: { cache: new Collection() },
        members: { cache: new Collection(), me: yo },
        channels: {
            cache: new Collection(lista.map((c) => [c.id, c])),
            setPositions: async (p) => {
                llamadasLote.push(p);
                if (limite && llamadasLote.length >= limite.desde) throw Object.assign(new Error('Rate limited'), { name: 'RateLimitError', retryAfter: limite.ms });
                if (p.some((x) => rechaza.has(x.channel))) throw Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 });
                for (const x of p) g.channels.cache.get(x.channel).rawPosition = x.position;
            },
        },
    };
    const cli = { guilds: { cache: new Map([[g.id, g]]) } };
    let s; let url;
    const pedir = (cuerpo) => fetch(`${url}/api/config/${g.id}/canales/orden`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }).then(async (r) => ({ status: r.status, ...(await r.json()) }));
    // Estado inicial y un orden nuevo con 15 canales cambiados entre las 3 categorías y las categorías al revés.
    const inicial = new Map(lista.map((c) => [c.id, { parentId: c.parentId, rawPosition: c.rawPosition }]));
    const restaurar = () => { for (const c of lista) Object.assign(c, inicial.get(c.id)); };
    const granMovimiento = () => ({
        categorias: ['k3', 'k2', 'k1'],
        canales: [
            ...['k2-0', 'k3-1', 'k1-0', 'k1-2', 'k3-0', 'k1-5'].map((id) => ({ id, categoriaId: 'k1' })),
            ...['k1-1', 'k2-3', 'k3-3', 'k2-1', 'k1-3', 'k2-5'].map((id) => ({ id, categoriaId: 'k2' })),
            ...['k1-4', 'k2-2', 'k2-4', 'k3-2', 'k3-4', 'k3-5'].map((id) => ({ id, categoriaId: 'k3' })),
        ],
    });

    before(async () => {
        process.env.CANALES_ESPERA_MS = '2000';
        const app = express();
        app.use(express.json());
        app.use('/api', rutasCanales({ client: cli }));
        s = await new Promise((resolve) => { const srv = app.listen(0, '127.0.0.1', () => resolve(srv)); });
        url = `http://127.0.0.1:${s.address().port}`;
    });
    after(() => { s.close(); delete process.env.CANALES_ESPERA_MS; });
    beforeEach(() => { llamadasLote = []; rechaza = new Set(); limite = null; restaurar(); });

    it('15 canales movidos entre 3 categorías y las categorías reordenadas: todo en UNA petición', async () => {
        const r = await pedir(granMovimiento());
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.success, true);
        assert.deepStrictEqual(r.noMovidos, []);
        assert.strictEqual(llamadasLote.length, 1);
        assert.strictEqual(llamadasLote[0].length, 3 + 18);
        assert.strictEqual(g.channels.cache.get('k2-0').parentId, 'k1');
        assert.strictEqual(g.channels.cache.get('k3-5').parentId, 'k3');
        assert.strictEqual(g.channels.cache.get('k1-4').parentId, 'k3');
    });

    it('si Discord rechaza un canal concreto, guarda todo lo demás y dice cuál', async () => {
        rechaza = new Set(['k3-3']);
        const r = await pedir(granMovimiento());
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.success, true);
        assert.deepStrictEqual(r.noMovidos, ['k3-3']);
        assert.strictEqual(g.channels.cache.get('k3-3').parentId, 'k3', 'el rechazado se queda donde estaba');
        assert.strictEqual(g.channels.cache.get('k1-3').parentId, 'k2', 'el resto de su categoría sí se mueve');
        assert.strictEqual(g.channels.cache.get('k2-0').parentId, 'k1');
        assert.deepStrictEqual(['k1', 'k2', 'k3'].map((k) => g.channels.cache.get(k).rawPosition), [2, 1, 0], 'las categorías también');
    });

    it('si Discord no deja mover nada, lo dice con los canales', async () => {
        rechaza = new Set(lista.map((c) => c.id));
        const r = await pedir(granMovimiento());
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'sin_permiso');
        assert.ok(r.canales.length > 0 && r.canales.length <= 15);
    });

    it('si Discord limita la velocidad, dice cuántos segundos esperar', async () => {
        limite = { desde: 1, ms: 12000 };
        const r = await pedir(granMovimiento());
        assert.strictEqual(r.status, 429);
        assert.strictEqual(r.codigo, 'limite');
        assert.strictEqual(r.segundos, 12);
    });

    it('si a mitad Discord da otro error, avisa de que falta algo sin hablar de esperar', async () => {
        rechaza = new Set(['k3-3']);
        const real = g.channels.setPositions;
        g.channels.setPositions = async (p) => {
            if (llamadasLote.length >= 3) { llamadasLote.push(p); throw Object.assign(new Error('Invalid Form Body'), { code: 50035, status: 400 }); }
            return real(p);
        };
        try {
            const r = await pedir(granMovimiento());
            assert.strictEqual(r.status, 200);
            assert.strictEqual(r.aviso, 'incompleto');
            assert.strictEqual(r.codigo, 'discord');
            assert.strictEqual(r.segundos, undefined);
        } finally { g.channels.setPositions = real; }
    });

    it('si Discord tarda y rechaza algo en segundo plano, la estructura lo dice después', async () => {
        rechaza = new Set(['k3-3']);
        const real = g.channels.setPositions;
        g.channels.setPositions = async (p) => { await new Promise((ok) => setTimeout(ok, 300)); return real(p); };
        try {
            const r = await pedir(granMovimiento());
            assert.strictEqual(r.aviso, 'en_cola');
            await new Promise((ok) => setTimeout(ok, 5000));
            const e = await fetch(`${url}/api/config/${g.id}/canales/estructura`).then((x) => x.json());
            assert.deepStrictEqual(e.ordenSinMover, ['k3-3']);
        } finally { g.channels.setPositions = real; }
    });

    it('si se guarda una parte y luego Discord corta, avisa de que falta algo', async () => {
        rechaza = new Set(['k3-3']);
        limite = { desde: 4, ms: 5000 };
        const r = await pedir(granMovimiento());
        assert.strictEqual(r.status, 200);
        assert.strictEqual(r.aviso, 'incompleto');
        assert.strictEqual(r.codigo, 'limite');
        assert.strictEqual(r.segundos, 5);
    });
});
