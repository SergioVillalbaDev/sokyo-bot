// 🔗 Comandos que se pueden pulsar (2.7.0). Cuando un texto del bot nombra un comando («/casino diaria», «`/menu`»,
// «/clan leave»…), se cambia por una mención de Discord `</casino daily:id>`: sale en azul, se pulsa y Discord la
// enseña en el idioma de cada uno. Se hace solo, en lo que se manda por una interacción (`preparar`, como
// utils/navegacion.js), con los comandos que el bot tiene registrados EN ESE servidor (y los globales).
// Si no se conoce el id (aún no se han leído los comandos, o el comando no está activo), el texto se queda igual.

// Comandos registrados (ApplicationCommand de discord.js) → lista de rutas { claves, mencion }.
function rutasDe(comandos) {
    const out = [];
    const nombres = (o) => [o.name, ...Object.values(o.nameLocalizations || o.name_localizations || {})].filter(Boolean).map((x) => x.toLowerCase());
    for (const c of comandos) {
        if (!c || !c.id || (c.type && c.type !== 1)) continue;
        const subs = (c.options || []).filter((o) => o.type === 1 || o.type === 2);
        const base = nombres(c);
        out.push({ claves: base.map((n) => [n]), mencion: `</${c.name}:${c.id}>`, hoja: !subs.length });
        for (const s of subs) {
            const ns = nombres(s);
            if (s.type === 1) {
                out.push({ claves: base.flatMap((b) => ns.map((n) => [b, n])), mencion: `</${c.name} ${s.name}:${c.id}>`, hoja: true });
            } else {
                for (const x of (s.options || []).filter((o) => o.type === 1)) {
                    const nx = nombres(x);
                    out.push({ claves: base.flatMap((b) => ns.flatMap((n) => nx.map((y) => [b, n, y]))), mencion: `</${c.name} ${s.name} ${x.name}:${c.id}>`, hoja: true });
                }
            }
        }
    }
    return out;
}

// Índice: «casino diaria» → mención. Se guarda por servidor mientras no cambie la caché de comandos.
const indices = new WeakMap();
function indice(cache) {
    if (!cache || !cache.size) return null;
    const previo = indices.get(cache);
    if (previo && previo.n === cache.size) return previo.mapa;
    const mapa = new Map();
    for (const r of rutasDe([...cache.values()])) for (const k of r.claves) {
        const clave = k.join(' ');
        if (!mapa.has(clave) || r.hoja) mapa.set(clave, r.mencion);
    }
    indices.set(cache, { n: cache.size, mapa });
    return mapa;
}

// Cambia en un texto las referencias a comandos por menciones. `mapas`: índices (servidor, globales).
const PALABRA = '[a-z0-9ñáéíóúü_-]+';
const RE = new RegExp(`(\`?)(?<=^|[\\s(«"*'>\`¡¿])/(${PALABRA}(?: ${PALABRA}){0,2})(?![\\w/-]|[.:]\\w)\\1?`, 'giu');
function enlazar(texto, mapas) {
    if (typeof texto !== 'string' || !texto.includes('/') || !mapas.length) return texto;
    return texto.replace(RE, (todo, tilde, ruta) => {
        const pal = ruta.toLowerCase().split(' ');
        // La ruta más larga que exista (las palabras de después son de la frase: «/casino y gana»).
        for (let n = pal.length; n >= 1; n--) {
            const clave = pal.slice(0, n).join(' ');
            for (const m of mapas) {
                const men = m.get(clave);
                if (!men) continue;
                const resto = ruta.split(' ').slice(n).join(' ');
                // Si iba entre comillas de código (`/menu`), la mención va sin ellas (si no, no se puede pulsar).
                const cerrado = tilde && todo.endsWith('`') && !resto;
                if (tilde && !cerrado) return todo; // `/x y z` con más cosas dentro: se deja como estaba
                return men + (resto ? ` ${resto}` : '');
            }
        }
        return todo;
    });
}

