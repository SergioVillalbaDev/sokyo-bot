// Comunidad: lógica de Discord para sorteos, eventos, encuestas, sugerencias y
// presentaciones. El panel web (api/comunidadRoutes.js) crea/borra los documentos;
// aquí publicamos los mensajes en Discord, manejamos las interacciones (votos,
// participaciones, modales) y resolvemos lo que vence (lo llama el scheduler).
const {
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    ModalBuilder, TextInputBuilder, TextInputStyle, PermissionsBitField,
} = require('discord.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Encuesta = require('../models/Encuesta.js');
const Sorteo = require('../models/Sorteo.js');
const Evento = require('../models/Evento.js');
const Sugerencia = require('../models/Sugerencia.js');
const Presentacion = require('../models/Presentacion.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const { aplicarPieMarca } = require('./marca.js');
const { armarPanel, editarOPublicar } = require('./panelMensaje.js');
const { getConfigCached } = require('./config.js');
const { t } = require('./i18n.js');
const { contarActivas, contarActivasDe } = require('./invitaciones.js');

const COLOR = '#5865F2';
const EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function barra(pct, len = 12) {
    const llenos = Math.round((pct / 100) * len);
    return '█'.repeat(llenos) + '░'.repeat(Math.max(0, len - llenos));
}

async function colorDe(guildId, fallback = COLOR) {
    try {
        const cfg = await ServidorConfig.findOne({ guildId }).select('colorEmbed').lean();
        return cfg?.colorEmbed || fallback;
    } catch { return fallback; }
}

// Las imágenes subidas desde el panel se guardan como `/uploads/xxx` (ruta
// relativa). Discord necesita una URL absoluta, así que le anteponemos el
// dominio público (FRONTEND_URL) que sirve también esos archivos.
function urlAbs(u) {
    if (!u || typeof u !== 'string') return null;
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('/uploads/')) return `${(process.env.FRONTEND_URL || '').replace(/\/$/, '')}${u}`;
    return null;
}

// ============================ ENCUESTAS ============================

function construirEmbedEncuesta(enc, color, cerrada = false, idioma) {
    const total = enc.opciones.reduce((s, o) => s + (o.votos || 0), 0);
    const lineas = enc.opciones.map((o, i) => {
        const pct = total === 0 ? 0 : Math.round((o.votos / total) * 100);
        const votosTxt = t(idioma, `${o.votos} voto${o.votos === 1 ? '' : 's'}`, `${o.votos} vote${o.votos === 1 ? '' : 's'}`);
        return `${EMOJIS[i]} **${o.texto}**\n\`${barra(pct)}\` ${pct}% · ${votosTxt}`;
    });
    const totalTxt = t(idioma, `${total} voto${total === 1 ? '' : 's'}`, `${total} vote${total === 1 ? '' : 's'}`);
    const multipleTxt = enc.multiple ? t(idioma, ' · Opción múltiple', ' · Multiple choice') : '';
    const anonimaTxt = enc.anonima ? t(idioma, ' · Anónima', ' · Anonymous') : '';
    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(`📊 ${enc.pregunta}`)
        .setDescription(lineas.join('\n\n'))
        .setFooter({ text: `${totalTxt}${multipleTxt}${anonimaTxt}` });
    if (cerrada) {
        const ganadora = enc.opciones.reduce((a, b) => (b.votos > (a?.votos ?? -1) ? b : a), null);
        embed.setTitle(`🔒 ${enc.pregunta}`)
            .addFields({ name: t(idioma, 'Encuesta cerrada', 'Poll closed'), value: total > 0 ? t(idioma, `🏆 Más votada: **${ganadora.texto}**`, `🏆 Most voted: **${ganadora.texto}**`) : t(idioma, 'Sin votos.', 'No votes.') });
    }
    return embed;
}

function filasEncuesta(enc) {
    const botones = enc.opciones.map((o, i) =>
        new ButtonBuilder().setCustomId(`enc_vote:${enc._id}:${i}`).setEmoji(EMOJIS[i]).setStyle(ButtonStyle.Secondary));
    const filas = [];
    for (let i = 0; i < botones.length; i += 5) {
        filas.push(new ActionRowBuilder().addComponents(botones.slice(i, i + 5)));
    }
    return filas;
}

async function publicarEncuesta(client, enc) {
    const canal = await client.channels.fetch(enc.canalId).catch(() => null);
    if (!canal?.isTextBased()) return false;
    const color = await colorDe(enc.guildId);
    const idioma = await getConfigCached(enc.guildId).catch(() => null);
    const msg = await canal.send({ embeds: [construirEmbedEncuesta(enc, color, false, idioma)], components: filasEncuesta(enc) }).catch(() => null);
    if (!msg) return false;
    enc.mensajeId = msg.id;
    await enc.save().catch(() => {});
    return true;
}

async function manejarVotoEncuesta(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const [, id, idxStr] = interaction.customId.split(':');
        const idx = Number(idxStr);
        const enc = await Encuesta.findById(id);
        if (!enc || !enc.activa) return interaction.reply({ content: t(idioma, '⏹️ Esta encuesta ya no está activa.', '⏹️ This poll is no longer active.'), flags: 64 });
        if (!enc.opciones[idx]) return interaction.reply({ content: t(idioma, '❌ Opción no válida.', '❌ Invalid option.'), flags: 64 });
        const uid = interaction.user.id;

        // 2.5.2: el voto se cambia de una vez en la base de datos (antes se leía, se cambiaba y se guardaba todo:
        // con mucha gente votando a la vez se perdían votos o salía «Error al votar»). Pulsar tu opción la quita; en
        // las de un solo voto, votar otra quita la anterior. Los votos son siempre los votantes de cada opción.
        const sinMi = (arr) => ({ $filter: { input: { $ifNull: [arr, []] }, cond: { $ne: ['$$this', uid] } } });
        const nuevas = { $map: { input: { $range: [0, { $size: '$opciones' }] }, as: 'i', in: { $let: {
            vars: { o: { $arrayElemAt: ['$opciones', '$$i'] } },
            in: { $let: {
                vars: { lista: { $cond: [
                    { $eq: ['$$i', idx] },
                    { $cond: [{ $in: [uid, { $ifNull: ['$$o.votantes', []] }] }, sinMi('$$o.votantes'), { $concatArrays: [sinMi('$$o.votantes'), [uid]] }] },
                    { $cond: ['$multiple', { $ifNull: ['$$o.votantes', []] }, sinMi('$$o.votantes')] },
                ] } },
                in: { $mergeObjects: ['$$o', { votantes: '$$lista', votos: { $size: '$$lista' } }] },
            } },
        } } } };
        const nueva = await Encuesta.findOneAndUpdate({ _id: enc._id, activa: true }, [{ $set: { opciones: nuevas } }], { returnDocument: 'after', updatePipeline: true });
        if (!nueva) return interaction.reply({ content: t(idioma, '⏹️ Esta encuesta ya no está activa.', '⏹️ This poll is no longer active.'), flags: 64 });

        const color = await colorDe(nueva.guildId);
        await interaction.update({ embeds: [construirEmbedEncuesta(nueva, color, false, idioma)], components: filasEncuesta(nueva) }).catch(() => {});
    } catch (e) {
        console.error('Voto encuesta:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ Error al votar.', '❌ Error voting.'), flags: 64 }).catch(() => {});
    }
}

async function cerrarEncuesta(client, enc) {
    enc.activa = false;
    await enc.save().catch(() => {});
    try {
        const canal = await client.channels.fetch(enc.canalId).catch(() => null);
        if (canal?.isTextBased() && enc.mensajeId) {
            const msg = await canal.messages.fetch(enc.mensajeId).catch(() => null);
            const color = await colorDe(enc.guildId);
            const idioma = await getConfigCached(enc.guildId).catch(() => null);
            if (msg) await msg.edit({ embeds: [construirEmbedEncuesta(enc, color, true, idioma)], components: [] }).catch(() => {});
        }
    } catch (e) { console.error('Cerrar encuesta:', e.message); }
}

// ============================ SORTEOS ============================

