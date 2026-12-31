// Perfil de «Mi cuenta» (2.9.24): reglas puras (qué se puede guardar, etiquetas, widgets) y el
// tratamiento de las fotos subidas. Rutas en api/routes/perfil.js; modelo en models/PerfilUsuario.js.
// La web lo pinta con sokyo-panelFRONTEND/src/components/perfil/ (las letras y widgets van copiados allí).
const { extensionImagen } = require('./imagenes.js');

// Letras del nombre: las de los «estilos de nombre» de Discord, con fuentes libres parecidas
// (public/fonts/perfil, licencia OFL al lado de cada una).
const FUENTES = ['normal', 'tempo', 'sakura', 'jellybean', 'moderna', 'medieval', '8bit', 'vampiro', 'monkeybars', 'mainframe', 'headbang', 'diario'];
// Botones de la columna derecha del perfil. «mascotas» solo para los propietarios del bot (no sale de
// fábrica ni se puede guardar sin serlo: SOLO_PROPIETARIOS se mira en el servidor). «actividad» (2.9.28):
// opcional, la gráfica de mensajes y el nivel en cada servidor (no sale de fábrica).
const WIDGETS = ['tarjeta', 'tienda', 'tickets', 'cartas', 'musica', 'ajustes', 'mascotas', 'actividad'];
const WIDGETS_DE_FABRICA = ['tarjeta', 'tienda', 'tickets', 'cartas', 'musica'];
const SOLO_PROPIETARIOS = new Set(['mascotas']);
const MAX_ETIQUETAS = 8;   // propias
const MAX_ROLES = 10;      // del servidor, como mucho, en el perfil

