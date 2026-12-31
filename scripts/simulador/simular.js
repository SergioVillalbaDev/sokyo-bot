// 🤖 Simulador de Discord (2.0.1): prueba el bot entero sin Discord.
//   docker run -d --name mongo7 -p 27017:27017 mirror.gcr.io/library/mongo:7 --replSet rs0
//   docker exec mongo7 mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
//   node scripts/simulador/simular.js            (informe en scripts/simulador/informe.txt, fuera de git)
// 1) Monta un servidor con la configuración rápida del propio bot (todos los módulos) y la tienda.
// 2) Lanza CADA comando que vería ese servidor (utils/comandosServidor.comandosPara) con sus opciones,
//    pasando por events/interactionCreate.js como en Discord.
// 3) Cada respuesta se valida con los límites de Discord (scripts/simulador/validar.js) y se pulsan, en
//    cadena, los botones, menús y ventanas que salen.
// Las interacciones siguen las reglas de discord.js: responder dos veces, editar sin responder o tardar
// más de 3 s en contestar se apuntan como fallos. También los console.error y los «Algo ha ido mal».
const path = require('path');
const fs = require('fs');
const RAIZ = path.join(__dirname, '..', '..');
process.chdir(RAIZ);
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'https://dashboard.sokyo.studio';
process.env.TOPGG_WEBHOOK_AUTH = process.env.TOPGG_WEBHOOK_AUTH || 'x';
const mongoose = require('mongoose');
const { PermissionsBitField } = require('discord.js');
const { crearCliente, normalizar, crearMensaje, nuevoId } = require('./discordFalso.js');
const { validarMensaje, validarModal } = require('./validar.js');

const MAX = Number(process.env.SIM_MAX || 4000);
const PROFUNDIDAD = Number(process.env.SIM_PROF || 6);
const LENTO_MS = 3000;
const fallos = [];
// 2.5.0 (comodidad): mensajes privados NUEVOS que salen al pulsar algo que ya era privado (lo que obliga a bajar a
// buscar qué ha puesto). Con utils/ventana.js deberían ser solo los que se mandan aparte a propósito.
const ventanasNuevas = [];
let actual = '';
const fallo = (tipo, txt) => fallos.push({ tipo, donde: actual, txt: String(txt).slice(0, 400) });

// console.error/warn del bot → fallos (con la interacción en curso)
const errorOriginal = console.error;
const avisoOriginal = console.warn;
console.error = (...a) => fallo('console.error', a.map((x) => (x?.stack || x?.message || String(x))).join(' ').split('\n').slice(0, 3).join(' | '));
console.warn = (...a) => { const s = a.map(String).join(' '); if (!/Navegación|deprecat/i.test(s)) fallo('console.warn', s); };
console.log = () => {};
process.on('unhandledRejection', (e) => fallo('promesa sin capturar', e?.stack?.split('\n').slice(0, 3).join(' | ') || e));

const MALOS = /Algo ha ido mal|Algo ha fallado|Something went wrong|Ha ocurrido un error|An error occurred/i;

function revisarSalida(payload, donde, { editar = false } = {}) {
    const n = normalizar(payload);
    if (editar) n.__editar = true;
    if (editar && n.content === undefined && !n.embeds && !n.components && !n.files) return n;
    if (editar) n.__permitirVacio = true;
    for (const m of validarMensaje(n, { donde: `${donde}: ` })) fallo('Discord lo rechazaría', m);
    const texto = [n.content, ...(n.embeds || []).map((e) => `${e?.title || ''} ${e?.description || ''}`)].join(' ');
    if (MALOS.test(texto)) fallo('mensaje de error', texto.slice(0, 200));
    return n;
}

