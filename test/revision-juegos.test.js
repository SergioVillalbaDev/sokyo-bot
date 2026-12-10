// Revisión total (diciembre 2026), juegos: CAL-0010 (la vuelta de los compañeros dejaba juegos por encima del
// 100 % y hacía ganar a los dos en un duelo), CAL-0011 (mimar sin que hiciera falta contaba para el pase y las
// misiones) y CAL-0036 (recoger la granja cada pocos minutos daba XP del pase sin tope).
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const C = require('../utils/casinoNucleo.js');
const K = require('../utils/cofresNucleo.js');
const P = require('../utils/compisNucleo.js');
const G = require('../utils/granjaNucleo.js');
const economia = require('../utils/economia.js');
const cofres = require('../utils/cofres.js');
const pase = require('../utils/pase.js');
const JugadaCasino = require('../models/JugadaCasino.js');
const PerfilCasino = require('../models/PerfilCasino.js');
const ColeccionMascotas = require('../models/ColeccionMascotas.js');

const T = Date.UTC(2026, 11, 10, 12);
const H = 3600000;

// La mayor vuelta que se puede tener: cualquier compañero con 5 ★, afinidad al máximo, feliz y con la carta más
// fuerte usada en él (potencia ×2, el tope de compisNucleo.efectoAnime).
const extraMax = P.extraCuidado({ id: 'gato', afinidad: 1e9, hambre: 100, alegria: 100, energia: 100, actualizado: new Date(T) }, T) + 2;
const VUELTA_MAXIMA = Math.max(...Object.keys(K.COMPANEROS).map((id) => K.ventajas(id, K.MAX_ESTRELLAS, extraMax).vuelta));

// Devolución a la larga con la vuelta: Σ p · (premio + vuelta) / apuesta. `res` = [{ p, mult }].
const APUESTA = 1e6;
function rtpCon(juego, res, vuelta = VUELTA_MAXIMA, detalle = null) {
    let total = 0; let p = 0;
    for (const r of res) {
        const premio = Math.floor(APUESTA * r.mult);
        total += r.p * (premio + C.vueltaDe(juego, APUESTA - premio, vuelta, detalle));
        p += r.p;
    }
    assert.ok(Math.abs(p - 1) < 1e-9, `${juego}: las probabilidades suman ${p}`);
    return total / APUESTA;
}
const comb = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

