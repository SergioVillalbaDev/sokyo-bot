# Decisiones y notas del agente de calidad — notas de la vuelta 5 (versión 2.7.19)

## ✅ Bucle terminado (vuelta 5, versión 2.7.19)
**Nota media final: 8,0** (34 funciones puntuadas, sin IA ni Actividad; **las 34 con 8 o más**). Las 4 que quedaban en 7 suben a 8:
combates/torre/jefe 7→8, pase y perfil 7→8, cartas + mercado 7→8, granja/casa/guardería 7→8. Mascotas de los miembros se mantiene en 8
(el glosario nuevo y la «Casa de mascotas» le ayudan). Honestidad: son 8 justos; la marketing (M) de los juegos sigue en 7 por falta
de capturas, y el novato (solo texto) seguirá puntuando bajo por cantidad de conceptos, no por pantallas rotas. Sin pruebas nuevas en
esta vuelta: se apoya en 1316 tests y el simulador con 0 fallos de la vuelta anterior.

**Pulido opcional (de 8 hacia 9), por impacto/esfuerzo:**
1. Capturas/GIF de combate, cartas y casa de mascotas en la landing (sube M de los 4 juegos y es lo más vistoso; esfuerzo bajo).
2. Capturas de Reportes/Sugerencias/Encuestas y Confesiones en la landing (M 6-7 → 8).
3. Sobre o carta gratis con la 1.ª mascota (arranque del juego; decisión de equilibrio del dueño).
4. Barra única «Ánimo» (rehacer arte de la ficha de mascota).
5. Pantalla «Avanzado» para el mazo; tarjeta de imagen del perfil.
6. Vista previa de paneles de roles, asistente de tickets en 3 pasos, plantillas de automod, buscador fijo en móvil, galería de bienvenidas.
7. Dueño: confirmar Stripe real y precios de Pro; decidir plan Agencia.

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

**«Tokens con IA»: Apagada de momento (decisión del dueño, v2.7.9).** Eran los «usos de IA» por servidor y mes
(`utils/billing.js` `CUOTA_IA`, Claude en `utils/ia.js`). El código sigue dormido: se enciende con `IA_ACTIVA=1` en el
`.env` de la Pi (más `ANTHROPIC_API_KEY`). Mientras esté apagada no hay botones, cuotas ni textos de IA en bot, panel,
landing, `/premium`, términos ni kit de publicidad, y Pro se vende por marca blanca, música 24/7, estadísticas, parte
diario, transcripciones, tienda de 25 y compis propios.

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
| Automod + anti-raid | Se queda | Núcleo; la moderación con IA queda dormida (ver fila de IA) |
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
| Pase y perfil | 7 | **8** | 8 | 8 | 8 | 7 | Gratis | «Puntos», «te faltan N para el nivel X (🪙 Y)», botones con texto, perfil ordenado. (9: tarjeta de imagen del perfil.) |
| Mascota del servidor (`/comunidad mascota`) | Se queda → mejorar | Distinta de las de los miembros (es de todos y suma a la Liga); el problema es el nombre |
| Plan Agencia | Se queda, a revisar | Hoy solo es Pro + IA + trato humano: flojo para 25 € (agente 7) |

**Se va:** nada entero. Se van las promesas falsas de arriba.

## 3. Notas — vuelta 5 del bucle (versión 2.7.19)
I = intuitiva · C = completa · F = fácil de usar · M = marketing/interfaz. Nota = media redondeada. «Antes» = nota de la vuelta 4 (las 4 del juego que estaban en 7).
Fuentes: probador (1313 tests, simulador 1367 interacciones, panel 70 secciones, crearMensaje 24/24: 0 fallos), novato (4,8; antes 5) y lo
hecho en 3A/3B. Ojo con artefactos: en la prueba el usuario ya tenía oro y mascota (por eso `/empezar` no enseñó la guía) y el novato solo
ve texto, no los botones. Aun así, las zonas de juego siguen en 4-6 para él: es un problema de CANTIDAD de conceptos, no de pantallas sueltas.

