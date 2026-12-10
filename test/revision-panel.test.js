// ============================================================================
// Revisión total (diciembre 2026), tanda 3: el panel por dentro.
//   CAL-0050: en el tema Oscuro la marca es casi blanca: el texto encima va con `text-on-brand`.
//   CAL-0052: el interruptor de las tarjetas dice cómo está (no «Activado» fijo).
//   CAL-0053: la foto de respaldo no se pide fuera ni en bucle.
//   CAL-0026: «cargando» el plan nunca es Free.
//   CAL-0020: el historial de cambios sabe la sección y el nombre de cada ajuste.
//   CAL-0024: borrar un sticker pide confirmación.
//   CAL-0021: /api/mis-permisos dice si es administrador.
// ============================================================================
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const RAIZ = path.join(__dirname, '..');
const PANEL = path.join(RAIZ, 'sokyo-panelFRONTEND', 'src');
const leer = (...p) => fs.readFileSync(path.join(PANEL, ...p), 'utf8');
const locale = async (nombre) => (await import(pathToFileURL(path.join(PANEL, 'i18n', 'locales', `${nombre}.js`)).href)).default;

function archivos(dir) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...archivos(p));
        else if (/\.(jsx?|tsx?)$/.test(e.name)) out.push(p);
    }
    return out;
}

describe('Panel: texto legible encima del color de marca (CAL-0050)', () => {
    it('ninguna clase junta bg-brand / bg-gradient-brand con text-white', () => {
        const malos = [];
        for (const f of archivos(PANEL)) {
            const s = fs.readFileSync(f, 'utf8');
            for (const m of s.matchAll(/(["'`])((?:(?!\1).)*)\1/g)) {
                const lit = m[2];
                if (/(?<![\w:-])bg-(?:gradient-)?brand(?![\w/-])/.test(lit) && /(?<![\w:-])text-white(?![\w/-])/.test(lit)) {
                    malos.push(`${path.relative(PANEL, f)}: ${lit.slice(0, 80)}`);
                }
            }
        }
        assert.deepStrictEqual(malos, [], 'usa text-on-brand');
    });
    it('hay red de seguridad en el CSS', () => {
        assert.match(leer('index.css'), /\.bg-gradient-brand\.text-white, \.bg-brand\.text-white \{ color: var\(--on-brand\); \}/);
    });
});

describe('Panel: interruptores (CAL-0052)', () => {
    it('la cabecera de tarjeta dice Encendido/Apagado según el estado', () => {
        const s = leer('components', 'dashboard', 'views', 'crecimientoShared.jsx');
        assert.ok(!s.includes("t('dashboard.crec_v.enable')"), 'sigue el «Activado» fijo');
        assert.match(s, /dashboard\.crec_v\.encendido/);
        assert.match(s, /dashboard\.crec_v\.apagado/);
    });
    it('el Toggle acepta un nombre accesible', () => {
        assert.match(leer('components', 'ui', 'primitives.jsx'), /aria-label=\{etiqueta \|\| undefined\}/);
    });
});

describe('Panel: foto de respaldo (CAL-0053)', () => {
    it('Avatar no pide la foto a ui-avatars ni repite el onError', () => {
        const s = leer('components', 'ui', 'primitives.jsx');
        assert.ok(!s.includes('ui-avatars'), 'manda el nombre fuera');
        assert.ok(!/onError=\{\(e\) => \{ e\.currentTarget\.src/.test(s), 'bucle de onError');
    });
});

describe('Panel: plan cargando (CAL-0026)', () => {
    it('bloqueadoPorPlan solo bloquea con esPremium === false', () => {
        assert.match(leer('components', 'dashboard', 'navConfig.js'), /bloqueadoPorPlan = \(item, esPremium, esOwner\) => !!item\.premium && esPremium === false && !esOwner/);
    });
});

describe('Panel: stickers (CAL-0024)', () => {
    it('borrar un sticker pide confirmación', () => {
        assert.match(leer('components', 'dashboard', 'views', 'ExpresionesView.jsx'), /window\.confirm\(t\('dashboard\.expr_v\.confirmDeleteSticker'/);
    });
});

describe('API: /api/mis-permisos dice si es administrador (CAL-0021)', () => {
    it('responde `admin`', () => {
        const s = fs.readFileSync(path.join(RAIZ, 'api', 'server.js'), 'utf8');
        const ruta = s.slice(s.indexOf("app.get('/api/mis-permisos'"), s.indexOf("app.get('/api/mis-permisos'") + 1600);
        assert.match(ruta, /admin: true/);
        assert.match(ruta, /res\.json\(\{ areas, admin: false \}\)/);
    });
});

describe('Historial de cambios (CAL-0020)', () => {
    const { seccionDe } = require('../utils/historialCambios.js');
    it('las secciones de diversión y crecimiento tienen su sitio (no «Otros»)', () => {
        const esperado = {
            'casino.activo': 'com-casino', 'compis.anime': 'com-compis', 'mascota.activo': 'com-mascota', 'liga.activo': 'crec-liga',
            'tienda.activo': 'com-tienda', 'coloresNombre.activo': 'roles-colores', 'bromas.activo': 'com-bromas', 'combate.activo': 'com-casino',
            'crecimiento.bump.canalId': 'crec-bump', 'crecimiento.votos.rolId': 'crec-votos', 'crecimiento.invitaciones.activo': 'crec-invitaciones',
        };
        for (const [ruta, tab] of Object.entries(esperado)) assert.strictEqual(seccionDe(ruta), tab, ruta);
    });
    it('cada parte del nombre de un ajuste tiene texto en es y en', async () => {
        const ServidorConfig = require('../models/ServidorConfig.js');
        const { esInterno } = require('../utils/camposInternos.js');
        const rutas = Object.keys(ServidorConfig.schema.paths)
            .filter((p) => !['_id', '__v', 'guildId'].includes(p) && !esInterno(p))
            .map((p) => p.replace(/\.\$\*/g, ''));
        for (const idioma of ['es', 'en']) {
            const campos = (await locale(`${idioma}.panel`)).dashboard.cambios.campos;
            const faltan = [...new Set(rutas.flatMap((r) => r.split('.')).filter((p) => !campos[p]))];
            assert.deepStrictEqual(faltan, [], `faltan en dashboard.cambios.campos (${idioma})`);
        }
    });
});
