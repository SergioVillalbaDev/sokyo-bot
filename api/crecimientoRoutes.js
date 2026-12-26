// Rutas del panel para la sección Crecimiento (invitaciones, bump de DISBOARD,
// página pública y avisos de directos). Se montan desde api/server.js DESPUÉS del
// middleware de auth: al ir bajo /api/config/:guildId, el staff solo llega a sus
// servidores, y exigeArea('crecimiento') respeta "quién ve cada sección".
const ServidorConfig = require('../models/ServidorConfig.js');
const FuenteDirecto = require('../models/FuenteDirecto.js');
const Bump = require('../models/Bump.js');
const { errorRolesNuevos } = require('../utils/permisos.js');
const invitaciones = require('../utils/invitaciones.js');
const bump = require('../utils/bump.js');
const pagina = require('../utils/paginaPublica.js');
const directos = require('../utils/directos.js');

const entero = (v, min, max, defecto) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto;
};
const texto = (v, max) => String(v ?? '').slice(0, max);

module.exports = function montarRutasCrecimiento(app, client, { exigeArea }) {
    const area = exigeArea('crecimiento');
    const ruta = (r) => `/api/config/:guildId/crecimiento/${r}`;

    // Canal de texto / rol del servidor, o null. `undefined` si no se envía.
    const canalDe = (guild, id) => {
        if (id === undefined) return undefined;
        if (!id) return null;
        const c = guild.channels.cache.get(String(id));
        return c && c.isTextBased() ? c.id : false;
    };
    const rolDe = (guild, id) => {
        if (id === undefined) return undefined;
        if (!id) return null;
        const r = guild.roles.cache.get(String(id));
        return r && r.id !== guild.id && !r.managed ? r.id : false;
    };
    const guildDe = (req, res) => {
        const guild = client.guilds.cache.get(req.params.guildId);
        if (!guild) res.status(404).json({ error: 'Servidor no encontrado' });
        return guild;
    };
    const cfgDe = async (guildId) => (await ServidorConfig.findOne({ guildId })) || ServidorConfig.create({ guildId });
    const usuario = async (id) => {
        const u = id ? await client.users.fetch(id).catch(() => null) : null;
        return u ? { id: u.id, nombre: u.globalName || u.username, avatar: u.displayAvatarURL({ size: 64 }) } : { id, nombre: '', avatar: null };
    };

    // ============================ INVITACIONES ============================
    app.get(ruta('invitaciones'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const [resumen, top, ultimas] = await Promise.all([
                invitaciones.resumen(guild.id, 30),
                invitaciones.ranking(guild.id, 10),
                invitaciones.recientes(guild.id, 20),
            ]);
            res.json({
                config: cfg.crecimiento.invitaciones,
                permiso: invitaciones.puedeVerInvitaciones(guild),
                resumen,
                ranking: await Promise.all(top.map(async (f) => {
                    const u = await usuario(f.userId);
                    return { ...f, ...u, nombre: u.nombre || f.tag };
                })),
                recientes: ultimas.map((r) => ({
                    id: String(r._id), invitado: r.invitadoTag, invitadoId: r.invitadoId, invitador: r.invitadorTag, invitadorId: r.invitadorId,
                    fuente: r.fuente, estado: r.estado, fecha: r.fechaEntrada, seFue: r.seFue,
                })),
            });
        } catch (e) { console.error('GET invitaciones:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('invitaciones'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const actual = cfg.crecimiento.invitaciones;
            const set = {};
            if (b.activo !== undefined) set['crecimiento.invitaciones.activo'] = !!b.activo;
            const canal = canalDe(guild, b.canalAvisosId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.invitaciones.canalAvisosId'] = canal;
            if (b.mensaje !== undefined) set['crecimiento.invitaciones.mensaje'] = texto(b.mensaje, 500).trim() || actual.mensaje;
            if (b.horasConfirmacion !== undefined) set['crecimiento.invitaciones.horasConfirmacion'] = entero(b.horasConfirmacion, 0, 168, 24);
            if (b.diasCuentaMin !== undefined) set['crecimiento.invitaciones.diasCuentaMin'] = entero(b.diasCuentaMin, 0, 365, 7);
            if (b.oroPorInvitacion !== undefined) set['crecimiento.invitaciones.oroPorInvitacion'] = require('../utils/limites.js').topeOro('crecimiento.invitaciones.oroPorInvitacion', b.oroPorInvitacion);
            if (b.xpPorInvitacion !== undefined) set['crecimiento.invitaciones.xpPorInvitacion'] = entero(b.xpPorInvitacion, 0, 100000, 0);
            if (Array.isArray(b.recompensas)) {
                const vistos = new Set();
                const recompensas = b.recompensas
                    .map((r) => ({ invitaciones: entero(r && r.invitaciones, 1, 10000, 0), rolId: rolDe(guild, r && r.rolId) }))
                    .filter((r) => r.invitaciones > 0 && r.rolId && !vistos.has(r.rolId) && vistos.add(r.rolId))
                    .sort((a, b2) => a.invitaciones - b2.invitaciones)
                    .slice(0, 20);
                // Los roles los da el bot: misma regla de jerarquía que en el resto del panel.
                // Cuenta como nuevo un rol que no estaba o que ahora se da con MENOS invitaciones.
                const antes = {};
                for (const r of actual.recompensas || []) antes[r.rolId] = Math.min(antes[r.rolId] ?? Infinity, r.invitaciones);
                const nuevos = recompensas.filter((r) => !(r.invitaciones >= (antes[r.rolId] ?? Infinity))).map((r) => r.rolId);
                // Se ganan invitando gente: nunca un rol con permisos de staff (CAL-0029).
                for (const id of nuevos) {
                    const peligro = require('../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(id));
                    if (peligro) return res.status(400).json({ error: peligro });
                }
                const err = await errorRolesNuevos(client, req.staff, guild.id, nuevos, []);
                if (err) return res.status(403).json({ error: err });
                set['crecimiento.invitaciones.recompensas'] = recompensas;
            }
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            let permiso = true;
            if (nueva.crecimiento.invitaciones.activo) permiso = await invitaciones.cargarInvitaciones(guild);
            res.json({ success: true, config: nueva.crecimiento.invitaciones, permiso });
        } catch (e) { console.error('PUT invitaciones:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ================================ BUMP ================================
    app.get(ruta('bump'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const c = cfg.crecimiento.bump;
            const hace30 = new Date(Date.now() - 30 * 24 * 3600 * 1000);
            const [mes, total, disboard] = await Promise.all([
                bump.rankingBumps(guild.id, { desde: hace30, limite: 10 }),
                Bump.countDocuments({ guildId: guild.id }),
                guild.members.fetch(bump.DISBOARD_ID).then(() => true).catch(() => false),
            ]);
            res.json({
                config: {
                    activo: c.activo, canalId: c.canalId, rolId: c.rolId, oroPorBump: c.oroPorBump,
                    mensajeRecordatorio: c.mensajeRecordatorio, mensajeGracias: c.mensajeGracias,
                },
                estado: { proximoBump: c.proximoBump, recordado: c.recordado, ultimoBumpPor: await usuario(c.ultimoBumpPor), ultimoBumpFecha: c.ultimoBumpFecha, ultimoCanalId: c.ultimoCanalId },
                disboard,
                total,
                ranking: await Promise.all(mes.map(async (f) => ({ ...f, ...(await usuario(f.userId)) }))),
            });
        } catch (e) { console.error('GET bump:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('bump'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const actual = cfg.crecimiento.bump;
            const set = {};
            if (b.activo !== undefined) set['crecimiento.bump.activo'] = !!b.activo;
            const canal = canalDe(guild, b.canalId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.bump.canalId'] = canal;
            const rol = rolDe(guild, b.rolId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede mencionar' });
            if (rol !== undefined) set['crecimiento.bump.rolId'] = rol;
            if (b.oroPorBump !== undefined) set['crecimiento.bump.oroPorBump'] = require('../utils/limites.js').topeOro('crecimiento.bump.oroPorBump', b.oroPorBump);
            if (b.mensajeRecordatorio !== undefined) set['crecimiento.bump.mensajeRecordatorio'] = texto(b.mensajeRecordatorio, 500).trim() || actual.mensajeRecordatorio;
            if (b.mensajeGracias !== undefined) set['crecimiento.bump.mensajeGracias'] = texto(b.mensajeGracias, 500).trim() || actual.mensajeGracias;
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            res.json({ success: true, config: nueva.crecimiento.bump });
        } catch (e) { console.error('PUT bump:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // =========================== PÁGINA PÚBLICA ===========================
    // Dirección sugerida: el nombre del servidor, siempre válida y sin usar.
    const sugerirSlug = async (guild) => {
        const base = pagina.slugDe(guild.name);
        const opciones = [base, `${base}-${guild.id.slice(-4)}`, `servidor-${guild.id.slice(-6)}`].filter(pagina.slugValido);
        for (const s of opciones) {
            if (!(await ServidorConfig.exists({ 'crecimiento.pagina.slug': s, guildId: { $ne: guild.id } }))) return s;
        }
        return `servidor-${guild.id.slice(-8)}`;
    };
    const datosPagina = async (req, guild, p) => ({
        config: {
            activo: p.activo, slug: p.slug, descripcion: p.descripcion, etiquetas: p.etiquetas, listado: p.listado,
            mostrarRanking: p.mostrarRanking, mostrarEventos: p.mostrarEventos, mostrarVitrina: p.mostrarVitrina !== false, canalInvitacionId: p.canalInvitacionId,
        },
        url: p.slug ? `${pagina.urlBase(req)}/s/${p.slug}` : null,
        base: `${pagina.urlBase(req)}/s/`,
        directorio: `${pagina.urlBase(req)}/servidores`,
        sugerido: p.slug ? null : await sugerirSlug(guild),
        invitacion: p.invitacionCodigo ? `https://discord.gg/${p.invitacionCodigo}` : null,
        visitas: p.visitas || 0,
        descripcionDiscord: guild.description || '',
    });

    app.get(ruta('pagina'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            res.json(await datosPagina(req, guild, cfg.crecimiento.pagina));
        } catch (e) { console.error('GET página pública:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('pagina'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            await cfgDe(guild.id);
            const set = {};
            if (b.slug !== undefined) {
                const slug = String(b.slug || '').trim().toLowerCase();
                if (slug && !pagina.slugValido(slug)) {
                    return res.status(400).json({ error: 'La dirección debe tener entre 3 y 32 caracteres: letras minúsculas, números y guiones (sin guion al principio ni al final)' });
                }
                if (slug && await ServidorConfig.exists({ 'crecimiento.pagina.slug': slug, guildId: { $ne: guild.id } })) {
                    return res.status(409).json({ error: 'Esa dirección ya la usa otro servidor. Prueba con otra.' });
                }
                set['crecimiento.pagina.slug'] = slug || null;
            }
            if (b.descripcion !== undefined) set['crecimiento.pagina.descripcion'] = texto(b.descripcion, 1000).trim();
            if (b.etiquetas !== undefined) set['crecimiento.pagina.etiquetas'] = pagina.limpiarEtiquetas(b.etiquetas);
            for (const k of ['activo', 'listado', 'mostrarRanking', 'mostrarEventos', 'mostrarVitrina']) if (b[k] !== undefined) set[`crecimiento.pagina.${k}`] = !!b[k];
            const canal = canalDe(guild, b.canalInvitacionId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.pagina.canalInvitacionId'] = canal;

            let nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            const p = nueva.crecimiento.pagina;
            if (p.activo && !p.slug) {
                await ServidorConfig.updateOne({ guildId: guild.id }, { $set: { 'crecimiento.pagina.activo': false } });
                return res.status(400).json({ error: 'Elige una dirección para la página antes de publicarla' });
            }
            let aviso = null;
            if (p.activo) {
                const codigo = await pagina.asegurarInvitacion(client, guild, nueva, { forzar: true }).catch(() => null);
                if (!codigo) aviso = 'Página guardada, pero no he podido crear la invitación: dale al bot el permiso «Crear invitación» en algún canal de texto.';
                nueva = await ServidorConfig.findOne({ guildId: guild.id });
            }
            pagina.olvidarDirectorio();
            res.json({ success: true, aviso, ...(await datosPagina(req, guild, nueva.crecimiento.pagina)) });
        } catch (e) {
            if (e && e.code === 11000) return res.status(409).json({ error: 'Esa dirección ya la usa otro servidor. Prueba con otra.' });
            console.error('PUT página pública:', e.message);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // ============================== DIRECTOS ==============================
    const fuenteJson = (f) => ({
        id: String(f._id), tipo: f.tipo, externoId: f.externoId, nombre: f.nombre, url: f.url, avatar: f.avatar,
        enDirecto: f.enDirecto, ultimoAviso: f.ultimoAviso, ultimoError: f.ultimoError, pendientes: (f.pendientes || []).length,
    });

    app.get(ruta('directos'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const fuentes = await FuenteDirecto.find({ guildId: guild.id }).sort({ creadoFecha: 1 });
            res.json({
                config: cfg.crecimiento.directos,
                fuentes: fuentes.map(fuenteJson),
                modoTwitch: directos.modoTwitch(),
                youtubeApi: !!process.env.YOUTUBE_API_KEY,
                max: directos.MAX_FUENTES,
            });
        } catch (e) { console.error('GET directos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('directos'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const actual = cfg.crecimiento.directos;
            const set = {};
            if (b.activo !== undefined) set['crecimiento.directos.activo'] = !!b.activo;
            if (b.incluirShorts !== undefined) set['crecimiento.directos.incluirShorts'] = !!b.incluirShorts;
            const canal = canalDe(guild, b.canalId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.directos.canalId'] = canal;
            const rol = rolDe(guild, b.rolId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede mencionar' });
            if (rol !== undefined) set['crecimiento.directos.rolId'] = rol;
            if (b.mensaje !== undefined) set['crecimiento.directos.mensaje'] = texto(b.mensaje, 500).trim() || actual.mensaje;
            if (b.mensajeVideo !== undefined) set['crecimiento.directos.mensajeVideo'] = texto(b.mensajeVideo, 500).trim() || actual.mensajeVideo;
            if (b.mensajePost !== undefined) set['crecimiento.directos.mensajePost'] = texto(b.mensajePost, 500).trim() || actual.mensajePost;
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            if (nueva.crecimiento.directos.activo && !nueva.crecimiento.directos.canalId) {
                return res.json({ success: true, config: nueva.crecimiento.directos, aviso: 'Elige el canal donde publicar los avisos: sin él no se avisa de nada.' });
            }
            res.json({ success: true, config: nueva.crecimiento.directos });
        } catch (e) { console.error('PUT directos:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    app.post(ruta('directos/fuentes'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const f = await directos.anadirFuente(guild.id, b.tipo, texto(b.entrada, 500), (req.staff && req.staff.username) || 'Panel Web');
            res.json({ success: true, fuente: fuenteJson(f) });
        } catch (e) {
            if (e && e.code === 11000) return res.status(409).json({ error: 'Ya está en la lista' });
            res.status(400).json({ error: e.message || 'No se pudo añadir' });
        }
    });

    app.delete(ruta('directos/fuentes/:id'), area, async (req, res) => {
        try {
            const r = await FuenteDirecto.deleteOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => ({ deletedCount: 0 }));
            if (!r.deletedCount) return res.status(404).json({ error: 'No encontrado' });
            res.json({ success: true });
        } catch (e) { console.error('DELETE fuente:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.post(ruta('directos/fuentes/:id/probar'), area, async (req, res) => {
        try {
            const f = await FuenteDirecto.findOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => null);
            if (!f) return res.status(404).json({ error: 'No encontrado' });
            await directos.probarFuente(client, f);
            res.json({ success: true });
        } catch (e) { res.status(400).json({ error: e.message || 'No se pudo enviar' }); }
    });
    // 2.9.0: «Probar aviso» (bump y votos): manda al canal elegido cómo quedará, marcado como prueba y sin mencionar a nadie.
    const enviarPrueba = async (req, res, canalId, texto) => {
        const guild = guildDe(req, res); if (!guild) return;
        const canal = canalId ? guild.channels.cache.get(canalId) : null;
        if (!canal?.isTextBased?.()) return res.status(400).json({ error: 'Elige antes el canal del aviso.', codigo: 'sinCanal' });
        const cfg = await cfgDe(guild.id);
        const marca = require('../utils/i18n.js').t(cfg, '-# Prueba desde el panel: así saldrá el aviso.', '-# Test from the panel: this is how the alert will look.');
        const msg = await canal.send({ content: `${texto}\n${marca}`.slice(0, 2000), allowedMentions: { parse: [] } }).catch((e) => ({ error: e }));
        if (msg?.error) return res.status(400).json({ error: require('../utils/erroresDiscord.js').explicarError(msg.error, cfg?.idioma || 'es').texto, codigo: 'discord' });
        res.json({ success: true, canalId: canal.id });
    };
    app.post(ruta('bump/probar'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const c = cfg.crecimiento.bump;
            const rol = c.rolId && guild.roles.cache.get(c.rolId);
            const texto = `${rol ? `@${rol.name} ` : ''}${c.mensajeRecordatorio || require('../utils/i18n.js').t(cfg, '⏰ ¡Ya se puede volver a hacer bump! Usa `/bump` de DISBOARD y gana oro 🪙', '⏰ The server can be bumped again! Use `/bump` from DISBOARD and earn gold 🪙')}`;
            await enviarPrueba(req, res, c.canalId || c.ultimoCanalId, texto);
        } catch (e) { console.error('Probar bump:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    app.post(ruta('votos/probar'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const v = cfg.crecimiento.votos;
            const votos = require('../utils/votos.js');
            const yo = req.staff?.id || '0';
            const nombre = guild.members.cache.get(yo)?.displayName || req.staff?.username || 'Sokyo';
            const texto = votos.rellenar(v.mensaje, { userId: yo, nombre, oro: votos.ORO_POR_VOTO(), extra: '', proximo: new Date(Date.now() + votos.HORAS_ENTRE_VOTOS * 3600000), servidor: guild.name });
            await enviarPrueba(req, res, v.canalId, texto);
        } catch (e) { console.error('Probar votos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================ VOTOS (top.gg, 1.10.0) ============================
    // El oro del voto es global; aquí se configura lo que da ESTE servidor (rol, XP, gracias).
    app.get(ruta('votos'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const v = cfg.crecimiento.votos;
            const votos = require('../utils/votos.js');
            res.json({
                config: { activo: v.activo, canalId: v.canalId, rolId: v.rolId, horasRol: v.horasRol, xp: v.xp, mensaje: v.mensaje, oroExtra: v.oroExtra || 0, mencionar: v.mencionar !== false },
                urlVoto: client.user ? votos.urlVoto(client.user.id) : null,
                urlFicha: client.user ? votos.urlFicha(client.user.id) : null,
                oroPorVoto: votos.ORO_POR_VOTO(),
                configurado: votos.webhookConfigurado(),
                nivelesActivo: !!cfg.nivelesActivo,
                ...(await votos.resumenServidor(guild)),
            });
        } catch (e) { console.error('GET votos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('votos'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const actual = cfg.crecimiento.votos;
            const set = {};
            if (b.activo !== undefined) set['crecimiento.votos.activo'] = !!b.activo;
            const canal = canalDe(guild, b.canalId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.votos.canalId'] = canal;
            const rol = rolDe(guild, b.rolId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
            if (rol !== undefined && rol !== actual.rolId) {
                if (rol) {
                    // Nunca un rol con permisos de staff: lo recibiría cualquiera que vote.
                    const peligro = require('../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(rol));
                    if (peligro) return res.status(400).json({ error: peligro });
                    // El bot no reparte roles por encima de quien lo configura (utils/permisos.js).
                    const err = await errorRolesNuevos(client, req.staff, guild.id, [rol], [actual.rolId]);
                    if (err) return res.status(403).json({ error: err });
                }
                set['crecimiento.votos.rolId'] = rol;
            }
            if (b.horasRol !== undefined) set['crecimiento.votos.horasRol'] = entero(b.horasRol, 1, 168, 12);
            if (b.xp !== undefined) set['crecimiento.votos.xp'] = entero(b.xp, 0, 100000, 0);
            if (b.mensaje !== undefined) set['crecimiento.votos.mensaje'] = texto(b.mensaje, 800).trim() || actual.mensaje;
            if (b.oroExtra !== undefined) set['crecimiento.votos.oroExtra'] = require('../utils/limites.js').topeOro('crecimiento.votos.oroExtra', b.oroExtra);
            if (b.mencionar !== undefined) set['crecimiento.votos.mencionar'] = !!b.mencionar;
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            res.json({ success: true, config: nueva.crecimiento.votos });
        } catch (e) { console.error('PUT votos:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ============================ RED SOKYO (1.10.0) ============================
    app.get(ruta('red'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const r = cfg.crecimiento.red;
            const redSokyo = require('../utils/redSokyo.js');
            res.json({
                config: { activo: r.activo, canalId: r.canalId, cadaHoras: r.cadaHoras, mismoIdioma: r.mismoIdioma, minMiembros: r.minMiembros || 0, etiquetas: r.etiquetas || [], bloqueados: r.bloqueados || [] },
                ...(await redSokyo.estadoRed(client, cfg.toObject())),
            });
        } catch (e) { console.error('GET red:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    app.put(ruta('red'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['crecimiento.red.activo'] = !!b.activo;
            const canal = canalDe(guild, b.canalId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['crecimiento.red.canalId'] = canal;
            if (b.cadaHoras !== undefined) set['crecimiento.red.cadaHoras'] = [6, 12, 24, 48, 72, 168].includes(Number(b.cadaHoras)) ? Number(b.cadaHoras) : 24;
            if (b.mismoIdioma !== undefined) set['crecimiento.red.mismoIdioma'] = !!b.mismoIdioma;
            if (b.minMiembros !== undefined) set['crecimiento.red.minMiembros'] = entero(b.minMiembros, 0, 1000000, 0);
            if (b.etiquetas !== undefined) set['crecimiento.red.etiquetas'] = pagina.limpiarEtiquetas(Array.isArray(b.etiquetas) ? b.etiquetas : []);
            if (b.bloqueados !== undefined) {
                const lista = Array.isArray(b.bloqueados) ? b.bloqueados : [];
                set['crecimiento.red.bloqueados'] = [...new Set(lista.map(String))].filter((id) => /^\d{17,20}$/.test(id) && id !== guild.id).slice(0, 200);
            }
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after', upsert: true });
            const r = nueva.crecimiento.red;
            res.json({ success: true, config: { activo: r.activo, canalId: r.canalId, cadaHoras: r.cadaHoras, mismoIdioma: r.mismoIdioma, minMiembros: r.minMiembros || 0, etiquetas: r.etiquetas || [], bloqueados: r.bloqueados || [] } });
        } catch (e) { console.error('PUT red:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ============================ LIGA SOKYO (1.14.0) ============================
    app.get(ruta('liga'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const Mascota = require('../models/Mascota.js');
            const m = await Mascota.findOne({ guildId: guild.id }).select('estado nombre especie nivel hibernando').lean();
            res.json({
                config: cfg.liga,
                mascota: m ? { estado: m.estado, nombre: m.nombre, especie: m.especie, nivel: m.nivel, hibernando: !!m.hibernando } : null,
                mascotaActiva: !!cfg.mascota?.activo,
                ...(await require('../utils/liga.js').estado(client, guild.id)),
            });
        } catch (e) { console.error('GET liga:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    app.put(ruta('liga'), area, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['liga.activo'] = !!b.activo;
            const canal = canalDe(guild, b.canalId);
            if (canal === false) return res.status(400).json({ error: 'Ese canal no existe o no es de texto' });
            if (canal !== undefined) set['liga.canalId'] = canal;
            if (b.combates !== undefined) set['liga.combates'] = !!b.combates;
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $set: set }, { returnDocument: 'after' });
            res.json({ success: true, config: nueva.liga });
        } catch (e) { console.error('PUT liga:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
};
