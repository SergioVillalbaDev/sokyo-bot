// ============================================================================
// Cliente de API del panel de staff.
// Centraliza la URL base y la API key para que TODAS las llamadas lleven la
// cabecera de autenticación. Esta lógica es la misma que ya había en App.jsx;
// solo se ha movido aquí para reutilizarla desde los componentes/hooks.
// ============================================================================

import i18n from '../i18n';

// URL base de la API del bot. En producción la API y el panel se sirven en el
// MISMO dominio, así que por defecto usamos rutas relativas (mismo origen) y no
// dependemos de localhost. Para desarrollo, define VITE_API_URL en el .env
// (p. ej. 'http://localhost:3001') apuntando al servidor donde corre el bot.
export const API_URL = import.meta.env.VITE_API_URL || '';

// Clave de la API: debe coincidir con API_KEY del .env del bot. Se define en VITE_API_KEY.
export const API_KEY = import.meta.env.VITE_API_KEY || '';

// Token de sesión de staff (si el usuario inició sesión con Discord).
export const getStaffToken = () => localStorage.getItem('sokyoStaffToken') || '';

// Decodifica el payload del token de staff (solo para mostrar info en la UI,
// no es validación de seguridad — eso lo hace el servidor con la firma).
export const getStaffSession = () => {
  const tk = getStaffToken();
  if (!tk || !tk.includes('.')) return null;
  try {
    let b64 = tk.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
};

// Wrapper de fetch que añade la autenticación a todas las llamadas.
// Si hay sesión de staff, manda el token (Bearer); además incluye la API key
// del propietario (retrocompatible / modo dueño).
export const apiFetch = (path, options = {}) => {
  const token = getStaffToken();
  // X-Sokyo-Lang: idioma del panel, para que los textos que genera la API
  // (recomendaciones, informes…) salgan en el mismo idioma.
  const headers = { ...(options.headers || {}), 'x-api-key': API_KEY, 'X-Sokyo-Lang': i18n.language || 'en' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${API_URL}${path}`, { ...options, headers }).then((res) => {
    // El servidor renueva la sesión mientras se use (X-Sokyo-Token): así no caduca.
    // Solo se guarda si no se ha cerrado sesión mientras tanto.
    const renovada = res.headers.get('X-Sokyo-Token');
    if (renovada && token && getStaffToken() === token) localStorage.setItem('sokyoStaffToken', renovada);
    // Un guardado que cambió la configuración: el panel ofrece «Deshacer» un momento.
    const cambio = res.headers.get('X-Sokyo-Cambio');
    if (cambio) window.dispatchEvent(new CustomEvent('sokyo-cambio', { detail: { id: cambio } }));
    // Acción peligrosa (1.13.0): la API pide confirmarla con un código (o el nombre del
    // servidor). Se pide en una ventana y se repite la petición con él. Si nadie la
    // confirma (o se cancela), se devuelve la respuesta tal cual: sale como un error más.
    if (res.status === 428 && manejadorConfirmacion) {
      return res.clone().json().catch(() => null).then(async (datos) => {
        if (!datos || datos.codigo !== 'confirmar') return res;
        const valor = await manejadorConfirmacion(datos);
        if (!valor) return res;
        return apiFetch(path, { ...options, headers: { ...(options.headers || {}), 'X-Sokyo-Confirmacion': valor } });
      });
    }
    return res;
  });
};

// Quien pide la confirmación (components/dashboard/ConfirmacionAccion.jsx se registra
// aquí al montarse): recibe lo que dijo la API y devuelve el código o null.
let manejadorConfirmacion = null;
export const registrarConfirmacion = (fn) => { manejadorConfirmacion = fn; return () => { if (manejadorConfirmacion === fn) manejadorConfirmacion = null; }; };

// Comprueba la respuesta y lanza un error legible si algo va mal.
// Para el 401 distinguimos el motivo (lo manda el servidor en `code`):
//  - 'session_invalid'  -> el login de Discord caducó / no es válido.
//  - 'apikey_mismatch'  -> la VITE_API_KEY del panel no coincide con la del bot.
export const procesarRespuesta = async (res) => {
  if (res.status === 401) {
    let code = '';
    let msg = '';
    try { const b = await res.json(); code = b.code || ''; msg = b.error || ''; } catch { /* sin cuerpo JSON */ }
    if (code === 'session_invalid') {
      // Con el code el panel sabe que debe ofrecer volver a entrar con Discord.
      const err = new Error(msg || 'Tu sesión ha caducado. Cierra sesión y vuelve a entrar con Discord.');
      err.code = code;
      throw err;
    }
    if (code === 'apikey_mismatch')
      throw new Error(msg || 'La VITE_API_KEY del panel no coincide con la API_KEY del bot.');
    throw new Error(msg || '401 No autorizado.');
  }
  if (!res.ok) {
    // La API explica casi siempre el motivo en `error` (ya en el idioma del panel): se enseña ese
    // texto en vez de «HTTP 400». `codigo`/`code` y el cuerpo entero quedan en el error por si la
    // vista quiere explicarlo a su manera.
    let cuerpo = null;
    try { cuerpo = await res.json(); } catch { /* sin cuerpo JSON */ }
    const texto = cuerpo && typeof cuerpo.error === 'string' && cuerpo.error.trim() ? cuerpo.error.trim() : '';
    const err = new Error(texto || `HTTP ${res.status}`);
    err.status = res.status; // 403 = esa parte del panel no es de esta persona (no es un fallo de conexión)
    if (cuerpo && typeof cuerpo === 'object') {
      err.cuerpo = cuerpo;
      if (cuerpo.codigo) err.codigo = cuerpo.codigo;
      if (cuerpo.code) err.code = cuerpo.code;
    }
    throw err;
  }
  return res.json();
};
