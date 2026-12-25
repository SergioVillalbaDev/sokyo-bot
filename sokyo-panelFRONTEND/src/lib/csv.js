// Descargar una tabla como CSV (se abre en Excel). Las celdas que empiezan por = + - @ llevan un ' delante para
// que la hoja de cálculo no las lea como fórmulas.
const celdaCsv = (v) => {
  const x = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""')}"`;
};
export function descargarCsv(nombre, filas) {
  const blob = new Blob(['\ufeff' + filas.map((f) => f.map(celdaCsv).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${nombre}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