function construirEmbedSorteo(s, color, finalizado = false, idioma) {
    const embed = new EmbedBuilder()
        .setColor(finalizado ? '#95a5a6' : color)
        .setTitle(`🎉 ${s.nombre}`)
        .setDescription(t(idioma, `**Premio:** ${s.premio}`, `**Prize:** ${s.premio}`))
        .addFields(
            { name: t(idioma, '🏆 Ganadores', '🏆 Winners'), value: `${s.ganadores}`, inline: true },
            { name: t(idioma, '👥 Participantes', '👥 Participants'), value: `${s.participantes.length}`, inline: true },
        );
    const reqs = [];
    if (s.nivelMin > 0) reqs.push(t(idioma, `Nivel ${s.nivelMin}+`, `Level ${s.nivelMin}+`));
    if (s.rolRequerido) reqs.push(t(idioma, `Rol <@&${s.rolRequerido}>`, `Role <@&${s.rolRequerido}>`));
    if (s.invitacionesMin > 0) reqs.push(t(idioma, `Haber invitado a ${s.invitacionesMin}+ personas`, `Have invited ${s.invitacionesMin}+ people`));
    if (reqs.length) embed.addFields({ name: t(idioma, '📋 Requisitos', '📋 Requirements'), value: reqs.join(' · '), inline: false });
    if (s.multiplicadores?.length) {
        embed.addFields({
            name: t(idioma, 'Multiplicadores', 'Multipliers'),
            value: s.multiplicadores.map((m) => `<@&${m.rolId}> ×${m.multiplicador}`).join(' · '),
            inline: false,
        });
    }
    if (s.entradasPorInvitacion > 0 && !finalizado) {
        embed.addFields({
            name: t(idioma, '🎟️ Papeletas extra', '🎟️ Extra entries'),
            value: t(idioma,
                `+${s.entradasPorInvitacion} por cada persona que invites mientras dure el sorteo (máx. +${s.maxEntradasExtra}). Mira las tuyas con \`/invites\`.`,
                `+${s.entradasPorInvitacion} for every person you invite while the giveaway runs (max +${s.maxEntradasExtra}). Check yours with \`/invites\`.`),
            inline: false,
        });
    }
    const img = urlAbs(s.imagen);
    if (img) embed.setImage(img);

    if (finalizado) {
        const ganadores = s.ganadoresSeleccionados.length
            ? s.ganadoresSeleccionados.map((g) => `<@${g.id}>`).join(', ')
            : t(idioma, 'Nadie cumplió los requisitos.', 'Nobody met the requirements.');
        const varios = s.ganadoresSeleccionados.length > 1;
        embed.setTitle(t(idioma, `${s.nombre} · Terminado`, `${s.nombre} · Ended`)).addFields({ name: varios ? t(idioma, '🏆 Ganadores', '🏆 Winners') : t(idioma, '🏆 Ganador', '🏆 Winner'), value: ganadores });
    } else {
        embed.addFields({ name: t(idioma, '⏰ Termina', '⏰ Ends'), value: `<t:${Math.floor(new Date(s.fechaFin).getTime() / 1000)}:R>`, inline: false },
            // 2.7.5: cómo se participa, para quien nunca ha visto un sorteo.
            { name: t(idioma, '👉 Cómo participar', '👉 How to join'), value: t(idioma, 'Pulsa **🎉 Participar** abajo. Al terminar, el bot elige al azar y menciona a quien gane aquí mismo.', 'Press **🎉 Join** below. When it ends, the bot picks at random and mentions the winner right here.'), inline: false });
    }
    return embed;
}

function filaSorteo(s, idioma) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`sorteo_join:${s._id}`).setLabel(t(idioma, `🎉 Participar (${s.participantes.length})`, `🎉 Join (${s.participantes.length})`)).setStyle(ButtonStyle.Primary),
    );
}

async function publicarSorteo(client, s) {
    const canal = await client.channels.fetch(s.canalId).catch(() => null);
    if (!canal?.isTextBased()) return false;
    const color = await colorDe(s.guildId);
    const idioma = await getConfigCached(s.guildId).catch(() => null);
    const msg = await canal.send({ embeds: [construirEmbedSorteo(s, color, false, idioma)], components: [filaSorteo(s, idioma)] }).catch(() => null);
    if (!msg) return false;
    s.mensajeId = msg.id;
    await s.save().catch(() => {});
    return true;
}

async function manejarEntradaSorteo(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const id = interaction.customId.split(':')[1];
        const s = await Sorteo.findById(id);
        if (!s || !s.activo) return interaction.reply({ content: t(idioma, '⏹️ Este sorteo ya ha terminado.', '⏹️ This giveaway has already ended.'), flags: 64 });
        const uid = interaction.user.id;

        if (s.participantes.includes(uid)) {
            // De una vez (2.5.2): dos clics a la vez no pueden dejarte dentro dos veces ni pisar a otros.
            const r = await Sorteo.findOneAndUpdate({ _id: s._id, activo: true }, { $pull: { participantes: uid } }, { returnDocument: 'after' });
            if (r) await actualizarMensajeSorteo(interaction.client, r).catch(() => {});
            return interaction.reply({ content: t(idioma, '➖ Has salido del sorteo.', '➖ You left the giveaway.'), flags: 64 });
        }

        // Requisitos.
        if (s.rolRequerido && !interaction.member.roles.cache.has(s.rolRequerido)) {
            return interaction.reply({ content: t(idioma, `❌ Necesitas el rol <@&${s.rolRequerido}> para participar.`, `❌ You need the <@&${s.rolRequerido}> role to join.`), flags: 64 });
        }
        if (s.nivelMin > 0) {
            const act = await ActividadUsuario.findOne({ guildId: s.guildId, userId: uid }).select('nivel').lean();
            if ((act?.nivel || 0) < s.nivelMin) {
                return interaction.reply({ content: t(idioma, `❌ Necesitas ser **nivel ${s.nivelMin}** o superior para participar.`, `❌ You need to be **level ${s.nivelMin}** or higher to join.`), flags: 64 });
            }
        }
        if (s.invitacionesMin > 0) {
            const invitadas = await contarActivas(s.guildId, uid);
            if (invitadas < s.invitacionesMin) {
                const personas = s.invitacionesMin === 1 ? t(idioma, 'persona que siga', 'person who is') : t(idioma, 'personas que sigan', 'people who are');
                return interaction.reply({ content: t(idioma,
                    `❌ Para participar tienes que haber invitado a **${s.invitacionesMin}** ${personas} en el servidor (llevas ${invitadas}).`,
                    `❌ To join you need to have invited **${s.invitacionesMin}** ${personas} still in the server (you have ${invitadas}).`), flags: 64 });
            }
        }

        const dentro = await Sorteo.findOneAndUpdate({ _id: s._id, activo: true }, { $addToSet: { participantes: uid } }, { returnDocument: 'after' });
        if (!dentro) return interaction.reply({ content: t(idioma, '⏹️ Este sorteo ya ha terminado.', '⏹️ This giveaway has already ended.'), flags: 64 });
        await actualizarMensajeSorteo(interaction.client, dentro).catch(() => {});
        let extra = '';
        if (s.entradasPorInvitacion > 0) {
            const papeletas = await papeletasDe(interaction.guild, s, uid);
            extra = t(idioma,
                `\n🎟️ Ahora mismo tienes **${papeletas}** ${papeletas === 1 ? 'papeleta' : 'papeletas'}. Invita a más gente para sumar (+${s.entradasPorInvitacion} por persona, máx. +${s.maxEntradasExtra}).`,
                `\n🎟️ You currently have **${papeletas}** entr${papeletas === 1 ? 'y' : 'ies'}. Invite more people to add more (+${s.entradasPorInvitacion} each, max +${s.maxEntradasExtra}).`);
        }
        return interaction.reply({ content: t(idioma, '✅ ¡Ya participas en el sorteo! Si ganas, te mencionaré en el canal del sorteo. Buena suerte 🍀', '✅ You’re in the giveaway! If you win, I’ll mention you in the giveaway channel. Good luck 🍀') + extra, flags: 64 });
    } catch (e) {
        console.error('Entrada sorteo:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ Error al participar.', '❌ Error joining.'), flags: 64 }).catch(() => {});
    }
}

async function actualizarMensajeSorteo(client, s) {
    if (!s.mensajeId) return;
    const canal = await client.channels.fetch(s.canalId).catch(() => null);
    if (!canal?.isTextBased()) return;
    const msg = await canal.messages.fetch(s.mensajeId).catch(() => null);
    if (!msg) return;
    const color = await colorDe(s.guildId);
    const idioma = await getConfigCached(s.guildId).catch(() => null);
    await msg.edit({ embeds: [construirEmbedSorteo(s, color, false, idioma)], components: [filaSorteo(s, idioma)] }).catch(() => {});
}

// Papeletas de un participante: el multiplicador de rol más alto (1 si no tiene) más
// las extra por invitar. Solo cuentan las personas que entraron mientras dura el
// sorteo y siguen en el servidor (utils/invitaciones.js).
// `invitadas` (opcional): ya contadas en bloque por quien llama (finalizarSorteo).
async function papeletasDe(guild, s, uid, miembro = undefined, invitadas = undefined) {
    let base = 1;
    if (s.multiplicadores?.length && guild) {
        const m = miembro !== undefined ? miembro : await guild.members.fetch(uid).catch(() => null);
        if (m) for (const mul of s.multiplicadores) if (m.roles.cache.has(mul.rolId)) base = Math.max(base, mul.multiplicador || 1);
    }
    let extra = 0;
    if (s.entradasPorInvitacion > 0) {
        const n = invitadas !== undefined ? invitadas : await contarActivas(s.guildId, uid, { desde: s.creadoFecha, hasta: s.activo ? null : s.fechaFin });
        extra = Math.min(Math.max(0, s.maxEntradasExtra || 0), n * s.entradasPorInvitacion);
    }
    return base + extra;
}

// Elige `n` ganadores al azar PONDERADO por peso (sin repetir). `pesos` es un
// mapa userId -> nº de "papeletas" (1 por defecto, más si tiene rol multiplicador).
function elegirPonderado(lista, n, pesos) {
    // Cada persona una vez (un sorteo viejo podía tener a alguien repetido por un doble clic).
    const pool = [...new Set(lista)].map((id) => ({ id, peso: Math.max(1, pesos?.[id] || 1) }));
    const out = [];
    while (out.length < n && pool.length) {
        const total = pool.reduce((s, p) => s + p.peso, 0);
        let r = Math.random() * total;
        let idx = 0;
        for (let i = 0; i < pool.length; i++) { r -= pool[i].peso; if (r <= 0) { idx = i; break; } }
        out.push(pool.splice(idx, 1)[0].id);
    }
    return out;
}

