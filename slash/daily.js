const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionContextType, AttachmentBuilder } = require('discord.js');
const economia = require('../utils/economia.js');
const { t } = require('../utils/i18n.js');
const { botonWeb } = require('../utils/cuenta.js');
const { cifra } = require('../utils/numeros.js');
const ES = (v) => ({ 'es-ES': v, 'es-419': v }); // nombres y textos en español

module.exports = {
    data: new SlashCommandBuilder()
        .setName('daily')
        .setNameLocalizations(ES('diario'))
        .setDescription('Claim your daily gold reward (with streak)')
        .setDescriptionLocalizations(ES('Recoge tu oro de cada día (con racha)'))
        .setContexts(InteractionContextType.Guild),

    async execute(interaction, client, cfg) {
        const r = await economia.en(interaction.guildId).reclamarDaily(interaction.user.id);

        if (!r.ok) {
            // Minutos redondeados hacia arriba antes de partir en horas: con
            // floor + round salían cosas como "19h 60m".
            const totalMin = Math.max(1, Math.ceil(r.esperaHoras * 60));
            const h = Math.floor(totalMin / 60);
            const m = totalMin % 60;
            // 2.9.0: con la hora de Discord (cada uno la ve en la suya) y el botón para que te avise.
            const listo = Date.now() + totalMin * 60000;
            const cogido = Math.floor((listo - economia.HORAS_DAILY * 3600000) / 1000);
            const fila = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`rec_diario:${interaction.user.id}:${cogido}`).setEmoji('⏰').setStyle(ButtonStyle.Secondary).setLabel(t(cfg, 'Recordármelo', 'Remind me')));
            const cuando = `<t:${Math.floor(listo / 1000)}:t>`;
            return interaction.reply({ content: t(cfg, `⏳ Ya reclamaste tu recompensa hace poco. Vuelve en **${h}h ${m}m** (a las ${cuando}).`, `⏳ You already claimed recently. Come back in **${h}h ${m}m** (at ${cuando}).`), components: [fila], flags: 64 });
        }

        const embed = new EmbedBuilder()
            .setColor('#f5b942')
            .setTitle(t(cfg, '🪙 Tu oro de hoy', '🪙 Your gold for today'))
            .setDescription(t(cfg,
                `Has recibido **${cifra(r.total, cfg)}** de oro.${r.jackpot ? `\n¡Bonus de racha! **+${r.jackpot}** extra por llegar a ${r.racha} días.` : ''}${r.extraCompa ? `\n🐾 Tu compañero te trae **+${r.extraCompa}** más.` : ''}`,
                `You received **${cifra(r.total, cfg)}** gold.${r.jackpot ? `\nStreak bonus! **+${r.jackpot}** extra for reaching ${r.racha} days.` : ''}${r.extraCompa ? `\n🐾 Your pet brings you **+${r.extraCompa}** more.` : ''}`))
            .addFields(
                { name: t(cfg, 'Racha', 'Streak'), value: t(cfg, `🔥 **${r.racha}** ${r.racha === 1 ? 'día seguido' : 'días seguidos'}`, `🔥 **${r.racha}** ${r.racha === 1 ? 'day' : 'days'} in a row`), inline: true },
                { name: t(cfg, 'Saldo', 'Balance'), value: `🪙 **${cifra(r.balance, cfg)}**`, inline: true },
            )
            .setFooter({ text: t(cfg, 'Vuelve mañana para mantener tu racha · bonus cada 7 días', 'Come back tomorrow to keep your streak · jackpot every 7 days') });

        // 1.31.0: tarjeta con el oro, la semana de la racha en casillas y tu saldo.
        const png = require('../utils/arteVistas.js').tarjetaDiario({
            total: r.total, racha: r.racha, bote: r.jackpot || 0, extra: r.extraCompa || 0, saldo: r.balance, idioma: t(cfg, 'es', 'en'),
            textos: { dia: t(cfg, 'Día', 'Day'), racha: t(cfg, r.racha === 1 ? 'día seguido' : 'días seguidos', r.racha === 1 ? 'day in a row' : 'days in a row'), saldo: t(cfg, 'Tu oro', 'Your gold') },
        });
        // 1.32.0: evento de temporada, regalo por racha y lo que suba del pase.
        const P = require('../utils/pase.js');
        const extra = [
            r.extraClan ? t(cfg, `🛡️ **Tu clan ganó la semana:** +🪙 ${cifra(r.extraClan, cfg)}`, `🛡️ **Your clan won the week:** +🪙 ${cifra(r.extraClan, cfg)}`) : '',
            r.extraEvento ? t(cfg, `${r.evento.emoji} **${r.evento.es}:** +🪙 ${cifra(r.extraEvento, cfg)}`, `${r.evento.emoji} **${r.evento.en}:** +🪙 ${cifra(r.extraEvento, cfg)}`) : '',
            r.bienvenida ? t(cfg, '🎁 **¡Bienvenido! Te regalo un cofre** para tu primera mascota. Ábrelo con el botón de abajo o en `/jugar pase`.', '🎁 **Welcome! Here’s a free chest** for your first pet. Open it with the button below or in `/games pass`.') : '',
            r.regalo && !r.bienvenida ? t(cfg, `🎁 **¡Regalo por ${r.racha} días seguidos!** ${P.NOMBRE_TICKET?.[r.regalo]?.[0] || '🎫'} Un ${P.NOMBRE_TICKET?.[r.regalo]?.[1] || 'ticket'} gratis (en \`/jugar pase\`).`, `🎁 **${r.racha}-day streak gift!** ${P.NOMBRE_TICKET?.[r.regalo]?.[0] || '🎫'} A free ${P.NOMBRE_TICKET?.[r.regalo]?.[2] || 'ticket'} (in \`/games pass\`).`) : '',
            !r.regalo ? (() => { const sig = [3, 7, 14, 21, 30].find((d) => d > r.racha); return sig ? t(cfg, `🎁 Próximo regalo a los **${sig} días** de racha.`, `🎁 Next gift at a **${sig}-day** streak.`) : ''; })() : '',
            ...(r.delPase || []),
        ].filter(Boolean);
        if (extra.length) embed.setDescription([embed.data.description, ...extra].filter(Boolean).join('\n'));
        if (png) { embed.setFields([]).setFooter(null).setImage('attachment://diario.png'); embed.setDescription(extra.join('\n') || null); }
        // Desde «Mi cuenta» también se puede reclamar con un clic.
        // 2.0.0: lo siguiente que más da cada día es votar (oro + cofre gratis).
        const web = new ActionRowBuilder();
        if (r.ok && r.bienvenida) web.addComponents(new ButtonBuilder().setCustomId(`pse:tk:cofre_basico:${interaction.user.id}`).setStyle(ButtonStyle.Success).setEmoji('📦').setLabel(t(cfg, 'Abrir mi cofre gratis', 'Open my free chest')));
        // CAL-0040: el botón de votar solo promete premios si top.gg está configurado (si no, el voto no llega).
        const votos = require('../utils/votos.js');
        if (votos.webhookConfigurado()) web.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(votos.urlVoto(client.user.id)).setEmoji('🗳️').setLabel(t(cfg, 'Votar: +oro y cofre gratis', 'Vote: +gold and free chest')));
        web.addComponents(botonWeb(cfg, 'inicio', t(cfg, 'Mi cuenta', 'My account')));
        // 2.8.8: que el bot te avise por privado cuando vuelva a estar (en 20 h).
        if (web.components.length < 5) web.addComponents(new ButtonBuilder().setCustomId(`rec_diario:${interaction.user.id}:${Math.floor(Date.now() / 1000)}`).setEmoji('⏰').setStyle(ButtonStyle.Secondary).setLabel(t(cfg, 'Recordármelo', 'Remind me')));
        // 2.3.0: primero la respuesta (Discord da 3 s) y luego, en la misma, lo que te queda de hoy (carta gratis,
        // granja, tirada del casino, tu mascota) y tu menú, a un clic.
        await interaction.reply({ embeds: [embed], components: [web], files: png ? [new AttachmentBuilder(png, { name: 'diario.png' })] : [] });
        try {
            const M = require('../utils/menu.js');
            const idioma = t(cfg, 'es', 'en');
            const est = await M.estadoJugador(interaction.guildId, interaction.user.id, cfg || {});
            const resto = M.botonesHoy(est, interaction.user.id, idioma, { excluir: ['diario', 'voto'], canalId: interaction.channelId }).slice(0, 4);
            resto.push(new ButtonBuilder().setCustomId(`menu:abrir:${interaction.user.id}`).setEmoji('🏠').setStyle(ButtonStyle.Secondary).setLabel(t(cfg, 'Mi menú', 'My menu')));
            const quedan = M.lineasHoy(est, idioma).lineas.filter((l) => l.startsWith('⬜') && !l.includes('🗳️'));
            if (quedan.length) embed.setDescription([embed.data.description, t(cfg, `📅 **Te queda hoy:** ${quedan.map((l) => l.slice(2).split(' · ')[0]).join(' · ')}`, `📅 **Still to do today:** ${quedan.map((l) => l.slice(2).split(' · ')[0]).join(' · ')}`)].filter(Boolean).join('\n'));
            await interaction.editReply({ embeds: [embed], components: [web, new ActionRowBuilder().addComponents(resto)] });
        } catch (err) { console.warn('diario (hoy):', err.message); }
    },
};
