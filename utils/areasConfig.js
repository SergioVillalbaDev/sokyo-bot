// Área del panel de cada ajuste de la configuración (ServidorConfig), por la raíz de su
// ruta ('bienvenida.canalId' -> bienvenida -> «entrada»). Es la MISMA área que pide la
// sección del menú donde se cambia (navConfig.js, `area`) y la ruta de la API que lo guarda.
// La usan quien guarda varias cosas a la vez sin pasar por la ruta de cada sección:
// importar/copiar ajustes (Backup), «Deshacer» del historial y los arreglos del Diagnóstico,
// y las rutas que mezclan ajustes de dos secciones (textos, comportamiento).
// test/revision-areas.test.js comprueba que cada raíz del modelo tiene su área y que
// coincide con la sección del historial (utils/historialCambios.js) y con navConfig.js.
const AREA_DE_RAIZ = {
    // Tickets (Tickets → Ajustes)
    motivos: 'tickets', urgencias: 'tickets', mensajeSoporteTitulo: 'tickets', mensajeSoporteDescripcion: 'tickets',
    textoBoton: 'tickets', mensajeBienvenida: 'tickets', panelTickets: 'tickets', categoriaArchivados: 'tickets',
    categoriaArchivadosId: 'tickets', rolStaffId: 'tickets', categoriaTicketsId: 'tickets', maxTicketsAbiertos: 'tickets',
    avisoSinRespuestaHoras: 'tickets', autoCierreDias: 'tickets', autoAsignar: 'tickets', respuestasRapidas: 'tickets',
    ratingActivo: 'tickets', enviarTranscript: 'tickets', avisoCierreCanal: 'tickets', pingSoporte: 'tickets',
    rolSoporteId: 'tickets', ayudaPrevia: 'tickets', ticketsPrivado: 'tickets',
    // Moderación
    automod: 'moderacion', canalModLogId: 'moderacion', dmSancion: 'moderacion', reportes: 'moderacion',
    // Llegada de miembros (verificación, bienvenidas, autorol) y niveles (su ítem del menú pide «entrada»)
    verificacion: 'entrada', preguntasEntrada: 'entrada', opcionesEntrada: 'entrada', embudoAB: 'entrada',
    bienvenida: 'entrada', bienvenidasExtra: 'entrada', despedida: 'entrada', autoRoles: 'entrada', autoRolesBots: 'entrada',
    nivelesActivo: 'entrada', xpMin: 'entrada', xpMax: 'entrada', xpCooldownSeg: 'entrada', xpVozActivo: 'entrada',
    xpVozPorMin: 'entrada', dificultad: 'entrada', anuncioTipo: 'entrada', canalNivelesId: 'entrada', mensajeSubida: 'entrada',
    recompensasNivel: 'entrada', recompensaAcumulativa: 'entrada', canalesSinXp: 'entrada', rolesSinXp: 'entrada',
    multiplicadoresRol: 'entrada', tarjetaActiva: 'entrada',
    // Roles
    coloresNombre: 'roles', tienda: 'roles', solicitudes: 'roles',
    // Comunidad y diversión
    canalSugerencias: 'comunidad', sugerenciasModo: 'comunidad', sugerenciasPlantilla: 'comunidad',
    sugerenciasMinLong: 'comunidad', sugerenciasPanel: 'comunidad', presentaciones: 'comunidad', dinamicas: 'comunidad',
    temporadas: 'comunidad', cumpleanos: 'comunidad', salonFama: 'comunidad', grupos: 'comunidad', clanes: 'comunidad',
    bromas: 'comunidad', casino: 'comunidad', compis: 'comunidad', combate: 'comunidad', mascota: 'comunidad',
    confesiones: 'comunidad',
    // Crecimiento
    crecimiento: 'crecimiento', contadoresCanal: 'crecimiento', liga: 'crecimiento',
    // Música y voz
    musica: 'musica', vozTemporal: 'musica', vozHablada: 'musica',
    // Mensajes
    autoRespuestas: 'mensajes', ausente: 'mensajes',
    // Datos y registro
    resumenDiario: 'datos', logsActivos: 'logs', canalLogsId: 'logs', webhooksSalientes: 'logs',
    // Ajustes (textos del bot, Mi cuenta, acceso al panel, guía del canal, perfil del bot)
    footerPersonalizado: 'config', colorEmbed: 'config', prefijo: 'config', idioma: 'config', panelCuenta: 'config',
    rolesPanelAcceso: 'config', rolesModeracion: 'config', accesoAreas: 'config', guiaCanal: 'config', perfilBot: 'config',
};

const raizDe = (ruta) => String(ruta).split('.')[0];
// Lo que no está en la tabla pide «config» (la sección de ajustes), nunca nada.
const areaDeCampo = (ruta) => AREA_DE_RAIZ[raizDe(ruta)] || 'config';
const areasDeCampos = (rutas) => new Set([...rutas].map(areaDeCampo));

// Áreas de los ajustes que CAMBIAN de verdad (`cambios` = { 'ruta.con.puntos': valor }).
// Así, una sección que reenvía entero un formulario compartido (los textos del mensaje de
// tickets van junto al prefijo y al idioma) solo pide el área de lo que toca.
function areasQueCambian(cambios, actual) {
    const { leerRuta } = require('./camposInternos.js');
    const firma = (v) => JSON.stringify(v === undefined ? null : v);
    const rutas = Object.keys(cambios || {}).filter((k) => firma(leerRuta(actual || {}, k)) !== firma(cambios[k]));
    return areasDeCampos(rutas);
}

module.exports = { AREA_DE_RAIZ, areaDeCampo, areasDeCampos, areasQueCambian, raizDe };
