// 2.7.29: el panel en el móvil (gestos del menú lateral y espaciado común).
const { describe, it, before } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, 'sokyo-panelFRONTEND', 'src', rel), 'utf8');

describe('Gestos del menú lateral', () => {
    let G;
    before(async () => {
        G = await import(pathToFileURL(path.join(RAIZ, 'sokyo-panelFRONTEND', 'src', 'hooks', 'useGestoMenu.js')).href);
    });

    it('abrir nunca empieza en el filo izquierdo (gesto «atrás» de Safari y Android) sino desde dentro (2.9.13)', () => {
        assert.ok(G.FILO >= 40, 'el filo de la pantalla es del sistema');
        for (const x of [0, 5, 12, 20, 32, 39]) assert.strictEqual(G.puedeEmpezarAbrir(x, 390), false, `x=${x}`);
        for (const x of [40, 60, 100, 130]) assert.strictEqual(G.puedeEmpezarAbrir(x, 390), true, `x=${x}`);
        assert.strictEqual(G.puedeEmpezarAbrir(140, 390), false, 'más allá de un tercio no');
        assert.strictEqual(G.zonaAbrir(300).hasta, 110, 'pantallas estrechas: al menos 110 px');
        assert.strictEqual(G.zonaAbrir(900).hasta, 300);
    });
    it('dirección: solo lo claramente horizontal es del menú', () => {
        assert.strictEqual(G.direccion({ modo: 'abrir', dx: 4, dy: 3 }), 'esperar');
        assert.strictEqual(G.direccion({ modo: 'abrir', dx: 30, dy: 5 }), 'si');
        assert.strictEqual(G.direccion({ modo: 'abrir', dx: 30, dy: 25 }), 'no', 'diagonal: es desplazar');
        assert.strictEqual(G.direccion({ modo: 'abrir', dx: 5, dy: 40 }), 'no', 'vertical');
        assert.strictEqual(G.direccion({ modo: 'abrir', dx: -30, dy: 0 }), 'no', 'hacia la izquierda no abre');
        assert.strictEqual(G.direccion({ modo: 'cerrar', dx: -30, dy: 10 }), 'si');
        assert.strictEqual(G.direccion({ modo: 'cerrar', dx: 30, dy: 0 }), 'no');
    });
    it('«atrás» del navegador cierra el menú y olvida el gesto a medias', () => {
        assert.match(leer('components/dashboard/Dashboard.jsx'), /setMobileOpen\(false\); \/\/ «atrás» con el menú abierto/);
        assert.match(leer('hooks/useGestoMenu.js'), /addEventListener\('popstate', alVolver\)/);
    });
    it('al soltar: un tercio del menú o un gesto rápido', () => {
        assert.strictEqual(G.decidir({ modo: 'abrir', dx: 120, ancho: 284, ms: 600 }), true);
        assert.strictEqual(G.decidir({ modo: 'abrir', dx: 50, ancho: 284, ms: 600 }), false);
        assert.strictEqual(G.decidir({ modo: 'abrir', dx: 60, ancho: 284, ms: 60 }), true);
        assert.strictEqual(G.decidir({ modo: 'cerrar', dx: -120, ancho: 284, ms: 600 }), false);
        assert.strictEqual(G.decidir({ modo: 'cerrar', dx: -30, ancho: 284, ms: 600 }), true);
        assert.strictEqual(G.decidir({ modo: 'cerrar', dx: -60, ancho: 284, ms: 60 }), false);
    });
    it('no se activa sobre deslizadores, campos, zonas de arrastre ni lo marcado', () => {
        const s = leer('hooks/useGestoMenu.js');
        for (const x of ['input', 'textarea', 'select', '[role="slider"]', '[draggable="true"]', '.touch-none', '[data-sin-gesto]']) assert.ok(s.includes(x), x);
        assert.match(s, /prefers-reduced-motion/);
        assert.match(s, /Math\.abs\(dy\) > Math\.abs\(dx\)/, 'lo vertical es desplazar la página');
    });
    it('el panel lo usa y el menú se mueve con «translate» (Tailwind v4), no con «transform»', () => {
        assert.match(leer('components/dashboard/Dashboard.jsx'), /useGestoMenu\(mobileOpen, setMobileOpen\)/);
        const sb = leer('components/dashboard/Sidebar.jsx');
        assert.match(sb, /transition-\[translate,width\]/);
        assert.match(sb, /motion-reduce:transition-none/);
        assert.match(sb, /data-velo-menu/);
        assert.match(leer('hooks/useGestoMenu.js'), /style\.translate =/);
    });
});

describe('Espaciado del panel en el móvil (estilos comunes)', () => {
    const css = leer('dashboard.css');
    it('lo que se pulsa mide al menos 44 px en pantallas táctiles', () => {
        const i = css.indexOf('@media (pointer: coarse) and (max-width: 1023px)');
        assert.ok(i > 0);
        assert.match(css.slice(i), /min-height: 44px/);
        assert.match(css.slice(i), /min-width: 44px/);
    });
    it('las reglas del móvil van sin capa (ganan a las utilidades) y solo en pantallas estrechas', () => {
        const i = css.indexOf('2.7.29: el panel en el móvil');
        assert.ok(i > css.lastIndexOf('@layer components {'), 'fuera de @layer components');
        assert.match(css.slice(i), /@media \(max-width: 639px\)/);
    });
    it('los paneles pegajosos que hacen falta en el móvil lo dicen', () => {
        // Automod se guarda solo (2.8.5): su barra ya no se queda pegada en el móvil tapando campos.
        assert.match(leer('components/dashboard/views/AutomodView.jsx'), /useAutoguardado/);
        assert.match(leer('components/dashboard/views/OrdenarCanales.jsx'), /data-pegado-movil/);
    });
});
