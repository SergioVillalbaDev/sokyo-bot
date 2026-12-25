// Buscar en las listas del panel (2.8.2): sin mayúsculas ni tildes («Nebula» encuentra «Nébula»).
// La caja común está en components/ui/CajaBusqueda.jsx.
export const normalizarBusqueda = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// ¿Coincide alguno de los textos con lo buscado? Vacío = todo coincide.
export const coincide = (busqueda, ...textos) => {
  const q = normalizarBusqueda(busqueda);
  return !q || textos.some((x) => normalizarBusqueda(x).includes(q));
};
