const express = require('express');
const fs = require('fs');
const path = require('path');
const PerfilUsuario = require('../../models/PerfilUsuario.js');
const ActividadUsuario = require('../../models/ActividadUsuario.js');
const P = require('../../utils/perfilUsuario.js');
const E = require('../../utils/imagenEnlace.js');
const R = require('../../utils/recorteVideo.js');
const { OWNER_IDS } = require('../../utils/propietarios.js');

// Perfil de «Mi cuenta» (2.9.24). Todo va con la sesión de la persona (portalAuth) y SOLO toca su
// propio perfil: el id sale siempre de req.usuario.id, nunca de lo que llegue en la petición.
// Fotos en datos/perfil (fuera de git; PERFIL_DIR para cambiarlo), servidas en /perfil-img.
const CARPETA = path.resolve(process.env.PERFIL_DIR || path.join(__dirname, '..', '..', 'datos', 'perfil'));
const MAX_CARPETA = 800 * 1024 * 1024; // todas las fotos de perfil juntas
const MAX_SERVIDORES = 25;
const MAX_ENLACES_HORA = 30; // intentos de foto desde un enlace por persona
const MAX_DESCARGAS = 3;     // descargas de enlaces a la vez entre todos (cada una hasta 12 MB en memoria)

let tamCarpeta = { t: 0, bytes: 0 };
function tamanoCarpeta() {
    if (Date.now() - tamCarpeta.t < 5 * 60000) return tamCarpeta.bytes;
    let total = 0;
    try { for (const f of fs.readdirSync(CARPETA)) { try { total += fs.statSync(path.join(CARPETA, f)).size; } catch { /* borrado */ } } } catch { /* sin carpeta */ }
    tamCarpeta = { t: Date.now(), bytes: total };
    return total;
}
// Borra una foto vieja de la carpeta (solo un nombre de los nuestros, nunca una ruta con «..»).
function borrarArchivo(url) {
    const m = /^\/perfil-img\/([\w-]+\.(?:gif|webp|png|jpg|mp4|webm))$/.exec(String(url || ''));
    if (!m) return;
    try { const ruta = path.join(CARPETA, m[1]); const t = fs.statSync(ruta).size; fs.unlinkSync(ruta); tamCarpeta.bytes = Math.max(0, tamCarpeta.bytes - t); } catch { /* ya no estaba */ }
}

// Base64 de un dataURL (sin mirar el tipo que dice: se mira por los bytes en revisarImagen).
function bytesDeDataUrl(datos) {
    const m = /^data:[^;,]{0,100};base64,([A-Za-z0-9+/=\s]+)$/.exec(String(datos || ''));
    return m ? Buffer.from(m[1], 'base64') : null;
}

