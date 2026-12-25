// Clanes desde botones (2.8.3): sin clan, el propio mensaje deja unirse (desplegable con los clanes que tienen sitio)
// o fundar uno (ventana con nombre y emoji); salir del clan cuando eres el último pide confirmar (desaparece).
// customId: cln_unir (desplegable), cln_fundar (botón), cln_modal (ventana), cln_salir_ok (confirmar salir).
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const Clan = require('../models/Clan.js');
const clanes = require('./clanes.js');
const { t } = require('./i18n.js');
const { cifra } = require('./numeros.js');

const textoFundado = (r, idioma) => t(idioma,
    `🛡️ ¡Has fundado **${r.clan.emoji} ${r.clan.nombre}**!${r.coste ? ` (🪙 ${cifra(r.coste, idioma)})` : ''} Los demás se unen con \`/clan unirme\`. Cada XP que ganéis suma puntos para el clan.`,
    `🛡️ You founded **${r.clan.emoji} ${r.clan.nombre}**!${r.coste ? ` (🪙 ${cifra(r.coste, idioma)})` : ''} Others join with \`/clan join\`. Every XP you earn adds points for the clan.`);
const textoUnido = (uid, r, idioma) => t(idioma,
    `🤝 <@${uid}> se ha unido a **${r.clan.emoji} ${r.clan.nombre}** (${r.clan.miembros.length} miembros).`,
    `🤝 <@${uid}> joined **${r.clan.emoji} ${r.clan.nombre}** (${r.clan.miembros.length} members).`);

// Respuesta para quien no está en ningún clan: qué puede hacer, con los botones para hacerlo ya.
async function sinClan(guildId, cfg, idioma) {
    const max = Math.max(2, cfg?.clanes?.maxMiembros || 10);
    const lista = await Clan.find({ guildId }).select('nombre emoji miembros puntosSemana').limit(200).lean();
    const conSitio = lista.filter((c) => (c.miembros || []).length < max)
        .sort((a, b) => (b.miembros || []).length - (a.miembros || []).length).slice(0, 25);
    const filas = [];
    if (conSitio.length) {
        filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('cln_unir')
            .setPlaceholder(t(idioma, '🤝 Elige un clan para unirte…', '🤝 Pick a clan to join…'))
            .addOptions(conSitio.map((c) => ({ value: c.nombre.slice(0, 100), label: `${c.emoji || '🛡️'} ${c.nombre}`.slice(0, 100), description: t(idioma, `${(c.miembros || []).length}/${max} miembros`, `${(c.miembros || []).length}/${max} members`) })))));
    }
    const coste = cfg?.clanes?.costeCrear || 0;
    filas.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('cln_fundar').setStyle(conSitio.length ? ButtonStyle.Secondary : ButtonStyle.Primary).setEmoji('🛡️')
        .setLabel(coste ? t(idioma, `Fundar un clan (🪙 ${cifra(coste, idioma)})`, `Found a clan (🪙 ${cifra(coste, idioma)})`) : t(idioma, 'Fundar un clan', 'Found a clan'))));
    const content = conSitio.length
        ? t(idioma, '🛡️ No estás en ningún clan. Únete a uno de la lista o funda el tuyo:', '🛡️ You’re not in a clan. Join one from the list or found your own:')
        : t(idioma, '🛡️ No estás en ningún clan y no hay ninguno con sitio. ¡Funda el primero!', '🛡️ You’re not in a clan and none have room. Found the first one!');
    return { content, components: filas, flags: 64, allowedMentions: { parse: [] } };
}

function ventanaFundar(idioma) {
    return new ModalBuilder().setCustomId('cln_modal').setTitle(t(idioma, '🛡️ Fundar un clan', '🛡️ Found a clan')).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('nombre').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(3).setMaxLength(32)
            .setLabel(t(idioma, 'Nombre del clan', 'Clan name')).setPlaceholder(t(idioma, 'Los Lobos', 'The Wolves'))),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('emoji').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(8)
            .setLabel(t(idioma, 'Su emoji (opcional)', 'Its emoji (optional)')).setPlaceholder('🐺')),
    );
}

// Botón de confirmar al salir siendo el último (el clan desaparece).
const filaConfirmarSalir = (idioma) => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('cln_salir_ok').setStyle(ButtonStyle.Danger).setEmoji('👋').setLabel(t(idioma, 'Sí, salir y borrar el clan', 'Yes, leave and delete the clan')));

async function manejar(interaction) {
    const id = interaction.customId || '';
    if (!id.startsWith('cln_')) return false;
    const { getConfigCached } = require('./config.js');
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const idioma = await idiomaInteraccion(interaction, cfg);
    const gid = interaction.guildId; const uid = interaction.user.id;
    if (!cfg?.clanes?.activo) { await interaction.reply({ content: t(idioma, '🛡️ Los clanes no están activados en este servidor.', '🛡️ Clans aren’t turned on on this server.'), flags: 64 }); return true; }
    if (interaction.isButton() && id === 'cln_fundar') { await interaction.showModal(ventanaFundar(idioma)); return true; }
    if (interaction.isModalSubmit() && id === 'cln_modal') {
        const r = await clanes.crear(gid, uid, cfg, interaction.fields.getTextInputValue('nombre'), interaction.fields.getTextInputValue('emoji') || null, idioma);
        if (r.error) { await interaction.reply({ content: `❌ ${r.error}`, flags: 64 }); return true; }
        await interaction.reply({ content: textoFundado(r, idioma), allowedMentions: { parse: [] } });
        return true;
    }
    if (interaction.isStringSelectMenu() && id === 'cln_unir') {
        const r = await clanes.unirse(gid, uid, cfg, interaction.values[0], idioma);
        // Si falla (se ha llenado, ya no existe…), el mismo mensaje con la lista al día y el motivo arriba.
        if (r.error) {
            const v = await sinClan(gid, cfg, idioma);
            const yaTiene = await clanes.clanDe(gid, uid);
            await interaction.update(yaTiene ? { content: `❌ ${r.error}`, components: [] } : { content: `❌ ${r.error}\n${v.content}`, components: v.components });
            return true;
        }
        await interaction.update({ content: t(idioma, `✅ Ya estás en **${r.clan.emoji} ${r.clan.nombre}**.`, `✅ You’re now in **${r.clan.emoji} ${r.clan.nombre}**.`), components: [] }).catch(() => {});
        await interaction.followUp({ content: textoUnido(uid, r, idioma), allowedMentions: { parse: [] } }).catch(() => {});
        return true;
    }
    if (interaction.isButton() && id === 'cln_salir_ok') {
        const r = await clanes.salir(gid, uid, idioma);
        await interaction.update({ content: r.error ? `❌ ${r.error}` : textoSalida(r, idioma), components: [] });
        return true;
    }
    return false;
}

function textoSalida(r, idioma) {
    if (r.disuelto) return t(idioma, `👋 Has salido de **${r.clan.nombre}**. Como no quedaba nadie, el clan ha desaparecido.`, `👋 You left **${r.clan.nombre}**. As nobody was left, the clan is gone.`);
    return r.nuevoLider
        ? t(idioma, `👋 Has salido de **${r.clan.nombre}**. Ahora el líder es <@${r.nuevoLider}>.`, `👋 You left **${r.clan.nombre}**. The new leader is <@${r.nuevoLider}>.`)
        : t(idioma, `👋 Has salido de **${r.clan.nombre}**.`, `👋 You left **${r.clan.nombre}**.`);
}

module.exports = { sinClan, ventanaFundar, filaConfirmarSalir, textoFundado, textoUnido, textoSalida, manejar };
