// Las ventanas del panel se cierran también con la tecla Escape (antes solo pulsando fuera o en la X).
// 2.6.9: el probador las dejaba abiertas y tapaban los botones de la sección.
import { useEffect, useRef } from 'react';

export function useCerrarConEscape(cerrar) {
  const ultimo = useRef(cerrar);
  useEffect(() => { ultimo.current = cerrar; });
  useEffect(() => {
    const alTeclear = (e) => { if (e.key === 'Escape' && typeof ultimo.current === 'function') ultimo.current(); };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);
}
