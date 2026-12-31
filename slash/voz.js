// Versión con barra de «!voice» (comandos/voz.js): misma lógica, vía utils/puenteSlash.js.
const { crearSlashDesdePrefijo } = require('../utils/puenteSlash.js');

module.exports = crearSlashDesdePrefijo({
    prefijo: require('../comandos/voz.js'),
    nombre: 'voice',
    nombreEs: 'voz',
    desc: 'Talking bot: reads the voice channel chat aloud',
    descEs: 'Bot que habla: lee en voz alta el chat de la llamada',
    subcomandos: [
        { nombre: 'join', es: 'entrar', desc: 'Join your call and read its chat aloud', descEs: 'Entrar en tu llamada y leer su chat' },
        { nombre: 'leave', es: 'salir', desc: 'Leave your call', descEs: 'Salir de tu llamada' },
        { nombre: 'skip', es: 'saltar', desc: 'Skip what is being read', descEs: 'Saltar lo que está leyendo' },
        { nombre: 'status', es: 'estado', desc: 'Where the talking bot is reading', descEs: 'Dónde está leyendo el bot que habla' },
    ],
});