// Quienes ya han ganado este sorteo (los de ahora y los de repeticiones anteriores).
function yaGanaron(s) {
    return new Set([...(s.ganadoresAnteriores || []), ...(s.ganadoresSeleccionados || []).map((g) => g.id)].map(String));
}
// ¿Queda alguien que no haya ganado ya para «Repetir»?
function quedanParaRepetir(s) {
    const ya = yaGanaron(s);
    return (s.participantes || []).some((id) => !ya.has(String(id)));
}

// Termina un sorteo: elige ganadores, edita el mensaje y los anuncia.
// reroll=true vuelve a elegir entre los participantes (sorteo ya finalizado).
async function finalizarSorteo(client, s, { reroll = false } = {}) {
    // Se cierra lo primero y de forma atómica: si «Terminar» en el panel y el programador llegan a la vez,
    // solo uno sortea (antes podían salir dos anuncios con ganadores distintos).
    if (!reroll) {
        const cerrado = await Sorteo.findOneAndUpdate({ _id: s._id, activo: true }, { $set: { activo: false } }).catch(() => null);
        if (!cerrado) return;
    }
    const guild = client.guilds.cache.get(s.guildId);

    // Papeletas de cada participante (roles multiplicadores + invitaciones). Quien
    // ya no cumple el mínimo de invitaciones (p. ej. sus invitados se fueron) queda fuera.
    // Las invitaciones de todos se cuentan con una sola consulta.
    const pesos = {};
    let validos = s.participantes;
    if ((s.multiplicadores?.length || s.entradasPorInvitacion > 0) && guild) {
        const durante = s.entradasPorInvitacion > 0
            ? await contarActivasDe(s.guildId, s.participantes, { desde: s.creadoFecha, hasta: s.activo ? null : s.fechaFin })
            : new Map();
        for (const id of s.participantes) {
            const miembro = s.multiplicadores?.length ? await guild.members.fetch(id).catch(() => null) : null;
            pesos[id] = await papeletasDe(guild, s, id, miembro, durante.get(id) || 0);
        }
    }
    if (s.invitacionesMin > 0) {
        const totales = await contarActivasDe(s.guildId, s.participantes);
        validos = s.participantes.filter((id) => (totales.get(id) || 0) >= s.invitacionesMin);
    }

    // CAL-0041: al repetir, los que ya ganaron no vuelven a entrar (antes salía el mismo la mitad de las veces).
    if (reroll) {
        const ya = yaGanaron(s);
        validos = validos.filter((id) => !ya.has(id));
        s.ganadoresAnteriores = [...ya];
    }
    const ids = elegirPonderado(validos, Math.max(1, s.ganadores), pesos);
    const ganadores = [];
    for (const id of ids) {
        const miembro = guild ? await guild.members.fetch(id).catch(() => null) : null;
        ganadores.push({ id, tag: miembro?.user?.tag || id });
    }
    s.ganadoresSeleccionados = ganadores;
    s.activo = false;
    await s.save().catch(() => {});

    const canal = await client.channels.fetch(s.canalId).catch(() => null);
    if (canal?.isTextBased()) {
        const color = await colorDe(s.guildId);
        const idioma = await getConfigCached(s.guildId).catch(() => null);
        if (s.mensajeId) {
            const msg = await canal.messages.fetch(s.mensajeId).catch(() => null);
            if (msg) await msg.edit({ embeds: [construirEmbedSorteo(s, color, true, idioma)], components: [] }).catch(() => {});
        }
        const aviso = ganadores.length
            ? t(idioma,
                `🎊 ${reroll ? '**Nuevo sorteo**' : 'El sorteo'} **${s.nombre}** ha terminado.\n${ganadores.length > 1 ? 'Ganadores' : 'Ganador'}: ${ganadores.map((g) => `<@${g.id}>`).join(', ')}\nPremio: **${s.premio}**`,
                `🎊 ${reroll ? '**New draw**' : 'The giveaway'} **${s.nombre}** has ended.\n${ganadores.length > 1 ? 'Winners' : 'Winner'}: ${ganadores.map((g) => `<@${g.id}>`).join(', ')}\nPrize: **${s.premio}**`)
            : t(idioma, `El sorteo **${s.nombre}** terminó sin participantes válidos.`, `The giveaway **${s.nombre}** ended with no valid participants.`);
        await canal.send({ content: aviso, allowedMentions: { users: ganadores.map((g) => g.id) } }).catch(() => {});
    }
    // Un privado a cada ganador (si no lo ha apagado en /preferencias).
    if (ganadores.length) await avisarGanadores(client, s, ganadores, guild).catch((e) => console.error('Aviso a ganadores:', e.message));
    return ganadores;
}

async function avisarGanadores(client, s, ganadores, guild) {
    const { quiereDM, idiomaMiembro } = require('./preferencias.js');
    const cfg = await getConfigCached(s.guildId).catch(() => null);
    const enlace = s.mensajeId ? `https://discord.com/channels/${s.guildId}/${s.canalId}/${s.mensajeId}` : null;
    for (const g of ganadores) {
        if (!(await quiereDM(g.id, 'sorteos'))) continue;
        const idioma = await idiomaMiembro(g.id, { cfg });
        const user = await client.users.fetch(g.id).catch(() => null);
        if (!user) continue;
        await user.send(t(idioma,
            `¡Has ganado el sorteo **${s.nombre}**${guild ? ` en **${guild.name}**` : ''}!\n🎁 Premio: **${s.premio}**\nHabla con el equipo del servidor para recibirlo.${enlace ? `\n${enlace}` : ''}`,
            `You won the giveaway **${s.nombre}**${guild ? ` on **${guild.name}**` : ''}!\n🎁 Prize: **${s.premio}**\nTalk to the server staff to claim it.${enlace ? `\n${enlace}` : ''}`)).catch(() => {});
    }
}

// ============================ EVENTOS ============================

function construirEmbedEvento(e, color, idioma) {
    const ICONO = { voz: '🔊', escenario: '🎤', externo: '📍' };
    const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(`${ICONO[e.tipo] || '📅'} ${e.titulo}`)
        .addFields(
            { name: t(idioma, '🗓️ Cuándo', '🗓️ When'), value: `<t:${Math.floor(new Date(e.fechaInicio).getTime() / 1000)}:F> (<t:${Math.floor(new Date(e.fechaInicio).getTime() / 1000)}:R>)` },
        );
    if (e.descripcion) embed.setDescription(e.descripcion);
    const img = urlAbs(e.portada);
    if (img) embed.setImage(img);
    return embed;
}

// «🔔 Avisarme»: quien lo pulsa recibe un privado antes de que empiece.
function filaEvento(e, idioma) {
    const n = e.interesados?.length || 0;
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`evento_avisar:${e._id}`).setEmoji('🔔')
            .setLabel(t(idioma, n ? `Avisarme (${n})` : 'Avisarme', n ? `Remind me (${n})` : 'Remind me'))
            .setStyle(ButtonStyle.Secondary),
    );
}

async function publicarEvento(client, e) {
    const canal = await client.channels.fetch(e.canalId).catch(() => null);
    if (!canal?.isTextBased()) return false;
    const color = await colorDe(e.guildId);
    const idioma = await getConfigCached(e.guildId).catch(() => null);
    const msg = await canal.send({ embeds: [construirEmbedEvento(e, color, idioma)], components: [filaEvento(e, idioma)] }).catch(() => null);
    if (!msg) return false;
    e.mensajeId = msg.id;
    await e.save().catch(() => {});
    return true;
}

// Privado a cada persona que pulsó «🔔 Avisarme» (despacio, sin parecer spam).
async function avisarInteresados(client, e) {
    const { idiomaMiembro } = require('./preferencias.js');
    const cfg = await getConfigCached(e.guildId).catch(() => null);
    const guild = client.guilds.cache.get(e.guildId);
    const cuando = `<t:${Math.floor(new Date(e.fechaInicio).getTime() / 1000)}:R>`;
    const enlace = e.mensajeId ? `\nhttps://discord.com/channels/${e.guildId}/${e.canalId}/${e.mensajeId}` : '';
    for (const uid of e.interesados.slice(0, 500)) {
        const user = await client.users.fetch(uid).catch(() => null);
        if (!user) continue;
        const idioma = await idiomaMiembro(uid, { cfg });
        await user.send(t(idioma,
            `🔔 El evento **${e.titulo}**${guild ? ` de **${guild.name}**` : ''} empieza ${cuando}.${enlace}`,
            `🔔 The event **${e.titulo}**${guild ? ` on **${guild.name}**` : ''} starts ${cuando}.${enlace}`)).catch(() => {});
        await new Promise((r) => setTimeout(r, 300));
    }
}

