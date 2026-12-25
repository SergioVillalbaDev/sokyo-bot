// La API no se guarda en la caché del navegador (2.7.28).
//
// Las respuestas de /api llevan la sesión renovada (cabecera X-Sokyo-Token, ver renovarSesion en api/server.js).
// Sin «no-store» el navegador las guardaba y, al revalidarlas (If-None-Match → 304), devolvía la cabecera vieja
// que tenía guardada: el panel cambiaba la sesión recién iniciada por una caducada y salía «Tu sesión ha
// caducado» a los pocos segundos de entrar. Además, en un ordenador compartido, la sesión de otra persona.
// Por eso: no-store por defecto (una ruta puede poner otra cosa después, p. ej. una imagen) y sin 304.
function sinCacheApi(req, res, next) {
    res.set('Cache-Control', 'no-store');
    delete req.headers['if-none-match'];
    delete req.headers['if-modified-since'];
    next();
}

module.exports = { sinCacheApi };
