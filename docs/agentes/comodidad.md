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

## Vuelta 2 (2.8.6, 25 de diciembre de 2026)

Cómo se probó: simulador (1.537 interacciones, 64 comandos, 0 fallos; 181 eventos: 178 bien, 1 «raro» esperado),
transcripción leída como miembro, y panel con la demo en Chromium a 390 y 1440 px (todas las secciones; sin errores de
consola, respuestas 4xx/5xx ni desbordes a lo ancho). Comprobado a mano: borrar con «Deshacer», «Crear los 4 habituales»,
plantilla de panel de roles y «qué falta» en sorteos. No probado: sonido, Discord real, pagos, inglés a fondo.
Las filas que ya tenían 9/9 se han dejado como estaban.

### Fallos nuevos
1. ✅ (2.8.7) **«Los que más han ganado» enseña a quien ha perdido**: `/casino jackpot` y `/casino menu` sacan «🥉 ana 🪙 -690» y
   premiados con «+🪙 0». `utils/casino.js` (`embedBote`, línea 1036, y el `top` de la línea 1156, que va al panel):
   filtrar `neto > 0`.
2. ✅ (2.8.7: textos y motivos se guardan solos, como el resto) **Ajustes de tickets se contradice**: arriba pone «Los cambios se guardan automáticamente al instante» y debajo hay
   botones «Guardar cambios» (`views/TicketsAjustesView.jsx`, líneas 116, 128 y 331). Decir cuáles necesitan el botón o
   quitarlo.

Ninguno rompe nada ni pierde datos.

### Discord

| Función / sección | Comodidad | Calidad |
|---|---|---|
| /menu (casa, primeros pasos) | 9 | 9 |
| Presentación fija | 9 | 9 |
| /ayuda | 9 | 8 |
| Cuenta, preferencias, invitar, premium | 9 | 9 |
| Oro: /diario, /votar, /ricos | 8 | 8 |
| /tienda | 9 | 9 |
| Casino (juegos en mesa) | 9 | 8 |
| Casino en canal | 8 | 8 |
| Cofres de mascotas | 9 | 9 |
| Cartas de anime | 8 | 8 |
| Mercado de cartas | 7 | 7 |
| Combates | 8 | 8 |
| Pase y perfil | 9 | 9 |
| Mascotas: menú, ver, cuidar | 9 | 9 |
| Granja, casa, guardería, expediciones | 8 | 8 |
| Empezar de cero | 9 | 9 |
| Guardiana del servidor | 8 | 8 |
| Liga Sokyo | 8 | 8 |
| Clanes | 9 | 8 |
| Bromas de oro | 8 | 8 |
| Temporadas y niveles | 9 | 8 |
| Buscar grupo, cumpleaños, ausente, recordatorios | 8 | 8 |
| Confesiones | 9 | 9 |
| Música | 8 | 7 |
| Traducir (clic derecho) | 8 | 8 |
| Tickets en Discord | 9 | 8 |
| Reportes y moderación en Discord | 8 | 8 |
| Configurar desde Discord | 7 | 7 |

### Panel

| Función / sección | Comodidad | Calidad |
|---|---|---|
| Inicio del panel | 8 | 8 |
| Menú lateral, buscador y gestos | 9 | 9 |
| Bandeja de tickets y chat | 9 | 8 |
| Usuarios y valoraciones | 9 | 8 |
| Ajustes de tickets | 8 | 8 |
| Miembros y baneados | 9 | 9 |
| Centro de mando | 8 | 8 |
| Automoderador | 8 | 8 |
| Reportes e historial de sanciones | 9 | 8 |
| Tipos de sanción | 9 | 9 |
| Verificación | 8 | 8 |
| Bienvenida y despedida | 9 | 9 |
| Roles al entrar | 9 | 9 |
| Roles y permisos | 9 | 8 |
| Paneles de roles | 9 | 9 |
| Colores de nombre | 9 | 8 |
| Sugerencias | 9 | 9 |
| Encuestas, sorteos y eventos | 9 | 8 |
| Solicitudes al staff y presentaciones | 7 | 7 |
| Mi cuenta de los miembros y presentación | 8 | 8 |
| Cumpleaños, confesiones, grupos, clanes | 9 | 9 |
| Niveles y XP | 9 | 8 |
| Temporadas y salón de la fama | 9 | 8 |
| Juegos y retos (dinámicas) | 9 | 8 |
| Guardiana, mascotas y cartas | 7 | 8 |
| Casino, tienda y economía | 8 | 8 |
| Bromas y apagados de juegos | 9 | 8 |
| Invitaciones, bump, página pública, votos, liga, red | 8 | 8 |
| Directos y contadores | 8 | 8 |
| Música y salas de voz | 8 | 8 |
| Crear mensaje, embeds, anuncios, fijos, auto-respuestas | 9 | 8 |
| Ausente y traducir | 9 | 9 |
| Analítica, parte diario, uso y staff | 8 | 8 |
| Registro de actividad | 9 | 8 |
| Diagnóstico | 9 | 9 |
| Categorías y canales | 9 | 8 |
| Emojis y stickers | 9 | 9 |
| Acceso al panel | 9 | 9 |
| Perfil del bot | 8 | 7 |
| Comandos y prefijo | 8 | 8 |
| Historial de cambios | 9 | 9 |
| Copia de seguridad | 8 | 8 |
| Plan y facturación, app móvil | 9 | 9 |
| Grupo Propietario (4 pantallas) | 8 | 8 |

### Tono de los textos

| Fila | Comodidad (se entiende) | Calidad (suena a persona) |
|---|---|---|
| Tono de los textos (bot y panel) | 8 | 7 |

✅ (2.8.7) Hecho lo de esta lista: eslóganes y muletillas fuera (panel y portada, es/en), «(s)» cambiado por singular y plural de verdad, sin «¡Sé el primero!» ni celebraciones, «Rating medio», «Presets» y «FAQs» en castellano, /votar sin un emoji por línea, «🔓 Nuevo para ti» en una línea, /mascotas menu y la portada de /ayuda con menos emojis, «Hago dos cosas» y «¡Recompensa diaria reclamada!» reescritos.

Ha mejorado mucho: no quedan rayas largas uniendo frases ni «¡Listo!» de entrada, y los errores son cortos y claros.
Lo que aún suena a IA o a folleto:

**Panel** (lo que más se nota, `i18n/locales/es.panel.js` salvo que se diga; mirar también `en.panel.js`):
- Eslóganes: «cuando tu comunidad despegue» (1352), «Para servidores que van en serio» (1388), «Radiografía de tu
  servidor» (2686), «El pulso de tu comunidad en vivo… Tu punto de partida cada día» (528), «La primera impresión de tu
  comunidad» (648), «Detecta cuellos de botella de un vistazo» (536).
- La misma muletilla repetida: «sin pelearte con Discord» (568, 877, 1587 y el titular de la portada, `es.js:55`),
  «Ideal para…» (448, 580, 760, 2317), «en tiempo real» (293, 688, 843, 2618, 2909).
- «Monitorizando la actividad del servidor en tiempo real» (2618) → «Lo que va pasando en el servidor».
- Celebraciones: «¡Así da gusto!» (`es.js:408`) y «¡Buen trabajo! Aprovecha el impulso para campañas y colaboraciones»
  (recomendaciones de Analítica).
- De programador o a medio traducir: «1 abierto(s)», «2 miembro(s) · 1 permiso(s)», «Rating medio», «Presets», «FAQs».

**Bot**:
- `utils/menu.js:417` «Sigue cuidando y subiendo a tu mascota: se te irán abriendo sorpresas».
- `utils/onboarding.js:32` «Hago dos cosas: gestiono tu servidor… y le doy vida…» (presentación de folleto).
- `slash/daily.js:30` «¡Recompensa diaria reclamada!» → «Tu oro de hoy».
- «¡Sé el primero!» / «¡Sed los primeros!» calcado en cumpleaños, jefe, guardiana, combate y liga.
- Siguen varios emojis por mensaje (la guía dice uno): `/votar` (uno en cada línea), `/menu` con tres
  «🔓 Nuevo para ti» seguidos (juntarlos en uno), lista de `/mascotas menu`, `/ayuda` portada.
- `/menu`, `/votar` y los juegos abusan de la negrita a media frase.

### Qué falta para el 9 (por impacto)

1. ✅ (2.8.7: `/configurar` es la puerta; `/setup` y `/setup-rapido` llevan a ella con un botón y dicen para qué es cada una) **Configurar desde Discord** (7/7): sigue habiendo cuatro puertas (`/setup`, `/setup-rapido`, `/configurar`, panel);
   dejar una, decir para qué es cada una y poner botón al panel en cada respuesta.
2. ✅ (2.8.7) **Mercado de cartas** (7/7): botón «Vender» desde el álbum y la carta; `/jugar mercado vender` sin carta aún contesta
   texto (usar `cartas.elegirCarta()`); precio sugerido; buscar por nombre o serie.
3. ✅ (2.8.7: plantilla de clan, «Revisar varias», ver solo las que faltan; Presentaciones de 6.550 a ~2.900 px) **Solicitudes y presentaciones** (7/7): plantillas de preguntas (moderador, clan), revisar varias, acortar
   Presentaciones (6.550 px en móvil).
4. ✅ (2.8.7: «Lo que ajustas» / «Para consultar»; casino de 8.600 a ~3.400 px; con huevo no salen las ventajas) **Guardiana, mascotas y cartas, panel** (7/8): separar «lo que ajusto» de «catálogo»; `Casino y cofres` mide 8.600 px
   en móvil: plegar más.
