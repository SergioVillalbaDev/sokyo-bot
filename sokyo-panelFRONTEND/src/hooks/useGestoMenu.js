// Gestos del menú lateral en el móvil y la tablet (2.7.29): deslizar desde el borde izquierdo hacia la derecha lo
// abre y deslizar hacia la izquierda lo cierra. El menú sigue al dedo y, al soltar, se queda abierto o cerrado según
// lo lejos (un tercio) o lo rápido que haya ido.
//
// Para no estorbar:
//  - Abrir solo empieza en una franja junto al borde (FRANJA), sin el filo de la pantalla: el filo es del gesto
//    «atrás» del sistema (Android e iPhone).
//  - Si el dedo va más en vertical que en horizontal, es desplazar la página: no se toca.
//  - Nada de gestos sobre deslizadores, selectores de color, zonas de arrastre (ordenar canales), campos de texto,
//    carruseles que aún se pueden mover o lo marcado con data-sin-gesto.
//  - Con «reducir movimiento» el menú no sigue al dedo: se abre o se cierra de golpe al soltar.
import { useEffect, useRef } from 'react';

export const FRANJA = { desde: 12, hasta: 44 }; // px desde el borde izquierdo donde puede empezar «abrir»
const DECIDIR = 10;        // px que hay que mover el dedo antes de saber si es horizontal o vertical
const UMBRAL = 1 / 3;      // fracción del ancho del menú para que se quede como al soltar
const RAPIDO = 0.45;       // px/ms: un gesto corto pero rápido también vale
const DRAWER = '(max-width: 1023px)';
const EXCLUIR = 'input, textarea, select, [contenteditable="true"], [role="slider"], [draggable="true"], canvas, .touch-none, [class*="touch-pan"], [data-sin-gesto], .sk-arrastrando';

// ¿Hay algo que se desplace en horizontal debajo del dedo y que aún pueda ir en esa dirección?
function carruselQueSeMueve(el, haciaDerecha) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') {
        if (haciaDerecha ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
      }
    }
  }
  return false;
}

// ¿El dedo está sobre una ventana o un fondo que flota encima de la página?
function dentroDeAlgoFijo(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.getAttribute('role') === 'dialog' || getComputedStyle(n).position === 'fixed') return true;
  }
  return false;
}

// Qué haría el gesto al soltar: abrir (true) o cerrar (false).
export function decidir({ modo, dx, ancho, ms }) {
  const v = ms > 0 ? dx / ms : 0;
  if (modo === 'abrir') return dx > ancho * UMBRAL || v > RAPIDO;
  return !(-dx > ancho * UMBRAL || v < -RAPIDO);
}

export default function useGestoMenu(abierto, setAbierto) {
  const estado = useRef(abierto);
  useEffect(() => { estado.current = abierto; }, [abierto]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('ontouchstart' in window || navigator.maxTouchPoints > 0)) return undefined;
    const drawer = window.matchMedia(DRAWER);
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
    let g = null; // gesto en curso

    const piezas = () => ({ menu: document.querySelector('.sk-sidebar'), velo: document.querySelector('[data-velo-menu]') });
    // Con «translate» (lo que usan las clases de Tailwind v4), no «transform»: si no, se sumarían.
    const pintar = (pos, ancho) => {
      const { menu, velo } = piezas();
      if (menu) { menu.style.transition = 'none'; menu.style.translate = `${pos}px 0`; }
      if (velo) { velo.style.transition = 'none'; velo.style.opacity = String(Math.max(0, Math.min(1, 1 + pos / ancho))); }
    };
    const limpiar = () => {
      const { menu, velo } = piezas();
      for (const n of [menu, velo]) if (n) { n.style.transition = ''; n.style.translate = ''; n.style.opacity = ''; }
    };

    const alMover = (e) => {
      if (!g || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - g.x;
      const dy = t.clientY - g.y;
      if (!g.horizontal) {
        if (Math.abs(dx) < DECIDIR && Math.abs(dy) < DECIDIR) return;
        // Vertical, o hacia el lado que no toca: no es nuestro (se desplaza la página con normalidad).
        if (Math.abs(dy) > Math.abs(dx) || (g.modo === 'abrir' ? dx <= 0 : dx >= 0)
          || (g.modo === 'cerrar' && carruselQueSeMueve(g.objetivo, false))) { terminar(); return; }
        g.horizontal = true;
      }
      e.preventDefault(); // ya es nuestro: que la página no se mueva a la vez
      g.dx = dx;
      if (quieto.matches) return;
      const pos = g.modo === 'abrir' ? Math.min(0, -g.ancho + dx) : Math.min(0, dx);
      pintar(pos, g.ancho);
    };
    const alSoltar = (e) => {
      if (!g) return;
      const hecho = g.horizontal;
      const abrir = hecho ? decidir({ modo: g.modo, dx: g.dx, ancho: g.ancho, ms: (e.timeStamp || performance.now()) - g.t }) : null;
      terminar();
      if (hecho && abrir !== estado.current) setAbierto(abrir);
    };
    function terminar() {
      document.removeEventListener('touchmove', alMover);
      document.removeEventListener('touchend', alSoltar);
      document.removeEventListener('touchcancel', alCancelar);
      limpiar();
      g = null;
    }
    function alCancelar() { terminar(); }

    const alEmpezar = (e) => {
      if (g || e.touches.length !== 1 || !drawer.matches) return;
      const t = e.touches[0];
      const objetivo = e.target instanceof Element ? e.target : null;
      if (!objetivo || objetivo.closest(EXCLUIR)) return;
      // Una ventana abierta encima (buscador, editar canal, confirmación…) manda: sobre algo fijo encima de la
      // página (una ventana o su fondo) no se abre el menú.
      if (!estado.current && dentroDeAlgoFijo(objetivo)) return;
      let modo = null;
      if (estado.current) modo = 'cerrar';
      else if (t.clientX >= FRANJA.desde && t.clientX <= FRANJA.hasta && !carruselQueSeMueve(objetivo, true)) modo = 'abrir';
      if (!modo) return;
      const { menu } = piezas();
      g = { modo, x: t.clientX, y: t.clientY, t: e.timeStamp || performance.now(), dx: 0, horizontal: false, objetivo, ancho: menu?.offsetWidth || 284 };
      document.addEventListener('touchmove', alMover, { passive: false });
      document.addEventListener('touchend', alSoltar);
      document.addEventListener('touchcancel', alCancelar);
    };

    document.addEventListener('touchstart', alEmpezar, { passive: true });
    return () => { document.removeEventListener('touchstart', alEmpezar); if (g) terminar(); };
  }, [setAbierto]);
}
