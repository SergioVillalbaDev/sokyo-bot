const mongoose = require('mongoose');

// Mensaje configurable de una dinámica: texto (con placeholders {user}, {xp}…)
// + imagen/GIF opcional (URL externa o ruta /uploads/ subida desde el panel).
const msgDin = (texto = '') => ({
    texto: { type: String, default: texto },
    imagen: { type: String, default: null },
});

const ServidorConfigSchema = new mongoose.Schema({
    guildId: { type: String, required: true, unique: true },
    motivos: {
        type: [{ nombre: String, urgencia: String }],
        default: [
            { nombre: 'General support', urgencia: 'Normal' },
            { nombre: 'Report a user', urgencia: 'High' },
            { nombre: 'Donations', urgencia: 'Low' }
        ]
    },

    // --- NUEVO SISTEMA DE URGENCIAS PERSONALIZADAS ---
    urgencias: {
        type: [{ nombre: String, color: String, nivel: Number }],
        default: [
            { nombre: 'Urgent', color: '#e74c3c', nivel: 4 },
            { nombre: 'High', color: '#e67e22', nivel: 3 },
            { nombre: 'Normal', color: '#3498db', nivel: 2 },
            { nombre: 'Low', color: '#95a5a6', nivel: 1 }
        ]
    },

    mensajeSoporteTitulo: { type: String, default: '🎫 Support is open' },
    mensajeSoporteDescripcion: { type: String, default: 'Click the button below to open a support ticket.' },
    footerPersonalizado: { type: String, default: 'Made with Sokyo' },

    // --- PERSONALIZACIÓN / MARCA (Fase 2) ---
    colorEmbed: { type: String, default: '#5865F2' },                                  // color del panel !sokyo
    textoBoton: { type: String, default: '📩 Open a ticket' },                          // texto del botón del panel
    mensajeBienvenida: { type: String, default: 'A team member will review it shortly.' }, // nota al abrir ticket
    prefijo: { type: String, default: '!' },                                           // prefijo de comandos
    idioma: { type: String, enum: ['en', 'es'], default: 'en' },                       // idioma de los mensajes del bot en Discord
    ultimaVersionAnunciada: { type: String, default: null },                          // última versión avisada con "Bot actualizado"
    // 2.4.0: el perfil del bot EN ESTE SERVIDOR (utils/perfilBot.js). El apodo vale en Free; foto, banner y
    // descripción son de Pro y se quitan solos si el servidor deja de serlo. Lo lleva el bot: interno.
    perfilBot: {
        apodo: { type: String, default: null },
        avatar: { type: Boolean, default: false },
        banner: { type: Boolean, default: false },
        bio: { type: String, default: null },
        actualizado: { type: Date, default: null },
        porPropietario: { type: Boolean, default: false }, // 2.5.3: lo puso un propietario del bot (no se quita al dejar de ser Pro)
    },
    presentacionSokyo: {                                                               // (interno) mensaje fijo «Presentación de Sokyo» (utils/presentacionSokyo.js)
        canalId: { type: String, default: null },
        mensajeId: { type: String, default: null },
        fecha: { type: Date, default: null },
        firma: { type: String, default: null },
    },
    panelCuenta: {                                                                     // mensaje fijo «Mi cuenta» (/panel-cuenta o el panel web)
        canalId: { type: String, default: null },
        mensajeId: { type: String, default: null },
        fecha: { type: Date, default: null },
        // Todo personalizable (1.9.12): texto de encima, embed (imágenes/GIF, campos…),
        // el botón principal (texto y color), el botón de la web y los de las secciones
        // (y sus textos). Sin embed propio sale el de siempre.
        contenido: { type: String, default: '' },
        embed: { type: mongoose.Schema.Types.Mixed, default: null },
        textoBoton: { type: String, default: null },
        estiloBoton: { type: String, default: 'verde' },
        botonWeb: { type: Boolean, default: true },
        secciones: { type: Boolean, default: true },
        etiquetas: { type: mongoose.Schema.Types.Mixed, default: null }, // { tickets, tienda, musica, tarjeta }
    },
    panelTickets: {                                                                    // panel «Abrir un ticket» publicado (!sokyo o el panel web, 1.9.13)
        canalId: { type: String, default: null },
        mensajeId: { type: String, default: null },
        fecha: { type: Date, default: null },
    },
    categoriaArchivados: { type: String, default: '🗄️ Archived Tickets' },          // categoría de tickets cerrados (por nombre: se crea si no existe)
    categoriaArchivadosId: { type: String, default: null },                           // o una categoría concreta elegida en el panel (1.9.12)

    // --- REGLAS Y CONTROL (Fase 3) ---
    rolStaffId: { type: String, default: null },              // rol que puede reclamar/cerrar (además de admins)
    categoriaTicketsId: { type: String, default: null },      // categoría de Discord donde se crean los tickets
    maxTicketsAbiertos: { type: Number, default: 0 },         // máx. tickets abiertos por usuario (0 = sin límite)
    avisoSinRespuestaHoras: { type: Number, default: 0 },     // avisar al staff si un ticket lleva X h sin respuesta (0 = no)
    autoCierreDias: { type: Number, default: 0 },             // cierre automático por inactividad (0 = desactivado)
    autoAsignar: { type: Boolean, default: false },           // repartir tickets nuevos entre el rol de soporte (round-robin)
    autoAsignarIndex: { type: Number, default: 0 },           // puntero interno del round-robin

    // --- PRODUCTIVIDAD DEL STAFF ---
    respuestasRapidas: {                                      // macros: plantillas de respuesta reutilizables
        type: [{ titulo: String, contenido: String }],
        default: [],
    },

    // --- PRODUCTIVIDAD: auto-respuestas / triggers ---
    // Si un mensaje (que no sea comando) coincide con `patron` según `tipo`, el bot
    // responde con `respuesta`. FAQs automáticas.
    autoRespuestas: {
        type: [{
            activo: { type: Boolean, default: true },
            nombre: { type: String, default: '' },            // etiqueta para el panel
            patron: { type: String, default: '' },            // texto que dispara la respuesta
            tipo: { type: String, enum: ['contiene', 'exacto', 'empieza'], default: 'contiene' },
            respuesta: { type: String, default: '' },
            comoEmbed: { type: Boolean, default: false },     // responder dentro de un embed
            eliminarMensaje: { type: Boolean, default: false }, // borrar el mensaje que la disparó
        }],
        default: [],
    },

    // --- AJUSTES DE COMPORTAMIENTO (Fase 1) ---
    // Todos los defaults reproducen el comportamiento que tenía el bot antes.
    ratingActivo: { type: Boolean, default: true },        // encuesta CSAT (estrellas) al cerrar
    enviarTranscript: { type: Boolean, default: true },    // mandar copia de la conversación por DM
    avisoCierreCanal: { type: Boolean, default: true },    // mensaje "ticket cerrado" en el canal
    pingSoporte: { type: Boolean, default: false },        // avisar a un rol al abrir un ticket
    rolSoporteId: { type: String, default: null },         // ID del rol a avisar
    logsActivos: {                                         // qué categorías de logs se registran
        entradas: { type: Boolean, default: true },
        salidas: { type: Boolean, default: true },
        mensajesBorrados: { type: Boolean, default: true },
        mensajesEditados: { type: Boolean, default: true },
        tickets: { type: Boolean, default: true },
    },

    // --- SISTEMA DE ROLES: autorol al entrar ---
    autoRoles: { type: [String], default: [] },       // roles que se asignan a una PERSONA al entrar
    autoRolesBots: { type: [String], default: [] },   // roles que se asignan a un BOT al entrar

    // --- MODERACIÓN ---
    canalModLogId: { type: String, default: null },   // canal donde se registran las sanciones
    dmSancion: { type: Boolean, default: true },       // avisar por MD al usuario sancionado
    canalLogsId: { type: String, default: null },     // canal donde se publican los logs (tickets, entradas/salidas, mensajes borrados/editados)

    // --- MÚSICA (Lavalink) ---
    // Controla quién puede usar la música y cómo se comporta el reproductor.
    musica: {
        activo: { type: Boolean, default: true },              // interruptor general de la música
        canalMusicaId: { type: String, default: null },        // canal de texto donde se anuncia/gestiona la música
        djRolId: { type: String, default: null },              // si está, SOLO este rol puede controlar
        soloMismoCanal: { type: Boolean, default: true },      // hay que estar en el mismo canal de voz que el bot
        volumenDefecto: { type: Number, default: 60 },         // volumen al empezar (0-150)
        volumenMax: { type: Number, default: 150 },            // tope de volumen que se puede poner
        maxCola: { type: Number, default: 100 },               // máx. canciones en cola (0 = ilimitada)
        permitirPlaylists: { type: Boolean, default: true },   // permitir encolar playlists enteras
        anunciarAhora: { type: Boolean, default: true },       // mensaje "reproduciendo ahora" en Discord
        autoSalir: { type: Boolean, default: true },           // salir del canal al quedarse solo/sin cola
        modo247: { type: Boolean, default: false },            // 24/7 (Pro): NO salir aunque se vacíe cola/canal
        // Autoplay (Pro): qué hacer cuando se acaba la cola.
        //   'off' = nada (comportamiento normal) · 'aleatorio' = añade música
        //   similar a la última · 'repetir' = repite la cola en bucle.
        autoplay: { type: String, enum: ['off', 'aleatorio', 'repetir'], default: 'off' },
        fuentes: {                                             // de dónde se permite reproducir
            youtube: { type: Boolean, default: true },
            spotify: { type: Boolean, default: true },
            soundcloud: { type: Boolean, default: true },
        },
    },

    // --- BOT QUE HABLA (2.9.22, utils/vozHablada.js) ---
    // Lee en voz alta lo que se escribe en el chat de un canal de voz, con la voz de Flowery TTS por Lavalink.
    vozHablada: {
        activo: { type: Boolean, default: false },
        idioma: { type: String, default: 'es' },            // es | en | pt | fr | it | de
        voz: { type: String, default: null },               // id de la voz (utils/vozHablada.js: VOCES); null = la primera del idioma
        canales: { type: [String], default: [] },           // canales de voz donde puede entrar ([] = todos)
        rolId: { type: String, default: null },             // solo quien tenga este rol (null = todos)
        leerNombre: { type: Boolean, default: true },       // «Ana dice: …»
        maxCaracteres: { type: Number, default: 200 },
        minutosSalir: { type: Number, default: 5 },         // se va tras este rato sin mensajes
    },

    // --- AUTOMODERADOR ---
    // Cada filtro tiene su propio `activo`, `accion` (borrar | aviso | timeout | expulsion | ban)
    // y `timeoutMin` (minutos de aislamiento si la acción es timeout). "borrar" solo elimina el
    // mensaje; cualquier otra acción además registra una sanción por el motor de moderación.
    automod: {
        activo: { type: Boolean, default: false },          // interruptor general del automod
        preset: { type: String, default: '' },               // id del preset aplicado (informativo)
        rolesExentos: { type: [String], default: [] },      // roles que ignoran TODOS los filtros
        canalesExentos: { type: [String], default: [] },    // canales donde el automod no actúa
        avisarEnCanal: { type: Boolean, default: true },     // mandar aviso efímero al usuario en el canal
        canalAlertasId: { type: String, default: null },     // canal donde el automod publica alertas (raids, etc.)
        // Filtro: moderación por IA (Pro). Entiende el CONTEXTO, no solo palabras
        // sueltas: detecta toxicidad, acoso, amenazas o NSFW que las listas no
        // pillan (jerga, ironía, l3tras...). Consume la cuota mensual de IA del
        // servidor para acotar el coste y no bloquea el flujo de mensajes.
        ia: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'borrar' },     // borrar | timeout | expulsion | ban
            timeoutMin: { type: Number, default: 10 },
            sensibilidad: { type: String, default: 'media' }, // baja | media | alta
            categorias: {
                toxicidad: { type: Boolean, default: true },
                acoso: { type: Boolean, default: true },
                amenazas: { type: Boolean, default: true },
                nsfw: { type: Boolean, default: true },
                autolesion: { type: Boolean, default: true },
            },
            minLongitud: { type: Number, default: 12 },       // ignora mensajes muy cortos (ahorra coste)
        },
        // Filtro: palabras prohibidas
        palabras: {
            activo: { type: Boolean, default: false },
            lista: { type: [String], default: [] },
            accion: { type: String, default: 'borrar' },
            timeoutMin: { type: Number, default: 10 },
        },
        // Filtro: invitaciones a otros servidores de Discord
        invitaciones: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'borrar' },
            timeoutMin: { type: Number, default: 10 },
        },
        // Filtro: enlaces externos (con lista blanca de dominios permitidos)
        enlaces: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'borrar' },
            timeoutMin: { type: Number, default: 10 },
            listaBlanca: { type: [String], default: [] },   // dominios permitidos (ej. "youtube.com")
        },
        // Filtro: anti-spam / flood
        spam: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'timeout' },
            timeoutMin: { type: Number, default: 5 },
            maxMensajes: { type: Number, default: 5 },       // nº de mensajes...
            enSegundos: { type: Number, default: 5 },        // ...en esta ventana de tiempo
            repetidos: { type: Boolean, default: true },     // también detectar el mismo mensaje repetido
        },
        // Filtro: menciones masivas
        menciones: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'borrar' },
            timeoutMin: { type: Number, default: 10 },
            max: { type: Number, default: 5 },               // máx. menciones por mensaje
            bloquearEveryone: { type: Boolean, default: true }, // bloquear @everyone/@here
        },
        // Filtro: exceso de mayúsculas
        mayusculas: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'borrar' },
            timeoutMin: { type: Number, default: 5 },
            porcentaje: { type: Number, default: 70 },       // % de mayúsculas para considerarse spam
            minLongitud: { type: Number, default: 10 },      // solo en mensajes de al menos N caracteres
        },
        // Filtro: estafas / cripto / nitro falso / cuentas hackeadas
        estafas: {
            activo: { type: Boolean, default: false },
            accion: { type: String, default: 'ban' },        // por defecto banear (suelen ser cuentas hackeadas)
            timeoutMin: { type: Number, default: 60 },
            palabrasClave: { type: [String], default: [] },  // vacío = usa la lista por defecto del bot
            conEnlace: { type: Boolean, default: true },     // exigir que el mensaje lleve también un enlace
            conImagen: { type: Boolean, default: true },     // detectar también imagen + palabra clave (sin enlace)
            nitroFalso: { type: Boolean, default: true },    // detectar "nitro gratis"/regalos de Steam falsos
            borrarHoras: { type: Number, default: 1 },       // al banear, borra los mensajes de las últimas N horas
        },
        // Módulo: anti-raid (oleadas de entradas en poco tiempo)
        antiRaid: {
            activo: { type: Boolean, default: false },
            uniones: { type: Number, default: 8 },            // nº de entradas...
            enSegundos: { type: Number, default: 10 },        // ...en esta ventana = raid
            accion: { type: String, default: 'kick' },        // qué hacer con los que entran durante el raid: kick|ban|timeout
            timeoutMin: { type: Number, default: 60 },        // si accion=timeout
            edadMinHoras: { type: Number, default: 0 },       // 0 = afecta a todos; si >0, solo a cuentas más nuevas que esto
            lockdownMin: { type: Number, default: 10 },       // minutos que dura el bloqueo tras detectar un raid
        },
        // Módulo: cuentas nuevas / multicuentas (alts) al entrar
        cuentasNuevas: {
            activo: { type: Boolean, default: false },
            edadMinHoras: { type: Number, default: 72 },      // cuentas más nuevas que esto = sospechosas
            sinAvatar: { type: Boolean, default: true },      // marcar también cuentas sin avatar
            accion: { type: String, default: 'alerta' },      // alerta|timeout|kick|ban
            timeoutMin: { type: Number, default: 60 },        // si accion=timeout
            asignarRolId: { type: String, default: null },    // rol opcional de "cuarentena" que se asigna al entrar
        },
    },

    // --- NIVELES / XP ---
    nivelesActivo: { type: Boolean, default: false },        // sistema de niveles activado
    // Ganancia por mensaje
    xpMin: { type: Number, default: 15 },
    xpMax: { type: Number, default: 25 },
    xpCooldownSeg: { type: Number, default: 60 },            // segundos entre ganancias por mensaje
    // Ganancia por voz
    xpVozActivo: { type: Boolean, default: false },
    xpVozPorMin: { type: Number, default: 5 },               // XP por minuto en voz
    // Dificultad: multiplica la curva (1 = normal, >1 más difícil, <1 más fácil)
    dificultad: { type: Number, default: 1 },
    // Anuncios de subida
    anuncioTipo: { type: String, enum: ['canal', 'dm', 'off'], default: 'canal' },
    canalNivelesId: { type: String, default: null },         // canal de anuncios (null = donde escribió)
    mensajeSubida: { type: String, default: '{mention} reached **level {level}**!' },
    // Recompensas por nivel
    recompensasNivel: { type: [{ nivel: Number, rolId: String }], default: [] },
    recompensaAcumulativa: { type: Boolean, default: true }, // true = acumula roles; false = sustituye por el más alto
    // Exclusiones
    canalesSinXp: { type: [String], default: [] },           // canales que no dan XP
    rolesSinXp: { type: [String], default: [] },             // roles cuyos miembros no ganan XP
    // Multiplicadores: roles que ganan XP a un ritmo distinto (se aplica el mayor)
    multiplicadoresRol: { type: [{ rolId: String, multiplicador: Number }], default: [] },
    // Tarjeta de rango (imagen) al subir de nivel y en !nivel
    tarjetaActiva: { type: Boolean, default: true },

    // --- SEGURIDAD: verificación de entrada (gate) ---
    verificacion: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },          // canal donde se publica el panel de verificación
        rolVerificadoId: { type: String, default: null },  // rol que se concede al verificarse
        modo: { type: String, enum: ['boton', 'captcha'], default: 'boton' }, // botón directo o captcha
        titulo: { type: String, default: '🔒 Verification' },
        descripcion: { type: String, default: 'Click the button to verify and access the server.' },
        textoBoton: { type: String, default: '✅ Verify me' },
        estiloBoton: { type: String, default: 'verde' },     // color del botón: verde, azul, gris o rojo
        embed: { type: mongoose.Schema.Types.Mixed, default: null }, // embed personalizable del panel (null = usa titulo/descripcion)
        mensajeId: { type: String, default: null },         // id del mensaje publicado (para republicar/editar)
    },

    // --- PREGUNTAS AL ENTRAR (1.9.12) ---
    // Tras verificarse (un clic, captcha o doble bienvenida), el bot hace estas
    // preguntas una a una con desplegables (edad, de dónde eres, anuncios…). Cada
    // opción puede dar un rol (y abrir la categoría de ese rol: juegos). El rol de
    // acceso se da al terminar. utils/preguntasEntrada.js. Se sanea en la API.
    preguntasEntrada: {
        activo: { type: Boolean, default: false },
        // [{ id, texto, descripcion, multiple, obligatoria, opciones: [{ id, etiqueta, emoji, descripcion, rolId, categoriaId }] }]
        preguntas: { type: mongoose.Schema.Types.Mixed, default: [] },
        ocultarVerificacion: { type: Boolean, default: true }, // al cerrar el servidor, quien entra ya no ve el canal de verificación
        // Aprobación del staff (1.9.13): nadie entra hasta que el staff acepta su verificación.
        aprobacion: { type: Boolean, default: false },      // antes de 1.9.15; ahora manda `aprobacionModo`
        // 1.9.15: quién tiene que esperar al staff: 'nunca' (entran al momento), 'siempre' o
        // 'sospechosos' (cuenta de menos de `revisarCuentaDias` días, sin foto si
        // `revisarSinAvatar`, o una respuesta marcada con `revisar`). null = lo que diga `aprobacion`.
        aprobacionModo: { type: String, enum: ['nunca', 'siempre', 'sospechosos', null], default: null },
        revisarCuentaDias: { type: Number, default: 7 },
        revisarSinAvatar: { type: Boolean, default: true },
        rolAvisoId: { type: String, default: null },        // rol al que se menciona al llegar una solicitud
        canalRevisionId: { type: String, default: null },  // donde llegan las solicitudes (con Aceptar / Rechazar)
        mensajeRechazo: { type: String, default: '' },      // privado al rechazar ({user}, {server}, {motivo}); vacío = de fábrica
        mensajeAceptada: { type: String, default: '' },     // privado al aceptar; vacío = de fábrica
    },
    // Opciones de la verificación (1.9.15), para la normal y la doble bienvenida
    // (utils/puertaEntrada.js): requisitos, normas, captcha, qué pasa al verificarse,
    // expulsar a quien no se verifica y el canal del registro.
    opcionesEntrada: {
        edadMinDias: { type: Number, default: 0 },          // cuenta de Discord con al menos estos días (0 = da igual)
        exigirAvatar: { type: Boolean, default: false },    // hace falta foto de perfil
        esperaMinutos: { type: Number, default: 0 },        // minutos dentro antes de poder verificarse
        normasActivo: { type: Boolean, default: false },    // aceptar las normas antes («He leído y acepto»)
        normasTexto: { type: String, default: '' },
        normasBoton: { type: String, default: '' },
        captchaLongitud: { type: Number, default: 5 },      // letras del código (4-8)
        captchaIntentos: { type: Number, default: 3 },      // intentos antes de la acción
        captchaMinutos: { type: Number, default: 5 },       // lo que dura un captcha
        captchaFallo: { type: String, enum: ['esperar', 'aislar', 'expulsar'], default: 'esperar' },
        rolesExtra: { type: [String], default: [] },        // roles de más al verificarse
        rolNoVerificadoId: { type: String, default: null }, // se da al entrar y se quita al verificarse
        mensajeExito: { type: String, default: '' },        // el «¡Listo!» ({user}, {server}); vacío = de fábrica
        dmActivo: { type: Boolean, default: false },        // privado de bienvenida al verificarse
        mensajeDM: { type: String, default: '' },
        expulsarHoras: { type: Number, default: 0 },        // expulsar a quien no se verifica en X h (0 = nunca)
        expulsarDesde: { type: Date, default: null },       // (interno) solo cuenta a quien entra desde aquí
        recordatorio: { type: Boolean, default: true },     // privado a mitad de plazo
        mensajeExpulsion: { type: String, default: '' },    // privado al expulsar ({server}, {horas})
        canalRegistroId: { type: String, default: null },   // canal donde se apunta cada verificación
    },

    // --- EMBUDO DE BIENVENIDA: Test A/B de retención (Pro) ---
    // Al entrar un usuario se le asigna una variante (50/50) y se mide cuál
    // retiene/engancha más. Variante A = reglas en texto + captcha; variante B =
    // embed visual con botones interactivos. El recorrido se guarda en EmbudoCohorte.
    embudoAB: {
        activo: { type: Boolean, default: false },
        entrega: { type: String, enum: ['panel', 'md', 'ambos'], default: 'panel' }, // botón en canal, MD, o los dos
        canalId: { type: String, default: null },           // canal donde se publica el panel (entrega panel/ambos)
        rolVerificadoId: { type: String, default: null },   // rol que se concede al completar el onboarding
        mensajeId: { type: String, default: null },         // id del panel publicado (para republicar/editar)
        // Mensaje del panel público (entrega panel/ambos), todo personalizable: texto,
        // embed (imágenes/GIF, campos…) y el botón «Empezar» (texto y color).
        // Sin embed, sale el de siempre («¡Bienvenido al servidor!»).
        panel: {
            contenido: { type: String, default: '' },
            embed: { type: mongoose.Schema.Types.Mixed, default: null },
            textoBoton: { type: String, default: null },      // null = «🚀 Empezar» en el idioma del servidor
            estiloBoton: { type: String, default: 'verde' },
        },

        // Variante A — reglas en texto plano + captcha
        varianteA: {
            titulo: { type: String, default: '📋 Welcome: read the rules' },
            reglas: { type: String, default: '1. Be respectful to everyone.\n2. No spam or advertising.\n3. Use channels for their topic.\n\nSolve the captcha to get access.' },
            captcha: { type: Boolean, default: true },       // exigir captcha de imagen
            textoBoton: { type: String, default: '✅ Accept and enter' },
        },
        // Variante B — embed visual con botones interactivos
        varianteB: {
            titulo: { type: String, default: '👋 Welcome!' },
            descripcion: { type: String, default: 'We’re glad to have you here. Click **View rules** to get to know the community, then **Join** to access all channels.' },
            color: { type: String, default: '#5865F2' },
            reglas: { type: String, default: '1. Be respectful to everyone.\n2. No spam or advertising.\n3. Use channels for their topic.' },
            textoBoton: { type: String, default: '🎉 Join' },
        },
    },

    // --- COMUNIDAD: mensajes de bienvenida y despedida ---
    // Mensaje totalmente editable (texto + embed con imágenes/GIFs, reutiliza el
    // creador de embeds) que se publica en un canal cuando alguien entra/sale.
    // Placeholders: {mention} {user} {server} {members} {avatar}.
    bienvenida: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },
        contenido: { type: String, default: 'Welcome {mention} to **{server}**! We are now {members} members.' },
        mencionar: { type: Boolean, default: true },        // pingear al usuario que entra
        embed: { type: mongoose.Schema.Types.Mixed, default: null }, // embed opcional (null = solo texto)
    },
    // Bienvenidas extra (además de la principal): p. ej. una por juego. Cada una:
    // { id, nombre, activo, cuando: 'entrar' | 'rol', rolId, canalId, contenido, mencionar, embed }.
    // 'rol' = se manda cuando alguien recibe ese rol (events/guildMemberUpdate.js).
    bienvenidasExtra: { type: [mongoose.Schema.Types.Mixed], default: [] },
    despedida: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },
        contenido: { type: String, default: '👋 **{user}** left **{server}**. We are now {members}.' },
        mencionar: { type: Boolean, default: false },
        embed: { type: mongoose.Schema.Types.Mixed, default: null },
    },

    // --- SEGURIDAD: reportes de usuarios ---
    reportes: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // canal de staff donde llegan los reportes
        // Quién reportó no sale en el aviso: se ve con «Ver quién reportó», y solo
        // los administradores y estos roles (1.9.12). Así el reportado nunca lo sabe.
        ocultarAutor: { type: Boolean, default: true },
        rolesVerAutor: { type: [String], default: [] },
    },

    // --- COMUNIDAD: sugerencias ---
    // Canal donde los miembros proponen sugerencias; el bot las convierte en un
    // embed con botones de voto 👍/👎 y las registra para gestionarlas en el panel.
    canalSugerencias: { type: String, default: null },
    // modo 'mensaje' = escribir en el canal y el bot lo transforma.
    // modo 'formulario' = el canal queda bloqueado para chat libre y se sugiere
    //   con un botón que abre un formulario (modal) con una plantilla rellenable.
    sugerenciasModo: { type: String, enum: ['mensaje', 'formulario'], default: 'mensaje' },
    sugerenciasPlantilla: { type: String, default: '' }, // plantilla prerellenada del formulario
    sugerenciasMinLong: { type: Number, default: 0 },    // longitud mínima (0 = sin mínimo)
    // Mensaje con el botón «Nueva sugerencia» (modo formulario), todo personalizable
    // (1.9.14): texto de encima, embed (imágenes/GIF, campos…) y el botón (texto y
    // color). Vacío = el de fábrica en el idioma del servidor. Se reedita, no se repite.
    sugerenciasPanel: {
        contenido: { type: String, default: '' },
        embed: { type: mongoose.Schema.Types.Mixed, default: null },
        textoBoton: { type: String, default: null },
        estiloBoton: { type: String, default: null },       // null = azul
        mensajeId: { type: String, default: null },         // (interno) el mensaje publicado
        bloqueado: { type: Boolean, default: null },        // (interno) true = el bot cerró el canal a @everyone; false = ya lo estaba
        pendiente: { type: Boolean, default: false },       // (interno) no se pudo publicar/actualizar en Discord: se reintenta al guardar
    },

    // --- COMUNIDAD: presentaciones de nuevos miembros ---
    // Al entrar un miembro, el bot publica en `canalIntro` un botón para abrir un
    // formulario (modal) con `preguntas`. Las respuestas se publican al `canalStaff`
    // y los `filtros` pueden descartar/marcar automáticamente.
    presentaciones: {
        activo: { type: Boolean, default: false },
        canalIntro: { type: String, default: null },        // canal donde se pide la presentación
        canalStaff: { type: String, default: null },        // canal donde se publican para el staff
        // Aprobación (1.9.12): el staff acepta o rechaza cada presentación. Aceptada →
        // se publica en `canalPublico` (vacío = el de intro); rechazada → privado al
        // miembro con `mensajeRechazo` ({motivo}, {user}, {server}). Sin aprobación,
        // se publica directamente.
        aprobacion: { type: Boolean, default: true },
        canalPublico: { type: String, default: null },
        mensajeRechazo: { type: String, default: '' },      // vacío = el de fábrica en el idioma del servidor
        mensajeAceptada: { type: String, default: '' },     // privado al aceptar (vacío = no se manda)
        rolAceptadaId: { type: String, default: null },     // rol que se da al aceptar (opcional)
        panelMensajeId: { type: String, default: null },    // mensaje «Preséntate» publicado (se reedita, no se repite)
        panelPendiente: { type: Boolean, default: false },  // (interno) no se pudo publicar/actualizar en Discord: se reintenta al guardar
        // Cómo es ese mensaje, todo personalizable (1.9.14): texto de encima, embed
        // (imágenes/GIF, campos…) y el botón «Presentarme» (texto y color). Vacío = el
        // de fábrica en el idioma del servidor.
        panel: {
            contenido: { type: String, default: '' },
            embed: { type: mongoose.Schema.Types.Mixed, default: null },
            textoBoton: { type: String, default: null },
            estiloBoton: { type: String, default: null },   // null = azul
        },
        // modo 'preguntas' = campos sueltos (uno por pregunta).
        // modo 'plantilla' = un único texto rellenable que el usuario edita.
        modo: { type: String, enum: ['preguntas', 'plantilla'], default: 'preguntas' },
        plantilla: { type: String, default: 'Age: \nWhere you’re from: \nHobbies: \nWhy you’re joining: ' },
        preguntas: {
            type: [{
                id: { type: String },
                texto: { type: String },
                tipo: { type: String, enum: ['texto', 'numero', 'seleccion'], default: 'texto' },
                requerida: { type: Boolean, default: false },
            }],
            default: [],
        },
        filtros: {
            type: [{
                id: { type: String },
                campo: { type: String },                    // id de la pregunta a evaluar
                operador: { type: String },                 // menor_que/mayor_que/igual_a/contiene/no_contiene
                valor: { type: String },
                accion: { type: String, default: 'descartar' }, // descartar | marcar
                avisarUsuario: { type: Boolean, default: true },
                mensajeAviso: { type: String, default: '' },
            }],
            default: [],
        },
    },

    // --- COMUNIDAD: DINÁMICAS ---
    // Mini-juegos automáticos para mantener vivo el servidor. Cada uno tiene su
    // interruptor y reparte XP (y oro, cableado pero oculto en el panel de momento)
    // reusando los sistemas de niveles y economía que ya existen. La lógica vive en
    // utils/dinamicas.js (chat: messageCreate · programadas/interactivas: scheduler).
    // Los campos marcados "(interno)" los gestiona el bot, NO el panel.
    dinamicas: {
        // 1) Pregunta del día: el bot publica una pregunta a una hora fija; el primero
        //    (o todos) en responder gana XP. Banco de preguntas rotativo.
        qotd: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            hora: { type: Number, default: 12 },              // hora UTC (0-23) de publicación
            xp: { type: Number, default: 50 },               // XP al primero que responde
            oro: { type: Number, default: 0 },               // oro (oculto en panel por ahora)
            mencionRolId: { type: String, default: null },   // rol al que avisar (opcional)
            preguntas: { type: [String], default: [] },      // banco de preguntas
            idx: { type: Number, default: 0 },               // (interno) próxima pregunta
            lastDia: { type: String, default: '' },          // (interno) 'YYYY-MM-DD' del último envío
            mensajeId: { type: String, default: null },      // (interno) mensaje publicado hoy
            ganadorHoy: { type: String, default: null },     // (interno) ya premiado hoy
            mensajes: {
                // pregunta: texto extra (encima de la pregunta del banco) + banner.
                pregunta: msgDin(''),
                // acierto: primero en responder. Placeholders {user} {xp}.
                acierto: msgDin('⭐ {user} was the first to answer! +{xp} XP 🎉'),
            },
        },
        // 2) Gota de oro / Lluvia de XP: cada X minutos cae un mensaje y el primero en
        //    reaccionar gana. Se muestra XP en el panel; el oro queda cableado y oculto.
        gota: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            cadaMin: { type: Number, default: 120 },         // intervalo medio entre gotas (min)
            ventanaSeg: { type: Number, default: 60 },        // tiempo para reclamarla
            xp: { type: Number, default: 75 },
            oro: { type: Number, default: 0 },                // (oculto en panel por ahora)
            emoji: { type: String, default: '🪙' },
            proxima: { type: Date, default: null },           // (interno) cuándo cae la próxima
            // (interno) CAL-0111: la gota que está en el canal ahora, para cerrarla si el bot se reinicia.
            abierta: { canalId: { type: String, default: null }, mensajeId: { type: String, default: null }, hasta: { type: Date, default: null } },
            mensajes: {
                // anuncio: el mensaje de la gota al caer. Placeholders {emoji} {xp}.
                anuncio: msgDin('React with {emoji} to grab **{xp} XP**!\nOnly the first one gets it. Quick! ⚡'),
                // acierto: cuando alguien la recoge. Placeholders {user} {xp} {emoji}.
                acierto: msgDin('{emoji} {user} grabbed the drop and wins **{xp} XP**! 🎉'),
                // fallo: si nadie reacciona a tiempo.
                fallo: msgDin('Nobody grabbed it in time… 😢'),
            },
        },
        // 3) Contador colaborativo: un canal donde se cuenta 1,2,3… sin fallar. El
        //    estado (número actual, récord, último) vive en el modelo Contador.
        contador: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            repetirUsuario: { type: Boolean, default: false }, // ¿puede una persona contar dos veces seguidas?
            xp: { type: Number, default: 1 },                  // XP por número correcto
            borrarErrores: { type: Boolean, default: true },   // borrar mensajes que rompen la cuenta
            mensajes: {
                // acierto: opcional (vacío = solo reacción ✅). Placeholders {user} {number}.
                acierto: msgDin(''),
                // fallo: al romper la cuenta. Placeholders {user} {number} (el que tocaba).
                fallo: msgDin('💥 The count broke! The correct number was **{number}**. Start over from **1**!'),
            },
        },
        // 4) Trivia: el bot lanza preguntas con botones; aciertos dan XP y suman al
        //    ranking semanal. El banco de preguntas vive en el modelo TriviaPregunta.
        trivia: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            hora: { type: Number, default: 18 },              // hora UTC de la pregunta diaria
            xp: { type: Number, default: 30 },
            oro: { type: Number, default: 0 },                // (oculto en panel por ahora)
            segundos: { type: Number, default: 30 },          // tiempo para responder
            lastDia: { type: String, default: '' },           // (interno) 'YYYY-MM-DD' de la última
            // (interno) CAL-0111: la pregunta que está abierta ahora, para cerrarla si el bot se reinicia.
            abierta: { canalId: { type: String, default: null }, mensajeId: { type: String, default: null }, hasta: { type: Date, default: null }, preguntaId: { type: String, default: null } },
            mensajes: {
                // pregunta: texto extra (encima de la pregunta) + banner.
                pregunta: msgDin(''),
                // acierto: respuesta correcta (privado). Placeholders {user} {xp}.
                acierto: msgDin('✅ Correct! +{xp} XP'),
                // fallo: respuesta incorrecta (privado).
                fallo: msgDin('❌ Wrong answer. Better luck next time!'),
            },
        },
        // 5) Reto diario / racha: manda N mensajes hoy y te llevas recompensa; días
        //    seguidos = racha. El progreso por usuario vive en ActividadUsuario.
        reto: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },         // null = cuenta en cualquier canal
            objetivo: { type: Number, default: 20 },          // nº de mensajes para completar el reto
            xp: { type: Number, default: 40 },
            oro: { type: Number, default: 0 },                // (oculto en panel por ahora)
            avisarCanalId: { type: String, default: null },   // dónde felicitar al completarlo (null = el mismo)
            mensajes: {
                // acierto: al completar el reto. Placeholders {user} {xp} {streak}.
                acierto: msgDin('🎯 {user} completed the daily challenge! +{xp} XP · Streak 🔥 **{streak}** day(s).'),
            },
        },
        // 6) Palabra secreta / caza del tesoro: el primero que escriba la palabra gana.
        tesoro: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },         // null = cualquier canal
            palabra: { type: String, default: '' },
            xp: { type: Number, default: 60 },
            oro: { type: Number, default: 0 },                // (oculto en panel por ahora)
            unaVez: { type: Boolean, default: true },          // se desactiva al primer acierto
            encontrada: { type: Boolean, default: false },     // (interno) ya la encontró alguien
            encontradaPor: { type: String, default: null },    // (interno) quién la encontró
            mensajes: {
                // acierto: al encontrar la palabra. Placeholders {user} {word}.
                acierto: msgDin('🏆 {user} found the secret word!'),
            },
        },
        // 7) Miembro de la semana: el más activo (por XP ganada) se lleva un rol
        //    temporal y/o recompensa, un día fijo a la semana.
        miembroSemana: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            rolId: { type: String, default: null },            // rol temporal para el ganador (opcional)
            dia: { type: Number, default: 1 },                 // día de la semana (0=domingo … 6=sábado)
            hora: { type: Number, default: 12 },               // hora UTC
            xp: { type: Number, default: 200 },
            oro: { type: Number, default: 0 },                 // (oculto en panel por ahora)
            lastSemana: { type: String, default: '' },         // (interno) 'YYYY-Www' del último premio
            ultimoGanador: { type: String, default: null },    // (interno) para retirarle el rol al siguiente
            mensajes: {
                // anuncio: al coronar al ganador. Placeholders {user} {xp} {messages}.
                anuncio: msgDin('Congrats {user}! You were the most active member of the week with **{messages}** messages.'),
            },
        },
        // 8) Tablón de logros: anuncia hitos automáticos del servidor (X miembros,
        //    alguien llega a nivel Y…). Recuerda los ya anunciados para no repetir.
        logros: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            hitosMiembros: { type: [Number], default: [100, 250, 500, 1000, 5000] },
            hitosNivel: { type: [Number], default: [10, 25, 50, 100] },
            anunciados: { type: [String], default: [] },       // (interno) claves de hitos ya celebrados
            mensajes: {
                // miembros: hito de nº de miembros. Placeholders {members} {server}.
                miembros: msgDin('We’re now **{members}** members in **{server}**! Thanks for being here 💜'),
                // nivel: primero en alcanzar un nivel-hito. Placeholders {user} {level}.
                nivel: msgDin('{user} is the first to reach **level {level}**! 🚀'),
            },
        },
    },

    // --- VOZ: CANALES TEMPORALES (Join-to-Create) ---
    // Marcas uno o varios canales de voz como "generadores": al entrar a uno, el
    // bot crea un canal de voz propio para esa persona, la mueve dentro y le da el
    // control. Cuando el canal se queda vacío, se borra solo. El estado vivo de
    // cada canal creado vive en el modelo CanalVozTemporal. Lógica en
    // utils/vozTemporal.js (creación/borrado: voiceStateUpdate · panel: interactionCreate).
    vozTemporal: {
        activo: { type: Boolean, default: false },           // interruptor general
        // Canales generadores. Cada uno con sus ajustes (sobreescriben los globales).
        generadores: {
            type: [{
                canalId: { type: String },                   // canal de voz "➕ Crear" al que se entra
                nombre: { type: String, default: '🔊 {user}' }, // plantilla; {user} {count}
                categoriaId: { type: String, default: null },   // categoría donde crear (null = la del generador)
                limite: { type: Number, default: 0 },        // límite de usuarios por defecto (0 = sin límite)
                bitrate: { type: Number, default: 64 },      // bitrate en kbps
                bloqueadoPorDefecto: { type: Boolean, default: false }, // nacen cerrados
                ocultoPorDefecto: { type: Boolean, default: false },    // nacen ocultos
            }],
            default: [],
        },
        // Panel de control (chat de texto con botones) para que el dueño gestione su canal.
        panelCanalId: { type: String, default: null },       // canal de texto donde se publica el panel
        panelMensajeId: { type: String, default: null },     // (interno) id del mensaje del panel
        panelTitulo: { type: String, default: '🔊 Your voice channel' },
        panelDescripcion: { type: String, default: 'Join the generator channel to create your room. Then use these buttons to manage it.' },
        panelColor: { type: String, default: '#5865F2' },     // color del embed del panel (personalización Pro)
        panelImagen: { type: String, default: null },          // imagen/GIF del embed del panel (Pro): /uploads/… o URL externa
        panelBloquearCanal: { type: Boolean, default: false }, // al publicar, deja el canal del panel en solo-lectura (nadie escribe/reacciona)
        // Qué controles ofrecer en el panel (todos activables por separado).
        controles: {
            renombrar: { type: Boolean, default: true },
            limite: { type: Boolean, default: true },
            bloquear: { type: Boolean, default: true },      // cerrar/abrir (permiso conectar)
            ocultar: { type: Boolean, default: true },       // ocultar/mostrar (permiso ver)
            invitar: { type: Boolean, default: true },       // dar acceso a alguien
            expulsar: { type: Boolean, default: true },      // echar + vetar a alguien
            bitrate: { type: Boolean, default: true },
            reclamar: { type: Boolean, default: true },      // tomar el mando si el dueño se fue
            transferir: { type: Boolean, default: true },    // ceder el mando a otra persona
            eliminar: { type: Boolean, default: true },      // borrar el canal manualmente
        },
        maxPorUsuario: { type: Number, default: 1 },         // canales simultáneos por persona (anti-abuso)
    },

    // --- ACCESO Y PERMISOS ---
    rolesPanelAcceso: { type: [String], default: [] },  // roles que pueden entrar al panel web
    rolesModeracion: { type: [String], default: [] },   // roles que pueden moderar (panel + comandos)
    // Distribución "quién ve qué": roles que ven cada sección. Lista vacía = la ven
    // todos los que tengan acceso al panel. Admins/propietario ven todo siempre.
    // Qué roles ven cada SECCIÓN del panel. Lista vacía = visible para todos los
    // que tengan acceso al panel; con roles = solo quien tenga uno de ellos.
    // Cubre todos los grupos del nav, incluida 'cuenta' (facturación), para poder
    // ocultarle la suscripción a los moderadores.
    accesoAreas: {
        cuenta: { type: [String], default: [] },
        datos: { type: [String], default: [] },
        entrada: { type: [String], default: [] },
        musica: { type: [String], default: [] },
        tickets: { type: [String], default: [] },
        roles: { type: [String], default: [] },
        moderacion: { type: [String], default: [] },
        logs: { type: [String], default: [] },
        mensajes: { type: [String], default: [] },
        config: { type: [String], default: [] },
        crecimiento: { type: [String], default: [] },
        comunidad: { type: [String], default: [] }, // 2.0.0: Comunidad y Diversión (sorteos, casino, mascotas…)
    },

    // 1.34.0 (interno): qué comandos tiene registrados este servidor (utils/comandosServidor.js).
    comandosServidor: { hash: { type: String, default: null }, fecha: { type: Date, default: null }, n: { type: Number, default: 0 }, error: { type: String, default: null }, intento: { type: String, default: null } },
    // 1.34.0: canal «📖 Cómo funciona» que el bot escribe y pone al día solo (utils/guiaServidor.js).
    guiaCanal: { activo: { type: Boolean, default: false }, canalId: { type: String, default: null }, mensajeIds: { type: [String], default: [] }, hash: { type: String, default: null } },

    // --- PLAN / SUSCRIPCIÓN ---
    // `esPremium` se conserva como "tiene algún plan de pago activo" (lo leen muchas
    // funciones). `plan` añade el NIVEL concreto para gatear funciones por tramo.
    esPremium: { type: Boolean, default: false },
    plan: { type: String, enum: ['free', 'pro', 'agency'], default: 'free' },
    premiumHasta: { type: Date, default: null },          // fin del periodo pagado (null = de por vida)
    premiumCancelaAlFinal: { type: Boolean, default: false }, // suscripción cancelada: activa hasta que caduque
    stripeCustomerId: { type: String, default: null },    // cliente en Stripe (para renovar / portal)
    stripeSubscriptionId: { type: String, default: null }, // suscripción en Stripe (null si es pago único/lifetime)
    soporteCompradorId: { type: String, default: null },  // Discord ID de quien pagó (para el acceso al soporte prioritario)
    trialUsado: { type: Boolean, default: false },        // ya disfrutó la prueba gratuita de Pro
    iaUsos: { type: Number, default: 0 },                 // usos de IA consumidos en el mes en curso
    iaMesRef: { type: String, default: '' },              // 'YYYY-MM' del contador (se reinicia al cambiar de mes)

    // Briefing diario por IA (Pro): MD al dueño + canal opcional, a la hora fijada.
    resumenDiario: {
        activo: { type: Boolean, default: false },
        hora: { type: Number, default: 9 },               // hora UTC (0-23) del envío
        canalId: { type: String, default: null },         // canal opcional donde publicarlo además del MD
        destinatarioId: { type: String, default: null },  // usuario que recibe el MD (vacío = dueño del servidor)
        lastDia: { type: String, default: '' },           // 'YYYY-MM-DD' del último envío (anti-duplicado)
    },

    // Webhooks salientes (Pro): avisan a un endpoint externo (Slack, Discord,
    // n8n, propio) de eventos del servidor. Lógica en utils/webhooks.js.
    webhooksSalientes: {
        activo: { type: Boolean, default: false },
        url: { type: String, default: '' },               // endpoint https de destino
        secret: { type: String, default: '' },            // opcional: se envía como cabecera X-Sokyo-Secret
        eventos: {
            ticketNuevo: { type: Boolean, default: true },
            sancion: { type: Boolean, default: true },
            raid: { type: Boolean, default: true },
        },
    },

    // --- 1.9.0: más vida en el servidor ---
    // Tickets: antes de abrir uno, el bot busca la respuesta en las respuestas
    // automáticas (y, si se quiere, con la IA a partir de ellas) y pregunta
    // «¿esto resuelve tu duda?». Lógica en utils/ayudaPrevia.js.
    ayudaPrevia: {
        activo: { type: Boolean, default: false },
        usarIA: { type: Boolean, default: true },          // si no hay coincidencia exacta, que la IA responda con las respuestas automáticas
        resueltas: { type: Number, default: 0 },           // (interno) tickets que no hizo falta abrir
    },
    // Tickets por privado: escribir al bot por privado abre un ticket, y las
    // respuestas del staff le llegan por privado. Lógica en utils/ticketsPrivado.js.
    ticketsPrivado: {
        activo: { type: Boolean, default: false },
    },
    // Cumpleaños: felicitación el día del cumpleaños de cada miembro (el día y el
    // mes los guarda cada uno con /cumple o en «Mi cuenta»). Lógica en utils/cumpleanos.js.
    // Temporadas (1.10.0): ranking de XP que se reinicia cada mes (o semana) sin tocar
    // los niveles. Al cerrar, premios de oro al podio y rol de campeón al primero.
    // Lógica en utils/temporadas.js; la XP de temporada está en ActividadUsuario.xpTemporada.
    temporadas: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },             // dónde anunciar el podio
        duracion: { type: String, enum: ['mensual', 'semanal'], default: 'mensual' },
        oro: { type: [Number], default: [1000, 500, 250] },   // premio del 1.º, 2.º y 3.º
        rolCampeonId: { type: String, default: null },        // rol del ganador hasta la siguiente temporada
        numero: { type: Number, default: 0 },                 // (interno) temporada en curso
        inicio: { type: Date, default: null },
        fin: { type: Date, default: null },
        campeonId: { type: String, default: null },           // (interno) quien lleva el rol ahora
        excluirRoles: { type: [String], default: [] },        // quien tenga uno de estos roles no compite (p. ej. el staff)
        mencionar: { type: Boolean, default: true },          // mencionar al podio en el anuncio
        anunciarInicio: { type: Boolean, default: true },     // avisar en el canal cuando empieza una temporada
    },
    cumpleanos: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },
        rolId: { type: String, default: null },             // rol que se lleva durante su día (opcional)
        hora: { type: Number, default: 9 },                 // hora UTC (0-23) de la felicitación
        mensaje: { type: String, default: '🎂 Happy birthday {mention}! The whole **{server}** wishes you an amazing day' },
        oro: { type: Number, default: 0 },                  // regalo de oro (economía)
        xp: { type: Number, default: 0 },                   // regalo de XP (niveles)
        lastDia: { type: String, default: '' },             // (interno) 'YYYY-MM-DD' del último día felicitado
    },
    // Salón de la fama: los mensajes que llegan a X reacciones se copian a un canal.
    // Lógica en utils/salonFama.js.
    salonFama: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },
        emoji: { type: String, default: '⭐' },
        minimo: { type: Number, default: 3 },
        propios: { type: Boolean, default: false },         // ¿cuenta la estrella del propio autor?
        canalesExentos: { type: [String], default: [] },
    },
    // Buscar grupo (/grupo): busca gente para jugar; al llenarse, sala de voz para
    // el grupo. Lógica en utils/grupos.js.
    grupos: {
        activo: { type: Boolean, default: true },
        canalId: { type: String, default: null },           // si está, los grupos se publican ahí
        crearSala: { type: Boolean, default: true },        // sala de voz al llenarse
        categoriaId: { type: String, default: null },       // dónde crear las salas (vacío = junto al canal)
        horasCaducidad: { type: Number, default: 6 },       // el grupo se cierra solo pasado este tiempo
    },
    // Clanes: equipos que compiten cada semana por XP. Lógica en utils/clanes.js.
    clanes: {
        activo: { type: Boolean, default: false },
        maxMiembros: { type: Number, default: 10 },
        costeCrear: { type: Number, default: 0 },           // oro que cuesta fundar un clan
        canalId: { type: String, default: null },           // anuncio del ganador de la semana
        premioOro: { type: Number, default: 100 },          // para cada miembro del clan ganador
        premioXp: { type: Number, default: 0 },
        premioGuerra: { type: Number, default: 150 },       // 1.33.0: oro para cada miembro del clan que gana su guerra
        lastSemana: { type: String, default: '' },          // (interno) semana ISO ya cerrada
    },
    // Bromas de oro (1.14.0): los miembros pagan oro para gastarse bromas durante un
    // rato. Lógica en utils/bromas.js; el estado de cada broma, en models/Broma.js.
    bromas: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // dónde se anuncian (vacío = donde se usa el comando)
        tipos: {
            apodo: { activo: { type: Boolean, default: true }, precio: { type: Number, default: 300 } },
            payaso: { activo: { type: Boolean, default: true }, precio: { type: Number, default: 500 } },
            reaccion: { activo: { type: Boolean, default: true }, precio: { type: Number, default: 250 } },
            loro: { activo: { type: Boolean, default: true }, precio: { type: Number, default: 400 } },
        },
        rolPayasoId: { type: String, default: null },       // el rol «🤡 Payaso del día» (lo eliges tú)
        duracionMin: { type: Number, default: 60 },         // cuánto dura cada broma
        escudoPrecio: { type: Number, default: 400 },
        escudoHoras: { type: Number, default: 12 },
        esperaMin: { type: Number, default: 10 },           // entre dos bromas de la misma persona
        devolver: { type: Boolean, default: true },         // «Devolvérsela» pagando el doble
        inmunes: { type: [String], default: [] },           // roles a los que no se les puede gastar (p. ej. el staff)
    },
    // Casino de oro y cofres de mascotas (1.16.0). Lógica en utils/casino.js y utils/cofres.js.
    casino: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // solo se juega aquí (vacío = en cualquier canal)
        anunciosId: { type: String, default: null },        // grandes premios y cofres raros (vacío = donde se juega)
        apuestaMin: { type: Number, default: 10 },
        apuestaMax: { type: Number, default: 5000 },
        limiteDiario: { type: Number, default: 20000 },     // pérdida máxima por persona y día (0 = sin tope)
        juegos: {
            tragaperras: { type: Boolean, default: true },
            ruleta: { type: Boolean, default: true },
            blackjack: { type: Boolean, default: true },
            crash: { type: Boolean, default: true },
            minas: { type: Boolean, default: true },
            moneda: { type: Boolean, default: true },
            duelo: { type: Boolean, default: true },
            carrera: { type: Boolean, default: true },
            hilo: { type: Boolean, default: true },     // 1.25.0: mayor o menor
            rasca: { type: Boolean, default: true },    // 1.25.0: rasca y gana
            plinko: { type: Boolean, default: true },   // 1.32.0
            rueda: { type: Boolean, default: true },    // 1.32.0: rueda de la fortuna
            loteria: { type: Boolean, default: true },  // 1.32.0: lotería semanal
            dados: { type: Boolean, default: true },    // 1.33.0: sic bo
            baccarat: { type: Boolean, default: true }, // 1.33.0
            bingo: { type: Boolean, default: true },    // 1.33.0: bingo del canal
            poker: { type: Boolean, default: true },    // 1.33.0: Texas Hold'em
        },
        hilos: { type: Boolean, default: true },            // 1.34.0: las partidas para todo el canal, en un hilo propio
        cofres: { type: Boolean, default: true },           // cofres de mascotas con oro
        // Lobby (1.23.0, utils/casinoLobby.js): el mensaje fijo con el desplegable de juegos (interno).
        lobby: { canalId: { type: String, default: null }, mensajeId: { type: String, default: null }, fecha: { type: Date, default: null } },
    },
    // Compañeros (1.22.0): Pack anime (personajes de AniList; las fotos se cargan de AniList, no se guardan).
    compis: {
        anime: { type: Boolean, default: false },
        animeFuera: { type: [String], default: [] },   // series que no salen en los cofres de aquí
    },
    // Combates de compañeros (1.32.0, utils/combate.js y utils/jefe.js). Necesitan el casino activo.
    combate: {
        activo: { type: Boolean, default: true },
        canalId: { type: String, default: null },           // donde sale el jefe semanal (vacío = el del casino)
        jefe: { type: Boolean, default: true },             // jefe semanal del servidor
        apuestas: { type: Boolean, default: true },         // permitir apostar oro en los retos
        apuestaMax: { type: Number, default: 5000 },
    },
    // Tienda del servidor (2.0.0, utils/tiendaServidor.js): roles cosméticos que los admins ponen a la
    // venta por oro desde el panel. Nunca roles con permisos de staff (se comprueba al guardar y al comprar).
    // 2.5.8: colores de nombre gratis (utils/coloresNombre.js). Un mensaje con un botón por color: al pulsarlo,
    // tu nombre sale de ese color (un rol de color sin permisos que el bot crea y pone debajo del staff). Uno a la vez.
    coloresNombre: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },          // dónde se publica el mensaje con los botones
        rolRequeridoId: { type: String, default: null },   // opcional: solo quien tenga este rol (p. ej. boosters)
        titulo: { type: String, default: '', maxlength: 256 },
        descripcion: { type: String, default: '', maxlength: 1000 },
        colores: {
            type: [new mongoose.Schema({
                id: { type: String, required: true },          // corto y fijo (lo llevan los botones)
                nombre: { type: String, required: true, maxlength: 40 },
                hex: { type: String, required: true },          // #rrggbb
                rolId: { type: String, default: null },         // el rol que crea el bot al publicar
            }, { _id: false })],
            default: [],
        },
        sobrantes: { type: [String], default: [] },          // (interno) roles de colores quitados: se borran al publicar
        mensajeId: { type: String, default: null },         // (interno) mensaje publicado
        canalPublicadoId: { type: String, default: null },  // (interno) canal donde está ese mensaje
        hash: { type: String, default: null },              // (interno) lo que se publicó (para avisar de cambios sin publicar)
        fecha: { type: Date, default: null },               // (interno) cuándo se publicó
    },
    tienda: {
        activo: { type: Boolean, default: false },
        productos: {
            type: [new mongoose.Schema({
                id: { type: String, required: true },              // corto y fijo (lo llevan los botones)
                nombre: { type: String, required: true, maxlength: 60 },
                descripcion: { type: String, default: '', maxlength: 150 },
                emoji: { type: String, default: '🎁', maxlength: 16 },
                rolId: { type: String, required: true },
                horas: { type: Number, default: 0, min: 0, max: 2160 }, // 0 = para siempre
                precio: { type: Number, required: true, min: 1, max: 10000000 },
                stock: { type: Number, default: null, min: 0 },     // null = sin límite
                activo: { type: Boolean, default: true },
            }, { _id: false })],
            default: [],
        },
    },
    // Mascota del servidor (1.14.0). El estado de la mascota está en models/Mascota.js.
    mascota: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // donde vive: votación, avisos, saludos y combates
        horaSaludo: { type: Number, default: 10 },          // hora UTC del «buenos días»
        saludarNuevos: { type: Boolean, default: true },
        avisos: { type: Boolean, default: true },           // avisos de hambre, subidas de nivel y sustos
        rolCuidadorId: { type: String, default: null },     // rol para el «Cuidador del mes»
        eventos: { type: Boolean, default: true },          // sorpresas en el canal (tesoro, perdida, adivinanza)
        eventosPorDia: { type: Number, default: 2 },        // 1-4
    },
    // Liga Sokyo (1.14.0): clasificación mensual de servidores. Los puntos están en
    // models/LigaServidor.js; lógica en utils/liga.js.
    liga: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // anuncios: combates y cierre del mes
        combates: { type: Boolean, default: true },         // combate diario de la mascota
    },
    // Confesiones anónimas (/confesar), con revisión del staff opcional.
    // Lógica en utils/confesiones.js.
    confesiones: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },
        canalRevisionId: { type: String, default: null },   // si está, el staff aprueba cada una antes
        // Opcional: escribir en un canal cuenta como confesión (el bot borra el mensaje y
        // la publica anónima). /confesar sigue valiendo igual.
        escribirEnCanal: { type: Boolean, default: false },
        canalEscrituraId: { type: String, default: null },  // dónde se escribe (vacío = el de las confesiones)
        ultimoNumero: { type: Number, default: 0 },         // (interno) numeración de las confesiones
    },
    // Solicitudes (p. ej. entrar al staff): formularios con preguntas y revisión.
    // Lógica en utils/solicitudes.js.
    solicitudes: {
        activo: { type: Boolean, default: false },
        canalId: { type: String, default: null },           // donde se publica el mensaje con los botones
        canalRevisionId: { type: String, default: null },   // donde le llegan al staff
        titulo: { type: String, default: '📝 Applications' },
        descripcion: { type: String, default: 'Want to join the team? Pick a form below and answer a few questions.' },
        panelMensajeId: { type: String, default: null },    // (interno) el mensaje publicado
        formularios: {
            type: [{
                id: String,
                nombre: String,
                emoji: { type: String, default: '📝' },
                descripcion: { type: String, default: '' },
                preguntas: { type: [String], default: [] },   // como mucho 5 (lo que cabe en una ventana de Discord)
                rolId: { type: String, default: null },       // rol que se da al aceptar
                abierto: { type: Boolean, default: true },
                esperaDias: { type: Number, default: 7 },     // tras un rechazo, días hasta poder volver a pedirlo
                mensajeAceptado: { type: String, default: '' },
                _id: false,
            }],
            default: [],
        },
    },
    // Modo ausente (/ausente). Lógica en utils/ausente.js.
    ausente: {
        activo: { type: Boolean, default: true },
        cambiarApodo: { type: Boolean, default: false },    // poner «[Ausente]» delante del apodo
    },
    // Canales con contadores en el nombre («👥 Miembros: 1.234»). Discord solo deja
    // renombrar un canal 2 veces cada 10 minutos: se actualizan cada 10 minutos.
    // Lógica en utils/contadoresCanal.js.
    contadoresCanal: {
        type: [{
            canalId: String,
            tipo: { type: String, default: 'miembros' },
            plantilla: { type: String, default: '👥 Members: {n}' },
            _id: false,
        }],
        default: [],
    },

    // --- CRECIMIENTO: herramientas para que el servidor gane miembros ---
    // Lógica en utils/invitaciones.js, utils/bump.js, utils/paginaPublica.js y
    // utils/directos.js. Los textos por defecto están en inglés (como el resto del
    // modelo) y se adaptan al idioma del servidor (utils/textosPorDefecto.js).
    crecimiento: {
        // Seguimiento de invitaciones con recompensas. Una invitación cuenta cuando
        // el invitado sigue en el servidor pasadas `horasConfirmacion` horas; las
        // cuentas más nuevas que `diasCuentaMin` días no cuentan nunca.
        invitaciones: {
            activo: { type: Boolean, default: false },
            canalAvisosId: { type: String, default: null },   // aviso de "X ha entrado gracias a Y" (null = sin aviso)
            mensaje: { type: String, default: '📨 {mention} joined thanks to {inviter}, who now has **{invitesText}**.' },
            horasConfirmacion: { type: Number, default: 24 },
            diasCuentaMin: { type: Number, default: 7 },
            oroPorInvitacion: { type: Number, default: 50 },  // oro de la economía para quien invita
            xpPorInvitacion: { type: Number, default: 0 },    // XP del sistema de niveles (si está activo)
            recompensas: { type: [{ invitaciones: Number, rolId: String }], default: [] }, // roles por nº de invitaciones
        },
        // Recordatorio de bump de Disboard: avisa cuando se puede volver a hacer
        // /bump y premia a quien lo hace. Los campos de estado los gestiona el bot.
        bump: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },         // dónde avisar (null = donde se hizo el último bump)
            rolId: { type: String, default: null },           // rol al que mencionar en el aviso
            oroPorBump: { type: Number, default: 25 },
            mensajeRecordatorio: { type: String, default: '⏰ The server can be bumped again! Use `/bump` from DISBOARD and earn gold 🪙' },
            mensajeGracias: { type: String, default: '🙌 Thanks for the bump, {mention}! Next bump {next}.' },
            proximoBump: { type: Date, default: null },
            recordado: { type: Boolean, default: true },      // false = hay un aviso pendiente para proximoBump
            ultimoCanalId: { type: String, default: null },
            ultimoAvisoId: { type: String, default: null },   // mensaje de aviso (se borra al hacer el siguiente bump)
            ultimoBumpPor: { type: String, default: null },
            ultimoBumpFecha: { type: Date, default: null },
        },
        // Votos en top.gg (1.10.0): al votar por el bot, quien sea miembro de este
        // servidor recibe aquí un rol temporal, XP y un mensaje de gracias. El oro del
        // voto es global (economía) y lo da utils/votos.js. Lógica en utils/votos.js.
        votos: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },         // dónde dar las gracias (null = sin mensaje)
            rolId: { type: String, default: null },           // rol «Votante» durante `horasRol` horas
            horasRol: { type: Number, default: 12 },
            xp: { type: Number, default: 0 },                 // XP por voto (si los niveles están activos)
            mensaje: { type: String, default: '🗳️ Thanks for voting for Sokyo, {mention}! You got **{gold} gold**{extra}. You can vote again {next}.' },
            oroExtra: { type: Number, default: 0 },           // oro de más que da ESTE servidor (además del global)
            mencionar: { type: Boolean, default: true },      // mencionar a quien vota en el mensaje de gracias
        },
        // Red Sokyo (1.10.0): los servidores que la activan se promocionan entre sí. Cada
        // `cadaHoras` el bot publica en `canalId` otro servidor de la red (y el tuyo sale en
        // los de los demás). Solo entran servidores con página pública en el directorio.
        // Lógica en utils/redSokyo.js.
        red: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            cadaHoras: { type: Number, default: 24 },
            mismoIdioma: { type: Boolean, default: true },    // solo servidores en tu idioma
            ultimaPublicacion: { type: Date, default: null },
            mostrado: { type: Number, default: 0 },           // veces que ESTE servidor ha salido en otros
            vistos: { type: [String], default: [] },          // últimos servidores publicados aquí (no repetir)
            bloqueados: { type: [String], default: [] },      // servidores que no se publican aquí (ni este en ellos)
            minMiembros: { type: Number, default: 0 },        // solo publicar servidores con al menos X miembros
            etiquetas: { type: [String], default: [] },       // solo servidores con alguno de estos temas (vacío = todos)
        },
        pagina: {
            activo: { type: Boolean, default: false },
            slug: { type: String, default: null },
            descripcion: { type: String, default: '' },
            etiquetas: { type: [String], default: [] },
            listado: { type: Boolean, default: true },        // aparecer en el directorio
            mostrarRanking: { type: Boolean, default: false }, // top de niveles (nombres de miembros)
            mostrarEventos: { type: Boolean, default: true },
            mostrarVitrina: { type: Boolean, default: true },   // 1.33.0: vitrina de compañeros, coleccionistas y clanes
            canalInvitacionId: { type: String, default: null }, // canal de la invitación que crea el bot
            invitacionCodigo: { type: String, default: null },
            visitas: { type: Number, default: 0 },
        },
        // Avisos de directos de Twitch y de vídeos/directos de YouTube. Las fuentes
        // viven en su propia colección (models/FuenteDirecto.js).
        directos: {
            activo: { type: Boolean, default: false },
            canalId: { type: String, default: null },
            rolId: { type: String, default: null },
            mensaje: { type: String, default: '🔴 **{streamer}** is live!' },
            mensajeVideo: { type: String, default: '📺 **{streamer}** just posted on YouTube!' },
            mensajePost: { type: String, default: '📰 New post from **{streamer}**' },   // Reddit y webs con RSS
            incluirShorts: { type: Boolean, default: false },
        },
    },
});

