# Decisiones y notas del agente de calidad — notas de la versión 2.7.4 (decisiones de la 2.6.8)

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

**«Tokens con IA» (lo que recordaba el dueño):** son los «usos de IA» por servidor y mes (Free 5 · Pro 150 ·
Agencia 1.500, `utils/billing.js` `CUOTA_IA`), con Claude (`utils/ia.js`, modelo por defecto `claude-haiku-4-5`).
Existen y funcionan **solo si la Pi tiene `ANTHROPIC_API_KEY`**: resumen/respuesta de tickets, informe de analítica,
moderación con IA, traducir (de reserva) y «ayuda antes de abrir». Desde aquí no se puede ver si la clave está.
→ **Pendiente del dueño:** mirar en el panel (Automod → «Moderación por IA» o Tickets → botón IA) que no diga
«no configurado». Si no hay clave, la IA de los planes y de la landing es promesa falsa: o se pone la clave o se quita.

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
| Automod + anti-raid + IA | Se queda | Núcleo; la IA depende de la clave |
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

## 3. Notas — vuelta 1 del bucle (versión 2.7.4)
I = intuitiva · C = completa · F = fácil de usar · M = marketing/interfaz. Nota = media redondeada. «Antes» = nota de la vuelta 0.
Criterio exigente: usuario medio que solo sabe Discord y admin que compara con MEE6. Notas basadas en el código, la
transcripción nueva (`transcripcion.txt`, simulador en verde) y los cambios de los agentes 5-7; no se ha repuesto aún al «novato».

