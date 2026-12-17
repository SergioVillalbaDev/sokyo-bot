# Decisiones y notas del agente de calidad — notas de la vuelta 2 (versión 2.7.11)

## 1. Promesas comprobadas
Revisado: landing (`locales/{es,en}.js`), planes del panel (`{es,en}.panel.js`), `COBRO.md`, `README.md`, `/ayuda`
(`utils/catalogo.js`, se genera de lo que existe), bienvenida (`utils/onboarding.js`) y avisos de comandos.

**Falsas o engañosas (corregidas en 2.6.8):**
- Plan Agencia «Pro activo en varios servidores» / «Para quien gestiona varios servidores»: **no existe**
  (`esAgency()` no se usa en ningún sitio; cada pago activa un solo servidor). Agencia hoy = Pro + 1.500 usos de IA.
  → Texto cambiado a lo real: «Diez veces más usos de la IA (1.500 al mes)», «Te ayudamos a dejarlo configurado».
- Landing, tarjeta Moderación: «moderación con IA» salía como si fuera gratis → «con Pro».
- Landing, tarjeta Música: «con cola y filtros» → filtros solo en Pro, aclarado.
- `/filtro`: «Pro añade filtros, ecualizador y más» → no hay ecualizador; ahora «filtros de sonido y el modo 24/7».

**Comprobadas y ciertas:** 57 mascotas (`COMPANEROS`), 643 cartas (`ANIME`), 17 juegos de casino, 7 días de Pro al
entrar (`guildCreate`), 11 temas, 69 secciones (>40), tienda 3/25, compis propios 5/100, paneles/FAQ/anuncios
limitados en Free (`utils/limites.js`), parte diario y transcripción HTML solo Pro, marca blanca (`utils/marca.js`),
Spotify (modo espejo de YouTube), 24/7, avisos de directos, liga, clanes con guerra, roles temporales y por reacción,
copia de seguridad, Mi cuenta, app Android.

**«Tokens con IA»: Apagada de momento (decisión del dueño, v2.7.9).** Eran los «usos de IA» por servidor y mes
(`utils/billing.js` `CUOTA_IA`, Claude en `utils/ia.js`). El código sigue dormido: se enciende con `IA_ACTIVA=1` en el
`.env` de la Pi (más `ANTHROPIC_API_KEY`). Mientras esté apagada no hay botones, cuotas ni textos de IA en bot, panel,
landing, `/premium`, términos ni kit de publicidad, y Pro se vende por marca blanca, música 24/7, estadísticas, parte
diario, transcripciones, tienda de 25 y compis propios.

## 2. Qué se queda y qué se va

Criterio: lo que vende a un admin (tickets, moderación, panel, crecimiento) es el núcleo; los juegos son lo que hace
volver a los miembros y lo que diferencia a Sokyo de MEE6/Ticket Tool. **No se quita ningún sistema entero**: los
que tienen datos de jugadores (casa, guardería, mascota del servidor) borrarían progreso y apenas ahorran
mantenimiento (cada uno es opcional y se apaga con su comando). El problema real es de nombres y de demasiadas
puertas de entrada, no de sobra.

