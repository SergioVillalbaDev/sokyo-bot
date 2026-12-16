// Revisión total, tanda 3: áreas del panel (CAL-0006, 0013, 0014, 0015, 0019, 0023, 0028, 0044).
// Sin base de datos ni Discord: se prueban las piezas puras y se lee el código donde hace falta.
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const AC = require('../utils/areasConfig.js');
const AR = require('../utils/areasRutas.js');

// Área de cada ítem del menú del panel (navConfig.js), sin cargar React ni los iconos.
function areasDelMenu() {
    const out = {};
    for (const m of leer('sokyo-panelFRONTEND/src/components/dashboard/navConfig.js').matchAll(/\{ tab: '([^']+)'[^}\n]*/g)) {
        const area = m[0].match(/area: '([^']+)'/);
        out[m[1]] = area ? area[1] : null;
    }
    return out;
}
const MENU = areasDelMenu();

describe('CAL-0013 · cada ajuste pide el área de su sección', () => {
    it('todas las raíces del modelo (no internas) tienen área', () => {
        const ServidorConfig = require('../models/ServidorConfig.js');
        const { esInterno } = require('../utils/camposInternos.js');
        const raices = new Set();
        ServidorConfig.schema.eachPath((p) => raices.add(p.split('.')[0]));
        const faltan = [...raices].filter((r) => !esInterno(r) && !AC.AREA_DE_RAIZ[r]);
        assert.deepStrictEqual(faltan, [], `Ponles área en utils/areasConfig.js: ${faltan.join(', ')}`);
    });

    it('coincide con la sección del historial y con el área de esa sección en el menú', () => {
        const texto = leer('utils/historialCambios.js');
        const bloque = texto.slice(texto.indexOf('const SECCION = {'), texto.indexOf('};', texto.indexOf('const SECCION = {')));
        const malas = [];
        for (const m of bloque.matchAll(/(\w+): '([\w-]+)'/g)) {
            const [, raiz, tab] = m;
            const delMenu = MENU[tab] || 'config'; // sin área en el menú = cualquiera del staff; la API pide config
            if (AC.AREA_DE_RAIZ[raiz] !== delMenu) malas.push(`${raiz} (${tab}): ${AC.AREA_DE_RAIZ[raiz]} ≠ ${delMenu}`);
        }
        assert.deepStrictEqual(malas, []);
    });

    // Ruta de la API -> sección del menú que la usa. Su exigeArea tiene que ser el área de esa sección.
    const RUTAS = {
        "put('/api/config/:guildId/resumen'": 'datos-resumen',
        "post('/api/resumen/:guildId/probar'": 'datos-resumen',
        "put('/api/config/:guildId/motivos'": 'tickets-config',
        "put('/api/config/:guildId/urgencias'": 'tickets-config',
        "put('/api/config/:guildId/reglas'": 'tickets-config',
        "post('/api/config/:guildId/tickets/ordenar'": 'tickets-config',
        "post('/api/config/:guildId/tickets/panel'": 'tickets-config',
        "put('/api/config/:guildId/macros'": 'tickets-config',
        "put('/api/config/:guildId/modlog'": 'mod-registro',
        "put('/api/config/:guildId/automod'": 'mod-automod',
        "put('/api/config/:guildId/verificacion'": 'seg-verificacion',
        "put('/api/seguridad/:guildId/preguntas'": 'seg-verificacion',
        "put('/api/seguridad/:guildId/opciones'": 'seg-verificacion',
        "get('/api/seguridad/:guildId/cierre'": 'seg-verificacion',
        "post('/api/seguridad/:guildId/cierre'": 'seg-verificacion',
        "post('/api/seguridad/:guildId/verificacion/publicar'": 'seg-verificacion',
        "put('/api/config/:guildId/embudo'": 'seg-verificacion',
        "post('/api/embudo/:guildId/publicar'": 'seg-verificacion',
        "put('/api/config/:guildId/bienvenidas'": 'prod-bienvenidas',
        "post('/api/bienvenidas/:guildId/probar'": 'prod-bienvenidas',
        "put('/api/config/:guildId/reportes'": 'mod-reportes',
        "put('/api/config/:guildId/autoroles'": 'roles-autorol',
        "put('/api/config/:guildId/niveles'": 'config-niveles',
        "put('/api/config/:guildId/autorespuestas'": 'prod-autorespuestas',
        "put('/api/cuenta/:guildId/mensaje'": 'com-micuenta',
        "post('/api/embed/:guildId/enviar'": 'prod-embeds',
    };
    const servidor = leer('api/server.js');
    for (const [ruta, tab] of Object.entries(RUTAS)) {
        it(`${ruta.replace(/[(']/g, ' ').trim()} pide el área de ${tab}`, () => {
            const linea = servidor.split('\n').find((l) => l.includes(`app.${ruta}`));
            assert.ok(linea, `no encuentro la ruta ${ruta}`);
            const area = (linea.match(/exigeArea\('(\w+)'\)/) || [])[1];
            assert.strictEqual(area, MENU[tab], `${ruta}: exigeArea('${area}') pero la sección ${tab} pide «${MENU[tab]}»`);
        });
    }

    it('textos y comportamiento piden el área de lo que cambia, no la de toda la ruta', () => {
        for (const r of ['textos', 'comportamiento']) {
            const i = servidor.indexOf(`app.put('/api/config/:guildId/${r}'`);
            const cuerpo = servidor.slice(i, servidor.indexOf('app.', i + 10));
            assert.match(cuerpo, /exigeStaffDe/);
            assert.match(cuerpo, /faltaAreaDeCambios\(req, res, guildId, cambios\)/);
        }
    });

    it('areasQueCambian solo cuenta lo que cambia de verdad', () => {
        const actual = { prefijo: '!', idioma: 'es', mensajeSoporteTitulo: 'Hola', logsActivos: { entradas: true } };
        // El formulario de tickets reenvía el prefijo y el idioma tal cual: solo pide «tickets».
        assert.deepStrictEqual([...AC.areasQueCambian({ mensajeSoporteTitulo: 'Nuevo', prefijo: '!', idioma: 'es' }, actual)], ['tickets']);
        assert.deepStrictEqual([...AC.areasQueCambian({ 'logsActivos.entradas': false, pingSoporte: false }, actual)].sort(), ['logs', 'tickets']);
        assert.deepStrictEqual([...AC.areasQueCambian({ idioma: 'en' }, actual)], ['config']);
        assert.strictEqual(AC.areasQueCambian({ prefijo: '!' }, actual).size, 0);
    });

    it('lo que no está en la tabla pide «config»', () => {
        assert.strictEqual(AC.areaDeCampo('algoNuevo.x'), 'config');
        assert.strictEqual(AC.areaDeCampo('bienvenida.canalId'), 'entrada');
        assert.strictEqual(AC.areaDeCampo('automod.palabras'), 'moderacion');
    });
});

