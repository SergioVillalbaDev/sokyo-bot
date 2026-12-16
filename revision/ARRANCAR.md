# Cómo arrancar la revisión en el PC (Windows)

> **Desde el 10-12-2026 se trabaja POR TURNOS:** una sola sesión que va cambiando de papel (ver
> `revision/prompts/turnos.md`). Solo hacen falta dos pestañas.
>
> 1. **Base de datos**: `node C:\sokyo\mongo\mongo.js` (déjala abierta).
> 2. **El agente**:
>
>    ```
>    cd C:\sokyo\principal
>    git pull
>    claude --dangerously-skip-permissions --model opus
>    ```
>
>    y dentro de Claude:
>
>    ```
>    /loop 20m Modo por turnos: sigue revision/prompts/turnos.md y revision/README.md. Haz UN turno.
>    ```
>
> Lo de abajo es el modo antiguo, con 4 agentes a la vez. Gastaba el límite en una hora.


## 1. Instalar lo necesario (una sola vez)

Instala estos programas. En todos vale la opción por defecto.

1. **Git for Windows**: https://git-scm.com/download/win
2. **Node.js 22 LTS**: https://nodejs.org
3. **Docker Desktop**: https://www.docker.com/products/docker-desktop/. Pide reiniciar el PC. Al
   volver, ábrelo y espera a que diga «Engine running».
4. **Claude Code**: abre **PowerShell** y ejecuta:

   ```
   irm https://claude.ai/install.ps1 | iex
   ```

   Cierra PowerShell, abre otro y escribe `claude`. La primera vez te pide iniciar sesión con tu cuenta
   de Claude. Cuando termine, sal con `/exit`.

Después, en PowerShell:

```
git config --global user.name "Tu nombre"
git config --global user.email "tu-correo-de-github"
```

Para que el PC **no se duerma** mientras trabajan (enchufado a la corriente):

```
powercfg /change standby-timeout-ac 0
```

## 2. Preparar las carpetas (una sola vez)

```
cd $HOME
git clone --branch feature/frontend-redesign https://github.com/SergioVillalbaDev/sokyo-bot.git sokyo-tmp
powershell -ExecutionPolicy Bypass -File sokyo-tmp\revision\preparar.ps1
```

El script hace esto:

- crea `C:\sokyo\principal`, `probador`, `producto` y `calidad`;
- monta los informes;
- arranca MongoDB en Docker;
- instala las dependencias.

Si GitHub pide iniciar sesión, hazlo en la ventana del navegador. Cuando acabe, puedes borrar
`sokyo-tmp`.

## 3. Arrancar los 4 agentes

Abre **Windows Terminal** con 4 pestañas. Arranca uno en cada pestaña, **primero el Principal**.

**Pestaña 1, Principal**

```
cd C:\sokyo\principal
claude --dangerously-skip-permissions --model opus
```

y dentro de Claude escribe:

```
/loop 20m Eres la sesion PRINCIPAL. Sigue revision/prompts/principal.md y revision/README.md: haz un ciclo completo.
```

**Pestaña 2, Probador**

```
cd C:\sokyo\probador
claude --dangerously-skip-permissions --model opus
```

```
/loop 30m Eres el PROBADOR. Sigue revision/prompts/probador.md y revision/README.md: haz un ciclo completo.
```

**Pestaña 3, Producto**

```
cd C:\sokyo\producto
claude --dangerously-skip-permissions --model opus
```

```
/loop 60m Eres PRODUCTO. Sigue revision/prompts/producto.md y revision/README.md: haz un ciclo completo.
```

**Pestaña 4, Calidad**

```
cd C:\sokyo\calidad
claude --dangerously-skip-permissions --model opus
```

```
/loop 45m Eres CALIDAD. Sigue revision/prompts/calidad.md y revision/README.md: haz un ciclo completo.
```

La primera vez, en cada carpeta, Claude pregunta si confías en ella y te avisa del modo sin permisos.
Acepta las dos cosas.

## Bueno saber

- **Cerrar la pestaña para su agente.** El bucle solo funciona con la pestaña abierta. Si se cierra o
  se reinicia el PC, vuelve a entrar en su carpeta, ejecuta `claude --continue
  --dangerously-skip-permissions` y repite su línea `/loop`.
- **Pararlo**: dile en esa pestaña «para el bucle», o cierra la pestaña.
- **Ver cómo va**:
  - en GitHub, rama `revision-informes`: `calidad/notas.md` tiene las notas y
    `principal/estado.md` lo que se ha arreglado;
  - cada tanda desplegada sale como «Bot actualizado» en Tokyto.
- **Límite de uso**: cuatro agentes a la vez gastan mucho del plan de Claude. Cuando se llega al
  límite, se paran hasta que se renueva y siguen solos en la siguiente vuelta del bucle. Si se para
  demasiado, cierra Producto (es el que menos falta hace todo el rato) o pon `--model sonnet` en el
  Probador.
- **Subagentes, skills y plugins**: cada agente puede lanzar los subagentes que quiera (aunque sean 50
  o 100) e instalarse las skills y plugins que le hagan falta. Lo tienen autorizado en
  `revision/README.md`. Para que los workflows grandes no se queden cortos, en cada pestaña escribe
  `/config` y sube «Dynamic workflow size» al máximo. Tantos agentes gastan el plan **mucho** más
  rápido: es lo esperado.
- **Los bucles caducan a los 30 días.** Si la revisión dura más, repite la línea `/loop`.
- **El modo sin permisos** deja que cada agente ejecute comandos sin preguntarte (si no, se pararía
  toda la noche esperando a que pulses «sí»). Solo trabajan en `C:\sokyo` y en GitHub, pero tienen
  acceso a tu PC. No dejes en esas carpetas nada que no deba tocarse.