| Función | Decisión | Motivo |
|---|---|---|
| Tickets (+ IA, por privado, ayuda previa) | Se queda | Núcleo de venta, muy completo |
| Moderación, sanciones, registro | Se queda | Núcleo |
| Automod + anti-raid | Se queda | Núcleo; la moderación con IA queda dormida (ver fila de IA) |
| Verificación, captcha, cierre, aprobación | Se queda | Núcleo de entrada |
| Bienvenidas, autorol, paneles de roles, colores | Se queda | Básico que todos piden |
| Reportes, solicitudes, sugerencias, encuestas | Se queda | Útil para staff |
| Anuncios, embeds, mensajes fijos, auto-respuestas | Se queda | Útil; solapan algo entre sí → mejorar |
| Registros, analítica, parte diario, uso de funciones | Se queda | Argumento Pro |
| Copia de seguridad | Se queda | Argumento Pro |
| Panel web + Acceso por roles + app Android | Se queda | Lo que más vende |
| Mi cuenta (portal de miembros) | Se queda | Diferenciador |
| Actividad de Discord (`/actividad`) | Se queda, congelada | Repite /menu y Mi cuenta; no se anuncia; no invertir más |
| Invitaciones, bump, página pública, directorio, Red Sokyo | Se queda | Crecimiento, vende |
| Directos, contadores, sorteos, votos | Se queda | Habituales en bots de pago |
| Liga Sokyo | Se queda | Crecimiento entre servidores |
| Recomendar Sokyo (referidos) | Se queda | Crecimiento del propio bot |
| Niveles y tarjetas | Se queda | Básico que todos piden |
| Cumpleaños, grupos, clanes, salón de la fama, eventos, temporadas, voz temporal, presentaciones | Se queda | Comunidad; opcionales |
| Confesiones | Se queda | Popular; con revisión del staff |
| Bromas de oro | Se queda (apagada de serie) | Divertido pero puede molestar; que el admin decida |
| Ausente, traducir, recordatorios | Se queda | Pequeñas y útiles |
| Música (+24/7 y filtros Pro) | Se queda | Muy pedida; frágil por YouTube |
| Oro, diario, tienda del servidor | Se queda | Base de todos los juegos |
| Casino + cofres | Se queda | Engancha; RTP controlado |
| Mascotas de los miembros (compis) + granja + expediciones | Se queda | Núcleo del juego (57 con arte propio) |
| Casa y guardería de las mascotas | Se queda → mejorar | Piezas pequeñas dentro del mismo bucle; no duplican, pero suman pantallas |
| Cartas de anime + mercado | Se queda | Coleccionismo; potencian a las mascotas (no es un sistema aparte) |
| Combates, torre, jefe semanal | Se queda | Uso de las cartas y mascotas |
| Pase y perfil | Se queda | Retención |
| Mascota del servidor (`/comunidad mascota`) | Se queda → mejorar | Distinta de las de los miembros (es de todos y suma a la Liga); el problema es el nombre |
| Plan Agencia | Se queda, a revisar | Hoy solo es Pro + IA + trato humano: flojo para 25 € (agente 7) |

**Se va:** nada entero. Se van las promesas falsas de arriba.

## 3. Notas — vuelta 2 del bucle (versión 2.7.11)
I = intuitiva · C = completa · F = fácil de usar · M = marketing/interfaz. Nota = media redondeada. «Antes» = nota de la vuelta 1.
Criterio exigente: usuario medio que solo sabe Discord y admin que compara con MEE6. Fuentes: informe del probador (todo en
verde, 1313 tests, 0 fallos), informe del novato (5/10) y lo hecho en 2A/2B. Del novato solo cuento lo que es real: «…» al
principio, «VENTANA», `||…||`, `<t:…:R>`, «hilo» sin enlace y el comando en inglés son cosas del simulador o de Discord (la
transcripción no pinta ventanas, fechas ni hilos; `utils/hilos.js` crea el hilo de verdad). Sí es real: la torre deja un combate
abierto sin salida (`/games fight tower` → `practice` dice «Ya estás en un combate»), el perfil de combate vacío, el mazo a mano,
guardería vs `/mascotas menu`, y los callejones de cartas.

### Vuelta 3: qué hacer (por impacto; se repite el bucle hasta que todo sea ≥ 8)

**Paquete A — Bot en Discord** (sube combates, cartas, casa/guardería/granja, pase, casino, mascotas, música, bromas)
1. **Combate bloqueado (`utils/combate.js`, `slash/jugar*`)**: `/jugar combate torre` deja el combate «ocupado» sin pantalla ni botón;
   mostrar siempre el combate con «⚔️ Pelear» y «🏳️ Abandonar», y que el mensaje «Ya estás en un combate» lleve el botón «Abandonar».
   Una frase al abrir la torre («sube pisos peleando con tu mazo; 5 intentos al día»).
