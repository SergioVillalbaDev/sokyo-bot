# Demo del panel en local

Arranca **la API y el panel de verdad** (`api/server.js` + `sokyo-panelFRONTEND/dist`) con el Discord
simulado del simulador (`scripts/simulador/discordFalso.js`), MongoDB local y sesiones de staff de
prueba. Sirve para recorrer el panel con Playwright sin Discord, sin el `.env` real y sin la Pi.

## Arrancar (un solo comando)

```bash
npm --prefix sokyo-panelFRONTEND run build      # solo la primera vez o si cambia el panel
node scripts/demo-panel/demo.js
```

- Necesita MongoDB en `127.0.0.1:27017` con replica set (`docker start sokyo-mongo` o
  `node C:\sokyo\mongo\mongo.js`).
- Sale en **http://localhost:3100** (`DEMO_PUERTO` para cambiarlo; cada agente puede usar el suyo).
- Base de datos: `sokyo_demo` (cámbiala con `MONGO_URI`, p. ej. `…/sokyo_demo_calidad?replicaSet=rs0&directConnection=true`).
  **Se borra y se vuelve a sembrar en cada arranque** (`DEMO_CONSERVAR=1` para no borrarla).
- No usa el `.env`: sin API key, sin Stripe, sin Discord real, secreto de sesión aleatorio en cada arranque.

## Qué hay dentro

Servidor **«Nébula Gaming»** (en español, plan **Pro**) y **«Otro servidor»** (en inglés, plan **Free**). En Nébula Gaming:
- la configuración rápida con todos los módulos (como el simulador), tienda, casino, confesiones…;
- ~37 miembros con oro, XP, niveles y roles (Staff, Admin, VIP, Color);
- 30 días de estadísticas (Analítica), 5 tickets con conversación (abiertos y cerrados), 40 entradas de
  registro, 5 sanciones, un reporte y 4 sugerencias.

## Entrar

Al arrancar imprime tres enlaces y los guarda en `scripts/demo-panel/sesiones.json`:

| Sesión | Quién es |
|---|---|
| `dueno` | dueño y administrador de los dos servidores |
| `propietario` | propietario del bot (ve el grupo Propietario) |
| `mod` | moderador con el rol Staff |

Abrir el enlace guarda la sesión en el navegador y entra al panel. Los tokens solo valen hasta el
siguiente arranque.

## Playwright

```js
const { chromium } = require('playwright');
const s = require('C:/sokyo/<agente>/scripts/demo-panel/sesiones.json');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });     // o 1440 × 900
// Saltarse el tutorial, elegir servidor e idioma ANTES de entrar:
await p.addInitScript(() => {
  localStorage.setItem('sokyoOnboardingDone', '1');
  localStorage.setItem('sokyoGuild', '700000000000000001');   // Nébula Gaming
  localStorage.setItem('sokyoLang', 'es');                    // o 'en'
  localStorage.setItem('sokyoTheme', 'dark');                 // tema
});
p.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text()));
await p.goto(s.dueno.url, { waitUntil: 'networkidle' });
await p.evaluate(() => { location.hash = 'dashboard/mod-miembros'; });   // ids de sección: navConfig.js (tab)
```

## Límites

- Lo que manda a «Discord» no sale a ningún sitio (se guarda en memoria). Lo que depende de Discord de
  verdad (subir emojis, música, permisos reales) puede comportarse distinto.
- Las secciones que piden datos a servicios de fuera (top.gg, Twitch, Stripe) dirán que no están configuradas.
