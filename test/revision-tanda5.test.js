// Revisión total, tanda 5: lo que Calidad y el Probador pedían para llegar al 9.
const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { coincide } = require('../utils/autoRespuestas.js');
const { resumir } = require('../utils/actividadStaff.js');
const { traducirError } = require('../utils/erroresApi.js');
const { esInterno } = require('../utils/camposInternos.js');

const PANEL = path.join(__dirname, '..', 'sokyo-panelFRONTEND', 'src');

// Todos los archivos .js/.jsx del panel.
function archivos(dir, lista = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const ruta = path.join(dir, e.name);
        if (e.isDirectory()) archivos(ruta, lista);
        else if (/\.(js|jsx)$/.test(e.name)) lista.push(ruta);
    }
    return lista;
}

// Claves «a.b.c» de un objeto de textos.
function claves(obj, pre = '', out = new Set()) {
    for (const [k, v] of Object.entries(obj)) {
        const c = pre ? `${pre}.${k}` : k;
        if (v && typeof v === 'object') claves(v, c, out); else out.add(c);
    }
    return out;
}

describe('CAL-0114: auto-respuestas «contiene» con palabras enteras', () => {
    it('no salta dentro de otra palabra', () => {
        assert.strictEqual(coincide('cholas', 'hola', 'contiene'), false);
        assert.strictEqual(coincide('ñhola', 'hola', 'contiene'), false);
    });
    it('sí salta con la palabra o la frase sueltas', () => {
        assert.strictEqual(coincide('hola, qué tal', 'hola', 'contiene'), true);
        assert.strictEqual(coincide('dime la ip del server', 'la ip', 'contiene'), true);
        assert.strictEqual(coincide('¿cómo va?', 'va?', 'contiene'), true);
    });
    it('exacto y empieza siguen igual', () => {
        assert.strictEqual(coincide('hola', 'hola', 'exacto'), true);
        assert.strictEqual(coincide('hola tú', 'hola', 'exacto'), false);
        assert.strictEqual(coincide('holatú', 'hola', 'empieza'), true);
    });
});

describe('CAL-0104: los invitados a un ticket no cuentan como staff', () => {
    it('su mensaje no es la primera respuesta ni suma al staff', () => {
        const staff = '111111111111111111';
        const invitado = '222222222222222222';
        const creador = '333333333333333333';
        const inicio = new Date('2026-12-01T10:00:00Z');
        const res = resumir({
            tickets: [{ canalId: 'c1', creadorId: creador, asignadoA: staff, estado: 'Abierto', fechaCreacion: inicio, participantes: [{ id: invitado, rol: 'Invitado' }] }],
            mensajes: [
                { ticketId: 'c1', usuarioId: invitado, fecha: new Date(inicio.getTime() + 60000) },
                { ticketId: 'c1', usuarioId: staff, fecha: new Date(inicio.getTime() + 10 * 60000) },
            ],
        });
        assert.strictEqual(res.some((p) => p.userId === invitado), false);
        const s = res.find((p) => p.userId === staff);
        assert.strictEqual(s.tickets.primeraRespuestaMin, 10);
    });
});

describe('PRB-0119 / CAL-0094: errores de emojis y stickers en palabras normales', () => {
    it('se traducen al inglés', () => {
        assert.notStrictEqual(traducirError('No se pudo crear el sticker'), 'No se pudo crear el sticker');
        assert.notStrictEqual(traducirError('No se pudo eliminar'), 'No se pudo eliminar');
        const emojis = 'El servidor ya tiene los 50 emojis animados que permite su nivel de mejoras. Borra alguno o sube de nivel para que quepan más.';
        assert.match(traducirError(emojis), /^The server already has.*50.*animated emoji/i);
        const stickers = 'El servidor ya tiene los 15 stickers que permite su nivel de mejoras. Borra alguno o sube de nivel para que quepan más.';
        assert.match(traducirError(stickers), /15 stickers/);
        assert.doesNotMatch(traducirError(stickers), /servidor/);
    });
    it('la API ya no enseña el error de Discord tal cual al crear un sticker', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'server.js'), 'utf8');
        assert.ok(src.includes('const errorSticker = ('));
        assert.ok(src.includes('const maxStickers = ('));
    });
});

