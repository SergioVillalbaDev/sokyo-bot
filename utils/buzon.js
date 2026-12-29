// Buzón de los propietarios (2.9.16). Lo que un propietario del bot (utils/propietarios.js) le escribe al bot por
// privado se guarda para Claude (el asistente que programa Sokyo), que no lee Discord: lo lee y contesta por la API
// (/api/soporte/buzon, api/routes/buzon.js) con la clave de soporte, o con scripts/buzon.js.
// - Los adjuntos se copian al disco al llegar (los enlaces de Discord caducan) en datos/buzon/<id>, fuera de git.
// - La Pi va justa de disco: hasta 50 MB por archivo y 500 MB en total. Si no caben, se borran los adjuntos más antiguos
//   YA LEÍDOS; los leídos se borran del disco a los 3 días (el texto y los datos del mensaje se quedan). Lo pendiente
//   nunca se borra; si aun así no cabe, no se guarda, se apunta el motivo y se le pide que lo mande más corto.
// - Enlaces y embeds (GIFs de Tenor o Giphy): se guardan sus URLs y, si hay archivo directo, se descarga como un adjunto.
// - Los comandos conocidos («!algo») no se guardan: siguen yendo a su comando.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { OWNER_IDS } = require('./propietarios.js');

const CARPETA = path.resolve(process.env.BUZON_DIR || path.join(__dirname, '..', 'datos', 'buzon'));
const MAX_ARCHIVO = 50 * 1024 * 1024;
const MAX_TOTAL = 500 * 1024 * 1024;
const DIAS_LEIDOS = 3;
const MAX_DISCORD = 2000;
const AVISO_RECIBIDO = 'Recibido. Claude lo revisa en unos minutos y te contesta por aquí.';
const AVISO_GRANDE = 'Ese archivo es muy grande; mándalo más corto.';
const REACCION = '📥';

let modelo = null; // se puede cambiar en los tests
const Modelo = () => modelo || (modelo = require('../models/BuzonPropietario.js'));
const usarModelo = (m) => { modelo = m; };

const esPropietario = (id) => OWNER_IDS.has(String(id || ''));
const ID_ARCHIVO = /^[a-f0-9]{32}$/;

// ¿Empieza por un comando que existe («!ayuda», «!play …»)? Esos no van al buzón.
function esComandoConocido(texto, client, prefijo = '!') {
    if (!texto || !texto.startsWith(prefijo)) return false;
    const nombre = (texto.slice(prefijo.length).trim().split(/\s+/)[0] || '').toLowerCase();
    if (!nombre || !client?.commands) return false;
    return client.commands.has(nombre) || [...client.commands.values()].some((c) => Array.isArray(c.aliases) && c.aliases.includes(nombre));
}

// ¿Este mensaje va al buzón? Solo por privado, de un propietario y que no sea un comando conocido.
function esParaBuzon(message, client) {
    if (!message || message.guild || message.guildId) return false;
    if (!message.author || message.author.bot || !esPropietario(message.author.id)) return false;
    return !esComandoConocido(message.content || '', client);
}

// Ruta del archivo de un adjunto, sin poder salir de la carpeta (null si el id no vale).
function rutaArchivo(id, carpeta = CARPETA) {
    if (typeof id !== 'string' || !ID_ARCHIVO.test(id)) return null;
    const base = path.resolve(carpeta);
    const ruta = path.resolve(base, id);
    if (path.dirname(ruta) !== base || !ruta.startsWith(base + path.sep)) return null;
    return ruta;
}

// Parte un texto en trozos de menos de 2.000 caracteres (por saltos de línea, luego espacios, si se puede).
function partes(texto, max = MAX_DISCORD - 10) {
    const s = String(texto || '').trim();
    if (!s) return [];
    const out = [];
    let resto = s;
    while (resto.length > max) {
        let corte = resto.lastIndexOf('\n', max);
        if (corte < max * 0.5) corte = resto.lastIndexOf(' ', max);
        if (corte < max * 0.5) corte = max;
        // No partir un emoji ni una letra de dos mitades (pares sustitutos).
        const c = resto.charCodeAt(corte - 1);
        if (corte === max && c >= 0xd800 && c <= 0xdbff) corte -= 1;
        out.push(resto.slice(0, corte).trimEnd());
        resto = resto.slice(corte).replace(/^\s+/, '');
    }
    if (resto) out.push(resto);
    return out.filter(Boolean);
}

// --- Disco ---
function usoDisco(carpeta = CARPETA) {
    try {
        return fs.readdirSync(carpeta).reduce((n, f) => {
            try { return n + fs.statSync(path.join(carpeta, f)).size; } catch { return n; }
        }, 0);
    } catch { return 0; }
}