2. **Mazo sin teclear**: `/jugar combate mazo` con desplegables de TUS cartas en vez de `carta1:…carta2:…`. **Perfil de combate** vacío:
   mostrar rango, victorias y un botón «Practicar» (hoy sale solo el título).
3. **Granja y guardería (`utils/granja*.js`, `utils/guarderia.js`)**: la granja explica en una frase qué hace («tu mascota produce oro; pulsa
   Recoger cada X horas») y el botón no cambia de nombre sin oro; la guardería reduce el muro de texto a 3 pasos y se pone de acuerdo con
   `/mascotas menu` (hoy uno pide 2 mascotas nivel 10, el otro una).
4. **Cartas: callejones**: «No tienes esa carta» / «Esa carta no existe» (`ver`, `regalar`, `fusionar`) con la salida («Consíguelas con
   `/jugar carta abrir`») y qué es «fusionar»; mercado vacío con «cómo vender» y botón; un solo nombre (Álbum/Colección).
5. **Cofres y sobres**: avisar «toca el spoiler para ver» en los premios tapados (`||…||`); `/jugar cofre probabilidades` en 3 líneas con
   «ver todo» aparte.
6. **Casino en grupo**: que la respuesta («la partida está en el hilo») lleve botón «Ir a la partida» con enlace al hilo
   (`utils/hilos.js`); marcar «⭐ FÁCIL» en el desplegable del menú del casino (la ayuda lo nombra y no se ve).
7. **Pase y perfil**: el pase vacío dice qué da subir de nivel y cuánto falta; no llamar «temporada» a la del pase y a la de Comunidad;
   perfil con tarjeta de imagen.
8. **Mascotas**: explicar ⚡ y «huevo/brillante» al verlos; un solo nombre para «Equipado / Llevar conmigo / Va contigo».
9. **Música**: `/filtro`, `/sonando` sin nada tocando dicen «empieza con `/play`»; `/pause` ≠ `/casino pausa` (renombrar el del casino).
10. **Bromas**: «esa broma no está disponible» dice por qué y qué hay; `/comunidad broma optout` explicado en una línea.
11. **Retirar de verdad `slash/actividad.js`** (sigue registrado y responde «Necesitas permiso…»): borrarlo y su entrada en
    `utils/catalogo.js`/`deploy-commands`; el test de puente debe seguir en verde.
12. **Menciones clicables** `</comando:id>` en vez de `/comando` escrito (Discord las traduce a cada idioma; evita «¿cuál es el nombre?»);
    `/cuenta` sin título; `/premium` para miembros: una línea «esto es para administradores».

**Paquete B — Panel web** (sube reportes, sorteos/contadores, comunidad, bromas, casino/mascotas en panel)
1. **20 estados vacíos sin botón** (`<Vacio accion=…>`): primero los de configuración — `TiendaView:64,126`, `ClanesView:77`,
   `ContadoresView:86`, `SalonFamaView:73`, `SolicitudesView:208`, `AusenteView:68`, `CrecVotosView:97`, `MensajesFijosView:74`,
   `ConfesionesView:119`, `GruposView:103`, `CumpleanosView:80`, `ColoresNombreView:106`, `TemporadasView:99`, `BromasView:143`,
   `MascotaView:118`; los de ranking/historial (Casino:220,235, Bromas:166,181, Liga:128,152, Mascota:242,419) solo con un texto de
   «aparecerá cuando…».
2. **«Sancionar» y «Reportar mensaje»** (chips 🖱️ de `mod-miembros` y `mod-reportes`): al pulsar, aviso «Se usa con clic derecho
   sobre el mensaje/miembro en Discord → Apps → …»; igual con el chip «📋 Preguntas sueltas» (Preséntate): que se note el activo.
