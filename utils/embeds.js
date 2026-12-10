// Constructor de embeds reutilizable.
// Convierte un objeto plano (creado en el panel y guardado en BD) en un
// EmbedBuilder de discord.js, y arma el "payload" del mensaje (texto + embed +
// adjuntos). Lo usan: el envío de embeds desde el panel, los anuncios
// programados y las auto-respuestas en modo embed.
//
// Imágenes/iconos: pueden venir como URL externa (…Url) o como archivo subido al
// servidor (…Archivo en /uploads). Para los archivos subidos los adjuntamos al
// mensaje y los referenciamos con attachment://, así Discord los muestra aunque
// la API esté en localhost (mismo truco que utils/rolePanelManager.js).
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder, ButtonStyle } = require('discord.js');
const { garantizarMarca, lineaMarcaTexto } = require('./marca.js');

// Pasa "#5865F2" (o un número) a un entero de color válido, o null si no lo es.
function normalizarColor(c) {
    if (typeof c === 'number') return c;
    if (typeof c !== 'string') return null;
    const hex = c.replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
    return parseInt(hex, 16);
}

// Solo deja el nombre del archivo (evita rutas raras / path traversal): sin barras ni
// puntos delante («..», «.env»…). Las subidas del panel nunca empiezan por punto.
function nombreArchivoSeguro(s) {
    return String(s || '').replace(/[^a-zA-Z0-9._-]/g, '').replace(/^\.+/, '').slice(0, 120);
}

// Ruta de un archivo subido dentro de `dir` (la carpeta de subidas), o null si el
// nombre no vale, se sale de la carpeta o no es un archivo. Así nunca se adjunta a
// Discord nada de fuera de /uploads (p. ej. el .env con «../../.env»).
function rutaSubida(dir, archivo) {
    const nombre = nombreArchivoSeguro(archivo);
    if (!nombre || !dir || nombre !== String(archivo || '')) return null;
    const base = path.resolve(dir);
    const ruta = path.resolve(base, nombre);
    if (path.dirname(ruta) !== base) return null;
    try { return fs.statSync(ruta).isFile() ? ruta : null; } catch { return null; }
}

const esHttp = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

// Devuelve un objeto plano "limpio" del embed (para guardar en BD o reenviar).
function sanearEmbed(e) {
    e = e || {};
    const campos = Array.isArray(e.campos)
        ? e.campos.slice(0, 25).map((c) => ({
            nombre: String((c && c.nombre) || '').slice(0, 256),
            valor: String((c && c.valor) || '').slice(0, 1024),
            inline: !!(c && c.inline),
        }))
        : [];
    return {
        titulo: String(e.titulo || '').slice(0, 256),
        tituloUrl: String(e.tituloUrl || '').slice(0, 500),
        descripcion: String(e.descripcion || '').slice(0, 4096),
        color: typeof e.color === 'string' ? e.color.slice(0, 9) : '#5865F2',
        imagenUrl: String(e.imagenUrl || '').slice(0, 500),
        imagenArchivo: nombreArchivoSeguro(e.imagenArchivo),
        miniaturaUrl: String(e.miniaturaUrl || '').slice(0, 500),
        miniaturaArchivo: nombreArchivoSeguro(e.miniaturaArchivo),
        autorNombre: String(e.autorNombre || '').slice(0, 256),
        autorUrl: String(e.autorUrl || '').slice(0, 500),
        autorIconoUrl: String(e.autorIconoUrl || '').slice(0, 500),
        autorIconoArchivo: nombreArchivoSeguro(e.autorIconoArchivo),
        footer: String(e.footer || '').slice(0, 2048),
        footerIconoUrl: String(e.footerIconoUrl || '').slice(0, 500),
        footerIconoArchivo: nombreArchivoSeguro(e.footerIconoArchivo),
        fecha: !!e.fecha,
        campos,
    };
}

// Campos que Discord acepta: con nombre y valor. Los que están a medias se
// guardan igual (para que el panel no los borre mientras se escriben con el
// autoguardado), pero no se mandan.
function camposCompletos(e) {
    return Array.isArray(e && e.campos) ? e.campos.filter((c) => c && c.nombre && c.valor) : [];
}

// ¿El embed tiene algo que mostrar en Discord?
function embedTieneContenido(e) {
    if (!e) return false;
    return !!(e.titulo || e.descripcion || e.imagenUrl || e.imagenArchivo
        || e.miniaturaUrl || e.miniaturaArchivo || e.autorNombre || e.footer
        || camposCompletos(e).length);
}

// ¿Hay algo que guardar? Como lo anterior, pero cuenta también los campos a medias.
function embedTieneAlgo(e) {
    return embedTieneContenido(e) || !!(e && Array.isArray(e.campos) && e.campos.length);
}

