// 🧪 Servidores de pruebas (2.5.6): aquí el dueño prueba todo sin tener que ganar oro. Lo que cambia SOLO en ellos:
//   · oro que no se acaba: el monedero se rellena solo hasta SALDO (utils/economia.js) y cobrar nunca falla;
//   · plan Pro (utils/billing.js `nivel`) para probar lo de pago;
//   · casino sin tope de pérdidas diario, y el diario y la tirada gratis del casino sin espera;
//   · fuera de la Liga Sokyo (con oro infinito no sería justo con los demás servidores).
// Los fijos van en el código (el .env de la Pi no se toca desde aquí); se pueden añadir más con SERVIDORES_PRUEBAS
// (ids separados por comas).
const FIJOS = ['1489043524509761588']; // Tokyto
const SALDO = 1_000_000_000;
const RELLENO = 100_000_000; // por debajo de esto, se vuelve a SALDO

const ids = () => new Set([...FIJOS, ...String(process.env.SERVIDORES_PRUEBAS || '').split(',').map((s) => s.trim()).filter(Boolean)]);
const esPruebas = (guildId) => !!guildId && ids().has(String(guildId));

const lista = () => [...ids()];

module.exports = { esPruebas, lista, SALDO, RELLENO, FIJOS };