5. ✅ (2.8.8: todo «No tienes 🪙…» sin botones trae «Recompensa diaria» y tirada gratis; las bromas dicen cuánto falta) **Cuando falta oro, botón** (afecta a cofres, cartas, bromas y liga, 8/8): los botones «Recompensa diaria» /
   «Tirada gratis» solo salen en casino y tienda; `/jugar cofre abrir`, `/jugar carta abrir`, `/comunidad broma …` y
   `liga impulsar` siguen con «usa /diario». Las bromas no dicen cuánto te falta.
6. ✅ (2.8.8: enlaces a canales de voz; quitar y «poner la siguiente» en `/cola`) **Música** (8/7, `/play` y compañía): «Tienes que estar en un canal de voz» sin botón ni sugerencias; quitar y
   reordenar en `/cola`.
7. ✅ (2.8.8: el error dice qué pasa y qué hacer; la vista previa ya estaba) **Perfil del bot** (8/7): `api/routes/perfilBot.js` sigue devolviendo «Fallo interno» (líneas 20, 37, 44, 57); decir
   qué hacer; vista previa.
8. ✅ (2.8.8: tickets abiertos y reportes sin revisar, arriba del todo) **Inicio del panel** (8/8): en móvil, subir lo pendiente (tickets y reportes) por encima de «¿Qué quieres hacer?»
   (ahora está a media página de 5.900 px).
9. ✅ (2.8.8: «Recordármelo», «Cancelar», «Repetir»; «Cambiar» se hace cancelando y creando otro) **Oro** (8/8): botón «Recordármelo» tras `/diario`. **Recordatorios y cumpleaños** (8/8): botones «Cancelar»,
   «Repetir» y «Cambiar».
10. ✅ (2.8.8) **Casino en canal** (8/8): la carrera sigue con botones de solo «×3.13» (poner nombre del corredor); «Ya hay un bingo»
    sin enlace a la partida.
11. (✅ 2.8.8: `mostrar` con desplegable, la expedición dice cuándo vuelve; ✅ 2.8.9: reto sin mascota ofrece práctica o torre, liga más corta, el traductor dice cuándo vuelve, `/sancionar` crea los habituales; la guardiana con huevo ya estaba desde 2.8.3. Falta: `intercambiar` con desplegable y «recoger todo») **Cartas** (8/8): `/jugar carta mostrar` e `intercambiar` sin desplegable. **Combates** (8/8): reto a quien no tiene
    mascota, ofrecer otra cosa. **Granja y expediciones** (8/8): «Está de expedición. Vuelve cuando termine» sin decir
    cuándo; «recoger todo». **Guardiana** (8/8): con huevo, ocultar lo que no sirve. **Liga** (8/8): resumen más corto.
    **Traducir** (8/8): decir cuándo vuelve el traductor. **Moderación** (8/8): `/sancionar` sin tipos, crear los
    habituales ahí mismo.
12. (✅ 2.8.9: «Probar un mensaje» en el automoderador. Falta: Centro de mando y probar la verificación) **Centro de mando** (8/8): acciones apagadas hasta elegir a alguien; ocupa mucho para lo que añade a Miembros.
    **Automoderador** (8/8): probar un mensaje («¿lo bloquearía?»). **Verificación** (8/8): probar como miembro nuevo.
13. (✅ 2.8.9: los canales de tickets ya no salen en los desplegables. Falta: publicar las dos cosas con un botón) **Mi cuenta y presentación** (8/8): un botón para publicar las dos cosas; los desplegables de canal listan los
    canales `ticket-…` (quitarlos en todos los selectores de «dónde publicar»).
14. **Casino, tienda y economía** (8/8): buscar persona y dar o quitar oro. **Invitaciones, bump, votos, red** (8/8):
    «Probar aviso». **Directos y voz** (8/8): probar aviso, pegar varios enlaces. **Analítica** (8/8): índice más corto y
    exportar. **Comandos y prefijo** (8/8): ✅ (2.8.7) el idioma aún pide «Guardar cambios» cuando lo demás se guarda solo.
    **Copia** (8/8): ver qué cambiará antes de importar. **Propietario** (8/8): sin cambios.
15. **Filas con calidad 8 y comodidad 9** (ayuda, casino en mesa, clanes, temporadas, tickets en Discord, bandeja,
    usuarios, sanciones, roles, colores, encuestas, niveles, dinámicas, bromas, mensajes, registro, canales): detalles de
    acabado; spoiler «no ocultar», invitar al clan, `/ranking` vacío sin decir cómo entrar, ticket abierto sin botón para
    añadir detalle, respuestas rápidas en la tarjeta, textos «(s)», copiar permisos a varios canales, y el tono de arriba.

### Resumen de la vuelta 2

- Filas: 72. **Comodidad 8.51** (antes 8,00). **Calidad 8.25** (antes 7,60). Sin contar «Tono» (8/7).
- Comodidad por debajo de 9: 31 filas. Calidad por debajo de 9: 49. Con alguna de las dos: 49 (antes 63).
- Las peores: Configurar desde Discord (7/7), Mercado de cartas (7/7), Solicitudes y presentaciones (7/7), Guardiana,
  mascotas y cartas del panel (7/8).

## Vuelta 3 (2.8.9, 26 de diciembre de 2026)

Cómo se probó: `npm test` (1.428, todos bien), lint y build del panel; simulador (1.561 interacciones, 64 comandos, 0 fallos;
181 eventos: 178 bien, 1 «raro»), transcripción leída; panel con la demo en Chromium a 390 y 1440 px (y títulos a 360):
sin errores ni desbordes a lo ancho; «Probar un mensaje» funciona. No vistas: Propietario y Perfil del bot (la demo no abre
sesión de propietario), sonido, Discord real, pagos. Solo se repuntúan las 49 filas que tenían alguna nota < 9.

| Función / sección | Antes | Comodidad | Calidad | Qué falta para 9 |
|---|---|---|---|---|
| /ayuda | 9/8 | 9 | 8 | Portada apretada: mucha negrita y texto antes del desplegable. |
| Oro: /diario, /votar, /ricos | 8/8 | 9 | 8 | «Vuelve en 19h 59m» sin botón «Recordármelo» ni hora de Discord. |
| Casino (juegos en mesa) | 9/8 | 9 | 8 | El resultado sigue tapado en spoiler sin opción de destaparlo siempre. |
| Casino en canal | 8/8 | 9 | 8 | «×3.13» con punto en español y apuestas vacías como «—». |
| Cartas de anime | 8/8 | 8 | 7 | Sin oro para sobre no salen los botones (fallo A); `intercambiar` contesta solo «No tienes esa carta». |
| Mercado de cartas | 7/7 | 8 | 8 | `mercado vender` sin escribir carta empieza con «❌ No tienes esa carta». |
| Combates | 8/8 | 9 | 8 | Aviso de rival sin mascota con dos emojis seguidos; falta «Otra práctica». |
| Granja, casa, guardería, expediciones | 8/8 | 8 | 8 | `/mascotas expedicion` no dice cuándo vuelve (fallo C); falta «recoger todo» y botón en lo bloqueado. |
| Guardiana del servidor | 8/8 | 8 | 8 | Con huevo, 10 subcomandos contestan lo mismo: listar solo ver y votar. |
| Liga Sokyo | 8/8 | 8 | 7 | `liga impulsar` sin oro: sin botones (fallo A) y no dice cuánto falta. |
| Clanes | 9/8 | 9 | 8 | No se puede invitar a alguien. |
| Bromas de oro | 8/8 | 8 | 8 | Escudo sin oro sin botones (fallo A); «cuesta eso y te faltan 400» se repite. |
| Temporadas y niveles | 9/8 | 9 | 8 | `/ranking` vacío no dice cómo entrar. |
| Buscar grupo, cumpleaños, ausente, recordatorios | 8/8 | 9 | 8 | Cambiar el cumpleaños no tiene botón. |
| Música | 8/7 | 9 | 8 | Sonido sin probar; el mensaje de «entra en voz» no recuerda qué habías pedido. |
| Traducir (clic derecho) | 8/8 | 9 | 9 | Nada importante (límite visto solo en código). |
| Tickets en Discord | 9/8 | 9 | 8 | Tras abrir, sin botón para añadir detalle ni tiempo de respuesta. |
| Reportes y moderación en Discord | 8/8 | 9 | 8 | Avisos de «sin permiso» con dos formas distintas; expulsión sin «deshacer». |
| Configurar desde Discord | 7/7 | 8 | 8 | La portada de `/configurar` sigue siendo un bloque denso de iconos (🟢⚪⏸️ y zonas). |
| Inicio del panel | 8/8 | 8 | 9 | En móvil sigue midiendo 6.350 px: plegar «¿Qué quieres hacer?» y el mapa. |
| Bandeja de tickets y chat | 9/8 | 9 | 8 | Sin respuestas rápidas en la tarjeta. |
| Usuarios y valoraciones | 9/8 | 9 | 9 | Nada importante. |
| Ajustes de tickets | 8/8 | 8 | 8 | Dice «se guardan al instante» y sigue habiendo dos botones «Guardar». |
| Centro de mando | 8/8 | 8 | 8 | Acciones apagadas hasta elegir persona; aporta poco sobre Miembros. |
| Automoderador | 8/8 | 9 | 8 | «Probar un mensaje» funciona; el título se parte «Automoderad/or» en móvil (fallo D). |
| Reportes e historial de sanciones | 9/8 | 9 | 8 | Etiqueta «Aviso» repetida y hora con segundos en cada tarjeta. |
| Verificación | 8/8 | 8 | 9 | No se puede probar como miembro nuevo. |
| Roles y permisos | 9/8 | 9 | 9 | Nada importante. |
| Colores de nombre | 9/8 | 9 | 8 | Sin importar una paleta entera de un clic. |
| Encuestas, sorteos y eventos | 9/8 | 9 | 8 | Páginas largas; el formulario y lo ya lanzado van juntos. |
| Solicitudes al staff y presentaciones | 7/7 | 8 | 8 | Presentaciones sigue en 3.600 px y pide «Guardar configuración» aunque se guarda sola. |
| Mi cuenta de los miembros y presentación | 8/8 | 8 | 8 | 6.000 px en móvil; sin botón para publicar las dos cosas a la vez. |
| Niveles y XP | 9/8 | 9 | 8 | 5.450 px en móvil. |
| Temporadas y salón de la fama | 9/8 | 9 | 8 | Sin botón de prueba del salón. |
| Juegos y retos (dinámicas) | 9/8 | 9 | 9 | Nada importante. |
| Guardiana, mascotas y cartas | 7/8 | 8 | 8 | Ocho chips de comandos antes de lo útil; 2.950 px. |
| Casino, tienda y economía | 8/8 | 8 | 8 | No se puede buscar a una persona y darle o quitarle oro. |
| Bromas y apagados de juegos | 9/8 | 9 | 8 | Falta un ejemplo por broma. |
| Invitaciones, bump, página pública, votos, liga, red | 8/8 | 8 | 8 | Sin «Probar aviso» en bump y votos. |
| Directos y contadores | 8/8 | 8 | 8 | Sin probar aviso ni pegar varios enlaces. |
| Música y salas de voz | 8/8 | 8 | 8 | «Guardar cambios» junto a «Se guarda solo»; sin crear el canal generador con un botón. |
| Crear mensaje, embeds, anuncios, fijos, auto-respuestas | 9/8 | 9 | 8 | Queda «Guardar como preset». |
| Analítica, parte diario, uso y staff | 8/8 | 8 | 8 | Índice larguísimo (Analítica mide 6.650 px); sin rango ni exportar. |
| Registro de actividad | 9/8 | 9 | 8 | 6.500 px en móvil antes de «Ver más». |
| Categorías y canales | 9/8 | 9 | 8 | Sin copiar permisos a varios canales. |
| Perfil del bot | 8/7 | 8 | 8 | Solo propietarios; no visto en pantalla (la demo no abre esa sesión), revisado en código. |
| Comandos y prefijo | 8/8 | 8 | 7 | El texto del idioma manda pulsar «Guardar cambios» y al lado pone «Se guarda solo» (fallo E). |
| Copia de seguridad | 8/8 | 8 | 8 | Sigue sin enseñar qué cambiará antes de importar. |
| Grupo Propietario (4 pantallas) | 8/8 | 8 | 8 | Sin cambios; no visto en pantalla. |

