// 🎮 Imágenes REALES de los juegos para la landing (guarda PNG/GIF; luego se pasan a webp q82 con Pillow a public/juegos/<idioma>-<juego>.webp).
// Usa el propio código de dibujo del bot (utils/*Arte.js) con datos de ejemplo; nada está inventado.
//   node scripts/landing/generarJuegos.js <carpeta de salida>
const path = require('path');
const fs = require('fs');
process.chdir(path.join(__dirname, '..', '..'));
const salida = process.argv[2];
if (!salida) { console.error('Uso: node scripts/landing/generarJuegos.js <carpeta>'); process.exit(1); }
fs.mkdirSync(salida, { recursive: true });
const C = require('../../utils/combateNucleo.js');
const CA = require('../../utils/combateArte.js');
const cartasArte = require('../../utils/cartasArte.js');
const casaArte = require('../../utils/casaArte.js');
const compisArte = require('../../utils/compisArte.js');
const H = require('../../utils/casaNucleo.js');
const K = require('../../utils/cofresNucleo.js');

(async () => {
    const t = (l, es, en) => (l === 'en' ? en : es);
    for (const l of ['es', 'en']) {
        // Combate: dos mascotas frente a frente.
        const mk = (nombre, id, afinidad, est) => { const m = { id, afinidad, estrellas: est }; const s = C.stats(m); const lu = C.luchador({ nombre, id, s }); lu.nivel = s.nivel; return lu; };
        const c = C.nuevoCombate(mk('Mika', 'dragon', 900, 3), mk(t(l, 'Leo', 'Leo'), 'fenix', 700, 2));
        fs.writeFileSync(path.join(salida, `${l}-combate.png`), await CA.arena(c, { titulo: 'VS' }));
        // Carta de muestra con arte propio: Sokyo, la mascota del bot (sin personajes de terceros).
        // Solo para esta imagen se le pone nombre corto, una cinta y, como poder, el nombre de su habilidad de verdad.
        const sokyo = K.COMPANEROS.celestial;
        const antes = { ...sokyo };
        Object.assign(sokyo, { es: 'Sokyo', en: 'Sokyo', serie: t(l, 'LA MASCOTA DEL BOT', 'THE BOT’S MASCOT'), poder: { tipo: 'magia', es: K.habilidad('celestial').es.split(':')[0], en: K.habilidad('celestial').en.split(':')[0] } });
        fs.writeFileSync(path.join(salida, `${l}-carta.png`), await cartasArte.tarjetaCarta(process.env.CARTA || 'celestial', { estrellas: 3, idioma: l, holo: true }));
        Object.keys(sokyo).forEach((k) => { if (!(k in antes)) delete sokyo[k]; });
        Object.assign(sokyo, antes);
        // Casa amueblada.
        const casa = { papel: 'cielo', puestos: { suelo0: 'sofa', suelo1: 'planta', suelo2: 'acuario', suelo3: 'consola', pared0: 'cuadro', pared1: 'guirnalda', pared2: 'trofeos', alfombra0: 'arcoiris', techo0: 'lampara' }, likes: 12 };
        const confort = H.confort(casa);
        fs.writeFileSync(path.join(salida, `${l}-casa.png`), await casaArte.dibujarCasa({ casa, compaId: 'gato', compa: {}, titulo: t(l, '🏠 Casa de Mika', '🏠 Mika’s house'), sub: t(l, `Comodidad ${confort} · granja +${Math.round(H.bonusGranja(casa) * 100)} % · ❤️ 12`, `Comfort ${confort} · farm +${Math.round(H.bonusGranja(casa) * 100)}% · ❤️ 12`) }));
        // Ficha de mascota.
        const datos = { id: 'zorro', nombre: t(l, 'Zorro', 'Fox'), rarezaTexto: t(l, 'RARO', 'RARE'), estrellas: 3, nivel: 7, progreso: 0.55, estado: { hambre: 82, alegria: 100, energia: 70 },
            humor: { emoji: '😄', texto: t(l, 'Feliz', 'Happy') }, humorClave: 'feliz', variante: null, acc: null, etapaTexto: null,
            frase: t(l, '¡Hoy me apetece una expedición!', 'I feel like an expedition today!'),
            etiquetas: { hambre: t(l, '🍖 Barriga', '🍖 Tummy'), alegria: t(l, '💖 Alegría', '💖 Joy'), energia: t(l, '⚡ Energía', '⚡ Energy'), nivel: t(l, 'Afinidad · nivel 7 (44/80)', 'Affinity · level 7 (44/80)') },
            pie: t(l, 'De Mika · va contigo · 31 cuidados', 'Mika’s · with you · 31 cares') };
        const r = await compisArte.tarjeta(datos);
        fs.writeFileSync(path.join(salida, `${l}-mascota.${r?.nombre ? r.nombre.split('.').pop() : 'png'}`), r?.buffer || r);
    }
    console.log('listo');
})().catch((e) => { console.error(e); process.exit(1); });