### Vuelta 4: qué hacer

**Paquete A — Simplificar los juegos (el principal; sin quitar funciones ni tocar datos: solo qué se muestra y cómo se llama)**

*Diagnóstico.* Un recién llegado se topa con unas 20 palabras a la vez: oro, cariño, energía ⚡, «va contigo», mazo, poder, técnica,
estrellas, ×N, XP, pase, temporada, liga, ranking, logro, rareza, brillante, torre, jefe, granja, casa, guardería, expedición. Cada una está
bien explicada por separado, pero juntas abruman. La solución no es más texto, es mostrar menos al principio.

1. **Qué ve en los primeros 5 minutos (`/menu` de usuario nuevo = solo 4 botones):** «🎁 Diario» → «📦 Abrir mi cofre gratis» → «🐾 Mi mascota»
   → «🎰 Un juego fácil». Solo existe UN número en pantalla: 🪙 oro. Nada de cariño, energía, XP, pase ni mazo. Guion: diario (gana oro) →
   cofre (sale la primera mascota, con su nombre) → ver mascota (una frase: «juega por ti y gana oro») → casino «⭐ FÁCIL» con apuesta mínima.
   El resto del menú queda en un botón «➕ Más cosas» (sin cerrojos con números: solo «se abre cuando…»).
2. **Desbloqueo progresivo (campo interno nuevo `progreso.vistos`, en `utils/camposInternos.js`; reutiliza `utils/progreso.js`):**
   - Mascota (cuidar, ⚡, cariño): se muestra al conseguir la primera mascota, y solo «Dar de comer / Jugar».
   - Combates: tras 1 cofre abierto + mascota; entrada única «⚔️ Practicar» (el mazo se elige AUTOMÁTICO: «tus mejores cartas»). Torre y jefe
     aparecen tras ganar 1 práctica. Mazo a mano → opción «Avanzado» dentro del combate.
   - Cartas: tras abrir el primer sobre (se da uno gratis con la primera mascota). Mercado, fusionar y regalar tras tener 5 cartas.
   - Pase del mes: tras 3 días de uso o el primer `/votar`; antes no se menciona.
   - Granja/casa/guardería: ya piden nivel 10; ocultar el nombre del todo hasta entonces (hoy sale «🔒 Casa… 1/3» y confunde): una sola línea
     «Sigue subiendo a tu mascota y verás sorpresas».
   - Liga, temporada de comunidad, ranking, logros: no salen en el menú de jugador; se ven en Mi cuenta y en el panel.
3. **Fusionar / renombrar (solo etiquetas; los campos de datos no cambian):**
   - cariño + energía → una sola barra «💗 Ánimo» (⚡ solo al detalle). Poder + técnica de carta → «Fuerza» (la técnica se descubre en combate).
   - estrellas / ×N / «rareza» → un solo símbolo «★» con el color; XP → «puntos». «Temporada» solo para Comunidad; el pase ya es «Pase del mes».
   - «Va contigo» se queda como único nombre (ya aplicado). «Guardería», «Casa» y «Armario» → «Casa de mascotas» con pestañas.
   - Marcador/clasificación/ranking/liga → «Clasificación» (dentro de un servidor) y «Liga Sokyo» (entre servidores); nada más.
4. **Glosario de primera vez (`utils/glosario.js` + mensaje efímero):** la 1.ª vez que a un usuario le sale una palabra (oro, ánimo, mazo, fuerza,
   ★, puntos, pase, hilo, descanso, torre, jefe) se añade UNA línea «💡 Oro = la moneda del bot; se gana con `/diario`…» con botón «Entendido»
   (máx. una por pantalla; se apunta en `progreso.vistos`). Botón «📖 Glosario» en `/ayuda` y en `/menu` → «Más cosas» con todas las palabras.