describe('CAL-0010: la vuelta nunca deja un juego por encima del 99 %', () => {
    it('la mejor mascota posible da mucha más vuelta que cualquier tope (el tope es el que manda)', () => {
        assert.ok(VUELTA_MAXIMA > 0.3, String(VUELTA_MAXIMA));
        assert.ok(C.VUELTA_MAX > 0 && C.VUELTA_MAX < VUELTA_MAXIMA);
        for (const j of Object.keys(C.RTP_MAX)) assert.ok(C.topeVuelta(j) <= C.VUELTA_MAX);
    });

    it('antes del arreglo la ruleta a un número con un gato de 5 ★ pasaba del 100 %', () => {
        const gato = K.ventajas('gato', 5).vuelta;
        const sinTope = (36 / 37) * 0 + (1 / 37) * 36 + (36 / 37) * gato;
        assert.ok(sinTope > 1, String(sinTope));
        const res = [...Array(37).keys()].map((sale) => ({ p: 1 / 37, mult: C.pagoRuleta('numero', 17, sale) }));
        assert.ok(rtpCon('ruleta', res, gato) <= C.RTP_OBJETIVO);
    });

    it('ruleta: todas las apuestas', () => {
        for (const a of C.APUESTAS_RULETA) {
            const res = [...Array(37).keys()].map((sale) => ({ p: 1 / 37, mult: C.pagoRuleta(a, 17, sale) }));
            assert.ok(rtpCon('ruleta', res) <= C.RTP_OBJETIVO, a);
        }
    });

    it('cara o cruz', () => {
        assert.ok(rtpCon('moneda', [{ p: 0.5, mult: C.MONEDA_PAGO }, { p: 0.5, mult: 0 }]) <= C.RTP_OBJETIVO);
    });

    it('tragaperras (con lo que va al bote y lo que pone la casa al reiniciarlo)', () => {
        const S = C.SIMBOLOS; const total = S.reduce((a, s) => a + s.peso, 0);
        const res = [];
        for (const a of S) for (const b of S) for (const c of S) res.push({ p: (a.peso * b.peso * c.peso) / total ** 3, mult: C.pagoTragaperras([a.id, b.id, c.id]).mult });
        // Bote: como mucho un 2 % de cada tirada (redondeado hacia abajo) y 1000 de la casa cada vez que sale 💎💎💎
        // (1 de cada 125 000), que con la apuesta más pequeña posible (1) es un 0,8 %.
        const pBote = (S.find((s) => s.bote).peso / total) ** 3;
        const bote = 0.02 + (pBote * 1000) / 1;
        assert.ok(rtpCon('tragaperras', res) + bote <= C.RTP_OBJETIVO, String(rtpCon('tragaperras', res) + bote));
    });

    it('dados: todas las apuestas', () => {
        const tiradas = [];
        for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) tiradas.push([a, b, c]);
        for (const ap of C.APUESTAS_DADOS) for (const n of ap === 'numero' ? [1, 2, 3, 4, 5, 6] : [1]) {
            assert.ok(rtpCon('dados', tiradas.map((d) => ({ p: 1 / 216, mult: C.pagoDados(ap, n, d) }))) <= C.RTP_OBJETIVO, `${ap} ${n}`);
        }
    });

    it('rueda, plinko y rasca', () => {
        const casillas = C.CASILLAS_RUEDA;
        for (const r of C.RUEDA) assert.ok(rtpCon('rueda', casillas.map((sale) => ({ p: 1 / casillas.length, mult: C.pagoRueda(r.n, sale) }))) <= C.RTP_OBJETIVO, `rueda ${r.n}`);
        for (const [riesgo, mults] of Object.entries(C.PLINKO)) {
            assert.ok(rtpCon('plinko', mults.map((mult, k) => ({ p: comb(C.PLINKO_FILAS, k) / 2 ** C.PLINKO_FILAS, mult }))) <= C.RTP_OBJETIVO, `plinko ${riesgo}`);
        }
        const nada = 1 - C.RASCA_PREMIOS.reduce((a, x) => a + x.p, 0);
        assert.ok(rtpCon('rasca', [...C.RASCA_PREMIOS.map((x) => ({ p: x.p, mult: x.mult })), { p: nada, mult: 0 }]) <= C.RTP_OBJETIVO);
    });

    it('crash (retirándose en cualquier punto), minas (cualquier número de minas y aciertos) y mayor o menor', () => {
        // Crash: el punto llega a ×m con probabilidad 0,97 / m (utils/casinoNucleo.js → puntoCrash).
        for (const m of [1.01, 1.1, 1.5, 2, 3, 5, 10, 50, 100]) {
            const p = C.CRASH_VENTAJA / m;
            assert.ok(rtpCon('crash', [{ p, mult: m }, { p: 1 - p, mult: 0 }]) <= C.RTP_OBJETIVO, `crash ×${m}`);
        }
        for (let minas = 1; minas < C.CASILLAS; minas++) for (let ac = 1; ac <= C.CASILLAS - minas; ac++) {
            let p = 1;
            for (let i = 0; i < ac; i++) p *= (C.CASILLAS - minas - i) / (C.CASILLAS - i);
            assert.ok(rtpCon('minas', [{ p, mult: C.multMinas(minas, ac) }, { p: 1 - p, mult: 0 }]) <= C.RTP_OBJETIVO, `minas ${minas}/${ac}`);
        }
        // Mayor o menor: el empate no cuenta (se sigue), así que acierta con casos / 12.
        for (const v of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) for (const el of ['mayor', 'menor']) {
            const pago = C.pagoHilo(`${v}♠`, el);
            if (!pago) continue;
            const casos = el === 'mayor' ? 13 - C.valorHilo(`${v}♠`) : C.valorHilo(`${v}♠`) - 1;
            assert.ok(rtpCon('hilo', [{ p: casos / 12, mult: pago }, { p: 1 - casos / 12, mult: 0 }]) <= C.RTP_OBJETIVO, `hilo ${v} ${el}`);
        }
    });

    it('blackjack y baccarat ya devuelven casi todo: sin vuelta', () => {
        assert.strictEqual(C.topeVuelta('blackjack'), 0);
        assert.strictEqual(C.topeVuelta('baccarat'), 0);
        assert.strictEqual(C.vueltaDe('blackjack', 5000, VUELTA_MAXIMA), 0);
    });

    it('sin vuelta en los juegos con más gente (y en los que no conoce)', () => {
        for (const j of ['duelo', 'carrera', 'poker', 'bingo', 'loteria', 'nuevo']) assert.strictEqual(C.vueltaDe(j, 5000, VUELTA_MAXIMA), 0, j);
        assert.strictEqual(C.vueltaDe('crash', 5000, VUELTA_MAXIMA, { cohete: true }), 0);
        assert.strictEqual(C.vueltaDe('ruleta', 5000, VUELTA_MAXIMA, { mesa: true, apuesta: 'rojo' }), 0);
        // Un duelo de 1000 entre amigos: entre los dos acaban perdiendo (antes, con vuelta, ganaban los dos).
        const ganador = Math.floor(2000 * (1 - C.DUELO_COMISION)) - 1000;
        const perdedor = -1000 + C.vueltaDe('duelo', 1000, VUELTA_MAXIMA);
        assert.ok(ganador + perdedor < 0);
    });

    describe('cobrarJugada aplica el tope', () => {
        const orig = {}; let oro; let vuelta;
        beforeEach(() => {
            orig.foau = JugadaCasino.findOneAndUpdate; orig.pf = PerfilCasino.findOne; orig.pu = PerfilCasino.updateOne;
            orig.en = economia.en; orig.vent = cofres.ventajasUsuario; orig.reg = pase.registrar;
            oro = 0; vuelta = VUELTA_MAXIMA;
            JugadaCasino.findOneAndUpdate = async (f, u) => ({ _id: f._id, ...u.$set });
            PerfilCasino.findOne = () => ({ lean: async () => null });
            PerfilCasino.updateOne = async () => ({});
            economia.en = () => ({ darOro: async (_, n) => { oro += n; } });
            cofres.ventajasUsuario = async () => ({ xp: 0, diario: 0, vuelta, bromas: 0, liga: 0, expedicion: 0 });
            pase.registrar = async () => [];
        });
        afterEach(() => {
            JugadaCasino.findOneAndUpdate = orig.foau; PerfilCasino.findOne = orig.pf; PerfilCasino.updateOne = orig.pu;
            economia.en = orig.en; cofres.ventajasUsuario = orig.vent; pase.registrar = orig.reg;
        });
        const jugada = (juego, apuesta = 1000) => ({ _id: 'j1', guildId: 'g1', userId: 'u1', juego, apuesta });
        const { cobrarJugada } = require('../utils/casino.js');

        it('ruleta perdida: solo el tope de la ruleta', async () => {
            const r = await cobrarJugada(null, {}, jugada('ruleta'), 0, { apuesta: 'numero' });
            assert.strictEqual(r.vuelta, Math.floor(1000 * C.topeVuelta('ruleta')));
            assert.strictEqual(oro, r.vuelta);
        });
        it('con poca vuelta, la de la mascota (sin subirla al tope)', async () => {
            vuelta = 0.005;
            const r = await cobrarJugada(null, {}, jugada('minas'), 0, null);
            assert.strictEqual(r.vuelta, 5);
        });
        it('duelo, cohete y mesa: nada de vuelta', async () => {
            assert.strictEqual((await cobrarJugada(null, {}, jugada('duelo'), 0, { duelo: 'perdido' })).vuelta, 0);
            assert.strictEqual((await cobrarJugada(null, {}, jugada('crash'), 0, { punto: 1.5, cohete: true })).vuelta, 0);
            assert.strictEqual((await cobrarJugada(null, {}, jugada('ruleta'), 0, { mesa: true })).vuelta, 0);
            assert.strictEqual(oro, 0);
        });
    });
});

