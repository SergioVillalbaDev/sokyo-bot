# Notas de Calidad

Escala y reglas: `revision/README.md` → «Notas». Lista de secciones: `secciones.md`. Una sección con un hallazgo
grave o medio abierto no puede tener 9. Los fallos que tocan a todo el panel (tema oscuro, autoguardado, móvil) se
apuntan en **P36** y en las secciones donde se ven.

Pasada 1 · 2026-12-10 · informe `2026-12-10_1233.md`.
Pasada 2 · 2026-12-10 · informe `2026-12-10_1548.md` (solo se re-puntúan las secciones tocadas por 2.6.4 y 2.6.5;
«Antes» = nota de la pasada 1).
Pasada 3 · 2026-12-10 · informe `2026-12-10_1805.md` (solo las secciones tocadas por 2.6.6, 2.6.7 y la tanda 6 sin
desplegar; «Antes» = nota de la pasada 2 en las filas «(p3)»).

| Sección | Nota | Antes | Qué falta para el 9 | Fecha |
|---|---|---|---|---|
| D01 Casino | 8 | 6 | CAL-0010/0059/0060 arreglados. Queda PRB-0006, PRB-0003 (por confirmar con Probador), CAL-0135 (idea) | 2026-12-10 (p2) |
| D02 Cofres y compañeros | 8 | 8 | CAL-0056 (medio) cerrado. Queda CAL-0148 (bloques sin resumen/estado) | 2026-12-10 (p3) |
| D03 Cartas y mercado | 9 | 8 | CAL-0139 arreglado (precio mínimo y sin vender de vuelta 7 días). Un triángulo de 3 cuentas queda como idea | 2026-12-10 (p3) |
| D04 Combates | 9 | 7 | CAL-0038 y CAL-0063 arreglados y probados (rendirse antes de la ronda 3 no paga) | 2026-12-10 (p2) |
| D05 Pase, logros y /empezar | 9 | 6 | CAL-0011/0036/0037/0065 arreglados (mimar sin efecto no cuenta, granja ≥1 h, sobres sin anime) | 2026-12-10 (p2) |
| D06 Oro, diario, votos y tienda | 9 | 7 | CAL-0040/0058/0064/0066 arreglados | 2026-12-10 (p2) |
| D07 Mascota del servidor | 8 | 7 | CAL-0035/0067/0069 arreglados. Queda CAL-0068 (interruptor en la 5.ª pestaña) | 2026-12-10 (p2) |
| D08 Liga Sokyo | 9 | 7 | CAL-0054/0070/0071 arreglados | 2026-12-10 (p2) |
| D09 Clanes y guerra | 9 | 7 | CAL-0032 (48 h en el clan para cobrar, también el +15 %) y CAL-0072 arreglados. CAL-0136 es idea | 2026-12-10 (p2) |
| D10 Bromas | 9 | 7 | CAL-0033/0073/0074 arreglados | 2026-12-10 (p2) |
| D11 Temporadas | 9 | 8 | CAL-0138 arreglado: estado interno y Deshacer/importar empiezan una temporada nueva (probado en test con MongoDB) | 2026-12-10 (p3) |
| D12 Niveles | 8 | 6 | CAL-0028 arreglado (solo /uploads o https pública con redSegura). Queda CAL-0076 | 2026-12-10 (p2) |
| D13 Buscar grupo | 8 | 8 | Solo detalles: nombre de la sala sin filtro, dos ventanas a la vez crean dos grupos. Falta comprobar en Discord real | 2026-12-10 |
| D14 Cumpleaños | 9 | 7 | CAL-0029 arreglado (y guardia al repartir) | 2026-12-10 (p2) |
| D15 Confesiones | 9 | 6 | CAL-0030 y CAL-0031 arreglados (borrado en bloque de 2: sin autor en auditoría) | 2026-12-10 (p2) |
| D16 Ausente y traducir | 8 | 8 | CAL-0073 arreglado. Queda CAL-0077 | 2026-12-10 (p2) |
| D17 Música y voz temporal | 9 | 7 | CAL-0056, CAL-0103 (24/7 al saltar, también desde el panel) y CAL-0133 arreglados. Sonido sin probar en la Pi | 2026-12-10 (p3) |
| D18 Invitaciones | 8 | 7 | CAL-0029 arreglado. Queda CAL-0078 | 2026-12-10 (p2) |
| D19 Referidos | 8 | 7 | CAL-0140 y CAL-0079 arreglados. Falta un sitio en el panel (Referidos solo en Discord) | 2026-12-10 (p3) |
| D20 Moderación | 8 | 8 | CAL-0056 cerrado (Centro de mando en bloques). Quedan CAL-0080…0083 | 2026-12-10 (p3) |
| D21 Reportes | 8 | 8 | CAL-0056 cerrado. Queda CAL-0087 (botón «Guardar» y autoguardado a la vez) | 2026-12-10 (p3) |
| D22 Tickets | 8 | 6 | CAL-0003/0013/0014, PRB-0014/0016 arreglados. Queda CAL-0088 | 2026-12-10 (p2) |
| D23 Herramientas del staff | 8 | 8 | CAL-0084 | 2026-12-10 |
| D24 Básicos | 9 | 8 | PRB-0027 arreglado (/premium ya no promete la marca). CAL-0134 es idea | 2026-12-10 (p2) |
| P01 Inicio y Centro de funciones | 8 | 7 | CAL-0021/0026 arreglados (admin en /api/mis-permisos). Quedan CAL-0097, CAL-0098 | 2026-12-10 (p2) |
| P02 Automod | 9 | 8 | CAL-0142 arreglado (los 12 interruptores con nombre) | 2026-12-10 (p3) |
| P03 Verificación | 9 | 7 | CAL-0013 y CAL-0018 arreglados (el autorol no da el rol de acceso y el Diagnóstico lo avisa) | 2026-12-10 (p2) |
| P04 Bienvenidas y autorol | 8 | 8 | CAL-0056 medio cerrado (Auto-roles en bloques). Queda CAL-0148 (Bienvenidas con un solo bloque) | 2026-12-10 (p3) |
| P05 Roles | 8 | 8 | CAL-0148 (Roles, 620 líneas, sigue sin bloques ni «En esta sección») | 2026-12-10 (p3) |
| P06 Paneles de roles | 9 | 8 | CAL-0056 arreglado (bloques con resumen) | 2026-12-10 (p3) |
| P07 Colores de nombre | 8 | 8 | CAL-0085 | 2026-12-10 |
| P08 Mi cuenta (mensaje) | 9 | 7 | CAL-0112, CAL-0108 y CAL-0056 arreglados | 2026-12-10 (p3) |
| P09 Sorteos, eventos y encuestas | 8 | 8 | CAL-0056 cerrado. Quedan CAL-0099…0101 | 2026-12-10 (p3) |
| P10 Sugerencias | 8 | 8 | CAL-0056 cerrado. Quedan: avisar al autor al cambiar de estado y votar la propia | 2026-12-10 (p3) |
| P11 Presentaciones | 8 | 6 | CAL-0043 y PRB-0019 arreglados. Quedan CAL-0102 | 2026-12-10 (p2) |
| P12 Solicitudes al staff | 9 | 7 | CAL-0046 arreglado (emojis validados, error real de Discord) | 2026-12-10 (p2) |
| P13 Dinámicas | 9 | 7 | CAL-0111 (gota/trivia a medias tras reiniciar) y CAL-0056 arreglados | 2026-12-10 (p3) |
| P14 Salón de la fama | 9 | 8 | CAL-0106 arreglado (imagen del embed, no su enlace) | 2026-12-10 (p3) |
| P15 Bump | 9 | 7 | CAL-0129 arreglado (vista previa en el idioma del bot). Sin probar con DISBOARD real | 2026-12-10 (p3) |
| P16 Página pública | 9 | 7 | CAL-0048 arreglado (sin +18 en el directorio y noindex) | 2026-12-10 (p2) |
| P17 Avisos de directos | 8 | 8 | CAL-0109 arreglado. Queda CAL-0110 (IPv6 de transición en redSegura) | 2026-12-10 (p3) |
| P18 Contadores | 9 | 6 | CAL-0044 arreglado (solo «crecimiento») | 2026-12-10 (p2) |
| P19 Red Sokyo | 9 | 8 | Cifras en el idioma del servidor que recibe | 2026-12-10 (p3) |
| P20 Anuncios y creador de mensajes | 8 | 7 | CAL-0144, CAL-0108 y CAL-0056 arreglados. Queda CAL-0107 (Creador sin área en el menú) | 2026-12-10 (p3) |
| P21 Auto-respuestas y fijos | 9 | 7 | CAL-0114 (palabra entera) y CAL-0108 arreglados | 2026-12-10 (p3) |
| P22 Analítica y resumen | 8 | 7 | CAL-0113 y CAL-0056 arreglados. Nuevo CAL-0147 (subtítulo solo de tickets y dos cifras de crecimiento que no cuadran) | 2026-12-10 (p3) |
| P23 Uso y actividad del staff | 9 | 7 | CAL-0104 y CAL-0105 arreglados | 2026-12-10 (p3) |
| P24 Registro | 9 | 7 | CAL-0089 y CAL-0056 arreglados | 2026-12-10 (p3) |
| P25 Diagnóstico | 9 | 7 | CAL-0022 arreglado (15 referencias y 7 avisos nuevos, rutas y pestañas comprobadas) | 2026-12-10 (p3) |
| P26 Canales y categorías | 8 | 5 | CAL-0007 (cambiosDePermisos + comprobarPersona), CAL-0002, CAL-0055, CAL-0050 arreglados | 2026-12-10 (p2) |
| P27 Emojis y stickers | 9 | 8 | CAL-0094 arreglado (errores de stickers traducidos y su límite) | 2026-12-10 (p3) |
| P28 Acceso al panel | 8 | 5 | CAL-0003/0013/0015 arreglados. Queda CAL-0086 | 2026-12-10 (p2) |
| P29 Perfil del bot | 9 | 7 | PRB-0027 arreglado: solo propietarios y sin promesa en Pro | 2026-12-10 (p2) |
| P30 Textos, prefijo e idioma | 8 | 5 | CAL-0025 y CAL-0090 arreglados. Nuevo CAL-0145 (la leyenda promete prefijo en casi todos; «Cargando…» para siempre si falla el catálogo) | 2026-12-10 (p3) |
| P31 Historial de cambios | 8 | 8 | CAL-0138 arreglado. Queda CAL-0091 (error al deshacer con icono verde) | 2026-12-10 (p3) |
| P32 Copia de seguridad | 9 | 7 | CAL-0092, CAL-0093, CAL-0143 y CAL-0138 arreglados | 2026-12-10 (p3) |
| P33 Plan y premium | 8 | 7 | CAL-0095 arreglado. Falta probar con Stripe real (modo test) | 2026-12-10 (p3) |
| P34 App móvil | 9 | 9 | Nada visible. Versión, tamaño y huella de la APK coinciden | 2026-12-10 |
| P35 Propietario | 8 | 8 | CAL-0141 y CAL-0095 arreglados. Queda CAL-0096 (ahora pesa más: hay más campos internos dentro de objetos) | 2026-12-10 (p3) |
| P36 Estructura del panel | 8 | 6 | CAL-0056 (medio) cerrado y CAL-0130…0132 arreglados. Quedan CAL-0148 y CAL-0149 (foco en «Sí» de la ventana «¿Seguro?») | 2026-12-10 (p3) |
| W01 Landing | 7 | 7 | PRB-0034 (lang/título en inglés), PRB-0031 (precios), PRB-0028, CAL-0120, CAL-0121 | 2026-12-10 |
| W02 Mi cuenta | 8 | 8 | PRB-0034, CAL-0121, CAL-0122 | 2026-12-10 |
| W03 Servidores y página pública | 7 | 7 | hreflang añadido. Quedan PRB-0033 (en parte), CAL-0124, CAL-0125 y CAL-0146 | 2026-12-10 (p3) |
| W04 Estado y novedades | 8 | 7 | CAL-0115 y CAL-0116 arreglados. Quedan CAL-0127 y CAL-0146 (/novedades: misma caché por idioma que CAL-0118) | 2026-12-10 (p3) |
| W05 Ayuda web | 9 | 7 | PRB-0037, PRB-0040, CAL-0117, CAL-0118 y CAL-0119 arreglados | 2026-12-10 (p3) |
| T01 Primera experiencia | 8 | 8 | PRB-0044 (pide Administrador), CAL-0126; falta probar en Discord real | 2026-12-10 |
| T02 Comandos y ayuda | 9 | 8 | CAL-0025 arreglado (la guía sale del catálogo) | 2026-12-10 (p3) |
| T03 Textos e idiomas | 8 | 7 | CAL-0095 y CAL-0109 arreglados. Quedan PRB-0034 y CAL-0127 | 2026-12-10 (p3) |
| T04 Rendimiento | 9 | 9 | Lighthouse móvil 100/100/100/98. Detalles: CAL-0117, CAL-0137 | 2026-12-10 |
| T05 Seguridad y trampas | 9 | 7 | CAL-0049 arreglado (CSP en todas las páginas; scripts en línea solo en las del servidor). La sesión en localStorage queda como decisión | 2026-12-10 (p3) |

**Nota media:** 8,5 (70 secciones; pasada 2: 7,9; pasada 1: 6,6).
**Secciones con 9 o más:** 35 de 70 (D03, D04, D05, D06, D08, D09, D10, D11, D14, D15, D17, D24, P02, P03, P06, P08,
P12, P13, P14, P15, P16, P18, P19, P21, P23, P24, P25, P27, P29, P32, P34, T02, T04, T05, W05).
**¿Cumple la condición de final?** No: 35 secciones por debajo de 9 (todas con 7 u 8, por leves). Graves abiertos: 0.
Medios abiertos: 0 (CAL-0022, CAL-0025, CAL-0049 y CAL-0056 cerrados) y ningún medio nuevo; 5 leves nuevos (CAL-0145…0149).
**¿La cumplía la pasada anterior?** No.
