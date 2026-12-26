// El privado de cada versión: novedades y «Qué probar», solo a los propietarios y una vez.
const { describe, it, mock, afterEach } = require('node:test');
const assert = require('node:assert');
const { Collection } = require('discord.js');
const AvisoEnviado = require('../models/AvisoEnviado.js');
const PreferenciasMiembro = require('../models/PreferenciasMiembro.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Log = require('../models/Log.js');
const { OWNER_IDS } = require('../utils/propietarios.js');
const { version } = require('../package.json');
const { NOVEDADES, PROBAR, partesPrivado } = require('../utils/novedades.js');
// Sin base de datos: que no espere a Mongo ni guarde registros (antes de cargar los avisos, que se quedan con las funciones).
require('../utils/config.js').esperarMongo = async () => {};
require('../utils/logsManager.js').enviarLogADiscord = async () => {};
const { enviarAvisoPruebas, idAviso } = require('../utils/avisoPruebas.js');
const { anunciarEnServidor } = require('../utils/anuncioActualizacion.js');

const sinPreferencias = () => mock.method(PreferenciasMiembro, 'findOne', () => ({ lean: async () => null }));
const marcasFalsas = () => {
    const marcas = new Set();
    mock.method(AvisoEnviado, 'create', async ({ _id }) => {
        if (marcas.has(_id)) throw Object.assign(new Error('repetido'), { code: 11000 });
        marcas.add(_id);
    });
    mock.method(AvisoEnviado, 'deleteOne', async ({ _id }) => { marcas.delete(_id); });
    return marcas;
};

describe('privado de la versión a los propietarios', () => {
    afterEach(() => mock.restoreAll());

    it('la versión actual tiene su «qué probar»', () => {
        assert.ok(PROBAR[version]?.length, `falta PROBAR['${version}'] en utils/novedades.js`);
    });

    it('lleva versión, novedades y qué probar, en partes de menos de 2000 caracteres', () => {
        for (const v of new Set([...Object.keys(NOVEDADES), ...Object.keys(PROBAR)])) {
            for (const parte of partesPrivado(v)) assert.ok(parte.length > 0 && parte.length < 2000, `${v}: ${parte.length}`);
        }
        const texto = partesPrivado(version).join('\n');
        assert.ok(texto.includes(`Versión ${version}`));
        assert.ok(texto.includes(NOVEDADES[version][0].es));
        assert.ok(texto.includes('Qué probar') && texto.includes(PROBAR[version][0]));
    });

    it('sin lista se omite el apartado «Qué probar»', () => {
        const sinLista = Object.keys(NOVEDADES).find((v) => !PROBAR[v]);
        assert.ok(!partesPrivado(sinLista).join('\n').includes('Qué probar'));
    });

    it('llega solo a los propietarios y una sola vez por versión', async () => {
        sinPreferencias();
        const marcas = marcasFalsas();
        mock.method(console, 'log', () => {});
        const recibidos = [];
        const client = { users: { fetch: async (id) => ({ send: async ({ content }) => recibidos.push([id, content]) }) } };

        assert.deepStrictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), { enviados: OWNER_IDS.size });
        assert.deepStrictEqual(recibidos, [...OWNER_IDS].flatMap((id) => partesPrivado(version).map((p) => [id, p])));
        assert.ok([...OWNER_IDS].every((id) => marcas.has(idAviso(version, id))));

        assert.deepStrictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), { enviados: 0 });
        assert.strictEqual(recibidos.length, OWNER_IDS.size * partesPrivado(version).length);
    });

    it('con los privados cerrados no rompe y se reintenta en el siguiente arranque', async () => {
        sinPreferencias();
        const marcas = marcasFalsas();
        const aviso = mock.method(console, 'warn', () => {});
        const client = { users: { fetch: async () => ({ send: async () => { throw new Error('privados cerrados'); } }) } };
        assert.deepStrictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), { enviados: 0 });
        assert.strictEqual(marcas.size, 0);
        assert.strictEqual(aviso.mock.callCount(), OWNER_IDS.size);
    });

    it('el aviso general no les manda privado a los propietarios', async () => {
        sinPreferencias();
        mock.method(ServidorConfig, 'updateOne', async () => {});
        mock.method(ServidorConfig, 'findOneAndUpdate', async () => ({}));
        mock.method(Log, 'create', async () => ({}));
        mock.method(console, 'log', () => {});
        const recibidos = [];
        const publicados = [];
        const miembro = (id) => [id, { id, user: { bot: false }, send: async () => recibidos.push(id) }];
        const ids = [...OWNER_IDS, 'otro'];
        const guild = {
            id: 'g', name: 'Tokyto',
            members: { fetch: async () => new Collection(ids.map(miembro)), me: {} },
            channels: { cache: new Collection([['1', { send: async (m) => publicados.push(m) }]]) },
        };
        const r = await anunciarEnServidor({}, guild, 0);
        assert.deepStrictEqual([...new Set(recibidos)], ['otro']);
        assert.strictEqual(r.enviados, 1);
        assert.strictEqual(publicados.length, 0);
    });
});
