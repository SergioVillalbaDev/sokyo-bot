# Informe del usuario novato (vuelta 2)

Leído como «leo»: nunca he usado Sokyo y no sé qué hace. Fuente: `docs/agentes/transcripcion.txt` (solo eso).

## Me perdí aquí (de más a menos bloqueante)

1. **/games fight tower**: «Piso 1 · intento 1/5 de hoy». No hay botón ni texto que me diga qué hacer ni qué es la torre. Luego **/games fight practice** responde «Ya estás en un combate. Termínalo primero.» y no veo ningún combate ni botón para salir.
   - Necesitaría: un botón «Pelear», una frase que explique la torre y una salida (abandonar) cuando estoy «en combate».
2. **/games fight deck**: me piden escribir a mano `carta1:… carta2:… carta3:…` con nombres exactos de cartas.
   - Necesitaría: un desplegable con mis cartas.
3. **/games fight profile**: el mensaje sale vacío (solo el título). Parece roto.
4. **/pets farm (granja)**: solo «Empezar», «Álbum», «🔄». No sé qué es la granja ni qué hago con «Empezar». Sin oro el botón cambia a «Recoger 🪙 0», y no entiendo por qué.
   - Necesitaría: una frase («tu mascota produce oro; pulsa Recoger cada X horas») y nombres de botón fijos.
5. **/pets nursery (guardería)**: un muro de texto («padres», «1 de 16 en vez de 1 de 64», «brillante», «1.º padre…»). Además pide **2** mascotas de nivel 10, mientras **/pets menu** dice «sube una mascota a nivel 10». Se contradicen.
6. **Casino en grupo** (/casino race, bingo, rocket, table, poker): responde «la partida está en el hilo de abajo 👇» y no veo ningún hilo ni enlace. No sé qué es un hilo. El menú dice que estas partidas «salen aquí para todos»: otra contradicción.
   - Necesitaría: un enlace al canal o un botón «Ir a la partida».
7. **/casino slots, /casino poker, /games card craft, /clan war** (y otros): muchas respuestas empiezan con «…» antes del mensaje real. Parece que se queda cargando; no sé si el bot responde.
8. **Sobres y premios tapados** (/games card open, /games card daily, /games chest open, /casino daily): todo sale entre `||…||`. No pone «toca para ver», así que puedo pensar que no ha salido nada.
9. **Cartas sin salida** (/games card see, /games card gift): «No tienes esa carta.» Sin decir cómo conseguirla ni qué es «gift». /games card craft: «Esa carta no existe» y no sé qué es «craft».
10. **/games market browse**: «No hay nada a la venta. ¡Pon tú algo con /jugar mercado vender!» Sin decir cómo vender, a qué precio ni qué pasa después.
11. **/games chest odds**: muro enorme. «vuelta en el casino», «+% de XP», «/diario», «hasta un 1 %», «mala suerte nunca dura», «Sobre brillante… La última carta, épica o mejor». No lo leería entero.
12. **/games pass (pase)**: «Pase de temporada 2026-12», «nivel 0», «Abrir cofre básico (1)». No explica qué gano al subir de nivel ni cuánto falta. Además, Comunidad tiene «Temporada 1»: dos temporadas distintas, mismo nombre.
13. **/casino menu**: 17 juegos en un desplegable (Baccarat, Crash, Plinko, Dados, Minas, Rueda…). La ayuda dice «empieza por los marcados FÁCIL ⭐», pero esa marca no aparece en lo que veo.
14. **/level**: solo botones («Personalizar mi tarjeta»). No veo mi nivel ni mi XP. Puede que sea una imagen; no lo sé.
15. **/group**: «VENTANA 🎮 Busca gente para jugar contigo». ¿Qué es VENTANA? ¿Qué pulso?
16. **/community prank clown**: «Esa broma no está disponible en este servidor.» El comando lo acepta, pero no aparece en /community prank prices. Nada me dice por qué.
17. **/community prank optout**: «Las que ya gastaste aún te las pueden devolver». No entiendo si me las pueden devolver a mí o qué pasa.
18. **/referrals view**: bloque enorme. «Gana 7 días de Pro» y «días de Pro ganados»: ¿me los dan a mí, que no tengo Pro, o al servidor? No lo entiendo.
19. **/premium**: es un anuncio para administradores, y me sale a mí. Palabras como «anti-raid», «antiestafas», «transcripciones», «filtros de sonido».
20. **/sanction**: «Créalos en el panel (Moderación → Tipos de sanción)». No soy admin y no sé qué es el panel.
21. **/help**: menciona «el botón verde de abajo» (/menu) que no veo en la lista de botones; el botón «Panel de control» no sé qué es para mí; ⚪ sirve de icono para Invitaciones y Reportes.
22. **/account**: el título sale vacío: «[]».
23. **Música**: /queue dice «Pon algo con /play», pero /filter y /nowplaying solo dicen «no hay nada sonando», sin decirme cómo empezar.

## Palabras que no entiendo o me confunden

