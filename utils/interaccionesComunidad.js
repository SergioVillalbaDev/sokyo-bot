// Botones, menús y ventanas de las funciones de la 1.9.0: buscar grupo, confesiones,
// solicitudes, la ayuda antes de abrir un ticket y los tickets por privado.
// manejar() devuelve true si la interacción era suya.
async function manejar(interaction, client) {
    const id = interaction.customId || '';
    if (!id) return false;
    try {
        if (interaction.isButton() && /^grp_(unir|salir|cerrar|editar|reabrir):/.test(id)) {
            await require('./grupos.js').manejarBoton(interaction, client);
            return true;
        }
        if (interaction.isModalSubmit() && id.startsWith('grp_ventana:')) {
            await require('./grupos.js').manejarVentana(interaction);
            return true;
        }
        if (interaction.isButton() && id.startsWith('conf_rep:')) {
            await require('./confesiones.js').avisarEquipo(interaction, client);
            return true;
        }
        if ((interaction.isButton() && id === 'conf_editar') || (interaction.isModalSubmit() && id === 'conf_modal')) {
            await require('./confesiones.js').manejarVentana(interaction);
            return true;
        }
        if (interaction.isButton() && /^conf_(ok|no):/.test(id)) {
            await require('./confesiones.js').manejarBoton(interaction, client);
            return true;
        }
        if ((interaction.isButton() || interaction.isModalSubmit()) && /^sol_(abrir|modal|ok|no|nomodal):/.test(id)) {
            await require('./solicitudes.js').manejarBoton(interaction, client);
            return true;
        }
        // 1.14.0: mascota (votación del huevo, juego), bromas (devolver, escudo) y Liga (animar).
        if (id.startsWith('mas_')) return await require('./mascota.js').manejar(interaction, client);
        if (id.startsWith('brm_')) return await require('./bromas.js').manejar(interaction, client);
        // 1.16.0: casino y cofres de mascotas.
        if (id.startsWith('cas_')) return await require('./casino.js').manejar(interaction, client);
        if (id.startsWith('cof_')) return await require('./cofres.js').manejar(interaction, client);
        // 1.20.0: compañeros tipo tamagotchi (/mascotas ver).
        if (id.startsWith('cmp')) return await require('./compis.js').manejar(interaction, client);
        // 1.24.0: cartas de anime (sobres, álbum).
        if (id.startsWith('crt_')) return await require('./cartas.js').manejar(interaction, client);
        // 1.32.0: combates (retos, rondas, torre, jefe semanal).
        if (id.startsWith('cbt_')) return await require('./combate.js').manejar(interaction, client);
        if (id.startsWith('menu:')) return await require('./menu.js').manejar(interaction, client);
        // 2.7.26: empezar de cero con las mascotas (y deshacerlo).
        if (id.startsWith('rmc:')) return await require('./reinicioMascotas.js').manejar(interaction, client);
        if (id.startsWith('cfg:')) return await require('./configurar.js').manejar(interaction, client);
        if (id.startsWith('ayu_no')) return await require('./navegacion.js').manejarNoEntiendo(interaction, client);
        if (id.startsWith('casa_')) return await require('./casa.js').manejar(interaction, client);
        if (id.startsWith('expg_')) return await require('./expedicionGrupo.js').manejar(interaction, client);
        if (id.startsWith('grd_')) return await require('./guarderia.js').manejar(interaction, client);
        if (id.startsWith('pkr_')) return await require('./poker.js').manejar(interaction, client);
        if (id.startsWith('mkt_')) return await require('./mercado.js').manejar(interaction, client);
        if (interaction.isButton() && id === 'eco_diario') { // 2.8.3: la recompensa diaria desde un botón (sin oro en el casino)
            const cfg = await require('./config.js').getConfigCached(interaction.guildId).catch(() => null);
            await require('../slash/daily.js').execute(interaction, client, cfg);
            return true;
        }
        if (id.startsWith('cln_')) return await require('./clanesBotones.js').manejar(interaction, client); // 2.8.3
        if (id.startsWith('cump_')) return await require('./cumpleanos.js').manejarBoton(interaction); // 2.9.4
        // 1.28.0: granja y álbum de mascotas.
        if (id.startsWith('grj:')) return await require('./granja.js').manejar(interaction, client);
        // 1.29.0: pase de temporada, logros y la guía para empezar.
        if (id.startsWith('pse:')) return await require('./pase.js').manejar(interaction, client);
        if (id.startsWith('emp:')) return await require('./empezar.js').manejar(interaction, client);
        if (interaction.isButton() && id.startsWith('liga_tac:')) { await require('./liga.js').votarTactica(interaction); return true; }
        if (interaction.isButton() && id.startsWith('liga_animar:')) { await require('./liga.js').animar(interaction); return true; }
        if (interaction.isButton() && /^tkayuda_(si|no):/.test(id)) {
            await manejarAyudaPrevia(interaction, client);
            return true;
        }
        if ((interaction.isButton() && (id.startsWith('tkpriv_abrir:') || id === 'tkpriv_cancelar')) || (interaction.isStringSelectMenu() && id === 'tkpriv_srv')) {
            await require('./ticketsPrivado.js').manejarInteraccion(interaction, client);
            return true;
        }
    } catch (e) {
        console.error(`Interacción ${id}:`, e);
        await require('./erroresDiscord.js').responderError(interaction, e, interaction.locale?.startsWith('es') ? 'es' : 'en');
        return true;
    }
    return false;
}

// «¿Esto resuelve tu duda?» → Sí (no se abre) o No (se abre el ticket como siempre).
async function manejarAyudaPrevia(interaction, client) {
    const ayuda = require('./ayudaPrevia.js');
    const { t } = require('./i18n.js');
    const { getConfigCached } = require('./config.js');
    const cfg = await getConfigCached(interaction.guildId).catch(() => null);
    const [accion, clave] = interaction.customId.split(':');
    const datos = ayuda.tomarPendiente(clave, interaction.user.id);
    if (!datos) {
        return interaction.update({ content: t(cfg, '⌛ Esto ha caducado. Si aún lo necesitas, vuelve a pulsar «Abrir ticket».', '⌛ This has expired. If you still need it, press “Open a ticket” again.'), embeds: [], components: [] });
    }
    if (accion === 'tkayuda_si') {
        await ayuda.marcarResuelta(interaction.guildId);
        return interaction.update({ content: t(cfg, 'Gracias. Si necesitas algo más, escribe aquí.', 'Thanks. If you need anything else, write here.'), embeds: [], components: [] });
    }
    await interaction.update({ content: t(cfg, '⏳ Procesando tu solicitud y creando el canal...', '⏳ Processing your request and creating the channel...'), embeds: [], components: [] });
    const { abrirTicketFormulario } = require('../events/interactionCreate.js');
    return abrirTicketFormulario(interaction, client, datos);
}

module.exports = { manejar };
