const mongoose = require('mongoose');

// Clanes: equipos de miembros que compiten cada semana. Cada XP que gana un
// miembro suma un punto para su clan; el lunes gana el que más tiene y sus
// miembros reciben el premio. Lógica en utils/clanes.js.
const ClanSchema = new mongoose.Schema({
    guildId: { type: String, required: true },
    nombre: { type: String, required: true },
    nombreClave: { type: String, required: true },   // en minúsculas y sin tildes, para no repetir nombres
    emoji: { type: String, default: '🛡️' },
    liderId: { type: String, required: true },
    miembros: { type: [String], default: [] },       // el líder también está aquí
    // 2.6.5 (CAL-0032): cuándo entró cada miembro (userId → fecha). Los premios de la semana y el +15 % del
    // campeón solo son para quien ya estaba ANTIGUEDAD_PREMIO_H antes del cierre (nada de entrar a última hora).
    // Los que estaban antes de apuntarse las entradas no tienen fecha: cuentan como veteranos.
    entradas: { type: Map, of: Date, default: {} },
    puntosSemana: { type: Number, default: 0 },
    puntosTotal: { type: Number, default: 0 },
    victorias: { type: Number, default: 0 },
    // 1.33.0: guerra de clanes (utils/guerraClanes.js): rival de la semana, copas ganadas y combates contra el rival.
    rivalId: { type: String, default: null },
    guerraSemana: { type: String, default: null },
    copas: { type: Number, default: 0 },
    copaSemana: { type: String, default: null },
    guerraCerrada: { type: String, default: null },
    guerraCombates: { type: Number, default: 0 },
    // 2.0.0: el clan que gana la semana cobra +15 % en /diario durante la semana siguiente.
    campeonHasta: { type: Date, default: null },
    creadoFecha: { type: Date, default: Date.now },
});

ClanSchema.index({ guildId: 1, nombreClave: 1 }, { unique: true });
ClanSchema.index({ guildId: 1, miembros: 1 });
ClanSchema.index({ guildId: 1, puntosSemana: -1 });

module.exports = mongoose.model('Clan', ClanSchema);
