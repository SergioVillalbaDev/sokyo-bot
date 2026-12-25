// Copia de la fórmula del bot (utils/niveles.js → xpDeNivel): XP para pasar del nivel n al n+1. Si cambia allí, aquí también.
export const xpDeNivel = (n, dif = 1) => Math.round((5 * n * n + 50 * n + 100) * (dif || 1));
export const xpHastaNivel = (nivel, dif = 1) => { let x = 0; for (let n = 0; n < nivel; n++) x += xpDeNivel(n, dif); return x; };

// 2.8.5: cuánto cuesta llegar a un nivel hablando: mensajes que cuentan (de media) y el tiempo mínimo (por la espera entre
// mensajes que dan XP). Devuelve null si con estos ajustes no se gana XP.
export function costeNivel(nivel, { xpMin, xpMax, xpCooldownSeg, dificultad }) {
  const media = (Number(xpMin || 0) + Number(xpMax || 0)) / 2;
  if (!(media > 0)) return null;
  const mensajes = Math.ceil(xpHastaNivel(nivel, dificultad) / media);
  return { mensajes, minutos: Math.ceil((mensajes * Math.max(0, Number(xpCooldownSeg) || 0)) / 60) };
}
