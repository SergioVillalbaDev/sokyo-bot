// ¿Quién ha cambiado el formulario: la persona o el servidor? (lo usa
// hooks/useAutoguardado.js). Lógica pura, probada en test/revision-autoguardado.test.js.
//
// Ante la duda, de la persona: tomar por suyo algo del servidor solo vuelve a guardar
// lo que ya hay; tomar por del servidor algo suyo lo pierde sin avisar (CAL-0012).
// Pero el gesto que ABRE la sección nunca cuenta como tocarla: al abrir con el teclado
// (Ctrl + K → Enter, o Enter en el menú) el keyup llega después de que la sección ya
// está pintada, y con un clic pasa lo mismo con el pointerup/click si la vista ya
// estaba cargada. Si contara, lo que copia la vista del servidor un poco después se
// guardaba solo (PUT, historial y «Guardado · Deshacer» sin tocar nada).
export const ARRANQUE = 1200;
export const MARGEN_INTERACCION = 1500;
// Un keyup/pointerup/click/input/change es parte del gesto que empezó con el último
// keydown/pointerdown si llega antes de esto. Si no hay gesto reciente (un lector de
// pantalla que pulsa sin eventos de puntero ni de teclado), empieza en ese momento.
export const GESTO_MAX = 1000;

// Qué se sabe de lo último que ha tocado la persona.
//   ultima: cuándo fue la última señal (para el margen).
//   inicio: cuándo EMPEZÓ el gesto de esa señal (para saber si es de antes de abrir).
//   gesto: cuándo fue el último keydown (no repetido) o pointerdown.
export const SIN_INTERACCION = Object.freeze({ ultima: 0, inicio: 0, gesto: 0 });

// Apunta un evento de la persona (input, change, pointerdown, pointerup, keydown,
// keyup, click). `repetida`: keydown de una tecla que se mantiene pulsada.
export function registrarEvento(estado, { tipo, ahora, repetida = false }) {
  const empieza = tipo === 'pointerdown' || (tipo === 'keydown' && !repetida);
  const gesto = empieza ? ahora : estado.gesto;
  const inicio = !empieza && gesto && ahora - gesto < GESTO_MAX ? gesto : ahora;
  return { ultima: ahora, inicio, gesto };
}

// marcarInteraccion(): algo que termina más tarde que el toque (subir un GIF) y va a
// cambiar el formulario: cuenta como tocarlo ahora.
export const marcarAhora = (estado, ahora) => ({ ...estado, ultima: ahora, inicio: ahora });

// Un cambio es «del servidor» (pasa a ser lo guardado, no se guarda) si:
//   · desde que se abrió la sección no se ha tocado nada en ella (lo último que hizo la
//     persona empezó antes de abrir: incluido el gesto que la abrió); o
//   · hace rato (`margen`) que no se toca nada: la recarga tras guardar, una respuesta
//     que llega tarde.
// Todo lo demás es de la persona y se guarda, también lo que toca en los primeros
// milisegundos. `soloBorrador`: no llega nada del servidor después de abrir, así que
// pasado el arranque todo es de la persona (lo que cambia sin tocar, p. ej. una imagen
// que termina de subirse).
// `interaccion`: { ultima, inicio } (ver registrarEvento).
export function esCambioDelServidor({ ahora, listoDesde, interaccion, soloBorrador = false, arranque = ARRANQUE, margen = MARGEN_INTERACCION }) {
  const { ultima = 0, inicio = ultima } = interaccion || {};
  const tocadoDesdeQueAbrio = inicio > listoDesde;
  if (soloBorrador) return ahora - listoDesde < arranque && !tocadoDesdeQueAbrio;
  if (!tocadoDesdeQueAbrio) return true;
  return ahora - ultima > margen;
}
