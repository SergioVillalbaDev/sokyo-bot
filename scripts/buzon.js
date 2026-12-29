// Buzón de los propietarios (2.9.17) desde la terminal: lo usa Claude para leer lo que le mandan por el privado del
// bot y contestar por ahí (api/routes/buzon.js). Entra con la clave de soporte; en la sesión de Claude el proxy pone la
// clave real.
//
//   node scripts/buzon.js pendientes [carpeta]        → imprime lo pendiente y baja los adjuntos a [carpeta]
//   node scripts/buzon.js todos [carpeta]             → igual, con los ya leídos
//   node scripts/buzon.js responder <texto…>          → contesta al autor del último mensaje
//       (--a <usuarioId> para otro propietario, --respuesta-a <id del mensaje> para contestar a uno concreto)
//   node scripts/buzon.js estado                      → espacio del disco de la Pi y lo que ocupa el buzón
//   node scripts/buzon.js propietarios                → ids y nombres de los propietarios (para --a)
//   node scripts/buzon.js leidos <id> [id…]           → marca como leídos los mensajes ya vistos
//
// Variables: SOKYO_SOPORTE (clave), SOKYO_API (por defecto https://dashboard.sokyo.studio).
const fs = require('fs');
const path = require('path');

// Detrás de un proxy (la sesión de Claude), el fetch de Node solo lo usa con NODE_USE_ENV_PROXY=1, que se lee al arrancar:
// si falta, el script se vuelve a lanzar con él.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const r = require('child_process').spawnSync(process.execPath, ['--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
    process.exit(r.status ?? 1);
}

const BASE = (process.env.SOKYO_API || 'https://dashboard.sokyo.studio').replace(/\/+$/, '');
// Sin SOKYO_SOPORTE no se manda la cabecera: en la sesión de Claude la pone el proxy (si va una de relleno, no la cambia).
const CLAVE = process.env.SOKYO_SOPORTE || '';
const cabeceras = CLAVE ? { Authorization: `Bearer ${CLAVE}` } : {};

async function api(metodo, ruta, cuerpo) {
    const r = await fetch(`${BASE}${ruta}`, {
        method: metodo,
        headers: { ...cabeceras, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${r.status}: ${datos.error || 'error'}${datos.detalle ? ` (${datos.detalle})` : ''}`);
    return datos;
}

// Nombre de archivo seguro (lo pone quien lo manda): sin carpetas ni caracteres raros.
const nombreSeguro = (n) => String(n || 'archivo').replace(/[/\\\0]/g, '_').replace(/^\.+/, '_').slice(0, 150) || 'archivo';

async function bajar(adj, carpeta) {
    const r = await fetch(`${BASE}${adj.url}`, { headers: cabeceras });
    if (!r.ok) throw new Error(`${r.status}`);
    fs.mkdirSync(carpeta, { recursive: true });
    const destino = path.join(carpeta, `${adj.id.slice(0, 8)}-${nombreSeguro(adj.nombre)}`);
    fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
    return destino;
}

async function listar(pendientes, carpeta) {
    const { mensajes } = await api('GET', `/api/soporte/buzon${pendientes ? '?pendientes=1' : ''}`);
    if (!mensajes.length) { console.log(pendientes ? 'No hay mensajes pendientes.' : 'El buzón está vacío.'); return; }
    for (const m of mensajes) {
        console.log(`\n=== ${m.id} · ${m.autor.nombre} (${m.autor.id}) · ${new Date(m.fecha).toLocaleString('es-ES')}${m.leido ? ' · leído' : ''}`);
        console.log(`    mensaje de Discord: ${m.mensajeId}`);
        if (m.editado) console.log(`    (lo editó; antes ponía: ${m.textoAnterior})`);
        if (m.texto) console.log(m.texto);
        for (const e of m.embeds || []) console.log(`  [embed ${e.tipo}${e.proveedor ? ` · ${e.proveedor}` : ''}] ${[e.url, e.titulo, e.video, e.imagen].filter(Boolean).join(' · ')}`);
        for (const a of m.adjuntos) {
            if (!a.disponible) { console.log(`  [adjunto] ${a.nombre} (${a.tipo}, ${a.tamano} B): no disponible (${a.motivo})`); continue; }
            try {
                console.log(`  [adjunto] ${a.nombre} (${a.tipo}, ${a.tamano} B) → ${await bajar(a, path.join(carpeta, m.id))}`);
            } catch (e) { console.log(`  [adjunto] ${a.nombre}: no se pudo bajar (${e.message})`); }
        }
    }
    console.log(`\n${mensajes.length} mensaje(s). Ids: ${mensajes.map((m) => m.id).join(' ')}`);
}

function opcion(args, nombre) {
    const i = args.indexOf(nombre);
    if (i === -1) return null;
    const v = args[i + 1];
    args.splice(i, 2);
    return v || null;
}

(async () => {
    const [orden, ...args] = process.argv.slice(2);
    if (orden === 'pendientes' || orden === 'todos') {
        await listar(orden === 'pendientes', path.resolve(args[0] || 'buzon-descargas'));
    } else if (orden === 'responder') {
        const usuarioId = opcion(args, '--a');
        const enRespuestaA = opcion(args, '--respuesta-a');
        const texto = args.join(' ').replace(/\\n/g, '\n');
        if (!texto.trim()) throw new Error('Falta el texto');
        const r = await api('POST', '/api/soporte/buzon/responder', { texto, ...(usuarioId ? { usuarioId } : {}), ...(enRespuestaA ? { enRespuestaA } : {}) });
        console.log(`Enviado a ${r.usuarioId} en ${r.partes} parte(s).`);
    } else if (orden === 'estado') {
        const e = await api('GET', '/api/soporte/buzon/estado');
        const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
        console.log(`Disco: ${e.disco ? `${mb(e.disco.libre)} libres de ${mb(e.disco.total)}` : 'sin datos'}. Buzón: ${mb(e.buzon.ocupa)} de ${mb(e.buzon.maximo)}. Pendientes: ${e.pendientes}.`);
    } else if (orden === 'propietarios') {
        for (const p of (await api('GET', '/api/soporte/buzon/propietarios')).propietarios) console.log(`${p.id}  ${p.nombre || '(no encontrado)'}${p.usuario ? ` (@${p.usuario})` : ''}`);
    } else if (orden === 'leidos') {
        // Solo los ids que se han visto con «pendientes» (así no se da por leído lo que acaba de llegar).
        const ids = args;
        if (!ids.length) throw new Error('Faltan los ids (los imprime «pendientes»)');
        const r = await api('POST', '/api/soporte/buzon/leidos', { ids });
        console.log(`Marcados como leídos: ${r.marcados}.`);
    } else {
        console.log('Uso: node scripts/buzon.js pendientes [carpeta] | todos [carpeta] | estado | propietarios | responder <texto> [--a id] [--respuesta-a id] | leidos <ids…>');
        process.exitCode = 1;
    }
})().catch((e) => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
