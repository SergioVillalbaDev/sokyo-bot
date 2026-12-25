// ============================================================================
// automod — Automoderador de mensajes.
// Revisa cada mensaje de un servidor contra los filtros configurados (palabras
// prohibidas, invitaciones, enlaces, spam/flood, menciones masivas y mayúsculas).
// Cuando un filtro salta: borra el mensaje y, si su acción no es solo "borrar",
// aplica una sanción real reutilizando el motor de moderación (mod-log + MD ya
// incluidos). Devuelve true si actuó, para que messageCreate corte el resto.
// ============================================================================
const { PermissionsBitField } = require('discord.js');
const { aplicarSancion } = require('./moderationManager.js');
const { esPro, estadoIA, consumirIA } = require('./billing.js');
const { iaDisponible, moderarTexto } = require('./ia.js');
const { t } = require('./i18n.js');

// Historial reciente por usuario para el anti-spam (en memoria).
// Clave `${guildId}:${userId}` -> [{ t: timestamp, contenido }]
const historial = new Map();

// Detección de invitaciones de Discord y de URLs.
const INVITE_RE = /(?:discord(?:app)?\.com\/invite|discord\.(?:gg|io|me|li))\/\S+/i;
const URL_RE = /https?:\/\/[^\s]+|www\.[^\s]+/i;

// Palabras/frases típicas de estafa (cripto, nitro falso, cuentas hackeadas).
// Se usa cuando el servidor no define su propia lista en `estafas.palabrasClave`.
const ESTAFA_DEFECTO = [
    'free nitro', 'nitro gratis', 'nitro free', 'discord nitro free', 'steam gift', 'regalo de steam',
    'free steam', 'gift card gratis', 'airdrop', 'claim your reward', 'reclama tu premio', 'free crypto',
    'cripto gratis', 'invest in crypto', 'invierte en cripto', 'invertir en cripto', 'doblar tu dinero',
    'double your money', 'trading signals', 'señales de trading', 'ganancias garantizadas', 'guaranteed profit',
    'ganar dinero rapido', 'earn money fast', 'make money fast', 'onlyfans leaked', 'telegram @', 'whatsapp +',
];

// Enlaces/dominios falsos típicos de estos timos (suplantan a Discord/Steam).
const ENLACE_ESTAFA_RE = /(d[il]sc[o0]rd[-.]?nitro|discord(?:app)?[-.]gift|discordgift|steam(?:community)?[-.][a-z]{2,}\.[a-z]|stearncommunity|free[-.]?nitro|nitro[-.]?free|claim[-.]?discord)/i;

// Limpieza periódica del historial de spam (entradas de más de 60s).
setInterval(() => {
    const corte = Date.now() - 60000;
    for (const [clave, arr] of historial) {
        const vivos = arr.filter((e) => e.t > corte);
        if (vivos.length) historial.set(clave, vivos);
        else historial.delete(clave);
    }
}, 60000).unref();

// El dominio de cada enlace del mensaje (sin «www.»), en minúsculas.
function dominiosDe(contenido) {
    const out = [];
    for (const m of String(contenido || '').matchAll(/(?:https?:\/\/|www\.)[^\s<>]+/gi)) {
        let u = m[0];
        if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
        try { out.push(new URL(u).hostname.toLowerCase().replace(/^www\./, '')); } catch { out.push(''); }
    }
    return out;
}
// ¿Todos los enlaces son de la lista blanca? (una entrada «youtube.com» vale para «m.youtube.com»; con ruta,
// «tenor.com/view», se mira solo el dominio).
function enlacesPermitidos(contenido, lista = []) {
    const permitidos = (lista || []).map((d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0]).filter(Boolean);
    const dominios = dominiosDe(contenido);
    if (!dominios.length) return true;
    return dominios.every((h) => h && permitidos.some((d) => h === d || h.endsWith(`.${d}`)));
}

// ¿El miembro está exento del automod? Admins, roles de moderación y roles exentos.
function exento(member, am, cfg) {
    if (!member) return false;
    if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
    const mods = (cfg && cfg.rolesModeracion) || [];
    if (mods.some((id) => member.roles.cache.has(id))) return true;
    return (am.rolesExentos || []).some((id) => member.roles.cache.has(id));
}

