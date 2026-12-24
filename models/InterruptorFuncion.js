const mongoose = require('mongoose');

// Interruptores de funciones (utils/funciones.js): lo que los PROPIETARIOS del bot ponen en pausa en todo Sokyo
// (panel → Propietario → «Interruptores de funciones», o /propietario funciones). Un documento por función; si no hay
// documento, la función está «Activa». Pausar NUNCA borra nada: solo guarda el estado, el motivo y quién lo cambió.
const CambioSchema = new mongoose.Schema({
    estado: { type: String, enum: ['activa', 'pruebas', 'apagada'], required: true },
    motivo: { type: String, default: '' },
    porId: { type: String, default: null },
    porNombre: { type: String, default: null },
    fecha: { type: Date, default: Date.now },
}, { _id: false });

const InterruptorFuncionSchema = new mongoose.Schema({
    funcion: { type: String, required: true, unique: true },
    // 'activa' (en todos los servidores) · 'pruebas' (solo en los servidores de pruebas, utils/servidorPruebas.js) · 'apagada'.
    estado: { type: String, enum: ['activa', 'pruebas', 'apagada'], default: 'activa' },
    motivo: { type: String, default: '' },
    porId: { type: String, default: null },
    porNombre: { type: String, default: null },
    fecha: { type: Date, default: Date.now },
    historial: { type: [CambioSchema], default: [] }, // los últimos cambios, el más nuevo primero
}, { timestamps: true });

module.exports = mongoose.model('InterruptorFuncion', InterruptorFuncionSchema);
