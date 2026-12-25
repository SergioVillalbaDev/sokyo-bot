const { SlashCommandBuilder, EmbedBuilder, PermissionsBitField } = require('discord.js');
const referidos = require('../utils/referidos.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');
const { cifra } = require('../utils/numeros.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });

// /referidos ver · canjear · destino — el programa de referidos (utils/referidos.js).
module.exports = {
    data: new SlashCommandBuilder()
        .setName('referrals')
        .setNameLocalizations(ES('referidos'))
        .setDescription('Recommend Sokyo and earn Premium days for your server')
        .setDescriptionLocalizations(ES('Recomienda Sokyo y gana días de Premium para tu servidor'))
        .addSubcommand((s) => s.setName('view').setNameLocalizations(ES('ver'))
            .setDescription('Your referral code and how it’s going').setDescriptionLocalizations(ES('Tu código de referido y cómo va')))
        .addSubcommand((s) => s.setName('redeem').setNameLocalizations(ES('canjear'))
            .setDescription('Say who recommended Sokyo to this server').setDescriptionLocalizations(ES('Di quién te recomendó Sokyo para este servidor'))
            .addStringOption((o) => o.setName('code').setNameLocalizations(ES('codigo')).setDescription('The code they gave you')
                .setDescriptionLocalizations(ES('El código que te dio')).setRequired(true).setMaxLength(12)))
        .addSubcommand((s) => s.setName('destination').setNameLocalizations(ES('destino'))
            .setDescription('Send your Premium days to THIS server').setDescriptionLocalizations(ES('Que tus días de Premium vayan a ESTE servidor'))),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        const sub = interaction.options.getSubcommand();

        if (sub === 'redeem') {
            if (!interaction.guild) return interaction.reply({ content: t(idioma, '❌ Úsalo dentro del servidor nuevo.', '❌ Use it inside the new server.'), flags: 64 });
            const r = await referidos.canjear(interaction.guild, interaction.member, interaction.options.getString('code'));
            if (r.error) return interaction.reply({ content: `❌ ${referidos.textoError(idioma, r.error)}`, flags: 64 });
            return interaction.reply({ content: t(idioma,
                `✅ ¡Hecho! Si Sokyo sigue aquí dentro de ${referidos.DIAS_ESPERA} días y el servidor tiene al menos ${referidos.MIEMBROS_MIN} personas (sin contar bots) con cuentas de ${referidos.DIAS_CUENTA} días o más, <@${r.referidorId}> recibirá su premio.`,
                `✅ Done! If Sokyo is still here in ${referidos.DIAS_ESPERA} days and the server has at least ${referidos.MIEMBROS_MIN} people (bots don’t count) with accounts ${referidos.DIAS_CUENTA}+ days old, <@${r.referidorId}> will get their reward.`),
            allowedMentions: { parse: [] } });
        }

        if (sub === 'destination') {
            if (!interaction.guild) return interaction.reply({ content: t(idioma, '❌ Úsalo en el servidor que quieres que reciba los días.', '❌ Use it in the server that should get the days.'), flags: 64 });
            if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return interaction.reply({ content: t(idioma, '❌ Tienes que poder «Gestionar servidor» aquí.', '❌ You need “Manage Server” here.'), flags: 64 });
            }
            await referidos.fijarDestino(interaction.user.id, interaction.guild.id);
            return interaction.reply({ content: t(idioma, `✅ Tus días de Premium irán a **${interaction.guild.name}**.`, `✅ Your Premium days will go to **${interaction.guild.name}**.`), flags: 64 });
        }

        const r = await referidos.resumen(interaction.user.id);
        const destino = r.destinoGuildId ? client.guilds.cache.get(r.destinoGuildId) : null;
        const embed = new EmbedBuilder()
            .setColor(0x7c5cff)
            .setTitle(t(idioma, '🤝 Recomienda Sokyo', '🤝 Recommend Sokyo'))
            // 2.7.5: en 3 pasos, con lo que llevas ganado arriba y las reglas al final.
            .setDescription([
                t(idioma, `**Gana ${referidos.DIAS_PREMIUM} días de Pro gratis por cada servidor que traigas.**`, `**Get ${referidos.DIAS_PREMIUM} free days of Pro for every server you bring.**`),
                '',
                t(idioma, `1️⃣ Pasa tu código **\`${r.codigo}\`** a alguien que tenga un servidor (con el botón de abajo puede añadir Sokyo).`, `1️⃣ Give your code **\`${r.codigo}\`** to someone with a server (the button below adds Sokyo).`),
                t(idioma, `2️⃣ Cuando lo añada, que escriba \`/referidos canjear ${r.codigo}\` en su servidor.`, `2️⃣ Once added, they type \`/referrals redeem ${r.codigo}\` in their server.`),
                t(idioma, `3️⃣ A los ${referidos.DIAS_ESPERA} días, si Sokyo sigue allí y tiene ${referidos.MIEMBROS_MIN}+ personas, ganas **${referidos.DIAS_PREMIUM} días de Pro para el servidor que elijas** (el tuyo, por ejemplo).`, `3️⃣ After ${referidos.DIAS_ESPERA} days, if Sokyo is still there with ${referidos.MIEMBROS_MIN}+ people, you get **${referidos.DIAS_PREMIUM} days of Pro for the server you pick** (yours, for example).`),
                '',
                t(idioma, `📊 **Lo tuyo:** has traído ${r.pendientes + r.premiados + r.anulados} · ✅ premiados ${r.premiados} (**${r.premiados * referidos.DIAS_PREMIUM} días de Pro ganados**) · ⏳ esperando ${r.pendientes}${r.anulados ? ` · ❌ sin premio ${r.anulados}` : ''}`, `📊 **Yours:** you brought ${r.pendientes + r.premiados + r.anulados} · ✅ rewarded ${r.premiados} (**${r.premiados * referidos.DIAS_PREMIUM} Pro days earned**) · ⏳ waiting ${r.pendientes}${r.anulados ? ` · ❌ no reward ${r.anulados}` : ''}`),
                destino
                    ? t(idioma, `🎯 Los días van a **${destino.name}**.`, `🎯 The days go to **${destino.name}**.`)
                    : t(idioma, `⚠️ Aún no has elegido a qué servidor van los días: escribe \`/referidos destino\` en el tuyo (si no, te damos ${cifra(referidos.ORO_EN_VEZ, idioma)} de oro).`, `⚠️ You haven’t picked which server gets the days: type \`/referrals destination\` in yours (otherwise you get ${cifra(referidos.ORO_EN_VEZ, idioma)} gold).`),
                '',
                t(idioma,
                    `-# Reglas: el dueño de ese servidor necesita una cuenta de ${referidos.DIAS_CUENTA}+ días (y las personas también, los bots no cuentan). Como mucho ${referidos.MAX_PREMIUM_30D} premios de Pro al mes; los demás dan ${cifra(referidos.ORO_EN_VEZ, idioma)} de oro.`,
                    `-# Rules: that server’s owner needs an account ${referidos.DIAS_CUENTA}+ days old (members too; bots don’t count). At most ${referidos.MAX_PREMIUM_30D} Pro rewards a month; the rest give ${cifra(referidos.ORO_EN_VEZ, idioma)} gold.`),
            ].join('\n'));
        const inv = require('../utils/invitar.js').urlInvitar();
        const filas = inv ? [{ type: 1, components: [{ type: 2, style: 5, emoji: { name: '➕' }, label: t(idioma, 'Enlace para añadir Sokyo', 'Link to add Sokyo'), url: inv }] }] : [];
        return interaction.reply({ embeds: [embed], components: filas, flags: 64 });
    },
};
