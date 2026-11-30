// 2.5.3: banner del perfil del bot (solo propietarios), cartas nítidas, errores de la propia interacción que no se
// enseñan, la campana con todo lo pendiente y el mensaje «Nueva sugerencia» que se aprovecha.
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
console.log = () => {}; // los tests no escriben por stdout
const ServidorConfig = require('../models/ServidorConfig.js');
const P = require('../utils/perfilBot.js');
const E = require('../utils/erroresDiscord.js');

const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48]).toString('base64')}`;

describe('perfil del bot (2.5.3)', () => {
    beforeEach(() => { P._reiniciar(); ServidorConfig.updateOne = async () => ({}); });
    it('el banner se pide en un tamaño que Discord acepta (antes 600 lanzaba y salía «Fallo interno»)', () => {
        const { CDN } = require('@discordjs/rest');
        const cdn = new CDN();
        let pedido = null;
        const me = { banner: 'abc', avatar: null, nickname: null, bannerURL: (o) => { pedido = o.size; return cdn.guildMemberBanner('G', 'B', 'abc', o); } };
        const guild = { id: 'G', members: { me }, client: { user: { username: 'Sokyo', displayAvatarURL: () => 'x' } } };
        const e = P.estado(guild, {});
        assert.match(e.bannerUrl, /banners\/abc/);
        assert.ok([16, 32, 64, 128, 256, 512, 1024, 2048, 4096].includes(pedido));
    });
    it('un propietario puede poner foto y banner aunque el servidor no sea Pro, y no se le quitan', async () => {
        const llamadas = [];
        const guild = { id: 'G', client: { rest: { patch: async (ruta, { body }) => { llamadas.push(body); } }, user: { username: 'Sokyo', displayAvatarURL: () => 'x' } },
            members: { me: { permissions: { has: () => true } }, fetchMe: async () => null } };
        let set = null;
        ServidorConfig.updateOne = async (_f, u) => { set = u.$set; };
        assert.strictEqual((await P.aplicar(guild, {}, { banner: PNG })).codigo, 'pro', 'sin ser propietario sigue siendo de Pro');
        P._reiniciar();
        const r = await P.aplicar(guild, {}, { banner: PNG }, { propietario: true });
        assert.ok(r.ok, r.error);
        assert.match(llamadas[0].banner, /^data:image\/png;base64,/);
        assert.strictEqual(set['perfilBot.porPropietario'], true);
        assert.strictEqual(P.estado(guild, {}, { propietario: true }).pro, true);
    });
    it('la ruta solo deja entrar a los propietarios del bot', async () => {
        const rutas = require('../api/routes/perfilBot.js')({ client: { guilds: { cache: new Map() } }, exigeArea: () => (req, res, next) => next() });
        const capa = rutas.stack.find((l) => l.route?.path === '/config/:guildId/perfil-bot' && l.route.methods.put);
        const primera = capa.route.stack[0].handle;
        let codigo = null; let siguio = false;
        const res = { status: (c) => { codigo = c; return { json: () => {} }; } };
        primera({ staff: { id: 'U', owner: false } }, res, () => { siguio = true; });
        assert.strictEqual(codigo, 403);
        assert.strictEqual(siguio, false);
        primera({ staff: { id: 'O', owner: true } }, res, () => { siguio = true; });
        assert.strictEqual(siguio, true);
    });
});

describe('errores de la propia interacción (casino)', () => {
    it('«ya contestada» o «caducada» no se enseñan como «Algo ha fallado»', async () => {
        for (const e of [{ code: 40060, message: 'Interaction has already been acknowledged.' }, { code: 10062, message: 'Unknown interaction' }, { code: 'InteractionAlreadyReplied', message: 'x' }]) {
            assert.ok(E.esDeLaInteraccion(e));
            const llamadas = [];
            const i = { customId: 'cas_mesa:tragaperras', guildId: 'G', deferred: true, followUp: async (p) => llamadas.push(p), reply: async (p) => llamadas.push(p) };
            await E.responderError(i, e, 'es');
            assert.strictEqual(llamadas.length, 0);
        }
        const llamadas = [];
        await E.responderError({ customId: 'cas_lb:diaria', guildId: 'G', deferred: true, followUp: async (p) => llamadas.push(p) }, new Error('otra cosa'), 'es');
        assert.strictEqual(llamadas.length, 1, 'un error de verdad sí se explica');
        const ultimo = E.erroresRecientes()[0];
        assert.strictEqual(ultimo.donde, 'cas_lb:diaria');
        assert.strictEqual(ultimo.mensaje, 'otra cosa');
    });
});

describe('campana: todo lo pendiente', () => {
    it('presentaciones, verificaciones, solicitudes y confesiones, cada una con su área y su sección', async () => {
        const R = require('../api/routes/pendientes.js');
        const tipos = Object.fromEntries(R.TIPOS.map((t) => [t.tipo, t]));
        assert.deepStrictEqual(Object.keys(tipos).sort(), ['confesiones', 'presentaciones', 'solicitudes', 'verificaciones']);
        assert.strictEqual(tipos.presentaciones.tab, 'com-presentaciones');
        assert.strictEqual(tipos.verificaciones.area, 'entrada');
        // Las confesiones son anónimas: solo un trozo del texto.
        assert.deepStrictEqual(Object.keys(tipos.confesiones.item({ texto: 'hola   mundo', autorId: 'X', fecha: 1 })).sort(), ['fecha', 'titulo']);
        // Sin acceso al área, esa lista no sale.
        const app = R({ tieneAreaAcceso: async (_req, _g, area) => area === 'comunidad' });
        const capa = app.stack.find((l) => l.route?.path === '/pendientes/:guildId');
        for (const t of R.TIPOS) t.buscar = async () => [{ _id: `${t.tipo}1`, autor: 'ana', texto: 'secreto', creadoFecha: 1, fecha: 1 }];
        let salida = null;
        await capa.route.stack[0].handle({ params: { guildId: 'G' } }, { json: (d) => { salida = d; }, status: () => ({ json: () => {} }) });
        assert.deepStrictEqual(salida.items.map((x) => x.tipo).sort(), ['confesiones', 'presentaciones']);
    });
});

describe('sugerencias: mensaje con botón de antes', () => {
    it('se aprovecha el último que haya en el canal y se quitan los repetidos', async () => {
        const C = require('../utils/comunidad.js');
        const borrados = []; let editado = null; let enviado = false;
        const msg = (id, t, panel = true) => ({ id, createdTimestamp: t, author: { id: 'BOT' }, components: panel ? [{ components: [{ customId: `sug_nueva:G` }] }] : [], delete: async () => borrados.push(id), edit: async (p) => { editado = id; return p; } });
        const lista = new Map([['a', msg('a', 1)], ['b', msg('b', 2)], ['c', msg('c', 3, false)]]);
        const canal = {
            client: { user: { id: 'BOT' } }, isTextBased: () => true, guild: { id: 'G', roles: { everyone: { id: 'G' } } },
            permissionOverwrites: { cache: new Map(), edit: async () => {} },
            messages: { fetch: async (q) => (typeof q === 'string' ? lista.get(q) : lista) },
            send: async () => { enviado = true; return { id: 'nuevo' }; },
        };
        const sets = [];
        ServidorConfig.updateOne = async (_f, u) => { sets.push(u.$set); };
        const ok = await C.publicarPanelSugerencias({ channels: { fetch: async () => canal } }, 'G', { guildId: 'G', sugerenciasModo: 'formulario', canalSugerencias: 'K', sugerenciasPanel: {} });
        assert.ok(ok);
        assert.strictEqual(editado, 'b', 'se edita el más nuevo');
        assert.strictEqual(enviado, false, 'no sale otro');
        assert.deepStrictEqual(borrados, ['a'], 'el repetido se quita; lo que no es un panel, no');
        assert.ok(sets.some((s) => s['sugerenciasPanel.mensajeId'] === 'b'), 'queda apuntado para poder personalizarlo');
    });
});

describe('cartas nítidas', () => {
    it('el último fotograma del GIF lleva su propia paleta (sin el grano de la paleta común)', async () => {
        const A = require('../utils/casinoArte.js');
        if (!A.listo()) return;
        const frames = [0, 1].map((k) => {
            const { ctx } = A.lienzo(8, 8);
            for (let x = 0; x < 8; x++) { ctx.fillStyle = `rgb(${x * 30},${k * 200},${255 - x * 30})`; ctx.fillRect(x, 0, 1, 8); }
            return { ctx, delay: 100 };
        });
        const gif = await A.aGif(frames, 8, 8, { nitidoFinal: true });
        // Busca un descriptor de imagen (0x2C) con tabla de color local (bit 0x80 en su byte de opciones).
        let locales = 0;
        for (let i = 0; i + 9 < gif.length; i++) if (gif[i] === 0x2c && gif[i + 1] === 0 && gif[i + 2] === 0 && gif[i + 3] === 0 && gif[i + 4] === 0 && gif[i + 5] === 8 && gif[i + 7] === 8 && (gif[i + 9] & 0x80)) locales++;
        assert.ok(locales >= 1);
    });
});