| Fila | Comodidad | Calidad |
|---|---|---|
| Tono de los textos (bot y panel) | 9 (antes 8) | 8 (antes 7) |

### Resumen de la vuelta 3

- 72 filas. **Comodidad 8.68** (antes 8.51). **Calidad 8.36** (antes 8.25). Sin contar «Tono».
- Comodidad < 9: **23** filas (antes 31). Calidad < 9: **43** (antes 49). Con alguna de las dos: **45** (antes 49).
- Las peores (8/7): Cartas de anime, Liga Sokyo, Comandos y prefijo.
- Los fallos A, B y F afectan también a filas que estaban en 9/9 (Cofres, /menu, Mascotas, Empezar de cero). No se han
  repuntuado, pero mientras no se arreglen su calidad es 8.

### Fallos reales nuevos

- ✅ (2.9.0) **A. «No tienes 🪙…» sin botones en cofres, sobres, liga y escudo** (se dio por hecho en 2.8.8 y sale en sus novedades).
  Reproducir: sin oro, `/jugar cofre abrir`, `/jugar carta abrir`, `/comunidad liga impulsar` o `/comunidad broma escudo`:
  solo sale «❔ ¿Cómo funciona?». Causa: `utils/navegacion.js` (línea 52) añade esa fila a los errores ❌ antes de que
  `utils/menciones.js` (línea 124) mire si el mensaje ya tiene botones, y entonces no pone «Recompensa diaria».
  `test/botonesOro.test.js` pasa porque prueba la función suelta.
- ✅ (2.9.0) **B. «Nuevo para ti» con «.,»**: «…tu primera mascota., 🧺 Tu granja…». Reproducir: abrir `/menu` con dos o más cosas
  recién desbloqueadas. `utils/menu.js:321` une con `', '` frases que ya acaban en punto (`utils/progreso.js`). Además
  queda un párrafo muy largo y ofrece «conseguir tu primera mascota» a quien ya la tiene.
- ✅ (2.9.0) **C. `/mascotas expedicion` con la mascota fuera no dice cuándo vuelve** (también se dio por hecho en 2.8.8):
  «❌ Está de expedición. Vuelve cuando termine.» `utils/expedicionGrupo.js:91` (y 126) llama a `textoFallo` sin minutos.
- ✅ (2.9.0) **D. Título partido en móvil**: «Automoderad / or» a 390 px (botón de vídeo en la cabecera, `Header.jsx`). A 360 px
  también Bienvenida, Sugerencias, Solicitudes, Presentaciones, Confesiones y Categorías. Era el fallo 3 de la vuelta 1.
- ✅ (2.9.0, el botón «Guardar» solo sale si el guardado automático está apagado o falla) **E. Comandos y prefijo se contradice**: «Se aplica al pulsar «Guardar cambios»» (`es.panel.js`, `botLanguageHint`) y al
  lado «Se guarda solo». El botón sigue en `TextsView.jsx` y en `TicketsAjustesView.jsx` (líneas 139 y 342), aunque 2.8.7
  anunció que ya no hacía falta.
- ✅ (2.9.0, `cuantos()` en `utils/numeros.js`) **F. Plurales con 1**: «1 jugadas» (`utils/casino.js:1042`), «1 sobres abiertos» (`utils/cartas.js:238`), «1 cofres
  abiertos» (`utils/cofres.js:284`), «tus 1 mascotas» (`utils/reinicioMascotas.js:321` y `331`).

### Tono

No quedan rayas largas, «¡Listo!», «sin pelearte», «Ideal para…», «¡Así da gusto!» ni «¡Sé el primero!». Queda:

- ✅ (2.9.0) `es.panel.js:801` «El pulso rápido de tu soporte»; `:2691` «una radiografía completa»; `:1269` «más actividad sin esfuerzo».
- ✅ (2.9.0) «a tu gusto» repetido unas doce veces (`es.panel.js:510, 648, 894, 1990, 2063, 2185, 2461, 2862, 2938, 3736`).
- ✅ (2.9.0) `en.panel.js:293` «Real-time voting with live result bars».
- ✅ (2.9.0, «plantilla») «Guardar como preset» (anglicismo, en Anuncios).
- ✅ (2.9.0) `utils/bromas.js:98` «No tienes 🪙 300: cuesta eso y te faltan 🪙 300» → «Cuesta 🪙 300 y te faltan 🪙 300».
- ✅ (2.9.0) `utils/menu.js:321`: el bloque «Nuevo para ti» (tres emojis y tres negritas en un párrafo).
- Varios emojis por mensaje todavía en los primeros pasos de `/menu` y en la «Casa de mascotas» de `/mascotas menu`.

### Hecho en 2.9.2

- ✅ `cuantos()`/`por()` (`utils/numeros.js`) en la liga, la lotería, el resumen diario, el cohete, Minas, la carrera, Plinko,
  clanes, salas de voz y más; tests en `test/plurales.test.js`.
- ✅ Tono: sin «al instante», «de un vistazo», «with ease», «Unlock», «Great for» ni «a tu gusto»; 214 títulos de guías y
  recorridos del panel sin emoji; «Centro de mando» en minúscula.
- ✅ La demo ya abre la sesión de propietario (el token lleva `owner`) y «Perfil del bot» carga (el Discord simulado tiene
  `client.rest`). Vistos a 390 y 1440 px: Propietario (4 pantallas) y Perfil del bot.

### Hecho en 2.9.3

- ✅ Centro de mando: sin persona elegida, «Sancionados hace poco» (abre su ficha); «0 tipos» resaltado con «Crear los 4 habituales».
- ✅ Mi cuenta: «Publicar las dos» (presentación + botón en el mismo canal); el bloque «Cómo es el mensaje» empieza cerrado;
  tras publicar, el bloque ya no sigue en «Sin publicar» (`useDashboard` leía `panelTickets`).
- ✅ Directos: pegar varios enlaces a la vez (cada uno a su plataforma; los que fallan o no caben se quedan en la caja).
  «Probar» de cada fuente ya existía.
- ✅ Cabecera de cada sección: 3 comandos y «+N más» (Guardiana/mascotas/cartas tenía 8 chips antes de lo útil).
- ✅ Inicio en móvil: 6.050 → 4.680 px (9 funciones, las apagadas primero, «Ver las N»); saludo en una línea y sin emoji.

### Hecho en 2.9.4

