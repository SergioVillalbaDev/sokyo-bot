// ============================================================================
// 🗣️ Bot que habla (2.9.22): lee en voz alta lo que se escribe en el chat de un canal de voz.
//   · Alguien que está en la llamada escribe en el chat de esa llamada → un bot entra (si no está) y lo lee:
//     «Ana dice: hola». Enlaces, menciones y emojis se pasan a palabras o se quitan; hay un máximo de letras.
//   · Los mensajes van en cola, por orden. Se va solo tras `minutosSalir` sin mensajes o si se queda sin nadie.
//   · Motor: Flowery TTS (`ftts://`, plugin LavaSrc del Lavalink de la música; lavalink/application.yml). Gratis y sin
//     cuenta; las voces son de Flowery (VOCES).
//   · Varios a la vez: Discord deja UNA conexión de voz por bot y servidor. Para estar en varias llamadas del mismo
//     servidor están los bots ayudantes (utils/ayudantesVoz.js), cada uno con su cliente y su jugador de Lavalink.
//     Se usa primero un ayudante libre y el principal al final (así la música, que va siempre con el principal, casi
//     nunca tiene que echar a la voz). El principal no cuenta si está con música en ese servidor.
//   · Música: si el principal pone música en la llamada, NO se corta por leer: lee un ayudante libre; si no hay
//     ninguno, no se lee y se avisa una vez en el chat de la llamada. Si alguien pide música y el principal estaba
//     leyendo, la música manda: el principal deja de leer (cederPrincipal) y el siguiente mensaje lo coge otro bot.
// Ajustes en ServidorConfig.vozHablada (panel → Música y voz → «Bot que habla»). Comando /voz (comandos/voz.js).
// ============================================================================
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const F = require('./funciones.js');

const LIMITE_FLOWERY = 1800;     // LavaSrc corta en 2048 letras (ya codificadas): margen
const MAX_COLA = 15;             // mensajes esperando por llamada (los demás se ignoran)
const MAX_HABLANDO_MS = 90_000;  // si una frase no acaba en este rato, se pasa a la siguiente
const REVISAR_MS = 20_000;       // cada cuánto se mira si toca irse
const AVISO_CADA_MS = 10 * 60_000; // «todas las voces están ocupadas»: como mucho una vez cada 10 min por llamada