- **XP**: sale en unos seis sitios y nunca lo explica.
- **Pase / temporada / racha / tirada / mazo / técnica / estrellas / energía ⚡30 / bote / hilo / latencia / setup / expresiones / staff / panel / Liga / Bronce / Plata / guardiana / huevo / brillante / bromas / escudo / criar / VENTANA**.
- **Mismo concepto, distinto nombre**:
  - Mascota que va conmigo: «Equipado» (colección), «Llevar conmigo» (cofre), «Va contigo» (mascotas), «Llevar otra mascota conmigo».
  - Colecciones: «Álbum» (granja), «Mi álbum» (cartas), «Colección» (cofres).
  - Guardiana (comunidad): «Todavía no hay guardiana» en un sitio y «Todavía no hay mascota» en otro.
  - Moderación: «moderación», «staff», «equipo del servidor», «moderadores».
  - Tienda: «tienda», «mercado», «shop».
  - Ayuda: «¿Cómo funciona?», «❔», «Ayuda», «Cómo se juega».
  - ⚪ es «Común» en cartas, «Invitaciones» y «Reportes» en /help, y una casilla en el menú.
  - Tickets, boletos y cartones: tres nombres para cosas parecidas (lotería, bingo, soporte).
- **Mismo comando con dos nombres**: el bot dice `/diario`, `/jugar`, `/mascotas`, `/comunidad`, `/votar`, `/recordatorios`, `/referidos`, `/cumple guardar`, `/clan unirme`, `/clan salir`, y yo escribí `/daily`, `/games`, `/pets`, `/community`, `/vote`, `/reminders`, `/referrals`, `/birthday set`, `/clan join`, `/clan leave`. No sé cuál existe; si uno no existe, el bot me manda a un comando que no funciona.
- **/pause** (música) y **/casino pause** (descanso del casino): mismo nombre para cosas distintas.
- **Nombres en inglés o mezclados**: /Translate, /Open ticket about this, /account-panel, /support-panel, /quicksetup («setup»), /role create, /xp add, /emoji add, /rich, /247.
- **Permisos de Discord** («Gestionar expresiones», «Banear miembros»): no sé qué son.
- **/casino pause**: «Vuelve cuando acabe» (sin fecha) en la respuesta sin oro. Y no sé cómo quitar el descanso.

## Lo que se entiende bien

- **/daily**: «Ya reclamaste… Vuelve en 19h 59m». Y «Te regalo un cofre» con botón.
- **/invite**: tres pasos claros, y dice que hace falta poder gestionar el servidor.
- **/vote**: dice cuánto gano, cada cuánto y el botón para votar.
- **/pets house**: explica por qué está cerrada, qué hace falta y para qué sirve.
- **/games fight help**: explica cómo empezar con una práctica.
- **/games chest open**: el logro y «3 cosas» para seguir.
- **/games card guide**: buen resumen en 3 pasos.
- **/games chest open sin oro**, **/games card open sin oro**: dicen cuánto oro falta y dónde conseguirlo.
- **/games card daily sin oro**: dice cuánto falta para la siguiente.
- **/preferences**: los ✅ muestran qué está activo.
- **/birthday**, **/remind**, **/clan leave**, **/queue**, **/pause**, **/lyrics**, **/afk**, **/ban**: mensajes cortos y con una salida clara.
- Los errores de permisos casi siempre dicen qué permiso falta.
- El oro es siempre 🪙 y el nombre «oro» se usa igual en todas partes.

## Nota del 1 al 10: lo fácil que es para alguien como yo

| Zona | Nota | Por qué |
|---|---|---|
| /menu y /start | 6 | Muy cargado. /start y /menu muestran lo mismo: ¿para qué son dos? |
| /help | 7 | Claro, pero largo y con nombres de zonas poco claros |
| Mascotas (menu, view, house, expedition) | 5 | Casa y expedición bien; ⚡ sin explicar |
| Granja y guardería | 3 | Granja vacía; guardería un muro y contradice /pets menu |
| Casino (menu, slots, race, bingo, lottery, stats, daily, pause) | 5 | Demasiados juegos; «hilo»; spoilers |
| Cofres (open, history, collection, odds) | 5 | Odds ilegible |
| Cartas (daily, guide, open, album, see, use, gift, craft, odds, market) | 4 | Guía buena; el resto son callejones sin salida |
| Combate (challenge, tower, practice, boss, profile, ranking, deck, help) | 3 | Lo más bloqueante del juego |
| Pase y perfil | 3 | Vacío y sin explicar |
| /daily | 7 | Muy claro |
| Clanes | 5 | Errores claros, pero «XP» y «unirme» sin explicar |
| Comunidad (guardiana, liga, bromas, temporada) | 5 | Liga y guardiana sin explicar; bromas confusas |
| Música | 5.5 | Mensajes cortos pero sin pista para empezar |
| Tickets, moderación, usuario | 5 | Buen aviso de ticket; /user confuso |
| Cumpleaños y recordatorios | 7 | Muy claros |
| Preferencias | 6 | Buen estado, pero los botones no muestran si están activos |
| Recomendar | 5.5 | Bloque denso; no sé si me afecta |
| Premium | 4 | Pensado para administradores |
| Cuenta e invitar | 7.5 | Muy claro; /account con título vacío |
| Permisos de admin (ban, setup, role, xp...) | 5 | Dicen qué falta, pero con palabras inglesas |

**Media: 5 / 10.**