- ✅ Clanes: `/clan invitar` (botón `cln_inv:` solo para el invitado; caduca a las 24 h o si quien invitó ya no está).
- ✅ Cumpleaños: botón «Guardar/Cambiar mi cumpleaños» en `/cumple lista` (ventana `cump_modal`).
- ✅ Salas de voz: «Crear el canal ➕ Crear sala» sin generadores (ruta `voztemporal/generador`, área música) y
  «Crear canal nuevo» en el desplegable del generador.
- ✅ Historial de sanciones: sin «Aviso · Aviso» y hora sin segundos.

### Lo que falta, por orden (más nota con menos trabajo)

1. ✅ (2.9.0) Fallo A: que la fila «❔» no impida poner los botones de oro (y una prueba con los dos envoltorios). Sube Cartas, Liga, Bromas, Cofres.
2. ✅ (2.9.0) Fallos B, C y F: tres arreglos de texto de pocas líneas.
3. ✅ (2.9.0) Fallo E: quitar los «Guardar» donde ya se guarda solo (también Música, Presentaciones, Casino…) o cambiar la pista del idioma. Sube ~5 filas.
4. ✅ (2.9.0) Fallo D: que el título no se parta (esconder el botón de vídeo en móvil o bajarlo de la barra).
5. ✅ (2.9.0; además el botón «Vender en el mercado» de una carta cortaba su id en «a» y acababa en «No tienes esa carta») Botones sueltos: «Recordármelo» cuando `/diario` ya está cogido, desplegable en `intercambiar`, `mercado vender` sin «No tienes esa carta», `/ranking` vacío con «cómo se gana XP».
6. Móvil largo: Inicio, Mi cuenta, Analítica, Registro y Niveles (5.400 a 6.600 px): plegar más.
7. (✅ 2.9.1: «Probar aviso» en bump y votos, «Ver qué cambiará» antes de importar, «Exportar CSV» en Analítica y errores del perfil del bot en el idioma del panel. Falta: invitar al clan, dar/quitar oro (decide el dueño), probar aviso de directos, probar la verificación) Funciones que faltan (más trabajo): invitar al clan, dar o quitar oro, «Probar aviso» (bump, votos, directos), ver cambios antes de importar, probar la verificación.

## Vuelta 4 (2.9.1, 26 de diciembre de 2026)

Cómo se probó: `npm test` (1.436, todos bien), lint y build del panel; simulador (1.561 interacciones, 64 comandos, 0 fallos;
181 eventos: 178 bien, 1 «raro»), transcripción leída; panel con la demo en Chromium a 390 y 1440 px (46 secciones, sin errores
ni desbordes a lo ancho); probados «Probar aviso» (votos), «Exportar CSV» y «Ver qué cambiará». No vistos: Propietario y Perfil
del bot (el enlace de propietario de la demo enseña «solo para el propietario»), sonido, Discord real, pagos.

| Función / sección | Vuelta 3 | Comodidad | Calidad | Qué falta para 9 |
|---|---|---|---|---|
| /ayuda | 9/8 | 9 | 8 | Portada apretada: mucha negrita y texto antes del desplegable. |
| Oro: /diario, /votar, /ricos | 9/8 | 9 | 9 | Nada importante. |
| Casino (juegos en mesa) | 9/8 | 9 | 8 | El resultado sigue tapado en spoiler sin poder destaparlo siempre. |
| Casino en canal | 9/8 | 9 | 8 | Carrera con «×3.13» (punto) en botones y apuestas vacías como «—». |
| Cartas de anime | 8/7 | 9 | 8 | Sin oro para sobre no dice cuánto te falta (fallo C). |
| Mercado de cartas | 8/8 | 9 | 8 | `/jugar mercado vender` pide precio a ciegas y, si la carta no casa, empieza con «❌». |
| Combates | 9/8 | 9 | 9 | Nada importante. |
| Granja, casa, guardería, expediciones | 8/8 | 8 | 9 | Falta «recoger todo» y un botón en lo bloqueado (casa, guardería). |
| Guardiana del servidor | 8/8 | 8 | 8 | Con huevo, 9 subcomandos contestan lo mismo: listar solo ver y votar. |
| Liga Sokyo | 8/7 | 9 | 8 | «+1 puntos de Liga (ya sois 1)» (fallo A). |
| Clanes | 9/8 | 9 | 8 | No se puede invitar a alguien. |
| Bromas de oro | 8/8 | 9 | 9 | Nada importante. |
| Temporadas y niveles | 9/8 | 9 | 9 | Nada importante. |
| Buscar grupo, cumpleaños, ausente, recordatorios | 9/8 | 9 | 8 | Cambiar el cumpleaños no tiene botón. |
| Música | 9/8 | 9 | 8 | Sonido sin probar; «entra en voz» no recuerda qué habías pedido. |
| Tickets en Discord | 9/8 | 9 | 8 | Tras abrir, sin botón para añadir detalle ni tiempo de respuesta. |
| Reportes y moderación en Discord | 9/8 | 9 | 8 | «Sin permiso» sigue escrito de varias formas; expulsión sin deshacer. |
| Configurar desde Discord | 8/8 | 8 | 8 | La portada de `/configurar` sigue siendo un bloque denso de iconos por zonas. |
| Inicio del panel | 8/9 | 8 | 9 | En móvil mide 6.350 px y el saludo ocupa dos líneas con el botón de vídeo encima. |
| Bandeja de tickets y chat | 9/8 | 9 | 8 | La tarjeta sigue sin respuestas rápidas. |
| Ajustes de tickets | 8/8 | 9 | 9 | Nada importante (ya no hay botones «Guardar»). |
| Centro de mando | 8/8 | 8 | 8 | Sin persona elegida aporta poco sobre Miembros; «0 tipos disponibles» no resalta qué hacer. |
| Automoderador | 9/8 | 9 | 9 | Nada importante (título entero en móvil). |
| Reportes e historial de sanciones | 9/8 | 9 | 8 | «Aviso» repetido y hora con segundos en cada tarjeta. |
| Verificación | 8/9 | 8 | 9 | No se puede probar como miembro nuevo; 4.000 px en móvil. |
| Colores de nombre | 9/8 | 9 | 8 | Sin importar una paleta entera de un clic. |
| Encuestas, sorteos y eventos | 9/8 | 9 | 8 | El formulario y lo ya lanzado van juntos; páginas largas. |
| Solicitudes al staff y presentaciones | 8/8 | 8 | 9 | Presentaciones sigue en 3.560 px en móvil. |
| Mi cuenta de los miembros y presentación | 8/8 | 8 | 8 | 6.000 px en móvil; sin botón para publicar las dos cosas a la vez. |
| Niveles y XP | 9/8 | 9 | 8 | 5.400 px en móvil. |
| Temporadas y salón de la fama | 9/8 | 9 | 8 | Sin botón de prueba del salón. |
| Guardiana, mascotas y cartas | 8/8 | 8 | 8 | Ocho chips de comandos antes de lo útil; 2.950 px. |
| Casino, tienda y economía | 8/8 | 9 | 9 | Nada importante. |
| Bromas y apagados de juegos | 9/8 | 9 | 9 | Nada importante. |
| Invitaciones, bump, página pública, votos, liga, red | 8/8 | 9 | 9 | Nada importante («Probar aviso» y «Enviado al canal» funcionan). |
| Directos y contadores | 8/8 | 8 | 8 | Sin probar el aviso de directos ni pegar varios enlaces. |
| Música y salas de voz | 8/8 | 8 | 9 | Salas de voz: sin crear el canal generador con un botón. |
| Crear mensaje, embeds, anuncios, fijos, auto-respuestas | 9/8 | 9 | 9 | Nada importante («Guardar como plantilla»). |
| Analítica, parte diario, uso y staff | 8/8 | 8 | 9 | Ya exporta CSV; el índice y la página (6.650 px) siguen larguísimos. |
| Registro de actividad | 9/8 | 9 | 8 | 6.500 px en móvil antes de «Ver más». |
| Categorías y canales | 9/8 | 9 | 8 | Sin copiar permisos a varios canales. |
| Perfil del bot | 8/8 | 8 | 8 | No visto en pantalla (la demo no abre la sesión de propietario). |
| Comandos y prefijo | 8/7 | 9 | 9 | Nada importante (ya no se contradice). |
| Copia de seguridad | 8/8 | 9 | 9 | Nada importante («Ver qué cambiará» funciona). |
| Grupo Propietario (4 pantallas) | 8/8 | 8 | 8 | No visto en pantalla; sin cambios. |
| Cofres (fila 9/9) | 9/9 | 9 | 8 | Sin oro no dice cuánto falta, aunque las novedades 2.9.0 lo dicen (fallo C). |
| /menu (fila 9/9) | 9/9 | 9 | 9 | Nada importante («Nuevo para ti» arreglado). |
| Mascotas (fila 9/9) | 9/9 | 9 | 9 | Nada importante (la expedición ya dice cuándo vuelve). |
| Empezar de cero (fila 9/9) | 9/9 | 9 | 9 | Nada importante (singular correcto). |

| Fila | Comodidad | Calidad |
|---|---|---|
| Tono de los textos (bot y panel) | 9 (antes 9) | 8 (antes 8) |

### Resumen de la vuelta 4

- 72 filas. **Comodidad 8.81** (antes 8.68). **Calidad 8.61** (antes 8.36). Sin contar «Tono».
- Comodidad < 9: **14** filas (antes 23). Calidad < 9: **28** (antes 43). Con alguna de las dos: **34** (antes 45).
- Las peores (8/8): Guardiana del servidor, Configurar desde Discord, Centro de mando, Mi cuenta de los
  miembros, Guardiana/mascotas/cartas (panel), Directos y contadores, Perfil del bot y Propietario. Ya no queda ningún 7.

