// Campos de la configuración que lleva el propio bot (no son ajustes de nadie):
// el estado de los juegos, del bump o de la página pública, mensajes publicados…
// No se apuntan en el historial, no se deshacen, no se copian a otro servidor ni
// se pisan al importar. Los mismos que marca «(interno)» models/ServidorConfig.js.
const HOJAS_INTERNAS = new Set([
    'idx', 'lastDia', 'mensajeId', 'ganadorHoy', 'proxima', 'encontrada', 'encontradaPor', 'lastSemana',
    'ultimoGanador', 'anunciados', 'panelMensajeId', 'proximoBump', 'recordado', 'ultimoCanalId',
    'ultimoAvisoId', 'ultimoBumpPor', 'ultimoBumpFecha', 'visitas', 'invitacionCodigo',
    'resueltas', 'ultimoNumero',
]);
const RAICES_INTERNAS = new Set([
    '_id', '__v', 'guildId', 'createdAt', 'updatedAt', 'ultimaVersionAnunciada', 'autoAsignarIndex',
    'iaUsos', 'iaMesRef', 'esPremium', 'plan', 'premiumHasta', 'premiumCancelaAlFinal',
    'stripeCustomerId', 'stripeSubscriptionId', 'soporteCompradorId', 'trialUsado',
    'comandosServidor', // 1.34.0: lo que el bot ha registrado en el servidor
    'presentacionSokyo', // dónde está publicada la presentación de Sokyo
    'perfilBot',        // 2.4.0: el perfil del bot en el servidor se cambia en Discord al guardarlo (no se deshace ni se copia)
]);
// Rutas concretas: dónde está publicado el mensaje de «Mi cuenta» es del bot, pero
// cómo es (texto, embed, botones; 1.9.12) es un ajuste más (se deshace y se copia).
const RUTAS_INTERNAS = new Set([
    'panelCuenta.canalId', 'panelCuenta.fecha', 'panelTickets.canalId', 'panelTickets.fecha',
    // Mensajes con botón (1.9.14): si el bot cerró el canal y si quedó algo sin publicar.
    'sugerenciasPanel.bloqueado', 'sugerenciasPanel.pendiente', 'presentaciones.panelPendiente',
    // Verificación (1.9.15): desde cuándo cuenta la expulsión de quien no se verifica.
    'opcionesEntrada.expulsarDesde',
    // Lobby del casino (1.23.0): dónde está publicado lo lleva el bot.
    'casino.lobby.canalId', 'casino.lobby.fecha',
    // Guía automática (1.34.0): dónde están sus mensajes y qué se publicó.
    'guiaCanal.mensajeIds', 'guiaCanal.hash',
    // Colores de nombre (2.5.8): dónde y qué se publicó lo lleva el bot.
    'coloresNombre.canalPublicadoId', 'coloresNombre.hash', 'coloresNombre.fecha', 'coloresNombre.sobrantes',
    // Temporadas (CAL-0138): la que está en curso la lleva el bot. Si se deshacía o se importaba con
    // un `fin` ya pasado, el programador la cerraba al momento con premios de XP vieja.
    'temporadas.numero', 'temporadas.inicio', 'temporadas.fin', 'temporadas.campeonId',
    // Dinámicas (CAL-0111): la gota o la trivia que están en el canal ahora mismo.
    'dinamicas.gota.abierta', 'dinamicas.trivia.abierta',
]);

// ruta = 'dinamicas.qotd.lastDia' (o una lista de partes)
function esInterno(ruta) {
    const partes = Array.isArray(ruta) ? ruta : String(ruta).split('.');
    if (RAICES_INTERNAS.has(partes[0]) || HOJAS_INTERNAS.has(partes[partes.length - 1])) return true;
    // Lo que cuelga de una ruta interna también lo es ('dinamicas.gota.abierta.hasta').
    for (let i = partes.length; i > 1; i -= 1) if (RUTAS_INTERNAS.has(partes.slice(0, i).join('.'))) return true;
    return false;
}

const esObjeto = (v) => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

// { a: { b: 1, c: [2] } } -> { 'a.b': 1, 'a.c': [2] } (las listas, enteras), sin lo interno.
function aplanar(obj, prefijo = '', out = {}) {
    for (const [k, v] of Object.entries(obj || {})) {
        const ruta = prefijo ? `${prefijo}.${k}` : k;
        if (esInterno(ruta)) continue;
        if (esObjeto(v) && Object.keys(v).length) aplanar(v, ruta, out);
        else out[ruta] = v;
    }
    return out;
}

// Valor de una ruta con puntos dentro de un objeto.
const leerRuta = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

module.exports = { esInterno, aplanar, leerRuta, esObjeto, HOJAS_INTERNAS, RAICES_INTERNAS };
