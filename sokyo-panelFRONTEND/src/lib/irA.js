// Lleva a una tarjeta de la misma sección (por su data-help) y la resalta un momento: el botón de los estados vacíos.
export function irA(id) {
  const el = document.querySelector(`[data-help="${id}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('ring-2', 'ring-brand');
  setTimeout(() => el.classList.remove('ring-2', 'ring-brand'), 1800);
  el.querySelector('input:not([type=checkbox]),textarea,select')?.focus({ preventScroll: true });
}
