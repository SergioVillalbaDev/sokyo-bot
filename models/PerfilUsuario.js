const mongoose = require('mongoose');

// Perfil de «Mi cuenta» (2.9.24, utils/perfilUsuario.js + api/routes/perfil.js): fotos, nombre con
// su letra y color, la burbuja de estado, las etiquetas (roles del servidor y propias) y los widgets.
// Uno por persona: solo lo cambia su dueño (las rutas usan req.usuario.id, nunca un id que llegue).
const Imagen = {
    url: { type: String, default: null },      // /perfil-img/<archivo> (datos/perfil, fuera de git) o null
    x: { type: Number, default: 50 },           // encuadre en % (object-position)
    y: { type: Number, default: 50 },
    zoom: { type: Number, default: 1 },         // 1 a 3
    // 2.9.31: vídeo guardado entero (sin ffmpeg en el servidor): solo se ve de `inicio` a `fin` (s).
    inicio: { type: Number, default: null },
    fin: { type: Number, default: null },
};

const PerfilUsuarioSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    avatar: { type: Imagen, default: () => ({}) },   // sin url: la foto de Discord
    portada: { type: Imagen, default: () => ({}) },  // sin url: el morado de fábrica
    fondoAvatar: {
        tipo: { type: String, default: 'ninguno' },  // ninguno | solido | degradado
        c1: { type: String, default: '#9b87e0' },
        c2: { type: String, default: '#f9a8d4' },
    },
    nombre: {
        texto: { type: String, default: '' },        // vacío: el nombre de Discord
        fuente: { type: String, default: 'normal' },
        tipo: { type: String, default: 'solido' },   // solido | degradado
        c1: { type: String, default: '#3d355e' },
        c2: { type: String, default: '#9b87e0' },
    },
    estado: {
        texto: { type: String, default: '' },
        emoji: { type: String, default: '' },        // emoji de texto
        imagen: { type: String, default: '' },       // emoji o sticker de un servidor (cdn.discordapp.com)
    },
    servidorFijo: { type: String, default: null },  // la cápsula «estoy en…»; null: se elige sola
    roles: {
        guildId: { type: String, default: null },   // de qué servidor salen los roles; null: el de la cápsula
        ocultos: { type: [String], default: [] },
        cambios: { type: [{ id: String, texto: String, color: String, _id: false }], default: [] },
    },
    etiquetas: { type: [{ texto: String, color: String, _id: false }], default: [] }, // propias (pronombres…)
    widgets: { type: [String], default: undefined }, // sin guardar: los de fábrica
    tutorialVisto: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.models.PerfilUsuario || mongoose.model('PerfilUsuario', PerfilUsuarioSchema);
