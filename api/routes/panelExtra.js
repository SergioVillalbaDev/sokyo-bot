// ============================================================================
// Comodidades del panel: diagnóstico «¿Algo no funciona?» (con arreglos de un
// clic) e historial de cambios con «volver a como estaba».
// ============================================================================
const express = require('express');
const ServidorConfig = require('../../models/ServidorConfig.js');
const { diagnosticar, arreglar } = require('../../utils/diagnostico.js');
const { listarCambios, deshacerCambio, comoMapa } = require('../../utils/historialCambios.js');
const { errorRolesNuevos, rolesQueDaElBot } = require('../../utils/permisos.js');
const { leerRuta } = require('../../utils/camposInternos.js');

// Área de permisos que hace falta para tocar cada ajuste: la de SU sección, por la raíz de su
// ruta ('automod.palabras' -> moderacion), con la tabla completa de utils/areasConfig.js
// (CAL-0019: antes solo había unas pocas y lo demás pasaba con «config»).
const { areasDeCampos: areasDe } = require('../../utils/areasConfig.js');

// Copia de la config con unos ajustes puestos o quitados (para mirar qué roles daría).
function simular(actual, set, unset) {
    const copia = JSON.parse(JSON.stringify(actual || {}));
    const poner = (ruta, v) => {
        const partes = ruta.split('.');
        let o = copia;
        for (const p of partes.slice(0, -1)) { if (!o[p] || typeof o[p] !== 'object') o[p] = {}; o = o[p]; }
        o[partes[partes.length - 1]] = v;
    };
    for (const [k, v] of Object.entries(set)) poner(k, JSON.parse(JSON.stringify(v)));
    for (const k of Object.keys(unset)) poner(k, undefined);
    return copia;
}
// Valores que no se enseñan en el historial (llevan claves de acceso).
const OCULTOS = new Set(['webhooksSalientes']);

module.exports = ({ client, exigeArea, tieneAreaAcceso, idiomaPanel }) => {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas: «/CONFIG/…» no es «/config/…» (CAL-0002)

    // --- Novedades de la versión (ventana «Novedades» del panel) ---
    router.get('/novedades', (req, res) => {
        const { version } = require('../../package.json');
        const { NOVEDADES, novedadesDe } = require('../../utils/novedades.js');
        const idioma = idiomaPanel(req, null);
        // Las últimas versiones con novedades, de la más nueva a la más vieja.
        // Las internas (perfil del bot, servidor de pruebas) no salen: una versión sin nada más se salta.
        const versiones = Object.keys(NOVEDADES).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
            .map((v) => ({ version: v, novedades: novedadesDe(v, idioma) })).filter((v) => v.novedades.length).slice(0, 4);
        res.json({ version, versiones });
    });

    // --- Diagnóstico ---
    router.get('/diagnostico', async (req, res) => {
        try {
            const { guildId } = req.query;
            if (!guildId) return res.status(400).json({ error: 'Indica un servidor' });
            const cfg = await ServidorConfig.findOne({ guildId }).lean();
            res.json(await diagnosticar(client, guildId, cfg || {}, idiomaPanel(req, cfg)));
        } catch (e) {
            console.error('Diagnóstico:', e);
            res.status(500).json({ error: 'No se pudo hacer el diagnóstico' });
        }
    });

    router.post('/diagnostico/arreglar', exigeArea('config'), async (req, res) => {
        try {
            const ruta = String(req.body?.arreglo?.ruta || '');
            for (const area of areasDe([ruta])) {
                if (!(await tieneAreaAcceso(req, req.body.guildId, area))) return res.status(403).json({ error: 'No tienes acceso a esta sección del panel' });
            }
            const r = await arreglar(client, req.body.guildId, req.body.arreglo);
            if (!r.ok) return res.status(400).json({ error: 'Ese arreglo no se puede hacer desde aquí' });
            res.json({ success: true });
        } catch (e) {
            console.error('Arreglo del diagnóstico:', e);
            res.status(500).json({ error: 'No se pudo arreglar' });
        }
    });

    // --- Historial de cambios ---
    router.get('/cambios', exigeArea('config'), async (req, res) => {
        try {
            const lista = await listarCambios(req.query.guildId, { limite: Number(req.query.limite) || 40, antesDe: req.query.antes || null });
            res.json(lista.map((c) => ({
                id: String(c._id), fecha: c.fecha, usuarioId: c.usuarioId, usuarioNombre: c.usuarioNombre,
                secciones: c.secciones, claves: c.claves, deshaceA: c.deshaceA ? String(c.deshaceA) : null,
                deshechoPor: c.deshechoPor, deshechoEn: c.deshechoEn,
                antes: Object.fromEntries(Object.entries(comoMapa(c, c.antes)).map(([k, v]) => [k, OCULTOS.has(k.split('.')[0]) ? '••••' : v])),
                despues: Object.fromEntries(Object.entries(comoMapa(c, c.despues)).map(([k, v]) => [k, OCULTOS.has(k.split('.')[0]) ? '••••' : v])),
            })));
        } catch (e) {
            console.error('Historial de cambios:', e);
            res.status(500).json({ error: 'No se pudo cargar el historial' });
        }
    });

    // El cambio puede ser de otro servidor de los suyos (p. ej. al copiar la
    // configuración a otro): se mira el acceso en el servidor del cambio.
    router.post('/cambios/:id/deshacer', async (req, res) => {
        try {
            const CambioPanel = require('../../models/CambioPanel.js');
            const c = await CambioPanel.findById(req.params.id).select('guildId claves').lean().catch(() => null);
            if (!c) return res.status(404).json({ error: 'Ese cambio no existe', codigo: 'no_existe' });
            // El área de cada ajuste que se deshace (no basta con «config»); sin claves, «config».
            const areas = areasDe(c.claves || []);
            if (!areas.size) areas.add('config');
            for (const area of areas) {
                if (!(await tieneAreaAcceso(req, c.guildId, area))) return res.status(403).json({ error: 'No tienes acceso a esta sección del panel' });
            }
            // Los roles que volvería a dar el bot siguen la regla de jerarquía de siempre:
            // nadie puede «deshacer» hasta un rol que no podría poner a mano.
            const comprobar = ({ actual, set, unset }) => errorRolesNuevos(client, req.staff, c.guildId, rolesQueDaElBot(simular(actual, set, unset)), rolesQueDaElBot(actual));
            const r = await deshacerCambio(req.params.id, req.staff || null, { forzar: !!req.body.forzar, comprobar });
            if (!r.ok) {
                const estado = r.codigo === 'cambiado_despues' ? 409 : r.codigo === 'sin_permiso' ? 403 : 400;
                return res.status(estado).json({ error: r.error || r.codigo, codigo: r.codigo, claves: r.claves || [] });
            }
            // Si lo deshecho cambia un mensaje ya publicado (Preséntate, Mi cuenta…), se
            // reescribe también en Discord (en segundo plano; solo edita, nunca publica).
            const publicados = require('../../utils/panelesPublicados.js');
            if (publicados.afectaPaneles(r.claves)) {
                publicados.refrescarPanelesPublicados(client, c.guildId)
                    .catch((e) => console.error('Error actualizando paneles tras deshacer:', e.message));
            }
            res.json({ success: true, id: r.id, claves: r.claves, omitidas: r.omitidas });
        } catch (e) {
            console.error('Deshacer cambio:', e);
            res.status(500).json({ error: 'No se pudo deshacer' });
        }
    });

    return router;
};