// Subidas: tamaño del archivo y de la imagen (la Pi va justa de disco y de memoria).
const MB = 1024 * 1024;
const LIMITE_GIF = 8 * MB;
const LIMITE_IMAGEN = 4 * MB;
const MAX_LADO = { avatar: 512, portada: 1600 };  // lo que se guarda (las fijas se reducen a esto)
const MAX_LADO_ORIGEN = 8000;                       // más grande no se abre (no se descomprime en memoria)
const MAX_PIXELES_ORIGEN = 40e6;
const MAX_LADO_GIF = 1600;
const MAX_FOTOGRAMAS_GIF = 500;
// 2.9.29: vídeos cortos (MP4 o WebM) como foto o portada. Se guardan tal cual (la Pi no recodifica) y
// la web los pone sin sonido y en bucle. Solo los usa la web: el bot no dibuja estas fotos en Discord.
const LIMITE_VIDEO = 8 * MB;
const MAX_SEGUNDOS_VIDEO = 15;
// 2.9.31: se puede subir un vídeo más largo (o, si el servidor tiene ffmpeg, más pesado) eligiendo un
// tramo de 15 s como mucho (utils/recorteVideo.js). Lo que se GUARDA sigue siendo 8 MB como mucho.
const LIMITE_VIDEO_ORIGEN = 30 * MB;
const MAX_SEGUNDOS_ORIGEN = 600;
// Marcas de «ftyp» que son MP4 (no MOV de QuickTime ni HEIC, que también llevan «ftyp»).
const MARCAS_MP4 = new Set(['isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'M4V ', 'M4VH', 'M4VP', 'dash', 'MSNV', 'mmp4']);
const esVideo = (ext) => ext === 'mp4' || ext === 'webm';

// ¿Es un vídeo MP4 o WebM? Por los bytes: «ftyp» con una marca MP4, o la cabecera EBML con «webm».
function extensionVideo(b) {
    if (!Buffer.isBuffer(b) || b.length < 16) return null;
    if (b.toString('ascii', 4, 8) === 'ftyp') {
        const marcas = [b.toString('ascii', 8, 12)];
        const fin = Math.min(b.length, b.readUInt32BE(0));
        for (let i = 16; i + 4 <= fin; i += 4) marcas.push(b.toString('ascii', i, i + 4));
        return marcas.some((m) => MARCAS_MP4.has(m)) && !marcas.some((m) => /^(heic|heix|mif1|msf1|avif|qt {2})$/.test(m)) ? 'mp4' : null;
    }
    if (b.readUInt32BE(0) === 0x1a45dfa3 && b.subarray(0, 64).includes('webm')) return 'webm';
    return null;
}

// Duración en segundos (null si no se puede leer). MP4: la caja «mvhd» (dentro de «moov»).
// WebM: TimecodeScale (2AD7B1) y Duration (4489) del bloque Info.
function duracionVideo(b, ext) {
    try {
        if (ext === 'mp4') {
            const cajas = (ini, fin, busca) => {
                for (let i = ini; i + 8 <= fin;) {
                    let tam = b.readUInt32BE(i);
                    const tipo = b.toString('ascii', i + 4, i + 8);
                    let cab = 8;
                    if (tam === 1) { tam = Number(b.readBigUInt64BE(i + 8)); cab = 16; } else if (tam === 0) tam = fin - i;
                    if (tam < cab || i + tam > fin) return null;
                    if (tipo === busca[0]) return busca.length === 1 ? i + cab : cajas(i + cab, i + tam, busca.slice(1));
                    i += tam;
                }
                return null;
            };
            const mvhd = cajas(0, b.length, ['moov', 'mvhd']);
            if (mvhd === null) return null;
            const v1 = b[mvhd] === 1;
            const escala = b.readUInt32BE(mvhd + (v1 ? 20 : 12));
            const dur = v1 ? Number(b.readBigUInt64BE(mvhd + 24)) : b.readUInt32BE(mvhd + 16);
            return escala ? dur / escala : null;
        }
        if (ext === 'webm') {
            const zona = b.subarray(0, Math.min(b.length, 64 * 1024));
            let escala = 1000000; // de fábrica, 1 ms
            const ts = zona.indexOf(Buffer.from([0x2a, 0xd7, 0xb1]));
            if (ts >= 0) { const largo = zona[ts + 3] & 0x7f; if (zona[ts + 3] & 0x80 && largo >= 1 && largo <= 4) escala = zona.readUIntBE(ts + 4, largo); }
            for (let i = zona.indexOf(Buffer.from([0x44, 0x89])); i >= 0; i = zona.indexOf(Buffer.from([0x44, 0x89]), i + 1)) {
                const tam = zona[i + 2];
                if (tam === 0x84) return (zona.readFloatBE(i + 3) * escala) / 1e9;
                if (tam === 0x88) return (zona.readDoubleBE(i + 3) * escala) / 1e9;
            }
        }
    } catch { /* cabecera rota */ }
    return null;
}

// Tipo real de lo que se sube: imagen (gif, png, jpg, webp) o vídeo (mp4, webm). null si no es nada de eso.
const tipoArchivo = (b) => extensionImagen(b) || extensionVideo(b);

// Solo estas dos (no vale «toString» ni otras claves heredadas de un objeto).
const esTipoFoto = (t) => t === 'avatar' || t === 'portada';
const esColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
// Texto de una línea: sin caracteres de control, recortado por letras (no parte un emoji).
function linea(v, max) {
    const s = String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    return Array.from(s).slice(0, max).join('').trim();
}
const num = (v, min, max, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : def; };
const esSnowflake = (v) => typeof v === 'string' && /^\d{15,22}$/.test(v);
// Emoji o sticker de un servidor: solo imágenes del CDN de Discord.
const IMAGEN_ESTADO = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\/(emojis|stickers)\/\d{15,22}\.(png|gif|webp)(\?size=\d{2,4})?$/;

// Cambios que llegan de la web → $set de Mongo. Lo que no se reconoce no se guarda.
// `owner`: si quien guarda es propietario del bot (deja guardar los widgets SOLO_PROPIETARIOS).
function limpiarCambios(b = {}, { owner = false } = {}) {
    const set = {};
    for (const tipo of ['avatar', 'portada']) {
        const e = b[tipo];
        if (e && typeof e === 'object') {
            if (e.x !== undefined) set[`${tipo}.x`] = num(e.x, 0, 100, 50);
            if (e.y !== undefined) set[`${tipo}.y`] = num(e.y, 0, 100, 50);
            if (e.zoom !== undefined) set[`${tipo}.zoom`] = num(e.zoom, 1, 3, 1);
        }
    }
    const fa = b.fondoAvatar;
    if (fa && typeof fa === 'object') {
        if (fa.tipo !== undefined) set['fondoAvatar.tipo'] = ['ninguno', 'solido', 'degradado'].includes(fa.tipo) ? fa.tipo : 'ninguno';
        if (esColor(fa.c1)) set['fondoAvatar.c1'] = fa.c1;
        if (esColor(fa.c2)) set['fondoAvatar.c2'] = fa.c2;
    }
    const n = b.nombre;
    if (n && typeof n === 'object') {
        if (n.texto !== undefined) set['nombre.texto'] = linea(n.texto, 32);
        if (n.fuente !== undefined) set['nombre.fuente'] = FUENTES.includes(n.fuente) ? n.fuente : 'normal';
        if (n.tipo !== undefined) set['nombre.tipo'] = n.tipo === 'degradado' ? 'degradado' : 'solido';
        if (esColor(n.c1)) set['nombre.c1'] = n.c1;
        if (esColor(n.c2)) set['nombre.c2'] = n.c2;
    }
    const e = b.estado;
    if (e && typeof e === 'object') {
        if (e.texto !== undefined) set['estado.texto'] = linea(e.texto, 60);
        if (e.emoji !== undefined) { const em = linea(e.emoji, 8); set['estado.emoji'] = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(em) ? em : ''; }
        if (e.imagen !== undefined) set['estado.imagen'] = IMAGEN_ESTADO.test(String(e.imagen || '')) ? String(e.imagen) : '';
    }
    if (b.servidorFijo !== undefined) set.servidorFijo = esSnowflake(b.servidorFijo) ? b.servidorFijo : null;
    const r = b.roles;
    if (r && typeof r === 'object') {
        if (r.guildId !== undefined) set['roles.guildId'] = esSnowflake(r.guildId) ? r.guildId : null;
        if (Array.isArray(r.ocultos)) set['roles.ocultos'] = [...new Set(r.ocultos.filter(esSnowflake))].slice(0, 100);
        if (Array.isArray(r.cambios)) {
            set['roles.cambios'] = r.cambios.filter((c) => c && esSnowflake(c.id)).slice(0, 50)
                .map((c) => ({ id: c.id, texto: linea(c.texto, 24), color: esColor(c.color) ? c.color : '' }));
        }
    }
    if (Array.isArray(b.etiquetas)) {
        set.etiquetas = b.etiquetas.map((x) => ({ texto: linea(x?.texto, 24), color: esColor(x?.color) ? x.color : '' }))
            .filter((x) => x.texto).slice(0, MAX_ETIQUETAS);
    }
    if (b.widgets !== undefined) set.widgets = widgetsValidos(b.widgets, { owner });
    if (b.tutorialVisto !== undefined) set.tutorialVisto = !!b.tutorialVisto;
    return set;
}

// Orden de los widgets: solo los que existen (y los de propietarios solo si lo es), sin repetir.
// Una lista vacía vale (los quitó todos).
function widgetsValidos(lista, { owner = false } = {}) {
    if (!Array.isArray(lista)) return [...WIDGETS_DE_FABRICA];
    return [...new Set(lista.filter((w) => WIDGETS.includes(w) && (owner || !SOLO_PROPIETARIOS.has(w))))];
}
// Widgets que puede elegir esta persona.
const widgetsDisponibles = ({ owner = false } = {}) => WIDGETS.filter((w) => owner || !SOLO_PROPIETARIOS.has(w));

// Roles de un miembro que valen como etiqueta: sin @everyone ni los de bots, del más alto al más bajo.
function rolesDeMiembro(member) {
    if (!member?.roles?.cache) return [];
    const gid = member.guild?.id;
    return [...member.roles.cache.values()]
        .filter((r) => r.id !== gid && !r.managed && r.name !== '@everyone')
        .sort((a, b) => (b.position || 0) - (a.position || 0))
        .slice(0, MAX_ROLES)
        .map((r) => ({ id: r.id, nombre: linea(r.name, 24), color: r.color ? `#${Number(r.color).toString(16).padStart(6, '0')}` : '' }));
}

// Lo que se enseña bajo el nombre: los roles (menos los ocultos, con su texto o color cambiado) y luego las propias.
function etiquetasDePerfil({ roles = [], ocultos = [], cambios = [], propias = [] } = {}) {
    const fuera = new Set(ocultos);
    const cambio = new Map(cambios.map((c) => [c.id, c]));
    const deRoles = roles.filter((r) => !fuera.has(r.id)).map((r) => {
        const c = cambio.get(r.id);
        return { origen: 'rol', id: r.id, texto: c?.texto || r.nombre, color: c?.color || r.color || '' };
    });
    return [...deRoles, ...propias.filter((p) => p?.texto).map((p) => ({ origen: 'propia', texto: p.texto, color: p.color || '' }))];
}

// Ancho y alto leídos de la cabecera del archivo, sin abrir la imagen. null si no se entiende.
function dimensiones(b, ext) {
    try {
        if (ext === 'png') return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
        if (ext === 'gif') return { ancho: b.readUInt16LE(6), alto: b.readUInt16LE(8) };
        if (ext === 'webp') {
            const tipo = b.toString('ascii', 12, 16);
            if (tipo === 'VP8X') return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
            if (tipo === 'VP8L') { const v = b.readUInt32LE(21); return { ancho: 1 + (v & 0x3fff), alto: 1 + ((v >> 14) & 0x3fff) }; }
            if (tipo === 'VP8 ') return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
            return null;
        }
        if (ext === 'jpg') {
            let i = 2;
            while (i + 9 < b.length) {
                if (b[i] !== 0xff) { i++; continue; }
                const m = b[i + 1];
                if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
                if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
                    return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
                }
                i += 2 + b.readUInt16BE(i + 2);
            }
        }
    } catch { /* cabecera rota */ }
    return null;
}

// 2.9.30: fotogramas de un WebP o PNG animado (APNG), por sus bloques; 1 si es fijo y null si está roto.
// Antes se pasaban por el lienzo a WebP y se quedaban en el primer fotograma: muchos «GIF» que se bajan
// de Discord, Tenor o Google son en realidad WebP animados.
function fotogramasAnimados(b, ext) {
    try {
        if (ext === 'webp') {
            if (b.toString('ascii', 12, 16) !== 'VP8X' || !(b[20] & 0x02)) return 1;
            let n = 0;
            for (let i = 12; i + 8 <= b.length;) {
                const tam = b.readUInt32LE(i + 4);
                if (b.toString('ascii', i, i + 4) === 'ANMF') n++;
                i += 8 + tam + (tam & 1);
            }
            return n || 1;
        }
        if (ext === 'png') {
            let declarados = 0;
            let vistos = null;
            for (let i = 8; i + 8 <= b.length;) {
                const tam = b.readUInt32BE(i);
                const tipo = b.toString('ascii', i + 4, i + 8);
                if (tipo === 'acTL') { declarados = b.readUInt32BE(i + 8); vistos = vistos ?? 0; }
                else if (tipo === 'fcTL' && vistos !== null) vistos++;
                else if (tipo === 'IDAT' && vistos === null) return 1; // acTL va siempre antes de la imagen
                else if (tipo === 'IEND') break;
                i += 12 + tam;
            }
            // Se cuentan los fotogramas que trae de verdad (no solo los que dice traer).
            return vistos === null ? 1 : Math.max(1, declarados, vistos);
        }
    } catch { return null; }
    return 1;
}

// Una WebP o PNG animada se guarda sin pasar por el lienzo, así que se le quitan a mano los datos que
// pueden decir de dónde sale (EXIF con la ubicación, XMP, textos y fechas). El resto queda igual.
function sinMetadatos(b, ext) {
    if (ext === 'webp') {
        const partes = [];
        for (let i = 12; i + 8 <= b.length;) {
            const tam = b.readUInt32LE(i + 4);
            const fin = Math.min(b.length, i + 8 + tam + (tam & 1));
            const tipo = b.toString('ascii', i, i + 4);
            if (tipo !== 'EXIF' && tipo !== 'XMP ') {
                const trozo = Buffer.from(b.subarray(i, fin));
                if (tipo === 'VP8X') trozo[8] &= ~0x0c; // sin las marcas de EXIF (0x08) y XMP (0x04)
                partes.push(trozo);
            }
            i = fin;
        }
        const cuerpo = Buffer.concat([Buffer.from('WEBP'), ...partes]);
        const riff = Buffer.alloc(8); riff.write('RIFF', 0, 'ascii'); riff.writeUInt32LE(cuerpo.length, 4);
        return Buffer.concat([riff, cuerpo]);
    }
    if (ext === 'png') {
        const partes = [b.subarray(0, 8)];
        for (let i = 8; i + 12 <= b.length;) {
            const fin = Math.min(b.length, i + 12 + b.readUInt32BE(i));
            if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(b.toString('ascii', i + 4, i + 8))) partes.push(b.subarray(i, fin));
            i = fin;
        }
        return Buffer.concat(partes);
    }
    return b;
}

