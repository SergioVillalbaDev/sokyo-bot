// Sesión del panel (2.7.28). Sin dependencias para poder probarlo con node:test (test/sesionStaff.test.js).
//
// El fallo que arregla: la API renueva la sesión con la cabecera X-Sokyo-Token. El navegador guardaba esas
// respuestas en su caché y, al revalidarlas (304), devolvía la cabecera VIEJA guardada. El panel la tomaba por
// una renovación y cambiaba la sesión recién iniciada por una caducada: «Tu sesión ha caducado» a los pocos
// segundos de entrar, una y otra vez. Ahora solo vale una renovación del MISMO usuario que dure MÁS que la actual.

// Lo que lleva dentro un token («datos.firma», datos en base64url). Solo para leerlo: la firma la comprueba la API.
export function leerToken(tk) {
  if (typeof tk !== 'string' || !tk.includes('.')) return null;
  try {
    let b64 = tk.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const datos = JSON.parse(new TextDecoder().decode(bytes));
    return datos && typeof datos === 'object' ? datos : null;
  } catch {
    return null;
  }
}

// ¿Se guarda la sesión que manda la API en X-Sokyo-Token en lugar de la actual?
export function aceptarRenovacion(actual, nueva) {
  if (!nueva || !actual || nueva === actual) return false;
  const a = leerToken(actual);
  const n = leerToken(nueva);
  if (!a || !n || a.id == null || String(a.id) !== String(n.id)) return false;
  return Number(n.exp || 0) > Number(a.exp || 0);
}

// ¿Este error quiere decir que la sesión de ahora ha caducado? Solo el 401 de la comprobación de sesión
// (code «session_invalid») y solo si se mandó con la sesión que hay ahora: la respuesta de una petición hecha con
// una sesión anterior (otra pestaña ha vuelto a entrar, la sesión se ha renovado) no cierra la nueva.
export function esSesionCaducada(err, tokenActual) {
  if (!err || err.code !== 'session_invalid') return false;
  if (err.tokenUsado === undefined) return true;
  return err.tokenUsado === tokenActual;
}

// 2.9.34: ¿hay alguna sesión sin caducar (la del panel o la de Mi cuenta)? La usa la barra de la landing para
// enseñar «Panel de control» y el botón de tu perfil en lugar de «Iniciar sesión». Solo mira la fecha del token:
// si la API lo rechaza luego, el panel o Mi cuenta piden entrar otra vez como siempre.
export function sesionVigente(tokens, ahora = Date.now()) {
  return (tokens || []).some((tk) => {
    const datos = leerToken(tk);
    return !!datos && Number(datos.exp || 0) * 1000 > ahora;
  });
}