describe('CAL-0011: un cuidado que no hace nada no cuenta', () => {
    const base = { id: 'gato', hambre: 50, alegria: 50, energia: 80, afinidad: 100, cuidados: 3, actualizado: new Date(T), primera: new Date(T - 30 * 86400000) };

    it('reglas: espera del mimo, alegría o barriga ya altas', () => {
        const e = P.cuidar({ ...base, ultMimo: new Date(T - 4 * 60000) }, 'mimar', T);
        assert.strictEqual(e.fallo, 'espera'); assert.strictEqual(e.min, 6);
        assert.strictEqual(P.cuidar({ ...base, alegria: 95 }, 'mimar', T).fallo, 'contento');
        assert.strictEqual(P.cuidar({ ...base, alegria: 90 }, 'jugar', T).fallo, 'contento');
        assert.strictEqual(P.cuidar({ ...base, hambre: 90 }, 'comer', T).fallo, 'lleno');
        assert.strictEqual(P.comer({ ...base, hambre: 92 }, Object.keys(P.COMIDAS)[0], T).fallo, 'lleno');
        // Cuando sí hace falta, siempre da afinidad.
        for (const a of ['mimar', 'jugar', 'comer']) assert.ok(P.cuidar(base, a, T).afinidad > 0, a);
    });

    describe('compis.accion', () => {
        const compis = require('../utils/compis.js');
        const orig = {}; let col; let pases; let guardados; let oro;
        beforeEach(() => {
            orig.fo = ColeccionMascotas.findOne; orig.uo = ColeccionMascotas.updateOne; orig.en = economia.en; orig.reg = pase.registrar;
            pases = []; guardados = []; oro = 0;
            ColeccionMascotas.findOne = () => ({ lean: async () => col });
            ColeccionMascotas.updateOne = async (f, u) => { guardados.push(u); return { modifiedCount: 1 }; };
            economia.en = () => ({ darOro: async (_, n) => { oro += n; } });
            pase.registrar = async (g, u, acciones) => { pases.push(acciones); return []; };
        });
        afterEach(() => { ColeccionMascotas.findOne = orig.fo; ColeccionMascotas.updateOne = orig.uo; economia.en = orig.en; pase.registrar = orig.reg; });
        const conMascota = (m) => ({ guildId: 'g1', userId: 'u1', equipada: m.id, mascotas: [m], ultimoDiaCuidado: P.diaDe(T) });

        it('mimar en su espera: falla y no cuenta cuidado, misión ni pase', async () => {
            col = conMascota({ ...base, ultMimo: new Date(T - 60000) });
            const r = await compis.accion('g1', 'u1', 'gato', 'mimar', { ahora: T });
            assert.strictEqual(r.fallo, 'espera'); assert.ok(r.falloMin > 0);
            assert.deepStrictEqual([pases.length, guardados.length, oro], [0, 0, 0]);
        });
        it('mimar con la alegría al máximo: falla y no cuenta nada (400 pulsaciones = 0 XP)', async () => {
            col = conMascota({ ...base, alegria: 100 });
            for (let i = 0; i < 20; i++) assert.strictEqual((await compis.accion('g1', 'u1', 'gato', 'mimar', { ahora: T })).fallo, 'contento');
            assert.deepStrictEqual([pases.length, guardados.length, oro], [0, 0, 0]);
        });
        it('comer lleno o una comida sin hambre: tampoco cuenta', async () => {
            col = conMascota({ ...base, hambre: 93 });
            assert.strictEqual((await compis.accion('g1', 'u1', 'gato', 'comer', { ahora: T })).fallo, 'lleno');
            assert.strictEqual((await compis.accion('g1', 'u1', 'gato', `comida:${Object.keys(P.COMIDAS)[0]}`, { ahora: T })).fallo, 'lleno');
            assert.deepStrictEqual([pases.length, guardados.length], [0, 0]);
        });
        it('cuando hace falta, sí cuenta (cuidado y XP del pase)', async () => {
            col = conMascota({ ...base });
            const r = await compis.accion('g1', 'u1', 'gato', 'mimar', { ahora: T });
            assert.strictEqual(r.fallo, null);
            assert.strictEqual(r.m.cuidados, base.cuidados + 1);
            assert.ok(pases.some((acc) => acc.some(([a, n]) => a === 'cuidar' && n === 1)));
        });
    });
});