// Borra el mensaje infractor y, según la acción del filtro, aplica una sanción.
async function castigar(message, client, regla, am, motivo) {
    await message.delete().catch(() => {});
    // La toxicidad pone mala a la guardiana del servidor.
    try { require('./mascota.js').registrarIncidente(message.guild.id); } catch { /* opcional */ }

    // Aviso efímero al usuario en el canal (se autoborra a los 6s).
    if (am.avisarEnCanal) {
        message.channel
            // allowedMentions acota el ping al propio autor: si `motivo` viene de la IA
            // y contiene texto tipo @everyone/@rol inyectado, no se convierte en mención real.
            .send({ content: `<@${message.author.id}> ⚠️ ${motivo}.`, allowedMentions: { users: [message.author.id] } })
            .then((m) => setTimeout(() => m.delete().catch(() => {}), 6000))
            .catch(() => {});
    }

    const accion = regla.accion || 'borrar';
    if (accion === 'borrar') return; // solo eliminar, sin registro de sanción

    try {
        await aplicarSancion(client, {
            guildId: message.guild.id,
            usuarioId: message.author.id,
            tipo: {
                nombre: 'Automod',
                accion,
                duracionMin: accion === 'timeout' ? (regla.timeoutMin || 5) : 0,
                borrarMensajesHoras: regla.borrarMensajesHoras || 0,
            },
            motivo: `[Automod] ${motivo}`,
            moderador: { id: client.user.id, tag: 'Automod' },
        });
    } catch (e) {
        console.error('Automod: error aplicando sanción:', e.message);
    }
}

// Revisa un mensaje. Devuelve true si el automod actuó (borró el mensaje).
// Primera regla de texto que salta (palabras, estafas, invitaciones, enlaces, menciones, mayúsculas) o null.
// Sin efectos: no castiga ni apunta nada. { regla, motivo, id }
function primeraRegla(contenido, am, cfg, { tieneImagen = false, everyone = false, totalMenciones = 0, edicion = false } = {}) {
    contenido = String(contenido || '');
    // 1. Palabras prohibidas (coincidencia por subcadena, sin distinguir mayúsculas).
    if (am.palabras?.activo && am.palabras.lista?.length) {
        const texto = contenido.toLowerCase();
        const hit = am.palabras.lista.find((p) => p && texto.includes(p.toLowerCase()));
        if (hit) return { id: 'palabras', regla: am.palabras, motivo: t(cfg, `Palabra prohibida: "${hit}"`, `Banned word: "${hit}"`) };
    }
    // 1.5. Estafas / cripto / nitro falso / cuentas hackeadas.
    if (am.estafas?.activo) {
        const e = am.estafas;
        const texto = contenido.toLowerCase();
        const lista = (e.palabrasClave && e.palabrasClave.length) ? e.palabrasClave : ESTAFA_DEFECTO;
        const hit = lista.find((p) => p && texto.includes(p.toLowerCase()));
        const tieneEnlace = URL_RE.test(contenido) || INVITE_RE.test(contenido);
        const enlaceFalso = e.nitroFalso && ENLACE_ESTAFA_RE.test(contenido);
        let motivo = null;
        if (enlaceFalso) motivo = t(cfg, 'Enlace de estafa (falso Nitro/Steam)', 'Scam link (fake Nitro/Steam)');
        else if (hit && (!e.conEnlace || tieneEnlace || (e.conImagen && tieneImagen))) motivo = t(cfg, `Posible estafa: "${hit}"`, `Possible scam: "${hit}"`);
        if (motivo) return { id: 'estafas', regla: { accion: e.accion, timeoutMin: e.timeoutMin, borrarMensajesHoras: e.borrarHoras }, motivo };
    }
    // 2. Invitaciones a otros servidores.
    if (am.invitaciones?.activo && INVITE_RE.test(contenido)) return { id: 'invitaciones', regla: am.invitaciones, motivo: t(cfg, 'No se permiten invitaciones de Discord', 'Discord invites are not allowed') };
    // 3. Enlaces externos (con lista blanca de dominios). 2.5.2: cada enlace tiene que ser de un dominio permitido
    // (o un subdominio suyo). Antes bastaba con que el dominio apareciera en cualquier parte: «youtube.com https://estafa.ru» pasaba.
    if (am.enlaces?.activo && URL_RE.test(contenido) && !enlacesPermitidos(contenido, am.enlaces.listaBlanca)) {
        return { id: 'enlaces', regla: am.enlaces, motivo: t(cfg, 'No se permiten enlaces', 'Links are not allowed') };
    }
    // 4. Menciones masivas (al editar ya no avisan a nadie: no cuentan).
    if (am.menciones?.activo && !edicion) {
        const todos = everyone && am.menciones.bloquearEveryone;
        if (todos || totalMenciones > (am.menciones.max || 5)) {
            return { id: 'menciones', regla: am.menciones, motivo: todos
                ? t(cfg, 'No se permite @everyone/@here', '@everyone/@here is not allowed')
                : t(cfg, `Demasiadas menciones (${totalMenciones})`, `Too many mentions (${totalMenciones})`) };
        }
    }
    // 5. Exceso de mayúsculas (solo en mensajes con suficientes letras).
    if (am.mayusculas?.activo && contenido.length >= (am.mayusculas.minLongitud || 10)) {
        const letras = contenido.replace(/[^a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]/g, '');
        if (letras.length >= 8) {
            const mays = (letras.match(/[A-ZÁÉÍÓÚÑÜ]/g) || []).length;
            const pct = (mays / letras.length) * 100;
            if (pct >= (am.mayusculas.porcentaje || 70)) return { id: 'mayusculas', regla: am.mayusculas, motivo: t(cfg, `Demasiadas mayúsculas (${Math.round(pct)}%)`, `Too many capital letters (${Math.round(pct)}%)`) };
        }
    }
    return null;
}

