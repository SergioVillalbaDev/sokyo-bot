// 🎨 El bot con tu marca (2.4.0): el apodo, la foto, el banner y la descripción de Sokyo SOLO en este servidor
// (Discord deja que cada servidor tenga su perfil del bot). El apodo es gratis; foto, banner y descripción son
// de Pro (marca blanca de verdad). Si el servidor deja de ser Pro, se vuelven solos a los de Sokyo
// (`quitarSinPro`, en el programador). Discord limita los cambios de perfil: uno cada 2 min por servidor.
// 2.5.3: solo lo cambian los PROPIETARIOS del bot (utils/propietarios.js; la ruta lo comprueba). Lo que pone un
// propietario no depende del plan (`porPropietario`: no se quita al dejar de ser Pro).
const ServidorConfig = require('../models/ServidorConfig.js');
const { esPro } = require('./billing.js');
const { imagenDeDataUrl, ERROR_NO_IMAGEN } = require('./imagenes.js');

const BIO_MAX = 190;
const APODO_MAX = 32;
const MAX_BYTES = 8 * 1024 * 1024;
const ESPERA_MS = 2 * 60000;
const ultimo = new Map(); // guildId → cuándo se cambió

// Lo que se ve ahora (para el panel).
function estado(guild, cfg, { propietario = false } = {}) {
    const me = guild?.members?.me;
    const p = cfg?.perfilBot || {};
    return {
        apodo: me?.nickname || null,
        avatarUrl: me?.avatar ? me.displayAvatarURL({ size: 256 }) : null,
        avatarSokyo: guild?.client?.user?.displayAvatarURL({ size: 256 }) || null,
        // 2.5.3: Discord solo acepta tamaños potencia de 2 (con 600 lanzaba un error y el guardado salía «Fallo interno»).
        bannerUrl: me?.banner ? (me.bannerURL?.({ size: 1024 }) || null) : null,
        bio: p.bio || null,
        nombreBot: guild?.client?.user?.username || 'Sokyo',
        pro: propietario || esPro(cfg),
        esperaSeg: Math.max(0, Math.ceil(((ultimo.get(guild?.id) || 0) + ESPERA_MS - Date.now()) / 1000)),
        limites: { bio: BIO_MAX, apodo: APODO_MAX, mb: MAX_BYTES / 1048576 },
    };
}

