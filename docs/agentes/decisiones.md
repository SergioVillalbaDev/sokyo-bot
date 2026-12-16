# Decisiones del agente de calidad (2 de 8) — versión 2.6.8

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

## 3. Notas (exigentes; objetivo: todas ≥ 8)
I = intuitiva · C = completa · F = fácil de usar · M = marketing/atractivo (incluida la interfaz). Nota = media redondeada.

| Función | I | C | F | M | Nota | Plan | Por qué ese plan | Qué le falta para un 9 |
|---|---|---|---|---|---|---|---|---|
| Panel web (general) | 6 | 9 | 6 | 8 | 7 | Gratis | Es el escaparate | 69 secciones abruman: menos niveles, primeros pasos guiados por objetivo |
| Tickets | 8 | 9 | 7 | 8 | 8 | Gratis (IA y HTML Pro) | Gancho de entrada | Asistente de alta en 3 pasos; demo con ticket de ejemplo |
| Moderación y sanciones | 8 | 8 | 8 | 7 | 8 | Gratis | Básico esperado | Vídeo/captura en la landing; deshacer sanción desde el registro |
| Automod + anti-raid | 7 | 8 | 7 | 7 | 7 | Gratis (IA Pro) | La IA cuesta dinero | Plantillas «suave/normal/estricto» de un clic; IA confirmada en la Pi |
| IA (tickets, informe, moderación) | 6 | 7 | 7 | 6 | 7 | Pro (5 usos de prueba en Free) | Cada uso cuesta | Contador de usos visible en todas partes; aviso claro si no hay clave |
| Verificación y entrada | 7 | 9 | 6 | 7 | 7 | Gratis | Seguridad básica | Demasiadas opciones (captcha, preguntas, aprobación, cierre): un selector de «tipo de entrada» |
| Bienvenidas | 8 | 8 | 8 | 7 | 8 | Gratis | Básico | Plantillas visuales listas |
| Roles (paneles, autorol, colores, temporales) | 7 | 9 | 7 | 7 | 7 | Gratis (límites) | Límite de paneles empuja a Pro | Unir autorol/paneles/colores en un solo flujo |
| Reportes / solicitudes / sugerencias / encuestas | 7 | 8 | 7 | 6 | 7 | Gratis | Comunidad | Menos dispersión en el menú; ejemplos listos |
| Anuncios, embeds, fijos, auto-respuestas | 6 | 9 | 6 | 7 | 7 | Gratis (límites) | Ilimitado en Pro | Cuatro sitios para «mandar un mensaje»: un único creador con modos |
| Registros, analítica, parte diario | 7 | 8 | 7 | 7 | 7 | Pro (registros Gratis) | Valor de gestión | Panel de analítica con 3 cifras clave y comparativa semanal |
| Copia de seguridad | 8 | 7 | 8 | 6 | 7 | Pro | Tranquilidad = pago | Copia automática programada visible y restaurar por partes |
| Mi cuenta (miembros) | 8 | 8 | 8 | 9 | 8 | Gratis | Diferenciador, atrae | Más cosas del juego dentro (mascotas, cartas) |
| App Android | 8 | 7 | 8 | 7 | 8 | Gratis | Escaparate | iPhone solo como acceso directo; explicarlo mejor |
| Actividad de Discord | 6 | 6 | 7 | 5 | 6 | Gratis | — | Congelada: o se anuncia y se completa, o se quita más adelante |
| Invitaciones | 8 | 9 | 7 | 8 | 8 | Gratis | Crecimiento vende Pro después | Ranking visible en Mi cuenta |
| Bump, página pública, directorio, Red | 7 | 8 | 7 | 8 | 8 | Gratis | Efecto red del bot | Página pública más vistosa (galería, reseñas) |
| Directos, contadores, sorteos, votos | 7 | 8 | 7 | 7 | 7 | Gratis | Habituales | Asistentes de 1 paso con vista previa |
| Liga Sokyo | 6 | 7 | 6 | 7 | 7 | Gratis | Más servidores = mejor liga | Explicar en una pantalla cómo se puntúa |
| Referidos | 6 | 7 | 6 | 6 | 6 | Gratis | Crecimiento del bot | Botón «invita y gana Pro» visible en el panel |
| Niveles y tarjetas | 8 | 9 | 8 | 8 | 8 | Gratis (animadas Pro) | Cosmética = Pro | Galería de tarjetas en la landing |
| Comunidad (cumpleaños, grupos, clanes, salón, eventos, temporadas, voz temporal, presentaciones) | 7 | 8 | 7 | 6 | 7 | Gratis | Retención | Demasiadas secciones sueltas: agrupar por «hacer comunidad» |
| Confesiones | 8 | 7 | 8 | 6 | 7 | Gratis | — | Avisos de moderación integrados (IA) |
| Bromas de oro | 6 | 7 | 6 | 6 | 6 | Gratis | — | Reglas claras de protección y aviso al staff |
| Ausente, traducir, recordatorios | 8 | 7 | 8 | 5 | 7 | Gratis | Pequeñas | Mencionarlas en /ayuda con ejemplo |
| Música | 7 | 8 | 8 | 7 | 8 | Gratis (24/7 y filtros Pro) | Gancho Pro claro | Fiabilidad con YouTube; letra y cola en Mi cuenta pulidas |
| Oro, diario, tienda del servidor | 8 | 8 | 8 | 7 | 8 | Gratis (tienda 3/25) | Más productos = Pro | Tienda con imágenes y vista en la landing |
| Casino + cofres | 7 | 9 | 7 | 8 | 8 | Gratis | Sin pagar para ganar | Lobby más claro para quien no sabe jugar |
| Mascotas de los miembros + granja + expediciones | 6 | 9 | 6 | 8 | 7 | Gratis (propias 5/100) | Juego para todos; propias = Pro | Demasiados comandos (/compi, /mascotas …): un solo /mascotas con menú |
| Casa y guardería | 5 | 7 | 5 | 6 | 6 | Gratis | — | Esconderlas hasta que toquen y explicarlas al desbloquear |
| Cartas + mercado | 6 | 9 | 6 | 8 | 7 | Gratis | — | Explicar en un paso que sirven para mascotas y combates |
| Combates, torre, jefe | 6 | 8 | 6 | 7 | 7 | Gratis | — | Tutorial corto del primer combate |
| Pase y perfil | 7 | 8 | 7 | 7 | 7 | Gratis | Sin pagar para ganar | Perfil más vistoso para presumir |
| Mascota del servidor | 5 | 8 | 6 | 7 | 7 | Gratis | — | Se confunde con las de los miembros: renombrar (p. ej. «Guardián del servidor») |
| Planes y cobro (Stripe) | 7 | 7 | 7 | 6 | 7 | — | — | Agencia con algo propio real (varios servidores de verdad o quitarla) |

**Nota media: 7,2.** Por debajo de 8: panel general, automod, IA, verificación, roles, reportes/solicitudes,
anuncios/embeds, analítica, copia, Actividad, directos/sorteos, Liga, referidos, comunidad, confesiones, bromas,
ausente/traducir, mascotas de miembros, casa/guardería, cartas, combates, pase, mascota del servidor, planes.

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
- **Calidad final (8):** volver a puntuar con esta tabla; repetir el bucle hasta que todo tenga ≥ 8.
