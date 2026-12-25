# Revisión de comodidad y calidad (2.8.1, 25 de diciembre de 2026)

Cómo se probó: simulador de Discord (1.509 interacciones, 64 comandos, 0 fallos técnicos; 180 eventos: 177 bien, 1 raro),
transcripción leída como miembro, y panel con la demo en Chromium a 390 y 1440 px (todas las secciones de `navConfig.js`;
sin errores de página ni respuestas 4xx/5xx en el recorrido con la sesión de dueño). No probado: sonido, Discord real, pagos.
Las notas son exigentes: 9 = un novato lo hace solo a la primera y no echa nada en falta.

## Fallos (arreglar antes de las pruebas)

1. ✅ **Borrar de un solo toque, sin confirmar ni deshacer**: sugerencias (comprobado: `DELETE` al primer toque), sorteos,
   eventos, encuestas, anuncios, presentaciones y preguntas de trivia. Vistas `SorteosView`, `EventosView`, `EncuestasView`,
   `SugerenciasView`, `AnunciosView`, `PresentacionesView`, `DinamicasView`. Usar `preguntar()` o `AvisoDeshacer`.
2. ✅ **Si ese borrado falla, no se avisa**: los `eliminar*` de `hooks/useDashboard.js` (anuncio, sorteo, evento, encuesta,
   sugerencia, presentación) solo escriben en la consola.
3. ✅ **Títulos partidos en móvil**: «¡Hola, Nébula Ga-ming!» y «Automodera-dor» (`Header.jsx`).
   Captura: `capturas/revision-movil-titulo-partido.png`.
4. ✅ **/ayuda enseña a cualquier miembro `/sistema`, `/propietario`, `/setup`, `/configurar`…** (zona Moderación y
   Herramientas, `utils/ayuda.js` + `utils/catalogo.js`).
5. ✅ **/ayuda no lista todos los comandos** (lo pide el dueño): solo grupos (`/casino`, `/clan`, `/jugar carta`); «Votos» sale vacío.
6. ✅ **Texto con un comando que no existe**: «sokyolanguage» en Comandos y prefijo (`botLanguageHint`).
7. ✅ **/ricos en español muestra «200,000»** (`slash/ricos.js`, `toLocaleString('en-US')`).

Captura del fallo 1: `capturas/revision-movil-borrado-sin-confirmar.png`.
(El «Fallo interno» de Perfil del bot en la demo se debe a que el Discord simulado no tiene `client.rest`; no cuenta como fallo.)

## Discord

| Función / sección | Comodidad | Calidad |
|---|---|---|
| /menu (casa, primeros pasos) | 9 | 9 |
| Presentación fija (`utils/presentacionSokyo.js`) | 8 | 8 |
| /ayuda (`utils/ayuda.js`) | 7 | 6 |
| Cuenta, preferencias, invitar, premium | 9 | 9 |
| Oro: /diario, /votar, /ricos | 8 | 8 |
| /tienda | 8 | 8 |
| Casino (juegos en mesa) | 9 | 8 |
| Casino en canal (bingo, cohete, mesa, carreras, lotería) | 8 | 8 |
| Cofres de mascotas | 9 | 9 |
| Cartas de anime | 7 | 8 |
| Mercado de cartas | 7 | 7 |
| Combates (torre, jefe, práctica, retos, mazo) | 8 | 8 |
| Pase y perfil | 9 | 9 |
| Mascotas: menú, ver, cuidar | 9 | 9 |
| Granja, casa, guardería, expediciones | 8 | 8 |
| Empezar de cero (/mascotas reiniciar) | 9 | 9 |
| Guardiana del servidor | 7 | 7 |
| Liga Sokyo | 8 | 8 |
| Clanes | 8 | 7 |
| Bromas de oro | 8 | 8 |
| Temporadas y niveles | 9 | 8 |
| Buscar grupo, cumpleaños, ausente, recordatorios | 8 | 8 |
| Confesiones | 7 | 7 |
| Música | 8 | 7 |
| Traducir (clic derecho) | 8 | 8 |
| Tickets en Discord | 9 | 8 |
| Reportes y moderación en Discord (/banear…, clic derecho) | 8 | 8 |
| Configurar desde Discord (/configurar, setup, rol, emoji) | 7 | 7 |

