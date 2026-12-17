// Comandos de clic derecho (🖱️ «Sancionar», «Reportar mensaje»…): no se escriben, así que en vez de copiarlos
// se explica dónde están en Discord. Clave de texto (`dashboard.commands_v.*`) según se use sobre un mensaje o una persona.
const SOBRE_MENSAJE = /mensaje|message|ayuda con esto|ticket about|traducir|translate/i;
export const esMenuClic = (c) => typeof c === 'string' && c.startsWith('🖱️');
export const textoMenuClic = (c) => ({
  clave: SOBRE_MENSAJE.test(c) ? 'dashboard.commands_v.ctxMensaje' : 'dashboard.commands_v.ctxPersona',
  nombre: c.replace('🖱️', '').trim(),
});
