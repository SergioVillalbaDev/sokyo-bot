# Probador · tanda 2.6.6 · 2026-12-10

Código: v2.6.6, demo en el puerto 3111. Recorridas 18 zonas (Inicio, Centro de funciones, Mi plan, Copia, Diagnóstico,
Comandos y prefijo, Música, Reportes, Sorteos, Eventos, Encuestas, Anuncios, Sugerencias, Analítica, Canales,
Emojis, Historial, Automod) × móvil 390 / escritorio 1440 × claro / oscuro × `dueno` y `mod` (288 pantallas),
más pruebas con el servidor Free, con una sección apagada y en inglés.

## Resumen
- **Sin graves ni medios.** Nada de claves sin traducir, sin desbordamiento horizontal, sin texto cortado que no sea
  un recorte a propósito (`…`), sin errores ni avisos de consola, sin errores de CSP, sin 4xx/5xx inesperados.
- Idioma: en inglés no queda español salvo los datos de ejemplo (tickets, nombres de canales); en español, nada en inglés.
- «Esto está apagado»: el administrador ve «Activarlo ahora» (probado con Clanes apagado); `mod` ve «Encenderlo aquí
  abajo» y el texto «Activarlo en un clic es cosa de un administrador…», sin botón de activar. Bien.
- Copia de seguridad: en Pro, normal; en Free, aviso «es de Sokyo Pro» y los botones no hacen nada.
- Canales en móvil: los nombres de categorías se leen enteros (General, 🛡️ STAFF, 📢 COMUNIDAD…).
- Emojis: no se pudo probar el borrado en la demo (el Discord simulado no tiene emojis y falla al subir con
  `emoji.imageURL is not a function`, cosa del simulador). Por código, borrar emoji y sticker piden `window.confirm`.
- Contraste de botones en oscuro y claro: bien en lo visto (blanco sobre oscuro, oscuro sobre claro).

## Hallazgos

### PRB-0117 · leve · Panel (menú lateral) · El plan se llama «Premium» en un sitio y «Pro» en el resto
- **Qué pasa:** `dueno`, Nébula Gaming (Pro), escritorio, cualquier sección: debajo del nombre del servidor pone
  «👑 Plan Premium». «Mi plan» dice «Sokyo Pro» y todo lo demás habla de Pro.
- **Se esperaba:** el mismo nombre en todas partes.
- **Captura:** `capturas/p266-dueno-d-light-config-cambios.png` (arriba a la izquierda).

### PRB-0118 · leve · Copia de seguridad en Free · Los botones parecen apagados pero no dicen qué hacer
- **Cómo:** `dueno` en «Otro servidor» (Free) → Copia de seguridad → «Descargar copia» (o «Subir archivo»): no pasa
  nada, ni petición ni mensaje. El aviso de arriba dice «es de Sokyo Pro» pero no hay botón «Subir a Pro» ni enlace a
  Mi plan.
- **Se esperaba:** un enlace «Ver planes» en el aviso (y/o que al pulsar explique por qué).
- **Captura:** `capturas/p266-dueno-m-dark-seg-backup.png`, `capturas/p266-backup-free-click-m-dark.png`.

### PRB-0119 · leve · Emojis · El error de subida enseña el texto técnico de JavaScript
- **Cómo:** Emojis y stickers → subir un PNG de 64×64 (`cara.png`) → sale en rojo «cara.png: emoji.imageURL is not a
  function». (Aquí lo provoca el simulador, pero la ruta devuelve tal cual cualquier error interno.) Además, un archivo
  con nombre de una letra (`e.png`) da «El nombre debe tener al menos 2 caracteres» sin poder renombrarlo antes.
- **Se esperaba:** un texto entendible («No se ha podido subir; inténtalo de nuevo») y apuntar el técnico solo en el log.
- **Captura:** `capturas/p266-emoji-subido-m-dark.png`.

### PRB-0120 · leve · Comandos y prefijo · «Guardar cambios» va ANTES del campo que guarda
- **Cómo:** móvil/escritorio → Comandos y prefijo: el botón aparece justo bajo el título, encima del campo «Prefijo de
  comandos» y de «Idioma del bot» (que dice guardarse solo al elegirlo, pero no se aclara).
- **Se esperaba:** el botón debajo de los campos, o que se diga que el idioma se aplica al momento.
- **Captura:** `capturas/p266-dueno-m-light-config-textos.png`.

### PRB-0121 · leve · Cabecera en móvil · La ruta («Servidor y ajustes», «Comunidad») se corta en «Ser…» / «Co…»
- **Cómo:** móvil, cualquier sección de Configuración o Comunidad: la miga de pan sobre el título sale como «Ser…»
  (`capturas/p266-dueno-m-dark-config-canales.png`, `…cuenta-plan.png`) y en Sorteos «Co…». En escritorio los subtítulos
  largos (Historial de cambios, Eventos) también acaban en «…» y no hay forma de leerlos enteros.
- **Se esperaba:** el grupo completo o ninguno; no una sílaba suelta.

### Nota (no es fallo)
- Eventos, Encuestas, Anuncios y Sorteos no sacan la tira «En esta sección» (menos de 3 bloques, como dice el diseño).
  Si se esperaba también ahí, falta plegar sus formularios en `<Plegable>`.
- «Los pagos todavía no están activados… (El propietario debe configurar Stripe en el .env)» se ve en «Mi plan» del
  dueño del servidor: lenguaje de técnico para quien no es el propietario del bot (solo pasa sin Stripe).
