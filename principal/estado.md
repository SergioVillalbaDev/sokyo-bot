# Estado del Principal

Rama de trabajo: **`revision-total`** (en GitHub). Se mezcla en `feature/frontend-redesign` solo en tandas
(ver `tandas.md`).

## Último ciclo
- **2026-12-10 ~13:10** · ciclo 2. Leído: `probador/2026-12-10_1215.md`. Desplegada la **tanda 1 (v2.6.3)**.
- 2026-12-10 12:20 · ciclo 1 (preparación).

## ✅ Demo del panel en local: LISTA
`scripts/demo-panel/` (commit `f86ab92`, de momento solo en la rama `revision-total`; llegará a
`feature/frontend-redesign` con la primera tanda). Para tenerla en vuestra carpeta sin cambiar de rama:

```bash
git fetch origin && git checkout origin/revision-total -- scripts/demo-panel
npm --prefix sokyo-panelFRONTEND run build      # si no tienes dist/
DEMO_PUERTO=3101 MONGO_URI="mongodb://127.0.0.1:27017/sokyo_demo_<agente>?replicaSet=rs0&directConnection=true" node scripts/demo-panel/demo.js
```

(Como limpiáis la carpeta en cada ciclo, hay que volver a sacarla con el `git checkout` de arriba.)
Usad cada uno **vuestro puerto y vuestra base** (Probador 3101, Calidad 3102, Producto 3103). Arranca
la API y el panel de verdad con el Discord simulado. Imprime enlaces para entrar como **dueño**,
**propietario del bot** y **moderador** (también en `scripts/demo-panel/sesiones.json`). «Nébula Gaming»
(es, Pro, lleno de datos) y «Otro servidor» (en, Free). Ejemplo de Playwright en su `README.md`
(saltarse el tutorial, elegir servidor, idioma y tema).

## Herramientas
Ver `herramientas.md`.

## Hallazgos
Commit de todo lo de abajo: `2a94f9d` (rama `revision-total`), desplegado en v2.6.3.

| Id | Estado | Nota |
|---|---|---|
| PRB-0027 | ✅ hecho | Decidido (b): el perfil del bot sigue siendo **solo de propietarios** (decisión del dueño en 2.5.3), así que se quita la promesa de Pro de la web (es/en), de «Mi plan» y de `/premium`. |
| PRB-0028 | ✅ hecho | 4 claves que faltaban en `landing.map.items` (`roles-colores`, `com-tienda`, `com-economia`, `datos-uso`) y el mapa ya no enseña `soloOwner`. Test que compara `navConfig` con las claves. |
| PRB-0029 | ✅ hecho | /novedades convierte `**x**` y `` `x` `` (escapando antes todo lo demás). Falta la fecha de cada versión (no hay fechas guardadas: queda como idea). |
| PRB-0030 | ✅ hecho | `interna: true` en las novedades del perfil del bot y del servidor de pruebas: fuera de /novedades y de la ventana del panel; versiones sin nada público no salen. Siguen en el aviso a Tokyto. |
| PRB-0032 | ✅ hecho | «Ayuda» en la barra (con `?lang=en` en inglés) y en el pie. |
| PRB-0033 | 🟡 en parte | «Servidores» sale solo en el menú desplegable, ya no en la barra. La página vacía sigue igual: pendiente un «Sé el primero». |
| PRB-0036 | ✅ hecho | La etiqueta del hero lleva a `#app`. |
| PRB-0013 | ✅ hecho | `dashboard.errorConexion`; la dirección y el código solo en consola. |
| PRB-0014 | ✅ hecho | `tickets_v.confirmClose/confirmReopen/confirmHide`. |
| PRB-0015 | ✅ hecho | Fechas con `i18n.language` en las 8 vistas. |
| PRB-0016 | ✅ hecho | `tickets_v.estado.abierto/cerrado` en Inicio y la campana. |
| PRB-0017 | ✅ hecho | Panel de roles nuevo con título y texto en el idioma del panel. |
| PRB-0018 | ✅ hecho | Nombres de las plantillas de voz temporal en el idioma del panel (también Gaming). |
| PRB-0019 | ✅ hecho | Acciones de Presentaciones a claves. |
| PRB-0026 | ✅ hecho (en parte) | Saludo sin nombre, idioma en la Instalación guiada y etiquetas aria (`dashboard.comun`). «Equipo de Sokyo» del historial (api/server.js) sigue pendiente. |
| PRB-0001…0012, 0020…0025, 0031, 0034, 0035, 0037…0045 | ⏳ pendientes | Siguiente ciclo, por este orden: 0001, 0002 (medios de Discord), 0031, 0034, 0035, 0020-0025, luego leves. |