// ------------------------------------------------------------------ interacciones
function interaccionBase(sim, { usuario, canal, tipo }) {
    const { client, GA } = sim;
    const guild = canal.guild || GA;
    const member = guild.members.cache.get(usuario.id);
    const i = {
        id: nuevoId(), type: tipo, client, user: usuario, member, guild, guildId: guild.id, channel: canal, channelId: canal.id,
        locale: 'es-ES', guildLocale: 'es-ES', createdTimestamp: Date.now(), replied: false, deferred: false, ephemeral: null,
        memberPermissions: member?.permissions || new PermissionsBitField(0n), appPermissions: new PermissionsBitField(PermissionsBitField.All),
        _inicio: Date.now(), _primera: null, _salidas: [], _mensaje: null,
        inGuild: () => true, inCachedGuild: () => true, isRepliable: () => true,
        isChatInputCommand: () => false, isCommand: () => false, isButton: () => false, isStringSelectMenu: () => false, isSelectMenu: () => false,
        isAnySelectMenu: () => false, isUserSelectMenu: () => false, isRoleSelectMenu: () => false, isChannelSelectMenu: () => false,
        isMentionableSelectMenu: () => false, isModalSubmit: () => false, isAutocomplete: () => false, isContextMenuCommand: () => false,
        isUserContextMenuCommand: () => false, isMessageContextMenuCommand: () => false, isMessageComponent: () => false, isFromMessage: () => false,
    };
    const marcar = () => { if (i._primera == null) { i._primera = Date.now() - i._inicio; if (i._primera > LENTO_MS) fallo('lento', `primera respuesta a los ${i._primera} ms (Discord da 3000)`); } };
    const nuevo = (p) => { const m = crearMensaje(canal, p, client.user); canal.messages.cache.set(m.id, m); i._salidas.push(m); return m; };
    i.reply = async (p) => {
        if (i.replied || i.deferred) { fallo('responde dos veces', 'reply() después de responder'); throw Object.assign(new Error('The reply to this interaction has already been sent or deferred.'), { code: 'InteractionAlreadyReplied' }); }
        marcar(); revisarSalida(p, 'reply'); i.replied = true; i.ephemeral = !!(p?.flags & 64 || p?.ephemeral);
        const m = nuevo(p); i._mensaje = m; return m;
    };
    i.deferReply = async (o) => {
        if (i.replied || i.deferred) { fallo('responde dos veces', 'deferReply() después de responder'); throw new Error('InteractionAlreadyReplied'); }
        // 2.5.0: el mensaje «pensando…» ya es privado si lo pide (antes salía público y lo que se pulsaba en él no se veía como privado).
        marcar(); i.deferred = true; i.ephemeral = !!(o?.flags & 64 || o?.ephemeral); i._mensaje = nuevo({ content: '…', __permitirVacio: true, flags: i.ephemeral ? 64 : 0 }); return i._mensaje;
    };
    i.editReply = async (p) => {
        if (!i.replied && !i.deferred) { fallo('edita sin responder', 'editReply() sin reply/defer'); throw Object.assign(new Error('The reply to this interaction has not been sent or deferred.'), { code: 'InteractionNotReplied' }); }
        revisarSalida(p, 'editReply', { editar: i._mensaje?.content !== '…' || i.replied }); i.replied = true;
        if (i._mensaje) { await i._mensaje.edit(p); if (i._mensaje.content === '…' && !normalizar(p).content) i._mensaje.content = ''; }
        else i._mensaje = nuevo(p);
        if (!i._salidas.includes(i._mensaje)) i._salidas.push(i._mensaje);
        else { i._salidas = i._salidas.filter((x) => x !== i._mensaje); i._salidas.push(i._mensaje); }
        return i._mensaje;
    };
    i.fetchReply = async () => i._mensaje;
    i.deleteReply = async () => { if (!i.replied && !i.deferred) fallo('borra sin responder', 'deleteReply()'); };
    i.followUp = async (p) => {
        if (!i.replied && !i.deferred) { fallo('followUp sin responder', 'followUp() antes de reply'); throw new Error('InteractionNotReplied'); }
        revisarSalida(p, 'followUp'); const m = nuevo(p); m._followUp = true; return m;
    };
    i.showModal = async (m) => {
        if (i.replied || i.deferred) { fallo('responde dos veces', 'showModal() después de responder'); throw new Error('InteractionAlreadyReplied'); }
        marcar(); const j = m?.toJSON ? m.toJSON() : m;
        for (const x of validarModal(j)) fallo('Discord lo rechazaría', x);
        i.replied = true; i._modal = j;
    };
    i.respond = async () => { marcar(); };
    i.awaitModalSubmit = async () => { throw new Error('Collector received no interactions before ending with reason: time'); };
    return i;
}

