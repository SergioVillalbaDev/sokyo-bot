// 2.6.9: arreglos del informe del probador y del usuario novato (docs/agentes/informe-pruebas.md).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const leer = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');

function interaccionFalsa({ componente = true, replied = false } = {}) {
    const i = {
        guildId: null, replied, deferred: false, respuestas: [],
        isMessageComponent: () => componente, isModalSubmit: () => false,
        reply: async (r) => { i.respuestas.push(r); i.replied = true; },
    };
    return i;
}

test('un botón que nadie reconoce recibe un aviso amable (no «La aplicación no ha respondido»)', async () => {
    const { avisarSiSinRespuesta } = require('../events/interactionCreate.js');
    const i = interaccionFalsa();
    assert.strictEqual(await avisarSiSinRespuesta(i, 5), true);
    assert.strictEqual(i.respuestas.length, 1);
    assert.match(i.respuestas[0].content, /versión antigua|older version/);
    assert.strictEqual(i.respuestas[0].flags, 64);
});

test('si el botón ya se contestó, no se avisa; y los comandos no pasan por ahí', async () => {
    const { avisarSiSinRespuesta } = require('../events/interactionCreate.js');
    const ya = interaccionFalsa({ replied: true });
    assert.strictEqual(await avisarSiSinRespuesta(ya, 5), false);
    assert.strictEqual(ya.respuestas.length, 0);
    assert.strictEqual(avisarSiSinRespuesta(interaccionFalsa({ componente: false }), 5), null);
});

test('/ayuda no repite «Lo básico: Lo básico» (zona con una sola función del mismo nombre)', () => {
    const A = require('../utils/ayuda.js');
    for (const idioma of ['es', 'en']) {
        const campos = A.mensajeAyuda(idioma, '!', { cfg: {} }).embeds[0].data.fields;
        for (const f of campos) assert.notStrictEqual(f.name.replace(/^\S+\s/, ''), f.value.replace(/^⚪ /, ''), f.name);
    }
});

test('el cofre gratis se usa al abrir un cofre del mismo tipo antes de cobrar oro', () => {
    const src = leer('utils/cofres.js');
    assert.match(src, /if \(!ticket && await Pase\.usarTicket\(guildId, userId, `cofre_\$\{cofre\}`\)/);
    const X = require('../utils/paseNucleo.js');
    for (const c of Object.keys(require('../utils/cofresNucleo.js').COFRES)) assert.ok(X.TICKETS[`cofre_${c}`], `falta el ticket cofre_${c}`);
});

test('panel: Bromas no lee el formulario antes de tenerlo; Colores no manda filas sin nombre', () => {
    assert.doesNotMatch(leer('sokyo-panelFRONTEND/src/components/dashboard/views/BromasView.jsx'), /Number\(form\.duracionMin\)/);
    const colores = leer('sokyo-panelFRONTEND/src/components/dashboard/views/ColoresNombreView.jsx');
    assert.match(colores, /useModulo\(dash, 'colores', \{ limpiar: soloCompletos \}\)/);
    assert.match(leer('sokyo-panelFRONTEND/src/hooks/useModulo.js'), /limpiar \? limpiar\(form\) : form/);
});

test('panel: las secciones del propietario abiertas por enlace no se pintan a quien no lo es', () => {
    const dash = leer('sokyo-panelFRONTEND/src/components/dashboard/Dashboard.jsx');
    assert.match(dash, /esSoloPropietario\(activeTab\) && !puedeVerPropietario\(\)/);
    for (const f of ['es', 'en']) assert.match(leer(`sokyo-panelFRONTEND/src/i18n/locales/${f}.panel.js`), /soloPropietario: \{ titulo:/);
});

test('panel: las ventanas que tapaban botones se cierran con Escape', () => {
    for (const v of ['RolesView', 'CentroMandoView', 'CanalesView', 'PanelesView', 'TiposSancionView']) {
        assert.match(leer(`sokyo-panelFRONTEND/src/components/dashboard/views/${v}.jsx`), /useCerrarConEscape\(/, v);
    }
});
