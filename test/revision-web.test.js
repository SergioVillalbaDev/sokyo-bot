// ============================================================================
// Revisión total (diciembre 2026): web pública y novedades.
//   PRB-0027: Pro no promete el perfil del bot (es solo de los propietarios desde 2.5.3).
//   PRB-0028: el mapa de la landing tiene nombre para cada sección del menú (sin claves en crudo)
//             y no enseña lo que es solo de los propietarios.
//   PRB-0029: /novedades convierte **negrita** y `código` (y sigue escapando el resto).
//   PRB-0030: las novedades internas no salen en la web ni en el panel.
// ============================================================================
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const PANEL = path.join(__dirname, '..', 'sokyo-panelFRONTEND', 'src');
const locale = async (nombre) => (await import(pathToFileURL(path.join(PANEL, 'i18n', 'locales', `${nombre}.js`)).href)).default;

// Las secciones del menú que salen en el mapa público: todas menos el grupo Propietario y las `soloOwner`.
function seccionesPublicas() {
    const nav = fs.readFileSync(path.join(PANEL, 'components', 'dashboard', 'navConfig.js'), 'utf8');
    const grupoOwner = nav.slice(nav.indexOf('owner: true') - 400, nav.indexOf('owner: true') + 1200);
    const deOwner = new Set([...grupoOwner.matchAll(/tab: '([\w-]+)'/g)].map((m) => m[1]));
    const tabs = [];
    for (const linea of nav.split('\n')) {
        const m = linea.match(/\{ tab: '([\w-]+)'/);
        if (m && !/soloOwner: true/.test(linea) && !deOwner.has(m[1])) tabs.push(m[1]);
    }
    return tabs;
}

describe('Web: mapa del panel en la landing (PRB-0028)', () => {
    it('cada sección pública del menú tiene nombre en es y en', async () => {
        const tabs = seccionesPublicas();
        assert.ok(tabs.length > 40, `muy pocas secciones leídas (${tabs.length})`);
        for (const idioma of ['es', 'en']) {
            const items = (await locale(idioma)).landing.map.items;
            const faltan = tabs.filter((t) => !items[t]);
            assert.deepStrictEqual(faltan, [], `faltan en landing.map.items (${idioma})`);
        }
    });
    it('el mapa no enseña las secciones solo de propietarios', () => {
        const mapa = fs.readFileSync(path.join(PANEL, 'components', 'landing', 'Mapa.jsx'), 'utf8');
        assert.match(mapa, /filter\(\(it\) => !it\.soloOwner\)/);
    });
});

describe('Pro no promete lo que no da (PRB-0027)', () => {
    it('ni la web, ni «Mi plan», ni /premium venden el perfil del bot', async () => {
        for (const nombre of ['es', 'en']) {
            const web = await locale(nombre);
            const panel = await locale(`${nombre}.panel`);
            // La sección (solo de propietarios) sí habla de «tu marca»; lo que no puede es salir en las ventajas de Pro.
            assert.doesNotMatch(JSON.stringify(web), /bot con tu marca|bot with your brand/i, `${nombre}: sigue en la web`);
            const plan = JSON.stringify(panel.dashboard.planes_v || panel.dashboard);
            assert.doesNotMatch(plan, /El bot con tu marca: su foto|The bot with your brand: its picture/, `${nombre}: sigue en «Mi plan»`);
        }
        const premium = fs.readFileSync(path.join(__dirname, '..', 'slash', 'premium.js'), 'utf8');
        assert.doesNotMatch(premium, /bot con tu marca|bot with your brand/i);
    });
});

describe('Novedades públicas (PRB-0029, PRB-0030)', () => {
    const { markdownLigero, paginaNovedades } = require('../utils/paginasEstado.js');
    const { NOVEDADES, novedadesDe, partesNovedades } = require('../utils/novedades.js');

    it('convierte negrita y código, y escapa el HTML', () => {
        assert.strictEqual(markdownLigero('**Nuevo**: usa `/premium`'), '<strong>Nuevo</strong>: usa <code>/premium</code>');
        assert.strictEqual(markdownLigero('**<b>x</b>**'), '<strong>&lt;b&gt;x&lt;/b&gt;</strong>');
        assert.strictEqual(markdownLigero('2 * 3 y un ` suelto'), '2 * 3 y un ` suelto');
    });
    it('la página no enseña ** ni comillas invertidas', () => {
        const html = paginaNovedades({ lang: 'es', base: 'https://x' });
        const lista = html.slice(html.indexOf('<main>'), html.indexOf('</main>'));
        assert.doesNotMatch(lista, /\*\*|`/);
        assert.match(lista, /<strong>/);
    });
    it('las internas no salen en la web ni en el panel, pero sí en el aviso del equipo', () => {
        const internas = Object.entries(NOVEDADES).flatMap(([v, l]) => l.filter((n) => n.interna).map((n) => [v, n]));
        assert.ok(internas.length >= 7, 'perfil del bot y servidor de pruebas marcados como internos');
        for (const [v, n] of internas) {
            assert.ok(!novedadesDe(v, 'es').some((x) => x.texto === n.es), `${v} sale en la web`);
        }
        const [v, n] = internas[0];
        assert.ok(partesNovedades(v).join('\n').includes(n.es.slice(0, 30)));
        const html = paginaNovedades({ lang: 'es', base: 'https://x' });
        assert.doesNotMatch(html, /Perfil general del bot|servidor de pruebas del equipo/);
        assert.doesNotMatch(html, /Versión 2\.5\.10</, 'una versión solo con internas no sale');
        assert.match(html, /Versión 2\.5\.8</);
    });
});
