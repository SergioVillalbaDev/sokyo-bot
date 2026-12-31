// Modo noche de «Mi cuenta» (2.9.25): la MISMA preferencia que la landing (components/landing/modoNoche.js),
// así el modo elegido vale en las dos. Sirve para /cuenta (PC y móvil) y la ventanita del panel; un aviso
// por la ventana hace que todo lo abierto en la pestaña cambie a la vez.
import { useCallback, useEffect, useState } from 'react';
import { leerNoche, guardarNoche, CLAVE_NOCHE } from '../landing/modoNoche';

const CLAVE = CLAVE_NOCHE;
const EVENTO = 'sokyo-perfil-noche';
const leerNochePerfil = leerNoche;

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
    guardarNoche(valor);
    setNoche(valor);
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return [noche, cambiar];
}
