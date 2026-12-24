// Programador de tareas: un único barrido periódico que publica los anuncios
// programados y envía los recordatorios que ya han vencido. Mismo patrón que
// utils/autoClose.js (un setInterval que consulta la BD).
const path = require('path');
const AnuncioProgramado = require('../models/AnuncioProgramado.js');
const Recordatorio = require('../models/Recordatorio.js');
const { construirMensaje } = require('./embeds.js');
const { barrerPremiumCaducado } = require('./billing.js');
const EstadisticaDiaria = require('../models/EstadisticaDiaria.js');
const RegistroMensaje = require('../models/RegistroMensaje.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const Log = require('../models/Log.js');
const Ticket = require('../models/Ticket.js');
const Sancion = require('../models/Sancion.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const { enviarResumen } = require('./resumenDiario.js');
const { barrerComunidad } = require('./comunidad.js');
const { barrerDinamicas } = require('./dinamicas.js');
const { barrerInvitaciones } = require('./invitaciones.js');
const { barrerBumps } = require('./bump.js');
const { revisarDirectos } = require('./directos.js');
const { t } = require('./i18n.js');

// Carpeta de imágenes subidas (para adjuntar embeds con imagen propia).
const UPLOADS_DIR = path.join(__dirname, '..', 'api', 'uploads');

// Calcula el siguiente envío de un anuncio recurrente a partir de una fecha.
// Mensual avanza por CALENDARIO (no 30 días fijos): respeta el día del mes.
// 2.5.2: un día que el mes no tiene (31 en abril, 30 en febrero) cae en el último del mes, y el mes siguiente vuelve
// al día elegido (`dia`). Antes, el 31 de enero pasaba al 3 de marzo y se quedaba en el día 3 para siempre.
function proximaFecha(desde, repetir, dia = null) {
    const d = new Date(desde);
    if (repetir === 'diario') d.setUTCDate(d.getUTCDate() + 1);
    else if (repetir === 'semanal') d.setUTCDate(d.getUTCDate() + 7);
    else if (repetir === 'mensual') {
        const quiere = dia || d.getUTCDate();
        const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0)).getUTCDate();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() + 1);
        d.setUTCDate(Math.min(quiere, ultimo));
    } else return null;
    return d;
}

// Por qué no ha salido un anuncio, en una palabra que el panel explica (dashboard.anuncios_v.fallos.*).
function motivoFalloAnuncio(e) {
    if (e && (e.code === 50013 || e.code === 50001)) return 'permisos';
    if (e && (e.code === 50035 || e.code === 50006 || e.code === 40005)) return 'contenido';
    if (e && e.code === 10003) return 'canal';
    return 'otro';
}

// Minutos de espera de cada reintento de un anuncio único que falla por algo pasajero (CAL-0144).
const REINTENTOS_ANUNCIO = [5, 15];

// Publica los anuncios cuya fecha ya llegó. Reprograma los recurrentes.
async function enviarAnunciosPendientes(client) {
    const ahora = new Date();
    const pendientes = await AnuncioProgramado.find({ enviado: false, fallido: { $ne: true }, fechaEnvio: { $lte: ahora } });
    for (const a of pendientes) {
        if (!require('./funciones.js').activa('anuncios', a.guildId)) continue; // en pausa por los propietarios: sale al volver
        // CAL-0047: antes un fallo se marcaba igual como enviado y nadie se enteraba. Ahora se apunta el motivo.
        let error = null;
        try {
            const canal = await client.channels.fetch(a.canalId).catch(() => null);
            if (!canal || !canal.isTextBased()) error = 'canal';
            else {
                const cfg = await ServidorConfig.findOne({ guildId: a.guildId }).lean().catch(() => null);
                const payload = construirMensaje(a.contenido, a.embed, UPLOADS_DIR, cfg);
                if (payload.content || payload.embeds) await canal.send(payload);
                else error = 'vacio';
            }
        } catch (e) {
            error = motivoFalloAnuncio(e);
            console.error('Error enviando anuncio programado:', e.message);
        }
        if (error) { a.error = error; a.errorFecha = new Date(); } else { a.ultimoEnvio = new Date(); a.error = null; }
        // Recurrente: avanza la fecha al próximo turno (saltando los perdidos). Si no, enviado o fallido.
        if (['diario', 'semanal', 'mensual'].includes(a.repetir)) {
            if (a.repetir === 'mensual' && !a.diaMes) a.diaMes = new Date(a.fechaEnvio).getUTCDate();
            let next = proximaFecha(a.fechaEnvio, a.repetir, a.diaMes);
            while (next && next.getTime() <= Date.now()) next = proximaFecha(next, a.repetir, a.diaMes);
            a.fechaEnvio = next;
        } else if (error === 'otro' && (a.intentos || 0) < REINTENTOS_ANUNCIO.length) {
            // CAL-0144: un fallo pasajero (Discord da 500, se corta la red) se reintenta a los 5 y a los 15 min antes de
            // darlo por fallido. Los demás motivos (permisos, canal, contenido) no se arreglan solos: fallido al momento.
            a.fechaEnvio = new Date(Date.now() + REINTENTOS_ANUNCIO[a.intentos || 0] * 60000);
            a.intentos = (a.intentos || 0) + 1;
        } else if (error) {
            a.fallido = true;
        } else {
            a.enviado = true;
        }
        await a.save().catch(() => {});
    }
}

