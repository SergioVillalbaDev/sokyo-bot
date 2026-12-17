// 📖 Glosario (vuelta 4A): las palabras del juego en una frase cada una, para quien no sabe nada.
// · `vista()` → la pantalla «📖 Glosario» (botón en /menu → «Más cosas» y en /ayuda). Botón: menu:glo:<usuario>.
// · `pista(estado, vistas)` → la 1.ª vez que a alguien le toca una palabra (según lo que ya tiene abierto), UNA línea
//   «💡 …» (máx. una por pantalla). Lo ya enseñado se apunta en `etapasVistas` de su colección como «g:<palabra>»
//   (el mismo campo de utils/progreso.js; no hace falta campo nuevo).
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { t } = require('./i18n.js');

// [clave, emoji, palabra es, palabra en, explicación es, explicación en, ¿cuándo toca? (estado de /menu)]
const PALABRAS = [
    ['oro', '🪙', 'Oro', 'Gold', 'la moneda del bot. Se gana gratis (diario, tu mascota, juegos) y no se compra con dinero.', 'the bot’s coin. You earn it for free (daily, your pet, games); it can’t be bought with money.', () => true],
    ['cofre', '📦', 'Cofre', 'Chest', 'una caja sorpresa: dentro sale una mascota. El primero te lo regalamos.', 'a surprise box with a pet inside. Your first one is on us.', (e) => !e.mascotas && e.cofresOn],
    ['mascota', '🐾', 'Mascota', 'Pet', 'tu compañero. Si la cuidas sube de nivel y te da más oro, también mientras no estás.', 'your companion. Care for it and it levels up and gives you more gold, even while you’re away.', (e) => e.mascotas > 0],
    ['racha', '🔥', 'Racha', 'Streak', 'los días seguidos que coges tu oro diario. Cuanto más larga, más oro.', 'how many days in a row you claim your daily gold. The longer, the more gold.', (e) => e.racha > 0],
    ['animo', '💗', 'Comida, alegría y energía', 'Food, joy and energy', 'las 3 barras de tu mascota. Dale de comer y juega con ella para llenarlas; la energía se recarga sola.', 'your pet’s 3 bars. Feed it and play with it to fill them; energy refills on its own.', (e) => e.mascotas > 0],
    ['granja', '🧺', 'Granja', 'Farm', 'donde tus mascotas ganan oro solas. Solo tienes que pasar a recogerlo.', 'where your pets make gold on their own. You just drop by to collect it.', (e) => e.mascotas > 0],
    ['apuesta', '🎰', 'Apostar', 'Bet', 'elegir cuánto oro juegas. Si sale ×2 ganas el doble, ×3 el triple; si pierdes, pierdes lo apostado.', 'choosing how much gold you play. ×2 means you win double, ×3 triple; if you lose, you lose your bet.', (e) => e.abiertas?.has('primerDiario') && e.vistas?.includes('casinoProbado')],
    ['estrella', '★', 'Estrellas', 'Stars', 'lo mejorada que está una mascota o una carta. Más ★, mejor.', 'how upgraded a pet or card is. More ★, better.', (e) => e.mascotas > 1 || (e.cartas && e.abiertas?.has('dosDias'))],
    ['carta', '🃏', 'Cartas', 'Cards', 'cromos de anime. Se coleccionan y hacen más fuerte a tu mascota en los combates.', 'anime trading cards. You collect them and they make your pet stronger in battles.', (e) => e.cartas && e.abiertas?.has('dosDias')],
    ['puntos', '⭐', 'Puntos (XP)', 'Points (XP)', 'lo que sumas al hacer cosas. Con ellos subes de nivel. «XP» es lo mismo: puntos.', 'what you earn by doing things. They level you up. “XP” means the same: points.', (e) => e.abiertas?.has('pase')],
    ['pase', '🎟️', 'Pase del mes', 'Monthly pass', 'una lista de regalos: todo lo que haces suma puntos y cada nivel abre un regalo. Vuelve a empezar cada mes.', 'a list of gifts: everything you do adds points and each level unlocks a gift. It restarts every month.', (e) => e.abiertas?.has('pase')],
    ['practica', '🥊', 'Combate de práctica', 'Practice battle', 'tu mascota pelea contra una criatura de su nivel. Sin riesgo: no pierdes nada.', 'your pet fights a creature of its level. No risk: you lose nothing.', (e) => e.abiertas?.has('conMascota') && e.combates],
    ['mazo', '🎴', 'Mazo', 'Deck', 'las cartas (hasta 3) que tu mascota lleva a cada combate. Si no eliges, el bot lleva tus 3 más fuertes; para cambiarlas, «Combates → Mi mazo».', 'the cards (up to 3) your pet takes to each battle. If you don’t pick, the bot takes your 3 strongest; to change them, “Battles → My deck”.', (e) => e.abiertas?.has('combates') && e.combates],
    ['torre', '🗼', 'Torre y pisos', 'Tower and floors', 'cada «piso» es un combate. Si ganas, subes al siguiente, más difícil y con más premio. Vuelve a empezar cada mes.', 'each “floor” is a battle. Win and you go up to the next, harder one with a bigger reward. It restarts every month.', (e) => e.abiertas?.has('combates') && e.combates],
    ['jefe', '🐉', 'Jefe de la semana', 'Weekly boss', 'un monstruo que todo el servidor ataca a la vez. Cada uno tiene 3 ataques al día; si cae, premio para todos.', 'a monster the whole server attacks together. Everyone gets 3 attacks a day; if it falls, everyone gets a reward.', (e) => e.abiertas?.has('combates') && e.combates],
    ['rango', '🏅', 'Puntos de rango (ELO)', 'Rank points (ELO)', 'tu nota en los combates contra otras personas. Empiezas con 1000: ganar suma y perder resta. Con más puntos subes de rango (🥉 Bronce → 🥈 Plata → 🥇 Oro…).', 'your score in battles against other people. You start at 1000: winning adds, losing takes away. More points = higher rank (🥉 Bronze → 🥈 Silver → 🥇 Gold…).', () => false],
    ['tipo', '🌿', 'Tipo (🔥💧🌿⚡🪨✨🌙)', 'Type (🔥💧🌿⚡🪨✨🌙)', 'el icono junto a una mascota o un jefe. Unos tipos ganan a otros (🔥 quema 🌿, 💧 apaga 🔥…) y pegan más fuerte.', 'the icon next to a pet or boss. Some types beat others (🔥 burns 🌿, 💧 puts out 🔥…) and hit harder.', () => false],
    ['rareza', '🟣', 'Rareza', 'Rarity', 'lo difícil que es que salga algo: ⚪ común, 🔵 rara, 🟣 épica, 🟡 legendaria, 🔴 mítica, 🌈 divina. Más rara = mejor.', 'how hard something is to get: ⚪ common, 🔵 rare, 🟣 epic, 🟡 legendary, 🔴 mythic, 🌈 divine. Rarer = better.', () => false],
    ['serie', '🔥', 'Serie de la semana', 'Series of the week', 'un anime que cambia cada lunes. Esa semana sus cartas salen más a menudo en los sobres.', 'an anime that changes every Monday. That week its cards show up more often in packs.', () => false],
    ['poder', '✨', 'Poder', 'Power', 'la habilidad especial de tu mascota (su botón rojo). Después de usarla hay que esperar: el botón dice cuánto falta («Poder listo en 20 h»).', 'your pet’s special skill (its red button). After using it you have to wait: the button says how long (“Power ready in 20 h”).', () => false],
    ['mimos', '🤗', 'Mimos', 'Cuddles', 'acariciar a tu mascota. Le sube la alegría y el cariño; se puede cada pocos minutos.', 'petting your pet. It raises its joy and affection; you can do it every few minutes.', () => false],
    ['criar', '💞', 'Criar', 'Breed', 'juntar dos mascotas tuyas de nivel 10 en la guardería para que te den un huevo con una mascota nueva.', 'putting two of your level-10 pets together in the nursery so they give you an egg with a new pet.', () => false],
    ['armario', '🎀', 'Armario', 'Wardrobe', 'la tienda de ropa y accesorios para tus mascotas. Lo que compras sirve para todas y se ve en su dibujo.', 'the clothes and accessories shop for your pets. What you buy works for all of them and shows in their picture.', () => false],
    ['expedicion', '🧭', 'Expedición', 'Expedition', 'mandas a tu mascota de viaje unas horas y vuelve con oro y recuerdos.', 'you send your pet on a trip for a few hours and it comes back with gold and souvenirs.', (e) => e.mascotas > 0 && e.vistas?.includes('g:granja')],
    ['descanso', '🧘', 'Descanso del casino', 'Casino break', 'una pausa que tú eliges para no jugar unos días. No se puede quitar antes: acaba sola.', 'a break you choose to stop playing for a few days. It can’t be lifted early: it ends on its own.', () => false],
    ['hilo', '💬', 'Chat de la partida', 'Game chat', 'una conversación aparte, debajo del mensaje, para jugar sin llenar el canal.', 'a separate conversation under the message, so the game doesn’t flood the channel.', () => false],
    ['clasificacion', '🏆', 'Clasificación y Liga Sokyo', 'Standings and Sokyo League', 'la clasificación es quién va primero en este servidor; la Liga Sokyo, la competición entre servidores.', 'standings show who leads in this server; the Sokyo League is the competition between servers.', () => false],
];