Qué falta para el 9 (de peor a mejor):

- **/ayuda (`utils/ayuda.js`)** (7/6): ✅ (2.8.2: subcomandos con una línea, en páginas; según permisos; «Votos» con su uso); ✅ (2.8.4) buscador «¿qué quieres hacer?» (botón y `/ayuda buscar`). Listar cada subcomando (casino, clan, cofre, carta, combate, guardiana, broma…) con una línea; no enseñar `/sistema`, `/propietario` ni comandos de equipo a miembros (`comandosDe` sin filtro de permisos); «Votos» sale sin ningún comando; buscador «¿qué quieres hacer?».
- **Mercado de cartas** (7/7): Vender desde el álbum con botón; precio sugerido; aviso al vender visible; buscar por nombre o serie.
- **Guardiana del servidor** (7/7): ✅ (2.8.4: todos los subcomandos con huevo llevan a «Ir a votar») Con huevo, 7 subcomandos contestan «todavía no hay guardiana» sin botón: poner «Ir a votar» en todos; ocultar lo que aún no sirve.
- **Confesiones** (7/7): ✅ (2.8.4: `/confesar` sin texto abre la ventana; si falla, «Cambiarla y reenviar» con el texto) «Escribe al menos 10 letras» pierde lo escrito: reabrir el formulario con el texto; `/confesar` en ventana (modal).
- **Configurar desde Discord (/configurar, setup, rol, emoji)** (7/7): Demasiadas puertas (setup, setup-rapido, configurar, panel): dejar una; describir cada una; botón al panel en cada respuesta.
- **Cartas de anime** (7/8): ✅ (2.8.4: desplegable de tus cartas en ver/usar/regalar/desencantar; «Abrir sobre» tras la diaria ya estaba) «No tienes esa carta» (ver, usar, regalar, desencantar, vender): responder con un desplegable de tus cartas en vez de mandar a repetir el comando; botón «Abrir sobre» tras la carta diaria; crear sin recargar el nombre.
- **Clanes** (8/7): ✅ (2.8.4: «Unirme» con lista y «Fundar» con ventana; confirmar al salir siendo el último) — pendiente: invitar. Sin clan: botones «Unirme» (desplegable de clanes) y «Fundar» en el propio mensaje; invitar; confirmar al salir si el clan desaparece.
- **Música** (8/7): Sin estar en voz o sin nada sonando: botón/desplegable con canciones sugeridas y «unirme»; cola con quitar y reordenar. (Sonido no probado en la nube.)
- **Presentación fija (`utils/presentacionSokyo.js`)** (8/8): ✅ (2.8.4: «Qué puedes hacer» en 3 líneas, «Todos los comandos» y buscador) Decir en 3 líneas qué puede hacer un miembro (no solo nombres de zonas); botón «Todos los comandos».
- **Oro: /diario, /votar, /ricos** (8/8): ✅ separador de miles (`utils/numeros.js`) — pendiente: botón «Recordármelo». `slash/ricos.js`: separador de miles según idioma (ahora «200,000» en español); botón «Recordármelo» al reclamar el diario.
- **/tienda** (8/8): ✅ (2.8.4: cuánto te falta en cada artículo y «Recompensa diaria» si no llega) Decir cuánto oro tienes y cuánto te falta en cada artículo; botón para conseguir oro.
- **Casino en canal (bingo, cohete, mesa, carreras, lotería)** (8/8): Carrera: botones solo con multiplicadores, decir a qué corredor apuestas; «ya hay un bingo» con enlace a la partida.
- **Combates (torre, jefe, práctica, retos, mazo)** (8/8): «Ya estás en un combate» bien, pero el reto a alguien sin mascota debería ofrecer retar a otro o invitarle a abrir su cofre; botón «Otra práctica».
- **Granja, casa, guardería, expediciones** (8/8): Bloqueados: barra de progreso y botón que lleve a lo que falta; «recoger todo» (granja + expedición) en un botón; aviso privado opcional al volver.
- **Liga Sokyo** (8/8): Resumen más corto y botón «Impulsar» con cantidades.
- **Bromas de oro** (8/8): Botón «Devolver / Escudo»; sin oro, decir cuánto falta; no listar la broma apagada.
- **Buscar grupo, cumpleaños, ausente, recordatorios** (8/8): Recordatorio: botones «Cancelar» y «Repetir» en la respuesta; cumpleaños: botón «Cambiar».
- **Traducir (clic derecho)** (8/8): Al fallar por límite, decir a qué hora vuelve.
- **Reportes y moderación en Discord (/banear…, clic derecho)** (8/8): `/sancionar` sin tipos manda al panel: ofrecer 3 tipos de fábrica con un botón; «deshacer» también en expulsión con invitación de vuelta.
- **Casino (juegos en mesa)** (9/8): ✅ (2.8.4) botones «Recompensa diaria» / «Tirada gratis» bajo el error — pendiente: «no ocultar» el spoiler. Sin oro: botones «Coger diario» / «Tirada gratis» bajo el error (ahora solo texto); resultado tapado en spoiler: opción «no ocultar».
- **Temporadas y niveles** (9/8): /ranking vacío: decir cómo entrar; enlace a «cómo se gana XP».
- **Tickets en Discord** (9/8): Tras abrir: botón «Añadir foto/detalle» y aviso de cuánto suelen tardar.

