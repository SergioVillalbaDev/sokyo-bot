// Perfil GENERAL del bot (2.5.10, utils/perfilBot.js → estadoGeneral/aplicarGeneral): foto y banner en todos los servidores.
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const P = require('../utils/perfilBot.js');

// PNG de 1×1 en data URL.
const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function cliente({ falla = null } = {}) {
    const usuario = { id: '123', username: 'Sokyo', avatar: 'aa', banner: null };
    const peticiones = [];
    return {
        peticiones,
        user: { fetch: async () => usuario },
        rest: {
            get: async () => ({ ...usuario }),
            patch: async (ruta, { body }) => {
                peticiones.push({ ruta, body });
                if (falla) throw new Error(falla);
                if (body.banner !== undefined) usuario.banner = body.banner ? 'bb' : null;
                if (body.avatar) usuario.avatar = 'a_cc';
                return { ...usuario };
            },
        },
    };
}

describe('perfil general del bot', () => {
    beforeEach(() => P._reiniciar());
    it('pone el banner general en la cuenta del bot (/users/@me) y lo enseña', async () => {
        const c = cliente();
        const r = await P.aplicarGeneral(c, { banner: png1x1 });
        assert.ok(r.ok, r.error);
        assert.strictEqual(c.peticiones[0].ruta, '/users/@me');
        assert.match(c.peticiones[0].body.banner, /^data:image\/png;base64,/);
        assert.strictEqual(r.bannerUrl, 'https://cdn.discordapp.com/banners/123/bb.png?size=1024');
    });
    it('la foto animada sale como GIF', async () => {
        const r = await P.aplicarGeneral(cliente(), { avatar: png1x1 });
        assert.match(r.avatarUrl, /a_cc\.gif/);
    });
    it('el banner se puede quitar, la foto general no', async () => {
        const c = cliente();
        assert.ok((await P.aplicarGeneral(c, { banner: null })).ok);
        assert.strictEqual(c.peticiones[0].body.banner, null);
        P._reiniciar();
        assert.strictEqual((await P.aplicarGeneral(cliente(), { avatar: null })).codigo, 'noQuitar'); // 2.9.0: código propio (antes compartía «noImagen»)
    });
    it('un cambio cada 2 minutos; si Discord pide esperar, se dice y no cuenta', async () => {
        const c = cliente();
        await P.aplicarGeneral(c, { banner: png1x1 });
        assert.strictEqual((await P.aplicarGeneral(c, { banner: png1x1 })).codigo, 'espera');
        P._reiniciar();
        const r = await P.aplicarGeneral(cliente({ falla: 'You are changing your avatar too fast' }), { avatar: png1x1 });
        assert.strictEqual(r.codigo, 'esperaLarga'); // 2.9.0: lo limita Discord, no los 2 minutos
        assert.ok((await P.aplicarGeneral(cliente(), { banner: png1x1 })).ok, 'tras un fallo se puede volver a probar');
    });
    it('lo que no es una imagen no se manda', async () => {
        const c = cliente();
        assert.strictEqual((await P.aplicarGeneral(c, { banner: 'data:text/plain;base64,aG9sYQ==' })).codigo, 'noImagen');
        assert.strictEqual(c.peticiones.length, 0);
    });
});
