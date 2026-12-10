# Herramientas de pruebas disponibles (10-12-2026)

## Librerías de Node en `C:\sokyo\herramientas` (fuera del repo)
| Paquete | Versión | Para qué |
|---|---|---|
| `playwright` | 1.65.2 | Abrir el panel/web en Chromium (móvil y escritorio), pulsar, capturas, consola |
| `@axe-core/playwright` (axe-core) | 4.14.1 | Accesibilidad dentro de una página de Playwright |
| `lighthouse` | 13.8.0 | Rendimiento, accesibilidad, buenas prácticas y SEO (perfil móvil por defecto) |

Chromium de Playwright: `C:\Users\svill\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe`.
También hay Chrome del sistema en `C:\Program Files\Google\Chrome\Application\chrome.exe`.

### Cómo usarlas
```js
const { chromium, devices } = require('C:/sokyo/herramientas/node_modules/playwright');
const { AxeBuilder } = require('C:/sokyo/herramientas/node_modules/@axe-core/playwright');

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ ...devices['Pixel 7'] }); // o viewport 1440x900
await pagina.goto('http://localhost:3000/panel');
const r = await new AxeBuilder({ page: pagina }).withTags(['wcag2a', 'wcag2aa']).analyze();
console.log(r.violations.map(v => `${v.impact} ${v.id}: ${v.nodes.length}`));
```
Lighthouse (probado: funciona con el Chromium de Playwright):
```bash
cd C:/sokyo/herramientas
CHROME_PATH="C:/Users/svill/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe" \
  npx --no-install lighthouse http://localhost:3000/ --quiet --chrome-flags="--headless=new" \
  --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=<ruta>.json
```
Añade `--preset=desktop` para escritorio. Ojo: en local no hay compresión de Cloudflare, así que la nota de
rendimiento sale algo más baja que en producción (ver CLAUDE.md, 1.4.0).

## Plugins y skills de Claude Code (usuario)
- Marketplaces: `claude-plugins-official` y `anthropic-agent-skills` (`anthropics/skills`), ambos oficiales;
  también `cli-anything` (HKUDS, NO oficial: no se ha usado ni instalado nada de él).
- Plugins instalados (oficiales): `playwright` (servidor MCP `npx @playwright/mcp@latest`), `frontend-design`,
  `pr-review-toolkit`, `claude-security`.
- Skill `webapp-testing` (de `anthropics/skills`) ya está en `~/.claude/skills/webapp-testing` (idéntica a la del
  marketplace oficial). Sirve para probar webapps locales con Playwright (scripts en Python; aquí conviene más usar
  las librerías de Node de arriba). No ha hecho falta instalar nada más con `claude plugin install`.
- MCP: Claude Docs conectado; motion y Swagger piden autenticación (no se usan).

## Pendiente
- El MCP de Playwright sale «Not checked (folder not trusted)»: para usarlo hay que abrir `claude` una vez en la
  carpeta y aceptar la confianza (es interactivo, no se ha forzado). No hace falta: las librerías de Node bastan.