function opcionesDe(lista) {
    const porNombre = new Map(lista.map((o) => [o.name, o]));
    const v = (n) => porNombre.get(n)?.value ?? null;
    const req = (n, r) => { if (r && !porNombre.has(n)) throw Object.assign(new Error(`Falta la opción obligatoria ${n}`), { code: 'CommandInteractionOptionNotFound' }); };
    return {
        data: lista,
        get: (n, r) => { req(n, r); return porNombre.get(n) || null; },
        getString: (n, r) => { req(n, r); return v(n); }, getInteger: (n, r) => { req(n, r); return v(n); }, getNumber: (n, r) => { req(n, r); return v(n); },
        getBoolean: (n, r) => { req(n, r); return v(n); }, getUser: (n, r) => { req(n, r); return porNombre.get(n)?.user ?? null; },
        getMember: (n) => porNombre.get(n)?.member ?? null, getChannel: (n, r) => { req(n, r); return porNombre.get(n)?.channel ?? null; },
        getRole: (n, r) => { req(n, r); return porNombre.get(n)?.role ?? null; }, getMentionable: (n) => porNombre.get(n)?.user ?? null,
        getAttachment: () => null, getFocused: () => '', resolved: {},
        _sub: null, _grupo: null,
        getSubcommand(r = true) { if (!this._sub && r) throw new Error('Falta subcomando'); return this._sub; },
        getSubcommandGroup(r = false) { if (!this._grupo && r) throw new Error('Falta grupo'); return this._grupo; },
    };
}

// Valor de ejemplo para una opción de comando.
function valorPara(o, sim) {
    const { GA, personas } = sim;
    const casino = GA.channels.cache.find((c) => c.name === 'casino');
    switch (o.type) {
        case 3: {
            if (o.choices?.length) return { value: o.choices[0].value };
            const n = o.name.toLowerCase();
            if (/time|tiempo|duration|duracion|when|cuando/.test(n)) return { value: '10m' };
            if (/color/.test(n)) return { value: '#ff8800' };
            if (/query|song|cancion|search|busca|url/.test(n)) return { value: 'lofi' };
            if (/amount|cantidad|bet|apuesta/.test(n)) return { value: '100' };
            if (/code|codigo/.test(n)) return { value: 'ABC123' };
            if (/emoji/.test(n)) return { value: '🐉' };
            if (/side|lado/.test(n)) return { value: 'cara' };
            return { value: 'prueba' };
        }
        case 4: case 10: { const min = o.min_value ?? 1; const max = o.max_value ?? 1e9; return { value: Math.min(max, Math.max(min, /bet|amount|apuesta|cantidad|entry|entrada/.test(o.name) ? 100 : (min > 1 ? min : 2))) }; }
        case 5: return { value: false };
        case 6: return { user: personas.eva, member: GA.members.cache.get(personas.eva.id), value: personas.eva.id };
        case 7: { const voz = (o.channel_types || []).includes(2); const c = voz ? GA.channels.cache.find((x) => x.type === 2) : casino; return { channel: c, value: c.id }; }
        case 8: { const r = GA.roles.cache.find((x) => x.name === 'VIP'); return { role: r, value: r.id }; }
        case 9: return { user: personas.eva, value: personas.eva.id };
        default: return null;
    }
}