describe('CAL-0014 · la conversación de un ticket pide el área Tickets', () => {
    it('/mensajes/:canal está en la tabla', () => {
        for (const m of ['GET', 'POST']) assert.strictEqual(AR.areaDeRuta(m, '/api/mensajes/123456789012345678')?.area, 'tickets');
    });
    it('el servidor sale del canal del ticket', async () => {
        const regla = AR.areaDeRuta('POST', '/mensajes/123456789012345678');
        const r = await AR.servidoresAComprobar({ path: '/mensajes/123456789012345678', query: {}, body: { contenido: 'hola' } }, regla, {
            buscarDoc: async () => null, guildDeCanal: async (sf, area) => (sf === '123456789012345678' && area === 'tickets' ? 'B' : null),
        });
        assert.deepStrictEqual(r.servidores, ['B']);
    });
});

describe('CAL-0015 · el servidor del recurso cuenta siempre', () => {
    const docB = { guildId: 'B' };
    const opciones = { buscarDoc: async () => docB, guildDeCanal: async () => 'B' };
    it('PUT /reportes/<id de B>?guildId=A mira A y B', async () => {
        const req = { path: '/reportes/64b000000000000000000000', query: { guildId: 'A' }, body: {} };
        const r = await AR.servidoresAComprobar(req, AR.areaDeRuta('PUT', req.path), opciones);
        assert.deepStrictEqual(r.servidores.sort(), ['A', 'B']);
    });
    it('DELETE /paneles/<id de B> con guildId A en el cuerpo mira A y B', async () => {
        const req = { path: '/paneles/64b000000000000000000000', query: {}, body: { guildId: 'A' } };
        const r = await AR.servidoresAComprobar(req, AR.areaDeRuta('DELETE', req.path), opciones);
        assert.deepStrictEqual(r.servidores.sort(), ['A', 'B']);
    });
    it('un ticket de B con ?guildId=A mira A y B', async () => {
        const req = { path: '/tickets/123456789012345678/cerrar', query: { guildId: 'A' }, body: {} };
        const r = await AR.servidoresAComprobar(req, AR.areaDeRuta('POST', req.path), opciones);
        assert.deepStrictEqual(r.servidores.sort(), ['A', 'B']);
    });
    it('un id que no existe da 404', async () => {
        const req = { path: '/sorteos/64b000000000000000000000', query: { guildId: 'A' }, body: {} };
        const r = await AR.servidoresAComprobar(req, AR.areaDeRuta('DELETE', req.path), { buscarDoc: async () => null, guildDeCanal: async () => null });
        assert.strictEqual(r.noEncontrado, true);
    });
    it('el servidor de la ruta y el de la query cuentan los dos', () => {
        const r = AR.servidoresDeRuta({ path: '/config/G1/modulos/casino', query: { guildId: 'G2' }, body: { guildId: { $ne: 1 } } });
        assert.strictEqual(r.enRuta, 'G1');
        assert.deepStrictEqual(r.todos, ['G1', 'G2', '{"$ne":1}']);
    });
    it('la autenticación mira todos los servidores que manda el cliente, no solo el primero', () => {
        const s = leer('api/server.js');
        assert.ok(!s.includes('const objetivo = enQuery || enRuta || enBody;'));
        assert.match(s, /objetivos\.some\(\(g\) => !guildIds\.includes\(g\)\)/);
    });
});

