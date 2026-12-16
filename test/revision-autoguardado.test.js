// ============================================================================
// Revisión total · CAL-0012: en las secciones con autoguardado, lo que se tocaba
// nada más abrir (antes de 1,2 s) se tomaba por algo del servidor y se perdía sin
// avisar. Y al revés: el gesto que ABRE la sección (el keyup del Enter de Ctrl + K,
// el click de un toque en curso) no puede contar como tocarla, o lo que copia la vista
// del servidor un poco después se guardaba solo. La decisión está en
// sokyo-panelFRONTEND/src/lib/origenCambio.js (la usa hooks/useAutoguardado.js).
// ============================================================================
const { describe, it, before } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

let O;
before(async () => {
    const f = path.join(__dirname, '..', 'sokyo-panelFRONTEND', 'src', 'lib', 'origenCambio.js');
    O = await import(pathToFileURL(f).href);
});

// La sección queda lista en t = 10 000.
const LISTO = 10_000;
// Reproduce una serie de eventos del navegador: [[tipo, t, repetida?], …].
const eventos = (lista, desde) => lista.reduce(
    (e, [tipo, ahora, repetida]) => O.registrarEvento(e, { tipo, ahora, repetida: !!repetida }),
    desde || O.SIN_INTERACCION,
);
const servidor = (ahora, interaccion, extra = {}) =>
    O.esCambioDelServidor({ ahora, listoDesde: LISTO, interaccion, ...extra });
// Clic con el ratón en t: pointerdown, pointerup y click.
const clic = (t) => [['pointerdown', t], ['pointerup', t + 60], ['click', t + 61]];
// Abrir la sección con Ctrl + K → escribir → Enter: el keydown abre (antes de LISTO) y
// el keyup llega 80 ms DESPUÉS de que la sección esté pintada.
const abrirConTeclado = [
    ['keydown', LISTO - 900], ['keyup', LISTO - 850],             // Ctrl + K
    ['keydown', LISTO - 600], ['input', LISTO - 599], ['keyup', LISTO - 560], // escribir
    ['keydown', LISTO - 40], ['keyup', LISTO + 80],               // Enter
];
const abrirConClic = clic(LISTO - 200);