## Panel

| Función / sección | Comodidad | Calidad |
|---|---|---|
| Inicio del panel | 8 | 8 |
| Menú lateral, buscador y gestos del móvil | 9 | 8 |
| Bandeja de tickets y chat | 8 | 7 |
| Usuarios y valoraciones | 6 | 6 |
| Ajustes de tickets | 8 | 8 |
| Miembros y baneados | 9 | 9 |
| Centro de mando | 7 | 6 |
| Automoderador | 8 | 8 |
| Reportes e historial de sanciones | 8 | 7 |
| Tipos de sanción | 6 | 5 |
| Verificación | 8 | 8 |
| Bienvenida y despedida | 8 | 8 |
| Roles al entrar | 9 | 8 |
| Roles y permisos | 8 | 7 |
| Paneles de roles | 7 | 6 |
| Colores de nombre | 9 | 8 |
| Sugerencias | 7 | 6 |
| Encuestas, sorteos y eventos | 7 | 5 |
| Solicitudes al staff y presentaciones | 7 | 6 |
| Mi cuenta de los miembros y presentación | 8 | 8 |
| Cumpleaños, confesiones, grupos, clanes | 9 | 8 |
| Niveles y XP | 8 | 8 |
| Temporadas y salón de la fama | 9 | 8 |
| Juegos y retos (dinámicas) | 6 | 6 |
| Guardiana, mascotas y cartas | 7 | 8 |
| Casino, tienda y economía | 8 | 8 |
| Bromas y apagados de juegos | 9 | 8 |
| Invitaciones, bump, página pública, votos, liga, red | 8 | 8 |
| Directos y contadores | 8 | 7 |
| Música y salas de voz | 8 | 7 |
| Crear mensaje, embeds, anuncios, fijos, auto-respuestas | 8 | 6 |
| Ausente y traducir | 9 | 9 |
| Analítica, parte diario, uso y staff | 8 | 8 |
| Registro de actividad | 7 | 6 |
| Diagnóstico («¿Algo no funciona?») | 9 | 9 |
| Categorías y canales | 9 | 8 |
| Emojis y stickers | 8 | 8 |
| Acceso al panel | 8 | 8 |
| Perfil del bot | 8 | 7 |
| Comandos y prefijo | 7 | 6 |
| Historial de cambios | 8 | 8 |
| Copia de seguridad | 8 | 8 |
| Plan y facturación, app móvil | 9 | 8 |
| Grupo Propietario (4 pantallas) | 8 | 8 |

