// Revisión total (diciembre 2026), hallazgos graves de seguridad:
// CAL-0001 imagen de los paneles de roles con «../» (se publicaba el .env en Discord),
// CAL-0002 rutas con mayúsculas que se saltaban el filtro de servidor y de área,
// CAL-0003 el rol de soporte de los tickets (también entra al panel) solo lo cambia un admin,
// CAL-0004 rol de cuarentena del automod sin permisos de staff,
// CAL-0005 reportes anónimos: nunca se devuelve quién reportó a quien no puede verlo,
// CAL-0029 roles de cumpleaños e invitaciones sin permisos de staff.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const { PermissionsBitField } = require('discord.js');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const rolCon = (id, permisos = [], extra = {}) => ({ id, name: `rol-${id}`, permissions: new PermissionsBitField(permisos), editable: true, managed: false, ...extra });

// ------------------------------------------------------------------ CAL-0001
describe('CAL-0001 · archivos subidos: nunca fuera de /uploads', () => {
    const { nombreArchivoSeguro, rutaSubida } = require('../utils/embeds.js');
    let dir;
    before(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sokyo-subidas-'));
        fs.writeFileSync(path.join(dir, '123-abc.png'), 'x');
        fs.writeFileSync(path.join(path.dirname(dir), '.env-prueba-sokyo'), 'SECRETO=1');
    });
    after(() => {
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(path.join(path.dirname(dir), '.env-prueba-sokyo'), { force: true });
    });

    it('el nombre se queda sin barras ni puntos delante', () => {
        assert.strictEqual(nombreArchivoSeguro('../../.env'), 'env');
        assert.strictEqual(nombreArchivoSeguro('..'), '');
        assert.strictEqual(nombreArchivoSeguro('..\\..\\secreto.txt'), 'secreto.txt');
        assert.strictEqual(nombreArchivoSeguro('123-abc.png'), '123-abc.png');
    });

    it('rutaSubida solo devuelve archivos de verdad dentro de la carpeta', () => {
        assert.strictEqual(rutaSubida(dir, '123-abc.png'), path.join(path.resolve(dir), '123-abc.png'));
        assert.strictEqual(rutaSubida(dir, '../.env-prueba-sokyo'), null);
        assert.strictEqual(rutaSubida(dir, '../../.env'), null);
        assert.strictEqual(rutaSubida(dir, '..'), null);
        assert.strictEqual(rutaSubida(dir, '.'), null);
        assert.strictEqual(rutaSubida(dir, '/etc/passwd'), null);
        assert.strictEqual(rutaSubida(dir, 'no-existe.png'), null);
        assert.strictEqual(rutaSubida(dir, ''), null);
        assert.strictEqual(rutaSubida(null, '123-abc.png'), null);
    });

    it('construirMensaje no adjunta nada con «../» en el nombre', () => {
        const { construirMensaje } = require('../utils/embeds.js');
        const payload = construirMensaje('', { titulo: 'Hola', imagenArchivo: '../.env-prueba-sokyo' }, dir);
        assert.ok(!payload.files || payload.files.length === 0);
    });

    it('publicar un panel de roles con imagenArchivo «../../.env» no adjunta el archivo', async () => {
        // Sin base de datos: la config del servidor no hace falta para este mensaje.
        require('../utils/config.js').getConfigCached = async () => null;
        const { publicarPanel } = require('../utils/rolePanelManager.js');
        let enviado = null;
        const canal = { messages: { fetch: async () => null }, send: async (p) => { enviado = p; return { id: 'M1' }; } };
        const guild = { id: 'G1', channels: { cache: new Map([['C1', canal]]) }, roles: { fetch: async () => {}, cache: new Map() } };
        const client = { guilds: { cache: new Map([['G1', guild]]) } };
        const panel = { _id: 'P1', guildId: 'G1', channelId: 'C1', tipo: 'boton', items: [], imagenArchivo: '../../.env', messageId: null, save: async () => {} };
        await publicarPanel(client, panel);
        assert.ok(enviado, 'se publica el panel');
        assert.ok(!enviado.files, 'no lleva adjuntos');
    });

    it('la API guarda solo el nombre del archivo del panel', () => {
        assert.match(leer('api/server.js'), /out\.imagenArchivo = nombreArchivoSeguro\(body\.imagenArchivo\)/);
    });
});

