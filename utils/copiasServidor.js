// 💾 Copias automáticas semanales de la configuración de cada servidor Pro (2.7.10). El scheduler llama a
// `hacerCopias(client, limpiar)` cada hora (tickPerfilYCopia); solo copia los servidores Pro del bot cuya última copia
// tiene 7 días o más, y deja las `MAX` últimas. `limpiar` es la misma limpieza que la exportación a mano
// (api/server.js → limpiarBackup), para que la copia sea igual que el archivo que se descarga.
const CopiaServidor = require('../models/CopiaServidor.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const billing = require('./billing.js');

const SEMANA = 7 * 24 * 3600 * 1000;
const MAX = 4;

async function copiarUno(guildId, cfg, limpiar, ahora = Date.now()) {
    const ultima = await CopiaServidor.findOne({ guildId }).sort({ fecha: -1 }).select('fecha').lean();
    if (ultima && ahora - new Date(ultima.fecha).getTime() < SEMANA) return false;
    await CopiaServidor.create({ guildId, fecha: new Date(ahora), config: limpiar({ ...cfg }) });
    const sobran = await CopiaServidor.find({ guildId }).sort({ fecha: -1 }).skip(MAX).select('_id').lean();
    if (sobran.length) await CopiaServidor.deleteMany({ _id: { $in: sobran.map((x) => x._id) } });
    return true;
}

async function hacerCopias(client, limpiar) {
    const ids = client ? [...client.guilds.cache.keys()] : [];
    if (!ids.length) return 0;
    let n = 0;
    for (let i = 0; i < ids.length; i += 50) {
        const cfgs = await ServidorConfig.find({ guildId: { $in: ids.slice(i, i + 50) } }).lean();
        for (const cfg of cfgs) {
            if (!billing.esPro(cfg)) continue;
            try { if (await copiarUno(cfg.guildId, cfg, limpiar)) n++; } catch (e) { console.error('Copia del servidor', cfg.guildId, e.message); }
        }
    }
    return n;
}

const listar = (guildId) => CopiaServidor.find({ guildId }).sort({ fecha: -1 }).select('fecha').lean();

module.exports = { hacerCopias, copiarUno, listar, SEMANA, MAX };
