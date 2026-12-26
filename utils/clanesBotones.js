// Clanes desde botones (2.8.3): sin clan, el propio mensaje deja unirse (desplegable con los clanes que tienen sitio)
// o fundar uno (ventana con nombre y emoji); salir del clan cuando eres el último pide confirmar (desaparece).
// customId: cln_unir (desplegable), cln_fundar (botón), cln_modal (ventana), cln_salir_ok (confirmar salir),
// cln_inv:<clanId>:<invitadoId> (2.9.4: aceptar la invitación de /clan invitar; solo el invitado).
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

// 2.9.4: /clan invitar. Un mensaje en el canal que menciona al invitado, con un botón que solo él puede pulsar.
async function invitacion(guildId, userId, invitado, cfg, idioma) {
    const mio = await clanes.clanDe(guildId, userId);
    // Sin clan: la misma respuesta con botones para unirse o fundar uno (2.8.4: «cuando falta algo, botón que lo resuelva»).
    if (!mio) { const v = await sinClan(guildId, cfg, idioma); return { ...v, content: t(idioma, `Para invitar a alguien tienes que estar en un clan. ${v.content}`, `To invite someone you need to be in a clan. ${v.content}`) }; }
    if (invitado.bot) return { error: t(idioma, 'Los bots no pueden entrar en un clan.', 'Bots can’t join a clan.') };
    if (invitado.id === userId) return { error: t(idioma, 'Ya estás en tu clan.', 'You’re already in your clan.') };
    const suyo = await clanes.clanDe(guildId, invitado.id);
    if (suyo) return { error: String(suyo._id) === String(mio._id) ? t(idioma, `<@${invitado.id}> ya está en tu clan.`, `<@${invitado.id}> is already in your clan.`) : t(idioma, `<@${invitado.id}> ya está en otro clan (**${suyo.nombre}**).`, `<@${invitado.id}> is already in another clan (**${suyo.nombre}**).`) };
    const max = Math.max(2, cfg?.clanes?.maxMiembros || 10);
    if ((mio.miembros || []).length >= max) return { error: t(idioma, `**${mio.nombre}** está lleno (${max} miembros como mucho).`, `**${mio.nombre}** is full (${max} members max).`) };
    return {
        content: t(idioma, `🛡️ <@${invitado.id}>, <@${userId}> te invita a **${mio.emoji} ${mio.nombre}** (${(mio.miembros || []).length}/${max}). Pulsa el botón para unirte.`, `🛡️ <@${invitado.id}>, <@${userId}> invites you to **${mio.emoji} ${mio.nombre}** (${(mio.miembros || []).length}/${max}). Press the button to join.`),
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`cln_inv:${mio._id}:${invitado.id}:${userId}`).setStyle(ButtonStyle.Success).setEmoji('🤝').setLabel(t(idioma, `Unirme a ${mio.nombre}`, `Join ${mio.nombre}`).slice(0, 80)))],
        allowedMentions: { users: [invitado.id] },
    };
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
    if (interaction.isButton() && id.startsWith('cln_inv:')) {
        const [, clanId, invitadoId, invitaId] = id.split(':');
        if (uid !== invitadoId) { await interaction.reply({ content: t(idioma, 'Esta invitación es para otra persona. Pide la tuya a alguien del clan o mira los clanes con /clan info.', 'This invite is for someone else. Ask someone in the clan for yours or see the clans with /clan info.'), flags: 64 }); return true; }
        const clan = await Clan.findOne({ _id: clanId, guildId: gid }).select('nombre miembros').lean().catch(() => null);
        if (!clan) { await interaction.update({ content: t(idioma, 'Ese clan ya no existe.', 'That clan no longer exists.'), components: [] }); return true; }
        // La invitación caduca a las 24 h o si quien invitó ya no está en el clan (así un botón viejo no deshace una expulsión).
        const vieja = Date.now() - (interaction.message?.createdTimestamp || 0) > 24 * 3600 * 1000;
        if (vieja || !(clan.miembros || []).includes(invitaId)) {
            await interaction.update({ content: t(idioma, `Esta invitación a **${clan.nombre}** ya no vale. Pide otra con \`/clan invitar\`.`, `This invite to **${clan.nombre}** is no longer valid. Ask for a new one with \`/clan invite\`.`), components: [], allowedMentions: { parse: [] } });
            return true;
        }
        const r = await clanes.unirse(gid, uid, cfg, clan.nombre, idioma);
        if (r.error) { await interaction.reply({ content: `❌ ${r.error}`, flags: 64 }); return true; }
        await interaction.update({ content: textoUnido(uid, r, idioma), components: [], allowedMentions: { parse: [] } });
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

module.exports = { invitacion, sinClan, ventanaFundar, filaConfirmarSalir, textoFundado, textoUnido, textoSalida, manejar };
