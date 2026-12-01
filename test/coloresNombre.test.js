// Colores de nombre (2.5.8, utils/coloresNombre.js): un botón por color, uno a la vez, roles sin permisos debajo del staff.
const { describe, it } = require('node:test');
const assert = require('node:assert');
const { PermissionsBitField } = require('discord.js');
const CN = require('../utils/coloresNombre.js');

describe('colores de nombre: lo que manda el panel', () => {
    it('limpia nombres y colores y no deja que el panel diga «este color es el rol de Administrador»', () => {
        const previos = [{ id: 'rojo', nombre: 'Rojo', hex: '#ff0000', rolId: 'R1' }, { id: 'azul', nombre: 'Azul', hex: '#0000ff', rolId: 'R2' }];
        const r = CN.sanearColores([
            { id: 'rojo', nombre: '  Rojo   fuego ', hex: '#FF0000', rolId: 'OTRO' },
            { id: 'nuevo', nombre: 'Verde', hex: '#00ff00', rolId: 'ADMIN' },
        ], previos);
        assert.deepStrictEqual(r.colores[0], { id: 'rojo', nombre: 'Rojo fuego', hex: '#ff0000', rolId: 'R1' });
        assert.strictEqual(r.colores[1].rolId, null, 'un rolId que no era de ese color no vale');
        assert.deepStrictEqual(r.sobrantes, ['R2'], 'el rol del color quitado se borrará al publicar');
    });
    it('rechaza colores mal escritos, sin nombre o demasiados', () => {
        assert.ok(CN.sanearColores([{ nombre: 'X', hex: 'rojo' }]).error);
        assert.ok(CN.sanearColores([{ nombre: '', hex: '#ffffff' }]).error);
        assert.ok(CN.sanearColores(Array.from({ length: CN.MAX_COLORES + 1 }, (_, i) => ({ nombre: `C${i}`, hex: '#ffffff' }))).error);
    });
    it('cada color lleva el círculo de Discord más parecido', () => {
        assert.strictEqual(CN.circuloDe('#ef4444'), '🔴');
        assert.strictEqual(CN.circuloDe('#3b82f6'), '🔵');
        assert.strictEqual(CN.circuloDe('#22c55e'), '🟢');
        assert.strictEqual(CN.circuloDe('#e5e7eb'), '⚪');
    });
});

describe('colores de nombre: el mensaje', () => {
    const cfg = { idioma: 'es', coloresNombre: { activo: true, colores: [
        ...Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, nombre: `Color ${i}`, hex: '#ff0000', rolId: `R${i}` })),
        { id: 'sinrol', nombre: 'Sin publicar', hex: '#00ff00', rolId: null },
    ] } };
    it('solo salen los colores ya publicados, en filas de 5, con «Quitar color» al final', () => {
        const p = CN.contenidoPanel(cfg);
        const botones = p.components.flatMap((f) => f.components.map((b) => b.data));
        assert.strictEqual(botones.length, 13);
        assert.ok(!botones.some((b) => b.label === 'Sin publicar'));
        assert.strictEqual(botones.at(-1).custom_id, 'colnom:-');
        assert.ok(p.components.every((f) => f.components.length <= 5));
        assert.strictEqual(new Set(botones.map((b) => b.custom_id)).size, botones.length, 'sin customId repetidos');
        assert.ok(botones.every((b) => /^\p{RGI_Emoji}$/v.test(b.emoji.name)), 'emojis que Discord acepta');
    });
    it('el hash cambia con lo que se ve (para avisar de cambios sin publicar)', () => {
        const a = CN.hashDe(cfg.coloresNombre);
        assert.strictEqual(a, CN.hashDe(JSON.parse(JSON.stringify(cfg.coloresNombre))));
        assert.notStrictEqual(a, CN.hashDe({ ...cfg.coloresNombre, titulo: 'Otro' }));
    });
});