// 2.7.0: los avisos de «te falta oro» o «no tienes permiso» dicen siempre qué hacer después.
const PISTAS = [
    { si: /No tienes 🪙|No tienes suficiente oro|no te llega el oro/i, ya: /\/(diario|daily)|Consigue oro|consigue oro/i, es: 'Consigue oro gratis cada día con /diario (y mira en /menu lo que tienes listo para recoger).' },
    { si: /You don’t have 🪙|You don't have 🪙|not enough gold/i, ya: /\/(daily|diario)|Get gold|get gold/i, en: 'Get free gold every day with /daily (and check /menu for what’s ready to collect).' },
    { si: /No tienes permiso/i, ya: /admin|staff|moderador/i, es: 'Esto lo hace el equipo del servidor: pídeselo a un admin o moderador.' },
    { si: /You don’t have permission|You don't have permission/i, ya: /admin|staff|moderator/i, en: 'This is for the server team: ask an admin or moderator.' },
    { si: /^❌ (Algo ha ido mal|Ha habido un error|Error al)/i, ya: /prueba|vuelve|\/menu/i, es: 'Prueba otra vez en unos segundos. Si sigue pasando, vuelve a abrir /menu.' },
    { si: /^❌ (Something went wrong|Error )/i, ya: /try|again|\/menu/i, en: 'Try again in a few seconds. If it keeps happening, open /menu again.' },
];
function pistas(texto) {
    if (typeof texto !== 'string' || texto.length > 1700) return texto;
    for (const p of PISTAS) if (p.si.test(texto) && !p.ya.test(texto)) return `${texto}\n${p.es || p.en}`;
    return texto;
}

function mapasDe(interaction) {
    const out = [];
    const g = interaction.guild?.commands?.cache;
    const a = interaction.client?.application?.commands?.cache;
    const mg = indice(g); if (mg) out.push(mg);
    const ma = indice(a); if (ma) out.push(ma);
    return out;
}

// Aplica `enlazar` a lo que se va a mandar (texto, embeds y campos). No toca títulos (Discord no los pinta ahí).
function transformar(payload, mapas) {
    if (!payload) return payload;
    if (typeof payload === 'string') return enlazar(pistas(payload), mapas);
    if (typeof payload !== 'object') return payload;
    let p = payload;
    if (typeof p.content === 'string') p = { ...p, content: enlazar(pistas(p.content), mapas) };
    if (Array.isArray(p.embeds) && p.embeds.length) {
        p = { ...p, embeds: p.embeds.map((e) => {
            const j = e && typeof e.toJSON === 'function' ? e.toJSON() : e;
            if (!j || typeof j !== 'object') return e;
            return {
                ...j,
                ...(j.description ? { description: enlazar(j.description, mapas) } : {}),
                ...(Array.isArray(j.fields) ? { fields: j.fields.map((f) => ({ ...f, value: enlazar(f.value, mapas) })) } : {}),
            };
        }) };
    }
    return p;
}

// 2.8.8: un aviso suelto de «no tienes oro» (cofres, cartas, bromas, liga…) lleva los botones para conseguirlo
// ahí mismo, como el casino y la tienda. Solo en respuestas nuevas sin botones propios, y dentro de un servidor.
const idsFila = (f) => (f?.components || f?.data?.components || []).map((c) => String(c?.data?.custom_id || c?.custom_id || ''));
const esFilaNav = (f) => { const ids = idsFila(f); return ids.length > 0 && ids.every((id) => id.startsWith('menu:')); };
const FALTA_ORO = /^(❌ )?(No tienes 🪙|You don’t have 🪙|You don't have 🪙)/;
function conBotonesOro(p, metodo, interaction) {
    // editReply solo justo después de un deferReply (la primera respuesta de verdad): luego podría pisar un menú.
    // (y solo en comandos: tras un deferUpdate de un botón, editReply edita el mensaje del juego o del menú).
    const primeraTrasEspera = metodo === 'editReply' && interaction.deferred && !interaction.replied && interaction.isChatInputCommand?.() === true;
    if (!interaction.guildId || !(['reply', 'followUp'].includes(metodo) || primeraTrasEspera) || !p || typeof p !== 'object') return p;
    if (typeof p.content !== 'string' || p.content.length > 600 || !FALTA_ORO.test(p.content)) return p;
    // 2.9.0: la fila «🏠/❔» de utils/navegacion.js (se pone antes) no cuenta como botones propios.
    const comps = Array.isArray(p.components) ? p.components : [];
    const nav = comps.filter(esFilaNav);
    if (comps.length > nav.length || comps.length >= 5) return p;
    if (Array.isArray(p.embeds) && p.embeds.length) return p;
    const idioma = /^(❌ )?No tienes/.test(p.content) ? 'es' : 'en';
    return { ...p, components: [require('./casino.js').filaSinOro(idioma), ...nav] };
}
function preparar(interaction) {
    if (!interaction || interaction.__menciones) return;
    interaction.__menciones = true;
    cargar(interaction.guild);
    for (const metodo of ['reply', 'editReply', 'update', 'followUp']) {
        const original = interaction[metodo];
        if (typeof original !== 'function') continue;
        interaction[metodo] = function (payload, ...resto) {
            let p = payload;
            try { p = conBotonesOro(transformar(payload, mapasDe(interaction)), metodo, interaction); } catch (_) { p = payload; }
            return original.call(this, p, ...resto);
        };
    }
}

// Lee los comandos del servidor si aún no se tienen (una vez); los globales al arrancar.
function cargar(guild) {
    if (!guild?.commands || guild.commands.cache.size || guild.__cmdsLeidos) return;
    guild.__cmdsLeidos = true;
    guild.commands.fetch().catch(() => { guild.__cmdsLeidos = false; });
}

module.exports = { rutasDe, indice, enlazar, pistas, transformar, preparar, cargar, conBotonesOro };
