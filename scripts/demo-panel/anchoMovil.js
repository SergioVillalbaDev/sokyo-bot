// 📏 Comprueba que ninguna sección del panel se sale por los lados (2.9.14): recorre todas las pestañas de
// navConfig.js con todos los plegables abiertos y mira que ni la página ni <main> tengan scroll lateral.
// Usa la demo en marcha (scripts/demo-panel/demo.js, que siembra textos largos sin espacios).
//   node scripts/demo-panel/anchoMovil.js [anchos…]       (por defecto: iPhone 13 (390), 360 y 1440)
// Variables: DEMO_SESION (propietario). Sale con código 1 si alguna sección se sale.
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const RAIZ = path.join(__dirname, '..', '..');
const sesiones = JSON.parse(fs.readFileSync(path.join(__dirname, 'sesiones.json'), 'utf8'));
const sesion = sesiones[process.env.DEMO_SESION || 'propietario'];
const nav = fs.readFileSync(path.join(RAIZ, 'sokyo-panelFRONTEND', 'src', 'components', 'dashboard', 'navConfig.js'), 'utf8');
const TABS = ['inicio', ...new Set([...nav.matchAll(/tab: '([\w-]+)'/g)].map((m) => m[1]))];

const anchos = process.argv.slice(2).map(Number).filter(Boolean);
const PERFILES = (anchos.length ? anchos : [390, 360, 1440]).map((w) => (w === 390
    ? { nombre: 'iPhone 13 (390)', ...devices['iPhone 13'] }
    : w < 1024
        ? { nombre: `móvil ${w}`, viewport: { width: w, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
        : { nombre: `escritorio ${w}`, viewport: { width: w, height: 900 } }));

// Lo que hay que medir en la página: la página entera, <main> y, si se sale, el elemento que más asoma.
function medir() {
    const doc = document.documentElement;
    const main = document.querySelector('.sk-dash main');
    const limite = window.innerWidth;
    let peor = null;
    for (const el of document.querySelectorAll('.sk-dash main *')) {
        const r = el.getBoundingClientRect();
        // Los halos de adorno (pointer-events-none) asoman cortados a propósito.
        if (!r.width || getComputedStyle(el).pointerEvents === 'none') continue;
        // Lo que vive dentro de algo con scroll lateral propio (tablas, pestañas) no cuenta: está a propósito. Lo que
        // asoma de una caja con overflow hidden/clip sí cuenta (se vería cortado).
        let propio = false;
        for (let n = el.parentElement; n && n !== main; n = n.parentElement) {
            const cs = getComputedStyle(n);
            // También lo recortado con «…» a propósito (truncate).
            if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.textOverflow === 'ellipsis') { propio = true; break; }
        }
        if (propio) continue;
        const sale = Math.max(r.right - limite, -r.left);
        if (sale > 1 && (!peor || sale > peor.sale)) {
            peor = { sale: Math.round(sale), etiqueta: `${el.tagName.toLowerCase()}.${String(el.className || '').split(' ').slice(0, 4).join('.')}`, texto: (el.textContent || '').trim().slice(0, 50) };
        }
    }
    return {
        pagina: doc.scrollWidth - window.innerWidth,
        main: main ? main.scrollWidth - main.clientWidth : 0,
        peor,
    };
}

(async () => {
    const navegador = await chromium.launch();
    let fallos = 0;
    for (const perfil of PERFILES) {
        const { nombre, ...opciones } = perfil;
        const ctx = await navegador.newContext(opciones);
        // Todos los plegables abiertos, para medir lo que hay dentro.
        await ctx.addInitScript(() => {
            const leer = Storage.prototype.getItem;
            Storage.prototype.getItem = function getItem(k) { return String(k).startsWith('sokyoPlegable:') ? '1' : leer.call(this, k); };
        });
        const p = await ctx.newPage();
        await p.goto(sesion.url, { waitUntil: 'networkidle' });
        await p.waitForSelector('.sk-dash main', { timeout: 20000 });
        const malos = [];
        for (const tab of TABS) {
            await p.evaluate((t) => { window.location.hash = t === 'inicio' ? '#dashboard' : `#dashboard/${t}`; }, tab);
            await p.waitForTimeout(900);
            const m = await p.evaluate(medir);
            if (m.pagina > 0 || m.main > 0 || m.peor) malos.push({ tab, ...m });
        }
        fallos += malos.length;
        console.log(`${nombre}: ${TABS.length} secciones, ${malos.length} se salen`);
        for (const x of malos) console.log(`  ${x.tab}: página +${x.pagina}px, main +${x.main}px${x.peor ? `, ${x.peor.etiqueta} asoma ${x.peor.sale}px «${x.peor.texto}»` : ''}`);
        await ctx.close();
    }
    await navegador.close();
    process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
