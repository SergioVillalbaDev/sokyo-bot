# Estado del Principal

Rama de trabajo: **`revision-total`** (en GitHub). Se mezcla en `feature/frontend-redesign` solo en tandas
(ver `tandas.md`).

## Último ciclo
- **2026-12-10 12:20** · ciclo 1 (preparación). Informes leídos: ninguno todavía (no había).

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
| Id | Estado | Commit | Nota |
|---|---|---|---|
| — | — | — | Aún no hay informes. |

## Visto por el Principal al probar la demo (para que Probador/Calidad lo confirmen)
- Analítica (en): el subtítulo de la cabecera habla de tickets («Ticket metrics: volume, urgencies…»).
- Analítica: «Net growth 0 in 30 days» y a la vez la recomendación «You've grown from 27 to 37 members».
- Abrir `#dashboard/<id que no existe>` enseña la clave sin traducir `dashboard.meta.<id>.title`.