// Resuelve una imagen/icono a una referencia usable (attachment:// o URL http),
// adjuntando el archivo subido si existe. Devuelve null si no hay nada válido.
function resolverImagenRef(archivo, url, uploadsDir, files) {
    const ruta = rutaSubida(uploadsDir, archivo);
    if (ruta) {
        const nombre = path.basename(ruta);
        if (!files.some((f) => f.name === nombre)) files.push(new AttachmentBuilder(ruta, { name: nombre }));
        return `attachment://${nombre}`;
    }
    return esHttp(url) ? url : null;
}

// Construye el EmbedBuilder con lo que NO necesita adjuntos (texto, color,
// campos, título clicable). Las imágenes/iconos los añade construirMensaje.
function construirEmbed(e) {
    if (!embedTieneContenido(e)) return null;
    const embed = new EmbedBuilder();
    if (e.titulo) {
        embed.setTitle(String(e.titulo).slice(0, 256));
        if (esHttp(e.tituloUrl)) embed.setURL(e.tituloUrl);
    }
    if (e.descripcion) embed.setDescription(String(e.descripcion).slice(0, 4096));
    const color = normalizarColor(e.color);
    if (color !== null) embed.setColor(color);
    if (e.fecha) embed.setTimestamp(new Date());
    for (const c of camposCompletos(e).slice(0, 25)) {
        embed.addFields({ name: String(c.nombre).slice(0, 256), value: String(c.valor).slice(0, 1024), inline: !!c.inline });
    }
    return embed;
}

// Arma el payload de un mensaje: { content?, embeds?, files? }. Vacío si no hay nada.
// `uploadsDir` (opcional) es la carpeta de /uploads para adjuntar imágenes subidas.
// `cfg` (opcional) activa la MARCA BLANCA: si se pasa, los mensajes de servidores
// Free llevan "Powered by Sokyo" (en el footer del embed o al final del texto) y
// los de pago no. Si no se pasa cfg, el mensaje sale tal cual (sin marca).
function construirMensaje(contenido, e, uploadsDir, cfg) {
    const payload = {};
    let txt = String(contenido || '').slice(0, 2000);
    const embed = construirEmbed(e);
    if (embed) {
        const files = [];
        const img = resolverImagenRef(e && e.imagenArchivo, e && e.imagenUrl, uploadsDir, files);
        if (img) embed.setImage(img);
        const thumb = resolverImagenRef(e && e.miniaturaArchivo, e && e.miniaturaUrl, uploadsDir, files);
        if (thumb) embed.setThumbnail(thumb);
        if (e && e.autorNombre) {
            const opt = { name: String(e.autorNombre).slice(0, 256) };
            if (esHttp(e.autorUrl)) opt.url = e.autorUrl;
            const ic = resolverImagenRef(e.autorIconoArchivo, e.autorIconoUrl, uploadsDir, files);
            if (ic) opt.iconURL = ic;
            embed.setAuthor(opt);
        }
        // Footer del usuario + marca garantizada para Free (solo si se pasó cfg).
        const footerText = cfg
            ? garantizarMarca(e && e.footer, cfg)
            : (e && e.footer ? String(e.footer).slice(0, 2048) : '');
        if (footerText) {
            const opt = { text: String(footerText).slice(0, 2048) };
            const ic = resolverImagenRef(e && e.footerIconoArchivo, e && e.footerIconoUrl, uploadsDir, files);
            if (ic) opt.iconURL = ic;
            embed.setFooter(opt);
        }
        payload.embeds = [embed];
        if (files.length) payload.files = files;
    } else if (cfg && txt) {
        // Mensaje de solo texto: la marca de Free se añade al final (vacío para Pro).
        txt = `${txt}${lineaMarcaTexto(cfg)}`.slice(0, 2000);
    }
    if (txt) payload.content = txt;
    return payload;
}

// Color de los botones de los paneles que se pueden personalizar (verificación,
// doble bienvenida…). En el panel se eligen por nombre: verde, azul, gris o rojo.
const ESTILOS_BOTON = { verde: ButtonStyle.Success, azul: ButtonStyle.Primary, gris: ButtonStyle.Secondary, rojo: ButtonStyle.Danger };
const sanearEstiloBoton = (nombre) => (Object.prototype.hasOwnProperty.call(ESTILOS_BOTON, nombre) ? nombre : 'verde');
const estiloBoton = (nombre) => ESTILOS_BOTON[sanearEstiloBoton(nombre)];

// CAL-0046: ¿Es un emoji que Discord acepta en un botón o una reacción? Uno normal (RGI, como ⭐) o uno del servidor
// escrito como <:nombre:id>. Un texto cualquiera («hola») hace que Discord rechace el mensaje entero.
function esEmojiValido(e) {
    const x = String(e || '').trim();
    if (!x) return false;
    return /^<a?:\w{2,32}:\d{15,22}>$/.test(x) || /^\p{RGI_Emoji}$/v.test(x);
}

module.exports = { esEmojiValido, construirEmbed, construirMensaje, sanearEmbed, embedTieneContenido, embedTieneAlgo, camposCompletos, normalizarColor, estiloBoton, sanearEstiloBoton, nombreArchivoSeguro, rutaSubida };
