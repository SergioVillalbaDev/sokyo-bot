// ============================================================================
// CAL-0007 (revisión total): crear o editar canales y categorías miraba solo los
// permisos del BOT. Con el área «config» y sin «Gestionar roles», alguien se ponía en
// un canal «Gestionar webhooks», «Mencionar @everyone» o «Ver canal» de un canal
// privado. Ahora la PERSONA tiene que poder tocar permisos (Gestionar roles) y tener
// ella misma lo que da, como en Discord. Dueño, administradores, propietarios del bot
// y la API key, sin límite.
// ============================================================================
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { ChannelType, Collection, PermissionsBitField } = require('discord.js');
const rutasCanales = require('../api/routes/canales.js');

const GUILD = '900000000000000077';
const bits = (flags) => new PermissionsBitField(flags);
const BASICOS = ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'ManageChannels'];

// Personas del servidor (permisos en el servidor) y, si hace falta, sus permisos en un canal.
const personas = {
    dueno: ['ViewChannel'],
    admin: ['Administrator'],
    sinRoles: BASICOS,                                  // área config, sin «Gestionar roles»
    conRoles: [...BASICOS, 'ManageRoles'],              // puede tocar permisos, pero no webhooks ni @everyone
    completo: [...BASICOS, 'ManageRoles', 'ManageWebhooks', 'MentionEveryone', 'AttachFiles'],
    propietario: [],                                    // propietario del bot (OWNER_IDS)
};
const miembros = new Map(Object.entries(personas).map(([id, flags]) => [id, { id, permissions: bits(flags) }]));
const yo = { id: 'bot', permissions: bits(['Administrator']) };

const ow = (id, type, allow = [], deny = []) => [id, { id, type, allow: bits(allow), deny: bits(deny) }];
let ediciones = [];
let creados = [];
// Canal privado: @everyone sin «Ver canal»; «conRoles» tampoco lo ve ahí.
const privado = {
    id: 'privado', type: ChannelType.GuildText, parentId: null, rawPosition: 0, position: 0, name: 'staff-privado',
    permissionOverwrites: { cache: new Collection([ow(GUILD, 0, [], ['ViewChannel']), ow('u-viejo', 1, ['ManageWebhooks'])]) },
    permissionsFor(quien) {
        if (quien === yo) return bits(['Administrator']);
        if (quien.id === 'conRoles') return bits(['ManageRoles', 'ManageChannels']);
        return quien.permissions;
    },
    edit(cambios) { ediciones.push(cambios); return Promise.resolve(this); },
};
const categoria = {
    id: 'cat', type: ChannelType.GuildCategory, parentId: null, rawPosition: 1, position: 1, name: 'General',
    permissionOverwrites: { cache: new Collection([ow('rol-staff', 0, ['ViewChannel'])]) },
    permissionsFor(quien) { return quien === yo ? bits(['Administrator']) : quien.permissions; },
    edit(cambios) { ediciones.push(cambios); return Promise.resolve(this); },
};
const guild = {
    id: GUILD, ownerId: 'dueno', features: [],
    roles: { cache: new Collection() },
    members: {
        cache: new Collection(), me: yo,
        fetch: async (id) => { if (!miembros.has(id)) throw new Error('Unknown Member'); return miembros.get(id); },
    },
    channels: {
        cache: new Collection([[privado.id, privado], [categoria.id, categoria]]),
        create: async (opciones) => {
            creados.push(opciones);
            return { id: 'nuevo', type: opciones.type, parentId: opciones.parent || null, name: opciones.name, position: 0, permissionOverwrites: { cache: new Collection() } };
        },
    },
};
const client = { guilds: { cache: new Map([[GUILD, guild]]) } };

