// Modo noche del perfil de «Mi cuenta» (2.9.25), como el de la landing (components/landing/modoNoche.js):
// se recuerda en este navegador y vale para /cuenta (PC y móvil) y la ventanita del panel. Un aviso
// por la ventana hace que todos los perfiles abiertos en la pestaña cambien a la vez.
import { useCallback, useEffect, useState } from 'react';

const CLAVE = 'sokyoPerfilNoche';
const EVENTO = 'sokyo-perfil-noche';

export function leerNochePerfil() {
  try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; }
}

export default function useNochePerfil() {
  const [noche, setNoche] = useState(leerNochePerfil);
  useEffect(() => {
    const alCambiar = () => setNoche(leerNochePerfil());
    const deOtraPestana = (e) => { if (e.key === CLAVE) alCambiar(); };
    window.addEventListener(EVENTO, alCambiar);
    window.addEventListener('storage', deOtraPestana);
    return () => { window.removeEventListener(EVENTO, alCambiar); window.removeEventListener('storage', deOtraPestana); };
  }, []);
  const cambiar = useCallback((valor) => {
    try { localStorage.setItem(CLAVE, valor ? '1' : '0'); } catch { /* sin almacenamiento: dura lo que la página */ }
    setNoche(valor);
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return [noche, cambiar];
}