// Botón «🔔 Avisarme» del anuncio: apuntarse o borrarse del aviso.
async function manejarAvisoEvento(interaction) {
    const { idiomaInteraccion } = require('./preferencias.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const idioma = await idiomaInteraccion(interaction, cfg);
    const e = await Evento.findById(interaction.customId.split(':')[1]).catch(() => null);
    if (!e || new Date(e.fechaInicio) <= new Date()) {
        return interaction.reply({ content: t(idioma, '⏹️ Este evento ya ha empezado o ya no existe.', '⏹️ This event has already started or no longer exists.'), flags: 64 });
    }
    const uid = interaction.user.id;
    const estaba = e.interesados.includes(uid);
    await Evento.updateOne({ _id: e._id }, estaba ? { $pull: { interesados: uid } } : { $addToSet: { interesados: uid } });
    const act = await Evento.findById(e._id).lean();
    const minutos = e.recordatorio > 0 ? e.recordatorio : 15;
    await interaction.message.edit({ components: [filaEvento(act, cfg)] }).catch(() => {});
    return interaction.reply({
        content: estaba
            ? t(idioma, '🔕 Vale, ya no te avisaré de este evento.', '🔕 OK, I won’t remind you about this event.')
            : t(idioma, `🔔 Te mandaré un privado ${minutos} min antes de que empiece **${e.titulo}**. Pulsa otra vez para quitarlo.`, `🔔 I’ll DM you ${minutos} min before **${e.titulo}** starts. Press again to cancel.`),
        flags: 64,
    });
}

// ============================ SUGERENCIAS ============================

function construirEmbedSugerencia(sug, color, idioma) {
    const neto = (sug.votos_pos || 0) - (sug.votos_neg || 0);
    const ESTADO = {
        pendiente: { t: t(idioma, '⏳ Pendiente', '⏳ Pending'), c: color },
        revision: { t: t(idioma, '👀 En revisión', '👀 Under review'), c: '#e67e22' },
        aceptada: { t: t(idioma, '✅ Aceptada', '✅ Accepted'), c: '#2ecc71' },
        rechazada: { t: t(idioma, '❌ Rechazada', '❌ Rejected'), c: '#e74c3c' },
    };
    const est = ESTADO[sug.estado] || ESTADO.pendiente;
    return new EmbedBuilder()
        .setColor(est.c)
        .setAuthor({ name: sug.autor || t(idioma, 'Anónimo', 'Anonymous') })
        .setDescription(sug.texto)
        .addFields(
            { name: t(idioma, 'Votos', 'Votes'), value: t(idioma, `👍 ${sug.votos_pos || 0}  ·  👎 ${sug.votos_neg || 0}  ·  Neto: **${neto >= 0 ? '+' : ''}${neto}**`, `👍 ${sug.votos_pos || 0}  ·  👎 ${sug.votos_neg || 0}  ·  Net: **${neto >= 0 ? '+' : ''}${neto}**`), inline: true },
            { name: t(idioma, 'Estado', 'Status'), value: est.t, inline: true },
        );
}

function filaSugerencia(sug) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`sug_up:${sug._id}`).setEmoji('👍').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`sug_down:${sug._id}`).setEmoji('👎').setStyle(ButtonStyle.Danger),
    );
}

// Crea la sugerencia y publica su embed con votos en el canal.
async function crearYPublicarSugerencia(canal, guildId, autor, texto, color) {
    const idioma = await getConfigCached(guildId).catch(() => null);
    const sug = await Sugerencia.create({
        guildId, canalId: canal.id, autorId: autor.id, autor: autor.tag, texto: texto.slice(0, 1000),
    });
    const enviado = await canal.send({ embeds: [construirEmbedSugerencia(sug, color, idioma)], components: [filaSugerencia(sug)] }).catch(() => null);
    if (enviado) { sug.mensajeId = enviado.id; await sug.save().catch(() => {}); }
    return sug;
}

// messageCreate: si el mensaje cae en el canal de sugerencias (modo 'mensaje'),
// lo convertimos en un embed con votos. En modo 'formulario' el canal está
// bloqueado y se sugiere por botón, así que aquí solo borramos lo que se cuele.
async function manejarMensajeSugerencia(message, cfg) {
    try {
        if (!cfg?.canalSugerencias || message.channelId !== cfg.canalSugerencias) return false;
        if (message.author.bot) return false;

        // En modo formulario el canal es "solo sugerencias": borra cualquier mensaje suelto.
        if (cfg.sugerenciasModo === 'formulario') { await message.delete().catch(() => {}); return true; }

        const texto = message.content?.trim();
        if (!texto) return false;
        if (cfg.sugerenciasMinLong > 0 && texto.length < cfg.sugerenciasMinLong) {
            await message.delete().catch(() => {});
            await message.author.send(t(cfg, `✍️ Tu sugerencia en **${message.guild?.name}** es demasiado corta (mínimo ${cfg.sugerenciasMinLong} caracteres).`, `✍️ Your suggestion in **${message.guild?.name}** is too short (minimum ${cfg.sugerenciasMinLong} characters).`)).catch(() => {});
            return true;
        }

        const color = cfg.colorEmbed || COLOR;
        await crearYPublicarSugerencia(message.channel, message.guildId, message.author, texto, color);
        await message.delete().catch(() => {}); // limpiar el mensaje original
        return true;
    } catch (e) { console.error('Mensaje sugerencia:', e.message); return false; }
}

// Lo de fábrica del mensaje «Nueva sugerencia», en el idioma del bot en el servidor.
function defectoPanelSugerencias(cfg) {
    return {
        titulo: t(cfg, 'Sugerencias', 'Suggestions'),
        descripcion: t(cfg, 'Pulsa el botón para enviar tu sugerencia. La comunidad puede votarla con 👍/👎.', 'Click the button to submit your suggestion. The community can vote it up/down 👍/👎.'),
        color: (cfg && cfg.colorEmbed) || COLOR,
        textoBoton: t(cfg, '💡 Nueva sugerencia', '💡 New suggestion'),
        estilo: 'azul',
    };
}

// El mensaje con el botón «Nueva sugerencia» (todo personalizable: sugerenciasPanel).
function contenidoPanelSugerencias(cfg, guild = null) {
    return armarPanel(cfg && cfg.sugerenciasPanel, {
        cfg, guild, defecto: defectoPanelSugerencias(cfg), customId: `sug_nueva:${cfg && cfg.guildId}`,
    });
}

// 2.5.3: mensajes «Nueva sugerencia» del bot en ese canal (los últimos 50). Los de antes de 1.9.14, o los que se
// quedaron al cambiar de modo, no estaban apuntados: no se podían personalizar y podía haber varios.
async function panelesSugerenciaEnCanal(canal) {
    const yo = canal?.client?.user?.id;
    if (!yo || !canal?.messages?.fetch) return [];
    const lista = await canal.messages.fetch({ limit: 50 }).catch(() => null);
    if (!lista) return [];
    const esPanel = (m) => m.author?.id === yo && (m.components || []).some((f) => (f.components || []).some((c) => String(c.customId || c.data?.custom_id || '').startsWith('sug_nueva:')));
    return [...lista.values()].filter(esPanel).sort((a, b) => b.createdTimestamp - a.createdTimestamp);
}

// Publica el mensaje con el botón en el canal de sugerencias (modo formulario) y
// bloquea el chat libre del canal (deja solo el botón para sugerir) o, si ya está,
// lo actualiza: antes salía uno nuevo en cada guardado del panel. Con `soloEditar`
// no publica nada si no estaba (p. ej. al cambiar el idioma del bot).
async function publicarPanelSugerencias(client, guildId, cfg, { soloEditar = false } = {}) {
    try {
        if (cfg?.sugerenciasModo !== 'formulario' || !cfg.canalSugerencias) return false;
        const canal = await client.channels.fetch(cfg.canalSugerencias).catch(() => null);
        if (!canal?.isTextBased()) return false;
        let mensajeId = cfg.sugerenciasPanel && cfg.sugerenciasPanel.mensajeId;
        if (soloEditar && !mensajeId) return false;
        // 2.5.3: si ya hay mensajes «Nueva sugerencia» del bot que no estaban apuntados, se aprovecha el último
        // (se edita con lo personalizado) y los demás se quitan: nunca dos botones iguales en el canal.
        if (!soloEditar) {
            const viejos = await panelesSugerenciaEnCanal(canal);
            if (!mensajeId && viejos.length) mensajeId = viejos[0].id;
            for (const m of viejos) if (m.id !== mensajeId) await m.delete().catch(() => {});
        }

        // Bloquear el envío de mensajes a @everyone (el bot sí puede; el botón funciona).
        // Si ya estaba bloqueado por el staff, se apunta para no abrirlo al salir del modo.
        if (!soloEditar) {
            try {
                const everyone = canal.guild.roles.everyone;
                const previo = canal.permissionOverwrites.cache && canal.permissionOverwrites.cache.get(everyone.id);
                if (previo && previo.deny && previo.deny.has(PermissionsBitField.Flags.SendMessages)) {
                    if (cfg.sugerenciasPanel?.bloqueado !== true) await ServidorConfig.updateOne({ guildId }, { $set: { 'sugerenciasPanel.bloqueado': false } }).catch(() => {});
                } else {
                    await canal.permissionOverwrites.edit(everyone, { SendMessages: false });
                    await ServidorConfig.updateOne({ guildId }, { $set: { 'sugerenciasPanel.bloqueado': true } }).catch(() => {});
                }
            } catch (e) { console.error('Bloqueo canal sugerencias:', e.message); }
        }

        const payload = contenidoPanelSugerencias({ ...(cfg.toObject ? cfg.toObject() : cfg), guildId }, canal.guild);
        const { mensaje, nuevo } = await editarOPublicar(canal, mensajeId, payload, { soloEditar });
        if (mensaje && (nuevo || mensaje.id !== (cfg.sugerenciasPanel && cfg.sugerenciasPanel.mensajeId))) await ServidorConfig.updateOne({ guildId }, { $set: { 'sugerenciasPanel.mensajeId': mensaje.id } }).catch(() => {});
        return !!mensaje;
    } catch (e) { console.error('Panel sugerencias:', e.message); return false; }
}

