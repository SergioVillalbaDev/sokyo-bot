// Lo que comparten las secciones de la landing y no es un componente: los
// grupos del menú del panel (para contar sus secciones) y el aviso de «ya se
// ve» que arranca las animaciones de una escena.
import { useEffect, useRef } from 'react';
import { navGroups } from '../dashboard/navConfig';

// Grupos del menú que ve cualquiera (sin el de los propietarios del bot).
export const GRUPOS = Object.fromEntries(navGroups.filter((g) => !g.owner).map((g) => [g.id, g]));

// Cuántas secciones tiene un bloque del menú (sin las de los propietarios del bot).
export const seccionesDe = (sec) => sec.groups.filter((id) => GRUPOS[id]).reduce((n, id) => n + GRUPOS[id].items.filter((it) => !it.soloOwner).length, 0);

// Escena con animaciones de entrada: lleva la clase sl-escena-viva y, cuando
// asoma en pantalla (en cuanto entra por encima del 15 % de abajo, sea cual sea
// el alto de la ventana), recibe sl-visto (una sola vez). Las animaciones viven en
// landing.css; con «reducir movimiento» no hay estado oculto y todo se ve.
export function useEscenaViva() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') { el.classList.add('sl-visto'); return undefined; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { el.classList.add('sl-visto'); io.disconnect(); }
    }, { rootMargin: '0px 0px -15% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}
