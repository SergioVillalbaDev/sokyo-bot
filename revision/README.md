# Revisión total con varios agentes

Cuatro sesiones de Claude Code trabajan a la vez, cada una en su propia carpeta del PC del dueño. Se
coordinan **solo por GitHub**. El objetivo es dejar el bot, el panel y la web terminados: sin fallos,
coherentes, fáciles de entender y con un aspecto profesional. **No hay prisa.** Vale más lento y bien
que rápido y a medias.

| Agente | Carpeta | Cada cuánto | Qué hace |
|---|---|---|---|
| **Principal** | `C:\sokyo\principal` | 20 min | Es el único que cambia el código y despliega. Lee todos los informes y arregla. |
| **Probador** | `C:\sokyo\probador` | 30 min | Prueba TODO como alguien que no conoce el bot. Encuentra fallos, cosas repetidas, contradicciones y lo que no se entiende. |
| **Producto** | `C:\sokyo\producto` | 60 min | Decide, función por función, si se queda, se quita, se junta con otra o iría mejor en otro bot. |
| **Calidad** | `C:\sokyo\calidad` | 45 min | Conoce el bot a fondo, prueba sabiendo lo que hay, lee todos los informes y pone una nota del 1 al 10 a cada sección. |

Cada agente sigue su prompt, `revision/prompts/<agente>.md`, y este documento. El `CLAUDE.md` de la
raíz explica cómo es el proyecto: también vale para todos, salvo lo que aquí se diga distinto.

## Dos ramas, y por qué

- **`feature/frontend-redesign`** = el código. **La Raspberry Pi despliega CUALQUIER commit nuevo de
  esta rama** en menos de 5 minutos y reinicia el bot (`deploy/deploy.sh`). Por eso **solo el
  Principal la toca**, y solo con tandas probadas.
- **`revision-informes`** = los informes. Es una rama aparte, sin código, que la Pi nunca despliega. En
  cada carpeta está montada en la subcarpeta **`.informes/`**, con `git worktree` (la prepara
  `revision/preparar.ps1`). Los agentes escriben ahí y la suben **al terminar cada ciclo**:

  ```bash
  cd .informes && git add -A && git commit -m "[<agente>] <resumen>" && git pull --rebase && git push
  ```

  Si el push falla porque otro agente ha subido algo justo antes, se repite `git pull --rebase && git push`
  (hasta 5 veces). Cada agente escribe **solo en su carpeta**, así que nunca hay choques.

Al empezar cada ciclo, todos hacen esto:

```bash
git pull --ff-only origin feature/frontend-redesign   # el código al día (el Principal trabaja en su rama, ver su prompt)
cd .informes && git pull --rebase                      # los informes al día
```

## Cómo se organizan los informes (`.informes/`)

```
probador/
  AAAA-MM-DD_HHMM.md     un informe por ciclo
  ultimo.md              copia del último (para leerlo rápido)
producto/
  decisiones.md          tabla viva: cada función → mantener / mejorar / juntar / quitar / otro bot, con el porqué
  AAAA-MM-DD_HHMM.md
calidad/
  notas.md               tabla viva de notas por sección (ver «Notas»)
  secciones.md           la lista de secciones que se puntúan
  AAAA-MM-DD_HHMM.md
principal/
  estado.md              qué se ha hecho con cada hallazgo (hecho, descartado y por qué, en curso)
  tandas.md              cada despliegue: versión, qué lleva y resultado en la Pi
  FIN.md                 solo cuando se cumple la condición de final
```

### Formato de cada hallazgo

Cada hallazgo lleva un **id que no se repite**: `PRB-0001` (probador), `PRD-0001` (producto) y
`CAL-0001` (calidad). Cada agente sigue su propia numeración: para saber el siguiente número, mira el
último que usó en sus informes.

```markdown
### PRB-0042 · [grave|medio|leve|idea] · <sección> · <título corto>
- **Qué pasa:** lo que se ve, con pasos para repetirlo.
- **Qué se esperaba:** …
- **Dónde:** archivo:línea si se sabe, comando, pantalla.
- **Propuesta:** cómo arreglarlo o mejorarlo.
```

Gravedad:
- **grave**: se rompe, se pierde algo (oro, datos, configuración), hay un fallo de seguridad o se puede
  hacer trampa.
- **medio**: no hace lo que dice, confunde mucho o está repetido o contradice otra parte.
- **leve**: textos, detalles visuales, pequeñas incomodidades.
- **idea**: una mejora que no es un fallo.

Un hallazgo que sigue sin arreglar **no se copia otra vez entero**. En el informe nuevo basta con poner
«Sigue: PRB-0042». El Principal anota en `principal/estado.md` qué ha pasado con cada id. Los demás
agentes lo leen y **comprueban de verdad** lo que dice «hecho». Si no está bien hecho, lo reabren con
«Reabierto: PRB-0042 — motivo».

## Notas (Calidad)

`calidad/notas.md` es una tabla con una fila por sección. Una sección es cada función de Discord y
cada sección del panel o página de la web. La lista está en `calidad/secciones.md`.

| Sección | Nota | Antes | Qué falta para el 9 | Fecha |
|---|---|---|---|---|

