// Bloques de la sección abierta (2.6.0): cada <Plegable> se apunta aquí con su título, emoji,
// resumen y estado, y <DeUnVistazo> (arriba de cada sección) los enseña todos juntos, en el
// orden en que salen en la página. Así, al llegar a una sección se ve de un vistazo todo lo que
// ofrece y cómo está cada parte; al pulsar una, se abre y se baja hasta ella.
const bloques = new Map(); // id -> { id, titulo, emoji, resumen, estado, el, abrir }
const oyentes = new Set();
let foto = [];

const ordenar = () => [...bloques.values()].filter((b) => b.el?.isConnected)
  .sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
const avisar = () => { foto = ordenar(); oyentes.forEach((f) => f()); };
let pendiente = false;
// Varios bloques se apuntan en el mismo fotograma: se avisa una vez.
const avisarLuego = () => { if (pendiente) return; pendiente = true; queueMicrotask(() => { pendiente = false; avisar(); }); };

export function apuntarBloque(info) { bloques.set(info.id, info); avisarLuego(); }
export function quitarBloque(id, el) { if (bloques.get(id)?.el === el) { bloques.delete(id); avisarLuego(); } }
export function suscribirBloques(f) { oyentes.add(f); return () => oyentes.delete(f); }
export const fotoBloques = () => foto;