describe('CAL-0044 · Contadores pide una sola área', () => {
    it('la tabla, la ruta y el menú dicen «crecimiento»', () => {
        assert.strictEqual(AR.areaDeRuta('PUT', '/config/1/modulos/contadores').area, 'crecimiento');
        assert.strictEqual(AR.areaDeRuta('POST', '/config/1/modulos/contadores/x').area, 'crecimiento');
        assert.strictEqual(MENU['crec-contadores'], 'crecimiento');
        assert.match(leer('api/routes/modulos.js'), /router\.get\(ruta\('contadores'\), areaCrecimiento/);
        assert.strictEqual(AR.areaDeRuta('PUT', '/config/1/modulos/fijos').area, 'mensajes');
    });
    it('las reglas de módulos de la tabla coinciden con su sección del menú', () => {
        const casos = { cumpleanos: 'com-cumpleanos', casino: 'com-casino', tienda: 'com-tienda', colores: 'roles-colores', solicitudes: 'com-solicitudes', ausente: 'prod-ausente', fijos: 'prod-fijos', contadores: 'crec-contadores' };
        for (const [mod, tab] of Object.entries(casos)) assert.strictEqual(AR.areaDeRuta('PUT', `/config/1/modulos/${mod}`).area, MENU[tab], mod);
    });
});

describe('CAL-0019 · «Deshacer» pide el área de cada ajuste', () => {
    it('usa la tabla completa y no se conforma con «config»', () => {
        const s = leer('api/routes/panelExtra.js');
        assert.match(s, /require\('\.\.\/\.\.\/utils\/areasConfig\.js'\)/);
        assert.ok(!/new Set\(\['config', \.\.\.rutas/.test(s));
        assert.deepStrictEqual([...AC.areasDeCampos(['casino.activo', 'bienvenida.canalId', 'tienda.productos'])].sort(), ['comunidad', 'entrada', 'roles']);
    });
});

describe('CAL-0006 · importar/copiar con las reglas de guardar', () => {
    const { sanearImportacion } = require('../utils/importarConfig.js');
    const soloConfig = async (a) => a === 'config';

    it('se salta las secciones sin su área y lo dice', async () => {
        const r = await sanearImportacion({ prefijo: '?', 'bienvenida.activo': true, casino: { activo: true } }, { tieneArea: soloConfig });
        assert.deepStrictEqual(r.planos, { prefijo: '?' });
        assert.deepStrictEqual(r.omitidas.sort(), ['comunidad', 'entrada']);
    });
    it('recorta el oro a su tope, también escrito de otra forma', async () => {
        const r = await sanearImportacion({
            dinamicas: { reto: { oro: 99999999 } }, 'crecimiento.bump.oroPorBump': 1e9, 'crecimiento.invitaciones': { oroPorInvitacion: 1e9 },
            temporadas: { oro: [1e9, 1e9, 1e9, 1e9] }, 'temporadas.oro.0': 1e9, 'cumpleanos.oro': -5,
        });
        const { TOPES_ORO } = require('../utils/limites.js');
        assert.strictEqual(r.planos['dinamicas.reto.oro'], TOPES_ORO['dinamicas.reto.oro']);
        assert.strictEqual(r.planos['crecimiento.bump.oroPorBump'], TOPES_ORO['crecimiento.bump.oroPorBump']);
        assert.strictEqual(r.planos['crecimiento.invitaciones.oroPorInvitacion'], TOPES_ORO['crecimiento.invitaciones.oroPorInvitacion']);
        assert.deepStrictEqual(r.planos['temporadas.oro'], [5000, 5000, 5000]);
        assert.ok(!('temporadas.oro.0' in r.planos));
        assert.strictEqual(r.planos['cumpleanos.oro'], 0);
    });
    it('respeta los techos del plan Free y no los de Pro', async () => {
        const muchas = Array.from({ length: 12 }, (_, i) => ({ trigger: `t${i}` }));
        const free = await sanearImportacion({ autoRespuestas: muchas, tienda: { productos: muchas }, recompensasNivel: muchas, 'tienda.productos.9': { x: 1 } }, { cfgDestino: {} });
        assert.strictEqual(free.planos.autoRespuestas.length, 5);
        assert.strictEqual(free.planos['tienda.productos'].length, 3);
        assert.strictEqual(free.planos.recompensasNivel.length, 3);
        assert.ok(!('tienda.productos.9' in free.planos));
        const pro = await sanearImportacion({ autoRespuestas: muchas }, { cfgDestino: { esPremium: true, plan: 'pro' } });
        const { limite } = require('../utils/limites.js');
        if (!Number.isFinite(limite({ esPremium: true, plan: 'pro' }, 'autoRespuestas'))) assert.strictEqual(pro.planos.autoRespuestas.length, 12);
    });
    it('el webhook saliente no puede apuntar a la red local', async () => {
        for (const url of ['https://127.0.0.1/x', 'http://example.com/x', 'https://10.0.0.5/hook', 'https://[::1]/x']) {
            const r = await sanearImportacion({ webhooksSalientes: { url, activo: true } });
            assert.strictEqual(r.planos['webhooksSalientes.url'], '', url);
        }
    });
    it('no deja escribir lo interno ni el rol de soporte', async () => {
        const r = await sanearImportacion({ esPremium: true, plan: 'pro', 'casino.lobby.canalId': '1', guildId: 'X' });
        assert.deepStrictEqual(r.planos, {});
        assert.match(leer('api/server.js'), /delete cambios\.rolStaffId;/);
    });
    it('aplicarImportacion la usa con el área de cada sección y avisa de lo omitido', () => {
        const s = leer('api/server.js');
        assert.match(s, /sanearImportacion\(cambios, \{\s*cfgDestino: actualCfg,\s*tieneArea: \(area\) => tieneAreaAcceso\(req, guildId, area\)/);
    });
    it('al enviar, el webhook también se niega a ir a la red local', () => {
        assert.match(leer('utils/webhooks.js'), /urlEsSegura\(w\.url\)/);
    });
});

describe('CAL-0028 · el fondo de la tarjeta solo de /uploads o https pública', () => {
    const rank = require('../utils/rankCard.js');
    it('resolverFondo solo da rutas dentro de uploads', () => {
        assert.ok(rank.resolverFondo('/uploads/fondo-1.png').endsWith(path.join('api', 'uploads', 'fondo-1.png')));
        for (const v of ['/etc/passwd', '/uploads/../server.js', '/uploads/a/b.png', 'file:///etc/passwd', 'C:\\x.png', 'https://x.com/a.png', null, 3]) {
            assert.strictEqual(rank.resolverFondo(v), null, String(v));
        }
    });
    it('cargarFondo no abre el disco ni la red local', async () => {
        const pedidas = [];
        const loadImage = async (x) => { pedidas.push(x); return {}; };
        for (const v of ['/etc/passwd', 'http://example.com/a.png', 'https://127.0.0.1/a.png', 'https://192.168.1.1/a.png', 'file:///etc/passwd']) {
            assert.strictEqual(await rank.cargarFondo(v, loadImage), null, v);
        }
        assert.deepStrictEqual(pedidas, []);
    });
    it('la API sanea el fondo al guardar y en la vista previa', () => {
        const s = leer('api/server.js');
        assert.match(s, /cambios\.fondoImagen = fondoTarjetaValido\(v\);/);
        assert.match(s, /opc\.fondoImagen = fondoTarjetaValido\(b\.fondoImagen\);/);
    });
});

describe('CAL-0023 · «Exportado» solo si la API responde bien', () => {
    it('exportarConfig mira res.ok y que llegue la configuración', () => {
        const s = leer('sokyo-panelFRONTEND/src/hooks/useDashboard.js');
        const i = s.indexOf('const exportarConfig');
        const cuerpo = s.slice(i, s.indexOf('const importarConfig', i));
        // Tanda 4: devuelve { ok: false, error } para que la vista enseñe el motivo (p. ej., que es de Pro).
        assert.match(cuerpo, /if \(!res\.ok \|\| !data \|\| !data\.config\) return \{ ok: false/);
        assert.match(cuerpo, /return \{ ok: true \}/);
    });
});
