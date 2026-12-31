import { apiFetch } from './api';

// Del panel a «Mi cuenta» con la misma sesión: la API da una del portal (solo con
// tu usuario) y se abre /cuenta. Sin conexión, /cuenta pedirá entrar con Discord.
export async function abrirMiCuenta() {
  try {
    const res = await apiFetch('/api/staff/mi-cuenta', { method: 'POST' });
    const datos = await res.json().catch(() => ({}));
    if (res.ok && datos.token) { try { localStorage.setItem('portalToken', datos.token); } catch { /* sin almacenamiento */ } }
  } catch { /* sin conexión */ }
  window.location.href = '/cuenta';
}

// Perfil minimizado del panel (2.9.25): en el PC, «Mi perfil» del menú de usuario lo abre abajo a la
// izquierda, pegado a ese menú (components/perfil/VentanaPerfil.jsx), en vez de ir a /cuenta.
// `ancla`: el botón del menú (la ventanita sale encima y le devuelve el foco al cerrarse).
// Devuelve false si la ventanita no la ha atendido (aún no ha cargado, sin sesión…): entonces se va a /cuenta.
export const EVENTO_VENTANA_PERFIL = 'sokyo-abrir-perfil';
export function abrirVentanaPerfil(ancla) {
  const detalle = { ancla, atendido: false };
  window.dispatchEvent(new CustomEvent(EVENTO_VENTANA_PERFIL, { detail: detalle }));
  return detalle.atendido;
}
export const esPc = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 1024px)').matches;
