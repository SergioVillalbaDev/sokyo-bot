// Borrar con «Deshacer» (2.8.2). En vez de preguntar «¿Seguro?», lo borrado desaparece de la
// lista al momento y abajo sale un aviso unos segundos con el botón «Deshacer». Si nadie lo
// deshace, se borra de verdad; si ese borrado falla, vuelve a la lista y el aviso sale en rojo.
// components/dashboard/AvisoBorrado.jsx se registra aquí y pinta el aviso.
//   borrarConDeshacer({ texto, ocultar, restaurar, borrar })
//   - ocultar(): lo quita de la lista en pantalla (sin tocar el servidor).
//   - restaurar(): lo vuelve a poner (normalmente, recargar la lista).
//   - borrar({ keepalive }): el DELETE de verdad; devuelve true si ha ido bien.
// Si se cierra la página con borrados pendientes, se mandan en ese momento (keepalive).
export const ESPERA_BORRADO = 6000;

let manejador = null;
const pendientes = new Map(); // id → { borrar, temporizador }
let siguiente = 1;

export const registrarAvisoBorrado = (fn) => {
  manejador = fn;
  return () => { if (manejador === fn) manejador = null; };
};

const avisar = (aviso) => { if (manejador) manejador(aviso); };

const ejecutar = async (id, opciones = {}) => {
  const p = pendientes.get(id);
  if (!p) return;
  pendientes.delete(id);
  clearTimeout(p.temporizador);
  let ok;
  try { ok = (await p.borrar(opciones)) !== false; } catch { ok = false; }
  if (!ok) {
    try { await p.restaurar?.(); } catch { /* la lista se recargará al volver */ }
    avisar({ id, estado: 'error', texto: p.texto });
  }
};

// `clave` (p. ej. el _id): mientras espera, las recargas de la lista lo siguen ocultando (sinPendientes).
export const borrarConDeshacer = ({ clave, texto, ocultar, restaurar, borrar }) => {
  const id = siguiente++;
  try { ocultar?.(); } catch { /* si no se puede ocultar, el aviso sigue valiendo */ }
  // Los que ya esperaban vuelven a contar desde ahora: el aviso los junta en uno y su «Deshacer» vale para todos.
  for (const [otro, p] of pendientes) { clearTimeout(p.temporizador); p.temporizador = setTimeout(() => ejecutar(otro), ESPERA_BORRADO); }
  const temporizador = setTimeout(() => ejecutar(id), ESPERA_BORRADO);
  pendientes.set(id, { clave, borrar, restaurar, texto, temporizador });
  avisar({
    id, estado: 'borrado', texto,
    deshacer: async () => {
      const p = pendientes.get(id);
      if (!p) return false;
      pendientes.delete(id);
      clearTimeout(p.temporizador);
      try { await p.restaurar?.(); } catch { /* nada */ }
      return true;
    },
  });
  return id;
};

// Quita de una lista recién cargada lo que está esperando a borrarse.
export const sinPendientes = (lista) => {
  if (!pendientes.size || !Array.isArray(lista)) return lista;
  const claves = new Set([...pendientes.values()].map((p) => p.clave).filter(Boolean));
  return claves.size ? lista.filter((x) => !claves.has(x?._id ?? x?.id)) : lista;
};

// Para pruebas y al cerrar la página: manda ya todo lo pendiente.
export const borrarPendientesYa = () => Promise.all([...pendientes.keys()].map((id) => ejecutar(id, { keepalive: true })));
export const hayBorradosPendientes = () => pendientes.size > 0;

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (pendientes.size) borrarPendientesYa(); });
}
