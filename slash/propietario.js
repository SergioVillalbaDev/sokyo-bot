// /propietario funciones — los interruptores de funciones desde Discord (utils/funciones.js), por si los
// propietarios no tienen el panel a mano. SOLO propietarios del bot (utils/propietarios.js). Todo es efímero.
// Se elige la zona, luego la función, y se cambia su estado: «Activa», «Solo servidores de prueba» o «Apagada»
// (estos dos piden confirmar en una ventana, con el motivo opcional). Lo mismo que el panel; nada se borra.
// Los botones y ventanas (prop:…) llegan por utils/interaccionesExtra.js.
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
    ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { OWNER_IDS } = require('../utils/propietarios.js');
const { t } = require('../utils/i18n.js');
const F = require('../utils/funciones.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });
const ICONO = { activa: '🟢', pruebas: '🧪', apagada: '⏸️' };
const ETIQUETA = { activa: ['Activa', 'On'], pruebas: ['Solo servidores de prueba', 'Test servers only'], apagada: ['Apagada', 'Off'] };
const etiqueta = (estado, idioma) => t(idioma, ...ETIQUETA[estado]);

async function idiomaDe(interaction) {
    return require('../utils/preferencias.js').idiomaInteraccion(interaction, null).catch(() => 'es');
}
const noPropietario = (interaction, idioma) => interaction.reply({ content: t(idioma, '⛔ Esto es solo para los propietarios del bot.', '⛔ This is only for the bot owners.'), flags: 64 });

// La pantalla: resumen de todo, zona elegida, función elegida con sus botones.
async function vista(idioma, userId, grupo = null, fid = null, aviso = '') {
    const lista = await F.listaCompleta();
    const porGrupo = Object.keys(F.GRUPOS).map((g) => [g, lista.filter((f) => f.grupo === g)]);
    const pausadas = lista.filter((f) => f.estado !== 'activa');
    const e = new EmbedBuilder().setColor(pausadas.length ? '#f59e0b' : '#22c55e')
        .setTitle(t(idioma, '🎛️ Interruptores de funciones', '🎛️ Feature switches'))
        .setDescription([
            aviso,
            t(idioma, 'Pausa una función en **todo Sokyo** sin desplegar. No se borra nada: al activarla, todo sigue como estaba.',
                'Pause a feature across **all of Sokyo** without deploying. Nothing is deleted: when you turn it back on, everything is as it was.'),
            `🟢 ${etiqueta('activa', idioma)} · 🧪 ${etiqueta('pruebas', idioma)} · ⏸️ ${etiqueta('apagada', idioma)}`,
            '',
            pausadas.length
                ? `**${t(idioma, 'En pausa ahora', 'Paused now')}:** ${pausadas.map((f) => `${ICONO[f.estado]} ${t(idioma, f.es, f.en)}`).join(' · ')}`
                : t(idioma, '✅ Ahora mismo todo está activo.', '✅ Everything is on right now.'),
        ].filter((x) => x !== null && x !== undefined).join('\n').slice(0, 4000));
    for (const [g, fs] of porGrupo) {
        if (grupo && g !== grupo) continue;
        const G = F.GRUPOS[g];
        e.addFields({ name: `${G.emoji} ${t(idioma, G.es, G.en)}`, value: fs.map((f) => `${ICONO[f.estado]} ${t(idioma, f.es, f.en)}`).join('\n').slice(0, 1024) || '—', inline: !grupo });
    }
    const filas = [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`prop:g:${userId}`)
        .setPlaceholder(t(idioma, '1. Elige una zona…', '1. Pick an area…'))
        .addOptions(Object.entries(F.GRUPOS).map(([g, G]) => ({ value: g, emoji: G.emoji, label: t(idioma, G.es, G.en), default: g === grupo }))))];
    if (grupo) {
        filas.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`prop:f:${grupo}:${userId}`)
            .setPlaceholder(t(idioma, '2. Elige una función…', '2. Pick a feature…'))
            .addOptions(lista.filter((f) => f.grupo === grupo).slice(0, 25).map((f) => ({
                value: f.id, emoji: f.emoji, label: `${ICONO[f.estado]} ${t(idioma, f.es, f.en)}`.slice(0, 100),
                description: t(idioma, f.frase.es, f.frase.en).slice(0, 100), default: f.id === fid,
            })))));
    }
    const f = fid ? lista.find((x) => x.id === fid) : null;
    if (f) {
        const ult = f.historial[0];
        e.addFields({ name: `${f.emoji} ${t(idioma, f.es, f.en)} · ${ICONO[f.estado]} ${etiqueta(f.estado, idioma)}`, value: [
            t(idioma, f.frase.es, f.frase.en),
            f.motivo ? `${t(idioma, 'Motivo', 'Reason')}: ${f.motivo}` : null,
            ult ? `${t(idioma, 'Último cambio', 'Last change')}: ${ult.porNombre || '?'} · <t:${Math.floor(new Date(ult.fecha).getTime() / 1000)}:R>` : null,
        ].filter(Boolean).join('\n').slice(0, 1024) });
        filas.push(new ActionRowBuilder().addComponents(F.ESTADOS.map((est) => new ButtonBuilder()
            .setCustomId(`prop:e:${f.id}:${est}:${userId}`).setEmoji(ICONO[est]).setLabel(etiqueta(est, idioma))
            .setStyle(est === 'apagada' ? ButtonStyle.Danger : est === 'pruebas' ? ButtonStyle.Primary : ButtonStyle.Success)
            .setDisabled(f.estado === est))));
    }
    return { embeds: [e], components: filas, flags: 64 };
}

