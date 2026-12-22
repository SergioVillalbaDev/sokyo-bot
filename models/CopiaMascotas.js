const mongoose = require('mongoose');

// Copia de lo que se borra al «empezar de cero» con las mascotas (2.7.26, utils/reinicioMascotas.js): una por
// persona y reinicio, para poder deshacerlo durante 7 días (luego se borra sola). `tipo`: 'propio' (la persona a sí
// misma), 'admin' (el staff a un miembro) o 'servidor' (todo el servidor a la vez; las de un mismo reinicio comparten
// `lote`). `datos`: los campos de ColeccionMascotas tal y como estaban (reinicioMascotas.CAMPOS).
const CopiaMascotasSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    tipo: { type: String, enum: ['propio', 'admin', 'servidor'], required: true },
    lote: { type: String, default: null },
    porId: { type: String, default: null },
    porNombre: { type: String, default: '' },
    mascotas: { type: Number, default: 0 },
    datos: { type: mongoose.Schema.Types.Mixed, default: {} },
    creada: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 },
    deshecha: { type: Date, default: null },
    deshechaPor: { type: String, default: null },
}, { minimize: false });
CopiaMascotasSchema.index({ guildId: 1, userId: 1, creada: -1 });
CopiaMascotasSchema.index({ guildId: 1, lote: 1 });

module.exports = mongoose.model('CopiaMascotas', CopiaMascotasSchema);
