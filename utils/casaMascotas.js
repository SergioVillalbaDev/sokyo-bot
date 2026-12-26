// 🏡 Casa de mascotas (vuelta 5): granja, casa, guardería y armario en UNA pantalla con pestañas, dentro de
// /mascotas menu. Cada pestaña enseña la vista de siempre (utils/granja.js, casa.js, guarderia.js y el armario de
// compis.js) con la fila de pestañas encima; los comandos sueltos (/mascotas granja, casa, guarderia…) siguen igual.
// Botones: menu:casa:<pestaña>:<usuario> (los maneja utils/menu.js). La fila se conserva al pulsar botones de dentro
// de la pestaña (utils/navegacion.js → conPestanas).
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');
const { t } = require('./i18n.js');

// [pestaña, emoji, es, en, para qué sirve (es), (en)]
const PESTANAS = [
    ['granja', '🧺', 'Granja', 'Farm', 'tus mascotas ganan oro solas', 'your pets make gold on their own'],
    ['casa', '🏠', 'Casa', 'House', 'muebles que dan más oro en la granja', 'furniture that gives more farm gold'],
    ['guarderia', '🥚', 'Guardería', 'Nursery', 'dos mascotas de nivel 10 te dan un huevo', 'two level-10 pets give you an egg'],
    ['armario', '🎀', 'Armario', 'Wardrobe', 'ropa y accesorios para tus mascotas', 'clothes and accessories for your pets'],
];
const PREFIJO = 'menu:casa:';

function fila(userId, actual, idioma, { volver = true } = {}) {
    return new ActionRowBuilder().addComponents(
        ...PESTANAS.map(([id, emoji, es, en]) => new ButtonBuilder().setCustomId(`${PREFIJO}${id}:${userId}`).setEmoji(emoji).setLabel(t(idioma, es, en))
            .setStyle(id === actual ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(id === actual)),
        ...(volver ? [new ButtonBuilder().setCustomId(`menu:z:mascotas:${userId}`).setEmoji('🐾').setLabel(t(idioma, 'Mis mascotas', 'My pets')).setStyle(ButtonStyle.Secondary)] : []),
    );
}
// Una línea para /mascotas menu: qué hay en cada pestaña.
// 2.9.5: sin el emoji de cada pestaña en el texto (ya los llevan los botones): uno solo por mensaje.
const resumen = (idioma) => t(idioma, '🏡 **Casa de mascotas:** ', '🏡 **Pet house:** ') + PESTANAS.map(([, , es, en, qes, qen]) => `${t(idioma, es, en)} (${t(idioma, qes, qen)})`).join(' · ');

const botonesDe = (f) => f?.components || f?.data?.components || [];
const idDe = (c) => String(c.customId || c.custom_id || c.data?.custom_id || '');
const esFila = (f) => botonesDe(f).some((c) => idDe(c).startsWith(PREFIJO));
// Solo la fila de DENTRO de la casa (una pestaña marcada); la de entrada de /mascotas menu no se arrastra.
const esFilaDentro = (f) => esFila(f) && botonesDe(f).some((c) => idDe(c).startsWith(PREFIJO) && (c.disabled ?? c.data?.disabled));

async function vista(interaction, idioma, pestana = 'granja') {
    const guildId = interaction.guildId; const userId = interaction.user.id;
    if (!PESTANAS.some((p) => p[0] === pestana)) pestana = 'granja';
    let v;
    if (pestana === 'granja') v = await require('./granja.js').vistaGranja(guildId, userId, idioma);
    else if (pestana === 'casa') v = await require('./casa.js').vista(guildId, userId, userId, idioma, { nombre: interaction.member?.displayName || interaction.user.globalName || interaction.user.username });
    else if (pestana === 'guarderia') v = await require('./guarderia.js').vista(guildId, userId, idioma);
    else {
        const col = await ColeccionMascotas.findOne({ guildId, userId }).lean();
        const m = (col?.mascotas || []).find((x) => x.id === col.equipada) || col?.mascotas?.[0];
        v = m ? await require('./compis.js').armario(interaction, col, m, userId, '0', idioma)
            : { embeds: [new EmbedBuilder().setColor('#ec4899').setTitle(t(idioma, '🎀 Armario', '🎀 Wardrobe')).setDescription(t(idioma, 'Primero necesitas una mascota: sale de un cofre (`/jugar cofre abrir`).', 'You need a pet first: it comes from a chest (`/games chest open`).'))], components: [] };
    }
    const { flags, ...resto } = v || {};
    const comps = (resto.components || []).filter((f) => !esFila(f)).slice(0, 4);
    return { content: null, files: [], attachments: [], ...resto, components: [fila(userId, pestana, idioma), ...comps], allowedMentions: { parse: [] } };
}

// Al pulsar algo DENTRO de una pestaña (recoger, comprar un mueble, criar…), la vista nueva sigue llevando las pestañas.
// Solo si la vista nueva es de la MISMA pestaña (sus botones empiezan por su prefijo); otra pantalla va sin pestañas.
const PREFIJOS_PESTANA = { granja: ['grj:'], casa: ['casa_'], guarderia: ['grd_'], armario: ['cmp_arm:', 'cmp:apodo:'] };
function conPestanas(interaction, payload, metodo = 'update') {
    if (metodo === 'reply' || metodo === 'followUp') return payload;
    const p = typeof payload === 'string' ? { content: payload } : payload;
    if (!p || !Array.isArray(p.components) || !(p.embeds?.length)) return payload;
    const vieja = (interaction.message?.components || []).find(esFilaDentro);
    if (!vieja || p.components.some(esFila) || p.components.length >= 5) return payload;
    const activa = botonesDe(vieja).find((c) => idDe(c).startsWith(PREFIJO) && (c.disabled ?? c.data?.disabled));
    const prefijos = PREFIJOS_PESTANA[idDe(activa).split(':')[2]] || [];
    if (!p.components.some((f) => botonesDe(f).some((c) => prefijos.some((x) => idDe(c).startsWith(x))))) return payload;
    return { ...p, components: [vieja, ...p.components] };
}

module.exports = { PESTANAS, fila, resumen, vista, conPestanas, esFila };