describe('origen de un cambio en el autoguardado (CAL-0012)', () => {
    it('los valores son los de siempre', () => {
        assert.strictEqual(O.ARRANQUE, 1200);
        assert.strictEqual(O.MARGEN_INTERACCION, 1500);
    });

    describe('lo que toca la persona se guarda, también nada más abrir', () => {
        it('clic a los 200 ms de abrir', () => {
            assert.strictEqual(servidor(LISTO + 262, eventos([...abrirConClic, ...clic(LISTO + 200)])), false);
        });
        it('clic a los 700 ms de abrir (tras abrir con el teclado)', () => {
            assert.strictEqual(servidor(LISTO + 762, eventos([...abrirConTeclado, ...clic(LISTO + 700)])), false);
        });
        it('interruptor con Enter (cambia en el keydown, antes del keyup)', () => {
            assert.strictEqual(servidor(LISTO + 301, eventos([...abrirConClic, ['keydown', LISTO + 300]])), false);
        });
        it('escribir a los 150 ms', () => {
            assert.strictEqual(servidor(LISTO + 152, eventos([...abrirConTeclado, ['keydown', LISTO + 150], ['input', LISTO + 151]])), false);
        });
        it('un lector de pantalla que pulsa sin eventos de puntero ni de teclado', () => {
            assert.strictEqual(servidor(LISTO + 5001, eventos([...abrirConClic, ['click', LISTO + 5000]])), false);
        });
        it('marcarInteraccion justo antes de cambiar (subir un GIF), también al abrir', () => {
            assert.strictEqual(servidor(LISTO + 400, O.marcarAhora(eventos(abrirConTeclado), LISTO + 399)), false);
            assert.strictEqual(servidor(LISTO + 30_000, O.marcarAhora(eventos(abrirConClic), LISTO + 30_000)), false);
        });
    });

    describe('lo que llega del servidor no se guarda', () => {
        it('la carga del servidor a los 300 ms sin tocar nada', () => {
            assert.strictEqual(servidor(LISTO + 300, eventos(abrirConClic)), true);
            assert.strictEqual(servidor(LISTO + 300, O.SIN_INTERACCION), true);
            assert.strictEqual(servidor(LISTO, eventos(abrirConClic)), true);
        });
        it('abriendo con Ctrl + K → Enter: el keyup que llega tras pintarse no cuenta', () => {
            const e = eventos(abrirConTeclado);
            assert.strictEqual(servidor(LISTO + 300, e), true);
            // Ni pasado el arranque, aunque esté dentro del margen del keyup.
            assert.strictEqual(servidor(LISTO + 1300, e), true);
        });
        it('abriendo con Enter en el menú (keydown abre, keyup y click después)', () => {
            const e = eventos([['keydown', LISTO - 30], ['click', LISTO - 29], ['keyup', LISTO + 90]]);
            assert.strictEqual(servidor(LISTO + 400, e), true);
        });
        it('un clic que ya estaba en curso al abrir (pointerup/click después de pintarse)', () => {
            const e = eventos([['pointerdown', LISTO - 50], ['pointerup', LISTO + 20], ['click', LISTO + 21]]);
            assert.strictEqual(servidor(LISTO + 300, e), true);
        });
        it('el change del buscador al perder el foco tras el Enter tampoco', () => {
            const e = eventos([...abrirConTeclado, ['change', LISTO + 85]]);
            assert.strictEqual(servidor(LISTO + 300, e), true);
        });
        it('tecla mantenida desde antes de abrir (keydown repetidos)', () => {
            const e = eventos([['keydown', LISTO - 40], ['keydown', LISTO + 30, true], ['keydown', LISTO + 60, true], ['keyup', LISTO + 90]]);
            assert.strictEqual(servidor(LISTO + 300, e), true);
        });
        it('el eco del propio guardado (tras la espera de 1,5 s + la petición)', () => {
            const e = eventos([...abrirConClic, ...clic(LISTO + 4000)]);
            assert.strictEqual(servidor(LISTO + 4061 + 1500 + 250, e), true);
        });
        it('lejos de la apertura: tocar es de la persona, lo que llega solo es del servidor', () => {
            const e = eventos([...abrirConClic, ...clic(LISTO + 59_900)]);
            assert.strictEqual(servidor(LISTO + 60_000, e), false);
            assert.strictEqual(servidor(LISTO + 62_000, e), true);
        });
    });

    describe('tocar y luego una respuesta del servidor', () => {
        const e = () => eventos([...abrirConClic, ...clic(LISTO + 200)]);
        it('dentro del margen: de la persona (ante la duda, se guarda)', () => {
            assert.strictEqual(servidor(LISTO + 600, e()), false);
            assert.strictEqual(servidor(LISTO + 261 + O.MARGEN_INTERACCION, e()), false);
        });
        it('pasado el margen: del servidor', () => {
            assert.strictEqual(servidor(LISTO + 262 + O.MARGEN_INTERACCION, e()), true);
            assert.strictEqual(servidor(LISTO + 5000, e()), true);
        });
    });

    describe('registrarEvento', () => {
        it('el keyup/click/input forma parte del gesto que empezó con keydown/pointerdown', () => {
            const e = eventos([['keydown', 100], ['keyup', 180]]);
            assert.deepStrictEqual(e, { ultima: 180, inicio: 100, gesto: 100 });
        });
        it('sin gesto reciente, empieza en ese momento', () => {
            const e = eventos([['keydown', 100], ['click', 100 + O.GESTO_MAX + 1]]);
            assert.strictEqual(e.inicio, 100 + O.GESTO_MAX + 1);
            assert.strictEqual(eventos([['input', 50]]).inicio, 50);
        });
        it('un keydown repetido no empieza otro gesto', () => {
            const e = eventos([['keydown', 100], ['keydown', 400, true]]);
            assert.strictEqual(e.inicio, 100);
        });
    });

    describe('solo borrador (Creador de mensajes, useBorrador)', () => {
        const borrador = (ahora, e) => servidor(ahora, e, { soloBorrador: true });
        it('al abrir sin tocar (o con el keyup del Enter que la abrió): lo de partida', () => {
            assert.strictEqual(borrador(LISTO + 300, eventos(abrirConClic)), true);
            assert.strictEqual(borrador(LISTO + 300, eventos(abrirConTeclado)), true);
        });
        it('al abrir tocando: de la persona', () => {
            assert.strictEqual(borrador(LISTO + 262, eventos([...abrirConClic, ...clic(LISTO + 200)])), false);
        });
        it('pasado el arranque, todo es de la persona aunque no haya tocado nada', () => {
            assert.strictEqual(borrador(LISTO + O.ARRANQUE, eventos(abrirConClic)), false);
            assert.strictEqual(borrador(LISTO + 60_000, eventos([...abrirConClic, ...clic(LISTO + 200)])), false);
        });
    });
});