describe('CAL-0036: recoger la granja cada pocos minutos no da XP del pase', () => {
    const granja = require('../utils/granja.js');
    const orig = {}; let col; let pases; let sets; let oro;
    beforeEach(() => {
        orig.fo = ColeccionMascotas.findOne; orig.uo = ColeccionMascotas.updateOne; orig.en = economia.en; orig.reg = pase.registrar;
        pases = []; sets = []; oro = 0;
        ColeccionMascotas.findOne = () => ({ lean: async () => col });
        ColeccionMascotas.updateOne = async (f, u) => { sets.push(u.$set); return { modifiedCount: 1 }; };
        economia.en = () => ({ darOro: async (_, n) => { oro += n; } });
        pase.registrar = async (g, u, acciones) => { pases.push(acciones); return []; };
    });
    afterEach(() => { ColeccionMascotas.findOne = orig.fo; ColeccionMascotas.updateOne = orig.uo; economia.en = orig.en; pase.registrar = orig.reg; });
    const mascotas = ['celestial', 'fenix', 'trex'].map((id) => ({ id, estrellas: 5, afinidad: 1e6, hambre: 100, alegria: 100, energia: 100, actualizado: new Date(T) }));
    const conGranja = (hace) => ({ _id: 'c1', guildId: 'g1', userId: 'u1', mascotas, granja: { desde: new Date(T - hace) } });

    it('con menos de HORAS_PASE: cobra el oro, pero ni pase ni misión semanal', async () => {
        col = conGranja(20 * 60000);
        assert.ok(G.acumulado(col, T).oro >= 1);
        const r = await granja.recoger('g1', 'u1', 'es', T);
        assert.ok(r.oro >= 1); assert.strictEqual(oro, r.oro);
        assert.strictEqual(pases.length, 0);
        assert.ok(!('semana' in sets[0]));
    });
    it('con HORAS_PASE o más: cuenta una vez', async () => {
        col = conGranja(G.HORAS_PASE * H);
        const r = await granja.recoger('g1', 'u1', 'es', T);
        assert.ok(r.oro >= 1);
        assert.strictEqual(pases.length, 1);
        assert.ok(pases[0].some(([a, n]) => a === 'granja' && n === 1));
        assert.ok('semana' in sets[0]);
    });
});
