const { SlashCommandBuilder, InteractionContextType } = require('discord.js');
const casino = require('../utils/casino.js');
const { idiomaInteraccion } = require('../utils/preferencias.js');
const { t } = require('../utils/i18n.js');

const ES = (v) => ({ 'es-ES': v, 'es-419': v });
// Subcomandos que juega una sola persona (los demás, con más gente, van en el canal del casino).
const SOLOS = new Set(['slots', 'roulette', 'blackjack', 'crash', 'mines', 'coinflip', 'higherlower', 'scratch', 'daily', 'plinko', 'wheel', 'dice', 'baccarat']);
const cantidad = (o) => o.setName('bet').setNameLocalizations(ES('apuesta')).setDescription('How much gold').setDescriptionLocalizations(ES('Cuánto oro')).setRequired(true).setMinValue(1).setMaxValue(10000000);

// /casino ayuda · tragaperras · ruleta · blackjack · crash · minas · moneda · duelo · carrera · diaria · bote · pausa
module.exports = {
    data: new SlashCommandBuilder()
        .setName('casino')
        .setDescription('Gold casino: slots, roulette, blackjack, crash, mines, duels and races')
        .setDescriptionLocalizations(ES('Casino de oro: tragaperras, ruleta, blackjack, crash, minas, duelos y carreras'))
        .setContexts(InteractionContextType.Guild)
        .addSubcommand((s) => s.setName('slots').setNameLocalizations(ES('tragaperras')).setDescription('🎰 Spin the slots (💎💎💎 wins the jackpot)').setDescriptionLocalizations(ES('🎰 Tira de la tragaperras (💎💎💎 se lleva el bote)')).addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('roulette').setNameLocalizations(ES('ruleta')).setDescription('🎡 European roulette').setDescriptionLocalizations(ES('🎡 Ruleta europea'))
            .addStringOption((o) => o.setName('on').setNameLocalizations(ES('a')).setDescription('What you bet on').setDescriptionLocalizations(ES('A qué apuestas')).setRequired(true).addChoices(
                { name: '🔴 Red (×2)', name_localizations: ES('🔴 Rojo (×2)'), value: 'rojo' }, { name: '⚫ Black (×2)', name_localizations: ES('⚫ Negro (×2)'), value: 'negro' },
                { name: 'Even (×2)', name_localizations: ES('Par (×2)'), value: 'par' }, { name: 'Odd (×2)', name_localizations: ES('Impar (×2)'), value: 'impar' },
                { name: '1-18 (×2)', value: 'bajo' }, { name: '19-36 (×2)', value: 'alto' },
                { name: '1st dozen 1-12 (×3)', name_localizations: ES('1.ª docena 1-12 (×3)'), value: 'docena1' }, { name: '2nd dozen 13-24 (×3)', name_localizations: ES('2.ª docena 13-24 (×3)'), value: 'docena2' },
                { name: '3rd dozen 25-36 (×3)', name_localizations: ES('3.ª docena 25-36 (×3)'), value: 'docena3' }, { name: 'One number (×36)', name_localizations: ES('Un número (×36)'), value: 'numero' }))
            .addIntegerOption(cantidad)
            .addIntegerOption((o) => o.setName('number').setNameLocalizations(ES('numero')).setDescription('If you bet on a number (0-36)').setDescriptionLocalizations(ES('Si apuestas a un número (0-36)')).setMinValue(0).setMaxValue(36)))
        .addSubcommand((s) => s.setName('blackjack').setDescription('🃏 Blackjack against the dealer').setDescriptionLocalizations(ES('🃏 Blackjack contra la banca')).addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('crash').setDescription('🚀 Cash out before the rocket blows up').setDescriptionLocalizations(ES('🚀 Retírate antes de que explote el cohete')).addIntegerOption(cantidad)
            .addNumberOption((o) => o.setName('auto').setDescription('Automatic cash-out at this multiplier (e.g. 2)').setDescriptionLocalizations(ES('Retirarte solo en este multiplicador (p. ej. 2)')).setMinValue(1.01).setMaxValue(100)))
        .addSubcommand((s) => s.setName('mines').setNameLocalizations(ES('minas')).setDescription('💣 Find the gems, avoid the mines').setDescriptionLocalizations(ES('💣 Encuentra las gemas sin pisar una mina')).addIntegerOption(cantidad)
            .addIntegerOption((o) => o.setName('mines').setNameLocalizations(ES('minas')).setDescription('How many mines (1-10, more = higher prize)').setDescriptionLocalizations(ES('Cuántas minas (1-10, más = más premio)')).setMinValue(1).setMaxValue(10)))
        .addSubcommand((s) => s.setName('coinflip').setNameLocalizations(ES('moneda')).setDescription('🪙 Heads or tails (×1.94)').setDescriptionLocalizations(ES('🪙 Cara o cruz (×1,94)'))
            .addStringOption((o) => o.setName('side').setNameLocalizations(ES('lado')).setDescription('Heads or tails').setDescriptionLocalizations(ES('Cara o cruz')).setRequired(true)
                .addChoices({ name: '👑 Heads', name_localizations: ES('👑 Cara'), value: 'cara' }, { name: '⭐ Tails', name_localizations: ES('⭐ Cruz'), value: 'cruz' }))
            .addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('higherlower').setNameLocalizations(ES('mayormenor')).setDescription('🃏 Higher or lower: chain guesses and cash out').setDescriptionLocalizations(ES('🃏 Mayor o menor: encadena aciertos y retírate')).addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('scratch').setNameLocalizations(ES('rasca')).setDescription('🎟️ Scratch card: 3 of a kind wins').setDescriptionLocalizations(ES('🎟️ Rasca y gana: 3 iguales y ganas')).addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('duel').setNameLocalizations(ES('duelo')).setDescription('⚔️ Challenge someone to a coin flip for gold').setDescriptionLocalizations(ES('⚔️ Reta a alguien a cara o cruz por oro'))
            .addUserOption((o) => o.setName('rival').setDescription('Who').setDescriptionLocalizations(ES('A quién')).setRequired(true)).addIntegerOption(cantidad))
        .addSubcommand((s) => s.setName('race').setNameLocalizations(ES('carrera')).setDescription('🏇 Start a race: everyone in the channel can bet').setDescriptionLocalizations(ES('🏇 Empieza una carrera: todo el canal puede apostar')))
        .addSubcommand((s) => s.setName('plinko').setDescription('🔻 Drop the ball through the pegs (×29 on the edges)').setDescriptionLocalizations(ES('🔻 Deja caer la bola entre los clavos (×29 en los bordes)')).addIntegerOption(cantidad)
            .addStringOption((o) => o.setName('risk').setNameLocalizations(ES('riesgo')).setDescription('How risky').setDescriptionLocalizations(ES('Cuánto riesgo')).addChoices(
                { name: '🟢 Low', name_localizations: ES('🟢 Bajo'), value: 'bajo' }, { name: '🟠 Medium', name_localizations: ES('🟠 Medio'), value: 'medio' }, { name: '🔴 High', name_localizations: ES('🔴 Alto'), value: 'alto' })))
        .addSubcommand((s) => s.setName('wheel').setNameLocalizations(ES('rueda')).setDescription('🎡 Wheel of fortune: bet on a number (up to ×47)').setDescriptionLocalizations(ES('🎡 Rueda de la fortuna: apuesta a un número (hasta ×47)')).addIntegerOption(cantidad)
            .addIntegerOption((o) => o.setName('number').setNameLocalizations(ES('numero')).setDescription('Which number').setDescriptionLocalizations(ES('A qué número')).setRequired(true).addChoices(
                ...require('../utils/casinoNucleo.js').RUEDA.map((r) => ({ name: `${r.n} (×${r.paga})`, name_localizations: ES(`${r.n} (×${String(r.paga).replace('.', ',')})`), value: r.n })))))
        .addSubcommand((s) => s.setName('dice').setNameLocalizations(ES('dados')).setDescription('🎲 Three dice: big, small, triple or a number').setDescriptionLocalizations(ES('🎲 Tres dados: grande, pequeño, trío o un número')).addIntegerOption(cantidad)
            .addStringOption((o) => o.setName('on').setNameLocalizations(ES('a')).setDescription('What you bet on').setDescriptionLocalizations(ES('A qué apuestas')).setRequired(true).addChoices(
                { name: '🔺 Big 11-17 (×2)', name_localizations: ES('🔺 Grande 11-17 (×2)'), value: 'grande' }, { name: '🔻 Small 4-10 (×2)', name_localizations: ES('🔻 Pequeño 4-10 (×2)'), value: 'pequeno' },
                { name: 'Even (×2)', name_localizations: ES('Par (×2)'), value: 'par' }, { name: 'Odd (×2)', name_localizations: ES('Impar (×2)'), value: 'impar' },
                { name: '🎯 Any triple (×34)', name_localizations: ES('🎯 Trío, tres iguales (×34)'), value: 'trio' }, { name: '🎲 One number (×2/×3/×13)', name_localizations: ES('🎲 Un número (×2/×3/×13)'), value: 'numero' }))
            .addIntegerOption((o) => o.setName('number').setNameLocalizations(ES('numero')).setDescription('For “One number”: 1-6').setDescriptionLocalizations(ES('Para «Un número»: 1-6')).setMinValue(1).setMaxValue(6)))
        .addSubcommand((s) => s.setName('baccarat').setDescription('🂠 Baccarat: player, banker or tie').setDescriptionLocalizations(ES('🂠 Baccarat: jugador, banca o empate')).addIntegerOption(cantidad)
            .addStringOption((o) => o.setName('on').setNameLocalizations(ES('a')).setDescription('Who wins').setDescriptionLocalizations(ES('Quién gana')).setRequired(true).addChoices(
                { name: '🔵 Player (×2)', name_localizations: ES('🔵 Jugador (×2)'), value: 'jugador' }, { name: '🔴 Banker (×1.95)', name_localizations: ES('🔴 Banca (×1,95)'), value: 'banca' }, { name: '🟢 Tie (×9)', name_localizations: ES('🟢 Empate (×9)'), value: 'empate' })))
        .addSubcommand((s) => s.setName('bingo').setDescription('🎱 Channel bingo: buy cards, line and bingo prizes').setDescriptionLocalizations(ES('🎱 Bingo del canal: compra cartones, premio a línea y bingo'))
            .addIntegerOption((o) => o.setName('card').setNameLocalizations(ES('carton')).setDescription('Price of each card (default 100)').setDescriptionLocalizations(ES('Precio de cada cartón (100 si lo dejas vacío)')).setMinValue(1).setMaxValue(10000000)))
        .addSubcommand((s) => s.setName('poker').setDescription('♠️ Texas Hold\'em table for 2-6 players').setDescriptionLocalizations(ES('♠️ Mesa de póker Texas Hold\'em para 2-6 personas'))
            .addIntegerOption((o) => o.setName('buyin').setNameLocalizations(ES('entrada')).setDescription('What each player pays to sit (default 1000)').setDescriptionLocalizations(ES('Lo que paga cada uno para sentarse (1000 si lo dejas vacío)')).setMinValue(1).setMaxValue(10000000)))
        .addSubcommand((s) => s.setName('rocket').setNameLocalizations(ES('cohete')).setDescription('🚀 Channel rocket: one crash for everyone').setDescriptionLocalizations(ES('🚀 Cohete del canal: un crash para todos')))
        .addSubcommand((s) => s.setName('table').setNameLocalizations(ES('mesa')).setDescription('🎡 Table roulette: one spin for the whole channel').setDescriptionLocalizations(ES('🎡 Ruleta en mesa: una tirada para todo el canal')))
        .addSubcommand((s) => s.setName('lottery').setNameLocalizations(ES('loteria')).setDescription('🎟️ Weekly lottery: buy tickets, Sunday draw').setDescriptionLocalizations(ES('🎟️ Lotería semanal: compra boletos, sorteo el domingo'))
            .addIntegerOption((o) => o.setName('tickets').setNameLocalizations(ES('boletos')).setDescription('How many to buy (empty = just look)').setDescriptionLocalizations(ES('Cuántos comprar (vacío = solo mirar)')).setMinValue(1).setMaxValue(20)))
        .addSubcommand((s) => s.setName('stats').setNameLocalizations(ES('numeros')).setDescription('📈 Your numbers with a chart').setDescriptionLocalizations(ES('📈 Tus números, con gráfica')))
        .addSubcommand((s) => s.setName('daily').setNameLocalizations(ES('diaria')).setDescription('🎁 Your free slots spin of the day').setDescriptionLocalizations(ES('🎁 Tu tirada gratis del día en la tragaperras')))
        .addSubcommand((s) => s.setName('menu').setDescription('🎲 Open the casino: every game, your gold and the jackpot').setDescriptionLocalizations(ES('🎲 Abre el casino: todos los juegos, tu oro y el bote')))
        .addSubcommand((s) => s.setName('help').setNameLocalizations(ES('ayuda')).setDescription('📖 How to play each game (with a button to try it)').setDescriptionLocalizations(ES('📖 Cómo se juega a cada juego (con un botón para probarlo)')))
        .addSubcommand((s) => s.setName('jackpot').setNameLocalizations(ES('bote')).setDescription('💎 The jackpot, the biggest winners and your stats').setDescriptionLocalizations(ES('💎 El bote, los que más ganan y tus números')))
        .addSubcommand((s) => s.setName('pause').setNameLocalizations(ES('descanso')).setDescription('🧘 Take a break from the casino (can’t be undone early)').setDescriptionLocalizations(ES('🧘 Tómate un descanso del casino (no se puede quitar antes)'))
            .addIntegerOption((o) => o.setName('days').setNameLocalizations(ES('dias')).setDescription('How many days').setDescriptionLocalizations(ES('Cuántos días')).setRequired(true)
                .addChoices({ name: '1', value: 1 }, { name: '3', value: 3 }, { name: '7', value: 7 }, { name: '30', value: 30 }))),

    async execute(interaction, client, cfg) {
        const idioma = await idiomaInteraccion(interaction, cfg);
        const sub = interaction.options.getSubcommand();
        const privado = (content) => interaction.reply({ content, flags: 64 });
        if (sub === 'help') {
            // 1.34.1: la guía lleva imagen; se avisa antes a Discord para no pasar de sus 3 s.
            await interaction.deferReply({ flags: 64 });
            return interaction.editReply(await require('../utils/casinoAyuda.js').guiaGeneral(idioma, cfg, { canalId: interaction.channelId, guildId: interaction.guildId }));
        }
        if (sub === 'pause') {
            const hasta = await casino.pausa(interaction.guildId, interaction.user.id, interaction.options.getInteger('days'));
            return privado(t(idioma, `🧘 Hecho. No podrás jugar en el casino hasta <t:${Math.floor(hasta / 1000)}:F>. Ese día vuelve solo, sin hacer nada; antes no se puede quitar (es a propósito). Cuídate 💛`, `🧘 Done. You can’t play at the casino until <t:${Math.floor(hasta / 1000)}:F>. It comes back on its own that day; it can’t be lifted early (on purpose). Take care 💛`));
        }
        if (!cfg?.casino?.activo) return privado(casino.textoFallo({ fallo: 'apagado' }, idioma));
        if (sub === 'menu') {
            await interaction.deferReply({ flags: 64 });
            return interaction.editReply(await require('../utils/casinoLobby.js').mensajeLobby(interaction.guild, { ...cfg, idioma }, { conCartel: true }));
        }
        if (sub === 'jackpot') return interaction.reply({ embeds: [await casino.embedBote(interaction.guild, idioma, interaction.user.id)], allowedMentions: { parse: [] } });
        const X = require('../utils/casinoExtra.js');
        if (sub === 'stats') { await interaction.deferReply({ flags: 64 }); return interaction.editReply(await X.estadisticas(interaction.guildId, interaction.user.id, idioma)); }
        if (sub === 'lottery') {
            await interaction.deferReply({ flags: interaction.options.getInteger('tickets') ? 64 : undefined });
            const r = await X.loteria({ interaction, cfg, idioma, boletos: interaction.options.getInteger('tickets') || 0 });
            if (r?.error) { await interaction.deleteReply().catch(() => {}); return interaction.followUp(casino.respuestaError(`${/^\p{Extended_Pictographic}/u.test(r.error) ? '' : '❌ '}${r.error}`, idioma)); }
            return undefined;
        }
        // 2.5.0: los juegos solo para ti, fuera del canal del casino (o lanzados desde tu ventana privada, p. ej. /menu),
        // se juegan en privado ahí mismo en vez de mandarte al canal. En el canal del casino, a la vista de todos.
        const enPrivado = SOLOS.has(sub) && (casino.fueraDelCasino(cfg, interaction.channelId) || !!interaction.message?.flags?.has?.(64));
        if (enPrivado) interaction.__casinoPrivado = true;
        await interaction.deferReply(enPrivado ? { flags: 64 } : undefined);
        const base = { interaction, client, cfg, idioma, cantidad: interaction.options.getInteger('bet') };
        let r;
        if (sub === 'slots') r = await casino.tragaperras(base);
        else if (sub === 'roulette') r = await casino.ruleta({ ...base, apuesta: interaction.options.getString('on'), numero: interaction.options.getInteger('number') });
        else if (sub === 'blackjack') r = await casino.blackjack(base);
        else if (sub === 'crash') r = await casino.crash({ ...base, auto: interaction.options.getNumber('auto') });
        else if (sub === 'mines') r = await casino.minas({ ...base, numMinas: interaction.options.getInteger('mines') || 3 });
        else if (sub === 'coinflip') r = await casino.moneda({ ...base, lado: interaction.options.getString('side') });
        else if (sub === 'higherlower') r = await casino.hilo(base);
        else if (sub === 'scratch') r = await casino.rasca(base);
        else if (sub === 'duel') r = await casino.duelo({ ...base, rival: interaction.options.getUser('rival') });
        else if (sub === 'race') r = await casino.carrera(base);
        else if (sub === 'daily') r = await casino.diaria(base);
        else if (sub === 'plinko') r = await X.plinko({ ...base, riesgo: interaction.options.getString('risk') || 'bajo' });
        else if (sub === 'wheel') r = await X.rueda({ ...base, numero: interaction.options.getInteger('number') });
        else if (sub === 'table') r = await X.mesa(base);
        else if (sub === 'rocket') r = await X.cohete(base);
        else if (sub === 'dice') r = await X.dados({ ...base, apuesta: interaction.options.getString('on'), numero: interaction.options.getInteger('number') });
        else if (sub === 'baccarat') r = await X.baccarat({ ...base, apuesta: interaction.options.getString('on') });
        else if (sub === 'poker') r = await require('../utils/poker.js').abrir({ ...base, cantidad: interaction.options.getInteger('buyin') });
        else if (sub === 'bingo') r = await X.bingo({ ...base, cantidad: interaction.options.getInteger('card') });
        if (r?.error) {
            await interaction.deleteReply().catch(() => {});
            return interaction.followUp(casino.respuestaError(`${/^\p{Extended_Pictographic}/u.test(r.error) ? '' : '❌ '}${r.error}`, idioma));
        }
        return undefined;
    },
};