Qué falta para el 9 (de peor a mejor):

- **Tipos de sanción** (6/5): ✅ (2.8.2) Vacío y sin ejemplos: botón «Crear los 4 habituales»; duplicar tipo.
- **Usuarios y valoraciones** (6/6): ✅ (2.8.2) Móvil: tabla cortada (columna de valoración fuera): pasar a tarjetas; buscador, ordenar y pulsar para ver sus tickets.
- **Encuestas, sorteos y eventos** (7/5): ✅ (2.8.2) Borrar sin confirmar ni deshacer; «Lanzar/Crear» gris sin decir qué falta; duplicar o «repetir» uno anterior; plantillas en encuestas y eventos.
- **Juegos y retos (dinámicas)** (6/6): ✅ (2.8.2; el contador queda fuera de «recomendadas»: necesita canal propio) Cada dinámica exige su «Guardar» (el resto del panel se guarda solo): autoguardado; «Encender las recomendadas»; canal común para todas; trivia en lote.
- **Centro de mando** (7/6): ✅ (2.8.5: explica la diferencia con Miembros, «Primero busca» lleva al buscador, «Crear los 4 habituales») Repite Miembros: unir o explicar la diferencia; «Acciones rápidas» apagadas sin decir por qué hasta elegir; 0 tipos disponibles sin botón «Crear».
- **Paneles de roles** (7/6): ✅ (2.8.3: 4 plantillas que crean los roles que falten, duplicar) Sin plantillas (colores, juegos, avisos): añadirlas; duplicar panel; crear los roles desde el propio formulario en lote.
- **Sugerencias** (7/6): ✅ borrar con deshacer y buscador; ✅ (2.8.3) cambiar estado a varias. Borrar es de un solo toque (ver Fallos); buscador; cambiar estado a varias a la vez.
- **Solicitudes al staff y presentaciones** (7/6): ✅ borrar con deshacer — pendiente: plantillas de preguntas, revisar varias, acortar. Borrar presentación de un toque; plantillas de preguntas (moderador, clan…); revisar varias a la vez; Presentaciones es muy larga (4.600 px en escritorio).
- **Registro de actividad** (7/6): ✅ (2.8.3: buscador, fechas, «Ver más» de 40 en 40 y exportar CSV; el filtro por canal va dentro del buscador) Sin buscador ni filtro por persona, canal o fecha (6.000 px de scroll); paginar; exportar.
- **Comandos y prefijo** (7/6): ✅ «sokyolanguage» → /idioma; ✅ (2.8.3) prefijo plegado como avanzado. Menciona «sokyolanguage», que no existe como comando (usar /idioma, `es.panel.js` y `en.panel.js`); el prefijo «!» confunde a un novato: plegarlo como avanzado.
- **Crear mensaje, embeds, anuncios, fijos, auto-respuestas** (8/6): ✅ borrar anuncio con deshacer; ✅ (2.8.3) duplicar anuncio, fijo y regla, plantillas en fijos y auto-respuestas, importar varias reglas. Borrar anuncio de un toque; duplicar anuncio, mensaje y regla (no existe en ningún sitio); plantillas en fijos y auto-respuestas; importar varias reglas.
- **Bandeja de tickets y chat** (8/7): ✅ buscador; ✅ (2.8.3) cerrar/ocultar varios — pendiente: respuestas rápidas en la tarjeta. Buscador por usuario o texto; cerrar/ocultar varios a la vez; respuestas rápidas visibles desde la tarjeta.
- **Reportes e historial de sanciones** (8/7): ✅ (2.8.5: fecha, moderador, activas/revocadas, IDs cortos, se guarda solo, exportar) Filtro por fecha y moderador; ocultar IDs largos; un botón «Guardar» suelto entre secciones que se guardan solas; exportar.
- **Roles y permisos** (8/7): ✅ (2.8.3: buscador y duplicar; mover varios ya está en Discord) Buscador de roles; duplicar rol; mover y editar varios a la vez.
- **Guardiana, mascotas y cartas** (7/8): Página con demasiados apartados (9): separar «lo que ajusto» de «catálogo»; marcar lo recomendado.
- **Directos y contadores** (8/7): ✅ contadores habituales de un clic (ya existía) — pendiente: directos en lote y probar aviso. Contadores: añadir los 4 habituales de golpe; directos: pegar varios enlaces a la vez y probar el aviso.
- **Música y salas de voz** (8/7): ✅ (2.8.3) buscador de playlists — pendiente: crear el canal generador. Buscador en playlists; crear el canal generador de voz con un botón si no existe.
- **Perfil del bot** (8/7): Errores «Fallo interno» sin decir qué hacer (`api/routes/perfilBot.js`); previsualización de cómo queda.
- **Inicio del panel** (8/8): ✅ cabecera sin guiones — pendiente: subir «lo pendiente» en móvil. Cabecera parte «Nébula Ga-ming» (ver Fallos); en móvil hay que bajar mucho: subir «lo pendiente» (tickets, reportes) arriba.
- **Ajustes de tickets** (8/8): ✅ (2.8.5: motivos y respuestas de ejemplo, duplicar respuesta) Plantillas de motivos y respuestas rápidas listas; duplicar motivo.
- **Automoderador** (8/8): ✅ barra en el móvil (2.8.5) — pendiente: «¿lo bloquearía?». Móvil: la barra «Guardar automod» tapa campos; probar un mensaje de ejemplo («¿lo bloquearía?»).
- **Verificación** (8/8): ✅ (2.8.3) «Está apagada» (aviso común) — pendiente: probar como miembro nuevo. «No está funcionando» suena a avería: «Está apagada»; botón para probarla como miembro nuevo.
- **Bienvenida y despedida** (8/8): ✅ (2.8.5: duplicar y «Enviar prueba» arriba) Duplicar un mensaje; «Enviarme una prueba» visible arriba.
- **Mi cuenta de los miembros y presentación** (8/8): Un solo botón «Publicar todo en este canal».
- **Niveles y XP** (8/8): ✅ (2.8.5: recompensas en lote y cuánto se tarda) Recompensas por nivel en lote («cada 5 niveles este rol»); vista de cuánto se tarda en subir.
- **Casino, tienda y economía** (8/8): ✅ duplicar producto (2.8.5; reordenar ya estaba) — pendiente: economía buscar persona y dar/quitar oro (necesita rutas nuevas y decidir topes). Tienda: duplicar producto, reordenar, plantillas; economía: buscar persona y dar/quitar oro desde la lista.
- **Invitaciones, bump, página pública, votos, liga, red** (8/8): Red Sokyo depende de Página pública: activarla desde ahí; botón «Probar aviso» en bump y votos.
- **Analítica, parte diario, uso y staff** (8/8): Analítica: índice de 12 apartados muy largo; exportar CSV; elegir rango.
- **Emojis y stickers** (8/8): ✅ (2.8.3) Buscador; seleccionar y borrar varios.
- **Acceso al panel** (8/8): ✅ (2.8.5: desplegable en el móvil) 12 filtros en móvil ocupan la pantalla: desplegable.
- **Historial de cambios** (8/8): ✅ (2.8.3) filtro por sección y persona — deshacer varios no (cada cambio puede chocar con otro). Filtro por sección y persona; deshacer varios a la vez.
- **Copia de seguridad** (8/8): Ver qué cambiará antes de importar; elegir qué partes restaurar o copiar a otro servidor con un botón.
- **Grupo Propietario (4 pantallas)** (8/8): ✅ interruptores con buscador (ya existía) — Suscripciones: confirmar antes de aplicar «Free» y avisar de guardado; interruptores: buscador.
- **Menú lateral, buscador y gestos del móvil** (9/8): ✅ (abre en la última sección, 24 h) Recordar la última sección al volver a abrir `/panel`.
- **Roles al entrar** (9/8): ✅ (2.8.3) buscador — pendiente: aviso de roles que el bot no puede dar (ya salen con candado). Buscador de roles cuando hay muchos; aviso de roles que el bot no puede dar.
- **Colores de nombre** (9/8): Importar una paleta entera de un clic y ver el resultado.
- **Cumpleaños, confesiones, grupos, clanes** (9/8): ✅ (2.8.3) Confesiones y grupos: buscador en el listado.
- **Temporadas y salón de la fama** (9/8): Botón de prueba del salón.
- **Bromas y apagados de juegos** (9/8): Decir qué hace cada broma con ejemplo.
- **Categorías y canales** (9/8): ✅ (2.8.3: buscador y duplicar con permisos) — pendiente: copiar permisos a varios. Buscador de canales; duplicar canal con permisos; copiar permisos a varios.
- **Plan y facturación, app móvil** (9/8): App: instrucciones para iPhone a la vista.

