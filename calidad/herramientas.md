# Herramientas que usa Calidad

Ya estaban instaladas en el PC (para el usuario, valen para los cuatro agentes):

- **Plugins de Claude Code** (marketplace oficial `claude-plugins-official`): `playwright`, `frontend-design`,
  `pr-review-toolkit`, `claude-security`.
- **Skill** `webapp-testing` (Playwright para probar webs locales).
- **`C:\sokyo\herramientas`** (npm): `playwright` 1.65 (Chromium en `%LOCALAPPDATA%\ms-playwright`),
  `@axe-core/playwright` (accesibilidad) y `lighthouse` (rendimiento). Se usan con
  `NODE_PATH=C:\sokyo\herramientas\node_modules`.
- **MongoDB de pruebas** sin Docker: `C:\sokyo\mongo\mongo.js` (127.0.0.1:27017, replica set `rs0`). Calidad usa
  las bases `sokyo_sim_calidad*`.

No ha hecho falta instalar nada más en este ciclo.
