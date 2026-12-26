// Privado de cada versión nueva SOLO para los propietarios del bot (utils/propietarios.js), nunca para el
// servidor: lo que ha cambiado y «Qué probar» (utils/novedades.js). Sale una sola vez por versión y persona.
// Por eso el aviso «Bot actualizado» (utils/anuncioActualizacion.js) no les manda el suyo por privado.
const { ActionRowBuilder } = require('discord.js');
const AvisoEnviado = require('../models/AvisoEnviado.js');
const { version: VERSION } = require('../package.json');
const { OWNER_IDS } = require('./propietarios.js');
const { esperarMongo } = require('./config.js');
const { quiereDM } = require('./preferencias.js');
const { partesPrivado } = require('./novedades.js');

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const idAviso = (version, userId) => `version-${version}:${userId}`;

// true solo la primera vez. Se marca ANTES de enviar: si el bot se reinicia a mitad, nadie lo recibe dos veces.
async function marcar(id) {
    try {
        await AvisoEnviado.create({ _id: id });
        return true;
    } catch (error) {
        if (error.code === 11000) return false;
        throw error;
    }
}

async function enviarAvisoPruebas(client, { pausaMs = 1200, version = VERSION } = {}) {
    await esperarMongo();
    const partes = partesPrivado(version);
    // Debajo del privado, el botón para dejar de recibirlos (o elegir cuáles), como en el aviso general.
    const { botonPreferencias } = require('./preferenciasDiscord.js');
    const fila = new ActionRowBuilder().addComponents(botonPreferencias('es'));

    let enviados = 0;
    for (const userId of OWNER_IDS) {
        const id = idAviso(version, userId);
        let marcado = false;
        let entregadas = 0;
        try {
            if (!(await quiereDM(userId, 'anuncios'))) continue;
            marcado = await marcar(id);
            if (!marcado) continue;
            const usuario = await client.users.fetch(userId);
            for (const [i, parte] of partes.entries()) {
                await usuario.send({ content: parte, allowedMentions: { parse: [] }, ...(i === partes.length - 1 ? { components: [fila] } : {}) });
                entregadas++;
                if (pausaMs) await esperar(pausaMs);
            }
            enviados++;
        } catch (error) {
            console.warn(`📋 No se pudo mandar el privado de la v${version} a ${userId}${error.code === 50007 ? ' (privados cerrados)' : ''}: ${error.message}`);
            // Si no le ha llegado nada, se quita la marca y se reintenta en el siguiente arranque.
            if (marcado && !entregadas) {
                await AvisoEnviado.deleteOne({ _id: id }).catch((e) => console.warn(`📋 No se pudo quitar la marca ${id}: ${e.message}`));
            }
        }
    }
    if (enviados) console.log(`📋 Privado de la v${version} (novedades y qué probar) enviado a ${enviados} de ${OWNER_IDS.size} propietarios.`);
    return { enviados };
}

module.exports = { enviarAvisoPruebas, idAviso };