### Fallos reales nuevos (o que quedan)

- ✅ **A. Liga con 1 punto.** `/comunidad liga impulsar` con 20 de oro: «**+1** puntos de Liga (ya sois **1**)». Sobra el plural y
  «ya sois 1» parece que habla de personas, cuando es el total de puntos del servidor. `slash/league.js:36`.
- ✅ **B. Punto decimal en español.** `/casino carrera`: botones «Caballo ×3.13» (`utils/casino.js:913`), la ventana «cuota ×3.13»
  (`utils/casino.js:990`) y la guía (`utils/casinoAyuda.js:131`). En Minas, «Retirarme ×1.24» (`utils/casino.js:640`, visto en
  código). La 2.9.1 solo arregló los premios gordos de la semana.
- ✅ **C. Sin oro para cofre o sobre no se dice cuánto falta.** Sin oro, `/jugar cofre abrir` o `/jugar carta abrir`: «No tienes
  🪙 500 para el cofre básico.» Los botones ya salen, pero las novedades 2.9.0 prometen que «dicen cuánto te falta».
  `utils/cofres.js:173`, `utils/cartas.js:38`.
- ✅ **D. «1 boletos vendidos»** en `/casino loteria` con un solo boleto. `utils/casinoExtra.js:486` (visto en código).

### Tono

Siguen sin aparecer rayas largas, «¡Listo!» ni eslóganes fuertes en el bot. Queda, poco y sobre todo en el panel:

- «al instante» repetido: `es.panel.js:270, 394, 592, 820, 887, 915, 921, 2367, 2628`.
- «de un vistazo» / «at a glance»: `es.panel.js:801, 1404`; `en.panel.js:316, 508, 801, 1401, 1404`.
- `es.panel.js:592` «Moderación rápida desde un único lugar» y `en.panel.js:592` «from a single place».
- `en.panel.js:265` «with ease», `:1305` «Unlock 8 unique themes», `:448` y `:760` «Great for».
- `utils/cuenta.js:133` «cámbiale el estilo a tu gusto» (quedó al quitar los del panel).
- Emoji delante de muchos títulos de guías y recorridos del panel (`es.panel.js:385` «📊 Inicio», `:591` «⚖️ Centro de
  Mando», y unos 120 más), que la guía de textos da como patrón a evitar. «Centro de Mando» además va con mayúscula de más.

### Lo que falta, por orden (más nota con menos trabajo)

1. ✅ (2.9.2) Fallos A, B, C y D: cuatro arreglos de pocas líneas. Suben Liga, Casino en canal, Cartas y Cofres.
2. ✅ (2.9.4) Historial de sanciones: quitar la etiqueta «Aviso» repetida y los segundos.
3. ✅ (2.9.2) `/configurar`: portada corta (solo zonas; las funciones al elegir zona).
4. ✅ (2.9.2) Guardiana en huevo: un solo aviso que diga qué se puede hacer ya (ver y votar) y listar solo eso.
5. (2.9.4: cumpleaños ✅) Botones sueltos: cambiar cumpleaños, añadir detalle tras abrir ticket, comprar/abrir desde casa y guardería bloqueadas.
6. Unificar la frase de «sin permiso» en moderación y roles.
7. (2.9.3: Inicio y Mi cuenta ✅) Panel largo en móvil: plegar más Inicio, Analítica, Registro, Mi cuenta y Niveles.
8. ✅ (2.9.2) Tono: repasar «al instante», «de un vistazo» y los emojis de los títulos de las guías.
9. (2.9.4: invitar al clan ✅, canal generador ✅; «Probar» de directos ya existía) Más trabajo: invitar al clan, «Probar aviso» de directos, crear el canal generador de voz, respuestas rápidas en la tarjeta
   del ticket, probar la verificación, recoger todo en la granja.

## Vuelta 5 (2.9.4, 26 de diciembre de 2026)

Cómo se probó: `npm test` (1.443, todos bien), lint y build del panel; simulador (1.576 interacciones, 64 comandos, 0 fallos;
181 eventos: 178 bien, 1 «raro»), transcripción leída; panel con la demo en Chromium a 390 y 1440 px (70 secciones, con la
sesión de dueño y la de propietario, sin errores de consola ni desbordes a lo ancho); «Propietario» y «Perfil del bot» vistos
por fin. No probados: sonido, Discord real, pagos. Se repuntúan las 34 filas que en la vuelta 4 tenían alguna nota < 9.

