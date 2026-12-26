const mongoose = require('mongoose');

// Avisos sueltos que el bot manda una sola vez (utils/avisoPruebas.js). El _id es el nombre del
// aviso: como _id no se puede repetir, sirve de marca aunque el bot se reinicie a mitad.
const AvisoEnviadoSchema = new mongoose.Schema({
    _id: { type: String, required: true },
}, { timestamps: true });

module.exports = mongoose.model('AvisoEnviado', AvisoEnviadoSchema);
