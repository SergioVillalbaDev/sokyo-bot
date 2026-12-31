// ============================================================================
// 🤖 Bots ayudantes de voz (2.9.22) para «Bot que habla» (utils/vozHablada.js).
// Discord solo deja una conexión de voz por bot y servidor: para leer en varias llamadas del mismo servidor a la
// vez hacen falta más bots. Cada ayudante es una aplicación de Discord con su token, que añade un PROPIETARIO del
// bot en el panel (Propietario → «Bots ayudantes de voz»). Aquí cada uno arranca como un cliente de discord.js
// aparte, con lo mínimo (Guilds + GuildVoiceStates, cachés casi vacías: la Pi va justa de memoria) y su propio
// LavalinkManager contra el mismo Lavalink de la música.
//
// Al añadir uno, Sokyo lo deja puesto solo (2.9.23, `configurar`): nombre «Sokyo Voz N», la foto de Sokyo, la
// descripción «Voz de Sokyo» y sin enlace de instalación por defecto. Crear la aplicación y apagar «Public Bot»
// no se puede desde la API: la guía del panel lo dice.
//
// Tokens: son secretos. Se guardan CIFRADOS (AES-256-GCM) en Mongo (models/AyudanteVoz.js) con una clave sacada
// (HKDF) del secreto de sesión del .env (JWT_SECRET; si no hay, API_KEY o .jwt-secret, igual que api/server.js).
// La API nunca los devuelve: solo el nombre y los 4 últimos caracteres (ayudanteJson). Si ese secreto cambia, los
// tokens guardados ya no se pueden leer y hay que volver a añadir los ayudantes (sale «Hay que volver a añadirlo»).
// ============================================================================
const crypto = require('crypto');
const path = require('path');

const MAX_AYUDANTES = 5;
const PERMISOS_INVITAR = (1n << 10n) | (1n << 20n) | (1n << 21n); // Ver canal + Conectar + Hablar
const INFO_CLAVE = 'sokyo-ayudantes-voz-v1';

// ---- Cifrado ----
function secretoBase() {
    const jwt = process.env.JWT_SECRET && process.env.JWT_SECRET !== 'cambia-este-secreto-de-sesion' ? process.env.JWT_SECRET : null;
    if (jwt) return jwt;
    if (process.env.API_KEY) return process.env.API_KEY;
    return require('./auth.js').secretoGuardado(path.join(__dirname, '..', '.jwt-secret'));
}
const claveDe = (secreto) => Buffer.from(crypto.hkdfSync('sha256', Buffer.from(String(secreto)), Buffer.from('sokyo'), Buffer.from(INFO_CLAVE), 32));

function cifrar(texto, secreto = secretoBase()) {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', claveDe(secreto), iv);
    const datos = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
    return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), datos.toString('base64url')].join(':');
}
// null si no se puede (otra clave, datos tocados…): nunca lanza.
function descifrar(guardado, secreto = secretoBase()) {
    try {
        const [v, iv, etiqueta, datos] = String(guardado || '').split(':');
        if (v !== 'v1' || !iv || !etiqueta || !datos) return null;
        const d = crypto.createDecipheriv('aes-256-gcm', claveDe(secreto), Buffer.from(iv, 'base64url'));
        d.setAuthTag(Buffer.from(etiqueta, 'base64url'));
        return Buffer.concat([d.update(Buffer.from(datos, 'base64url')), d.final()]).toString('utf8');
    } catch { return null; }
}

// «Bot abc.def.ghi» o con espacios → el token limpio, o null si no lo parece.
function limpiarToken(t) {
    const s = String(t || '').trim().replace(/^Bot\s+/i, '').replace(/\s+/g, '');
    return /^[\w-]{20,}\.[\w-]{4,}\.[\w-]{20,}$/.test(s) && s.length <= 200 ? s : null;
}
// El id del bot va en la primera parte del token (base64 del id).
function idDelToken(token) {
    try { const id = Buffer.from(String(token).split('.')[0], 'base64').toString('utf8'); return /^\d{15,25}$/.test(id) ? id : null; } catch { return null; }
}

const urlInvitar = (botId, guildId = null) => {
    const q = new URLSearchParams({ client_id: botId, scope: 'bot', permissions: String(PERMISOS_INVITAR) });
    if (guildId) { q.set('guild_id', guildId); q.set('disable_guild_select', 'true'); }
    return `https://discord.com/oauth2/authorize?${q}`;
};

// ---- Dejarlo puesto solo (2.9.23) ----
const DESCRIPCION = 'Voz de Sokyo';
const FOTO = path.join(__dirname, '..', 'sokyo-panelFRONTEND', 'public', 'pastel', 'sokyo-512.webp');
const numeroDe = (nombre) => Number(/^Sokyo Voz ([1-9]\d*)$/.exec(String(nombre || ''))?.[1]) || 0;

