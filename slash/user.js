// Versión con barra de «!user» (comandos/user.js): misma lógica, vía utils/puenteSlash.js.
const { crearSlashDesdePrefijo } = require('../utils/puenteSlash.js');

module.exports = crearSlashDesdePrefijo({
    prefijo: require('../comandos/user.js'),
    nombre: 'user',
    desc: 'Support tickets a member has opened',
    descEs: 'Tickets de soporte que ha abierto un miembro',
    nombreEs: 'usuario',
    opciones: [
        {
            tipo: 'usuario',
            nombre: 'user',
            es: 'usuario',
            desc: 'Whose stats (empty = yours)',
            descEs: 'De quién (vacío = las tuyas)',
            requerido: false,
        },
    ],
});
