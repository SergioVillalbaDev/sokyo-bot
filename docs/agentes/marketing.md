# Agente de marketing (7 de 8) — versión 2.7.3

## 1. Estudio de mercado (precios públicos aproximados, dic. 2026; verificar antes de citarlos)
| Bot | Qué vende | Premium | Lo que hace vender |
|---|---|---|---|
| MEE6 | Niveles, moderación, bienvenidas | 11,95 $/mes por servidor (89,90 $/año) | Es el más conocido; la queja típica es que es caro y todo lo bueno está tras el pago |
| Dyno | Moderación y automod | 4,99 $ (1 servidor) · 11,99 $ (3) · 14,99 $ (5) | Precio bajo y paquetes por nº de servidores |
| Carl-bot | Roles por reacción, automod, logs | desde ~5-8 $/mes | Gratis muy generoso + roles |
| Ticket Tool | Solo tickets | ~5 $/mes | Hace una sola cosa y bien |
| Arcane | Niveles y comunidad | sin dato fiable | Niveles sin pagar |
| Mudae / Tatsu | Coleccionismo, economía | suscripción de cosmética | Juego que engancha a los miembros |

Lección: los bots de gestión cobran 5-12 $/mes **por servidor** y casi todos venden «una sola cosa». Los que más crecen
mezclan una base gratuita muy buena con un juego que engancha a los miembros. Sokyo junta las dos cosas (gestión + juego +
panel web + «Mi cuenta» + app) y se queda en medio de precio. Dónde se promocionan: top.gg (aprobación lenta, mandan los
votos), Discord Bot List (listado gratis, sorteos mensuales), Disforge (aprobación rápida), Bots on Discord, el directorio de
apps de Discord, Disboard/discord.me (más para servidores: sirven para que tu servidor de soporte reciba gente), Reddit y TikTok
(clips cortos de mascotas/cartas/casino).

## 2. Planes decididos
| Decisión | Por qué |
|---|---|
| **Dos planes: Free y Pro** | Tres con uno vacío confundían; MEE6, Carl y Ticket Tool también tienen uno solo de pago |
| **Pro 7 €/mes · 70 €/año** (2 meses gratis) | Por debajo de MEE6 (11,95 $) y cerca de Carl/Ticket Tool, pero con mucho más incluido |
| **7 días de Pro al entrar, sin tarjeta** (ya existía) | Se prueba Pro antes de decidir; al acabar vuelve a Free sin perder nada |
| **Agencia retirada de la venta** | No daba nada propio (solo 1.500 usos de IA, ya apagada, y «ayuda»); no se puede prometer multi-servidor sin código nuevo. El código y quien ya la tenga siguen funcionando |
| **IA apagada de momento** | Decisión del dueño: no se promete ni se muestra en ningún texto de venta (interruptor `IA_ACTIVA` en `utils/ia.js`). Pro se vende por marca blanca, música 24/7, estadísticas, copias, tienda 25 y compis propios |
| **Pro nunca da ventajas de juego** | Es el argumento anti «pay to win» de la landing |
| **Pendiente (con datos reales)**: descuento a varios servidores | Dyno lo hace; hacerlo solo si hay demanda (necesita código) |

## 3. Qué tiene que hacer el dueño en Stripe
Nada nuevo: se usan solo los precios de Pro que ya describe `COBRO.md` (`STRIPE_PRICE_PRO_MONTH` 7 €/mes y `STRIPE_PRICE_PRO_YEAR` 70 €/año).
Los de Agencia ya no hacen falta (si ya existen, archivarlos en Stripe; no tocar las suscripciones activas). La IA ya no se promete: no hace falta `ANTHROPIC_API_KEY`.

## 4. KIT de publicidad
**Descripción corta (≤150):** Sokyo: el bot todo en uno para Discord. Tickets, moderación, niveles y música con panel web, y mascotas, cartas y casino para tus miembros.

**Short (EN):** Sokyo: the all-in-one Discord bot. Tickets, moderation, levels and music from a web panel, plus pets, cards and a casino your members will love.

