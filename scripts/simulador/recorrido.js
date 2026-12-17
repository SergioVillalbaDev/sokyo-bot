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
    i = await pulsar(i, /^menu:hoy:diario:/, '1. oro gratis') || i;
    i = await pulsar(i, /^(pse:tk:cofre_|cof_otro:)/, '2. cofre') || i;
    i = await comando('menu');
    i = await pulsar(i, /^menu:z:mascotas:/, '3. mi mascota') || i;
    const ver = await pulsar(i, /^menu:a:mascotas:ver:/, '3b. ver y cuidar');
    if (ver) await pulsar(ver, /^cmp:comer:/, '3c. dar de comer');
    i = await comando('menu');
    await pulsar(i, /^menu:facil:/, '4. un juego fácil');
    i = await comando('menu');
    await pulsar(i, /^menu:glo:/, '5. glosario');
    await comando('start');
    await comando('help');
};
