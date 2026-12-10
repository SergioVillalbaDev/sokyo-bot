// Preguntas de «¿Seguro?» dentro de la página (tanda 5). Antes, el panel usaba window.confirm:
// una ventana del navegador, en su idioma y su estilo, que en la app Android y en algunos
// móviles ni se ve bien. components/dashboard/Pregunta.jsx se registra aquí y la pinta.
//   if (!(await preguntar(t('…confirmDelete')))) return;
// `opciones.peligro` (por defecto true) pinta el botón de «Sí» en rojo; `opciones.si` / `opciones.no` cambian sus textos.
let manejador = null;

export const registrarPregunta = (fn) => {
  manejador = fn;
  return () => { if (manejador === fn) manejador = null; };
};

export const preguntar = (texto, opciones = {}) => {
  if (manejador) return manejador({ texto, peligro: true, ...opciones });
  // Sin la ventana montada (no debería pasar dentro del panel), la del navegador.
  return Promise.resolve(typeof window !== 'undefined' && window.confirm ? window.confirm(texto) : false);
};

// Un aviso con un solo botón («Entendido»), en lugar de window.alert.
export const avisar = (texto) => preguntar(texto, { aviso: true, peligro: false });