const linea = (p, idioma) => `${p[1]} **${t(idioma, p[2], p[3])}** = ${t(idioma, p[4], p[5])}`;

// La palabra nueva que toca enseñar ahora (o null). `estado` es el de utils/menu.js#estadoJugador.
function pendiente(estado = {}, vistas = []) {
    return PALABRAS.find((p) => !vistas.includes(`g:${p[0]}`) && p[6](estado)) || null;
}

// Devuelve la línea «💡 …» y la apunta como vista (una sola vez por persona y servidor).
async function pista(guildId, userId, estado, idioma) {
    const p = pendiente(estado, estado.vistas || []);
    if (!p) return null;
    await require('../models/ColeccionMascotas.js').updateOne({ guildId, userId }, { $addToSet: { etapasVistas: `g:${p[0]}` } }, { upsert: true }).catch(() => {});
    (estado.vistas ||= []).push(`g:${p[0]}`);
    return `💡 ${linea(p, idioma)} ${t(idioma, '*(todas en 📖 Glosario)*', '*(all of them in 📖 Glossary)*')}`;
}

// Vuelta 5: la 1.ª vez que una pantalla enseña una de estas palabras (claves en orden de preferencia), su línea «💡».
// Lee lo ya visto de la colección (o de `vistas`, si ya se tienen) y apunta la que enseña. null si ya las sabe todas.
async function pistaDe(guildId, userId, claves, idioma, vistas = null) {
    let ya = vistas;
    const ColeccionMascotas = require('../models/ColeccionMascotas.js');
    if (!ya) ya = (await ColeccionMascotas.findOne({ guildId, userId }).select('etapasVistas').lean().catch(() => null))?.etapasVistas || [];
    const p = claves.map((c) => PALABRAS.find((x) => x[0] === c)).find((x) => x && !ya.includes(`g:${x[0]}`));
    if (!p) return null;
    await ColeccionMascotas.updateOne({ guildId, userId }, { $addToSet: { etapasVistas: `g:${p[0]}` } }, { upsert: true }).catch(() => {});
    if (Array.isArray(vistas)) vistas.push(`g:${p[0]}`);
    return `💡 ${linea(p, idioma)} ${t(idioma, '*(todas en 📖 Glosario)*', '*(all of them in 📖 Glossary)*')}`;
}
// Las rarezas en una línea (para pantallas que solo enseñan el color).
const leyendaRarezas = (idioma) => t(idioma, '⚪ común · 🔵 rara · 🟣 épica · 🟡 legendaria · 🔴 mítica · 🌈 divina', '⚪ common · 🔵 rare · 🟣 epic · 🟡 legendary · 🔴 mythic · 🌈 divine');