// Al salir del modo formulario (o cambiar de canal): ese canal vuelve a dejar
// escribir a @everyone si lo bloqueó el bot (no si ya lo tenía así el staff;
// antes de 1.9.14 lo bloqueaba siempre el bot) y se quita el mensaje del botón.
async function quitarPanelSugerencias(client, guildId, cfgAntes) {
    try {
        const canal = cfgAntes?.canalSugerencias ? await client.channels.fetch(cfgAntes.canalSugerencias).catch(() => null) : null;
        if (canal?.isTextBased() && canal.permissionOverwrites) {
            if (cfgAntes.sugerenciasPanel?.bloqueado !== false) {
                await canal.permissionOverwrites.edit(canal.guild.roles.everyone, { SendMessages: null }).catch((e) => console.error('Desbloqueo canal sugerencias:', e.message));
            }
            const id = cfgAntes.sugerenciasPanel && cfgAntes.sugerenciasPanel.mensajeId;
            const msg = id ? await canal.messages.fetch(id).catch(() => null) : null;
            if (msg) await msg.delete().catch(() => {});
            // 2.5.3: y los que se quedaron sin apuntar (de antes), para que no quede un botón suelto.
            for (const m of await panelesSugerenciaEnCanal(canal)) if (m.id !== id) await m.delete().catch(() => {});
        }
        await ServidorConfig.updateOne({ guildId }, { $set: { 'sugerenciasPanel.mensajeId': null, 'sugerenciasPanel.bloqueado': null } }).catch(() => {});
    } catch (e) { console.error('Quitar panel sugerencias:', e.message); }
}

// Botón "Nueva sugerencia" → modal con la plantilla configurada.
async function abrirModalSugerencia(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const guildId = interaction.customId.split(':')[1];
        const cfg = await ServidorConfig.findOne({ guildId }).select('sugerenciasPlantilla').lean();
        const input = new TextInputBuilder()
            .setCustomId('texto')
            .setLabel(t(idioma, 'Tu sugerencia', 'Your suggestion'))
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000);
        if (cfg?.sugerenciasPlantilla) input.setValue(cfg.sugerenciasPlantilla.slice(0, 1000));
        const modal = new ModalBuilder().setCustomId(`sug_modal:${guildId}`).setTitle(t(idioma, 'Nueva sugerencia', 'New suggestion'))
            .addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
    } catch (e) {
        console.error('Modal sugerencia:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ No se pudo abrir el formulario.', '❌ Couldn’t open the form.'), flags: 64 }).catch(() => {});
    }
}

// Modal de sugerencia enviado → crea y publica la sugerencia.
async function procesarModalSugerencia(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const guildId = interaction.customId.split(':')[1];
        const cfg = await ServidorConfig.findOne({ guildId }).lean();
        const texto = (interaction.fields.getTextInputValue('texto') || '').trim();
        if (!texto) return interaction.reply({ content: t(idioma, '❌ La sugerencia está vacía.', '❌ The suggestion is empty.'), flags: 64 });
        if (cfg?.sugerenciasMinLong > 0 && texto.length < cfg.sugerenciasMinLong) {
            return interaction.reply({ content: t(idioma, `✍️ Demasiado corta (mínimo ${cfg.sugerenciasMinLong} caracteres).`, `✍️ Too short (minimum ${cfg.sugerenciasMinLong} characters).`), flags: 64 });
        }
        const canal = interaction.channel;
        await crearYPublicarSugerencia(canal, guildId, interaction.user, texto, cfg?.colorEmbed || COLOR);
        await interaction.reply({ content: t(idioma, '✅ ¡Sugerencia enviada! Gracias.', '✅ Suggestion submitted! Thank you.'), flags: 64 }).catch(() => {});
    } catch (e) {
        console.error('Procesar modal sugerencia:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ Error al enviar la sugerencia.', '❌ Error submitting the suggestion.'), flags: 64 }).catch(() => {});
    }
}

async function manejarVotoSugerencia(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const [tipo, id] = interaction.customId.split(':');
        const sug = await Sugerencia.findById(id);
        if (!sug) return interaction.reply({ content: t(idioma, '❌ Esta sugerencia ya no existe.', '❌ This suggestion no longer exists.'), flags: 64 });
        const uid = interaction.user.id;
        const positivo = tipo === 'sug_up';

        // 2.5.2: de una vez en la base de datos (antes se pisaban los votos de quien votaba a la vez). Pulsar tu lado
        // lo quita; pulsar el otro te cambia de lado.
        const sinMi = (arr) => ({ $filter: { input: { $ifNull: [arr, []] }, cond: { $ne: ['$$this', uid] } } });
        const conmuta = (arr) => ({ $cond: [{ $in: [uid, { $ifNull: [arr, []] }] }, sinMi(arr), { $concatArrays: [sinMi(arr), [uid]] }] });
        const nueva = await Sugerencia.findOneAndUpdate({ _id: sug._id }, [
            { $set: { votantes_pos: positivo ? conmuta('$votantes_pos') : sinMi('$votantes_pos'), votantes_neg: positivo ? sinMi('$votantes_neg') : conmuta('$votantes_neg') } },
            { $set: { votos_pos: { $size: '$votantes_pos' }, votos_neg: { $size: '$votantes_neg' } } },
        ], { returnDocument: 'after', updatePipeline: true });
        if (!nueva) return interaction.reply({ content: t(idioma, '❌ Esta sugerencia ya no existe.', '❌ This suggestion no longer exists.'), flags: 64 });
        Object.assign(sug, { votantes_pos: nueva.votantes_pos, votantes_neg: nueva.votantes_neg, votos_pos: nueva.votos_pos, votos_neg: nueva.votos_neg });
        const color = await colorDe(sug.guildId);
        await interaction.update({ embeds: [construirEmbedSugerencia(sug, color, idioma)], components: [filaSugerencia(sug)] }).catch(() => {});
    } catch (e) {
        console.error('Voto sugerencia:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ Error al votar.', '❌ Error voting.'), flags: 64 }).catch(() => {});
    }
}

// Refresca el embed de una sugerencia en Discord (tras cambiar estado en el panel).
async function refrescarSugerencia(client, sug) {
    if (!sug.mensajeId || !sug.canalId) return;
    const canal = await client.channels.fetch(sug.canalId).catch(() => null);
    if (!canal?.isTextBased()) return;
    const msg = await canal.messages.fetch(sug.mensajeId).catch(() => null);
    if (!msg) return;
    const color = await colorDe(sug.guildId);
    const idioma = await getConfigCached(sug.guildId).catch(() => null);
    await msg.edit({ embeds: [construirEmbedSugerencia(sug, color, idioma)], components: [filaSugerencia(sug)] }).catch(() => {});
}

// ============================ PRESENTACIONES ============================

// Lo de fábrica del mensaje «Preséntate», en el idioma del bot en el servidor.
function defectoPanelPresentacion(cfg) {
    return {
        titulo: t(cfg, '👋 ¡Preséntate a la comunidad!', '👋 Introduce yourself to the community!'),
        descripcion: t(cfg, 'Pulsa el botón para rellenar una breve presentación y que todos te conozcan.', 'Click the button to fill out a short intro so everyone gets to know you.'),
        color: (cfg && cfg.colorEmbed) || COLOR,
        textoBoton: t(cfg, '📝 Presentarme', '📝 Introduce myself'),
        estilo: 'azul',
    };
}

// El mensaje con el botón «Presentarme» (todo personalizable: presentaciones.panel).
function contenidoPanelPresentacion(cfg, guild = null) {
    return armarPanel(cfg && cfg.presentaciones && cfg.presentaciones.panel, {
        cfg, guild, defecto: defectoPanelPresentacion(cfg), customId: `intro_start:${cfg && cfg.guildId}`,
    });
}

