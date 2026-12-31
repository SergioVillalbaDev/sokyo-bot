// Tramo de un vídeo de perfil (2.9.31, perfil de «Mi cuenta»): la persona elige inicio y final (15 s
// como mucho) y el servidor corta ese trozo SIN recodificar (`ffmpeg -ss … -t … -c copy`), que en la
// Raspberry Pi es casi instantáneo. Si no hay ffmpeg, el vídeo se guarda entero (8 MB como mucho) con
// su inicio y su final, y la web lo reproduce solo en ese tramo.
// ffmpeg: el del sistema (`ffmpeg` en el PATH) o el de FFMPEG_PATH. Se mira una vez y se recuerda.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const MAX_TRAMO = 15;    // segundos que se pueden quedar
const MIN_TRAMO = 0.5;
const LIMITE_MS = 30000; // para el corte entero

let ffmpeg; // undefined: sin mirar; null: no hay; si no, la orden
function rutaFfmpeg() {
    if (ffmpeg !== undefined) return ffmpeg;
    const orden = process.env.FFMPEG_PATH || 'ffmpeg';
    try {
        const r = spawnSync(orden, ['-hide_banner', '-version'], { timeout: 5000, stdio: 'ignore' });
        ffmpeg = r.status === 0 ? orden : null;
    } catch { ffmpeg = null; }
    return ffmpeg;
}
const hayFfmpeg = () => !!rutaFfmpeg();
// Solo para las pruebas: olvidar lo que se miró (p. ej. tras cambiar FFMPEG_PATH).
const _olvidar = () => { ffmpeg = undefined; };

// Tramo pedido → { inicio, fin } dentro del vídeo y de 15 s como mucho; null si no se pidió nada que
// cambie algo (o no se entiende). `duracion` puede ser null (no se sabe): entonces solo se acota a 15 s.
function tramoValido(pedido, duracion) {
    if (!pedido || typeof pedido !== 'object') return null;
    const dur = Number.isFinite(duracion) && duracion > 0 ? duracion : null;
    let inicio = Number(pedido.inicio);
    let fin = Number(pedido.fin);
    if (!Number.isFinite(inicio)) inicio = 0;
    if (!Number.isFinite(fin)) fin = inicio + MAX_TRAMO;
    inicio = Math.max(0, dur ? Math.min(inicio, Math.max(0, dur - MIN_TRAMO)) : inicio);
    fin = Math.min(dur ?? Infinity, fin, inicio + MAX_TRAMO);
    if (!(fin - inicio >= MIN_TRAMO - 0.001)) return null;
    const r = (n) => Math.round(n * 100) / 100;
    return { inicio: r(inicio), fin: r(fin) };
}
// ¿El tramo es el vídeo entero? (entonces no hace falta cortar ni guardarlo)
const esEntero = (tramo, duracion) => !tramo || (tramo.inicio <= 0.05 && Number.isFinite(duracion) && tramo.fin >= duracion - 0.05);

// Corta `tramo` de `buffer` (mp4 | webm) sin recodificar y sin sonido. Devuelve el Buffer o null si
// no hay ffmpeg o falla (vídeo raro, tarda demasiado…). Los archivos de paso van a la carpeta temporal.
async function recortar(buffer, ext, tramo, { limiteMs = LIMITE_MS } = {}) {
    const orden = rutaFfmpeg();
    if (!orden || !tramo || !['mp4', 'webm'].includes(ext)) return null;
    const base = path.join(os.tmpdir(), `sokyo-tramo-${crypto.randomBytes(6).toString('hex')}`);
    const entrada = `${base}-in.${ext}`;
    const salida = `${base}-out.${ext}`;
    try {
        await fs.promises.writeFile(entrada, buffer);
        const args = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', String(tramo.inicio), '-i', entrada, '-t', String(Math.max(MIN_TRAMO, tramo.fin - tramo.inicio)),
            '-map', '0:v:0', '-c', 'copy', '-an', '-avoid_negative_ts', 'make_zero', ...(ext === 'mp4' ? ['-movflags', '+faststart'] : []), salida];
        const ok = await new Promise((resolve) => {
            const p = spawn(orden, args, { stdio: 'ignore' });
            const reloj = setTimeout(() => { p.kill('SIGKILL'); resolve(false); }, limiteMs);
            p.on('error', () => { clearTimeout(reloj); resolve(false); });
            p.on('close', (codigo) => { clearTimeout(reloj); resolve(codigo === 0); });
        });
        if (!ok) return null;
        const r = await fs.promises.readFile(salida);
        return r.length ? r : null;
    } catch { return null; } finally {
        fs.promises.rm(entrada, { force: true }).catch(() => {});
        fs.promises.rm(salida, { force: true }).catch(() => {});
    }
}

module.exports = { MAX_TRAMO, MIN_TRAMO, hayFfmpeg, tramoValido, esEntero, recortar, _olvidar };
