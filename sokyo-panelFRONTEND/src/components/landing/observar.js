// Un solo IntersectionObserver para toda la landing: avisa (una vez) cuando un
// elemento entra en pantalla. Sin IntersectionObserver, avisa enseguida.
// Con un salto de scroll (enlace del menú, «ir arriba», scroll muy rápido en el móvil)
// el observador no ve los elementos que se saltan y se quedaban sin pintar al volver:
// por eso, al hacer scroll, también se muestra todo lo que ya ha quedado por encima.
let observador = null;
const avisos = new Map();
let escuchando = false;
let pendiente = false;

function avisar(el) {
  observador?.unobserve(el);
  avisos.get(el)?.();
  avisos.delete(el);
}

function revisarSaltados() {
  pendiente = false;
  const alto = window.innerHeight;
  for (const el of [...avisos.keys()]) if (el.getBoundingClientRect().top < alto) avisar(el);
  if (!avisos.size) { window.removeEventListener('scroll', alHacerScroll); escuchando = false; }
}
function alHacerScroll() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(revisarSaltados);
}

export function observar(el, alVerse) {
  if (!el) return () => {};
  if (typeof IntersectionObserver === 'undefined') { alVerse(); return () => {}; }
  observador ||= new IntersectionObserver((entradas) => {
    for (const e of entradas) if (e.isIntersecting) avisar(e.target); // solo la primera vez
  }, { rootMargin: '0px 0px -60px 0px' });
  avisos.set(el, alVerse);
  observador.observe(el);
  if (!escuchando) { window.addEventListener('scroll', alHacerScroll, { passive: true }); escuchando = true; }
  return () => { avisos.delete(el); observador.unobserve(el); };
}
