// Landing: «monocromo tecnológico» (src/landing.css, docs/agentes/landing.md).
// Portada oscura con las cuatro tarjetas de zonas, lo que le quita de encima a
// un admin (arcos, cristal y el panel real), el panel en vídeos, los juegos para
// la comunidad, precios, preguntas y añadirlo a Discord.
import { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react';
import Navbar from './Navbar';
import Hero from './Hero';
import RecargaSiFalla from '../RecargaSiFalla';
import '../../landing.css';

// Lo de más abajo llega en otra descarga (ver LandingResto.jsx); el pie, del mismo archivo.
const LandingResto = lazy(() => import('./LandingResto'));
const Pie = lazy(() => import('./LandingResto').then((m) => ({ default: m.Pie })));

export default function Landing({ onEnterDashboard }) {
  const raiz = useRef(null);
  // Lo de abajo se pide cuando la portada ya está pintada (dos fotogramas
  // después): así no le quita al móvil tiempo de descarga ni de proceso. Y se
  // monta como transición: React lo hace a trozos y no bloquea la página.
  const [resto, setResto] = useState(false);
  useEffect(() => {
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => startTransition(() => setResto(true))); });
    return () => cancelAnimationFrame(id);
  }, []);
  // Las secciones de abajo no se pintan hasta que se acercan (sl-diferido): con
  // ellas sin pintar el navegador calcularía mal dónde cae un enlace interno
  // (#pricing…). Al pulsar uno, se pintan todas antes del salto.
  const alPulsar = (e) => { if (e.target.closest?.('a[href^="#"]')) raiz.current?.classList.add('sl-listo'); };
  // Enlace directo a una sección (p. ej. sokyo.studio/#pricing): cuando el
  // navegador buscó el ancla, la sección aún no existía. Se salta a ella en
  // cuanto llegan las secciones de abajo (LandingResto avisa al montarse).
  const irAlEnlace = () => {
    const seccion = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    if (!seccion) return;
    raiz.current?.classList.add('sl-listo');
    setTimeout(() => seccion.scrollIntoView({ block: 'start' }), 50);
  };
  useEffect(() => {
    // El panel usa el tema «lima»; la landing tiene sus propios colores (landing.css).
    document.documentElement.setAttribute('data-theme', 'lima');
  }, []);

  return (
    <div ref={raiz} className="sl" onClickCapture={alPulsar}>
      <Navbar onEnterDashboard={onEnterDashboard} />
      <main>
        <Hero />
        {resto && <RecargaSiFalla><Suspense fallback={null}><LandingResto onEnterDashboard={onEnterDashboard} alCargar={irAlEnlace} /></Suspense></RecargaSiFalla>}
      </main>
      {resto && <RecargaSiFalla><Suspense fallback={null}><Pie onEnterDashboard={onEnterDashboard} /></Suspense></RecargaSiFalla>}
    </div>
  );
}