async function borrarArchivosDe(doc, motivo) {
    let liberado = 0;
    for (const a of doc.adjuntos || []) {
        if (!a.guardado) continue;
        const ruta = rutaArchivo(a.id);
        if (ruta) { try { liberado += fs.statSync(ruta).size; fs.unlinkSync(ruta); } catch { /* ya no estaba */ } }
    }
    await Modelo().updateOne({ _id: doc._id }, { $set: { 'adjuntos.$[a].guardado': false, 'adjuntos.$[a].motivo': motivo } }, { arrayFilters: [{ 'a.guardado': true }] });
    return liberado;
}

// Archivos de la carpeta que ningún mensaje tiene guardados (un fallo a mitad, un «.parcial» de un corte), de más de 1 hora.
async function borrarHuerfanos() {
    let archivos;
    try { archivos = fs.readdirSync(CARPETA); } catch { return; }
    const hace = Date.now() - 3600 * 1000;
    const viejos = archivos.filter((f) => { try { return fs.statSync(path.join(CARPETA, f)).mtimeMs < hace; } catch { return false; } });
    if (!viejos.length) return;
    const ids = viejos.map((f) => f.replace(/\.parcial$/, '')).filter((f) => ID_ARCHIVO.test(f));
    const usados = new Set((await Modelo().find({ adjuntos: { $elemMatch: { id: { $in: ids }, guardado: true } } }).select('adjuntos').lean())
        .flatMap((d) => d.adjuntos.filter((x) => x.guardado).map((x) => x.id)));
    for (const f of viejos) {
        if (!f.endsWith('.parcial') && usados.has(f)) continue;
        try { fs.unlinkSync(path.join(CARPETA, f)); } catch { /* nada */ }
    }
}

// Borra los adjuntos leídos de más de 3 días y, si hace falta sitio (`necesito` bytes), los leídos más antiguos.
async function limpiar({ necesito = 0 } = {}) {
    const M = Modelo();
    const viejos = await M.find({ leido: true, leidoEn: { $lt: new Date(Date.now() - DIAS_LEIDOS * 86400000) }, 'adjuntos.guardado': true }).select('adjuntos').lean();
    for (const d of viejos) await borrarArchivosDe(d, 'limpieza');
    await borrarHuerfanos();
    let uso = usoDisco();
    if (uso + necesito <= MAX_TOTAL) return { uso };
    const leidos = await M.find({ leido: true, 'adjuntos.guardado': true }).sort({ fecha: 1 }).select('adjuntos').lean();
    for (const d of leidos) {
        if (uso + necesito <= MAX_TOTAL) break;
        uso -= await borrarArchivosDe(d, 'sin_espacio');
    }
    return { uso: usoDisco() };
}

let temporizador = null;
function programarLimpieza() {
    if (temporizador) return;
    const pasar = () => require('./config.js').esperarMongo().then(() => limpiar()).catch((e) => console.warn('📥 Buzón: limpieza:', e.message));
    setTimeout(pasar, 60000).unref?.();
    temporizador = setInterval(pasar, 6 * 3600 * 1000);
    temporizador.unref?.();
}

// Descarga un adjunto de Discord a datos/buzon/<id>, con tope de tamaño (también si Discord dice otro tamaño).
async function descargar(url, ruta, { fetchImpl = fetch, max = MAX_ARCHIVO, redirect = 'follow' } = {}) {
    const r = await fetchImpl(url, { redirect, signal: AbortSignal.timeout(5 * 60 * 1000) }); // también corta si se queda a medias
    if (!r.ok || !r.body) throw new Error(`Respondió ${r.status}`);
    const tmp = `${ruta}.parcial`;
    const fd = fs.openSync(tmp, 'w');
    let total = 0;
    try {
        for await (const trozo of r.body) {
            total += trozo.length;
            if (total > max) throw new Error('grande');
            fs.writeSync(fd, trozo);
        }
    } catch (e) {
        fs.closeSync(fd);
        try { fs.unlinkSync(tmp); } catch { /* nada */ }
        throw e;
    }
    fs.closeSync(fd);
    fs.renameSync(tmp, ruta);
    return total;
}