async function cambiar(interaction, idioma, fid, estado, motivo, grupo) {
    const f = F.funcion(fid);
    try {
        await F.cambiar(fid, estado, { motivo, porId: interaction.user.id, porNombre: interaction.user.username });
    } catch (e) {
        return interaction.reply({ content: t(idioma, `❌ No se ha podido guardar: ${e.message}`, `❌ Couldn’t save: ${e.message}`), flags: 64 });
    }
    const aviso = t(idioma, `✅ **${f.es}** → ${ICONO[estado]} ${etiqueta(estado, 'es')}. Surte efecto en unos segundos.`,
        `✅ **${f.en}** → ${ICONO[estado]} ${etiqueta(estado, 'en')}. It takes effect in a few seconds.`);
    const v = await vista(idioma, interaction.user.id, grupo || f.grupo, fid, aviso);
    const { flags, ...resto } = v;
    if (interaction.isModalSubmit() && !interaction.message) return interaction.reply(v);
    return interaction.update(resto);
}

// Botones, menús y ventanas (prop:…). Devuelve true si era suyo.
async function manejar(interaction) {
    const id = interaction.customId || '';
    if (!id.startsWith('prop:')) return false;
    const idioma = await idiomaDe(interaction);
    const partes = id.split(':');
    const dueno = partes[partes.length - 1];
    if (!OWNER_IDS.has(interaction.user.id) || dueno !== interaction.user.id) { await noPropietario(interaction, idioma); return true; }
    const tipo = partes[1];
    if (tipo === 'g' && interaction.isStringSelectMenu()) {
        const { flags, ...v } = await vista(idioma, interaction.user.id, interaction.values[0]);
        await interaction.update(v);
        return true;
    }
    if (tipo === 'f' && interaction.isStringSelectMenu()) {
        const { flags, ...v } = await vista(idioma, interaction.user.id, partes[2], interaction.values[0]);
        await interaction.update(v);
        return true;
    }
    if (tipo === 'e' && interaction.isButton()) {
        const [, , fid, estado] = partes;
        if (!F.funcion(fid) || !F.ESTADOS.includes(estado)) return false;
        if (estado === 'activa') { await cambiar(interaction, idioma, fid, estado, '', null); return true; }
        // Pausar pide confirmar (y el motivo, opcional) en una ventana.
        const f = F.funcion(fid);
        const titulo = estado === 'apagada' ? t(idioma, `Apagar «${f.es}»`, `Turn off “${f.en}”`) : t(idioma, `«${f.es}» solo en pruebas`, `“${f.en}” test servers only`);
        await interaction.showModal(new ModalBuilder().setCustomId(`prop:m:${fid}:${estado}:${interaction.user.id}`).setTitle(titulo.slice(0, 45))
            .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('motivo').setStyle(TextInputStyle.Paragraph)
                .setRequired(false).setMaxLength(300)
                .setLabel(t(idioma, 'Motivo (opcional) · Enviar = confirmar', 'Reason (optional) · Submit = confirm').slice(0, 45))
                .setPlaceholder(t(idioma, 'Por ejemplo: falla al abrir sobres, lo revisamos', 'For example: opening packs fails, we’re checking it')))));
        return true;
    }
    if (tipo === 'm' && interaction.isModalSubmit()) {
        const [, , fid, estado] = partes;
        if (!F.funcion(fid) || !F.ESTADOS.includes(estado)) return false;
        const motivo = String(interaction.fields.getTextInputValue('motivo') || '').trim();
        await cambiar(interaction, idioma, fid, estado, motivo, null);
        return true;
    }
    return false;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('owner')
        .setNameLocalizations(ES('propietario'))
        .setDescription('🎛️ Bot owners only: pause or resume features across Sokyo')
        .setDescriptionLocalizations(ES('🎛️ Solo propietarios del bot: pausar o reanudar funciones en todo Sokyo'))
        .addSubcommand((s) => s.setName('features').setNameLocalizations(ES('funciones'))
            .setDescription('Feature switches: on, test servers only or off')
            .setDescriptionLocalizations(ES('Interruptores de funciones: activa, solo pruebas o apagada'))),

    async execute(interaction) {
        const idioma = await idiomaDe(interaction);
        if (!OWNER_IDS.has(interaction.user.id)) return noPropietario(interaction, idioma);
        return interaction.reply(await vista(idioma, interaction.user.id));
    },
    manejar,
};
