// Fechas para «Duplicar» (2.8.2): fuera de los componentes (Date.now() en el render no lo deja el linter).
export const dentroDeDias = (d) => new Date(Date.now() + d * 86400000).toISOString();
// La misma hora, saltando de `pasoDias` en `pasoDias` hasta que quede en el futuro (repetir un evento la semana que viene).
export function siguienteIgual(fecha, pasoDias = 7) {
  const f = new Date(fecha).getTime();
  if (!Number.isFinite(f)) return '';
  const paso = pasoDias * 86400000;
  const ahora = Date.now();
  if (f > ahora + 60000) return new Date(f).toISOString();
  return new Date(f + Math.ceil((ahora + 60000 - f) / paso) * paso).toISOString();
}
// Dentro de `dias` días a las `hora`:00 (hora de este dispositivo), para las plantillas de eventos.
export function dentroDeDiasALas(dias, hora) {
  const f = new Date(Date.now() + dias * 86400000);
  f.setHours(hora, 0, 0, 0);
  return f.toISOString();
}
// ¿Ya ha pasado (o no es una fecha)?
export const yaPaso = (fecha) => !(new Date(fecha).getTime() > Date.now());
// Desde cuándo filtrar «los últimos `dias` días» (1 = desde las 00:00 de hoy; 0 = sin límite). Registro de actividad (2.8.3).
export function inicioPeriodo(dias) {
  if (!dias) return 0;
  if (dias === 1) return new Date().setHours(0, 0, 0, 0);
  return Date.now() - dias * 86400000;
}