const IDIOMAS = ['es', 'en', 'pt', 'fr', 'it', 'de'];
// Voces de Flowery (https://api.flowery.pw/v1/tts/voices, las de Microsoft: suenan naturales). La primera de cada
// idioma es la de por defecto. La de lavalink/application.yml (flowerytts.voice) es la primera de «es».
const VOCES = {
    es: [
        { id: '14d9edc1-48a1-5667-8b5b-642eff9d60c8', nombre: 'Elvira', genero: 'f', zona: 'España' },
        { id: '7a864419-7f88-5be8-8aa6-7bd125bb0937', nombre: 'Álvaro', genero: 'm', zona: 'España' },
        { id: '9cf3b296-8d89-59bc-b7cb-4bd9421a17b4', nombre: 'Ximena', genero: 'f', zona: 'España' },
        { id: '1381f4fb-cfd7-53a2-9dbe-1a55e4ec6b3b', nombre: 'Dalia', genero: 'f', zona: 'México' },
        { id: '7f681145-5318-5dfc-8a1e-038e197eec8d', nombre: 'Jorge', genero: 'm', zona: 'México' },
    ],
    en: [
        { id: 'b0de38ad-e6e1-588c-a17e-9e1af1da19d8', nombre: 'Ava', genero: 'f', zona: 'US' },
        { id: '3e7831ae-f785-51de-bbd0-510967e24e61', nombre: 'Andrew', genero: 'm', zona: 'US' },
        { id: '2bda01f7-a884-5c35-9b04-7460fbd23d4c', nombre: 'Aria', genero: 'f', zona: 'US' },
        { id: 'f894ee45-d32d-5ae2-8862-a52173eb3b37', nombre: 'Hollie', genero: 'f', zona: 'UK' },
        { id: 'a8163495-fbd3-5ffe-a564-4163fa795afd', nombre: 'Oliver', genero: 'm', zona: 'UK' },
    ],
    pt: [
        { id: '7eb838d3-15d6-5cef-9da3-49858d81e484', nombre: 'Francisca', genero: 'f', zona: 'Brasil' },
        { id: 'bc4308bd-5b16-5bf7-b3e7-479bf180100a', nombre: 'Antonio', genero: 'm', zona: 'Brasil' },
    ],
    fr: [
        { id: '12f94d15-05b6-560c-a8b3-2d56d7e46107', nombre: 'Yvette', genero: 'f', zona: 'France' },
        { id: '63379054-b5d5-5636-9bc9-6a416559e6a2', nombre: 'Yves', genero: 'm', zona: 'France' },
    ],
    it: [
        { id: 'b83e1284-78dc-5f1a-a501-a384e6bb9195', nombre: 'Isabella', genero: 'f', zona: 'Italia' },
        { id: '9c4d7ffb-0ffb-5278-a07a-1ebd0ffccae7', nombre: 'Diego', genero: 'm', zona: 'Italia' },
    ],
    de: [
        { id: '8e9424cf-ebe6-587f-b37d-488d0ccc3e26', nombre: 'Tanja', genero: 'f', zona: 'Deutschland' },
        { id: '5d70da72-cab5-5a85-a6ba-7234fc22702b', nombre: 'Christoph', genero: 'm', zona: 'Deutschland' },
    ],
};
// Palabras que dice la voz (en el idioma de la voz, no en el del servidor).
const PALABRAS = {
    es: { dice: 'dice', enlace: 'un enlace', codigo: 'código', spoiler: 'spoiler' },
    en: { dice: 'says', enlace: 'a link', codigo: 'code', spoiler: 'spoiler' },
    pt: { dice: 'diz', enlace: 'um link', codigo: 'código', spoiler: 'spoiler' },
    fr: { dice: 'dit', enlace: 'un lien', codigo: 'du code', spoiler: 'spoiler' },
    it: { dice: 'dice', enlace: 'un link', codigo: 'codice', spoiler: 'spoiler' },
    de: { dice: 'sagt', enlace: 'ein Link', codigo: 'Code', spoiler: 'Spoiler' },
};

const DEFECTOS = { activo: false, idioma: 'es', voz: null, canales: [], rolId: null, leerNombre: true, maxCaracteres: 200, minutosSalir: 5 };
const LIMITES = { maxCaracteres: [20, 500], minutosSalir: [1, 60] };

const entero = (v, [min, max], def) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const vocesDe = (idioma) => VOCES[idioma] || VOCES.es;
const vozValida = (idioma, voz) => (vocesDe(idioma).some((v) => v.id === voz) ? voz : vocesDe(idioma)[0].id);

// Config guardada (o lo que manda el panel) → config completa y dentro de los límites.
function normalizarConfig(v = {}) {
    const c = { ...DEFECTOS, ...(v && typeof v.toObject === 'function' ? v.toObject() : v || {}) };
    const idioma = IDIOMAS.includes(c.idioma) ? c.idioma : 'es';
    return {
        activo: !!c.activo,
        idioma,
        voz: vozValida(idioma, c.voz),
        canales: Array.isArray(c.canales) ? [...new Set(c.canales.map(String).filter((x) => /^\d{5,25}$/.test(x)))].slice(0, 50) : [],
        rolId: c.rolId && /^\d{5,25}$/.test(String(c.rolId)) ? String(c.rolId) : null,
        leerNombre: c.leerNombre !== false,
        maxCaracteres: entero(c.maxCaracteres, LIMITES.maxCaracteres, DEFECTOS.maxCaracteres),
        minutosSalir: entero(c.minutosSalir, LIMITES.minutosSalir, DEFECTOS.minutosSalir),
    };
}

