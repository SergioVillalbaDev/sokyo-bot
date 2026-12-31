const mongoose = require('mongoose');

// Bots ayudantes de voz (2.9.22, utils/ayudantesVoz.js): aplicaciones de Discord aparte que añaden los propietarios
// del bot para que «Bot que habla» (utils/vozHablada.js) pueda estar en varias llamadas del mismo servidor a la vez
// (Discord solo deja una conexión de voz por bot y servidor). Son de todo Sokyo, no de un servidor.
// El token va CIFRADO (AES-256-GCM, clave sacada del secreto de sesión del .env): nunca sale por la API.
const AyudanteVozSchema = new mongoose.Schema({
    botId: { type: String, required: true, unique: true },   // id de usuario del bot (= id de la aplicación)
    nombre: { type: String, default: '' },
    avatar: { type: String, default: null },
    tokenCifrado: { type: String, required: true },          // «v1:iv:etiqueta:datos» en base64url
    ultimos4: { type: String, default: '' },                 // lo único del token que se enseña
    anadidoPor: { type: String, default: null },
    creado: { type: Date, default: Date.now },
    orden: { type: Number, default: 0 },
});

module.exports = mongoose.models.AyudanteVoz || mongoose.model('AyudanteVoz', AyudanteVozSchema);