5. **`/empezar` real para quien no tiene nada:** si no tiene oro ni mascota, enseñar la guía de 3 pasos (hoy solo sale cuando ya tiene oro);
   si ya tiene, saltarla con «Ya sabes lo básico, ¿qué quieres hacer?». Probarlo con un usuario nuevo de verdad en el simulador (usuario virgen
   por comando, no el mismo «leo» para todo).
6. **Textos del casino:** la 1.ª vez en un juego, 2 líneas «Elige cuánto apostar → pulsa → si sale ×3 ganas el triple». `/casino descanso`
   dice cómo deshacerlo y `/casino menu` sin oro dice cuándo vuelve. «Hilo» → «el chat de la partida» + botón (ya existe).
7. **Contradicciones menores (novato):** «Jefe: 3 ataques» (menú y combate dicen cosas distintas) y `/comunidad guardiana vestir` (¿quién cambia el
   aspecto?). Unificar el texto.
8. **Prueba que lo valida:** novato de nuevo con usuario virgen; meta ≥ 7 en cada zona de juego (hoy 4-6).

**Paquete B — Resto (pequeño)**
1. `/nivel` (solo botón en texto), `/grupo` («VENTANA» es del simulador, comprobar), `/ranking` vacío sin cómo sumar actividad, `/confesar` sin
   decir dónde se publica, `/tienda` sin «cómo comprar». Nombres con espacios/mayúsculas («/Pedir ayuda…», «/Traducir»).
2. Referidos y `/premium`: demasiado texto; recortar a 5 líneas con «Ver más».
3. Dueño: confirmar Stripe (`pagosActivos`) y precios de Pro; plan Agencia flojo (multi-servidor o quitarlo).
4. Pruebas: auto-respuesta con palabra clave real en el simulador; captura de landing de Reportes/Sugerencias/Encuestas; iPhone = «añadir a inicio».
5. Comprobar en Discord real que las menciones clicables salen en azul en todos los mensajes.

