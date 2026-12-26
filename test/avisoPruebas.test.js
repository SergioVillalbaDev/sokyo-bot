// La lista de pruebas pendientes: solo a los propietarios, una vez por ID_AVISO.
const { describe, it, mock } = require('node:test');
const assert = require('node:assert');
const AvisoEnviado = require('../models/AvisoEnviado.js');
const PreferenciasMiembro = require('../models/PreferenciasMiembro.js');
const { OWNER_IDS } = require('../utils/propietarios.js');
// Sin base de datos: que no espere a Mongo (antes de cargar el aviso, que se queda con la función).
require('../utils/config.js').esperarMongo = async () => {};
const { enviarAvisoPruebas, ID_AVISO, PARTES } = require('../utils/avisoPruebas.js');

describe('lista de pruebas por privado', () => {
    it('cada parte cabe en un mensaje de Discord', () => {
        for (const parte of PARTES) assert.ok(parte.length < 2000, `${parte.length} caracteres`);
    });

    it('si no llega nada a nadie, se reintenta en el siguiente arranque', async () => {
        mock.method(AvisoEnviado, 'create', async () => {});
        const borrar = mock.method(AvisoEnviado, 'deleteOne', async () => {});
        mock.method(PreferenciasMiembro, 'findOne', () => ({ lean: async () => null }));
        mock.method(console, 'warn', () => {});
        mock.method(console, 'log', () => {});
        const client = { users: { fetch: async () => ({ send: async () => { throw new Error('privados cerrados'); } }) } };
        assert.deepStrictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), { enviados: 0 });
        assert.deepStrictEqual(borrar.mock.calls[0].arguments, [{ _id: ID_AVISO }]);
        mock.restoreAll();
    });

    it('llega solo a los propietarios y una sola vez', async () => {
        const marcas = new Set();
        mock.method(AvisoEnviado, 'create', async ({ _id }) => {
            if (marcas.has(_id)) throw Object.assign(new Error('repetido'), { code: 11000 });
            marcas.add(_id);
        });
        mock.method(PreferenciasMiembro, 'findOne', () => ({ lean: async () => null }));
        mock.method(console, 'log', () => {});
        const recibidos = [];
        const client = { users: { fetch: async (id) => ({ send: async ({ content }) => recibidos.push([id, content]) }) } };

        assert.deepStrictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), { enviados: OWNER_IDS.size });
        assert.deepStrictEqual(recibidos, [...OWNER_IDS].flatMap((id) => PARTES.map((p) => [id, p])));
        assert.ok(marcas.has(ID_AVISO));

        assert.strictEqual(await enviarAvisoPruebas(client, { pausaMs: 0 }), null);
        assert.strictEqual(recibidos.length, OWNER_IDS.size * PARTES.length);
        mock.restoreAll();
    });
});
