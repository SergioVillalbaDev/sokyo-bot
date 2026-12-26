// Rutas de «que se entienda todo» (1.34.0), todas sacadas del catálogo de funciones (utils/catalogo.js):
//   GET  /api/catalogo?guildId=          → las funciones con su zona, si están encendidas aquí, sus comandos en el idioma
//                                           del panel, su sección y su guía. Lo usa la cabecera de cada sección.
//   GET  /api/config/:guildId/economia   → resumen de juegos y economía (sin área, como las secciones de juegos).
//   GET  /api/config/:guildId/uso        → qué se usa, qué no, errores y dónde se para la gente (área datos).
//   GET/POST /api/config/:guildId/economia/oro → saldo de un miembro y «Dar o quitar oro» (área comunidad, 2.9.11).
//   GET/POST /api/config/:guildId/guia   → el canal «📖 Cómo funciona» (área config).
const express = require('express');
const C = require('../../utils/catalogo.js');

module.exports = function rutasExperiencia({ client, exigeArea, idiomaPanel }) {
    const router = express.Router({ caseSensitive: true }); // distingue mayúsculas: «/CONFIG/…» no es «/config/…» (CAL-0002)
    const cfgDe = (guildId) => require('../../models/ServidorConfig.js').findOne({ guildId }).lean();
    const dias = (n) => [...Array(n)].map((_, i) => new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));

    router.get('/catalogo', async (req, res) => {
        try {
            const guildId = String(req.query.guildId || '');
            if (guildId && req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(guildId)) return res.status(403).json({ error: 'Sin acceso a ese servidor' });
            const cfg = guildId ? await cfgDe(guildId) || { guildId } : null;
            const idioma = idiomaPanel(req, cfg);
            const A = require('../../utils/ayuda.js');
            const ayudaWeb = require('../../utils/ayudaWeb.js');
            res.json({
                zonas: Object.fromEntries(Object.entries(C.ZONAS).map(([id, z]) => [id, { emoji: z.emoji, nombre: idioma === 'es' ? z.es : z.en, color: z.color }])),
                modulos: C.MODULOS.map((m) => ({
                    id: m.id, emoji: m.emoji, zona: m.zona, tab: m.tab, nombre: idioma === 'es' ? m.es : m.en,
                    frase: idioma === 'es' ? m.frase.es : m.frase.en, pasos: idioma === 'es' ? m.pasos.es : m.pasos.en,
                    comandos: A.comandosDe(m, idioma, guildId || null).map((x) => x.replace(/`/g, '')),
                    activo: cfg ? m.activo(cfg) : null, pausada: cfg ? (m.activoBase(cfg) && !m.activo(cfg)) : false, guia: ayudaWeb.enlace(m.id, idioma) || `/ayuda/${m.id}${idioma === 'en' ? '?lang=en' : ''}`,
                })),
            });
        } catch (e) { console.error('Catálogo:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // Sin área (como las secciones de juegos): basta con tener acceso al servidor (lo comprueba el middleware de /api).
    router.get('/config/:guildId/economia', async (req, res) => {
        try {
            const guildId = req.params.guildId;
            const Monedero = require('../../models/Monedero.js');
            const JugadaCasino = require('../../models/JugadaCasino.js');
            const AperturaCofre = require('../../models/AperturaCofre.js');
            const desde = new Date(Date.now() - 7 * 86400000);
            const [total, top, casino, cofres, porJuego] = await Promise.all([
                Monedero.aggregate([{ $match: { guildId } }, { $group: { _id: null, oro: { $sum: '$balance' }, personas: { $sum: { $cond: [{ $gt: ['$balance', 0] }, 1, 0] } } } }]),
                Monedero.find({ guildId, balance: { $gt: 0 } }).sort({ balance: -1 }).limit(5).select('discordId balance').lean(),
                JugadaCasino.aggregate([{ $match: { guildId, fecha: { $gte: desde }, estado: 'hecha' } }, { $group: { _id: null, apostado: { $sum: '$apuesta' }, pagado: { $sum: '$premio' }, jugadas: { $sum: 1 }, jugadores: { $addToSet: '$userId' } } }]),
                AperturaCofre.countDocuments({ guildId, fecha: { $gte: desde } }).catch(() => 0),
                JugadaCasino.aggregate([{ $match: { guildId, fecha: { $gte: desde }, estado: 'hecha' } }, { $group: { _id: '$juego', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 6 }]),
            ]);
            const guild = client.guilds.cache.get(guildId);
            const nombre = async (id) => (guild ? (await guild.members.fetch(id).catch(() => null))?.displayName : null) || '…';
            const c = casino[0] || {};
            res.json({
                oro: total[0]?.oro || 0, conOro: total[0]?.personas || 0,
                top: await Promise.all(top.map(async (x) => ({ nombre: await nombre(x.discordId), oro: x.balance }))),
                casino: { apostado: c.apostado || 0, pagado: c.pagado || 0, casa: (c.apostado || 0) - (c.pagado || 0), jugadas: c.jugadas || 0, jugadores: (c.jugadores || []).length },
                cofres7d: cofres, juegos: porJuego.map((j) => ({ juego: j._id, n: j.n })),
            });
        } catch (e) { console.error('Economía:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    // 2.9.11: «Dar o quitar oro» a un miembro (utils/oroStaff.js). Área comunidad (también en utils/areasRutas.js)
    // y función «economia» (utils/funciones.js: si está en pausa, el middleware da 423 antes de llegar aquí).
    const OS = require('../../utils/oroStaff.js');
    router.get('/config/:guildId/economia/oro', exigeArea('comunidad'), async (req, res) => {
        try {
            const guildId = req.params.guildId;
            const userId = String(req.query.userId || '');
            if (!/^\d{17,20}$/.test(userId)) return res.status(400).json({ error: 'Elige a un miembro' });
            const u = await require('../../utils/economia.js').en(guildId).obtenerUsuario(userId);
            res.json({ balance: u?.balance || 0, maxVez: OS.MAX_VEZ, ...OS.freno(guildId) });
        } catch (e) { console.error('GET economia/oro:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });
    router.post('/config/:guildId/economia/oro', exigeArea('comunidad'), async (req, res) => {
        try {
            const guildId = req.params.guildId;
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const cfg = await cfgDe(guildId) || { guildId };
            const idioma = idiomaPanel(req, cfg);
            const tx = (es, en) => (idioma === 'es' ? es : en);
            const r = await OS.aplicar({ client, guild, cfg, staff: req.staff, cuerpo: req.body || {} });
            if (!r.ok) {
                const n = (x) => require('../../utils/numeros.js').cifra(x, idioma);
                const ERRORES = {
                    miembro: [404, tx('No encuentro a ese miembro en el servidor.', 'That member is not in the server.')],
                    propio: [403, tx('No puedes cambiarte el oro a ti mismo: pídeselo a otra persona del staff.', 'You can’t change your own gold: ask someone else on the staff.')],
                    tipo: [400, tx('Elige si quieres dar o quitar oro.', 'Choose whether to give or take gold.')],
                    cantidad: [400, tx(`La cantidad tiene que ser un número entero entre 1 y ${n(OS.MAX_VEZ)}.`, `The amount must be a whole number between 1 and ${n(OS.MAX_VEZ)}.`)],
                    freno: [429, tx(`Ya se han hecho ${OS.MAX_HORA} cambios de oro en la última hora. Podrás hacer otro en ${r.esperaMin} min.`, `${OS.MAX_HORA} gold changes were already made in the last hour. You can make another one in ${r.esperaMin} min.`)],
                };
                const [estado, error] = ERRORES[r.codigo] || [400, tx('No se pudo cambiar el oro.', 'Could not change the gold.')];
                return res.status(estado).json({ error, codigo: r.codigo, esperaMin: r.esperaMin });
            }
            res.json({ success: true, ...r });
        } catch (e) { console.error('POST economia/oro:', e.message); res.status(500).json({ error: 'No se pudo cambiar el oro' }); }
    });

    router.get('/config/:guildId/uso', exigeArea('datos'), async (req, res) => {
        try {
            const guildId = req.params.guildId;
            const UsoFuncion = require('../../models/UsoFuncion.js');
            const ultimos = dias(30);
            const filas = await UsoFuncion.aggregate([{ $match: { guildId, dia: { $in: ultimos } } }, { $group: { _id: '$clave', n: { $sum: '$n' } } }]);
            const de = (pre) => filas.filter((f) => f._id.startsWith(pre)).map((f) => ({ clave: f._id.slice(pre.length), n: f.n })).sort((a, b) => b.n - a.n);
            const cfg = await cfgDe(guildId) || {};
            const usados = new Map(de('mod:').map((x) => [x.clave, x.n]));
            // «/jugar cofre …» se apunta como «games chest …»: en las puertas, el módulo es el de la parte (2.ª palabra).
            const P = require('../../utils/puertas.js');
            const puertaEn = new Map(Object.keys(P.PUERTAS).map((p) => [P.PUERTAS[p].en, p]));
            const moduloDe = (clave) => {
                const [primera, segunda] = clave.split(' ');
                if (!puertaEn.has(primera)) return C.moduloDeComando(primera);
                return P.partesDe(puertaEn.get(primera)).find((x) => x.nombre === segunda)?.modulo || null;
            };
            for (const x of de('cmd:')) { const m = moduloDe(x.clave); if (m) usados.set(m.id, (usados.get(m.id) || 0) + x.n); }
            // CAL-0105: el comando se apunta con su nombre interno en inglés («pet feed»); el panel lo enseña como lo ve
            // la gente en Discord en el idioma del panel (p. ej. «jugar cofre abrir»).
            const en = req.get('x-sokyo-lang') === 'en';
            const nombreComando = (clave) => {
                const [primera, ...resto] = clave.split(' ');
                if (puertaEn.has(primera)) {
                    const puerta = puertaEn.get(primera);
                    const parte = P.partesDe(puerta).find((x) => x.nombre === resto[0]);
                    return `/${en ? primera : P.PUERTAS[puerta].es}${parte ? ` ${en ? parte.nombre : parte.es}` : ''}${resto.slice(1).length ? ` ${resto.slice(1).join(' ')}` : ''}`;
                }
                const j = P.comandos().get(primera)?.data?.toJSON?.();
                if (!j) return `/${clave}`;
                const loc = (o) => (en ? o.name : o.name_localizations?.['es-ES'] || o.name);
                const partes = [loc(j)];
                let opciones = j.options || [];
                for (const r of resto) {
                    const sub = opciones.find((o) => o.name === r);
                    partes.push(sub ? loc(sub) : r);
                    opciones = sub?.options || [];
                }
                return `/${partes.join(' ')}`;
            };
            const ComentarioAyuda = require('../../models/ComentarioAyuda.js');
            res.json({
                comandos: de('cmd:').slice(0, 15).map((x) => ({ ...x, nombre: nombreComando(x.clave) })),
                modulos: C.activos(cfg).filter((m) => m.zona !== 'staff' && m.zona !== 'basico').map((m) => ({ id: m.id, emoji: m.emoji, nombre: req.get('x-sokyo-lang') === 'en' ? m.en : m.es, n: usados.get(m.id) || 0 })).sort((a, b) => a.n - b.n),
                menu: de('menu:'), pasos: de('paso:'),
                comentarios: (await ComentarioAyuda.find({ guildId }).sort({ fecha: -1 }).limit(20).lean()).map((c) => ({ tema: c.tema, texto: c.texto, fecha: c.fecha })),
            });
        } catch (e) { console.error('Uso:', e.message); res.status(500).json({ error: 'Fallo interno' }); }
    });

    router.get('/config/:guildId/guia', exigeArea('config'), async (req, res) => {
        const cfg = await cfgDe(req.params.guildId) || {};
        res.json({ activo: !!cfg.guiaCanal?.activo, canalId: cfg.guiaCanal?.canalId || null, mensajes: (cfg.guiaCanal?.mensajeIds || []).length });
    });
    router.post('/config/:guildId/guia', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'El bot no está en ese servidor' });
            const canalId = req.body?.canalId || null;
            if (!canalId) {
                await require('../../models/ServidorConfig.js').updateOne({ guildId: guild.id }, { $set: { 'guiaCanal.activo': false } });
                return res.json({ success: true, activo: false });
            }
            const r = await require('../../utils/guiaServidor.js').activar(guild, String(canalId));
            if (r.error) return res.status(400).json({ error: r.error });
            res.json({ success: true, activo: true });
        } catch (e) { console.error('Guía:', e.message); res.status(500).json({ error: 'No se pudo guardar' }); }
    });

    return router;
};