| Función | I | C | F | M | Nota | Antes | Plan | Qué falta (por impacto) |
|---|---|---|---|---|---|---|---|---|
| Panel web (general) | 6 | 9 | 6 | 8 | **7** | 7 | Gratis | 1) Recorrido «¿qué quieres hacer?» al entrar (`Dashboard.jsx` + `navConfig.js`): 6 objetivos que llevan a la sección. 2) Menos secciones visibles por defecto: ocultar lo no usado del servidor. 3) Buscador siempre arriba en móvil. |
| Tickets | 8 | 9 | 8 | 8 | **8** | 8 | Gratis (IA y HTML Pro) | Asistente de alta en 3 pasos (`views/TicketsView`); demo con ticket de ejemplo. (opcional) |
| Moderación y sanciones | 8 | 8 | 8 | 7 | **8** | 8 | Gratis | Captura/vídeo en la landing; botón «deshacer» en el registro de sanciones. (opcional) |
| Automod + anti-raid | 7 | 8 | 7 | 7 | **7** | 7 | Gratis (IA Pro) | 1) Plantillas «suave/normal/estricto» de un clic en `views/Automod*`. 2) Confirmar `ANTHROPIC_API_KEY` en la Pi (dueño). 3) Texto de cada regla con un ejemplo. |
| IA (tickets, informe, moderación) | 6 | 7 | 7 | 6 | **7** | 7 | Pro (5 usos de prueba en Free) | 1) Dueño: confirmar clave en la Pi (sin ella la promesa es falsa). 2) Contador «te quedan N usos» visible en tickets/automod/analítica. 3) Mensaje claro cuando no hay clave, en vez de error. |
| Verificación y entrada | 7 | 9 | 6 | 7 | **7** | 7 | Gratis | 1) Selector único «¿cómo entra la gente?» (libre / captcha / preguntas / aprobación) en `views/Verificacion*`. 2) Vista previa de lo que ve el nuevo. |
| Bienvenidas | 8 | 8 | 8 | 7 | **8** | 8 | Gratis | Galería de plantillas visuales con vista previa. (opcional) |
| Roles (paneles, autorol, colores, temporales) | 7 | 9 | 7 | 7 | **8** | 7 | Gratis (límites) | 1) Un solo flujo «dar roles» con 3 modos (botones / reacción / automático). 2) Vista previa del panel antes de publicarlo. (opcional) |
| Reportes / solicitudes / sugerencias / encuestas | 7 | 8 | 7 | 6 | **7** | 7 | Gratis | 1) Agrupar en el menú del panel bajo «Participación» (`navConfig.js`). 2) Ejemplo listo en cada una. 3) Captura en la landing. |
| Anuncios, embeds, fijos, auto-respuestas | 6 | 9 | 6 | 7 | **7** | 7 | Gratis (límites) | 1) Un único «Crear mensaje» con modos (anuncio / fijo / respuesta automática) en el panel. 2) Vista previa tal como sale en Discord. 3) Aclarar en cada pantalla en qué se diferencia de las otras tres. |
| Registros, analítica, parte diario | 7 | 8 | 7 | 7 | **7** | 7 | Pro (registros Gratis) | 1) Analítica con 3 cifras clave arriba y comparativa semanal. 2) Parte diario: botón «ver ejemplo» antes de pagar. |
| Copia de seguridad | 8 | 7 | 8 | 6 | **7** | 7 | Pro | 1) Copia automática programada (hoy manual). 2) Restaurar solo una parte (roles, canales…). 3) Mencionarla en la landing con captura. |
| Mi cuenta (miembros) | 8 | 8 | 8 | 9 | **8** | 8 | Gratis | Mascotas y cartas dentro de Mi cuenta (hoy solo oro, tienda, música, tarjeta). (opcional) |
| App Android | 8 | 7 | 8 | 7 | **8** | 8 | Gratis | Explicar mejor en la landing que en iPhone es «añadir a inicio» (no hay app de tienda). (opcional) |
| Actividad de Discord (/actividad) | 6 | 6 | 7 | 5 | **6** | 6 | Gratis (congelada) | Decisión del dueño: o se anuncia y completa, o se quita del registro de comandos. Hoy repite /menu y Mi cuenta. |
| Invitaciones | 8 | 9 | 7 | 8 | **8** | 8 | Gratis | Ranking de invitadores visible en Mi cuenta. (opcional) |
| Bump, página pública, directorio, Red | 7 | 8 | 7 | 8 | **8** | 8 | Gratis | Página `/s/<slug>` más vistosa (galería, reseñas); comprobar que `/servidores` se rellena. (opcional) |
| Directos, contadores, sorteos, votos | 7 | 8 | 7 | 7 | **7** | 7 | Gratis | 1) Asistente de 1 paso con vista previa en sorteos (`views/Sorteos*`). 2) Botones «Twitch/Duración» sin efecto visible en el informe del panel: dar confirmación al pulsar. |
| Liga Sokyo | 7 | 7 | 7 | 7 | **7** | 7 | Gratis | 1) Pantalla «cómo funciona» también en el panel (`crec-liga`), no solo en el bot. 2) Tabla de ejemplo de puntos. |
| Referidos (Recomendar Sokyo) | 7 | 7 | 7 | 6 | **7** | 6 | Gratis | 1) Enlazar la tarjeta «Invita y gana 7 días de Pro» desde la pantalla de Inicio. 2) Mostrar cuántos has invitado y días ganados. |
| Niveles y tarjetas | 8 | 9 | 8 | 8 | **8** | 8 | Gratis (animadas Pro) | Galería de tarjetas en la landing. (opcional) |
| Comunidad (cumpleaños, grupos, clanes, salón, eventos, temporadas, voz temporal, presentaciones) | 7 | 8 | 7 | 6 | **7** | 7 | Gratis | 1) Agrupar en el panel por «hacer comunidad». 2) `/grupo` abre una ventana sin texto previo que la explique. 3) Ejemplos en cada sección. |
| Confesiones | 8 | 7 | 8 | 6 | **7** | 7 | Gratis | Aviso al staff de confesiones dañinas (IA opcional); captura para marketing. |
| Bromas de oro | 7 | 7 | 7 | 6 | **7** | 7 | Gratis (apagada de serie) | Reglas de protección visibles al activarla y aviso al staff. |
| Ausente, traducir, recordatorios | 8 | 7 | 8 | 5 | **7** | 7 | Gratis | Mencionarlas con ejemplo en `/ayuda` (`utils/catalogo.js`); `<t:…:R>` en recordatorios: verificar que Discord lo pinta. |
| Música | 7 | 8 | 8 | 7 | **8** | 8 | Gratis (24/7 y filtros Pro) | Fiabilidad con YouTube (depende de la Pi/cookies); no verificable desde la nube. (opcional) |
| Oro, diario, tienda del servidor | 8 | 8 | 8 | 7 | **8** | 8 | Gratis (tienda 3/25) | Tienda con imágenes de producto y vista en la landing. (opcional) |
| Casino + cofres | 7 | 9 | 7 | 8 | **8** | 8 | Gratis | Explicar «tirada, bote, boletos, multiplicador» en el lobby; guías de cofres/casino por pasos con `guiasPorPasos`. (opcional) |
| Mascotas de los miembros + granja + expediciones | 7 | 9 | 6 | 8 | **8** | 7 | Gratis (propias 5/100) | 1) Un solo menú /mascotas con todo (granja, casa, expediciones) en vez de varios comandos. 2) Tutorial de 3 pasos tras el primer cofre. 3) «Huevo/granja/expedición» explicados al desbloquear. (opcional) |
| Casa y guardería | 6 | 7 | 5 | 6 | **6** | 6 | Gratis | 1) Esconderlas del menú hasta cumplir requisitos (`utils/casa.js`, `guarderia.js`). 2) Explicar «comodidad» en una frase al abrir la casa. 3) Mensaje de guardería ya dice requisitos: replicarlo en la casa. |
| Cartas + mercado | 6 | 9 | 6 | 8 | **7** | 7 | Gratis | 1) Guía de cartas por pasos (`guiasPorPasos`). 2) Primera carta gratis guiada tras `/empezar`. 3) Aclarar que sirven en combates y no son un juego aparte. |
| Combates, torre, jefe | 7 | 8 | 6 | 7 | **7** | 7 | Gratis | 1) Tutorial del primer combate (rival de práctica sin apuesta). 2) Quitar jerga (ELO, ronda, ⚡) de los mensajes de combate. 3) El jefe: aviso en /menu cuando está vivo. |
| Pase y perfil | 7 | 8 | 7 | 7 | **7** | 7 | Gratis | 1) Explicar «pase» en una frase en `/menu` (el novato no sabe qué es). 2) Perfil con tarjeta de imagen para presumir. |
| Guardiana del servidor (antes «mascota del servidor») | 6 | 8 | 6 | 7 | **7** | 7 | Gratis | 1) Actualizar la landing/FAQ al nombre nuevo. 2) Si no hay guardiana, el aviso manda a otro canal a votar: dar un solo camino. |
| Inicio: /empezar, /menu, /ayuda | 7 | 8 | 7 | 7 | **7** | – | Gratis | 1) Unificar a una sola puerta (`/menu`) y que `/ayuda` y `/empezar` la mencionen. 2) `/ayuda`: «Lo básico: Lo básico» y ⚪ sueltos (comprobar). 3) `/account` sin título. |
| Planes y cobro (Stripe) | 8 | 8 | 8 | 7 | **8** | 7 | – | Dueño: confirmar Stripe en modo real y precios de Pro creados; (Agencia ya retirada de la venta). (opcional) |

**Nota media: 7,3** (antes 7,2; 36 funciones; 14 con 8 o más). Por debajo de 8 (22): panel general 7, automod 7, IA 7,
verificación 7, reportes/solicitudes 7, anuncios/embeds 7, analítica 7, copia de seguridad 7, Actividad 6, directos/sorteos 7,
Liga 7, referidos 7, comunidad 7, confesiones 7, bromas 7, ausente/traducir 7, casa y guardería 6, cartas 7, combates 7,
pase y perfil 7, guardiana del servidor 7, inicio (/empezar, /menu, /ayuda) 7.

**Orden de ataque para la vuelta 2 (mayor impacto primero):** (1) recorrido por objetivos del panel + agrupar secciones
(sube panel, reportes, comunidad, anuncios); (2) un solo menú `/mascotas` y esconder casa/guardería hasta desbloquear
(sube mascotas, casa, cartas, combates); (3) una sola puerta de inicio (`/menu`) y revisar `/ayuda`; (4) decidir Actividad
(quitar o anunciar); (5) clave de IA confirmada por el dueño + contador de usos visible; (6) vista previa/plantillas en
verificación, automod, sorteos y anuncios.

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
