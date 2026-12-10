const mongoose = require('mongoose');

// Anuncio programado: un mensaje (texto y/o embed) que el bot publica en un canal
// a una fecha/hora concreta. Puede repetirse a diario o semanalmente.
const AnuncioProgramadoSchema = new mongoose.Schema({
    guildId: { type: String, required: true, index: true },
    canalId: { type: String, required: true },
    contenido: { type: String, default: '' },                         // texto fuera del embed
    embed: { type: mongoose.Schema.Types.Mixed, default: null },       // config del embed (o null)
    fechaEnvio: { type: Date, required: true, index: true },           // próximo (o único) envío
    repetir: { type: String, enum: ['no', 'diario', 'semanal', 'mensual'], default: 'no' },
    diaMes: { type: Number, default: null },                           // mensual: el día elegido (29-31 cae al último del mes)
    enviado: { type: Boolean, default: false },                        // true cuando ya se envió (no recurrente)
    // CAL-0047: si Discord no lo deja publicar ya no se da por enviado. Uno de una vez queda «fallido» (no se reintenta
    // solo: se corrige con «Editar»); en los que se repiten se apunta el fallo y siguen con el siguiente turno.
    fallido: { type: Boolean, default: false },
    error: { type: String, default: null },                            // 'canal' | 'permisos' | 'contenido' | 'vacio' | 'otro'
    errorFecha: { type: Date, default: null },
    intentos: { type: Number, default: 0 },                            // reintentos hechos tras un fallo pasajero (CAL-0144)
    ultimoEnvio: { type: Date, default: null },                        // la última vez que salió bien
    creadoPor: { type: String, default: '' },
    creadoFecha: { type: Date, default: Date.now },
});

module.exports = mongoose.model('AnuncioProgramado', AnuncioProgramadoSchema);
