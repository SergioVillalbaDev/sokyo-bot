// Qué ÁREA del panel hace falta para cada ruta de la API (2.0.0). Antes muchas rutas solo
// miraban que la persona fuera staff de ESE servidor: un moderador con acceso solo a
// «Tickets» podía, llamando a la API a mano, cambiar el casino o borrar un sorteo. Ahora el
// middleware de api/server.js (exigirAreaPorRuta) mira esta tabla en CADA petición del staff
// (no de los propietarios ni de la clave de soporte) y, si la ruta tiene área, comprueba que
// la persona la tenga en ese servidor. Las rutas que ya llevan exigeArea() siguen igual
// (comprobarlo dos veces no hace daño).
//
// Cada regla: [métodos, expresión de la ruta (sin /api), área, modelo para saber el servidor
// de un recurso por id (opcional)]. Las rutas de «elegir de una lista» (canales, roles,
// miembros) quedan fuera a propósito: las usan todos los desplegables del panel.
const TODOS = 'GET,POST,PUT,PATCH,DELETE';
const ESCRIBIR = 'POST,PUT,PATCH,DELETE';

const REGLAS = [
    // ---- Comunidad y diversión
    [TODOS, /^\/sorteos(\/|$)/, 'comunidad', 'Sorteo'],
    [TODOS, /^\/eventos(\/|$)/, 'comunidad', 'Evento'],
    [TODOS, /^\/encuestas(\/|$)/, 'comunidad', 'Encuesta'],
    [TODOS, /^\/sugerencias(\/|$)/, 'comunidad', 'Sugerencia'],
    [TODOS, /^\/presentaciones(\/|$)/, 'comunidad', 'Presentacion'],
    [TODOS, /^\/trivia(\/|$)/, 'comunidad', 'TriviaPregunta'],
    [ESCRIBIR, /^\/config\/[^/]+\/(sugerencias|presentaciones|dinamicas)$/, 'comunidad'],
    [TODOS, /^\/config\/[^/]+\/modulos\/(cumpleanos|salon|grupos|clanes|confesiones|temporadas|bromas|mascota|casino|compis)(\/|$)/, 'comunidad'],
    [TODOS, /^\/config\/[^/]+\/economia(\/|$)/, 'comunidad'], // 2.9.11: también «Dar o quitar oro» (economia/oro)
    [TODOS, /^\/config\/[^/]+\/modulos\/tienda(\/|$)/, 'roles'],
    [TODOS, /^\/config\/[^/]+\/modulos\/colores(\/|$)/, 'roles'],
    [TODOS, /^\/config\/[^/]+\/modulos\/solicitudes(\/|$)/, 'roles'],
    [TODOS, /^\/config\/[^/]+\/modulos\/(ausente|fijos)(\/|$)/, 'mensajes'],
    // Contadores en canales: su sección está en Crecimiento (como la ruta; CAL-0044).
    [TODOS, /^\/config\/[^/]+\/modulos\/contadores(\/|$)/, 'crecimiento'],
    // ---- Música y voz
    [TODOS, /^\/config\/[^/]+\/voztemporal(\/|$)/, 'musica'],
    [TODOS, /^\/config\/[^/]+\/musica(\/|$)/, 'musica'],
    [TODOS, /^\/config\/[^/]+\/modulos\/voz(\/|$)/, 'musica'], // 2.9.22: «Bot que habla»
    // ---- Tickets
    [TODOS, /^\/tickets(\/|$)/, 'tickets'],
    [TODOS, /^\/usuarios\/stats$/, 'tickets'],
    // La conversación de un ticket (leer y contestar): el servidor sale del propio ticket (CAL-0014).
    [TODOS, /^\/mensajes(\/|$)/, 'tickets'],
    // ---- Moderación
    [TODOS, /^\/reportes(\/|$)/, 'moderacion', 'Reporte'],
    [TODOS, /^\/sanciones\/tipos(\/|$)/, 'moderacion', 'TipoSancion'],
    [TODOS, /^\/sanciones(?!\/upload)(\/|$)/, 'moderacion', 'Sancion'],
    // ---- Roles
    // /paneles/upload es la subida de imágenes de TODO el panel (bienvenidas, eventos…): sin área (tiene su freno).
    [TODOS, /^\/paneles(?!\/upload)(\/|$)/, 'roles', 'RolePanel'],
    [ESCRIBIR, /^\/roles(\/|$)/, 'roles'],
    // ---- Mensajes y anuncios
    // Las plantillas (/anuncios/presets) NO llevan área: las comparten Bienvenida, Verificación, Mi cuenta y Mensajes.
    [TODOS, /^\/anuncios(?!\/presets)(\/|$)/, 'mensajes', 'AnuncioProgramado'],
    [ESCRIBIR, /^\/embed\//, 'mensajes'],
    // ---- Datos y registro
    [TODOS, /^\/stats\/analitica(\/|$)/, 'datos'], // /stats/uso no: lo lee la cabecera del panel (plan) para todos
    [TODOS, /^\/logs(\/|$)/, 'logs'],
    // ---- Servidor y ajustes
    [ESCRIBIR, /^\/servidor\/(emojis|stickers)(\/|$)/, 'config'],
    [ESCRIBIR, /^\/config\/[^/]+\/modulos\/organizar-canales$/, 'config'],
    [TODOS, /^\/config\/[^/]+\/perfil-bot$/, 'config'], // 2.4.0: perfil del bot en el servidor
    // ---- Plan y facturación
    [ESCRIBIR, /^\/billing\/(checkout|portal|cambiar-plan)$/, 'cuenta'],
];

// Devuelve { area, modelo } para esta petición, o null si la ruta no tiene área.
function areaDeRuta(metodo, ruta) {
    // En minúsculas (CAL-0002): si alguna ruta se colara con «/CONFIG/…», que cuente igual.
    const p = String(ruta || '').replace(/^\/api(?=\/)/i, '').toLowerCase();
    for (const [metodos, re, area, modelo] of REGLAS) {
        if (metodos.split(',').includes(metodo) && re.test(p)) return { area, modelo: modelo || null };
    }
    return null;
}

// Id de Mongo que va en la ruta (para buscar de qué servidor es el recurso).
function idDeRuta(ruta) {
    const m = String(ruta || '').match(/\/([0-9a-f]{24})(?:\/|$)/i);
    return m ? m[1] : null;
}

// Servidor al que apunta la petición: el de la ruta (/config/:guildId), el de la query o el del cuerpo.
function guildDeRuta(req) {
    const p = String(req.path || '').replace(/^\/api(?=\/)/i, '');
    const m = p.match(/^\/(?:config|seguridad|bienvenidas|cuenta|embed|embudo|resumen)\/([^/]+)/i);
    return (m && m[1]) || req.query?.guildId || req.body?.guildId || null;
}

// TODOS los servidores a los que apunta la petición por lo que manda el cliente (CAL-0015):
// el de la ruta y, además, los de la query y el cuerpo si son otros. Antes se cogía solo el
// primero, así que «PUT /reportes/<id de B>?guildId=A» se miraba en A. El middleware añade
// el servidor del recurso (por id o por canal) y exige el área en cada uno de ellos.
function servidoresDeRuta(req) {
    const p = String(req.path || '').replace(/^\/api(?=\/)/i, '');
    const m = p.match(/^\/(?:config|seguridad|bienvenidas|cuenta|embed|embudo|resumen)\/([^/]+)/i);
    const lista = [m && m[1], req.query?.guildId, req.body?.guildId]
        .filter((g) => g !== undefined && g !== null && g !== '')
        .map((g) => (typeof g === 'string' ? g : JSON.stringify(g))); // algo raro nunca coincide con un servidor suyo
    return { enRuta: (m && m[1]) || null, todos: [...new Set(lista)] };
}

// Servidores en los que hay que tener el área de la regla para esta petición: los que manda
// el cliente (servidoresDeRuta) más el DEL RECURSO, que manda siempre que se pueda saber:
// el del documento por id (sorteo, reporte, panel…) o, si la ruta no dice servidor, el del
// canal (tickets por canalId). Devuelve { servidores } o { noEncontrado: true }.
// `buscarDoc(modelo, id)` y `guildDeCanal(id, area)` los pone el middleware (BD y Discord).
async function servidoresAComprobar(req, regla, { buscarDoc, guildDeCanal }) {
    const { enRuta, todos } = servidoresDeRuta(req);
    let delRecurso = null;
    if (regla.modelo) {
        const id = idDeRuta(req.path);
        if (id) {
            const doc = await buscarDoc(regla.modelo, id);
            if (!doc) return { noEncontrado: true };
            delRecurso = doc.guildId || null;
        }
    }
    if (!delRecurso && !enRuta) {
        const sf = (String(req.path || '').match(/\/(\d{17,20})(?:\/|$)/) || [])[1];
        if (sf) delRecurso = (await guildDeCanal(sf, regla.area)) || null;
    }
    return { servidores: [...new Set([...todos, delRecurso].filter(Boolean))] };
}

// ¿El primer tramo de la ruta (lo que va tras /api) lleva mayúsculas? (CAL-0002) Ninguna
// ruta de la API las tiene ahí («/config», «/soporte», «/portal»…), así que algo como
// «/api/CONFIG/<id>/…» se corta con un 404 antes de los filtros de acceso.
function mayusculasEnRuta(ruta) {
    const p = String(ruta || '').replace(/^\/api(?=\/)/i, '');
    return /[A-Z]/.test(p.split('/')[1] || '');
}

module.exports = { REGLAS, areaDeRuta, idDeRuta, guildDeRuta, servidoresDeRuta, servidoresAComprobar, mayusculasEnRuta };
