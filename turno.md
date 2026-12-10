# Turno actual

**Modo: A TOPE con UN SOLO ayudante a la vez** (el dueño, 15:15 y 15:35 UTC). Un ayudante arreglando por bloques, uno detrás de otro;
la sesión principal junta, prueba y despliega. Volver al modo ahorrador (PRINCIPAL → PRINCIPAL → CALIDAD → PRINCIPAL →
PRINCIPAL → PROBADOR, 20 min entre turnos, 1 ayudante) cuando el uso del límite de 5 h llegue al 70 % y falte más de 1 h
para que se renueve (el dueño lo avisa; si salta el límite, igual).

## Tanda en curso (10-12 15:20 UTC) → v2.6.5
5 ayudantes en paralelo:
- A · seguridad de la API y áreas: CAL-0006, 0013, 0014, 0015, 0019, 0023, 0028, 0044.
- B · cobros y referidos: CAL-0008, 0009, 0027 (desde revision-total@cddef5b, con los 3 fallos conocidos).
- C · trampas en juegos: CAL-0032…0035, 0037…0039 (+ leves de juegos).
- D · moderación y comunidad: CAL-0016…0018, 0030, 0031, 0040…0043, 0045…0048 (+ leves).
- E · aspecto del panel: CAL-0020, 0021, 0024, 0026, 0050…0055 + lo rápido del Probador 14:30.
Después: CALIDAD re-puntúa lo cambiado y PROBADOR prueba las zonas tocadas.

## 10-12 15:47 UTC
- **2.6.5 desplegada** (PR #105): todo lo de la tanda de arriba + 5 fallos de cobros que vio un revisor. Pi bien (música conectada).
- Calidad pasada 2: media 7,9 (antes 6,6), 16 secciones ≥9, sin reabiertos. Nuevos leves CAL-0138…0144.
- Siguiente: 1 ayudante con las secciones de 5-7 que más pesan (P30, P36, T05, D19, P32, P33, P25, T03) + CAL-0022, 0025, 0049,
  0056, 0138…0144. Luego otra tanda con el resto de secciones de 7 y después el Probador en móvil/tema oscuro.

## 10-12 ~16:30 UTC · MODO LENTO (el dueño: «70 %»)
- 2.6.6 desplegada (PR #106). Probador 2.6.6: 288 pantallas, solo 5 leves (PRB-0117…0121).
- En curso: tanda 5 (1 ayudante: PRB-0117…0121 + secciones de 7 y 8 + CAL-0056). Se deja terminar (pararlo tiraría lo gastado).
- Desde aquí, orden AHORRADOR: PRINCIPAL → PRINCIPAL → CALIDAD → PRINCIPAL → PRINCIPAL → PROBADOR, 20 min entre turnos,
  1 ayudante como mucho (Probador con sonnet), turnos de arreglos cortos hechos por la sesión principal.

## 10-12 16:52 UTC
- **2.6.7 desplegada** (PR #107, tanda 5). Pi bien.
- Pendiente de la tanda 5: D17 Analítica (subtítulo en inglés, «Net growth 0»), W01 (PRB-0031, 0034, CAL-0120, 0121),
  W03 (PRB-0033, CAL-0124), W04 (CAL-0115, 0116), W05 (PRB-0037, 0040, CAL-0117…0119), secciones de 8 (CAL-0068, 0076-0078,
  0080-0088, 0091, 0096-0102, 0110), PRB antiguos sin revisar, y `apiFetch` sin el texto de error en 4xx.
- **Siguiente turno: PRINCIPAL** (modo lento) → luego PRINCIPAL → CALIDAD → PRINCIPAL → PRINCIPAL → PROBADOR.

## 10-12 ~17:35 UTC · PRINCIPAL (lento)
- Hecho en `claude/eloquent-clarke-i1b7rk` (sin desplegar; se junta con el siguiente turno y sale como 2.6.8 a partir de ~18:50):
  `apiFetch` enseña el texto de la API en los 4xx (+ `codigo`, `cuerpo`); CAL-0115 (/estado sin refresco automático, enlace
  «Recargar»), CAL-0116 (sin «Lavalink x.y.z»), PRB-0040 (/ayuda/<no existe> → 404 con el índice), CAL-0118 (sin `?lang` la
  caché es privada + Vary). Test `test/revision-tanda6.test.js`. npm test 0 fallos, lint 0.
- **Siguiente turno: PRINCIPAL** (W05 restos: PRB-0037, CAL-0117, CAL-0119; W01 CAL-0120/0121; W03) → luego CALIDAD.

## 10-12 ~17:45 UTC · PRINCIPAL (lento)
- Encima de 0a5f6d7 (sin desplegar): PRB-0037 (/ayuda sin títulos repetidos; ficha del casino con sus 19 juegos), CAL-0117
  (mapa sin `loading=lazy`, con alt descriptivo y enlace para verlo en grande; sigue siendo PNG), CAL-0119 (`hreflang` +
  canonical por idioma en /ayuda, /estado, /novedades y /servidores: `documento({ idiomas: true })`). npm test 0 fallos.
- **Siguiente turno: CALIDAD** (re-puntuar W01-W05 y lo tocado en 2.6.7/tanda 6) → luego PRINCIPAL (desplegar 2.6.8 desde ~18:50).

## 10-12 ~18:15 UTC · CALIDAD pasada 3
- Media 7,9 → 8,5; 35/70 secciones ≥9; 0 graves/medios abiertos. Nuevos leves CAL-0145…0149 (ver calidad/2026-12-10_1805.md).
- **Siguiente turno: PRINCIPAL** → desplegar 2.6.8 (tanda 6 ya hecha) + CAL-0146, CAL-0149, CAL-0145 → luego PRINCIPAL (CAL-0148, 0087, 0147)
  → PROBADOR → …
