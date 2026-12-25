# Textos del bot y del panel: que suenen a persona

## Qué delataba que estaban hechos por IA (ejemplos reales, ya corregidos)
| Patrón | Antes | Después |
|---|---|---|
| Emoji delante de cada título | `✨ Tu cuenta Sokyo`, `🎉 Sorteos activos`, `💡 Recomendaciones` | `Tu cuenta Sokyo`, `Sorteos activos`, `Recomendaciones` |
| Confeti en cada premio | `🎉 ¡Ganas **🪙 50**!` | `¡Ganas **🪙 50**!` |
| Raya larga para unir frases | `Este enlace es personal y de un solo uso — no lo compartas.` | `Este enlace es personal y de un solo uso. No lo compartas.` |
| Raya larga en listas | `**Nombre** — explicación` | `**Nombre**: explicación` (datos sueltos: `a · b`) |
| Celebración de plantilla | `✅ ¡Listo! Ya tienes acceso al servidor. 🎉` | `✅ Ya tienes acceso al servidor.` |
| Coletilla de anuncio | `Ya están disponibles las últimas mejoras. ¡Gracias por usar Sokyo!` | `Ya están las últimas mejoras.` |
| Eslogan | `todo lo tuyo en un sitio`, `en un clic`, `sin complicaciones` | se dice qué hace y ya |
| Fuegos artificiales | `🌈🌈🌈 **¡¡¡DIVINA!!!** 🌈🌈🌈` | `🌈 **¡DIVINA!**` |

Otros a vigilar: tríos («rápido, fácil y seguro»), explicar lo mismo dos veces, negrita en media frase.

## Guía
- Como mucho un emoji por mensaje, y solo si ayuda a reconocer algo. Los iconos de botones, menús, zonas y
  juegos (🚀 del cohete, ✨ de polvo y brillantes, 🔥 de racha y tipo fuego) se quedan.
- Sin raya larga (—): punto, coma, dos puntos o paréntesis. Sola como hueco vacío en una tabla sí vale.
- Frases cortas y concretas, de tú, como escribe una persona en Discord.
- Pocas exclamaciones y nada de empezar con «¡Listo!» o «¡Genial!».
- Negrita solo en lo importante. Nada inventado.

Lo vigila `test/estiloTextos.test.js`.