// Publica el panel con el botón "Presentarme" en el canal de intro o, si ya está,
// lo actualiza (antes, cada guardado del panel publicaba otro igual). Con
// `soloEditar` no publica nada si no estaba (p. ej. al cambiar el idioma del bot).
async function publicarPanelPresentacion(client, guildId, cfg, { soloEditar = false } = {}) {
    try {
        const pres = cfg?.presentaciones;
        if (!pres?.activo || !pres.canalIntro) return false;
        if (soloEditar && !pres.panelMensajeId) return false;
        const canal = await client.channels.fetch(pres.canalIntro).catch(() => null);
        if (!canal?.isTextBased()) return false;
        const payload = contenidoPanelPresentacion({ ...(cfg.toObject ? cfg.toObject() : cfg), guildId }, canal.guild);
        const { mensaje, nuevo } = await editarOPublicar(canal, pres.panelMensajeId, payload, { soloEditar });
        if (mensaje && nuevo) await ServidorConfig.updateOne({ guildId }, { $set: { 'presentaciones.panelMensajeId': mensaje.id } }).catch(() => {});
        return !!mensaje;
    } catch (e) { console.error('Panel presentación:', e.message); return false; }
}

// Quita el mensaje «Preséntate» de un canal (al apagarlas o cambiar de canal; CAL-0043).
async function quitarPanelPresentacion(client, canalId, mensajeId) {
    if (!canalId || !mensajeId) return false;
    const canal = await client.channels.fetch(canalId).catch(() => null);
    const msg = canal?.messages ? await canal.messages.fetch(mensajeId).catch(() => null) : null;
    if (!msg) return false;
    await msg.delete();
    return true;
}

// ¿Vale este botón/formulario «Preséntate»? Solo con las presentaciones encendidas y, si es el botón, en el canal
// donde está ahora (CAL-0043: el de un canal viejo seguía funcionando).
function presentacionAbierta(pres, interaction, { comprobarCanal = true } = {}) {
    if (!pres || !pres.activo || !pres.canalIntro) return false;
    if (comprobarCanal && interaction.channelId && interaction.channelId !== pres.canalIntro) return false;
    return true;
}

// Botón "Presentarme" → abre el modal. En modo 'plantilla' es un único campo
// rellenable; en modo 'preguntas', un campo por pregunta (máx. 5, límite Discord).
async function abrirModalPresentacion(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const guildId = interaction.customId.split(':')[1];
        const cfg = await ServidorConfig.findOne({ guildId }).select('presentaciones').lean();
        const pres = cfg?.presentaciones || {};
        if (guildId !== interaction.guildId || !presentacionAbierta(pres, interaction)) {
            return interaction.reply({ content: t(idioma, '🔒 Las presentaciones ya no se reciben por aquí.', '🔒 Introductions aren’t taken here any more.'), flags: 64 });
        }
        const modal = new ModalBuilder().setCustomId(`intro_modal:${guildId}`).setTitle(t(idioma, 'Tu presentación', 'Your intro'));

        if (pres.modo === 'plantilla') {
            const input = new TextInputBuilder()
                .setCustomId('_plantilla')
                .setLabel(t(idioma, 'Rellena tu presentación', 'Fill out your intro'))
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(true)
                .setMaxLength(1500);
            if (pres.plantilla) input.setValue(pres.plantilla.slice(0, 1500));
            modal.addComponents(new ActionRowBuilder().addComponents(input));
        } else {
            const preguntas = (pres.preguntas || []).slice(0, 5);
            if (!preguntas.length) return interaction.reply({ content: t(idioma, '❌ No hay preguntas configuradas.', '❌ No questions are configured.'), flags: 64 });
            preguntas.forEach((p) => {
                const input = new TextInputBuilder()
                    .setCustomId(p.id)
                    .setLabel((p.texto || t(idioma, 'Pregunta', 'Question')).slice(0, 45))
                    .setStyle(p.tipo === 'texto' ? TextInputStyle.Paragraph : TextInputStyle.Short)
                    .setRequired(!!p.requerida)
                    .setMaxLength(p.tipo === 'numero' ? 6 : 300);
                modal.addComponents(new ActionRowBuilder().addComponents(input));
            });
        }
        await interaction.showModal(modal);
    } catch (e) {
        console.error('Modal presentación:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ No se pudo abrir el formulario.', '❌ Couldn’t open the form.'), flags: 64 }).catch(() => {});
    }
}

// Evalúa los filtros sobre las respuestas (mapa { preguntaId: valor }). En modo
// plantilla, todos los campos evalúan contra el texto completo (_plantilla).
function evaluarFiltros(filtros, respuestasPorId, plantilla = false) {
    for (const f of filtros || []) {
        const val = (plantilla ? (respuestasPorId._plantilla || '') : (respuestasPorId[f.campo] || '')).trim();
        if (val === '') continue;
        let coincide = false;
        const num = parseFloat(val);
        const objetivo = f.valor ?? '';
        const objNum = parseFloat(objetivo);
        switch (f.operador) {
            case 'menor_que': coincide = !isNaN(num) && !isNaN(objNum) && num < objNum; break;
            case 'mayor_que': coincide = !isNaN(num) && !isNaN(objNum) && num > objNum; break;
            case 'igual_a': coincide = val.toLowerCase() === String(objetivo).toLowerCase(); break;
            case 'contiene': coincide = val.toLowerCase().includes(String(objetivo).toLowerCase()); break;
            case 'no_contiene': coincide = !val.toLowerCase().includes(String(objetivo).toLowerCase()); break;
            default: coincide = false;
        }
        if (coincide) return f; // primer filtro que dispara
    }
    return null;
}

// Modal enviado → guarda la presentación, aplica filtros y avisa al staff.
async function procesarPresentacion(interaction) {
    const idioma = await getConfigCached(interaction.guildId).catch(() => null);
    try {
        const guildId = interaction.customId.split(':')[1];
        const cfg = await ServidorConfig.findOne({ guildId }).lean();
        const pres = cfg?.presentaciones || {};
        // Si las apagaron mientras escribía, no se recibe (el formulario se abre en el canal, pero se envía de vuelta
        // desde ese mismo sitio: solo se mira que sigan encendidas).
        if (guildId !== interaction.guildId || !presentacionAbierta(pres, interaction, { comprobarCanal: false })) {
            return interaction.reply({ content: t(idioma, '🔒 Las presentaciones están cerradas ahora mismo: no se ha enviado.', '🔒 Introductions are closed right now: it wasn’t sent.'), flags: 64 });
        }
        const modoPlantilla = pres.modo === 'plantilla';

        const respuestas = [];
        const respuestasPorId = {};
        if (modoPlantilla) {
            let v = '';
            try { v = interaction.fields.getTextInputValue('_plantilla') || ''; } catch { v = ''; }
            respuestas.push({ pregunta: t(idioma, 'Presentación', 'Intro'), respuesta: v });
            respuestasPorId._plantilla = v;
        } else {
            (pres.preguntas || []).slice(0, 5).forEach((p) => {
                let v = '';
                try { v = interaction.fields.getTextInputValue(p.id) || ''; } catch { v = ''; }
                respuestas.push({ pregunta: p.texto || p.id, respuesta: v });
                respuestasPorId[p.id] = v;
            });
        }

        const filtro = evaluarFiltros(pres.filtros, respuestasPorId, modoPlantilla);
        // Acciones de moderación automáticas si el filtro las pide.
        const accionMod = filtro && ['banear', 'expulsar', 'aislar'].includes(filtro.accion);
        if (accionMod && interaction.member) {
            try {
                if (filtro.accion === 'banear') await interaction.member.ban({ reason: 'Intro filter' });
                else if (filtro.accion === 'expulsar') await interaction.member.kick('Intro filter');
                else if (filtro.accion === 'aislar') await interaction.member.timeout(60 * 60 * 1000, 'Intro filter'); // 1 hora
            } catch (e) { console.error('Acción mod presentación:', e.message); }
        }
        const descartada = !!(filtro && (filtro.accion === 'descartar' || accionMod));
        const marcada = !!(filtro && filtro.accion === 'marcar');

        const conAprobacion = pres.aprobacion !== false;
        const doc = await Presentacion.create({
            guildId,
            autorId: interaction.user.id,
            autor: interaction.user.tag,
            respuestas,
            descartada,
            motivoDescarte: filtro ? `Filtro: ${filtro.campo} ${filtro.operador} ${filtro.valor}` : '',
            procesada: descartada, // si se descarta automáticamente, ya está "resuelta"
            estado: descartada ? 'descartada' : 'pendiente',
        });

        // Aviso al usuario si el filtro lo pide.
        if (filtro && filtro.avisarUsuario && filtro.mensajeAviso) {
            await interaction.user.send(filtro.mensajeAviso).catch(() => {});
        }

        // Publicar al staff (salvo descarte silencioso ya avisado). Con aprobación, con
        // los botones «Aceptar» y «Rechazar».
        if (pres.canalStaff && !descartada) {
            const canal = await interaction.client.channels.fetch(pres.canalStaff).catch(() => null);
            if (canal?.isTextBased()) {
                const color = cfg.colorEmbed || COLOR;
                const embed = new EmbedBuilder()
                    .setColor(marcada ? '#e67e22' : color)
                    .setAuthor({ name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL() })
                    .setTitle(t(idioma, '📝 Nueva presentación', '📝 New intro'))
                    .setDescription(`<@${interaction.user.id}>`)
                    .addFields(respuestas.map((r) => ({ name: r.pregunta.slice(0, 256), value: (r.respuesta || '—').slice(0, 1024) })));
                if (marcada) embed.setFooter({ text: t(idioma, `⚠️ Marcada por filtro: ${filtro.campo} ${filtro.operador} ${filtro.valor}`, `⚠️ Flagged by filter: ${filtro.campo} ${filtro.operador} ${filtro.valor}`) });
                const payload = { embeds: [embed], allowedMentions: { parse: [] } };
                if (conAprobacion) payload.components = [filaRevisarPresentacion(cfg, doc._id)];
                const msg = await canal.send(payload).catch(() => null);
                if (msg) await Presentacion.updateOne({ _id: doc._id }, { $set: { canalStaffId: canal.id, mensajeStaffId: msg.id } }).catch(() => {});
            }
        }
        // Sin aprobación: se publica ya en el canal de presentaciones.
        let publicada = true;
        if (!descartada && !conAprobacion) {
            await revisarPresentacion(interaction.client, doc._id, { aceptar: true, revisor: 'Sokyo' })
                .catch((e) => { publicada = false; console.error('Publicar presentación:', e.message); });
        }

        const respuesta = descartada
            ? (filtro?.mensajeAviso ? t(idioma, '📩 Te hemos enviado un mensaje con más información.', '📩 We’ve sent you a message with more info.') : t(idioma, '❌ Tu presentación no cumple los requisitos del servidor.', '❌ Your intro doesn’t meet the server’s requirements.'))
            : conAprobacion
                ? t(idioma, '✅ ¡Gracias! El equipo del servidor revisará tu presentación y te avisaremos por privado.', '✅ Thanks! The staff will review your intro and we’ll let you know by DM.')
                : publicada
                    ? t(idioma, '✅ ¡Gracias! Tu presentación ya está publicada.', '✅ Thanks! Your intro is now published.')
                    : t(idioma, '✅ ¡Gracias! La hemos recibido; el equipo del servidor la publicará en cuanto pueda.', '✅ Thanks! We got it; the staff will publish it as soon as they can.');
        await interaction.reply({ content: respuesta, flags: 64 }).catch(() => {});
    } catch (e) {
        console.error('Procesar presentación:', e.message);
        if (!interaction.replied) interaction.reply({ content: t(idioma, '❌ Error al enviar tu presentación.', '❌ Error submitting your intro.'), flags: 64 }).catch(() => {});
    }
}