## Estado tras la vuelta 1, parte A (2.8.2)

Marcado con ✅ lo hecho; lo demás queda para la parte B.

## Resumen

- Filas: 72. **Media de comodidad: 8.00**. **Media de calidad: 7.60**.
- Filas con alguna nota por debajo de 9: **63** (con comodidad por debajo de 9: 52).
- Para que la comodidad sea 9 o más en todo: primero los fallos, después las mejoras 1 a 8.

## Las 15 mejoras de calidad de vida más rentables

1. ✅ Confirmar o «Deshacer» en todos los borrados, con aviso si falla (los 7 del informe; el resto ya preguntaba).
2. (parcial ✅ sorteos, eventos, encuestas, tipos de sanción; ✅ 2.8.3 anuncios, fijos, reglas, paneles, roles y canales; pendiente productos) «Duplicar» en sorteos, eventos, encuestas, anuncios, mensajes, paneles, productos, tipos y canales (hoy no existe en ninguna parte).
3. (parcial ✅ sorteos, eventos, encuestas con `QueFalta.jsx`; pendiente el resto) Botones gris («Lanzar sorteo», crear…): decir debajo qué falta.
4. (parcial ✅ Juegos y retos; pendiente quitar «Guardar» sueltos) Autoguardado también en Juegos y retos, y quitar los «Guardar» sueltos donde todo se guarda solo.
5. (parcial ✅ tipos de sanción y dinámicas; pendiente paneles de roles, contadores, motivos) «Crear los habituales» de un clic: tipos de sanción, paneles de roles, contadores, motivos de ticket, dinámicas.
6. ✅ (2.8.2 tickets, usuarios, sugerencias; 2.8.3 registro, historial, canales, roles, emojis, confesiones, grupos, playlists) Buscador en registro de actividad, historial de cambios, tickets, canales, roles, emojis y usuarios de tickets.
7. ✅ (2.8.4) Discord: cuando falta algo (oro, clan, carta, guardiana), botón que lo resuelva en el mismo mensaje.
8. ✅ /ayuda completo, con todos los comandos y según tus permisos.
9. (✅ 2.8.4 carta y clan; pendiente canción) Elegir carta, canción o clan desde un desplegable en vez de repetir el comando.
10. (✅ 2.8.3 tickets, sugerencias y emojis; pendiente presentaciones) Selección múltiple en tickets, sugerencias, presentaciones y emojis.
11. Aviso único y claro al guardar («Guardado: canal de bienvenida») y en rojo con qué hacer al fallar; fuera «Fallo interno».
12. (parcial ✅ última sección; pendiente recordar filtros) Abrir `/panel` en la última sección visitada y recordar filtros.
13. ✅ Usuarios y valoraciones en tarjetas en el móvil.
14. «Probar» (enviármelo) en bienvenida, bump, votos, directos y salón de la fama.
15. (✅ 2.8.4 confesiones) Confesiones y formularios: no perder lo escrito cuando hay un error.