// Cada página pública tiene una dirección única. Los null (sin página) no cuentan.
ServidorConfigSchema.index(
    { 'crecimiento.pagina.slug': 1 },
    { unique: true, partialFilterExpression: { 'crecimiento.pagina.slug': { $type: 'string' } } },
);

// Invalida el caché en memoria (utils/config.js) cada vez que se guarda la
// configuración, para que los cambios del panel se apliquen sin esperar al TTL.
// Require perezoso dentro del hook para evitar el ciclo de dependencias
// (config.js -> este modelo -> config.js).
// Escrituras del propio bot sobre su estado (comandos registrados, ids de la guía): no cambian qué hay encendido, así
// que no hace falta volver a registrar comandos ni rehacer la guía (si no, un fallo al registrar se reintentaba sin fin).
const SOLO_ESTADO = /^(comandosServidor|guiaCanal\.(mensajeIds|hash))(\.|$)/;
function soloEstado(update) {
    if (!update || typeof update !== 'object') return false;
    const claves = Object.entries(update).flatMap(([k, v]) => (k.startsWith('$') && v && typeof v === 'object' ? Object.keys(v) : [k]));
    return claves.length > 0 && claves.every((k) => SOLO_ESTADO.test(k));
}
function _invalidarCache(guildId, { interno = false } = {}) {
    try {
        require('../utils/config.js').invalidateConfig(guildId);
    } catch (_) { /* el caché se refrescará por TTL de todas formas */ }
    // 1.34.0: lo que depende de los módulos activos se pone al día solo (comandos del servidor y guía automática).
    if (guildId && typeof guildId === 'string' && !interno) {
        try { require('../utils/comandosServidor.js').programar(guildId); } catch (_) { /* nada */ }
        try { require('../utils/guiaServidor.js').programar(guildId); } catch (_) { /* nada */ }
    }
}

ServidorConfigSchema.post('save', function () {
    _invalidarCache(this.guildId);
});

// En las actualizaciones por query el guildId va en el filtro. Si no hay uno
// concreto (p. ej. una actualización masiva), limpiamos todo el caché.
['findOneAndUpdate', 'updateOne', 'updateMany', 'findOneAndDelete'].forEach((op) => {
    ServidorConfigSchema.post(op, function () {
        const filtro = (typeof this.getFilter === 'function' && this.getFilter()) || {};
        _invalidarCache(filtro.guildId, { interno: soloEstado(typeof this.getUpdate === 'function' && this.getUpdate()) });
    });
});

module.exports = mongoose.model('ServidorConfig', ServidorConfigSchema);