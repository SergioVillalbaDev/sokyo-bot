// Sistema de niveles / XP — completo y configurable.
// XP por mensaje y por voz, cooldown, exclusiones (canales/roles), dificultad,
// anuncios (canal/DM/off) con mensaje personalizable y recompensas por nivel
// (acumulativas o sustitutivas).
const { AttachmentBuilder } = require('discord.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const TarjetaPersonal = require('../models/TarjetaPersonal.js');
const { generarTarjeta, generarTarjetaAnimada, ESTILOS, fondoEsGif } = require('./rankCard.js');
const { disenoDe, opcionesDeDiseno } = require('./catalogoTarjetas.js');
const { t, resolverIdioma } = require('./i18n.js');

// Opciones de tarjeta personalizada del usuario.
// Los COLORES (acento, fondo, secundario/degradado) se aplican siempre.
// La IMAGEN propia solo se aplica en servidores PREMIUM.
async function opcionesTarjeta(userId, cfg) {
    const tp = await TarjetaPersonal.findOne({ userId });
    if (!tp) return {};
    // Un diseño del catálogo (los que crean los propietarios): se usa como está ahora,
    // con su imagen o GIF aunque el servidor no sea Pro (lo eligen ellos, no el miembro).
    const diseno = tp.preset && !ESTILOS[tp.preset] ? await disenoDe(tp.preset) : null;
    if (diseno) return opcionesDeDiseno(diseno);
    const opc = {
        color: tp.colorAcento || '#5865F2',
        fondoTipo: tp.fondoTipo || 'color',
        fondoColor: tp.fondoColor,
        colorSecundario: tp.colorSecundario,
        preset: tp.preset || null,
        animado: !!tp.animado, // diseño personalizado animado (GIF, solo premium)
    };
    if (tp.fondoTipo === 'imagen') {
        if (cfg?.esPremium) {
            opc.fondoImagen = tp.fondoImagen;
        } else {
            // Sin premium no se usa la imagen: caemos a degradado (o color sólido).
            opc.fondoTipo = tp.colorSecundario ? 'degradado' : 'color';
        }
    }
    return opc;
}

// Núcleo del render: dado un `opc` ya resuelto + si es premium, devuelve
// { buffer, ext } (PNG o GIF) o null. El estilo premium (arte) solo se aplica
// si esPremium; el GIF (estilo animado) cae a PNG si falla.
// `render` = { avatarURL, nombre, nivel, rank, xpActual, xpNecesaria }.
async function construirBuffer(opc, esPremium, render) {
    const estiloId = (esPremium && opc.preset && ESTILOS[opc.preset]) ? opc.preset : null;
    // Animado si: es un estilo de fábrica animado, O un diseño personalizado
    // marcado como animado (ambos casos requieren premium).
    // Un fondo que es un GIF también se mueve (con premium; si no, su primer fotograma).
    const animado = estiloId ? ESTILOS[estiloId].animado : (esPremium && (!!opc.animado || fondoEsGif(opc)));
    let buffer = null;
    let ext = 'png';
    if (animado) {
        buffer = await generarTarjetaAnimada({ ...render, ...opc, estilo: estiloId }).catch(() => null);
        if (buffer) ext = 'gif';
    }
    if (!buffer) buffer = await generarTarjeta({ ...render, ...opc, estilo: estiloId }).catch(() => null);
    return buffer ? { buffer, ext } : null;
}

// Construye el adjunto de la tarjeta (PNG o GIF) ya listo para enviar a Discord.
async function adjuntoTarjeta(userId, cfg, render) {
    const opc = await opcionesTarjeta(userId, cfg);
    // Se cuela el idioma del servidor dentro de `render` para que rankCard.js
    // pueda dibujar los textos fijos de la tarjeta (RANK/NIVEL/XP) en el idioma correcto.
    const r = await construirBuffer(opc, !!cfg?.esPremium, { ...render, idioma: resolverIdioma(cfg) });
    return r ? new AttachmentBuilder(r.buffer, { name: `rank.${r.ext}` }) : null;
}

// XP necesaria para pasar del nivel n al n+1, escalada por la dificultad.
const xpDeNivel = (n, dif = 1) => Math.round((5 * n * n + 50 * n + 100) * (dif || 1));

// Dado el XP total, devuelve { nivel, actual (xp dentro del nivel), necesaria }.
function progreso(xpTotal, dif = 1) {
    let nivel = 0;
    let acum = 0;
    while (nivel < 1000) {
        const need = xpDeNivel(nivel, dif);
        if (xpTotal < acum + need) return { nivel, actual: xpTotal - acum, necesaria: need };
        acum += need;
        nivel++;
    }
    return { nivel, actual: 0, necesaria: xpDeNivel(nivel, dif) };
}

const nivelDeXp = (xpTotal, dif = 1) => progreso(xpTotal, dif).nivel;

// XP total acumulada para alcanzar un nivel (para !setnivel).
function xpTotalParaNivel(nivelObjetivo, dif = 1) {
    let total = 0;
    for (let n = 0; n < nivelObjetivo; n++) total += xpDeNivel(n, dif);
    return total;
}

const tieneRolSinXp = (member, cfg) => (cfg.rolesSinXp || []).some((id) => member.roles.cache.has(id));

// Multiplicador de XP del miembro: el MAYOR entre los roles que tenga (1 si ninguno).
function multiplicadorDe(member, cfg) {
    let mult = 1;
    for (const m of cfg.multiplicadoresRol || []) {
        if (m.rolId && member.roles.cache.has(m.rolId)) mult = Math.max(mult, m.multiplicador || 1);
    }
    return mult;
}

// Núcleo: suma `ganada` XP a un miembro, detecta subida de nivel y actúa.
async function aplicarXp(guild, member, ganada, cfg, canalFallback) {
    const dif = cfg.dificultad || 1;
    // Ventaja de la guardiana del servidor (+5 % / +10 % / +15 % para todos).
    const extraMascota = cfg.mascota?.activo ? require('./mascota.js').bonusXpServidor(guild.id) : 0;
    if (extraMascota > 0) ganada = Math.round(ganada * (1 + extraMascota));
    // Compañero equipado de los cofres (1.16.0): más XP para quien lo lleva.
    const compa = await require('./cofres.js').ventajasUsuario(guild.id, member.id).catch(() => null);
    if (compa?.xp > 0) ganada = Math.round(ganada * (1 + compa.xp));
    // 2.5.1: se SUMA en la base de datos (antes se leía y se escribía el total: la XP de voz y la de un mensaje a la
    // vez se pisaban y se perdía una). xpTemporada: lo mismo, para el ranking de la temporada (utils/temporadas.js).
    const doc = await ActividadUsuario.findOneAndUpdate(
        { guildId: guild.id, userId: member.id },
        // 2.6.5 (CAL-0034): la de temporada solo cuenta con las temporadas encendidas.
        { $inc: { xp: ganada, ...(cfg.temporadas?.activo ? { xpTemporada: ganada } : {}) }, $set: { usuarioTag: member.user.username } },
        { upsert: true, returnDocument: 'after', projection: { xp: 1, nivel: 1 } },
    );
    const xpNueva = doc?.xp || ganada;
    const xpVieja = Math.max(0, xpNueva - ganada);
    const nivelViejo = progreso(xpVieja, dif).nivel;
    const nivelNuevo = progreso(xpNueva, dif).nivel;
    if (doc?.nivel !== nivelNuevo) await ActividadUsuario.updateOne({ guildId: guild.id, userId: member.id, xp: xpNueva }, { $set: { nivel: nivelNuevo } });

    if (nivelNuevo > nivelViejo) {
        // Tarjeta de rango (imagen) si está activada.
        let tarjeta = null;
        if (cfg.tarjetaActiva !== false) {
            const prog = progreso(xpNueva, dif);
            const rank = (await ActividadUsuario.countDocuments({ guildId: guild.id, xp: { $gt: xpNueva } })) + 1;
            tarjeta = await adjuntoTarjeta(member.id, cfg, {
                avatarURL: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
                nombre: member.displayName, nivel: nivelNuevo, rank, xpActual: prog.actual, xpNecesaria: prog.necesaria,
            });
        }
        await anunciar(guild, member, cfg, nivelNuevo, canalFallback, tarjeta).catch(() => {});
        await darRecompensas(guild, member, cfg, nivelNuevo).catch(() => {});
        // Dinámicas · tablón de logros: celebra al primero que alcanza un nivel-hito.
        // Require perezoso para evitar el ciclo niveles <-> dinamicas.
        try { require('./dinamicas.js').comprobarLogroNivel(guild, member, nivelNuevo, cfg, canalFallback).catch(() => {}); } catch (_) { /* opcional */ }
    }
}

// XP por mensaje (respeta cooldown, exclusiones y rango configurable).
async function otorgarXp(message, cfg) {
    if (!cfg?.nivelesActivo) return;
    const member = message.member;
    if (!member) return;
    if (tieneRolSinXp(member, cfg)) return;
    if ((cfg.canalesSinXp || []).includes(message.channel.id)) return;

    const cd = (cfg.xpCooldownSeg ?? 60) * 1000;
    // Puerta atómica: con varios mensajes a la vez (pegar 5 líneas seguidas) solo el primero se lleva la XP.
    const ahora = new Date();
    const filtro = { guildId: message.guild.id, userId: member.id };
    const libre = { $or: [{ ultimoXp: null }, { ultimoXp: { $lt: new Date(ahora.getTime() - cd) } }] };
    let r = await ActividadUsuario.updateOne({ ...filtro, ...libre }, { $set: { ultimoXp: ahora } });
    if (!r.matchedCount) {
        // ¿No tiene documento aún? Se crea; si ya existía (en espera u otro mensaje lo acaba de crear), nada.
        if (await ActividadUsuario.exists(filtro)) return;
        r = await ActividadUsuario.updateOne(filtro, { $setOnInsert: { ultimoXp: ahora } }, { upsert: true }).catch(() => null);
        if (!r?.upsertedCount) return;
    }

    const min = cfg.xpMin ?? 15;
    const max = Math.max(min, cfg.xpMax ?? 25);
    const base = min + Math.floor(Math.random() * (max - min + 1));
    const ganada = Math.round(base * multiplicadorDe(member, cfg));

    await aplicarXp(message.guild, member, ganada, cfg, message.channel);
    sumarAlClan(member, ganada, cfg);
}

// Clanes: lo que se gana hablando (por escrito o en voz) suma para el clan de cada uno.
function sumarAlClan(member, puntos, cfg) {
    if (!cfg?.clanes?.activo) return;
    require('./clanes.js').sumarPuntos(member.guild.id, member.id, puntos).catch(() => {});
}

// XP por estar en voz (la llama un intervalo cada minuto desde ready.js).
async function otorgarXpVoz(member, cfg) {
    if (!cfg?.nivelesActivo || !cfg.xpVozActivo) return;
    if (tieneRolSinXp(member, cfg)) return;
    const canalId = member.voice?.channelId;
    if (!canalId) return;
    if ((cfg.canalesSinXp || []).includes(canalId)) return;
    if (member.guild.afkChannelId && canalId === member.guild.afkChannelId) return; // nada en el canal AFK

    const ganada = Math.round((cfg.xpVozPorMin ?? 5) * multiplicadorDe(member, cfg));
    await aplicarXp(member.guild, member, ganada, cfg, null);
    sumarAlClan(member, ganada, cfg);
}

async function anunciar(guild, member, cfg, nivel, canalFallback, tarjeta) {
    const tipo = cfg.anuncioTipo || 'canal';
    if (tipo === 'off') return;
    const texto = (cfg.mensajeSubida || t(cfg, '🎉 {mention} alcanzó el **nivel {level}**!', '🎉 {mention} reached **level {level}**!'))
        .replace(/{mention}/g, () => `<@${member.id}>`)
        .replace(/{user}/g, () => member.user.username)
        .replace(/{level}/g, () => nivel);

    const payload = { content: texto };
    if (tarjeta) payload.files = [tarjeta];

    if (tipo === 'dm') {
        // Quien apagó las subidas de nivel en /preferencias no recibe el privado.
        const { quiereDM } = require('./preferencias.js');
        if (await quiereDM(member.id, 'niveles')) await member.send(payload).catch(() => {});
        return;
    }
    const canal = cfg.canalNivelesId ? guild.channels.cache.get(cfg.canalNivelesId) : canalFallback;
    if (canal) await canal.send(payload).catch(() => {});
}

async function darRecompensas(guild, member, cfg, nivel) {
    const recompensas = cfg.recompensasNivel || [];
    const ganables = recompensas.filter((r) => r.rolId && r.nivel <= nivel);

    if (cfg.recompensaAcumulativa !== false) {
        // Acumulativo: añade todos los roles cuyo nivel ya alcanzó.
        for (const r of ganables) {
            const rol = guild.roles.cache.get(r.rolId);
            if (rol && rol.editable && !member.roles.cache.has(r.rolId)) await member.roles.add(rol).catch(() => {});
        }
    } else {
        // Sustitutivo: deja solo el rol del nivel más alto y quita los demás de recompensa.
        const objetivo = [...ganables].sort((a, b) => b.nivel - a.nivel)[0];
        for (const r of recompensas) {
            const rol = guild.roles.cache.get(r.rolId);
            if (!rol || !rol.editable) continue;
            if (objetivo && r.rolId === objetivo.rolId) {
                if (!member.roles.cache.has(r.rolId)) await member.roles.add(rol).catch(() => {});
            } else if (member.roles.cache.has(r.rolId)) {
                await member.roles.remove(rol).catch(() => {});
            }
        }
    }
}

module.exports = { otorgarXp, otorgarXpVoz, aplicarXp, progreso, nivelDeXp, xpDeNivel, xpTotalParaNivel, opcionesTarjeta, adjuntoTarjeta, construirBuffer };