// ¿Se puede guardar este archivo como `tipo` (avatar | portada)? Mira el tipo REAL por sus bytes.
// Devuelve { ext, ancho, alto, fotogramas } o { error }.
// `conTramo`: el vídeo puede ser más largo (hasta 10 min) porque se guarda solo un tramo; `maxVideo`:
// lo que puede pesar el vídeo que llega (8 MB, o más si el servidor lo va a recortar).
function revisarImagen(buffer, tipo, { conTramo = false, maxVideo = LIMITE_VIDEO } = {}) {
    if (!esTipoFoto(tipo)) return { error: 'Tipo de foto no válido.' };
    if (!Buffer.isBuffer(buffer) || !buffer.length) return { error: 'No ha llegado ninguna imagen.' };
    const ext = tipoArchivo(buffer);
    if (!ext) return { error: 'Ese archivo no es una imagen PNG, JPG, GIF o WebP ni un vídeo MP4.' };
    if (esVideo(ext)) {
        if (buffer.length > maxVideo) return { error: maxVideo > LIMITE_VIDEO ? 'El vídeo pasa de 30 MB.' : 'El vídeo pasa de 8 MB.' };
        const segundos = duracionVideo(buffer, ext);
        if (segundos === null) return { error: 'No se ha podido leer el vídeo.' };
        if (segundos > (conTramo ? MAX_SEGUNDOS_ORIGEN : MAX_SEGUNDOS_VIDEO + 0.5)) return { error: conTramo ? 'El vídeo es muy largo: como mucho 10 minutos.' : 'El vídeo es muy largo: como mucho 15 segundos.' };
        return { ext, segundos };
    }
    const animada = fotogramasAnimados(buffer, ext);
    if (animada === null) return { error: 'No se ha podido leer la imagen.' };
    const comoGif = ext === 'gif' || animada > 1;
    const limite = comoGif ? LIMITE_GIF : LIMITE_IMAGEN;
    if (buffer.length > limite) return ext === 'gif' ? { error: 'El GIF pasa de 8 MB.' } : comoGif ? { error: 'La imagen animada pasa de 8 MB.' } : { error: 'La imagen pasa de 4 MB.' };
    const d = dimensiones(buffer, ext);
    if (!d || !d.ancho || !d.alto) return { error: 'No se ha podido leer la imagen.' };
    if (animada > 1) {
        if (d.ancho > MAX_LADO_GIF || d.alto > MAX_LADO_GIF) return { error: 'La imagen animada es muy grande: como mucho 1600 px de lado.' };
        if (animada > MAX_FOTOGRAMAS_GIF) return { error: 'La imagen animada es demasiado larga.' };
        return { ext, ...d, fotogramas: animada };
    }
    if (ext === 'gif') {
        if (d.ancho > MAX_LADO_GIF || d.alto > MAX_LADO_GIF) return { error: 'El GIF es muy grande: como mucho 1600 px de lado.' };
        let fotogramas = 0;
        try { fotogramas = new (require('omggif').GifReader)(new Uint8Array(buffer)).numFrames(); } catch { return { error: 'El GIF está dañado.' }; }
        if (fotogramas > MAX_FOTOGRAMAS_GIF) return { error: 'El GIF es demasiado largo.' };
        return { ext, ...d, fotogramas };
    }
    if (d.ancho > MAX_LADO_ORIGEN || d.alto > MAX_LADO_ORIGEN || d.ancho * d.alto > MAX_PIXELES_ORIGEN) return { error: 'La imagen es demasiado grande. Prueba con una más pequeña.' };
    return { ext, ...d, fotogramas: 1 };
}