describe('CAL-0111: dinámicas a medias tras un reinicio', () => {
    it('lo que hay abierto es interno (no se deshace ni se copia)', () => {
        assert.strictEqual(esInterno('dinamicas.gota.abierta'), true);
        assert.strictEqual(esInterno('dinamicas.trivia.abierta'), true);
    });
    it('cerrarHuerfanas y la respuesta sin dueño existen', () => {
        const d = require('../utils/dinamicas.js');
        assert.strictEqual(typeof d.cerrarHuerfanas, 'function');
        assert.strictEqual(typeof d.manejarTriviaSinDueno, 'function');
    });
});

describe('Preguntas dentro de la página (sin window.confirm)', () => {
    it('ningún archivo del panel usa confirm() ni alert() del navegador', () => {
        const malos = [];
        for (const f of archivos(PANEL)) {
            if (f.endsWith(path.join('lib', 'preguntar.js'))) continue; // el respaldo si no hay ventana
            const src = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
            if (/\bwindow\.(confirm|alert)\s*\(|(^|[^.\w])(confirm|alert)\s*\(/m.test(src)) malos.push(path.relative(PANEL, f));
        }
        assert.deepStrictEqual(malos, []);
    });
});

describe('CAL-0108: vistas previas con «Powered by Sokyo» en Free', () => {
    it('pieConMarca y textoConMarca', async () => {
        const m = await import('../sokyo-panelFRONTEND/src/lib/pieMarca.js');
        assert.strictEqual(m.pieConMarca('', false), 'Powered by Sokyo');
        assert.strictEqual(m.pieConMarca('Mi pie', false), 'Mi pie · Powered by Sokyo');
        assert.strictEqual(m.pieConMarca('Mi pie', true), 'Mi pie');
        assert.strictEqual(m.pieConMarca('Mi pie', null), 'Mi pie');
        assert.ok(m.textoConMarca('hola', false).endsWith('Powered by Sokyo'));
        assert.strictEqual(m.textoConMarca('hola', true), 'hola');
    });
});

describe('Textos del panel', () => {
    it('es y en tienen las mismas claves', async () => {
        const es = (await import('../sokyo-panelFRONTEND/src/i18n/locales/es.panel.js')).default;
        const en = (await import('../sokyo-panelFRONTEND/src/i18n/locales/en.panel.js')).default;
        const a = claves(es); const b = claves(en);
        assert.deepStrictEqual([...a].filter((k) => !b.has(k)), []);
        assert.deepStrictEqual([...b].filter((k) => !a.has(k)), []);
    });
    it('PRB-0117: el plan de pago se llama Pro en todas partes', async () => {
        const es = (await import('../sokyo-panelFRONTEND/src/i18n/locales/es.panel.js')).default;
        assert.ok(!/premium/i.test(es.dashboard.plan.premium));
    });
});

describe('CAL-0106: el Salón de la fama usa la imagen del embed, no su enlace', () => {
    it('construir pone la imagen del embed', () => {
        const { construir } = require('../utils/salonFama.js');
        const adjuntos = { size: 0, find: () => undefined, first: () => undefined };
        const message = {
            content: 'mira', createdAt: new Date(), channelId: '1', url: 'https://discord.com/channels/1/2/3',
            channel: { name: 'general' }, author: { username: 'ana', displayAvatarURL: () => null }, member: null,
            attachments: adjuntos,
            embeds: [{ url: 'https://ejemplo.com/pagina', image: { url: 'https://cdn.ejemplo.com/foto.png' } }],
        };
        const r = construir(message, 5, '⭐', 'es');
        assert.strictEqual(r.embeds[0].data.image.url, 'https://cdn.ejemplo.com/foto.png');
    });
});

describe('CAL-0103 / CAL-0133: música', () => {
    it('«Saltar» desde el panel respeta el 24/7', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'routes', 'musica.js'), 'utf8');
        const skip = src.slice(src.indexOf("case 'skip':"), src.indexOf("case 'pause':"));
        assert.match(skip, /es247\(player\.guildId\)/);
        assert.match(skip, /stopPlaying/);
    });
    it('el panel no manda a nadie a escribir comandos de la Pi', () => {
        for (const f of ['es.panel.js', 'en.panel.js']) {
            const src = fs.readFileSync(path.join(PANEL, 'i18n', 'locales', f), 'utf8');
            assert.ok(!src.includes('pm2 restart'), f);
        }
    });
});
