// ============================================================================
// Rutas de «Bot que habla» (2.9.22, utils/vozHablada.js) y de sus bots ayudantes (utils/ayudantesVoz.js).
//   • /config/:guildId/modulos/voz  → ajustes del servidor (área «musica», utils/areasRutas.js) y qué ayudantes
//                                     están en ese servidor, con su enlace de invitar.
//   • /owner/voces                  → los bots ayudantes (SOLO propietarios). Los tokens NUNCA salen de aquí:
//                                     solo nombre, foto y sus 4 últimos caracteres.
// ============================================================================
const express = require('express');
const ServidorConfig = require('../../models/ServidorConfig.js');
const V = require('../../utils/vozHablada.js');
const A = require('../../utils/ayudantesVoz.js');

module.exports = ({ client }) => {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas (CAL-0002)
    const ruta = (r) => `/config/:guildId/modulos/${r}`;

    function exigeOwner(req, res, next) {
        if (req.staff && req.staff.owner) return next();
        return res.status(403).json({ error: 'Solo el propietario del bot puede hacer esto.' });
    }

    // Lo que ve la sección del servidor: los ajustes, las voces y dónde está leyendo ahora.
    async function datosServidor(guild, cfg) {
        const ayudantes = await A.deServidor(guild.id).catch(() => []);
        const nombreCanal = (id) => guild.channels.cache.get(id)?.name || id;
        return {
            config: V.normalizarConfig(cfg?.vozHablada),
            voces: V.VOCES,
            idiomas: V.IDIOMAS,
            limites: V.LIMITES,
            principal: client.user ? { id: client.user.id, nombre: client.user.username, avatar: client.user.displayAvatarURL({ size: 64 }) } : null,
            ayudantes,
            maxAyudantes: A.MAX_AYUDANTES,
            enCurso: V.estadoServidor(guild.id).map((s) => ({ ...s, canal: nombreCanal(s.canalId) })),
        };
    }

    router.get(ruta('voz'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const cfg = await ServidorConfig.findOne({ guildId: guild.id }).select('vozHablada').lean();
            res.json(await datosServidor(guild, cfg));
        } catch (e) { console.error('GET voz:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.put(ruta('voz'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const b = req.body || {};
            const previo = await ServidorConfig.findOne({ guildId: guild.id }).select('vozHablada').lean();
            const c = V.normalizarConfig({ ...V.normalizarConfig(previo?.vozHablada), ...b });
            // Solo canales de voz y roles que existan en este servidor.
            c.canales = c.canales.filter((id) => guild.channels.cache.get(id)?.type === 2);
            if (c.rolId) {
                const rol = guild.roles.cache.get(c.rolId);
                const nuevo = b.rolId !== undefined && String(b.rolId || '') !== String(previo?.vozHablada?.rolId || '');
                // Uno recién elegido que no existe: error. El guardado que ya no existe (lo borraron en Discord): «todos»,
                // para que se pueda seguir guardando (y apagar) sin quedarse atascado.
                if (!rol || rol.id === guild.id) {
                    if (nuevo) return res.status(400).json({ error: 'Ese rol no existe en el servidor.' });
                    c.rolId = null;
                }
            }
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: { vozHablada: c } }, { returnDocument: 'after', upsert: true });
            if (!c.activo) V.cerrarServidor(guild.id).catch(() => {});
            res.json({ success: true, config: V.normalizarConfig(nueva.vozHablada) });
        } catch (e) { console.error('PUT voz:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ---- Bots ayudantes (solo propietarios) ----
    router.get('/owner/voces', exigeOwner, async (req, res) => {
        try { res.json({ ayudantes: await A.lista(client.guilds.cache.values()), max: A.MAX_AYUDANTES, principalId: client.user?.id || null }); }
        catch (e) { console.error('GET owner/voces:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // Freno: cada intento inicia sesión en Discord; no más de 10 por hora y propietario.
    const intentos = new Map();
    router.post('/owner/voces', exigeOwner, async (req, res) => {
        try {
            const quien = req.staff?.id || 'clave';
            const ahora = Date.now();
            const lista = (intentos.get(quien) || []).filter((t) => ahora - t < 3600_000);
            if (lista.length >= 10) return res.status(429).json({ error: 'Demasiados intentos. Prueba otra vez dentro de un rato.' });
            lista.push(ahora); intentos.set(quien, lista);
            const r = await A.anadir(req.body?.token, { porId: req.staff?.id || null });
            if (r.error) return res.status(r.codigo === 'lleno' ? 409 : 400).json({ error: r.error, codigo: r.codigo });
            res.json({ success: true, ayudante: r.ayudante, avisos: r.avisos });
        } catch (e) { console.error('POST owner/voces:', e.message); res.status(500).json({ error: 'No se pudo añadir' }); }
    });

    router.delete('/owner/voces/:id', exigeOwner, async (req, res) => {
        try {
            const ok = await A.quitar(req.params.id);
            if (!ok) return res.status(404).json({ error: 'Ese ayudante no está.' });
            res.json({ success: true });
        } catch (e) { console.error('DELETE owner/voces:', e.message); res.status(500).json({ error: 'No se pudo quitar' }); }
    });

    return router;
};
