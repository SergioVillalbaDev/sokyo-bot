// Modo noche de la landing y de las páginas legales: se recuerda en este
// navegador (localStorage) y pinta el fondo de la página y la barra del móvil.
const CLAVE = 'sokyoLandingNoche';
export const CLAVE_NOCHE = CLAVE; // también la usa «Mi cuenta» (components/perfil/nochePerfil.js)
const FONDO = { dia: '#ffffff', noche: '#1b1630' };

export function leerNoche() {
  try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; }
}

export function guardarNoche(noche) {
  try { localStorage.setItem(CLAVE, noche ? '1' : '0'); } catch { /* sin almacenamiento */ }
}

// Devuelve la limpieza (para useEffect): al salir de la landing, el panel pone su fondo.
export function pintarFondo(noche) {
  const color = noche ? FONDO.noche : FONDO.dia;
  const html = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const antes = meta?.getAttribute('content');
  html.style.backgroundColor = color;
  document.body.style.backgroundColor = color;
  meta?.setAttribute('content', color);
  return () => {
    html.style.backgroundColor = '';
    document.body.style.backgroundColor = '';
    if (meta && antes) meta.setAttribute('content', antes);
  };
}
