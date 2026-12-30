// Landing «pastel» (2.9.18), de la maqueta de una propietaria: portada con el
// banner de Sokyo, Sokyo Music (reproductor de ejemplo), lo que hace, precios,
// preguntas y la llamada final. Modo noche con el interruptor de la barra (se
// recuerda en este navegador). Estilo en src/landing.css (.lp-*).
import { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react';
import Navbar from './Navbar';
import Hero from './Hero';
import RecargaSiFalla from '../RecargaSiFalla';
import { leerNoche, guardarNoche, pintarFondo } from './modoNoche';
import '../../landing.css';

// Lo de más abajo llega en otra descarga (ver LandingResto.jsx); el pie, del mismo archivo.
const LandingResto = lazy(() => import('./LandingResto'));
const Pie = lazy(() => import('./LandingResto').then((m) => ({ default: m.Pie })));

export default function Landing({ onEnterDashboard }) {
  const raiz = useRef(null);
  const [noche, setNoche] = useState(leerNoche);
  const cambiarNoche = () => { guardarNoche(!noche); setNoche(!noche); };

  // Fondo de la página (lo que asoma al estirar el scroll) y color de la barra del móvil.
  useEffect(() => pintarFondo(noche), [noche]);

  // Lo de abajo se pide cuando la portada ya está pintada (dos fotogramas después)
  // y se monta como transición: no le quita al móvil tiempo de descarga ni de proceso.
  const [resto, setResto] = useState(false);
  useEffect(() => {
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => startTransition(() => setResto(true))); });
    return () => cancelAnimationFrame(id);
  }, []);

  // Enlace directo a una sección (p. ej. sokyo.studio/#pricing): cuando el navegador
  // buscó el ancla, la sección aún no existía. Se salta a ella en cuanto llega.
  const irAlEnlace = () => {
    const seccion = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    if (!seccion) return;
    raiz.current?.classList.add('lp-listo');
    setTimeout(() => seccion.scrollIntoView({ block: 'start' }), 50);
  };

  return (
    <div ref={raiz} className={`lp ${noche ? 'lp-noche' : ''}`}>
      <Navbar onEnterDashboard={onEnterDashboard} noche={noche} cambiarNoche={cambiarNoche} />
      <main>
        <Hero onEnterDashboard={onEnterDashboard} />
        {resto && <RecargaSiFalla><Suspense fallback={null}><LandingResto onEnterDashboard={onEnterDashboard} alCargar={irAlEnlace} /></Suspense></RecargaSiFalla>}
      </main>
      {resto && <RecargaSiFalla><Suspense fallback={null}><Pie onEnterDashboard={onEnterDashboard} /></Suspense></RecargaSiFalla>}
    </div>
  );
}
