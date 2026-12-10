// El pie «Powered by Sokyo» que el bot pone en sus mensajes de los servidores Free
// (utils/marca.js: pieMarca). Para las vistas previas del panel. `esPremium` empieza en
// null («cargando») y nunca se trata como Free.
export const pieMarca = (esPremium) => (esPremium === false ? 'Powered by Sokyo' : '');

// CAL-0108: lo mismo que hace el bot con los mensajes que escribe el staff (utils/marca.js):
// garantizarMarca → el pie del embed lleva «Powered by Sokyo» en Free (se añade si falta), y
// lineaMarcaTexto → un mensaje de solo texto lo lleva en una línea al final.
const MARCA = 'Powered by Sokyo';
export const pieConMarca = (pie, esPremium) => {
  const propio = String(pie || '').trim();
  if (esPremium !== false) return propio;
  if (!propio) return MARCA;
  return /sokyo/i.test(propio) ? propio : `${propio} · ${MARCA}`;
};
export const textoConMarca = (texto, esPremium) => (esPremium === false && String(texto || '').trim() ? `${texto}\n— ${MARCA}` : texto);
