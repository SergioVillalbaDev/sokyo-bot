// 🖥️ Demo del panel en local: la API de verdad (api/server.js) con el Discord simulado del simulador
// (scripts/simulador/discordFalso.js), MongoDB local y sesiones de staff de prueba. Sin Discord ni la Pi.
//   node scripts/demo-panel/demo.js            (ver scripts/demo-panel/README.md)
// Variables: DEMO_PUERTO (3100), MONGO_URI (…/sokyo_demo), DEMO_CONSERVAR=1 (no borrar la base al arrancar).
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const RAIZ = path.join(__dirname, '..', '..');
process.chdir(RAIZ);

const PUERTO = Number(process.env.DEMO_PUERTO || 3100);
const BASE = `http://localhost:${PUERTO}`;
// Nada del .env real: la demo no debe tocar Discord, Stripe ni la base de producción.
process.env.PORT = String(PUERTO);
process.env.FRONTEND_URL = BASE;
process.env.JWT_SECRET = process.env.DEMO_JWT_SECRET || crypto.randomBytes(32).toString('hex');
delete process.env.API_KEY;
delete process.env.TRUST_PROXY;
process.env.STRIPE_SECRET_KEY = '';
process.env.BACKUP_AUTOMATICO = 'no';
process.env.INSTALACION_AUTOMATICA = 'no';
process.env.DESCRIPCION_AUTOMATICA = 'no';
process.env.TOPGG_WEBHOOK_AUTH = process.env.TOPGG_WEBHOOK_AUTH || 'demo';
// «propietario» es propietario del bot (ve el grupo Propietario y todos los servidores).
const PROPIETARIO_ID = '600000000000000009';
process.env.OWNER_IDS = PROPIETARIO_ID;

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sokyo_demo?replicaSet=rs0&directConnection=true';

const mongoose = require('mongoose');
const { PermissionsBitField, ChannelType } = require('discord.js');
const { crearCliente } = require('../simulador/discordFalso.js');
const { firmarToken } = require('../../utils/auth.js');

const NOMBRES = ['alex', 'lucia', 'mario', 'sofia', 'hugo', 'valeria', 'dani', 'paula', 'sergio_gg', 'nora', 'iker', 'carla',
    'tomás', 'irene', 'pablo', 'marta', 'kai', 'zoe', 'ruben', 'aitana', 'leo_dev', 'noa', 'adrián', 'elena', 'bruno', 'alba',
    'gael', 'vega', 'oliver', 'julia'];
const dias = (n) => new Date(Date.now() - n * 864e5);
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function miembroExtra(g, client, id, nombre, roles = []) {
    // Reutiliza el constructor del simulador: un usuario nuevo y un miembro con permisos básicos.
    const u = client.users.cache.get(id) || (() => {
        const base = client.users.cache.first();
        const x = { ...base, id, username: nombre, globalName: nombre, displayName: nombre, tag: nombre, bot: false,
            createdAt: dias(azar(40, 2000)), createdTimestamp: dias(azar(40, 2000)).getTime(), toString: () => `<@${id}>` };
        client.users.cache.set(id, x);
        return x;
    })();
    const plantilla = g.members.cache.get('600000000000000002'); // «ana», miembro normal
    const F = PermissionsBitField.Flags;
    const cache = new (require('discord.js').Collection)(roles.map((r) => [r.id, r]));
    const m = { ...plantilla, id, user: u, nickname: null, joinedAt: dias(azar(1, 300)), permissions: new PermissionsBitField(F.ViewChannel | F.SendMessages) };
    Object.defineProperty(m, 'displayName', { get: () => m.nickname || u.globalName || u.username });
    m.roles = {
        cache,
        get highest() { return [...cache.values()].reduce((a, r) => (r.position > a.position ? r : a), g.roles.everyone); },
        async add(r) { const rid = typeof r === 'string' ? r : r.id; const x = g.roles.cache.get(rid); if (x) cache.set(rid, x); return m; },
        async remove(r) { cache.delete(typeof r === 'string' ? r : r.id); return m; },
        async set() { return m; },
    };
    m.toString = () => `<@${id}>`;
    g.members.cache.set(id, m);
    return m;
}