// cambios: { apodo?: string|null, avatar?: dataURL|null, banner?: dataURL|null, bio?: string|null }
// (undefined = no tocar; null = volver al de Sokyo). Devuelve { ok } o { error, codigo }.
async function aplicar(guild, cfg, cambios = {}, { propietario = false } = {}) {
    if (!guild?.members?.me) return { error: 'El bot no está en ese servidor.', codigo: 'sinServidor' };
    const pro = propietario || esPro(cfg);
    const quiere = (k) => cambios[k] !== undefined;
    if (!pro && ['avatar', 'banner', 'bio'].some((k) => quiere(k) && cambios[k] !== null)) return { error: 'La foto, el banner y la descripción del bot son de Sokyo Pro.', codigo: 'pro' };
    const desde = ultimo.get(guild.id) || 0;
    if (Date.now() - desde < ESPERA_MS) return { error: 'Discord solo deja cambiar el perfil del bot cada poco: espera un par de minutos.', codigo: 'espera', esperaSeg: Math.ceil((desde + ESPERA_MS - Date.now()) / 1000) };
    const cuerpo = {};
    if (quiere('apodo')) {
        const a = cambios.apodo === null ? null : String(cambios.apodo).trim().slice(0, APODO_MAX);
        cuerpo.nick = a || null;
    }
    if (quiere('bio')) cuerpo.bio = cambios.bio === null ? null : String(cambios.bio).trim().slice(0, BIO_MAX) || null;
    for (const k of ['avatar', 'banner']) {
        if (!quiere(k)) continue;
        if (cambios[k] === null) { cuerpo[k] = null; continue; }
        const img = imagenDeDataUrl(cambios[k]);
        if (!img) return { error: ERROR_NO_IMAGEN, codigo: 'noImagen' };
        if (img.buffer.length > MAX_BYTES) return { error: 'La imagen pesa más de 8 MB.', codigo: 'grande' };
        cuerpo[k] = `data:${img.mime};base64,${img.buffer.toString('base64')}`;
    }
    if (!Object.keys(cuerpo).length) return { ok: true, sinCambios: true };
    if (cuerpo.nick !== undefined && !guild.members.me.permissions.has('ChangeNickname')) return { error: 'Al bot le falta el permiso «Cambiar apodo» en este servidor.', codigo: 'permiso' };
    ultimo.set(guild.id, Date.now());
    let respuesta = null;
    try {
        respuesta = await guild.client.rest.patch(`/guilds/${guild.id}/members/@me`, { body: cuerpo, reason: 'Perfil del bot desde el panel de Sokyo' });
    } catch (e) {
        ultimo.delete(guild.id);
        // 2.5.7: queda apuntado para el soporte (GET /api/soporte/errores).
        try { require('./erroresDiscord.js').apuntarError(e, { donde: `perfil-bot:${Object.keys(cuerpo).join(',')}`, guildId: guild.id }); } catch (_) { /* nada */ }
        const msg = String(e?.message || e);
        if (/rate|too many|429/i.test(msg)) return { error: 'Discord pide esperar un poco antes de volver a cambiar el perfil.', codigo: 'espera' };
        return { error: `Discord no ha aceptado el cambio: ${msg.slice(0, 140)}`, codigo: 'discord' };
    }
    // 2.5.7: se pide a Discord DE VERDAD (fetchMe a secas devolvía la copia de antes y el panel enseñaba «sin banner»).
    await refrescarYo(guild);
    // Si Discord ha aceptado la petición pero no ha puesto la imagen, se dice (antes parecía que no pasaba nada).
    const ignorada = ['banner', 'avatar'].filter((k) => cuerpo[k] && respuesta && typeof respuesta === 'object' && k in respuesta && !respuesta[k]);
    if (ignorada.length) {
        try { require('./erroresDiscord.js').apuntarError(new Error(`Discord no ha puesto: ${ignorada.join(', ')}`), { donde: 'perfil-bot', guildId: guild.id }); } catch (_) { /* nada */ }
    }
    const set = { 'perfilBot.actualizado': new Date(), 'perfilBot.porPropietario': !!propietario };
    if (cuerpo.nick !== undefined) set['perfilBot.apodo'] = cuerpo.nick;
    if (cuerpo.bio !== undefined) set['perfilBot.bio'] = cuerpo.bio;
    if (cuerpo.avatar !== undefined) set['perfilBot.avatar'] = !!cuerpo.avatar;
    if (cuerpo.banner !== undefined) set['perfilBot.banner'] = !!cuerpo.banner;
    await ServidorConfig.updateOne({ guildId: guild.id }, { $set: set }).catch(() => {});
    if (ignorada.length) return { ok: true, aviso: ignorada.includes('banner') ? 'Discord ha guardado lo demás, pero no ha puesto el banner. Prueba con otra imagen (PNG o JPG apaisada).' : 'Discord ha guardado lo demás, pero no ha puesto la foto. Prueba con otra imagen.', ignorada };
    return { ok: true };
}

// Si un servidor ya no es Pro, su foto, banner y descripción vuelven a ser los de Sokyo (el apodo se queda).
async function quitarSinPro(client) {
    const lista = await ServidorConfig.find({ $or: [{ 'perfilBot.avatar': true }, { 'perfilBot.banner': true }, { 'perfilBot.bio': { $nin: [null, ''] } }] }).lean().catch(() => []);
    let n = 0;
    for (const cfg of lista) {
        if (esPro(cfg) || cfg.perfilBot?.porPropietario) continue;
        const guild = client.guilds.cache.get(cfg.guildId);
        // Si el bot ya no está en ese servidor, no hay nada que quitar: se limpia la marca para no mirarlo más.
        if (!guild) { await ServidorConfig.updateOne({ guildId: cfg.guildId }, { $set: { 'perfilBot.avatar': false, 'perfilBot.banner': false, 'perfilBot.bio': null } }).catch(() => {}); continue; }
        if (Date.now() - (ultimo.get(guild.id) || 0) < ESPERA_MS) continue; // se acaba de cambiar: en la próxima vuelta
        try {
            ultimo.set(guild.id, Date.now());
            await client.rest.patch(`/guilds/${guild.id}/members/@me`, { body: { avatar: null, banner: null, bio: null }, reason: 'El servidor ya no es Pro' });
            await ServidorConfig.updateOne({ guildId: cfg.guildId }, { $set: { 'perfilBot.avatar': false, 'perfilBot.banner': false, 'perfilBot.bio': null } });
            n++;
        } catch (e) { console.warn('Perfil del bot (quitar):', e.message); }
    }
    return n;
}

// El miembro del bot tal y como lo tiene Discord ahora (sin la caché de discord.js).
async function refrescarYo(guild) {
    const id = guild?.client?.user?.id;
    if (id && guild.members?.fetch) await guild.members.fetch({ user: id, force: true }).catch(() => null);
    else await guild?.members?.fetchMe?.().catch(() => null);
}

