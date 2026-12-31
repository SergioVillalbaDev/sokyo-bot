// /ayuda y la presentación fija de Sokyo: nada se queda fuera y cada uno ve lo suyo.
const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert');
const C = require('../utils/catalogo.js');
const F = require('../utils/funciones.js');
const A = require('../utils/ayuda.js');
const P = require('../utils/presentacionSokyo.js');
const { validarMensaje } = require('../scripts/simulador/validar.js');
const { PermissionsBitField } = require('discord.js');

const G = '111111111111111111';
const nom = (m, i) => (i === 'es' ? m.es : m.en);
const textoDe = (msg) => {
    const e = msg.embeds[0].data;
    return [e.title, e.description, ...(e.fields || []).flatMap((f) => [f.name, f.value]), e.footer?.text].filter(Boolean).join('\n');
};
const enJson = (msg) => ({ embeds: msg.embeds.map((e) => e.toJSON()), components: msg.components.map((c) => c.toJSON()) });
beforeEach(() => F._probar({ estados: {}, ultimaCarga: Date.now() }));
after(() => F._probar({ estados: {}, ultimaCarga: 0 }));

describe('/ayuda lo lista todo', () => {
    it('cada función del catálogo y cada uno de sus comandos sale en su zona, sin recortes', () => {
        for (const idioma of ['es', 'en']) {
            const portada = textoDe(A.mensajeAyuda(idioma, '!', { cfg: { guildId: G }, staff: true }));
            for (const zona of A.ZONAS_AYUDA) {
                // 2.8.2: la zona puede ir en varias páginas; un propietario con «staff» lo ve todo.
                const quien = { ...A.quienLee({ staff: true }), propietario: true };
                const desc = A.paginasZona(zona, idioma, { guildId: G }, true, quien).join('\n');
                for (const m of C.MODULOS.filter((x) => x.zona === zona)) {
                    assert.ok(desc.includes(`${m.emoji} ${nom(m, idioma)}**`), `${m.id} no sale en ${zona}`);
                    const cmds = [...(m.comandos || []), ...(m.partes || []).map(([, c]) => c)];
                    for (const c of cmds) {
                        const escrito = A.nombreComando(c, idioma);
                        assert.ok(escrito, `${c}: no se sabe escribir`);
                        assert.ok(desc.includes(escrito.replace(/`$/, '')), `${escrito} no sale en ${zona} (${idioma})`);
                    }
                }
                assert.ok(portada.includes(C.ZONAS[zona][idioma]), `la zona ${zona} no está en la portada`);
            }
        }
    });
    it('todas las zonas del catálogo están en la ayuda', () => {
        assert.deepStrictEqual([...new Set(C.MODULOS.map((m) => m.zona))].filter((z) => !A.ZONAS_AYUDA.includes(z)), []);
    });
});

describe('lo apagado y lo pausado', () => {
    const cfg = { guildId: G, casino: { activo: false } };
    const todo = (staff) => [null, ...A.ZONAS_AYUDA].map((categoria) => textoDe(A.mensajeAyuda('es', '!', { categoria, cfg, staff }))).join('\n');

    it('un miembro no ve lo apagado en el servidor; el staff sí, con cómo encenderlo', () => {
        assert.doesNotMatch(todo(false), /apagad|⚪|Liga Sokyo/);
        assert.match(todo(true), /⚪ apagado: /);
        assert.match(todo(true), /Actívalo en el panel/);
    });
    it('lo pausado por los propietarios no sale para nadie, ni sus comandos', () => {
        F._probar({ estados: { musica: 'apagada', voz: 'apagada', limpiar: 'apagada' } }); // 2.9.22: «Bot que habla» también va en 🎵
        for (const staff of [false, true]) {
            const s = todo(staff);
            assert.doesNotMatch(s, /🎵|`\/play`|`\/limpiar`/);
        }
    });
    it('el permiso que cuenta es «Gestionar servidor»', () => {
        assert.ok(A.esStaff(new PermissionsBitField(PermissionsBitField.Flags.ManageGuild)));
        assert.ok(!A.esStaff(new PermissionsBitField(PermissionsBitField.Flags.SendMessages)));
        assert.ok(!A.esStaff(undefined));
    });
});

describe('presentación fija', () => {
    it('cumple los límites de Discord y no enseña lo apagado, con todo o sin nada encendido', () => {
        for (const idioma of ['es', 'en']) {
            for (const cfg of [{ guildId: G, idioma }, { guildId: G, idioma, casino: { activo: true, cofres: true }, liga: { activo: true } }]) {
                const m = P.contenido(cfg);
                assert.deepStrictEqual(validarMensaje(enJson(m), { donde: '' }), []);
                assert.doesNotMatch(textoDe(m), /⚪|apagado|\boff:/);
                assert.strictEqual(m.components[0].components[0].data.custom_id, 'sokyopres:zona');
                assert.strictEqual(m.components[1].components[0].data.custom_id, 'menu:abrir:');
            }
        }
    });
    it('cambia cuando cambian las funciones o los interruptores', () => {
        const cfg = { guildId: G, idioma: 'es', casino: { activo: true } };
        const antes = P.firmaDe(P.contenido(cfg));
        assert.strictEqual(P.firmaDe(P.contenido(cfg)), antes);
        assert.notStrictEqual(P.firmaDe(P.contenido({ ...cfg, casino: { activo: false } })), antes);
        F._probar({ estados: { casino: 'apagada' } });
        assert.notStrictEqual(P.firmaDe(P.contenido(cfg)), antes);
    });
    it('sus botones son de lo básico: no los pausa ningún interruptor', () => {
        for (const id of ['sokyopres:zona', 'menu:abrir:']) {
            assert.strictEqual(F.deCustomId(id), null);
            assert.ok([...F.NUCLEO_BOTONES].some((p) => id.startsWith(p)));
        }
    });
    it('si el mensaje se ha borrado, el estado lo dice', async () => {
        const guild = (fetch) => ({ channels: { cache: new Map([['C', { messages: { fetch } }]]) } });
        const cfg = { presentacionSokyo: { canalId: 'C', mensajeId: 'M' } };
        assert.strictEqual((await P.estado(guild(async () => ({})), cfg)).existe, true);
        assert.strictEqual((await P.estado(guild(async () => { throw Object.assign(new Error('x'), { code: 10008 }); }), cfg)).existe, false);
        assert.strictEqual((await P.estado(guild(async () => { throw new Error('red'); }), cfg)).existe, null);
        assert.strictEqual((await P.estado(guild(async () => ({})), {})).publicado, false);
    });
});

describe('/ayuda según quién la lee (2.8.2)', () => {
    const { PermissionsBitField } = require('discord.js');
    const todo = (opc) => [null, ...A.ZONAS_AYUDA].map((categoria) => {
        const m = A.mensajeAyuda('es', '!', { categoria, cfg: { guildId: G }, ...opc });
        return textoDe(m);
    }).join('\n');
    it('un miembro no ve /sistema, /propietario ni los comandos de equipo', () => {
        const s = todo({ permisos: new PermissionsBitField(0n), usuarioId: '1' });
        assert.doesNotMatch(s, /`\/sistema|`\/propietario|`\/configurar|`\/setup|`\/banear|`\/limpiar/);
        assert.match(s, /`\/ping/);
    });
    it('quien modera ve los de moderar, pero no lo de los propietarios', () => {
        const s = todo({ permisos: new PermissionsBitField([PermissionsBitField.Flags.ModerateMembers, PermissionsBitField.Flags.BanMembers]), usuarioId: '1' });
        assert.match(s, /`\/banear/);
        assert.doesNotMatch(s, /`\/sistema|`\/propietario/);
    });
    it('cada comando enseña sus subcomandos y las páginas caben en Discord', () => {
        const quien = A.quienLee({ staff: true });
        for (const idioma of ['es', 'en']) for (const zona of A.ZONAS_AYUDA) {
            for (const p of A.paginasZona(zona, idioma, null, true, quien)) assert.ok(p.length <= 4096, `${zona}: ${p.length}`);
        }
        const jugar = A.paginasZona('jugar', 'es', null, true, quien).join('\n');
        assert.match(jugar, /`\/casino ruleta`: /);
        assert.match(jugar, /`\/jugar cofre abrir`: /);
    });
    it('las páginas se pasan con ◀ ▶', () => {
        const m = A.mensajeAyuda('es', '!', { categoria: 'jugar', staff: true });
        const ids = m.components.flatMap((f) => f.components.map((c) => c.data.custom_id)).filter(Boolean);
        assert.ok(ids.includes('ayuda:pag:jugar:1'));
        const m2 = A.mensajeAyuda('es', '!', { categoria: 'jugar', staff: true, pagina: 1 });
        assert.match(m2.embeds[0].data.title, /2\//);
    });
});