describe('colores de nombre: al pulsar', () => {
    function escena({ tiene = [], requerido = null, conRol = true } = {}) {
        const roles = new Set(tiene);
        const llamadas = [];
        const member = {
            roles: {
                cache: { has: (id) => roles.has(id) },
                add: async (id) => { llamadas.push(['+', id]); roles.add(id); },
                remove: async (ids) => { for (const id of [].concat(ids)) { llamadas.push(['-', id]); roles.delete(id); } },
            },
        };
        const config = require('../utils/config.js');
        const pref = require('../utils/preferencias.js');
        const orig = { cfg: config.getConfigCached, idi: pref.idiomaInteraccion };
        config.getConfigCached = async () => ({ idioma: 'es', coloresNombre: { activo: true, rolRequeridoId: requerido, colores: [
            { id: 'rojo', nombre: 'Rojo', hex: '#ef4444', rolId: 'RR' }, { id: 'azul', nombre: 'Azul', hex: '#3b82f6', rolId: 'RA' },
        ] } });
        pref.idiomaInteraccion = async () => 'es';
        let respuesta = null;
        const pulsar = async (customId) => {
            respuesta = null;
            await CN.manejar({ customId, isButton: () => true, guildId: 'G', member, guild: { roles: { cache: { has: () => conRol } } },
                reply: async (x) => { respuesta = x.content; } });
            return respuesta;
        };
        const restaurar = () => { config.getConfigCached = orig.cfg; pref.idiomaInteraccion = orig.idi; };
        return { pulsar, roles, llamadas, restaurar };
    }
    it('elegir otro color quita el anterior (uno a la vez)', async () => {
        const e = escena({ tiene: ['RR', 'OTRO'] });
        try {
            const r = await e.pulsar('colnom:azul');
            assert.deepStrictEqual([...e.roles].sort(), ['OTRO', 'RA']);
            assert.match(r, /Azul/);
        } finally { e.restaurar(); }
    });
    it('pulsar el tuyo o «Quitar color» lo quita', async () => {
        const e = escena({ tiene: ['RR'] });
        try {
            await e.pulsar('colnom:rojo');
            assert.ok(!e.roles.has('RR'));
            await e.pulsar('colnom:azul'); await e.pulsar('colnom:-');
            assert.strictEqual(e.roles.size, 0);
        } finally { e.restaurar(); }
    });
    it('con un rol requerido, quien no lo tiene no puede', async () => {
        const e = escena({ requerido: 'BOOST' });
        try {
            const r = await e.pulsar('colnom:rojo');
            assert.match(r, /Solo|solo/);
            assert.strictEqual(e.llamadas.length, 0);
        } finally { e.restaurar(); }
    });
});

describe('colores de nombre: dónde van los roles', () => {
    // Roles de abajo arriba: @everyone(0), Miembro(1), Color(2, el nuestro), Mod(3, con permisos), Admin(4), Sokyo(5).
    function guild() {
        const P = (...p) => new PermissionsBitField(p.map((x) => PermissionsBitField.Flags[x]));
        const lista = [
            { id: 'G', name: '@everyone', rawPosition: 0, permissions: P() },
            { id: 'MIEMBRO', name: 'Miembro', rawPosition: 1, permissions: P() },
            { id: 'COLOR', name: '🎨 Rojo', rawPosition: 2, permissions: P() },
            { id: 'MOD', name: 'Mod', rawPosition: 3, permissions: P('KickMembers') },
            { id: 'ADMIN', name: 'Admin', rawPosition: 4, permissions: P('Administrator') },
            { id: 'SOKYO', name: 'Sokyo', rawPosition: 5, permissions: P('ManageRoles'), managed: true },
        ].map((r) => ({ ...r, comparePositionTo(o) { return this.rawPosition - o.rawPosition; } }));
        const cache = new Map(lista.map((r) => [r.id, r]));
        let enviado = null;
        return {
            id: 'G', roles: { cache, setPositions: async (x) => { enviado = x; } },
            members: { me: { roles: { highest: cache.get('SOKYO') } } },
            enviado: () => enviado,
        };
    }
    it('el techo es el rol de staff más bajo (no el de Sokyo)', () => {
        assert.strictEqual(CN.techoDe(guild(), {}).id, 'MOD');
    });
    it('ya debajo del staff: no se manda nada', async () => {
        const g = guild();
        await CN.ordenar(g, {}, ['COLOR']);
        assert.strictEqual(g.enviado(), null);
    });
    it('un color nuevo (abajo del todo) sube justo debajo del moderador', async () => {
        const g = guild();
        g.roles.cache.get('COLOR').rawPosition = 0.5; // recién creado, por debajo de Miembro
        g.roles.cache.get('MIEMBRO').rawPosition = 1;
        await CN.ordenar(g, {}, ['COLOR']);
        const pos = Object.fromEntries(g.enviado().map((x) => [x.role, x.position]));
        assert.ok(pos.COLOR > (pos.MIEMBRO ?? 1), 'el color queda por encima de Miembro');
        assert.ok(!('MOD' in pos) || pos.MOD > pos.COLOR, 'y por debajo del moderador');
        assert.ok(!('SOKYO' in pos), 'nunca toca el rol de Sokyo');
    });
});
