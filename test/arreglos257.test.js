// 2.5.7: /menu con botones repetidos (Discord lo rechazaba entero) y perfil del bot que enseñaba «sin banner» tras guardar.
const { describe, it } = require('node:test');
const assert = require('node:assert');
console.log = () => {}; // los tests no escriben por stdout
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

describe('/menu sin botones repetidos', () => {
    it('quita el repetido (se queda el primero) y las filas que se quedan vacías', () => {
        const { sinRepetidos } = require('../utils/menu.js');
        const b = (id) => new ButtonBuilder().setCustomId(id).setLabel(id).setStyle(ButtonStyle.Primary);
        const enlace = new ButtonBuilder().setURL('https://x.y').setLabel('web').setStyle(ButtonStyle.Link);
        const filas = [new ActionRowBuilder().addComponents(b('menu:hoy:carta:U'), b('a')), new ActionRowBuilder().addComponents(b('menu:hoy:carta:U')), new ActionRowBuilder().addComponents(b('a'), enlace)];
        const r = sinRepetidos(filas).map((f) => f.components.map((c) => c.data.custom_id || 'enlace'));
        assert.deepStrictEqual(r, [['menu:hoy:carta:U', 'a'], ['enlace']]);
    });
});

describe('perfil del bot (2.5.7)', () => {
    const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48]).toString('base64')}`;
    const servidor = (respuesta) => {
        const pedidos = [];
        return { pedidos, guild: { id: 'G', client: { user: { id: 'B', username: 'S', displayAvatarURL: () => 'x' }, rest: { patch: async () => respuesta } },
            members: { me: { permissions: { has: () => true } }, fetch: async (o) => { pedidos.push(o); } } } };
    };
    it('tras guardar se pide a Discord de verdad (no la copia de antes)', async () => {
        const P = require('../utils/perfilBot.js'); P._reiniciar();
        require('../models/ServidorConfig.js').updateOne = async () => ({});
        const { guild, pedidos } = servidor({ banner: 'a_123' });
        const r = await P.aplicar(guild, {}, { banner: PNG }, { propietario: true });
        assert.ok(r.ok && !r.aviso);
        assert.deepStrictEqual(pedidos[0], { user: 'B', force: true });
    });
    it('si Discord acepta pero no pone el banner, se avisa y queda apuntado', async () => {
        const P = require('../utils/perfilBot.js'); P._reiniciar();
        const { guild } = servidor({ banner: null });
        const r = await P.aplicar(guild, {}, { banner: PNG }, { propietario: true });
        assert.match(r.aviso, /banner/);
        assert.match(require('../utils/erroresDiscord.js').erroresRecientes()[0].mensaje, /banner/);
    });
});
