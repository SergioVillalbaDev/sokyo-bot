// ============================================================================
// Estilo de los textos que ve la gente (docs/agentes/textos.md): sin rayas
// largas para unir frases y sin emojis de adorno en masa.
// ============================================================================
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const BOT = ['slash', 'comandos', 'utils', 'events'];
const PANEL = ['sokyo-panelFRONTEND/src/i18n/locales', 'sokyo-panelFRONTEND/src/components'];

// Líneas de código sin los comentarios (en los comentarios se escribe como se quiera).
function lineas(carpetas) {
    return carpetas.flatMap((c) => fs.readdirSync(path.join(RAIZ, c), { recursive: true })
        .filter((f) => /\.jsx?$/.test(f))
        .flatMap((f) => fs.readFileSync(path.join(RAIZ, c, f), 'utf8')
            // Las redacciones de fábrica viejas se guardan tal cual, para reconocerlas.
            .replace(/const ANTERIORES = \[[\s\S]*?\n\];/, (m) => m.replace(/[^\n]/g, ''))
            .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
            // El selector de emojis los lista todos: no es texto.
            .replace(/const [A-Z_]+ = \[\s*\n(\s*'\p{Extended_Pictographic}[^\n]*\n)+\];/gu, (m) => m.replace(/[^\n]/g, ''))
            .split('\n')
            .map((l, i) => ({ donde: `${c}/${f}:${i + 1}`, texto: l.replace(/(^|[\s;,{(])\/\/.*$/, '$1') }))));
}

// Las novedades de versiones ya publicadas no se reescriben.
const sinHistorico = (l) => !l.donde.startsWith('utils/novedades.js');

const TOPE_BOT = 195;
const TOPE_PANEL = 45;

describe('estilo de los textos', () => {
    it('sin rayas largas para unir frases («—» suelta, como hueco vacío, sí vale)', () => {
        const malas = lineas([...BOT, ...PANEL]).filter(sinHistorico)
            .filter((l) => l.texto.replace(/(['"`>])—(['"`<])/g, '').includes('—'))
            .map((l) => `${l.donde} ${l.texto.trim().slice(0, 90)}`);
        assert.deepStrictEqual(malas, [], 'Usa punto, coma, dos puntos o paréntesis');
    });

    // Los que quedan son iconos con significado (cohete del casino, polvo y brillantes ✨,
    // botón de participar…). Si esto falla, seguramente has puesto uno de adorno.
    it('✨🎉🚀💡 solo como icono, no de adorno', () => {
        const cuenta = (carpetas) => lineas(carpetas).filter(sinHistorico)
            .reduce((n, l) => n + (l.texto.match(/✨|🎉|🚀|💡/gu) || []).length, 0);
        const bot = cuenta(BOT);
        const panel = cuenta(PANEL);
        assert.ok(bot <= TOPE_BOT, `bot: ${bot} (tope ${TOPE_BOT})`);
        assert.ok(panel <= TOPE_PANEL, `panel: ${panel} (tope ${TOPE_PANEL})`);
    });

    it('ningún texto empieza celebrando («¡Listo!», «¡Genial!», «¡Perfecto!»)', () => {
        const malas = lineas([...BOT, ...PANEL]).filter(sinHistorico)
            .filter((l) => /['"`](✅ )?¡(Listo|Genial|Perfecto)!/u.test(l.texto))
            .map((l) => l.donde);
        assert.deepStrictEqual(malas, []);
    });
});
