const mongoose = require('mongoose');

// Copias automáticas de la configuración de un servidor Pro (Panel → Copia de seguridad, 2.7.10):
// una por semana, se guardan las 4 últimas (utils/copiasServidor.js). `config` va ya limpia
// (sin plan ni datos de cobro), igual que el archivo que se descarga a mano.
const CopiaServidorSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    fecha: { type: Date, default: Date.now },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { minimize: false });

CopiaServidorSchema.index({ guildId: 1, fecha: -1 });

module.exports = mongoose.model('CopiaServidor', CopiaServidorSchema);
