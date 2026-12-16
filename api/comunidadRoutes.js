// Rutas del panel para la sección Comunidad (sorteos, eventos, encuestas,
// sugerencias, presentaciones). Se montan desde api/server.js con
// montarRutasComunidad(app, client), DESPUÉS del middleware de auth (req.staff)
// y ANTES del fallback SPA. El frontend las consume desde src/hooks/useDashboard.js.
const ServidorConfig = require('../models/ServidorConfig.js');
const { errorRolesNuevos } = require('../utils/permisos.js');
const Encuesta = require('../models/Encuesta.js');
const Sorteo = require('../models/Sorteo.js');
const Evento = require('../models/Evento.js');
const Sugerencia = require('../models/Sugerencia.js');
const Presentacion = require('../models/Presentacion.js');
const TriviaPregunta = require('../models/TriviaPregunta.js');
const comunidad = require('../utils/comunidad.js');
const { sanearPanel, mismoPanel, embedDeFabrica } = require('../utils/panelMensaje.js');

module.exports = function montarRutasComunidad(app, client) {
    // Filtro por servidor respetando el alcance del staff (igual que /api/anuncios).
    const filtroGuild = (req) => {
        const filtro = {};
        const { guildId } = req.query;
        if (guildId) filtro.guildId = guildId;
        else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
        return filtro;
    };
    // ¿Tiene el staff permiso sobre este servidor? (para PUT/DELETE por id).
    const puedeGestionar = (req, gid) =>
        !req.staff || req.staff.owner || (req.staff.guilds || []).includes(gid);

    const fechaFutura = (v) => {
        const f = new Date(v);
        return !isNaN(f.getTime()) && f.getTime() > Date.now() - 60000 ? f : null;
    };

    // ===================== SORTEOS =====================
    app.get('/api/sorteos', async (req, res) => {
        try { res.json(await Sorteo.find(filtroGuild(req)).sort({ creadoFecha: -1 }).limit(100)); }
        catch (e) { console.error('GET sorteos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post('/api/sorteos', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (!guild.channels.cache.get(String(b.canalId))) return res.status(400).json({ error: 'Canal no válido' });
            const fecha = fechaFutura(b.fechaFin);
            if (!fecha) return res.status(400).json({ error: 'La fecha debe ser futura' });
            if (!b.nombre || !b.premio) return res.status(400).json({ error: 'Faltan datos del sorteo' });

            const doc = await Sorteo.create({
                guildId,
                canalId: String(b.canalId),
                nombre: String(b.nombre).slice(0, 100),
                premio: String(b.premio).slice(0, 200),
                ganadores: Math.min(20, Math.max(1, parseInt(b.ganadores, 10) || 1)),
                nivelMin: Math.max(0, parseInt(b.nivelMin, 10) || 0),
                rolRequerido: b.rolRequerido || null,
                imagen: b.imagen || null,
                multiplicadores: (Array.isArray(b.multiplicadores) ? b.multiplicadores : [])
                    .filter((m) => m && m.rolId)
                    .map((m) => ({ rolId: String(m.rolId), multiplicador: Math.max(1, Math.min(100, parseInt(m.multiplicador, 10) || 1)) }))
                    .slice(0, 10),
                // Invitaciones: mínimo para participar y papeletas extra por persona invitada.
                invitacionesMin: Math.min(100, Math.max(0, parseInt(b.invitacionesMin, 10) || 0)),
                entradasPorInvitacion: Math.min(10, Math.max(0, parseInt(b.entradasPorInvitacion, 10) || 0)),
                maxEntradasExtra: Math.min(100, Math.max(1, parseInt(b.maxEntradasExtra, 10) || 10)),
                fechaFin: fecha,
                creadoPor: (req.staff && req.staff.username) || 'Panel Web',
            });
            // CAL-0042: si no sale en Discord no se da por creado (antes decía «Creado» sin mensaje que pulsar).
            if (!(await comunidad.publicarSorteo(client, doc).catch(() => false))) {
                await Sorteo.deleteOne({ _id: doc._id }).catch(() => {});
                return res.status(400).json({ error: 'El bot no ha podido publicarlo en ese canal: comprueba que puede verlo, escribir y mandar enlaces/imágenes ahí. No se ha creado nada.', codigo: 'sin_discord' });
            }
            res.json({ success: true, sorteo: doc });
        } catch (e) { console.error('POST sorteo:', e.message); res.status(400).json({ error: 'No se pudo crear' }); }
    });

    // Editar un sorteo en marcha (1.9.12): el mensaje de Discord se actualiza solo.
    app.put('/api/sorteos/:id', async (req, res) => {
        try {
            const s = await Sorteo.findById(req.params.id);
            if (!s) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, s.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            if (!s.activo) return res.status(400).json({ error: 'Ya ha terminado: no se puede editar' });
            const b = req.body || {};
            if (b.nombre !== undefined) { if (!String(b.nombre).trim()) return res.status(400).json({ error: 'Falta el nombre' }); s.nombre = String(b.nombre).slice(0, 100); }
            if (b.premio !== undefined) { if (!String(b.premio).trim()) return res.status(400).json({ error: 'Falta el premio' }); s.premio = String(b.premio).slice(0, 200); }
            if (b.fechaFin !== undefined) { const f = fechaFutura(b.fechaFin); if (!f) return res.status(400).json({ error: 'La fecha debe ser futura' }); s.fechaFin = f; }
            if (b.ganadores !== undefined) s.ganadores = Math.min(20, Math.max(1, parseInt(b.ganadores, 10) || 1));
            if (b.nivelMin !== undefined) s.nivelMin = Math.max(0, parseInt(b.nivelMin, 10) || 0);
            if (b.rolRequerido !== undefined) s.rolRequerido = b.rolRequerido || null;
            if (b.imagen !== undefined) s.imagen = b.imagen || null;
            if (Array.isArray(b.multiplicadores)) {
                s.multiplicadores = b.multiplicadores.filter((m) => m && m.rolId)
                    .map((m) => ({ rolId: String(m.rolId), multiplicador: Math.max(1, Math.min(100, parseInt(m.multiplicador, 10) || 1)) })).slice(0, 10);
            }
            if (b.invitacionesMin !== undefined) s.invitacionesMin = Math.min(100, Math.max(0, parseInt(b.invitacionesMin, 10) || 0));
            if (b.entradasPorInvitacion !== undefined) s.entradasPorInvitacion = Math.min(10, Math.max(0, parseInt(b.entradasPorInvitacion, 10) || 0));
            if (b.maxEntradasExtra !== undefined) s.maxEntradasExtra = Math.min(100, Math.max(1, parseInt(b.maxEntradasExtra, 10) || 10));
            await s.save();
            const enDiscord = await comunidad.refrescarPublicado(client, 'sorteo', s);
            res.json({ success: true, sorteo: s, enDiscord });
        } catch (e) { console.error('PUT sorteo:', e.message); res.status(400).json({ error: 'No se pudo guardar' }); }
    });

    app.post('/api/sorteos/:id/terminar', async (req, res) => {
        try {
            const s = await Sorteo.findById(req.params.id);
            if (!s) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, s.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            if (!s.activo) return res.status(400).json({ error: 'Ya ha terminado' });
            await comunidad.finalizarSorteo(client, s);
            res.json({ success: true });
        } catch (e) { console.error('Terminar sorteo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post('/api/sorteos/:id/reroll', async (req, res) => {
        try {
            const s = await Sorteo.findById(req.params.id);
            if (!s) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, s.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            if (!s.participantes.length) return res.status(400).json({ error: 'No hubo participantes' });
            if (s.activo) return res.status(400).json({ error: 'El sorteo aún no ha terminado' });
            if (!comunidad.quedanParaRepetir(s)) return res.status(400).json({ error: 'Ya han ganado todos los participantes: no queda nadie para un nuevo ganador' });
            const ganadores = await comunidad.finalizarSorteo(client, s, { reroll: true });
            res.json({ success: true, ganadores: ganadores || [] });
        } catch (e) { console.error('Reroll sorteo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // Lista de participantes de un sorteo, resolviendo los IDs a nombres/avatares.
    app.get('/api/sorteos/:id/participantes', async (req, res) => {
        try {
            const s = await Sorteo.findById(req.params.id);
            if (!s) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, s.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const guild = client.guilds.cache.get(s.guildId);
            const ids = (s.participantes || []).slice(0, 1000);

            // Resolver en bloque (más rápido que uno a uno); con respaldo a la caché.
            const miembros = new Map();
            if (guild && ids.length) {
                try {
                    const col = await guild.members.fetch({ user: ids });
                    col.forEach((m) => miembros.set(m.id, m));
                } catch {
                    ids.forEach((uid) => { const m = guild.members.cache.get(uid); if (m) miembros.set(uid, m); });
                }
            }
            const out = ids.map((uid) => {
                const m = miembros.get(uid);
                return { id: uid, tag: m?.user?.tag || uid, avatar: m?.user?.displayAvatarURL?.({ size: 64 }) || null };
            });
            res.json(out);
        } catch (e) { console.error('GET participantes sorteo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.delete('/api/sorteos/:id', async (req, res) => {
        try {
            const s = await Sorteo.findById(req.params.id);
            if (!s) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, s.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await s.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE sorteo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ===================== EVENTOS =====================
    // Opciones de 1.10.0: evento nativo de Discord y premio por asistir (utils/eventosDiscord.js).
    const extrasEvento = (b, guild) => {
        const out = {};
        if (b.enDiscord !== undefined) out.enDiscord = !!b.enDiscord;
        if (b.canalVozId !== undefined) {
            const c = b.canalVozId ? guild.channels.cache.get(String(b.canalVozId)) : null;
            out.canalVozId = c && (c.type === 2 || c.type === 13) ? c.id : null; // 2 voz, 13 escenario
        }
        if (b.lugar !== undefined) out.lugar = String(b.lugar || '').slice(0, 100);
        if (b.duracionMin !== undefined) out.duracionMin = Math.max(15, Math.min(1440, parseInt(b.duracionMin, 10) || 60));
        if (b.premioOro !== undefined) out.premioOro = require('../utils/limites.js').topeOro('evento.premioOro', b.premioOro);
        if (b.premioXp !== undefined) out.premioXp = Math.max(0, Math.min(100000, parseInt(b.premioXp, 10) || 0));
        return out;
    };
    const eventosDiscord = require('../utils/eventosDiscord.js');
    app.get('/api/eventos', async (req, res) => {
        try { res.json(await Evento.find(filtroGuild(req)).sort({ fechaInicio: 1 }).limit(100)); }
        catch (e) { console.error('GET eventos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post('/api/eventos', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (!guild.channels.cache.get(String(b.canalId))) return res.status(400).json({ error: 'Canal no válido' });
            const fecha = fechaFutura(b.fechaInicio);
            if (!fecha) return res.status(400).json({ error: 'La fecha debe ser futura' });
            if (!b.titulo) return res.status(400).json({ error: 'Falta el título' });

            const doc = await Evento.create({
                guildId,
                canalId: String(b.canalId),
                titulo: String(b.titulo).slice(0, 100),
                descripcion: String(b.descripcion || '').slice(0, 500),
                tipo: ['voz', 'escenario', 'externo'].includes(b.tipo) ? b.tipo : 'voz',
                portada: b.portada || null,
                fechaInicio: fecha,
                recordatorio: Math.max(0, parseInt(b.recordatorio, 10) || 0),
                creadoPor: (req.staff && req.staff.username) || 'Panel Web',
                ...extrasEvento(b, guild),
            });
            if (!(await comunidad.publicarEvento(client, doc).catch(() => false))) {
                await Evento.deleteOne({ _id: doc._id }).catch(() => {});
                return res.status(400).json({ error: 'El bot no ha podido publicarlo en ese canal: comprueba que puede verlo, escribir y mandar enlaces/imágenes ahí. No se ha creado nada.', codigo: 'sin_discord' });
            }
            // El evento del bot ya está; si Discord rechaza el suyo, se avisa sin deshacer nada.
            const errorDiscord = doc.enDiscord ? await eventosDiscord.sincronizar(client, doc) : null;
            res.json({ success: true, evento: doc, errorDiscord });
        } catch (e) { console.error('POST evento:', e.message); res.status(400).json({ error: 'No se pudo crear' }); }
    });

    // Editar un evento (1.9.12): el mensaje de Discord se actualiza solo.
    app.put('/api/eventos/:id', async (req, res) => {
        try {
            const ev = await Evento.findById(req.params.id);
            if (!ev) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, ev.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const b = req.body || {};
            if (b.titulo !== undefined) { if (!String(b.titulo).trim()) return res.status(400).json({ error: 'Falta el título' }); ev.titulo = String(b.titulo).slice(0, 100); }
            if (b.descripcion !== undefined) ev.descripcion = String(b.descripcion || '').slice(0, 500);
            if (b.tipo !== undefined) ev.tipo = ['voz', 'escenario', 'externo'].includes(b.tipo) ? b.tipo : 'voz';
            if (b.portada !== undefined) ev.portada = b.portada || null;
            if (b.recordatorio !== undefined) ev.recordatorio = Math.max(0, parseInt(b.recordatorio, 10) || 0);
            if (b.fechaInicio !== undefined) {
                const f = fechaFutura(b.fechaInicio);
                if (!f) return res.status(400).json({ error: 'La fecha debe ser futura' });
                // Otra hora: los avisos vuelven a salir a su hora nueva.
                if (+f !== +ev.fechaInicio) { ev.recordatorioEnviado = false; ev.avisoInteresadosEnviado = false; }
                ev.fechaInicio = f;
                ev.premioDado = false; // con otra hora, el premio por asistir vuelve a contar
            }
            const guildEv = client.guilds.cache.get(ev.guildId);
            if (guildEv) Object.assign(ev, extrasEvento(b, guildEv));
            await ev.save();
            const enDiscord = await comunidad.refrescarPublicado(client, 'evento', ev);
            const errorDiscord = (ev.enDiscord || ev.discordEventId) ? await eventosDiscord.sincronizar(client, ev) : null;
            res.json({ success: true, evento: ev, enDiscord, errorDiscord });
        } catch (e) { console.error('PUT evento:', e.message); res.status(400).json({ error: 'No se pudo guardar' }); }
    });

    app.delete('/api/eventos/:id', async (req, res) => {
        try {
            const e = await Evento.findById(req.params.id);
            if (!e) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, e.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await eventosDiscord.borrar(client, e); // también de la pestaña «Eventos» de Discord
            await e.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE evento:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ===================== ENCUESTAS =====================
    app.get('/api/encuestas', async (req, res) => {
        try { res.json(await Encuesta.find(filtroGuild(req)).sort({ creadoFecha: -1 }).limit(100)); }
        catch (e) { console.error('GET encuestas:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post('/api/encuestas', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (!guild.channels.cache.get(String(b.canalId))) return res.status(400).json({ error: 'Canal no válido' });
            const fecha = fechaFutura(b.fechaFin);
            if (!fecha) return res.status(400).json({ error: 'La fecha debe ser futura' });
            const opciones = (Array.isArray(b.opciones) ? b.opciones : [])
                .map((o) => String(o).trim()).filter(Boolean).slice(0, 10);
            if (!b.pregunta || opciones.length < 2) return res.status(400).json({ error: 'Pon una pregunta y al menos 2 opciones' });

            const doc = await Encuesta.create({
                guildId,
                canalId: String(b.canalId),
                pregunta: String(b.pregunta).slice(0, 200),
                opciones: opciones.map((texto) => ({ texto })),
                multiple: !!b.multiple,
                anonima: !!b.anonima,
                fechaFin: fecha,
                creadoPor: (req.staff && req.staff.username) || 'Panel Web',
            });
            if (!(await comunidad.publicarEncuesta(client, doc).catch(() => false))) {
                await Encuesta.deleteOne({ _id: doc._id }).catch(() => {});
                return res.status(400).json({ error: 'El bot no ha podido publicarlo en ese canal: comprueba que puede verlo, escribir y mandar enlaces/imágenes ahí. No se ha creado nada.', codigo: 'sin_discord' });
            }
            res.json({ success: true, encuesta: doc });
        } catch (e) { console.error('POST encuesta:', e.message); res.status(400).json({ error: 'No se pudo crear' }); }
    });

    // Editar una encuesta abierta (1.9.12): pregunta, fecha y el TEXTO de las
    // opciones (no cuántas hay: los votos ya dados son de cada opción).
    app.put('/api/encuestas/:id', async (req, res) => {
        try {
            const enc = await Encuesta.findById(req.params.id);
            if (!enc) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, enc.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            if (enc.activa === false) return res.status(400).json({ error: 'Ya está cerrada: no se puede editar' });
            const b = req.body || {};
            if (b.pregunta !== undefined) { if (!String(b.pregunta).trim()) return res.status(400).json({ error: 'Falta la pregunta' }); enc.pregunta = String(b.pregunta).slice(0, 200); }
            if (b.fechaFin !== undefined) { const f = fechaFutura(b.fechaFin); if (!f) return res.status(400).json({ error: 'La fecha debe ser futura' }); enc.fechaFin = f; }
            if (Array.isArray(b.opciones)) {
                const textos = b.opciones.map((o) => String(o || '').trim());
                if (textos.length !== enc.opciones.length || textos.some((x) => !x)) return res.status(400).json({ error: 'Se puede cambiar el texto de las opciones, pero no cuántas hay' });
                textos.forEach((x, i) => { enc.opciones[i].texto = x.slice(0, 100); });
            }
            await enc.save();
            const enDiscord = await comunidad.refrescarPublicado(client, 'encuesta', enc);
            res.json({ success: true, encuesta: enc, enDiscord });
        } catch (e) { console.error('PUT encuesta:', e.message); res.status(400).json({ error: 'No se pudo guardar' }); }
    });

    app.delete('/api/encuestas/:id', async (req, res) => {
        try {
            const enc = await Encuesta.findById(req.params.id);
            if (!enc) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, enc.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await enc.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE encuesta:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ===================== SUGERENCIAS =====================
    app.get('/api/sugerencias', async (req, res) => {
        try { res.json(await Sugerencia.find(filtroGuild(req)).sort({ creadoFecha: -1 }).limit(200)); }
        catch (e) { console.error('GET sugerencias:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put('/api/sugerencias/:id', async (req, res) => {
        try {
            const sug = await Sugerencia.findById(req.params.id);
            if (!sug) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, sug.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const estado = req.body?.estado;
            if (['pendiente', 'revision', 'aceptada', 'rechazada'].includes(estado)) {
                sug.estado = estado;
                await sug.save();
                await comunidad.refrescarSugerencia(client, sug).catch(() => {});
            }
            res.json({ success: true, sugerencia: sug });
        } catch (e) { console.error('PUT sugerencia:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.delete('/api/sugerencias/:id', async (req, res) => {
        try {
            const sug = await Sugerencia.findById(req.params.id);
            if (!sug) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, sug.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await sug.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE sugerencia:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put('/api/config/:guildId/sugerencias', async (req, res) => {
        try {
            const b = req.body || {};
            const gid = req.params.guildId;
            const set = { canalSugerencias: b.canalSugerencias || null };
            if (b.sugerenciasModo !== undefined) set.sugerenciasModo = ['mensaje', 'formulario'].includes(b.sugerenciasModo) ? b.sugerenciasModo : 'mensaje';
            if (b.sugerenciasPlantilla !== undefined) set.sugerenciasPlantilla = String(b.sugerenciasPlantilla || '').slice(0, 1000);
            if (b.sugerenciasMinLong !== undefined) set.sugerenciasMinLong = Math.max(0, parseInt(b.sugerenciasMinLong, 10) || 0);
            // Cómo es el mensaje con el botón (1.9.14); dónde está publicado lo lleva el bot.
            if (b.panel !== undefined) {
                const p = sanearPanel(b.panel);
                for (const k of Object.keys(p)) set[`sugerenciasPanel.${k}`] = p[k];
            }
            const antes = await ServidorConfig.findOne({ guildId: gid }).select('canalSugerencias sugerenciasModo sugerenciasPanel').lean();
            const eraFormulario = !!antes && antes.sugerenciasModo === 'formulario';
            const otroCanal = !!antes && (antes.canalSugerencias || null) !== set.canalSugerencias;
            if (otroCanal) set['sugerenciasPanel.mensajeId'] = null; // en el canal nuevo sale uno nuevo
            let config = await ServidorConfig.findOneAndUpdate(
                { guildId: gid }, { $set: set }, { returnDocument: 'after', upsert: true },
            );
            const formulario = config.sugerenciasModo === 'formulario';
            // Sale del modo formulario o del canal: ese canal se abre (si lo cerró el
            // bot) y se quita el botón de allí.
            if (eraFormulario && (!formulario || otroCanal)) await comunidad.quitarPanelSugerencias(client, gid, antes);
            if (formulario) {
                // Se publica si aún no está, si cambia de canal o de modo, si cambia cómo
                // es o si la última vez no se pudo. Si no, nada: el autoguardado llama
                // aquí cada pocos segundos (antes salía un mensaje nuevo cada vez).
                const pa = (antes && antes.sugerenciasPanel) || {};
                if (!pa.mensajeId || otroCanal || !eraFormulario || pa.pendiente || !mismoPanel(pa, config.sugerenciasPanel)) {
                    const ok = await comunidad.publicarPanelSugerencias(client, gid, config).catch(() => false);
                    await ServidorConfig.updateOne({ guildId: gid }, { $set: { 'sugerenciasPanel.pendiente': !ok && !!set.canalSugerencias } });
                }
            }
            if (formulario || eraFormulario) config = (await ServidorConfig.findOne({ guildId: gid })) || config;
            res.json({ success: true, config });
        } catch (e) { console.error('Config sugerencias:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // Lo de fábrica de los mensajes con botón de esta sección (en el idioma del bot en
    // el servidor), para empezar a editarlos desde ahí en el panel (1.9.14).
    app.get('/api/config/:guildId/paneles/:tipo/defecto', async (req, res) => {
        try {
            const defectos = { presentaciones: comunidad.defectoPanelPresentacion, sugerencias: comunidad.defectoPanelSugerencias };
            const fn = defectos[req.params.tipo];
            if (!fn) return res.status(404).json({ error: 'No encontrado' });
            const cfg = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean();
            const d = fn(cfg);
            res.json({ embed: embedDeFabrica(d, cfg), textoBoton: d.textoBoton, estiloBoton: d.estilo, idioma: (cfg && cfg.idioma) || 'en' });
        } catch (e) { console.error('Panel de fábrica:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ===================== PRESENTACIONES =====================
    app.get('/api/presentaciones', async (req, res) => {
        try { res.json(await Presentacion.find(filtroGuild(req)).sort({ creadoFecha: -1 }).limit(200)); }
        catch (e) { console.error('GET presentaciones:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.delete('/api/presentaciones/:id', async (req, res) => {
        try {
            const p = await Presentacion.findById(req.params.id);
            if (!p) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, p.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await p.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE presentacion:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // Aceptar o rechazar una presentación desde el panel (igual que los botones de Discord).
    app.post('/api/presentaciones/:id/revisar', async (req, res) => {
        try {
            const p = await Presentacion.findById(req.params.id).catch(() => null);
            if (!p) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, p.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const aceptar = !!(req.body && req.body.aceptar);
            const motivo = String((req.body && req.body.motivo) || '').slice(0, 1000);
            if (!aceptar && !motivo.trim()) return res.status(400).json({ error: 'Escribe el motivo del rechazo', codigo: 'motivo' });
            const r = await comunidad.revisarPresentacion(client, p._id, { aceptar, motivo, revisor: (req.staff && req.staff.username) || 'Panel' });
            res.json({ success: true, aviso: r.aviso, presentacion: r.doc });
        } catch (e) {
            const codigos = { 'ya-revisada': 409, 'sin-canal': 400, 'not-found': 404 };
            if (codigos[e.message]) return res.status(codigos[e.message]).json({ error: e.message, codigo: e.message });
            console.error('Revisar presentación:', e.message);
            res.status(500).json({ error: 'No se pudo revisar' });
        }
    });

    app.put('/api/config/:guildId/presentaciones', async (req, res) => {
        try {
            const b = req.body || {};
            const set = {
                // CAL-0043: se pueden apagar (antes cada guardado las encendía). Sin el campo, encendidas como siempre.
                'presentaciones.activo': b.activo !== false,
                'presentaciones.canalIntro': b.canalIntro || null,
                'presentaciones.canalStaff': b.canalStaff || null,
                'presentaciones.modo': ['preguntas', 'plantilla'].includes(b.modo) ? b.modo : 'preguntas',
                'presentaciones.plantilla': String(b.plantilla || '').slice(0, 1500),
                'presentaciones.preguntas': Array.isArray(b.preguntas) ? b.preguntas.slice(0, 10) : [],
                'presentaciones.filtros': Array.isArray(b.filtros) ? b.filtros.slice(0, 20) : [],
                // Aprobación del staff (1.9.12)
                'presentaciones.aprobacion': b.aprobacion !== false,
                'presentaciones.canalPublico': b.canalPublico || null,
                'presentaciones.mensajeRechazo': String(b.mensajeRechazo || '').slice(0, 1500),
                'presentaciones.mensajeAceptada': String(b.mensajeAceptada || '').slice(0, 1500),
                'presentaciones.rolAceptadaId': b.rolAceptadaId || null,
            };
            // Cómo es el mensaje «Preséntate» (1.9.14): texto, embed y botón.
            if (b.panel !== undefined) {
                const p = sanearPanel(b.panel);
                for (const k of Object.keys(p)) set[`presentaciones.panel.${k}`] = p[k];
            }
            const gid = req.params.guildId;
            const antes = await ServidorConfig.findOne({ guildId: gid }).select('presentaciones').lean();
            const pa = (antes && antes.presentaciones) || {};
            const otroCanal = (pa.canalIntro || null) !== set['presentaciones.canalIntro'];
            const apagadas = !set['presentaciones.activo'];
            // CAL-0043: al cambiar de canal o apagarlas, el mensaje «Preséntate» de antes se quita (como en
            // Sugerencias); si no, su botón seguía abriendo el formulario en el canal viejo.
            if ((otroCanal || apagadas) && pa.panelMensajeId) {
                await comunidad.quitarPanelPresentacion(client, pa.canalIntro, pa.panelMensajeId).catch(() => {});
            }
            if (otroCanal || apagadas) set['presentaciones.panelMensajeId'] = null; // en el canal nuevo sale uno nuevo
            if (apagadas) set['presentaciones.panelPendiente'] = false;
            let config = await ServidorConfig.findOneAndUpdate(
                { guildId: gid }, { $set: set }, { returnDocument: 'after', upsert: true },
            );
            // El panel «Preséntate» se publica si aún no está o cambia de canal, y se
            // actualiza si cambia cómo es o si la última vez no se pudo. Si no, nada: el
            // autoguardado llama aquí cada pocos segundos mientras se escribe.
            const cambiaPanel = b.panel !== undefined && !mismoPanel(pa.panel, config.presentaciones && config.presentaciones.panel);
            if (!apagadas && (!pa.panelMensajeId || otroCanal || cambiaPanel || pa.panelPendiente || pa.activo === false)) {
                const ok = await comunidad.publicarPanelPresentacion(client, gid, config).catch(() => false);
                await ServidorConfig.updateOne({ guildId: gid }, { $set: { 'presentaciones.panelPendiente': !ok && !!set['presentaciones.canalIntro'] } });
                config = (await ServidorConfig.findOne({ guildId: gid })) || config;
            }
            res.json({ success: true, config });
        } catch (e) { console.error('Config presentaciones:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ===================== DINÁMICAS =====================
    // Esquema de campos EDITABLES por dinámica (los de estado interno —idx, lastDia,
    // proxima, encontrada…— se omiten a propósito para que el panel no los pise).
    //   bool: activo/flags · int: [min,max,def] · str: texto (o null) · strArr / numArr.
    const DINAMICAS_CAMPOS = {
        qotd: { activo: 'bool', canalId: 'str', hora: [0, 23, 12], xp: [0, 100000, 50], oro: [0, 300, 0], mencionRolId: 'str', preguntas: 'strArr' },
        gota: { activo: 'bool', canalId: 'str', cadaMin: [1, 10080, 120], ventanaSeg: [5, 3600, 60], xp: [0, 100000, 75], oro: [0, 300, 0], emoji: 'str' },
        contador: { activo: 'bool', canalId: 'str', repetirUsuario: 'bool', xp: [0, 100000, 1], borrarErrores: 'bool' },
        trivia: { activo: 'bool', canalId: 'str', hora: [0, 23, 18], xp: [0, 100000, 30], oro: [0, 300, 0], segundos: [5, 600, 30] },
        reto: { activo: 'bool', canalId: 'str', objetivo: [1, 100000, 20], xp: [0, 100000, 40], oro: [0, 500, 0], avisarCanalId: 'str' },
        tesoro: { activo: 'bool', canalId: 'str', palabra: 'str', xp: [0, 100000, 60], oro: [0, 500, 0], unaVez: 'bool' },
        miembroSemana: { activo: 'bool', canalId: 'str', rolId: 'str', dia: [0, 6, 1], hora: [0, 23, 12], xp: [0, 100000, 200], oro: [0, 2000, 0] },
        logros: { activo: 'bool', canalId: 'str', hitosMiembros: 'numArr', hitosNivel: 'numArr' },
    };

    // Slots de mensaje configurable (texto + imagen) por dinámica.
    const DINAMICAS_MENSAJES = {
        qotd: ['pregunta', 'acierto'],
        gota: ['anuncio', 'acierto', 'fallo'],
        contador: ['acierto', 'fallo'],
        trivia: ['pregunta', 'acierto', 'fallo'],
        reto: ['acierto'],
        tesoro: ['acierto'],
        miembroSemana: ['anuncio'],
        logros: ['miembros', 'nivel'],
    };
    // La imagen debe ser una URL externa o una ruta /uploads/ (subida desde el panel).
    const sanearImagen = (v) => {
        if (!v || typeof v !== 'string') return null;
        const s = v.trim().slice(0, 500);
        return (/^https?:\/\//i.test(s) || s.startsWith('/uploads/')) ? s : null;
    };

    function sanearCampo(tipo, valor) {
        if (tipo === 'bool') return !!valor;
        if (tipo === 'str') return (valor === '' || valor == null) ? null : String(valor).slice(0, 1000);
        if (tipo === 'strArr') return (Array.isArray(valor) ? valor : []).map((v) => String(v).trim()).filter(Boolean).slice(0, 200);
        if (tipo === 'numArr') return (Array.isArray(valor) ? valor : []).map((v) => parseInt(v, 10)).filter((n) => Number.isFinite(n) && n > 0).slice(0, 50);
        if (Array.isArray(tipo)) { const [min, max, def] = tipo; const n = parseInt(valor, 10); return Number.isNaN(n) ? def : Math.min(max, Math.max(min, n)); }
        return valor;
    }

    // Guarda la configuración de una o varias dinámicas. Acepta { qotd:{...}, ... }.
    app.put('/api/config/:guildId/dinamicas', async (req, res) => {
        try {
            if (!puedeGestionar(req, req.params.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const b = req.body || {};
            const set = {};
            // El rol del "miembro de la semana" lo da el bot: mismas reglas de jerarquía.
            if (b.miembroSemana && b.miembroSemana.rolId) {
                const cfgDin = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('dinamicas.miembroSemana.rolId');
                const errRol = await errorRolesNuevos(client, req.staff, req.params.guildId, [b.miembroSemana.rolId],
                    [cfgDin && cfgDin.dinamicas && cfgDin.dinamicas.miembroSemana && cfgDin.dinamicas.miembroSemana.rolId]);
                if (errRol) return res.status(403).json({ error: errRol });
            }
            // CAL-0046: el emoji de la gota es la reacción que hay que pulsar; uno inventado no se puede poner.
            if (b.gota && b.gota.emoji && !require('../utils/embeds.js').esEmojiValido(b.gota.emoji)) {
                return res.status(400).json({ error: 'El emoji de la gota no vale: elige uno de la lista (por ejemplo 🪙) o uno del servidor', codigo: 'emoji' });
            }
            for (const [dyn, campos] of Object.entries(DINAMICAS_CAMPOS)) {
                const entrada = b[dyn];
                if (!entrada || typeof entrada !== 'object') continue;
                for (const [campo, tipo] of Object.entries(campos)) {
                    if (entrada[campo] === undefined) continue;
                    set[`dinamicas.${dyn}.${campo}`] = sanearCampo(tipo, entrada[campo]);
                }
                // Mensajes configurables (texto + imagen) de cada slot de la dinámica.
                const slots = DINAMICAS_MENSAJES[dyn];
                if (slots && entrada.mensajes && typeof entrada.mensajes === 'object') {
                    for (const slot of slots) {
                        const sm = entrada.mensajes[slot];
                        if (!sm || typeof sm !== 'object') continue;
                        if (sm.texto !== undefined) set[`dinamicas.${dyn}.mensajes.${slot}.texto`] = String(sm.texto).slice(0, 1000);
                        if (sm.imagen !== undefined) set[`dinamicas.${dyn}.mensajes.${slot}.imagen`] = sanearImagen(sm.imagen);
                    }
                }
                // Si cambian la palabra secreta o reactivan el tesoro, reiniciamos la caza.
                if (dyn === 'tesoro' && (entrada.palabra !== undefined || entrada.activo === true)) {
                    set['dinamicas.tesoro.encontrada'] = false;
                    set['dinamicas.tesoro.encontradaPor'] = null;
                }
            }
            if (!Object.keys(set).length) return res.status(400).json({ error: 'Nada que guardar' });
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId }, { $set: set }, { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (e) { console.error('Config dinámicas:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ----- Banco de preguntas de Trivia -----
    app.get('/api/trivia', async (req, res) => {
        try { res.json(await TriviaPregunta.find(filtroGuild(req)).sort({ creadoFecha: -1 }).limit(500)); }
        catch (e) { console.error('GET trivia:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post('/api/trivia', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            if (!puedeGestionar(req, guildId)) return res.status(403).json({ error: 'Sin permiso' });
            const opciones = (Array.isArray(b.opciones) ? b.opciones : []).map((o) => String(o).trim()).filter(Boolean).slice(0, 4);
            const correcta = parseInt(b.correcta, 10) || 0;
            if (!b.pregunta || opciones.length < 2) return res.status(400).json({ error: 'Pon una pregunta y al menos 2 opciones' });
            if (correcta < 0 || correcta >= opciones.length) return res.status(400).json({ error: 'Marca cuál es la opción correcta' });
            const doc = await TriviaPregunta.create({
                guildId,
                pregunta: String(b.pregunta).slice(0, 300),
                opciones,
                correcta,
                categoria: String(b.categoria || '').slice(0, 50),
                creadoPor: (req.staff && req.staff.username) || 'Panel Web',
            });
            res.json({ success: true, pregunta: doc });
        } catch (e) { console.error('POST trivia:', e.message); res.status(400).json({ error: 'No se pudo crear' }); }
    });

    app.delete('/api/trivia/:id', async (req, res) => {
        try {
            const p = await TriviaPregunta.findById(req.params.id);
            if (!p) return res.status(404).json({ error: 'No encontrado' });
            if (!puedeGestionar(req, p.guildId)) return res.status(403).json({ error: 'Sin permiso' });
            await p.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE trivia:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
};
