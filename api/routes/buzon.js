// Buzón de los propietarios (2.9.16, utils/buzon.js): lo que los propietarios del bot le escriben al bot por privado,
// para Claude. Va bajo /api/soporte, así que solo entra la clave de soporte (en «lectura», solo GET) o una sesión de
// propietario (api/server.js). Se monta ANTES de api/routes/soporte.js: si no, «/soporte/:guildId» se come «buzon».
//
//   GET  /api/soporte/buzon?pendientes=1      → mensajes (de los más viejos a los más nuevos) con sus adjuntos
//   GET  /api/soporte/buzon/estado            → espacio libre y total del disco de la Pi, lo que ocupa el buzón y pendientes
//   GET  /api/soporte/buzon/propietarios      → los propietarios del bot (id y nombre), para escribir a uno concreto
//   GET  /api/soporte/buzon/archivo/:id       → descarga un adjunto
//   POST /api/soporte/buzon/leidos            → { ids: [...] } los marca como leídos
//   POST /api/soporte/buzon/responder         → { usuarioId?, texto, enRespuestaA? } manda un privado a un propietario
const express = require('express');
const buzon = require('../../utils/buzon.js');

module.exports = ({ client }) => {
    const router = express.Router({ caseSensitive: true });
    // Por si acaso: solo la clave de soporte o un propietario (el filtro general de /api/soporte ya lo hace).
    const soloSoporte = (req, res, next) => (req.staff?.soporte || req.staff?.owner ? next() : res.status(403).json({ error: 'Solo el propietario del bot puede hacer esto.' }));

    router.get('/soporte/buzon', soloSoporte, async (req, res) => {
        try {
            const pendientes = ['1', 'true', 'si'].includes(String(req.query.pendientes || ''));
            const mensajes = await buzon.listar({ pendientes, limite: parseInt(req.query.limite, 10) || 200 });
            res.json({ total: mensajes.length, mensajes });
        } catch (e) { console.error('buzón GET:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.get('/soporte/buzon/estado', soloSoporte, async (req, res) => {
        try { res.json(await buzon.estado()); } catch (e) { console.error('buzón estado:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.get('/soporte/buzon/propietarios', soloSoporte, async (req, res) => {
        try { res.json({ propietarios: await buzon.propietarios(client) }); } catch (e) { console.error('buzón propietarios:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.get('/soporte/buzon/archivo/:id', soloSoporte, async (req, res) => {
        try {
            const a = await buzon.adjunto(req.params.id);
            if (!a) return res.status(404).json({ error: 'No encontrado' });
            // Siempre como descarga y sin ejecutar nada: un .html o .svg no puede correr en el dominio del panel.
            res.attachment(a.nombre || req.params.id);
            res.setHeader('Content-Type', a.tipo || 'application/octet-stream');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
            res.sendFile(a.ruta, { dotfiles: 'deny' }, (e) => { if (e && !res.headersSent) res.status(404).json({ error: 'No encontrado' }); });
        } catch (e) { console.error('buzón archivo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.post('/soporte/buzon/leidos', soloSoporte, async (req, res) => {
        try {
            const ids = req.body?.ids;
            if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'Faltan los ids' });
            res.json({ success: true, marcados: await buzon.marcarLeidos(ids) });
        } catch (e) { console.error('buzón leídos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.post('/soporte/buzon/responder', soloSoporte, async (req, res) => {
        try {
            const b = req.body || {};
            if (typeof b.texto !== 'string') return res.status(400).json({ error: 'Falta el texto' });
            const r = await buzon.responder(client, { usuarioId: b.usuarioId, texto: b.texto, enRespuestaA: b.enRespuestaA });
            const { codigo, ...resto } = r;
            if (codigo !== 200) return res.status(codigo).json(resto);
            res.json({ success: true, ...resto });
        } catch (e) {
            console.error('buzón responder:', e.message);
            res.status(502).json({ error: 'Discord no dejó mandar el mensaje', detalle: String(e.message).slice(0, 200) });
        }
    });

    return router;
};
