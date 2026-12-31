// Datos comunes del perfil de «Mi cuenta» (2.9.24). Las letras y los widgets van copiados de
// utils/perfilUsuario.js (el servidor no deja guardar otros): si cambias uno, cambia los dos.
import { CreditCard, ShoppingBag, Ticket, Layers, Play, Settings, PawPrint, Activity } from 'lucide-react';

// Letras del nombre, con el nombre del estilo de Discord al que se parecen.
export const FUENTES = [
  { id: 'normal', nombre: 'Normal', familia: "'Poppins', system-ui, sans-serif", peso: 700 },
  { id: 'tempo', nombre: 'Tempo', familia: "'PfTempo', sans-serif" },
  { id: 'sakura', nombre: 'Sakura', familia: "'PfSakura', sans-serif" },
  { id: 'jellybean', nombre: 'Jellybean', familia: "'PfJellybean', sans-serif" },
  { id: 'moderna', nombre: 'Modern', familia: "'PfModerna', sans-serif", tam: 0.78 },
  { id: 'medieval', nombre: 'Medieval', familia: "'PfMedieval', serif", tam: 1.1 },
  { id: '8bit', nombre: '8Bit', familia: "'Pf8bit', monospace" },
  { id: 'vampiro', nombre: 'Vampyre', familia: "'PfVampiro', serif", tam: 1.05 },
  { id: 'monkeybars', nombre: 'Monkey Bars', familia: "'PfMonkey', sans-serif" },
  { id: 'mainframe', nombre: 'Mainframe', familia: "'PfMainframe', monospace" },
  { id: 'headbang', nombre: 'Headbang', familia: "'PfHeadbang', serif", tam: 1.05 },
  { id: 'diario', nombre: 'Journal', familia: "'PfDiario', cursive", tam: 1.25 },
];
export const fuente = (id) => FUENTES.find((f) => f.id === id) || FUENTES[0];

// Estados (la burbuja de la portada y la pestaña «Estado» del editor): apagados de momento (2.9.28).
// Los datos y la ruta siguen; con `true` vuelven a salir en la página, el móvil, la ventanita y el tutorial.
export const ESTADOS_ACTIVOS = false;

// Widgets de la columna derecha: icono, su animación y a qué pantalla de «Mi cuenta» lleva.
export const WIDGETS = {
  tarjeta: { icono: CreditCard, anim: 'pf-ico-girar', vista: 'tarjeta', clave: 'perfil.widgets.tarjeta' },
  tienda: { icono: ShoppingBag, anim: 'pf-ico-mecer', vista: 'tienda', clave: 'perfil.widgets.tienda' },
  tickets: { icono: Ticket, anim: 'pf-ico-saltar', vista: 'tickets', clave: 'perfil.widgets.tickets' },
  cartas: { icono: Layers, anim: 'pf-ico-abanico', vista: 'cartas', clave: 'perfil.widgets.cartas' },
  musica: { icono: Play, anim: 'pf-ico-latir', vista: 'musica', clave: 'perfil.widgets.musica' },
  ajustes: { icono: Settings, anim: 'pf-ico-mecer', vista: 'ajustes', clave: 'perfil.widgets.ajustes' },
  mascotas: { icono: PawPrint, anim: 'pf-ico-saltar', vista: 'mascotas', clave: 'perfil.widgets.mascotas' },
  actividad: { icono: Activity, anim: 'pf-ico-latir', vista: 'actividad', clave: 'perfil.widgets.actividad' },
};

// ¿Se puede enseñar este widget en el visor (VisorWidget.jsx) con lo que hay? Ajustes solo en /cuenta
// (`ctx.ajustes`): en la ventanita del panel se abre en otra pestaña.
export const cabeEnVisor = (id, ctx = {}) => !!WIDGETS[id] && !!ctx.portalFetch && (id !== 'ajustes' || !!ctx.ajustes);

// Último widget abierto en el visor (se recuerda en este navegador).
const CLAVE_VISOR = 'sokyoPerfilVisor';
export const leerWidgetVisor = () => { try { return localStorage.getItem(CLAVE_VISOR) || ''; } catch { return ''; } };
export const guardarWidgetVisor = (id) => { try { localStorage.setItem(CLAVE_VISOR, id); } catch { /* sin almacenamiento */ } };

