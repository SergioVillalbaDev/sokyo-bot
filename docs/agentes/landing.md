# Landing: diagnóstico y dirección de diseño (17-12-2026)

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

## Dirección elegida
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
