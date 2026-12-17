// 🖥️ Prueba del panel web con Playwright (móvil 390 y escritorio 1440), contra la demo de scripts/demo-panel/demo.js.
//   DEMO_PUERTO=3150 node scripts/demo-panel/demo.js &      (necesita MongoDB, ver CLAUDE.md)
//   DEMO_PUERTO=3150 node scripts/simulador/panel.js        (informe en scripts/simulador/panel-informe.txt)
// Por cada sección: errores de consola y de página, peticiones fallidas, desbordes horizontales, textos cortados sin «…»,
// botones que no hacen nada (ni cambian la pantalla ni piden nada al servidor) y captura (escala 1) solo de las que fallan.
// Variables: PANEL_VISTAS=movil,escritorio · PANEL_SOLO=tab1,tab2 · PANEL_BOTONES=12 (botones por sección) · PANEL_USUARIO=dueno|mod|propietario
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const RAIZ = path.join(__dirname, '..', '..');
const PUERTO = process.env.DEMO_PUERTO || 3150;
const s = JSON.parse(fs.readFileSync(path.join(RAIZ, 'scripts', 'demo-panel', 'sesiones.json'), 'utf8'));
const CAPT = path.join(RAIZ, 'docs', 'agentes', 'capturas');
fs.mkdirSync(CAPT, { recursive: true });
const nav = fs.readFileSync(path.join(RAIZ, 'sokyo-panelFRONTEND/src/components/dashboard/navConfig.js'), 'utf8');
const TABS = (process.env.PANEL_SOLO ? process.env.PANEL_SOLO.split(',') : [...nav.matchAll(/tab:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]));
const VISTAS = { movil: { width: 390, height: 844 }, escritorio: { width: 1440, height: 900 } };
const vistas = (process.env.PANEL_VISTAS || 'movil,escritorio').split(',');
const BOTONES = Number(process.env.PANEL_BOTONES || 8);
const usuario = process.env.PANEL_USUARIO || 'dueno';
const PELIGRO = /(^\/)|borrar|eliminar|delete|remove|quitar|reset|restablec|cerrar sesi|log ?out|salir|expulsar|ban|purgar|vaciar|restaurar|cancelar plan|darse de baja|leave|clear/i;
const informe = [];
const apunta = (v, tab, tipo, txt) => informe.push({ v, tab, tipo, txt: String(txt).replace(/\s+/g, ' ').slice(0, 260) });