// ---------------------------------------------------------------------------------------------------------------------
// 2.5.10: el perfil GENERAL del bot (foto y banner que se ven en todos los servidores, salvo donde haya uno de servidor).
// Es la cuenta del bot (PATCH /users/@me). Solo propietarios (la ruta lo comprueba). Discord limita mucho estos cambios:
// aquí, como mucho uno cada 2 min, y si Discord pide esperar más, se dice.
let ultimoGeneral = 0;
const cdnGeneral = (tipo, id, hash) => (hash ? `https://cdn.discordapp.com/${tipo}/${id}/${hash}.${hash.startsWith('a_') ? 'gif' : 'png'}?size=1024` : null);

// Lo que tiene Discord ahora (preguntado en el momento, sin la caché de discord.js).
async function estadoGeneral(client) {
    const u = await client.rest.get('/users/@me');
    return {
        nombre: u.global_name || u.username,
        avatarUrl: cdnGeneral('avatars', u.id, u.avatar),
        bannerUrl: cdnGeneral('banners', u.id, u.banner),
        esperaSeg: Math.max(0, Math.ceil((ultimoGeneral + ESPERA_MS - Date.now()) / 1000)),
        limites: { mb: MAX_BYTES / 1048576 },
    };
}

// cambios: { avatar?: dataURL, banner?: dataURL|null } (undefined = no tocar; banner null = quitarlo). La foto general no
// se puede quitar (Discord pondría la de por defecto): solo cambiar. Devuelve { ok, ...estado } o { error, codigo }.
async function aplicarGeneral(client, cambios = {}) {
    const cuerpo = {};
    for (const k of ['avatar', 'banner']) {
        if (cambios[k] === undefined) continue;
        if (cambios[k] === null) {
            if (k === 'avatar') return { error: 'La foto general del bot no se puede quitar, solo cambiar.', codigo: 'noQuitar' };
            cuerpo.banner = null; continue;
        }
        const img = imagenDeDataUrl(cambios[k]);
        if (!img) return { error: ERROR_NO_IMAGEN, codigo: 'noImagen' };
        if (img.buffer.length > MAX_BYTES) return { error: 'La imagen pesa más de 8 MB.', codigo: 'grande' };
        cuerpo[k] = `data:${img.mime};base64,${img.buffer.toString('base64')}`;
    }
    if (!Object.keys(cuerpo).length) return { ok: true, sinCambios: true, ...(await estadoGeneral(client)) };
    if (Date.now() - ultimoGeneral < ESPERA_MS) return { error: 'Discord solo deja cambiar el perfil del bot cada poco: espera un par de minutos.', codigo: 'espera', esperaSeg: Math.ceil((ultimoGeneral + ESPERA_MS - Date.now()) / 1000) };
    ultimoGeneral = Date.now();
    let respuesta;
    try {
        respuesta = await client.rest.patch('/users/@me', { body: cuerpo });
    } catch (e) {
        ultimoGeneral = 0;
        try { require('./erroresDiscord.js').apuntarError(e, { donde: `perfil-bot-general:${Object.keys(cuerpo).join(',')}` }); } catch (_) { /* nada */ }
        const msg = String(e?.message || e);
        if (/rate|too (many|fast)|429|demasiado/i.test(msg)) return { error: 'Discord pide esperar antes de volver a cambiar la foto o el banner del bot (lo limita mucho: prueba dentro de un rato).', codigo: 'esperaLarga' };
        return { error: `Discord no ha aceptado el cambio: ${msg.slice(0, 140)}`, codigo: 'discord' };
    }
    // Así se ve al momento en el bot (la caché de discord.js se pone al día con el evento, pero mejor no esperar).
    await client.user.fetch(true).catch(() => {});
    const ignorada = ['banner', 'avatar'].filter((k) => cuerpo[k] && respuesta && typeof respuesta === 'object' && k in respuesta && !respuesta[k]);
    const estadoNuevo = await estadoGeneral(client);
    if (ignorada.length) return { ok: true, aviso: 'Discord ha aceptado el cambio, pero no ha puesto la imagen. Prueba con otra (PNG o JPG).', ...estadoNuevo };
    return { ok: true, ...estadoNuevo };
}

const _reiniciar = () => { ultimo.clear(); ultimoGeneral = 0; };
module.exports = { estado, aplicar, refrescarYo, quitarSinPro, estadoGeneral, aplicarGeneral, BIO_MAX, APODO_MAX, ESPERA_MS, _reiniciar };