3. **Reportes/solicitudes/sugerencias/encuestas**: un ejemplo listo y captura en la landing; la petición `/api/owner/servidores` no se
   lanza si no eres propietario.
4. **Sorteos/contadores/directos**: confirmación visible al pulsar «Twitch/Duración»; contadores con plantilla de un clic.
5. **Comunidad**: agrupar en «hacer comunidad» con ejemplo en cada sección; reglas de protección visibles al activar bromas (con aviso
   al equipo).
6. **Casino/Mascotas en el panel**: explicar qué ve el miembro (ejemplo en el panel de casino y de tienda con productos de muestra).
7. **Pruebas del simulador**: añadir crear/guardar/restaurar «Crear mensaje», plantillas y copias a la API (hoy solo se abre la sección).

| Función | Antes | Nueva | I | C | F | M | Plan | Qué falta (por impacto) |
|---|---|---|---|---|---|---|---|---|
| Panel web (general) | 7 | **8** | 7 | 9 | 7 | 8 | Gratis | «¿Qué quieres hacer?» y menú por objetivos ya están. Falta: buscador fijo en móvil; ocultar secciones sin usar (opcional). |
| Tickets | 8 | **8** | 8 | 9 | 8 | 8 | Gratis (IA y HTML Pro) | Asistente de alta en 3 pasos (`views/TicketsView`); demo con ticket de ejemplo. (opcional) |
| Moderación y sanciones | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | Captura en la landing; «deshacer» en el registro. «Sancionar» sin efecto (B2). (opcional) |
| Automod + anti-raid | 7 | **8** | 8 | 8 | 8 | 8 | Gratis | Ejemplos y vista previa hechos. (opcional) plantillas suave/normal/estricto de un clic. |
| IA | — | **—** | — | — | — | — | Apagada de momento | Código dormido (`IA_ACTIVA`). No cuenta en la media. |
| Verificación y entrada | 7 | **8** | 8 | 9 | 7 | 8 | Gratis | Vista previa y 3 plantillas hechas. (opcional) selector único «¿cómo entra la gente?». |
| Bienvenidas | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | Galería de plantillas visuales. (opcional) |
| Roles (paneles, autorol, colores, temporales) | 8 | **8** | 7 | 9 | 7 | 7 | Gratis (límites) | Colores vacío sin botón (B1); vista previa del panel antes de publicar. (opcional) |
| Reportes / solicitudes / sugerencias / encuestas | 7 | **7** | 7 | 8 | 7 | 6 | Gratis | B1 (solicitudes vacío) · B2 («Reportar mensaje» sin efecto) · B3 (ejemplo + captura landing). |
| Anuncios, embeds, fijos, auto-respuestas («Crear mensaje») | 7 | **8** | 8 | 9 | 7 | 7 | Gratis (límites) | «Crear mensaje» hecho; fijos con vacío sin botón (B1); auto-respuesta real sin probar en el simulador (B7). |
| Registros, analítica, parte diario | 7 | **8** | 8 | 8 | 7 | 8 | Pro (registros Gratis) | Cifras comparadas hechas. (opcional) botón «ver ejemplo» del parte diario antes de pagar. |
| Copia de seguridad | 7 | **8** | 8 | 8 | 8 | 7 | Pro | Automática semanal y restaurar por partes hechos. (opcional) captura en la landing; probar restaurar por API (B7). |
| Mi cuenta (miembros) | 8 | **8** | 8 | 8 | 8 | 9 | Gratis | Mascotas y cartas dentro de Mi cuenta. (opcional) |
| App Android | 8 | **8** | 8 | 7 | 8 | 7 | Gratis | Aclarar iPhone = «añadir a inicio». (opcional) |
| Actividad de Discord | 6 | **retirada** | — | — | — | — | — | Quitada del producto; falta borrar `slash/actividad.js` (A11). No cuenta. |
| Invitaciones | 8 | **8** | 8 | 9 | 7 | 8 | Gratis | Ranking de invitadores en Mi cuenta. (opcional) |
| Bump, página pública, directorio, Red | 8 | **8** | 7 | 8 | 7 | 8 | Gratis | `/s/<slug>` más vistosa; comprobar que `/servidores` se rellena. (opcional) |
| Directos, contadores, sorteos, votos | 7 | **7** | 7 | 8 | 7 | 7 | Gratis | B1 (contadores y votos vacíos) · B4 (Twitch/Duración sin confirmación, plantilla de contadores). Sorteos ya tiene plantillas y «cómo participar». |
| Liga Sokyo | 7 | **8** | 8 | 7 | 8 | 7 | Gratis | «Cómo funciona» en 4 pasos y ejemplo hechos; vacíos de ranking sin texto (B1). |
| Referidos | 7 | **8** | 8 | 7 | 8 | 7 | Gratis | En Discord: aclarar a quién van los días de Pro (al servidor, no al miembro) en la primera línea (A12). |
| Niveles y tarjetas | 8 | **8** | 8 | 9 | 8 | 8 | Gratis (animadas Pro) | `/nivel` solo con botones en la transcripción (es imagen en Discord). Galería en landing. (opcional) |
| Comunidad (cumpleaños, grupos, clanes, salón, eventos, temporadas, voz temporal, presentaciones) | 7 | **7** | 7 | 8 | 7 | 6 | Gratis | B1 (clanes, salón, grupos, cumpleaños, temporadas vacíos) · B5 (agrupar + ejemplos) · «XP» y «unirme» sin explicar en clanes · dos «temporadas» con el mismo nombre (A7). |
| Confesiones | 7 | **8** | 8 | 8 | 8 | 6 | Gratis | Botón 🚩 hecho; vacío sin botón (B1); captura para marketing. |
| Bromas de oro | 7 | **7** | 7 | 7 | 7 | 6 | Gratis (apagada de serie) | A10 (mensajes que no explican) · B5 (reglas de protección visibles) · B1 (3 vacíos). |
| Ausente, traducir, recordatorios | 7 | **8** | 8 | 7 | 8 | 6 | Gratis | Ejemplos en `/ayuda` hechos; vacío de Ausente sin botón (B1). |
| Música | 8 | **7** | 7 | 8 | 7 | 7 | Gratis (24/7 y filtros Pro) | A9 (`/filtro`, `/sonando` sin pista de cómo empezar; `/pause` repetido). Sonido no verificable desde la nube. |
| Oro, diario, tienda del servidor | 8 | **8** | 8 | 8 | 8 | 7 | Gratis (tienda 3/25) | Tienda vacía sin botón (B1); imágenes de producto. `/diario` es lo mejor valorado por el novato (7). |
| Casino + cofres | 8 | **7** | 7 | 9 | 6 | 8 | Gratis | A6 (hilo sin enlace, «FÁCIL ⭐» invisible) · A5 (spoilers sin «toca para ver», probabilidades ilegibles) · B1/B6. |
| Mascotas de los miembros (compis, expediciones) | 8 | **7** | 7 | 9 | 6 | 8 | Gratis (propias 5/100) | A8 (⚡, «huevo/brillante», tres nombres de «lo que llevo») · tutorial del primer cofre ya existe. |
| Granja, casa y guardería | 6 | **5** | 5 | 7 | 4 | 6 | Gratis | A3 (granja vacía sin explicación, guardería muro de texto y contradictoria con `/mascotas menu`). Casa sí se entiende bien (novato). |
| Cartas + mercado | 7 | **6** | 6 | 9 | 5 | 7 | Gratis | A4 (callejones «No tienes esa carta»/«no existe», mercado vacío sin guía, Álbum/Colección). La guía de 3 pasos es buena. |
| Combates, torre, jefe | 7 | **5** | 5 | 8 | 4 | 6 | Gratis | A1 (torre deja combate bloqueado sin salir) · A2 (mazo a mano, perfil vacío) · tutorial guiado del primer combate. Lo más bloqueante. |
| Pase y perfil | 7 | **6** | 6 | 7 | 6 | 6 | Gratis | A7 (pase vacío sin explicar, dos «temporadas», perfil sin tarjeta). |
| Guardiana del servidor | 7 | **8** | 7 | 8 | 8 | 8 | Gratis | «Ir a votar» y landing con el nombre nuevo hechos. |
| Inicio: /menu, /empezar, /ayuda | 7 | **8** | 8 | 8 | 8 | 7 | Gratis | `/menu` única puerta con guía de 3 pasos hecha. A12 (menciones clicables, `/cuenta` sin título). |
| Planes y cobro (Stripe) | 8 | **8** | 8 | 8 | 8 | 7 | – | Dueño: Stripe en real y precios de Pro. `/premium` para miembros (A12). (opcional) |

