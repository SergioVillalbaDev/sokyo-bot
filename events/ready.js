const { Events, ActivityType } = require('discord.js');
const { iniciarAutoCierre } = require('../utils/autoClose.js');
const { iniciarProgramador } = require('../utils/scheduler.js');
const { barrerRolesTemporales } = require('../utils/rolePanelManager.js');
const { barrerSancionesVencidas } = require('../utils/moderationManager.js');
const { registrarVoz } = require('../utils/actividad.js');
const { otorgarXpVoz } = require('../utils/niveles.js');
const { getConfigCached } = require('../utils/config.js');
const { barrerCanales: barrerCanalesVoz } = require('../utils/vozTemporal.js');
const { anunciarActualizacion } = require('../utils/anuncioActualizacion.js');
const { enviarAvisoPruebas } = require('../utils/avisoPruebas.js');
const { adaptarTodos } = require('../utils/textosPorDefecto.js');
const { esperarMongo } = require('../utils/config.js');
const { cargarTodas: cargarInvitaciones } = require('../utils/invitaciones.js');

module.exports = {
    name: Events.ClientReady,
    once: true,
    execute(client) {
        console.log(`🚀 Bienvenidos a la órbita. Logged in as ${client.user.tag}!`);

        // Estado rotativo: cada vistazo a la lista de miembros muestra un gancho distinto
        // (ticket, moderación, niveles, música, economía, posicionamiento) en vez de
        // anclarse solo a tickets. Sin contador de servidores: con pocos, resta más de lo que suma.
        const presencias = [
            () => ({ name: '🎫 Support Tickets', type: ActivityType.Watching }),
            () => ({ name: '🛡️ Your Server 24/7', type: ActivityType.Watching }),
            () => ({ name: '📈 XP Roll In', type: ActivityType.Watching }),
            () => ({ name: '🎧 Lofi & Bangers', type: ActivityType.Listening }),
            () => ({ name: 'Giveaways & Polls', type: ActivityType.Watching }),
            () => ({ name: '🤖 5 Bots, 1 Brain', type: ActivityType.Watching }),
            () => ({ name: '🐾 Pets, Cards & Battles', type: ActivityType.Playing }),
            () => ({ name: '🎰 /menu · /help', type: ActivityType.Playing }),
        ];
        let presenciaIdx = 0;
        const rotarPresencia = () => {
            client.user.setPresence({ activities: [presencias[presenciaIdx % presencias.length]()], status: 'online' });
            presenciaIdx++;
        };
        rotarPresencia();
        setInterval(rotarPresencia, 25000);

        // 2.0.0: la descripción del bot en Discord, al día con lo que hace (utils/descripcionBot.js).
        require('../utils/descripcionBot.js').ponerDescripcion(client).catch((e) => console.error('Descripción del bot:', e.message));
        // 2.3.1: enlace de instalación (botón «Añadir app» en el perfil del bot).
        require('../utils/invitar.js').ponerInstalacion(client).catch((e) => console.error('Instalación del bot:', e.message));

        // Textos de fábrica de cada servidor en su idioma (p. ej. "Abrir un ticket" en español).
        esperarMongo().then(adaptarTodos).catch((e) => console.error('Adaptar textos al idioma:', e.message));

        // Memoria de los ausentes, los mensajes fijos y las salas de los grupos (se miran a menudo).
        esperarMongo().then(() => Promise.all([
            require('../utils/ausente.js').cargar(),
            require('../utils/mensajesFijos.js').cargar(),
            require('../utils/grupos.js').cargarSalas(),
            require('../utils/mascota.js').cargarCache(),
            // Casino: lo apostado en partidas que quedaron a medias al reiniciar se devuelve.
            require('../utils/casino.js').devolverPendientes(),
            require('../utils/combate.js').devolverPendientes(),
            // Compañeros propios de cada servidor (salen en sus cofres).
            require('../utils/compis.js').cargarPersonalizados(),
            // 1.24.0: los personajes anime que eran mascotas pasan a ser cartas.
            require('../utils/migrarCartas.js').migrar().then((n) => { if (n) console.log(`🃏 ${n} colecciones: personajes anime pasados a cartas`); }),
            // 1.30.0: colecciones por servidor (quita el índice viejo de una por persona).
            require('../utils/migrarPorServidor.js').migrar().then((q) => { if (q) console.log('🗂️ Colecciones por servidor: índice viejo quitado'); }),
            // 2.0.0: los premios en oro que pone cada servidor, al tope (utils/limites.js TOPES_ORO).
            require('../utils/limites.js').recortarPremios(),
        ])).catch((e) => console.error('Cargar ausentes / mensajes fijos / grupos:', e.message));

        // 1.34.0: cada servidor, solo los comandos de lo que tiene activo (y la guía automática al día).
        require('../utils/comandosServidor.js').iniciar(client);
        client.application?.commands.fetch().catch(() => {}); // ids de los globales: menciones que se pueden pulsar
        esperarMongo().then(() => require('../utils/comandosServidor.js').sincronizarTodos(client)).catch((e) => console.error('Comandos por servidor:', e.message));
        esperarMongo().then(() => require('../utils/guiaServidor.js').ponerAlDiaTodas(client)).catch((e) => console.error('Guía automática:', e.message));

        // 2.7.27: interruptores de funciones de los propietarios (utils/funciones.js): se leen y se refrescan cada 10 s.
        require('../utils/funciones.js').iniciar();
        // La presentación fija de Sokyo se mantiene al día sola (utils/presentacionSokyo.js).
        require('../utils/presentacionSokyo.js').iniciar(client);

        // Mensaje de entrada (panel → Propietario): se tiene a mano para /setup y el botón de idioma.
        esperarMongo().then(() => require('../utils/onboarding.js').cargarMensajeEntrada()).catch(() => {});

        // Crecimiento: usos actuales de las invitaciones (para saber quién invita a quién).
        esperarMongo().then(() => cargarInvitaciones(client)).catch((e) => console.error('Cargar invitaciones:', e.message));

        // Primera vez con una versión nueva: avisar de "Bot actualizado" (ANUNCIO_SERVIDOR).
        anunciarActualizacion(client).catch((e) => console.error('Aviso de actualización:', e.message));
        // Y a los propietarios, por privado, lo mismo más «Qué probar» (no esperan a que acabe el otro).
        enviarAvisoPruebas(client).catch((e) => console.error('Privado de la versión:', e.message));
        // 2.9.16: buzón de los propietarios: borra del disco los adjuntos leídos de más de 3 días (cada 6 horas).
        require('../utils/buzon.js').programarLimpieza();

        // Verificación (1.9.15): recordar y expulsar a quien no se verifica a tiempo.
        esperarMongo().then(() => require('../utils/puertaEntrada.js').iniciarBarrido(client)).catch((e) => console.error('Barrido de verificación:', e.message));

        // Arranca el barrido de auto-cierre por inactividad (configurable por servidor).
        iniciarAutoCierre(client);

        // Arranca el programador de anuncios programados y recordatorios.
        iniciarProgramador(client);

        // Barrido de roles temporales vencidos (cada 60 s).
        setInterval(() => barrerRolesTemporales(client).catch((e) => console.error('Barrido temporales:', e.message)), 60000);

        // Barrido de bans temporales vencidos (cada 60 s).
        setInterval(() => barrerSancionesVencidas(client).catch((e) => console.error('Barrido sanciones:', e.message)), 60000);

        // Limpieza de canales de voz temporales huérfanos/vacíos al arrancar.
        barrerCanalesVoz(client).catch((e) => console.error('Barrido voz temporal:', e.message));

        // XP por voz: cada minuto, a quien esté en un canal de voz (acompañado).
        setInterval(async () => {
            for (const guild of client.guilds.cache.values()) {
                try {
                    const cfg = await getConfigCached(guild.id);
                    if (!cfg?.nivelesActivo || !cfg.xpVozActivo || !require('../utils/funciones.js').activa('niveles', guild.id)) continue;
                    for (const vs of guild.voiceStates.cache.values()) {
                        if (!vs.channelId || !vs.member || vs.member.user.bot) continue;
                        // Ensordecido (por sí mismo o por el staff): no está escuchando a nadie, no suma XP.
                        if (vs.selfDeaf || vs.serverDeaf) continue;
                        const canal = guild.channels.cache.get(vs.channelId);
                        const humanos = canal ? canal.members.filter((m) => !m.user.bot).size : 0;
                        if (humanos < 2) continue; // no XP si está solo
                        await otorgarXpVoz(vs.member, cfg).catch(() => {});
                    }
                } catch (e) { console.error('Error en XP de voz:', e.message); }
            }
        }, 60000);

        // Registrar a quien YA esté en voz al arrancar (los eventos solo capturan cambios futuros).
        for (const guild of client.guilds.cache.values()) {
            for (const vs of guild.voiceStates.cache.values()) {
                if (vs.channelId && vs.member && !vs.member.user.bot) {
                    registrarVoz(guild.id, vs.member, vs.channelId).catch(() => {});
                }
            }
        }
    },
};