(async () => {
    const b = await chromium.launch();
    for (const v of vistas) {
        const ctx = await b.newContext({ viewport: VISTAS[v], deviceScaleFactor: 1, isMobile: v === 'movil', hasTouch: v === 'movil' });
        const p = await ctx.newPage();
        await p.addInitScript(() => {
            localStorage.setItem('sokyoOnboardingDone', '1'); localStorage.setItem('sokyoGuild', '700000000000000001');
            localStorage.setItem('sokyoLang', 'es'); localStorage.setItem('sokyoTheme', 'dark');
            window.__mut = 0; new MutationObserver((m) => { window.__mut += m.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
            document.addEventListener('scroll', () => { window.__mut += 1; }, true); // bajar hasta un bloque también cuenta como «hacer algo»
        });
        let tabActual = 'entrada'; let peticiones = 0;
        p.on('console', (m) => { if (m.type() === 'error') apunta(v, tabActual, 'consola', m.text()); });
        p.on('pageerror', (e) => apunta(v, tabActual, 'error de página', e.message));
        p.on('request', () => { peticiones++; });
        p.on('requestfailed', (r) => apunta(v, tabActual, 'petición fallida', `${r.method()} ${r.url().replace(/^https?:\/\/[^/]+/, '')} ${r.failure()?.errorText}`));
        p.on('response', async (r) => { if (r.status() >= 400) apunta(v, tabActual, `HTTP ${r.status()}`, `${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 100)} → ${(await r.text().catch(() => '')).slice(0, 120)} | enviado: ${(r.request().postData() || '').slice(0, 100)}`); });
        p.on('dialog', (d) => d.dismiss().catch(() => {}));
        await p.goto(s[usuario].url, { waitUntil: 'networkidle' });
        await p.waitForTimeout(1200);
        const foto = async (tab, motivo) => { const f = `${v}-${tab}-${motivo}.png`; await p.screenshot({ path: path.join(CAPT, f) }).catch(() => {}); return f; };
        for (const tab of TABS) {
            tabActual = tab;
            const t0 = Date.now();
            await p.evaluate((t) => { location.hash = `dashboard/${t}`; }, tab);
            await p.waitForLoadState('domcontentloaded').catch(() => {});
            // «Lenta» = lo que tarda en dejar de poner «Cargando» (antes contaba también los clics de abajo).
            await p.waitForFunction(() => { const m = document.querySelector('main'); return m && m.innerText.trim().length > 40 && !/Cargando|Loading/.test(m.innerText); }, null, { timeout: 15000 }).catch(() => {});
            const tCarga = Date.now() - t0;
            await p.waitForTimeout(900);
            const vacia = await p.evaluate(() => document.body.innerText.trim().length);
            if (vacia < 40) { apunta(v, tab, 'pantalla vacía', `solo ${vacia} letras`); await foto(tab, 'vacia'); continue; }
            // Textos y desbordes
            const lay = await p.evaluate(() => {
                const ancho = document.documentElement.clientWidth; const out = { scrollH: document.documentElement.scrollWidth - ancho, cortados: [], fuera: [] };
                for (const el of document.querySelectorAll('main *')) {
                    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
                    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
                    const txt = (el.innerText || '').trim();
                    if (txt && el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && out.cortados.length < 4) out.cortados.push(txt.slice(0, 50));
                    if (r.right > ancho + 2 && r.left < ancho && txt && el.children.length === 0 && !el.closest('[class*=overflow-x], table, pre, code') && out.fuera.length < 4) out.fuera.push(txt.slice(0, 40));
                }
                return out;
            });
            let malo = false;
            if (lay.scrollH > 4) { apunta(v, tab, 'desborde horizontal', `la página es ${lay.scrollH}px más ancha que la pantalla`); malo = true; }
            if (lay.cortados.length) { apunta(v, tab, 'texto cortado', lay.cortados.join(' | ')); malo = true; }
            if (lay.fuera.length) { apunta(v, tab, 'texto fuera de pantalla', lay.fuera.join(' | ')); malo = true; }
            if (malo) await foto(tab, 'fallo');
            // Botones que no hacen nada
            const total = await p.locator('main button:visible, [role=main] button:visible').count().catch(() => 0);
            const n = Math.min(total, BOTONES);
            for (let k = 0; k < n; k++) {
                const bt = p.locator('main button:visible, [role=main] button:visible').nth(k);
                const etiqueta = ((await bt.innerText({ timeout: 1000 }).catch(() => '')) || (await bt.getAttribute('aria-label', { timeout: 1000 }).catch(() => '')) || '').trim().slice(0, 40);
                if (PELIGRO.test(etiqueta) || await bt.isDisabled({ timeout: 1000 }).catch(() => true)) continue;
                // Pestaña u opción ya elegida (aria-pressed / aria-current): pulsarla no tiene que hacer nada.
                if (await bt.evaluate((e) => e.getAttribute('aria-pressed') === 'true' || !!e.getAttribute('aria-current')).catch(() => false)) continue;
                const antes = await p.evaluate(() => ({ m: window.__mut, h: location.hash }));
                const pet = peticiones;
                const clic = await bt.click({ timeout: 2000 }).then(() => true, () => false);
                if (!clic) { apunta(v, tab, 'botón que no se puede pulsar', `«${etiqueta}» (tapado o fuera de pantalla)`); continue; }
                await p.waitForTimeout(300);
                const despues = await p.evaluate(() => ({ m: window.__mut, h: location.hash }));
                if (despues.m === antes.m && despues.h === antes.h && peticiones === pet) { apunta(v, tab, 'botón sin efecto', `«${etiqueta || '(sin texto)'}»`); malo = true; }
                await p.keyboard.press('Escape').catch(() => {});
                if (despues.h !== antes.h) { await p.evaluate((t) => { location.hash = `dashboard/${t}`; }, tab); await p.waitForTimeout(500); }
            }
            if (tCarga > 8000) apunta(v, tab, 'lenta', `${tCarga} ms en cargar`);
        }
        await ctx.close();
    }
    // Páginas públicas y portal
    const ctx = await b.newContext({ viewport: VISTAS.movil, deviceScaleFactor: 1 });
    const p = await ctx.newPage(); let tabActual = 'publicas';
    // /panel sin sesión manda al login de Discord, que en la demo no tiene claves (503): es lo esperado, no se apunta.
    p.on('console', (m) => m.type() === 'error' && !(tabActual === '/panel' && /status of 503/.test(m.text())) && apunta('movil', tabActual, 'consola', m.text()));
    p.on('pageerror', (e) => apunta('movil', tabActual, 'error de página', e.message));
    for (const ruta of (vistas.includes('movil') ? ['/', '/servidores', '/estado', '/novedades', '/cuenta', '/panel', '/ruta-que-no-existe', '/s/no-existe'] : [])) {
        tabActual = ruta;
        const r = await p.goto(`http://localhost:${PUERTO}${ruta}`, { waitUntil: 'networkidle' }).catch((e) => ({ status: () => `error ${e.message}` }));
        await p.waitForTimeout(500);
        const st = r.status(); const largo = await p.evaluate(() => document.body.innerText.length).catch(() => 0);
        const sc = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => 0);
        if (st >= 400 && !/ruta-que|no-existe/.test(ruta)) apunta('movil', ruta, `HTTP ${st}`, 'página pública rota');
        if (largo < 40) apunta('movil', ruta, 'pantalla vacía', `${largo} letras`);
        if (sc > 4) apunta('movil', ruta, 'desborde horizontal', `${sc}px`);
        informe.push({ v: 'movil', tab: ruta, tipo: 'ok', txt: `HTTP ${st}, ${largo} letras` });
    }
    // Mi cuenta como miembro (portal)
    await ctx.close(); await b.close();
    const vistos = new Map();
    for (const i of informe.filter((x) => x.tipo !== 'ok')) { const k = `${i.tipo} · ${i.txt.slice(0, 120)}`; if (!vistos.has(k)) vistos.set(k, []); vistos.get(k).push(`${i.v}:${i.tab}`); }
    const lineas = [`Secciones: ${TABS.length} · vistas: ${vistas.join(', ')} · incidencias: ${informe.filter((x) => x.tipo !== 'ok').length} (${vistos.size} distintas)`, ''];
    for (const [k, donde] of [...vistos.entries()].sort((a, c) => c[1].length - a[1].length)) lineas.push(`■ ${k}\n   en ${[...new Set(donde)].slice(0, 10).join(' · ')}${donde.length > 10 ? ` … (${donde.length})` : ''}`);
    lineas.push('', ...informe.filter((x) => x.tipo === 'ok').map((x) => `ok ${x.tab} ${x.txt}`));
    fs.writeFileSync(path.join(__dirname, `panel-informe-${vistas.join('-')}.txt`), lineas.join('\n'));
    console.log(lineas[0]);
})().catch((e) => { console.error(e); process.exit(1); });
