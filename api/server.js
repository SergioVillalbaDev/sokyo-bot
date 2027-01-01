const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ChannelType, PermissionsBitField, AttachmentBuilder, ActionRowBuilder, ButtonStyle } = require('discord.js');
const { extensionImagen, imagenDeDataUrl, ERROR_NO_IMAGEN } = require('../utils/imagenes.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Ticket = require('../models/Ticket.js');
const Mensaje = require('../models/Mensaje.js');
const Log = require('../models/Log.js');
const RolePanel = require('../models/RolePanel.js');
const TipoSancion = require('../models/TipoSancion.js');
const Sancion = require('../models/Sancion.js');
const ActividadUsuario = require('../models/ActividadUsuario.js');
const RegistroMensaje = require('../models/RegistroMensaje.js');
const TarjetaPersonal = require('../models/TarjetaPersonal.js');
const CatalogoPresets = require('../models/CatalogoPresets.js');
const MensajeEntrada = require('../models/MensajeEntrada.js');
const Reporte = require('../models/Reporte.js');
const AnuncioProgramado = require('../models/AnuncioProgramado.js');
const AnuncioPreset = require('../models/AnuncioPreset.js');
const { publicarPanel: publicarPanelVerificacion } = require('../utils/verificacion.js');
const { publicarPanel: publicarPanelEmbudo } = require('../utils/embudo.js');
const { enviarBienvenida, enviarDespedida, enviarExtra } = require('../utils/bienvenida.js');
const { abrirTicketDesdeReporte, reportesParaPanel } = require('../utils/reportes.js');
const { construirMensaje, sanearEmbed, embedTieneContenido, embedTieneAlgo, sanearEstiloBoton, nombreArchivoSeguro } = require('../utils/embeds.js');
const { cerrarTicket, reabrirTicket, construirTranscriptHTML, generarTranscriptPDF } = require('../utils/ticketManager.js');
const ia = require('../utils/ia.js');
const { publicarPanel } = require('../utils/rolePanelManager.js');
const { aplicarSancion, aplicarSancionMasiva, revocarSancion } = require('../utils/moderationManager.js');
const { construirBuffer } = require('../utils/niveles.js');
const { disenoDe, invalidarCatalogo, sanearDiseno, opcionesDeDiseno } = require('../utils/catalogoTarjetas.js');
const { firmarToken, verificarToken, secretoGuardado } = require('../utils/auth.js');
const cuenta = require('../utils/cuenta.js');
const { errorRolesNuevos, errorJerarquiaStaff, rolesQueDaElBot, errorRolPeligroso } = require('../utils/permisos.js');
const billing = require('../utils/billing.js');
const { limite } = require('../utils/limites.js');
const { construirAnalitica } = require('../utils/analitica.js');
const { enviarResumen } = require('../utils/resumenDiario.js');
const { adaptarTextosAlIdioma, textoDeFabrica } = require('../utils/textosPorDefecto.js');
const { version: VERSION } = require('../package.json');

// Commit que se está ejecutando: lo publica /api/estado para comprobar desde fuera
// (y desde deploy/deploy.sh) que un despliegue ha arrancado de verdad.
let COMMIT = null;
try {
    COMMIT = require('child_process').execSync('git rev-parse --short HEAD', { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch { /* sin git (p. ej. copia sin .git) */ }

module.exports = (client) => {
    const app = express();
    // Rutas con mayúsculas y minúsculas distintas (CAL-0002): Express no las distingue por
    // defecto, pero el filtro de servidor, la tabla de áreas (utils/areasRutas.js) y el
    // historial sí, y «/api/CONFIG/<otro>/…» se colaba sin comprobar nada. Tiene que ir antes
    // de la primera ruta (Express crea su router con esta opción) y cada Router de api/
    // lleva también { caseSensitive: true } (no la hereda; lo vigila un test).
    app.set('case sensitive routing', true);
    const port = process.env.PORT || 3000;
    const API_KEY = process.env.API_KEY;

    // En producción el bot va detrás de un proxy/HTTPS (Nginx, Cloudflare…). Sin esto
    // express-rate-limit vería la IP del proxy y no la real del visitante. Se activa
    // con TRUST_PROXY en el .env (p. ej. 1 = un salto). En local se deja sin tocar.
    if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

    // --- Configuración del Portal del Cliente (login con Discord) ---
    const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID;
    const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
    const OAUTH_REDIRECT_URI = process.env.OAUTH_REDIRECT_URI || `http://localhost:${port}/api/auth/discord/callback`;
    const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
    // El valor de ejemplo de .env.example es público: con él cualquiera podría
    // firmarse una sesión de propietario, así que se trata como si faltara. Sin
    // secreto propio se usa la API_KEY o, si tampoco hay, uno aleatorio que se
    // guarda en .jwt-secret: así las sesiones sobreviven a reinicios y despliegues.
    const jwtPropio = process.env.JWT_SECRET && process.env.JWT_SECRET !== 'cambia-este-secreto-de-sesion' ? process.env.JWT_SECRET : null;
    const JWT_SECRET = jwtPropio || API_KEY || secretoGuardado(path.join(__dirname, '..', '.jwt-secret'));
    if (!jwtPropio && !API_KEY) {
        console.warn('⚠️ JWT_SECRET no está definido (o es el valor de ejemplo): las sesiones se firman con el secreto guardado en .jwt-secret.');
    }

    // Las sesiones duran 30 días y se renuevan solas mientras se usen (ver renovarSesion).
    const DURACION_SESION = 60 * 60 * 24 * 30;

    // IDs de Discord del/los PROPIETARIO(s): ven absolutamente TODO (todos los
    // servidores y tickets), sin el filtrado del staff. Separados por comas.
    const { OWNER_IDS } = require('../utils/propietarios.js'); // .env + fijos (utils/propietarios.js)

    // IDs con permiso de DIFUSIÓN: pueden mandar mensajes/embeds a un servidor
    // concreto o a TODOS los servidores del bot. Exclusivo de estas IDs.
    const BROADCAST_IDS = new Set((process.env.BROADCAST_IDS || '').split(',').map((s) => s.trim()).filter(Boolean));

    // --- Secretos obligatorios en producción ---
    // TRUST_PROXY ya se usa en este archivo como señal de "estamos detrás de un
    // proxy/HTTPS real" (ver arriba). La reutilizamos aquí: en ese entorno NO
    // toleramos arrancar sin JWT_SECRET/API_KEY propios, porque si faltan el
    // servidor cae al secreto por defecto (público, está en el repo) o deja la
    // API sin proteger.
    if (process.env.TRUST_PROXY && (!process.env.JWT_SECRET || !process.env.API_KEY)) {
        console.error('🔴 Faltan JWT_SECRET y/o API_KEY en el .env de producción. Defínelos (valores propios y secretos) antes de arrancar.');
        process.exit(1);
    }

    // --- CORS: solo el panel y la tienda, nunca cualquier origen ---
    const ORIGENES_PERMITIDOS = [FRONTEND_URL, ...(process.env.CORS_EXTRA_ORIGINS || '').split(',').map((s) => s.trim())].filter(Boolean);
    app.use(cors({
        origin(origin, callback) {
            // Sin origin (curl, apps nativas, la propia tienda servida en el mismo origen) o en la whitelist.
            // callback(null, false) en vez de un Error: así cors() simplemente omite las cabeceras
            // (el navegador bloquea la respuesta) sin propagar una excepción con stack trace al cliente.
            callback(null, !origin || ORIGENES_PERMITIDOS.includes(origin));
        },
        exposedHeaders: ['X-Sokyo-Token', 'X-Sokyo-Cambio'], // sesión renovada (ver renovarSesion) y cambio apuntado (historial)
    }));

    // --- CABECERAS DE SEGURIDAD (helmet) ---
    // Añade cabeceras que protegen frente a ataques comunes (clickjacking, sniffing…).
    // - contentSecurityPolicy (CAL-0049): solo se ejecutan scripts de esta misma web (los del build del panel y la
    //   landing). Las páginas que pinta el servidor con un script pequeño dentro (/s/<slug>, /servidores, /estado,
    //   /novedades, /ayuda, la tienda y la vuelta de Spotify) lo tienen permitido solo a ellas (`CON_SCRIPT_PROPIO`).
    //   Imágenes de cualquier https (Discord, AniList, Tenor…); nada de plugins, <base> ni formularios a otras webs, y
    //   la web no se puede meter en un marco ajeno. Sin `upgrade-insecure-requests`: rompería la prueba en local (http).
    // - crossOriginResourcePolicy cross-origin → el panel (otro origen) debe poder
    //   cargar las imágenes servidas en /uploads.
    const CON_SCRIPT_PROPIO = /^\/(s\/|servidores\/?$|estado\/?$|novedades\/?$|ayuda(\/|$)|tienda\.html$|api\/portal\/spotify\/)/;
    app.use(helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", (req) => (CON_SCRIPT_PROPIO.test(req.path) ? "'unsafe-inline'" : "'self'")],
                scriptSrcAttr: ["'none'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
                mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
                fontSrc: ["'self'", 'data:'],
                // https: el panel descarga imágenes de fuera para prepararlas (fondos de tarjeta, GIF de Tenor/Giphy…).
                connectSrc: ["'self'", 'data:', 'blob:', 'https:'],
                workerSrc: ["'self'", 'blob:'],
                manifestSrc: ["'self'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'self'"],
            },
        },
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    }));
    // --- WEBHOOK DE STRIPE ---
    // DEBE ir ANTES de express.json: Stripe firma el cuerpo CRUDO y hay que
    // verificarlo sin parsear. Es público (lo llama Stripe, no el panel).
    app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
        if (!billing.getStripe()) return res.status(503).end();
        let event;
        try {
            event = billing.construirEvento(req.body, req.headers['stripe-signature']);
        } catch (e) {
            console.error('🔴 Webhook de Stripe inválido:', e.message);
            return res.status(400).send(`Webhook Error: ${e.message}`);
        }
        try {
            await billing.procesarEvento(event, client);
        } catch (e) {
            // 2.5.2: un fallo al guardar (la base de datos no responde un momento…) devuelve 500 para que Stripe lo
            // reintente; antes se contestaba «recibido» y el pago se quedaba sin activar. Cada evento se puede repetir.
            console.error('🔴 Error procesando webhook de Stripe:', e.message);
            return res.status(500).json({ received: false });
        }
        res.json({ received: true });
    });

    app.use(express.json({ limit: '12mb' })); // suficiente para imágenes/gifs en base64
    // 2.0.1: nada de operadores de MongoDB en lo que llega ({ "$ne": null } en vez de un id): se quitan las
    // claves que empiezan por «$» a cualquier profundidad. Ninguna petición buena las lleva.
    const sinDolar = (v, n = 0) => {
        if (n > 20 || !v || typeof v !== 'object') return v;
        for (const k of Object.keys(v)) { if (k.startsWith('$')) delete v[k]; else sinDolar(v[k], n + 1); }
        return v;
    };
    app.use((req, res, next) => { sinDolar(req.body); next(); });
    // 2.7.28: nada de /api en la caché del navegador ni 304 (traía una sesión vieja: utils/sinCacheApi.js).
    app.use('/api', require('../utils/sinCacheApi.js').sinCacheApi);
    // Con el panel en inglés, los errores de la API salen en inglés (utils/erroresApi.js).
    app.use('/api', require('../utils/erroresApi.js').middlewareErrores);

    // --- HEALTH-CHECK (público, sin login ni rate-limit) ---
    // Pensado para un monitor externo (UptimeRobot, healthchecks.io…) que lo
    // consulte cada pocos minutos y avise si algo se cae. Devuelve 200 solo si
    // TODO está sano: servidor vivo + base de datos conectada + bot en Discord.
    // Si Mongo o Discord están caídos devuelve 503 → el monitor te alerta.
    const musicaSalud = () => {
        try {
            const e = require('../utils/musica.js').estadoServidorMusica();
            return { conectado: e.conectado, version: e.version, desactualizado: e.desactualizado, vozRechazada: e.vozRechazada, youtubeBloqueado: e.youtubeBloqueado, cuentaYoutube: e.cuentaYoutube };
        } catch { return null; }
    };
    app.get('/api/health', (req, res) => {
        const mongoOk = mongoose.connection.readyState === 1; // 1 = conectado
        const discordOk = !!(client && typeof client.isReady === 'function' && client.isReady());
        const ok = mongoOk && discordOk;
        res.status(ok ? 200 : 503).json({
            ok,
            uptime: Math.round(process.uptime()),
            mongo: mongoOk ? 'up' : 'down',
            discord: discordOk ? 'up' : 'down',
            // Servidor de música: si está encendido y su versión (Discord exige 4.2+).
            musica: musicaSalud(),
            // 2.3.1: ¿se puede añadir el bot desde su perfil? (publico = «Public Bot» en el portal de Discord)
            instalacion: (() => { const e = require('../utils/invitar.js').estado; return { publico: e.publico, enlace: e.enlace, error: e.error }; })(),
            // 2.4.0: última copia de seguridad automática (fecha) y si la última falló.
            copia: require('../utils/copiaAuto.js').resumen(),
            ts: new Date().toISOString(),
        });
    });

    // Carpeta donde se guardan las imágenes subidas para los paneles, servida públicamente.
    const uploadsDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    // 2.0.1: lo subido solo se ve como imagen; aunque alguien colara otra cosa, el navegador no la ejecuta.
    app.use('/uploads', express.static(uploadsDir, {
        setHeaders: (res) => { res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"); res.setHeader('X-Content-Type-Options', 'nosniff'); },
    }));

    // 2.9.24: fotos de perfil y portadas (datos/perfil, fuera de git). Nombre nuevo en cada subida: caché larga.
    const carpetaPerfil = require('./routes/perfil.js').CARPETA;
    if (!fs.existsSync(carpetaPerfil)) fs.mkdirSync(carpetaPerfil, { recursive: true });
    app.use('/perfil-img', express.static(carpetaPerfil, {
        maxAge: '30d', immutable: true,
        setHeaders: (res) => { res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox"); res.setHeader('X-Content-Type-Options', 'nosniff'); },
    }));

    // Páginas estáticas propias (p. ej. la tienda en public/tienda.html), servidas
    // en el MISMO origen que la API para evitar problemas de CORS con el token.
    app.use(express.static(path.join(__dirname, '..', 'public')));

    // App de Android (app-android/): la web declara que confía en ella para que
    // se abra a pantalla completa, sin barra de dirección. Va aparte porque
    // express.static no sirve carpetas que empiezan por punto. ANDROID_CERT_SHA256
    // (separadas por comas) solo hace falta si la APK se firma con otra clave.
    const huellasAndroid = (process.env.ANDROID_CERT_SHA256 || 'EC:3F:93:F3:7B:41:9C:12:39:72:3E:13:E1:1F:B5:3B:B2:B3:49:93:4D:DE:83:0B:39:68:87:53:E5:40:DE:F9')
        .split(',').map((h) => h.trim().toUpperCase()).filter(Boolean);
    app.get('/.well-known/assetlinks.json', (req, res) => {
        res.json([{
            relation: ['delegate_permission/common.handle_all_urls'],
            target: { namespace: 'android_app', package_name: 'studio.sokyo.panel', sha256_cert_fingerprints: huellasAndroid },
        }]);
    });

    if (!API_KEY) {
        console.warn('⚠️  API_KEY no está definida en el .env: la API solo acepta sesiones de Discord (sin acceso por clave).');
    }
    if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
        console.warn('⚠️  DISCORD_CLIENT_ID/SECRET no definidos: el Portal del Cliente (login con Discord) estará desactivado.');
    }

    // --- LÍMITE DE PETICIONES (rate limiting) ---
    // Evita que alguien martillee la API (fuerza bruta del login, abuso de endpoints…).
    // OJO: el webhook de Stripe se registró ANTES, así que NO pasa por estos límites.
    // El panel hace polling, por eso el límite general es holgado.
    const limitadorGeneral = rateLimit({ keyGenerator: require('../utils/ipCliente.js').claveLimite,
        windowMs: 60 * 1000,           // ventana de 1 minuto
        max: 600,                      // 600 peticiones/min por IP
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Demasiadas peticiones, espera un momento.' },
    });

    // Mucho más estricto en el login/OAuth: ahí no hay polling y es lo que más se abusa.
    const limitadorAuth = rateLimit({ keyGenerator: require('../utils/ipCliente.js').claveLimite,
        windowMs: 60 * 1000,
        max: 30,                       // 30 intentos/min por IP
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Demasiados intentos de inicio de sesión, espera un minuto.' },
    });

    app.use('/api/auth', limitadorAuth);   // primero el específico del login
    app.use('/api', limitadorGeneral);     // y el general para el resto de la API

    // Accesos al panel dados a una persona (1.13.0, models/AccesoPersona.js), en vigor.
    const AccesoPersona = require('../models/AccesoPersona.js');
    const vigentes = () => ({ $or: [{ expiraEn: null }, { expiraEn: { $gt: new Date() } }] });
    const concesionDe = (guildId, userId) => AccesoPersona.findOne({ guildId, userId, ...vigentes() }).lean().catch(() => null);

    // Calcula en qué servidores (de los que tiene el bot) el usuario es staff:
    // tiene el rol de soporte configurado, o permiso de gestionar canales / admin.
    async function guildsDelStaff(userId) {
        const out = [];
        const concedidos = new Set((await AccesoPersona.find({ userId, ...vigentes() }).select('guildId').lean().catch(() => [])).map((c) => c.guildId));
        for (const [, g] of client.guilds.cache) {
            try {
                const member = await g.members.fetch(userId);
                const cfg = await ServidorConfig.findOne({ guildId: g.id });
                const tieneRol = cfg && cfg.rolStaffId && member.roles.cache.has(cfg.rolStaffId);
                const tieneAcceso = cfg && Array.isArray(cfg.rolesPanelAcceso) && cfg.rolesPanelAcceso.some((id) => member.roles.cache.has(id));
                const esAdmin = member.permissions.has(PermissionsBitField.Flags.ManageChannels)
                    || member.permissions.has(PermissionsBitField.Flags.Administrator);
                if (tieneRol || tieneAcceso || esAdmin || concedidos.has(g.id)) out.push({ id: g.id, nombre: g.name, icono: g.iconURL({ size: 128 }) || null });
            } catch { /* el usuario no es miembro de ese servidor */ }
        }
        return out;
    }

    // Los servidores del staff y el rango de propietario se recalculan en cada
    // petición (con una caché corta) en vez de fiarse del token, que dura 7 días:
    // así quien pierde el rol de staff pierde también el acceso al panel al momento.
    const accesoStaff = new Map();
    function guildsDelStaffCacheado(userId) {
        const ahora = Date.now();
        const entrada = accesoStaff.get(userId);
        if (entrada && ahora - entrada.t < 60 * 1000) return entrada.p;
        if (accesoStaff.size > 500) accesoStaff.clear();
        const p = guildsDelStaff(userId).then((gs) => gs.map((g) => g.id)).catch(() => []);
        accesoStaff.set(userId, { t: ahora, p });
        return p;
    }

    // Idioma en el que mira el panel quien hace la petición (cabecera X-Sokyo-Lang);
    // si no la manda, el del bot en ese servidor. Para textos que genera la API.
    function idiomaPanel(req, cfg) {
        const pedido = String(req.get('x-sokyo-lang') || '').slice(0, 2).toLowerCase();
        return ['es', 'en'].includes(pedido) ? pedido : ((cfg && cfg.idioma) || 'en');
    }

    // Renovación automática: si la sesión se emitió hace más de un día, la respuesta
    // lleva una nueva (otros 30 días) en X-Sokyo-Token y el panel la guarda. Así no
    // caduca nunca mientras se use al menos una vez al mes.
    function renovarSesion(res, sesion) {
        const restante = (sesion.exp || 0) - Math.floor(Date.now() / 1000);
        if (restante > DURACION_SESION - 60 * 60 * 24) return;
        const { exp, ...datos } = sesion;
        res.set('X-Sokyo-Token', firmarToken(datos, JWT_SECRET, DURACION_SESION));
    }

    // Red de seguridad (CAL-0002): «/api/CONFIG/…» o «/api/Soporte/…» nunca son rutas de
    // verdad; se cortan aquí, antes de los filtros de servidor, de área y del historial.
    app.use('/api', (req, res, next) => {
        if (require('../utils/areasRutas.js').mayusculasEnRuta(req.path)) return res.status(404).json({ error: 'No encontrado' });
        next();
    });

    // 2.7.27: interruptores de los propietarios (utils/funciones.js). Lo que guarda una función en pausa en ese servidor
    // da 423 con un texto claro (el panel lo enseña); leer sigue funcionando y no se borra nada.
    require('../utils/funciones.js').iniciar();
    app.use('/api', require('../utils/funciones.js').middlewareApi({
        // Con «solo pruebas»: el servidor del recurso cuando la petición no lo dice (por su id o por su canal).
        resolver: async (req) => {
            const AR = require('../utils/areasRutas.js');
            const regla = AR.areaDeRuta(req.method, req.path) || { modelo: null, area: null };
            const r = await AR.servidoresAComprobar(req, regla, {
                buscarDoc: (modelo, id) => require(`../models/${modelo}.js`).findById(id).select('guildId').lean().catch(() => null),
                guildDeCanal: async (sf) => client.channels.cache.get(sf)?.guildId
                    || (await Ticket.findOne({ canalId: sf }).select('guildId').lean().catch(() => null))?.guildId || null,
            });
            return r.servidores || [];
        },
    }));

    // --- AUTENTICACIÓN del panel de staff ---
    // Acepta: (1) sesión de staff (JWT con staff:true) acotada a SUS servidores, o
    //         (2) la API key del propietario (acceso total), por retrocompatibilidad.
    app.use('/api', async (req, res, next) => {
        if (req.path === '/estado') return next();          // health check público
        if (req.path.startsWith('/auth')) return next();    // flujo OAuth (público)
        if (req.path.startsWith('/portal')) return next();  // portal: su propio middleware
        if (req.path.startsWith('/spotify')) return next(); // callback OAuth de Spotify (verificado por state)
        if (req.path === '/topgg/voto') return next();     // webhook de top.gg (verificado por TOPGG_WEBHOOK_AUTH)

        // (1) ¿Sesión de staff por JWT?
        const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

        // (0) Clave de soporte (1.23.0, utils/accesoSoporte.js): solo para /api/soporte/…
        // En el historial de cambios sale como «Equipo de Sokyo».
        const accesoSoporte = require('../utils/accesoSoporte.js');
        if (accesoSoporte.pareceClave(bearer)) {
            const a = await accesoSoporte.verificar(bearer).catch(() => null);
            const no = accesoSoporte.permiso(a, req.method, req.path);
            if (no) return res.status(no.codigo).json({ error: no.error });
            req.staff = { id: 'soporte', username: 'Equipo de Sokyo', staff: true, owner: false, soporte: true, guilds: client.guilds.cache.map((g) => g.id) };
            return next();
        }
        const sesion = bearer ? verificarToken(bearer, JWT_SECRET) : null;
        if (sesion && sesion.staff) {
            const owner = OWNER_IDS.has(sesion.id);
            const broadcaster = BROADCAST_IDS.has(sesion.id);
            const guilds = owner ? client.guilds.cache.map((g) => g.id) : await guildsDelStaffCacheado(sesion.id);
            req.staff = { ...sesion, owner, broadcaster, guilds };
            renovarSesion(res, { ...sesion, owner, broadcaster });
            if (owner) return next(); // el PROPIETARIO lo ve todo, sin filtros
            // Un difusor llega a los endpoints de difusión aunque no sea de sus servidores.
            if (broadcaster && req.path.startsWith('/broadcast')) return next();
            // Acotamos por servidor: si la petición apunta a un guildId, debe ser de los suyos.
            const guildIds = guilds;
            const enQuery = req.query.guildId;
            const enRuta = (req.path.match(/^\/config\/([^/]+)/i) || [])[1];
            const enBody = req.body && req.body.guildId; // p. ej. crear rol/panel o asignar miembro
            // TODOS los que vengan, no solo el primero (CAL-0015: «?guildId=<mío>» no tapa el de la ruta).
            const objetivos = [enQuery, enRuta, enBody].filter((g) => g !== undefined && g !== null && g !== '');
            if (objetivos.some((g) => !guildIds.includes(g))) {
                return res.status(403).json({ error: 'No tienes acceso a ese servidor' });
            }
            return next();
        }

        // (2) API key del propietario
        // 2.0.1: sin API_KEY la API ya NO queda abierta: solo se entra con sesión (lo de arriba). Para probar en
        // local sin clave, SOKYO_API_ABIERTA=si en el .env.
        if (!API_KEY) {
            if (process.env.SOKYO_API_ABIERTA === 'si') return next();
            return res.status(401).json({ error: 'Inicia sesión con Discord para usar el panel.', code: bearer ? 'session_invalid' : 'sin_sesion' });
        }
        const enviada = req.headers['x-api-key'] || bearer;
        if (enviada !== API_KEY) {
            // Distinguimos el motivo para que el panel muestre el mensaje correcto:
            // - Había un token (Bearer) pero no es válido -> sesión caducada/ inválida.
            // - No había token -> es la API key (VITE_API_KEY) la que no coincide.
            if (bearer) {
                return res.status(401).json({
                    error: 'Tu sesión ha caducado o no es válida. Cierra sesión y vuelve a entrar con Discord.',
                    code: 'session_invalid',
                });
            }
            return res.status(401).json({
                error: 'La clave del panel (VITE_API_KEY) no coincide con la API_KEY del bot.',
                code: 'apikey_mismatch',
            });
        }
        next();
    });

    // --- Votos de top.gg (1.10.0, utils/votos.js) ---
    // top.gg llama aquí con cada voto, con la clave TOPGG_WEBHOOK_AUTH en Authorization.
    // Se contesta enseguida: si tardamos, top.gg lo reintenta (los repetidos no premian).
    app.post('/api/topgg/voto', async (req, res) => {
        const votos = require('../utils/votos.js');
        if (!votos.webhookConfigurado()) return res.status(503).json({ error: 'Votos no configurados' });
        if (!votos.autorizacionValida(req.headers.authorization)) return res.status(401).json({ error: 'No autorizado' });
        const voto = votos.leerVoto(req.body);
        if (!voto) return res.status(400).json({ error: 'Voto no válido' });
        res.json({ ok: true });
        votos.procesarVoto(client, voto).catch((e) => console.error('top.gg · voto:', e.message));
    });

    // --- 2.0.0: ÁREA del panel por ruta (utils/areasRutas.js). Cada petición del staff (no los
    // propietarios ni la clave de soporte) a una ruta con área exige tener esa área en ese servidor,
    // aunque llame a la API a mano. El servidor sale de la ruta/query/cuerpo, del recurso por id
    // (sorteo, anuncio…) o del canal (tickets por canalId).
    app.use('/api', async (req, res, next) => {
        if (!req.staff || req.staff.owner || req.staff.soporte) return next();
        const AR = require('../utils/areasRutas.js');
        const regla = AR.areaDeRuta(req.method, req.path);
        if (!regla) return next();
        // El del recurso cuenta SIEMPRE, aunque el cliente mande otro guildId (CAL-0015).
        const r = await AR.servidoresAComprobar(req, regla, {
            buscarDoc: (modelo, id) => require(`../models/${modelo}.js`).findById(id).select('guildId').lean().catch(() => null),
            guildDeCanal: async (sf, area) => {
                const canal = client.channels.cache.get(sf);
                if (canal?.guildId) return canal.guildId;
                // Ticket cuyo canal ya no existe (transcripción de uno cerrado): su servidor, del propio ticket.
                if (area === 'tickets') return (await Ticket.findOne({ canalId: sf }).select('guildId').lean().catch(() => null))?.guildId || null;
                return null;
            },
        });
        if (r.noEncontrado) return res.status(404).json({ error: 'No encontrado' });
        // Sin servidor concreto (listas de todos los suyos): solo si tiene esa área en todos.
        const servidores = r.servidores.length ? r.servidores : (req.staff.guilds || []);
        for (const g of servidores) {
            if (!(await tieneAreaAcceso(req, g, regla.area))) return res.status(403).json({ error: 'No tienes acceso a esta sección del panel', codigo: 'area', area: regla.area });
        }
        return next();
    });

    // --- Historial de cambios del panel: apunta lo que cambia cada guardado ---
    app.use('/api', require('../utils/historialCambios.js').middlewareHistorial());

    // --- Middleware de sesión del Portal: valida el token de Discord del usuario ---
    const portalAuth = (req, res, next) => {
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const usuario = verificarToken(token, JWT_SECRET);
        if (!usuario) return res.status(401).json({ error: 'Sesión no válida o caducada', code: 'session_invalid' });
        req.usuario = usuario;
        renovarSesion(res, usuario);
        next();
    };

    // --- Sistema de economía y tienda (rutas en api/routes/economia.js) ---
    app.use('/api', require('./routes/economia.js')({ portalAuth, client }));

    // --- Sistema de música (rutas en api/routes/musica.js) ---
    app.use('/api', require('./routes/musica.js')({ portalAuth, client, tieneAreaAcceso }));

    // --- Canales de voz temporales (rutas en api/routes/vozTemporal.js) ---
    app.use('/api', require('./routes/vozTemporal.js')({ client }));

    // --- Playlists de usuario (guardadas en BD) ---
    app.use('/api', require('./routes/playlists.js')({ portalAuth, client }));

    // --- Spotify OAuth y browsing de playlists ---
    app.use('/api', require('./routes/spotify.js')({ portalAuth }));

    // --- Endurecimiento: acota las acciones por ticket (por canalId) ---
    // Si la petición viene de un staff, el ticket debe pertenecer a uno de SUS
    // servidores. Con la API key del propietario no aplica (acceso total).
    const scopeTicket = async (req, res, next) => {
        if (!req.staff || req.staff.owner) return next();
        const canalId = req.params.canalId || req.params.ticketId;
        if (!canalId) return next();
        try {
            const ticket = await Ticket.findOne({ canalId }).select('guildId');
            if (!ticket || !(req.staff.guilds || []).includes(ticket.guildId)) {
                return res.status(403).json({ error: 'No tienes acceso a este ticket' });
            }
            next();
        } catch (e) {
            console.error('Error verificando acceso al ticket:', e);
            res.status(500).json({ error: 'Error de verificación' });
        }
    };

    // --- Endurecimiento: acota las acciones por panel (por su id). El panel debe
    // pertenecer a uno de los servidores del staff. El dueño/API key no aplica. ---
    const scopePanel = async (req, res, next) => {
        if (!req.staff || req.staff.owner) return next();
        try {
            const panel = await RolePanel.findById(req.params.id).select('guildId');
            if (!panel || !(req.staff.guilds || []).includes(panel.guildId)) {
                return res.status(403).json({ error: 'No tienes acceso a este panel' });
            }
            next();
        } catch (e) {
            console.error('Error verificando acceso al panel:', e);
            res.status(500).json({ error: 'Error de verificación' });
        }
    };

    // Versión genérica del acotado por recurso (mismo patrón) para cualquier modelo
    // con campo guildId, identificado por :id en la ruta.
    const scopeRecurso = (Modelo, etiqueta) => async (req, res, next) => {
        if (!req.staff || req.staff.owner) return next();
        try {
            const doc = await Modelo.findById(req.params.id).select('guildId');
            if (!doc || !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: `No tienes acceso a este ${etiqueta}` });
            }
            next();
        } catch (e) {
            console.error('Error verificando acceso al recurso:', e);
            res.status(500).json({ error: 'Error de verificación' });
        }
    };

    // ¿El solicitante puede MODERAR en este servidor? Dueño del bot / API key: sí.
    // Staff: necesita permiso de Discord (banear/expulsar/aislar o administrador) en ESE servidor.
    async function puedeModerar(req, guildId) {
        if (!req.staff || req.staff.owner) return true;
        if (!guildId) return false;
        try {
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return false;
            const member = await guild.members.fetch(req.staff.id);
            const P = PermissionsBitField.Flags;
            if (member.permissions.has(P.Administrator) || member.permissions.has(P.BanMembers)
                || member.permissions.has(P.KickMembers) || member.permissions.has(P.ModerateMembers)) return true;
            // Roles de moderación configurados en el panel.
            const cfg = await ServidorConfig.findOne({ guildId });
            const rolesMod = (cfg && cfg.rolesModeracion) || [];
            if (rolesMod.some((id) => member.roles.cache.has(id))) return true;
            return !!(await concesionDe(guildId, req.staff.id))?.moderar;
        } catch { return false; }
    }

    // Middleware: exige permiso de moderación (el guildId va en query o body).
    const exigeModerador = async (req, res, next) => {
        const guildId = (req.body && req.body.guildId) || req.query.guildId;
        if (!guildId) {
            if (!req.staff || req.staff.owner) return next(); // dueño/API key sin servidor concreto
            return res.status(400).json({ error: 'Indica un servidor' });
        }
        if (await puedeModerar(req, guildId)) return next();
        return res.status(403).json({ error: 'Necesitas permiso de moderación en este servidor' });
    };

    // Como scopeRecurso pero además exige permiso de moderación sobre el guild del recurso.
    const scopeModRecurso = (Modelo, etiqueta) => async (req, res, next) => {
        if (!req.staff || req.staff.owner) return next();
        try {
            const doc = await Modelo.findById(req.params.id).select('guildId');
            if (!doc || !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: `No tienes acceso a este ${etiqueta}` });
            }
            if (!(await puedeModerar(req, doc.guildId))) {
                return res.status(403).json({ error: 'Necesitas permiso de moderación en este servidor' });
            }
            next();
        } catch (e) {
            console.error('Error verificando moderación del recurso:', e);
            res.status(500).json({ error: 'Error de verificación' });
        }
    };

    // ¿El solicitante tiene acceso al ÁREA indicada en este guild? Dueño/API key: sí.
    // Staff: Administrator, o su rol está en accesoAreas[area] (lista vacía = todos).
    // Además exige que el guild esté entre los suyos (igual que el resto de scopers).
    async function tieneAreaAcceso(req, guildId, area) {
        if (!req.staff || req.staff.owner) return true;
        if (!guildId || !(req.staff.guilds || []).includes(guildId)) return false;
        try {
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return false;
            const member = await guild.members.fetch(req.staff.id);
            if (member.permissions.has(PermissionsBitField.Flags.Administrator)) return true;
            const cfg = await ServidorConfig.findOne({ guildId });
            const lista = (cfg && cfg.accesoAreas && cfg.accesoAreas[area]) || [];
            if (lista.length === 0 || lista.some((id) => member.roles.cache.has(id))) return true;
            const dada = await concesionDe(guildId, req.staff.id); // acceso dado a esta persona
            return !!(dada && (dada.areas || []).includes(area));
        } catch { return false; }
    }

    // Igual que exigeArea, pero para rutas que solo saben el servidor después de
    // buscarlo (anuncios por id, emojis con el servidor por defecto…). Responde 403 y
    // devuelve true si el staff NO tiene esa área en ese servidor.
    async function sinArea(req, res, guildId, area) {
        if (await tieneAreaAcceso(req, guildId, area)) return false;
        res.status(403).json({ error: 'No tienes acceso a esta sección del panel' });
        return true;
    }

    // Para rutas que guardan ajustes de varias secciones a la vez (CAL-0013): pide el área de
    // cada ajuste que CAMBIA (utils/areasConfig.js), no la de toda la ruta. Responde 403 y
    // devuelve true si le falta alguna. `cambios` = { 'ruta.con.puntos': valor }.
    async function faltaAreaDeCambios(req, res, guildId, cambios) {
        if (!req.staff || req.staff.owner) return false;
        // Con los valores de fábrica del modelo (toObject): un campo que nunca se guardó no cuenta como cambio.
        const actual = (await ServidorConfig.findOne({ guildId }))?.toObject() || {};
        for (const area of require('../utils/areasConfig.js').areasQueCambian(cambios, actual)) {
            if (await sinArea(req, res, guildId, area)) return true;
        }
        return false;
    }
    // Solo comprueba que el servidor de la ruta es de los suyos; el área la mira la propia ruta
    // con faltaAreaDeCambios (depende de lo que cambie).
    const exigeStaffDe = (req, res, next) => {
        if (!req.staff || req.staff.owner) return next();
        if ((req.staff.guilds || []).includes(req.params.guildId)) return next();
        return res.status(403).json({ error: 'No tienes acceso a ese servidor' });
    };

    // Middleware: exige acceso al ÁREA indicada para escribir en la config del guild
    // (tomado de :guildId en la ruta, o de guildId en el body/query). A diferencia del
    // guardado de solo pertenencia al guild, esto respeta accesoAreas del panel: un
    // miembro del staff con acceso limitado (p. ej. solo a tickets) no puede tocar
    // secciones para las que no tiene el área concedida, aunque llame a la API directamente.
    const exigeArea = (area) => async (req, res, next) => {
        const guildId = req.params.guildId || (req.body && req.body.guildId) || req.query.guildId;
        if (!guildId) return res.status(400).json({ error: 'Indica un servidor' });
        if (await tieneAreaAcceso(req, guildId, area)) return next();
        return res.status(403).json({ error: 'No tienes acceso a esta sección del panel' });
    };

    // Confirmación doble de acciones peligrosas (1.13.0, utils/confirmacionPanel.js).
    const exigeConfirmacion = require('../utils/confirmacionPanel.js').crearExigeConfirmacion(client);

    // Categorías y canales del servidor (los cambios piden el área "config").
    app.use('/api', require('./routes/canales.js')({ client, exigeArea, exigeConfirmacion }));
    // Diagnóstico «¿Algo no funciona?» e historial de cambios con «Deshacer».
    app.use('/api', require('./routes/panelExtra.js')({ client, exigeArea, tieneAreaAcceso, idiomaPanel }));
    // 2.9.22: «Bot que habla» (sección del servidor) y sus bots ayudantes (solo propietarios).
    app.use('/api', require('./routes/voz.js')({ client }));
    // Cumpleaños, salón de la fama, grupos, clanes, confesiones, solicitudes, ausente,
    // mensajes fijos y canales con contadores (1.9.0).
    app.use('/api', require('./routes/modulos.js')({ client, exigeArea, tieneAreaAcceso }));
    // 1.34.0: catálogo de funciones, economía, uso y canal «Cómo funciona» (todo del catálogo).
    app.use('/api', require('./routes/experiencia.js')({ client, exigeArea, idiomaPanel }));
    app.use('/api', require('./routes/perfilBot.js')({ client, exigeArea }));
    // 🔔 Lo pendiente para la campana del panel (presentaciones, verificaciones, solicitudes, confesiones).
    app.use('/api', require('./routes/pendientes.js')({ tieneAreaAcceso }));
    // Acceso de soporte (1.23.0): solo con su clave o un propietario del bot.
    app.use('/api/soporte', (req, res, next) => (req.staff?.soporte || req.staff?.owner ? next() : res.status(403).json({ error: 'Solo el propietario del bot puede hacer esto.' })));
    // 2.9.17: el buzón de los propietarios, antes que «/soporte/:guildId».
    app.use('/api', require('./routes/buzon.js')({ client }));
    app.use('/api', require('./routes/soporte.js')({ client }));

    // Middleware: exige ser Administrator de Discord en el guild (o dueño/API key).
    // Reservado para operaciones que OTORGAN permisos a otros (quién modera, quién
    // entra al panel): no basta con tener acceso al área, hace falta ser admin real.
    const exigeAdmin = async (req, res, next) => {
        const guildId = req.params.guildId || (req.body && req.body.guildId) || req.query.guildId;
        if (!req.staff || req.staff.owner) return next();
        if (!guildId || !(req.staff.guilds || []).includes(guildId)) {
            return res.status(guildId ? 403 : 400).json({ error: guildId ? 'Sin acceso a ese servidor' : 'Indica un servidor' });
        }
        try {
            const guild = client.guilds.cache.get(guildId);
            const member = guild && await guild.members.fetch(req.staff.id).catch(() => null);
            if (member && member.permissions.has(PermissionsBitField.Flags.Administrator)) return next();
        } catch { /* cae al 403 de abajo */ }
        return res.status(403).json({ error: 'Necesitas ser administrador de este servidor' });
    };
    // Lo mismo, pero como pregunta: para rutas en las que solo UN ajuste es de administradores.
    async function esAdminServidor(req, guildId) {
        if (!req.staff || req.staff.owner) return true;
        const guild = client.guilds.cache.get(guildId);
        const member = guild && await guild.members.fetch(req.staff.id).catch(() => null);
        return !!(member && member.permissions.has(PermissionsBitField.Flags.Administrator));
    }

    // --- Setup rápido (1.11.0, utils/setupRapido.js): deja Sokyo funcionando con unas
    // preguntas. Solo administradores reales del servidor (exigeAdmin). El historial de
    // cambios lo apunta como un solo cambio, con «Deshacer».
    app.post('/api/config/:guildId/setup-rapido', exigeAdmin, async (req, res) => {
        try {
            const setup = require('../utils/setupRapido.js');
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const { respuestas, error, codigo } = setup.validar(req.body, guild);
            if (error) return res.status(400).json({ error, codigo });
            const faltan = setup.permisosQueFaltan(guild, respuestas);
            if (faltan.length) return res.status(400).json({ error: 'Al bot le faltan permisos en el servidor', codigo: 'permisos_bot', permisos: faltan });
            if (!setup.puedePasar(guild.id, Date.now(), respuestas.uno ? respuestas.modulos[0] : null)) {
                return res.status(429).json(respuestas.uno ? { error: 'Espera un par de segundos', codigo: 'esperaUno' } : { error: 'Espera un minuto antes de volver a pasar el setup rápido', codigo: 'espera' });
            }
            // Los detalles del resultado, en el idioma del panel que lo pide.
            const resultado = await setup.aplicar(client, guild, respuestas, { idiomaTextos: idiomaPanel(req, null) });
            res.json({ success: true, ...resultado });
        } catch (e) { console.error('Setup rápido:', e); res.status(500).json({ error: 'No se pudo completar el setup rápido' }); }
    });

    // --- Utilidades para el nonce anti-CSRF del login OAuth (cookie <-> state) ---
    function leerCookie(req, nombre) {
        const raw = req.headers.cookie || '';
        for (const parte of raw.split(';')) {
            const i = parte.indexOf('=');
            if (i === -1) continue;
            if (parte.slice(0, i).trim() === nombre) return decodeURIComponent(parte.slice(i + 1).trim());
        }
        return null;
    }
    function nonceValido(a, b) {
        if (!a || !b || a.length !== b.length) return false;
        try { return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); } catch { return false; }
    }

    // `state` de OAuth: tipo-nonce-hora-firma, solo con [a-z0-9-] para que ningún
    // cliente de Discord (web o app) tenga problemas con él. Vale 15 minutos.
    const firmaEstado = (datos) => crypto.createHmac('sha256', JWT_SECRET).update(`oauth:${datos}`).digest('hex').slice(0, 32);
    function firmarEstadoOAuth(tipo, nonce) {
        const datos = `${tipo}-${nonce}-${Date.now().toString(36)}`;
        return `${datos}-${firmaEstado(datos)}`;
    }
    function leerEstadoOAuth(state) {
        const partes = String(state || '').split('-');
        if (partes.length !== 4) return null;
        const [tipo, nonce, hora, firma] = partes;
        if (!['staff', 'tienda', 'portal'].includes(tipo)) return null;
        if (!nonceValido(firma, firmaEstado(`${tipo}-${nonce}-${hora}`))) return null;
        const edad = Date.now() - parseInt(hora, 36);
        if (!(edad >= 0 && edad < 15 * 60 * 1000)) return null;
        return { tipo, nonce };
    }

    // --- Anti-SSRF: las URLs de webhooks del staff solo pueden apuntar a internet (aviso al guardar;
    //     al mandar, utils/webhooks.js usa redSegura.pedirSeguro, que mira la IP al conectar) ---
    const { urlEsSegura } = require('../utils/redSegura.js');

    // ===================== PORTAL DEL CLIENTE (OAuth Discord) =====================

    // 1. Inicio del login: redirige a Discord
    app.get('/api/auth/discord', (req, res) => {
        if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
            return res.status(503).send('El login con Discord no está configurado en el servidor.'); // solo en la demo local (sin claves de Discord)
        }
        const tipo = ['staff', 'tienda'].includes(req.query.state) ? req.query.state : 'portal'; // staff / tienda / portal
        // Nonce anti-CSRF: viaja en el `state` firmado y en una cookie httpOnly. Si la
        // cookie llega al callback, tiene que coincidir (así nadie puede colar SU code
        // en la sesión de otro navegador). En el móvil la app de Discord puede volver
        // al callback en otro navegador sin esa cookie: entonces basta la firma.
        const nonce = crypto.randomBytes(12).toString('hex');
        res.cookie('sokyo_oauth_state', nonce, {
            httpOnly: true, sameSite: 'lax', secure: !!process.env.TRUST_PROXY, maxAge: 15 * 60 * 1000, path: '/',
        });
        const params = new URLSearchParams({
            client_id: DISCORD_CLIENT_ID,
            redirect_uri: OAUTH_REDIRECT_URI,
            response_type: 'code',
            scope: 'identify',
            state: firmarEstadoOAuth(tipo, nonce),
        });
        // URL de autorización oficial (sin /api): es la que la app de Discord del
        // móvil sabe abrir; la antigua daba "Invalid Form Body" al autorizar.
        res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
    });

    // 2. Callback: intercambia el code, obtiene el usuario y emite la sesión
    app.get('/api/auth/discord/callback', async (req, res) => {
        const { code } = req.query;
        const estado = leerEstadoOAuth(req.query.state);
        // Si el state no es válido no sabemos de dónde venía: se intenta deducir por
        // su prefijo para devolver al usuario a la pantalla de login correcta.
        const tipoRaw = estado ? estado.tipo : String(req.query.state || '').split(/[-.]/)[0];
        const esStaff = tipoRaw === 'staff';
        const esTienda = tipoRaw === 'tienda';
        const destino = (error) => (esStaff ? `${FRONTEND_URL}/?staff=1&error=${error}`
            : esTienda ? `${FRONTEND_URL}/cuenta?error=${error}#tienda`
            : `${FRONTEND_URL}/cuenta?error=${error}`);
        const cookieNonce = leerCookie(req, 'sokyo_oauth_state');
        res.clearCookie('sokyo_oauth_state', { path: '/' });
        // El usuario pulsó "Cancelar" en Discord.
        if (req.query.error === 'access_denied') return res.redirect(destino('denegado'));
        // Sin code, state caducado/falsificado, o una cookie de OTRO intento de login.
        if (!code || !estado || (cookieNonce && !nonceValido(estado.nonce, cookieNonce))) {
            return res.redirect(destino('oauth'));
        }
        try {
            const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: DISCORD_CLIENT_ID,
                    client_secret: DISCORD_CLIENT_SECRET,
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: OAUTH_REDIRECT_URI
                })
            });
            const tokenData = await tokenRes.json();
            if (!tokenData.access_token) throw new Error('No se recibió access_token de Discord');

            const userRes = await fetch('https://discord.com/api/users/@me', {
                headers: { Authorization: `Bearer ${tokenData.access_token}` }
            });
            const user = await userRes.json();
            const avatar = user.avatar
                ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
                : null;

            if (esStaff) {
                // Propietario: ve TODO. Staff normal: solo sus servidores.
                const esOwner = OWNER_IDS.has(user.id);
                const esBroadcaster = BROADCAST_IDS.has(user.id);
                const guilds = esOwner
                    ? client.guilds.cache.map((g) => g.id)
                    : (await guildsDelStaff(user.id)).map((g) => g.id);
                // Un difusor puro (no staff de ningún servidor) también puede entrar.
                if (!esOwner && !esBroadcaster && guilds.length === 0) {
                    return res.redirect(`${FRONTEND_URL}/?staff=1&error=nostaff`);
                }
                const sesion = firmarToken({ id: user.id, username: user.username, avatar, staff: true, owner: esOwner, broadcaster: esBroadcaster, guilds }, JWT_SECRET, DURACION_SESION);
                return res.redirect(`${FRONTEND_URL}/?staff=1&token=${sesion}`);
            }

            // Login desde la página de la tienda (servida por el propio Express):
            // volvemos a ella, en el mismo origen, con la sesión ya puesta.
            if (esTienda) {
                const sesion = firmarToken({ id: user.id, username: user.username, avatar }, JWT_SECRET, DURACION_SESION);
                return res.redirect(`${FRONTEND_URL}/cuenta?token=${sesion}#tienda`);
            }

            // Login del PORTAL del cliente ("Mi cuenta").
            const sesion = firmarToken({ id: user.id, username: user.username, avatar }, JWT_SECRET, DURACION_SESION);
            res.redirect(`${FRONTEND_URL}/cuenta?token=${sesion}`);
        } catch (error) {
            console.error('Error en el callback de OAuth:', error);
            res.redirect(destino('oauth'));
        }
    });

    // Entrada con un clic desde Discord (/cuenta): el bot da un código de un solo
    // uso (utils/cuenta.js) y aquí se cambia por una sesión normal del portal.
    app.get('/api/auth/magic', (req, res) => {
        const datos = cuenta.canjear(String(req.query.c || ''));
        if (!datos) return res.redirect(`${FRONTEND_URL}/cuenta?error=magic`);
        const sesion = firmarToken({ id: datos.id, username: datos.username, avatar: datos.avatar }, JWT_SECRET, DURACION_SESION);
        res.set('Cache-Control', 'no-store');
        res.redirect(`${FRONTEND_URL}/cuenta?token=${sesion}${datos.vista && datos.vista !== 'inicio' ? `#${datos.vista}` : ''}`);
    });

    // Del panel a «Mi cuenta» sin volver a entrar: con la sesión de staff se da una
    // del portal (solo con el usuario: sin servidores ni permisos del panel).
    app.post('/api/staff/mi-cuenta', (req, res) => {
        if (!req.staff || !req.staff.id) return res.status(400).json({ error: 'Esta sesión no tiene un usuario de Discord' });
        const { id, username, avatar } = req.staff;
        res.set('Cache-Control', 'no-store');
        res.json({ token: firmarToken({ id, username, avatar }, JWT_SECRET, DURACION_SESION) });
    });

    // ¿El usuario tiene Premium? Lo es si es miembro de algún servidor Premium.
    // (Los servidores premium suelen ser pocos, así que recorrerlos es barato.)
    async function usuarioEsPremium(userId) {
        const premium = await ServidorConfig.find({ esPremium: true }).select('guildId');
        for (const pg of premium) {
            const guild = client.guilds.cache.get(pg.guildId);
            if (!guild) continue;
            const miembro = guild.members.cache.get(userId) || await guild.members.fetch(userId).catch(() => null);
            if (miembro) return true;
        }
        return false;
    }

    // 3. Datos de la sesión actual
    app.get('/api/portal/yo', portalAuth, async (req, res) => {
        const esPremium = await usuarioEsPremium(req.usuario.id).catch(() => false);
        res.json({ id: req.usuario.id, username: req.usuario.username, avatar: req.usuario.avatar, esPremium });
    });

    // "Mi cuenta": resumen del usuario (inicio del portal) y recompensa diaria.
    app.use('/api', require('./routes/cuenta.js')({ portalAuth, client, usuarioEsPremium }));
    // 2.9.24: perfil de «Mi cuenta» (fotos, nombre, estado, etiquetas y widgets): solo el propio.
    app.use('/api', require('./routes/perfil.js')({ portalAuth, client }));

    // Tarjeta de rango personalizada del usuario (premium). Leer / guardar.
    app.get('/api/portal/tarjeta', portalAuth, async (req, res) => {
        try {
            const t = await TarjetaPersonal.findOne({ userId: req.usuario.id });
            res.json(t || {});
        } catch (error) {
            console.error('Error al leer tarjeta personal:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    app.put('/api/portal/tarjeta', portalAuth, async (req, res) => {
        try {
            const cambios = {};
            if (req.body.colorAcento !== undefined) cambios.colorAcento = req.body.colorAcento;
            if (req.body.fondoTipo !== undefined) cambios.fondoTipo = ['color', 'degradado', 'imagen'].includes(req.body.fondoTipo) ? req.body.fondoTipo : 'color';
            if (req.body.fondoColor !== undefined) cambios.fondoColor = req.body.fondoColor;
            if (req.body.colorSecundario !== undefined) cambios.colorSecundario = req.body.colorSecundario;
            if (req.body.preset !== undefined) cambios.preset = req.body.preset ? String(req.body.preset).slice(0, 40) : null;
            if (req.body.animado !== undefined) cambios.animado = !!req.body.animado;
            if (req.body.fondoImagen !== undefined) {
                const v = req.body.fondoImagen;
                // Solo un archivo subido o https (CAL-0028); la descarga pasa por redSegura (utils/rankCard.js).
                cambios.fondoImagen = fondoTarjetaValido(v);
            }
            const t = await TarjetaPersonal.findOneAndUpdate({ userId: req.usuario.id }, { $set: cambios }, { returnDocument: 'after', upsert: true });
            res.json({ success: true, tarjeta: t });
        } catch (error) {
            console.error('Error al guardar tarjeta personal:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // Subir el fondo de la tarjeta desde el ordenador (dataURL base64).
    app.post('/api/portal/tarjeta/upload', portalAuth, async (req, res) => {
        try {
            const img = imagenDeDataUrl(req.body?.datos); // por sus bytes, no por el tipo que dice
            if (!img) return res.status(400).json({ error: ERROR_NO_IMAGEN });
            const { buffer, ext } = img;
            if (buffer.length > 8 * 1024 * 1024) return res.status(400).json({ error: 'La imagen supera 8 MB' });
            const LS = require('../utils/limiteSubidas.js');
            const freno = LS.permitir(`u:${req.usuario.id}`, buffer.length, { dir: uploadsDir });
            if (freno) return res.status(429).json({ error: freno });
            const archivo = `tarjeta-${req.usuario.id}-${Date.now()}.${ext}`;
            fs.writeFileSync(path.join(uploadsDir, archivo), buffer);
            // Nunca se borra el fondo que tiene guardado en su tarjeta.
            const guardada = await TarjetaPersonal.findOne({ userId: req.usuario.id }).select('fondoImagen').lean().catch(() => null);
            LS.limpiarViejos(uploadsDir, `tarjeta-${req.usuario.id}-`, 3, { excepto: [guardada?.fondoImagen] });
            res.json({ success: true, url: `/uploads/${archivo}` });
        } catch (error) {
            console.error('Error al subir fondo de tarjeta:', error);
            res.status(500).json({ error: 'No se pudo subir la imagen' });
        }
    });

    // Previsualización REAL de la tarjeta: renderiza la misma imagen que el bot
    // (PNG, o GIF si el estilo es animado) con los ajustes ENVIADOS (sin guardar)
    // y el avatar del usuario. Devuelve la imagen binaria.
    // Fondo propio de la tarjeta: «/uploads/<archivo>» o una dirección https (CAL-0028), si no null.
    function fondoTarjetaValido(v) {
        return typeof v === 'string' && (/^\/uploads\/[\w.-]+$/.test(v) || /^https:\/\/\S+$/i.test(v)) ? v.slice(0, 500) : null;
    }
    app.post('/api/portal/tarjeta/preview', portalAuth, async (req, res) => {
        try {
            const esPremium = await usuarioEsPremium(req.usuario.id).catch(() => false);
            const b = req.body || {};
            const opc = {
                color: b.colorAcento || '#5865F2',
                fondoTipo: b.fondoTipo || 'color',
                fondoColor: b.fondoColor || '#1e2030',
                colorSecundario: b.colorSecundario || null,
                preset: b.preset || null,
                animado: !!b.animado,
            };
            // La imagen propia solo aplica con premium (igual que en el bot).
            if (b.fondoTipo === 'imagen') {
                if (esPremium) opc.fondoImagen = fondoTarjetaValido(b.fondoImagen);
                else opc.fondoTipo = b.colorSecundario ? 'degradado' : 'color';
            }
            // Un diseño del catálogo se ve como está ahora (con su imagen o GIF), igual que en el bot.
            const diseno = b.preset ? await disenoDe(String(b.preset)) : null;
            if (diseno) Object.assign(opc, opcionesDeDiseno(diseno));
            const r = await construirBuffer(opc, esPremium, {
                avatarURL: req.usuario.avatar, nombre: req.usuario.username,
                nivel: 12, rank: 1, xpActual: 600, xpNecesaria: 1000,
            });
            if (!r) return res.status(500).json({ error: 'No se pudo generar' });
            res.set('Content-Type', r.ext === 'gif' ? 'image/gif' : 'image/png');
            res.set('Cache-Control', 'no-store');
            res.send(r.buffer);
        } catch (error) {
            console.error('Error en previsualización de tarjeta:', error);
            res.status(500).json({ error: 'No se pudo generar la previsualización' });
        }
    });

    // Catálogo de presets para el PORTAL (qué hay disponible para los usuarios).
    app.get('/api/portal/presets', portalAuth, async (req, res) => {
        try {
            const cat = await CatalogoPresets.findOne({ clave: 'global' });
            res.json({ ocultos: cat?.ocultos || [], personalizados: cat?.personalizados || [] });
        } catch (error) {
            console.error('Error leyendo catálogo de presets:', error);
            res.json({ ocultos: [], personalizados: [] });
        }
    });

    // Catálogo de presets — gestión desde el PANEL DE ADMIN (protegido por el
    // middleware de /api: requiere sesión de staff o la API key del propietario).
    app.get('/api/presets-tarjeta', async (req, res) => {
        try {
            const cat = await CatalogoPresets.findOne({ clave: 'global' });
            res.json({ ocultos: cat?.ocultos || [], personalizados: cat?.personalizados || [] });
        } catch (error) {
            console.error('Error leyendo catálogo de presets:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Es GLOBAL (lo ven todos los servidores): solo los propietarios del bot lo cambian.
    const soloPropietario = (req, res) => {
        if (req.staff && req.staff.owner) return true;
        res.status(403).json({ error: 'Solo el propietario del bot puede cambiar el catálogo de diseños.' });
        return false;
    };
    app.put('/api/presets-tarjeta', async (req, res) => {
        try {
            if (!soloPropietario(req, res)) return;
            const b = req.body || {};
            const ocultos = Array.isArray(b.ocultos) ? b.ocultos.map(String).slice(0, 50) : [];
            const personalizados = (Array.isArray(b.personalizados) ? b.personalizados : []).slice(0, 50).map(sanearDiseno);
            const cat = await CatalogoPresets.findOneAndUpdate(
                { clave: 'global' }, { $set: { ocultos, personalizados } },
                { upsert: true, returnDocument: 'after' },
            );
            invalidarCatalogo();
            res.json({ success: true, ocultos: cat.ocultos, personalizados: cat.personalizados });
        } catch (error) {
            console.error('Error guardando catálogo de presets:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // Vista previa REAL de un diseño del catálogo (sin guardar): la misma imagen que el bot,
    // animada si el diseño lo es (o si el fondo es un GIF).
    app.post('/api/presets-tarjeta/preview', async (req, res) => {
        try {
            if (!soloPropietario(req, res)) return;
            const opc = opcionesDeDiseno(sanearDiseno(req.body || {}));
            const r = await construirBuffer(opc, true, {
                avatarURL: client.user ? client.user.displayAvatarURL({ extension: 'png', size: 256 }) : null,
                nombre: (req.staff && req.staff.username) || 'Sokyo',
                nivel: 12, rank: 1, xpActual: 600, xpNecesaria: 1000,
                idioma: idiomaPanel(req, null),
            });
            if (!r) return res.status(500).json({ error: 'No se pudo generar' });
            res.set('Content-Type', r.ext === 'gif' ? 'image/gif' : 'image/png');
            res.set('Cache-Control', 'no-store');
            res.send(r.buffer);
        } catch (error) {
            console.error('Error en la vista previa del diseño:', error);
            res.status(500).json({ error: 'No se pudo generar la vista previa' });
        }
    });

    // ===================== MENSAJE DE ENTRADA (solo propietarios del bot) =====================
    // El mensaje que manda el bot al entrar en un servidor (utils/onboarding.js). Es GLOBAL.
    // Las rutas usan `exigeOwner` (está con las demás rutas de propietario, más abajo).
    const onboarding = require('../utils/onboarding.js');
    const CANAL_ENTRADA = ['siempre', 'respaldo', 'nunca'];
    // Lo que llega del panel, saneado (textos recortados a los límites de Discord).
    function sanearMensajeEntrada(b = {}) {
        const textos = (x = {}) => ({
            titulo: String(x.titulo || '').trim().slice(0, 256),
            descripcion: String(x.descripcion || '').trim().slice(0, 2000),
        });
        return {
            activo: b.activo !== false,
            alDueno: b.alDueno !== false,
            alCanal: CANAL_ENTRADA.includes(b.alCanal) ? b.alCanal : 'respaldo',
            guiaCompleta: b.guiaCompleta !== false,
            es: textos(b.es), en: textos(b.en),
        };
    }
    app.get('/api/owner/mensaje-entrada', exigeOwner, async (req, res) => {
        try {
            const config = await onboarding.cargarMensajeEntrada({ forzar: true });
            res.json({ config, piezas: { es: onboarding.piezasMensajeEntrada('es'), en: onboarding.piezasMensajeEntrada('en') } });
        } catch (error) {
            console.error('Error leyendo el mensaje de entrada:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });
    app.put('/api/owner/mensaje-entrada', exigeOwner, async (req, res) => {
        try {
            const datos = sanearMensajeEntrada(req.body);
            if (datos.activo && !datos.alDueno && datos.alCanal === 'respaldo') datos.alCanal = 'siempre'; // si no va por privado, el respaldo es el canal
            await MensajeEntrada.findOneAndUpdate(
                { clave: 'global' }, { $set: { ...datos, actualizadoPor: req.staff.username || req.staff.id } },
                { upsert: true, returnDocument: 'after' },
            );
            onboarding.olvidarMensajeEntrada();
            res.json({ success: true, config: await onboarding.cargarMensajeEntrada({ forzar: true }) });
        } catch (error) {
            console.error('Error guardando el mensaje de entrada:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });
    // --- 2.7.27: Interruptores de funciones (solo propietarios): pausar una función en todo Sokyo sin desplegar ---
    app.get('/api/owner/funciones', exigeOwner, async (req, res) => {
        try {
            const F = require('../utils/funciones.js');
            const pruebas = require('../utils/servidorPruebas.js').lista().map((id) => ({ id, nombre: client.guilds.cache.get(id)?.name || null }));
            res.json({ funciones: await F.listaCompleta(), grupos: F.GRUPOS, pruebas });
        } catch (error) {
            console.error('Error leyendo los interruptores:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });
    app.put('/api/owner/funciones/:id', exigeOwner, async (req, res) => {
        try {
            const F = require('../utils/funciones.js');
            const id = String(req.params.id || '');
            const estado = String(req.body?.estado || '');
            if (!F.funcion(id)) return res.status(404).json({ error: 'Esa función no existe.' });
            if (!F.ESTADOS.includes(estado)) return res.status(400).json({ error: 'Estado no válido.' });
            const motivo = typeof req.body?.motivo === 'string' ? req.body.motivo : '';
            const cambio = await F.cambiar(id, estado, { motivo, porId: req.staff.id || null, porNombre: req.staff.username || req.staff.id || null });
            res.json({ success: true, cambio });
        } catch (error) {
            console.error('Error cambiando un interruptor:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // Manda a tu privado el mensaje tal como está en el panel (sin guardar), como si el
    // bot entrara ahora en el servidor que tienes abierto en el panel (o en uno de ejemplo).
    // Los botones salen desactivados (es una prueba).
    app.post('/api/owner/mensaje-entrada/probar', exigeOwner, async (req, res) => {
        try {
            const entrada = sanearMensajeEntrada(req.body);
            const idioma = req.body?.idioma === 'en' ? 'en' : 'es';
            const guild = client.guilds.cache.get(String(req.body?.guildId || ''))
                || { id: '0', name: idioma === 'es' ? 'Tu servidor' : 'Your server', iconURL: () => null };
            const config = await ServidorConfig.findOne({ guildId: guild.id }).lean().catch(() => null);
            const mensaje = onboarding.construirBienvenida(guild, config, idioma, entrada);
            mensaje.components = (mensaje.components || []).map((fila) => {
                const f = ActionRowBuilder.from(fila);
                f.components.forEach((b) => { if (b.data.style !== ButtonStyle.Link) b.setDisabled(true); });
                return f;
            });
            const usuario = await client.users.fetch(req.staff.id);
            await usuario.send({ content: idioma === 'es' ? '🧪 **Prueba del mensaje de entrada** (así lo verá el dueño de un servidor nuevo):' : '🧪 **Entry message test** (this is what a new server owner will see):', ...mensaje });
            res.json({ success: true });
        } catch (error) {
            console.error('Error enviando la prueba del mensaje de entrada:', error.message);
            res.status(error.code === 50007 ? 409 : 500).json({ error: error.code === 50007 ? 'No te puedo escribir por privado: abre los mensajes directos del servidor en tu Discord.' : 'No se pudo enviar la prueba' });
        }
    });

    // Máximo de caracteres de un mensaje enviado desde la web (Discord admite 2000
    // y se reserva sitio para el prefijo "**[usuario]** ").
    const LIMITE_MENSAJE_WEB = 1900;

    // 4. MIS tickets
    app.get('/api/portal/tickets', portalAuth, async (req, res) => {
        try {
            // Las notas internas son solo para el staff: nunca se envían al cliente.
            const tickets = await Ticket.find({ creadorId: req.usuario.id }).select('-notasInternas').sort({ fechaCreacion: -1 });
            res.json(tickets);
        } catch (error) {
            console.error('Error al obtener tickets del portal:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // 5. Mensajes de UN ticket mío (verifica propiedad)
    app.get('/api/portal/tickets/:canalId/mensajes', portalAuth, async (req, res) => {
        try {
            const ticket = await Ticket.findOne({ canalId: req.params.canalId });
            if (!ticket || ticket.creadorId !== req.usuario.id) return res.status(403).json({ error: 'No autorizado' });
            const mensajes = await Mensaje.find({ ticketId: req.params.canalId }).sort({ fecha: 1 });
            res.json(mensajes);
        } catch (error) {
            console.error('Error al obtener mensajes del portal:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // 6. Responder a MI ticket desde el portal (verifica propiedad y que esté abierto)
    app.post('/api/portal/tickets/:canalId/mensajes', portalAuth, async (req, res) => {
        try {
            const ticket = await Ticket.findOne({ canalId: req.params.canalId });
            if (!ticket || ticket.creadorId !== req.usuario.id) return res.status(403).json({ error: 'No autorizado' });
            if (ticket.estado === 'Cerrado') return res.status(400).json({ error: 'Este ticket está cerrado' });

            const contenido = typeof req.body.contenido === 'string' ? req.body.contenido.trim() : '';
            if (!contenido) return res.status(400).json({ error: 'Mensaje vacío' });
            if (contenido.length > LIMITE_MENSAJE_WEB) return res.status(400).json({ error: `El mensaje no puede superar ${LIMITE_MENSAJE_WEB} caracteres` });

            const nuevoMsg = await Mensaje.create({
                ticketId: req.params.canalId,
                usuarioId: req.usuario.id,
                usuario: req.usuario.username,
                contenido
            });
            // Le toca al staff: empieza a contar el tiempo sin respuesta.
            await Ticket.updateOne({ canalId: req.params.canalId }, { $set: { esperaRespuesta: true, ultimoMensajeUsuario: new Date(), avisoSinRespuesta: null } }).catch(() => {});

            // Sin menciones: desde la web nadie debe poder hacer que el bot haga @everyone.
            const canal = client.channels.cache.get(req.params.canalId);
            if (canal) await canal.send({ content: `**[${req.usuario.username}]** ${contenido}`, allowedMentions: { parse: [] } }).catch(() => {});

            res.json({ success: true, mensaje: nuevoMsg });
        } catch (error) {
            console.error('Error al enviar mensaje desde el portal:', error);
            res.status(500).json({ error: 'Fallo interno al enviar' });
        }
    });

    // =============================================================================

    // --- RUTAS API ---
    app.get('/api/estado', (req, res) => res.json({
        message: 'Sokyo Bot está operativo',
        ok: true,
        ready: !!(client && typeof client.isReady === 'function' && client.isReady()),
        apiKeyRequired: !!API_KEY, // si es true, el panel necesita sesión de Discord o la API key correcta
        soporteEmail: process.env.SUPPORT_EMAIL || null, // contacto de soporte para el panel/tienda (plan Free)
        version: VERSION,
        commit: COMMIT,
    }));

    // Lista de servidores para el selector del panel.
    // Sesión de staff -> solo SUS servidores. API key (propietario) -> todos.
    app.get('/api/guilds', (req, res) => {
        try {
            const todos = client.guilds.cache.map((g) => ({ id: g.id, nombre: g.name, icono: g.iconURL({ size: 128 }) || null }));
            if (req.staff && !req.staff.owner) {
                const ids = new Set(req.staff.guilds || []);
                return res.json(todos.filter((g) => ids.has(g.id)));
            }
            res.json(todos); // propietario o API key: todos
        } catch (error) {
            console.error('Error al listar guilds:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    app.get('/api/ping', (req, res) => {

        res.json({ ping: Math.round(client.ws.ping) });
    });

    // Qué SECCIONES del panel puede ver el usuario actual en un servidor.
    // Propietario/API key y administradores ven todo. El resto, según accesoAreas:
    // lista vacía = visible para todos; con roles = solo quien tenga uno de ellos.
    // Debe cubrir TODOS los grupos del nav (incluida 'cuenta' = facturación) para
    // que se puedan restringir; si falta uno, ese grupo sería visible para todos.
    const AREAS = require('../utils/accesoPanel.js').AREAS;
    app.get('/api/mis-permisos', async (req, res) => {
        try {
            // `admin`: si puede usar lo que pide exigeAdmin (instalación guiada, «Activar»…). Así el
            // panel lo explica antes en vez de dejar recorrer el asistente para fallar al final.
            const todo = () => res.json({ areas: Object.fromEntries(AREAS.map((a) => [a, true])), admin: true });
            if (!req.staff || req.staff.owner) return todo();

            const guildId = req.query.guildId;
            const guild = guildId ? client.guilds.cache.get(guildId) : null;
            const member = guild ? await guild.members.fetch(req.staff.id).catch(() => null) : null;
            if (member && member.permissions.has(PermissionsBitField.Flags.Administrator)) return todo();

            const cfg = guildId ? await ServidorConfig.findOne({ guildId }) : null;
            const dada = guildId ? await concesionDe(guildId, req.staff.id) : null;
            const areas = {};
            for (const a of AREAS) {
                const lista = (cfg && cfg.accesoAreas && cfg.accesoAreas[a]) || [];
                areas[a] = lista.length === 0 || !!(member && lista.some((id) => member.roles.cache.has(id))) || !!(dada && (dada.areas || []).includes(a));
            }
            res.json({ areas, admin: false });
        } catch (error) {
            console.error('Error en mis-permisos:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Config de servidores. Con ?guildId= devuelve solo ese (creándolo si no existe).
    app.get('/api/servidores', async (req, res) => {
        const { guildId } = req.query;
        // Adjunta iaActiva (¿hay clave de IA configurada?) para que el panel muestre o no la IA.
        const conIA = (doc) => { const o = doc.toObject ? doc.toObject() : doc; o.iaActiva = ia.iaDisponible(); return o; };
        if (guildId) {
            let cfg = await ServidorConfig.findOne({ guildId });
            if (!cfg) cfg = await ServidorConfig.create({ guildId });
            return res.json([conIA(cfg)]);
        }
        // Sin guildId: el staff (no dueño) solo ve la config de SUS servidores.
        if (req.staff && !req.staff.owner) {
            return res.json((await ServidorConfig.find({ guildId: { $in: req.staff.guilds || [] } })).map(conIA));
        }
        res.json((await ServidorConfig.find()).map(conIA));
    });

    // Tickets visibles (filtrados por servidor si se indica ?guildId=)
    app.get('/api/tickets', async (req, res) => {
        const { guildId } = req.query;
        const filtro = { visibleWeb: true };
        if (guildId) filtro.guildId = guildId;
        else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] }; // staff: solo los suyos (el owner ve todo)
        res.json(await Ticket.find(filtro).sort({ fechaCreacion: -1 }));
    });

    // --- NUEVA RUTA: Tickets asignados a un miembro del Staff concreto ---
    app.get('/api/tickets/asignados/:staffId', async (req, res) => {
        try {
            const filtro = { asignadoA: req.params.staffId, visibleWeb: true };
            if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
            const ticketsStaff = await Ticket.find(filtro).sort({ fechaCreacion: -1 });
            res.json(ticketsStaff);
        } catch (error) {
            console.error('Error al obtener tickets asignados:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });
    
    app.get('/api/mensajes/:ticketId', scopeTicket, async (req, res) => {
        res.json(await Mensaje.find({ ticketId: req.params.ticketId }).sort({ fecha: 1 }));
    });


// --- RUTA PARA ESTADÍSTICAS DE USUARIOS ---
app.get('/api/usuarios/stats', async (req, res) => {
    try {
        const { guildId } = req.query;
        const pipeline = [];
        if (guildId) pipeline.push({ $match: { guildId } });
        else if (req.staff && !req.staff.owner) pipeline.push({ $match: { guildId: { $in: req.staff.guilds || [] } } });
        pipeline.push(
            // 1. PRIMERO ordenamos los tickets del más nuevo al más viejo
            { $sort: { fechaCreacion: -1 } },
            // 2. LUEGO agrupamos por usuario
            {
                $group: {
                    _id: "$creadorId",
                    nombre: { $first: "$creadorNombre" },
                    // Como está ordenado, $first coge la foto de tu ticket MÁS RECIENTE
                    avatar: { $first: "$creadorAvatar" }, 
                    totalTickets: { $sum: 1 },
                    ticketsAbiertos: {
                        $sum: { $cond: [{ $eq: ["$estado", "Abierto"] }, 1, 0] }
                    },
                    ratingTotal: { $sum: "$valoracionCSAT" },
                    ratingCount: {
                        $sum: { $cond: [{ $gt: ["$valoracionCSAT", 0] }, 1, 0] }
                    },
                    ultimoTicket: { $first: "$fechaCreacion" } 
                }
            },
            {
                $project: {
                    nombre: 1,
                    avatar: 1, 
                    totalTickets: 1,
                    ticketsAbiertos: 1,
                    ratingMedio: {
                        $cond: [{ $eq: ["$ratingCount", 0] }, null, { $divide: ["$ratingTotal", "$ratingCount"] }]
                    },
                    ultimoTicket: 1
                }
            },
            { $sort: { totalTickets: -1 } }
        );
        const stats = await Ticket.aggregate(pipeline);
        res.json(stats);
    } catch (error) {
        console.error('Error en stats:', error);
        res.status(500).json({ error: 'Error del servidor' });
    }
});
// --- RUTA PARA OBTENER LOS LOGS (CON LÍMITES FREE/PREMIUM) ---
// 2.5.5: copia de una imagen de un mensaje borrado (utils/imagenesBorradas.js), solo con el área de registros.
app.get('/api/logs/:guildId/imagen/:archivo', exigeArea('logs'), (req, res) => {
    const ruta = require('../utils/imagenesBorradas.js').rutaDe(req.params.guildId, req.params.archivo);
    if (!ruta || !fs.existsSync(ruta)) return res.status(404).json({ error: 'Esa imagen ya no está guardada' });
    res.set('Cache-Control', 'private, max-age=86400');
    res.type('image/webp').sendFile(ruta);
});
app.get('/api/logs', async (req, res) => {
    try {
        const { guildId } = req.query;
        // Servidor de referencia para el plan: el indicado, o el primero del staff (no owner).
        const staffScoped = req.staff && !req.staff.owner;
        const gidRef = guildId || (staffScoped && (req.staff.guilds || [])[0]) || null;
        const config = gidRef ? await ServidorConfig.findOne({ guildId: gidRef }) : await ServidorConfig.findOne();

        const esPremium = config && config.esPremium === true;
        const limiteLogs = esPremium ? 150 : 50;

        const filtroLogs = guildId ? { guildId } : (staffScoped ? { guildId: { $in: req.staff.guilds || [] } } : {});
        const logs = await Log.find(filtroLogs).sort({ fecha: -1 }).limit(limiteLogs);

        res.json({ logs: logs, limite: limiteLogs, esPremium: esPremium });
    } catch (error) {
        console.error('Error al obtener logs:', error);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

// --- RUTA: USO DE MEMORIA DEL PLAN + DATOS DEL SERVIDOR (para el dashboard) ---
// 2.7.27: funciones en pausa por los propietarios en un servidor (el panel pone «En pausa» en su sección). No es
// nada privado: lo mismo vale para todos los servidores (salvo los de pruebas).
app.get('/api/funciones/pausadas', (req, res) => {
    const F = require('../utils/funciones.js');
    const guildId = typeof req.query.guildId === 'string' ? req.query.guildId : null;
    res.json({ pausadas: F.pausadasEn(guildId).map((p) => { const f = F.funcion(p.id); return { ...p, emoji: f.emoji, es: f.es, en: f.en, tabs: f.tabs || [] }; }) });
});
app.get('/api/stats/uso', async (req, res) => {
    try {
        const { guildId } = req.query;
        let gid = guildId || (req.staff && (req.staff.guilds || [])[0]) || null;
        const config = gid ? await ServidorConfig.findOne({ guildId: gid }) : await ServidorConfig.findOne();
        if (!gid && config && config.guildId) gid = config.guildId; // retrocompat (un solo servidor)
        const esPremium = !!(config && config.esPremium === true);

        // Conteos (por servidor si se indica; si no, globales).
        let tickets, mensajes, logs;
        if (gid) {
            const ticketIds = await Ticket.find({ guildId: gid }).distinct('canalId');
            [tickets, mensajes, logs] = await Promise.all([
                Ticket.countDocuments({ guildId: gid }),
                ticketIds.length ? Mensaje.countDocuments({ ticketId: { $in: ticketIds } }) : 0,
                Log.countDocuments({ guildId: gid }),
            ]);
        } else {
            [tickets, mensajes, logs] = await Promise.all([
                Ticket.estimatedDocumentCount(),
                Mensaje.estimatedDocumentCount(),
                Log.estimatedDocumentCount(),
            ]);
        }

        // Memoria vs cuota del plan. Con servidor concreto, estimación por documentos
        // (no se puede medir el tamaño exacto por servidor). Sin servidor, tamaño real de la BD.
        const cuotaMB = esPremium ? 5120 : 512; // 5 GB premium · 512 MB free
        let dataSizeMB;
        if (gid) {
            dataSizeMB = ((tickets * 1.5) + (mensajes * 0.8) + (logs * 0.5)) / 1024;
        } else {
            try {
                const dbStats = await require('mongoose').connection.db.stats();
                dataSizeMB = (dbStats.dataSize || 0) / (1024 * 1024);
            } catch (e) {
                dataSizeMB = ((tickets * 1.5) + (mensajes * 0.8) + (logs * 0.5)) / 1024;
            }
        }
        const porcentajeMemoria = Math.min(100, Math.round((dataSizeMB / cuotaMB) * 100));

        // Datos del servidor de Discord (nombre + icono) para el panel.
        let serverName = 'Mi Servidor';
        let serverIcon = null;
        const guild = gid ? client.guilds.cache.get(gid) : null;
        if (guild) {
            serverName = guild.name;
            serverIcon = guild.iconURL({ size: 128 }) || null;
        }

        res.json({
            esPremium,
            plan: esPremium ? 'Premium' : 'Free',
            memoria: {
                usadoMB: Math.round(dataSizeMB * 10) / 10,
                cuotaMB,
                porcentaje: porcentajeMemoria
            },
            conteos: { tickets, mensajes, logs },
            servidor: { nombre: serverName, icono: serverIcon }
        });
    } catch (error) {
        console.error('Error en /api/stats/uso:', error);
        res.status(500).json({ error: 'Error del servidor' });
    }
});

    // --- ANALÍTICA (Pro): radiografía completa del servidor + insights ---
    app.get('/api/stats/analitica', async (req, res) => {
        try {
            const gid = req.query.guildId || (req.staff && (req.staff.guilds || [])[0]) || null;
            if (!gid) return res.json({ esPro: false, vacio: true });
            const cfg = await ServidorConfig.findOne({ guildId: gid });
            const dias = Math.min(90, Math.max(7, parseInt(req.query.dias, 10) || 30));
            const data = await construirAnalitica(client, gid, cfg, dias, idiomaPanel(req, cfg));
            data.iaActiva = ia.iaDisponible();
            res.json(data);
        } catch (error) {
            console.error('Error en /api/stats/analitica:', error.message);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- INFORME CON IA (Pro): convierte la analítica en informe + plan de acción ---
    app.post('/api/stats/analitica/informe', async (req, res) => {
        try {
            const gid = req.query.guildId || (req.body && req.body.guildId) || (req.staff && (req.staff.guilds || [])[0]) || null;
            if (!gid) return res.status(400).json({ error: 'Falta el servidor' });
            if (!ia.iaDisponible()) return res.status(503).json({ error: 'El asistente IA no está configurado (falta ANTHROPIC_API_KEY).' });
            const cfg = await ServidorConfig.findOne({ guildId: gid });
            if (!billing.esPro(cfg)) return res.status(402).json({ error: 'El informe con IA es una función Pro.' });
            const est = billing.estadoIA(cfg);
            if (est.restantes <= 0) return res.status(402).json({ error: `Has agotado tus ${est.cuota} usos de IA de este mes. Se renueva el día 1.`, iaUsos: est.usos, iaCuota: est.cuota });
            const dias = Math.min(90, Math.max(7, parseInt(req.query.dias, 10) || 30));
            const idioma = idiomaPanel(req, cfg);
            const data = await construirAnalitica(client, gid, cfg, dias, idioma);
            const texto = await ia.informeServidor(data, idioma);
            const consumo = await billing.consumirIA(gid, cfg);
            res.json({ texto, iaUsos: consumo.usos, iaCuota: consumo.cuota });
        } catch (error) {
            console.error('Error en informe IA:', error.message);
            res.status(500).json({ error: 'No se pudo generar el informe' });
        }
    });

    app.post('/api/mensajes/:ticketId', scopeTicket, async (req, res) => {
        try {
            const { ticketId } = req.params;
            const contenido = typeof req.body.contenido === 'string' ? req.body.contenido.trim() : '';
            if (!contenido) return res.status(400).json({ error: 'Mensaje vacío' });
            if (contenido.length > LIMITE_MENSAJE_WEB) return res.status(400).json({ error: `El mensaje no puede superar ${LIMITE_MENSAJE_WEB} caracteres` });
            // El remitente se toma de la sesión autenticada, no del body: si no, cualquiera
            // con acceso a la API podría firmar el mensaje con el nombre que quisiera.
            const usuario = (req.staff && req.staff.username) || String(req.body.usuario || 'Panel Web').slice(0, 80);

            // Primero a Discord y después a la base de datos: si Discord falla (sin
            // permiso en el canal, caída…) no se guarda nada y el panel puede
            // reintentar sin que el mensaje salga dos veces.
            const canal = client.channels.cache.get(ticketId);
            if (canal) {
                await canal.send({ content: `**[${usuario}]** ${contenido}`, allowedMentions: { parse: [] } });
            }

            const nuevoMsg = await Mensaje.create({
                ticketId: ticketId,
                // Quién respondió (para «Actividad del staff»); 'sokyo-web' si es la API key.
                usuarioId: (req.staff && req.staff.id) || 'sokyo-web',
                usuario: usuario,
                contenido: contenido
            });
            // Ya está atendido (deja de contar como «sin responder»).
            const atendido = await Ticket.findOneAndUpdate({ canalId: ticketId }, { $set: { esperaRespuesta: false, ultimaInteractStaff: new Date() } }, { returnDocument: 'after' }).catch(() => null);
            // Quien abrió el ticket recibe un privado (si no lo ha apagado en /preferencias).
            if (atendido) require('../utils/avisosTicket.js').avisarRespuesta(client, atendido, usuario, contenido).catch(() => {});
            if (req.staff) require('../utils/escribiendo.js').dejarDeEscribir(ticketId, req.staff.id);

            res.json({ success: true, mensaje: nuevoMsg });
        } catch (error) {
            console.error('Error al enviar mensaje desde la web:', error);
            res.status(500).json({ error: 'Fallo interno al enviar' });
        }
    });

    // --- «Fulano está escribiendo…» en el chat del ticket ---
    // POST: quien escribe en el panel (y en Discord sale «Sokyo está escribiendo…»).
    // GET: quién más está escribiendo ahora (staff en el panel o la persona en Discord).
    app.post('/api/tickets/:canalId/escribiendo', scopeTicket, (req, res) => {
        const esc = require('../utils/escribiendo.js');
        const id = req.staff?.id || 'api';
        esc.marcarEscribiendo(req.params.canalId, { id, nombre: req.staff?.username || 'Staff', origen: 'panel' });
        esc.avisarEnDiscord(client, req.params.canalId);
        res.json({ ok: true });
    });
    app.get('/api/tickets/:canalId/escribiendo', scopeTicket, (req, res) => {
        res.json({ escriben: require('../utils/escribiendo.js').quienEscribe(req.params.canalId, req.staff?.id || 'api') });
    });

    // --- NUEVA RUTA: Añadir Nota Interna a un Ticket ---
    app.post('/api/tickets/:canalId/notas', scopeTicket, async (req, res) => {
        try {
            const { canalId } = req.params;
            const contenido = typeof req.body.contenido === 'string' ? req.body.contenido.trim().slice(0, 2000) : '';
            if (!contenido) return res.status(400).json({ error: 'Nota vacía' });
            // Como en los mensajes, el autor sale de la sesión y no del body.
            const autor = (req.staff && req.staff.username) || String(req.body.autor || 'Panel Web').slice(0, 80);

            const ticketActualizado = await Ticket.findOneAndUpdate(
                { canalId: canalId },
                { $push: { notasInternas: { contenido, autor, fecha: new Date() } } },
                { returnDocument: 'after' }
            );

            res.json({ success: true, ticket: ticketActualizado });
        } catch (error) {
            console.error('Error al añadir nota interna:', error);
            res.status(500).json({ error: 'Fallo interno al guardar la nota' });
        }
    });

    app.put('/api/tickets/:canalId/cerrar', scopeTicket, async (req, res) => {
        try {
            // Mismo comportamiento que el botón de Discord: transcript + CSAT + log + archivado.
            const resultado = await cerrarTicket(client, req.params.canalId, {
                autor: (req.staff && req.staff.username) || req.body?.autor || 'Panel Web',
                avisarCanal: true
            });
            if (resultado.yaCerrado) return res.status(409).json({ error: 'El ticket ya estaba cerrado' });
            if (!resultado.ok) return res.status(404).json({ error: resultado.error });
            res.json({ success: true, ticket: resultado.ticket });
        } catch (error) {
            console.error('Error al cerrar ticket desde la API:', error);
            res.status(500).json({ error: 'Fallo interno al cerrar el ticket' });
        }
    });

    app.put('/api/tickets/:canalId/reabrir', scopeTicket, async (req, res) => {
        try {
            const resultado = await reabrirTicket(client, req.params.canalId, {
                autor: (req.staff && req.staff.username) || req.body?.autor || 'Panel Web'
            });
            if (resultado.yaAbierto) return res.status(409).json({ error: 'El ticket ya está abierto' });
            if (!resultado.ok) return res.status(404).json({ error: resultado.error });
            res.json({ success: true, ticket: resultado.ticket });
        } catch (error) {
            console.error('Error al reabrir ticket desde la API:', error);
            res.status(500).json({ error: 'Fallo interno al reabrir el ticket' });
        }
    });

    app.put('/api/tickets/:canalId/ocultar', scopeTicket, async (req, res) => {
        try {
            const { canalId } = req.params;
        const ticketOcultado = await Ticket.findOneAndUpdate(
        { canalId: canalId },
        { visibleWeb: false },
        { returnDocument: 'after' }
        );
            res.json({ success: true, ticket: ticketOcultado });
        } catch (error) {
            console.error('Error al ocultar ticket desde la API:', error);
            res.status(500).json({ error: 'Fallo interno al ocultar el ticket' });
        }
    });

    // --- NUEVA RUTA: Etiquetas de un ticket (productividad del staff) ---
    app.put('/api/tickets/:canalId/etiquetas', scopeTicket, async (req, res) => {
        try {
            const { canalId } = req.params;
            const { etiquetas } = req.body;
            // Saneamos: únicas, sin vacíos, máx 30 chars, máx 15 etiquetas.
            const limpias = Array.isArray(etiquetas)
                ? [...new Set(etiquetas.map((e) => String(e).trim().slice(0, 30)).filter(Boolean))].slice(0, 15)
                : [];
            const ticketActualizado = await Ticket.findOneAndUpdate(
                { canalId },
                { $set: { etiquetas: limpias } },
                { returnDocument: 'after' }
            );
            res.json({ success: true, ticket: ticketActualizado });
        } catch (error) {
            console.error('Error al actualizar etiquetas:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar las etiquetas' });
        }
    });

    // --- ASISTENTE IA (Pro): resumen y respuesta sugerida de un ticket ---
    app.post('/api/tickets/:canalId/ia/:accion', scopeTicket, async (req, res) => {
        try {
            const accion = req.params.accion;
            if (!['resumen', 'sugerir'].includes(accion)) return res.status(400).json({ error: 'Acción no válida' });
            if (!ia.iaDisponible()) return res.status(503).json({ error: 'El asistente IA no está configurado (falta ANTHROPIC_API_KEY).' });
            const ticket = await Ticket.findOne({ canalId: req.params.canalId });
            if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
            const cfg = await ServidorConfig.findOne({ guildId: ticket.guildId });
            // Cuota mensual de IA por servidor (Free 5 · Pro 150 · Agencia 1500).
            const est = billing.estadoIA(cfg);
            if (est.restantes <= 0) {
                return res.status(402).json({ error: `Has agotado tus ${est.cuota} usos de IA de este mes. Se renueva el día 1${est.cuota <= 5 ? ' · sube a Pro para 150 usos' : ''}.`, iaUsos: est.usos, iaCuota: est.cuota });
            }
            const mensajes = await Mensaje.find({ ticketId: req.params.canalId }).sort({ fecha: 1 }).limit(100);
            const texto = accion === 'resumen'
                ? await ia.resumirTicket(mensajes, ticket, idiomaPanel(req, cfg))
                : await ia.sugerirRespuesta(mensajes, ticket, cfg && cfg.idioma);
            const consumo = await billing.consumirIA(ticket.guildId, cfg); // solo cuenta si tuvo éxito
            res.json({ texto, iaUsos: consumo.usos, iaCuota: consumo.cuota });
        } catch (error) {
            console.error('Error en el asistente IA:', error.message);
            res.status(500).json({ error: 'La IA no pudo responder. Inténtalo de nuevo.' });
        }
    });

    // --- TRANSCRIPT HTML/PDF (Pro): descarga la conversación del ticket ---
    app.get('/api/tickets/:canalId/transcript', scopeTicket, async (req, res) => {
        try {
            const ticket = await Ticket.findOne({ canalId: req.params.canalId });
            if (!ticket) return res.status(404).json({ error: 'Ticket no encontrado' });
            const cfg = await ServidorConfig.findOne({ guildId: ticket.guildId });
            if (!billing.esPro(cfg)) return res.status(402).json({ error: 'Los transcripts en HTML/PDF son una función Pro.' });

            if (req.query.format === 'pdf') {
                const buffer = await generarTranscriptPDF(req.params.canalId, ticket);
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename="transcript-${req.params.canalId}.pdf"`);
                return res.send(buffer);
            }

            const html = await construirTranscriptHTML(req.params.canalId, ticket);
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="transcript-${req.params.canalId}.html"`);
            res.send(html);
        } catch (error) {
            console.error('Error generando transcript:', error.message);
            res.status(500).json({ error: 'No se pudo generar el transcript' });
        }
    });

    // --- RESUMEN DIARIO (Pro): guardar config + enviar prueba ---
    app.put('/api/config/:guildId/resumen', exigeArea('datos'), async (req, res) => {
        try {
            const b = req.body || {};
            const set = {
                'resumenDiario.activo': !!b.activo,
                'resumenDiario.hora': Math.min(23, Math.max(0, parseInt(b.hora, 10) || 9)),
                'resumenDiario.canalId': b.canalId ? String(b.canalId) : null,
                'resumenDiario.destinatarioId': b.destinatarioId ? String(b.destinatarioId).trim() : null,
            };
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId }, { $set: set }, { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar resumen diario:', error.message);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    app.post('/api/resumen/:guildId/probar', exigeArea('datos'), async (req, res) => {
        try {
            const r = await enviarResumen(client, req.params.guildId, { prueba: true });
            if (r.ok) return res.json({ success: true });
            res.status(400).json({ error: r.error || 'No se pudo enviar' });
        } catch (error) {
            console.error('Error en prueba de resumen:', error.message);
            res.status(500).json({ error: 'No se pudo enviar el resumen' });
        }
    });

    app.put('/api/config/:guildId/motivos', exigeArea('tickets'), async (req, res) => {
        try {
            const { guildId } = req.params;
            const { motivos } = req.body; 

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId: guildId },
                { motivos: motivos },
                { returnDocument: 'after' } 
            );

            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar los motivos:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar la configuración' });
        }
    });

    app.put('/api/config/:guildId/urgencias', exigeArea('tickets'), async (req, res) => {
        try {
            const { guildId } = req.params;
            const { urgencias } = req.body; 

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId: guildId },
                { urgencias: urgencias },
                { returnDocument: 'after' } 
            );

            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar las urgencias:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar' });
        }
    });

    // --- NUEVA RUTA: Actualizar textos de Marca Blanca + personalización (Fase 2) ---
    // Lo mandan Tickets → Ajustes (mensaje para abrir) y Ajustes → Textos (prefijo, idioma) con
    // el mismo formulario: cada ajuste que CAMBIA pide el área de su sección (CAL-0013).
    app.put('/api/config/:guildId/textos', exigeStaffDe, async (req, res) => {
        try {
            const { guildId } = req.params;
            const { titulo, descripcion, footer, colorEmbed, textoBoton, mensajeBienvenida, prefijo, categoriaArchivados, idioma } = req.body;

            // Solo escribimos los campos que llegan (evita pisar con undefined).
            const cambios = {};
            if (titulo !== undefined) cambios.mensajeSoporteTitulo = titulo;
            if (descripcion !== undefined) cambios.mensajeSoporteDescripcion = descripcion;
            if (footer !== undefined) cambios.footerPersonalizado = footer;
            if (colorEmbed !== undefined) cambios.colorEmbed = colorEmbed;
            if (textoBoton !== undefined) cambios.textoBoton = textoBoton;
            if (mensajeBienvenida !== undefined) cambios.mensajeBienvenida = mensajeBienvenida;
            if (prefijo !== undefined) cambios.prefijo = (prefijo || '!').trim() || '!';
            if (categoriaArchivados !== undefined) cambios.categoriaArchivados = categoriaArchivados;
            if (idioma !== undefined) cambios.idioma = idioma === 'es' ? 'es' : 'en';
            // CAL-0090: lo mismo que deja Discord (si no, el panel o el botón fallaban al publicarse).
            const malo = require('../utils/textosConfig.js').errorTextos(cambios);
            if (malo) return res.status(400).json({ error: malo });

            if (await faltaAreaDeCambios(req, res, guildId, cambios)) return;

            // El panel manda el idioma en cada guardado: solo cuenta si CAMBIA.
            const previa = cambios.idioma ? await ServidorConfig.findOne({ guildId }).select('idioma') : null;
            const cambiaIdioma = !!cambios.idioma && (previa ? previa.idioma : 'en') !== cambios.idioma;

            let configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId: guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true }
            );
            // Al cambiar el idioma, los textos que siguen como venían de fábrica pasan
            // al nuevo (el panel los reenvía tal cual estaban). Si el idioma no cambia,
            // lo que se escribe se respeta aunque coincida con un texto de fábrica.
            if (cambiaIdioma) {
                const adaptados = await adaptarTextosAlIdioma(guildId, cambios.idioma);
                if (Object.keys(adaptados).length) configActualizada = await ServidorConfig.findOne({ guildId });
                // Y los paneles que ya están en Discord (Preséntate, tickets, Mi cuenta…)
                // se reescriben en el idioma nuevo. En segundo plano: son varias
                // peticiones a Discord y el panel no tiene que esperarlas.
                require('../utils/panelesPublicados.js').refrescarPanelesPublicados(client, guildId)
                    .then((hechos) => { if (hechos.length) console.log(`🌐 Paneles actualizados al ${cambios.idioma} en ${guildId}: ${hechos.join(', ')}`); })
                    .catch((e) => console.error('Error actualizando paneles al cambiar el idioma:', e.message));
            }

            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar textos personalizados:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar los textos' });
        }
    });

    // --- NUEVA RUTA: Ajustes de comportamiento (Fase 1) ---
    // Lo usan Tickets → Ajustes y Registro (canal y tipos de registro): cada ajuste pide el
    // área de su sección (tickets o logs; CAL-0013).
    app.put('/api/config/:guildId/comportamiento', exigeStaffDe, async (req, res) => {
        try {
            const { guildId } = req.params;
            const { ratingActivo, enviarTranscript, avisoCierreCanal, pingSoporte, rolSoporteId, logsActivos, canalLogsId } = req.body;

            // Construimos solo con los campos que llegan (evita pisar con undefined).
            const cambios = {};
            if (ratingActivo !== undefined) cambios.ratingActivo = !!ratingActivo;
            if (enviarTranscript !== undefined) cambios.enviarTranscript = !!enviarTranscript;
            if (avisoCierreCanal !== undefined) cambios.avisoCierreCanal = !!avisoCierreCanal;
            if (pingSoporte !== undefined) cambios.pingSoporte = !!pingSoporte;
            if (rolSoporteId !== undefined) cambios.rolSoporteId = rolSoporteId || null;
            if (canalLogsId !== undefined) cambios.canalLogsId = canalLogsId || null;
            if (logsActivos && typeof logsActivos === 'object') {
                ['entradas', 'salidas', 'mensajesBorrados', 'mensajesEditados', 'tickets'].forEach((k) => {
                    if (logsActivos[k] !== undefined) cambios[`logsActivos.${k}`] = !!logsActivos[k];
                });
            }
            // 1.9.0: ayuda antes de abrir un ticket y tickets por privado.
            const { ayudaPrevia, ticketsPrivado } = req.body;
            if (ayudaPrevia && typeof ayudaPrevia === 'object') {
                if (ayudaPrevia.activo !== undefined) cambios['ayudaPrevia.activo'] = !!ayudaPrevia.activo;
                if (ayudaPrevia.usarIA !== undefined) cambios['ayudaPrevia.usarIA'] = !!ayudaPrevia.usarIA;
            }
            if (ticketsPrivado && typeof ticketsPrivado === 'object' && ticketsPrivado.activo !== undefined) {
                cambios['ticketsPrivado.activo'] = !!ticketsPrivado.activo;
            }
            if (await faltaAreaDeCambios(req, res, guildId, cambios)) return;

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true }
            );

            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar comportamiento:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar el comportamiento' });
        }
    });

    // --- NUEVA RUTA: Reglas y control (Fase 3) ---
    app.put('/api/config/:guildId/reglas', exigeArea('tickets'), async (req, res) => {
        try {
            const { guildId } = req.params;
            const { rolStaffId, categoriaTicketsId, categoriaArchivadosId, maxTicketsAbiertos, autoCierreDias, autoAsignar, avisoSinRespuestaHoras } = req.body;

            const cambios = {};
            // El rol de soporte también ENTRA al panel (guildsDelStaff): cambiarlo es dar o quitar
            // acceso, así que solo lo hace un administrador, como «Acceso al panel» (CAL-0003).
            let staffAntes;
            if (rolStaffId !== undefined) {
                const nuevo = rolStaffId ? String(rolStaffId) : null;
                staffAntes = (await ServidorConfig.findOne({ guildId }).select('rolStaffId').lean())?.rolStaffId || null;
                if (nuevo !== staffAntes) {
                    if (!(await esAdminServidor(req, guildId))) return res.status(403).json({ error: 'Solo un administrador del servidor puede cambiar el rol de soporte (también da acceso al panel)', codigo: 'admin' });
                    if (nuevo) {
                        const guild = client.guilds.cache.get(guildId);
                        const rol = guild && guild.roles.cache.get(nuevo);
                        if (!rol || rol.id === guild.id || rol.managed) return res.status(400).json({ error: 'Ese rol no se puede usar como rol de soporte (no existe, es @everyone o es de una integración)', codigo: 'rol' });
                    }
                    cambios.rolStaffId = nuevo;
                }
            }
            if (categoriaTicketsId !== undefined) cambios.categoriaTicketsId = categoriaTicketsId || null;
            if (categoriaArchivadosId !== undefined) cambios.categoriaArchivadosId = categoriaArchivadosId || null;
            if (maxTicketsAbiertos !== undefined) cambios.maxTicketsAbiertos = Math.max(0, parseInt(maxTicketsAbiertos, 10) || 0);
            if (autoCierreDias !== undefined) cambios.autoCierreDias = Math.max(0, parseInt(autoCierreDias, 10) || 0);
            if (autoAsignar !== undefined) cambios.autoAsignar = !!autoAsignar;
            if (avisoSinRespuestaHoras !== undefined) cambios.avisoSinRespuestaHoras = Math.min(168, Math.max(0, parseInt(avisoSinRespuestaHoras, 10) || 0));

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true }
            );

            // Alerta de seguridad: quién entra al panel ha cambiado.
            if ('rolStaffId' in cambios) {
                const guildR = client.guilds.cache.get(guildId);
                const nombreRol = (id) => (id ? `@${guildR?.roles.cache.get(id)?.name || id}` : '—');
                await require('../utils/accesoPanel.js').alertaSeguridad(client, guildId, {
                    accion: ['🛡️ Rol de soporte cambiado', '🛡️ Support role changed'], usuario: nombreStaff(req),
                    detalles: [
                        `Rol de soporte de los tickets (también entra al panel): ${nombreRol(staffAntes)} → ${nombreRol(cambios.rolStaffId)}\nLo cambió ${nombreStaff(req)}.`,
                        `Ticket support role (it can also open the panel): ${nombreRol(staffAntes)} → ${nombreRol(cambios.rolStaffId)}\nChanged by ${nombreStaff(req)}.`,
                    ],
                });
            }

            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar reglas:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar las reglas' });
        }
    });

    // Publicar (o actualizar) el panel de tickets en un canal desde el panel web (1.9.13).
    app.post('/api/config/:guildId/tickets/panel', exigeArea('tickets'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(String((req.body && req.body.canalId) || ''));
            if (!canal || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(canal.type)) return res.status(400).json({ error: 'Elige un canal de texto', codigo: 'canal' });
            const pt = require('../utils/panelTickets.js');
            if (!pt.puedePublicar(canal)) return res.status(403).json({ error: 'El bot no puede escribir en ese canal', codigo: 'sin_permiso' });
            const cfg = await ServidorConfig.findOne({ guildId: guild.id });
            const { mensaje, actualizado } = await pt.publicarPanelTickets(canal, cfg);
            res.json({ success: true, actualizado, canalId: canal.id, url: mensaje.url, panelTickets: { canalId: canal.id, mensajeId: mensaje.id, fecha: new Date() } });
        } catch (error) {
            console.error('Error al publicar el panel de tickets:', error);
            res.status(500).json({ error: 'No se pudo publicar el panel' });
        }
    });

    // «Ordenar tickets»: abiertos a su categoría y cerrados a la de cerrados (utils/ticketManager.js).
    app.post('/api/config/:guildId/tickets/ordenar', exigeArea('tickets'), async (req, res) => {
        try {
            const r = await require('../utils/ticketManager.js').ordenarTickets(client, req.params.guildId);
            const config = await ServidorConfig.findOne({ guildId: req.params.guildId });
            res.json({ success: true, ...r, config });
        } catch (error) {
            console.error('Error al ordenar los tickets:', error);
            res.status(500).json({ error: 'No se pudieron ordenar los tickets' });
        }
    });

    // --- NUEVA RUTA: Categorías del servidor (para el selector de categoría) ---
    app.get('/api/servidor/categorias', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const categorias = guild.channels.cache
                .filter((c) => c.type === ChannelType.GuildCategory)
                .sort((a, b) => a.position - b.position)
                .map((c) => ({ id: c.id, nombre: c.name }));
            res.json(categorias);
        } catch (error) {
            console.error('Error al obtener categorías:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Canales de VOZ del servidor (para el selector de generadores) ---
    app.get('/api/servidor/canales-voz', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            // ?escenarios=1 (eventos de Discord, 1.10.0): también los de escenario, con su tipo.
            const conEscenarios = req.query.escenarios === '1';
            const canales = guild.channels.cache
                .filter((c) => c.type === ChannelType.GuildVoice || (conEscenarios && c.type === ChannelType.GuildStageVoice))
                .sort((a, b) => a.position - b.position)
                .map((c) => (conEscenarios ? { id: c.id, nombre: c.name, tipo: c.type === ChannelType.GuildStageVoice ? 'escenario' : 'voz' } : { id: c.id, nombre: c.name }));
            res.json(canales);
        } catch (error) {
            console.error('Error al obtener canales de voz:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- SOLO PROPIETARIO (OWNER_IDS): activar/cambiar plan de CUALQUIER servidor ---
    // `req.staff.owner` se firma en el login a partir de OWNER_IDS (no es falsificable
    // sin el JWT_SECRET). Esto deja a los dueños del bot conceder Pro/Agencia a mano
    // desde el panel, sin tocar la consola. NADIE más puede llamar a esto.
    function exigeOwner(req, res, next) {
        if (req.staff && req.staff.owner) return next();
        return res.status(403).json({ error: 'Solo el propietario del bot puede hacer esto.' });
    }
    app.post('/api/owner/premium', exigeOwner, async (req, res) => {
        try {
            const guildId = String(req.body.guildId || '').trim();
            const plan = String(req.body.plan || '').toLowerCase();
            // `dias`: nº de días de suscripción. 0/ausente = de por vida (sin caducidad).
            const dias = Number(req.body.dias);
            if (!guildId) return res.status(400).json({ error: 'Falta el guildId.' });
            if (!['free', 'pro', 'agency'].includes(plan)) return res.status(400).json({ error: 'Plan no válido.' });
            // Revisión (CAL-0027): si el servidor paga una suscripción en Stripe, quitarle el plan (o darle días) pide
            // confirmar y la cancela allí (si no, seguía cobrando y la renovación lo deshacía); darle uno de por vida
            // hace que deje de renovarse. `aviso`: 'stripe_sin_respuesta' | 'renovacion_cancelada'.
            const cancelarStripe = req.body.cancelarStripe === true;
            const r = plan === 'free'
                ? await billing.quitarPlanAMano(guildId, client, { cancelarStripe })
                : await billing.darPlanAMano(guildId, { plan, dias }, client, { cancelarStripe }); // 0/ausente = de por vida
            const aviso = r?.aviso || null;
            const config = await ServidorConfig.findOne({ guildId });
            res.json({ success: true, config, ...(aviso ? { aviso } : {}) });
        } catch (error) {
            if (error instanceof billing.ErrorCobro) return res.status(error.status).json({ error: error.message, codigo: error.codigo });
            console.error('owner/premium:', error.message);
            res.status(500).json({ error: 'No se pudo cambiar el plan.' });
        }
    });

    // Acceso de soporte (1.23.0): crear (se enseña una vez), ver, cambiar de modo y revocar.
    app.get('/api/owner/soporte', exigeOwner, async (req, res) => {
        res.json({ acceso: await require('../utils/accesoSoporte.js').estado() });
    });
    app.post('/api/owner/soporte', exigeOwner, async (req, res) => {
        const clave = await require('../utils/accesoSoporte.js').crear({ modo: req.body?.modo, dias: Number(req.body?.dias) || 0, por: req.staff?.id });
        res.json({ success: true, clave, acceso: await require('../utils/accesoSoporte.js').estado() });
    });
    app.put('/api/owner/soporte', exigeOwner, async (req, res) => {
        await require('../utils/accesoSoporte.js').cambiarModo(req.body?.modo);
        res.json({ success: true, acceso: await require('../utils/accesoSoporte.js').estado() });
    });
    app.delete('/api/owner/soporte', exigeOwner, async (req, res) => {
        await require('../utils/accesoSoporte.js').revocar();
        res.json({ success: true, acceso: null });
    });

    // Listado de TODOS los servidores con su suscripción (solo owner). Para el
    // panel de control de suscripciones (ver/ajustar plan y caducidad a mano).
    app.get('/api/owner/servidores', exigeOwner, async (req, res) => {
        try {
            const docs = await ServidorConfig.find({}).select(
                'guildId esPremium plan premiumHasta premiumCancelaAlFinal stripeSubscriptionId');
            const lista = docs.map((c) => {
                const guild = client.guilds.cache.get(c.guildId);
                return {
                    guildId: c.guildId,
                    nombre: guild?.name || null,
                    icono: guild?.iconURL?.({ size: 64 }) || null,
                    miembros: guild?.memberCount ?? null,
                    presente: !!guild, // ¿el bot sigue en ese servidor?
                    plan: c.plan || 'free',
                    esPremium: !!c.esPremium,
                    activo: billing.premiumActivo(c),       // ¿la suscripción está vigente ahora?
                    premiumHasta: c.premiumHasta || null,    // null = de por vida (si premium)
                    cancelaAlFinal: !!c.premiumCancelaAlFinal,
                    pagado: !!c.stripeSubscriptionId,        // viene de Stripe (no manual)
                };
            });
            // Primero los premium, luego por nombre.
            lista.sort((a, b) => (Number(b.activo) - Number(a.activo)) || String(a.nombre || a.guildId).localeCompare(String(b.nombre || b.guildId)));
            res.json(lista);
        } catch (error) {
            console.error('owner/servidores:', error.message);
            res.status(500).json({ error: 'No se pudo cargar la lista.' });
        }
    });

    // --- NUEVA RUTA: Respuestas rápidas / macros (productividad del staff) ---
    app.put('/api/config/:guildId/macros', exigeArea('tickets'), async (req, res) => {
        try {
            const { guildId } = req.params;
            const { respuestasRapidas } = req.body;
            // Saneamos: solo objetos con titulo y contenido como texto.
            const limpias = Array.isArray(respuestasRapidas)
                ? respuestasRapidas
                    .filter((m) => m && (m.titulo || m.contenido))
                    .map((m) => ({ titulo: String(m.titulo || '').slice(0, 100), contenido: String(m.contenido || '').slice(0, 2000) }))
                : [];

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId },
                { $set: { respuestasRapidas: limpias } },
                { returnDocument: 'after', upsert: true }
            );
            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar macros:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar las respuestas rápidas' });
        }
    });

    // --- NUEVA RUTA: Roles del servidor (para el selector de rol de soporte) ---
    app.get('/api/servidor/roles', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const roles = guild.roles.cache
                .filter((r) => r.name !== '@everyone' && !r.managed)
                .sort((a, b) => b.position - a.position)
                .map((r) => ({ id: r.id, nombre: r.name, color: r.hexColor, miembros: r.members.size }));
            res.json(roles);
        } catch (error) {
            console.error('Error al obtener roles:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- MODERACIÓN: ajustes (canal de registro + aviso por MD) ---
    app.put('/api/config/:guildId/modlog', exigeArea('moderacion'), async (req, res) => {
        try {
            const cambios = {};
            if (req.body.canalModLogId !== undefined) cambios.canalModLogId = req.body.canalModLogId || null;
            if (req.body.dmSancion !== undefined) cambios.dmSancion = !!req.body.dmSancion;
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar ajustes de moderación:', error);
            res.status(500).json({ error: 'No se pudieron guardar los ajustes' });
        }
    });

    // --- AUTOMODERADOR: filtros automáticos de mensajes ---
    // 2.8.9: «¿Lo bloquearía?»: prueba un texto con las reglas guardadas, sin castigar a nadie.
    app.post('/api/config/:guildId/automod/probar', exigeArea('moderacion'), async (req, res) => {
        try {
            const texto = String(req.body?.texto || '').slice(0, 2000);
            if (!texto.trim()) return res.status(400).json({ error: 'Escribe un mensaje para probarlo.' });
            const cfg = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean();
            const am = cfg?.automod;
            if (!am?.activo) return res.json({ bloquea: false, apagado: true });
            const everyone = /@(everyone|here)\b/.test(texto);
            // Como Discord: cada persona o rol cuenta una vez aunque se repita.
            const totalMenciones = new Set((texto.match(/<@[!&]?\d+>/g) || []).map((m) => m.replace(/[<@!>]/g, ''))).size;
            const r = require('../utils/automod.js').primeraRegla(texto, am, ['es', 'en'].includes(req.body?.idioma) ? req.body.idioma : cfg, { everyone, totalMenciones });
            res.json(r ? { bloquea: true, regla: r.id, motivo: r.motivo, accion: r.regla?.accion || 'borrar' } : { bloquea: false });
        } catch (error) {
            console.error('Probar automod:', error.message);
            res.status(500).json({ error: 'No se ha podido probar ahora. Prueba otra vez en un momento.' });
        }
    });

    app.put('/api/config/:guildId/automod', exigeArea('moderacion'), async (req, res) => {
        try {
            const ACC = ['borrar', 'aviso', 'timeout', 'expulsion', 'ban'];
            const accion = (a, def) => (ACC.includes(a) ? a : def);
            const num = (v, def, min = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= min ? n : def; };
            const arr = (v) => (Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : []);
            const b = req.body.automod || req.body || {};

            const ACC_MIEMBRO = ['alerta', 'timeout', 'kick', 'ban'];
            const accionMiembro = (a, def) => (ACC_MIEMBRO.includes(a) ? a : def);
            const am = {
                activo: !!b.activo,
                preset: typeof b.preset === 'string' ? b.preset.slice(0, 40) : '',
                rolesExentos: arr(b.rolesExentos),
                canalesExentos: arr(b.canalesExentos),
                avisarEnCanal: b.avisarEnCanal !== false,
                canalAlertasId: b.canalAlertasId ? String(b.canalAlertasId) : null,
                ia: {
                    activo: !!(b.ia && b.ia.activo),
                    accion: accion(b.ia && b.ia.accion, 'borrar'),
                    timeoutMin: num(b.ia && b.ia.timeoutMin, 10, 1),
                    sensibilidad: ['baja', 'media', 'alta'].includes(b.ia && b.ia.sensibilidad) ? b.ia.sensibilidad : 'media',
                    minLongitud: num(b.ia && b.ia.minLongitud, 12, 1),
                    categorias: {
                        toxicidad: !(b.ia && b.ia.categorias && b.ia.categorias.toxicidad === false),
                        acoso: !(b.ia && b.ia.categorias && b.ia.categorias.acoso === false),
                        amenazas: !(b.ia && b.ia.categorias && b.ia.categorias.amenazas === false),
                        nsfw: !(b.ia && b.ia.categorias && b.ia.categorias.nsfw === false),
                        autolesion: !(b.ia && b.ia.categorias && b.ia.categorias.autolesion === false),
                    },
                },
                palabras: {
                    activo: !!(b.palabras && b.palabras.activo),
                    lista: arr(b.palabras && b.palabras.lista).map((s) => s.slice(0, 100)).slice(0, 200),
                    accion: accion(b.palabras && b.palabras.accion, 'borrar'),
                    timeoutMin: num(b.palabras && b.palabras.timeoutMin, 10, 1),
                },
                invitaciones: {
                    activo: !!(b.invitaciones && b.invitaciones.activo),
                    accion: accion(b.invitaciones && b.invitaciones.accion, 'borrar'),
                    timeoutMin: num(b.invitaciones && b.invitaciones.timeoutMin, 10, 1),
                },
                enlaces: {
                    activo: !!(b.enlaces && b.enlaces.activo),
                    accion: accion(b.enlaces && b.enlaces.accion, 'borrar'),
                    timeoutMin: num(b.enlaces && b.enlaces.timeoutMin, 10, 1),
                    listaBlanca: arr(b.enlaces && b.enlaces.listaBlanca).map((s) => s.slice(0, 100)).slice(0, 100),
                },
                spam: {
                    activo: !!(b.spam && b.spam.activo),
                    accion: accion(b.spam && b.spam.accion, 'timeout'),
                    timeoutMin: num(b.spam && b.spam.timeoutMin, 5, 1),
                    maxMensajes: num(b.spam && b.spam.maxMensajes, 5, 2),
                    enSegundos: num(b.spam && b.spam.enSegundos, 5, 1),
                    repetidos: !(b.spam && b.spam.repetidos === false),
                },
                menciones: {
                    activo: !!(b.menciones && b.menciones.activo),
                    accion: accion(b.menciones && b.menciones.accion, 'borrar'),
                    timeoutMin: num(b.menciones && b.menciones.timeoutMin, 10, 1),
                    max: num(b.menciones && b.menciones.max, 5, 1),
                    bloquearEveryone: !(b.menciones && b.menciones.bloquearEveryone === false),
                },
                mayusculas: {
                    activo: !!(b.mayusculas && b.mayusculas.activo),
                    accion: accion(b.mayusculas && b.mayusculas.accion, 'borrar'),
                    timeoutMin: num(b.mayusculas && b.mayusculas.timeoutMin, 5, 1),
                    porcentaje: Math.min(100, num(b.mayusculas && b.mayusculas.porcentaje, 70, 1)),
                    minLongitud: num(b.mayusculas && b.mayusculas.minLongitud, 10, 1),
                },
                estafas: {
                    activo: !!(b.estafas && b.estafas.activo),
                    accion: accion(b.estafas && b.estafas.accion, 'ban'),
                    timeoutMin: num(b.estafas && b.estafas.timeoutMin, 60, 1),
                    palabrasClave: arr(b.estafas && b.estafas.palabrasClave).map((s) => s.slice(0, 100)).slice(0, 200),
                    conEnlace: !(b.estafas && b.estafas.conEnlace === false),
                    conImagen: !(b.estafas && b.estafas.conImagen === false),
                    nitroFalso: !(b.estafas && b.estafas.nitroFalso === false),
                    borrarHoras: Math.min(168, num(b.estafas && b.estafas.borrarHoras, 1, 0)),
                },
                antiRaid: {
                    activo: !!(b.antiRaid && b.antiRaid.activo),
                    uniones: num(b.antiRaid && b.antiRaid.uniones, 8, 2),
                    enSegundos: num(b.antiRaid && b.antiRaid.enSegundos, 10, 1),
                    accion: ['kick', 'ban', 'timeout'].includes(b.antiRaid && b.antiRaid.accion) ? b.antiRaid.accion : 'kick',
                    timeoutMin: num(b.antiRaid && b.antiRaid.timeoutMin, 60, 1),
                    edadMinHoras: num(b.antiRaid && b.antiRaid.edadMinHoras, 0, 0),
                    lockdownMin: num(b.antiRaid && b.antiRaid.lockdownMin, 10, 1),
                },
                cuentasNuevas: {
                    activo: !!(b.cuentasNuevas && b.cuentasNuevas.activo),
                    edadMinHoras: num(b.cuentasNuevas && b.cuentasNuevas.edadMinHoras, 72, 1),
                    sinAvatar: !(b.cuentasNuevas && b.cuentasNuevas.sinAvatar === false),
                    accion: accionMiembro(b.cuentasNuevas && b.cuentasNuevas.accion, 'alerta'),
                    timeoutMin: num(b.cuentasNuevas && b.cuentasNuevas.timeoutMin, 60, 1),
                    asignarRolId: (b.cuentasNuevas && b.cuentasNuevas.asignarRolId) ? String(b.cuentasNuevas.asignarRolId) : null,
                },
            };

            // Rol de cuarentena (CAL-0004): lo da el bot solo a cualquiera que entre, así que
            // nunca uno con permisos de staff, y con la misma regla de jerarquía que los demás.
            const rolCuarentena = am.cuentasNuevas.asignarRolId;
            const antesAm = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('automod.cuentasNuevas.asignarRolId').lean();
            const rolCuarentenaAntes = antesAm?.automod?.cuentasNuevas?.asignarRolId || null;
            if (rolCuarentena && rolCuarentena !== rolCuarentenaAntes) {
                const guildAm = client.guilds.cache.get(req.params.guildId);
                const rol = guildAm && guildAm.roles.cache.get(rolCuarentena);
                if (guildAm && (!rol || rol.id === guildAm.id || rol.managed)) return res.status(400).json({ error: 'Ese rol no existe o no se puede dar' });
                const peligro = errorRolPeligroso(rol);
                if (peligro) return res.status(400).json({ error: peligro });
                const errRol = await errorRolesNuevos(client, req.staff, req.params.guildId, [rolCuarentena], [rolCuarentenaAntes]);
                if (errRol) return res.status(403).json({ error: errRol });
            }

            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: { automod: am } },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar automod:', error);
            res.status(500).json({ error: 'No se pudo guardar el automoderador' });
        }
    });

    // --- SEGURIDAD: verificación de entrada ---
    app.put('/api/config/:guildId/verificacion', exigeArea('entrada'), async (req, res) => {
        try {
            const b = req.body.verificacion || req.body || {};
            const cfgVer = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('idioma verificacion.rolVerificadoId');
            const fab = (ruta) => textoDeFabrica(ruta, cfgVer && cfgVer.idioma);
            const v = {
                activo: !!b.activo,
                canalId: b.canalId ? String(b.canalId) : null,
                rolVerificadoId: b.rolVerificadoId ? String(b.rolVerificadoId) : null,
                modo: b.modo === 'captcha' ? 'captcha' : 'boton',
                titulo: String(b.titulo || fab('verificacion.titulo')).slice(0, 256),
                descripcion: String(b.descripcion || '').slice(0, 2000),
                textoBoton: String(b.textoBoton || fab('verificacion.textoBoton')).slice(0, 80),
                embed: sanearEmbed(b.embed), // embed personalizable del panel (null = básico)
            };
            const errRolV = await errorRolesNuevos(client, req.staff, req.params.guildId, [v.rolVerificadoId], [cfgVer && cfgVer.verificacion && cfgVer.verificacion.rolVerificadoId]);
            if (errRolV) return res.status(403).json({ error: errRolV });
            const set = Object.fromEntries(Object.entries(v).map(([k, val]) => [`verificacion.${k}`, val]));
            // Color del botón (verde, azul, gris o rojo); si no llega, se deja como estaba.
            if (b.estiloBoton !== undefined) set['verificacion.estiloBoton'] = sanearEstiloBoton(b.estiloBoton);
            // Puertas de entrada excluyentes: al activar la verificación normal se
            // apaga la doble bienvenida (solo el flag, sin tocar sus versiones).
            if (v.activo) set['embudoAB.activo'] = false;
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: set },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar verificación:', error);
            res.status(500).json({ error: 'No se pudo guardar la verificación' });
        }
    });

    // Publica (o reedita) el panel de verificación en el canal configurado.
    // --- PREGUNTAS AL ENTRAR y CERRAR EL SERVIDOR (1.9.12) ---
    // utils/preguntasEntrada.js y utils/cierreServidor.js.
    app.put('/api/seguridad/:guildId/preguntas', exigeArea('entrada'), async (req, res) => {
        try {
            const b = req.body || {};
            const preguntas = require('../utils/preguntasEntrada.js').sanearPreguntas(b.preguntas);
            const actual = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean();
            const rolesDe = (lista) => (lista || []).flatMap((q) => (q.opciones || []).map((o) => o.rolId));
            const errRol = await errorRolesNuevos(client, req.staff, req.params.guildId, rolesDe(preguntas), rolesDe(actual && actual.preguntasEntrada && actual.preguntasEntrada.preguntas));
            if (errRol) return res.status(403).json({ error: errRol });
            // Solo lo que llega (la tarjeta de «Cerrar el servidor» manda solo su interruptor).
            const set = {};
            if (b.activo !== undefined) set['preguntasEntrada.activo'] = !!b.activo;
            if (b.preguntas !== undefined) set['preguntasEntrada.preguntas'] = preguntas;
            if (b.ocultarVerificacion !== undefined) set['preguntasEntrada.ocultarVerificacion'] = b.ocultarVerificacion !== false;
            // Aprobación del staff (1.9.13). Desde 1.9.15 se elige quién espera: nadie,
            // todos o solo los sospechosos (`aprobacion` queda a juego para lo de antes).
            if (b.aprobacion !== undefined) set['preguntasEntrada.aprobacion'] = !!b.aprobacion;
            if (b.aprobacionModo !== undefined) {
                const modo = ['nunca', 'siempre', 'sospechosos'].includes(b.aprobacionModo) ? b.aprobacionModo : 'nunca';
                set['preguntasEntrada.aprobacionModo'] = modo;
                set['preguntasEntrada.aprobacion'] = modo !== 'nunca';
            }
            if (b.revisarCuentaDias !== undefined) set['preguntasEntrada.revisarCuentaDias'] = Math.min(365, Math.max(0, parseInt(b.revisarCuentaDias, 10) || 0));
            if (b.revisarSinAvatar !== undefined) set['preguntasEntrada.revisarSinAvatar'] = b.revisarSinAvatar !== false;
            if (b.rolAvisoId !== undefined) {
                const id = /^\d{5,25}$/.test(String(b.rolAvisoId || '')) ? String(b.rolAvisoId) : null;
                const guild = client.guilds.cache.get(req.params.guildId);
                set['preguntasEntrada.rolAvisoId'] = id && guild && !guild.roles.cache.has(id) ? null : id;
            }
            if (b.canalRevisionId !== undefined) {
                // Solo un canal de este servidor (el bot tampoco manda las solicitudes a otro).
                const id = /^\d{5,25}$/.test(String(b.canalRevisionId || '')) ? String(b.canalRevisionId) : null;
                const guild = client.guilds.cache.get(req.params.guildId);
                set['preguntasEntrada.canalRevisionId'] = id && guild && !guild.channels.cache.has(id) ? null : id;
            }
            if (b.mensajeRechazo !== undefined) set['preguntasEntrada.mensajeRechazo'] = String(b.mensajeRechazo || '').slice(0, 1500);
            if (b.mensajeAceptada !== undefined) set['preguntasEntrada.mensajeAceptada'] = String(b.mensajeAceptada || '').slice(0, 1500);
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId }, { $set: set }, { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error guardando las preguntas al entrar:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });
    // --- OPCIONES DE LA VERIFICACIÓN (1.9.15): requisitos, normas, captcha, al
    // verificarse, quien no se verifica y registro (utils/puertaEntrada.js) ---
    app.put('/api/seguridad/:guildId/opciones', exigeArea('entrada'), async (req, res) => {
        try {
            const puerta = require('../utils/puertaEntrada.js');
            const actual = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('opcionesEntrada').lean();
            const antes = (actual && actual.opcionesEntrada) || {};
            const o = puerta.sanearOpciones(req.body || {}, antes);
            const guild = client.guilds.cache.get(req.params.guildId);
            // Solo roles y canales de este servidor.
            if (guild) {
                o.rolesExtra = o.rolesExtra.filter((id) => guild.roles.cache.has(id));
                if (o.rolNoVerificadoId && !guild.roles.cache.has(o.rolNoVerificadoId)) o.rolNoVerificadoId = null;
                if (o.canalRegistroId && !guild.channels.cache.has(o.canalRegistroId)) o.canalRegistroId = null;
            }
            // «Sin verificar» se quita al verificarse: no puede ser el rol de acceso (se colarían
            // al entrar y lo perderían al verificarse) ni uno de los roles de más.
            const cfgAcceso = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('verificacion.rolVerificadoId embudoAB.rolVerificadoId').lean();
            if (o.rolNoVerificadoId && puerta.rolesAcceso(cfgAcceso).includes(o.rolNoVerificadoId)) {
                return res.status(400).json({ error: 'El rol «Sin verificar» no puede ser el rol de acceso', codigo: 'mismo-rol' });
            }
            o.rolesExtra = o.rolesExtra.filter((id) => id !== o.rolNoVerificadoId);
            // Nadie puede hacer que el bot dé roles que no podría dar a mano.
            const errRol = await errorRolesNuevos(client, req.staff, req.params.guildId, [...o.rolesExtra, o.rolNoVerificadoId], [...(antes.rolesExtra || []), antes.rolNoVerificadoId]);
            if (errRol) return res.status(403).json({ error: errRol });
            const set = Object.fromEntries(Object.entries(o).map(([k, v]) => [`opcionesEntrada.${k}`, v]));
            const config = await ServidorConfig.findOneAndUpdate({ guildId: req.params.guildId }, { $set: set }, { returnDocument: 'after', upsert: true });
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error guardando las opciones de la verificación:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });
    // Registro de la verificación: lo último que ha pasado y las cifras de la semana.
    app.get('/api/seguridad/:guildId/verificaciones/registro', exigeArea('entrada'), async (req, res) => {
        try {
            const RegistroEntrada = require('../models/RegistroEntrada.js');
            const gid = req.params.guildId;
            const semana = new Date(Date.now() - 7 * 86400000);
            const SolicitudEntrada = require('../models/SolicitudEntrada.js');
            const [eventos, porTipo, esperando] = await Promise.all([
                RegistroEntrada.find({ guildId: gid }).sort({ fecha: -1 }).limit(50).lean(),
                RegistroEntrada.aggregate([{ $match: { guildId: gid, fecha: { $gte: semana } } }, { $group: { _id: '$tipo', n: { $sum: 1 } } }]),
                SolicitudEntrada.countDocuments({ guildId: gid, estado: { $in: ['pendiente', 'revisando'] } }),
            ]);
            // «Esperando al staff» son las que siguen esperando ahora, no las que llegaron.
            res.json({ eventos, semana: Object.fromEntries(porTipo.map((x) => [x._id, x.n])), esperando });
        } catch (error) {
            console.error('Error leyendo el registro de la verificación:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });
    // Verificar a alguien a mano (le da el acceso como si se hubiera verificado).
    app.post('/api/seguridad/:guildId/verificar', exigeArea('entrada'), async (req, res) => {
        try {
            const gid = req.params.guildId;
            const guild = client.guilds.cache.get(gid);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado', codigo: 'servidor' });
            const id = (String((req.body && req.body.usuario) || '').match(/\d{15,25}/) || [])[0];
            const member = id ? await guild.members.fetch(id).catch(() => null) : null;
            if (!member) return res.status(404).json({ error: 'No está en el servidor', codigo: 'no-esta' });
            const cfg = await ServidorConfig.findOne({ guildId: gid });
            const puerta = require('../utils/puertaEntrada.js');
            const acceso = puerta.rolAccesoActivo(cfg);
            if (!acceso) return res.status(400).json({ error: 'La verificación no está encendida o no tiene rol de acceso', codigo: 'sin-acceso' });
            if (member.roles.cache.has(acceso)) return res.status(409).json({ error: 'Ya está verificado', codigo: 'ya' });
            const errRol = await errorRolesNuevos(client, req.staff, gid, [acceso, ...puerta.opciones(cfg).rolesExtra], []);
            if (errRol) return res.status(403).json({ error: errRol, codigo: 'jerarquia' });
            const origen = cfg.embudoAB && cfg.embudoAB.activo && cfg.embudoAB.rolVerificadoId === acceso ? 'embudo' : 'verif';
            const quien = (req.staff && req.staff.username) || 'Panel';
            const pe = require('../utils/preguntasEntrada.js');
            // Si estaba esperando al staff, se acepta su solicitud (con sus respuestas, el
            // privado y el aviso del staff cerrado); si no, se le da el acceso sin más.
            const SolicitudEntrada = require('../models/SolicitudEntrada.js');
            const pendiente = await SolicitudEntrada.findOne({ guildId: gid, userId: member.id, estado: { $in: ['pendiente', 'revisando'] } }).select('_id').lean();
            let fallo = false;
            if (pendiente) fallo = !!(await pe.revisarSolicitud(client, pendiente._id, { guildId: gid, aceptar: true, revisor: quien })).fallo;
            else fallo = !!((await pe.concederEntrada(client, { gid, cfg, userId: member.id, respuestas: {}, origen, via: 'manual', detalle: quien })) || {}).fallo;
            res.json({ success: true, fallo, usuario: { id: member.id, nombre: member.user.username } });
        } catch (error) {
            console.error('Error al verificar a mano:', error);
            res.status(500).json({ error: 'No se pudo verificar' });
        }
    });

    // Verificaciones pendientes de aprobar (y las últimas revisadas), y revisarlas desde el panel
    // (área «entrada», la misma que la sección Verificación).
    app.get('/api/seguridad/:guildId/verificaciones', exigeArea('entrada'), async (req, res) => {
        try {
            const SolicitudEntrada = require('../models/SolicitudEntrada.js');
            const [pendientes, revisadas] = await Promise.all([
                SolicitudEntrada.find({ guildId: req.params.guildId, estado: { $in: ['pendiente', 'revisando'] } }).sort({ fecha: 1 }).limit(100).lean(),
                SolicitudEntrada.find({ guildId: req.params.guildId, estado: { $in: ['aceptada', 'rechazada'] } }).sort({ revisadaFecha: -1 }).limit(10).lean(),
            ]);
            res.json({ pendientes, revisadas });
        } catch (error) {
            console.error('Error al listar verificaciones:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });
    app.post('/api/seguridad/:guildId/verificaciones/:id/revisar', exigeArea('entrada'), async (req, res) => {
        try {
            const SolicitudEntrada = require('../models/SolicitudEntrada.js');
            const doc = await SolicitudEntrada.findOne({ _id: req.params.id, guildId: req.params.guildId }).catch(() => null);
            if (!doc) return res.status(404).json({ error: 'No encontrada', codigo: 'not-found' });
            const aceptar = !!(req.body && req.body.aceptar);
            const motivo = String((req.body && req.body.motivo) || '').slice(0, 1000);
            if (!aceptar && !motivo.trim()) return res.status(400).json({ error: 'Escribe el motivo del rechazo', codigo: 'motivo' });
            const r = await require('../utils/preguntasEntrada.js').revisarSolicitud(client, doc._id, { guildId: req.params.guildId, aceptar, motivo, revisor: (req.staff && req.staff.username) || 'Panel' });
            res.json({ success: true, aviso: r.aviso, fallo: r.fallo });
        } catch (error) {
            const codigos = { 'ya-revisada': 409, 'no-esta': 410, 'not-found': 404 };
            if (codigos[error.message]) return res.status(codigos[error.message]).json({ error: error.message, codigo: error.message });
            console.error('Error al revisar una verificación:', error);
            res.status(500).json({ error: 'No se pudo revisar' });
        }
    });

    app.get('/api/seguridad/:guildId/cierre', exigeArea('entrada'), async (req, res) => {
        const guild = client.guilds.cache.get(req.params.guildId);
        if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
        const cfg = await ServidorConfig.findOne({ guildId: guild.id }).lean();
        res.json(require('../utils/cierreServidor.js').estadoCierre(guild, cfg));
    });
    // Cerrar o abrir toca los permisos de @everyone: solo administradores.
    app.post('/api/seguridad/:guildId/cierre', exigeArea('entrada'), exigeAdmin, async (req, res) => {
        const guild = client.guilds.cache.get(req.params.guildId);
        if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
        const cierre = require('../utils/cierreServidor.js');
        try {
            const cfg = await ServidorConfig.findOne({ guildId: guild.id }).lean();
            if (req.body && req.body.accion === 'abrir') {
                await cierre.abrir(guild);
                return res.json({ success: true, estado: cierre.estadoCierre(guild, cfg), fallos: [] });
            }
            const r = await cierre.cerrar(guild, cfg, { arreglarCanales: !(req.body && req.body.arreglarCanales === false) });
            res.json({ success: true, ...r });
        } catch (error) {
            const codigos = { 'sin-rol': 'Elige primero el rol de acceso (y que exista).', 'sin-canal': 'Elige primero el canal de verificación (y que exista).', 'sin-permisos': 'El bot necesita «Gestionar roles» y «Gestionar canales».', 'rol-alto': 'El rol de acceso está por encima del rol del bot: súbelo en Discord.' };
            if (codigos[error.message]) return res.status(400).json({ error: codigos[error.message], codigo: error.message });
            console.error('Error al cerrar/abrir el servidor:', error);
            res.status(500).json({ error: 'Discord no lo ha permitido', codigo: 'discord' });
        }
    });

    app.post('/api/seguridad/:guildId/verificacion/publicar', exigeArea('entrada'), async (req, res) => {
        try {
            const mensajeId = await publicarPanelVerificacion(client, req.params.guildId);
            res.json({ success: true, mensajeId });
        } catch (error) {
            console.error('Error al publicar panel de verificación:', error);
            res.status(400).json({ error: error.message || 'No se pudo publicar el panel' });
        }
    });

    // --- MI CUENTA: el mensaje fijo se personaliza entero (1.9.12) ---
    // Lo de fábrica (en el idioma del bot en el servidor) para empezar a editar desde ahí.
    app.get('/api/cuenta/:guildId/mensaje-defecto', exigeArea('config'), async (req, res) => {
        const cfg = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean().catch(() => null);
        const cuenta = require('../utils/cuenta.js');
        res.json({ embed: cuenta.embedCuentaDefecto(cfg), etiquetas: cuenta.etiquetasCuentaDefecto(cfg) });
    });
    // Guarda cómo es el mensaje (no lo publica: eso es «Publicar/Actualizar»).
    app.put('/api/cuenta/:guildId/mensaje', exigeArea('config'), async (req, res) => {
        try {
            const b = req.body || {};
            const embed = sanearEmbed(b.embed);
            const etiquetas = {};
            for (const k of ['tickets', 'tienda', 'musica', 'tarjeta']) etiquetas[k] = String((b.etiquetas && b.etiquetas[k]) || '').trim().slice(0, 80);
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: {
                    'panelCuenta.contenido': String(b.contenido || '').slice(0, 2000),
                    'panelCuenta.embed': b.embed && embedTieneAlgo(embed) ? embed : null,
                    'panelCuenta.textoBoton': String(b.textoBoton || '').trim().slice(0, 80) || null,
                    'panelCuenta.estiloBoton': sanearEstiloBoton(b.estiloBoton),
                    'panelCuenta.botonWeb': b.botonWeb !== false,
                    'panelCuenta.secciones': b.secciones !== false,
                    'panelCuenta.etiquetas': etiquetas,
                } },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error guardando el mensaje de Mi cuenta:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // --- MI CUENTA: mensaje fijo con el botón «Abrir mi cuenta» (utils/cuenta.js) ---
    // Lo publica (o lo actualiza, si ya estaba en ese canal) en el canal elegido.
    app.post('/api/cuenta/:guildId/panel', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(String((req.body && req.body.canalId) || ''));
            if (!canal || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(canal.type)) {
                return res.status(400).json({ error: 'Elige un canal de texto', codigo: 'canal' });
            }
            const cuenta = require('../utils/cuenta.js');
            if (!cuenta.puedePublicar(canal)) return res.status(403).json({ error: 'El bot no puede escribir en ese canal', codigo: 'sin_permiso' });
            const cfg = await ServidorConfig.findOne({ guildId: guild.id });
            const { mensaje, actualizado } = await cuenta.publicarPanelCuenta(canal, cfg);
            res.json({ success: true, actualizado, canalId: canal.id, mensajeId: mensaje.id, url: mensaje.url });
        } catch (error) {
            console.error('Error al publicar el botón de Mi cuenta:', error);
            res.status(500).json({ error: 'No se pudo publicar el mensaje' });
        }
    });

    // --- PRESENTACIÓN DE SOKYO: mensaje fijo que presenta el bot (utils/presentacionSokyo.js) ---
    app.get('/api/cuenta/:guildId/presentacion', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const cfg = await ServidorConfig.findOne({ guildId: guild.id }).lean();
            res.json(await require('../utils/presentacionSokyo.js').estado(guild, cfg));
        } catch (error) {
            console.error('Error mirando la presentación de Sokyo:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });
    app.post('/api/cuenta/:guildId/presentacion', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(String((req.body && req.body.canalId) || ''));
            if (!canal || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(canal.type)) {
                return res.status(400).json({ error: 'Elige un canal de texto', codigo: 'canal' });
            }
            if (!require('../utils/presentacionSokyo.js').puedePublicar(canal)) return res.status(403).json({ error: 'El bot no puede escribir en ese canal', codigo: 'sin_permiso' });
            const cfg = await ServidorConfig.findOne({ guildId: guild.id }).lean();
            const { mensaje, actualizado } = await require('../utils/presentacionSokyo.js').publicar(canal, cfg || { guildId: guild.id });
            res.json({ success: true, actualizado, canalId: canal.id, mensajeId: mensaje.id, url: mensaje.url });
        } catch (error) {
            console.error('Error publicando la presentación de Sokyo:', error);
            res.status(500).json({ error: 'No se pudo publicar el mensaje' });
        }
    });

    // --- EMBUDO DE BIENVENIDA: Test A/B de retención ---
    app.put('/api/config/:guildId/embudo', exigeArea('entrada'), async (req, res) => {
        try {
            const cfgActual = await ServidorConfig.findOne({ guildId: req.params.guildId });
            if (!billing.esPro(cfgActual)) return res.status(402).json({ error: 'El embudo de bienvenida A/B es una función Pro.' });
            const b = req.body.embudoAB || req.body || {};
            const a = b.varianteA || {};
            const bb = b.varianteB || {};
            // Campos vacíos: el texto de fábrica en el idioma del servidor.
            const fab = (ruta) => textoDeFabrica(ruta, cfgActual && cfgActual.idioma);
            const set = {
                'embudoAB.activo': !!b.activo,
                'embudoAB.entrega': ['md', 'ambos'].includes(b.entrega) ? b.entrega : 'panel',
                'embudoAB.canalId': b.canalId ? String(b.canalId) : null,
                'embudoAB.rolVerificadoId': b.rolVerificadoId ? String(b.rolVerificadoId) : null,
                'embudoAB.varianteA.titulo': String(a.titulo || fab('embudoAB.varianteA.titulo')).slice(0, 256),
                'embudoAB.varianteA.reglas': String(a.reglas || '').slice(0, 2000),
                'embudoAB.varianteA.captcha': a.captcha !== false,
                'embudoAB.varianteA.textoBoton': String(a.textoBoton || fab('embudoAB.varianteA.textoBoton')).slice(0, 80),
                'embudoAB.varianteB.titulo': String(bb.titulo || fab('embudoAB.varianteB.titulo')).slice(0, 256),
                'embudoAB.varianteB.descripcion': String(bb.descripcion || '').slice(0, 2000),
                'embudoAB.varianteB.color': /^#[0-9a-fA-F]{6}$/.test(bb.color || '') ? bb.color : '#5865F2',
                'embudoAB.varianteB.reglas': String(bb.reglas || '').slice(0, 2000),
                'embudoAB.varianteB.textoBoton': String(bb.textoBoton || fab('embudoAB.varianteB.textoBoton')).slice(0, 80),
            };
            // Mensaje del panel público (texto, embed con imágenes/GIF y botón). Si no
            // llega (panel antiguo en caché), se deja como estaba.
            if (b.panel && typeof b.panel === 'object') {
                const p = b.panel;
                const embed = sanearEmbed(p.embed);
                set['embudoAB.panel'] = {
                    contenido: String(p.contenido || '').slice(0, 2000),
                    embed: embedTieneAlgo(embed) ? embed : null,
                    textoBoton: String(p.textoBoton || '').trim().slice(0, 80) || null,
                    estiloBoton: sanearEstiloBoton(p.estiloBoton),
                };
            }
            // Puertas de entrada excluyentes: al activar la doble bienvenida se
            // apaga la verificación normal (solo el flag, sin tocar su config).
            if (b.activo) set['verificacion.activo'] = false;
            const errRolE = await errorRolesNuevos(client, req.staff, req.params.guildId, [set['embudoAB.rolVerificadoId']], [cfgActual && cfgActual.embudoAB && cfgActual.embudoAB.rolVerificadoId]);
            if (errRolE) return res.status(403).json({ error: errRolE });
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: set },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar embudo:', error);
            res.status(500).json({ error: 'No se pudo guardar el embudo' });
        }
    });

    // Publica (o reedita) el panel del embudo en el canal configurado.
    app.post('/api/embudo/:guildId/publicar', exigeArea('entrada'), async (req, res) => {
        try {
            const cfgActual = await ServidorConfig.findOne({ guildId: req.params.guildId });
            if (!billing.esPro(cfgActual)) return res.status(402).json({ error: 'El embudo de bienvenida A/B es una función Pro.' });
            const mensajeId = await publicarPanelEmbudo(client, req.params.guildId);
            res.json({ success: true, mensajeId });
        } catch (error) {
            console.error('Error al publicar panel del embudo:', error.message);
            res.status(400).json({ error: error.message || 'No se pudo publicar el panel' });
        }
    });

    // --- COMUNIDAD: mensajes de bienvenida y despedida ---
    app.put('/api/config/:guildId/bienvenidas', exigeArea('entrada'), async (req, res) => {
        try {
            const norm = (b) => {
                b = b || {};
                const embed = sanearEmbed(b.embed);
                return {
                    activo: !!b.activo,
                    canalId: b.canalId ? String(b.canalId) : null,
                    contenido: String(b.contenido || '').slice(0, 2000),
                    mencionar: !!b.mencionar,
                    // Se guarda aunque solo tenga campos a medias: si no, el autoguardado
                    // borraba el campo recién añadido antes de poder escribirlo.
                    embed: embedTieneAlgo(embed) ? embed : null,
                };
            };
            const set = {};
            for (const [k, v] of Object.entries(norm(req.body.bienvenida))) set[`bienvenida.${k}`] = v;
            for (const [k, v] of Object.entries(norm(req.body.despedida))) set[`despedida.${k}`] = v;
            // Bienvenidas extra (p. ej. una por juego): hasta 15, cada una con su nombre,
            // cuándo se manda (al entrar o al recibir un rol) y su mensaje.
            if (Array.isArray(req.body.extras)) {
                const usados = new Set();
                set.bienvenidasExtra = req.body.extras.slice(0, 15).map((x, i) => {
                    let id = /^[a-z0-9]{4,24}$/i.test(String(x?.id || '')) ? String(x.id) : crypto.randomBytes(5).toString('hex');
                    if (usados.has(id)) id = crypto.randomBytes(5).toString('hex');
                    usados.add(id);
                    const cuando = x?.cuando === 'rol' ? 'rol' : 'entrar';
                    return {
                        id,
                        nombre: String(x?.nombre || '').trim().slice(0, 50) || `Bienvenida ${i + 2}`,
                        cuando,
                        rolId: cuando === 'rol' && x?.rolId ? String(x.rolId) : null,
                        ...norm(x),
                    };
                });
            }
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: set },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar bienvenidas:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // Envía un mensaje de prueba (bienvenida/despedida) al canal, usando al propio
    // staff que lo solicita como miembro de ejemplo.
    app.post('/api/bienvenidas/:guildId/probar', exigeArea('entrada'), async (req, res) => {
        try {
            const gid = req.params.guildId;
            const tipo = req.body.tipo === 'despedida' ? 'despedida' : 'bienvenida';
            const cfg = await ServidorConfig.findOne({ guildId: gid });
            if (!cfg) return res.status(404).json({ error: 'Servidor sin configurar.' });
            const guild = client.guilds.cache.get(gid);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado.' });
            // El panel autentica como staff (req.staff); el portal como usuario (req.usuario).
            const probadorId = (req.staff && req.staff.id) || (req.usuario && req.usuario.id);
            if (!probadorId) return res.status(401).json({ error: 'Sesión no válida.' });
            const member = await guild.members.fetch(probadorId).catch(() => null);
            if (!member) return res.status(400).json({ error: 'No estás en ese servidor para la prueba.' });
            // prueba: se manda aunque aún no esté activado (para verlo antes de activarlo),
            // y los errores salen en el idioma del panel de quien prueba.
            const opciones = { prueba: true, idioma: idiomaPanel(req, cfg) };
            let r;
            if (req.body.extraId) {
                // Una bienvenida extra concreta (la que está abierta en el panel).
                const extra = (cfg.bienvenidasExtra || []).find((m) => m && m.id === String(req.body.extraId));
                if (!extra) return res.status(404).json({ error: 'Ese mensaje ya no existe. Recarga la página.' });
                r = await enviarExtra(member, extra, cfg, opciones);
            } else {
                r = await (tipo === 'despedida' ? enviarDespedida : enviarBienvenida)(member, cfg, opciones);
            }
            if (r && r.error) return res.status(400).json({ error: r.error });
            res.json({ success: true });
        } catch (error) {
            console.error('Error en prueba de bienvenida:', error.message);
            res.status(500).json({ error: 'No se pudo enviar la prueba' });
        }
    });

    // --- SEGURIDAD: ajustes de reportes ---
    app.put('/api/config/:guildId/reportes', exigeArea('moderacion'), async (req, res) => {
        try {
            const b = req.body.reportes || req.body || {};
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: {
                    'reportes.activo': !!b.activo, 'reportes.canalId': b.canalId ? String(b.canalId) : null,
                    ...(b.ocultarAutor !== undefined ? { 'reportes.ocultarAutor': b.ocultarAutor !== false } : {}),
                    ...(Array.isArray(b.rolesVerAutor) ? { 'reportes.rolesVerAutor': b.rolesVerAutor.map(String).filter((x) => /^\d{5,25}$/.test(x)).slice(0, 25) } : {}),
                } },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar reportes:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // Listado de reportes (filtrado por servidor / staff).
    app.get('/api/reportes', async (req, res) => {
        try {
            const { guildId } = req.query;
            const filtro = {};
            if (guildId) filtro.guildId = guildId;
            else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
            const docs = await Reporte.find(filtro).sort({ fecha: -1 }).limit(200).lean();
            // Quién reportó: solo para administradores y los roles elegidos (como en Discord).
            res.json(await reportesParaPanel(client, req.staff, docs));
        } catch (error) {
            console.error('Error al listar reportes:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // Cambia el estado de un reporte (resolver / descartar) desde el panel.
    app.put('/api/reportes/:id', async (req, res) => {
        try {
            const estado = ['resuelto', 'descartado', 'pendiente'].includes(req.body.estado) ? req.body.estado : null;
            if (!estado) return res.status(400).json({ error: 'Estado no válido' });
            const doc = await Reporte.findById(req.params.id);
            if (!doc) return res.status(404).json({ error: 'Reporte no encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: 'Sin permiso para este servidor' });
            }
            doc.estado = estado;
            doc.resueltoPor = (req.staff && req.staff.username) || 'Panel Web';
            doc.resueltoFecha = estado === 'pendiente' ? null : new Date();
            await doc.save();
            const [reporte] = await reportesParaPanel(client, req.staff, [doc]); // sin el autor si no puede verlo
            res.json({ success: true, reporte });
        } catch (error) {
            console.error('Error al actualizar reporte:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // Abre un ticket a raíz de un reporte (lo enlaza y lo marca como resuelto).
    app.post('/api/reportes/:id/ticket', async (req, res) => {
        try {
            const doc = await Reporte.findById(req.params.id);
            if (!doc) return res.status(404).json({ error: 'Reporte no encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: 'Sin permiso para este servidor' });
            }
            const r = await abrirTicketDesdeReporte(client, req.params.id, (req.staff && req.staff.username) || 'Panel Web');
            const [reporte] = await reportesParaPanel(client, req.staff, [r.reporte]); // sin el autor si no puede verlo
            res.json({ success: true, canalId: r.canalId, reporte });
        } catch (error) {
            console.error('Error al abrir ticket desde reporte:', error);
            res.status(400).json({ error: error.message || 'No se pudo abrir el ticket' });
        }
    });

    // --- SEGURIDAD: exportar / importar configuración del servidor ---
    // Campos que NO se exportan/importan (identidad, estado interno, premium).
    // CAL-0092: tampoco el plan ni los datos de cobro (ids de Stripe, quién paga) ni la clave del webhook saliente
    // (`limpiarBackup`): un archivo de copia se pasa de mano en mano.
    const CAMPOS_NO_BACKUP = ['_id', '__v', 'guildId', 'esPremium', 'premiumHasta', 'autoAsignarIndex',
        'plan', 'premiumCancelaAlFinal', 'stripeCustomerId', 'stripeSubscriptionId', 'soporteCompradorId', 'trialUsado', 'iaUsos', 'iaMesRef'];
    const limpiarBackup = (cfg) => {
        for (const k of CAMPOS_NO_BACKUP) delete cfg[k];
        if (cfg.webhooksSalientes && typeof cfg.webhooksSalientes === 'object') delete cfg.webhooksSalientes.secret;
        limpiarCrecimiento(cfg.crecimiento);
        return cfg;
    };
    // CAL-0093: la copia de seguridad es de Pro (lo dicen el menú y la web). Los propietarios del bot, siempre.
    const exigeProBackup = async (req, res, guildId) => {
        if (req.staff?.owner) return true;
        const cfg = await ServidorConfig.findOne({ guildId }).lean();
        if (billing.esPro(cfg)) return true;
        res.status(402).json({ error: 'La copia de seguridad es una función Pro.', codigo: 'pro' });
        return false;
    };
    // CAL-0143: roles que el bot da a CUALQUIERA (al entrar, al votar, al ganar…). Al guardar su sección nunca valen
    // con permisos de staff; al importar tampoco: se dejan vacíos y se dice cuáles (`rolesQuitados`).
    const ROLES_PARA_CUALQUIERA = ['automod.cuentasNuevas.asignarRolId', 'crecimiento.votos.rolId', 'temporadas.rolCampeonId',
        'bromas.rolPayasoId', 'mascota.rolCuidadorId', 'cumpleanos.rolId'];
    function quitarRolesPeligrosos(planos, guild) {
        const quitados = [];
        if (!guild) return quitados;
        const peligroso = (id) => {
            const rol = id ? guild.roles.cache.get(String(id)) : null;
            return rol && errorRolPeligroso(rol) ? rol : null;
        };
        for (const ruta of ROLES_PARA_CUALQUIERA) {
            const rol = peligroso(planos[ruta]);
            if (rol) { planos[ruta] = null; quitados.push(rol.name); }
        }
        const ruta = 'crecimiento.invitaciones.recompensas';
        if (Array.isArray(planos[ruta])) {
            planos[ruta] = planos[ruta].filter((r) => {
                const rol = peligroso(r?.rolId);
                if (rol) quitados.push(rol.name);
                return !rol;
            });
        }
        return [...new Set(quitados)];
    }
    // Crecimiento: la dirección de la página, su invitación, las visitas y el estado
    // del bump son de ESTE servidor (la dirección es única: en otro chocaría).
    const CRECIMIENTO_NO_BACKUP = {
        pagina: ['activo', 'slug', 'invitacionCodigo', 'visitas'],
        bump: ['proximoBump', 'recordado', 'ultimoCanalId', 'ultimoAvisoId', 'ultimoBumpPor', 'ultimoBumpFecha'],
    };
    const limpiarCrecimiento = (c) => {
        if (!c || typeof c !== 'object') return c;
        for (const [sec, campos] of Object.entries(CRECIMIENTO_NO_BACKUP)) {
            if (c[sec] && typeof c[sec] === 'object') for (const k of campos) delete c[sec][k];
        }
        return c;
    };
    const { areaDeCampo, areasDeCampos } = require('../utils/areasConfig.js');
    app.get('/api/config/:guildId/export', exigeArea('config'), async (req, res) => {
        try {
            if (!(await exigeProBackup(req, res, req.params.guildId))) return;
            const cfg = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean();
            if (!cfg) return res.status(404).json({ error: 'Sin configuración' });
            // `areas`: las secciones que trae el archivo (al importar se puede elegir cuáles, 2.7.10).
            const config = limpiarBackup(cfg);
            res.json({ version: 1, exportado: new Date().toISOString(), areas: [...areasDeCampos(Object.keys(config))], config });
        } catch (error) {
            console.error('Error al exportar config:', error);
            res.status(500).json({ error: 'No se pudo exportar' });
        }
    });

    // Copias automáticas semanales de los servidores Pro (utils/copiasServidor.js, 2.7.10): la lista y cada una, para
    // descargarla o restaurarla (se restaura con /import, igual que un archivo).
    const copiasServidor = require('../utils/copiasServidor.js');
    app.get('/api/config/:guildId/copias', exigeArea('config'), async (req, res) => {
        try {
            if (!(await exigeProBackup(req, res, req.params.guildId))) return;
            const lista = await copiasServidor.listar(req.params.guildId);
            res.json({ copias: lista.map((c) => ({ id: String(c._id), fecha: c.fecha })), cadaDias: 7, max: copiasServidor.MAX });
        } catch (error) {
            console.error('Error al listar copias:', error);
            res.status(500).json({ error: 'No se pudieron cargar las copias' });
        }
    });
    app.get('/api/config/:guildId/copias/:id', exigeArea('config'), async (req, res) => {
        try {
            if (!(await exigeProBackup(req, res, req.params.guildId))) return;
            if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(404).json({ error: 'Esa copia ya no existe' });
            const c = await require('../models/CopiaServidor.js').findOne({ _id: req.params.id, guildId: req.params.guildId }).lean();
            if (!c) return res.status(404).json({ error: 'Esa copia ya no existe' });
            res.json({ version: 1, exportado: new Date(c.fecha).toISOString(), areas: [...areasDeCampos(Object.keys(c.config || {}))], config: c.config });
        } catch (error) {
            console.error('Error al leer la copia:', error);
            res.status(500).json({ error: 'No se pudo leer la copia' });
        }
    });
    if (client && process.env.NODE_ENV !== 'test') {
        const tickCopias = () => copiasServidor.hacerCopias(client, limpiarBackup)
            .then((n) => { if (n) console.log(`💾 Copia semanal de ${n} servidor(es) Pro.`); })
            .catch((e) => console.error('Copias semanales:', e.message));
        setTimeout(tickCopias, 15 * 60 * 1000).unref?.();
        setInterval(tickCopias, 60 * 60 * 1000).unref?.();
    }

    // Aplica una configuración (de un archivo o copiada de otro servidor) a un
    // servidor, con las mismas reglas que al configurarlo a mano. Devuelve
    // { status, cuerpo } para responder.
    async function aplicarImportacion(req, guildId, entrante, { soloAreas = null, previa = false } = {}) {
        if (!entrante || typeof entrante !== 'object' || Array.isArray(entrante)) return { status: 400, cuerpo: { error: 'Formato no válido' } };
        // Importar solo algunas secciones (2.7.10): lo demás ni se mira (tampoco sus roles), se queda como está.
        if (Array.isArray(soloAreas)) {
            entrante = Object.fromEntries(Object.entries(entrante).filter(([k]) => soloAreas.includes(areaDeCampo(k))));
            if (!Object.keys(entrante).length) return { status: 400, cuerpo: { error: 'No has elegido ninguna sección que esté en la copia.' } };
        }
        const cambios = { ...entrante };
        delete cambios.soloAreas;
        for (const k of CAMPOS_NO_BACKUP) delete cambios[k];
        // Quién entra al panel y quién modera solo lo cambia un administrador (igual
        // que en Acceso y permisos): importando tampoco se lo puede dar nadie más.
        let esAdmin = !req.staff || req.staff.owner;
        if (!esAdmin) {
            const g = client.guilds.cache.get(guildId);
            const m = g ? await g.members.fetch(req.staff.id).catch(() => null) : null;
            esAdmin = !!(m && m.permissions.has(PermissionsBitField.Flags.Administrator));
        }
        if (!esAdmin) for (const k of ['rolesPanelAcceso', 'rolesModeracion', 'accesoAreas']) delete cambios[k];
        // El rol de soporte de los tickets también entra al panel (CAL-0003): nunca se importa
        // ni se copia (de otro servidor no vale; aquí lo elige un administrador en Tickets).
        delete cambios.rolStaffId;
        // Los roles que reparte el bot (autorol, recompensas, verificación…) siguen la
        // misma regla de jerarquía que al configurarlos uno a uno.
        const actualCfg = (await ServidorConfig.findOne({ guildId }).lean()) || {};
        const errRoles = await errorRolesNuevos(client, req.staff, guildId, rolesQueDaElBot(entrante), rolesQueDaElBot(actualCfg));
        if (errRoles) return { status: 403, cuerpo: { error: errRoles } };
        // mensajeId de la verificación no debe importarse (es de otro servidor).
        if (cambios.verificacion) delete cambios.verificacion.mensajeId;
        // Crecimiento campo a campo: así no se pisa la página ni el bump de este servidor.
        if (cambios.crecimiento && typeof cambios.crecimiento === 'object') {
            const c = limpiarCrecimiento(cambios.crecimiento);
            delete cambios.crecimiento;
            for (const [sec, valores] of Object.entries(c)) {
                if (!valores || typeof valores !== 'object' || Array.isArray(valores)) continue;
                for (const [k, v] of Object.entries(valores)) cambios[`crecimiento.${sec}.${k}`] = v;
            }
        }
        // Ajuste a ajuste (con puntos): así no se pisa lo que el bot lleva por su cuenta
        // en este servidor (el estado de los juegos, del bump, mensajes publicados…).
        // Con las reglas de guardar (CAL-0006, utils/importarConfig.js): cada sección solo con su
        // área (lo demás se salta y se avisa en `omitidas`), oro a su tope, techos del plan Free y
        // el webhook saliente solo hacia una dirección pública.
        const { planos, omitidas } = await require('../utils/importarConfig.js').sanearImportacion(cambios, {
            cfgDestino: actualCfg,
            tieneArea: (area) => tieneAreaAcceso(req, guildId, area),
        });
        if (!Object.keys(planos).length && omitidas.length) {
            return { status: 403, cuerpo: { error: 'No tienes acceso a esta sección del panel', codigo: 'area', omitidas } };
        }
        delete planos['webhooksSalientes.secret'];
        if (Array.isArray(soloAreas)) {
            for (const k of Object.keys(planos)) if (!soloAreas.includes(areaDeCampo(k))) delete planos[k];
        }
        const rolesQuitados = quitarRolesPeligrosos(planos, client.guilds.cache.get(guildId));
        // 2.9.0: «Ver qué cambiará» antes de importar: cuántos ajustes cambian en cada sección, sin guardar nada.
        if (previa) {
            const valorEn = (o, ruta) => ruta.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
            // Con los valores por defecto puestos (lo que no está en la base vale lo de fábrica) y sin
            // depender del orden de las claves ni de los _id de las listas.
            const conDefectos = ServidorConfig.hydrate({ ...actualCfg, guildId }).toObject({ depopulate: true });
            const ordenar = (x) => (Array.isArray(x) ? x.map(ordenar) : x && typeof x === 'object' && !(x instanceof Date)
                ? Object.fromEntries(Object.keys(x).filter((k) => k !== '_id' && k !== 'id').sort().map((k) => [k, ordenar(x[k])])) : x);
            const firma = (v) => JSON.stringify(ordenar(v === undefined ? null : JSON.parse(JSON.stringify(v ?? null))));
            const porArea = {};
            for (const [k, v] of Object.entries(planos)) {
                if (firma(valorEn(conDefectos, k)) === firma(v)) continue;
                const a = areaDeCampo(k) || 'config';
                porArea[a] = (porArea[a] || 0) + 1;
            }
            return { status: 200, cuerpo: { previa: true, porArea, total: Object.values(porArea).reduce((x, n) => x + n, 0), omitidas, rolesQuitados } };
        }
        let config = await ServidorConfig.findOneAndUpdate(
            { guildId },
            { $set: planos },
            { returnDocument: 'after', upsert: true },
        );
        // CAL-0138: si importar enciende las temporadas, empieza una nueva desde cero (como en su sección).
        const tpNueva = await require('../utils/temporadas.js')
            .siSeEncendieron(guildId, actualCfg.temporadas, config, { guild: client.guilds.cache.get(guildId) || null })
            .catch((e) => { console.error('Temporadas tras importar:', e.message); return null; });
        if (tpNueva) config = tpNueva;
        return { status: 200, cuerpo: { success: true, config, omitidas, rolesQuitados } };
    }

    app.post('/api/config/:guildId/import/previa', exigeArea('config'), async (req, res) => {
        try {
            if (!(await exigeProBackup(req, res, req.params.guildId))) return;
            const soloAreas = Array.isArray(req.body?.soloAreas) ? req.body.soloAreas.map(String).slice(0, 30) : null;
            const r = await aplicarImportacion(req, req.params.guildId, (req.body && (req.body.config || req.body)) || {}, { soloAreas, previa: true });
            res.status(r.status).json(r.cuerpo);
        } catch (error) {
            console.error('Error al ver la importación:', error);
            res.status(500).json({ error: 'No se pudo leer la copia (¿JSON válido?)' });
        }
    });
    app.post('/api/config/:guildId/import', exigeArea('config'), async (req, res) => {
        try {
            if (!(await exigeProBackup(req, res, req.params.guildId))) return;
            const soloAreas = Array.isArray(req.body?.soloAreas) ? req.body.soloAreas.map(String).slice(0, 30) : null;
            const r = await aplicarImportacion(req, req.params.guildId, (req.body && (req.body.config || req.body)) || {}, { soloAreas });
            res.status(r.status).json(r.cuerpo);
        } catch (error) {
            console.error('Error al importar config:', error);
            res.status(500).json({ error: 'No se pudo importar (¿JSON válido?)' });
        }
    });

    // Copiar la configuración de este servidor a otro de los suyos: los canales y
    // roles se buscan por nombre allí; lo que no exista se deja vacío y se avisa.
    app.post('/api/config/:guildId/copiar', exigeArea('config'), async (req, res) => {
        try {
            const origen = client.guilds.cache.get(req.params.guildId);
            const destino = client.guilds.cache.get(String(req.body?.destino || ''));
            if (!origen || !destino) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (origen.id === destino.id) return res.status(400).json({ error: 'Elige otro servidor' });
            if (!(await tieneAreaAcceso(req, destino.id, 'config'))) return res.status(403).json({ error: 'No tienes acceso a los ajustes de ese servidor' });
            if (!(await exigeProBackup(req, res, origen.id))) return;
            const cfg = await ServidorConfig.findOne({ guildId: origen.id }).lean();
            if (!cfg) return res.status(404).json({ error: 'Sin configuración' });
            limpiarBackup(cfg);
            const { remapearIds } = require('../utils/copiarConfig.js');
            const { cfg: copia, faltan } = remapearIds(cfg, origen, destino);
            const r = await aplicarImportacion(req, destino.id, copia);
            if (r.status !== 200) return res.status(r.status).json(r.cuerpo);
            res.json({ success: true, destino: { id: destino.id, nombre: destino.name }, faltan, omitidas: r.cuerpo.omitidas || [], rolesQuitados: r.cuerpo.rolesQuitados || [] });
        } catch (error) {
            console.error('Error al copiar la config:', error);
            res.status(500).json({ error: 'No se pudo copiar la configuración' });
        }
    });

    // ===================== PRODUCTIVIDAD =====================

    // --- Auto-respuestas / triggers ---
    const TIPOS_AR = ['contiene', 'exacto', 'empieza'];
    app.put('/api/config/:guildId/autorespuestas', exigeArea('mensajes'), async (req, res) => {
        try {
            const arr = Array.isArray(req.body.autoRespuestas) ? req.body.autoRespuestas : [];
            const cfgAR = await ServidorConfig.findOne({ guildId: req.params.guildId });
            const topeAR = limite(cfgAR, 'autoRespuestas');
            if (arr.length > topeAR) {
                return res.status(402).json({ error: `El plan Free permite ${topeAR} auto-respuestas. Sube a Pro para tener ilimitadas.` });
            }
            const limpio = arr.slice(0, 100).map((a) => ({
                activo: a && a.activo !== false,
                nombre: String((a && a.nombre) || '').slice(0, 80),
                patron: String((a && a.patron) || '').slice(0, 200),
                tipo: TIPOS_AR.includes(a && a.tipo) ? a.tipo : 'contiene',
                respuesta: String((a && a.respuesta) || '').slice(0, 2000),
                comoEmbed: !!(a && a.comoEmbed),
                eliminarMensaje: !!(a && a.eliminarMensaje),
            })).filter((a) => a.patron && a.respuesta);
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: { autoRespuestas: limpio } },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar auto-respuestas:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // --- Constructor de embeds: enviar un embed/anuncio AHORA a un canal ---
    app.post('/api/embed/:guildId/enviar', exigeArea('mensajes'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(String(req.body.canalId || ''));
            if (!canal || !canal.isTextBased()) return res.status(400).json({ error: 'Canal no válido' });
            const cfg = await ServidorConfig.findOne({ guildId: req.params.guildId }).lean().catch(() => null);
            const payload = construirMensaje(req.body.contenido, sanearEmbed(req.body.embed), uploadsDir, cfg);
            if (!payload.content && !payload.embeds) return res.status(400).json({ error: 'El mensaje está vacío' });
            // Antes de mandarlo, ¿puede el bot? Una imagen subida va como archivo adjunto:
            // sin «Adjuntar archivos» Discord rechaza el mensaje entero.
            const idioma = idiomaPanel(req, cfg);
            const { permisosQueFaltan } = require('../utils/erroresDiscord.js');
            const necesita = ['ViewChannel', 'SendMessages', ...(payload.embeds ? ['EmbedLinks'] : []), ...(payload.files ? ['AttachFiles'] : [])];
            const faltan = permisosQueFaltan(canal, necesita, idioma);
            if (faltan.length) {
                return res.status(403).json({ error: idioma === 'es'
                    ? `Al bot le falta en #${canal.name}: ${faltan.join(', ')}. Dáselos en Discord (clic derecho en el canal → Editar canal → Permisos) o elige otro canal.`
                    : `The bot is missing in #${canal.name}: ${faltan.join(', ')}. Give them in Discord (right-click the channel → Edit channel → Permissions) or pick another channel.` });
            }
            const msg = await canal.send(payload);
            res.json({ success: true, mensajeId: msg.id });
        } catch (error) {
            console.error('Error al enviar embed:', error.message);
            const es = String(req.get('x-sokyo-lang') || 'es').startsWith('es');
            const texto = error?.code === 40005 ? (es ? 'La imagen pesa más de lo que deja este servidor de Discord. Usa una más pequeña.' : 'The image is bigger than this Discord server allows. Use a smaller one.')
                : error?.code === 50035 ? (es ? 'Discord no acepta algo del mensaje (suele ser el enlace de una imagen que no es una imagen). Revísalo o sube la imagen.' : 'Discord rejected part of the message (usually an image link that isn’t an image). Check it or upload the image.')
                    : error?.code === 50013 ? (es ? 'Al bot le falta un permiso en ese canal. En «¿Algo no funciona?» te dice cuál.' : 'The bot is missing a permission in that channel. “Something not working?” tells you which one.')
                        : (error.message || 'No se pudo enviar');
            res.status(400).json({ error: texto });
        }
    });

    // --- Anuncios programados (CRUD) ---
    app.get('/api/anuncios', async (req, res) => {
        try {
            const { guildId } = req.query;
            const filtro = {};
            if (guildId) filtro.guildId = guildId;
            else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
            res.json(await AnuncioProgramado.find(filtro).sort({ fechaEnvio: 1 }).limit(200));
        } catch (error) {
            console.error('Error al listar anuncios:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    app.post('/api/anuncios', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            const guild = client.guilds.cache.get(guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guildId, 'mensajes')) return;
            const canalId = String(b.canalId || '');
            if (!guild.channels.cache.get(canalId)) return res.status(400).json({ error: 'Canal no válido' });
            const cfgAnuncio = await ServidorConfig.findOne({ guildId });
            const topeAnuncio = limite(cfgAnuncio, 'anunciosProgramados');
            if (await AnuncioProgramado.countDocuments({ guildId, enviado: false, fallido: { $ne: true } }) >= topeAnuncio) {
                return res.status(402).json({ error: `El plan Free permite ${topeAnuncio} anuncios programados. Sube a Pro para tener ilimitados.` });
            }
            const fecha = new Date(b.fechaEnvio);
            if (isNaN(fecha.getTime()) || fecha.getTime() < Date.now() - 60000) {
                return res.status(400).json({ error: 'La fecha debe ser futura' });
            }
            const embedSan = sanearEmbed(b.embed);
            const tieneEmbed = embedTieneContenido(embedSan);
            const contenido = String(b.contenido || '').slice(0, 2000);
            if (!tieneEmbed && !contenido) return res.status(400).json({ error: 'El anuncio está vacío' });
            const doc = await AnuncioProgramado.create({
                guildId,
                canalId,
                contenido,
                embed: tieneEmbed ? embedSan : null,
                fechaEnvio: fecha,
                repetir: ['no', 'diario', 'semanal', 'mensual'].includes(b.repetir) ? b.repetir : 'no',
                creadoPor: (req.staff && req.staff.username) || 'Panel Web',
            });
            res.json({ success: true, anuncio: doc });
        } catch (error) {
            console.error('Error al crear anuncio:', error);
            res.status(400).json({ error: error.message || 'No se pudo crear' });
        }
    });

    // Editar un anuncio programado que aún no ha salido (1.9.12).
    app.put('/api/anuncios/:id', async (req, res) => {
        try {
            const doc = await AnuncioProgramado.findById(req.params.id).catch(() => null);
            if (!doc) return res.status(404).json({ error: 'No encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) return res.status(403).json({ error: 'Sin permiso para este servidor' });
            if (await sinArea(req, res, doc.guildId, 'mensajes')) return;
            if (doc.enviado) return res.status(400).json({ error: 'Ya se ha enviado: no se puede editar' });
            const b = req.body || {};
            // CAL-0047: editar uno que no pudo salir lo vuelve a programar (con la fecha nueva, que tiene que ser futura).
            if (doc.fallido) {
                if (b.fechaEnvio === undefined) return res.status(400).json({ error: 'La fecha debe ser futura' });
                const cfgA = await ServidorConfig.findOne({ guildId: doc.guildId });
                if (await AnuncioProgramado.countDocuments({ guildId: doc.guildId, enviado: false, fallido: { $ne: true } }) >= limite(cfgA, 'anunciosProgramados')) {
                    return res.status(402).json({ error: 'Has llegado al máximo de anuncios programados de tu plan: borra alguno o sube a Pro.' });
                }
                doc.fallido = false;
                doc.error = null;
                doc.intentos = 0;
            }
            const guild = client.guilds.cache.get(doc.guildId);
            if (b.canalId !== undefined) {
                if (!guild || !guild.channels.cache.get(String(b.canalId))) return res.status(400).json({ error: 'Canal no válido' });
                doc.canalId = String(b.canalId);
            }
            if (b.fechaEnvio !== undefined) {
                const fecha = new Date(b.fechaEnvio);
                if (isNaN(fecha.getTime()) || fecha.getTime() < Date.now() - 60000) return res.status(400).json({ error: 'La fecha debe ser futura' });
                doc.fechaEnvio = fecha;
                doc.diaMes = null; // el día del mes de los mensuales sale de la fecha nueva
            }
            if (b.repetir !== undefined) doc.repetir = ['no', 'diario', 'semanal', 'mensual'].includes(b.repetir) ? b.repetir : 'no';
            if (b.contenido !== undefined || b.embed !== undefined) {
                const embedSan = sanearEmbed(b.embed);
                const tieneEmbed = embedTieneContenido(embedSan);
                const contenido = String(b.contenido || '').slice(0, 2000);
                if (!tieneEmbed && !contenido) return res.status(400).json({ error: 'El anuncio está vacío' });
                doc.contenido = contenido;
                doc.embed = tieneEmbed ? embedSan : null;
            }
            await doc.save();
            res.json({ success: true, anuncio: doc });
        } catch (error) {
            console.error('Error al editar anuncio:', error);
            res.status(400).json({ error: 'No se pudo guardar' });
        }
    });

    app.delete('/api/anuncios/:id', async (req, res) => {
        try {
            const doc = await AnuncioProgramado.findById(req.params.id);
            if (!doc) return res.status(404).json({ error: 'No encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: 'Sin permiso para este servidor' });
            }
            if (await sinArea(req, res, doc.guildId, 'mensajes')) return;
            await doc.deleteOne();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al borrar anuncio:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // --- Presets de anuncio (mensajes guardados: texto y/o embed) ---
    app.get('/api/anuncios/presets', async (req, res) => {
        try {
            const { guildId } = req.query;
            const filtro = {};
            if (guildId) filtro.guildId = guildId;
            else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
            res.json(await AnuncioPreset.find(filtro).sort({ creadoFecha: -1 }).limit(100));
        } catch (error) {
            console.error('Error al listar presets de anuncio:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    app.post('/api/anuncios/presets', async (req, res) => {
        try {
            const b = req.body || {};
            const guildId = String(b.guildId || '');
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            const nombre = String(b.nombre || '').trim().slice(0, 80);
            if (!nombre) return res.status(400).json({ error: 'Pon un nombre al preset' });
            const embedSan = sanearEmbed(b.embed);
            const tieneEmbed = embedTieneContenido(embedSan);
            const contenido = String(b.contenido || '').slice(0, 2000);
            if (!tieneEmbed && !contenido) return res.status(400).json({ error: 'El preset está vacío' });
            const doc = await AnuncioPreset.create({ guildId, nombre, contenido, embed: tieneEmbed ? embedSan : null });
            res.json({ success: true, preset: doc });
        } catch (error) {
            console.error('Error al guardar preset de anuncio:', error);
            res.status(400).json({ error: error.message || 'No se pudo guardar' });
        }
    });

    // Guardar cambios en un mensaje guardado (Creador de mensajes: «Guardar» con uno abierto).
    app.put('/api/anuncios/presets/:id', async (req, res) => {
        try {
            const doc = await AnuncioPreset.findById(req.params.id).catch(() => null);
            if (!doc) return res.status(404).json({ error: 'No encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: 'Sin permiso para este servidor' });
            }
            const b = req.body || {};
            const embedSan = sanearEmbed(b.embed);
            const tieneEmbed = embedTieneContenido(embedSan);
            const contenido = String(b.contenido || '').slice(0, 2000);
            if (!tieneEmbed && !contenido) return res.status(400).json({ error: 'El mensaje está vacío' });
            if (b.nombre !== undefined && String(b.nombre).trim()) doc.nombre = String(b.nombre).trim().slice(0, 80);
            doc.contenido = contenido;
            doc.embed = tieneEmbed ? embedSan : null;
            await doc.save();
            res.json({ success: true, preset: doc });
        } catch (error) {
            console.error('Error al actualizar preset de anuncio:', error);
            res.status(400).json({ error: error.message || 'No se pudo guardar' });
        }
    });

    app.delete('/api/anuncios/presets/:id', async (req, res) => {
        try {
            const doc = await AnuncioPreset.findById(req.params.id);
            if (!doc) return res.status(404).json({ error: 'No encontrado' });
            if (req.staff && !req.staff.owner && !(req.staff.guilds || []).includes(doc.guildId)) {
                return res.status(403).json({ error: 'Sin permiso para este servidor' });
            }
            await doc.deleteOne();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al borrar preset de anuncio:', error);
            res.status(500).json({ error: 'Fallo interno' });
        }
    });

    // --- DIFUSIÓN: enviar a un servidor concreto o a TODOS (solo BROADCAST_IDS) ---
    // Elige un canal de texto donde el bot pueda escribir (preferido: el del sistema).
    function canalDifusion(guild) {
        const yo = guild.members.me;
        const puede = (c) => c && c.isTextBased() && c.viewable && yo && c.permissionsFor(yo)?.has(PermissionsBitField.Flags.SendMessages);
        if (guild.systemChannel && puede(guild.systemChannel)) return guild.systemChannel;
        return guild.channels.cache
            .filter((c) => c.type === ChannelType.GuildText && puede(c))
            .sort((a, b) => a.position - b.position)
            .first() || null;
    }

    app.get('/api/broadcast/permitido', (req, res) => {
        res.json({ permitido: !!(req.staff && req.staff.broadcaster), servidores: client.guilds.cache.size });
    });

    app.post('/api/broadcast/enviar', async (req, res) => {
        try {
            if (!req.staff || !req.staff.broadcaster) return res.status(403).json({ error: 'No autorizado' });
            const b = req.body || {};
            // Validamos que haya algo que enviar (se reconstruye por servidor para no reutilizar adjuntos).
            const prueba = construirMensaje(b.contenido, sanearEmbed(b.embed), uploadsDir);
            if (!prueba.content && !prueba.embeds) return res.status(400).json({ error: 'El mensaje está vacío' });

            if (b.alcance === 'todos') {
                let enviados = 0;
                const fallos = [];
                for (const guild of client.guilds.cache.values()) {
                    const canal = canalDifusion(guild);
                    if (!canal) { fallos.push(guild.name); continue; }
                    try {
                        await canal.send(construirMensaje(b.contenido, sanearEmbed(b.embed), uploadsDir));
                        enviados++;
                    } catch { fallos.push(guild.name); }
                }
                return res.json({ success: true, enviados, total: client.guilds.cache.size, fallos });
            }

            // Alcance: un servidor concreto.
            const guild = client.guilds.cache.get(String(b.guildId || ''));
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const canal = guild.channels.cache.get(String(b.canalId || ''));
            if (!canal || !canal.isTextBased()) return res.status(400).json({ error: 'Canal no válido' });
            await canal.send(construirMensaje(b.contenido, sanearEmbed(b.embed), uploadsDir));
            res.json({ success: true, enviados: 1, total: 1, fallos: [] });
        } catch (error) {
            console.error('Error en difusión:', error);
            res.status(400).json({ error: error.message || 'No se pudo difundir' });
        }
    });

    // --- QUIÉN TIENE ACCESO AL PANEL (1.12.0, utils/accesoPanel.js) ---
    // Las personas de este servidor que pueden entrar al panel, por qué y a qué partes. Es
    // la lista del staff: solo para quien tiene el área «config» (como la sección Acceso).
    // La lista completa de miembros se pide a Discord como mucho cada 2 min por servidor.
    const pedidoMiembros = new Map();
    async function miembrosCompletos(guild) {
        const antes = pedidoMiembros.get(guild.id);
        if (!antes || Date.now() - antes > 2 * 60 * 1000) {
            pedidoMiembros.set(guild.id, Date.now());
            await Promise.race([guild.members.fetch(), new Promise((r) => setTimeout(r, 15000))]).catch(() => {});
        }
        return guild.members.cache;
    }
    app.get('/api/config/:guildId/acceso/miembros', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const acceso = require('../utils/accesoPanel.js');
            const cfg = (await ServidorConfig.findOne({ guildId: guild.id }).lean()) || {};
            const concesiones = new Map((await AccesoPersona.find({ guildId: guild.id, ...vigentes() }).lean()).map((c) => [c.userId, c]));
            const miembros = await miembrosCompletos(guild);
            const lista = [];
            for (const m of miembros.values()) {
                if (m.user.bot) continue;
                const d = acceso.datosMiembro(m, { ownerIds: OWNER_IDS });
                const c = concesiones.get(m.id) || null;
                if (!acceso.esCandidato(d, cfg, c)) continue;
                const concesion = c ? { areas: c.areas, moderar: c.moderar, expiraEn: c.expiraEn, creadoPorNombre: c.creadoPorNombre } : null;
                lista.push({ ...d, concesion, ...acceso.calcularAcceso(d, cfg, concesion) });
            }
            const peso = (x) => (x.propietarioBot ? 0 : x.duenoServidor ? 1 : x.admin ? 2 : x.acceso ? 3 : 4);
            lista.sort((a, b) => peso(a) - peso(b) || a.nombre.localeCompare(b.nombre));
            res.json({
                miembros: lista.slice(0, 300),
                total: lista.length,
                // Si Discord no ha dado la lista completa a tiempo, puede faltar alguien.
                parcial: miembros.size < (guild.memberCount || 0),
            });
        } catch (error) {
            console.error('Error al listar quién tiene acceso:', error);
            res.status(500).json({ error: 'No se pudo cargar la lista.' });
        }
    });

    // --- ACTIVIDAD DEL STAFF (1.13.0, utils/actividadStaff.js): área «datos» ---
    app.get('/api/config/:guildId/staff/actividad', exigeArea('datos'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const dias = [7, 30, 90].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
            res.json(await require('../utils/actividadStaff.js').calcular(guild, dias));
        } catch (error) {
            console.error('Error en la actividad del staff:', error);
            res.status(500).json({ error: 'No se pudo cargar la lista.' });
        }
    });

    // --- ACCESO POR PERSONA (1.13.0): dar el panel a alguien sin crearle un rol, con
    // fecha de caducidad si se quiere. Ver y listar: área config. Dar y quitar: solo admins.
    // Cada cambio queda en el registro (categoría Seguridad) y en el canal de registro.
    const DIAS_ACCESO = [0, 1, 3, 7, 14, 30, 90];
    const nombreStaff = (req) => (req.staff && req.staff.username) || 'API';
    app.get('/api/config/:guildId/acceso/personas', exigeArea('config'), async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const lista = await AccesoPersona.find({ guildId: guild.id, ...vigentes() }).sort({ createdAt: -1 }).lean();
            res.json(await Promise.all(lista.map(async (c) => {
                const m = guild.members.cache.get(c.userId) || await guild.members.fetch(c.userId).catch(() => null);
                return {
                    userId: c.userId, areas: c.areas, moderar: c.moderar, expiraEn: c.expiraEn, nota: c.nota, creadoPorNombre: c.creadoPorNombre, desde: c.createdAt,
                    nombre: m ? m.displayName : c.userId, usuario: m ? m.user.username : '', avatar: m ? m.displayAvatarURL({ size: 64, extension: 'png' }) : null, enServidor: !!m,
                };
            })));
        } catch (error) {
            console.error('Error al listar accesos por persona:', error);
            res.status(500).json({ error: 'No se pudo cargar la lista.' });
        }
    });
    app.put('/api/config/:guildId/acceso/personas/:userId', exigeAdmin, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const userId = String(req.params.userId);
            const miembro = /^\d{17,20}$/.test(userId) ? await guild.members.fetch(userId).catch(() => null) : null;
            if (!miembro || miembro.user.bot) return res.status(400).json({ error: 'No está en el servidor' });
            const b = req.body || {};
            const areas = [...new Set((Array.isArray(b.areas) ? b.areas : []).filter((a) => AREAS.includes(a)))];
            if (!areas.length) return res.status(400).json({ error: 'Marca al menos una sección del panel' });
            const dias = DIAS_ACCESO.includes(Number(b.dias)) ? Number(b.dias) : 0;
            const expiraEn = dias ? new Date(Date.now() + dias * 24 * 3600 * 1000) : null;
            await AccesoPersona.findOneAndUpdate(
                { guildId: guild.id, userId },
                { $set: { areas, moderar: !!b.moderar, expiraEn, nota: String(b.nota || '').slice(0, 200), creadoPor: req.staff ? req.staff.id : null, creadoPorNombre: nombreStaff(req) } },
                { upsert: true },
            );
            accesoStaff.delete(userId); // que se note ya, sin esperar a la caché
            await require('../utils/accesoPanel.js').alertaSeguridad(client, guild.id, {
                accion: ['🔑 Acceso al panel dado', '🔑 Panel access given'], usuario: miembro.user.username,
                detalles: [
                    `<@${userId}> puede entrar al panel (${areas.join(', ')})${b.moderar ? ' y moderar' : ''}${expiraEn ? ` hasta <t:${Math.floor(expiraEn.getTime() / 1000)}:f>` : ' sin fecha de fin'}. Lo dio ${nombreStaff(req)}.`,
                    `<@${userId}> can open the panel (${areas.join(', ')})${b.moderar ? ' and moderate' : ''}${expiraEn ? ` until <t:${Math.floor(expiraEn.getTime() / 1000)}:f>` : ' with no end date'}. Given by ${nombreStaff(req)}.`,
                ],
                color: '#22c55e',
            });
            res.json({ success: true });
        } catch (error) {
            console.error('Error al dar acceso:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });
    app.delete('/api/config/:guildId/acceso/personas/:userId', exigeAdmin, async (req, res) => {
        try {
            const guild = client.guilds.cache.get(req.params.guildId);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const userId = String(req.params.userId);
            const borrado = await AccesoPersona.deleteOne({ guildId: guild.id, userId });
            if (!borrado.deletedCount) return res.status(404).json({ error: 'No encontrado' });
            accesoStaff.delete(userId);
            const m = guild.members.cache.get(userId);
            await require('../utils/accesoPanel.js').alertaSeguridad(client, guild.id, {
                accion: ['🚫 Acceso al panel retirado', '🚫 Panel access removed'], usuario: m ? m.user.username : userId,
                detalles: [`<@${userId}> ya no puede entrar al panel con el acceso que tenía. Lo quitó ${nombreStaff(req)}.`, `<@${userId}> can no longer open the panel with the access they had. Removed by ${nombreStaff(req)}.`], color: '#ef4444',
            });
            res.json({ success: true });
        } catch (error) {
            console.error('Error al quitar acceso:', error);
            res.status(500).json({ error: 'No se pudo borrar.' });
        }
    });

    // --- ACCESO Y PERMISOS: roles que entran al panel + roles de moderación ---
    app.put('/api/config/:guildId/acceso', exigeAdmin, async (req, res) => {
        try {
            const cambios = {};
            if (Array.isArray(req.body.rolesPanelAcceso)) cambios.rolesPanelAcceso = req.body.rolesPanelAcceso.filter(Boolean);
            if (Array.isArray(req.body.rolesModeracion)) cambios.rolesModeracion = req.body.rolesModeracion.filter(Boolean);
            if (req.body.accesoAreas && typeof req.body.accesoAreas === 'object') {
                AREAS.forEach((a) => {
                    if (Array.isArray(req.body.accesoAreas[a])) cambios[`accesoAreas.${a}`] = req.body.accesoAreas[a].filter(Boolean);
                });
            }
            const antes = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('rolesPanelAcceso rolesModeracion accesoAreas').lean();
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true },
            );
            // Alerta de seguridad si cambian los roles que entran al panel o moderan (1.13.0).
            const guildA = client.guilds.cache.get(req.params.guildId);
            const nombres = (ids) => (ids || []).map((id) => guildA?.roles.cache.get(id)?.name || id).join(', ') || '—';
            const igual = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
            const cambiado = [];
            const cambiadoEn = [];
            if (cambios.rolesPanelAcceso && !igual(antes?.rolesPanelAcceso, cambios.rolesPanelAcceso)) { cambiado.push(`Entran al panel: ${nombres(cambios.rolesPanelAcceso)}`); cambiadoEn.push(`Can open the panel: ${nombres(cambios.rolesPanelAcceso)}`); }
            if (cambios.rolesModeracion && !igual(antes?.rolesModeracion, cambios.rolesModeracion)) { cambiado.push(`Moderan: ${nombres(cambios.rolesModeracion)}`); cambiadoEn.push(`Moderate: ${nombres(cambios.rolesModeracion)}`); }
            if (cambiado.length) {
                await require('../utils/accesoPanel.js').alertaSeguridad(client, req.params.guildId, {
                    accion: ['🛡️ Permisos del panel cambiados', '🛡️ Panel permissions changed'], usuario: nombreStaff(req),
                    detalles: [`${cambiado.join('\n')}\nLo cambió ${nombreStaff(req)}.`, `${cambiadoEn.join('\n')}\nChanged by ${nombreStaff(req)}.`],
                });
            }
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar acceso y permisos:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // --- Webhooks salientes (Pro): guardar configuración ---
    app.put('/api/config/:guildId/webhooks', exigeArea('logs'), async (req, res) => {
        try {
            const b = req.body || {};
            const ev = b.eventos || {};
            const url = typeof b.url === 'string' ? b.url.trim().slice(0, 500) : '';
            if (url && (!/^https:\/\//i.test(url) || !(await urlEsSegura(url)))) {
                return res.status(400).json({ error: 'Esa URL de webhook no está permitida (debe ser https:// y no apuntar a una red privada/local).' });
            }
            const cambios = {
                'webhooksSalientes.activo': !!b.activo,
                'webhooksSalientes.url': url,
                'webhooksSalientes.secret': typeof b.secret === 'string' ? b.secret.trim().slice(0, 200) : '',
                'webhooksSalientes.eventos.ticketNuevo': ev.ticketNuevo !== false,
                'webhooksSalientes.eventos.sancion': ev.sancion !== false,
                'webhooksSalientes.eventos.raid': ev.raid !== false,
            };
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar webhooks:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // --- Webhooks salientes: enviar una prueba a la URL indicada ---
    app.post('/api/config/:guildId/webhooks/test', exigeArea('logs'), async (req, res) => {
        try {
            const url = String(req.body.url || '').trim();
            const secret = String(req.body.secret || '').trim();
            if (!/^https:\/\//i.test(url)) return res.status(400).json({ error: 'La URL debe empezar por https://' });
            if (!(await urlEsSegura(url))) return res.status(400).json({ error: 'Esa URL no está permitida (apunta a una red privada/local).' });
            const payload = {
                event: 'test', guildId: req.params.guildId,
                text: '✅ Webhook de prueba de Sokyo', content: '✅ Webhook de prueba de Sokyo',
                data: { prueba: true }, timestamp: new Date().toISOString(),
            };
            // Petición segura: la IP se vuelve a mirar al conectar y en cada redirección (sin SSRF).
            const r = await require('../utils/webhooks.js').mandarWebhook(url, payload, { secret });
            res.json({ success: r.ok, status: r.status });
        } catch (e) {
            res.json({ success: false, error: e.code === 'EPRIVADA' || e.code === 'EPROTOCOLO' ? 'Esa URL no está permitida (apunta a una red privada/local).' : e.message });
        }
    });

    // --- SISTEMA DE ROLES: guardar autorol al entrar (personas / bots) ---
    app.put('/api/config/:guildId/autoroles', exigeArea('entrada'), async (req, res) => {
        try {
            const { guildId } = req.params;
            const { autoRoles, autoRolesBots } = req.body;
            const cambios = {};
            if (Array.isArray(autoRoles)) cambios.autoRoles = autoRoles.filter(Boolean);
            if (Array.isArray(autoRolesBots)) cambios.autoRolesBots = autoRolesBots.filter(Boolean);
            // Cada lista se compara con ELLA MISMA: pasar a los humanos un rol que solo
            // se daba a los bots también es repartirlo.
            const cfgAuto = await ServidorConfig.findOne({ guildId }).select('autoRoles autoRolesBots');
            const errRolA = await errorRolesNuevos(client, req.staff, guildId, cambios.autoRoles, cfgAuto && cfgAuto.autoRoles)
                || await errorRolesNuevos(client, req.staff, guildId, cambios.autoRolesBots, cfgAuto && cfgAuto.autoRolesBots);
            if (errRolA) return res.status(403).json({ error: errRolA });

            const configActualizada = await ServidorConfig.findOneAndUpdate(
                { guildId },
                { $set: cambios },
                { returnDocument: 'after', upsert: true }
            );
            res.json({ success: true, config: configActualizada });
        } catch (error) {
            console.error('Error al actualizar autoroles:', error);
            res.status(500).json({ error: 'Fallo interno al actualizar los autoroles' });
        }
    });

    // ===================== GESTIÓN DE ROLES (panel mejorado) =====================

    // Catálogo curado de permisos: solo los más útiles, agrupados para el panel.
    // La clave es el flag real de Discord (PermissionsBitField.Flags).
    // Todos los permisos de un rol en Discord, agrupados como en Discord.
    const PERMISOS_CATALOGO = [
        { grupo: 'General', permisos: [
            'Administrator', 'ViewChannel', 'ManageChannels', 'ManageRoles', 'ManageGuildExpressions', 'CreateGuildExpressions',
            'ViewAuditLog', 'ViewGuildInsights', 'ManageWebhooks', 'ManageGuild', 'ViewCreatorMonetizationAnalytics',
        ] },
        { grupo: 'Miembros', permisos: ['CreateInstantInvite', 'ChangeNickname', 'ManageNicknames', 'KickMembers', 'BanMembers', 'ModerateMembers'] },
        { grupo: 'Texto', permisos: [
            'SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'CreatePrivateThreads', 'EmbedLinks', 'AttachFiles',
            'AddReactions', 'UseExternalEmojis', 'UseExternalStickers', 'MentionEveryone', 'ManageMessages', 'PinMessages',
            'ManageThreads', 'ReadMessageHistory', 'SendTTSMessages', 'SendVoiceMessages', 'SendPolls', 'BypassSlowmode',
        ] },
        { grupo: 'Apps', permisos: ['UseApplicationCommands', 'UseEmbeddedActivities', 'UseExternalApps'] },
        { grupo: 'Voz', permisos: [
            'Connect', 'Speak', 'Stream', 'UseSoundboard', 'UseExternalSounds', 'UseVAD', 'PrioritySpeaker',
            'MuteMembers', 'DeafenMembers', 'MoveMembers', 'SetVoiceChannelStatus', 'RequestToSpeak',
        ] },
        { grupo: 'Eventos', permisos: ['CreateEvents', 'ManageEvents'] },
    ].map((g) => ({ ...g, permisos: g.permisos.filter((f) => PermissionsBitField.Flags[f] !== undefined) }));
    // «Gestionar emojis y stickers» es el nombre antiguo de «Gestionar expresiones»
    // (el mismo permiso): se enseña solo una vez.
    const sinAlias = (lista) => lista.filter((f) => f !== 'ManageEmojisAndStickers');
    // Discord solo deja a un bot dar a un rol los permisos que él mismo tiene.
    const permisosQueElBotNoTiene = (guild, permisos) => {
        const yo = guild.members.me;
        if (!yo || yo.permissions.has(PermissionsBitField.Flags.Administrator)) return [];
        return permisos.filter((p) => { try { return !yo.permissions.has(p); } catch { return false; } });
    };

    // Resuelve el guild a partir de ?guildId=. Si no se indica: un staff (no dueño)
    // cae a SU primer servidor (nunca al de otro); el dueño/API key, al primero de la BD.
    async function resolverGuild(guildId, staff) {
        let gid = guildId;
        if (!gid) {
            if (staff && !staff.owner) {
                gid = (staff.guilds || [])[0] || null;
            } else {
                const config = await ServidorConfig.findOne();
                gid = config && config.guildId;
            }
        }
        return gid ? client.guilds.cache.get(gid) : null;
    }

    // Color de Discord (número) a #rrggbb, o null si no tiene.
    const hexDe = (n) => (typeof n === 'number' && n > 0 ? `#${n.toString(16).padStart(6, '0')}` : null);

    // Pasa un rol de Discord al formato que consume el frontend.
    function serializarRol(rol) {
        return {
            id: rol.id,
            nombre: rol.name,
            color: rol.hexColor,
            colorSecundario: hexDe(rol.colors?.secondaryColor),   // degradado (si el servidor lo tiene)
            emoji: rol.unicodeEmoji || null,                        // emoji del rol (si el servidor tiene iconos de rol)
            separado: !!rol.hoist,                                  // «Mostrar a los miembros del rol por separado»
            mencionable: !!rol.mentionable,                         // «Permitir que cualquiera @mencione este rol»
            miembros: rol.members.size,
            posicion: rol.position,
            gestionable: rol.editable,           // ¿el bot puede tocarlo? (jerarquía)
            permisos: sinAlias(rol.permissions.toArray()), // lista de flags activos
        };
    }

    // Qué opciones de rol de Discord tiene este servidor (algunas dependen de sus mejoras).
    const funcionesRol = (guild) => ({
        degradado: (guild.features || []).includes('ENHANCED_ROLE_COLORS'), // color en degradado
        iconos: (guild.features || []).includes('ROLE_ICONS'),              // emoji/icono del rol (nivel 2 de mejoras)
    });

    // Opciones de «mostrar» del rol que llegan del panel (modo simple y avanzado),
    // validadas. Devuelve { cambios } o { error, codigo }.
    const HEX = /^#[0-9a-f]{6}$/i;
    function opcionesMostrarRol(guild, body) {
        const cambios = {};
        if (body.separado !== undefined) cambios.hoist = !!body.separado;
        if (body.mencionable !== undefined) cambios.mentionable = !!body.mencionable;
        const f = funcionesRol(guild);
        if (body.colorSecundario !== undefined) {
            const c = body.colorSecundario;
            if (c && !HEX.test(c)) return { error: 'El color del degradado no es válido', codigo: 'color' };
            if (c && !f.degradado) return { error: 'Este servidor no tiene colores en degradado para los roles (son de las mejoras de servidor)', codigo: 'sin_degradado' };
            cambios.secondaryColor = c || null;
        }
        if (body.emoji !== undefined) {
            const e = String(body.emoji || '').trim();
            if (e && !f.iconos) return { error: 'Este servidor no tiene iconos de rol (hacen falta 7 mejoras de servidor, nivel 2)', codigo: 'sin_iconos' };
            if (e.length > 16) return { error: 'Pon un solo emoji', codigo: 'emoji' };
            cambios.unicodeEmoji = e || null;
        }
        return { cambios };
    }

    // Reglas de jerarquía de Discord para el staff (ver utils/permisos.js).
    const errorJerarquia = (req, guild, rol, permisos = [], repartir = false) =>
        errorJerarquiaStaff(guild, req.staff, { roles: rol ? [rol] : [], permisos, repartir });

    // Catálogo de permisos para que el panel pinte los toggles.
    app.get('/api/roles/catalogo', (req, res) => res.json(PERMISOS_CATALOGO));

    // Opciones de rol que dependen de las mejoras del servidor (modo avanzado del panel).
    app.get('/api/roles/funciones', async (req, res) => {
        const guild = await resolverGuild(req.query.guildId, req.staff);
        res.json(guild ? funcionesRol(guild) : { degradado: false, iconos: false });
    });

    // Lista detallada de roles (con nº de miembros y permisos) para el panel.
    app.get('/api/roles', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const roles = guild.roles.cache
                .filter((r) => r.name !== '@everyone' && !r.managed)
                .sort((a, b) => b.position - a.position)
                .map(serializarRol);
            res.json(roles);
        } catch (error) {
            console.error('Error al listar roles:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Crear un rol nuevo.
    app.post('/api/roles', exigeArea('roles'), async (req, res) => {
        try {
            const { guildId, nombre, color, permisos } = req.body;
            const guild = await resolverGuild(guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (!nombre || !nombre.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' });
            const mostrar = opcionesMostrarRol(guild, req.body);
            if (mostrar.error) return res.status(400).json({ error: mostrar.error, codigo: mostrar.codigo });
            const { secondaryColor, ...otras } = mostrar.cambios;
            const permisosRol = Array.isArray(permisos) ? permisos : [];
            const errJer = await errorJerarquia(req, guild, null, permisosRol);
            if (errJer) return res.status(403).json({ error: errJer });
            const faltan = permisosQueElBotNoTiene(guild, permisosRol);
            if (faltan.length) return res.status(403).json({ error: 'El bot no puede dar permisos que él no tiene', codigo: 'permisos_bot', permisos: faltan });
            const rol = await guild.roles.create({
                name: nombre.trim().slice(0, 100),
                colors: { primaryColor: color || '#99AAB5', ...(secondaryColor ? { secondaryColor } : {}) },
                permissions: permisosRol,
                ...otras,
            });
            res.json({ success: true, rol: serializarRol(rol) });
        } catch (error) {
            console.error('Error al crear rol:', error);
            // 50035 = Discord rechaza un dato (p. ej. un emoji que no es un emoji normal).
            if (error.code === 50035) return res.status(400).json({ error: 'Discord ha rechazado algún dato del rol: revisa el emoji (tiene que ser uno normal, no uno del servidor) y los colores.', codigo: 'dato_invalido' });
            res.status(500).json({ error: 'No se pudo crear el rol' });
        }
    });

    // Editar un rol (nombre / color / permisos).
    app.put('/api/roles/:roleId', exigeArea('roles'), async (req, res) => {
        try {
            const { guildId, nombre, color, permisos } = req.body;
            const guild = await resolverGuild(guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });

            const rol = guild.roles.cache.get(req.params.roleId);
            if (!rol) return res.status(404).json({ error: 'Rol no encontrado' });
            if (!rol.editable) return res.status(403).json({ error: 'El bot no puede editar este rol (jerarquía)' });
            // Solo cuentan los permisos que se AÑADEN: quitar uno que no tienes está bien.
            const nuevos = Array.isArray(permisos) ? permisos.filter((p) => { try { return !rol.permissions.has(p); } catch { return true; } }) : [];
            const errJer = await errorJerarquia(req, guild, rol, nuevos);
            if (errJer) return res.status(403).json({ error: errJer });
            const faltan = permisosQueElBotNoTiene(guild, nuevos);
            if (faltan.length) return res.status(403).json({ error: 'El bot no puede dar permisos que él no tiene', codigo: 'permisos_bot', permisos: faltan });
            const mostrar = opcionesMostrarRol(guild, req.body);
            if (mostrar.error) return res.status(400).json({ error: mostrar.error, codigo: mostrar.codigo });
            const { secondaryColor, ...otras } = mostrar.cambios;
            const cambios = { ...otras };
            if (nombre !== undefined) cambios.name = String(nombre).trim().slice(0, 100);
            // Los colores solo se mandan si cambian: si no, se perdería lo que el panel no
            // maneja (el estilo holográfico de Discord, con su tercer color).
            const actuales = rol.colors || {};
            const numero = (c) => (c ? parseInt(String(c).replace('#', ''), 16) : null);
            const cambiaPrimario = color !== undefined && numero(color) !== (actuales.primaryColor ?? rol.color ?? null);
            const cambiaSecundario = secondaryColor !== undefined && numero(secondaryColor) !== (actuales.secondaryColor ?? null);
            if (cambiaPrimario || cambiaSecundario) {
                cambios.colors = { primaryColor: cambiaPrimario ? color : rol.hexColor };
                if (cambiaSecundario) cambios.colors.secondaryColor = secondaryColor;
                else if (actuales.secondaryColor) { // no perder el degradado (ni el holográfico)
                    cambios.colors.secondaryColor = actuales.secondaryColor;
                    if (actuales.tertiaryColor) cambios.colors.tertiaryColor = actuales.tertiaryColor;
                }
            }
            if (Array.isArray(permisos)) cambios.permissions = permisos;

            await rol.edit(cambios);
            res.json({ success: true, rol: serializarRol(rol) });
        } catch (error) {
            console.error('Error al editar rol:', error);
            // 50035 = Discord rechaza un dato (p. ej. un emoji que no es un emoji normal).
            if (error.code === 50035) return res.status(400).json({ error: 'Discord ha rechazado algún dato del rol: revisa el emoji (tiene que ser uno normal, no uno del servidor) y los colores.', codigo: 'dato_invalido' });
            res.status(500).json({ error: 'No se pudo editar el rol' });
        }
    });

    // Eliminar un rol.
    app.delete('/api/roles/:roleId', exigeArea('roles'), exigeConfirmacion('borrar-rol'), async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });

            const rol = guild.roles.cache.get(req.params.roleId);
            if (!rol) return res.status(404).json({ error: 'Rol no encontrado' });
            if (!rol.editable) return res.status(403).json({ error: 'El bot no puede eliminar este rol (jerarquía)' });
            const errJer = await errorJerarquia(req, guild, rol);
            if (errJer) return res.status(403).json({ error: errJer });

            await rol.delete();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar rol:', error);
            res.status(500).json({ error: 'No se pudo eliminar el rol' });
        }
    });

    // Pasa un miembro de Discord al formato que consume el frontend.
    function serializarMiembro(member) {
        return {
            id: member.id,
            username: member.user.username,
            displayName: member.displayName,
            avatar: member.user.displayAvatarURL({ size: 64 }),
        };
    }

    // Asegura la caché de miembros de un servidor pidiéndola a Discord UNA sola
    // vez (memorizada por guildId). Tras el primer fetch, discord.js mantiene la
    // caché al día con los eventos de entrada/salida, así que no volvemos a
    // tocar el gateway (evita el rate limit del opcode 8).
    const miembrosCargados = new Map(); // guildId -> Promise
    function asegurarMiembros(guild) {
        if (!miembrosCargados.has(guild.id)) {
            const p = guild.members.fetch().catch((e) => { miembrosCargados.delete(guild.id); throw e; });
            miembrosCargados.set(guild.id, p);
        }
        return miembrosCargados.get(guild.id);
    }

    // Miembros que TIENEN un rol concreto (para el desplegable del panel).
    app.get('/api/roles/:roleId/miembros', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const rol = guild.roles.cache.get(req.params.roleId);
            if (!rol) return res.status(404).json({ error: 'Rol no encontrado' });

            await asegurarMiembros(guild);
            const miembros = rol.members.map(serializarMiembro);
            res.json(miembros);
        } catch (error) {
            console.error('Error al listar miembros del rol:', error);
            res.status(500).json({ error: 'No se pudieron obtener los miembros' });
        }
    });

    // Buscador de miembros del servidor (para elegir a quién asignar el rol).
    // Filtra sobre la caché local (no pega al gateway en cada pulsación).
    app.get('/api/servidor/miembros', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            await asegurarMiembros(guild);

            const q = (req.query.q || '').toString().trim().toLowerCase();
            const coincide = (m) =>
                !q || m.user.username.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q);

            const miembros = guild.members.cache
                .filter((m) => !m.user.bot && coincide(m))
                .first(10)
                .map(serializarMiembro);
            res.json(miembros);
        } catch (error) {
            console.error('Error al buscar miembros:', error);
            res.status(500).json({ error: 'No se pudieron buscar los miembros' });
        }
    });

    // Asignar un rol a un miembro.
    app.post('/api/roles/:roleId/miembros', exigeArea('roles'), async (req, res) => {
        try {
            const { guildId, userId } = req.body;
            const guild = await resolverGuild(guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const rol = guild.roles.cache.get(req.params.roleId);
            if (!rol) return res.status(404).json({ error: 'Rol no encontrado' });
            if (!rol.editable) return res.status(403).json({ error: 'El bot no puede asignar este rol (jerarquía)' });
            const errJer = await errorJerarquia(req, guild, rol, [], true);
            if (errJer) return res.status(403).json({ error: errJer });

            const member = await guild.members.fetch(userId);
            await member.roles.add(rol);
            res.json({ success: true, miembro: serializarMiembro(member) });
        } catch (error) {
            console.error('Error al asignar rol:', error);
            res.status(500).json({ error: 'No se pudo asignar el rol' });
        }
    });

    // Quitar un rol a un miembro.
    app.delete('/api/roles/:roleId/miembros/:userId', exigeArea('roles'), async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const rol = guild.roles.cache.get(req.params.roleId);
            if (!rol) return res.status(404).json({ error: 'Rol no encontrado' });
            if (!rol.editable) return res.status(403).json({ error: 'El bot no puede quitar este rol (jerarquía)' });
            const errJer = await errorJerarquia(req, guild, rol);
            if (errJer) return res.status(403).json({ error: errJer });

            const member = await guild.members.fetch(req.params.userId);
            await member.roles.remove(rol);
            res.json({ success: true });
        } catch (error) {
            console.error('Error al quitar rol:', error);
            res.status(500).json({ error: 'No se pudo quitar el rol' });
        }
    });

    // ===================== PANELES DE AUTOASIGNACIÓN DE ROLES =====================

    // Saneamos el cuerpo de un panel que llega del frontend (campos permitidos).
    function limpiarPanel(body) {
        const out = {};
        if (body.tipo !== undefined) out.tipo = ['boton', 'menu', 'reaccion', 'verificacion'].includes(body.tipo) ? body.tipo : 'boton';
        if (body.titulo !== undefined) out.titulo = String(body.titulo).slice(0, 256);
        if (body.descripcion !== undefined) out.descripcion = String(body.descripcion).slice(0, 2000);
        if (body.color !== undefined) out.color = body.color;
        if (body.imagen !== undefined) out.imagen = (body.imagen && /^https?:\/\//i.test(body.imagen)) ? String(body.imagen).slice(0, 500) : null;
        // Solo el nombre del archivo subido: nada de rutas («../../.env» se publicaría en Discord).
        if (body.imagenArchivo !== undefined) out.imagenArchivo = nombreArchivoSeguro(body.imagenArchivo) || null;
        if (body.channelId !== undefined) out.channelId = body.channelId || null;
        if (body.exclusivo !== undefined) out.exclusivo = !!body.exclusivo;
        if (body.maxRoles !== undefined) out.maxRoles = Math.max(0, parseInt(body.maxRoles, 10) || 0);
        if (body.permitirQuitar !== undefined) out.permitirQuitar = !!body.permitirQuitar;
        if (Array.isArray(body.items)) {
            const vistos = new Set();
            out.items = body.items
                .filter((it) => it && it.roleId)
                .filter((it) => { if (vistos.has(it.roleId)) return false; vistos.add(it.roleId); return true; }) // sin roles repetidos
                .slice(0, 25)
                .map((it) => ({
                    roleId: String(it.roleId),
                    emoji: it.emoji ? String(it.emoji).slice(0, 64) : null,
                    label: it.label ? String(it.label).slice(0, 80) : null,
                    descripcion: it.descripcion ? String(it.descripcion).slice(0, 100) : null,
                    duracionMin: Math.max(0, parseInt(it.duracionMin, 10) || 0),
                    estilo: ['primary', 'secondary', 'success', 'danger'].includes(it.estilo) ? it.estilo : 'secondary',
                }));
        }
        return out;
    }

    // Subir una imagen/gif para un panel (llega como dataURL base64). Se guarda
    // en /uploads y se devuelve el nombre del archivo + su URL para previsualizar.
    app.post('/api/paneles/upload', (req, res) => {
        try {
            const { datos } = req.body;
            // Se mira qué es de verdad (sus primeros bytes), no el tipo que dice: algunas
            // galerías del móvil no lo dicen o lo dicen mal y antes se rechazaba.
            const img = imagenDeDataUrl(datos);
            if (!img) return res.status(400).json({ error: ERROR_NO_IMAGEN });
            const { buffer, ext } = img;
            if (buffer.length > 8 * 1024 * 1024) return res.status(400).json({ error: 'La imagen supera el máximo de 8 MB' });
            const freno = require('../utils/limiteSubidas.js').permitir(`s:${req.staff?.id || 'api'}`, buffer.length, { dir: uploadsDir });
            if (freno) return res.status(429).json({ error: freno });
            const archivo = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            fs.writeFileSync(path.join(uploadsDir, archivo), buffer);
            res.json({ success: true, archivo, url: `/uploads/${archivo}` });
        } catch (error) {
            console.error('Error al subir imagen del panel:', error);
            res.status(500).json({ error: 'No se pudo subir la imagen' });
        }
    });

    // Lista de paneles del servidor.
    app.get('/api/paneles', async (req, res) => {
        try {
            const { guildId } = req.query;
            const filtro = guildId ? { guildId } : (req.staff && !req.staff.owner ? { guildId: { $in: req.staff.guilds || [] } } : {});
            res.json(await RolePanel.find(filtro).sort({ createdAt: -1 }));
        } catch (error) {
            console.error('Error al listar paneles:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Crear un panel (y publicarlo si trae canal).
    app.post('/api/paneles', exigeArea('roles'), async (req, res) => {
        try {
            const { guildId } = req.body;
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            const cfgPanel = await ServidorConfig.findOne({ guildId });
            const topePanel = limite(cfgPanel, 'panelesRoles');
            if (await RolePanel.countDocuments({ guildId }) >= topePanel) {
                return res.status(402).json({ error: `El plan Free permite ${topePanel === 1 ? '1 panel' : `${topePanel} paneles`} de roles. Sube a Pro para tener paneles ilimitados.` });
            }
            const datosPanel = limpiarPanel(req.body);
            const errRolP = await errorRolesNuevos(client, req.staff, guildId, (datosPanel.items || []).map((it) => it.roleId), []);
            if (errRolP) return res.status(403).json({ error: errRolP });
            const panel = await RolePanel.create({ guildId, ...datosPanel });
            if (panel.channelId) {
                try { await publicarPanel(client, panel); }
                catch (e) { return res.json({ success: true, panel, aviso: `Panel guardado pero no se pudo publicar: ${e.message}` }); }
            }
            res.json({ success: true, panel });
        } catch (error) {
            console.error('Error al crear panel:', error);
            res.status(500).json({ error: 'No se pudo crear el panel' });
        }
    });

    // Editar un panel (y republicarlo).
    app.put('/api/paneles/:id', scopePanel, async (req, res) => {
        try {
            const previo = await RolePanel.findById(req.params.id);
            if (!previo) return res.status(404).json({ error: 'Panel no encontrado' });
            if (!(await tieneAreaAcceso(req, previo.guildId, 'roles'))) return res.status(403).json({ error: 'No tienes acceso a esta sección del panel' });
            const datosPanel = limpiarPanel(req.body);
            const errRolP = await errorRolesNuevos(client, req.staff, previo.guildId,
                (datosPanel.items || []).map((it) => it.roleId), (previo.items || []).map((it) => it.roleId));
            if (errRolP) return res.status(403).json({ error: errRolP });
            const panel = await RolePanel.findByIdAndUpdate(req.params.id, { $set: datosPanel }, { returnDocument: 'after' });
            if (!panel) return res.status(404).json({ error: 'Panel no encontrado' });
            if (panel.channelId) {
                try { await publicarPanel(client, panel); }
                catch (e) { return res.json({ success: true, panel, aviso: `Guardado pero no se pudo publicar: ${e.message}` }); }
            }
            res.json({ success: true, panel });
        } catch (error) {
            console.error('Error al editar panel:', error);
            res.status(500).json({ error: 'No se pudo editar el panel' });
        }
    });

    // Publicar / republicar manualmente.
    app.post('/api/paneles/:id/publicar', scopePanel, async (req, res) => {
        try {
            const panel = await RolePanel.findById(req.params.id);
            if (!panel) return res.status(404).json({ error: 'Panel no encontrado' });
            if (req.body.channelId) { panel.channelId = req.body.channelId; await panel.save(); }
            if (!panel.channelId) return res.status(400).json({ error: 'Elige un canal donde publicar' });
            await publicarPanel(client, panel);
            res.json({ success: true, panel });
        } catch (error) {
            console.error('Error al publicar panel:', error);
            res.status(500).json({ error: `No se pudo publicar: ${error.message}` });
        }
    });

    // Eliminar un panel (intenta borrar también el mensaje publicado).
    app.delete('/api/paneles/:id', scopePanel, async (req, res) => {
        try {
            const panel = await RolePanel.findById(req.params.id);
            if (!panel) return res.status(404).json({ error: 'Panel no encontrado' });
            if (panel.channelId && panel.messageId) {
                const guild = client.guilds.cache.get(panel.guildId);
                const canal = guild && guild.channels.cache.get(panel.channelId);
                if (canal) {
                    const msg = await canal.messages.fetch(panel.messageId).catch(() => null);
                    if (msg) await msg.delete().catch(() => {});
                }
            }
            await panel.deleteOne();
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar panel:', error);
            res.status(500).json({ error: 'No se pudo eliminar el panel' });
        }
    });

    // Emojis personalizados del servidor (para el selector de emojis del panel).
    app.get('/api/servidor/emojis', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const emojis = guild.emojis.cache.map((e) => ({
                id: e.id,
                nombre: e.name,
                animado: e.animated,
                // Código que se inserta en el mensaje y que el bot sabe interpretar.
                codigo: `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`,
                url: e.imageURL({ size: 64 }),
                // false: Discord lo ha desactivado porque el servidor perdió mejoras y ya
                // no le caben tantos (no se puede usar ni renombrar hasta que haya hueco).
                disponible: e.available !== false,
            }));
            res.json(emojis);
        } catch (error) {
            console.error('Error al obtener emojis:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Helper: dataURL base64 -> { buffer, mime }. `mime` es el de verdad (por los bytes).
    function dataUrlABuffer(datos) {
        const m = /^data:([^;,]*);base64,(.+)$/.exec(datos || '');
        if (!m) return null;
        const buffer = Buffer.from(m[2], 'base64');
        const ext = extensionImagen(buffer);
        return { mime: ext ? `image/${ext === 'jpg' ? 'jpeg' : ext}` : m[1], buffer };
    }

    // Enlace de Tenor o Giphy (la página del GIF) → dirección de la imagen, que es lo
    // que Discord enseña. Giphy se saca de la dirección; Tenor, de su página.
    app.get('/api/imagen/enlace', async (req, res) => {
        try {
            const url = String(req.query.url || '').trim().slice(0, 600);
            const giphy = url.match(/^https?:\/\/(?:www\.)?giphy\.com\/(?:gifs|stickers)\/(?:[\w-]*-)?([A-Za-z0-9]{6,})\/?(?:[?#].*)?$/i)
                || url.match(/^https?:\/\/(?:www\.)?giphy\.com\/embed\/([A-Za-z0-9]{6,})/i);
            if (giphy) return res.json({ url: `https://media.giphy.com/media/${giphy[1]}/giphy.gif`, origen: 'giphy' });
            if (!/^https?:\/\/(?:www\.)?tenor\.com\//i.test(url)) return res.json({ url, origen: null });
            const { pedirTextoSeguro } = require('../utils/redSegura.js');
            const r = await pedirTextoSeguro(url, { cabeceras: { 'User-Agent': 'Mozilla/5.0 (compatible; SokyoBot/1.0)' }, maxBytes: 1024 * 1024 });
            const media = (r.texto || '').match(/<meta[^>]+property="og:image"[^>]+content="(https:\/\/media\d*\.tenor\.com\/[^"]+\.gif)"/i)
                || (r.texto || '').match(/content="(https:\/\/media\d*\.tenor\.com\/[^"]+\.gif)"[^>]+property="og:image"/i);
            if (!media) return res.status(404).json({ error: 'No he encontrado el GIF en ese enlace de Tenor. Abre el GIF, mantén pulsado y elige «Copiar dirección de la imagen».' });
            res.json({ url: media[1], origen: 'tenor' });
        } catch (error) {
            console.error('Enlace de imagen:', error.message);
            res.status(502).json({ error: 'No se ha podido abrir ese enlace. Prueba otra vez o sube el GIF desde el móvil.' });
        }
    });
    // Nombre válido de emoji/sticker: 2–32, letras/números/guion bajo.
    const limpiarNombre = (n) => String(n || '').trim().replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 32);

    // Huecos de emojis según el nivel de mejoras (estáticos y animados por separado).
    const maxEmojis = (guild) => {
        const base = [50, 100, 150, 250][guild.premiumTier] ?? 50;
        return (guild.features || []).includes('MORE_EMOJI') ? Math.max(base, 200) : base;
    };
    // Errores de Discord con los emojis, en palabras normales.
    const errorEmoji = (error, guild, animado) => {
        const max = maxEmojis(guild);
        if (error?.code === 30008) return `El servidor ya tiene los ${max} emojis ${animado ? 'animados' : 'estáticos'} que permite su nivel de mejoras. Borra alguno o sube de nivel para que quepan más.`;
        if (error?.code === 50013) return 'Al bot le falta el permiso «Gestionar expresiones» en el servidor.';
        if (error?.code === 50035) return 'El nombre solo puede llevar letras, números y _ (de 2 a 32).';
        if (error?.code === 50045 || error?.code === 50138) return 'La imagen pesa demasiado: un emoji puede tener 256 KB como mucho.';
        if (error?.code === 10014) return 'Ese emoji ya no existe (puede que lo hayan borrado).';
        // PRB-0119: nunca el texto técnico (de Discord, en inglés, o de JavaScript): ese va al registro.
        return 'Discord no ha aceptado el cambio. Inténtalo de nuevo en un momento.';
    };
    // Lo mismo con los stickers (CAL-0094: antes salían en inglés tal cual).
    const maxStickers = (guild) => [5, 15, 30, 60][guild.premiumTier] ?? 5;
    const errorSticker = (error, guild) => {
        if (error?.code === 30039) return `El servidor ya tiene los ${maxStickers(guild)} stickers que permite su nivel de mejoras. Borra alguno o sube de nivel para que quepan más.`;
        if (error?.code === 50013) return 'Al bot le falta el permiso «Gestionar expresiones» en el servidor.';
        if (error?.code === 50045 || error?.code === 50138) return 'La imagen pesa demasiado: un sticker puede tener 512 KB como mucho.';
        if (error?.code === 50035) return 'Discord no ha aceptado el sticker: revisa que la imagen sea de 320 × 320 px y que el nombre tenga de 2 a 30 letras.';
        if (error?.code === 10060) return 'Ese sticker ya no existe (puede que lo hayan borrado).';
        return 'Discord no ha aceptado el cambio. Inténtalo de nuevo en un momento.';
    };

    // Cuántos emojis caben (para que el panel enseñe «48 / 50»).
    app.get('/api/servidor/emojis/limite', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            res.json({ max: maxEmojis(guild), stickers: maxStickers(guild), nivel: guild.premiumTier || 0 });
        } catch (error) {
            console.error('Error al leer el límite de emojis:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Cambiar el nombre de un emoji (no ocupa hueco: es el mismo emoji).
    app.patch('/api/servidor/emojis/:emojiId', async (req, res) => {
        let guild;
        try {
            guild = await resolverGuild(req.body.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guild.id, 'config')) return;
            const nombre = limpiarNombre(req.body.nombre);
            if (nombre.length < 2) return res.status(400).json({ error: 'El nombre debe tener al menos 2 caracteres' });
            const actual = guild.emojis.cache.get(req.params.emojiId);
            if (actual && actual.available === false) {
                return res.status(409).json({ error: `Discord tiene este emoji desactivado: el servidor ya no tiene hueco para él (caben ${maxEmojis(guild)} ${actual.animated ? 'animados' : 'estáticos'} con su nivel de mejoras). Hasta que haya hueco no se puede usar ni renombrar: borra otro emoji o sube de nivel.`, codigo: 'sin-hueco' });
            }
            const emoji = await guild.emojis.edit(req.params.emojiId, { name: nombre });
            res.json({ success: true, emoji: { id: emoji.id, nombre: emoji.name, animado: emoji.animated, codigo: `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`, url: emoji.imageURL({ size: 64 }), disponible: emoji.available !== false } });
        } catch (error) {
            console.error('Error al renombrar emoji:', error.message);
            res.status(400).json({ error: guild ? errorEmoji(error, guild, guild.emojis.cache.get(req.params.emojiId)?.animated) : 'No se pudo renombrar' });
        }
    });

    // Crear un emoji (imagen en dataURL).
    app.post('/api/servidor/emojis', async (req, res) => {
        try {
            const guild = await resolverGuild(req.body.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guild.id, 'config')) return;
            const nombre = limpiarNombre(req.body.nombre);
            if (nombre.length < 2) return res.status(400).json({ error: 'El nombre debe tener al menos 2 caracteres' });
            const datos = dataUrlABuffer(req.body.datos);
            if (!datos || !/image\/(png|jpe?g|gif)/i.test(datos.mime)) return res.status(400).json({ error: 'Formato no válido (png, jpg o gif)' });
            if (datos.buffer.length > 256 * 1024) return res.status(400).json({ error: 'El emoji supera 256 KB' });

            let emoji;
            try { emoji = await guild.emojis.create({ attachment: datos.buffer, name: nombre }); } catch (error) {
                console.error('Error al crear emoji:', error.message);
                return res.status(400).json({ error: errorEmoji(error, guild, /gif/i.test(datos.mime)) });
            }
            res.json({ success: true, emoji: { id: emoji.id, nombre: emoji.name, animado: emoji.animated, codigo: `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`, url: emoji.imageURL({ size: 64 }), disponible: true } });
        } catch (error) {
            console.error('Error al crear emoji:', error);
            res.status(400).json({ error: 'No se pudo crear el emoji' });
        }
    });

    // Eliminar un emoji.
    app.delete('/api/servidor/emojis/:emojiId', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guild.id, 'config')) return;
            try { await guild.emojis.delete(req.params.emojiId); } catch (error) {
                console.error('Error al eliminar emoji:', error.message);
                return res.status(400).json({ error: errorEmoji(error, guild, false) });
            }
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar emoji:', error);
            res.status(400).json({ error: 'No se pudo eliminar' });
        }
    });

    // Listar stickers del servidor.
    app.get('/api/servidor/stickers', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            await guild.stickers.fetch().catch(() => {});
            const stickers = guild.stickers.cache.map((s) => ({ id: s.id, nombre: s.name, descripcion: s.description, tags: s.tags, url: s.url }));
            res.json(stickers);
        } catch (error) {
            console.error('Error al obtener stickers:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Crear un sticker (imagen PNG/APNG en dataURL).
    app.post('/api/servidor/stickers', async (req, res) => {
        try {
            const guild = await resolverGuild(req.body.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guild.id, 'config')) return;
            const nombre = limpiarNombre(req.body.nombre);
            if (nombre.length < 2) return res.status(400).json({ error: 'El nombre debe tener al menos 2 caracteres' });
            const datos = dataUrlABuffer(req.body.datos);
            if (!datos || !/image\/png/i.test(datos.mime)) return res.status(400).json({ error: 'El sticker debe ser PNG o APNG' });
            if (datos.buffer.length > 512 * 1024) return res.status(400).json({ error: 'El sticker supera 512 KB' });

            const file = new AttachmentBuilder(datos.buffer, { name: 'sticker.png' });
            let sticker;
            try { sticker = await guild.stickers.create({ file, name: nombre, tags: req.body.tags || nombre, description: req.body.descripcion || undefined }); } catch (error) {
                console.error('Error al crear sticker:', error.message);
                return res.status(400).json({ error: errorSticker(error, guild) });
            }
            res.json({ success: true, sticker: { id: sticker.id, nombre: sticker.name, descripcion: sticker.description, tags: sticker.tags, url: sticker.url } });
        } catch (error) {
            console.error('Error al crear sticker:', error);
            res.status(400).json({ error: 'No se pudo crear el sticker' });
        }
    });

    // Eliminar un sticker.
    app.delete('/api/servidor/stickers/:stickerId', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (await sinArea(req, res, guild.id, 'config')) return;
            try { await guild.stickers.delete(req.params.stickerId); } catch (error) {
                console.error('Error al eliminar sticker:', error.message);
                return res.status(400).json({ error: errorSticker(error, guild) });
            }
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar sticker:', error);
            res.status(400).json({ error: 'No se pudo eliminar' });
        }
    });

    // Canales de texto del servidor (para elegir dónde publicar el panel).
    app.get('/api/servidor/canales', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            // 2.8.9: sin los canales de los tickets (abiertos o archivados): nadie publica un panel o un aviso ahí y
            // llenaban los desplegables de «dónde publicar». ?todos=1 los devuelve igualmente.
            let deTickets = new Set();
            if (req.query.todos !== '1') {
                // Solo los que son de verdad de un ticket (no toda su categoría: podría ser una general), y nunca uno
                // que ya esté puesto en algún ajuste (si no, ese ajuste saldría vacío y se perdería al guardar).
                deTickets = new Set(await Ticket.distinct('canalId', { guildId: guild.id }).catch(() => []));
                if (deTickets.size) {
                    const usados = JSON.stringify(await ServidorConfig.findOne({ guildId: guild.id }).lean().catch(() => null) || {});
                    for (const id of deTickets) if (usados.includes(id)) deTickets.delete(id);
                }
            }
            const canales = guild.channels.cache
                .filter((c) => c.type === ChannelType.GuildText && !deTickets.has(c.id))
                .sort((a, b) => a.position - b.position)
                .map((c) => ({ id: c.id, nombre: c.name }));
            res.json(canales);
        } catch (error) {
            console.error('Error al obtener canales:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // ===================== MODERACIÓN (Centro de Mando) =====================

    // Moderador que ejecuta la acción (sesión de staff) o null (API key del dueño).
    // sinLimite: los propietarios del bot (OWNER_IDS) no tienen el límite de jerarquía.
    const moderadorDe = (req) => (req.staff ? { id: req.staff.id, tag: req.staff.username, sinLimite: !!req.staff.owner } : null);

    // ¿Puede quien pide aplicar ESTA acción? Su permiso nativo de Discord (banear
    // para un ban, expulsar para expulsar…), ser administrador o tener un rol de
    // moderación configurado. El dueño del bot / la API key, siempre.
    async function puedeSancionar(req, guildId, accion) {
        if (!req.staff || req.staff.owner) return true;
        const guild = client.guilds.cache.get(guildId);
        const member = guild ? await guild.members.fetch(req.staff.id).catch(() => null) : null;
        if (!member) return false;
        const P = PermissionsBitField.Flags;
        const requerido = { timeout: P.ModerateMembers, expulsion: P.KickMembers, ban: P.BanMembers, aviso: P.ModerateMembers }[accion] || P.BanMembers;
        if (member.permissions.has(P.Administrator) || member.permissions.has(requerido)) return true;
        const cfgMod = await ServidorConfig.findOne({ guildId });
        if ((cfgMod?.rolesModeracion || []).some((id) => member.roles.cache.has(id))) return true;
        return !!(await concesionDe(guildId, req.staff.id))?.moderar;
    }

    // --- Tipos de sanción (plantillas) ---
    app.get('/api/sanciones/tipos', exigeModerador, async (req, res) => {
        try {
            const { guildId } = req.query;
            const filtro = guildId ? { guildId } : (req.staff && !req.staff.owner ? { guildId: { $in: req.staff.guilds || [] } } : {});
            res.json(await TipoSancion.find(filtro).sort({ orden: 1, createdAt: 1 }));
        } catch (error) {
            console.error('Error al listar tipos de sanción:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    function limpiarTipo(body) {
        const out = {};
        if (body.nombre !== undefined) out.nombre = String(body.nombre).slice(0, 80);
        if (body.accion !== undefined) out.accion = ['aviso', 'timeout', 'expulsion', 'ban'].includes(body.accion) ? body.accion : 'aviso';
        if (body.duracionMin !== undefined) out.duracionMin = Math.max(0, parseInt(body.duracionMin, 10) || 0);
        if (body.borrarMensajesHoras !== undefined) out.borrarMensajesHoras = Math.min(168, Math.max(0, parseInt(body.borrarMensajesHoras, 10) || 0));
        if (body.color !== undefined) out.color = body.color;
        if (body.emoji !== undefined) out.emoji = body.emoji ? String(body.emoji).slice(0, 64) : null;
        if (body.descripcion !== undefined) out.descripcion = body.descripcion ? String(body.descripcion).slice(0, 200) : null;
        if (body.orden !== undefined) out.orden = parseInt(body.orden, 10) || 0;
        return out;
    }

    app.post('/api/sanciones/tipos', exigeModerador, async (req, res) => {
        try {
            const { guildId } = req.body;
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            const tipo = await TipoSancion.create({ guildId, ...limpiarTipo(req.body) });
            res.json({ success: true, tipo });
        } catch (error) {
            console.error('Error al crear tipo de sanción:', error);
            res.status(500).json({ error: 'No se pudo crear el tipo' });
        }
    });

    app.put('/api/sanciones/tipos/:id', scopeModRecurso(TipoSancion, 'tipo'), async (req, res) => {
        try {
            const tipo = await TipoSancion.findByIdAndUpdate(req.params.id, { $set: limpiarTipo(req.body) }, { returnDocument: 'after' });
            if (!tipo) return res.status(404).json({ error: 'Tipo no encontrado' });
            res.json({ success: true, tipo });
        } catch (error) {
            console.error('Error al editar tipo de sanción:', error);
            res.status(500).json({ error: 'No se pudo editar el tipo' });
        }
    });

    app.delete('/api/sanciones/tipos/:id', scopeModRecurso(TipoSancion, 'tipo'), async (req, res) => {
        try {
            await TipoSancion.findByIdAndDelete(req.params.id);
            res.json({ success: true });
        } catch (error) {
            console.error('Error al eliminar tipo de sanción:', error);
            res.status(500).json({ error: 'No se pudo eliminar el tipo' });
        }
    });

    // --- Aplicar una sanción a un usuario ---
    app.post('/api/sanciones/aplicar', async (req, res) => {
        try {
            const { guildId, usuarioId, tipoId, accion, duracionMin, borrarMensajesHoras, motivo, pruebas } = req.body;
            if (!guildId || !usuarioId) return res.status(400).json({ error: 'Faltan datos (servidor o usuario)' });

            // Por tipo guardado (tipoId) o acción rápida sin tipo (accion suelta).
            let tipo;
            if (tipoId) {
                tipo = await TipoSancion.findById(tipoId);
                if (!tipo || tipo.guildId !== guildId) return res.status(404).json({ error: 'Tipo de sanción no válido' });
            } else if (['aviso', 'timeout', 'expulsion', 'ban'].includes(accion)) {
                tipo = {
                    nombre: null,
                    accion,
                    duracionMin: Math.max(0, parseInt(duracionMin, 10) || 0),
                    borrarMensajesHoras: Math.min(168, Math.max(0, parseInt(borrarMensajesHoras, 10) || 0)),
                };
            } else {
                return res.status(400).json({ error: 'Indica un tipo de sanción o una acción' });
            }

            // Permiso ESPECÍFICO según la acción: nativo de Discord o rol de moderación configurado.
            if (!(await puedeSancionar(req, guildId, tipo.accion))) return res.status(403).json({ error: 'No tienes permiso para esta acción' });

            const sancion = await aplicarSancion(client, {
                guildId, usuarioId, tipo, motivo: motivo || '',
                pruebas: Array.isArray(pruebas) ? pruebas : [],
                moderador: moderadorDe(req),
            });
            res.json({ success: true, sancion });
        } catch (error) {
            console.error('Error al aplicar sanción:', error);
            res.status(400).json({ error: error.message || 'No se pudo aplicar la sanción' });
        }
    });

    // --- Sanción MASIVA: misma acción a varios usuarios (limpieza de raids) ---
    app.post('/api/sanciones/aplicar-masiva', exigeConfirmacion('sancion-masiva'), async (req, res) => {
        try {
            const { guildId, usuarioIds, tipoId, accion, duracionMin, borrarMensajesHoras, motivo } = req.body;
            if (!guildId || !Array.isArray(usuarioIds) || usuarioIds.length === 0) {
                return res.status(400).json({ error: 'Faltan datos (servidor o usuarios)' });
            }
            // Normaliza, deduplica y limita a 50 por llamada (seguridad / rate de Discord).
            const ids = [...new Set(usuarioIds.map((s) => String(s).trim()).filter(Boolean))].slice(0, 50);
            if (!ids.length) return res.status(400).json({ error: 'No hay IDs de usuario válidos' });

            // Tipo guardado (tipoId) o acción rápida (accion suelta) — igual que en /aplicar.
            let tipo;
            if (tipoId) {
                tipo = await TipoSancion.findById(tipoId);
                if (!tipo || tipo.guildId !== guildId) return res.status(404).json({ error: 'Tipo de sanción no válido' });
            } else if (['aviso', 'timeout', 'expulsion', 'ban'].includes(accion)) {
                tipo = {
                    nombre: null,
                    accion,
                    duracionMin: Math.max(0, parseInt(duracionMin, 10) || 0),
                    borrarMensajesHoras: Math.min(168, Math.max(0, parseInt(borrarMensajesHoras, 10) || 0)),
                };
            } else {
                return res.status(400).json({ error: 'Indica un tipo de sanción o una acción' });
            }

            // Mismo control de permisos por acción que en /aplicar.
            if (req.staff && !req.staff.owner) {
                const guild = client.guilds.cache.get(guildId);
                const member = guild ? await guild.members.fetch(req.staff.id).catch(() => null) : null;
                const P = PermissionsBitField.Flags;
                const requerido = { timeout: P.ModerateMembers, expulsion: P.KickMembers, ban: P.BanMembers, aviso: P.ModerateMembers }[tipo.accion];
                const cfgMod = await ServidorConfig.findOne({ guildId });
                const tieneRolMod = (cfgMod?.rolesModeracion || []).some((id) => member?.roles.cache.has(id));
                const ok = member && (member.permissions.has(P.Administrator) || member.permissions.has(requerido) || tieneRolMod);
                if (!ok) return res.status(403).json({ error: 'No tienes permiso para esta acción' });
            }

            const resultado = await aplicarSancionMasiva(client, {
                guildId, usuarioIds: ids, tipo, motivo: motivo || '', moderador: moderadorDe(req),
            });
            res.json({ success: true, ...resultado });
        } catch (error) {
            console.error('Error en sanción masiva:', error);
            res.status(400).json({ error: error.message || 'No se pudo aplicar la sanción masiva' });
        }
    });

    // --- Subir una prueba (imagen) ---
    app.post('/api/sanciones/upload', (req, res) => {
        try {
            // Por sus bytes, no por el tipo que dice (como las demás subidas).
            const img = imagenDeDataUrl(req.body?.datos);
            if (!img) return res.status(400).json({ error: 'Formato no válido (solo imagen)' });
            const { buffer, ext } = img;
            if (buffer.length > 8 * 1024 * 1024) return res.status(400).json({ error: 'La imagen supera 8 MB' });
            const freno = require('../utils/limiteSubidas.js').permitir(`s:${req.staff?.id || 'api'}`, buffer.length, { dir: uploadsDir });
            if (freno) return res.status(429).json({ error: freno });
            const archivo = `prueba-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            fs.writeFileSync(path.join(uploadsDir, archivo), buffer);
            res.json({ success: true, archivo, url: `/uploads/${archivo}` });
        } catch (error) {
            console.error('Error al subir prueba:', error);
            res.status(500).json({ error: 'No se pudo subir la prueba' });
        }
    });

    // --- Estadísticas para el panel (tarjetas del centro de mando) ---
    app.get('/api/sanciones/stats', exigeModerador, async (req, res) => {
        try {
            const { guildId } = req.query;
            const base = guildId ? { guildId } : (req.staff && !req.staff.owner ? { guildId: { $in: req.staff.guilds || [] } } : {});
            const hace7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const [total, porAccionAgg, bansActivos, recientes7d] = await Promise.all([
                Sancion.countDocuments(base),
                Sancion.aggregate([{ $match: base }, { $group: { _id: '$accion', n: { $sum: 1 } } }]),
                Sancion.countDocuments({ ...base, accion: 'ban', activa: true }),
                Sancion.countDocuments({ ...base, fecha: { $gte: hace7d } }),
            ]);
            const porAccion = { aviso: 0, timeout: 0, expulsion: 0, ban: 0 };
            porAccionAgg.forEach((a) => { if (a._id in porAccion) porAccion[a._id] = a.n; });
            res.json({ total, porAccion, bansActivos, recientes7d });
        } catch (error) {
            console.error('Error en stats de sanciones:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Registro de sanciones (con filtros opcionales) ---
    app.get('/api/sanciones', exigeModerador, async (req, res) => {
        try {
            const { guildId, usuarioId, accion } = req.query;
            const filtro = {};
            if (guildId) filtro.guildId = guildId;
            else if (req.staff && !req.staff.owner) filtro.guildId = { $in: req.staff.guilds || [] };
            if (usuarioId) filtro.usuarioId = usuarioId;
            if (accion) filtro.accion = accion;
            res.json(await Sancion.find(filtro).sort({ fecha: -1 }).limit(200));
        } catch (error) {
            console.error('Error al listar sanciones:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Revocar una sanción (desbanear / quitar aislamiento) ---
    app.post('/api/sanciones/:id/revocar', scopeModRecurso(Sancion, 'registro'), async (req, res) => {
        try {
            const sancion = await revocarSancion(client, req.params.id, moderadorDe(req));
            res.json({ success: true, sancion });
        } catch (error) {
            console.error('Error al revocar sanción:', error);
            res.status(400).json({ error: error.message || 'No se pudo revocar' });
        }
    });

    // --- Ficha de un miembro (para el Centro de Mando) ---
    // Todos los miembros del servidor, para la sección «Miembros» (con buscador,
    // filtros y a quién puede sancionar el bot). Va por páginas: un servidor
    // grande tiene miles y el panel no necesita pintarlos todos de golpe.
    // El orden de la lista se guarda un momento por servidor: así buscar o pasar
    // de página no vuelve a ordenar miles de miembros en cada pulsación.
    const ordenMiembros = new Map(); // `${guildId}:${orden}` -> { t, n, lista }
    function miembrosOrdenados(guild, orden) {
        const clave = `${guild.id}:${orden}`;
        const guardado = ordenMiembros.get(clave);
        const n = guild.members.cache.size;
        if (guardado && guardado.n === n && Date.now() - guardado.t < 30 * 1000) return guardado.lista;
        const lista = [...guild.members.cache.values()];
        if (orden === 'nombre') {
            const comparar = new Intl.Collator('es', { sensitivity: 'base' }).compare;
            lista.sort((a, b) => comparar(a.displayName, b.displayName));
        } else if (orden === 'antiguo') lista.sort((a, b) => (a.joinedTimestamp || 0) - (b.joinedTimestamp || 0));
        else lista.sort((a, b) => (b.joinedTimestamp || 0) - (a.joinedTimestamp || 0));
        if (ordenMiembros.size > 200) ordenMiembros.clear();
        ordenMiembros.set(clave, { t: Date.now(), n, lista });
        return lista;
    }

    app.get('/api/servidor/miembros/lista', exigeModerador, async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            await asegurarMiembros(guild);
            const q = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
            const rol = String(req.query.rol || '');
            const filtro = String(req.query.filtro || 'todos');
            const orden = String(req.query.orden || 'reciente');
            const porPagina = Math.min(100, Math.max(10, parseInt(req.query.porPagina, 10) || 50));
            const pagina = Math.max(0, parseInt(req.query.pagina, 10) || 0);
            const ahora = Date.now();
            const SEMANA = 7 * 24 * 60 * 60 * 1000;

            let lista = miembrosOrdenados(guild, ['nombre', 'antiguo'].includes(orden) ? orden : 'reciente').filter((m) => {
                if (q && !(m.user.username.toLowerCase().includes(q) || m.displayName.toLowerCase().includes(q) || m.id === q)) return false;
                if (rol && !m.roles.cache.has(rol)) return false;
                if (filtro === 'bots') return m.user.bot;
                if (filtro === 'personas') return !m.user.bot;
                if (filtro === 'nuevos') return !m.user.bot && m.joinedTimestamp && ahora - m.joinedTimestamp < SEMANA;
                if (filtro === 'aislados') return (m.communicationDisabledUntilTimestamp || 0) > ahora;
                return true;
            });
            const total = lista.length;
            lista = lista.slice(pagina * porPagina, (pagina + 1) * porPagina);
            res.json({
                total,
                totalServidor: guild.memberCount,
                pagina, porPagina,
                miembros: lista.map((m) => {
                    const roles = m.roles.cache.filter((r) => r.id !== guild.id).sort((a, b) => b.position - a.position);
                    return {
                        id: m.id,
                        username: m.user.username,
                        displayName: m.displayName,
                        avatar: m.user.displayAvatarURL({ size: 64 }),
                        bot: m.user.bot,
                        esDueno: guild.ownerId === m.id,
                        unidoEn: m.joinedTimestamp || null,
                        creadoEn: m.user.createdTimestamp,
                        aisladoHasta: (m.communicationDisabledUntilTimestamp || 0) > ahora ? m.communicationDisabledUntilTimestamp : null,
                        roles: roles.first(3).map((r) => ({ id: r.id, nombre: r.name, color: r.hexColor })),
                        totalRoles: roles.size,
                        // ¿Puede el bot hacerle esto? (Discord no deja tocar a quien tiene
                        // un rol por encima del del bot, ni al dueño del servidor.)
                        puede: { ban: m.bannable, expulsar: m.kickable, aislar: m.moderatable },
                    };
                }),
            });
        } catch (error) {
            console.error('Error al listar miembros:', error);
            res.status(500).json({ error: 'No se pudieron obtener los miembros' });
        }
    });

    // Baneados del servidor (para poder quitar un ban desde el panel).
    app.get('/api/servidor/baneos', exigeModerador, async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            // Discord los da de 1000 en 1000: se piden todas las páginas (hasta 10 000).
            const bans = [];
            let despues;
            for (let i = 0; i < 10; i++) {
                const pagina = await guild.bans.fetch({ limit: 1000, ...(despues ? { after: despues } : {}), cache: false });
                bans.push(...pagina.values());
                if (pagina.size < 1000) break;
                despues = pagina.lastKey();
            }
            res.json(bans.map((b) => ({
                id: b.user.id, username: b.user.username, displayName: b.user.globalName || b.user.username,
                avatar: b.user.displayAvatarURL({ size: 64 }), motivo: b.reason || null,
            })));
        } catch (error) {
            console.error('Error al listar baneos:', error);
            if (error.code === 50013) return res.status(403).json({ error: 'El bot no tiene permiso para ver los baneos (Banear miembros)', codigo: 'sin_permiso' });
            res.status(500).json({ error: 'No se pudieron obtener los baneos' });
        }
    });

    // Quitar un ban. Si vino de una sanción del bot, se revoca esa sanción (queda
    // en el registro); si no, se quita directamente en Discord.
    app.delete('/api/servidor/baneos/:userId', exigeModerador, async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            if (!(await puedeSancionar(req, guild.id, 'ban'))) return res.status(403).json({ error: 'Necesitas el permiso «Banear miembros»' });
            const userId = String(req.params.userId);
            // Primero en Discord: si no deja (sin permiso…), se dice y no se toca el registro.
            try {
                await guild.members.unban(userId, `Ban quitado desde el panel por ${req.staff?.username || 'el dueño'}`);
            } catch (e) {
                if (e.code !== 10026) throw e; // 10026: ya no estaba baneado
            }
            // Si el ban vino de una sanción del bot, queda revocada en el historial.
            const activa = await Sancion.findOne({ guildId: guild.id, usuarioId: userId, accion: 'ban', revocada: { $ne: true } }).sort({ fecha: -1 });
            if (activa) await revocarSancion(client, activa._id, moderadorDe(req)).catch((e) => console.warn('Revocar sanción tras quitar ban:', e.message));
            res.json({ success: true });
        } catch (error) {
            console.error('Error al quitar ban:', error);
            if (error.code === 50013) return res.status(403).json({ error: 'El bot no tiene permiso «Banear miembros»' });
            res.status(400).json({ error: error.message || 'No se pudo quitar el ban' });
        }
    });

    app.get('/api/servidor/miembro/:userId', exigeModerador, async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const member = await guild.members.fetch(req.params.userId).catch(() => null);
            const user = member ? member.user : await client.users.fetch(req.params.userId).catch(() => null);
            if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
            const ban = await guild.bans.fetch(req.params.userId).catch(() => null);

            res.json({
                id: user.id,
                tag: user.username,
                displayName: member ? member.displayName : user.username,
                avatar: user.displayAvatarURL({ size: 128 }),
                enServidor: !!member,
                baneado: !!ban,
                creadoTimestamp: user.createdTimestamp,
                entradaTimestamp: member ? member.joinedTimestamp : null,
                esDueño: guild.ownerId === user.id,
                // ¿En voz ahora mismo? (estado en vivo)
                vozCanal: member?.voice?.channel ? { id: member.voice.channel.id, nombre: member.voice.channel.name } : null,
                roles: member
                    ? member.roles.cache.filter((r) => r.name !== '@everyone').sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, nombre: r.name, color: r.hexColor }))
                    : [],
            });
        } catch (error) {
            console.error('Error al obtener miembro:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Ficha rápida (al pasar el ratón por un usuario en el panel) ---
    app.get('/api/servidor/miembro/:userId/ficha', exigeModerador, async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.status(404).json({ error: 'Servidor no encontrado' });
            const f = await require('../utils/ficha.js').fichaMiembro(client, guild.id, req.params.userId);
            if (!f) return res.status(404).json({ error: 'Usuario no encontrado' });
            res.json(f);
        } catch (error) {
            console.error('Error en la ficha rápida:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Actividad de un usuario (resumen: último mensaje, voz, conteo) ---
    app.get('/api/servidor/actividad/:userId', exigeModerador, async (req, res) => {
        try {
            const act = await ActividadUsuario.findOne({ guildId: req.query.guildId, userId: req.params.userId });
            res.json(act || null);
        } catch (error) {
            console.error('Error al obtener actividad:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- Registro de mensajes de un usuario (los más recientes) ---
    app.get('/api/servidor/mensajes/:userId', exigeModerador, async (req, res) => {
        try {
            const limite = Math.min(100, parseInt(req.query.limit, 10) || 50);
            const mensajes = await RegistroMensaje.find({ guildId: req.query.guildId, userId: req.params.userId })
                .sort({ fecha: -1 }).limit(limite);
            res.json(mensajes);
        } catch (error) {
            console.error('Error al obtener mensajes del usuario:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // --- NIVELES: guardar configuración ---
    app.put('/api/config/:guildId/niveles', exigeArea('entrada'), async (req, res) => {
        try {
            const b = req.body;
            const cambios = {};
            const numEntre = (v, min, max, def) => { const n = parseInt(v, 10); return Number.isNaN(n) ? def : Math.min(max, Math.max(min, n)); };

            if (b.nivelesActivo !== undefined) cambios.nivelesActivo = !!b.nivelesActivo;
            if (b.xpMin !== undefined) cambios.xpMin = numEntre(b.xpMin, 0, 1000, 15);
            if (b.xpMax !== undefined) cambios.xpMax = numEntre(b.xpMax, 0, 1000, 25);
            if (b.xpCooldownSeg !== undefined) cambios.xpCooldownSeg = numEntre(b.xpCooldownSeg, 0, 3600, 60);
            if (b.xpVozActivo !== undefined) cambios.xpVozActivo = !!b.xpVozActivo;
            if (b.xpVozPorMin !== undefined) cambios.xpVozPorMin = numEntre(b.xpVozPorMin, 0, 1000, 5);
            if (b.dificultad !== undefined) { const d = parseFloat(b.dificultad); cambios.dificultad = Number.isNaN(d) ? 1 : Math.min(5, Math.max(0.1, d)); }
            if (b.anuncioTipo !== undefined) cambios.anuncioTipo = ['canal', 'dm', 'off'].includes(b.anuncioTipo) ? b.anuncioTipo : 'canal';
            if (b.canalNivelesId !== undefined) cambios.canalNivelesId = b.canalNivelesId || null;
            if (b.mensajeSubida !== undefined) cambios.mensajeSubida = String(b.mensajeSubida).slice(0, 500);
            if (b.recompensaAcumulativa !== undefined) cambios.recompensaAcumulativa = !!b.recompensaAcumulativa;
            if (Array.isArray(b.canalesSinXp)) cambios.canalesSinXp = b.canalesSinXp.filter(Boolean);
            if (Array.isArray(b.rolesSinXp)) cambios.rolesSinXp = b.rolesSinXp.filter(Boolean);
            if (b.tarjetaActiva !== undefined) cambios.tarjetaActiva = !!b.tarjetaActiva;
            if (Array.isArray(b.multiplicadoresRol)) {
                cambios.multiplicadoresRol = b.multiplicadoresRol
                    .filter((m) => m && m.rolId)
                    .map((m) => ({ rolId: String(m.rolId), multiplicador: Math.min(10, Math.max(0, parseFloat(m.multiplicador) || 1)) }))
                    .slice(0, 50);
            }
            if (Array.isArray(b.recompensasNivel)) {
                cambios.recompensasNivel = b.recompensasNivel
                    .filter((r) => r && r.rolId && r.nivel)
                    .map((r) => ({ nivel: Math.max(1, parseInt(r.nivel, 10) || 1), rolId: String(r.rolId) }))
                    .slice(0, 50);
                // Cuenta como nueva una recompensa con un rol que no estaba o que ahora
                // se da a un nivel MÁS BAJO (adelantarla también es repartirla).
                const cfgNiv = await ServidorConfig.findOne({ guildId: req.params.guildId }).select('recompensasNivel');
                const nivelPrevio = {};
                for (const r of (cfgNiv && cfgNiv.recompensasNivel) || []) {
                    nivelPrevio[r.rolId] = Math.min(nivelPrevio[r.rolId] ?? Infinity, r.nivel);
                }
                const nuevasN = cambios.recompensasNivel.filter((r) => !(r.nivel >= (nivelPrevio[r.rolId] ?? Infinity))).map((r) => r.rolId);
                const errRolN = await errorRolesNuevos(client, req.staff, req.params.guildId, nuevasN, []);
                if (errRolN) return res.status(403).json({ error: errRolN });
            }
            const config = await ServidorConfig.findOneAndUpdate(
                { guildId: req.params.guildId }, { $set: cambios }, { returnDocument: 'after', upsert: true },
            );
            res.json({ success: true, config });
        } catch (error) {
            console.error('Error al guardar niveles:', error);
            res.status(500).json({ error: 'No se pudo guardar' });
        }
    });

    // --- NIVELES: ranking (leaderboard) del servidor ---
    app.get('/api/niveles/ranking', async (req, res) => {
        try {
            const guild = await resolverGuild(req.query.guildId, req.staff);
            if (!guild) return res.json([]);
            const top = await ActividadUsuario.find({ guildId: guild.id, xp: { $gt: 0 } }).sort({ xp: -1 }).limit(50);
            const ranking = top.map((u, i) => {
                const member = guild.members.cache.get(u.userId);
                return {
                    posicion: i + 1,
                    userId: u.userId,
                    nombre: member ? member.displayName : (u.usuarioTag || 'Usuario'),
                    avatar: member ? member.user.displayAvatarURL({ size: 64 }) : null,
                    xp: u.xp,
                    nivel: u.nivel,
                };
            });
            res.json(ranking);
        } catch (error) {
            console.error('Error al obtener ranking:', error);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // ========================================================================
    // PAGOS (Stripe). El webhook está más arriba (cuerpo crudo). Estos van
    // protegidos por el middleware /api: solo staff/propietario del servidor.
    // ========================================================================

    // Quién pide un cambio de cobro (para billing.puedeCambiarPlan).
    const quienCobra = (req, guildId) => ({
        id: req.staff && req.staff.id,
        owner: !!(req.staff && req.staff.owner),
        ownerServidor: client.guilds.cache.get(String(guildId))?.ownerId || null,
    });

    // 2.7.0: «Invita y gana Pro»: tu código de referidos y cómo va (lo de cada persona, no de un servidor).
    app.get('/api/referidos/mio', async (req, res) => {
        try {
            if (!req.staff || !req.staff.id || req.staff.soporte) return res.status(403).json({ error: 'Solo con tu cuenta de Discord' });
            const R = require('../utils/referidos.js');
            const r = await R.resumen(String(req.staff.id));
            res.json({ ...r, diasPremium: R.DIAS_PREMIUM, diasEspera: R.DIAS_ESPERA, miembrosMin: R.MIEMBROS_MIN, diasCanje: R.DIAS_CANJE });
        } catch (e) { res.status(500).json({ error: 'No se ha podido cargar tu código' }); }
    });

    // Estado del plan del servidor (para pintar el panel y los candados).
    app.get('/api/billing/estado', async (req, res) => {
        try {
            const gid = req.query.guildId || (req.staff && (req.staff.guilds || [])[0]) || null;
            const cfg = gid ? await ServidorConfig.findOne({ guildId: gid }) : null;
            const estIA = billing.estadoIA(cfg);
            res.json({
                plan: (cfg && cfg.plan) || 'free',
                esPremium: billing.premiumActivo(cfg),
                premiumHasta: (cfg && cfg.premiumHasta) || null,
                cancelaAlFinal: !!(cfg && cfg.premiumCancelaAlFinal),
                pagosActivos: !!billing.getStripe(),       // ¿hay pasarela configurada?
                tieneSuscripcion: !!(cfg && cfg.stripeCustomerId),
                // CAL-0008: cambiar, no comprar otra. Pregunta a Stripe (con tiempo máximo; nunca falla por Stripe).
                suscripcionActiva: gid ? await billing.suscripcionActivaEstado(gid, cfg) : false,
                iaActiva: ia.iaDisponible(),
                iaUsos: estIA.usos, iaCuota: estIA.cuota,
            });
        } catch (e) {
            console.error('Error en estado de facturación:', e.message);
            res.status(500).json({ error: 'Error del servidor' });
        }
    });

    // Crea la sesión de pago y devuelve la URL de Stripe (el panel redirige ahí).
    app.post('/api/billing/checkout', async (req, res) => {
        try {
            if (!billing.getStripe()) return res.status(503).json({ error: 'Los pagos no están configurados.' });
            const { guildId, plan, intervalo } = req.body || {};
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            if (!billing.PLANES_VALIDOS.includes(plan)) return res.status(400).json({ error: 'Plan no válido' });
            const intv = billing.INTERVALOS_VALIDOS.includes(intervalo) ? intervalo : 'month';
            const precio = billing.precioId(plan, intv);
            if (!precio) return res.status(400).json({ error: 'Ese plan o periodo no está disponible todavía' });

            const cfg = await ServidorConfig.findOne({ guildId });
            // Agencia ya no se vende (decisión de marketing, 2.7.x): solo la renueva quien ya la tiene.
            if (plan === 'agency' && billing.nivel(cfg) !== 'agency') return res.status(400).json({ error: 'Ese plan o periodo no está disponible todavía' });
            // compradorId = quién pulsa "comprar" en el panel (su sesión de staff). Lo
            // guardamos en los metadatos de Stripe para saber a quién dar/quitar el
            // acceso al servidor de soporte prioritario (Premium).
            const sesion = await billing.crearSesionCheckout({
                guildId, plan, intervalo: intv, precio,
                compradorId: req.staff && req.staff.id,
                // Solo el cliente de Stripe de quien pagó la última vez: si paga otra persona, cliente nuevo (si no, sus
                // recibos y su portal serían los de la anterior).
                clienteExistenteId: cfg && cfg.stripeCustomerId && req.staff && cfg.soporteCompradorId === req.staff.id
                    ? cfg.stripeCustomerId : null,
                exitoUrl: `${FRONTEND_URL}/?pago=ok`,
                cancelUrl: `${FRONTEND_URL}/?pago=cancelado`,
            });
            res.json({ url: sesion.url });
        } catch (e) {
            if (e instanceof billing.ErrorCobro) return res.status(e.status).json({ error: e.message, codigo: e.codigo });
            console.error('Error creando checkout:', e.message);
            res.status(500).json({ error: 'No se pudo iniciar el pago' });
        }
    });

    // Abre el Portal de Cliente de Stripe (gestionar / cancelar suscripción).
    app.post('/api/billing/portal', async (req, res) => {
        try {
            if (!billing.getStripe()) return res.status(503).json({ error: 'Los pagos no están configurados.' });
            const { guildId } = req.body || {};
            const cfg = guildId ? await ServidorConfig.findOne({ guildId }) : null;
            if (!cfg || !cfg.stripeCustomerId) return res.status(400).json({ error: 'No hay suscripción que gestionar' });
            // Revisión (CAL-0008): el portal deja cambiar de plan y cancelar, así que solo quien paga, el dueño del
            // servidor o un propietario del bot (igual que /api/billing/cambiar-plan).
            if (!billing.puedeCambiarPlan(cfg, quienCobra(req, guildId))) {
                return res.status(403).json({ error: billing.MENSAJES_COBRO.solo_quien_paga, codigo: 'solo_quien_paga' });
            }
            const sesion = await billing.crearSesionPortal({
                clienteId: cfg.stripeCustomerId,
                retornoUrl: `${FRONTEND_URL}/`,
            });
            res.json({ url: sesion.url });
        } catch (e) {
            console.error('Error abriendo portal de pago:', e.message);
            res.status(500).json({ error: 'No se pudo abrir el portal' });
        }
    });

    // Revisión (CAL-0008): cambiar el plan de la suscripción que ya hay (nunca una segunda suscripción). Todo lo que
    // cobra (subir o cambiar de periodo) se confirma en el portal de Stripe.
    app.post('/api/billing/cambiar-plan', async (req, res) => {
        try {
            if (!billing.getStripe()) return res.status(503).json({ error: 'Los pagos no están configurados.' });
            const { guildId, plan, intervalo } = req.body || {};
            if (!guildId) return res.status(400).json({ error: 'Falta el servidor' });
            // Agencia ya no se vende: solo se queda en ella quien ya la tiene (igual que en /checkout).
            if (plan === 'agency' && billing.nivel(await ServidorConfig.findOne({ guildId: String(guildId) }).lean()) !== 'agency') {
                return res.status(400).json({ error: 'Ese plan o periodo no está disponible todavía', codigo: 'no_disponible' });
            }
            res.json(await billing.cambiarPlan({
                guildId: String(guildId), plan, intervalo, retornoUrl: `${FRONTEND_URL}/?pago=cambio`, client,
                quien: quienCobra(req, guildId), // lo comprueba billing.cambiarPlan con puedeCambiarPlan
            }));
        } catch (e) {
            if (e instanceof billing.ErrorCobro) return res.status(e.status).json({ error: e.message, codigo: e.codigo });
            console.error('Error cambiando de plan:', e.message);
            res.status(500).json({ error: 'No se pudo cambiar el plan.' });
        }
    });

    // --- COMUNIDAD: sorteos, eventos, encuestas, sugerencias, presentaciones ---
    require('./comunidadRoutes.js')(app, client);

    // --- CRECIMIENTO: invitaciones, bump, página pública y directos (panel) ---
    require('./crecimientoRoutes.js')(app, client, { exigeArea });
    // Páginas públicas (/s/<dirección>, /servidores, /sitemap.xml): sin sesión.
    require('./paginaPublica.js')(app, client);

    // --- Frontend del panel (SPA de React, compilada con `npm run build`) ---
    // Servimos el build del panel desde el MISMO proceso y origen que la API.
    // Así un único dominio (p. ej. dashboard.sokyo.studio) sirve la web Y la API
    // sin problemas de CORS y con un solo túnel/proxy por delante.
    const panelDist = path.join(__dirname, '..', 'sokyo-panelFRONTEND', 'dist');
    if (fs.existsSync(panelDist)) {
        // Los .js/.css del build llevan una huella en el nombre (index-BS0UgXRw.js):
        // si cambian, cambia el nombre. Se guardan un año en el navegador y en
        // Cloudflare, así que al volver (sobre todo en el móvil) no se descargan.
        // Las fuentes no llevan huella: un mes. Los vídeos y las capturas de la web
        // tampoco, pero se piden con su versión (?v=1, en lib/videos.js y
        // components/landing/imagenes.js), que se sube al rehacerlos: un mes.
        const CON_HUELLA = /[\\/]assets[\\/][^\\/]+-[\w-]{8}\.(js|css)$/;
        app.use(express.static(panelDist, {
            setHeaders: (res, ruta) => {
                if (CON_HUELLA.test(ruta)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
                else if (/[\\/]fonts[\\/][^\\/]+\.woff2$/.test(ruta)) res.setHeader('Cache-Control', 'public, max-age=2592000');
                else if (/[\\/](videos|landing|pastel|juegos)[\\/][^\\/]+$/.test(ruta)) res.setHeader('Cache-Control', 'public, max-age=2592000');
            },
        }));
        // Fallback SPA: las rutas que no son de la API ni archivos subidos
        // devuelven index.html para que el enrutado del cliente
        // (?portal=1 y #dashboard) funcione al recargar o entrar directo.
        app.use((req, res, next) => {
            if (req.method !== 'GET') return next();
            if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/perfil-img/')) return next();
            // Un archivo del build que ya no existe (p. ej. de antes de un despliegue)
            // es un 404, no la página: así el panel sabe que debe recargarse.
            if (/^\/(assets|fonts|videos|landing|pastel|juegos)\//.test(req.path)) return next();
            res.sendFile(path.join(panelDist, 'index.html'));
        });
        console.log('🖥️  Panel web servido desde sokyo-panelFRONTEND/dist');
    } else {
        console.warn('ℹ️  No se encontró sokyo-panelFRONTEND/dist; ejecuta "npm run build" en el panel para servir la web desde la API.');
    }

    app.listen(port, () => console.log(`🌐 API corriendo en puerto ${port}`));
};