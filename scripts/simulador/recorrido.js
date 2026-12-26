// 4A: recorrido de un usuario VIRGEN (nora: sin oro ni mascota), en el orden en que lo haría alguien que solo sabe
// usar un poco Discord: /menu → oro gratis → cofre → su mascota → un juego fácil → menú completo → glosario → /ayuda.
// Pulsa SIEMPRE lo que el bot le ofrece (si un paso no tiene su botón, es un fallo de la guía) y, con
// SIM_TRANSCRIPCION=1, deja cada pantalla al principio de scripts/simulador/transcripcion.txt.
module.exports = async function recorrido({ sim, personas, casino, interaccionBase, opcionesDe, ejecutar, prepararComponente, fallo }) {
    const nora = personas.nora;
    const comando = async (nombre, sub = null) => {
        const i = interaccionBase(sim, { usuario: nora, canal: casino, tipo: 2 });
        i.commandName = nombre; i.commandType = 1; i.isCommand = () => true; i.isChatInputCommand = () => true;
        i.options = opcionesDe([]); i.options._sub = sub; i.options._grupo = null;
        await ejecutar(i, `/${nombre}${sub ? ` ${sub}` : ''} (nora)`);
        return i;
    };
    const etiquetas = (prev) => [...prev._salidas].flatMap((m) => (m.components || []).flatMap((f) => (f.components || []).map((c) => c.label || '')));
    const textos = (prev) => [...prev._salidas].map((m) => [m.content, ...(m.embeds || []).map((e) => `${e.title || ''} ${e.description || ''}`)].join(' ')).join(' ');
    // Busca en lo último que ha salido un botón cuyo id encaje y lo pulsa.
    const pulsar = async (prev, patron, paso, actor = nora) => {
        for (const m of [...prev._salidas].reverse()) {
            for (const fila of m.components || []) {
                for (const c of fila.components || []) {
                    if (c.custom_id && patron.test(c.custom_id) && !c.disabled) {
                        const i = prepararComponente({ c, mensaje: m, actor }, casino);
                        await ejecutar(i, `botón ${c.custom_id}${c.label ? ` («${c.label}»)` : ''} (${actor.username})`);
                        return i;
                    }
                }
            }
        }
        fallo('recorrido virgen', `${paso}: no hay botón ${patron} en la pantalla`);
        return null;
    };
    let i = await comando('menu');
    // Primera pantalla: solo 4 botones de juego + «Más cosas», glosario y ayuda.
    const ids = i._salidas.flatMap((m) => (m.components || []).flatMap((f) => (f.components || []).map((c) => c.custom_id)));
    if (ids.length > 8) fallo('recorrido virgen', `la 1.ª pantalla tiene ${ids.length} botones (meta: 4 + Más cosas)`);
    // 2.7.9: antes del oro del día el cofre es «gratis»: ningún botón puede pedir 🪙 500.
    if (etiquetas(i).some((l) => /🪙\s*500/.test(l))) fallo('recorrido virgen', 'el paso 2 dice «gratis» pero su botón pide 🪙 500');
    i = await pulsar(i, /^menu:hoy:diario:/, '1. oro gratis') || i;
    i = await pulsar(i, /^(pse:tk:cofre_|cof_otro:)/, '2. cofre') || i;
    i = await comando('menu');
    // Con el cofre ya abierto el paso 2 está hecho y su botón ya no ofrece abrir otro de pago.
    if (!/✅\s*\*\*2\./.test(textos(i))) fallo('recorrido virgen', 'tras abrir el cofre el paso 2 no sale ✅');
    if (etiquetas(i).some((l) => /cofre\s*\(🪙|chest\s*\(🪙/i.test(l))) fallo('recorrido virgen', 'tras abrir el cofre el botón sigue pidiendo 🪙');
    i = await pulsar(i, /^menu:z:mascotas:/, '3. mi mascota') || i;
    const ver = await pulsar(i, /^menu:a:mascotas:ver:/, '3b. ver y cuidar');
    if (ver) {
        const comer = await pulsar(ver, /^cmp:comer:/, '3c. dar de comer');
        if (comer && !/ha comido|ñam/i.test(textos(comer))) fallo('recorrido virgen', 'dar de comer no dice qué ha pasado');
    }
    i = await comando('menu');
    const facil = await pulsar(i, /^menu:facil:/, '4. un juego fácil');
    // Una tirada: el resultado (aunque vaya en spoiler) dice claro si ha ganado o no, y qué hacer después.
    if (facil && !/Has ganado|You won|no ha habido suerte|Recuperas|No luck|no has gastado|ni ganas ni pierdes/i.test(textos(facil))) fallo('recorrido virgen', 'la tragaperras no dice si has ganado o perdido');
    i = await comando('menu');
    await pulsar(i, /^menu:glo:/, '5. glosario');
    await comando('start');
    await comando('help');

    // 2.7.26: empezar de cero (⚙️ Ajustes → dos pasos) y deshacerlo; luego el límite de 30 días.
    const ColeccionMascotas = require('../../models/ColeccionMascotas.js');
    const cuantas = async () => ((await ColeccionMascotas.findOne({ guildId: sim.GA.id, userId: nora.id }).lean())?.mascotas || []).length;
    const antes = await cuantas();
    if (!antes) { fallo('reinicio de mascotas', 'nora no tiene mascota para probar el reinicio'); return; }
    // 2.9.5: «Recoger todo» de /mascotas menu (granja y expediciones de una vez): con 6 h de granja sale y recoge.
    await ColeccionMascotas.updateOne({ guildId: sim.GA.id, userId: nora.id }, { $set: { granja: { desde: new Date(Date.now() - 6 * 3600000) } } });
    i = await comando('pets', 'menu');
    const rec = await pulsar(i, /^menu:recm:/, '5b. recoger todo (granja)');
    if (rec && !/granja|farm/i.test(textos(rec))) fallo('recorrido virgen', '«Recoger todo» no dice lo que ha recogido de la granja');
    i = await comando('pets', 'menu');
    i = await pulsar(i, /^rmc:aj:/, '6. ajustes de mascotas');
    i = i && await pulsar(i, /^rmc:p1:/, '6b. empezar de cero');
    if (i && !/No se toca|Not touched/.test(textos(i))) fallo('reinicio de mascotas', 'la confirmación no dice qué se queda');
    i = i && await pulsar(i, /^rmc:si:/, '6c. sí, empezar de cero');
    if (i && await cuantas() !== 0) fallo('reinicio de mascotas', 'tras confirmar sigue teniendo mascotas');
    i = i && await pulsar(i, /^rmc:des:/, '6d. deshacer');
    if (i && await cuantas() !== antes) fallo('reinicio de mascotas', `tras deshacer tiene ${await cuantas()} mascotas (antes ${antes})`);
    i = await comando('pets', 'menu');
    i = await pulsar(i, /^rmc:aj:/, '6e. ajustes otra vez');
    if (i && etiquetas(i).some((l) => /Empezar de cero|Start over/.test(l))) fallo('reinicio de mascotas', 'deja volver a empezar de cero antes de 30 días');

    // El staff a un miembro: /mascotas reiniciar usuario:@nora → ventana con su nombre → «Deshacer».
    const dueno = personas.dueno;
    const miembroNora = sim.GA.members.cache.get(nora.id);
    const adm = interaccionBase(sim, { usuario: dueno, canal: casino, tipo: 2 });
    adm.commandName = 'pets'; adm.commandType = 1; adm.isCommand = () => true; adm.isChatInputCommand = () => true;
    adm.options = opcionesDe([{ name: 'user', type: 6, user: nora, member: miembroNora, value: nora.id }]); adm.options._sub = 'reset';
    await ejecutar(adm, '/pets reset usuario:nora (dueno)');
    let boton = null; let msj = null;
    for (const m of adm._salidas) for (const f of m.components || []) for (const c of f.components || []) if (/^rmc:adm:/.test(c.custom_id || '')) { boton = c; msj = m; }
    if (!boton) { fallo('reinicio de mascotas', 'el staff no ve el botón para reiniciar a otro'); return; }
    const abrir = prepararComponente({ c: boton, mensaje: msj, actor: dueno }, casino);
    await ejecutar(abrir, `botón ${boton.custom_id} (dueno)`);
    if (!abrir._modal) { fallo('reinicio de mascotas', 'no se abre la ventana para escribir su nombre'); return; }
    const enviar = async (texto) => {
        const v = interaccionBase(sim, { usuario: dueno, canal: casino, tipo: 5 });
        v.isModalSubmit = () => true; v.customId = abrir._modal.custom_id; v.message = msj; v.isFromMessage = () => true;
        v.fields = { getTextInputValue: () => texto };
        await ejecutar(v, `ventana ${abrir._modal.custom_id} «${texto}» (dueno)`);
        return v;
    };
    await enviar('otra persona');
    if (await cuantas() !== antes) fallo('reinicio de mascotas', 'con un nombre que no coincide se ha borrado igual');
    const v = await enviar(miembroNora?.displayName || nora.username);
    if (await cuantas() !== 0) fallo('reinicio de mascotas', 'el staff no ha podido reiniciar a nora');
    const desh = await pulsar(v, /^rmc:admd:/, '7. el staff deshace', dueno);
    if (desh && await cuantas() !== antes) fallo('reinicio de mascotas', 'el «Deshacer» del staff no devuelve las mascotas');
};
