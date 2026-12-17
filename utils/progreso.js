// 🔓 Desbloqueo poco a poco (1.34.0) — reglas puras (test/menu.test.js). Nadie se encuentra 20 cosas el primer día:
// los menús (/menu y sus zonas) enseñan primero lo básico y van abriendo lo demás según lo que ya has hecho. No se
// bloquea nada (los comandos siguen funcionando): solo se ordena lo que se enseña y se avisa «🔓 Nuevo para ti».
const ETAPAS = [
    { id: 'base', cuando: () => true },
    { id: 'primerDiario', cuando: (d) => !!d.ultimoDaily || d.mascotas > 0,
        es: '🎰 **El casino y los cofres.** Con tu oro puedes abrir un cofre y conseguir tu primera mascota.', en: '🎰 **The casino and chests.** With your gold you can open a chest and get your first pet.',
        pista: { es: 'reclama tu primer `/diario`', en: 'claim your first `/daily`' } },
    { id: 'conMascota', cuando: (d) => d.mascotas > 0,
        es: '🧺 **Tu granja y las expediciones.** Tus mascotas producen oro solas y traen tesoros de sus viajes.', en: '🧺 **Your farm and expeditions.** Your pets make gold on their own and bring back treasures from trips.',
        pista: { es: 'consigue tu primera mascota en un cofre', en: 'get your first pet from a chest' } },
    { id: 'dosDias', cuando: (d) => d.racha >= 2 || d.sobres > 0 || d.mascotas >= 3 || d.cartas > 0, mod: 'cartas',
        es: '🃏 **Las cartas y el mercado.** Sobres de cartas que dan poderes a tus mascotas.', en: '🃏 **Cards and the market.** Card packs that give your pets powers.',
        pista: { es: 'vuelve mañana (2 días seguidos)', en: 'come back tomorrow (2 days in a row)' } },
    // 4A: el pase del mes no se menciona hasta que juegas unos días (antes, nadie sabía qué era «pase nivel 0»).
    { id: 'pase', cuando: (d) => d.racha >= 3 || d.paseNivel >= 2 || d.mascotas >= 2 || d.nivelMax >= 3,
        es: '🎟️ **El pase del mes.** Todo lo que haces suma puntos y cada nivel abre un regalo.', en: '🎟️ **The monthly pass.** Everything you do adds points and every level unlocks a gift.',
        pista: { es: 'juega 3 días seguidos', en: 'play 3 days in a row' } },
    // 4A: con tu primera mascota ya puedes PRACTICAR (sin riesgo); la torre, los retos y el jefe, tras ganar un combate.
    // Quien ya llegaba a nivel 5 (antes se abría ahí) o ya combatía lo sigue viendo todo.
    { id: 'combates', cuando: (d) => d.victorias > 0 || d.practicaGanada || d.torre > 0 || d.jefe > 0 || d.nivelMax >= 5, mod: 'combates',
        es: '🗼 **La torre, los retos y el jefe de la semana.** Ya has ganado un combate: ahora hay premios de verdad.', en: '🗼 **The tower, challenges and the weekly boss.** You’ve won a battle: now there are real rewards.',
        pista: { es: 'gana un combate de práctica', en: 'win a practice battle' } },
    { id: 'cincoCartas', cuando: (d) => d.cartas >= 5, mod: 'cartas',
        es: '🛒 **El mercado de cartas.** Ya tienes 5 cartas: puedes venderlas, comprar otras o cambiarlas.', en: '🛒 **The card market.** You have 5 cards: you can sell them, buy others or trade.',
        pista: { es: 'junta 5 cartas', en: 'collect 5 cards' } },
    { id: 'tresMascotas', cuando: (d) => d.mascotas >= 3,
        es: '🏠 **La casa de tus mascotas.** Decórala: cuanto más cómoda, más produce tu granja.', en: '🏠 **Your pets’ house.** Decorate it: the comfier it is, the more your farm makes.',
        pista: { es: 'ten 3 mascotas distintas', en: 'have 3 different pets' } },
    // 3A: la guardería pide DOS de nivel 10 (antes se abría con una y luego decía «aún no»).
    { id: 'nivel10', cuando: (d) => (d.nivel10 ?? (d.nivelMax >= 10 ? 1 : 0)) >= 2,
        es: '🥚 **La guardería.** Dos mascotas de nivel 10 pueden tener un huevo.', en: '🥚 **The nursery.** Two level-10 pets can have an egg.',
        pista: { es: 'sube dos mascotas a nivel 10', en: 'get two pets to level 10' } },
];
const etapa = (id) => ETAPAS.find((e) => e.id === id) || ETAPAS[0];
// Datos que miran las etapas, sacados del monedero y la colección.
function datosDe(usuario = {}, col = null) {
    const P = require('./compisNucleo.js');
    const ms = col?.mascotas || [];
    const pn = require('./paseNucleo.js');
    const vistas = col?.etapasVistas || [];
    return { ultimoDaily: usuario.ultimoDaily || null, racha: usuario.rachaDaily || 0, mascotas: ms.length, sobres: col?.sobresAbiertos || 0, nivelMax: ms.reduce((a, m) => Math.max(a, P.nivel(m.afinidad || 0)), 0), nivel10: ms.filter((m) => P.nivel(m.afinidad || 0) >= 10).length,
        // 4A
        cartas: (col?.cartas || []).length, victorias: col?.cbt?.victorias || 0, torre: col?.cbt?.torre || 0, jefe: col?.cbt?.jefe || 0,
        practicaGanada: vistas.includes('practicaGanada'), paseNivel: pn.nivelDe(pn.actual(col?.pase, pn.temporadaDe()).xp), vistas };
}
// 4A: lo que ya se te abrió una vez no se vuelve a cerrar (el pase empieza de cero cada mes, la racha se rompe…).
// «nivel5» era el nombre antiguo de los combates completos.
const ALIAS = { nivel5: 'combates' };
const abiertas = (datos) => {
    const s = new Set(ETAPAS.filter((e) => e.cuando(datos)).map((e) => e.id));
    for (const v of datos.vistas || []) if (ETAPAS.some((e) => e.id === (ALIAS[v] || v))) s.add(ALIAS[v] || v);
    return s;
};
// Las que se acaban de abrir (no estaban en `vistas`), sin contar 'base'.
const nuevas = (datos, vistas = []) => ETAPAS.filter((e) => e.id !== 'base' && e.cuando(datos) && !vistas.includes(e.id) && !Object.keys(ALIAS).some((k) => ALIAS[k] === e.id && vistas.includes(k)));
// La siguiente que falta (para decir «se abre cuando…»).
const siguiente = (datos) => ETAPAS.find((e) => !e.cuando(datos)) || null;

module.exports = { ETAPAS, etapa, datosDe, abiertas, nuevas, siguiente };
