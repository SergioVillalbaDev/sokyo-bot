# Landing: diagnóstico y dirección de diseño (17-12-2026, v4 el 27-12-2026)

Crítica del dueño: «se nota que la ha hecho una IA». Capturas: `capturas/landing-antes-escritorio.png` (antes),
`capturas/landing-despues-escritorio.png` y `capturas/landing-despues-movil.png` (después).

## Señales de IA que tenía (versión 2.7.20)
1. Fondo negro con nebulosas, estelas de luz morado-rosa-azul y polvo de estrellas.
2. Texto con degradado morado-rosa en la segunda mitad de CADA titular («bajo **control.**», «en **un solo bot**»…).
3. Cristal en todo (glassmorphism), bordes con brillo, halos difuminados detrás de capturas y botones.
4. Cada sección con el mismo esqueleto: pastilla-etiqueta centrada + titular centrado + subtítulo gris + rejilla de tarjetas.
5. Rejillas de tarjetas iguales con icono de librería en un cuadradito de color + título + frase (Funciones, Seguridad, Pasos, Accesos).
6. Insignias «Nuevo», «Recomendado» con degradado y ✨, punto verde con brillo.
7. Contadores de marketing sin dato real detrás: «5+ bots», «40+ secciones», «100 %», «<60 s».
8. Titulares de plantilla: «Todo lo que tu servidor necesita, en un solo bot», «Tu servidor, a otro nivel. Empieza hoy.»,
   «Precios sin sorpresas», «Cada cosa en su sitio», «De cero a funcionando, hoy mismo», «Seguro y bajo tu control».
9. Frases en grupos de tres por todas partes (tres «ventajas» con ✓ bajo el botón, tres puntos por tarjeta, tres pasos).
10. Muletillas: «en absoluto», «menos es más», «un bot que lo hace todo, y lo hace bien», «con confianza», «hecho con 💜».
11. Tabla comparativa contra «Bot de tickets / de moderación / de comunidad» genéricos, todo ✓ para nosotros.
12. 16 secciones y 16 700 px de alto: el producto se pierde; las capturas reales eran pequeñas y rodeadas de adornos.
13. Avisos flotantes inventados encima de la captura («Ticket resuelto ★★★★★») que se mecen.
14. Carta de ejemplo con un personaje con derechos (Gojo, de AniList).

## Dirección «papel y tinta» (2.7.21, descartada)
Al dueño no le gustó nada: fondo claro, sosa (sin color ni vida, «un periódico») y las letras. Lo que sigue queda como
historial; la vigente es la de abajo.

- **Papel y tinta.** Fondo claro cálido (`#f3f0e8`), texto casi negro (`#17151b`), líneas finas. Un solo color de marca,
  el **azul hielo** del pelo del logo (`#9dd3ee`, y `#1f6f96` cuando va sobre claro), usado como marca de subrayado y en
  bloques, nunca en degradados. El panel y Discord son oscuros: sobre papel, las capturas reales destacan solas.
- **Tipografía:** titulares en Bricolage Grotesque 700 (OFL, autoalojada, ~33 KB), texto en Inter (ya estaba), y
  etiquetas/leyendas en JetBrains Mono (ya estaba) como pies de foto de revista («fig. 01 · Inicio del panel»).
- **Retícula asimétrica de 12 columnas**, todo alineado a la izquierda; la captura del hero se sale por la derecha.
- **Ritmo:** 7 secciones contadas de una en una (qué es → verlo → lo que te quita de encima → juegos → precios →
  preguntas → añadirlo). Una sola banda oscura (juegos) para cambiar de tono a mitad de página.
- **El producto manda:** captura grande del panel, vídeos reales del recorrido, mensajes de Discord con las imágenes
  que dibuja el bot y el índice real del menú (sale de `navConfig.js`).
- **Oficio:** listas con filetes y números en mono en vez de tarjetas, botones planos (tinta), sin sombras de color,
  radios pequeños (6-10 px), sin iconos decorativos, microcopias concretas («Tarda un minuto. Si no te convence, lo echas»).
- **Voz:** tuteo, frases cortas, cosas concretas del bot; nada de cifras de usuarios ni testimonios.