// ------------------------------------------------------------------ CAL-0002
describe('CAL-0002 · rutas con mayúsculas', () => {
    const AR = require('../utils/areasRutas.js');

    it('la app distingue mayúsculas antes de registrar ninguna ruta', () => {
        const src = leer('api/server.js');
        const ajuste = src.indexOf("app.set('case sensitive routing', true)");
        assert.ok(ajuste > 0, 'falta app.set(\'case sensitive routing\', true)');
        assert.ok(ajuste < src.indexOf('app.use('), 'tiene que ir antes del primer app.use');
    });

    it('cada express.Router() de la API lleva { caseSensitive: true }', () => {
        const archivos = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) return e.name === 'uploads' ? [] : archivos(p);
            return e.name.endsWith('.js') ? [p] : [];
        });
        const sinOpcion = [];
        for (const f of archivos(path.join(RAIZ, 'api'))) {
            for (const m of fs.readFileSync(f, 'utf8').matchAll(/express\.Router\(([^)]*)\)/g)) {
                if (!/caseSensitive:\s*true/.test(m[1])) sinOpcion.push(path.relative(RAIZ, f));
            }
        }
        assert.deepStrictEqual(sinOpcion, []);
    });

    it('mayusculasEnRuta corta «/CONFIG» pero no los ids con mayúsculas', () => {
        assert.strictEqual(AR.mayusculasEnRuta('/CONFIG/1/voztemporal'), true);
        assert.strictEqual(AR.mayusculasEnRuta('/api/Config/1/voztemporal'), true);
        assert.strictEqual(AR.mayusculasEnRuta('/Soporte/servidores'), true);
        assert.strictEqual(AR.mayusculasEnRuta('/config/1/voztemporal'), false);
        assert.strictEqual(AR.mayusculasEnRuta('/portal/spotify/playlists/AbC123/importar'), false);
        assert.strictEqual(AR.mayusculasEnRuta('/logs/1/imagen/Foto.webp'), false);
    });

    it('la tabla de áreas y el servidor de la ruta valen igual con mayúsculas', () => {
        assert.deepStrictEqual(AR.areaDeRuta('PUT', '/CONFIG/123/VOZTEMPORAL'), { area: 'musica', modelo: null });
        assert.strictEqual(AR.guildDeRuta({ path: '/CONFIG/123/voztemporal', query: {} }), '123');
        const { guildDeLaPeticion } = require('../utils/historialCambios.js');
        assert.strictEqual(guildDeLaPeticion({ path: '/CONFIG/123456789012345678/voztemporal', query: {} }), '123456789012345678');
    });

    it('un router de la API no responde a «/api/CONFIG/…»', async () => {
        const app = express();
        app.set('case sensitive routing', true);
        let llego = 0;
        const propio = express.Router({ caseSensitive: true });
        propio.put('/config/:guildId/prueba', (req, res) => { llego++; res.json({ ok: true }); });
        app.use(express.json());
        app.use('/api', propio);
        // El de verdad (voz temporal): con «/CONFIG» no debe ni intentarlo (iría a la base de datos).
        app.use('/api', require('../api/routes/vozTemporal.js')({ client: { guilds: { cache: new Map() }, channels: { cache: new Map() } } }));
        app.use((req, res) => res.status(404).json({ error: 'No encontrado' }));
        const servidor = http.createServer(app);
        await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
        const base = `http://127.0.0.1:${servidor.address().port}`;
        const pedir = (ruta, metodo = 'PUT') => fetch(base + ruta, {
            method: metodo, signal: AbortSignal.timeout(3000),
            ...(metodo === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        });
        try {
            assert.strictEqual((await pedir('/api/config/1/prueba')).status, 200);
            assert.strictEqual((await pedir('/api/CONFIG/1/prueba')).status, 404);
            assert.strictEqual((await pedir('/API/config/1/prueba')).status, 404);
            assert.strictEqual(llego, 1);
            assert.strictEqual((await pedir('/api/CONFIG/1/voztemporal')).status, 404);
            assert.strictEqual((await pedir('/api/config/1/VOZTEMPORAL', 'GET')).status, 404);
        } finally {
            await new Promise((r) => servidor.close(r));
        }
    });

    it('la API corta las mayúsculas antes de la autenticación', () => {
        const src = leer('api/server.js');
        const red = src.indexOf('mayusculasEnRuta(req.path)');
        assert.ok(red > 0 && red < src.indexOf('// --- AUTENTICACIÓN del panel de staff ---'));
    });
});

