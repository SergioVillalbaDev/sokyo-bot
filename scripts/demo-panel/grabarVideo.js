// 🎬 Graba un vídeo corto del panel para la landing (public/videos/<idioma>-<id>.mp4/.webm/.webp, 1280×800).
//   DEMO_PUERTO=3150 node scripts/demo-panel/demo.js &
//   DEMO_PUERTO=3150 node scripts/demo-panel/grabarVideo.js solicitudes   (usa ffmpeg; luego sube VERSION en src/lib/videos.js)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const RAIZ = path.join(__dirname, '..', '..');
const s = JSON.parse(fs.readFileSync(path.join(__dirname, 'sesiones.json'), 'utf8'));
const SALIDA = path.join(RAIZ, 'sokyo-panelFRONTEND', 'public', 'videos');
const TMP = process.env.VIDEO_TMP || path.join(require('os').tmpdir(), 'sokyo-videos');
fs.mkdirSync(TMP, { recursive: true });

// Cada vídeo: la sección y los pasos (clic en un texto, desplazar, esperar).
const VIDEOS = {
    reportes: { tab: 'mod-reportes', pasos: [['esperar', 1800], ['clic', /Encenderlo|Turn it on|Enable/i], ['esperar', 1500], ['bajar', 380], ['esperar', 1400], ['bajar', 380], ['esperar', 1500]] },
    sugerencias: { tab: 'com-sugerencias', pasos: [['esperar', 1800], ['clic', /Solo formulario|Form only/i], ['esperar', 1500], ['clic', /Escribiendo en el canal|Typing in the channel/i], ['esperar', 1400], ['bajar', 380], ['esperar', 1400], ['bajar', 380], ['esperar', 1500]] },
    encuestas: { tab: 'com-encuestas', pasos: [['esperar', 1800], ['escribir', [/evento hacemos|event should we/i, '¿Qué jugamos el viernes?']], ['esperar', 900], ['escribir', [/Opción 1|Option 1/i, 'Minecraft']], ['esperar', 700], ['escribir', [/Opción 2|Option 2/i, 'Valorant']], ['esperar', 1200], ['bajar', 380], ['esperar', 1500]] },
    confesiones: { tab: 'com-confesiones', pasos: [['esperar', 1800], ['bajar', 330], ['esperar', 1500], ['bajar', 330], ['esperar', 1500]] },
    solicitudes: { tab: 'com-solicitudes', pasos: [['esperar', 1800], ['clic', /Staff|Moderador/i], ['esperar', 1500], ['clic', /Alianza|Partnership/i], ['esperar', 1500], ['bajar', 420], ['esperar', 1200], ['bajar', 420], ['esperar', 1500]] },
};

(async () => {
    const id = process.argv[2];
    const v = VIDEOS[id];
    if (!v) { console.error('Vídeos:', Object.keys(VIDEOS).join(', ')); process.exit(1); }
    const b = await chromium.launch();
    for (const lng of ['es', 'en']) {
        const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, recordVideo: { dir: TMP, size: { width: 1280, height: 800 } } });
        const p = await ctx.newPage();
        await p.addInitScript((l) => {
            localStorage.setItem('sokyoOnboardingDone', '1'); localStorage.setItem('sokyoGuild', '700000000000000001');
            localStorage.setItem('sokyoLang', l); localStorage.setItem('sokyoTheme', 'dark');
        }, lng);
        await p.goto(s.dueno.url.replace(/&?token=.*/, '') + '&token=' + new URL(s.dueno.url).searchParams.get('token'));
        await p.waitForTimeout(1500);
        await p.goto(`${s.base}/#dashboard/${v.tab}`);
        for (const [tipo, arg] of v.pasos) {
            if (tipo === 'esperar') await p.waitForTimeout(arg);
            else if (tipo === 'bajar') await p.mouse.wheel(0, arg);
            else if (tipo === 'escribir') await p.getByPlaceholder(arg[0]).first().fill(lng === 'en' ? arg[1].replace('¿Qué jugamos el viernes?', 'What shall we play on Friday?') : arg[1], { timeout: 4000 }).catch(() => {});
            else if (tipo === 'clic') await p.getByRole('button', { name: arg }).first().click({ timeout: 4000 }).catch(() => {});
        }
        const ruta = await p.video().path();
        await ctx.close();
        const base = path.join(SALIDA, `${lng}-${id}`);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ruta, '-an', '-vf', 'scale=1280:800,fps=25', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '30', '-movflags', '+faststart', `${base}.mp4`]);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', ruta, '-an', '-vf', 'scale=1280:800,fps=25', '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '0', `${base}.webm`]);
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '3.5', '-i', ruta, '-frames:v', '1', '-vf', 'scale=1280:800', '-quality', '80', `${base}.webp`]);
        console.log('ok', lng, id, fs.statSync(`${base}.mp4`).size >> 10, 'KB mp4');
    }
    await b.close();
})();