## Dirección «noche de hielo» (v3, 17-12-2026, sustituida por la v4)
Capturas: `capturas/landing-v3-portada.png`, `landing-v3-escritorio.png`, `landing-v3-movil.png`.
- **Oscura y con vida.** Fondo azul noche (`#0b1120`, bandas `#111a2e`), texto `#ecf3fb`, gris `#9badc8`. Marca: **azul hielo**
  del pelo de Sokyo (`#8fd8ff`, sombra `#4fb6ec`, fondo profundo de Juegos `#0d2a44`) y acento cálido **oro** (`#ffc94d`, el
  oro de los juegos). Colores planos: nada de degradados de texto, halos, cristal ni morado-rosa.
- **Tipografía:** titulares en **Dela Gothic One** (OFL, autoalojada, 14 + 9 KB, de cartel de juego japonés); texto Inter,
  etiquetas JetBrains Mono en mayúsculas espaciadas.
- **Sokyo como personaje:** recorte del logo (`public/assets/sokyo-recorte.webp`, sin fondo) saliendo de una losa de hielo
  con rombos y su nombre, como en «elegir personaje» (portada; en el móvil asoma sobre la captura) y, volteada, asomando en
  el bloque final. Motivo: el **rombo** de sus horquillas (viñetas, etiquetas, adornos).
- **Vida:** banda de hielo inclinada que corre con los compis reales del juego (`public/landing/compis`, reducidos de
  `public/sprites`), compis que flotan en Juegos, botones «de mando» que se hunden al pulsar, losas macizas desplazadas
  detrás de capturas y del plan Pro. Todo con transform/opacity y quieto con «reducir movimiento».

## Dirección vigente: «monocromo tecnológico» (v4, 27-12-2026)
Referencia del dueño (solo estilo, no contenido): `referencia-landing/pagina-entera.webp`, `cinta.png` y las notas del
diseñador en `instrucciones-discord.png`. Está pendiente de que el dueño la vea: no se ha subido a producción.
- **Monocromo.** Carbón `#2f2f30` (y `#262627`, negro del pie `#1e1e1f`), blanco roto `#fbfbf9`, niebla `#f1f1ef`, gris de texto
  `#6d6d70`. Ningún color saturado; el único acento es un azul hielo muy apagado (`#9fb0bb`) para el foco y la selección.
  Degradados, solo de gris a blanco. Las imágenes del producto (panel, Discord, juegos) van tal cual: son el color de la página.
- **Tipografía:** titulares en **Poppins** 600/700 (OFL, autoalojada, ~7 KB por archivo, `font-display: swap`); texto Inter;
  rótulos en JetBrains Mono en mayúsculas espaciadas (`.sl-rotulo`).
- **Portada:** bloque carbón con esquinas de abajo redondeadas y una **lluvia de dígitos** muy tenue
  (`public/landing/digitos.svg`, baldosa de 336 px que baja despacio con `transform`). Titular grande en blanco, centrado.
  Cabecera: tres cápsulas blancas que flotan (logo, enlaces + idioma, y «Entrar al panel» / «Añadir a Discord»).
  Sobre el borde de abajo, **cuatro tarjetas blancas** a alturas distintas (Moderación, Comunidad, Juegos, Panel) con un icono
  de línea dibujado a mano, que llevan a su parte de la página.
- **Escena de los arcos** («Lo que te quita de encima»): arco carbón que entra por la izquierda, arco blanco con rayas verticales
  difuminadas y tres **cuadros de cristal** con los tres bloques del menú y su número real de secciones (`seccionesDe`).
  Debajo, el panel real en una pantalla de escritorio y «Mi cuenta» en un móvil, y una tarjeta blanca. Luego las funciones en
  lista con filetes y el índice del menú.
- **Cristal, solo así:** semitransparente sobre oscuro, borde claro, un brillo fijo en la esquina y un reflejo que pasa. En
  ningún otro sitio (nada de cristal sobre claro, ni halos, ni neón).
- **Animación (notas del diseñador):** al asomar la escena, los cuadros bajan uno tras otro como una presentación; luego flotan
  unos píxeles, cada uno a su ritmo, y les pasa un reflejo por turnos. Las tarjetas de la portada suben al cargar. Todo con
  `transform`/`opacity`; con «reducir movimiento» no existe el estado oculto y todo se ve quieto.
- **Resto:** recorrido en vídeo dentro de una ventana de navegador clara; juegos en una losa carbón con rayas; precios con
  Free en blanco y Pro en carbón a distinta altura; preguntas en acordeón; final carbón con la lluvia y un móvil inclinado.
  Composición asimétrica (titular a un lado, texto al otro), no todo centrado.