**Descripción larga (top.gg / directorio de apps / Disboard):**
Sokyo es un bot de Discord todo en uno, en español e inglés. Se configura desde un panel web (también app para Android): activas lo que quieras con un clic, sin comandos.
• Gestión: tickets con panel, moderación y automod, anti-raid, verificación, bienvenidas, roles, registros, sorteos, encuestas.
• Comunidad: niveles y tarjetas, música, clanes, liga entre servidores, cumpleaños, eventos.
• Juego: más de 50 mascotas que crecen y van de expedición, más de 600 cartas de anime, combates, casino y pase de temporada. Nadie puede pagar para ganar.
• «Mi cuenta»: cada miembro tiene su propia web con un clic.
Gratis para siempre; Pro por 7 €/mes (70 €/año) y 7 días de Pro gratis nada más añadirlo, sin tarjeta.

**Long (EN):** Sokyo is an all-in-one Discord bot in English and Spanish, run from a web panel (and an Android app) with no commands needed. Tickets, moderation and automod, welcomes, roles, levels, music, giveaways, plus 50+ pets, 600+ anime cards, battles, a casino and a season pass for your members, with no pay-to-win. Every member gets their own web page with one click. Free forever; Pro is €7/month and every server starts with 7 days of Pro free, no card.

**Etiquetas:** moderation, tickets, music, levels, economy, games, fun, utility, multipurpose, anime, spanish, panel, dashboard, roleplay, community.

**5 publicaciones para redes**
1. (TikTok/Reels, 15 s) Clip de una mascota naciendo y evolucionando: «Tu servidor de Discord aburrido… hasta que tiene mascotas 🐾 Sokyo, gratis». + enlace.
2. (X/Reddit) «Dejé de pagar 3 bots (tickets, niveles, música). Ahora uso uno con panel web y me sale a 7 €/mes. Os lo enseño 👇» + captura del panel.
3. (TikTok) Pantalla dividida: configurar tickets en 30 s desde el móvil con la app. «Moderar Discord desde el sofá».
4. (Instagram/X) Carrusel: 6 cartas raras de anime del bot. «Colecciona, combate y presume. Sin pagar para ganar».
5. (Reddit r/discordapp, r/DiscordBots; leer reglas antes) Post de lanzamiento honesto: qué es, qué falta, pidiendo feedback, con 7 días de Pro gratis.

**Mensaje para servidores de promoción / alianzas:**
«¡Hola! Soy [nombre], de Sokyo, un bot todo en uno (tickets, moderación, niveles, mascotas y cartas) en español. Buscamos servidores para probarlo: te damos 1 mes de Pro gratis y soporte directo a cambio de tu opinión. Si te interesa, escríbeme y lo dejo montado en 10 minutos. 💜»

## 5. Plan de lanzamiento de 2 semanas
**Antes (día 0):** confirmar Stripe en modo real; página `/s/<slug>` y `/servidores` revisadas; servidor de soporte con canales de reglas, ayuda y sugerencias; 5 capturas y 2 vídeos cortos (mascotas, cartas, panel móvil).
- Día 1: enviar a top.gg, Discord Bot List y Disforge (aprobación lenta: antes que nada). Pedir entrada al directorio de apps de Discord.
- Día 2: publicar el servidor de soporte en Disboard y discord.me.
- Día 3: primer TikTok/Reel (publicación 1). Invitar a 10 amigos/servidores pequeños.
- Día 4: ofrecer 1 mes de Pro a 5 servidores medianos a cambio de reseña (mensaje de alianzas).
- Día 5: post en Reddit (publicación 5) en 1-2 subreddits permitidos.
- Día 6: revisar mensajes del servidor de soporte y arreglar lo que se repita. Responder todo en < 24 h.
- Día 7: balance: servidores nuevos, cuántos acabaron la prueba, cuántos pagaron. Subir novedades al bot.
- Día 8: segundo vídeo (publicación 3) y pedir votos en top.gg a los servidores que ya lo usan.
- Día 9: publicación 2 (ahorro de 3 bots) en X y comunidades de admins.
- Día 10: sorteo en el servidor de soporte: 1 año de Pro entre quienes inviten el bot (usa las invitaciones y «Recomendar Sokyo»).
- Día 11: publicación 4 (cartas). Contactar 5 creadores pequeños de Discord/anime.
- Día 12: entrevistar a 3 admins: qué les costó configurar. Ajustar la landing con sus palabras.
- Día 13: oferta de lanzamiento (p. ej. 2 meses extra en el plan anual) solo si ya hay ventas; si no, repetir el día 4.
- Día 14: informe: coste/servidor, conversión a Pro, mejores canales; decidir qué repetir y qué dejar.