async function guardarAdjunto(adj, opciones) {
    const a = {
        id: crypto.randomBytes(16).toString('hex'),
        nombre: String(adj.name || 'archivo').slice(0, 200),
        tipo: String(adj.contentType || 'application/octet-stream').slice(0, 120),
        tamano: Number(adj.size) || 0, guardado: false, motivo: null,
    };
    if (a.tamano > MAX_ARCHIVO) { a.motivo = 'grande'; return a; }
    try {
        fs.mkdirSync(CARPETA, { recursive: true });
        const { uso } = await limpiar({ necesito: a.tamano });
        if (uso + a.tamano > MAX_TOTAL) { a.motivo = 'sin_espacio'; return a; }
        a.tamano = await descargar(adj.url, rutaArchivo(a.id), { ...opciones, ...(adj.redirect ? { redirect: adj.redirect } : {}) });
        a.guardado = true;
        // Si no se sabía su tamaño (GIF de Tenor o Giphy) y al final no cabe, fuera.
        if (usoDisco() > MAX_TOTAL) { fs.unlinkSync(rutaArchivo(a.id)); a.guardado = false; a.motivo = 'sin_espacio'; }
    } catch (e) {
        a.motivo = e.message === 'grande' ? 'grande' : 'fallo';
        if (a.motivo === 'fallo') console.warn(`📥 Buzón: no se pudo copiar «${a.nombre}»: ${e.message}`);
    }
    return a;
}

// --- Enlaces y embeds (los GIFs de Discord suelen llegar como enlace de Tenor o Giphy, no como adjunto) ---
const HOST_GIF = /^(media\d*\.tenor\.com|c\.tenor\.com|media\d*\.giphy\.com|i\.giphy\.com)$/i;
const TIPO_EXT = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', webp: 'image/webp' };
const enlacesDe = (texto) => [...new Set(String(texto || '').match(/https?:\/\/[^\s<>]+/g) || [])].slice(0, 20).map((u) => u.slice(0, 500));
const urlTexto = (u) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u.slice(0, 1000) : null);

function datosEmbed(e) {
    return {
        url: urlTexto(e.url), tipo: String(e.data?.type || e.type || 'rich').slice(0, 30),
        proveedor: e.provider?.name ? String(e.provider.name).slice(0, 60) : null,
        titulo: e.title ? String(e.title).slice(0, 300) : null,
        descripcion: e.description ? String(e.description).slice(0, 2000) : null,
        video: urlTexto(e.video?.url), imagen: urlTexto(e.image?.url), miniatura: urlTexto(e.thumbnail?.url),
    };
}
const embedsDe = (message) => (message.embeds || []).slice(0, 10).map(datosEmbed);

// Archivo directo (mp4, webm, gif o webp) de un embed de Tenor o Giphy, o null. Solo https y solo sus servidores.
function archivoDirecto(e) {
    for (const u of [e.video, e.imagen, e.miniatura]) {
        let url;
        try { url = new URL(u); } catch { continue; }
        if (url.protocol !== 'https:' || !HOST_GIF.test(url.hostname)) continue;
        const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
        if (!TIPO_EXT[ext]) continue;
        const nombre = (url.pathname.split('/').pop() || `gif.${ext}`).slice(0, 200);
        return { url: url.href, name: nombre, contentType: TIPO_EXT[ext], size: 0, redirect: 'error' };
    }
    return null;
}

async function adjuntosDeEmbeds(embeds, opciones, ya = new Set()) {
    const out = [];
    for (const e of embeds) {
        const d = archivoDirecto(e);
        if (!d || ya.has(d.url)) continue;
        ya.add(d.url);
        out.push({ ...(await guardarAdjunto(d, opciones)), origen: d.url });
    }
    return out;
}

// Lo que trae un mensaje reenviado (sus «instantáneas»): texto, adjuntos y embeds del original.
function contenidoDe(message) {
    const fotos = [...(message.messageSnapshots?.values?.() || [])];
    const textos = [message.content, ...fotos.map((f) => f.content && `[reenviado] ${f.content}`)].filter(Boolean);
    return {
        texto: textos.join('\n').slice(0, 8000),
        adjuntos: [message, ...fotos].flatMap((m) => [...(m.attachments?.values?.() || [])]),
        embeds: [message, ...fotos].flatMap((m) => (m.embeds || []).map(datosEmbed)).slice(0, 10),
    };
}

