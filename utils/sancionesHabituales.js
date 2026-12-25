// 2.8.9: los 4 tipos de sanción que usa casi todo el mundo, para crearlos desde Discord con un botón (csan_hab).
// Los mismos (y con los mismos nombres, es y en) que «Crear los 4 habituales» del panel: sokyo-panelFRONTEND/src/hooks/useTiposHabituales.js
// y `mod_v.habituales` en {es,en}.panel.js. Si cambia un nombre, cámbialo en los dos sitios.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const TipoSancion = require('../models/TipoSancion.js');
const { t } = require('./i18n.js');

const HABITUALES = [
    { accion: 'aviso', duracionMin: 0, emoji: '⚠️', color: '#f1c40f', es: ['Aviso', 'Un toque de atención por escrito.'], en: ['Warning', 'A written heads-up.'] },
    { accion: 'timeout', duracionMin: 60, emoji: '🔇', color: '#e67e22', es: ['Aislar 1 hora', 'No puede escribir ni hablar durante una hora.'], en: ['Time out 1 hour', 'Can’t type or talk for an hour.'] },
    { accion: 'expulsion', duracionMin: 0, emoji: '👢', color: '#e74c3c', es: ['Expulsar', 'Lo saca del servidor; puede volver con una invitación.'], en: ['Kick', 'Removes them from the server; they can come back with an invite.'] },
    { accion: 'ban', duracionMin: 0, emoji: '🔨', color: '#992d22', es: ['Banear', 'Lo saca del servidor para siempre.'], en: ['Ban', 'Removes them from the server for good.'] },
];

const filaHabituales = (idioma) => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('csan_hab').setStyle(ButtonStyle.Success).setLabel(t(idioma, 'Crear los 4 habituales', 'Create the usual 4')));

// Crea los que falten (por nombre). Devuelve cuántos ha creado y la lista final de nombres.
const creando = new Set(); // un servidor a la vez (doble clic o dos admins)
async function crearHabituales(guildId, idioma) {
    if (creando.has(guildId)) return null;
    creando.add(guildId);
    try { return await crearHabitualesYa(guildId, idioma); } finally { creando.delete(guildId); }
}
async function crearHabitualesYa(guildId, idioma) {
    const ya = await TipoSancion.find({ guildId }, { nombre: 1, orden: 1 }).lean();
    const nombres = new Set(ya.map((x) => x.nombre.trim().toLowerCase()));
    let orden = ya.reduce((m, x) => Math.max(m, x.orden || 0), 0);
    let creados = 0;
    for (const h of HABITUALES) {
        const [nombre, descripcion] = t(idioma, h.es, h.en);
        // Ya está si existe en cualquiera de los dos idiomas (pudo crearse desde el panel en el otro).
        if (nombres.has(h.es[0].toLowerCase()) || nombres.has(h.en[0].toLowerCase())) continue;
        await TipoSancion.create({ guildId, nombre, descripcion, accion: h.accion, duracionMin: h.duracionMin, color: h.color, emoji: h.emoji, orden: ++orden });
        creados++;
    }
    const todos = await TipoSancion.find({ guildId }).sort({ orden: 1 }).lean();
    return { creados, nombres: todos.map((x) => x.nombre) };
}

async function manejar(interaction, cfg) {
    if (!interaction.isButton() || interaction.customId !== 'csan_hab') return false;
    const idioma = cfg;
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({ content: t(idioma, 'Esto lo hace quien puede gestionar el servidor.', 'This is for people who can manage the server.'), flags: 64 });
        return true;
    }
    await interaction.deferUpdate();
    const r = await crearHabituales(interaction.guildId, idioma);
    if (!r) return true; // otro clic ya los está creando
    await interaction.editReply({
        content: t(idioma, `Listo. Tipos de sanción: ${r.nombres.map((n) => `\`${n}\``).join(', ')}.\nÚsalos con \`/sancionar usuario: @alguien tipo: <tipo>\`.`, `Done. Sanction types: ${r.nombres.map((n) => `\`${n}\``).join(', ')}.\nUse them with \`/sanction user: @someone type: <type>\`.`),
        components: [],
    });
    return true;
}

module.exports = { HABITUALES, filaHabituales, crearHabituales, manejar };
