# Informe del probador (vuelta 3) — versión 2.7.15

Rama `claude/blissful-gauss-clbpwf`, al día con `feature/frontend-redesign` (merge: ya estaba actualizada). No se ha tocado el bot: no hay fallos que arreglar.

## Resultados
- `npm test`: **1313 ok, 0 fallos**. Lint del panel: limpio. Build del panel: ok.
- Simulador (`SIM_TRANSCRIPCION=1 node scripts/simulador/simular.js`, Discord en es-ES): **1367 interacciones, 61 comandos, 0 fallos**.
  Eventos y caminos tontos: 178 pruebas · 175 ok · 0 fallan · 1 rara (la de ⚠️3).
- Panel (`panel.js`, móvil 390 + escritorio 1440, 70 secciones + 8 páginas públicas): **sin errores de consola propios, sin desbordes, sin textos cortados,
  sin botones tapados**. Solo salen los dos «Subir» (falso aviso, ver ⚠️1) y el 404 esperado de `/s/no-existe`.
  Ya NO salen «Sancionar», «Reportar mensaje» ni «Preguntas sueltas» (arreglados en 2.7.14/2.7.15).
- `crearMensaje.js`: **24/24 bien** (crear, programar, editar, borrar, auto-respuestas, exportar/restaurar, copias, sin sesión → 401/403).
- Transcripción nueva: `docs/agentes/transcripcion.txt` (~34 KB): parte 1 = recorrido natural (/menu → /empezar → mascotas → combate de práctica →
  torre → cofre → cartas → casino → pase → /ayuda); parte 2 = el resto. Cabeceras con el nombre de comando en español; 74 respuestas idénticas omitidas.

## ❌ Fallos graves
Ninguno. Todos los comandos, botones, menús, eventos y caminos tontos responden sin excepciones; sin errores de código en el panel.

## ⚠️ Raros / mejorables
1. **Botones «Subir» (Canales, `config-canales`) y «Subir archivo» (Copia de seguridad, `seg-backup`)**: abren el selector de archivos del sistema; Playwright
   los cuenta como «sin efecto». NO es un fallo. (Es el falso aviso fijo del probador; se ignora.)
2. **La transcripción no es un usuario 100 % virgen en todos los pasos**: el simulador recorre los comandos por orden alfabético con el mismo usuario («leo»),
   así que cuando llega a `/menu` ya ha cobrado el oro diario y tiene una mascota (pantalla con 143 🪙). Para ver el primer minuto exacto de un novato, usar
   el informe del novato (`informe-novato.md`). Reproducir: abrir `docs/agentes/transcripcion.txt`, primera pantalla.
3. **Auto-respuestas con una palabra clave real**: no probadas (el setup rápido no deja ninguna). Es la única «RARA» del simulador.
4. **`owner-subs` abierta con una cuenta no propietaria** (demo): se lanza `GET /api/owner/servidores` y devuelve 403; la pantalla ya avisa «solo para el
   propietario». Solo ruido de consola en la demo (ahora no se contaba como incidencia propia en la pasada móvil+escritorio).
5. Sigue sin poderse probar desde aquí: música real (Lavalink/YouTube), Spotify, Twitch, Stripe e IA (servicios de fuera).
6. Entorno de pruebas: si queda un `demo.js` viejo en el puerto, el panel da 401 en todo. Matarlo antes (esta vez no había ninguno).
   Tras la pasada hay que parar el `demo.js` propio.

## Por función
✅ Tickets, moderación, automod, verificación, bienvenidas, roles, reportes, sugerencias, anuncios, registros, copias de seguridad,
panel y acceso, Mi cuenta, invitaciones, directos, liga, niveles, bromas de oro, comunidad, confesiones, oro/tienda, casino (30 juegos),
cofres, mascotas, cartas y mercado, combates y torre, pase, referidos, planes, mensajes y comandos «!», crear mensaje (API), estados vacíos del panel.
⚠️ Música: respuestas correctas, sonido no comprobable. ⚠️ Auto-respuestas reales sin probar (3).

## Cómo repetirlo
```
docker run -d --name mongo7 -p 27017:27017 mirror.gcr.io/library/mongo:7 --replSet rs0   # + rs.initiate (CLAUDE.md)
SIM_TRANSCRIPCION=1 node scripts/simulador/simular.js          # ~2 min; informe.txt, cobertura.txt, transcripcion.txt (se añade al final: borrarlo antes)
DEMO_PUERTO=3150 node scripts/demo-panel/demo.js &             # panel con Discord simulado
DEMO_PUERTO=3150 node scripts/simulador/panel.js               # panel-informe-*.txt (el simulador y crearMensaje NECESITAN la demo en marcha)
DEMO_PUERTO=3150 node scripts/simulador/crearMensaje.js
```