async function sembrar(sim) {
    const { client, GA, GB, personas } = sim;
    const R = (n) => require(path.join(RAIZ, 'models', `${n}.js`));
    const ServidorConfig = R('ServidorConfig');
    // Nébula Gaming es Pro (de por vida) y «Otro servidor» Free: así se prueban los dos planes.
    await ServidorConfig.create({ guildId: GA.id, idioma: 'es', esPremium: true, plan: 'pro', premiumHasta: null });
    await ServidorConfig.create({ guildId: GB.id, idioma: 'en' });
    await require(path.join(RAIZ, 'utils', 'textosPorDefecto.js')).adaptarTextosAlIdioma(GA.id, 'es').catch(() => {});
    await require(path.join(RAIZ, 'utils', 'textosPorDefecto.js')).adaptarTextosAlIdioma(GB.id, 'en').catch(() => {});

    // Propietario del bot, también miembro (sin roles) para que la ficha y «Mi cuenta» funcionen.
    const prop = miembroExtra(GA, client, PROPIETARIO_ID, 'propietario');
    prop.user.username = 'propietario';

    // Más gente en el servidor de ejemplo.
    const roles = [...GA.roles.cache.values()];
    const vip = roles.find((r) => r.name === 'VIP');
    const color = roles.find((r) => r.name === 'Color');
    const gente = NOMBRES.map((n, i) => miembroExtra(GA, client, String(610000000000000000n + BigInt(i)), n, i % 5 === 0 ? [vip] : i % 3 === 0 ? [color] : []));
    GA.memberCount = GA.members.cache.size;

    // Configuración rápida (todo lo que sabe montar el bot), como el simulador.
    const setup = require(path.join(RAIZ, 'utils', 'setupRapido.js'));
    const { respuestas, error } = setup.validar({ idioma: 'es', tipo: 'gaming', modulos: [...setup.MODULOS || []], rolStaffId: `${GA.id}1` }, GA);
    if (error) console.warn('setup:', error);
    else await setup.aplicar(client, GA, respuestas).catch((e) => console.warn('setup:', e.message));
    const casino = GA.channels.cache.find((c) => c.name === 'casino');
    await ServidorConfig.updateOne({ guildId: GA.id }, { $set: {
        'compis.anime': true, 'tienda.activo': true,
        'tienda.productos': [{ id: 'p1', nombre: 'Color dorado', rolId: `${GA.id}2`, precio: 500, horas: 0, stock: null, activo: true, emoji: '🌈', descripcion: '' },
            { id: 'p2', nombre: 'VIP 7 días', rolId: `${GA.id}4`, precio: 800, horas: 168, stock: 5, activo: true, emoji: '👑', descripcion: '' }],
        'grupos.activo': true, 'confesiones.activo': true, 'confesiones.canalId': casino.id, 'casino.canalId': casino.id,
    } });
    require(path.join(RAIZ, 'utils', 'config.js')).invalidateConfig?.(GA.id);

    // Oro, XP y actividad.
    const eco = require(path.join(RAIZ, 'utils', 'economia.js')).en(GA.id);
    const ActividadUsuario = R('ActividadUsuario');
    const todos = [personas.dueno, personas.ana, personas.mod, personas.eva, ...gente.map((m) => m.user)];
    for (const [i, u] of todos.entries()) {
        await eco.darOro(u.id, azar(50, 20000)).catch(() => {});
        const xp = Math.max(0, 40000 - i * 1200 + azar(0, 900));
        await ActividadUsuario.create({ guildId: GA.id, userId: u.id, usuarioTag: u.username, mensajesTotal: Math.round(xp / 20), xp,
            nivel: Math.floor(Math.sqrt(xp / 100)), ultimoMensajeFecha: dias(azar(0, 6)), xpTemporada: Math.round(xp / 7) }).catch(() => {});
    }

    // Estadísticas de 30 días (gráficas de Analítica).
    const EstadisticaDiaria = R('EstadisticaDiaria');
    for (let d = 29; d >= 0; d--) {
        const f = dias(d);
        await EstadisticaDiaria.create({ guildId: GA.id, dia: f.toISOString().slice(0, 10), fecha: f, miembros: GA.memberCount - Math.round(d / 3),
            mensajes: azar(200, 900), entradas: azar(0, 6), salidas: azar(0, 3), ticketsAbiertos: azar(0, 4), ticketsCerrados: azar(0, 4),
            sanciones: azar(0, 2), activos: azar(8, 30) }).catch(() => {});
    }

    // Tickets con conversación (abiertos, en espera y cerrados).
    const Ticket = R('Ticket');
    const Mensaje = R('Mensaje');
    const catTickets = GA.channels.cache.find((c) => c.name === 'tickets');
    const casos = [
        ['No me llega el rol al verificarme', 'Soporte', 'Abierto', 'Alta', 0],
        ['Reportar a un usuario por spam', 'Reporte', 'Abierto', 'Normal', 1],
        ['¿Cómo funciona la tienda?', 'Dudas', 'Abierto', 'Baja', 2],
        ['Problema con el casino', 'Soporte', 'Cerrado', 'Normal', 5],
        ['Solicitud de colaboración', 'Partners', 'Cerrado', 'Normal', 9],
    ];
    for (const [i, [titulo, motivo, estado, prioridad, haceDias]] of casos.entries()) {
        const autor = gente[i].user;
        const canal = GA._crearCanal(`ticket-${autor.username}`, ChannelType.GuildText, catTickets?.parentId || null);
        await Ticket.create({ guildId: GA.id, canalId: canal.id, creadorId: autor.id, creadorNombre: autor.username, motivo, titulo,
            descripcion: titulo, prioridad, estado, fechaCreacion: dias(haceDias), fechaCierre: estado === 'Cerrado' ? dias(haceDias - 1) : null,
            asignadoA: i % 2 ? personas.mod.id : null, asignadoNombre: i % 2 ? 'mod' : null, esperaRespuesta: estado === 'Abierto' && i !== 1,
            ultimoMensajeUsuario: dias(haceDias), valoracionCSAT: estado === 'Cerrado' ? 5 - i % 2 : null });
        const conversacion = [[autor, `Hola, ${titulo.toLowerCase()}.`], [personas.mod, '¡Hola! Ahora lo miro, dame un momento.'], [autor, 'Gracias 🙏']];
        for (const [j, [quien, texto]] of conversacion.entries()) {
            await Mensaje.create({ ticketId: canal.id, usuario: quien.username, usuarioId: quien.id, contenido: texto, fecha: new Date(dias(haceDias).getTime() + j * 6e4) });
        }
    }

    // Registro, sanciones, reportes y sugerencias.
    const Log = R('Log');
    const entradas = [['Entradas', 'Miembro nuevo', '#2ecc71'], ['Salidas', 'Miembro se fue', '#e67e22'], ['Mensajes', 'Mensaje borrado', '#e74c3c'],
        ['Mensajes', 'Mensaje editado', '#3498db'], ['Moderación', 'Aviso', '#f1c40f'], ['Seguridad', 'Acceso al panel concedido', '#9b59b6']];
    for (let i = 0; i < 40; i++) {
        const [categoria, accion, colorLog] = entradas[i % entradas.length];
        const u = gente[i % gente.length].user;
        await Log.create({ guildId: GA.id, categoria, accion, usuario: u.username, detalles: `${accion} · #general`, color: colorLog, fecha: dias(i / 3) });
    }
    const Sancion = R('Sancion');
    for (const [i, accion] of ['aviso', 'aviso', 'timeout', 'expulsion', 'ban'].entries()) {
        const u = gente[10 + i].user;
        await Sancion.create({ guildId: GA.id, usuarioId: u.id, usuarioTag: u.username, moderadorId: personas.mod.id, moderadorTag: 'mod', accion,
            motivo: ['Spam en #general', 'Lenguaje ofensivo', 'Flood de emojis', 'Publicidad', 'Raid'][i], duracionMin: accion === 'timeout' ? 60 : 0,
            fecha: dias(i * 2), activa: accion === 'timeout' });
    }
    const Reporte = R('Reporte');
    await Reporte.create({ guildId: GA.id, reportanteId: gente[2].id, reportanteTag: gente[2].user.username, reportadoId: gente[14].id, reportadoTag: gente[14].user.username,
        canalId: GA.systemChannelId, mensajeContenido: 'únete a mi servidor discord.gg/xxxx', motivo: 'Publicidad por privado' });
    const Sugerencia = R('Sugerencia');
    for (const [i, texto] of ['Un canal para memes', 'Torneos de casino los viernes', 'Más colores en la tienda', 'Evento de Halloween'].entries()) {
        await Sugerencia.create({ guildId: GA.id, autorId: gente[i].id, autor: gente[i].user.username, texto, votos_pos: azar(1, 20), votos_neg: azar(0, 5),
            estado: ['pendiente', 'revision', 'aceptada', 'rechazada'][i] });
    }

    // 2.9.14: textos largos sin espacios, como los que escriben los servidores de verdad (letras sueltas, filas de
    // «****», emojis y markdown). Sirven para comprobar que el panel no se sale de los lados en el móvil
    // (scripts/demo-panel/anchoMovil.js).
    const LARGO = '╭─── F I C H A  D E  P R E S E N T A C I Ó N ───╮\n**************************************************************\n'
        + '»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»»\n✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸✨🌸\n'
        + '**Nombre:** __~~ejemplo~~__ https://ejemplo.com/una/direccion/muy/larga/sin/espacios/para/probar/que/no/se/sale\n'
        + 'Edad:\nDe dónde eres:\n══════════════════════════════════════════════════════════';
    await ServidorConfig.updateOne({ guildId: GA.id }, { $set: { 'presentaciones.activo': true, 'presentaciones.modo': 'plantilla', 'presentaciones.plantilla': LARGO } });
    require(path.join(RAIZ, 'utils', 'config.js')).invalidateConfig?.(GA.id);
    await R('Presentacion').create({ guildId: GA.id, autorId: gente[5].id, autor: gente[5].user.username, respuestas: [{ pregunta: 'Preséntate', respuesta: LARGO }] });
    await R('Confesion').create({ guildId: GA.id, autorId: gente[6].id, texto: LARGO });
    await Sugerencia.create({ guildId: GA.id, autorId: gente[7].id, autor: gente[7].user.username, texto: LARGO, estado: 'pendiente' });
    await Log.create({ guildId: GA.id, categoria: 'Mensajes', accion: 'Mensaje borrado', usuario: gente[8].user.username, detalles: LARGO, color: '#e74c3c', fecha: new Date() });
    await Reporte.create({ guildId: GA.id, reportanteId: gente[3].id, reportanteTag: gente[3].user.username, reportadoId: gente[9].id, reportadoTag: gente[9].user.username,
        canalId: GA.systemChannelId, mensajeContenido: LARGO, motivo: LARGO });
}