const boton = (userId, idioma) => new ButtonBuilder().setCustomId(`menu:glo:${userId}`).setEmoji('📖').setLabel(t(idioma, 'Glosario', 'Glossary')).setStyle(ButtonStyle.Secondary);

function vista(idioma, userId) {
    // Vuelta 5: dos bloques (lo básico y mascotas · cartas, combates y pase) para no pasar del límite de Discord.
    const lineas = PALABRAS.map((p) => linea(p, idioma));
    const corte = PALABRAS.findIndex((p) => p[0] === 'estrella');
    const conLoBasico = ['expedicion', 'mimos', 'criar', 'armario', 'poder', 'descanso', 'hilo', 'clasificacion'];
    const emb = new EmbedBuilder().setColor('#a855f7').setTitle(t(idioma, '📖 Glosario: las palabras del juego', '📖 Glossary: the game’s words'))
        .setDescription([t(idioma, 'Cada palabra en una frase. No hace falta saberlas todas: el bot te las va enseñando cuando te tocan.', 'Each word in one sentence. No need to learn them all: the bot shows you each one when it comes up.'), '',
            ...lineas.slice(0, corte), ...lineas.filter((_, i) => i >= corte && conLoBasico.includes(PALABRAS[i][0]))].join('\n').slice(0, 4000));
    const emb2 = new EmbedBuilder().setColor('#a855f7').setTitle(t(idioma, '🃏 Cartas, combates y pase', '🃏 Cards, battles and pass'))
        .setDescription(lineas.filter((_, i) => i >= corte && !conLoBasico.includes(PALABRAS[i][0])).join('\n').slice(0, 4000));
    const fila = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`menu:abrir:${userId}`).setEmoji('🏠').setLabel(t(idioma, 'Mi menú', 'My menu')).setStyle(ButtonStyle.Secondary));
    return { embeds: [emb, emb2], components: [fila], files: [], attachments: [] };
}

module.exports = { PALABRAS, pendiente, pista, pistaDe, leyendaRarezas, boton, vista, linea };