// --- Aprobación de presentaciones (1.9.12) ---

// Mensaje de rechazo de fábrica (si el servidor no ha escrito el suyo).
const RECHAZO_FABRICA = {
    es: 'Hola {user}, tu presentación en **{server}** no ha sido aceptada.\n**Motivo:** {motivo}\n\nPuedes enviar otra cuando quieras desde el canal de presentaciones.',
    en: 'Hi {user}, your intro on **{server}** wasn’t accepted.\n**Reason:** {motivo}\n\nYou can send another one whenever you like from the intros channel.',
};
// Cambia {user}, {server} y {motivo} (con función: un «$» del texto no es un patrón).
function rellenarAvisoPresentacion(texto, { user = '', server = '', motivo = '' } = {}) {
    return String(texto || '')
        .replace(/\{(user|usuario)\}/gi, () => user)
        .replace(/\{(server|servidor)\}/gi, () => server)
        .replace(/\{(motivo|reason)\}/gi, () => motivo);
}

function filaRevisarPresentacion(cfg, id) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`intro_ok:${id}`).setLabel(t(cfg, '✅ Aceptar', '✅ Accept')).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`intro_no:${id}`).setLabel(t(cfg, '❌ Rechazar', '❌ Reject')).setStyle(ButtonStyle.Danger),
    );
}

// La presentación tal como se ve en el canal público al aceptarla.
function embedPresentacionPublica(doc, user, cfg) {
    const embed = new EmbedBuilder()
        .setColor((cfg && cfg.colorEmbed) || COLOR)
        .setTitle(t(cfg, `👋 ¡Démosle la bienvenida a ${user?.globalName || user?.username || doc.autor}!`, `👋 Let’s welcome ${user?.globalName || user?.username || doc.autor}!`))
        .addFields((doc.respuestas || []).map((r) => ({ name: String(r.pregunta || '—').slice(0, 256), value: String(r.respuesta || '—').slice(0, 1024) })))
        .setTimestamp(doc.creadoFecha || new Date());
    if (user) embed.setAuthor({ name: user.username, iconURL: user.displayAvatarURL() }).setThumbnail(user.displayAvatarURL({ size: 256 }));
    aplicarPieMarca(embed, cfg);
    return embed;
}

// Acepta o rechaza una presentación (botones de Discord y panel web). Aceptar: se
// publica en el canal de presentaciones, se da el rol (si hay) y se avisa (si hay
// mensaje). Rechazar: privado con el motivo. Actualiza el aviso del staff.
// Devuelve { ok, aviso } (aviso: si le llegó el privado) o lanza un Error.
async function revisarPresentacion(client, id, { aceptar, motivo = '', revisor = '' } = {}) {
    // Se «reserva» de golpe: si dos del staff pulsan a la vez, solo uno la revisa.
    const doc = await Presentacion.findOneAndUpdate(
        { _id: id, $or: [{ estado: 'pendiente' }, { estado: { $exists: false } }] },
        { $set: { estado: 'revisando' } }, { returnDocument: 'after' },
    );
    if (!doc) throw new Error((await Presentacion.exists({ _id: id })) ? 'ya-revisada' : 'not-found');
    try { return await completarRevision(client, doc, { aceptar, motivo, revisor }); } catch (e) {
        await Presentacion.updateOne({ _id: doc._id, estado: 'revisando' }, { $set: { estado: 'pendiente' } }).catch(() => {});
        throw e;
    }
}

async function completarRevision(client, doc, { aceptar, motivo, revisor }) {
    const cfg = await ServidorConfig.findOne({ guildId: doc.guildId });
    const pres = (cfg && cfg.presentaciones) || {};
    const guild = client.guilds.cache.get(doc.guildId);
    const user = doc.autorId ? await client.users.fetch(doc.autorId).catch(() => null) : null;
    const datos = { user: user ? `<@${user.id}>` : doc.autor, server: guild ? guild.name : '', motivo: String(motivo || '').trim() || t(cfg, 'no se ha indicado', 'not given') };
    let aviso = false;

    if (aceptar) {
        const canalId = pres.canalPublico || pres.canalIntro;
        const canal = canalId ? await client.channels.fetch(canalId).catch(() => null) : null;
        if (!canal?.isTextBased()) throw new Error('sin-canal');
        const msg = await canal.send({ content: user ? `<@${user.id}>` : undefined, embeds: [embedPresentacionPublica(doc, user, cfg)], allowedMentions: { users: user ? [user.id] : [] } });
        doc.mensajePublicoId = msg.id;
        if (pres.rolAceptadaId && guild && user) {
            const member = await guild.members.fetch(user.id).catch(() => null);
            if (member) await member.roles.add(pres.rolAceptadaId).catch(() => {});
        }
        if (user && String(pres.mensajeAceptada || '').trim()) {
            aviso = await user.send({ content: rellenarAvisoPresentacion(pres.mensajeAceptada, datos).slice(0, 2000), allowedMentions: { parse: [] } }).then(() => true, () => false);
        }
        doc.estado = 'aceptada';
    } else {
        const plantilla = String(pres.mensajeRechazo || '').trim() || RECHAZO_FABRICA[cfg && cfg.idioma === 'es' ? 'es' : 'en'];
        if (user) aviso = await user.send({ content: rellenarAvisoPresentacion(plantilla, datos).slice(0, 2000), allowedMentions: { parse: [] } }).then(() => true, () => false);
        doc.estado = 'rechazada';
        doc.motivoRechazo = String(motivo || '').slice(0, 1000);
    }
    doc.procesada = true;
    doc.revisadaPor = String(revisor || '').slice(0, 100);
    doc.revisadaFecha = new Date();
    await doc.save();

    // El aviso del staff dice cómo acabó (y se le quitan los botones).
    if (doc.canalStaffId && doc.mensajeStaffId) {
        const canal = await client.channels.fetch(doc.canalStaffId).catch(() => null);
        const msg = canal?.isTextBased() ? await canal.messages.fetch(doc.mensajeStaffId).catch(() => null) : null;
        if (msg && msg.embeds[0]) {
            const e = EmbedBuilder.from(msg.embeds[0]).setColor(aceptar ? 0x2ecc71 : 0xe74c3c).addFields(aceptar
                ? { name: t(cfg, '✅ Aceptada', '✅ Accepted'), value: t(cfg, `por ${doc.revisadaPor || '—'}`, `by ${doc.revisadaPor || '—'}`) }
                : { name: t(cfg, '❌ Rechazada', '❌ Rejected'), value: `${t(cfg, `por ${doc.revisadaPor || '—'}`, `by ${doc.revisadaPor || '—'}`)}\n${t(cfg, 'Motivo', 'Reason')}: ${doc.motivoRechazo || '—'}`.slice(0, 1024) });
            await msg.edit({ embeds: [e], components: [] }).catch(() => {});
        }
    }
    return { ok: true, aviso, doc };
}

