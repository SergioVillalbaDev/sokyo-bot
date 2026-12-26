// Lista de lo que falta probar en Discord de verdad: se manda por privado SOLO a los
// propietarios del bot (utils/propietarios.js), nunca al servidor. Sale una sola vez por
// ID_AVISO; para mandar otra lista, cambia el texto y el ID_AVISO. Solo en español.
const AvisoEnviado = require('../models/AvisoEnviado.js');
const { OWNER_IDS } = require('./propietarios.js');
const { esperarMongo } = require('./config.js');
const { quiereDM } = require('./preferencias.js');

const ID_AVISO = 'pruebas-2.9.13';

const PARTES = [
    `**Lista de pruebas de Sokyo**
Esto es lo que falta probar en Discord de verdad. Ve punto por punto y, si algo falla o no se entiende, haz una captura y mándala.

**1. Comandos**
Escribe «/» en un canal: tienen que salir los comandos de Sokyo. Prueba /menu, /ayuda (y su buscador) y /configurar.

**2. Verificación**
Con una cuenta nueva o un amigo, pulsa «Verificarme» en el panel de verificación: tiene que darle el rol. Si en el panel falta el rol, el botón «Publicar panel» sale gris y dice qué falta.

**3. Música**
Entra en un canal de voz y usa /play con una canción: tiene que sonar. Después prueba /play SIN estar en voz, entra al canal y pulsa «Ya estoy dentro». En /cola prueba quitar y subir canciones.

**4. Presentación del bot**
Publica la presentación en #presentación desde el panel o con /ayuda publicar. Comprueba que cada persona ve sus respuestas solo para ella.`,
    `**5. Dar o quitar oro**
En el panel, Juegos y economía, «Dar o quitar oro»: dale oro a alguien y comprueba que le llega el aviso por privado y que sale en el canal de registros.

**6. Panel en el móvil**
Deja el panel abierto un rato: no debe cerrarse la sesión. Para abrir el menú, desliza a la derecha empezando un poco hacia dentro de la pantalla (no desde el mismo borde), o pulsa ☰.

**7. Canales**
Mueve varios canales a la vez y guarda: tienen que quedarse donde los pusiste. Prueba también copiar permisos de un canal a varios.

**8. Mensajes borrados**
Borra un mensaje de otra persona: en el registro tiene que salir quién lo escribió y quién lo borró. Prueba /limpiar y, con clic derecho en un mensaje, Apps, «Borrar desde aquí hacia abajo».

**9. Mascotas**
/mascotas menu, Ajustes, «Empezar de cero…», y luego deshazlo. Prueba también «Recoger todo».`,
    `**10. Sin oro**
Con poco oro, abre un cofre o un sobre: tiene que decir cuánto falta y dar un botón para conseguirlo. Usa /diario dos veces: la segunda te ofrece «Recordármelo».

**11. Cartas y mercado**
Vende una carta con el botón «Vender» y prueba a intercambiar una.

**12. Tickets**
Abre un ticket: el bot te dice qué escribir y cuánto suele tardar el equipo. Responde desde la tarjeta del panel.

**13. Interruptores (solo dueños)**
/propietario funciones: pausa «Bromas», comprueba que sale el aviso de mantenimiento y vuelve a activarla.

**14. Pagos (solo dueños)**
En Stripe, comprueba que existen los precios de Pro, el mensual y el anual.

Cuando termines, manda las capturas de lo que haya fallado y lo arreglamos.`,
];

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// true solo la primera vez. Se marca ANTES de enviar: si el bot se reinicia a mitad, nadie la recibe dos veces.
async function marcar(id) {
    try {
        await AvisoEnviado.create({ _id: id });
        return true;
    } catch (error) {
        if (error.code === 11000) return false;
        throw error;
    }
}

async function enviarAvisoPruebas(client, { pausaMs = 1200 } = {}) {
    await esperarMongo();
    if (!(await marcar(ID_AVISO))) return null;

    let enviados = 0;
    let entregadas = 0;
    for (const id of OWNER_IDS) {
        try {
            if (!(await quiereDM(id, 'anuncios'))) continue;
            const usuario = await client.users.fetch(id);
            for (const parte of PARTES) {
                await usuario.send({ content: parte, allowedMentions: { parse: [] } });
                entregadas++;
                if (pausaMs) await esperar(pausaMs);
            }
            enviados++;
        } catch (error) {
            console.warn(`📋 No se pudo mandar la lista de pruebas a ${id} (¿privados cerrados?): ${error.message}`);
        }
    }
    // Si no ha llegado nada a nadie, se quita la marca y se reintenta en el siguiente arranque.
    if (!entregadas) await AvisoEnviado.deleteOne({ _id: ID_AVISO });
    console.log(`📋 Lista de pruebas (${ID_AVISO}) enviada a ${enviados} de ${OWNER_IDS.size} propietarios.`);
    return { enviados };
}

module.exports = { enviarAvisoPruebas, ID_AVISO, PARTES };