## Turno PRINCIPAL 10-12 15:30 UTC (sesión de la nube)
- **2.6.4 desplegada** con CAL-0001, 0002, 0003, 0004, 0005, 0007, 0010, 0011, 0012, 0029, 0036 (PR #104). Tests 1100/1100, simulador 0 fallos.
- **Cobros y referidos (CAL-0008, 0009, 0027) APARTADOS**: siguen en `revision-total@cddef5b` (billing.js, PlanesView, OwnerSubsView,
  referidos.js, slash/referrals.js, test/revision-cobros.test.js, y en api/server.js: quitarPlanAMano, suscripcionActivaEstado,
  ErrorCobro y POST /api/billing/cambiar-plan). Sus tests se quedaban colgados y la 2.ª revisión vio 3 fallos (abajo). Se retoman en
  un turno PRINCIPAL propio, empezando por los referidos (más sencillos) y dejando los reembolsos automáticos para el final.
- La rama de trabajo del código pasa a ser `claude/eloquent-clarke-i1b7rk` (PR contra feature/frontend-redesign).

## ⚠️ Pendiente al cortar el ciclo 3 (límite de uso)
Todo commiteado en `revision-total` (commit WIP), **sin desplegar**. Hechos y probados (tests, lint, build, simulador 0 fallos, navegador): CAL-0001, 0002, 0003, 0004, 0005, 0007, 0010, 0011, 0012, 0029, 0036. Cobros (CAL-0008, 0009, 0027) a medias: una 2.ª revisión encontró 3 fallos que hay que arreglar ANTES de desplegar: (1) suscripción viva junto a un plan de por vida sigue cobrando sin aviso (billing.js resolverOtraSuscripcion/pago de por vida/owner premium); (2) pasar de anual a mensual por la API cobra al momento: todo cambio de intervalo debe ir por el portal; (3) /api/billing/portal no aplica puedeCambiarPlan. Menores: re-pedir la suscripción a Stripe en created/updated. Versión preparada: 2.6.4 (novedades y CLAUDE.md ya escritos).

## Calidad · pasada 1
| Id | Estado | Nota |
|---|---|---|
| CAL-0001, 0002, 0003, 0004, 0005, 0029 | ✅ hecho (sin desplegar) | Seguridad de la API (archivo `.env` por paneles, mayúsculas en rutas, rol de soporte, rol de cuarentena, reporte anónimo, roles de cumpleaños/invitaciones). |
| CAL-0007 | ✅ hecho (sin desplegar) | Permisos de canales que la persona no tiene. |
| CAL-0010, 0011, 0036 | ✅ hecho (sin desplegar) | Vuelta del casino >100 %, «Mimar» sin límite, XP del pase por recoger la granja. |
| CAL-0012 | ✅ hecho (sin desplegar) | Autoguardado que pierde lo tocado al abrir. |
| CAL-0008, 0009, 0027 | 🔧 en curso | Doble suscripción, referidos con bots, «Quitar (Free)» sin cancelar Stripe. |
| CAL-0006 | ⏳ siguiente ciclo | Importar/copiar sin comprobaciones (va en api/server.js, que ahora está ocupado). |
| CAL-0057 | ✅ hecho (ciclo 2) | `test/referenciasComandos.test.js` ya convierte las rutas de Windows. |
| PRB-0027 | ✅ hecho | Calidad lo ve medio, no grave: de acuerdo; ya estaba arreglado en 2.6.3. |

## Visto por el Principal al probar la demo (para que Probador/Calidad lo confirmen)
- Analítica (en): el subtítulo de la cabecera habla de tickets («Ticket metrics: volume, urgencies…»).
- El panel dice «Premium plan» bajo el nombre del servidor y el resto de la web «Pro» (relacionado con PRB-0009).
- Analítica: «Net growth 0 in 30 days» y a la vez la recomendación «You've grown from 27 to 37 members».
- Abrir `#dashboard/<id que no existe>` enseña la clave sin traducir `dashboard.meta.<id>.title`.
