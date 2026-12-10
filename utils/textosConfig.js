// Ajustes de textos del bot (Comandos y prefijo, Tickets → mensaje para abrir), validados antes de guardar (CAL-0090).
// Los topes son los de Discord: un título de embed 256, la descripción 4096 (aquí 4000), el pie 2048, el texto de un
// botón 80 y un mensaje 2000. El prefijo, de 1 a 5 caracteres y sin espacios; el color, #rrggbb.
const TOPES = {
    mensajeSoporteTitulo: 256, mensajeSoporteDescripcion: 4000, footerPersonalizado: 2048,
    textoBoton: 80, mensajeBienvenida: 2000, categoriaArchivados: 100,
};

// Devuelve el texto del error (en español; utils/erroresApi.js lo traduce) o null si todo vale.
function errorTextos(cambios) {
    for (const [campo, tope] of Object.entries(TOPES)) {
        if (!(campo in cambios)) continue;
        const v = cambios[campo];
        if (v !== null && typeof v !== 'string') return 'Algún texto no es válido';
        if ((v || '').length > tope) return 'Algún texto es demasiado largo para Discord';
    }
    if ('textoBoton' in cambios && !String(cambios.textoBoton || '').trim()) return 'El botón necesita un texto';
    if ('prefijo' in cambios && (typeof cambios.prefijo !== 'string' || cambios.prefijo.length > 5 || /\s/.test(cambios.prefijo))) {
        return 'El prefijo tiene que tener de 1 a 5 caracteres y sin espacios';
    }
    if ('colorEmbed' in cambios && !/^#[0-9a-f]{6}$/i.test(String(cambios.colorEmbed || ''))) return 'El color tiene que estar en formato #rrggbb';
    return null;
}

module.exports = { errorTextos, TOPES };