// Botones «Aceptar» / «Rechazar» del aviso del staff (y la ventana del motivo).
async function manejarRevisionPresentacion(interaction) {
    const cfg = await ServidorConfig.findOne({ guildId: interaction.guildId });
    const { miembroPuedeModerar } = require('./permisos.js');
    const { PermissionsBitField } = require('discord.js');
    if (!miembroPuedeModerar(interaction.member, cfg, PermissionsBitField.Flags.ModerateMembers)) {
        return interaction.reply({ content: t(cfg, '❌ Solo el equipo del servidor puede revisar presentaciones.', '❌ Only staff can review intros.'), flags: 64 });
    }
    const [accion, id] = interaction.customId.split(':');
    if (accion === 'intro_no') {
        const modal = new ModalBuilder().setCustomId(`intro_nom:${id}`).setTitle(t(cfg, 'Rechazar presentación', 'Reject intro'));
        modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder()
            .setCustomId('motivo').setLabel(t(cfg, 'Motivo (le llega por privado)', 'Reason (they get it by DM)'))
            .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000)
            .setPlaceholder(t(cfg, 'P. ej.: faltan datos, no respeta las normas…', 'E.g.: missing details, breaks the rules…'))));
        return interaction.showModal(modal);
    }
    const aceptar = accion === 'intro_ok';
    const motivo = aceptar ? '' : (interaction.fields.getTextInputValue('motivo') || '');
    await interaction.deferReply({ flags: 64 });
    try {
        const r = await revisarPresentacion(interaction.client, id, { aceptar, motivo, revisor: interaction.user.username });
        const sinDM = !aceptar && !r.aviso ? t(cfg, ' (no le ha llegado el privado: los tiene cerrados)', ' (the DM didn’t reach them: their DMs are closed)') : '';
        return interaction.editReply(aceptar
            ? t(cfg, '✅ Aceptada y publicada en el canal de presentaciones.', '✅ Accepted and published in the intros channel.')
            : t(cfg, `❌ Rechazada. Le he enviado el motivo por privado${sinDM}.`, `❌ Rejected. I’ve sent them the reason by DM${sinDM}.`));
    } catch (e) {
        const textos = {
            'ya-revisada': t(cfg, 'ℹ️ Esta presentación ya estaba revisada.', 'ℹ️ This intro was already reviewed.'),
            'sin-canal': t(cfg, '❌ No hay canal de presentaciones (o no puedo escribir en él). Elígelo en el panel → Presentaciones.', '❌ There’s no intros channel (or I can’t write in it). Pick it in the panel → Intros.'),
            'not-found': t(cfg, '❌ Esa presentación ya no existe.', '❌ That intro no longer exists.'),
        };
        return interaction.editReply(textos[e.message] || `❌ ${e.message}`);
    }
}

// Tras editar un sorteo, evento o encuesta en el panel (1.9.12): el mensaje que ya
// está en Discord se repinta con lo nuevo (sin publicar otro). Devuelve si se pudo.
async function refrescarPublicado(client, tipo, doc) {
    if (!doc || !doc.mensajeId) return false;
    const canal = await client.channels.fetch(doc.canalId).catch(() => null);
    const msg = canal?.isTextBased() ? await canal.messages.fetch(doc.mensajeId).catch(() => null) : null;
    if (!msg) return false;
    const color = await colorDe(doc.guildId);
    const idioma = await getConfigCached(doc.guildId).catch(() => null);
    let payload;
    if (tipo === 'sorteo') payload = { embeds: [construirEmbedSorteo(doc, color, false, idioma)], components: [filaSorteo(doc, idioma)] };
    else if (tipo === 'evento') payload = { embeds: [construirEmbedEvento(doc, color, idioma)], components: [filaEvento(doc, idioma)] };
    else if (tipo === 'encuesta') payload = { embeds: [construirEmbedEncuesta(doc, color, false, idioma)], components: filasEncuesta(doc) };
    else return false;
    return msg.edit(payload).then(() => true, () => false);
}

// ============================ SCHEDULER ============================

// Barrido periódico: cierra encuestas vencidas, termina sorteos vencidos y
// envía los recordatorios de eventos. Lo llama utils/scheduler.js.
async function barrerComunidad(client) {
    const ahora = new Date();

    // Encuestas vencidas.
    const encuestas = await Encuesta.find({ activa: true, fechaFin: { $lte: ahora } });
    for (const enc of encuestas) {
     if (!require('./funciones.js').activa('encuestas', enc.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        try { await cerrarEncuesta(client, enc); } catch (e) { console.error('Cierre encuesta:', e.message); }
    }

    // Sorteos vencidos.
    const sorteos = await Sorteo.find({ activo: true, fechaFin: { $lte: ahora } });
    for (const s of sorteos) {
     if (!require('./funciones.js').activa('sorteos', s.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        try { await finalizarSorteo(client, s); } catch (e) { console.error('Fin sorteo:', e.message); }
    }

    // Sorteos largos: «queda 1 hora» en su canal, para que nadie se lo pierda.
    const pronto = await Sorteo.find({ activo: true, avisoFinalEnviado: { $ne: true }, fechaFin: { $gt: ahora, $lte: new Date(ahora.getTime() + 60 * 60000) } });
    for (const s of pronto) {
     if (!require('./funciones.js').activa('sorteos', s.guildId)) continue; // en pausa por los propietarios (utils/funciones.js)
        s.avisoFinalEnviado = true;
        await s.save().catch(() => {});
        // Solo si duraba más de 3 horas (en uno corto sobra el aviso).
        if (new Date(s.fechaFin) - new Date(s.creadoFecha) < 3 * 60 * 60000) continue;
        try {
            const canal = await client.channels.fetch(s.canalId).catch(() => null);
            if (!canal?.isTextBased()) continue;
            const idioma = await getConfigCached(s.guildId).catch(() => null);
            const fin = `<t:${Math.floor(new Date(s.fechaFin).getTime() / 1000)}:R>`;
            const enlace = s.mensajeId ? ` https://discord.com/channels/${s.guildId}/${s.canalId}/${s.mensajeId}` : '';
            await canal.send(t(idioma,
                `⏳ ¡Último aviso! El sorteo **${s.nombre}** termina ${fin}. Si aún no participas, pulsa 🎉 Participar.${enlace}`,
                `⏳ Last call! The giveaway **${s.nombre}** ends ${fin}. If you haven’t joined yet, press 🎉 Join.${enlace}`)).catch(() => {});
        } catch (err) { console.error('Aviso final sorteo:', err.message); }
    }

    // «🔔 Avisarme» de los eventos: un privado a cada interesado (X min antes, o 15).
    const conInteresados = await Evento.find({ 'interesados.0': { $exists: true }, avisoInteresadosEnviado: { $ne: true }, fechaInicio: { $gt: ahora } });
    for (const e of conInteresados) {
        const avisoEn = new Date(new Date(e.fechaInicio).getTime() - (e.recordatorio > 0 ? e.recordatorio : 15) * 60000);
        if (avisoEn > ahora) continue;
        e.avisoInteresadosEnviado = true;
        await e.save().catch(() => {});
        // Aparte, sin esperar: con cientos de apuntados no debe frenar los demás avisos.
        avisarInteresados(client, e).catch((err) => console.error('Avisos de evento:', err.message));
    }

    // Recordatorios de eventos (X min antes del inicio).
    const eventos = await Evento.find({ recordatorio: { $gt: 0 }, recordatorioEnviado: false, fechaInicio: { $gt: ahora } });
    for (const e of eventos) {
        const avisoEn = new Date(new Date(e.fechaInicio).getTime() - e.recordatorio * 60000);
        if (avisoEn > ahora) continue;
        try {
            const canal = await client.channels.fetch(e.canalId).catch(() => null);
            if (canal?.isTextBased()) {
                const idioma = await getConfigCached(e.guildId).catch(() => null);
                await canal.send(t(idioma,
                    `🔔 **Recordatorio:** el evento **${e.titulo}** empieza <t:${Math.floor(new Date(e.fechaInicio).getTime() / 1000)}:R>.`,
                    `🔔 **Reminder:** the event **${e.titulo}** starts <t:${Math.floor(new Date(e.fechaInicio).getTime() / 1000)}:R>.`)).catch(() => {});
            }
            e.recordatorioEnviado = true;
            await e.save().catch(() => {});
        } catch (err) { console.error('Recordatorio evento:', err.message); }
    }
}

module.exports = {
    // encuestas
    publicarEncuesta, manejarVotoEncuesta, cerrarEncuesta,
    // sorteos
    publicarSorteo, manejarEntradaSorteo, finalizarSorteo, quedanParaRepetir,
    // eventos
    publicarEvento, manejarAvisoEvento,
    // sugerencias
    manejarMensajeSugerencia, manejarVotoSugerencia, refrescarSugerencia,
    publicarPanelSugerencias, quitarPanelSugerencias, contenidoPanelSugerencias, defectoPanelSugerencias, panelesSugerenciaEnCanal,
    abrirModalSugerencia, procesarModalSugerencia,
    // presentaciones
    publicarPanelPresentacion, contenidoPanelPresentacion, defectoPanelPresentacion, quitarPanelPresentacion, presentacionAbierta,
    abrirModalPresentacion, procesarPresentacion,
    revisarPresentacion, manejarRevisionPresentacion, rellenarAvisoPresentacion, RECHAZO_FABRICA,
    refrescarPublicado,
    // scheduler
    barrerComunidad,
};
