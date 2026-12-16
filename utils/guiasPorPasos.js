// 📖 Guías por pasos (2.7.0). Las explicaciones largas (combates, cofres, cartas, casino…) ya no salen de golpe
// como un muro de texto: se parten en pasos cortos con «◀ Anterior» / «Siguiente ▶» en el mismo mensaje.
// Cada guía se registra con `registrar(clave, (idioma, ctx) => payload)`; el payload es el de siempre (un embed con
// la descripción en párrafos separados por una línea en blanco). Botón: `guia:<clave>:<paso>:<extra>`.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { t } = require('./i18n.js');

const MAX = 520; // letras por paso (unas 4-6 líneas en el móvil)
const guias = new Map();
const registrar = (clave, fn) => guias.set(clave, fn);
const CARGAR = { combate: './combate.js', cartas: './cartas.js' };

// Junta párrafos hasta ~MAX letras por paso.
function partir(texto) {
    const parrafos = String(texto || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    const pasos = [];
    for (const p of parrafos) {
        const ultimo = pasos[pasos.length - 1];
        if (ultimo && ultimo.length + p.length + 2 <= MAX) pasos[pasos.length - 1] = `${ultimo}\n\n${p}`;
        else pasos.push(p);
    }
    return pasos.length ? pasos : [''];
}

// Convierte un payload con un embed largo en el paso `n`. Si ya es corto, lo deja igual.
function paginar(payload, clave, n = 0, idioma = 'es', extra = '') {
    const emb = payload?.embeds?.[0];
    if (!emb) return payload;
    const j = typeof emb.toJSON === 'function' ? emb.toJSON() : emb;
    const pasos = partir(j.description);
    if (pasos.length <= 1) return payload;
    const i = Math.max(0, Math.min(pasos.length - 1, Number(n) || 0));
    const nuevo = new EmbedBuilder(j).setDescription(pasos[i]).setFooter({
        text: [t(idioma, `Paso ${i + 1} de ${pasos.length}`, `Step ${i + 1} of ${pasos.length}`), j.footer?.text].filter(Boolean).join(' · ').slice(0, 2048),
    });
    const id = (k) => `guia:${clave}:${k}:${extra}`.slice(0, 100);
    const fila = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(id(i - 1)).setEmoji('◀️').setLabel(t(idioma, 'Anterior', 'Back')).setStyle(ButtonStyle.Secondary).setDisabled(i === 0),
        new ButtonBuilder().setCustomId(id(i + 1)).setEmoji('▶️').setLabel(i === pasos.length - 1 ? t(idioma, 'Fin', 'Done') : t(idioma, 'Siguiente', 'Next')).setStyle(ButtonStyle.Primary).setDisabled(i === pasos.length - 1),
    );
    const resto = (payload.components || []).slice(0, 4);
    return { ...payload, embeds: [nuevo, ...payload.embeds.slice(1)], components: [fila, ...resto] };
}

// Botón «Siguiente»/«Anterior»: vuelve a pintar la guía en el paso pedido, en su mismo mensaje.
async function manejar(interaction) {
    if (!interaction.isButton?.() || !interaction.customId.startsWith('guia:')) return false;
    const [, clave, n, extra = ''] = interaction.customId.split(':');
    // Tras reiniciar el bot, el archivo de la guía puede no estar cargado aún: se carga aquí.
    if (!guias.has(clave) && CARGAR[clave]) { try { require(CARGAR[clave]); } catch { /* sin guía */ } }
    const fn = guias.get(clave);
    const { getConfigCached } = require('./config.js');
    const cfg = interaction.guildId ? await getConfigCached(interaction.guildId).catch(() => null) : null;
    const idioma = await require('./preferencias.js').idiomaInteraccion(interaction, cfg).catch(() => 'es');
    if (!fn) {
        await interaction.reply({ content: t(idioma, 'Esta guía ya no está. Ábrela otra vez desde /menu.', 'This guide is gone. Open it again from /menu.'), flags: 64 }).catch(() => {});
        return true;
    }
    const base = await fn(idioma, { interaction, cfg, extra });
    const { flags, ephemeral, ...p } = paginar(base, clave, n, idioma, extra);
    void flags; void ephemeral;
    await interaction.update(p);
    return true;
}

module.exports = { registrar, partir, paginar, manejar, MAX };
