// Simulador, parte 2: lo que NO es un comando con botones.
//   · eventos de Discord: el bot entra a un servidor, un miembro entra/sale/cambia de rol, mensajes (XP, automod, ausente,
//     auto-respuestas, sugerencias, contador, tickets, privados), mensajes editados/borrados, reacciones, voz, invitaciones.
//   · comandos con prefijo «!» (comandos/*.js) por mensaje.
//   · caminos tontos: comandos de admin sin permisos, datos absurdos, pulsar dos veces a la vez, botones viejos o
//     inventados, sin oro, mensajes vacíos o enormes.
// Lo lanza simular.js al terminar su recorrido (SIM_EVENTOS=0 lo salta) y apunta el resultado de cada prueba en
// scripts/simulador/cobertura.txt (OK / FALLA / RARO por función).
const fs = require('fs');
const path = require('path');
const { Collection, PermissionsBitField } = require('discord.js');
const { usuario, miembro, crearMensaje, nuevoId } = require('./discordFalso.js');

module.exports = async function eventos(ctx) {
    const { sim, client, GA, personas, lista, casino, eco, ServidorConfig, interactionCreate, ejecutar, interaccionBase, opcionesDe, llamadas, fallo, fallos, poner } = ctx;
    const RAIZ = path.join(__dirname, '..', '..');
    const cargar = (r) => require(path.join(RAIZ, r));
    const evento = (n) => cargar(`events/${n}.js`);
    const F = PermissionsBitField.Flags;
    const salida = [];
    if (!client.commands?.size) {
        client.commands = client.commands || new Collection();
        for (const f of fs.readdirSync(path.join(RAIZ, 'comandos')).filter((x) => x.endsWith('.js'))) { const c = require(path.join(RAIZ, 'comandos', f)); if (c.name) client.commands.set(c.name, c); }
    }
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    const gm = (u) => GA.members.cache.get(u.id);

    // ---------------------------------------------------------------- utilidades
    // Una prueba: apunta si hubo fallos nuevos (OK/FALLA) o un «raro» que devuelve la propia prueba.
    async function prueba(grupo, nombre, fn) {
        const antes = fallos.length;
        poner(`${grupo}: ${nombre}`);
        let raro = null;
        try { raro = await fn(); } catch (e) { fallo('excepción', `${nombre}: ${e?.stack?.split('\n').slice(0, 2).join(' | ') || e}`); }
        await dormir(15);
        const nuevos = fallos.slice(antes);
        if (nuevos.length) salida.push(`FALLA | ${grupo} | ${nombre} | ${[...new Set(nuevos.map((f) => `${f.tipo}: ${f.txt}`))].slice(0, 3).join(' // ').slice(0, 300)}`);
        else if (raro) salida.push(`RARO | ${grupo} | ${nombre} | ${raro}`);
        else salida.push(`OK | ${grupo} | ${nombre} |`);
    }

    function mensajeDe(usuarioX, texto, { canal = casino, menciones = [], adjuntos = [], guild = true } = {}) {
        const m = crearMensaje(canal, { content: texto }, usuarioX);
        m.member = gm(usuarioX) || null;
        if (!guild) { m.guild = null; m.guildId = null; m.member = null; }
        m.author = usuarioX;
        m.mentions = {
            users: new Collection(menciones.map((u) => [u.id, u])), members: new Collection(menciones.map((u) => [u.id, gm(u)]).filter(([, x]) => x)),
            roles: new Collection(), everyone: /@everyone|@here/.test(texto), has: (x) => menciones.some((u) => u.id === (x.id || x)),
            channels: new Collection(),
        };
        for (const a of adjuntos) m.attachments.set(nuevoId(), a);
        m.attachments.map = Collection.prototype.map;
        m.reactions = { cache: new Collection(), removeAll: async () => {} };
        m.type = 0; m.system = false; m.partial = false; m.nonce = null; m.stickers = new Collection();
        if (guild) canal.messages.cache.set(m.id, m);
        m.delete = async () => { m._borrado = true; canal.messages.cache.delete(m.id); return m; };
        m.reply = async (p) => canal.send(p);
        return m;
    }
    const decir = async (u, texto, op) => { const m = mensajeDe(u, texto, op); await evento('messageCreate').execute(m, client); return m; };
    const respuestas = (desde) => client.eventos.slice(desde).filter((e) => e.tipo === 'send' || e.tipo === 'dm').length;

    // ---------------------------------------------------------------- 1) el bot entra a un servidor y entran miembros
    await prueba('Eventos', 'guildCreate (el bot entra a un servidor nuevo)', async () => {
        const g = sim.GB;
        await ServidorConfig.deleteOne({ guildId: g.id });
        await evento('guildCreate').execute(g);
        const c = await ServidorConfig.findOne({ guildId: g.id }).lean();
        if (!c) return 'no crea la configuración del servidor';
        if (!c.trialUsado && !c.esPremium) return 'no da los 7 días de Pro al entrar';
    });
    await prueba('Eventos', 'guildCreate otra vez (el bot vuelve a entrar)', async () => { await evento('guildCreate').execute(sim.GB); });

    let nuevo;
    await prueba('Eventos', 'guildMemberAdd (usuario nuevo entra al servidor)', async () => {
        const u = usuario(client, nuevoId(), 'novato'); client.users.cache.set(u.id, u);
        nuevo = miembro(GA, u, F.ViewChannel | F.SendMessages); GA.members.cache.set(u.id, nuevo);
        const desde = client.eventos.length;
        await evento('guildMemberAdd').execute(nuevo, client);
        if (!respuestas(desde)) return 'no se manda bienvenida ni aviso alguno (¿la bienvenida del setup rápido no se activa?)';
    });
    // 2.9.8: la verificación como la ve un miembro nuevo: pulsa «Verificarme» y debe quedarse con el rol;
    // en modo captcha, ver el captcha en privado. Se deja la configuración como estaba.
    await prueba('Eventos', 'verificación: un miembro nuevo pulsa «Verificarme» (botón y captcha)', async () => {
        const antes = (await ServidorConfig.findOne({ guildId: GA.id }).lean())?.verificacion || null;
        const rol = [...GA.roles.cache.values()].find((r) => r.id !== GA.id && r.editable !== false);
        if (!rol) return 'no hay un rol que dar en el servidor del simulador';
        const pulsarVerif = async (u) => {
            const i = interaccionBase(sim, { usuario: u, canal: casino, tipo: 3 });
            i.customId = 'verif_inicio'; i.componentType = 2; i.isButton = () => true; i.isMessageComponent = () => true;
            i.member = gm(u);
            await ejecutar(i, 'verif_inicio (miembro nuevo)');
            return i;
        };
        try {
            await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { 'verificacion.activo': true, 'verificacion.modo': 'boton', 'verificacion.rolVerificadoId': rol.id } });
            const u1 = usuario(client, nuevoId(), 'reciénllegado'); client.users.cache.set(u1.id, u1);
            const m1 = miembro(GA, u1, F.ViewChannel | F.SendMessages); GA.members.cache.set(u1.id, m1);
            const i1 = await pulsarVerif(u1);
            const txt1 = i1._salidas.map((m) => m.content || '').join(' ');
            if (!m1.roles.cache.has(rol.id)) return `modo botón: no le da el rol (responde «${txt1.slice(0, 100)}»)`;
            const i2 = await pulsarVerif(u1);
            if (!/ya est|already/i.test(i2._salidas.map((m) => m.content || '').join(' '))) return 'al pulsar otra vez no dice que ya está verificado';
            await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { 'verificacion.modo': 'captcha' } });
            const u2 = usuario(client, nuevoId(), 'otronuevo'); client.users.cache.set(u2.id, u2);
            const m2 = miembro(GA, u2, F.ViewChannel | F.SendMessages); GA.members.cache.set(u2.id, m2);
            const i3 = await pulsarVerif(u2);
            if (!i3._salidas.length) return 'modo captcha: no enseña nada al pulsar';
            if (m2.roles.cache.has(rol.id)) return 'modo captcha: da el rol sin resolver el captcha';
        } finally {
            await ServidorConfig.updateOne({ guildId: GA.id }, antes ? { $set: { verificacion: antes } } : { $unset: { verificacion: 1 } });
            try { require(path.join(RAIZ, 'utils', 'config.js')).invalidateConfig(GA.id); } catch { /* sin caché */ }
        }
    });
    await prueba('Eventos', 'guildMemberAdd con cuenta recién creada (anti-raid)', async () => {
        const u = usuario(client, nuevoId(), 'cuentanueva', { createdTimestamp: Date.now() - 1000, createdAt: new Date() }); client.users.cache.set(u.id, u);
        const m = miembro(GA, u, F.ViewChannel); GA.members.cache.set(u.id, m);
        await evento('guildMemberAdd').execute(m, client);
    });
    await prueba('Eventos', 'guildMemberAdd: 15 entradas seguidas (oleada de raid)', async () => {
        const todos = [];
        for (let i = 0; i < 15; i++) { const u = usuario(client, nuevoId(), `raid${i}`, { createdTimestamp: Date.now() - 1000, createdAt: new Date() }); const m = miembro(GA, u, F.ViewChannel); GA.members.cache.set(u.id, m); todos.push(m); }
        await Promise.all(todos.map((m) => evento('guildMemberAdd').execute(m, client)));
    });
    await prueba('Eventos', 'guildMemberAdd de un bot', async () => {
        const u = usuario(client, nuevoId(), 'otrobot', { bot: true }); const m = miembro(GA, u, F.ViewChannel); GA.members.cache.set(u.id, m);
        await evento('guildMemberAdd').execute(m, client);
    });
    await prueba('Eventos', 'guildMemberUpdate (le dan o quitan un rol)', async () => {
        const antes = { ...nuevo, roles: { cache: new Collection() }, premiumSince: null, pending: false };
        await nuevo.roles.add(`${GA.id}4`);
        await evento('guildMemberUpdate').execute(antes, nuevo, client);
        const sin = { ...nuevo, roles: { cache: new Collection(nuevo.roles.cache) } };
        await nuevo.roles.remove(`${GA.id}4`);
        await evento('guildMemberUpdate').execute(sin, nuevo, client);
    });
    await prueba('Eventos', 'guildMemberUpdate (empieza a impulsar el servidor)', async () => {
        const antes = { ...nuevo, roles: nuevo.roles, premiumSince: null }; const despues = { ...nuevo, roles: nuevo.roles, premiumSince: new Date() };
        await evento('guildMemberUpdate').execute(antes, despues, client);
    });
    await prueba('Eventos', 'guildMemberRemove (sale del servidor)', async () => {
        await evento('guildMemberRemove').execute(nuevo, client);
        GA.members.cache.delete(nuevo.id);
        await evento('guildMemberRemove').execute(nuevo, client); // dos veces
    });
    await prueba('Eventos', 'guildMemberRemove de alguien con oro, mascota y clan', async () => {
        await eco.darOro(personas.eva.id, 1000);
        await evento('guildMemberRemove').execute(gm(personas.eva), client);
    });

    // ---------------------------------------------------------------- 2) mensajes
    const leo = personas.leo, ana = personas.ana, eva = personas.eva;
    await prueba('Mensajes', 'charla normal (XP y actividad)', async () => { for (let i = 0; i < 3; i++) await decir(leo, `hola a todos ${i}`); });
    await prueba('Mensajes', 'mensaje vacío (solo imagen)', async () => { await decir(leo, ''); });
    await prueba('Mensajes', 'mensaje enorme (4000 letras)', async () => { await decir(leo, 'a'.repeat(4000)); });
    await prueba('Mensajes', 'mensaje con emojis, markdown y caracteres raros', async () => { await decir(leo, '\u202e ${x} {{y}} <@&1> **hola** ||spoiler|| 🐉🐉🐉 ```js\nx\n``` \u0000'); });
    await prueba('Mensajes', 'mención al bot (@Sokyo): saludo y botones', async () => {
        const m = mensajeDe(leo, `<@${client.user.id}>`); const c = casino; const antes = c.messages.cache.size;
        let respuesta = null; m.reply = async (p) => { respuesta = p; return canalSend(p); }; const canalSend = (p) => casino.send(p);
        await evento('messageCreate').execute(m, client);
        if (!respuesta) return 'no responde a la mención';
        void antes;
    });
    await prueba('Mensajes', 'mensaje de otro bot', async () => { const b = usuario(client, nuevoId(), 'bot2', { bot: true }); await decir(b, 'hola soy un bot'); });
    await prueba('Mensajes', 'respuesta de DISBOARD (bump)', async () => { const b = usuario(client, require(path.join(RAIZ, 'utils/bump.js')).DISBOARD_ID, 'DISBOARD', { bot: true }); await decir(b, 'Bump done'); });
    await prueba('Mensajes', 'mensaje por privado sin comando (tickets por privado)', async () => { await decir(leo, 'necesito ayuda', { guild: false, canal: { id: `dm-${leo.id}`, guild: null, name: null, isTextBased: () => true, messages: { cache: new Collection() }, send: async (p) => crearMensaje({ id: 'dm', guild: null, messages: { cache: new Collection() } }, p, client.user) } }); });
    await prueba('Mensajes', 'automod: enlace, mayúsculas, palabrota, spam y mención masiva', async () => {
        const resultados = [];
        for (const txt of ['mira https://discord.gg/algo', 'https://malo.example/x', 'HOLA TODOS ESTO ES UN GRITO ENORME DE MAYUSCULAS', '@everyone @here oferta', 'a '.repeat(80)]) {
            const m = await decir(eva, txt); resultados.push(`${txt.slice(0, 18)}→${m._borrado ? 'borrado' : 'pasa'}`);
        }
        for (let i = 0; i < 12; i++) await decir(eva, 'spam spam');
        salida.push(`INFO | Mensajes | automod (valores del setup rápido) | ${resultados.join(' · ')}`);
    });
    await prueba('Mensajes', 'comando de otro y mensaje que empieza por «!» sin ser comando', async () => { await decir(leo, '!noexiste'); await decir(leo, '! enlace https://x.y'); await decir(leo, '!'); await decir(leo, '!!!!'); });
    await prueba('Mensajes', 'ausente: me pongo ausente, me mencionan y vuelvo', async () => {
        const mod = cargar('utils/ausente.js'); void mod;
        await decir(ana, 'hola de nuevo', { menciones: [leo] });
        await decir(leo, 'ya he vuelto');
    });
    await prueba('Mensajes', 'auto-respuesta (palabra clave)', async () => {
        await decir(leo, 'hola'); await decir(leo, 'ayuda'); await decir(leo, 'reglas');
        // 2.9.9: el setup rápido no deja ninguna (normal), así que se prueba con una de verdad y se quita después
        // (antes salía como «raro»: no se probaba ninguna real).
        const antes = (await ServidorConfig.findOne({ guildId: GA.id }).lean())?.autoRespuestas || [];
        await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { autoRespuestas: [...antes, { activo: true, nombre: 'Horario', patron: 'horario', tipo: 'contiene', respuesta: 'Abrimos de 10 a 22.' }] } });
        cargar('utils/config.js').invalidateConfig?.(GA.id);
        try {
            const desde = client.eventos.length;
            await decir(leo, '¿Cuál es el horario del server?');
            const dichas = client.eventos.slice(desde).filter((e) => e.tipo === 'send').map((e) => JSON.stringify(e.payload || ''));
            if (!dichas.some((x) => x.includes('Abrimos de 10 a 22.'))) return 'una auto-respuesta real («horario») no contesta';
            const desde2 = client.eventos.length;
            await decir(leo, 'nada que ver con eso');
            if (client.eventos.slice(desde2).some((e) => e.tipo === 'send' && JSON.stringify(e.payload || '').includes('Abrimos de 10 a 22.'))) return 'la auto-respuesta salta sin la palabra clave';
        } finally {
            await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { autoRespuestas: antes } });
            cargar('utils/config.js').invalidateConfig?.(GA.id);
        }
    });
    await prueba('Mensajes', 'canal de sugerencias', async () => {
        const c = GA.channels.cache.find((x) => x.name === 'tickets'); await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { canalSugerencias: c.id } }); cargar('utils/config.js').invalidateConfig?.(GA.id);
        await decir(leo, 'Una idea: más canales de voz', { canal: c }); await decir(leo, '', { canal: c });
        await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { canalSugerencias: null } }); cargar('utils/config.js').invalidateConfig?.(GA.id);
    });
    await prueba('Mensajes', 'canal de confesiones escribiendo directamente', async () => { await decir(leo, 'confieso que me gusta la pizza con piña'); });
    await prueba('Mensajes', 'mensaje en un canal de ticket', async () => {
        const c = GA._crearCanal('ticket-0042'); await decir(leo, 'tengo un problema', { canal: c }); await decir(ana, 'te ayudo', { canal: c });
    });
    await prueba('Mensajes', 'contador / dinámicas de chat (varios mensajes)', async () => { for (const n of ['1', '2', '2', 'tres', '0', '-5', '99999999999999999999']) await decir(leo, n); });
    await prueba('Mensajes', 'messageUpdate (editar un mensaje)', async () => {
        const m = await decir(leo, 'texto original'); const nuevoM = { ...m, content: 'texto editado' };
        await evento('messageUpdate').execute(m, nuevoM, client);
        await evento('messageUpdate').execute(m, { ...m, content: 'https://discord.gg/xx' }, client);
        await evento('messageUpdate').execute({ ...m, partial: true, content: null }, nuevoM, client);
    });
    await prueba('Mensajes', 'messageDelete (borrar un mensaje, también sin guardar)', async () => {
        const m = await decir(leo, 'se va a borrar'); await evento('messageDelete').execute(m, client);
        await evento('messageDelete').execute({ id: nuevoId(), partial: true, guild: GA, channel: casino, content: null, author: null }, client);
    });
    await prueba('Mensajes', 'typingStart', async () => { await evento('typingStart').execute({ user: leo, channel: casino, guild: GA, member: gm(leo) }); });

    // ---------------------------------------------------------------- 3) reacciones, voz, invitaciones
    await prueba('Reacciones', 'añadir y quitar una reacción (roles por reacción, salón de la fama)', async () => {
        const m = await decir(ana, 'mensaje bonito');
        const reaccion = { partial: false, fetch: async () => reaccion, message: m, emoji: { name: '⭐', id: null, toString: () => '⭐' }, count: 6, users: { fetch: async () => new Collection([[leo.id, leo]]) } };
        await evento('messageReactionAdd').execute(reaccion, leo, {}, client);
        await evento('messageReactionRemove').execute(reaccion, leo, {}, client);
        await evento('messageReactionAdd').execute({ ...reaccion, emoji: { name: null, id: '123', toString: () => '<:x:123>' } }, leo, {}, client);
        const bot = usuario(client, nuevoId(), 'bot3', { bot: true }); await evento('messageReactionAdd').execute(reaccion, bot, {}, client);
    });
    await prueba('Reacciones', 'reacción a un mensaje que ya no existe', async () => {
        const reaccion = { partial: true, fetch: async () => { throw Object.assign(new Error('Unknown Message'), { code: 10008 }); }, message: { id: nuevoId(), guild: GA, channel: casino }, emoji: { name: '⭐', id: null } };
        await evento('messageReactionAdd').execute(reaccion, leo, {}, client);
    });
    const voz = GA.channels.cache.find((c) => c.type === 2);
    const estado = (u, canal) => ({ guild: GA, member: gm(u), id: u.id, channelId: canal?.id || null, channel: canal || null, selfMute: false, selfDeaf: false, streaming: false, client });
    await prueba('Voz', 'entrar, cambiar y salir de un canal de voz', async () => {
        await evento('voiceStateUpdate').execute(estado(leo, null), estado(leo, voz), client);
        await evento('voiceStateUpdate').execute(estado(leo, voz), estado(leo, GA.channels.cache.filter((c) => c.type === 2).last()), client);
        await evento('voiceStateUpdate').execute(estado(leo, voz), estado(leo, null), client);
    });
    await prueba('Voz', 'el bot se queda solo en el canal de voz', async () => {
        const dest = { destroyed: false }; client.lavalink.getPlayer = () => ({ voiceChannelId: voz.id, textChannelId: casino.id, destroy: async () => { dest.destroyed = true; } });
        voz.members = new Collection();
        await evento('voiceStateUpdate').execute(estado(leo, voz), estado(leo, null), client);
        client.lavalink.getPlayer = () => undefined;
        if (!dest.destroyed) return 'el bot no sale del canal de voz cuando se queda solo (puede ser el modo 24/7)';
    });
    await prueba('Invitaciones', 'crear y borrar una invitación', async () => {
        const inv = { code: 'abc123', guild: GA, inviter: ana, uses: 0, maxUses: 0, channel: casino, expiresTimestamp: null, temporary: false };
        await evento('inviteCreate').execute(inv); await evento('inviteDelete').execute(inv);
    });

    // ---------------------------------------------------------------- 4) comandos «!» (por mensaje, como antes de los slash)
    const prefijoCmds = [...client.commands.values()];
    const mod = personas.mod;
    for (const cmd of prefijoCmds) {
        const nombres = [cmd.name, ...(cmd.aliases || [])];
        for (const [quien, etiqueta] of [[leo, 'miembro'], [mod, 'staff']]) {
            await prueba('Comandos «!»', `!${cmd.name} (${etiqueta})`, async () => {
                const llamadas = [[], [`<@${eva.id}>`], [`<@${eva.id}>`, '10m', 'motivo de prueba'], ['x'.repeat(1900)], ['@everyone', '-1', '0', '99999999999999999999']];
                const desde = client.eventos.length; const msgs = casino.messages.cache.size;
                for (const a of llamadas) {
                    const menc = a.some((x) => x.startsWith('<@')) ? [eva] : [];
                    await decir(quien, `!${nombres[0]} ${a.join(' ')}`.trim(), { menciones: menc });
                }
                if (!respuestas(desde) && casino.messages.cache.size <= msgs + llamadas.length) return 'el comando «!» no contesta nada en ninguna de sus 5 formas de uso';
            });
        }
    }
    // Si el cliente aún no tenía los comandos «!» cargados, lo apunto.
    if (!prefijoCmds.length) salida.push('RARO | Comandos «!» | client.commands vacío en el simulador | no se probaron');

    // ---------------------------------------------------------------- 5) caminos tontos con los slash
    const esAdmin = (j) => j.default_member_permissions != null && j.default_member_permissions !== '0';
    const DIOS = /permiso|permission|staff|admin|solo (los|el|puede)|only|no puedes|can.?t|moderador|moderator|necesitas|need|manage|gestionar/i;
    const ABSURDOS = ['   ', '<@&1> @everyone `x` ${y} {{z}} \u202e', 'a'.repeat(1900), '😀'.repeat(60), "'; DROP TABLE x; --", '🐉'];
    function crear(json, ll, actor, ops, canal = casino) {
        const i = interaccionBase(sim, { usuario: actor, canal, tipo: 2 });
        i.commandName = json.name; i.commandType = json.type || 1; i.isCommand = () => true; i.isChatInputCommand = () => true;
        i.options = opcionesDe(ops); i.options._sub = ll.sub; i.options._grupo = ll.grupo;
        return i;
    }
    const chat = lista.filter((j) => (j.type || 1) === 1);
    const nombreLl = (j, ll) => `/${j.name}${ll.grupo ? ` ${ll.grupo}` : ''}${ll.sub ? ` ${ll.sub}` : ''}`;
    // 5.1 comandos de admin pulsados por un miembro normal
    const sinFiltro = [];
    for (const j of chat.filter(esAdmin)) for (const ll of llamadas(j, sim)) {
        await prueba('Sin permisos', `${nombreLl(j, ll)} como miembro normal`, async () => {
            const i = crear(j, ll, leo, ll.ops); await ejecutar(i, `${nombreLl(j, ll)} sin permisos (leo)`);
            const txt = i._salidas.map((m) => [m.content, ...(m.embeds || []).map((e) => `${e.title || ''} ${e.description || ''}`)].join(' ')).join(' ') + (i._modal ? ' VENTANA' : '');
            if (i._modal) return 'un miembro sin permisos recibe la ventana del comando de admin (revisar que al enviarla se compruebe el permiso)';
            if (!DIOS.test(txt)) { sinFiltro.push(nombreLl(j, ll)); return `un miembro sin permisos recibe esto: «${txt.replace(/\s+/g, ' ').slice(0, 110)}»`; }
        });
    }
    // 5.2 datos absurdos
    for (const j of chat) for (const ll of llamadas(j, sim)) {
        const subJson = ((ll.grupo ? (j.options.find((o) => o.name === ll.grupo)?.options || []) : j.options || []).find((o) => o.name === ll.sub) || j);
        const campos = (subJson.options || []).filter((o) => o.type === 3 || o.type === 4 || o.type === 10);
        if (!campos.length) continue;
        await prueba('Datos absurdos', `${nombreLl(j, ll)}`, async () => {
            for (const absurdo of ABSURDOS.slice(0, 4)) {
                const ops = [...ll.ops];
                for (const o of campos.filter((x) => x.type === 3 && !x.choices?.length)) { const v = absurdo.slice(0, o.max_length || 6000); const k = ops.findIndex((x) => x.name === o.name); if (k >= 0) ops[k] = { ...ops[k], value: v }; else ops.push({ name: o.name, type: 3, value: v }); }
                const actor = esAdmin(j) ? personas.dueno : leo;
                const i = crear(j, ll, actor, ops); await ejecutar(i, `${nombreLl(j, ll)} absurdo «${absurdo.slice(0, 12)}»`);
            }
            for (const o of campos.filter((x) => x.type !== 3)) for (const v of [o.min_value ?? 0, o.max_value ?? 2147483647, o.min_value != null ? o.min_value - 1 : -5]) {
                const ops = ll.ops.filter((x) => x.name !== o.name).concat([{ name: o.name, type: o.type, value: v }]);
                const i = crear(j, ll, esAdmin(j) ? personas.dueno : leo, ops); await ejecutar(i, `${nombreLl(j, ll)} número ${o.name}=${v}`);
            }
        });
    }
    // 5.3 sin oro: leo gasta todo y prueba los juegos
    await prueba('Sin oro', 'leo (sin oro) apuesta y compra en todo', async () => {
        for (const j of chat.filter((x) => ['casino', 'shop', 'rich', 'games', 'companion', 'pets', 'daily'].includes(x.name))) for (const ll of llamadas(j, sim)) {
            const ops = ll.ops.map((o) => (/amount|bet|apuesta|cantidad/.test(o.name) ? { ...o, value: 1000000 } : o));
            const i = crear(j, ll, leo, ops); await ejecutar(i, `${nombreLl(j, ll)} sin oro (leo)`);
        }
    });
    // 5.4 pulsar dos veces a la vez
    await prueba('Doble pulsación', 'cada comando de juego lanzado dos veces a la vez', async () => {
        for (const j of chat.filter((x) => !esAdmin(x) && !['play', 'lyrics', 'queue'].includes(x.name))) for (const ll of llamadas(j, sim).slice(0, 4)) {
            const a = crear(j, ll, ana, ll.ops), b = crear(j, ll, ana, ll.ops);
            await Promise.all([ejecutar(a, `${nombreLl(j, ll)} doble A`), ejecutar(b, `${nombreLl(j, ll)} doble B`)]);
        }
    });
    // 5.5 botones y menús: pulsar dos veces el mismo, botón viejo, botón inventado
    const compo = (id, tipo = 2) => ({ type: tipo, custom_id: id });
    async function pulsar(actor, c, msg, { simultaneo = 1, nombre }) {
        const hechos = [];
        for (let n = 0; n < simultaneo; n++) {
            const i = interaccionBase(sim, { usuario: actor, canal: casino, tipo: 3 });
            i.customId = c.custom_id; i.message = msg; i.componentType = c.type; i.isMessageComponent = () => true; i._mensaje = msg;
            i.isButton = () => c.type === 2;
            if (c.type !== 2) { i.isAnySelectMenu = () => true; i.isSelectMenu = () => true; i.isStringSelectMenu = () => c.type === 3; i.values = [c.options?.[0]?.value].filter(Boolean); }
            i.update = async (p) => { if (i.replied || i.deferred) { fallo('responde dos veces', 'update() después de responder'); throw new Error('InteractionAlreadyReplied'); } i.replied = true; await msg.edit(p); i._salidas.push(msg); };
            i.deferUpdate = async () => { if (i.replied || i.deferred) { fallo('responde dos veces', 'deferUpdate() después de responder'); throw new Error('InteractionAlreadyReplied'); } i.deferred = true; };
            hechos.push(i);
        }
        await Promise.all(hechos.map((i, k) => ejecutar(i, `${nombre}${simultaneo > 1 ? ` (a la vez ${k + 1})` : ''}`)));
        return hechos;
    }
    await prueba('Botones tontos', 'botones y menús inventados o de un mensaje que ya no existe', async () => {
        const msg = await casino.send({ content: 'viejo' }); const mudos = [];
        for (const id of ['', 'x', 'menu:abrir:', 'menu:noexiste:1', 'cas_bj:hit:999', 'tk:cerrar:123', 'cmp:ver:abc', 'cfg:x:y:z:w', 'cof_diez:1', 'shop:buy:zzz', 'grj:0:0', 'crt_ver:0', 'pse:x', 'emp:99', 'a'.repeat(100)]) {
            const [b] = await pulsar(leo, compo(id), msg, { nombre: `botón inventado «${id.slice(0, 20)}»` });
            const [m] = await pulsar(leo, compo(id, 3), msg, { nombre: `menú inventado «${id.slice(0, 20)}»` });
            if (b._primera == null && !b._salidas.length) mudos.push(`botón «${id.slice(0, 20)}»`);
            if (m._primera == null && !m._salidas.length) mudos.push(`menú «${id.slice(0, 20)}»`);
        }
        salida.push(`INFO | Botones tontos | sin respuesta (Discord diría «La aplicación no ha respondido») | ${mudos.join(' · ')}`);
    });
    // Para pulsar dos veces a la vez los botones que de verdad salen: arranco /menu, /casino y /compi como leo.
    await prueba('Doble pulsación', 'cada botón de /menu, /casino, /companion y /shop pulsado dos veces a la vez', async () => {
        for (const nombre of ['menu', 'casino', 'companion', 'shop', 'pets', 'start']) {
            const j = chat.find((x) => x.name === nombre); if (!j) continue;
            for (const ll of llamadas(j, sim).slice(0, 2)) {
                const i = crear(j, ll, ana, ll.ops); await ejecutar(i, `${nombreLl(j, ll)} (para pulsar dos veces)`);
                const msg = i._salidas[i._salidas.length - 1]; if (!msg) continue;
                for (const fila of msg.components || []) for (const c of fila.components || []) {
                    if (c.disabled || !c.custom_id || c.style === 5) continue;
                    await pulsar(ana, c, msg, { simultaneo: 2, nombre: `${nombreLl(j, ll)} → ${c.custom_id.slice(0, 30)}` });
                }
            }
        }
    });
    // Ventanas con datos absurdos: envío las que salen de pulsar botones de /menu y /setup.
    await prueba('Ventanas', 'ventanas vacías o absurdas al enviarlas', async () => {
        for (const nombre of ['menu', 'configure', 'setup', 'ticket', 'shop']) {
            const j = chat.find((x) => x.name === nombre); if (!j) continue;
            const ll = llamadas(j, sim)[0]; const i = crear(j, ll, personas.dueno, ll.ops); await ejecutar(i, `${nombreLl(j, ll)} (para ventanas)`);
            const msg = i._salidas[i._salidas.length - 1]; if (!msg) continue;
            for (const fila of msg.components || []) for (const c of fila.components || []) {
                if (c.disabled || !c.custom_id || c.style === 5 || c.type !== 2) continue;
                const [b] = await pulsar(personas.dueno, c, msg, { nombre: `${nombreLl(j, ll)} → ${c.custom_id.slice(0, 30)} (por si abre ventana)` });
                if (!b._modal) continue;
                for (const valor of ['', '   ', 'x'.repeat(4000), '-1', '<@&1> @everyone', '😀']) {
                    const m = interaccionBase(sim, { usuario: personas.dueno, canal: casino, tipo: 5 });
                    m.isModalSubmit = () => true; m.customId = b._modal.custom_id; m.message = msg; m.isFromMessage = () => true;
                    const campos = new Map();
                    for (const f of b._modal.components || []) for (const x of f.components || []) campos.set(x.custom_id, valor);
                    m.fields = { getTextInputValue: (k) => campos.get(k) ?? '', fields: campos, getField: (k) => ({ value: campos.get(k) }) };
                    m.update = async (p) => { if (m.replied || m.deferred) throw new Error('InteractionAlreadyReplied'); m.replied = true; await msg.edit(p); m._salidas.push(msg); };
                    m.deferUpdate = async () => { m.deferred = true; };
                    await ejecutar(m, `ventana ${b._modal.custom_id} con «${valor.slice(0, 10)}»`);
                }
            }
        }
    });

    // ---------------------------------------------------------------- 6) combate a medias: nunca un callejón (3A)
    // Torre con un combate ya abierto → el aviso «Ya estás en un combate» debe traer «Abandonar», y pulsarlo lo cierra.
    await prueba('Combates', 'torre con un combate a medias: «Abandonar» lo cierra', async () => {
        const combate = cargar('utils/combate.js');
        const ColeccionMascotas = cargar('models/ColeccionMascotas.js');
        const yo = personas.ana;
        await ColeccionMascotas.updateOne({ guildId: GA.id, userId: yo.id }, { $setOnInsert: { mascotas: [{ id: 'gato', estrellas: 1, afinidad: 0 }], equipada: 'gato' } }, { upsert: true });
        const torre = chat.find((j) => j.name === 'games');
        const ll = torre && llamadas(torre, sim).find((x) => x.grupo === 'fight' && x.sub === 'tower');
        if (!ll) return 'no encuentro /jugar combate torre';
        const i1 = crear(torre, ll, yo, ll.ops); await ejecutar(i1, '/jugar combate torre (1.ª vez, ana)');
        if (!combate.enJuego.get(`${GA.id}:${yo.id}`)) return 'la torre no empezó ningún combate';
        const i2 = crear(torre, ll, yo, ll.ops); await ejecutar(i2, '/jugar combate torre (2.ª vez, ana)');
        const boton = i2._salidas.flatMap((m) => (m.components || []).flatMap((f) => f.components || [])).find((c) => /^cbt_r:/.test(c.custom_id || ''));
        if (!boton) return '«Ya estás en un combate» sin botón «Abandonar»';
        await pulsar(yo, boton, i2._salidas[0], { nombre: 'cbt_r (Abandonar desde el aviso)' });
        await dormir(50);
        if (combate.enJuego.get(`${GA.id}:${yo.id}`) && combate.partidas.has(combate.enJuego.get(`${GA.id}:${yo.id}`))) return 'tras «Abandonar» sigue en el combate';
        return null;
    });

    // ---------------------------------------------------------------- resultado
    fs.writeFileSync(path.join(__dirname, 'cobertura.txt'), salida.join('\n'));
    const cuenta = (t) => salida.filter((l) => l.startsWith(t)).length;
    process.stdout.write(`Eventos y caminos tontos: ${salida.length} pruebas · OK ${cuenta('OK')} · FALLA ${cuenta('FALLA')} · RARO ${cuenta('RARO')}\n`);
};