function enlaces() {
    // 2.9.2: el panel lee `owner` del propio token (como al entrar con Discord), así la sesión de propietario ve su grupo.
    const sesion = (id, username) => firmarToken({ id, username, avatar: null, staff: true, owner: id === PROPIETARIO_ID }, process.env.JWT_SECRET, 60 * 60 * 24 * 30);
    return {
        dueno: { id: '600000000000000001', url: `${BASE}/?staff=1&token=${sesion('600000000000000001', 'dueno')}`, que: 'dueño del servidor «Nébula Gaming» (administrador)' },
        propietario: { id: PROPIETARIO_ID, url: `${BASE}/?staff=1&token=${sesion(PROPIETARIO_ID, 'propietario')}`, que: 'propietario del bot (grupo Propietario, todos los servidores)' },
        mod: { id: '600000000000000004', url: `${BASE}/?staff=1&token=${sesion('600000000000000004', 'mod')}`, que: 'moderador con el rol Staff' },
    };
}

async function main() {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 }).catch((e) => {
        console.error(`❌ No llego a MongoDB (${MONGO_URI}): ${e.message}\n   Arráncalo: docker start sokyo-mongo  ·  o  node C:\\sokyo\\mongo\\mongo.js`);
        process.exit(1);
    });
    const sim = crearCliente();
    const { client } = sim;
    for (const f of fs.readdirSync(path.join(RAIZ, 'slash')).filter((x) => x.endsWith('.js'))) {
        try { const c = require(path.join(RAIZ, 'slash', f)); if (c.data && c.execute) client.slashCommands.set(c.data.name, c); } catch { /* opcional */ }
    }
    if (!process.env.DEMO_CONSERVAR) {
        await mongoose.connection.db.dropDatabase();
        console.log('🌱 Sembrando el servidor de ejemplo «Nébula Gaming»…');
        await sembrar(sim);
    } else {
        console.log('♻️  DEMO_CONSERVAR=1: se usa la base tal cual (los miembros extra no existen en el Discord simulado).');
    }
    if (!fs.existsSync(path.join(RAIZ, 'sokyo-panelFRONTEND', 'dist', 'index.html'))) {
        console.warn('⚠️  Falta el panel compilado: npm --prefix sokyo-panelFRONTEND run build');
    }
    require(path.join(RAIZ, 'api', 'server.js'))(client);
    const e = enlaces();
    fs.writeFileSync(path.join(__dirname, 'sesiones.json'), JSON.stringify({ base: BASE, ...e }, null, 2));
    console.log(`\n✅ Demo lista en ${BASE}\n`);
    for (const [quien, d] of Object.entries(e)) console.log(`   ${quien.padEnd(12)} (${d.que}):\n   ${d.url}\n`);
    console.log('   Los enlaces también están en scripts/demo-panel/sesiones.json (para Playwright).');
}

main().catch((e) => { console.error(e); process.exit(1); });
