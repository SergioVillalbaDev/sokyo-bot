const TipoSancion = require('../models/TipoSancion.js');
const { primeraMencion } = require('../utils/mencion.js');
const { aplicarComando } = require('../utils/modCommands.js');
const { t } = require('../utils/i18n.js');

module.exports = {
    name: 'sanction',
    aliases: ['sancion', 'sancionar'], // en español también
    description: 'Applies a sanction type from the panel. Usage: !sanction @user <type> [reason]',

    async execute(message, args, client, cfg) {
        const tipos = await TipoSancion.find({ guildId: message.guild.id }).sort({ orden: 1 });
        const target = primeraMencion(message);

        // Texto tras quitar la mención: empieza por el nombre del tipo, luego el motivo.
        const rest = args.filter((a) => !/^<@!?\d+>$/.test(a)).join(' ').trim();

        // Sin usuario o sin tipo: mostramos la lista de tipos disponibles.
        if (!target || !rest) {
            // 2.8.9: sin tipos, un botón crea los 4 habituales ahí mismo (como en el panel).
            if (tipos.length === 0 && message.member?.permissions?.has?.('ManageGuild')) {
                return message.reply({ content: t(cfg, 'Todavía no hay tipos de sanción. Crea los 4 habituales (aviso, aislar 1 hora, expulsar y banear) con el botón y cámbialos luego en el panel si quieres.', 'No sanction types yet. Create the usual 4 (warn, 1-hour timeout, kick and ban) with the button, and change them later in the panel if you like.'),
                    components: [require('../utils/sancionesHabituales.js').filaHabituales(cfg)] });
            }
            if (tipos.length === 0) return message.reply(t(cfg, 'Todavía no hay tipos de sanción. Pídele a un admin que los cree en el panel (Moderación → Tipos de sanción).', 'No sanction types yet. Ask an admin to create them in the panel (Moderation → Sanction types).'));
            return message.reply(t(cfg,
                `📋 Tipos disponibles: ${tipos.map((x) => `\`${x.nombre}\``).join(', ')}\nUso: \`/sancionar usuario: @alguien tipo: <tipo> motivo: …\``,
                `📋 Available types: ${tipos.map((x) => `\`${x.nombre}\``).join(', ')}\nUsage: \`/sanction user: @someone type: <type> reason: …\``));
        }

        // Buscamos el tipo cuyo nombre encabeza el texto (el más largo si hay varios).
        const match = tipos
            .filter((x) => rest.toLowerCase().startsWith(x.nombre.toLowerCase()))
            .sort((a, b) => b.nombre.length - a.nombre.length)[0];

        if (!match) return message.reply(t(cfg, '❌ No encuentro ese tipo. Usa `/sancionar` sin tipo para ver la lista.', '❌ Type not found. Use `/sanction` without a type to see the list.'));

        const motivo = rest.slice(match.nombre.length).trim();
        await aplicarComando(message, client, {
            accion: match.accion,
            duracionMin: match.duracionMin,
            borrarMensajesHoras: match.borrarMensajesHoras,
            motivo,
            nombre: match.nombre,
        });
    },
};
