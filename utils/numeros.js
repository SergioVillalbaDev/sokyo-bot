// Números con el formato del idioma de quien lo lee (2.8.2): «200.000» en español y «200,000» en inglés.
// `quien` es lo mismo que el primer argumento de t() (utils/i18n.js): un idioma ('es'/'en') o una config.
// En español, como pide la RAE, los de 4 cifras van sin punto («2000»); desde 5, con punto.
// Úsalo para el oro y cualquier cantidad que vea la gente: cifra(saldo, idioma).
const { t } = require('./i18n.js');

const formatos = new Map();
const formato = (locale) => {
    if (!formatos.has(locale)) formatos.set(locale, new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }));
    return formatos.get(locale);
};

function cifra(n, quien = 'es') {
    const x = Number(n);
    if (!Number.isFinite(x)) return String(n ?? '');
    return formato(t(quien, 'es-ES', 'en-US')).format(x);
}

module.exports = { cifra };