// ---------------------------------------------------------------------------
// Limpieza del texto: lo que ve la gente → lo que se puede leer en voz alta.
// `resolver` = { usuario(id), rol(id), canal(id) } → nombre o null (sin Discord en los tests).
// ---------------------------------------------------------------------------
const RE_EMOJI = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}])/gu;
function limpiarTexto(texto, { resolver = {}, idioma = 'es', max = DEFECTOS.maxCaracteres } = {}) {
    const p = PALABRAS[idioma] || PALABRAS.es;
    const nombre = (fn, id) => { try { return (fn && fn(id)) || ''; } catch { return ''; } };
    let s = String(texto || '');
    s = s.replace(/```[\s\S]*?```/g, ` ${p.codigo} `)                                   // bloques de código
        .replace(/\|\|[\s\S]*?\|\|/g, ` ${p.spoiler} `)                                // spoilers: no se destripan
        .replace(/<a?:([\w~]+):\d+>/g, ' ')                                            // emojis del servidor
        .replace(/<@!?(\d+)>/g, (_, id) => ` ${nombre(resolver.usuario, id)} `)
        .replace(/<@&(\d+)>/g, (_, id) => ` ${nombre(resolver.rol, id)} `)
        .replace(/<#(\d+)>/g, (_, id) => ` ${nombre(resolver.canal, id)} `)
        .replace(/<\/([\w -]+):\d+>/g, ' $1 ')                                          // menciones de comandos
        .replace(/<t:-?\d+(?::[a-zA-Z])?>/g, ' ')                                       // fechas de Discord
        .replace(/\[([^\]]+)\]\(\s*<?https?:\/\/[^)\s]+>?\s*\)/gi, ' $1 ')              // [texto](enlace) → texto
        .replace(/<?\b(?:https?:\/\/|www\.)[^\s<>]+>?/gi, ` ${p.enlace} `)              // enlaces
        .replace(/@(everyone|here)\b/g, ' $1 ')
        .replace(RE_EMOJI, ' ')
        .replace(/:[a-z0-9_+-]{2,32}:/gi, ' ')                                           // :emoji: escrito a mano
        .replace(/^\s*(?:#{1,3}|-#|>{1,3})\s+/gm, '')                                   // títulos, notas y citas
        .replace(/[*_~`|\\]+/g, ' ')                                                      // marcas de formato
        .replace(/(\p{L})\1{3,}/gu, '$1$1$1')                                            // «holaaaaaa» → «holaaa»
        .replace(/([!?.,])\1{2,}/g, '$1')                                                // «!!!!!» → «!»
        .replace(/\p{Cc}/gu, ' ')                                                         // caracteres de control
        .replace(/\s+/g, ' ')
        .trim();
    const tope = Math.max(1, Math.min(Number(max) || DEFECTOS.maxCaracteres, LIMITE_FLOWERY));
    if (s.length > tope) {
        const corte = s.slice(0, tope);
        const espacio = corte.lastIndexOf(' ');
        s = (espacio > tope * 0.6 ? corte.slice(0, espacio) : corte).trim();
    }
    // Solo signos (p. ej. un mensaje que era solo emojis): nada que leer.
    return /[\p{L}\p{N}]/u.test(s) ? s : '';
}

// Nombre que se lee: el apodo del servidor sin emojis ni signos raros (o el usuario si queda vacío).
function nombreLegible(miembro) {
    const limpio = (x) => String(x || '').replace(RE_EMOJI, ' ').replace(/<a?:\w+:\d+>/g, ' ').replace(/[*_~`|\\#@<>[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    return limpio(miembro?.displayName) || limpio(miembro?.user?.globalName) || limpio(miembro?.user?.username) || '';
}

// Lo que dice la voz: «Ana dice: hola» (o solo «hola» si no se lee el nombre).
function frase(nombre, texto, cfg) {
    const p = PALABRAS[cfg?.idioma] || PALABRAS.es;
    return cfg?.leerNombre !== false && nombre ? `${nombre} ${p.dice}: ${texto}` : texto;
}

// Lo que se le pide a Lavalink (LavaSrc lo pasa a la API de Flowery). El texto va codificado: así ni «?» ni «/»
// ni «#» rompen la dirección. Sin el prefijo `ftts://`: lo pone lavalink-client con `source: 'ftts'`.
// El texto viaja codificado en la dirección (a Lavalink y de ahí a Flowery): con letras no latinas (japonés, ruso,
// árabe…) cada una ocupa 6-9, así que se recorta hasta que lo codificado quepa en LIMITE_FLOWERY.
function consultaTts(texto, voz) {
    let s = String(texto).slice(0, LIMITE_FLOWERY);
    let cod = encodeURIComponent(s);
    while (cod.length > LIMITE_FLOWERY && s.length) {
        s = [...s].slice(0, Math.max(0, Math.floor([...s].length * (LIMITE_FLOWERY / cod.length)) - 1)).join('');
        cod = encodeURIComponent(s);
    }
    return `${cod}?voice=${encodeURIComponent(voz)}&audio_format=mp3&translate=false`;
}

// ---------------------------------------------------------------------------
// Cola de lectura de una llamada: por orden, con tope.
// ---------------------------------------------------------------------------
class ColaVoz {
    constructor(max = MAX_COLA) { this.max = max; this.items = []; }
    get size() { return this.items.length; }
    añadir(item) {
        if (this.items.length >= this.max) return false;
        this.items.push(item);
        return true;
    }
    siguiente() { return this.items.shift() || null; }
    vaciar() { const n = this.items.length; this.items = []; return n; }
}

// ---------------------------------------------------------------------------
// ¿Qué bot entra en esta llamada?
// voces: [{ id, principal, listo, enServidor, puedeEntrar, conMusica, musicaCanalId }]
// sesiones: [{ vozId, canalId }] de este servidor.
// Devuelve { vozId, motivo }: 'ya' (ya hay uno en la llamada), 'libre', o sin vozId: 'musica' (el principal pone
// música en esa llamada y no queda ayudante) u 'ocupadas'.
// ---------------------------------------------------------------------------
function elegirVoz({ canalId, voces = [], sesiones = [] }) {
    const ya = sesiones.find((s) => s.canalId === canalId);
    if (ya) return { vozId: ya.vozId, motivo: 'ya' };
    const ocupadas = new Set(sesiones.map((s) => s.vozId));
    const libres = voces.filter((v) => v.listo && v.enServidor && v.puedeEntrar && !ocupadas.has(v.id) && !(v.principal && v.conMusica));
    // Primero los ayudantes (por su orden) y el principal al final.
    const elegida = libres.find((v) => !v.principal) || libres.find((v) => v.principal);
    if (elegida) return { vozId: elegida.id, motivo: 'libre' };
    const principal = voces.find((v) => v.principal);
    return { vozId: null, motivo: principal?.conMusica && principal.musicaCanalId === canalId ? 'musica' : 'ocupadas' };
}

// ¿Se lee este mensaje? null = sí; si no, el motivo (no se avisa a nadie: es el chat normal de la llamada).
function motivoNoLeer({ cfg, canal, miembro }) {
    if (!cfg?.activo) return 'apagado';
    if (!canal || canal.type !== ChannelType.GuildVoice) return 'noEsVoz';
    if (cfg.canales?.length && !cfg.canales.includes(canal.id)) return 'canal';
    if (!miembro || miembro.user?.bot) return 'bot';
    // Solo quien está en ESA llamada (si no, cualquiera podría hablar por una llamada en la que no está).
    if (miembro.voice?.channelId !== canal.id) return 'fueraDeLlamada';
    if (cfg.rolId && !miembro.roles?.cache?.has(cfg.rolId) && !miembro.permissions?.has?.(PermissionFlagsBits.Administrator)) return 'rol';
    return null;
}

// ===========================================================================
// En vivo (Discord + Lavalink)
// ===========================================================================
const sesiones = new Map();        // `${guildId}:${vozId}` → sesión
const bloqueos = new Map();        // guildId → promesa (para que dos mensajes a la vez no metan dos bots)
const avisos = new Map();          // canalId → último aviso
const managersVistos = new WeakSet();
let clientePrincipal = null;
let revision = null;

const clave = (guildId, vozId) => `${guildId}:${vozId}`;
const sesionesDe = (guildId) => [...sesiones.values()].filter((s) => s.guildId === guildId);
const sesionEn = (guildId, canalId) => sesionesDe(guildId).find((s) => s.canalId === canalId) || null;

// Los bots que pueden hablar: el principal y los ayudantes que hayan arrancado.
function voces() {
    const lista = [];
    if (clientePrincipal?.lavalink) lista.push({ id: clientePrincipal.user?.id || 'principal', principal: true, cliente: clientePrincipal, manager: clientePrincipal.lavalink });
    try { lista.push(...require('./ayudantesVoz.js').enMarcha()); } catch { /* sin ayudantes */ }
    return lista;
}
const nodoListo = (manager) => !!manager?.nodeManager && [...manager.nodeManager.nodes.values()].some((n) => n.connected);

// El reproductor de música del principal (no el de la voz), si lo hay.
function musicaDe(guildId) {
    try { return require('./musica.js').playerMusica(clientePrincipal, guildId) || null; } catch { return null; }
}

function puedeEntrarCon(cliente, guildId, canalId) {
    const guild = cliente?.guilds?.cache?.get(guildId);
    const canal = guild?.channels?.cache?.get(canalId);
    const yo = guild?.members?.me;
    if (!canal || !yo) return false;
    const p = canal.permissionsFor(yo);
    if (!p?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) return false;
    // Llamada llena (salvo que pueda mover miembros, que entra igual).
    const llena = canal.userLimit > 0 && canal.members?.size >= canal.userLimit && !p.has(PermissionFlagsBits.MoveMembers);
    return !llena;
}

function estadoVoces(guildId, canalId) {
    const musica = musicaDe(guildId);
    return voces().map((v) => ({
        id: v.id, principal: v.principal,
        listo: !!v.cliente?.isReady?.() && nodoListo(v.manager),
        enServidor: !!v.cliente?.guilds?.cache?.has(guildId),
        puedeEntrar: puedeEntrarCon(v.cliente, guildId, canalId),
        conMusica: v.principal && !!musica,
        musicaCanalId: v.principal ? musica?.voiceChannelId || null : null,
    }));
}

const textos = (cfgServidor) => {
    const { t } = require('./i18n.js');
    return {
        ocupadas: t(cfgServidor, '🔇 Todas las voces están ocupadas en otras llamadas, así que no puedo leer aquí ahora. Un propietario del bot puede añadir más voces ayudantes.', '🔇 All voices are busy in other calls, so I can’t read here right now. A bot owner can add more helper voices.'),
        musica: t(cfgServidor, '🎵 Estoy poniendo música en esta llamada y no hay ninguna voz ayudante libre para leer los mensajes. No corto la música.', '🎵 I’m playing music in this call and there’s no free helper voice to read the messages. I won’t stop the music.'),
    };
};

// Avisa en el chat de la llamada, como mucho una vez cada AVISO_CADA_MS.
async function avisarUnaVez(canal, motivo, cfgServidor) {
    const ultimo = avisos.get(canal.id) || 0;
    if (Date.now() - ultimo < AVISO_CADA_MS) return;
    avisos.set(canal.id, Date.now());
    const texto = textos(cfgServidor)[motivo];
    if (texto) await canal.send({ content: texto, allowedMentions: { parse: [] } }).catch(() => {});
}

// Engancha los eventos de un manager de Lavalink (el principal o el de un ayudante) una sola vez.
function engancharManager(manager) {
    if (!manager || managersVistos.has(manager)) return;
    managersVistos.add(manager);
    const deSesion = (player) => (player?.getData?.('sokyoVoz') ? [...sesiones.values()].find((s) => s.player === player) || null : null);
    // Una frase ha terminado (la cola de Lavalink está vacía: aquí cada frase va sola). También tras un error o «saltar».
    manager.on('queueEnd', (player, track) => {
        const s = deSesion(player);
        // Sin `encoded`, la frase de ahora aún se está preparando: este final es de otra anterior (p. ej. tras un corte).
        if (!s || !s.actual || !s.actual.encoded) return;
        if (track?.encoded && track.encoded !== s.actual.encoded) return; // fin de otra frase anterior
        terminar(s, s.actual);
    });
    manager.on('trackStuck', (player) => { const s = deSesion(player); if (s) player.stopPlaying(false, false).catch(() => {}); });
    manager.on('trackError', (player, track, payload) => {
        if (!player?.getData?.('sokyoVoz')) return;
        console.warn(`🗣️ Bot que habla: no se pudo leer en ${player.guildId}: ${String(payload?.exception?.message || payload?.error || '').slice(0, 200)}`);
    });
    // Que la música no lo eche al minuto de silencio (onEmptyQueue del principal): se queda hasta minutosSalir.
    manager.on('playerQueueEmptyStart', (player) => {
        if (!player?.getData?.('sokyoVoz')) return;
        setImmediate(() => {
            const id = player.getData('internal_queueempty');
            if (id) { clearTimeout(id); player.setData('internal_queueempty', undefined); }
        });
    });
    // Alguien lo ha desconectado de la llamada: se va (no vuelve a entrar solo) hasta el siguiente mensaje.
    manager.on('playerDisconnect', (player) => { const s = deSesion(player); if (s) cerrar(s); });
    manager.on('playerReconnect', (player) => { const s = deSesion(player); if (s) cerrar(s); }); // el principal vuelve solo: aquí no
    // Lo han movido a otra llamada: sigue leyendo la de ahora.
    manager.on('playerMove', (player, _antes, ahora) => { const s = deSesion(player); if (s && ahora) s.canalId = ahora; });
    // Lo han sacado de la llamada, se ha caído o se ha cerrado: se olvida la sesión.
    manager.on('playerDestroy', (player) => {
        const s = deSesion(player);
        if (s && s.player === player) cerrar(s, { yaDestruido: true });
    });
}

function terminar(s, item) {
    if (!s || s.actual !== item) return;
    clearTimeout(item.temporizador);
    s.actual = null;
    setImmediate(() => procesar(s));
}

async function procesar(s) {
    if (s.actual || s.cerrada) return;
    const item = s.cola.siguiente();
    if (!item) return;
    s.actual = item;
    item.temporizador = setTimeout(() => {
        s.player?.stopPlaying?.(false, false).catch(() => {});
        terminar(s, item);
    }, MAX_HABLANDO_MS);
    try {
        const res = await s.player.search({ query: consultaTts(item.texto, s.cfg.voz), source: 'ftts' }, { id: item.autorId });
        const track = res?.tracks?.[0];
        if (!track || res.loadType === 'error' || res.loadType === 'empty') throw new Error(res?.exception?.message || 'sin pista');
        if (s.cerrada || s.actual !== item) return;
        item.encoded = track.encoded;
        await s.player.play({ clientTrack: track });
    } catch (e) {
        console.warn(`🗣️ Bot que habla: no se pudo preparar la frase en ${s.guildId}: ${e.message}`);
        terminar(s, item);
    }
}

async function cerrar(s, { yaDestruido = false } = {}) {
    if (!s || s.cerrada) return;
    s.cerrada = true;
    s.cola.vaciar();
    if (s.actual) clearTimeout(s.actual.temporizador);
    s.actual = null;
    if (sesiones.get(clave(s.guildId, s.vozId)) === s) sesiones.delete(clave(s.guildId, s.vozId));
    if (!yaDestruido) await s.player?.destroy?.('SokyoVozSalir').catch(() => {});
}

// Pone un bot en la llamada (o devuelve el que ya está). null + aviso si no queda ninguno.
async function sesionPara(guild, canal, cfg, cfgServidor, { avisar = true } = {}) {
    const anterior = bloqueos.get(guild.id) || Promise.resolve();
    let liberar;
    const turno = new Promise((r) => { liberar = r; });
    const cadena = anterior.then(() => turno);
    bloqueos.set(guild.id, cadena);
    await anterior;
    try {
        const ya = sesionEn(guild.id, canal.id);
        if (ya) { ya.cfg = cfg; return { sesion: ya }; }
        const { vozId, motivo } = elegirVoz({ canalId: canal.id, voces: estadoVoces(guild.id, canal.id), sesiones: sesionesDe(guild.id) });
        if (!vozId) {
            if (avisar) await avisarUnaVez(canal, motivo, cfgServidor);
            return { motivo };
        }
        const voz = voces().find((v) => v.id === vozId);
        engancharManager(voz.manager);
        // Un reproductor de voz que se quedó colgado (sin sesión) se cierra antes de crear el nuevo.
        const viejo = voz.manager.getPlayer(guild.id);
        if (viejo) {
            if (!viejo.getData('sokyoVoz')) return { motivo: 'ocupadas' }; // música: nunca se toca
            await viejo.destroy('SokyoVozRecrear').catch(() => {});
        }
        const player = voz.manager.createPlayer({ guildId: guild.id, voiceChannelId: canal.id, textChannelId: canal.id, selfDeaf: true, volume: 100 });
        player.setData('sokyoVoz', true);
        try { await player.connect(); } catch (e) {
            await player.destroy('SokyoVozFallo').catch(() => {});
            console.warn(`🗣️ Bot que habla: no se pudo entrar en ${canal.id}: ${e.message}`);
            return { motivo: 'error' };
        }
        const sesion = { guildId: guild.id, canalId: canal.id, vozId, principal: voz.principal, player, cola: new ColaVoz(), actual: null, ultimo: Date.now(), cfg, cerrada: false };
        sesiones.set(clave(guild.id, vozId), sesion);
        iniciarRevision();
        return { sesion };
    } finally { liberar(); if (bloqueos.get(guild.id) === cadena) bloqueos.delete(guild.id); }
}

// Resolver de nombres con la caché del servidor (para limpiarTexto). Un canal que quien escribe no puede ver no se
// dice en voz alta (Discord le enseña «Sin acceso»).
const resolverDe = (guild, autor = null) => ({
    usuario: (id) => nombreLegible(guild.members.cache.get(id)) || guild.client.users.cache.get(id)?.username || '',
    rol: (id) => guild.roles.cache.get(id)?.name || '',
    canal: (id) => {
        const c = guild.channels.cache.get(id);
        return c && autor && c.permissionsFor?.(autor)?.has(PermissionFlagsBits.ViewChannel) ? c.name : '';
    },
});

// messageCreate (events/messageCreate.js): un mensaje normal (no comando) en el chat de un canal de voz.
async function alMensaje(message, cfgServidor) {
    if (!message.guild || message.author?.bot || message.channel?.type !== ChannelType.GuildVoice) return;
    if (!F.activa('voz', message.guildId)) return;
    const cfg = normalizarConfig(cfgServidor?.vozHablada);
    if (motivoNoLeer({ cfg, canal: message.channel, miembro: message.member })) return;
    const texto = limpiarTexto(message.content, { resolver: resolverDe(message.guild, message.member), idioma: cfg.idioma, max: cfg.maxCaracteres });
    if (!texto) return;
    const { sesion } = await sesionPara(message.guild, message.channel, cfg, cfgServidor);
    if (!sesion) return;
    sesion.ultimo = Date.now();
    if (sesion.cola.añadir({ texto: frase(nombreLegible(message.member), texto, cfg), autorId: message.author.id })) procesar(sesion);
}

// Cada poco: fuera de las llamadas vacías y de las que llevan `minutosSalir` sin mensajes.
function iniciarRevision() {
    if (revision) return;
    revision = setInterval(() => {
        if (!sesiones.size) { clearInterval(revision); revision = null; return; }
        for (const s of [...sesiones.values()]) {
            const canal = clientePrincipal?.channels?.cache?.get(s.canalId);
            const humanos = canal?.members?.filter((m) => !m.user.bot).size ?? 0;
            const callado = !s.actual && !s.cola.size && Date.now() - s.ultimo > s.cfg.minutosSalir * 60_000;
            if (!canal || humanos === 0 || callado || !F.activa('voz', s.guildId)) cerrar(s);
        }
    }, REVISAR_MS);
    revision.unref?.();
}

// La música manda en el principal: si estaba leyendo en ese servidor, deja de leer (lo llaman /play y el panel).
async function cederPrincipal(client, guildId) {
    const s = [...sesiones.values()].find((x) => x.guildId === guildId && x.principal);
    if (s) await cerrar(s);
    const p = client?.lavalink?.getPlayer(guildId);
    if (p?.getData?.('sokyoVoz')) await p.destroy('SokyoVozCedeMusica').catch(() => {});
}

// Apagado en el panel (o en pausa): fuera de todas las llamadas de ese servidor.
async function cerrarServidor(guildId) {
    for (const s of sesionesDe(guildId)) await cerrar(s);
}

// Lo que usa el comando de voz (comandos/voz.js).
async function entrar(miembro, cfgServidor) {
    const cfg = normalizarConfig(cfgServidor?.vozHablada);
    const canal = miembro?.voice?.channel;
    if (!cfg.activo) return { error: 'apagado' };
    if (!canal || canal.type !== ChannelType.GuildVoice) return { error: 'sinVoz' };
    const motivo = motivoNoLeer({ cfg, canal, miembro });
    if (motivo) return { error: motivo };
    const r = await sesionPara(miembro.guild, canal, cfg, cfgServidor, { avisar: false });
    if (r.sesion) r.sesion.ultimo = Date.now();
    return r.sesion ? { sesion: r.sesion, canal } : { error: r.motivo || 'ocupadas' };
}
// Sacarlo o saltar: con las mismas reglas que para que lea (en esa llamada, canal permitido y el rol si lo hay).
// Devuelve { ok } o { error }.
function sesionDelMiembro(miembro, cfgServidor) {
    const cfg = normalizarConfig(cfgServidor?.vozHablada);
    const canal = miembro?.voice?.channel;
    const s = canal ? sesionEn(miembro.guild.id, canal.id) : null;
    if (!s) return { error: 'noEsta' };
    const motivo = motivoNoLeer({ cfg: { ...cfg, activo: true }, canal, miembro });
    return motivo ? { error: motivo } : { sesion: s };
}
async function salir(miembro, cfgServidor) {
    const r = sesionDelMiembro(miembro, cfgServidor);
    if (r.error) return r;
    await cerrar(r.sesion);
    return { ok: true };
}
function saltar(miembro, cfgServidor) {
    const r = sesionDelMiembro(miembro, cfgServidor);
    if (r.error) return r;
    if (!r.sesion.actual) return { error: 'callado' };
    r.sesion.player.stopPlaying(false, false).catch(() => {});
    return { ok: true };
}
// Para /voz estado y el panel: dónde hay un bot leyendo en este servidor.
function estadoServidor(guildId) {
    return sesionesDe(guildId).map((s) => ({ canalId: s.canalId, vozId: s.vozId, principal: s.principal, enCola: s.cola.size + (s.actual ? 1 : 0) }));
}

// Lo llama initMusica (utils/musica.js) con el cliente principal y su manager ya creado.
function iniciar(client) {
    clientePrincipal = client;
    engancharManager(client.lavalink);
}

module.exports = {
    IDIOMAS, VOCES, PALABRAS, DEFECTOS, LIMITES, MAX_COLA,
    normalizarConfig, limpiarTexto, nombreLegible, frase, consultaTts, ColaVoz, elegirVoz, motivoNoLeer,
    iniciar, engancharManager, alMensaje, cederPrincipal, cerrarServidor, entrar, salir, saltar, estadoServidor, voces, vozValida,
    _sesiones: sesiones,
};