**Nota media: 7,5** (antes 7,3; 34 funciones puntuadas, sin IA ni Actividad; 23 con 8 o más).
Por debajo de 8 (11): reportes/solicitudes 7, directos/contadores/sorteos 7, comunidad 7, bromas 7, música 7, casino + cofres 7,
mascotas 7, cartas 6, pase y perfil 6, granja/casa/guardería 5, combates 5.
(El novato sube a 5/10 solo por sus zonas de juego: el 3/10 de combate, granja y pase pesa más que las mejoras de admin.)

**Orden de ataque (vuelta 3):** A1-A2 (combates) → A3 (granja/guardería) → A4-A5 (cartas y cofres) → A6-A7-A8 (casino, pase,
mascotas) → B1-B2 (vacíos y chips sin efecto, sube 6 funciones del panel) → A9-A12 y B3-B7.

## 4. Pendientes para los siguientes agentes
- **Dueño:** confirmar `ANTHROPIC_API_KEY` en la Pi (si no, quitar la IA de landing y planes). Confirmar si Stripe
  está activo (`pagosActivos`): si no, los planes de pago no se pueden comprar.
- **Intuición (6):** nombres de mascotas: «Mascota del servidor» vs «mascotas de los miembros» vs «compi/compañero»;
  unificar vocabulario y comandos (`/compi` + `/mascotas`). Casa y guardería ocultas hasta desbloquearse.