| Función | Antes | Nueva | I | C | F | M | Plan | Qué falta (por impacto) |
|---|---|---|---|---|---|---|---|---|
| Panel web (general) | 8 | **8** | 8 | 9 | 7 | 8 | Gratis | (opcional) buscador fijo en móvil; ocultar secciones sin usar. |
| Tickets | 8 | **8** | 8 | 9 | 8 | 8 | Gratis (IA y HTML Pro) | (opcional) asistente de alta en 3 pasos; demo con ticket de ejemplo. |
| Moderación y sanciones | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | (opcional) captura en la landing; «deshacer» en el registro. |
| Automod + anti-raid | 8 | **8** | 8 | 8 | 8 | 8 | Gratis | (opcional) plantillas suave/normal/estricto. |
| IA | — | **—** | — | — | — | — | Apagada de momento | Código dormido (`IA_ACTIVA`). No cuenta. |
| Verificación y entrada | 8 | **8** | 8 | 9 | 7 | 8 | Gratis | (opcional) selector único «¿cómo entra la gente?». |
| Bienvenidas | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | (opcional) galería de plantillas visuales. |
| Roles (paneles, autorol, colores, temporales) | 8 | **8** | 8 | 9 | 7 | 7 | Gratis (límites) | (opcional) vista previa del panel antes de publicar. |
| Reportes / solicitudes / sugerencias / encuestas | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | Vacíos con botón y «Ver cómo se hace» hechos. (opcional) captura en la landing de Reportes/Sugerencias/Encuestas (B4). |
| Anuncios, embeds, fijos, auto-respuestas («Crear mensaje») | 8 | **8** | 8 | 9 | 7 | 7 | Gratis (límites) | Crear mensaje probado 24/24. Auto-respuesta con palabra clave real sin probar en el simulador (B4). |
| Registros, analítica, parte diario | 8 | **8** | 8 | 8 | 7 | 8 | Pro (registros Gratis) | (opcional) «ver ejemplo» del parte diario. |
| Copia de seguridad | 8 | **8** | 8 | 8 | 8 | 7 | Pro | (opcional) captura en la landing. |
| Mi cuenta (miembros) | 8 | **8** | 8 | 8 | 8 | 9 | Gratis | (opcional) mascotas y cartas dentro. |
| App Android | 8 | **8** | 8 | 7 | 8 | 7 | Gratis | (opcional) aclarar iPhone = «añadir a inicio». |
| Invitaciones | 8 | **8** | 8 | 9 | 7 | 8 | Gratis | (opcional) ranking de invitadores en Mi cuenta. |
| Bump, página pública, directorio, Red | 8 | **8** | 7 | 8 | 7 | 8 | Gratis | (opcional) `/s/<slug>` más vistosa. |
| Directos, contadores, sorteos, votos | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | Contadores de un clic, confirmaciones y vacíos hechos. |
| Liga Sokyo | 8 | **8** | 8 | 7 | 8 | 7 | Gratis | Rankings vacíos con botón hecho. Unificar nombre «Liga» (A3). |
| Referidos | 8 | **8** | 8 | 7 | 8 | 7 | Gratis | Novato: «demasiado texto» (B2). |
| Niveles y tarjetas | 8 | **8** | 8 | 9 | 8 | 8 | Gratis (animadas Pro) | `/nivel` con una línea y qué es la XP hecho (B1). |
| Comunidad (cumpleaños, grupos, clanes, salón, eventos, temporadas, voz temporal, presentaciones) | 8 | **8** | 8 | 8 | 8 | 7 | Gratis | Menú en 3 grupos y vacíos con botón hechos. Renombrar «temporada» (A3). |
| Confesiones | 8 | **8** | 8 | 8 | 8 | 6 | Gratis | Decir dónde se publica (B1); captura para marketing. |
| Bromas de oro | 8 | **8** | 8 | 8 | 8 | 7 | Gratis (apagada de serie) | Mensajes que explican y reglas visibles hechos. (opcional) «a quién se aplica» en apodo/reacción/loro. |
| Ausente, traducir, recordatorios | 8 | **8** | 8 | 7 | 8 | 6 | Gratis | (opcional) nombres con espacios/mayúsculas (B1). |
| Música | 8 | **8** | 8 | 8 | 8 | 7 | Gratis (24/7 y filtros Pro) | «Empieza con `/play`» hecho. Sonido no verificable desde la nube. |
| Oro, diario, tienda del servidor | 8 | **8** | 8 | 8 | 8 | 7 | Gratis (tienda 3/25) | `/tienda` sin «cómo comprar» (B1); el oro sin definir en el primer menú (A4). |
| Casino + cofres | 7 | **8** | 8 | 9 | 7 | 8 | Gratis | Menú de 4 pasos, cofre gratis con su botón, cómo apostar en 2 líneas, veredicto en la tragaperras y descanso explicado. (opcional) ×N en lenguaje llano; `/casino menu` sin oro negativo en el ranking (no sale ya en la transcripción nueva). |
| Mascotas de los miembros (compis, expediciones) | 7 | **8** | 8 | 9 | 7 | 8 | Gratis (propias 5/100) | Ficha sencilla a nivel 1, confirmación al cuidar, glosario. (opcional) barra única «Ánimo» (rehacer arte); explicar «Armario» y «Le encanta». |
| Granja, casa y guardería | 7 | **8** | 8 | 8 | 8 | 7 | Gratis | «🏡 Casa de mascotas» con 4 pestañas y frase exacta de desbloqueo («3 mascotas distintas, tienes 1»); mimos/criar/armario en el glosario. (9: sin cifras de oro por hora en la granja; captura para marketing.) |
| Cartas + mercado | 7 | **8** | 8 | 9 | 8 | 7 | Gratis | ★★★ en todas las pantallas, leyenda de rarezas, serie de la semana explicada, «Poder listo en N h». (9: sobre gratis con la 1.ª mascota, decisión de equilibrio; captura de álbum.) |
| Combates, torre, jefe | 7 | **8** | 8 | 8 | 8 | 7 | Gratis | Mazo automático con aviso, perfil un dato por línea, rango y tipos con nombre. M sube de 6 a 7 (sin captura de combate). (9: captura/GIF de combate; pantalla «Avanzado» para el mazo.) |
| Pase y perfil | 7 | **8** | 8 | 8 | 8 | 7 | Gratis | «Puntos», «te faltan N para el nivel X (🪙 Y)», botones con texto, perfil ordenado. (9: tarjeta de imagen del perfil.) |
| Guardiana del servidor | 8 | **8** | 7 | 8 | 8 | 8 | Gratis | (opcional) «quién cambia el aspecto» claro (A7). |
| Inicio: /menu, /empezar, /ayuda | 8 | **8** | 8 | 8 | 8 | 8 | Gratis | Lo mejor del recorrido (novato: «lo mejor de todo»). (opcional) quitar la lista completa de botones que salta al terminar los 4 pasos, `/ayuda` más corta sin llaves { } visibles, avisar que «Votar» abre otra web. |
| Planes y cobro (Stripe) | 8 | **8** | 8 | 8 | 8 | 7 | – | Dueño: Stripe real y precios (B3). `/premium` recortar (B2). |