async function revisarMensaje(message, cfg, client, { edicion = false } = {}) {
    const am = cfg && cfg.automod;
    if (!message.guild || !am || !am.activo) return false;
    if ((am.canalesExentos || []).includes(message.channelId)) return false;
    if (exento(message.member, am, cfg)) return false;

    const contenido = message.content || '';
    // 2.8.9: las reglas que miran solo el texto están en primeraRegla (las usa también «Probar un mensaje» del panel).
    const r = primeraRegla(contenido, am, cfg, {
        tieneImagen: !!message.attachments?.some((a) => (a.contentType || '').startsWith('image')),
        everyone: !!message.mentions?.everyone, totalMenciones: (message.mentions?.users?.size || 0) + (message.mentions?.roles?.size || 0), edicion,
    });
    if (r) { await castigar(message, client, r.regla, am, r.motivo); return true; }

    // 6. Anti-spam / flood (ventana deslizante en memoria). Una edición no es un mensaje más.
    if (am.spam?.activo && !edicion) {
        const clave = `${message.guildId}:${message.author.id}`;
        const ahora = Date.now();
        const ventanaMs = (am.spam.enSegundos || 5) * 1000;
        const lista = (historial.get(clave) || []).filter((e) => ahora - e.t < ventanaMs);
        lista.push({ t: ahora, contenido });
        historial.set(clave, lista);

        const flood = lista.length > (am.spam.maxMensajes || 5);
        const repetido = am.spam.repetidos && contenido.length > 0 && lista.length >= 3
            && lista.slice(-3).every((e) => e.contenido === contenido);
        if (flood || repetido) {
            historial.delete(clave);
            await castigar(message, client, am.spam, am, flood
                ? t(cfg, 'Spam (demasiados mensajes seguidos)', 'Spam (too many messages in a row)')
                : t(cfg, 'Mensajes repetidos', 'Repeated messages'));
            return true;
        }
    }

    return false;
}

// Categorías de moderación que el admin dejó activas -> array de strings.
function categoriasActivas(ia) {
    const c = (ia && ia.categorias) || {};
    return Object.keys(c).filter((k) => c[k]);
}

// Moderación por IA (Pro). NO bloquea el flujo de mensajes: se llama SIN await
// desde messageCreate y, si la IA detecta una infracción de contexto (toxicidad,
// acoso, amenazas, NSFW...), borra/sanciona después. Acota el coste: solo con
// plan Pro, solo si queda cuota de IA y solo en mensajes con texto suficiente.
async function revisarConIA(message, cfg, client) {
    const am = cfg && cfg.automod;
    const ia = am && am.ia;
    if (!message.guild || !am || !am.activo || !ia || !ia.activo) return;
    if (!iaDisponible() || !esPro(cfg)) return;                // gate: clave de IA + plan Pro
    if ((am.canalesExentos || []).includes(message.channelId)) return;
    if (exento(message.member, am, cfg)) return;

    const contenido = (message.content || '').trim();
    if (contenido.length < (ia.minLongitud || 12)) return;     // mensajes muy cortos: no gastamos IA
    if (estadoIA(cfg).restantes <= 0) return;                  // sin cuota de IA este mes

    const cats = categoriasActivas(ia);
    if (!cats.length) return;

    let veredicto;
    try {
        veredicto = await moderarTexto(contenido, { categorias: cats, sensibilidad: ia.sensibilidad || 'media' });
    } catch (e) {
        console.error('Automod IA: error consultando la IA:', e.message);
        return;
    }
    // La llamada a la IA tiene coste: consumimos 1 uso de cuota (haya o no infracción).
    await consumirIA(message.guild.id, cfg).catch(() => {});

    if (!veredicto || !veredicto.accionar) return;
    await castigar(message, client, { accion: ia.accion, timeoutMin: ia.timeoutMin }, am, t(cfg, `IA: ${veredicto.motivo}`, `AI: ${veredicto.motivo}`));
}

// Publica una alerta del automod en el canal configurado (raids, etc.).
async function enviarAlerta(client, guild, am, payload) {
    const id = am && am.canalAlertasId;
    if (!id || !guild) return;
    const canal = guild.channels.cache.get(id);
    if (!canal) return;
    await canal.send(payload).catch(() => {});
}

module.exports = { enlacesPermitidos, primeraRegla, revisarMensaje, revisarConIA, enviarAlerta, ESTAFA_DEFECTO };