// «Sokyo Voz N» con el primer número que no tenga otro ayudante. Si ya se llama así y está libre, se lo queda.
function nombreLibre(nombres, actual = '') {
    const usados = new Set(nombres.map(numeroDe).filter(Boolean));
    if (numeroDe(actual) && !usados.has(numeroDe(actual))) return actual;
    let n = 1;
    while (usados.has(n)) n += 1;
    return `Sokyo Voz ${n}`;
}

// Discord solo acepta la foto como data URI en PNG, JPG o GIF: la del repo es webp y se convierte aquí.
async function fotoSokyo() {
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const img = await loadImage(require('fs').readFileSync(FOTO));
    const lienzo = createCanvas(img.width, img.height);
    lienzo.getContext('2d').drawImage(img, 0, 0);
    return `data:image/png;base64,${lienzo.toBuffer('image/png').toString('base64')}`;
}

// Sin REST de discord.js: ante un límite de Discord esperaría (hasta una hora) en vez de fallar.
async function cambiarEnDiscord(token, ruta, cuerpo) {
    const r = await fetch(`https://discord.com/api/v10${ruta}`, {
        method: 'PATCH', headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Discord ${r.status}`);
    return r.json().catch(() => ({}));
}

// Nombre, foto, descripción y enlace de instalación. Nada de esto impide el alta: devuelve cómo ha quedado y
// en `avisos` lo que se ve y no se pudo cambiar ('nombre', 'foto').
async function configurar(token, usuario, nombresOtros) {
    const hecho = { nombre: usuario.username, avatar: usuario.displayAvatarURL?.({ size: 64 }) || null, avisos: [] };
    const cambiar = async (ruta, cuerpo, que) => {
        try { return await (_pedir || cambiarEnDiscord)(token, ruta, typeof cuerpo === 'function' ? await cuerpo() : cuerpo); }
        catch (e) {
            console.warn(`🤖 Ayudante de voz ${usuario.username}: no se pudo cambiar (${que}): ${String(e?.message || e).slice(0, 200)}`);
            if (que === 'nombre' || que === 'foto') hecho.avisos.push(que);
            return null;
        }
    };
    const bot = async () => {
        const nombre = nombreLibre(nombresOtros, usuario.username);
        if (nombre !== usuario.username && await cambiar('/users/@me', { username: nombre }, 'nombre')) hecho.nombre = nombre;
        const r = await cambiar('/users/@me', async () => ({ avatar: await fotoSokyo() }), 'foto');
        if (r?.avatar) hecho.avatar = `https://cdn.discordapp.com/avatars/${usuario.id}/${r.avatar}.png?size=64`;
    };
    // Sin enlace de instalación por defecto, Discord deja apagar «Public Bot» (eso solo se puede a mano).
    await Promise.all([
        bot(),
        cambiar('/applications/@me', { description: DESCRIPCION }, 'descripción'),
        cambiar('/applications/@me', { install_params: null, integration_types_config: { 0: {} } }, 'instalación'),
    ]);
    return hecho;
}

// ---- En marcha ----
const enVivo = new Map(); // botId → { id, cliente, manager, estado: 'conectando'|'conectado'|'error'|'sinClave', error }
let principal = null;
let _modelo = null;
let _arrancar = null; // en los tests: un inicio de sesión falso
let _pedir = null; // en los tests: los cambios en Discord
const Modelo = () => _modelo || require('../models/AyudanteVoz.js');

let _turno = Promise.resolve(); // las altas, de una en una (el número libre y el máximo se miran antes de guardar)

// Lo que se enseña de un ayudante (NUNCA el token ni lo cifrado).
function ayudanteJson(doc) {
    const vivo = enVivo.get(doc.botId);
    return {
        id: doc.botId, nombre: doc.nombre || '', avatar: doc.avatar || null, ultimos4: doc.ultimos4 || '',
        estado: vivo?.estado || 'apagado', error: vivo?.error || null,
        servidores: vivo?.cliente?.guilds?.cache?.size ?? null, creado: doc.creado || null,
    };
}

// Ayudantes listos para hablar (los usa utils/vozHablada.js).
function enMarcha() {
    return [...enVivo.values()].filter((v) => v.estado === 'conectado' && v.cliente && v.manager)
        .map((v) => ({ id: v.id, principal: false, cliente: v.cliente, manager: v.manager }));
}

function crearCliente() {
    const { Client, GatewayIntentBits, Options } = require('discord.js');
    const yo = (x) => x.id === x.client.user?.id;
    return new Client({
        intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
        makeCache: Options.cacheWithLimits({
            ...Options.DefaultMakeCacheSettings,
            MessageManager: 0, PresenceManager: 0, ReactionManager: 0, ThreadManager: 0, ThreadMemberManager: 0,
            GuildEmojiManager: 0, GuildStickerManager: 0, GuildScheduledEventManager: 0, AutoModerationRuleManager: 0,
            GuildInviteManager: 0, GuildBanManager: 0, StageInstanceManager: 0, ApplicationCommandManager: 0,
            GuildMemberManager: { maxSize: 1, keepOverLimit: yo }, UserManager: { maxSize: 1, keepOverLimit: yo },
        }),
    });
}

function crearManager(cliente) {
    const { LavalinkManager } = require('lavalink-client');
    const manager = new LavalinkManager({
        nodes: [{
            id: `sokyo-voz-${cliente.user.id}`,
            host: process.env.LAVALINK_HOST || 'localhost',
            port: Number(process.env.LAVALINK_PORT) || 2333,
            authorization: process.env.LAVALINK_PASSWORD || 'sokyolavalink',
        }],
        client: { id: cliente.user.id, username: cliente.user.username },
        sendToShard: (guildId, payload) => cliente.guilds.cache.get(guildId)?.shard?.send(payload),
        autoSkip: false,
        playerOptions: { onDisconnect: { autoReconnect: false, destroyPlayer: true } },
    });
    manager.nodeManager.on('error', (node, e) => console.warn(`🤖 Ayudante de voz ${cliente.user.username}: error de Lavalink: ${e?.message || e}`));
    cliente.on('raw', (d) => manager.sendRawData(d));
    return manager;
}

// Inicia sesión con un token y deja el cliente listo (o lanza). `esperaMs`: lo que se espera a Discord.
async function arrancar(token, { esperaMs = 25_000 } = {}) {
    const cliente = crearCliente();
    cliente.on('error', (e) => console.warn('🤖 Ayudante de voz (Discord):', e?.message || e));
    const listo = new Promise((ok, mal) => {
        const t = setTimeout(() => mal(new Error('Discord no ha contestado a tiempo')), esperaMs);
        cliente.once('clientReady', () => { clearTimeout(t); ok(); });
    });
    try {
        await cliente.login(token);
        await listo;
    } catch (e) {
        await Promise.resolve(cliente.destroy()).catch(() => {});
        throw e;
    }
    return cliente;
}

async function encender(doc) {
    const previo = enVivo.get(doc.botId);
    if (previo?.estado === 'conectando' || previo?.estado === 'conectado') return previo;
    const vivo = { id: doc.botId, cliente: null, manager: null, estado: 'conectando', error: null };
    enVivo.set(doc.botId, vivo);
    const token = descifrar(doc.tokenCifrado);
    if (!token) { vivo.estado = 'sinClave'; vivo.error = 'No se puede leer el token guardado (cambió el secreto del .env): quítalo y vuelve a añadirlo.'; return vivo; }
    try {
        vivo.cliente = await (_arrancar || arrancar)(token);
        if (_arrancar) { vivo.estado = 'conectado'; return vivo; } // en los tests no hay Lavalink
        vivo.manager = crearManager(vivo.cliente);
        await vivo.manager.init({ id: vivo.cliente.user.id, username: vivo.cliente.user.username });
        require('./vozHablada.js').engancharManager(vivo.manager);
        vivo.estado = 'conectado';
        console.log(`🤖 Ayudante de voz conectado: ${vivo.cliente.user.username} (${vivo.cliente.guilds.cache.size} servidores)`);
    } catch (e) {
        vivo.estado = 'error';
        vivo.error = String(e?.message || e).slice(0, 200);
        console.warn(`🤖 Ayudante de voz ${doc.nombre || doc.botId}: no arranca: ${vivo.error}`);
    }
    return vivo;
}

async function apagar(botId) {
    const vivo = enVivo.get(botId);
    enVivo.delete(botId);
    if (!vivo) return;
    try { for (const p of [...(vivo.manager?.players?.values?.() || [])]) await p.destroy('AyudanteQuitado').catch(() => {}); } catch { /* nada */ }
    try { for (const n of [...(vivo.manager?.nodeManager?.nodes?.values?.() || [])]) n.destroy?.('AyudanteQuitado', true); } catch { /* nada */ }
    try { await vivo.cliente?.destroy(); } catch { /* nada */ }
}

// Al arrancar el bot: enciende los guardados, uno tras otro.
async function iniciar(client) {
    principal = client;
    try {
        await require('./config.js').esperarMongo();
        const docs = await Modelo().find().sort({ orden: 1, creado: 1 }).limit(MAX_AYUDANTES).lean();
        for (const d of docs) await encender(d);
    } catch (e) { console.warn('🤖 Ayudantes de voz: no se pudieron cargar:', e.message); }
}

// Los enlaces para invitarlo a cada servidor donde está Sokyo, y si ya está dentro.
function invitaciones(botId, guilds) {
    const vivo = enVivo.get(botId);
    return [...guilds].map((g) => ({ guildId: g.id, nombre: g.name || g.id, url: urlInvitar(botId, g.id), dentro: !!vivo?.cliente?.guilds?.cache?.get(g.id) }));
}

const lista = async (guilds = []) => (await Modelo().find().sort({ orden: 1, creado: 1 }).lean())
    .map((d) => ({ ...ayudanteJson(d), invitaciones: invitaciones(d.botId, guilds) }));

// Añadir (solo propietarios: lo comprueba la ruta). Valida iniciando sesión; si va, se guarda cifrado.
// Devuelve { ayudante, avisos } o { error, codigo }.
function anadir(tokenCrudo, opciones) {
    const alta = _turno.then(() => darDeAlta(tokenCrudo, opciones));
    _turno = alta.catch(() => {});
    return alta;
}

async function darDeAlta(tokenCrudo, { porId = null } = {}) {
    const token = limpiarToken(tokenCrudo);
    if (!token) return { error: 'Eso no parece el token de un bot. Cópialo de Developer Portal → Bot → Reset Token.', codigo: 'formato' };
    const id = idDelToken(token);
    if (id && principal?.user?.id === id) return { error: 'Ese es el token del propio Sokyo: hace falta otra aplicación.', codigo: 'principal' };
    const M = Modelo();
    if ((await M.countDocuments()) >= MAX_AYUDANTES) return { error: 'Ya está el máximo de bots ayudantes (la Raspberry va justa de memoria).', codigo: 'lleno' };
    if (id && await M.exists({ botId: id })) return { error: 'Ese bot ya está añadido.', codigo: 'repetido' };
    let cliente;
    try { cliente = await (_arrancar || arrancar)(token); } catch (e) {
        const m = String(e?.message || e);
        console.warn('🤖 Ayudante de voz: no se pudo iniciar sesión:', m.slice(0, 200));
        return { error: /token/i.test(m) ? 'Discord no acepta ese token (puede que esté mal copiado o ya no valga).' : 'No se pudo iniciar sesión con ese bot. Prueba otra vez en un momento.', codigo: 'login' };
    }
    const u = cliente.user;
    try { await cliente.destroy(); } catch { /* se vuelve a abrir abajo */ }
    if (principal?.user?.id === u.id) return { error: 'Ese es el token del propio Sokyo: hace falta otra aplicación.', codigo: 'principal' };
    if (await M.exists({ botId: u.id })) return { error: 'Ese bot ya está añadido.', codigo: 'repetido' };
    const otros = await M.find().sort({ orden: 1 }).select('nombre').lean();
    const puesto = await configurar(token, u, otros.map((d) => d.nombre));
    const doc = await M.create({
        botId: u.id, nombre: puesto.nombre, avatar: puesto.avatar,
        tokenCifrado: cifrar(token), ultimos4: token.slice(-4), anadidoPor: porId, orden: Date.now(),
    });
    await encender(doc.toObject());
    return { ayudante: ayudanteJson(doc.toObject()), avisos: puesto.avisos };
}

async function quitar(botId) {
    const id = String(botId || '');
    if (!/^\d{5,25}$/.test(id)) return false;
    await apagar(id);
    const r = await Modelo().deleteOne({ botId: id });
    return r.deletedCount > 0;
}

// Para la sección del servidor: cada ayudante, si está en ese servidor y su enlace de invitar.
async function deServidor(guildId) {
    const docs = await Modelo().find().sort({ orden: 1, creado: 1 }).select('botId nombre avatar').lean();
    return docs.map((d) => {
        const vivo = enVivo.get(d.botId);
        const guild = vivo?.cliente?.guilds?.cache?.get(guildId);
        return { id: d.botId, nombre: d.nombre, avatar: d.avatar, conectado: vivo?.estado === 'conectado', enServidor: !!guild, invitar: urlInvitar(d.botId, guildId) };
    });
}

module.exports = {
    MAX_AYUDANTES, PERMISOS_INVITAR, cifrar, descifrar, limpiarToken, idDelToken, urlInvitar, ayudanteJson,
    nombreLibre, enMarcha, iniciar, lista, anadir, quitar, deServidor, apagar,
    _probar: ({ modelo, arrancar: a, principal: p, pedir } = {}) => { if (modelo !== undefined) _modelo = modelo; if (a !== undefined) _arrancar = a; if (p !== undefined) principal = p; if (pedir !== undefined) _pedir = pedir; enVivo.clear(); },
};
