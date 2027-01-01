// 2.9.32: los webhooks salientes van por redSegura.pedirSeguro (sin SSRF). Antes la dirección se
// miraba una vez y luego se pedía con fetch: un DNS que cambia de IP (rebinding) o una redirección
// podían llevar la petición a la red de la Raspberry Pi. Sin red de verdad: DNS simulado y un
// servidor local (con la red de pruebas `_red`).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const red = require('../utils/redSegura.js');
const W = require('../utils/webhooks.js');

const cfgPro = (url, extra = {}) => ({ guildId: 'G1', esPremium: true, plan: 'pro', webhooksSalientes: { activo: true, url, secret: 'clave', eventos: {}, ...extra } });

describe('Webhooks salientes · petición segura', () => {
    it('una redirección a una IP privada se corta antes de pedirla', async () => {
        for (const destino of ['https://192.168.1.1/hook', 'https://127.0.0.1/hook', 'https://[::ffff:10.0.0.1]/hook', 'https://169.254.169.254/latest/meta-data', 'http://ejemplo.com/hook']) {
            const pedidas = [];
            const _get = async (url, opc) => { pedidas.push([url.toString(), opc.metodo]); return { status: 307, location: destino, bytes: Buffer.alloc(0) }; };
            await assert.rejects(W.mandarWebhook('https://hooks.ejemplo.com/a', { x: 1 }, { _get }), (e) => ['EPRIVADA', 'EPROTOCOLO'].includes(e.code), destino);
            assert.deepStrictEqual(pedidas, [['https://hooks.ejemplo.com/a', 'POST']], destino);
        }
    });

    it('un nombre que resuelve a una IP privada al conectar se rechaza (DNS simulado)', async () => {
        const original = dns.lookup;
        let consultas = 0;
        dns.lookup = (host, opc, cb) => {
            if (typeof opc === 'function') { cb = opc; opc = {}; }
            if (host !== 'rebinding.ejemplo.com') return original(host, opc, cb);
            consultas++;
            const d = [{ address: '127.0.0.1', family: 4 }];
            return opc && opc.all ? cb(null, d) : cb(null, d[0].address, 4);
        };
        try {
            await assert.rejects(W.mandarWebhook('https://rebinding.ejemplo.com/hook', { x: 1 }), { code: 'EPRIVADA' });
            assert.ok(consultas >= 1, 'la IP se mira al conectar');
            // enviarWebhook no lanza: lo apunta y sigue (nunca rompe la acción que lo dispara).
            const antes = console.error; console.error = () => {};
            try { assert.strictEqual(await W.enviarWebhook(cfgPro('https://rebinding.ejemplo.com/hook'), 'ticketNuevo', { text: 'hola' }), undefined); }
            finally { console.error = antes; }
        } finally { dns.lookup = original; }
    });

    it('la clave no sale hacia otra web si una redirección cambia de sitio, y un POST con 302 sigue como GET', async () => {
        const vistas = [];
        const _get = async (url, opc) => {
            vistas.push({ url: url.toString(), metodo: opc.metodo, cuerpo: opc.cuerpo, cab: opc.cabeceras });
            return vistas.length === 1 ? { status: 302, location: 'https://otra.ejemplo.com/b', bytes: Buffer.alloc(0) } : { status: 200, bytes: Buffer.alloc(0) };
        };
        const r = await W.mandarWebhook('https://hooks.ejemplo.com/a', { x: 1 }, { secret: 's3', _get });
        assert.deepStrictEqual(r, { ok: true, status: 200 });
        assert.strictEqual(vistas[0].cab['X-Sokyo-Secret'], 's3');
        assert.strictEqual(vistas[1].cab['X-Sokyo-Secret'], undefined);
        assert.strictEqual(vistas[1].metodo, 'GET');
        assert.strictEqual(vistas[1].cuerpo, null);
        // Con 307 el cuerpo se reenviaría: a otra web no se sigue.
        const otra = async () => ({ status: 307, location: 'https://otra.ejemplo.com/b', bytes: Buffer.alloc(0) });
        await assert.rejects(W.mandarWebhook('https://hooks.ejemplo.com/a', { x: 1 }, { _get: otra }), { code: 'EREDIRECCIONES' });
    });

    it('enviarWebhook y la prueba del panel ya no usan fetch', () => {
        assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'utils', 'webhooks.js'), 'utf8'), /\bfetch\(/);
        const s = fs.readFileSync(path.join(__dirname, '..', 'api', 'server.js'), 'utf8');
        const ruta = s.slice(s.indexOf("'/api/config/:guildId/webhooks/test'"), s.indexOf('// --- SISTEMA DE ROLES'));
        assert.match(ruta, /mandarWebhook\(url, payload/);
        assert.doesNotMatch(ruta, /\bfetch\(/);
    });
});

describe('Webhooks salientes · un webhook público normal sigue llegando', () => {
    let servidor; let base; const recibidos = [];
    const redLocal = { lookup: dns.lookup };
    before(async () => {
        servidor = http.createServer((req, res) => {
            const trozos = [];
            req.on('data', (t) => trozos.push(t));
            req.on('end', () => {
                recibidos.push({ metodo: req.method, url: req.url, cab: req.headers, cuerpo: Buffer.concat(trozos).toString('utf8') });
                res.writeHead(204); res.end();
            });
        });
        servidor.keepAliveTimeout = 1;
        await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
        base = `http://127.0.0.1:${servidor.address().port}`;
    });
    after(() => { servidor.closeAllConnections?.(); servidor.close(); });

    it('manda el POST con el JSON (content para Discord, text para Slack) y la clave', async () => {
        // La dirección es la de Discord; las pruebas la llevan al servidor local con `_red`.
        const _get = (url, opc) => red.getUnaVez(new URL(`${base}${url.pathname}`), { ...opc, _red: redLocal });
        const r = await W.enviarWebhook(cfgPro('https://discord.com/api/webhooks/1/abc'), 'sancion', { text: 'Sanción a alguien', data: { n: 1 } }, { _get });
        assert.deepStrictEqual(r, { ok: true, status: 204 });
        const v = recibidos.at(-1);
        assert.strictEqual(v.metodo, 'POST');
        assert.strictEqual(v.url, '/api/webhooks/1/abc');
        assert.strictEqual(v.cab['content-type'], 'application/json');
        assert.strictEqual(v.cab['x-sokyo-secret'], 'clave');
        const j = JSON.parse(v.cuerpo);
        assert.strictEqual(j.content, 'Sanción a alguien');
        assert.strictEqual(j.text, 'Sanción a alguien');
        assert.strictEqual(j.event, 'sancion');
        assert.deepStrictEqual(j.data, { n: 1 });
    });

    it('sigue sin mandarse si está apagado, sin Pro o el evento desactivado', async () => {
        const _get = async () => assert.fail('no se pide');
        assert.strictEqual(await W.enviarWebhook(cfgPro('https://discord.com/api/webhooks/1/abc', { activo: false }), 'raid', {}, { _get }), undefined);
        assert.strictEqual(await W.enviarWebhook({ ...cfgPro('https://discord.com/api/webhooks/1/abc'), esPremium: false, plan: 'free' }, 'raid', {}, { _get }), undefined);
        assert.strictEqual(await W.enviarWebhook(cfgPro('https://discord.com/api/webhooks/1/abc', { eventos: { raid: false } }), 'raid', {}, { _get }), undefined);
        assert.strictEqual(await W.enviarWebhook(cfgPro('http://discord.com/api/webhooks/1/abc'), 'raid', {}, { _get }), undefined);
    });
});