let servidor; let base;
// Quién hace la petición: cabecera x-quien (sin ella = API key, sin req.staff).
const pedir = (metodo, ruta, quien, cuerpo) => fetch(`${base}/api/config/${GUILD}/canales${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(quien ? { 'x-quien': quien } : {}) },
    body: JSON.stringify(cuerpo),
}).then(async (r) => ({ status: r.status, ...(await r.json()) }));
const crearCanal = (quien, cuerpo) => pedir('POST', '', quien, { tipo: 'texto', nombre: 'nuevo', ...cuerpo });
const crearCategoria = (quien, cuerpo) => pedir('POST', '/categorias', quien, { nombre: 'Nueva', ...cuerpo });
const editarPrivado = (quien, cuerpo) => pedir('PATCH', '/privado', quien, cuerpo);
const editarCategoria = (quien, cuerpo) => pedir('PATCH', '/categorias/cat', quien, cuerpo);
// Lo que ya tiene el canal privado, tal como lo manda el panel.
const actualesPrivado = () => [{ id: GUILD, tipo: 'rol', allow: [], deny: ['ViewChannel'] }];

describe('permisos de canales: también los de la persona (CAL-0007)', () => {
    before(async () => {
        const app = express();
        app.use(express.json());
        app.use((req, res, next) => {
            const quien = req.get('x-quien');
            if (quien) req.staff = { id: quien, staff: true, owner: quien === 'propietario' };
            next();
        });
        app.use('/api', rutasCanales({ client }));
        servidor = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
        base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(() => servidor.close());
    beforeEach(() => { ediciones = []; creados = []; });

    it('sin «Gestionar roles» no se tocan permisos al crear un canal ni una categoría', async () => {
        let r = await crearCanal('sinRoles', { overwrites: [{ id: 'sinRoles', tipo: 'miembro', allow: ['ViewChannel'], deny: [] }] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'persona_sin_gestionar_roles');
        r = await crearCategoria('sinRoles', { overwrites: [{ id: GUILD, tipo: 'rol', allow: [], deny: ['ViewChannel'] }] });
        assert.strictEqual(r.codigo, 'persona_sin_gestionar_roles', 'también solo denegar es tocar permisos');
        assert.deepStrictEqual(creados, []);
    });

    it('sin «Gestionar roles» sí puede crear sin permisos o con la lista vacía', async () => {
        assert.strictEqual((await crearCanal('sinRoles', {})).status, 200);
        assert.strictEqual((await crearCanal('sinRoles', { overwrites: [{ id: GUILD, tipo: 'rol', allow: [], deny: [] }] })).status, 200);
        assert.strictEqual(creados.length, 2);
    });

    it('sin «Gestionar roles» no puede abrirse un canal privado (miembro con «Ver canal»)', async () => {
        const r = await editarPrivado('sinRoles', {
            overwrites: [...actualesPrivado(), { id: 'sinRoles', tipo: 'miembro', allow: ['ViewChannel', 'ManageWebhooks'], deny: [] }],
        });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'persona_sin_gestionar_roles');
        assert.deepStrictEqual(ediciones, []);
    });

    it('sin «Gestionar roles» puede cambiar el nombre si los permisos no cambian (y los de miembro que ya estaban no cuentan)', async () => {
        const r = await editarPrivado('sinRoles', { nombre: 'staff-renombrado', overwrites: actualesPrivado() });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(ediciones.length, 1);
        assert.strictEqual(ediciones[0].permissionOverwrites, undefined);
    });

    it('con «Gestionar roles» no da lo que no tiene: «Gestionar webhooks» o «Mencionar @everyone»', async () => {
        let r = await crearCanal('conRoles', { overwrites: [{ id: 'conRoles', tipo: 'miembro', allow: ['ViewChannel', 'ManageWebhooks'], deny: [] }] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'permisos_persona');
        assert.deepStrictEqual(r.permisos, ['ManageWebhooks']);
        r = await crearCanal('conRoles', { overwrites: [{ id: GUILD, tipo: 'rol', allow: ['MentionEveryone'], deny: [] }] });
        assert.deepStrictEqual(r.permisos, ['MentionEveryone'], '@everyone también cuenta');
        assert.deepStrictEqual(creados, []);
    });

    it('«Permitir todo» en una categoría: dice qué permisos le faltan', async () => {
        const todos = ['ViewChannel', 'SendMessages', 'ManageWebhooks', 'MentionEveryone', 'ManageRoles'];
        const r = await editarCategoria('conRoles', { overwrites: [{ id: 'rol-staff', tipo: 'rol', allow: todos, deny: [] }] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'permisos_persona');
        assert.deepStrictEqual(r.permisos.sort(), ['ManageWebhooks', 'MentionEveryone']);
        assert.deepStrictEqual(ediciones, []);
    });

    it('quitar el «Ver canal» denegado de un canal privado que no ve también es dar un permiso', async () => {
        const r = await editarPrivado('conRoles', { overwrites: [] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'permisos_persona');
        assert.deepStrictEqual(r.permisos, ['ViewChannel'], 'se mira lo que tiene en ESE canal');
        assert.deepStrictEqual(ediciones, []);
    });

    it('con «Gestionar roles» puede denegar y dar lo que sí tiene (una sola petición, con su tipo)', async () => {
        const r = await editarCategoria('conRoles', { overwrites: [{ id: 'rol-staff', tipo: 'rol', allow: ['ViewChannel', 'SendMessages'], deny: ['ManageWebhooks'] }] });
        assert.strictEqual(r.status, 200);
        assert.strictEqual(ediciones.length, 1);
        assert.strictEqual(ediciones[0].permissionOverwrites.find((o) => o.id === 'rol-staff').type, 0);
    });

    it('quien tiene esos permisos puede darlos, y el permiso de miembro que ya estaba no le estorba', async () => {
        const r = await editarPrivado('completo', {
            overwrites: [...actualesPrivado(), { id: 'u-nuevo', tipo: 'miembro', allow: ['ViewChannel', 'AttachFiles', 'MentionEveryone'], deny: [] }],
        });
        assert.strictEqual(r.status, 200);
        const lista = ediciones[0].permissionOverwrites;
        assert.strictEqual(lista.find((o) => o.id === 'u-nuevo').type, 1);
        assert.ok(lista.some((o) => o.id === 'u-viejo' && o.type === 1), 'se conserva el de miembro que no se tocó');
    });

    it('quitar a mano un miembro solo pide «Gestionar roles» (no abre nada)', async () => {
        const r = await editarPrivado('conRoles', { overwrites: actualesPrivado(), quitarMiembros: ['u-viejo'] });
        assert.strictEqual(r.status, 200);
        assert.ok(!ediciones[0].permissionOverwrites.some((o) => o.id === 'u-viejo'));
    });

    it('sin límite: dueño del servidor, administrador, propietario del bot y API key', async () => {
        const pedido = { overwrites: [{ id: 'x', tipo: 'miembro', allow: ['ViewChannel', 'ManageWebhooks', 'MentionEveryone', 'ManageRoles'], deny: [] }] };
        for (const quien of ['dueno', 'admin', 'propietario', null]) {
            const r = await crearCanal(quien, pedido);
            assert.strictEqual(r.status, 200, String(quien));
        }
        assert.strictEqual(creados.length, 4);
        const r = await editarPrivado('admin', { overwrites: [] });
        assert.strictEqual(r.status, 200, 'un administrador puede abrir el canal privado');
    });

    it('quien no es miembro del servidor no toca permisos', async () => {
        const r = await crearCanal('desconocido', { overwrites: [{ id: GUILD, tipo: 'rol', allow: ['ViewChannel'], deny: [] }] });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.codigo, 'no_miembro');
        assert.deepStrictEqual(creados, []);
    });

    it('los permisos del bot se siguen mirando antes (sin cambiar su respuesta)', async () => {
        const antes = yo.permissions;
        yo.permissions = bits(['ManageChannels', 'ViewChannel']);
        try {
            const r = await crearCanal('completo', { overwrites: [{ id: GUILD, tipo: 'rol', allow: ['MentionEveryone'], deny: [] }] });
            assert.strictEqual(r.codigo, 'permisos_bot');
        } finally { yo.permissions = antes; }
    });
});
