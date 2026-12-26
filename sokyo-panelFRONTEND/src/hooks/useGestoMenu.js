// Gestos del menú lateral en el móvil y la tablet (2.7.29): deslizar hacia la derecha lo abre y deslizar hacia la
// izquierda lo cierra. El menú sigue al dedo y, al soltar, se queda abierto o cerrado según lo lejos (un tercio) o lo
// rápido que haya ido.
//
// 2.9.13: el filo izquierdo de la pantalla es del gesto «atrás» del sistema (Safari en el iPhone y muchos Android).
// Ese gesto no se puede parar desde la web: si el nuestro empezaba ahí, el navegador volvía a la sección anterior. Por
// eso abrir ya NO empieza en el borde: se desliza a la derecha desde dentro de la pantalla (ZONA_ABRIR, entre el filo y
// un tercio del ancho). Si aun así el navegador va «atrás», el panel cierra el menú y muestra la sección anterior.
//
// Para no estorbar:
//  - Si el dedo no va claramente en horizontal (al menos HORIZONTAL veces más que en vertical), es desplazar la
//    página: no se toca.
//  - Nada de gestos sobre deslizadores, selectores de color, zonas de arrastre (ordenar canales), campos de texto,
//    zonas que se desplazan de lado (tablas, pestañas, carruseles) o lo marcado con data-sin-gesto.
//  - Con «reducir movimiento» el menú no sigue al dedo: se abre o se cierra de golpe al soltar.
import { useEffect, useRef } from 'react';

export const FILO = 40;    // px junto al borde izquierdo que son del gesto «atrás» del sistema: ahí no empieza nada
const DECIDIR = 10;        // px que hay que mover el dedo antes de saber si es horizontal o vertical
const HORIZONTAL = 1.5;    // para abrir, el dedo debe ir al menos esto más en horizontal que en vertical
const UMBRAL = 1 / 3;      // fracción del ancho del menú para que se quede como al soltar
const RAPIDO = 0.45;       // px/ms: un gesto corto pero rápido también vale
const DRAWER = '(max-width: 1023px)';
const EXCLUIR = 'input, textarea, select, [contenteditable="true"], [role="slider"], [draggable="true"], canvas, .touch-none, [class*="touch-pan"], [data-sin-gesto], .sk-arrastrando';

// Dónde puede empezar «abrir» (px desde el borde izquierdo), según el ancho de la pantalla: fuera del filo y hasta un
// tercio del ancho (al menos 110 px, para pantallas estrechas).
export function zonaAbrir(anchoPantalla) {
  return { desde: FILO, hasta: Math.max(110, Math.round((anchoPantalla || 0) / 3)) };
}
export function puedeEmpezarAbrir(x, anchoPantalla) {
  const z = zonaAbrir(anchoPantalla);
  return x >= z.desde && x <= z.hasta;
}

// Tras mover el dedo: 'esperar' (aún poco), 'si' (es nuestro) o 'no' (desplazar la página u otra cosa).
export function direccion({ modo, dx, dy }) {
  if (Math.abs(dx) < DECIDIR && Math.abs(dy) < DECIDIR) return 'esperar';
  if (Math.abs(dy) > Math.abs(dx)) return 'no'; // lo vertical es desplazar la página
  if (modo === 'abrir') return dx > 0 && Math.abs(dx) >= Math.abs(dy) * HORIZONTAL ? 'si' : 'no';
  return dx < 0 ? 'si' : 'no';
}

// ¿Hay algo que se desplace en horizontal debajo del dedo? Con «haciaIzquierda» (el dedo va a la izquierda), solo si
// aún le queda contenido por ese lado.
function carruselQueSeMueve(el, haciaIzquierda) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    // <main> se desplaza en vertical (overflow-x queda «auto» sin que nadie lo pida): no cuenta como carrusel.
    if (n.tagName === 'MAIN' || n === document.scrollingElement) continue;
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') {
        if (!haciaIzquierda || n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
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
        const d = direccion({ modo: g.modo, dx, dy });
        if (d === 'esperar') return;
        // Vertical, poco horizontal o hacia el lado que no toca: no es nuestro (se desplaza la página con normalidad).
        if (d === 'no' || (g.modo === 'cerrar' && carruselQueSeMueve(g.objetivo, true))) { terminar(); return; }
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
      else if (puedeEmpezarAbrir(t.clientX, window.innerWidth) && !carruselQueSeMueve(objetivo, false)) modo = 'abrir';
      if (!modo) return;
      const { menu } = piezas();
      g = { modo, x: t.clientX, y: t.clientY, t: e.timeStamp || performance.now(), dx: 0, horizontal: false, objetivo, ancho: menu?.offsetWidth || 284 };
      document.addEventListener('touchmove', alMover, { passive: false });
      document.addEventListener('touchend', alSoltar);
      document.addEventListener('touchcancel', alCancelar);
    };

    // Si el navegador va «atrás» a mitad de gesto (el del sistema gana), el nuestro se olvida sin dejar el menú a medias.
    const alVolver = () => { if (g) terminar(); };
    document.addEventListener('touchstart', alEmpezar, { passive: true });
    window.addEventListener('popstate', alVolver);
    return () => { document.removeEventListener('touchstart', alEmpezar); window.removeEventListener('popstate', alVolver); if (g) terminar(); };
  }, [setAbierto]);
}
