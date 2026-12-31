const { Events } = require('discord.js');
const Mensaje = require('../models/Mensaje.js');
const Ticket = require('../models/Ticket.js');
const { getConfigCached } = require('../utils/config.js');
const { registrarMensaje } = require('../utils/actividad.js');
const { otorgarXp } = require('../utils/niveles.js');
const { revisarMensaje, revisarConIA } = require('../utils/automod.js');
const { revisarAutoRespuestas } = require('../utils/autoRespuestas.js');
const { marcarParticipacion } = require('../utils/embudo.js');
const { t } = require('../utils/i18n.js');
const bump = require('../utils/bump.js');
const F = require('../utils/funciones.js'); // interruptores de los propietarios: en pausa, no actúa

module.exports = {
    name: Events.MessageCreate,
    async execute(message, client) {
        // Mensaje fijo abajo: cualquier mensaje (también de otros bots, no del nuestro)
        // hace que el bot lo vuelva a publicar al final del canal.
        if (message.guild && F.activa('fijos', message.guildId)) require('../utils/mensajesFijos.js').alMensaje(message, client);

        // Crecimiento: respuesta de DISBOARD a un /bump (es un bot, va antes del filtro).
        if (message.author.id === bump.DISBOARD_ID) {
            if (F.activa('bump', message.guildId)) await bump.procesarMensaje(message).catch((e) => console.error('Bump (DISBOARD):', e.message));
            return;
        }
        if (message.author.bot) return;

        // 2.9.17: por privado, lo que escribe un propietario del bot va a su buzón (utils/buzon.js), salvo comandos
        // conocidos o si tiene un ticket por privado abierto (entonces sigue yendo al ticket).
        if (!message.guild) {
            const buzon = require('../utils/buzon.js');
            if (buzon.esParaBuzon(message, client)) {
                const abierto = await require('../utils/ticketsPrivado.js').ticketAbierto(message.author.id).catch(() => null);
                if (!abierto) {
                    await buzon.alMensaje(message, client).catch((e) => console.error('Buzón de propietarios:', e.message));
                    return;
                }
            }
        }

        // Por privado: lo que no es un comando va a los tickets por privado.
        if (!message.guild && !message.content.startsWith('!')) {
            // Por privado aún no hay servidor: solo se frena si está apagada del todo (el botón de cada servidor ya mira el suyo).
            if (F.estadoDe('tickets') !== 'apagada') await require('../utils/ticketsPrivado.js').alMensajePrivado(message, client).catch((e) => console.error('Tickets por privado:', e.message));
            return;
        }

        // Confesiones escribiendo en su canal (opcional): va lo primero, antes del automod,
        // del registro de actividad y de la XP, para que no quede rastro de quién la escribe.
        if (message.guild) {
            const confesiones = require('../utils/confesiones.js');
            const cfgConf = await getConfigCached(message.guildId).catch(() => null);
            if (F.activa('confesiones', message.guildId) && confesiones.esMensajeDeConfesion(message, cfgConf)) {
                const { idiomaMiembro } = require('../utils/preferencias.js');
                const idioma = await idiomaMiembro(message.author.id, { cfg: cfgConf }).catch(() => cfgConf);
                await confesiones.desdeMensaje(message, cfgConf, idioma).catch((e) => console.error('Confesión (mensaje):', e.message));
                return;
            }
        }

        // 0. Registro de actividad del usuario (mensajes), solo en servidores.
        if (message.guild) {
            try {
                const cfgAct = await getConfigCached(message.guildId);
                // Los comandos del propio bot (mensaje empieza por el prefijo) no son
                // contenido a moderar: se excluyen del automod y de la IA de moderación.
                const prefijoAct = (cfgAct && cfgAct.prefijo) || '!';
                // Solo si de verdad es un comando del bot: «! enlace» o «!palabrota» no se libran del automod.
                const esComando = message.content.startsWith(prefijoAct) && (() => {
                    const nombre = (message.content.slice(prefijoAct.length).trim().split(/ +/)[0] || '').toLowerCase();
                    return !!nombre && (client.commands.has(nombre) || [...client.commands.values()].some((c) => Array.isArray(c.aliases) && c.aliases.includes(nombre)));
                })();
                // Automod primero: si actúa (borra el mensaje), no seguimos con XP ni comandos.
                const conAutomod = F.activa('automod', message.guildId);
                if (conAutomod && !esComando && await revisarMensaje(message, cfgAct, client)) return;
                // Moderación por IA (Pro): no bloquea el flujo; actúa por su cuenta si toca.
                if (conAutomod && !esComando) revisarConIA(message, cfgAct, client).catch(() => {});
                await registrarMensaje(message, !!(cfgAct && cfgAct.esPremium));
                if (F.activa('niveles', message.guildId)) await otorgarXp(message, cfgAct);
                // Embudo A/B: anota el primer mensaje del usuario (participación).
                if (cfgAct && cfgAct.embudoAB && cfgAct.embudoAB.activo) {
                    await marcarParticipacion(message.guildId, message.author.id).catch(() => {});
                }
                // Modo ausente: quien vuelve a escribir deja de estar ausente, y se avisa
                // de quién está ausente entre los mencionados.
                if (F.activa('ausente', message.guildId)) await require('../utils/ausente.js').alMensaje(message, cfgAct).catch((e) => console.error('Ausente:', e.message));
                // Mascota (lo vivo que está el servidor) y bromas que actúan al escribir (reacción, loro).
                if (cfgAct?.mascota?.activo && !message.author.bot && F.activa('guardiana', message.guildId)) require('../utils/mascota.js').registrarMensaje(message.guildId, message.createdAt);
                if (cfgAct?.bromas?.activo && F.activa('bromas', message.guildId)) require('../utils/bromas.js').alMensaje(message, cfgAct).catch((e) => console.error('Bromas:', e.message));
            } catch (e) { console.error('Error registrando actividad de mensaje:', e.message); }

            // 0.5. Comunidad · Sugerencias: si el mensaje cae en el canal de
            // sugerencias, lo convertimos en un embed con votos y no seguimos.
            try {
                const cfgSug = await getConfigCached(message.guildId);
                if (cfgSug?.canalSugerencias && message.channelId === cfgSug.canalSugerencias && F.activa('sugerencias', message.guildId)) {
                    await require('../utils/comunidad.js').manejarMensajeSugerencia(message, cfgSug);
                    return;
                }
            } catch (e) { console.error('Sugerencia:', e.message); }

            // 0.7. Comunidad · Dinámicas de chat (contador, palabra secreta, reto,
            // QOTD). El contador "consume" el mensaje (su canal es de uso exclusivo).
            try {
                const cfgDin = await getConfigCached(message.guildId);
                if (cfgDin?.dinamicas && F.activa('dinamicas', message.guildId)) {
                    const consumido = await require('../utils/dinamicas.js').procesarMensaje(message, cfgDin, client);
                    if (consumido) return;
                }
            } catch (e) { console.error('Dinámicas (mensaje):', e.message); }
        }

        // 1. Guardar mensajes de los tickets en la BD
        // (Sin volcar el contenido a la consola: son conversaciones privadas.)
        if (message.channel.name && message.channel.name.startsWith('ticket-')) {
            try {
                let imagenesAdjuntas = [];
                
                if (message.attachments.size > 0) {
                    // Extraemos las URLs de forma segura
                    message.attachments.forEach(adjunto => {
                        imagenesAdjuntas.push(adjunto.url);
                    });
                }

                // Guardamos en MongoDB
                await Mensaje.create({
                    ticketId: message.channel.id,
                    usuario: message.author.username,
                    usuarioId: message.author.id,
                    contenido: message.content,
                    imagenes: imagenesAdjuntas
                });

                // ¿A quién le toca? Si escribe quien abrió el ticket, al staff (y se
                // empieza a contar el tiempo sin respuesta); si escribe otra persona, ya
                // está atendido. Lo que manda el propio bot (avisos, el panel) no cuenta.
                // Los invitados al ticket (rol «Invitado») son del lado de quien lo abrió.
                if (!message.author.bot) {
                    const ahora = new Date();
                    const tk = await Ticket.findOne({ canalId: message.channel.id }).select('guildId canalId creadorId participantes porPrivado estado').lean();
                    if (tk) {
                        const delUsuario = tk.creadorId === message.author.id
                            || (tk.participantes || []).some((p) => p && p.id === message.author.id && p.rol === 'Invitado');
                        await Ticket.updateOne({ canalId: message.channel.id }, delUsuario
                            ? { $set: { esperaRespuesta: true, ultimoMensajeUsuario: ahora, avisoSinRespuesta: null } }
                            : { $set: { esperaRespuesta: false, ultimaInteractStaff: ahora } });
                        // Ticket abierto por privado: lo que escribe el staff le llega por privado.
                        if (tk.porPrivado && !delUsuario && tk.estado !== 'Cerrado') {
                            await require('../utils/ticketsPrivado.js').alUsuario(client, tk, {
                                autor: message.member?.displayName || message.author.username, texto: message.content, adjuntos: imagenesAdjuntas,
                            }).catch(() => {});
                        }
                    }
                }

            } catch (error) {
                console.error('❌ Error al guardar mensaje en la BD:', error);
            } 
        }

        // 2. Ejecutar comandos (según el prefijo configurado, por defecto "!")
        const cfg = await getConfigCached(message.guildId);
        const prefijo = (cfg && cfg.prefijo) || '!';

        // Solo una mención al bot (@Sokyo): saludo con lo más útil, entrar a «Mi
        // cuenta» con un clic, y cómo ver los comandos.
        if (client.user && new RegExp(`^<@!?${client.user.id}>$`).test(message.content.trim())) {
            const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
            const { botonAbrirCuenta } = require('../utils/cuenta.js');
            // 1.34.0: lo primero, el menú (lo tuyo y a dónde ir); luego la ayuda y la cuenta.
            const embed = new EmbedBuilder()
                .setColor('#a855f7')
                .setDescription(t(cfg,
                    `👋 ¡Hola, **${message.author.displayName || message.author.username}**! Soy Sokyo.\n\n🏠 **Tu menú**: lo tuyo, lo que tienes listo y botones para todo (también con **/menu**).\n❔ **¿Qué puedo hacer?**: todo explicado por zonas (o **/ayuda**).\n✨ **Tu cuenta** en la web: tickets, tienda, música y tu tarjeta.`,
                    `👋 Hi, **${message.author.displayName || message.author.username}**! I’m Sokyo.\n\n🏠 **Your menu**: your stuff, what’s ready and buttons for everything (also with **/menu**).\n❔ **What can I do?**: everything explained by zone (or **/help**).\n✨ **Your account** on the web: tickets, shop, music and your card.`));
            const fila = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('menu:abrir:').setEmoji('🏠').setLabel(t(cfg, 'Abrir mi menú', 'Open my menu')).setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId('menu:ayuda:').setEmoji('❔').setLabel(t(cfg, '¿Qué puedo hacer?', 'What can I do?')).setStyle(ButtonStyle.Secondary),
                botonAbrirCuenta(cfg));
            // 2.3.1: y añadirlo a otro servidor.
            const inv = require('../utils/invitar.js').urlInvitar({ clientId: client.user.id });
            if (inv && fila.components.length < 5) fila.addComponents(new ButtonBuilder().setURL(inv).setEmoji('➕').setLabel(t(cfg, 'Añadir a mi servidor', 'Add to my server')).setStyle(ButtonStyle.Link));
            await message.reply({ embeds: [embed], components: [fila], allowedMentions: { repliedUser: false } }).catch(() => {});
            return;
        }
        if (!message.content.startsWith(prefijo)) {
            // 2.9.22: «Bot que habla»: en el chat de un canal de voz, lo lee en voz alta (utils/vozHablada.js).
            if (message.guild && message.channel?.type === 2) require('../utils/vozHablada.js').alMensaje(message, cfg).catch((e) => console.error('Bot que habla:', e.message));
            // No es un comando: comprobamos si coincide con una auto-respuesta.
            if (message.guild && F.activa('autorespuestas', message.guildId)) await revisarAutoRespuestas(message, cfg).catch((e) => console.error('Auto-respuesta:', e.message));
            return;
        }

        const args = message.content.slice(prefijo.length).trim().split(/ +/);
        const commandName = args.shift().toLowerCase();

        const command = client.commands.get(commandName)
            || [...client.commands.values()].find((c) => Array.isArray(c.aliases) && c.aliases.includes(commandName));
        if (!command) return;

        // 2.7.27: función en pausa por los propietarios del bot (utils/funciones.js).
        if (await F.bloquearMensaje(message, command, cfg)) return;

        try {
            await command.execute(message, args, client, cfg);
        } catch (error) {
            console.error(`Error en el comando ${commandName}:`, error);
            // Qué ha pasado en palabras normales y, si se arregla en el panel, el botón.
            const { respuestaError } = require('../utils/erroresDiscord.js');
            message.reply(respuestaError(error, cfg, { privado: false })).catch(() => {});
        }
    },
};