// Avisa de los recordatorios vencidos (en el canal, o por MD si se pidió así o el
// canal ya no existe), con botones para posponerlo.
async function enviarRecordatoriosPendientes(client) {
    const { filaPosponer } = require('./recordatorios.js');
    const { idiomaMiembro } = require('./preferencias.js');
    const ahora = new Date();
    const pendientes = await Recordatorio.find({ avisado: false, fechaAviso: { $lte: ahora } });
    for (const r of pendientes) {
        if (!require('./funciones.js').activa('recordatorios', r.guildId)) continue; // en pausa por los propietarios: avisa al volver
        try {
            const cfg = r.guildId ? await ServidorConfig.findOne({ guildId: r.guildId }).lean().catch(() => null) : null;
            const idioma = await idiomaMiembro(r.userId, { cfg });
            const canal = r.porMD ? null : await client.channels.fetch(r.canalId).catch(() => null);
            const texto = t(idioma,
                `⏰ <@${r.userId}>, recordatorio: ${r.mensaje || '(sin texto)'}`,
                `⏰ <@${r.userId}>, reminder: ${r.mensaje || '(no text)'}`);
            const components = [filaPosponer(r._id, idioma)];
            let enviado = false;
            if (canal && canal.isTextBased()) {
                enviado = !!(await canal.send({ content: texto.slice(0, 2000), allowedMentions: { users: [r.userId] }, components }).catch(() => null));
            }
            if (!enviado) {
                const user = await client.users.fetch(r.userId).catch(() => null);
                if (user) await user.send({ content: t(idioma, `⏰ Recordatorio: ${r.mensaje || '(sin texto)'}`, `⏰ Reminder: ${r.mensaje || '(no text)'}`).slice(0, 2000), components }).catch(() => {});
            }
        } catch (e) {
            console.error('Error enviando recordatorio:', e.message);
        }
        r.avisado = true;
        await r.save().catch(() => {});
    }
}

// Guarda/actualiza la foto diaria de cada servidor (upsert por día). Construye
// el histórico que la analítica usa para el crecimiento de miembros.
async function snapshotDiario(client) {
    const ahora = new Date();
    const inicioDia = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()));
    const dia = inicioDia.toISOString().slice(0, 10);
    for (const [, guild] of client.guilds.cache) {
        try {
            const gid = guild.id;
            const [mensajes, entradas, salidas, ticketsAbiertos, ticketsCerrados, sanciones, activos] = await Promise.all([
                RegistroMensaje.countDocuments({ guildId: gid, fecha: { $gte: inicioDia } }),
                Log.countDocuments({ guildId: gid, categoria: 'Entradas', fecha: { $gte: inicioDia } }),
                Log.countDocuments({ guildId: gid, categoria: 'Salidas', fecha: { $gte: inicioDia } }),
                Ticket.countDocuments({ guildId: gid, fechaCreacion: { $gte: inicioDia } }),
                Ticket.countDocuments({ guildId: gid, fechaCierre: { $gte: inicioDia } }),
                Sancion.countDocuments({ guildId: gid, fecha: { $gte: inicioDia } }),
                ActividadUsuario.countDocuments({ guildId: gid, ultimoMensajeFecha: { $gte: inicioDia } }),
            ]);
            await EstadisticaDiaria.findOneAndUpdate(
                { guildId: gid, dia },
                { $set: { fecha: ahora, miembros: guild.memberCount || 0, mensajes, entradas, salidas, ticketsAbiertos, ticketsCerrados, sanciones, activos } },
                { upsert: true },
            );
        } catch (e) { console.error(`Snapshot de ${guild.id}:`, e.message); }
    }
}

// Envuelve un tick para que no se solape consigo mismo: si la pasada anterior
// sigue en marcha (DB lenta, muchos servidores...) cuando toca la siguiente,
// esta se salta en vez de arrancar en paralelo y duplicar envíos.
function conGuardiaDeReentrancia(nombre, fn) {
    let ejecutando = false;
    return async () => {
        if (ejecutando) { console.warn(`⏱️ Programador (${nombre}): la pasada anterior seguía en marcha, se salta esta.`); return; }
        ejecutando = true;
        try { await fn(); } finally { ejecutando = false; }
    };
}

