// ============================================================================
// Rutas del panel para las funciones de la 1.9.0: cumpleaños, salón de la fama,
// buscar grupo, clanes, confesiones, solicitudes, modo ausente, mensajes fijos y
// canales con contadores. Todas van bajo /api/config/:guildId/modulos/…: así el
// staff solo llega a sus servidores (middleware de api/server.js).
// ============================================================================
const express = require('express');
const ServidorConfig = require('../../models/ServidorConfig.js');
const Grupo = require('../../models/Grupo.js');
const Clan = require('../../models/Clan.js');
const Confesion = require('../../models/Confesion.js');
const Solicitud = require('../../models/Solicitud.js');
const MensajeFijo = require('../../models/MensajeFijo.js');
const Log = require('../../models/Log.js');
const { errorRolesNuevos } = require('../../utils/permisos.js');
const { esEmojiValido } = require('../../utils/embeds.js');

const MAX_FIJOS = 15;
const MAX_CONTADORES = 6;
const MAX_FORMULARIOS = 10;

const entero = (v, min, max, defecto) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto;
};
const texto = (v, max) => String(v ?? '').slice(0, max);

module.exports = ({ client, exigeArea, tieneAreaAcceso }) => {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas: «/CONFIG/…» no es «/config/…» (CAL-0002)
    const ruta = (r) => `/config/:guildId/modulos/${r}`;

    const guildDe = (req, res) => {
        const guild = client.guilds.cache.get(req.params.guildId);
        if (!guild) res.status(404).json({ error: 'Servidor no encontrado' });
        return guild;
    };
    const cfgDe = async (guildId) => (await ServidorConfig.findOne({ guildId })) || ServidorConfig.create({ guildId });
    // Canal de texto / categoría / rol del servidor, o null. `undefined` si no se envía; `false` si no vale.
    const canalDe = (guild, id) => {
        if (id === undefined) return undefined;
        if (!id) return null;
        const c = guild.channels.cache.get(String(id));
        return c && c.isTextBased() && !c.isThread() ? c.id : false;
    };
    const categoriaDe = (guild, id) => {
        if (id === undefined) return undefined;
        if (!id) return null;
        const c = guild.channels.cache.get(String(id));
        return c && c.type === 4 ? c.id : false; // 4 = categoría
    };
    const rolDe = (guild, id) => {
        if (id === undefined) return undefined;
        if (!id) return null;
        const r = guild.roles.cache.get(String(id));
        return r && r.id !== guild.id && !r.managed ? r.id : false;
    };
    const usuario = async (guild, id) => {
        const m = guild.members.cache.get(id) || await guild.members.fetch(id).catch(() => null);
        const u = m ? m.user : await client.users.fetch(id).catch(() => null);
        return { id, nombre: (m && m.displayName) || (u && (u.globalName || u.username)) || id, avatar: u ? u.displayAvatarURL({ size: 64 }) : null };
    };
    // Aplica `set` (rutas con puntos) y devuelve la config nueva.
    const guardar = (guildId, set) => ServidorConfig.findOneAndUpdate({ guildId }, { $set: set }, { returnDocument: 'after', upsert: true });
    // Errores de validación comunes: canal que no vale, rol que no vale.
    const ponerCanal = (set, clave, guild, valor, res) => {
        const c = canalDe(guild, valor);
        if (c === false) { res.status(400).json({ error: 'Ese canal no existe o no es de texto' }); return false; }
        if (c !== undefined) set[clave] = c;
        return true;
    };

    // ============================== CUMPLEAÑOS ==============================
    router.get(ruta('cumpleanos'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const { proximos } = require('../../utils/cumpleanos.js');
            const lista = await proximos(guild, 30);
            res.json({
                config: cfg.cumpleanos,
                nivelesActivo: !!cfg.nivelesActivo,
                proximos: lista.map((c) => ({ userId: c.userId, nombre: c.member.displayName, avatar: c.member.user.displayAvatarURL({ size: 64 }), dia: c.dia, mes: c.mes, faltan: c.faltan })),
            });
        } catch (e) { console.error('GET cumpleaños:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('cumpleanos'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['cumpleanos.activo'] = !!b.activo;
            if (!ponerCanal(set, 'cumpleanos.canalId', guild, b.canalId, res)) return;
            const rol = rolDe(guild, b.rolId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
            if (rol !== undefined && rol !== cfg.cumpleanos.rolId) {
                // Elegir qué rol da el bot es cosa de quien gestiona los roles.
                if (!(await tieneAreaAcceso(req, guild.id, 'roles'))) return res.status(403).json({ error: 'Para elegir el rol hace falta acceso a la sección de roles del panel' });
                // Se le da a cualquiera que ponga su cumpleaños: nunca uno con permisos de staff (CAL-0029).
                const peligro = rol && require('../../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(rol));
                if (peligro) return res.status(400).json({ error: peligro });
                const err = await errorRolesNuevos(client, req.staff, guild.id, [rol], [cfg.cumpleanos.rolId]);
                if (err) return res.status(403).json({ error: err });
                set['cumpleanos.rolId'] = rol;
            }
            if (b.hora !== undefined) set['cumpleanos.hora'] = entero(b.hora, 0, 23, 9);
            if (b.mensaje !== undefined) set['cumpleanos.mensaje'] = texto(b.mensaje, 1000).trim() || cfg.cumpleanos.mensaje;
            if (b.oro !== undefined) set['cumpleanos.oro'] = require('../../utils/limites.js').topeOro('cumpleanos.oro', b.oro);
            if (b.xp !== undefined) set['cumpleanos.xp'] = entero(b.xp, 0, 100000, 0);
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.cumpleanos });
        } catch (e) { console.error('PUT cumpleaños:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Mensaje de prueba (con quien lo pulsa), sin dar rol ni regalo.
    router.post(ruta('cumpleanos/probar'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const canal = cfg.cumpleanos.canalId ? guild.channels.cache.get(cfg.cumpleanos.canalId) : null;
            if (!canal || !canal.isTextBased()) return res.status(400).json({ error: 'Elige antes el canal de los cumpleaños' });
            const yo = req.staff ? await guild.members.fetch(req.staff.id).catch(() => null) : null;
            const miembro = yo || guild.members.me;
            const { rellenar } = require('../../utils/cumpleanos.js');
            await canal.send({ content: `🧪 ${rellenar(cfg.cumpleanos.mensaje, miembro, guild)}`.slice(0, 2000), allowedMentions: { parse: [] } });
            res.json({ success: true });
        } catch (e) { res.status(400).json({ error: e.message || 'No se pudo enviar' }); }
    });

    // =========================== SALÓN DE LA FAMA ===========================
    router.get(ruta('salon'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const { ultimos } = require('../../utils/salonFama.js');
            const lista = await ultimos(guild.id, 30);
            res.json({
                config: cfg.salonFama,
                ultimos: await Promise.all(lista.map(async (x) => ({
                    id: x.mensajeId, estrellas: x.estrellas, fecha: x.fecha, canalId: x.canalId,
                    autor: x.autorId ? await usuario(guild, x.autorId) : null,
                    url: `https://discord.com/channels/${guild.id}/${x.canalId}/${x.mensajeId}`,
                }))),
            });
        } catch (e) { console.error('GET salón:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('salon'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['salonFama.activo'] = !!b.activo;
            if (!ponerCanal(set, 'salonFama.canalId', guild, b.canalId, res)) return;
            if (b.emoji !== undefined) {
                const e = texto(b.emoji, 64).trim();
                const valido = /^<a?:\w{2,32}:\d{15,22}>$/.test(e) || (/^\p{Extended_Pictographic}/u.test(e) && [...e].length <= 4);
                if (!valido) return res.status(400).json({ error: 'Elige un emoji (por ejemplo ⭐)' });
                set['salonFama.emoji'] = e;
            }
            if (b.minimo !== undefined) set['salonFama.minimo'] = entero(b.minimo, 1, 100, 3);
            if (b.propios !== undefined) set['salonFama.propios'] = !!b.propios;
            if (Array.isArray(b.canalesExentos)) set['salonFama.canalesExentos'] = b.canalesExentos.map(String).filter((id) => guild.channels.cache.has(id)).slice(0, 50);
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.salonFama });
        } catch (e) { console.error('PUT salón:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ============================= BUSCAR GRUPO =============================
    const grupoJson = async (guild, g) => ({
        id: String(g._id), juego: g.juego, plazas: g.plazas, miembros: g.miembros.length, estado: g.estado, cuando: g.cuando, descripcion: g.descripcion || '',
        creador: await usuario(guild, g.creadorId), fecha: g.creadoFecha, salaVozId: g.salaVozId,
        url: g.mensajeId ? `https://discord.com/channels/${guild.id}/${g.canalId}/${g.mensajeId}` : null,
    });
    router.get(ruta('grupos'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const lista = await Grupo.find({ guildId: guild.id }).sort({ creadoFecha: -1 }).limit(30);
            res.json({ config: cfg.grupos, grupos: await Promise.all(lista.map((g) => grupoJson(guild, g))) });
        } catch (e) { console.error('GET grupos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('grupos'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['grupos.activo'] = !!b.activo;
            if (!ponerCanal(set, 'grupos.canalId', guild, b.canalId, res)) return;
            if (b.crearSala !== undefined) set['grupos.crearSala'] = !!b.crearSala;
            const cat = categoriaDe(guild, b.categoriaId);
            if (cat === false) return res.status(400).json({ error: 'Esa categoría no existe' });
            if (cat !== undefined) set['grupos.categoriaId'] = cat;
            if (b.horasCaducidad !== undefined) set['grupos.horasCaducidad'] = entero(b.horasCaducidad, 1, 72, 6);
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.grupos });
        } catch (e) { console.error('PUT grupos:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.post(ruta('grupos/:id/cerrar'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const g = await Grupo.findOne({ _id: req.params.id, guildId: guild.id }).catch(() => null);
            if (!g) return res.status(404).json({ error: 'No encontrado' });
            g.estado = 'cerrado';
            await g.save();
            const { mensajeGrupo } = require('../../utils/grupos.js');
            const canal = guild.channels.cache.get(g.canalId);
            const msg = canal && g.mensajeId ? await canal.messages.fetch(g.mensajeId).catch(() => null) : null;
            if (msg) await msg.edit(mensajeGrupo(g, await cfgDe(guild.id))).catch(() => {});
            res.json({ success: true });
        } catch (e) { console.error('Cerrar grupo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ================================ CLANES ================================
    router.get(ruta('clanes'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const lista = await Clan.find({ guildId: guild.id }).sort({ puntosSemana: -1, puntosTotal: -1 }).limit(100).lean();
            res.json({
                config: cfg.clanes,
                nivelesActivo: !!cfg.nivelesActivo,
                clanes: await Promise.all(lista.map(async (c) => ({
                    id: String(c._id), nombre: c.nombre, emoji: c.emoji, miembros: c.miembros.length,
                    puntosSemana: c.puntosSemana, puntosTotal: c.puntosTotal, victorias: c.victorias, copas: c.copas || 0,
                    lider: await usuario(guild, c.liderId), fecha: c.creadoFecha,
                }))),
            });
        } catch (e) { console.error('GET clanes:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('clanes'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['clanes.activo'] = !!b.activo;
            if (!ponerCanal(set, 'clanes.canalId', guild, b.canalId, res)) return;
            if (b.maxMiembros !== undefined) set['clanes.maxMiembros'] = entero(b.maxMiembros, 2, 100, 10);
            if (b.costeCrear !== undefined) set['clanes.costeCrear'] = entero(b.costeCrear, 0, 1000000, 0);
            if (b.premioOro !== undefined) set['clanes.premioOro'] = require('../../utils/limites.js').topeOro('clanes.premioOro', b.premioOro);
            if (b.premioXp !== undefined) set['clanes.premioXp'] = entero(b.premioXp, 0, 100000, 0);
            if (b.premioGuerra !== undefined) set['clanes.premioGuerra'] = require('../../utils/limites.js').topeOro('clanes.premioGuerra', b.premioGuerra);
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.clanes });
        } catch (e) { console.error('PUT clanes:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.delete(ruta('clanes/:id'), exigeArea('moderacion'), async (req, res) => {
        try {
            const r = await Clan.deleteOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => ({ deletedCount: 0 }));
            if (!r.deletedCount) return res.status(404).json({ error: 'No encontrado' });
            res.json({ success: true });
        } catch (e) { console.error('DELETE clan:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================= CONFESIONES ==============================
    const confesionJson = (c) => ({ id: String(c._id), numero: c.numero, texto: c.texto, estado: c.estado, fecha: c.fecha, revisadoPor: c.revisadoPor });
    router.get(ruta('confesiones'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const lista = await Confesion.find({ guildId: guild.id }).sort({ fecha: -1 }).limit(100).lean();
            res.json({ config: cfg.confesiones, confesiones: lista.map(confesionJson) });
        } catch (e) { console.error('GET confesiones:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('confesiones'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['confesiones.activo'] = !!b.activo;
            if (!ponerCanal(set, 'confesiones.canalId', guild, b.canalId, res)) return;
            if (!ponerCanal(set, 'confesiones.canalRevisionId', guild, b.canalRevisionId, res)) return;
            if (b.escribirEnCanal !== undefined) set['confesiones.escribirEnCanal'] = !!b.escribirEnCanal;
            if (!ponerCanal(set, 'confesiones.canalEscrituraId', guild, b.canalEscrituraId, res)) return;
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.confesiones });
        } catch (e) { console.error('PUT confesiones:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.post(ruta('confesiones/:id/revisar'), exigeArea('moderacion'), async (req, res) => {
        try {
            const c = await Confesion.findOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => null);
            if (!c) return res.status(404).json({ error: 'No encontrada' });
            const r = await require('../../utils/confesiones.js').revisar(client, c._id, !!(req.body && req.body.aprobar), (req.staff && req.staff.username) || 'Panel Web');
            if (!r.ok) return res.status(409).json({ error: r.error === 'ya' ? 'Ya estaba revisada' : r.error });
            res.json({ success: true, confesion: confesionJson(r.doc) });
        } catch (e) { console.error('Revisar confesión:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Quitar una confesión ya publicada (por ejemplo, ofensiva): se borra de Discord.
    router.delete(ruta('confesiones/:id'), exigeArea('moderacion'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const c = await Confesion.findOne({ _id: req.params.id, guildId: guild.id }).catch(() => null);
            if (!c) return res.status(404).json({ error: 'No encontrada' });
            const cfg = await cfgDe(guild.id);
            const canal = cfg.confesiones.canalId ? guild.channels.cache.get(cfg.confesiones.canalId) : null;
            if (canal && c.mensajeId) await canal.messages.delete(c.mensajeId).catch(() => {});
            c.estado = 'rechazada';
            c.revisadoPor = (req.staff && req.staff.username) || 'Panel Web';
            await c.save();
            res.json({ success: true, confesion: confesionJson(c) });
        } catch (e) { console.error('Quitar confesión:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Ver quién la escribió: solo con acceso a Moderación, y queda en el registro.
    router.post(ruta('confesiones/:id/autor'), exigeArea('moderacion'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const c = await Confesion.findOne({ _id: req.params.id, guildId: guild.id }).catch(() => null);
            if (!c) return res.status(404).json({ error: 'No encontrada' });
            const autor = await usuario(guild, c.autorId);
            const quien = (req.staff && req.staff.username) || 'Panel Web';
            const log = await Log.create({
                guildId: guild.id, categoria: 'Moderación', accion: '🕵️ Autor de una confesión consultado',
                usuario: quien, detalles: `${quien} vio quién escribió la confesión ${c.numero ? `#${c.numero}` : '(sin publicar)'}`, color: '#a855f7',
            });
            require('../../utils/logsManager.js').enviarLogADiscord(client, log).catch(() => {});
            res.json({ success: true, autor });
        } catch (e) { console.error('Autor confesión:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================= SOLICITUDES ==============================
    const solicitudJson = async (guild, s) => ({
        id: String(s._id), formularioId: s.formularioId, formulario: s.formularioNombre, estado: s.estado, motivo: s.motivo,
        respuestas: s.respuestas, fecha: s.fecha, revisadoPor: s.revisadoPor, usuario: await usuario(guild, s.userId),
    });
    // Primero todas las que esperan (hasta 200) y después las últimas ya revisadas.
    router.get(ruta('solicitudes'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const [pendientes, revisadas] = await Promise.all([
                Solicitud.find({ guildId: guild.id, estado: 'pendiente' }).sort({ fecha: 1 }).limit(200).lean(),
                Solicitud.find({ guildId: guild.id, estado: { $ne: 'pendiente' } }).sort({ fechaRevision: -1, fecha: -1 }).limit(50).lean(),
            ]);
            res.json({ config: cfg.solicitudes, solicitudes: await Promise.all([...pendientes, ...revisadas].map((s) => solicitudJson(guild, s))) });
        } catch (e) { console.error('GET solicitudes:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    const areaRoles = exigeArea('roles');
    router.put(ruta('solicitudes'), areaRoles, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['solicitudes.activo'] = !!b.activo;
            if (!ponerCanal(set, 'solicitudes.canalId', guild, b.canalId, res)) return;
            if (!ponerCanal(set, 'solicitudes.canalRevisionId', guild, b.canalRevisionId, res)) return;
            if (b.titulo !== undefined) set['solicitudes.titulo'] = texto(b.titulo, 200).trim() || cfg.solicitudes.titulo;
            if (b.descripcion !== undefined) set['solicitudes.descripcion'] = texto(b.descripcion, 2000);
            if (Array.isArray(b.formularios)) {
                const vistos = new Set();
                const forms = [];
                for (const f of b.formularios.slice(0, MAX_FORMULARIOS)) {
                    if (!f || typeof f !== 'object') continue;
                    const nombre = texto(f.nombre, 80).trim();
                    if (!nombre) continue;
                    let id = /^[a-z0-9]{4,20}$/.test(String(f.id || '')) ? String(f.id) : Math.random().toString(36).slice(2, 10);
                    while (vistos.has(id)) id = Math.random().toString(36).slice(2, 10);
                    vistos.add(id);
                    const rol = rolDe(guild, f.rolId || null);
                    if (rol === false) return res.status(400).json({ error: `El rol del formulario «${nombre}» no existe o no se puede dar` });
                    const emoji = texto(f.emoji, 64).trim();
                    if (emoji && !esEmojiValido(emoji)) return res.status(400).json({ error: 'El emoji de un formulario no vale: elige uno de la lista (por ejemplo 📝) o uno del servidor', codigo: 'emoji', formulario: id });
                    forms.push({
                        id, nombre,
                        emoji: emoji || '📝',
                        descripcion: texto(f.descripcion, 200),
                        preguntas: (Array.isArray(f.preguntas) ? f.preguntas : []).map((p) => texto(p, 300).trim()).filter(Boolean).slice(0, 5),
                        rolId: rol || null,
                        abierto: f.abierto !== false,
                        esperaDias: entero(f.esperaDias, 0, 365, 7),
                        mensajeAceptado: texto(f.mensajeAceptado, 1000),
                    });
                }
                // Los roles los da el bot al aceptar: misma regla de jerarquía que el resto del panel.
                const err = await errorRolesNuevos(client, req.staff, guild.id, forms.map((f) => f.rolId), (cfg.solicitudes.formularios || []).map((f) => f.rolId));
                if (err) return res.status(403).json({ error: err });
                set['solicitudes.formularios'] = forms;
            }
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.solicitudes });
        } catch (e) { console.error('PUT solicitudes:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.post(ruta('solicitudes/publicar'), areaRoles, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const r = await require('../../utils/solicitudes.js').publicarPanel(client, guild.id);
            if (!r.ok) return res.status(400).json({ error: r.error });
            res.json({ success: true, url: r.url });
        } catch (e) { console.error('Publicar solicitudes:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post(ruta('solicitudes/:id/resolver'), areaRoles, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const s = await Solicitud.findOne({ _id: req.params.id, guildId: guild.id }).catch(() => null);
            if (!s) return res.status(404).json({ error: 'No encontrada' });
            const b = req.body || {};
            const r = await require('../../utils/solicitudes.js').resolver(client, s._id, { aceptar: !!b.aceptar, motivo: texto(b.motivo, 500), revisor: (req.staff && req.staff.username) || 'Panel Web' });
            if (!r.ok) return res.status(409).json({ error: 'Ya estaba revisada' });
            const avisos = { rol: 'Aceptada, pero el bot no ha podido darle el rol (¿está por encima del rol del bot?).', fuera: 'Aceptada, pero ya no está en el servidor.' };
            res.json({ success: true, aviso: r.aviso ? avisos[r.aviso] : null, solicitud: await solicitudJson(guild, r.solicitud) });
        } catch (e) { console.error('Resolver solicitud:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================= MODO AUSENTE =============================
    router.get(ruta('ausente'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const lista = await require('../../utils/ausente.js').ausentesDe(guild.id);
            res.json({
                config: cfg.ausente,
                ausentes: await Promise.all(lista.slice(0, 100).map(async (a) => ({ ...(await usuario(guild, a.userId)), motivo: a.motivo, desde: a.desde, menciones: a.menciones || 0 }))),
            });
        } catch (e) { console.error('GET ausente:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('ausente'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const set = {};
            if (b.activo !== undefined) set['ausente.activo'] = !!b.activo;
            if (b.cambiarApodo !== undefined) set['ausente.cambiarApodo'] = !!b.cambiarApodo;
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.ausente });
        } catch (e) { console.error('PUT ausente:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.delete(ruta('ausente/:userId'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            await require('../../utils/ausente.js').quitarAusente(guild, String(req.params.userId));
            res.json({ success: true });
        } catch (e) { console.error('Quitar ausente:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================ MENSAJES FIJOS ============================
    const areaMensajes = exigeArea('mensajes');
    const fijoJson = (f) => ({ id: String(f._id), canalId: f.canalId, titulo: f.titulo, texto: f.texto, color: f.color, comoEmbed: f.comoEmbed, activo: f.activo, publicado: !!f.ultimoMensajeId });
    const datosFijo = (b) => ({
        titulo: texto(b.titulo, 200).trim(),
        texto: texto(b.texto, 3800),
        color: /^#[0-9a-f]{6}$/i.test(String(b.color || '')) ? String(b.color) : '#a855f7',
        comoEmbed: b.comoEmbed !== false,
        activo: b.activo !== false,
    });
    router.get(ruta('fijos'), areaMensajes, async (req, res) => {
        try {
            const lista = await MensajeFijo.find({ guildId: req.params.guildId }).sort({ createdAt: 1 }).lean();
            res.json({ fijos: lista.map(fijoJson), max: MAX_FIJOS });
        } catch (e) { console.error('GET fijos:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post(ruta('fijos'), areaMensajes, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const canal = canalDe(guild, b.canalId);
            if (!canal) return res.status(400).json({ error: 'Elige un canal de texto' });
            const datos = datosFijo(b);
            if (!datos.titulo && !datos.texto.trim()) return res.status(400).json({ error: 'Escribe el mensaje' });
            if (await MensajeFijo.countDocuments({ guildId: guild.id }) >= MAX_FIJOS) return res.status(400).json({ error: `Como mucho ${MAX_FIJOS} mensajes fijos por servidor` });
            if (await MensajeFijo.exists({ guildId: guild.id, canalId: canal })) return res.status(409).json({ error: 'Ese canal ya tiene un mensaje fijo: edítalo' });
            const fijo = await MensajeFijo.create({ guildId: guild.id, canalId: canal, ...datos, creadoPor: (req.staff && req.staff.username) || 'Panel Web' });
            const fijos = require('../../utils/mensajesFijos.js');
            fijos.recordar(fijo);
            const aviso = fijo.activo && !(await fijos.publicar(client, fijo)) ? 'Guardado, pero el bot no puede escribir en ese canal.' : null;
            res.json({ success: true, aviso, fijo: fijoJson(await MensajeFijo.findById(fijo._id).lean()) });
        } catch (e) { console.error('POST fijo:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.put(ruta('fijos/:id'), areaMensajes, async (req, res) => {
        try {
            const fijo = await MensajeFijo.findOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => null);
            if (!fijo) return res.status(404).json({ error: 'No encontrado' });
            Object.assign(fijo, datosFijo({ ...fijoJson(fijo), ...(req.body || {}) }));
            if (!fijo.titulo && !fijo.texto.trim()) return res.status(400).json({ error: 'Escribe el mensaje' });
            await fijo.save();
            const fijos = require('../../utils/mensajesFijos.js');
            if (fijo.activo) { fijos.recordar(fijo); await fijos.publicar(client, fijo); } else await fijos.retirar(client, fijo);
            res.json({ success: true, fijo: fijoJson(await MensajeFijo.findById(fijo._id).lean()) });
        } catch (e) { console.error('PUT fijo:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.delete(ruta('fijos/:id'), areaMensajes, async (req, res) => {
        try {
            const fijo = await MensajeFijo.findOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => null);
            if (!fijo) return res.status(404).json({ error: 'No encontrado' });
            await require('../../utils/mensajesFijos.js').retirar(client, fijo);
            await fijo.deleteOne();
            res.json({ success: true });
        } catch (e) { console.error('DELETE fijo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ========================= CANALES CON CONTADORES =======================
    const areaCrecimiento = exigeArea('crecimiento');
    const contadoresJson = (guild, cfg) => (cfg.contadoresCanal || []).map((c) => {
        const canal = guild.channels.cache.get(c.canalId);
        return { canalId: c.canalId, tipo: c.tipo, plantilla: c.plantilla, nombre: canal ? canal.name : null, existe: !!canal };
    });
    router.get(ruta('contadores'), areaCrecimiento, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const { TIPOS } = require('../../utils/contadoresCanal.js');
            res.json({ contadores: contadoresJson(guild, cfg), tipos: TIPOS.map(([k, es, en]) => ({ id: k, es, en })), max: MAX_CONTADORES });
        } catch (e) { console.error('GET contadores:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post(ruta('contadores'), areaCrecimiento, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const cont = require('../../utils/contadoresCanal.js');
            if ((cfg.contadoresCanal || []).length >= MAX_CONTADORES) return res.status(400).json({ error: `Como mucho ${MAX_CONTADORES} contadores` });
            const tipo = cont.CLAVES.includes(b.tipo) ? b.tipo : 'miembros';
            const plantilla = texto(b.plantilla, 90).trim();
            if (plantilla && !plantilla.includes('{n}')) return res.status(400).json({ error: 'El nombre tiene que llevar {n}, que es donde va la cifra' });
            const categoria = categoriaDe(guild, b.categoriaId || null);
            let canal;
            try {
                canal = await cont.crearCanal(guild, { tipo, plantilla, categoriaId: categoria || null }, cfg);
            } catch (e) {
                return res.status(400).json({ error: e.code === 50013 ? 'El bot no tiene permiso para crear canales (Gestionar canales)' : 'No se pudo crear el canal' });
            }
            const nueva = await ServidorConfig.findOneAndUpdate(
                { guildId: guild.id },
                { $push: { contadoresCanal: { canalId: canal.id, tipo, plantilla: plantilla || cont.plantillaPorDefecto(tipo, cfg) } } },
                { returnDocument: 'after' },
            );
            res.json({ success: true, contadores: contadoresJson(guild, nueva) });
        } catch (e) { console.error('POST contador:', e.message); res.status(500).json({ error: 'No se pudo crear' }); }
    });
    router.put(ruta('contadores/:canalId'), areaCrecimiento, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cont = require('../../utils/contadoresCanal.js');
            const set = {};
            if (b.tipo !== undefined) { if (!cont.CLAVES.includes(b.tipo)) return res.status(400).json({ error: 'Tipo no válido' }); set['contadoresCanal.$.tipo'] = b.tipo; }
            if (b.plantilla !== undefined) {
                const p = texto(b.plantilla, 90).trim();
                if (!p.includes('{n}')) return res.status(400).json({ error: 'El nombre tiene que llevar {n}, que es donde va la cifra' });
                set['contadoresCanal.$.plantilla'] = p;
            }
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id, 'contadoresCanal.canalId': req.params.canalId }, { $set: set }, { returnDocument: 'after' });
            if (!nueva) return res.status(404).json({ error: 'No encontrado' });
            // Se pone al día enseguida si Discord lo deja (2 cambios cada 10 minutos).
            await cont.actualizarServidor(guild, nueva).catch(() => {});
            res.json({ success: true, contadores: contadoresJson(guild, nueva) });
        } catch (e) { console.error('PUT contador:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.delete(ruta('contadores/:canalId'), areaCrecimiento, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const antes = await cfgDe(guild.id);
            if (!(antes.contadoresCanal || []).some((c) => c.canalId === req.params.canalId)) return res.status(404).json({ error: 'No encontrado' });
            const nueva = await ServidorConfig.findOneAndUpdate({ guildId: guild.id }, { $pull: { contadoresCanal: { canalId: req.params.canalId } } }, { returnDocument: 'after' });
            // Solo se borra el canal si era un contador (nunca otro canal del servidor).
            if (req.query.borrarCanal === '1') {
                const canal = guild.channels.cache.get(req.params.canalId);
                if (canal) await canal.delete('Contador quitado desde el panel').catch(() => {});
            }
            res.json({ success: true, contadores: contadoresJson(guild, nueva) });
        } catch (e) { console.error('DELETE contador:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================== TEMPORADAS (1.10.0) ==============================
    const datosTemporada = async (guild, cfg) => {
        const temporadas = require('../../utils/temporadas.js');
        const lista = await temporadas.ranking(guild.id, 10, { guild, excluir: cfg.temporadas.excluirRoles });
        return {
            config: {
                activo: cfg.temporadas.activo, canalId: cfg.temporadas.canalId, duracion: cfg.temporadas.duracion,
                oro: temporadas.oroPodio(cfg.temporadas.oro), rolCampeonId: cfg.temporadas.rolCampeonId,
                excluirRoles: cfg.temporadas.excluirRoles || [], mencionar: cfg.temporadas.mencionar !== false,
                anunciarInicio: cfg.temporadas.anunciarInicio !== false,
            },
            numero: cfg.temporadas.numero || 0,
            inicio: cfg.temporadas.inicio,
            fin: cfg.temporadas.fin,
            nivelesActivo: !!cfg.nivelesActivo,
            campeon: cfg.temporadas.campeonId ? await usuario(guild, cfg.temporadas.campeonId) : null,
            ranking: await Promise.all(lista.map(async (r) => ({ ...(await usuario(guild, r.userId)), xp: r.xpTemporada }))),
        };
    };
    router.get(ruta('temporadas'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            res.json(await datosTemporada(guild, await cfgDe(guild.id)));
        } catch (e) { console.error('GET temporadas:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('temporadas'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const tp = cfg.temporadas;
            const set = {};
            if (b.activo !== undefined) set['temporadas.activo'] = !!b.activo;
            if (!ponerCanal(set, 'temporadas.canalId', guild, b.canalId, res)) return;
            if (b.duracion !== undefined) {
                const d = b.duracion === 'semanal' ? 'semanal' : 'mensual';
                // Cambiar la duración mueve el final de la temporada en curso.
                if (d !== tp.duracion && tp.inicio) set['temporadas.fin'] = require('../../utils/temporadas.js').finDeTemporada(new Date(), d);
                set['temporadas.duracion'] = d;
            }
            if (b.oro !== undefined) set['temporadas.oro'] = require('../../utils/temporadas.js').oroPodio(b.oro);
            if (b.mencionar !== undefined) set['temporadas.mencionar'] = !!b.mencionar;
            if (b.anunciarInicio !== undefined) set['temporadas.anunciarInicio'] = !!b.anunciarInicio;
            if (b.excluirRoles !== undefined) {
                const lista = Array.isArray(b.excluirRoles) ? b.excluirRoles : [];
                set['temporadas.excluirRoles'] = [...new Set(lista.map(String))].filter((id) => guild.roles.cache.has(id)).slice(0, 25);
            }
            const rol = rolDe(guild, b.rolCampeonId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
            if (rol !== undefined && rol !== tp.rolCampeonId) {
                if (rol) {
                    if (!(await tieneAreaAcceso(req, guild.id, 'roles'))) return res.status(403).json({ error: 'Para elegir el rol hace falta acceso a la sección de roles del panel' });
                    const peligro = require('../../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(rol));
                    if (peligro) return res.status(400).json({ error: peligro });
                    const err = await errorRolesNuevos(client, req.staff, guild.id, [rol], [tp.rolCampeonId]);
                    if (err) return res.status(403).json({ error: err });
                }
                set['temporadas.rolCampeonId'] = rol;
            }
            let nueva = await guardar(guild.id, set);
            // Al encenderla (o si aún no tenía ninguna) empieza una temporada nueva desde cero (2.6.5, CAL-0034).
            if (nueva.temporadas.activo && (!tp.activo || !nueva.temporadas.fin)) {
                nueva = await require('../../utils/temporadas.js').alEncender(guild.id, tp.activo ? { ...tp, fin: null } : tp, nueva.temporadas.duracion, { guild });
            }
            res.json({ success: true, ...(await datosTemporada(guild, nueva)) });
        } catch (e) { console.error('PUT temporadas:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Cerrar la temporada ya (reparte premios y empieza la siguiente).
    router.post(ruta('temporadas/cerrar'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            if (!cfg.temporadas.activo || !cfg.temporadas.fin) return res.status(400).json({ error: 'Activa antes las temporadas' });
            const r = await require('../../utils/temporadas.js').cerrarTemporada(client, guild, cfg);
            if (!r) return res.status(409).json({ error: 'La temporada se acaba de cerrar' });
            res.json({ success: true, ...(await datosTemporada(guild, await cfgDe(guild.id))) });
        } catch (e) { console.error('POST temporadas/cerrar:', e.message); res.status(500).json({ error: 'No se pudo cerrar' }); }
    });

    // ============================ BROMAS (1.14.0) ============================
    router.get(ruta('bromas'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            res.json({ config: cfg.bromas, ...(await require('../../utils/bromas.js').resumen(client, guild.id)) });
        } catch (e) { console.error('GET bromas:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('bromas'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['bromas.activo'] = !!b.activo;
            if (!ponerCanal(set, 'bromas.canalId', guild, b.canalId, res)) return;
            if (b.tipos && typeof b.tipos === 'object') {
                for (const tipo of ['apodo', 'payaso', 'reaccion', 'loro']) {
                    const x = b.tipos[tipo];
                    if (!x || typeof x !== 'object') continue;
                    if (x.activo !== undefined) set[`bromas.tipos.${tipo}.activo`] = !!x.activo;
                    if (x.precio !== undefined) set[`bromas.tipos.${tipo}.precio`] = entero(x.precio, 0, 1000000, 300);
                }
            }
            const rol = rolDe(guild, b.rolPayasoId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
            if (rol !== undefined && rol !== cfg.bromas.rolPayasoId) {
                if (rol) {
                    if (!(await tieneAreaAcceso(req, guild.id, 'roles'))) return res.status(403).json({ error: 'Para elegir el rol hace falta acceso a la sección de roles del panel' });
                    // Lo recibe cualquiera al que le gasten una broma: nunca con permisos de staff.
                    const peligro = require('../../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(rol));
                    if (peligro) return res.status(400).json({ error: peligro });
                    const err = await errorRolesNuevos(client, req.staff, guild.id, [rol], [cfg.bromas.rolPayasoId]);
                    if (err) return res.status(403).json({ error: err });
                }
                set['bromas.rolPayasoId'] = rol;
            }
            if (b.duracionMin !== undefined) set['bromas.duracionMin'] = entero(b.duracionMin, 5, 1440, 60);
            if (b.escudoPrecio !== undefined) set['bromas.escudoPrecio'] = entero(b.escudoPrecio, 0, 1000000, 400);
            if (b.escudoHoras !== undefined) set['bromas.escudoHoras'] = entero(b.escudoHoras, 1, 168, 12);
            if (b.esperaMin !== undefined) set['bromas.esperaMin'] = entero(b.esperaMin, 0, 1440, 10);
            if (b.devolver !== undefined) set['bromas.devolver'] = !!b.devolver;
            if (Array.isArray(b.inmunes)) set['bromas.inmunes'] = b.inmunes.map(String).filter((id) => guild.roles.cache.has(id)).slice(0, 25);
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: nueva.bromas });
        } catch (e) { console.error('PUT bromas:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Quitar una broma que está en marcha (deja el apodo o el rol como estaban).
    router.delete(ruta('bromas/:id'), exigeArea('moderacion'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const ok = await require('../../utils/bromas.js').cancelar(client, guild.id, req.params.id);
            if (!ok) return res.status(404).json({ error: 'Esa broma ya ha terminado' });
            res.json({ success: true });
        } catch (e) { console.error('DELETE broma:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================ MASCOTA (1.14.0) ============================
    router.get(ruta('mascota'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            res.json({ config: cfg.mascota, ...(await require('../../utils/mascota.js').resumen(client, guild.id)) });
        } catch (e) { console.error('GET mascota:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('mascota'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['mascota.activo'] = !!b.activo;
            if (!ponerCanal(set, 'mascota.canalId', guild, b.canalId, res)) return;
            if (b.horaSaludo !== undefined) set['mascota.horaSaludo'] = entero(b.horaSaludo, 0, 23, 10);
            if (b.saludarNuevos !== undefined) set['mascota.saludarNuevos'] = !!b.saludarNuevos;
            if (b.avisos !== undefined) set['mascota.avisos'] = !!b.avisos;
            if (b.eventos !== undefined) set['mascota.eventos'] = !!b.eventos;
            if (b.eventosPorDia !== undefined) set['mascota.eventosPorDia'] = entero(b.eventosPorDia, 1, 4, 2);
            const rol = rolDe(guild, b.rolCuidadorId);
            if (rol === false) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
            if (rol !== undefined && rol !== cfg.mascota.rolCuidadorId) {
                if (rol) {
                    if (!(await tieneAreaAcceso(req, guild.id, 'roles'))) return res.status(403).json({ error: 'Para elegir el rol hace falta acceso a la sección de roles del panel' });
                    const peligro = require('../../utils/permisos.js').errorRolPeligroso(guild.roles.cache.get(rol));
                    if (peligro) return res.status(400).json({ error: peligro });
                    const err = await errorRolesNuevos(client, req.staff, guild.id, [rol], [cfg.mascota.rolCuidadorId]);
                    if (err) return res.status(403).json({ error: err });
                }
                set['mascota.rolCuidadorId'] = rol;
            }
            const nueva = await guardar(guild.id, set);
            // Recién activada con canal: el huevo sale ya (sin esperar a la siguiente pasada).
            if (nueva.mascota.activo && nueva.mascota.canalId && !(await require('../../models/Mascota.js').exists({ guildId: guild.id }))) {
                await require('../../utils/mascota.js').iniciarHuevo(client, nueva.toObject()).catch((e) => console.error('Mascota · huevo:', e.message));
            }
            res.json({ success: true, config: nueva.mascota });
        } catch (e) { console.error('PUT mascota:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Abrir el huevo ya (sin esperar a que acabe la votación).
    router.post(ruta('mascota/eclosionar'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const Mascota = require('../../models/Mascota.js');
            const m = await Mascota.findOne({ guildId: guild.id });
            if (!m) return res.status(400).json({ error: 'Todavía no hay huevo' });
            if (m.estado !== 'huevo') return res.status(400).json({ error: 'La mascota ya ha nacido' });
            const cfg = await cfgDe(guild.id);
            const nueva = await require('../../utils/mascota.js').eclosionar(client, cfg.toObject(), m);
            res.json({ success: true, nombre: nueva ? nueva.nombre : null });
        } catch (e) { console.error('POST mascota/eclosionar:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Comprarle algo con el oro de quien está en el panel.
    router.post(ruta('mascota/comprar'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            if (!req.staff || !req.staff.id) return res.status(400).json({ error: 'Esta sesión no tiene un usuario de Discord' });
            const cfg = await cfgDe(guild.id);
            const idioma = req.get('X-Sokyo-Lang') === 'en' ? 'en' : 'es';
            const mem = guild.members.cache.get(req.staff.id);
            const r = await require('../../utils/mascotaVida.js').comprar(client, cfg.toObject(), guild.id, req.staff.id, String(req.body?.id || ''), idioma, (mem && mem.displayName) || req.staff.username);
            if (r.error) return res.status(400).json({ error: r.error });
            res.json({ success: true, saldo: r.saldo });
        } catch (e) { console.error('POST mascota/comprar:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Ponerle un accesorio o un hábitat que ya tiene (o quitarle el accesorio).
    router.put(ruta('mascota/vestir'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const tipo = req.body?.tipo === 'habitat' ? 'habitat' : 'accesorio';
            const r = await require('../../utils/mascotaVida.js').vestir(guild.id, tipo, req.body?.id || null);
            if (r.fallo) return res.status(400).json({ error: r.fallo === 'noTiene' ? 'Todavía no lo tiene' : 'Todavía no hay mascota' });
            res.json({ success: true });
        } catch (e) { console.error('PUT mascota/vestir:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Empezar de cero (otro huevo). Borra la mascota y los cuidados.
    router.post(ruta('mascota/reiniciar'), exigeArea('config'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            // 2.6.5 (CAL-0069): el «Cuidador del mes» de la mascota que se borra pierde su rol.
            const vieja = await require('../../models/Mascota.js').findOne({ guildId: guild.id }).select('cuidadorId').lean();
            const rolCuidador = (await cfgDe(guild.id))?.mascota?.rolCuidadorId;
            if (vieja?.cuidadorId && rolCuidador) {
                const quien = await guild.members.fetch(vieja.cuidadorId).catch(() => null);
                if (quien?.roles.cache.has(rolCuidador)) await quien.roles.remove(rolCuidador, 'Mascota reiniciada').catch(() => {});
            }
            await require('../../models/Mascota.js').deleteOne({ guildId: guild.id });
            await require('../../models/CuidadoMascota.js').deleteMany({ guildId: guild.id });
            require('../../utils/mascota.js').ponerCache({ guildId: guild.id, estado: 'huevo' });
            await Log.create({ guildId: guild.id, categoria: 'Configuración', accion: '🥚 Mascota reiniciada', usuario: (req.staff && req.staff.username) || 'API', detalles: 'Se ha borrado la mascota: saldrá un huevo nuevo.' }).catch(() => {});
            res.json({ success: true });
        } catch (e) { console.error('POST mascota/reiniciar:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ============================ CASINO Y COFRES (1.16.0) ============================
    router.get(ruta('casino'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const [casino, cofres] = await Promise.all([
                require('../../utils/casino.js').resumenServidor(client, guild.id),
                require('../../utils/cofres.js').resumenServidor(client, guild.id),
            ]);
            const o = cfg.toObject();
            res.json({ config: { ...o.casino, combate: o.combate || {} }, ...casino, cofres });
        } catch (e) { console.error('GET casino:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    // Publica la guía «Cómo se juega» en el canal del casino (o en el que se diga).
    router.post(ruta('casino/guia'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = (await cfgDe(guild.id)).toObject();
            const canal = guild.channels.cache.get(String((req.body && req.body.canalId) || cfg.casino.canalId || ''));
            if (!canal || !canal.isTextBased()) return res.status(400).json({ error: 'Elige un canal donde publicarlo' });
            const { attachments, ...guia } = await require('../../utils/casinoAyuda.js').guiaGeneral(require('../../utils/i18n.js').t(cfg, 'es', 'en'), cfg, { canalId: canal.id, guildId: canal.guild?.id });
            await canal.send({ ...guia, allowedMentions: { parse: [] } });
            res.json({ success: true });
        } catch (e) { console.error('POST casino/guia:', e.message); res.status(400).json({ error: e.message || 'No se pudo publicar el mensaje' }); }
    });
    // Ordenar en categorías los canales del bot que estén sueltos (1.26.0, Centro de funciones).
    router.post(ruta('organizar-canales'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await ServidorConfig.findOne({ guildId: guild.id }).lean();
            res.json({ success: true, movidos: await require('../../utils/setupRapido.js').organizarCanales(guild, cfg, cfg?.idioma || 'es') });
        } catch (e) { console.error('organizar canales:', e.message); res.status(400).json({ error: 'No se pudo guardar' }); }
    });
    // Lobby del casino (1.23.0): publicarlo (o volver a publicarlo) en su canal.
    router.post(ruta('casino/lobby'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const r = await require('../../utils/casinoLobby.js').publicar(client, guild.id, (req.body && req.body.canalId) || null);
            if (r.error) return res.status(400).json({ error: r.error });
            res.json({ success: true, ...r });
        } catch (e) { console.error('POST casino/lobby:', e.message); res.status(400).json({ error: 'No se pudo publicar el mensaje' }); }
    });
    router.put(ruta('casino'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['casino.activo'] = !!b.activo;
            if (!ponerCanal(set, 'casino.canalId', guild, b.canalId, res)) return;
            if (!ponerCanal(set, 'casino.anunciosId', guild, b.anunciosId, res)) return;
            if (b.apuestaMin !== undefined) set['casino.apuestaMin'] = entero(b.apuestaMin, 1, 1000000, 10);
            if (b.apuestaMax !== undefined) set['casino.apuestaMax'] = entero(b.apuestaMax, 1, 10000000, 5000);
            if (b.limiteDiario !== undefined) set['casino.limiteDiario'] = entero(b.limiteDiario, 0, 100000000, 20000);
            if (b.cofres !== undefined) set['casino.cofres'] = !!b.cofres;
            if (b.hilos !== undefined) set['casino.hilos'] = !!b.hilos;
            if (b.juegos && typeof b.juegos === 'object') {
                for (const j of ['tragaperras', 'ruleta', 'blackjack', 'crash', 'minas', 'moneda', 'duelo', 'carrera', 'hilo', 'rasca', 'plinko', 'rueda', 'loteria', 'dados', 'baccarat', 'bingo', 'poker']) {
                    if (b.juegos[j] !== undefined) set[`casino.juegos.${j}`] = !!b.juegos[j];
                }
            }
            // 1.32.0: combates de compañeros (jefe semanal, apuestas en los retos y su canal).
            if (b.combate && typeof b.combate === 'object') {
                for (const k of ['activo', 'jefe', 'apuestas']) if (b.combate[k] !== undefined) set[`combate.${k}`] = !!b.combate[k];
                if (b.combate.apuestaMax !== undefined) set['combate.apuestaMax'] = entero(b.combate.apuestaMax, 0, 10000000, 5000);
                if (b.combate.canalId !== undefined && !ponerCanal(set, 'combate.canalId', guild, b.combate.canalId, res)) return;
            }
            if (set['casino.apuestaMax'] !== undefined && set['casino.apuestaMin'] !== undefined && set['casino.apuestaMax'] < set['casino.apuestaMin']) set['casino.apuestaMax'] = set['casino.apuestaMin'];
            const nueva = await guardar(guild.id, set);
            const o = typeof nueva.toObject === 'function' ? nueva.toObject() : nueva;
            res.json({ success: true, config: { ...o.casino, combate: o.combate || {} } });
        } catch (e) { console.error('PUT casino:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ===================== COMPAÑEROS (1.20.0): los del servidor, con foto =====================
    const CompaneroServidor = require('../../models/CompaneroServidor.js');
    const KC = require('../../utils/cofresNucleo.js');
    const MAX_COMPIS = 100; // estilo Mudae: cada servidor puede montar su colección
    const fs = require('fs');
    const path = require('path');
    const dirUploads = path.join(__dirname, '..', 'uploads');
    const formaCompi = (c) => ({ cid: c.cid, id: `s:${c.guildId}:${c.cid}`, nombre: c.nombre, rareza: c.rareza, imagen: c.imagen, desc: c.desc, voz: c.voz, frases: c.frases, activo: c.activo !== false });
    // Valida y prepara los campos que llegan del panel. Devuelve { set } o { error }.
    const camposCompi = (b, nuevo) => {
        const set = {};
        if (b.nombre !== undefined || nuevo) {
            const n = String(b.nombre || '').replace(/[\n\r@#<>`*_~|]/g, '').trim().slice(0, 32);
            if (!n) return { error: 'Ponle un nombre' };
            set.nombre = n;
        }
        if (b.rareza !== undefined) {
            if (!KC.RAREZAS_PERSONALIZADAS.includes(b.rareza)) return { error: 'Esa rareza no vale' };
            set.rareza = b.rareza;
        }
        if (b.desc !== undefined) set.desc = String(b.desc || '').replace(/[\n\r]/g, ' ').trim().slice(0, 140);
        if (b.voz !== undefined) set.voz = require('../../utils/compisFrases.js').VOCES[b.voz] ? b.voz : 'tierno';
        if (b.frases !== undefined) set.frases = (Array.isArray(b.frases) ? b.frases : []).map((f) => String(f || '').replace(/[\n\r]/g, ' ').replace(/@(everyone|here)/g, '@\u200b$1').trim().slice(0, 160)).filter(Boolean).slice(0, 15);
        if (b.activo !== undefined) set.activo = !!b.activo;
        if (b.imagen) {
            const img = require('../../utils/imagenes.js').imagenDeDataUrl(b.imagen);
            if (!img) return { error: require('../../utils/imagenes.js').ERROR_NO_IMAGEN };
            if (img.buffer.length > 3 * 1024 * 1024) return { error: 'La imagen supera 3 MB' };
            set.imagenBuffer = img;
        }
        return { set };
    };
    const guardarFoto = (guildId, img) => {
        if (!fs.existsSync(dirUploads)) fs.mkdirSync(dirUploads, { recursive: true });
        const freno = require('../../utils/limiteSubidas.js').permitir(`g:${guildId}`, img.buffer.length, { dir: dirUploads });
        if (freno) throw Object.assign(new Error(freno), { limiteSubidas: true });
        const archivo = `compi-${guildId}-${Date.now()}.${img.ext}`;
        fs.writeFileSync(path.join(dirUploads, archivo), img.buffer);
        return `/uploads/${archivo}`;
    };
    router.get(ruta('compis'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const [lista, resumen] = await Promise.all([
                CompaneroServidor.find({ guildId: guild.id }).sort({ creado: 1 }).lean(),
                require('../../utils/compis.js').resumenServidor(client, guild.id),
            ]);
            const ColeccionMascotas = require('../../models/ColeccionMascotas.js');
            const duenos = await Promise.all(lista.map((c) => ColeccionMascotas.countDocuments({ guildId: guild.id, 'mascotas.id': `s:${guild.id}:${c.cid}` })));
            const cfg = await cfgDe(guild.id);
            res.json({ lista: lista.map((c, i) => ({ ...formaCompi(c), duenos: duenos[i] })), max: Math.min(MAX_COMPIS, require('../../utils/limites.js').limite(cfg, 'compisPropios')), ...resumen,
                anime: { activo: !!cfg.compis?.anime, fuera: cfg.compis?.animeFuera || [], total: KC.ANIME.size, cofres: cfg.casino?.activo && cfg.casino?.cofres !== false } });
        } catch (e) { console.error('GET compis:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post(ruta('compis'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            if (await CompaneroServidor.countDocuments({ guildId: guild.id }) >= MAX_COMPIS) return res.status(400).json({ error: 'Ya tienes 100 mascotas propias: borra alguna antes' });
            const topeFree = require('../../utils/limites.js').limite(await cfgDe(guild.id), 'compisPropios');
            if (await CompaneroServidor.countDocuments({ guildId: guild.id }) >= topeFree) return res.status(402).json({ error: 'Con el plan Free puedes tener 5 mascotas propias. Con Pro, hasta 100.', codigo: 'pro', tope: topeFree });
            const r = camposCompi({ rareza: 'rara', ...(req.body || {}) }, true);
            if (r.error) return res.status(400).json({ error: r.error });
            if (!r.set.imagenBuffer) return res.status(400).json({ error: 'Sube una foto para tu mascota' });
            const { imagenBuffer, ...set } = r.set;
            set.imagen = guardarFoto(guild.id, imagenBuffer);
            const cid = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
            const c = await CompaneroServidor.create({ guildId: guild.id, cid, ...set });
            KC.registrarPersonalizado({ ...c.toObject(), id: `s:${guild.id}:${cid}` });
            res.json({ success: true, compi: formaCompi(c) });
        } catch (e) { if (e.limiteSubidas) return res.status(429).json({ error: e.message }); console.error('POST compis:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Pack anime (1.22.0): la lista entera (para la galería) y activarlo / quitar series.
    router.get(ruta('compis/anime'), async (req, res) => {
        const guild = guildDe(req, res); if (!guild) return;
        const P = require('../../utils/compisNucleo.js');
        const en = String(req.get('X-Sokyo-Lang') || req.get('Accept-Language') || '').toLowerCase().startsWith('en');
        res.json({ personajes: [...KC.ANIME.entries()].map(([id, c]) => {
            const e = P.efectoAnime({ id });
            return { id, nombre: c.es, serie: c.serie, rareza: c.rareza, imagen: c.imagen,
                poder: c.poder ? { tipo: c.poder.tipo, emoji: P.ARQUETIPOS[c.poder.tipo]?.emoji, nombre: en ? c.poder.en : c.poder.es, efecto: e ? P.textoEfecto(e, en ? 'en' : 'es') : '' } : null };
        }) });
    });
    router.put(ruta('compis/anime'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            await cfgDe(guild.id);
            const set = {};
            if (b.activo !== undefined) set['compis.anime'] = !!b.activo;
            if (b.fuera !== undefined) {
                const series = new Set([...KC.ANIME.values()].map((c) => c.serie));
                set['compis.animeFuera'] = [...new Set((Array.isArray(b.fuera) ? b.fuera : []).map(String))].filter((x) => series.has(x)).slice(0, 400);
            }
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, anime: { activo: !!nueva.compis?.anime, fuera: nueva.compis?.animeFuera || [] } });
        } catch (e) { console.error('PUT compis/anime:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.put(ruta('compis/:cid'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const r = camposCompi(req.body || {}, false);
            if (r.error) return res.status(400).json({ error: r.error });
            const { imagenBuffer, ...set } = r.set;
            if (imagenBuffer) set.imagen = guardarFoto(guild.id, imagenBuffer);
            const c = await CompaneroServidor.findOneAndUpdate({ guildId: guild.id, cid: String(req.params.cid) }, { $set: set }, { returnDocument: 'after' });
            if (!c) return res.status(404).json({ error: 'No encontrado' });
            KC.registrarPersonalizado({ ...c.toObject(), id: `s:${guild.id}:${c.cid}` });
            res.json({ success: true, compi: formaCompi(c) });
        } catch (e) { if (e.limiteSubidas) return res.status(429).json({ error: e.message }); console.error('PUT compis:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    // Borrar solo si nadie lo tiene; si alguien lo tiene, se quita de los cofres (activo: false).
    router.delete(ruta('compis/:cid'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const id = `s:${guild.id}:${String(req.params.cid)}`;
            const ColeccionMascotas = require('../../models/ColeccionMascotas.js');
            if (await ColeccionMascotas.countDocuments({ 'mascotas.id': id })) {
                const c = await CompaneroServidor.findOneAndUpdate({ guildId: guild.id, cid: String(req.params.cid) }, { $set: { activo: false } }, { returnDocument: 'after' });
                if (c) KC.registrarPersonalizado({ ...c.toObject(), id });
                return res.json({ success: true, retirado: true });
            }
            await CompaneroServidor.deleteOne({ guildId: guild.id, cid: String(req.params.cid) });
            KC.olvidarPersonalizado(id);
            res.json({ success: true, borrado: true });
        } catch (e) { console.error('DELETE compis:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // ===================== EMPEZAR DE CERO CON LAS MASCOTAS (2.7.26, utils/reinicioMascotas.js) =====================
    // A un miembro (confirmando con su nombre) o a todo el servidor (con el nombre del servidor); se deshace en 7 días.
    const RM = require('../../utils/reinicioMascotas.js');
    const areaComunidad = exigeArea('comunidad');
    const quienPanel = (req) => (req.staff && req.staff.username) || 'Panel Web';
    const igualNombre = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase() && String(a || '').trim() !== '';
    // Miembros con mascotas (los que más tienen, o los que coinciden con `q`), lo que se puede deshacer y el total.
    router.get(ruta('compis/reinicio'), areaComunidad, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const ColeccionMascotas = require('../../models/ColeccionMascotas.js');
            const q = String(req.query.q || '').trim().toLowerCase().slice(0, 50);
            const conMascotas = { guildId: guild.id, 'mascotas.0': { $exists: true } };
            let filtro = conMascotas;
            if (q) {
                const ids = guild.members.cache.filter((m) => !m.user.bot && (m.user.username.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q))).first(200).map((m) => m.id);
                if (/^\d{17,20}$/.test(q)) ids.push(q);
                filtro = { ...conMascotas, userId: { $in: ids } };
            }
            const [filas, total, copias, lote] = await Promise.all([
                ColeccionMascotas.aggregate([{ $match: filtro }, { $project: { userId: 1, n: { $size: '$mascotas' }, h: { $size: { $ifNull: ['$huevos', []] } } } }, { $sort: { n: -1 } }, { $limit: 10 }]),
                ColeccionMascotas.aggregate([{ $match: conMascotas }, { $group: { _id: null, personas: { $sum: 1 }, mascotas: { $sum: { $size: '$mascotas' } } } }]),
                RM.copiasVigentes(guild.id),
                RM.loteVigente(guild.id),
            ]);
            const miembros = await Promise.all(filas.map(async (f) => ({ ...(await usuario(guild, f.userId)), mascotas: f.n, huevos: f.h })));
            const copiasCon = await Promise.all(copias.map(async (c) => ({ id: String(c._id), tipo: c.tipo, usuario: await usuario(guild, c.userId), mascotas: c.mascotas, por: c.porNombre, fecha: c.creada, caduca: new Date(new Date(c.creada).getTime() + RM.DESHACER_MS) })));
            res.json({ servidor: guild.name, personas: total[0]?.personas || 0, mascotas: total[0]?.mascotas || 0, miembros, copias: copiasCon, lote });
        } catch (e) { console.error('GET compis/reinicio:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post(ruta('compis/reinicio/miembro'), areaComunidad, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const userId = String(req.body?.userId || '');
            if (!/^\d{17,20}$/.test(userId)) return res.status(400).json({ error: 'Elige a un miembro' });
            const u = await usuario(guild, userId);
            const m = guild.members.cache.get(userId);
            const nombres = [u.nombre, m?.user?.username, m?.user?.globalName].filter(Boolean);
            if (!nombres.some((x) => igualNombre(x, req.body?.confirmar))) return res.status(400).json({ error: `Para confirmar, escribe su nombre: ${u.nombre}`, codigo: 'confirmar' });
            const r = await RM.reiniciar(guild.id, userId, { tipo: 'admin', porId: req.staff?.id || null, porNombre: quienPanel(req) });
            if (!r.ok) return res.status(400).json({ error: r.fallo === 'combate' ? 'Está en un combate ahora mismo: espera a que termine.' : 'No tiene mascotas que reiniciar.', codigo: r.fallo });
            await RM.apuntar(client, guild.id, { accion: '🔄 Mascotas de un miembro reiniciadas', usuario: quienPanel(req), detalles: `${quienPanel(req)} ha reiniciado desde el panel las mascotas de <@${userId}> (${r.mascotas}). Se puede deshacer durante 7 días.` });
            res.json({ success: true, mascotas: r.mascotas, copia: String(r.copia._id) });
        } catch (e) { console.error('POST compis/reinicio/miembro:', e.message); res.status(500).json({ error: 'No se pudo reiniciar' }); }
    });
    router.post(ruta('compis/reinicio/servidor'), areaComunidad, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            if (!igualNombre(guild.name, req.body?.confirmar)) return res.status(400).json({ error: `Para confirmar, escribe el nombre del servidor: ${guild.name}`, codigo: 'confirmar' });
            const r = await RM.reiniciarServidor(guild.id, { porId: req.staff?.id || null, porNombre: quienPanel(req) });
            if (!r.ok) return res.status(409).json({ error: r.fallo === 'yaHay' ? 'Ya hay un reinicio de todo el servidor de esta semana: deshazlo o espera a que pasen sus 7 días.' : 'Ya se está reiniciando: espera un momento.', codigo: r.fallo });
            await RM.apuntar(client, guild.id, { accion: '🌱 Temporada nueva de mascotas', usuario: quienPanel(req), detalles: `${quienPanel(req)} ha reiniciado las mascotas de todo el servidor: ${r.personas} personas, ${r.mascotas} mascotas.${r.saltados ? ` ${r.saltados} estaban en un combate y no se han tocado.` : ''} Se puede deshacer durante 7 días.`, color: '#ef4444' });
            res.json({ success: true, personas: r.personas, mascotas: r.mascotas, saltados: r.saltados, lote: r.lote });
        } catch (e) { console.error('POST compis/reinicio/servidor:', e.message); res.status(500).json({ error: 'No se pudo reiniciar' }); }
    });
    // Deshacer: { id } (una copia de un miembro) o { lote } (todo el servidor).
    router.post(ruta('compis/reinicio/deshacer'), areaComunidad, async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const quien = quienPanel(req);
            if (req.body?.lote) {
                const r = await RM.deshacerServidor(guild.id, String(req.body.lote), { porNombre: quien });
                if (!r.ok) return res.status(404).json({ error: 'Ya no se puede deshacer: han pasado los 7 días o ya se deshizo.' });
                await RM.apuntar(client, guild.id, { accion: '↩️ Temporada nueva de mascotas deshecha', usuario: quien, detalles: `${quien} ha devuelto las mascotas a todo el servidor: ${r.personas} personas, ${r.mascotas} mascotas.`, color: '#22c55e' });
                return res.json({ success: true, personas: r.personas, mascotas: r.mascotas });
            }
            const r = await RM.deshacer(guild.id, String(req.body?.id || ''), { porNombre: quien });
            if (!r.ok) return res.status(404).json({ error: 'Ya no se puede deshacer: han pasado los 7 días o ya se deshizo.' });
            await RM.apuntar(client, guild.id, { accion: '↩️ Reinicio de mascotas deshecho', usuario: quien, detalles: `${quien} ha devuelto desde el panel sus mascotas a <@${r.copia.userId}> (${r.copia.mascotas}).`, color: '#22c55e' });
            res.json({ success: true, mascotas: r.copia.mascotas });
        } catch (e) { console.error('POST compis/reinicio/deshacer:', e.message); res.status(500).json({ error: 'No se pudo deshacer' }); }
    });

    // ============================ TIENDA DEL SERVIDOR (2.0.0) ============================
    // Roles cosméticos a la venta por oro (utils/tiendaServidor.js). Poner o cambiar productos
    // reparte roles: pide el área «roles» y que quien los pone pueda dar esos roles él mismo.
    router.get(ruta('tienda'), exigeArea('roles'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const tienda = require('../../utils/tiendaServidor.js');
            const CompraTienda = require('../../models/CompraTienda.js');
            const idioma = String(req.get('x-sokyo-lang') || cfg.idioma || 'es').slice(0, 2);
            const lista = await tienda.catalogo(guild.id, cfg.toObject());
            const ultimas = await CompraTienda.find({ guildId: guild.id, devuelta: false }).sort({ createdAt: -1 }).limit(15).lean();
            const desde = new Date(Date.now() - 30 * 86400000);
            const [mes] = await CompraTienda.aggregate([{ $match: { guildId: guild.id, devuelta: false, createdAt: { $gte: desde } } }, { $group: { _id: null, n: { $sum: 1 }, oro: { $sum: '$precio' } } }]);
            const quedan = Object.fromEntries(lista.map((p) => [p.id, p.quedan]));
            res.json({
                config: { activo: !!cfg.tienda?.activo, productos: (cfg.tienda?.productos || []).map((p) => ({ ...(p.toObject ? p.toObject() : p), quedan: quedan[p.id] ?? null })) },
                avisos: (cfg.tienda?.productos || []).map((p) => ({ id: p.id, error: tienda.errorRol(guild, guild.roles.cache.get(p.rolId), cfg, idioma) })).filter((a) => a.error),
                mes: { compras: mes?.n || 0, oro: mes?.oro || 0 },
                ultimas: await Promise.all(ultimas.map(async (c) => ({ ...(await usuario(guild, c.userId)), producto: c.nombre, precio: c.precio, fecha: c.createdAt }))),
            });
        } catch (e) { console.error('GET tienda:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('tienda'), exigeArea('roles'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const idioma = String(req.get('x-sokyo-lang') || cfg.idioma || 'es').slice(0, 2);
            const set = {};
            if (b.activo !== undefined) set['tienda.activo'] = !!b.activo;
            if (b.productos !== undefined) {
                // Los productos a medias (sin nombre o sin rol) se quedan en el panel hasta que estén completos.
                const completos = (Array.isArray(b.productos) ? b.productos : []).filter((p) => p && String(p.nombre || '').trim() && p.rolId && Number(p.precio) > 0);
                const tope = require('../../utils/limites.js').limite(cfg, 'tiendaProductos');
                // Solo al AÑADIR por encima del tope: si bajó de Pro con más, puede seguir guardando (se venden los primeros).
                if (completos.length > tope && completos.length > (cfg.tienda?.productos || []).length) return res.status(402).json({ error: 'Con el plan Free la tienda tiene hasta 3 productos. Con Pro, hasta 25.', codigo: 'pro', tope });
                const r = require('../../utils/tiendaServidor.js').validarProductos(guild, cfg, completos, idioma);
                if (r.error) return res.status(400).json({ error: r.error });
                const err = await errorRolesNuevos(client, req.staff, guild.id, r.productos.map((p) => p.rolId), (cfg.tienda?.productos || []).map((p) => p.rolId));
                if (err) return res.status(403).json({ error: err });
                set['tienda.productos'] = r.productos;
            }
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, config: { activo: !!nueva.tienda?.activo, productos: nueva.tienda?.productos || [] } });
        } catch (e) { console.error('PUT tienda:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    // ============================ COLORES DE NOMBRE (2.5.8) ============================
    // Un mensaje con un botón por color (utils/coloresNombre.js). Guardar no toca Discord; «Publicar» crea y ordena los
    // roles y publica el mensaje. Área «roles».
    const vistaColores = (guild, cfg, idioma) => {
        const CN = require('../../utils/coloresNombre.js');
        const c = cfg.coloresNombre || {};
        const techo = CN.techoDe(guild, cfg);
        const canal = c.canalPublicadoId && c.mensajeId ? guild.channels.cache.get(c.canalPublicadoId) : null;
        return {
            config: {
                activo: !!c.activo, canalId: c.canalId || '', rolRequeridoId: c.rolRequeridoId || '',
                titulo: c.titulo || '', descripcion: c.descripcion || '',
                colores: (c.colores || []).map((x) => ({ id: x.id, nombre: x.nombre, hex: x.hex, rolId: x.rolId || null })),
            },
            paleta: CN.PALETA.map((x) => ({ hex: x.hex, nombre: idioma === 'en' ? x.en : x.es })),
            maximo: CN.MAX_COLORES,
            publicado: canal ? { url: `https://discord.com/channels/${guild.id}/${canal.id}/${c.mensajeId}`, canalId: canal.id, fecha: c.fecha || null } : null,
            // Lo que se ve en Discord no es lo que hay guardado: falta pulsar «Publicar».
            sinPublicar: !!canal && c.hash !== CN.hashDe(c) || (c.sobrantes || []).length > 0 || (!!canal && (c.colores || []).some((x) => !x.rolId)),
            // Cuántos lo llevan (de los miembros que el bot tiene en memoria).
            usos: Object.fromEntries((c.colores || []).map((x) => [x.id, x.rolId ? guild.roles.cache.get(x.rolId)?.members.size || 0 : 0])),
            debajoDe: techo ? { id: techo.id, nombre: techo.name, esSokyo: techo.id === guild.members.me?.roles.highest?.id } : null,
            puedeRoles: !!guild.members.me?.permissions.has('ManageRoles'),
        };
    };
    router.get(ruta('colores'), exigeArea('roles'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg = await cfgDe(guild.id);
            const idioma = String(req.get('x-sokyo-lang') || cfg.idioma || 'es').slice(0, 2);
            res.json(vistaColores(guild, cfg.toObject(), idioma));
        } catch (e) { console.error('GET colores:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.put(ruta('colores'), exigeArea('roles'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const b = req.body || {};
            const cfg = await cfgDe(guild.id);
            const idioma = String(req.get('x-sokyo-lang') || cfg.idioma || 'es').slice(0, 2);
            const set = {};
            if (b.activo !== undefined) set['coloresNombre.activo'] = !!b.activo;
            if (!ponerCanal(set, 'coloresNombre.canalId', guild, b.canalId, res)) return;
            if (b.rolRequeridoId !== undefined) {
                const r = rolDe(guild, b.rolRequeridoId);
                if (r === false) return res.status(400).json({ error: 'Ese rol no existe' });
                set['coloresNombre.rolRequeridoId'] = r;
            }
            if (b.titulo !== undefined) set['coloresNombre.titulo'] = String(b.titulo || '').slice(0, 256);
            if (b.descripcion !== undefined) set['coloresNombre.descripcion'] = String(b.descripcion || '').slice(0, 1000);
            if (b.colores !== undefined) {
                const previos = cfg.coloresNombre?.colores || [];
                const r = require('../../utils/coloresNombre.js').sanearColores(b.colores, previos, idioma);
                if (r.error) return res.status(400).json({ error: r.error });
                set['coloresNombre.colores'] = r.colores;
                // Los roles de los colores quitados se borran al publicar (se suman a los que ya esperaban).
                set['coloresNombre.sobrantes'] = [...new Set([...(cfg.coloresNombre?.sobrantes || []), ...r.sobrantes])];
            }
            const nueva = await guardar(guild.id, set);
            res.json({ success: true, ...vistaColores(guild, nueva.toObject(), idioma) });
        } catch (e) { console.error('PUT colores:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });
    router.post(`${ruta('colores')}/publicar`, exigeArea('roles'), async (req, res) => {
        try {
            const guild = guildDe(req, res); if (!guild) return;
            const cfg0 = await cfgDe(guild.id);
            const idioma = String(req.get('x-sokyo-lang') || cfg0.idioma || 'es').slice(0, 2);
            const r = await require('../../utils/coloresNombre.js').publicar(guild, idioma);
            if (r.error) return res.status(400).json({ error: r.error, codigo: r.codigo });
            const cfg = await cfgDe(guild.id);
            res.json({ success: true, mensajeUrl: r.mensajeUrl, avisos: r.avisos, ...vistaColores(guild, cfg.toObject(), idioma) });
        } catch (e) { console.error('Publicar colores:', e.message); res.status(500).json({ error: 'No se pudo publicar' }); }
    });

    return router;
};
