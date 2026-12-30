// Parte de abajo de la landing (de Sokyo Music al pie). Va en una descarga aparte
// que llega después de pintar la portada: así el móvil la enseña antes.
import { useEffect } from 'react';
import Musica from './Musica';
import Funciones from './Funciones';
import Precios from './Precios';
import Preguntas from './Preguntas';
import Final from './Final';

export { default as Pie } from './Pie';

// alCargar: avisa a Landing de que las secciones ya existen (enlace directo a una de ellas).
export default function LandingResto({ onEnterDashboard, alCargar }) {
  useEffect(() => { alCargar?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Musica />
      <Funciones />
      <Precios />
      <Preguntas />
      <Final onEnterDashboard={onEnterDashboard} />
    </>
  );
}