// Todas las formas de llamar a un comando (una por subcomando), con sus opciones obligatorias.
function llamadas(json, sim) {
    const out = [];
    const rellenar = (ops) => (ops || []).filter((o) => o.required).map((o) => ({ name: o.name, type: o.type, ...valorPara(o, sim) }));
    const subs = (json.options || []).filter((o) => o.type === 1);
    const grupos = (json.options || []).filter((o) => o.type === 2);
    if (!subs.length && !grupos.length) out.push({ sub: null, grupo: null, ops: rellenar(json.options) });
    for (const s of subs) out.push({ sub: s.name, grupo: null, ops: rellenar(s.options) });
    for (const g of grupos) for (const s of g.options || []) out.push({ sub: s.name, grupo: g.name, ops: rellenar(s.options) });
    return out;
}

// ------------------------------------------------------------------ recorrido
async function main() {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sokyo_sim?replicaSet=rs0&directConnection=true');
    await mongoose.connection.db.dropDatabase();
    const sim = crearCliente();
    const { client, GA, personas } = sim;
    for (const f of fs.readdirSync(path.join(RAIZ, 'slash')).filter((x) => x.endsWith('.js'))) {
        const c = require(path.join(RAIZ, 'slash', f));
        if (c.data) client.slashCommands.set(c.data.name, c);
    }
    const interactionCreate = require(path.join(RAIZ, 'events', 'interactionCreate.js'));
    const ServidorConfig = require(path.join(RAIZ, 'models', 'ServidorConfig.js'));
    await ServidorConfig.create({ guildId: GA.id, idioma: 'es' });
    await ServidorConfig.create({ guildId: sim.GB.id, idioma: 'en' });
    await require(path.join(RAIZ, 'utils', 'textosPorDefecto.js')).adaptarTextosAlIdioma(GA.id, 'es').catch(() => {});

    // 1) Configuración rápida con TODO (como un dueño que lo quiere todo).
    actual = 'setup rápido';
    const setup = require(path.join(RAIZ, 'utils', 'setupRapido.js'));
    const { respuestas, error } = setup.validar({ idioma: 'es', tipo: 'gaming', modulos: [...setup.MODULOS || []], rolStaffId: `${GA.id}1` }, GA);
    if (error) fallo('setup', error);
    else {
        const r = await setup.aplicar(client, GA, respuestas).catch((e) => { fallo('setup', e.stack); return null; });
        for (const d of r?.pasos || []) if (d?.estado === 'error') fallo('setup', JSON.stringify(d));
        if (!(r?.pasos || []).length) fallo('setup', 'el setup no hizo ningún paso');
        fs.writeFileSync(path.join(__dirname, 'setup.txt'), (r?.pasos || []).map((d) => `${d.estado} ${d.id} ${d.detalle || ''}`).join('\n'));
    }
    // Lo que el setup no toca: pack anime, tienda, combates, dinámicas.
    const casino = GA.channels.cache.find((c) => c.name === 'casino');
    await ServidorConfig.updateOne({ guildId: GA.id }, { $set: {
        'compis.anime': true, 'tienda.activo': true,
        'tienda.productos': [{ id: 'p1', nombre: 'Color dorado', rolId: `${GA.id}2`, precio: 500, horas: 0, stock: null, activo: true, emoji: '🌈', descripcion: '' },
            { id: 'p2', nombre: 'VIP 7 días', rolId: `${GA.id}4`, precio: 800, horas: 168, stock: 5, activo: true, emoji: '👑', descripcion: '' }],
        'grupos.activo': true, 'confesiones.activo': true, 'confesiones.canalId': casino.id, 'casino.canalId': casino.id,
        'vozHablada.activo': true, // 2.9.22: «Bot que habla» (/voz)
    } });
    require(path.join(RAIZ, 'utils', 'config.js')).invalidateConfig?.(GA.id);
    const eco = require(path.join(RAIZ, 'utils', 'economia.js')).en(GA.id);
    // leo es NUEVO (sin oro ni mascotas): así se prueba lo que ve alguien el primer día. Los demás, con oro de sobra.
    for (const p of [personas.ana, personas.dueno, personas.mod]) await eco.darOro(p.id, 200000);

    const cfg = await ServidorConfig.findOne({ guildId: GA.id }).lean();
    const CS = require(path.join(RAIZ, 'utils', 'comandosServidor.js'));
    const lista = [...CS.comandosPara(cfg), ...CS.comandosGlobales()];
    const vistos = new Set();
    const porPrefijo = new Map();
    const cola = [];
    let hechas = 0;

    const ejecutar = async (i, nombre) => {
        actual = nombre;
        const t0 = Date.now();
        try { await interactionCreate.execute(i, client); } catch (e) { fallo('excepción', e?.stack?.split('\n').slice(0, 3).join(' | ') || e); }
        await new Promise((r) => setTimeout(r, 30));
        if (process.env.SIM_TRANSCRIPCION && / \((leo|nora)\)$/.test(nombre)) {
            const resumen = (m) => [m.content, ...(m.embeds || []).map((e) => `[${e.title || ''}] ${e.description || ''} ${(e.fields || []).map((f) => `▸ ${f.name}: ${f.value}`).join(' ')}`), ...(m.components || []).map((f) => (f.components || []).map((c) => `(${c.label || c.placeholder || c.emoji?.name || c.custom_id})`).join(''))].filter(Boolean).join(' ').replace(/\s*\n\s*/g, ' | ').replace(/\s+/g, ' ');
            // 2.7.9: en Discord en español cada comando se ve UNA sola vez, con su nombre en español (/votar, no /vote);
            // el simulador usa el nombre base (inglés), así que en la transcripción se muestra el que vería quien juega en español.
            const nombreEs = nombre.replace(/^\/([\w-]+)/, (m0, n) => { const loc = client.slashCommands.get(n)?.data?.name_localizations?.['es-ES']; return loc ? `/${loc}` : m0; });
            fs.appendFileSync(path.join(__dirname, 'transcripcion.txt'), `\n### ${nombreEs}\n${i._modal ? `VENTANA ${i._modal.title}` : i._salidas.map(resumen).join('\n---\n').slice(0, 1500)}\n`);
        }
        // SIM_PANTALLAS=<carpeta> (con SIM_ARCHIVOS): guarda cada pantalla (texto, botones y rutas de imágenes) de los juegos, tal como la ve quien juega.
        if (process.env.SIM_PANTALLAS && /(combat|battle|card|carta|mascota|pets?|house|casa|jugar|games|compi|menu|arena)/i.test(nombre)) {
            fs.mkdirSync(process.env.SIM_PANTALLAS, { recursive: true });
            fs.writeFileSync(path.join(process.env.SIM_PANTALLAS, `${String(hechas).padStart(5, '0')}-${nombre.replace(/[^\w()-]+/g, '_').slice(0, 70)}.json`), JSON.stringify({ nombre, salidas: i._salidas.map((m) => ({ content: m.content, embeds: m.embeds, components: m.components, files: m.files })) }));
        }
        if (i._primera == null && !i._modal && i._salidas.length === 0) fallo('sin respuesta', `no contestó (${Date.now() - t0} ms): Discord diría «La aplicación no ha respondido»`);
        hechas++;
    };

    const encolar = (i, nivel, actor) => {
        if (nivel >= PROFUNDIDAD) return;
        for (const m of i._salidas) {
            for (const fila of m.components || []) {
                for (const c of fila.components || []) {
                    if (c.disabled || !c.custom_id || c.style === 5) continue;
                    // Los botones del menú se cuentan por tipo (menu:casa, menu:z…): si no, los primeros 20 tapaban al resto.
                    const pref = c.custom_id.split(':').slice(0, c.custom_id.startsWith('menu:') ? 2 : 1).join(':');
                    const n = porPrefijo.get(pref) || 0;
                    const firma = `${actor.id}|${c.custom_id.replace(/\d{15,}/g, '#').replace(/:[0-9a-f]{10}(?=:|$)/g, ':*')}`;
                    if (vistos.has(firma) || n >= 20) continue;
                    vistos.add(firma); porPrefijo.set(pref, n + 1);
                    cola.push({ c, mensaje: m, nivel: nivel + 1, actor, canal: i.channel });
                }
            }
        }
        if (i._modal) cola.push({ modal: i._modal, nivel: nivel + 1, actor, canal: i.channel, mensaje: i._mensaje });
    };

    // Pulsar un botón o elegir en un menú de un mensaje ya enviado (lo usan la cola y el recorrido de nora).
    const prepararComponente = (t, canal) => {
        const c = t.c;
        const i = interaccionBase(sim, { usuario: t.actor, canal, tipo: 3 });
        i.customId = c.custom_id; i.message = t.mensaje; i.componentType = c.type; i.isMessageComponent = () => true;
        i._mensaje = t.mensaje;
        if (c.type === 2) i.isButton = () => true;
        else {
            i.isAnySelectMenu = () => true; i.isSelectMenu = () => true;
            if (c.type === 3) { i.isStringSelectMenu = () => true; i.values = [c.options?.[0]?.value].filter(Boolean); }
            if (c.type === 5) { i.isUserSelectMenu = () => true; i.values = [personas.leo.id]; i.users = new (require('discord.js').Collection)([[personas.leo.id, personas.leo]]); i.members = new (require('discord.js').Collection)([[personas.leo.id, GA.members.cache.get(personas.leo.id)]]); }
            if (c.type === 6) { i.isRoleSelectMenu = () => true; i.values = [`${GA.id}4`]; i.roles = new (require('discord.js').Collection)([[`${GA.id}4`, GA.roles.cache.get(`${GA.id}4`)]]); }
            if (c.type === 8) { i.isChannelSelectMenu = () => true; i.values = [casino.id]; i.channels = new (require('discord.js').Collection)([[casino.id, casino]]); }
        }
        i.update = async (p) => {
            if (i.replied || i.deferred) { fallo('responde dos veces', 'update() después de responder'); throw new Error('InteractionAlreadyReplied'); }
            const tt = Date.now() - i._inicio; if (i._primera == null) { i._primera = tt; if (tt > LENTO_MS) fallo('lento', `primera respuesta a los ${tt} ms`); }
            revisarSalida(p, 'update', { editar: true }); i.replied = true; await t.mensaje.edit(p);
            if (!i._salidas.includes(t.mensaje)) i._salidas.push(t.mensaje);
        };
        i.deferUpdate = async () => {
            if (i.replied || i.deferred) { fallo('responde dos veces', 'deferUpdate() después de responder'); throw new Error('InteractionAlreadyReplied'); }
            const tt = Date.now() - i._inicio; if (i._primera == null) { i._primera = tt; if (tt > LENTO_MS) fallo('lento', `primera respuesta a los ${tt} ms`); }
            i.deferred = true;
        };
        return i;
    };

    // 1b) 4A: el recorrido de alguien que llega sin nada (nora), en el orden natural y pulsando lo que se le ofrece.
    if (process.env.SIM_TRANSCRIPCION) fs.writeFileSync(path.join(__dirname, 'transcripcion.txt'), '## RECORRIDO DE UN USUARIO VIRGEN (nora: sin oro ni mascota)\n');
    await require('./recorrido.js')({ sim, personas, casino, interaccionBase, opcionesDe, ejecutar, prepararComponente, fallo });
    if (process.env.SIM_TRANSCRIPCION) fs.appendFileSync(path.join(__dirname, 'transcripcion.txt'), '\n\n## RESTO DE COMANDOS (leo, sin oro; ana, con oro)\n');

    // 1c) La presentación fija de Sokyo: el dueño la publica con /ayuda publicar; un miembro elige cada zona y abre su menú.
    {
        const ayuda = async (actor, ops) => {
            const i = interaccionBase(sim, { usuario: actor, canal: casino, tipo: 2 });
            i.commandName = 'help'; i.commandType = 1; i.isCommand = () => true; i.isChatInputCommand = () => true;
            i.options = opcionesDe(ops);
            await ejecutar(i, `/help publish (${actor.username})`);
            return i;
        };
        const publicado = async () => (await ServidorConfig.findOne({ guildId: GA.id }).lean()).presentacionSokyo?.mensajeId;
        await ayuda(personas.leo, [{ name: 'publish', type: 5, value: true }]);
        if (await publicado()) fallo('presentación', 'un miembro sin «Gestionar servidor» ha podido publicarla');
        await ayuda(personas.dueno, [{ name: 'publish', type: 5, value: true }, { name: 'channel', type: 7, value: casino.id, channel: casino }]);
        const panel = casino.messages.cache.get(await publicado());
        if (!panel) fallo('presentación', 'no se ha publicado');
        else {
            const [menu] = panel.components[0].components;
            const pulsar = async (c, valores) => {
                const i = prepararComponente({ c, mensaje: panel, actor: personas.leo }, casino);
                if (valores) i.values = valores;
                await ejecutar(i, `presentación ${c.custom_id} ${valores || ''}`);
                if (!i._salidas.length || !i._salidas.every((m) => m !== panel && m.flags?.has?.(64))) fallo('presentación', `${c.custom_id}: la respuesta debe ser privada`);
                encolar(i, 0, personas.leo);
            };
            for (const o of menu.options) await pulsar(menu, [o.value]);
            await pulsar(panel.components[1].components[0]);
        }
        // Al apagar algo, el mensaje se pone al día solo.
        const P = require(path.join(RAIZ, 'utils', 'presentacionSokyo.js'));
        await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { 'musica.activo': false } });
        if (await P.ponerAlDia(client) !== 1) fallo('presentación', 'no se ha puesto al día al apagar una función');
        if (await P.ponerAlDia(client) !== 0) fallo('presentación', 'se reescribe sin haber cambiado nada');
        await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { 'musica.activo': true } });
    }
    // 2) Cada comando del servidor.
    for (const json of lista) {
        const admin = json.default_member_permissions != null && json.default_member_permissions !== '0';
        for (const actor of admin ? [personas.dueno] : [personas.leo, personas.ana]) for (const ll of llamadas(json, sim)) {
            const i = interaccionBase(sim, { usuario: actor, canal: casino, tipo: 2 });
            i.commandName = json.name; i.commandType = json.type || 1;
            i.isCommand = () => true;
            if ((json.type || 1) === 1) i.isChatInputCommand = () => true;
            else {
                i.isContextMenuCommand = () => true;
                if (json.type === 2) { i.isUserContextMenuCommand = () => true; i.targetUser = personas.leo; i.targetMember = GA.members.cache.get(personas.leo.id); i.targetId = personas.leo.id; }
                if (json.type === 3) {
                    const msj = await casino.send({ content: 'hola, esto es un mensaje de prueba para traducir y reportar' });
                    msj.author = personas.leo; msj.member = GA.members.cache.get(personas.leo.id);
                    i.isMessageContextMenuCommand = () => true; i.targetMessage = msj; i.targetId = msj.id;
                }
            }
            i.options = opcionesDe(ll.ops); i.options._sub = ll.sub; i.options._grupo = ll.grupo;
            await ejecutar(i, `/${json.name}${ll.grupo ? ` ${ll.grupo}` : ''}${ll.sub ? ` ${ll.sub}` : ''} (${actor.username})`);
            encolar(i, 0, actor);
        }
    }
    // 3) Botones, menús y ventanas en cadena.
    while (cola.length && hechas < MAX) {
        const t = cola.shift();
        const canal = t.canal || casino;
        if (t.modal) {
            const i = interaccionBase(sim, { usuario: t.actor, canal, tipo: 5 });
            i.isModalSubmit = () => true; i.customId = t.modal.custom_id; i.message = t.mensaje || null; i.isFromMessage = () => !!t.mensaje;
            const campos = new Map();
            for (const f of t.modal.components || []) for (const c of f.components || []) campos.set(c.custom_id, /cantidad|amount|apuesta|bet|numero|number|plazas|horas|precio/i.test(`${c.custom_id} ${c.label}`) ? '100' : (c.value || 'Texto de prueba'));
            i.fields = { getTextInputValue: (k) => campos.get(k) ?? '', fields: campos, getField: (k) => ({ value: campos.get(k) }) };
            i.update = async (p) => { if (i.replied || i.deferred) throw new Error('InteractionAlreadyReplied'); revisarSalida(p, 'update', { editar: true }); i.replied = true; if (t.mensaje) await t.mensaje.edit(p); i._salidas.push(t.mensaje); };
            i.deferUpdate = async () => { i.deferred = true; i._mensaje = t.mensaje; };
            await ejecutar(i, `ventana ${t.modal.custom_id}`);
            encolar(i, t.nivel, t.actor);
            continue;
        }
        const c = t.c;
        const i = prepararComponente(t, canal);
        await ejecutar(i, `${c.type === 2 ? 'botón' : 'menú'} ${c.custom_id}${c.label ? ` («${c.label}»)` : ''}`);
        if (t.mensaje.flags?.has?.(64)) {
            // «Abrir mi cuenta» sale aparte a propósito (utils/ventana.js, EXCLUIDOS).
            if (!/^cuenta:abrir/.test(c.custom_id)) for (const m of i._salidas) if (m !== t.mensaje && m.flags?.has?.(64)) ventanasNuevas.push(`${actual}${m._followUp ? ' (followUp)' : ''}: ${(m.content || m.embeds?.[0]?.title || '').slice(0, 60)}`);
        }
        encolar(i, t.nivel, t.actor);
    }
    // 4) Eventos (entrar al servidor, mensajes, reacciones, voz…), comandos «!» y caminos tontos (scripts/simulador/eventos.js).
    if (process.env.SIM_EVENTOS !== '0') {
        await require('./eventos.js')({ sim, client, GA, personas, lista, casino, eco, ServidorConfig, interactionCreate, ejecutar, interaccionBase, opcionesDe, llamadas, valorPara, fallo, fallos, poner: (x) => { actual = x; }, hechas: () => hechas }).catch((e) => fallo('eventos.js', e.stack?.split('\n').slice(0, 3).join(' | ') || e));
    }
    // Ediciones en directo que llegaron después (crash, carrera…)
    await new Promise((r) => setTimeout(r, 2500));
    actual = 'ediciones y envíos en segundo plano';
    for (const e of client.eventos) if (e.payload) for (const m of validarMensaje({ ...e.payload, __permitirVacio: true, __editar: e.tipo === 'edit' }, { donde: `${e.tipo} ${e.canal || e.a}: ` })) fallo('Discord lo rechazaría', m);

    // Informe
    const grupos = new Map();
    for (const f of fallos) { const k = `${f.tipo} · ${f.txt.replace(/\d{15,}/g, '#').replace(/\d+ ms/, 'N ms').slice(0, 160)}`; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(f.donde); }
    const lineas = [`Interacciones: ${hechas} · comandos: ${lista.length} · fallos: ${fallos.length} (${grupos.size} distintos)`, '',
        `Comandos: ${lista.map((j) => j.name).join(', ')}`, `Botones/menús por prefijo: ${[...porPrefijo.entries()].map(([k, n]) => `${k}×${n}`).join(' ')}`, ''];
    for (const [k, donde] of [...grupos.entries()].sort((a, b) => b[1].length - a[1].length)) lineas.push(`■ ${k}\n   en ${[...new Set(donde)].slice(0, 6).join(' · ')}${donde.length > 6 ? ` … (${donde.length})` : ''}`);
    lineas.push('', `Comodidad: mensajes privados nuevos al pulsar dentro de un mensaje privado: ${ventanasNuevas.length}`, ...ventanasNuevas.map((x) => `   · ${x}`));
    fs.writeFileSync(path.join(__dirname, 'informe.txt'), lineas.join('\n'));
    process.stdout.write(`${lineas.slice(0, 1).join('')}\n`);
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
}
main().catch((e) => { errorOriginal(e); process.exit(1); });
setTimeout(() => { avisoOriginal('Tiempo agotado'); process.exit(2); }, Number(process.env.SIM_TIEMPO || 900000)).unref();