// Mensaje editado: Discord carga la vista previa de un enlace (un GIF de Tenor) después y llega como edición; y si el
// propietario corrige el texto, se guarda el nuevo y vuelve a quedar pendiente. Si aún no está guardado, se reintenta.
async function alActualizar(message, client, opciones = {}, intento = 0) {
    if (!esParaBuzon(message, client)) return null;
    const tarea = cola.then(async () => {
        const M = Modelo();
        const doc = await M.findOne({ mensajeId: message.id }).lean();
        if (!doc) return intento < 2 ? 'reintentar' : null;
        const { texto, embeds } = contenidoDe(message);
        const clave = (e) => [e.url, e.video, e.imagen, e.miniatura].map((x) => x || '').join('|');
        const conocidos = new Set((doc.embeds || []).map(clave));
        const nuevos = embeds.filter((e) => !conocidos.has(clave(e)));
        const cambiaTexto = texto !== (doc.texto || '') && !!message.editedTimestamp;
        if (!nuevos.length && !cambiaTexto) return 0;
        const adjuntos = await adjuntosDeEmbeds(nuevos, opciones, new Set((doc.adjuntos || []).map((a) => a.origen).filter(Boolean)));
        const upd = { $push: { embeds: { $each: nuevos }, adjuntos: { $each: adjuntos } } };
        if (cambiaTexto) upd.$set = { texto, enlaces: enlacesDe(texto), textoAnterior: doc.texto || '', editado: new Date(), leido: false, leidoEn: null };
        await M.updateOne({ _id: doc._id }, upd);
        if (adjuntos.some((a) => a.motivo === 'grande' || a.motivo === 'sin_espacio')) await message.reply({ content: AVISO_GRANDE, allowedMentions: { repliedUser: false } }).catch(() => {});
        return nuevos.length + (cambiaTexto ? 1 : 0);
    });
    cola = tarea.catch(() => {});
    const r = await tarea;
    if (r !== 'reintentar') return r;
    await new Promise((ok) => setTimeout(ok, opciones.esperaMs ?? 3000));
    return alActualizar(message, client, opciones, intento + 1);
}

// Los mensajes se atienden de uno en uno: así, en una tanda, el «Recibido» sale solo con el primero.
let cola = Promise.resolve();
function alMensaje(message, client, opciones = {}) {
    const tarea = cola.then(() => procesar(message, client, opciones));
    cola = tarea.catch(() => {});
    return tarea;
}

const AVISO_FALLO = 'No me ha llegado bien. Mándalo otra vez en un rato, por favor.';

async function procesar(message, client, opciones) {
    const M = Modelo();
    const adjuntos = [];
    try {
        // «Recibido» solo con el primero de la tanda de esa persona (lo pendiente de otro propietario no cuenta).
        const habiaPendientes = (await M.countDocuments({ leido: false, autorId: message.author.id })) > 0;
        const { texto, adjuntos: deDiscord, embeds } = contenidoDe(message);
        for (const adj of deDiscord) adjuntos.push(await guardarAdjunto(adj, opciones));
        adjuntos.push(...await adjuntosDeEmbeds(embeds, opciones));
        const doc = await M.create({
            autorId: message.author.id,
            autorNombre: message.author.globalName || message.author.username || '',
            texto, fecha: message.createdAt || new Date(), mensajeId: message.id || null,
            adjuntos, enlaces: enlacesDe(texto), embeds,
        });
        // La reacción, cuando ya está guardado: si sale 📥, Claude lo va a ver.
        await message.react(REACCION).catch(() => {});
        if (!habiaPendientes) await message.reply({ content: AVISO_RECIBIDO, allowedMentions: { repliedUser: false } }).catch(() => {});
        if (adjuntos.some((a) => a.motivo === 'grande' || a.motivo === 'sin_espacio')) await message.reply({ content: AVISO_GRANDE, allowedMentions: { repliedUser: false } }).catch(() => {});
        return doc;
    } catch (e) {
        // No se guardó: fuera los archivos que ya se habían bajado, y que lo sepa.
        for (const a of adjuntos) if (a.guardado) { try { fs.unlinkSync(rutaArchivo(a.id)); } catch { /* nada */ } }
        await message.reply({ content: AVISO_FALLO, allowedMentions: { repliedUser: false } }).catch(() => {});
        throw e;
    }
}

// --- Para la API ---
const vista = (d) => ({
    id: String(d._id), autor: { id: d.autorId, nombre: d.autorNombre }, texto: d.texto, fecha: d.fecha,
    mensajeId: d.mensajeId, leido: !!d.leido, leidoEn: d.leidoEn || null, editado: d.editado || null, textoAnterior: d.textoAnterior ?? null,
    enlaces: d.enlaces || [], embeds: d.embeds || [],
    adjuntos: (d.adjuntos || []).map((a) => ({
        id: a.id, nombre: a.nombre, tipo: a.tipo, tamano: a.tamano, disponible: !!a.guardado, motivo: a.motivo || null, origen: a.origen || null,
        url: a.guardado ? `/api/soporte/buzon/archivo/${a.id}` : null,
    })),
});

