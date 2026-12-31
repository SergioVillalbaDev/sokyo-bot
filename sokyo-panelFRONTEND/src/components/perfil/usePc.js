// ¿Pantalla de ordenador? (1024 px o más). Lo usan el inicio de «Mi cuenta» y la ventanita del panel.
import { useEffect, useState } from 'react';

const ES_PC = '(min-width: 1024px)';

export default function usePc() {
  const [pc, setPc] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(ES_PC).matches);
  useEffect(() => {
    const m = window.matchMedia?.(ES_PC);
    if (!m) return undefined;
    const cambio = () => setPc(m.matches);
    m.addEventListener('change', cambio);
    return () => m.removeEventListener('change', cambio);
  }, []);
  return pc;
}