// Arranca el barrido: primera pasada a los 15s, luego cada `intervaloMs` (30s).
function iniciarProgramador(client, intervaloMs = 30 * 1000) {
    const tick = conGuardiaDeReentrancia('principal', async () => {
        try { await enviarAnunciosPendientes(client); } catch (e) { console.error('Programador (anuncios):', e.message); }
        try { await enviarRecordatoriosPendientes(client); } catch (e) { console.error('Programador (recordatorios):', e.message); }
        try { await barrerComunidad(client); } catch (e) { console.error('Programador (comunidad):', e.message); }
        try { await barrerDinamicas(client); } catch (e) { console.error('Programador (dinámicas):', e.message); }
        try { await barrerInvitaciones(client); } catch (e) { console.error('Programador (invitaciones):', e.message); }
        try { await barrerBumps(client); } catch (e) { console.error('Programador (bump):', e.message); }
        try { await require('./avisosTicket.js').avisarSinRespuesta(client); } catch (e) { console.error('Programador (tickets sin respuesta):', e.message); }
        try { await require('./cumpleanos.js').barrerCumpleanos(client); } catch (e) { console.error('Programador (cumpleaños):', e.message); }
        try { await require('./clanes.js').barrerClanes(client); } catch (e) { console.error('Programador (clanes):', e.message); }
        try { await require('./grupos.js').barrerGrupos(client); } catch (e) { console.error('Programador (grupos):', e.message); }
        try { await require('./bromas.js').barrerBromas(client); } catch (e) { console.error('Programador (bromas):', e.message); }
        try { require('./casino.js').barrerPartidas(client); } catch (e) { console.error('Programador (casino):', e.message); }
        try { require('./combate.js').barrer(); } catch (e) { console.error('Programador (combates):', e.message); }
        try { await require('./casinoExtra.js').barrerLoteria(client); } catch (e) { console.error('Programador (lotería):', e.message); }
        try { await require('./mercado.js').barrerMercado(); } catch (e) { console.error('Programador (mercado):', e.message); }
    });
    setTimeout(tick, 15 * 1000);
    setInterval(tick, intervaloMs);

    // Crecimiento: avisos de directos (Twitch, Kick) y publicaciones (YouTube, Reddit, RSS), cada 2 min.
    const tickDirectos = conGuardiaDeReentrancia('directos', async () => {
        try { await revisarDirectos(client); } catch (e) { console.error('Programador (directos):', e.message); }
    });
    setTimeout(tickDirectos, 40 * 1000);
    setInterval(tickDirectos, 2 * 60 * 1000);

    // Canales con contadores («👥 Miembros: 1.234»): cada 10 minutos, que es lo que
    // deja Discord (2 cambios de nombre cada 10 minutos por canal).
    const tickContadores = conGuardiaDeReentrancia('contadores', async () => {
        try { await require('./contadoresCanal.js').barrerContadores(client); } catch (e) { console.error('Programador (contadores):', e.message); }
    });
    setTimeout(tickContadores, 50 * 1000);
    setInterval(tickContadores, 10 * 60 * 1000 + 15 * 1000);

    // Crecimiento 1.10.0, cada 5 min y aparte del barrido principal (que ya va cargado):
    // temporadas, Red Sokyo, referidos (se resuelven cada hora) y premio por asistir a eventos.
    const tickCrecimiento = conGuardiaDeReentrancia('crecimiento', async () => {
        try { await require('./temporadas.js').barrerTemporadas(client); } catch (e) { console.error('Programador (temporadas):', e.message); }
        try { await require('./redSokyo.js').barrerRed(client); } catch (e) { console.error('Programador (Red Sokyo):', e.message); }
        try { await require('./referidos.js').barrerReferidos(client); } catch (e) { console.error('Programador (referidos):', e.message); }
        try { await require('./eventosDiscord.js').premiarAsistencia(client); } catch (e) { console.error('Programador (premio eventos):', e.message); }
        try { await require('./votos.js').avisarRecordatorios(client); } catch (e) { console.error('Programador (recordar votar):', e.message); }
        try { await require('./accesoPanel.js').barrerConcesiones(client); } catch (e) { console.error('Programador (accesos caducados):', e.message); }
        // 1.14.0: guardiana del servidor y Liga Sokyo (cierre del mes y combates).
        try { await require('./mascota.js').barrerMascotas(client); } catch (e) { console.error('Programador (mascota):', e.message); }
        try { await require('./liga.js').barrerLiga(client); } catch (e) { console.error('Programador (Liga):', e.message); }
        try { await require('./jefe.js').barrerJefes(client); } catch (e) { console.error('Programador (jefe semanal):', e.message); }
        try { await require('./comandosServidor.js').reintentar(client); } catch (e) { console.error('Programador (comandos):', e.message); }
        try { await require('./resumenJugador.js').pasada(client); } catch (e) { console.error('Programador (resumen del jugador):', e.message); }
        // 2.5.5: copias de imágenes borradas caducadas o por encima del tope (una vez por hora).
        try { await require('./imagenesBorradas.js').limpiar(); } catch (e) { console.error('Programador (imágenes borradas):', e.message); }
    });
    setTimeout(tickCrecimiento, 70 * 1000);
    setInterval(tickCrecimiento, 5 * 60 * 1000);

    // top.gg: número de servidores en la ficha del bot (solo con TOPGG_TOKEN), cada 30 min.
    const tickTopgg = conGuardiaDeReentrancia('topgg', async () => {
        try { await require('./votos.js').publicarEstadisticas(client); } catch (e) { console.error('Programador (top.gg):', e.message); }
    });
    setTimeout(tickTopgg, 90 * 1000);
    setInterval(tickTopgg, 30 * 60 * 1000);

    // Lobby del casino (1.23.0): bote, premios gordos y ranking al día cada 5 min.
    let lobbyEnCurso = false;
    setInterval(async () => {
        if (lobbyEnCurso) return;
        lobbyEnCurso = true;
        try { await require('./casinoLobby.js').refrescar(client); } catch (e) { console.error('Programador (lobby del casino):', e.message); }
        lobbyEnCurso = false;
    }, 5 * 60 * 1000 + 30 * 1000);

    // Red de seguridad: devuelve a Free los servidores con premium caducado (cada hora).
    const tickPremium = conGuardiaDeReentrancia('premium', async () => {
        try {
            const n = await barrerPremiumCaducado(client);
            if (n) console.log(`⏳ Premium caducado en ${n} servidor(es) -> Free.`);
        } catch (e) { console.error('Barrido de premium:', e.message); }
    });
    setTimeout(tickPremium, 20 * 1000);
    setInterval(tickPremium, 60 * 60 * 1000);

    // 2.4.0: el perfil del bot vuelve al de Sokyo en los servidores que ya no son Pro (cada hora),
    // y la copia de seguridad de la base de datos una vez al día (mira cada hora si toca).
    const tickPerfilYCopia = conGuardiaDeReentrancia('perfil-copia', async () => {
        try { const n = await require('./perfilBot.js').quitarSinPro(client); if (n) console.log(`🎨 Perfil del bot devuelto al de Sokyo en ${n} servidor(es) sin Pro.`); } catch (e) { console.error('Perfil del bot:', e.message); }
        try { await require('./copiaAuto.js').hacerCopia(); } catch (e) { console.error('Copia automática:', e.message); }
    });
    setTimeout(tickPerfilYCopia, 10 * 60 * 1000);
    setInterval(tickPerfilYCopia, 60 * 60 * 1000);

    // Foto diaria de cada servidor: primera a los 30s, luego cada 6h (upsert por día).
    const tickSnapshot = conGuardiaDeReentrancia('snapshot', async () => {
        try { await snapshotDiario(client); } catch (e) { console.error('Snapshot diario:', e.message); }
    });
    setTimeout(tickSnapshot, 30 * 1000);
    setInterval(tickSnapshot, 6 * 60 * 60 * 1000);

    // Briefing diario: cada 30 min mira qué servidores tienen el resumen activo,
    // ha llegado su hora (UTC) y no se ha enviado hoy.
    const tickResumen = conGuardiaDeReentrancia('resumen', async () => {
        try {
            const hoy = new Date().toISOString().slice(0, 10);
            const horaAhora = new Date().getUTCHours();
            const configs = await ServidorConfig.find({ 'resumenDiario.activo': true }).select('guildId resumenDiario');
            for (const cfg of configs) {
                const rd = cfg.resumenDiario || {};
                if (rd.lastDia === hoy) continue;            // ya enviado hoy
                if (horaAhora < (rd.hora || 9)) continue;     // aún no es su hora
                try { await enviarResumen(client, cfg.guildId, {}); }
                catch (e) { console.error(`Resumen diario ${cfg.guildId}:`, e.message); }
            }
        } catch (e) { console.error('Barrido de resúmenes:', e.message); }
    });
    setTimeout(tickResumen, 45 * 1000);
    setInterval(tickResumen, 30 * 60 * 1000);
}

module.exports = { proximaFecha, iniciarProgramador, enviarAnunciosPendientes, enviarRecordatoriosPendientes, motivoFalloAnuncio, REINTENTOS_ANUNCIO };