// ------------------------------------------------------------------ CAL-0003
describe('CAL-0003 · rol de soporte de los tickets', () => {
    const src = leer('api/server.js');
    const ruta = src.slice(src.indexOf("app.put('/api/config/:guildId/reglas'"), src.indexOf("app.post('/api/config/:guildId/tickets/panel'"));

    it('solo un administrador lo cambia, sin @everyone ni roles de integraciones, y con alerta', () => {
        assert.match(ruta, /esAdminServidor\(req, guildId\)/);
        assert.match(ruta, /rol\.id === guild\.id \|\| rol\.managed/);
        assert.match(ruta, /alertaSeguridad\(/);
    });

    it('no se deshace desde el historial ni se importa', () => {
        const { NO_DESHACER } = require('../utils/historialCambios.js');
        assert.ok(NO_DESHACER.has('rolStaffId'));
        const imp = src.slice(src.indexOf('async function aplicarImportacion'), src.indexOf('async function aplicarImportacion') + 2500);
        assert.match(imp, /delete cambios\.rolStaffId/);
    });

    it('el panel explica que también entra al panel (es y en)', async () => {
        const es = (await import('../sokyo-panelFRONTEND/src/i18n/locales/es.panel.js')).default;
        const en = (await import('../sokyo-panelFRONTEND/src/i18n/locales/en.panel.js')).default;
        const buscar = (obj) => {
            const pila = [obj];
            while (pila.length) {
                const o = pila.pop();
                if (o && o.rules_v && o.rules_v.staffDesc) return o.rules_v.staffDesc;
                if (o && typeof o === 'object') pila.push(...Object.values(o));
            }
            return '';
        };
        assert.match(buscar(es), /panel/);
        assert.match(buscar(en), /panel/);
    });

    it('los textos nuevos del error tienen traducción', () => {
        const { EN } = require('../utils/erroresApi.js');
        for (const m of ruta.matchAll(/error: '([^']+)'/g)) assert.ok(EN[m[1]], `sin traducir: ${m[1]}`);
    });
});

// ------------------------------------------------------------------ CAL-0004
describe('CAL-0004 · rol de cuarentena del automod', () => {
    const { rolesQueDaElBot, errorRolPeligroso } = require('../utils/permisos.js');

    it('está entre los roles que da el bot (jerarquía al importar, copiar y deshacer)', () => {
        assert.ok(rolesQueDaElBot({ automod: { cuentasNuevas: { asignarRolId: 'R9' } } }).includes('R9'));
    });

    it('la API lo comprueba al guardar', () => {
        const src = leer('api/server.js');
        const ruta = src.slice(src.indexOf("app.put('/api/config/:guildId/automod'"), src.indexOf("app.put('/api/config/:guildId/verificacion'"));
        assert.match(ruta, /errorRolPeligroso\(rol\)/);
        assert.match(ruta, /errorRolesNuevos\(client, req\.staff, req\.params\.guildId, \[rolCuarentena\]/);
    });

    it('al entrar alguien, un rol con permisos de staff no se da y se avisa en el registro', async () => {
        const accesoPanel = require('../utils/accesoPanel.js');
        const original = accesoPanel.alertaSeguridad;
        const alertas = [];
        accesoPanel.alertaSeguridad = async (client, guildId, datos) => { alertas.push({ guildId, datos }); };
        try {
            const { revisarEntrada } = require('../utils/antiRaid.js');
            const peligroso = rolCon('RP', ['ManageRoles']);
            const seguro = rolCon('RS');
            assert.ok(errorRolPeligroso(peligroso));
            const entrar = async (rol, guildId) => {
                const dados = [];
                const guild = { id: guildId, roles: { cache: new Map([[rol.id, rol]]) }, channels: { cache: new Map() } };
                const member = {
                    id: 'U1', guild, user: { bot: false, avatar: null, createdTimestamp: Date.now() - 60000, username: 'nuevo', displayAvatarURL: () => null },
                    roles: { add: async (r) => { dados.push(r.id); } },
                };
                const cfg = { automod: { activo: true, cuentasNuevas: { activo: true, edadMinHoras: 72, sinAvatar: true, accion: 'alerta', asignarRolId: rol.id } } };
                await revisarEntrada(member, cfg, {});
                return dados;
            };
            assert.deepStrictEqual(await entrar(peligroso, 'GP'), []);
            assert.strictEqual(alertas.length, 1);
            assert.strictEqual(alertas[0].guildId, 'GP');
            // En una oleada de entradas no se repite el aviso.
            await entrar(peligroso, 'GP');
            assert.strictEqual(alertas.length, 1);
            assert.deepStrictEqual(await entrar(seguro, 'GS'), ['RS']);
        } finally {
            accesoPanel.alertaSeguridad = original;
        }
    });
});

// ------------------------------------------------------------------ CAL-0005
describe('CAL-0005 · reportes anónimos', () => {
    const { reportesParaPanel } = require('../utils/reportes.js');
    const doc = (guildId) => ({ _id: `r-${guildId}`, guildId, reportanteId: '42', reportanteTag: 'chivato', reportadoTag: 'malo', motivo: 'spam' });
    const cfgs = { OCULTO: { reportes: { ocultarAutor: true, rolesVerAutor: ['VER'] } }, VISIBLE: { reportes: { ocultarAutor: false } } };
    const cargarCfg = async (g) => cfgs[g] || null;
    const miembro = (roles = [], permisos = []) => ({ permissions: new PermissionsBitField(permisos), roles: { cache: new Set(roles) } });
    const clientCon = (m) => ({ guilds: { cache: new Map([['OCULTO', { members: { fetch: async () => m } }]]) } });

    it('al staff sin permiso se le quita quién reportó', async () => {
        const [r] = await reportesParaPanel(clientCon(miembro()), { id: 'S1' }, [doc('OCULTO')], { cargarCfg });
        assert.strictEqual(r.reportanteId, null);
        assert.strictEqual(r.reportanteTag, '');
        assert.strictEqual(r.autorOculto, true);
        assert.strictEqual(r.motivo, 'spam');
    });

    it('los admins, los roles elegidos y los propietarios lo ven', async () => {
        const [a] = await reportesParaPanel(clientCon(miembro([], ['Administrator'])), { id: 'S1' }, [doc('OCULTO')], { cargarCfg });
        assert.strictEqual(a.reportanteId, '42');
        const [b] = await reportesParaPanel(clientCon(miembro(['VER'])), { id: 'S1' }, [doc('OCULTO')], { cargarCfg });
        assert.strictEqual(b.reportanteTag, 'chivato');
        const [c] = await reportesParaPanel(clientCon(miembro()), { id: 'S1', owner: true }, [doc('OCULTO')], { cargarCfg });
        assert.strictEqual(c.reportanteId, '42');
        const [d] = await reportesParaPanel(clientCon(miembro()), { id: 'S1' }, [doc('VISIBLE')], { cargarCfg });
        assert.strictEqual(d.reportanteId, '42');
    });

    it('vale para documentos de Mongoose y no toca el original', async () => {
        const original = doc('OCULTO');
        const mongoose = { toObject: () => ({ ...original }) };
        const [r] = await reportesParaPanel(clientCon(miembro()), { id: 'S1' }, [mongoose], { cargarCfg });
        assert.strictEqual(r.reportanteId, null);
        assert.strictEqual(original.reportanteId, '42');
    });

    it('todas las respuestas de la API con reportes pasan por el ocultado', () => {
        const src = leer('api/server.js');
        for (const inicio of ["app.get('/api/reportes'", "app.put('/api/reportes/:id'", "app.post('/api/reportes/:id/ticket'"]) {
            const i = src.indexOf(inicio);
            const cuerpo = src.slice(i, src.indexOf('\n    });', i));
            assert.match(cuerpo, /reportesParaPanel\(client, req\.staff/, inicio);
            assert.doesNotMatch(cuerpo, /reporte: (doc|r\.reporte)\b/, inicio);
        }
    });
});

// ------------------------------------------------------------------ CAL-0029
describe('CAL-0029 · roles de cumpleaños e invitaciones', () => {
    it('están entre los roles que da el bot', () => {
        const { rolesQueDaElBot } = require('../utils/permisos.js');
        const ids = rolesQueDaElBot({ cumpleanos: { rolId: 'C1' }, crecimiento: { invitaciones: { recompensas: [{ invitaciones: 3, rolId: 'I1' }] } } });
        assert.ok(ids.includes('C1') && ids.includes('I1'));
    });

    it('al guardar se rechazan los que tienen permisos de staff', () => {
        const mod = leer('api/routes/modulos.js');
        const cumple = mod.slice(mod.indexOf("router.put(ruta('cumpleanos')"), mod.indexOf("router.post(ruta('cumpleanos/probar')"));
        assert.match(cumple, /errorRolPeligroso\(/);
        const crec = leer('api/crecimientoRoutes.js');
        const inv = crec.slice(crec.indexOf("ruta('invitaciones')"), crec.indexOf('// ================================ BUMP'));
        assert.match(inv, /errorRolPeligroso\(/);
    });

    it('al darlos, el bot se salta los que tienen permisos de staff', () => {
        assert.match(leer('utils/cumpleanos.js'), /rolSeguro = rol && !rol\.managed && !require\('\.\/permisos\.js'\)\.errorRolPeligroso\(rol\)/);
        assert.match(leer('utils/invitaciones.js'), /errorRolPeligroso\(rol\)\)/);
    });
});