module.exports = ({ portalAuth, client, limiteSubidas = require('../../utils/limiteSubidas.js'), propietarios = OWNER_IDS }) => {
    const router = express.Router({ caseSensitive: true });
    const enCurso = new Set(); // una subida a la vez por persona (cada una abre una imagen en memoria)

    const guild = (id) => (id ? client?.guilds?.cache.get(String(id)) || null : null);
    const miembro = async (g, uid) => (g ? g.members.cache.get(uid) || await g.members.fetch(uid).catch(() => null) : null);
    const icono = (g) => (g.iconURL ? g.iconURL({ size: 64 }) : null);

    // Servidores con Sokyo donde está la persona: los que tienen su actividad u oro, los que ya están
    // en la caché y los suyos. «tuyo»: lo creó o lo administra (ahí añadió o lleva Sokyo).
    async function servidoresDe(uid) {
        const SP = require('../../utils/servidorPortal.js');
        const conDatos = await SP.servidoresDe(client, uid).catch(() => []);
        const ids = new Set(conDatos.map((s) => s.id));
        for (const g of client?.guilds?.cache.values() || []) {
            if (g.ownerId === uid || g.members.cache.has(uid)) ids.add(g.id);
        }
        const lista = [];
        // Solo donde sigue siendo miembro (o es el dueño): quien se fue puede tener aún oro o actividad guardados.
        const miembros = await Promise.all([...ids].map(async (id) => [id, await miembro(guild(id), uid)]));
        for (const [id, m] of miembros) {
            const g = guild(id);
            if (!g) continue;
            if (!m && g.ownerId !== uid) continue;
            const tuyo = g.ownerId === uid || !!m?.permissions?.has?.('ManageGuild');
            lista.push({ id, nombre: g.name, icono: icono(g), miembros: g.memberCount || 0, tuyo, xp: conDatos.find((s) => s.id === id)?.xp || 0 });
        }
        return lista.sort((a, b) => Number(b.tuyo) - Number(a.tuyo) || b.xp - a.xp).slice(0, MAX_SERVIDORES);
    }

    // La cápsula «estoy en…»: el que eligió; si no, donde está en un canal de voz; si no, donde habló por última vez.
    async function servidorActual(uid, perfil, servidores) {
        const valido = new Set(servidores.map((s) => s.id));
        const ficha = (g, extra = {}) => ({ id: g.id, nombre: g.name, icono: icono(g), ...extra });
        if (perfil?.servidorFijo && valido.has(perfil.servidorFijo)) return ficha(guild(perfil.servidorFijo), { fijo: true });
        for (const s of servidores) {
            const v = guild(s.id)?.voiceStates?.cache.get(uid);
            if (v?.channelId) return ficha(guild(s.id), { enVoz: true });
        }
        const ultima = await ActividadUsuario.find({ userId: uid, guildId: { $in: [...valido] } })
            .select('guildId ultimoMensajeFecha').sort({ ultimoMensajeFecha: -1 }).limit(1).lean().catch(() => []);
        const g = guild(ultima[0]?.guildId) || guild(servidores[0]?.id);
        return g ? ficha(g) : null;
    }

    // Todo lo que pinta la web: el perfil guardado, lo de Discord y lo que se calcula (etiquetas, servidores).
    const esOwner = (uid) => propietarios.has(uid);
    async function datosPerfil(req) {
        const uid = req.usuario.id;
        const owner = esOwner(uid);
        const doc = (await PerfilUsuario.findOne({ userId: uid }).lean()) || {};
        const usuario = client?.users?.cache.get(uid) || await client?.users?.fetch?.(uid).catch(() => null);
        const servidores = await servidoresDe(uid);
        const actual = await servidorActual(uid, doc, servidores);
        const gidRoles = doc.roles?.guildId && servidores.some((s) => s.id === doc.roles.guildId) ? doc.roles.guildId : actual?.id || null;
        const roles = P.rolesDeMiembro(await miembro(guild(gidRoles), uid));
        return {
            perfil: {
                avatar: { url: null, x: 50, y: 50, zoom: 1, inicio: null, fin: null, ...(doc.avatar || {}) },
                portada: { url: null, x: 50, y: 50, zoom: 1, inicio: null, fin: null, ...(doc.portada || {}) },
                fondoAvatar: { tipo: 'ninguno', c1: '#9b87e0', c2: '#f9a8d4', ...(doc.fondoAvatar || {}) },
                nombre: { texto: '', fuente: 'normal', tipo: 'solido', c1: '#3d355e', c2: '#9b87e0', ...(doc.nombre || {}) },
                estado: { texto: '', emoji: '', imagen: '', ...(doc.estado || {}) },
                servidorFijo: doc.servidorFijo || null,
                roles: { guildId: doc.roles?.guildId || null, ocultos: doc.roles?.ocultos || [], cambios: doc.roles?.cambios || [] },
                etiquetas: doc.etiquetas || [],
                widgets: doc.widgets ? P.widgetsValidos(doc.widgets, { owner }) : [...P.WIDGETS_DE_FABRICA],
                tutorialVisto: !!doc.tutorialVisto,
            },
            discord: {
                id: uid,
                usuario: usuario?.username || req.usuario.username,
                nombre: usuario?.globalName || usuario?.username || req.usuario.username,
                avatar: usuario?.displayAvatarURL ? usuario.displayAvatarURL({ size: 256 }) : req.usuario.avatar || null,
            },
            servidores: servidores.map(({ xp, ...s }) => s),
            servidorActual: actual,
            rolesServidor: { guildId: gidRoles, nombre: guild(gidRoles)?.name || null, roles },
            etiquetas: P.etiquetasDePerfil({ roles, ocultos: doc.roles?.ocultos, cambios: doc.roles?.cambios, propias: doc.etiquetas }),
            limites: { gif: P.LIMITE_GIF, imagen: P.LIMITE_IMAGEN, video: P.LIMITE_VIDEO, videoOrigen: R.hayFfmpeg() ? P.LIMITE_VIDEO_ORIGEN : P.LIMITE_VIDEO, tramo: R.MAX_TRAMO, recorte: R.hayFfmpeg() },
            widgetsDisponibles: P.widgetsDisponibles({ owner }),
        };
    }

    router.get('/portal/perfil', portalAuth, async (req, res) => {
        try { res.json(await datosPerfil(req)); } catch (e) {
            console.error('portal/perfil:', e);
            res.status(500).json({ error: 'No se pudo cargar tu perfil.' });
        }
    });

    router.put('/portal/perfil', portalAuth, async (req, res) => {
        try {
            const set = P.limpiarCambios(req.body || {}, { owner: esOwner(req.usuario.id) });
            if (Object.keys(set).length) await PerfilUsuario.updateOne({ userId: req.usuario.id }, { $set: set }, { upsert: true });
            res.json(await datosPerfil(req));
        } catch (e) {
            console.error('portal/perfil (guardar):', e);
            res.status(500).json({ error: 'No se pudo guardar tu perfil.' });
        }
    });

    // Guarda una foto ya traída (subida o desde un enlace): tipo real por los bytes, límites de tamaño,
    // fotogramas y lado, los frenos por hora, día y total, y el mismo guardado (GIF, animadas y vídeo tal cual, el resto a WebP).
    // 2.9.31: un vídeo puede llegar más largo (y, con ffmpeg, más pesado) con el `tramo` { inicio, fin } que
    // se quiere: con ffmpeg se corta ese trozo sin recodificar; sin él se guarda entero con su inicio y fin.
    async function guardarFoto(res, uid, tipo, buffer, pedido = null) {
        const r = P.revisarImagen(buffer, tipo, { conTramo: true, maxVideo: R.hayFfmpeg() ? P.LIMITE_VIDEO_ORIGEN : P.LIMITE_VIDEO });
        if (r.error) return res.status(400).json({ error: r.error });
        let lista;
        let tramo = null;
        let apuntada = false;
        if (P.esVideo(r.ext)) {
            // Los frenos, ANTES de cortar (cortar escribe en la carpeta temporal y gasta la Pi).
            const freno = limiteSubidas.permitir(`perfil:${uid}`, Math.min(buffer.length, P.LIMITE_VIDEO));
            if (freno) return res.status(429).json({ error: freno });
            if (tamanoCarpeta() + Math.min(buffer.length, P.LIMITE_VIDEO) > MAX_CARPETA) return res.status(507).json({ error: 'Ahora mismo no se pueden subir más fotos. Prueba más tarde.' });
            apuntada = true;
            tramo = R.tramoValido(pedido, r.segundos) || (r.segundos > P.MAX_SEGUNDOS_VIDEO + 0.5 ? R.tramoValido({ inicio: 0 }, r.segundos) : null);
            if (R.esEntero(tramo, r.segundos)) tramo = null;
            let final = buffer;
            if (tramo && R.hayFfmpeg()) {
                const cortado = await R.recortar(buffer, r.ext, tramo);
                if (cortado) { final = cortado; tramo = tramoTrasCorte(cortado, r.ext, tramo); }
            }
            if (final.length > P.LIMITE_VIDEO) {
                return res.status(400).json({ error: final !== buffer ? 'Con ese tramo, el vídeo sigue pasando de 8 MB. Elige uno más corto.' : 'El vídeo pasa de 8 MB.', codigo: 'videoGrande' });
            }
            lista = { buffer: final, ext: r.ext, animada: true };
        }
        const freno = apuntada ? null : limiteSubidas.permitir(`perfil:${uid}`, buffer.length);
        if (freno) return res.status(429).json({ error: freno });
        if (!apuntada && tamanoCarpeta() + buffer.length > MAX_CARPETA) return res.status(507).json({ error: 'Ahora mismo no se pueden subir más fotos. Prueba más tarde.' });
        if (!lista) lista = await P.prepararImagen(buffer, tipo);
        if (lista.error) return res.status(400).json({ error: lista.error });
        const url = guardarArchivo(uid, tipo, lista);
        const antes = await PerfilUsuario.findOneAndUpdate({ userId: uid }, { $set: { [`${tipo}.url`]: url, [`${tipo}.x`]: 50, [`${tipo}.y`]: 50, [`${tipo}.zoom`]: 1, [`${tipo}.inicio`]: tramo?.inicio ?? null, [`${tipo}.fin`]: tramo?.fin ?? null } }, { upsert: true }).lean();
        if (antes?.[tipo]?.url && antes[tipo].url !== url) borrarArchivo(antes[tipo].url);
        return res.json({ url, animada: !!lista.animada, video: P.esVideo(lista.ext), inicio: tramo?.inicio ?? null, fin: tramo?.fin ?? null });
    }
    function guardarArchivo(uid, tipo, lista) {
        fs.mkdirSync(CARPETA, { recursive: true });
        const archivo = `${uid}-${tipo}-${Date.now()}.${lista.ext}`;
        fs.writeFileSync(path.join(CARPETA, archivo), lista.buffer);
        tamCarpeta.bytes += lista.buffer.length;
        return `/perfil-img/${archivo}`;
    }
    // Sin recodificar, el corte empieza en el fotograma clave de antes del inicio pedido: lo que sobra
    // delante (hasta unos segundos) se salta al reproducir, con el inicio y fin del archivo cortado.
    function tramoTrasCorte(cortado, ext, tramo) {
        const d = P.duracionVideo(cortado, ext);
        const sobra = d ? d - (tramo.fin - tramo.inicio) : 0;
        return sobra > 0.4 ? { inicio: Math.round(sobra * 100) / 100, fin: Math.round(d * 100) / 100 } : null;
    }
    // Tramo pedido en la petición ({ inicio, fin } en el cuerpo o en la dirección). null si no viene.
    const tramoPedido = (o) => (o && (o.inicio !== undefined || o.fin !== undefined) ? { inicio: o.inicio, fin: o.fin } : null);

    // Foto de perfil o portada: { tipo: 'avatar' | 'portada', datos: dataURL }. Se guarda al momento.
    router.post('/portal/perfil/imagen', portalAuth, async (req, res) => {
        const uid = req.usuario.id;
        const tipo = req.body?.tipo;
        if (!P.esTipoFoto(tipo)) return res.status(400).json({ error: 'Tipo de foto no válido.' });
        if (enCurso.has(uid)) return res.status(429).json({ error: 'Ya se está subiendo una foto. Espera un momento.' });
        enCurso.add(uid);
        try {
            await guardarFoto(res, uid, tipo, bytesDeDataUrl(req.body?.datos), tramoPedido(req.body));
        } catch (e) {
            console.error('portal/perfil/imagen:', e);
            res.status(500).json({ error: 'No se pudo subir la foto.' });
        } finally {
            enCurso.delete(uid);
        }
    });

    // 2.9.31: vídeo en crudo (sin base64), para poder subir uno más pesado y quedarse con un tramo.
    // ?tipo=avatar|portada&inicio=…&fin=… y el archivo tal cual en el cuerpo (30 MB como mucho).
    // El cuerpo se lee solo después de comprobar quién es, que no tiene otra subida a medias y lo que
    // dice que pesa: 30 MB si el servidor puede recortar, 8 MB si no (se guardaría entero).
    const lectorGrande = express.raw({ type: () => true, limit: P.LIMITE_VIDEO_ORIGEN + 1024 });
    const lectorNormal = express.raw({ type: () => true, limit: P.LIMITE_VIDEO + 1024 });
    const antesDeLeer = (req, res, next) => {
        const uid = req.usuario.id;
        if (!P.esTipoFoto(req.query?.tipo)) return res.status(400).json({ error: 'Tipo de foto no válido.' });
        const max = R.hayFfmpeg() ? P.LIMITE_VIDEO_ORIGEN : P.LIMITE_VIDEO;
        if (Number(req.get('content-length')) > max + 1024) return res.status(413).json({ error: max > P.LIMITE_VIDEO ? 'El vídeo pasa de 30 MB.' : 'El vídeo pasa de 8 MB.', codigo: 'videoGrande' });
        if (enCurso.has(uid)) return res.status(429).json({ error: 'Ya se está subiendo una foto. Espera un momento.' });
        enCurso.add(uid);
        res.on('close', () => enCurso.delete(uid));
        (max > P.LIMITE_VIDEO ? lectorGrande : lectorNormal)(req, res, (err) => {
            if (err) return res.status(err.status === 413 ? 413 : 400).json({ error: err.status === 413 ? (max > P.LIMITE_VIDEO ? 'El vídeo pasa de 30 MB.' : 'El vídeo pasa de 8 MB.') : 'No ha llegado ningún vídeo.', codigo: err.status === 413 ? 'videoGrande' : undefined });
            next();
        });
    };
    router.post('/portal/perfil/video', portalAuth, antesDeLeer, async (req, res) => {
        if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'No ha llegado ningún vídeo.' });
        if (!P.esVideo(P.tipoArchivo(req.body))) return res.status(400).json({ error: 'Ese archivo no es un vídeo MP4 o WebM.' });
        try {
            await guardarFoto(res, req.usuario.id, req.query.tipo, req.body, tramoPedido(req.query));
        } catch (e) {
            console.error('portal/perfil/video:', e);
            res.status(500).json({ error: 'No se pudo subir el vídeo.' });
        }
    });

    // 2.9.31: cambiar el tramo de un vídeo ya guardado { tipo, inicio, fin }. Con ffmpeg se corta el
    // archivo (pesa menos y el tramo pasa a ser el vídeo entero); sin él se apuntan inicio y fin.
    router.post('/portal/perfil/tramo', portalAuth, async (req, res) => {
        const uid = req.usuario.id;
        const tipo = req.body?.tipo;
        if (!P.esTipoFoto(tipo)) return res.status(400).json({ error: 'Tipo de foto no válido.' });
        if (enCurso.has(uid)) return res.status(429).json({ error: 'Ya se está subiendo una foto. Espera un momento.' });
        enCurso.add(uid);
        try {
            const doc = await PerfilUsuario.findOne({ userId: uid }).lean();
            const m = /^\/perfil-img\/([\w-]+\.(mp4|webm))$/.exec(String(doc?.[tipo]?.url || ''));
            if (!m) return res.status(400).json({ error: 'Esa foto no es un vídeo.' });
            let buffer;
            try { buffer = fs.readFileSync(path.join(CARPETA, m[1])); } catch { return res.status(404).json({ error: 'No se ha encontrado el vídeo. Vuelve a subirlo.' }); }
            const dur = P.duracionVideo(buffer, m[2]);
            let tramo = R.tramoValido(tramoPedido(req.body), dur);
            if (!tramo && !(dur <= P.MAX_SEGUNDOS_VIDEO + 0.5)) return res.status(400).json({ error: 'Elige un tramo de 15 segundos como mucho.' });
            if (R.esEntero(tramo, dur)) tramo = null;
            let url = doc[tipo].url;
            if (tramo && R.hayFfmpeg()) {
                // Cortar gasta: cuenta como una subida más (20 por hora).
                const freno = limiteSubidas.permitir(`perfil:${uid}`, 0);
                if (freno) return res.status(429).json({ error: freno });
                const cortado = await R.recortar(buffer, m[2], tramo);
                if (cortado) {
                    url = guardarArchivo(uid, tipo, { buffer: cortado, ext: m[2] });
                    tramo = tramoTrasCorte(cortado, m[2], tramo);
                }
            }
            const set = { [`${tipo}.inicio`]: tramo?.inicio ?? null, [`${tipo}.fin`]: tramo?.fin ?? null };
            if (url !== doc[tipo].url) set[`${tipo}.url`] = url;
            // Solo si sigue siendo el mismo vídeo (otra pestaña pudo cambiarlo mientras tanto).
            const hecho = await PerfilUsuario.updateOne({ userId: uid, [`${tipo}.url`]: doc[tipo].url }, { $set: set });
            if (!hecho.matchedCount) { if (url !== doc[tipo].url) borrarArchivo(url); return res.status(409).json({ error: 'La foto ha cambiado. Vuelve a abrir el editor.' }); }
            if (url !== doc[tipo].url) borrarArchivo(doc[tipo].url);
            res.json({ url, inicio: tramo?.inicio ?? null, fin: tramo?.fin ?? null });
        } catch (e) {
            console.error('portal/perfil/tramo:', e);
            res.status(500).json({ error: 'No se pudo guardar el tramo.' });
        } finally {
            enCurso.delete(uid);
        }
    });

    // 2.9.29: la misma foto, pero desde un enlace { tipo, url } (p. ej. un GIF de Pinterest que se baja
    // como JPG). La descarga va por utils/imagenEnlace.js (solo https y a internet, 10 s, 8 MB).
    const intentosEnlace = new Map(); // uid → [ms…]: cada intento descarga algo aunque luego no valga
    let descargando = 0;
    router.post('/portal/perfil/imagen-enlace', portalAuth, async (req, res) => {
        const uid = req.usuario.id;
        const tipo = req.body?.tipo;
        if (!P.esTipoFoto(tipo)) return res.status(400).json({ error: 'Tipo de foto no válido.' });
        if (typeof req.body?.url !== 'string') return res.status(400).json({ error: E.ERRORES.noEnlace, codigo: 'noEnlace' });
        if (enCurso.has(uid)) return res.status(429).json({ error: 'Ya se está subiendo una foto. Espera un momento.' });
        if (descargando >= MAX_DESCARGAS) return res.status(429).json({ error: 'Ahora mismo hay mucha gente subiendo fotos. Prueba en un momento.', codigo: 'ocupado' });
        const ahora = Date.now();
        const intentos = (intentosEnlace.get(uid) || []).filter((t) => ahora - t < 3600000);
        if (intentos.length >= MAX_ENLACES_HORA) return res.status(429).json({ error: 'Has probado muchos enlaces seguidos. Espera un rato.', codigo: 'muchos' });
        intentos.push(ahora);
        intentosEnlace.set(uid, intentos);
        if (intentosEnlace.size > 5000) intentosEnlace.delete(intentosEnlace.keys().next().value);
        enCurso.add(uid);
        descargando++;
        try {
            const r = await E.imagenDeEnlace(req.body.url);
            if (r.error) return res.status(400).json({ error: r.error, codigo: r.codigo });
            await guardarFoto(res, uid, tipo, r.buffer, tramoPedido(req.body));
        } catch (e) {
            console.error('portal/perfil/imagen-enlace:', e);
            res.status(500).json({ error: 'No se pudo subir la foto.' });
        } finally {
            enCurso.delete(uid);
            descargando--;
        }
    });

    // Quitar la foto: la de perfil vuelve a la de Discord y la portada al morado de fábrica.
    router.delete('/portal/perfil/imagen/:tipo', portalAuth, async (req, res) => {
        try {
            const tipo = req.params.tipo;
            if (!P.esTipoFoto(tipo)) return res.status(400).json({ error: 'Tipo de foto no válido.' });
            const antes = await PerfilUsuario.findOneAndUpdate({ userId: req.usuario.id }, { $set: { [`${tipo}.url`]: null } }).lean();
            if (antes?.[tipo]?.url) borrarArchivo(antes[tipo].url);
            res.json({ ok: true });
        } catch (e) {
            console.error('portal/perfil/imagen (quitar):', e);
            res.status(500).json({ error: 'No se pudo quitar la foto.' });
        }
    });

    // Emojis y stickers de sus servidores, para la burbuja de estado.
    router.get('/portal/perfil/emojis', portalAuth, async (req, res) => {
        try {
            const servidores = (await servidoresDe(req.usuario.id)).slice(0, 10);
            res.json(servidores.map((s) => {
                const g = guild(s.id);
                const emojis = [...(g.emojis?.cache.values() || [])].filter((e) => e.available !== false).slice(0, 60)
                    .map((e) => ({ nombre: e.name, url: `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? 'gif' : 'png'}?size=64` }));
                // Los stickers Lottie (formato 3) no son imágenes: fuera.
                const stickers = [...(g.stickers?.cache.values() || [])].filter((x) => x.format !== 3).slice(0, 30)
                    .map((x) => ({ nombre: x.name, url: `https://media.discordapp.net/stickers/${x.id}.${x.format === 4 ? 'gif' : 'png'}?size=160` }));
                return { id: s.id, nombre: s.nombre, emojis, stickers };
            }).filter((s) => s.emojis.length || s.stickers.length));
        } catch (e) {
            console.error('portal/perfil/emojis:', e);
            res.status(500).json({ error: 'No se pudieron cargar los emojis.' });
        }
    });

    // Widgets «Mis cartas» y «Mis mascotas»: lo que tiene en cada servidor (solo leer).
    async function coleccion(req, res, campo) {
        try {
            const K = require('../../utils/cofresNucleo.js');
            const ColeccionMascotas = require('../../models/ColeccionMascotas.js');
            const en = req.get('X-Sokyo-Lang') === 'en';
            const servidores = await servidoresDe(req.usuario.id);
            const cols = await ColeccionMascotas.find({ userId: req.usuario.id, guildId: { $in: servidores.map((s) => s.id) } }).select(`guildId ${campo}`).lean();
            const porServidor = new Map(cols.map((c) => [c.guildId, c[campo] || []]));
            res.json(servidores.filter((s) => (porServidor.get(s.id) || []).length).map((s) => ({
                id: s.id, nombre: s.nombre, icono: s.icono,
                lista: porServidor.get(s.id)
                    .map((x) => { const d = K.def(x.id); const r = K.RAREZAS[d.rareza] || K.RAREZAS.comun; return { id: x.id, nombre: x.apodo || (en ? d.en : d.es), serie: d.serie || '', imagen: d.imagen || null, emoji: d.emoji || '', estrellas: x.estrellas || 1, rareza: en ? r.en : r.es, color: r.color, orden: r.orden }; })
                    .sort((a, b) => b.orden - a.orden || b.estrellas - a.estrellas).slice(0, 200),
            })));
        } catch (e) {
            console.error(`portal/${campo}:`, e);
            res.status(500).json({ error: 'No se pudo cargar tu colección.' });
        }
    }
    router.get('/portal/cartas', portalAuth, (req, res) => coleccion(req, res, 'cartas'));
    // «Mis mascotas» solo para los propietarios del bot (la web las quitó para los demás).
    router.get('/portal/mascotas', portalAuth, (req, res) => (esOwner(req.usuario.id) ? coleccion(req, res, 'mascotas') : res.status(403).json({ error: 'Esto no está disponible.' })));

    return router;
};

module.exports.CARPETA = CARPETA;
module.exports.bytesDeDataUrl = bytesDeDataUrl;
