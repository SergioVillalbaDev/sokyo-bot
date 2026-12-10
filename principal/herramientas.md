# Herramientas instaladas para la revisión

Fecha: 10-12-2026. Todo va instalado **para el usuario** (no dentro del repo): no se ha tocado
`package.json` ni se ha hecho ningún commit. Las fuentes son solo oficiales: el marketplace de
Anthropic (`anthropics/claude-plugins-official`), el repositorio de skills de Anthropic
(`anthropics/skills`), el MCP de Playwright de Microsoft (`@playwright/mcp`), Lighthouse (Google)
y Python de python.org (por winget, con la huella comprobada).

**Importante:** los plugins y skills nuevos se cargan al **abrir una sesión nueva** de Claude Code
(o con `/reload-plugins` en la que ya está abierta).

## Lo que hay en Claude Code

| Qué | Para qué sirve | Cómo se usa |
| --- | --- | --- |
| **Plugin `playwright`** (MCP oficial de Microsoft, `npx @playwright/mcp@latest`, v0.0.86) | Que Claude abra la web en un navegador real: navegar, pulsar, rellenar formularios, hacer capturas, leer la consola y la red. Ideal para probar el panel y la landing en móvil y escritorio. | Herramientas `mcp__plugin_playwright_playwright__*` (p. ej. `browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_resize`). Usa el Chrome instalado. Comprobado: `claude mcp list` → «Connected». |
| **Skill `webapp-testing`** (de `anthropics/skills`, copiada a `~/.claude/skills/webapp-testing`) | Guía para probar la web con scripts de Playwright en Python (arrancar el servidor, esperar, capturas, consola). | Skill `webapp-testing`. Su ayudante: `python ~/.claude/skills/webapp-testing/scripts/with_server.py --help`. |
| **Plugin `frontend-design`** (Anthropic) | Criterios de diseño de interfaces (tipografía, jerarquía, evitar lo «de plantilla»). Para el agente de Producto y para pulir pantallas. | Skill `frontend-design:frontend-design` (se activa sola al diseñar o rehacer una pantalla). |
| **Plugin `pr-review-toolkit`** (Anthropic) | Subagentes de revisión: `code-reviewer`, `silent-failure-hunter` (errores que se tragan sin avisar), `pr-test-analyzer` (huecos en los tests), `comment-analyzer`, `type-design-analyzer`, `code-simplifier`. | Comando `/pr-review-toolkit:review-pr` o pedir uno de esos agentes por su nombre. Complementa la skill `code-review` que ya venía. |
| **Plugin `claude-security`** (Anthropic, v0.13.1) | Revisión de seguridad a fondo: un equipo de agentes mapea el código, busca fallos explotables y verifica cada hallazgo; también revisa solo los cambios de una rama y propone parches. | `/claude-security` (menú) o «escanea los cambios de esta rama a nivel medium». Antes de empezar dice el coste en tiempo y tokens y pide confirmar. Es caro: mejor por partes (p. ej. `api/`) o solo sobre los cambios. |
| **Plugin `typescript-lsp`** (Anthropic) + `typescript-language-server` 6.1.0 global | Claude «entiende» el JS/JSX como un editor: ir a la definición, buscar usos, ver errores. Útil para revisar sin leer archivos enteros. | Automático (herramienta LSP) en `.js/.jsx/.mjs/.cjs`. |
| Skill `security-review` y `code-review` (ya venían) | Revisión de seguridad / de fallos del cambio actual. | `/security-review`, `/code-review`. |

Ya existían y no se han tocado: el marketplace `cli-anything` (de HKUDS, no es de Anthropic: no
se ha usado nada de él) y los conectores de claude.ai.

## Lo que hay fuera de Claude (en el PC)

| Qué | Para qué sirve | Cómo se usa |
| --- | --- | --- |
| **Playwright 1.65.2 para Node** en `C:\sokyo\herramientas` (lo creó otra sesión a la vez; se ha comprobado y se reutiliza) + **Chromium 159** en `%LOCALAPPDATA%\ms-playwright` | Scripts propios de pruebas en el navegador (recorrer las secciones, capturas en móvil/escritorio). | En un script: `require('C:/sokyo/herramientas/node_modules/playwright')`. CLI: `C:\sokyo\herramientas\node_modules\.bin\playwright`. Comprobado: abre Chromium sin ventana. |
| **Python 3.12.10** (winget, para el usuario; en el PATH para terminales nuevas) + **Playwright 1.65.3 para Python** | Lo necesita la skill `webapp-testing`. Usa el mismo Chromium de arriba. | `python tu_script.py` (en una terminal nueva). En la sesión ya abierta: `%LOCALAPPDATA%\Programs\Python\Python312\python.exe`. Comprobado. |
| **Lighthouse 13.8.0** (global, `npm i -g lighthouse`) | Nota de rendimiento, accesibilidad, buenas prácticas y SEO, en perfil móvil por defecto. | `lighthouse http://localhost:3000/ --chrome-flags="--headless=new" --output=html --output-path=informe.html` (añade `--only-categories=performance,accessibility` para ir más rápido; `--preset=desktop` para escritorio). Comprobado con example.com. |

## Lo que no se ha instalado y por qué

- **`security-guidance`** (plugin oficial): pone avisos al editar y, al terminar CADA respuesta y en
  cada `git commit`, lanza una revisión con Opus en segundo plano. Con 4 agentes trabajando a la vez
  gastaría muchos tokens y metería mensajes en todas las sesiones. Si el Principal lo quiere solo
  para él: `claude plugin install security-guidance@claude-plugins-official --scope project` en su
  carpeta (ya hay Python, que es lo que pide).
- **`code-review`** (plugin oficial): repite la skill `/code-review` que ya viene con Claude Code.
- **`example-skills` entero** (de `anthropics/skills`): trae 12 skills (arte, GIF de Slack, marcas…)
  que no sirven aquí; solo se ha copiado `webapp-testing`. El marketplace `anthropic-agent-skills`
  queda añadido por si hace falta otra.
- **Accesibilidad aparte (axe)**: no hay plugin oficial. Lighthouse ya incluye las comprobaciones de
  axe en su categoría «Accesibilidad»; si se quiere más detalle, `axe-core` (Deque) se puede meter
  en un script de Playwright desde `C:\sokyo\herramientas`.
- `npx playwright` dentro de `C:\sokyo\principal` no funciona porque el proyecto no tiene Playwright
  (y no se ha añadido a propósito): usar el de `C:\sokyo\herramientas` o el MCP.
- `claude-security` tiene una opción «vista en directo» que se deja como viene (activada).