async function listar({ pendientes = false, limite = 200 } = {}) {
    const docs = await Modelo().find(pendientes ? { leido: false } : {}).sort({ fecha: -1 }).limit(Math.min(500, Math.max(1, limite))).lean();
    return docs.reverse().map(vista); // de los más viejos a los más nuevos
}

async function marcarLeidos(ids) {
    const validos = (Array.isArray(ids) ? ids : []).map(String).filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(0, 500);
    if (!validos.length) return 0;
    const r = await Modelo().updateMany({ _id: { $in: validos }, leido: false }, { $set: { leido: true, leidoEn: new Date() } });
    return r.modifiedCount || 0;
}

async function adjunto(id) {
    const ruta = rutaArchivo(id);
    if (!ruta) return null;
    const d = await Modelo().findOne({ 'adjuntos.id': id }).select('adjuntos').lean();
    const a = d?.adjuntos?.find((x) => x.id === id);
    if (!a || !a.guardado || !fs.existsSync(ruta)) return null;
    return { ruta, nombre: a.nombre, tipo: a.tipo, tamano: a.tamano };
}

// Espacio del disco de la Pi (donde está el proyecto), lo que ocupa el buzón y cuántos mensajes hay pendientes.
async function estado(raiz = path.join(__dirname, '..')) {
    let disco = null;
    try {
        const s = fs.statfsSync(raiz);
        disco = { libre: s.bavail * s.bsize, total: s.blocks * s.bsize };
    } catch { /* sin statfs */ }
    return { disco, buzon: { ocupa: usoDisco(), maximo: MAX_TOTAL, maxArchivo: MAX_ARCHIVO }, pendientes: await Modelo().countDocuments({ leido: false }) };
}

// Los propietarios del bot (OWNER_IDS, también los del .env) con su nombre de Discord: para escribir a uno que aún no ha escrito.
async function propietarios(client) {
    return Promise.all([...OWNER_IDS].map(async (id) => {
        const u = await client.users.fetch(id).catch(() => null);
        return { id, nombre: u ? (u.globalName || u.username || '') : null, usuario: u?.username || null, encontrado: !!u };
    }));
}

// Manda la respuesta de Claude por privado. Solo a propietarios. Sin usuarioId, al autor del último mensaje.
// enRespuestaA: id del mensaje de Discord o del buzón al que contesta (sale como respuesta a ese mensaje).
async function responder(client, { usuarioId, texto, enRespuestaA } = {}) {
    const trozos = partes(texto);
    if (!trozos.length) return { codigo: 400, error: 'Falta el texto' };
    if (String(texto).length > 20000) return { codigo: 400, error: 'El texto es demasiado largo (máximo 20.000 caracteres)' };
    let destino = usuarioId ? String(usuarioId) : null;
    let referencia = null;
    if (enRespuestaA) {
        const ref = String(enRespuestaA);
        const d = /^[a-f0-9]{24}$/i.test(ref) ? await Modelo().findById(ref).select('autorId mensajeId').lean()
            : /^\d{17,20}$/.test(ref) ? await Modelo().findOne({ mensajeId: ref }).select('autorId mensajeId').lean() : null;
        if (!d) return { codigo: 404, error: 'No encuentro ese mensaje en el buzón' };
        if (destino && destino !== d.autorId) return { codigo: 400, error: 'Ese mensaje es de otra persona' };
        destino = d.autorId;
        referencia = d.mensajeId;
    }
    if (!destino) destino = (await Modelo().findOne({}).sort({ fecha: -1 }).select('autorId').lean())?.autorId || null;
    if (!destino) return { codigo: 400, error: 'No hay a quién contestar: el buzón está vacío' };
    if (!esPropietario(destino)) return { codigo: 403, error: 'Solo se puede escribir a los propietarios del bot' };
    const usuario = await client.users.fetch(destino);
    const enviados = [];
    for (const [i, trozo] of trozos.entries()) {
        const m = await usuario.send({
            content: trozo, allowedMentions: { parse: [] },
            ...(i === 0 && referencia ? { reply: { messageReference: referencia, failIfNotExists: false } } : {}),
        });
        enviados.push(m.id);
    }
    return { codigo: 200, usuarioId: destino, partes: enviados.length, mensajes: enviados };
}

module.exports = {
    CARPETA, MAX_ARCHIVO, MAX_TOTAL, DIAS_LEIDOS, AVISO_RECIBIDO, AVISO_FALLO, REACCION,
    esParaBuzon, esComandoConocido, archivoDirecto, datosEmbed, enlacesDe, alActualizar, programarLimpieza, rutaArchivo, partes, alMensaje, limpiar, descargar, listar, marcarLeidos, adjunto, responder, propietarios, estado, AVISO_GRANDE,
    usarModelo,
};