La nota (1-10) junta cinco cosas: **funciona sin fallos** (lo que más pesa), **se entiende sin
explicación**, **es coherente con el resto** (sin cosas repetidas ni contradicciones), **se ve
profesional** (móvil y escritorio, español e inglés) y **está completa**. Un 9 quiere decir que alguien
exigente no encontraría nada que mejorar a simple vista. Toda nota menor de 9 tiene que decir, en
concreto, qué falta.

## Condición de final

El trabajo termina **solo** cuando se cumple todo esto:
1. Todas las secciones de `calidad/notas.md` tienen **9 o más** en **dos pasadas seguidas** de Calidad.
2. No queda ningún hallazgo **grave** ni **medio** abierto.
3. El Principal ha desplegado la última tanda y la Pi la tiene funcionando (`/api/health`).

Entonces el Principal escribe `principal/FIN.md` con el resumen. Cada agente, al ver ese archivo,
termina su bucle.

## Herramientas: skills, plugins y todos los subagentes que hagan falta

El dueño da **permiso expreso** para todo esto: usadlo siempre que ayude a hacerlo mejor.

- **Subagentes sin límite.** Cada agente puede lanzar los subagentes que crea necesarios, en paralelo,
  aunque sean 50 o 100. Puede hacerlo con la herramienta Agent, con agentes propios en `.claude/agents/`
  o con **workflows**. Quedan autorizados la orquestación con muchos agentes y los workflows, sin
  preguntar. Si un workflow se queda corto de tamaño, se sube en `/config` → «Dynamic workflow size».
  Ejemplos:
  - un subagente por sección para probarlas todas a la vez;
  - varios revisores independientes de un mismo cambio;
  - uno que solo mire la versión móvil.
- **Skills y plugins.** Cada agente puede buscar e instalar las skills, plugins y servidores MCP que le
  sirvan: pruebas de webs, diseño de interfaces, accesibilidad, rendimiento, revisión de código,
  Playwright, etc.
  - Lo recomendable es lanzar al principio un subagente «explorador» que los busque, los compare y los
    instale. Por ejemplo, el marketplace oficial `anthropics/skills`, con `/plugin marketplace add` y
    `/plugin install`, o `claude mcp add` para un MCP.
  - Instaladlos **para el usuario** (no dentro del repo), así los tienen los cuatro agentes del PC.
  - Apuntad lo instalado en `.informes/<agente>/herramientas.md`, para que los demás sepan qué hay.
  - También se pueden **crear skills propias** (`~/.claude/skills/<nombre>/SKILL.md`) para lo que se
    repite, como «recorrer el panel en móvil y escritorio» o «pasar el simulador y resumir». Si una
    sirve para el proyecto a largo plazo, el Principal la sube a `.claude/skills/` del repo.
  - Solo de fuentes fiables (las oficiales de Anthropic o proyectos conocidos y mantenidos). Leed lo que
    hace antes de instalarlo y nunca le deis tokens ni secretos del bot.
- **Todo lo demás que haga falta**: programas, librerías de pruebas, navegadores de Playwright,
  herramientas de medida (Lighthouse), etc. Se instalan en el PC sin preguntar. Las dependencias nuevas
  del **bot** solo las añade el Principal, y solo si de verdad hacen falta: todo lo que va en
  `package.json` acaba en la Raspberry Pi.

## Reglas para todos

- **Solo el Principal** cambia el código de `feature/frontend-redesign` y despliega. Los demás pueden
  hacer pruebas en su carpeta (tocar código para probar algo, scripts, capturas), pero **nunca suben
  código**. Antes de cada ciclo dejan su carpeta limpia con `git checkout -- . && git clean -fd -e .informes`.
- **Nada de datos reales**: los agentes no tienen el `.env` de la Pi ni deben pedirlo. Todo se prueba
  con el simulador (`scripts/simulador/`), MongoDB en Docker y la web pública
  (`https://dashboard.sokyo.studio`: landing, `/servidores`, `/estado`, `/novedades`, `/ayuda`).
- **MongoDB de pruebas**: está en Docker (`sokyo-mongo`) o, si el PC no tiene Docker, en
  `C:\sokyo\mongo` (`node mongo.js`, en una pestaña aparte). Si no responde en 127.0.0.1:27017,
  arráncalo tú: `docker start sokyo-mongo`, o `node C:\sokyo\mongo\mongo.js` en segundo plano.
- **Cada agente usa su propia base de datos** en el MongoDB de Docker, para no pisarse:
  `MONGO_URI=mongodb://127.0.0.1:27017/sokyo_sim_<agente>?replicaSet=rs0&directConnection=true`.
- Si un agente puede abrir el Discord real (por ejemplo, con la extensión de Chrome), **solo en el
  servidor de pruebas Tokyto**, sin banear, expulsar ni borrar nada, y sin escribir en canales públicos
  de otros servidores.
- Nunca subir secretos, tokens, correos ni datos de personas a los informes.
- Los informes van en español sencillo, con el formato de arriba y al grano.
- Si a un agente se le corta la sesión (tokens, reinicio del PC), al volver sigue donde lo dejó: lee su
  último informe y `principal/estado.md`.
