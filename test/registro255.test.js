// 2.5.5: imágenes de los mensajes borrados en el registro (utils/imagenesBorradas.js): copia pequeña al borrar,
// adjunta en el canal de registro y con caducidad en el disco.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
console.log = () => {}; // los tests no escriben por stdout
const I = require('../utils/imagenesBorradas.js');

const G = '123456789012345678';
let servidor; let base;
function pngGrande() {
    const { createCanvas } = require('@napi-rs/canvas');
    const c = createCanvas(1600, 900); const ctx = c.getContext('2d');
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `hsl(${i * 9},70%,50%)`; ctx.fillRect(i * 40, 0, 40, 900); }
    return c.toBuffer('image/png');
}

describe('imágenes de mensajes borrados', () => {
    before(async () => {
        const png = pngGrande();
        servidor = http.createServer((req, res) => {
            if (req.url === '/foto.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(png); }
            res.writeHead(404); res.end();
        });
        await new Promise((r) => servidor.listen(0, r));
        base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(() => { servidor.close(); fs.rmSync(path.join(I.DIR, G), { recursive: true, force: true }); });

    it('copia la imagen pequeña (WebP ≤ 640 px), la guarda y nombra lo que no es imagen', async () => {
        const adjuntos = [
            { name: 'foto.png', contentType: 'image/png', url: `${base}/foto.png`, size: 1000 },
            { name: 'borrada.png', contentType: 'image/png', url: `${base}/nada.png`, size: 1000 },
            { name: 'clase.pdf', contentType: 'application/pdf', url: `${base}/clase.pdf`, size: 1000 },
        ];
        const { copias, otros } = await I.copiar(G, adjuntos);
        assert.strictEqual(copias.length, 1);
        assert.deepStrictEqual(otros.sort(), ['borrada.png', 'clase.pdf']);
        const { loadImage } = require('@napi-rs/canvas');
        const img = await loadImage(copias[0].buffer);
        assert.strictEqual(Math.max(img.width, img.height), I.LADO);
        assert.ok(copias[0].buffer.length < 120 * 1024, `ocupa ${copias[0].buffer.length} bytes`);
        const ruta = I.rutaDe(G, copias[0].archivo);
        assert.ok(fs.existsSync(ruta));
        assert.strictEqual(I.urlPanel(G, copias[0].archivo), `/api/logs/${G}/imagen/${copias[0].archivo}`);
    });

    it('la ruta solo acepta archivos suyos (nada de ../)', () => {
        assert.strictEqual(I.rutaDe(G, '../../.env'), null);
        assert.strictEqual(I.rutaDe('../x', 'aaaaaaaaaaaaaaaaaaaaaaaa.webp'), null);
        assert.ok(I.rutaDe(G, 'aaaaaaaaaaaaaaaaaaaaaaaa.webp'));
    });

    it('se borran solas: lo de más de 7 días en Free', async () => {
        const dir = path.join(I.DIR, G); fs.mkdirSync(dir, { recursive: true });
        const viejo = path.join(dir, 'bbbbbbbbbbbbbbbbbbbbbbbb.webp'); const nuevo = path.join(dir, 'cccccccccccccccccccccccc.webp');
        fs.writeFileSync(viejo, 'x'); fs.writeFileSync(nuevo, 'y');
        const hace8 = (Date.now() - 8 * 86400000) / 1000; fs.utimesSync(viejo, hace8, hace8);
        require('../models/ServidorConfig.js').find = () => ({ select: () => ({ lean: async () => [] }) });
        await I.limpiar({ forzar: true });
        assert.strictEqual(fs.existsSync(viejo), false);
        assert.strictEqual(fs.existsSync(nuevo), true);
    });

    it('en el canal de registro van adjuntas (no el enlace de Discord, que ya no sirve)', async () => {
        const L = require('../utils/logsManager.js');
        require('../models/ServidorConfig.js').findOne = async () => ({ canalLogsId: 'K' });
        let enviado = null;
        const client = { channels: { cache: new Map([['K', { isTextBased: () => true, send: async (p) => { enviado = p; } }]]) } };
        await L.enviarLogADiscord(client, { guildId: G, accion: 'x', usuario: 'ana', imagenes: ['/api/logs/x'] }, { archivos: [{ buffer: Buffer.from('a'), nombre: 'borrada-1.webp' }] });
        assert.strictEqual(enviado.files.length, 1);
        assert.strictEqual(enviado.embeds[0].data.image.url, 'attachment://borrada-1.webp');
    });
});
