# Secciones que puntúa Calidad

Agrupadas cuando son lo mismo. Cada una dice qué la forma (Discord, panel, archivos principales).
Los ids (`D…` Discord, `P…` panel, `W…` web, `T…` transversales) son fijos: no se renumeran.

## Discord (módulos de `utils/catalogo.js`)

| Id | Sección | Qué la forma |
|---|---|---|
| D01 | Casino | `/casino` · `utils/casino.js`, `casinoNucleo.js`, `casinoExtra.js`, `casinoLobby.js`, `casinoAyuda.js`, `casinoArte.js`, `poker*.js`, `slash/casino.js` · panel `com-casino` (`CasinoView.jsx`) |
| D02 | Cofres y compañeros | `/jugar cofre`, `/mascotas ver` (compi), granja, casa, guardería, expedición · `cofres*.js`, `compis*.js`, `sprites.js`, `granja*.js`, `casa*.js`, `guarderia.js`, `expedicionGrupo.js` · panel `com-compis` (`CompisView.jsx`) |
| D03 | Cartas y mercado | `/jugar carta`, `/jugar mercado` · `cartas*.js`, `mercado.js` |
| D04 | Combates (PvP, torre, jefe) | `/jugar combate` · `combate*.js`, `jefe.js` · tarjeta en `com-casino` |
| D05 | Pase, logros y /empezar | `/jugar pase`, `/empezar` · `pase*.js`, `empezar.js`, `progreso.js` |
| D06 | Oro, diario, votos y tienda | `/diario`, `/votar`, `/tienda`, ricos · `economia.js`, `votos.js`, `tiendaServidor.js` · panel `com-tienda`, `com-economia`, `crec-votos` |
| D07 | Mascota del servidor | `/comunidad mascota` · `mascota*.js`, `tarjetaMascota.js` · panel `com-mascota` |
| D08 | Liga Sokyo | `/comunidad liga` · `liga.js`, `ligaArte.js` · panel `crec-liga` |
| D09 | Clanes y guerra de clanes | `/clan` · `clanes.js`, `guerraClanes.js` · panel `com-clanes` |
| D10 | Bromas | `/comunidad broma` · `bromas.js` · panel `com-bromas` |
| D11 | Temporadas | `/comunidad temporada` · `temporadas.js` · panel `com-temporadas` |
| D12 | Niveles | `/nivel`, `/ranking`, `/xp` · `niveles.js`, `rankCard.js`, `catalogoTarjetas.js` · panel `config-niveles` |
| D13 | Buscar grupo | `/grupo` · `grupos.js` · panel `com-grupos` |
| D14 | Cumpleaños | `/cumple` · `cumpleanos.js` · panel `com-cumpleanos` |
| D15 | Confesiones | `/confesar` · `confesiones.js` · panel `com-confesiones` |
| D16 | Ausente y traducir | `/ausente`, clic derecho Traducir · `ausente.js`, `traducir.js` · panel `prod-ausente` |
| D17 | Música y voz temporal | `/play`… · `musica*.js`, `cuentaYoutube.js`, `scripts/lavalink.js` · panel `musica`, `voz-temporal` |
| D18 | Invitaciones | `/invitaciones` · `invitaciones.js` · panel `crec-invitaciones` |
| D19 | Referidos | `/referidos` · `referidos.js` (sin sección de panel) |
| D20 | Moderación | `/ban /kick /aislar /avisar /sancionar /historial`, clic derecho · `moderationManager.js` · panel `mod-miembros`, `mod-centro`, `mod-registro`, `mod-tipos` |
| D21 | Reportes | `/reportar`, clic derecho · `reportes*.js` · panel `mod-reportes` |
| D22 | Tickets | panel de tickets, `/usuario`, clic derecho · `panelTickets.js`, `avisosTicket.js`, `ticketsPrivado.js`, `ayudaPrevia.js` · panel `tickets-gestion`, `tickets-usuarios`, `tickets-config` |
| D23 | Herramientas del staff | `/configurar`, `/setup-rapido`, `/sistema`, `/rol`, `/emoji`, `/idioma`, `/ping`, `/actividad` · `configurar.js`, `setupRapido.js` |
| D24 | Básicos | `/menu`, `/ayuda`, `/cuenta`, `/preferencias`, `/recordar`, `/invitar`, `/premium` · `menu.js`, `navegacion.js`, `ventana.js`, `invitar.js` |

## Panel de admin (`navConfig.js`)