| Función / sección | Vuelta 4 | Comodidad | Calidad | Qué falta para 9 |
|---|---|---|---|---|
| /ayuda | 9/8 | 9 | 8 | Portada apretada: mucha negrita y un párrafo largo antes del desplegable. |
| Casino (juegos en mesa) | 9/8 | 9 | 8 | Resultado tapado en spoiler sin poder destaparlo siempre; «Últimas **1** partidas» (fallo A). |
| Casino en canal | 9/8 | 9 | 9 | Nada importante (la carrera ya pone «×3,13»). |
| Cartas de anime | 9/8 | 9 | 9 | Nada importante (ya dice cuánto falta). |
| Mercado de cartas | 9/8 | 9 | 8 | `mercado vender` exige precio a ciegas y sin la carta empieza con «❌»; las demás de cartas no. |
| Granja, casa, guardería, expediciones | 8/9 | 8 | 9 | Casa y guardería cerradas no traen botón (abrir cofre, cuidar). |
| Guardiana del servidor | 8/8 | 9 | 9 | Nada importante (en huevo dice qué se puede hacer y trae «Ir a votar»). |
| Liga Sokyo | 9/8 | 9 | 9 | Nada importante («+1 punto»). |
| Clanes | 9/8 | 9 | 9 | Nada importante (`/clan invitar` con botón). |
| Buscar grupo, cumpleaños, ausente, recordatorios | 9/8 | 9 | 9 | Nada importante (botón de cumpleaños). |
| Música | 9/8 | 9 | 8 | Sonido sin probar; «entra en voz» no recuerda qué habías pedido. |
| Tickets en Discord | 9/8 | 9 | 8 | Tras abrir, sin botón para añadir detalle ni tiempo de respuesta. |
| Reportes y moderación en Discord | 9/8 | 9 | 8 | «Sin permiso» escrito de cuatro formas (`/banear`, `/desbanear`, `/historial`, `/configurar`). |
| Configurar desde Discord | 8/8 | 9 | 9 | Nada importante (portada corta: seis zonas con cuántas van encendidas). |
| Inicio del panel | 8/9 | 8 | 8 | 4.990 px en móvil: las 7 tarjetas de «¿Qué quieres hacer?» salen abiertas; el saludo se corta («¡Hola, Nébula Ga…») junto al botón de vídeo. |
| Bandeja de tickets y chat | 9/8 | 9 | 8 | La tarjeta sigue sin respuestas rápidas. |
| Centro de mando | 8/8 | 9 | 9 | Nada importante («Sancionados hace poco» y «Crear los 4 habituales», aunque este sale repetido). |
| Reportes e historial de sanciones | 9/8 | 9 | 8 | Un aislamiento ya caducado sigue ofreciendo «Revocar» (fallo C). |
| Verificación | 8/9 | 8 | 9 | No se puede probar como miembro nuevo; 4.000 px en móvil. |
| Colores de nombre | 9/8 | 9 | 9 | Nada importante («Añadirlos todos» ya existe; la nota anterior pedía lo que ya estaba). |
| Encuestas, sorteos y eventos | 9/8 | 9 | 8 | El formulario y lo ya lanzado van juntos; el sorteo enseña siempre multiplicadores e invitaciones. |
| Solicitudes al staff y presentaciones | 8/9 | 8 | 9 | Presentaciones: 3.560 px en móvil con varios bloques abiertos. |
| Mi cuenta de los miembros y presentación | 8/8 | 9 | 8 | 2.760 px y «Publicar las dos»; «Cómo es el mensaje» sale dos veces seguidas (fallo E). |
| Niveles y XP | 9/8 | 9 | 8 | 5.400 px; el ranking pone «40069 XP» sin separar miles (fallo F). |
| Temporadas y salón de la fama | 9/8 | 9 | 8 | La XP se formatea con el idioma del navegador, no del panel (fallo F); sin prueba del salón. |
| Guardiana, mascotas y cartas | 8/8 | 9 | 9 | Nada importante (3 comandos y «+N más»). |
| Directos y contadores | 8/8 | 9 | 9 | Nada importante (a 390 px la pestaña «RSS» queda cortada en el borde). |
| Música y salas de voz | 8/9 | 8 | 9 | Encender salas de voz no se guarda hasta «Guardar cambios», 1.200 px más abajo (fallo B). |
| Analítica, parte diario, uso y staff | 8/9 | 8 | 9 | Analítica: 6.650 px, con un índice de 15 entradas antes de la primera cifra. |
| Registro de actividad | 9/8 | 9 | 8 | 6.700 px en móvil; cada tarjeta repite su título dentro (visto con datos de la demo). |
| Categorías y canales | 9/8 | 8 | 8 | En móvil los nombres se cortan («# 📋・regis…», «# 💡・suge…»); sin copiar permisos a varios. |
| Perfil del bot | 8/8 | 9 | 9 | Nada importante (vista previa clara y aviso de que cambia el bot entero). |
| Grupo Propietario (4 pantallas) | 8/8 | 8 | 8 | Funciones: 9.300 px con todo abierto y título cortado; Mensaje de entrada: botón vacío y «Todo guardado» de sobra (fallo D). |
| Cofres | 9/8 | 9 | 9 | Nada importante. |

| Fila | Comodidad | Calidad |
|---|---|---|
| Tono de los textos (bot y panel) | 9 (antes 9) | 8 (antes 8) |

### Resumen de la vuelta 5

- 72 filas. **Comodidad 8.89** (antes 8.81). **Calidad 8.78** (antes 8.61). Sin contar «Tono».
- Comodidad < 9: **8** filas (antes 14). Calidad < 9: **16** (antes 28). Con alguna de las dos: **21** (antes 34).
- Las peores (8/8): Inicio, Categorías y canales y Grupo Propietario.

### Fallos reales nuevos

- ✅ (2.9.5) **A. «Últimas 1 partidas».** `/casino stats` tras una sola jugada. `utils/casinoExtra.js:582`.
- ✅ (2.9.5: se guarda sola; Acceso y Página pública, que siguen con su botón, lo llevan pegado abajo con cambios sin guardar y el borrador se escribe aunque se salga en seguida) **B. Salas de voz: el interruptor parece encendido y no lo está.** Panel → Música y voz → Salas de voz a 390 px, pulsar
  «Activar canales de voz temporales»: no se manda nada, «Cambios sin guardar · pulsa «Guardar»» queda en y≈2.060 (pantalla de
  844) y arriba sigue «está apagada». Si se toca en los 2 primeros segundos y se cambia de sección, el cambio se pierde sin
  borrador (reproducido; esperando 5 s sí se recupera). `VozTemporalView.jsx:121` (`manual: true`) y `useAutoguardado.js`
  (el borrador solo se escribe si ya se ha mirado el anterior).
- ✅ (2.9.5) **C. «Revocar» en un aislamiento caducado.** Historial de sanciones: aislamiento de 1 h de hace cuatro días con botón
  «Revocar». `RegistroSancionesView.jsx:197` no mira `expiraEn`.
- ✅ (2.9.5) **D. Mensaje de entrada (propietario): botón gris vacío** junto a «🌐 English» en la vista previa (se pinta un 4.º botón y
  solo hay 3: `OwnerEntradaView.jsx:101`). Debajo, «Se guarda solo» y además el botón apagado «Todo guardado».
- ✅ (2.9.5) **E. «Cómo es el mensaje» dos veces.** Mi cuenta de los miembros: tarjeta dentro de «Publicar» y, justo debajo, bloque
  plegado con el mismo título. `MiCuentaView.jsx:196` y `:214`.
- ✅ (2.9.5; también Analítica) **F. Cifras de XP.** «40069 XP» en Niveles (`NivelesView.jsx:434`) y `p.xp.toLocaleString()` sin idioma en Temporadas
  (`TemporadasView.jsx:108`): en un navegador en inglés el panel en español pone «5,724».
- ✅ (2.9.5; también Mi cuenta) **G. `/nivel` sin XP dice «puesto #1»** mientras `/ranking` dice que no hay nadie. `comandos/nivel.js:35`.
- ✅ (2.9.5: la etiqueta solo con su corona hasta 1536 px) **H. Título cortado con la cuenta de propietario** a 1440 px («Interruptores de funci…», por la etiqueta «Cuenta de Dueño»).
- Visto solo en código: a un administrador, «entra en un canal de voz» puede ofrecerle el contador «👥 Miembros» (se salta el
  «Conectar» denegado). `utils/musica.js:262`.

### Tono

Sin rayas largas, «¡Listo!», «al instante», «sin esfuerzo» ni «a tu gusto». Queda:

- ✅ (2.9.5, y «Desbloquea todo Sokyo» del botón de subir) `es.panel.js:247` «Sube de plan y desbloquea todo el potencial de Sokyo.» y `en.panel.js:247` «unlock the full power of
  Sokyo». Es la frase que más suena a IA.
- ✅ (2.9.5) `es.panel.js:834` «De un vistazo: en qué plan estás…» y `en.panel.js:834` «At a glance: …».
- ✅ (2.9.5 en `/menu` y `/mascotas menu`; quedan Bromas y «Clave de soporte») Varios emojis por mensaje, contra la guía: primeros pasos de `/menu`, «Casa de mascotas» de `/mascotas menu`, las reglas de
  Bromas y la «Clave de soporte» del panel.

### Lo que falta, por orden (más nota con menos trabajo)

1. ✅ (2.9.5) Fallos A, C, D, E y F: arreglos de pocas líneas. Suben Historial, Mi cuenta, Niveles, Temporadas y parte de Propietario.
2. ✅ (2.9.5) Fallo B: que el interruptor de salas de voz se guarde al pulsarlo (o barra fija «Guardar» arriba o pegada abajo).
3. ✅ (2.9.5) Móvil: nombres de canal enteros en «Categorías y canales» (acciones en un menú o en segunda línea).
4. ✅ (2.9.5 Inicio e Interruptores; 2.9.6 Analítica, Registro y ranking de Niveles; queda Presentaciones) Plegar por defecto: Inicio («¿Qué quieres hacer?»), Interruptores de funciones, Analítica y Presentaciones.
5. ✅ (2.9.6: casa y guardería cerradas, respuestas rápidas en la tarjeta y «Recoger todo» con expediciones; queda añadir detalle tras abrir ticket) Botones sueltos: casa y guardería cerradas, añadir detalle tras abrir ticket, respuestas rápidas en la tarjeta.
6. ✅ (2.9.6, `utils/sinPermiso.js`) Una sola frase de «sin permiso».
7. ✅ (2.9.5) Tono: la frase de «todo el potencial», «De un vistazo» y menos emojis en `/menu` y `/mascotas menu`.

### Hecho tras la vuelta 5 (arreglador, 2.9.5 a 2.9.7)

- ✅ Inicio (móvil: «¿Qué quieres hacer?» compacto, saludo en dos líneas), Categorías y canales (nombre entero en el móvil),
  Propietario (Funciones recogidas salvo lo pausado, Mensaje de entrada sin botón vacío ni «Todo guardado», título entero).
- ✅ Analítica (gráficas recogidas en el móvil), Registro (de 15 en 15), Niveles (ranking de 10 en 10), Presentaciones
  (aprobación recogida), «En esta sección» corto en el móvil.
- ✅ Mercado: `vender` sin carta ni precio a ciegas. Tickets en Discord: el saludo dice qué hacer. Sorteos: «Más opciones».
- ✅ Tono: Bromas y «Clave de soporte» sin emojis en cada línea; portada de `/ayuda` más corta.
- Sin ✅: probar la verificación como miembro nuevo, tiempo de respuesta al abrir ticket, copiar permisos a varios canales,
  spoiler del casino, música («entra en voz» recuerda lo pedido) y el contador «👥 Miembros» de `utils/musica.js:262`.

## Vuelta 6 (2.9.7, 26 de diciembre de 2026)

Cómo se probó: `npm test` (1.450, todos bien), lint y build del panel; simulador (1.579 interacciones, 64 comandos, 0 fallos;
181 eventos: 178 bien, 0 fallos, 1 «raro»: los comandos `!` no se cargan en el simulador), transcripción leída por trozos;
panel con la demo y sesión de propietario en Chromium a 390 y 1440 px (las secciones repuntuadas y las 4 de Propietario, sin
errores de consola ni desbordes a lo ancho). Salas de voz: el interruptor manda el `PUT` y sale «Guardado automáticamente».
No probados: sonido, Discord real, pagos, y el parte diario, uso y staff (no se han vuelto a mirar).

| Función / sección | Vuelta 5 | Comodidad | Calidad | Qué falta para 9 |
|---|---|---|---|---|
| /ayuda | 9/8 | 9 | 9 | Nada importante (portada corta antes de las zonas). |
| Casino (juegos en mesa) | 9/8 | 9 | 8 | Igual que en la vuelta 5: resultado tapado en spoiler sin opción para quitarlo. |
| Mercado de cartas | 9/8 | 9 | 9 | Nada importante (`vender` ya no pide precio a ciegas). |
| Granja, casa, guardería, expediciones | 8/9 | 9 | 8 | Granja «🪙 0/h» sin decir por qué (fallo G); guardería cerrada con 3 pasos y dos desplegables que aún no sirven. |
| Música | 9/8 | 9 | 8 | Sonido sin probar; «entra en voz» no recuerda lo pedido. |
| Tickets en Discord | 9/8 | 9 | 9 | Nada importante (el saludo dice qué hacer). |
| Reportes y moderación en Discord | 9/8 | 9 | 9 | Nada importante (una sola frase de «sin permiso»). |
| Inicio del panel | 8/8 | 8 | 8 | 3.460 px en móvil (antes 4.990), pero tres tarjetas seguidas para configurar (asistente, «Todo lo que puede hacer», «Estado de tu servidor») e iconos repetidos (fallo B). |
| Bandeja de tickets y chat | 9/8 | 9 | 9 | Nada importante (respuesta rápida en la tarjeta si hay alguna guardada). |
| Reportes e historial de sanciones | 9/8 | 9 | 9 | Nada importante (el aislamiento caducado ya no ofrece «Revocar»). |
| Verificación | 8/9 | 8 | 9 | No se puede probar como miembro nuevo; 3.650 px en móvil y descripciones largas. |
| Encuestas, sorteos y eventos | 9/8 | 9 | 9 | Nada importante («Más opciones» en sorteos). |
| Solicitudes al staff y presentaciones | 8/9 | 9 | 9 | Nada importante (menor: en el índice «Canales · Apagadas» se lee raro; «DM» aquí y «MD» en Niveles). |
| Mi cuenta de los miembros y presentación | 9/8 | 9 | 8 | «Botón fijo en un canal» dos veces seguidas y a media anchura en escritorio (fallo C). |
| Niveles y XP | 9/8 | 9 | 8 | Habla de `!nivel` (fallo E); 4.300 px en móvil. |
| Temporadas y salón de la fama | 9/8 | 9 | 9 | Nada importante. |
| Música y salas de voz | 8/9 | 9 | 9 | Nada importante (menor: «Publicar / actualizar panel» gris sin decir qué falta). |
| Analítica, parte diario, uso y staff | 8/9 | 9 | 8 | El subtítulo de Analítica habla solo de tickets (fallo A). |
| Registro de actividad | 9/8 | 9 | 8 | «Registros de auditoría» y «Registro de auditoría» uno encima de otro (fallo H). |
| Categorías y canales | 8/8 | 9 | 9 | Nada importante (nombres enteros; sigue sin copiar permisos a varios). |
| Grupo Propietario (4 pantallas) | 8/8 | 9 | 9 | Nada importante. |
| Ajustes de tickets (baja desde 9/9) | 9/9 | 9 | 8 | La vista previa manda ejecutar `!sokyo` y la categoría sale en inglés (fallos D y F). |

| Fila | Comodidad | Calidad |
|---|---|---|
| Tono de los textos (bot y panel) | 9 (antes 9) | 8 (antes 8) |

Las filas 9/9 tocadas en 2.9.5 a 2.9.7 (mascotas y «Recoger todo», `/ayuda`, mercado, tickets y «sin permiso») no han bajado.

### Resumen de la vuelta 6

- 72 filas. **Comodidad 8.97** (antes 8.89). **Calidad 8.88** (antes 8.78). Sin contar «Tono».
- Comodidad < 9: **2** filas (antes 8). Calidad < 9: **9** (antes 16). Con alguna de las dos: **10** (antes 21).
- La peor: Inicio del panel (8/8).

### Fallos reales nuevos

- **A. Subtítulo de Analítica equivocado.** Panel → Analítica: bajo el título (escritorio) pone «Métricas de tus tickets:
  volumen, urgencias, motivos y satisfacción» y la sección es de todo el servidor. `es.panel.js:250`, `en.panel.js:250`.
- **B. Icono repetido en Inicio.** Las tarjetas «⚡ Deja Sokyo listo en 1 minuto» y «🧩 Todo lo que puede hacer Sokyo» ya
  tienen su icono al lado y el título lo vuelve a poner. `es.panel.js:3148` y `:3495`; `en.panel.js:3142` y `:3489`.
- **C. Título doble en «Mi cuenta de los miembros».** El bloque plegable «Botón fijo en un canal» y, dentro, una tarjeta con
  el mismo título (la de «Presentación de Sokyo» no lo repite); a 1440 px esa tarjeta ocupa la mitad. `MiCuentaView.jsx`.
- **D. `!sokyo` en Ajustes de tickets.** Bajo la vista previa: «Así se verá el panel cuando ejecutes !sokyo en Discord», y
  debajo «Ya no hace falta escribir !sokyo». `es.panel.js:2573`, `en.panel.js:2567`.
- **E. `!nivel` en Niveles.** «Tarjeta de rango: … y en !nivel». `es.panel.js:1870`, `en.panel.js:1869`.
- **F. «🗄️ Archived Tickets» en un servidor en español.** Ajustes de tickets → Mensaje para abrir tickets, campo de la
  categoría de cerrados. `models/ServidorConfig.js:79` (va por nombre: no renombrar la de quien ya la tiene).
- **G. Granja «🪙 0/h».** `/mascotas granja` con la única mascota de expedición: «Tus mascotas producen 🪙 0/h solas. Pulsa
  «Recoger»» sin decir que están fuera (y el botón apagado). `utils/granja.js:152`.
- **H. Dos bloques casi con el mismo nombre** en Registro de actividad, y «la pestaña de Logs». `es.panel.js:2626` y `:2639`.

### Tono

Sin «al instante», «todo el potencial» ni «De un vistazo». Queda:

- `es.panel.js:3148` y `:3199` (`en.panel.js:3142`, `:3193`): «⚡ Deja Sokyo listo en 1 minuto» suena a anuncio. Mejor
  «Configurar Sokyo (1 minuto)» sin emoji.
- `utils/onboarding.js:35` (en: `:18`): «⚡ Listo en 1 minuto», y ese mensaje al dueño lleva un emoji casi en cada línea.
- `es.panel.js:245`: «Todo lo que hace Sokyo: enciende lo que quieras», que en Inicio repite el título de la tarjeta.

### Lo que falta, por orden (más nota con menos trabajo)

1. Fallos A, B, D y E: solo textos. Suben Analítica, Ajustes de tickets y Niveles.
2. Fallos C y H: quitar un título y renombrar un bloque. Suben Mi cuenta y Registro.
3. Fallo G (línea «N de expedición: no producen») y, en la guardería cerrada, quitar los desplegables que no se pueden usar.
4. Inicio: juntar las tres tarjetas de «configurar» o plegar las que sobren cuando el servidor ya está en marcha.
5. F (categoría por idioma solo en servidores nuevos), opción para no tapar el resultado del casino, «entra en voz» que
   recuerde lo pedido y probar la verificación como miembro nuevo.

### Hecho tras la vuelta 6 (2.9.8)

- ✅ A. Subtítulo de Analítica: «Cómo va el servidor: miembros, mensajes, moderación y tickets».
- ✅ B. Inicio sin iconos repetidos («Configurar Sokyo (1 minuto)», «Todo lo que puede hacer Sokyo») y, con el servidor
  en marcha (más de 2 funciones encendidas), las dos tarjetas de configurar van juntas en una fila pequeña.
- ✅ C. Mi cuenta: el bloque «Botón fijo en un canal» ya no repite el título dentro y ocupa todo el ancho.
- ✅ D. Ajustes de tickets sin `!sokyo` («Así se verá el panel de tickets en Discord»).
- ✅ E. Niveles: «… y en /nivel».
- ✅ F. Categoría de tickets cerrados en el idioma del servidor («🗄️ Tickets archivados»). Si el servidor ya tenía la
  de inglés, el bot sigue usando esa (no crea otra).
- ✅ G. Granja con todas fuera: «Ahora no produce: tu mascota está de expedición…». Guardería cerrada: sin los dos
  desplegables y con una sola línea en vez de los 3 pasos.
- ✅ H. Registro: el bloque de ajustes se llama «Qué se apunta y dónde» y no repite el título dentro.
- ✅ Casino: «Casino: resultado sin tapar» en `/preferencias` y en Mi cuenta (juegos de una persona; los de varios
  siguen tapados). La pista del resultado lo dice.
- ✅ Música: `/play` fuera de la voz se apunta lo pedido y trae «▶️ Ya estoy dentro: poner «…»». Los botones de
  canales dicen «3 personas» (sin contar bots). Música apagada o sin rol DJ se dice antes que «entra en voz».
- ✅ Verificación probada como miembro nuevo en el simulador (modo botón: recibe el rol y al repetir «ya estás
  verificado»; modo captcha: ve el captcha y no recibe el rol).
- ✅ Tiempo de respuesta al abrir un ticket: «⏱️ El equipo suele responder en unos 20 min» (mediana de 30 días; los
  abiertos sin respuesta cuentan lo que llevan esperando; con menos de 3 respondidos no se dice nada).
- ✅ Copiar permisos a varios canales: al editar un canal, «Copiar estos permisos a otros canales» (se juntan con los
  de cada canal: los demás roles y miembros se quedan).
- ✅ Tono: «⚡ Deja Sokyo listo en 1 minuto», «⚡ Listo en 1 minuto» (ahora «Primeros pasos (1 minuto)» y el mensaje al
  dueño con menos emojis) y «enciende lo que quieras» cambiados.
- Sin ✅: Inicio y Verificación siguen largos en el móvil; sonido sin probar (no se puede desde la nube).

## Vuelta 7 (2.9.8, 26 de diciembre de 2026)

**No todas las filas llegan a 9 en comodidad: quedan 2 con un 8 (Inicio del panel y Verificación).**

Cómo se probó: `npm test` (1.454, todos bien), lint y build del panel; simulador (1.585 interacciones, 64 comandos, 0 fallos;
182 eventos: 179 bien, 0 fallos, 1 «raro»: los comandos `!` no se cargan en el simulador), transcripción leída por trozos;
panel con la demo (sesión de dueño, «Nébula Gaming») en Chromium a 390 y 1440 px: Inicio, Verificación, Ajustes de tickets,
Mi cuenta, Niveles, Analítica, Parte diario, Uso, Staff, Registro, Canales, Salas de voz, Solicitudes y Presentaciones, sin
errores de consola ni desbordes a lo ancho. «Copiar estos permisos» solo se revisó en el código (no conseguí abrir en la demo
un canal con permisos de rol). No probados: sonido, Discord real y pagos.

| Función / sección | Vuelta 6 | Comodidad | Calidad | Qué falta para 9 |
|---|---|---|---|---|
| Casino (juegos en mesa) | 9/8 | 9 | 9 | Nada importante (se puede ver sin tapar y la pista dice cómo). |
| Granja, casa, guardería, expediciones | 9/8 | 9 | 9 | Nada importante (la granja parada dice por qué; guardería cerrada limpia). |
| Música | 9/8 | 9 | 9 | Nada importante («Ya estoy dentro» pone lo pedido). Sonido sin probar. |
| Inicio del panel | 8/8 | 8 | 9 | 3.260 px en móvil y 11 bloques; lo primero es «En esta sección» (tres atajos a bloques secundarios) por encima de los tickets abiertos; «Mapa del panel» repite «¿Qué quieres hacer?». |
| Verificación | 8/9 | 8 | 9 | 3.700 px en móvil, descripciones largas (9 líneas en «Aprobación del staff») y «Publicar panel» gris sin decir qué falta (sin rol o sin canal). |
| Mi cuenta de los miembros y presentación | 9/8 | 9 | 9 | Nada importante. |
| Niveles y XP | 9/8 | 9 | 9 | Nada importante (ya dice `/nivel`). |
| Analítica, parte diario, uso y staff | 9/8 | 9 | 8 | «Por tipo» enseña claves internas: «timeout», «expulsion» sin tilde (fallo A). Menor: horas en UTC. |
| Registro de actividad | 9/8 | 9 | 9 | Nada importante. |
| Ajustes de tickets | 9/8 | 9 | 9 | Nada importante (menores: fallo C). |

| Fila | Comodidad | Calidad |
|---|---|---|
| Tono de los textos (bot y panel) | 9 (antes 9) | 8 (antes 8) |

Filas 9/9 tocadas en 2.9.8 (tickets en Discord, canales, casino, música y mascotas): ninguna ha bajado.

### Resumen de la vuelta 7

- 72 filas. **Comodidad 8.97** (antes 8.97). **Calidad 8.99** (antes 8.88). Sin contar «Tono».
- Comodidad < 9: **2** filas (Inicio del panel, Verificación). Calidad < 9: **1** (Analítica). Con alguna de las dos: **3** (antes 10).

### Fallos nuevos

- ✅ (2.9.9) **A. Claves internas en Analítica.** Panel → Analítica → «Por tipo» (moderación): las barras ponen «aviso», «timeout»,
  «expulsion», «ban». Deberían ser «Aviso», «Aislamiento», «Expulsión», «Ban». `utils/analitica.js:142` y `:259`,
  `AnaliticaView.jsx:422`.
- ✅ (2.9.9, con test) **B. El tiempo de respuesta cuenta el ticket recién abierto.** `events/interactionCreate.js:109` crea el ticket antes de
  llamar a `tipicoDe` (`:130`), y entra como «abierto sin respuesta» con 0 minutos. Con 3 tickets respondidos a los 10, 20 y
  30 min sale 15 en vez de 20 (probado con `medianaPrimeraRespuesta`), y con la caché de 30 min se queda así un rato. Basta
  con no contar el ticket que se está abriendo.
- ✅ (2.9.9) **C. Menores en Ajustes de tickets.** La pista de la categoría manda a «Reglas y control», que es el título de una tarjeta
  escondida dentro del bloque «Quién atiende y cómo se abren» (`es.panel.js:2577`). La vista previa solo enseña «Abrir un
  ticket» y debajo se dice que el mensaje lleva también «Ver mis tickets».

### Tono

- ✅ (2.9.9) `es.panel.js:318`: «Supervisa el funcionamiento interno y eventos clave del servidor.» y `:660` «Supervisa el funcionamiento
  interno… toda la actividad clave». Mejor «Lo que va pasando en tu servidor».
- ✅ (2.9.9) `es.panel.js:374` (`en.panel.js:374`): «Tu bot todo en uno para Discord», en la primera ventana del tutorial.
- ✅ (2.9.9) `utils/textosPorDefecto.js:11`: pie de fábrica «Sistema de gestión Sokyo» (al cambiarlo, apuntar el viejo en `ANTERIORES`).
- ✅ (2.9.9) `utils/onboarding.js:40` (en: `:25`): «3️⃣ (¡todo listo!)».

### Lo que falta, por orden (más nota con menos trabajo)

1. ✅ (2.9.9) Fallo A: traducir los tipos en «Por tipo». Sube Analítica.
2. ✅ (2.9.9) Verificación: `QueFalta` bajo «Publicar panel» y acortar las descripciones de los bloques a una línea. Sube Verificación.
3. ✅ (2.9.9) Inicio: quitar «En esta sección» en Inicio (o bajarlo) y el «Mapa del panel», y en móvil juntar los cuatro contadores de
   tickets en una fila. Sube Inicio.
4. ✅ (2.9.9) Tono (cuatro textos) y fallo B (una línea). Fallo C si sobra tiempo.

### Hecho en 2.9.9 (arreglador, vuelta 7)

- ✅ Inicio en el móvil (390 px): **3.260 → 1.565 px**. Sin «En esta sección» en Inicio; las cuatro cifras en una fila;
  «Estado de tu servidor» enseña 3 apagadas (9 en escritorio); 3 tickets recientes; «Mapa del panel» solo en escritorio
  (repite «¿Qué quieres hacer?» y el menú); estado del bot, actividad, «Invita» y equipo tras «Ver más». Escritorio igual.
- ✅ Verificación en el móvil: **3.700 → 2.979 px**. Los tres modos en una fila (la explicación del elegido debajo),
  subtítulos de los bloques en una línea (la explicación larga va dentro del bloque), nota más corta y «Qué hace el nuevo»
  solo en escritorio. «Publicar panel» gris dice debajo qué falta (`QueFalta`: el canal del panel).
- ✅ Niveles en el móvil: **3.693 → 2.861 px** (5 del ranking a la vista, exclusiones tras «Cambiar», 2 líneas de
  «cuánto se tarda»).
- ✅ Tono: el pie de fábrica pasa a «Hecho con Sokyo» / «Made with Sokyo» (no solo va en tickets; el viejo en `ANTERIORES`);
  el `/user` de tickets también lo tenía. «(¡todo listo!)» no se usaba: borrado.
- ✅ El «raro» del simulador no eran los comandos `!` (se cargan en `eventos.js` y salen 50 pruebas OK): era la
  auto-respuesta, que no se probaba con una real. Ahora se crea una («horario»), se comprueba que contesta y que no salta
  sin la palabra, y se quita. Simulador: 0 fallos, 0 raros.

- ✅ Pasada final: `npm test` (1.455 bien), lint y build, simulador (1.584 interacciones, 0 fallos, 0 raros), 24/24 por API
  y Playwright con sesión de propietario en las 72 secciones del menú a 390 y 1440 px: sin errores de consola ni textos
  cortados nuevos; un desborde arreglado (filtros de la bandeja de Reportes a 390 px, ahora bajan de línea).

## Vuelta 8 (cierre) (2.9.9, 26 de diciembre de 2026)

**Bucle CERRADO: las 72 filas tienen 9 o más en comodidad.**

Cómo se probó: `npm test` (1.455, todos bien), build del panel y la demo (sesión de dueño, «Nébula Gaming») en Chromium a 390
y 1440 px: Inicio (también «Ver más»), Verificación (publicar el panel), Analítica («Por tipo»), Actividad del staff, Ajustes de
tickets, Niveles y Registro, sin errores de consola ni desbordes a lo ancho. Tono: búsqueda en los textos. Sin simulador
(la vuelta 7 lo pasó con 0 fallos). No probados: sonido, Discord real y pagos.

| Función / sección | Vuelta 7 | Comodidad | Calidad | Qué queda |
|---|---|---|---|---|
| Inicio del panel | 8/9 | 9 | 9 | 1.519 px en móvil y lo primero es lo pendiente. ✅ (2.9.10) Menor: las cuatro cifras («En total», «Abiertos»…) no dicen que son de tickets. |
| Verificación | 8/9 | 9 | 8 | Más corta (2.935 px) y dice si falta el canal. Deja publicar sin rol y dice «Panel publicado» (fallo D). |
| Analítica, parte diario, uso y staff | 9/8 | 9 | 9 | Fallo A arreglado («Aviso», «Aislamiento», «Expulsión», «Ban»). Menor: horas en UTC. |
| Tono de los textos (bot y panel) | 9/8 | 9 | 9 | Los cuatro textos, cambiados. ✅ (2.9.10) Menor: «todo en uno» sigue en la portada (`es.js:53`, `en.js:53`) y en la descripción del bot (`utils/descripcionBot.js:6`). |

De paso: Ajustes de tickets (la vista previa ya enseña los dos botones) y Niveles (2.782 px en móvil) siguen en 9/9.

### Medias finales

- 72 filas (sin contar «Tono»). **Comodidad 9.00** (antes 8.97). **Calidad 8.99** (igual).
- Comodidad < 9: **0** filas. Calidad < 9: **1** (Verificación). Con alguna de las dos: **1** (antes 3).

### Fallo nuevo (no lo creó la 2.9.9)

- ✅ (2.9.10) **D. Se puede publicar un panel de verificación que no funciona.** Panel → Verificación, con canal elegido, sin «Rol
  verificado» y apagada → «Publicar panel» está activo y responde «✅ Panel publicado». En Discord, quien pulsa
  «Verificarme» recibe «La verificación no está activa» (o, encendida, «no tiene un rol configurado»). El botón solo mira el
  canal (`VerificacionView.jsx`, `disabled` y `QueFalta` de «Publicar panel») y `utils/verificacion.js` `publicarPanel` tampoco
  exige el rol. Arreglo corto: pedir rol y encendida en `QueFalta`.
