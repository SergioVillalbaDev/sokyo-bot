// Salto suave a una sección de esta misma página (#pricing, #faq…). Antes se
// pintan todas las secciones de abajo (.lp-listo): sin pintar, el navegador
// calcularía mal dónde cae la sección.
export function irASeccion(e, href) {
  const destino = document.querySelector(href);
  if (!destino) return;
  e.preventDefault();
  destino.closest('.lp')?.classList.add('lp-listo');
  requestAnimationFrame(() => {
    destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.history.replaceState(null, '', href);
  });
}