// Paletas rápidas para los colores (también se puede elegir cualquiera).
export const COLORES = ['#3d355e', '#9b87e0', '#f472b6', '#f9a8d4', '#7dd3fc', '#a7f3d0', '#fcd34d', '#fb923c', '#ef4444', '#ffffff'];

// Emojis para la burbuja de estado (el selector los lista todos: no es texto).
export const EMOJIS = [
  '😀', '😊', '🥰', '😎', '🤩', '😴', '🤔', '😭', '😡', '🥳', '😇', '🤗',
  '💜', '🩷', '💙', '💛', '🖤', '🤍', '🌸', '🌙', '⭐', '🔥', '🌈', '☁️',
  '🎮', '🎧', '🎵', '📚', '☕', '🍜', '🍰', '🐱', '🐶', '🦋', '🎨', '💤',
];

// Pronombres para añadir con un toque.
export const PRONOMBRES = ['ella', 'él', 'elle', 'she/her', 'he/him', 'they/them'];

// Cómo se ve una foto con su encuadre (x, y en %) y su zoom.
export const estiloFoto = (img = {}) => ({
  objectPosition: `${img.x ?? 50}% ${img.y ?? 50}%`,
  '--pf-ox': `${img.x ?? 50}%`,
  '--pf-oy': `${img.y ?? 50}%`,
  transform: (img.zoom || 1) !== 1 ? `scale(${img.zoom})` : undefined,
});

// Fondo detrás de la foto de perfil (se ve en las fotos con transparencia).
export const fondoAvatar = (fa = {}) => {
  if (fa.tipo === 'solido') return { background: fa.c1 };
  if (fa.tipo === 'degradado') return { background: `linear-gradient(135deg, ${fa.c1}, ${fa.c2})` };
  return undefined;
};

// Nombre con su letra y su color (sólido o degradado). En el modo noche, el morado oscuro de
// fábrica (que no se leería sobre el fondo oscuro) pasa a casi blanco.
export const estiloNombre = (n = {}, noche = false) => {
  const f = fuente(n.fuente);
  const base = { fontFamily: f.familia, fontWeight: f.peso || 400, fontSize: `${f.tam || 1}em` };
  const oscuro = (c) => (noche && (!c || c.toLowerCase() === '#3d355e') ? '#f1edff' : c || '#3d355e');
  if (n.tipo === 'degradado') {
    return { ...base, backgroundImage: `linear-gradient(90deg, ${oscuro(n.c1)}, ${n.c2 || '#9b87e0'})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };
  }
  return { ...base, color: oscuro(n.c1) };
};

// 2.9.29: la foto o la portada puede ser un vídeo corto (MP4 o WebM, sin sonido y en bucle).
export const esVideoPerfil = (url) => /\.(mp4|webm)(?:[?#]|$)/i.test(String(url || ''));

// «Reducir movimiento» del sistema (o ahorro de datos): los vídeos del perfil se quedan quietos.
const MOVIMIENTO = '(prefers-reduced-motion: reduce)';
export const suscribirMovimiento = (avisar) => {
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(MOVIMIENTO) : null;
  mq?.addEventListener?.('change', avisar);
  return () => mq?.removeEventListener?.('change', avisar);
};
export const movimientoReducido = () => {
  try { return !!window.matchMedia?.(MOVIMIENTO).matches || !!navigator.connection?.saveData; } catch { return false; }
};

// Archivo elegido → dataURL, con los límites del servidor (para avisar antes de subir).
export function leerArchivo(archivo, limites = {}) {
  return new Promise((resolve, reject) => {
    if (!archivo) return reject(new Error('vacio'));
    const gif = archivo.type === 'image/gif' || /\.gif$/i.test(archivo.name || '');
    const video = /^video\//.test(archivo.type || '') || /\.(mp4|webm)$/i.test(archivo.name || '');
    const max = video ? (limites.video || 8 * 1024 * 1024) : gif ? (limites.gif || 8 * 1024 * 1024) : (limites.imagen || 4 * 1024 * 1024);
    if (archivo.size > max) return reject(new Error(video ? 'videoGrande' : gif ? 'gifGrande' : 'grande'));
    const lector = new FileReader();
    lector.onload = () => resolve(lector.result);
    lector.onerror = () => reject(new Error('lectura'));
    lector.readAsDataURL(archivo);
  });
}