| Id | Sección | Qué la forma |
|---|---|---|
| P01 | Inicio y Centro de funciones | `Inicio`, `AsistenteInicio.jsx`, `InstalacionGuiada.jsx`, `FuncionesView.jsx`, `AvisoApagado.jsx` |
| P02 | Automod | `mod-automod` |
| P03 | Verificación | `seg-verificacion` (`VerificacionView.jsx`, `OpcionesEntrada.jsx`, `PreguntasEntrada.jsx`, `AprobacionEntrada.jsx`, `CierreServidor.jsx`) · `puertaEntrada.js`, `verificacion.js`, `embudo.js` |
| P04 | Bienvenidas y autorol | `prod-bienvenidas`, `roles-autorol` · `bienvenida.js` |
| P05 | Roles | `roles-gestion` |
| P06 | Paneles de roles | `roles-paneles` |
| P07 | Colores de nombre | `roles-colores` · `coloresNombre.js` |
| P08 | Mi cuenta de los miembros (mensaje) | `com-micuenta` · `cuenta.js` |
| P09 | Sorteos, eventos y encuestas | `com-sorteos`, `com-eventos`, `com-encuestas` · `eventosDiscord.js` |
| P10 | Sugerencias | `com-sugerencias` |
| P11 | Presentaciones | `com-presentaciones` |
| P12 | Solicitudes al staff | `com-solicitudes` · `solicitudes.js` |
| P13 | Dinámicas | `com-dinamicas` |
| P14 | Salón de la fama | `com-salon` · `salonFama.js` |
| P15 | Bump | `crec-bump` · `bump.js` |
| P16 | Página pública | `crec-pagina` · `paginaPublica.js` |
| P17 | Avisos de directos | `crec-directos` · `directos.js`, `redSegura.js` |
| P18 | Contadores en canales | `crec-contadores` · `contadoresCanal.js` |
| P19 | Red Sokyo | `crec-red` · `redSokyo.js` |
| P20 | Anuncios programados y creador de mensajes | `prod-anuncios`, `prod-embeds` |
| P21 | Auto-respuestas y mensajes fijos | `prod-autorespuestas`, `prod-fijos` · `mensajesFijos.js` |
| P22 | Analítica y resumen diario (Pro) | `datos-analitica`, `datos-resumen` · `resumenDiario.js` |
| P23 | Uso de funciones y actividad del staff | `datos-uso`, `datos-staff` · `uso.js`, `actividadStaff.js` |
| P24 | Registro (logs) | `logs-todos` · `imagenesBorradas.js` |
| P25 | Diagnóstico | `config-diagnostico` · `diagnostico.js` |
| P26 | Canales y categorías | `config-canales` · `api/routes/canales.js` |
| P27 | Emojis y stickers | `config-expresiones` |
| P28 | Acceso al panel | `config-acceso` (`QuienAccede.jsx`, `AccesosPersona.jsx`) · `accesoPanel.js` |
| P29 | Perfil del bot | `config-perfil-bot` · `perfilBot.js` |
| P30 | Textos, prefijo e idioma | `config-textos` |
| P31 | Historial de cambios | `config-cambios` · `historialCambios.js` |
| P32 | Copia de seguridad | `seg-backup` |
| P33 | Plan y premium | `cuenta-plan` · `billing.js` |
| P34 | App móvil | `config-app`, `app-android/`, `/descargas/sokyo-panel.apk` |
| P35 | Propietario | `owner-subs`, `owner-soporte`, `owner-entrada` |
| P36 | Estructura del panel | menú, buscador Ctrl+K, cabecera, «En esta sección», autoguardado, deshacer, preferencias, campana, temas, modo ligero |

## Web pública

| Id | Sección | Qué la forma |
|---|---|---|
| W01 | Landing | `/` · `components/landing/` |
| W02 | Mi cuenta | `/cuenta` · `Portal.jsx`, `components/portal/` |
| W03 | Servidores y página pública | `/servidores`, `/s/<slug>` · `utils/paginaPublica.js` |
| W04 | Estado y novedades | `/estado`, `/novedades` · `utils/paginasEstado.js`, `novedades.js` |
| W05 | Ayuda web | `/ayuda`, `/ayuda/:id` · `utils/ayudaWeb.js` |

## Transversales

| Id | Sección | Qué mira |
|---|---|---|
| T01 | Primera experiencia | invitar el bot, mensaje de entrada, configurar en 1 minuto (`onboarding.js`, `setupRapido.js`, `InstalacionGuiada.jsx`) |
| T02 | Comandos y ayuda | catálogo, puertas, `/ayuda`, fila ❔, guía del canal, nombres es/en |
| T03 | Textos e idiomas | mismas claves es/en, nada en el idioma equivocado, tono sencillo |
| T04 | Rendimiento | Lighthouse móvil, tamaño de descargas, carga en la Pi |
| T05 | Seguridad y trampas | áreas por ruta, permisos, oro, carreras (dos clics), límites de Discord |
