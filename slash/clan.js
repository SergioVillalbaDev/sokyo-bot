const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const clanes = require('../utils/clanes.js');
const CB = require('../utils/clanesBotones.js');
const Clan = require('../models/Clan.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /clan crear · unirme · salir · info · ranking · expulsar
module.exports = {
    data: new SlashCommandBuilder()
        .setName('clan')
        .setDescription('Clans: teams that compete every week for XP')
        .setDescriptionLocalizations(ES('Clanes: equipos que compiten cada semana por XP'))
        .setContexts(InteractionContextType.Guild)
        .addSubcommand((s) => s.setName('create').setNameLocalizations(ES('crear'))
            .setDescription('Found a clan (you’ll be its leader)')
            .setDescriptionLocalizations(ES('Funda un clan (serás su líder)'))
            .addStringOption((o) => o.setName('name').setNameLocalizations(ES('nombre')).setDescription('Clan name').setDescriptionLocalizations(ES('Nombre del clan')).setRequired(true).setMinLength(3).setMaxLength(32))
            .addStringOption((o) => o.setName('emoji').setDescription('Its emoji, e.g. 🐺 (optional)').setDescriptionLocalizations(ES('Su emoji, por ejemplo 🐺 (opcional)')).setMaxLength(8)))
        .addSubcommand((s) => s.setName('join').setNameLocalizations(ES('unirme'))
            .setDescription('Join a clan')
            .setDescriptionLocalizations(ES('Únete a un clan'))
            .addStringOption((o) => o.setName('name').setNameLocalizations(ES('nombre')).setDescription('Which clan').setDescriptionLocalizations(ES('A qué clan')).setRequired(true).setAutocomplete(true)))
        .addSubcommand((s) => s.setName('leave').setNameLocalizations(ES('salir'))
            .setDescription('Leave your clan')
            .setDescriptionLocalizations(ES('Sal de tu clan')))
        .addSubcommand((s) => s.setName('info')
            .setDescription('A clan’s members and points (yours if you don’t pick one)')
            .setDescriptionLocalizations(ES('Los miembros y puntos de un clan (el tuyo si no eliges)'))
            .addStringOption((o) => o.setName('name').setNameLocalizations(ES('nombre')).setDescription('Which clan').setDescriptionLocalizations(ES('Qué clan')).setAutocomplete(true)))
        .addSubcommand((s) => s.setName('war').setNameLocalizations(ES('guerra'))
            .setDescription('⚔️ This week’s clan war: your rival and the score')
            .setDescriptionLocalizations(ES('⚔️ La guerra de clanes de esta semana: tu rival y cómo vais')))
        .addSubcommand((s) => s.setName('ranking')
            .setDescription('This week’s clan standings')
            .setDescriptionLocalizations(ES('La clasificación de clanes de esta semana')))
        .addSubcommand((s) => s.setName('invite').setNameLocalizations(ES('invitar'))
            .setDescription('Invite someone to your clan: they get a button to join')
            .setDescriptionLocalizations(ES('Invita a alguien a tu clan: le sale un botón para unirse'))
            .addUserOption((o) => o.setName('member').setNameLocalizations(ES('miembro')).setDescription('Who').setDescriptionLocalizations(ES('A quién')).setRequired(true)))
        .addSubcommand((s) => s.setName('kick').setNameLocalizations(ES('expulsar'))
            .setDescription('(Leader) Remove someone from your clan')
            .setDescriptionLocalizations(ES('(Líder) Echa a alguien de tu clan'))
            .addUserOption((o) => o.setName('member').setNameLocalizations(ES('miembro')).setDescription('Who').setDescriptionLocalizations(ES('A quién')).setRequired(true))),

    async autocomplete(interaction) {
        const escrito = clanes.clave(interaction.options.getFocused());
        const lista = await Clan.find({ guildId: interaction.guildId }).select('nombre nombreClave emoji miembros').limit(200).lean();
        await interaction.respond(lista
            .filter((c) => !escrito || c.nombreClave.includes(escrito))
            .slice(0, 25)
            .map((c) => ({ name: `${c.emoji} ${c.nombre} (${c.miembros.length})`.slice(0, 100), value: c.nombre })));
    },

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        const sub = interaction.options.getSubcommand();
        const gid = interaction.guildId;
        const uid = interaction.user.id;
        const privado = (content) => interaction.reply({ content, flags: 64 });

        if (sub === 'ranking') {
            return interaction.reply({ embeds: [clanes.embedRanking(await clanes.ranking(gid, 10), idioma)], allowedMentions: { parse: [] } });
        }
        if (sub === 'war') {
            if (!cfg?.clanes?.activo) return privado(t(idioma, '🛡️ Los clanes no están activados en este servidor.', '🛡️ Clans aren’t turned on on this server.'));
            await interaction.deferReply();
            const v = await require('../utils/guerraClanes.js').vista(gid, uid, idioma);
            if (v.flags) { await interaction.deleteReply().catch(() => {}); return interaction.followUp(v); }
            return interaction.editReply({ ...v, allowedMentions: { parse: [] } });
        }
        if (sub === 'info') {
            const nombre = interaction.options.getString('name');
            const clan = nombre ? await clanes.buscar(gid, nombre) : await clanes.clanDe(gid, uid);
            if (!clan && nombre) return privado(t(idioma, 'No hay ningún clan con ese nombre.', 'There’s no clan with that name.'));
            // 2.8.3: sin clan, unirse o fundar desde el propio mensaje.
            if (!clan) return interaction.reply(cfg?.clanes?.activo ? await CB.sinClan(gid, cfg, idioma) : { content: t(idioma, 'No estás en ningún clan.', 'You’re not in a clan.'), flags: 64 });
            return interaction.reply({ embeds: [clanes.embedClan(clan, idioma)], allowedMentions: { parse: [] } });
        }
        if (!cfg?.clanes?.activo) return privado(t(idioma, '🛡️ Los clanes no están activados en este servidor.', '🛡️ Clans aren’t turned on on this server.'));

        if (sub === 'create') {
            const r = await clanes.crear(gid, uid, cfg, interaction.options.getString('name'), interaction.options.getString('emoji'), idioma);
            if (r.error) return privado(`❌ ${r.error}`);
            return interaction.reply({ content: CB.textoFundado(r, idioma), allowedMentions: { parse: [] } });
        }
        if (sub === 'join') {
            const r = await clanes.unirse(gid, uid, cfg, interaction.options.getString('name'), idioma);
            if (r.error) {
                // No existe ese nombre: la lista de clanes con sitio, para elegir sin volver a escribir.
                if (!(await clanes.clanDe(gid, uid)) && !(await clanes.buscar(gid, interaction.options.getString('name')))) {
                    const v = await CB.sinClan(gid, cfg, idioma);
                    return interaction.reply({ ...v, content: `❌ ${r.error}\n${v.content}` });
                }
                return privado(`❌ ${r.error}`);
            }
            return interaction.reply({ content: CB.textoUnido(uid, r, idioma), allowedMentions: { parse: [] } });
        }
        if (sub === 'leave') {
            // 2.8.3: si eres el último, el clan desaparece: se pide confirmar.
            const mio = await clanes.clanDe(gid, uid);
            if (mio && (mio.miembros || []).length <= 1) {
                return interaction.reply({ content: t(idioma, `⚠️ Eres el último de **${mio.nombre}**: si sales, el clan desaparece con sus puntos. ¿Seguro?`, `⚠️ You’re the last one in **${mio.nombre}**: if you leave, the clan is deleted with its points. Are you sure?`), components: [CB.filaConfirmarSalir(idioma)], flags: 64 });
            }
            const r = await clanes.salir(gid, uid, idioma);
            if (r.error) return mio ? privado(`❌ ${r.error}`) : interaction.reply(await CB.sinClan(gid, cfg, idioma));
            return privado(CB.textoSalida(r, idioma));
        }
        if (sub === 'invite') {
            // 2.9.4: invitar con un botón que solo puede pulsar el invitado.
            const v = await CB.invitacion(gid, uid, interaction.options.getUser('member'), cfg, idioma);
            if (v.error) return privado(`❌ ${v.error}`);
            return interaction.reply(v);
        }
        if (sub === 'kick') {
            const objetivo = interaction.options.getUser('member');
            const r = await clanes.expulsar(gid, uid, objetivo.id, idioma);
            if (r.error) return privado(`❌ ${r.error}`);
            return privado(t(idioma, `✅ **${objetivo.username}** ya no está en **${r.clan.nombre}**.`, `✅ **${objetivo.username}** is no longer in **${r.clan.nombre}**.`));
        }
        return privado('?');
    },
};
