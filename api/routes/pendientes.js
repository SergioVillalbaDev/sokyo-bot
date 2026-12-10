// 🔔 Lo que espera una decisión del staff (2.5.3), para la campana del panel: presentaciones con «Aceptar /
// Rechazar», verificaciones con aprobación, solicitudes (entrar al staff…) y confesiones por revisar. Tickets,
// reportes y sugerencias los carga el panel aparte (ya lo hacía). Cada cosa solo sale si tienes acceso a su área.
//   GET /api/pendientes/:guildId → { items: [{ tipo, id, titulo, detalle, fecha, tab }] }
const express = require('express');

const MAX = 20;
// tipo → área de «Acceso al panel», sección del panel y cómo sacarlo de la base de datos.
const TIPOS = [
    {
        tipo: 'presentaciones', area: 'comunidad', tab: 'com-presentaciones',
        buscar: (gid) => require('../../models/Presentacion.js').find({ guildId: gid, procesada: false, descartada: { $ne: true }, estado: 'pendiente' })
            .sort({ creadoFecha: -1 }).limit(MAX).select('autor autorId creadoFecha').lean(),
        item: (d) => ({ titulo: d.autor || d.autorId || '', fecha: d.creadoFecha }),
    },
    {
        tipo: 'verificaciones', area: 'entrada', tab: 'seg-verificacion',
        buscar: (gid) => require('../../models/SolicitudEntrada.js').find({ guildId: gid, estado: { $in: ['pendiente', 'revisando'] } })
            .sort({ fecha: -1 }).limit(MAX).select('userTag userId fecha').lean(),
        item: (d) => ({ titulo: d.userTag || d.userId || '', fecha: d.fecha }),
    },
    {
        tipo: 'solicitudes', area: 'roles', tab: 'com-solicitudes',
        buscar: (gid) => require('../../models/Solicitud.js').find({ guildId: gid, estado: 'pendiente' })
            .sort({ fecha: -1 }).limit(MAX).select('userTag userId fecha').lean(),
        item: (d) => ({ titulo: d.userTag || d.userId || '', fecha: d.fecha }),
    },
    {
        // Sin quién la escribió: las confesiones son anónimas (solo un trozo del texto).
        tipo: 'confesiones', area: 'comunidad', tab: 'com-confesiones',
        buscar: (gid) => require('../../models/Confesion.js').find({ guildId: gid, estado: 'pendiente' })
            .sort({ fecha: -1 }).limit(MAX).select('texto fecha').lean(),
        item: (d) => ({ titulo: String(d.texto || '').replace(/\s+/g, ' ').slice(0, 80), fecha: d.fecha }),
    },
];

module.exports = function rutasPendientes({ tieneAreaAcceso }) {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas: «/CONFIG/…» no es «/config/…» (CAL-0002)
    router.get('/pendientes/:guildId', async (req, res) => {
        try {
            const gid = req.params.guildId;
            const listas = await Promise.all(TIPOS.map(async (T) => {
                if (!(await tieneAreaAcceso(req, gid, T.area).catch(() => false))) return [];
                const docs = await T.buscar(gid).catch(() => []);
                return docs.map((d) => ({ tipo: T.tipo, id: String(d._id), tab: T.tab, ...T.item(d) }));
            }));
            res.json({ items: listas.flat() });
        } catch (e) { console.error('Pendientes:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    return router;
};

module.exports.TIPOS = TIPOS;
