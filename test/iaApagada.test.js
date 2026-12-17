// La IA está apagada de momento (IA_ACTIVA en utils/ia.js): no debe verse ni usarse en ningún sitio.
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

delete process.env.IA_ACTIVA;
process.env.ANTHROPIC_API_KEY = 'clave-falsa-de-prueba';
const ia = require('../utils/ia.js');

const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

describe('IA apagada de momento', () => {
    it('el interruptor está apagado y, aun con clave, la IA no está disponible', () => {
        assert.strictEqual(ia.IA_ACTIVA, false);
        assert.strictEqual(ia.iaDisponible(), false);
        assert.strictEqual(ia.getIA(), null);
    });

    it('/premium no promete IA', () => {
        const s = leer('slash', 'premium.js');
        assert.ok(!/\bIA\b|\bAI\b/.test(s), 'slash/premium.js menciona la IA');
    });

    it('los planes y la landing no venden IA (es y en)', () => {
        for (const f of ['es.js', 'en.js']) {
            const s = leer('sokyo-panelFRONTEND', 'src', 'i18n', 'locales', f);
            assert.ok(!/usos de IA|AI uses|moderación con IA|AI moderation|inteligencia artificial|Anthropic/.test(s), `${f} vende IA`);
        }
        for (const f of ['es.panel.js', 'en.panel.js']) {
            const s = leer('sokyo-panelFRONTEND', 'src', 'i18n', 'locales', f);
            assert.ok(!/usos de IA|AI uses|Moderación con IA y|AI moderation & full|IA en tickets|AI in tickets/.test(s), `${f} vende IA en los planes`);
        }
        const html = leer('sokyo-panelFRONTEND', 'index.html');
        assert.ok(!/con IA|AI moderation/.test(html), 'index.html menciona la IA');
        assert.ok(!/\bIA\b/.test(leer('utils', 'descripcionBot.js')));
    });

    it('el panel esconde los botones de IA salvo que el servidor diga iaActiva', () => {
        const vistas = path.join('sokyo-panelFRONTEND', 'src', 'components', 'dashboard', 'views');
        assert.match(leer(vistas, 'AutomodView.jsx'), /configServidor\.iaActiva && \(/);
        assert.match(leer(vistas, 'TicketsAjustesView.jsx'), /c\.iaActiva && \(/);
        assert.match(leer(vistas, 'ChatView.jsx'), /iaActiva && \(/);
        assert.match(leer(vistas, 'AnaliticaView.jsx'), /a\.iaActiva && \(/);
        assert.match(leer(vistas, 'PlanesView.jsx'), /billing\.iaActiva/);
    });
});