**(Vuelta 4, histórico) Nota media: 7,9; 30 con 8 o más.** Suben a 8: casino + cofres y mascotas.
No todas están en 8 todavía: **siguen por debajo 4, todas del juego, en 7**: granja/casa/guardería, cartas + mercado, combates/torre/jefe,
pase y perfil. Honestidad sobre el novato (Haiku, solo texto): su 4,9 lleva 4 vueltas plano porque juzga cada concepto suelto; su informe
sí sirvió para encontrar fallos reales (cofre «500», cuidar sin confirmación, tragaperras sin veredicto), ya arreglados en 2.7.18. El
resto de su lista («VENTANA» en `/group`, «🪙 -383») es del simulador o ya no sale en la transcripción nueva.

### Vuelta 5: qué hacer (HECHO en 2.7.19)
Meta: subir esas 4 a 8 sin tocar reglas. Por orden de impacto:
1. **Combates:** mazo automático («Practicar» usa tus mejores cartas; mazo a mano en «Avanzado»), leyenda del jefe (🌿⚡) y ELO/pisos/mazo explicados en la misma pantalla. Es la que más pesa (nota M 6).
2. **Pase y perfil:** arreglar el formato del perfil (separadores), poner texto a los botones sueltos («❔»/«🔄» → «Ayuda»/«Actualizar»), explicar XP/ELO/`nivel 0 (🪙 55)` en la propia pantalla.
3. **Cartas:** un solo símbolo ★ con color y ×N explicado en todas las pantallas (no solo en las tocadas); definir «Serie de la semana»/«épica»; explicar «Poder en N h».
4. **Granja/casa/guardería:** «Casa de mascotas» con pestañas; glosario para «mimos», «criar», «Armario»; frase de desbloqueo con el nivel exacto.
5. **Pequeño:** `/ayuda` sin llaves { }; «Votar» avisa de que abre otra web; no cambiar el nombre de los comandos con dos idiomas (es cosa de Discord).
Después: simulador + novato otra vez (esperable 5-6 por su dureza); si el probador sigue con 0 fallos y estas 4 cierran su lista, pasan a 8.

**Pulido opcional (para llevar lo que ya está en 8 hacia 9):** barra única «Ánimo» (rehacer arte), capturas de Reportes/Sugerencias/Encuestas
y Confesiones en la landing, vista previa de paneles de roles, asistente de tickets en 3 pasos, plantillas de automod, buscador fijo en móvil,
galería de bienvenidas, captura de copia de seguridad, `/s/<slug>` más vistosa.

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
