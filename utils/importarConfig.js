// Importar o copiar ajustes (Panel → Copia de seguridad): lo que llega de un archivo hecho a
// mano o de otro servidor pasa por las MISMAS reglas que al guardar cada sección (CAL-0006).
// Antes bastaba con el área «config» para escribir cualquier ajuste no interno: secciones sin
// su área, premios de oro por encima del tope, más cosas de las que deja el plan Free o un
// webhook hacia la red local.
//
// sanearImportacion(planos, { cfgDestino, tieneArea }) recibe los ajustes ya aplanados
// ({ 'bienvenida.canalId': '…' }) y devuelve { planos, omitidas }:
//   - quita los ajustes de las secciones cuya área no tiene quien importa (`omitidas` = esas áreas);
//   - recorta los premios de oro a su tope (utils/limites.js → TOPES_ORO);
//   - recorta las listas con techo en el plan Free (auto-respuestas, roles por nivel, tienda);
//   - deja vacía la dirección del webhook saliente si no es https pública (utils/redSegura.js).
const { areaDeCampo } = require('./areasConfig.js');
const { TOPES_ORO, topeOro, limite } = require('./limites.js');
const { urlEsSegura } = require('./redSegura.js');

// Ajuste aplanado -> clave de LIMITES_FREE (las listas que guarda la propia config).
const LISTAS_CON_TECHO = { autoRespuestas: 'autoRespuestas', recompensasNivel: 'rolesPorNivel', 'tienda.productos': 'tiendaProductos' };

async function sanearImportacion(entrada, { cfgDestino = {}, tieneArea = async () => true } = {}) {
    // 0) Todo aplanado del mismo modo (un objeto bajo una clave con puntos, también) y sin
    // posiciones de lista ('tienda.productos.7', 'temporadas.oro.0'): así ningún ajuste se
    // salta los topes de abajo por llegar escrito de otra forma.
    const { aplanar, esObjeto, esInterno } = require('./camposInternos.js');
    const planos = {};
    for (const [k, v] of Object.entries(entrada || {})) {
        if (esObjeto(v) && Object.keys(v).length) Object.assign(planos, aplanar(v, k));
        else planos[k] = v;
    }
    for (const k of Object.keys(planos)) {
        if (esInterno(k) || k.split('.').some((p) => p === '' || /^\d+$/.test(p))) delete planos[k];
    }
    // 1) Áreas: cada ajuste, la de su sección. Se pregunta una vez por área.
    const permitidas = new Map();
    const omitidas = new Set();
    for (const k of Object.keys(planos)) {
        const area = areaDeCampo(k);
        if (!permitidas.has(area)) permitidas.set(area, !!(await tieneArea(area)));
        if (!permitidas.get(area)) { delete planos[k]; omitidas.add(area); }
    }
    // 2) Premios de oro, a su tope (los mismos que al guardar en el panel).
    for (const clave of Object.keys(TOPES_ORO)) {
        if (!(clave in planos)) continue;
        planos[clave] = clave === 'temporadas.oro'
            ? require('./temporadas.js').oroPodio(planos[clave]) // los 3 del podio, como en su sección
            : topeOro(clave, planos[clave]);
    }
    // 3) Techos del plan Free en las listas.
    for (const [ruta, clave] of Object.entries(LISTAS_CON_TECHO)) {
        if (!Array.isArray(planos[ruta])) continue;
        const tope = limite(cfgDestino, clave);
        if (Number.isFinite(tope) && planos[ruta].length > tope) planos[ruta] = planos[ruta].slice(0, tope);
    }
    // 4) Webhook saliente: solo https a una dirección pública (como en su sección).
    if ('webhooksSalientes.url' in planos) {
        const url = typeof planos['webhooksSalientes.url'] === 'string' ? planos['webhooksSalientes.url'].trim().slice(0, 500) : '';
        planos['webhooksSalientes.url'] = url && /^https:\/\//i.test(url) && (await urlEsSegura(url).catch(() => false)) ? url : '';
    }
    return { planos, omitidas: [...omitidas] };
}

module.exports = { sanearImportacion, LISTAS_CON_TECHO };