// Archivo listo para guardar: los GIF, los WebP y PNG animados y los vídeos tal cual (ya revisados;
// rehacerlos en la Pi es lento y, por el lienzo, se quedarían en un fotograma) y las demás reducidas a
// MAX_LADO y pasadas a WebP (sin datos EXIF). `animada`: si se mueve (la web lo dice al subirla).
async function prepararImagen(buffer, tipo) {
    const r = revisarImagen(buffer, tipo);
    if (r.error) return r;
    if (esVideo(r.ext)) return { buffer, ext: r.ext, animada: true };
    if (r.ext === 'gif') return { buffer, ext: r.ext, animada: true };
    if (r.fotogramas > 1) return { buffer: sinMetadatos(buffer, r.ext), ext: r.ext, animada: true };
    const { loadImage, createCanvas } = require('@napi-rs/canvas');
    let img;
    try { img = await loadImage(buffer); } catch { return { error: 'No se ha podido leer la imagen.' }; }
    const max = MAX_LADO[tipo];
    const escala = Math.min(1, max / Math.max(img.width, img.height));
    const ancho = Math.max(1, Math.round(img.width * escala));
    const alto = Math.max(1, Math.round(img.height * escala));
    const lienzo = createCanvas(ancho, alto);
    lienzo.getContext('2d').drawImage(img, 0, 0, ancho, alto);
    return { buffer: await lienzo.encode('webp', 86), ext: 'webp' };
}

module.exports = {
    FUENTES, WIDGETS, WIDGETS_DE_FABRICA, SOLO_PROPIETARIOS, widgetsDisponibles, MAX_ETIQUETAS, MAX_ROLES, LIMITE_GIF, LIMITE_IMAGEN, LIMITE_VIDEO, MAX_SEGUNDOS_VIDEO, LIMITE_VIDEO_ORIGEN, MAX_SEGUNDOS_ORIGEN, MAX_LADO,
    esVideo, extensionVideo, duracionVideo, tipoArchivo, fotogramasAnimados, sinMetadatos,
    esTipoFoto, limpiarCambios, widgetsValidos, rolesDeMiembro, etiquetasDePerfil, dimensiones, revisarImagen, prepararImagen, linea,
};
