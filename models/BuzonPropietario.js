const mongoose = require('mongoose');

// Buzón de los propietarios (2.9.17, utils/buzon.js): lo que un propietario del bot le escribe al bot por privado
// para Claude (el asistente que programa Sokyo), que lo lee y contesta por /api/soporte/buzon. Los adjuntos se copian
// al disco de la Pi (datos/buzon/<id>) al llegar, porque los enlaces de Discord caducan.
const AdjuntoSchema = new mongoose.Schema({
    id: { type: String, required: true },         // nombre del archivo en datos/buzon (32 hex, nunca el nombre original)
    nombre: { type: String, default: '' },
    tipo: { type: String, default: 'application/octet-stream' },
    tamano: { type: Number, default: 0 },
    guardado: { type: Boolean, default: false },  // está en el disco
    motivo: { type: String, default: null },      // por qué no se guardó o se borró (grande, sin_espacio, fallo, limpieza)
    origen: { type: String, default: null },      // URL de Tenor o Giphy si viene de un embed (no de un adjunto)
}, { _id: false });

// Embeds del mensaje (GIFs de Tenor o Giphy, vistas previas de enlaces): sus URLs, por si no se pudo bajar nada.
const EmbedSchema = new mongoose.Schema({
    url: String, tipo: String, proveedor: String, titulo: String, descripcion: String, video: String, imagen: String, miniatura: String,
}, { _id: false });

const BuzonPropietarioSchema = new mongoose.Schema({
    autorId: { type: String, required: true, index: true },
    autorNombre: { type: String, default: '' },
    texto: { type: String, default: '' },
    fecha: { type: Date, default: Date.now, index: true },
    mensajeId: { type: String, default: null },
    adjuntos: { type: [AdjuntoSchema], default: [] },
    enlaces: { type: [String], default: [] },
    embeds: { type: [EmbedSchema], default: [] },
    textoAnterior: { type: String, default: null }, // si lo editó: lo que ponía antes
    editado: { type: Date, default: null },
    leido: { type: Boolean, default: false, index: true },
    leidoEn: { type: Date, default: null },
});
BuzonPropietarioSchema.index({ 'adjuntos.id': 1 });

module.exports = mongoose.model('BuzonPropietario', BuzonPropietarioSchema);