- **Intuición (6):** cuatro sitios para mandar mensajes (anuncios, embeds, fijos, auto-respuestas) y tres entradas para
  empezar (`/empezar`, `/menu`, `/ayuda`): dejar claro cuál es cuál.
- **Arreglador (5):** nada roto detectado en esta pasada; `npm test`, lint y build en verde.
- **Marketing (7):** plan Agencia flojo (Pro + IA + trato humano por 25 €): darle multi-servidor de verdad
  (`esAgency` está sin usar) o quitarlo. Landing: añadir capturas de juegos (mascotas/cartas) que son lo vistoso.
- **Calidad final (8):** vuelta 1 hecha (ver arriba). Repetir el bucle hasta que todo tenga ≥ 8.
- **Promesas (vuelta 1):** corregidos los términos de uso («Pro y Agencia») y la ayuda de «Plan y facturación». Landing, planes y `/premium` comprobados contra el código (marca blanca, tienda 3/25, 5/150 usos de IA, tarjetas animadas, soporte prioritario, 7 días de prueba). No verificable desde aquí: que la Pi tenga clave de IA y Stripe real.
- **Simulador:** 1332 interacciones, 61 comandos, 0 fallos; 1 «raro» (auto-respuesta sin probar). Panel: 69 secciones, solo avisos esperados (403 del apartado de propietario con usuario no propietario y botones que solo cambian de pestaña). El simulador añade a `transcripcion.txt` en cada pasada: borra el archivo antes de repetir.
