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
    const pulsar = async (prev, patron, paso) => {
        for (const m of [...prev._salidas].reverse()) {
            for (const fila of m.components || []) {
                for (const c of fila.components || []) {
                    if (c.custom_id && patron.test(c.custom_id) && !c.disabled) {
                        const i = prepararComponente({ c, mensaje: m, actor: nora }, casino);
                        await ejecutar(i, `botón ${c.custom_id}${c.label ? ` («${c.label}»)` : ''} (nora)`);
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
};
