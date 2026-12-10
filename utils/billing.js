// ============================================================================
// Facturación con Stripe. Centraliza TODO el cobro de planes (Pro / Agencia):
//   - crear sesiones de pago (Checkout) y portal de gestión del cliente,
//   - procesar los webhooks de Stripe (activar / renovar / cancelar premium),
//   - barrer suscripciones caducadas.
//
// Variables de entorno (ver .env.example):
//   STRIPE_SECRET_KEY            clave secreta de la cuenta de Stripe
//   STRIPE_WEBHOOK_SECRET        secreto para verificar los webhooks
//   STRIPE_PRICE_PRO_MONTH / _YEAR / _LIFETIME       price IDs del plan Pro
//   STRIPE_PRICE_AGENCY_MONTH / _YEAR / _LIFETIME    price IDs del plan Agencia
//
// Si STRIPE_SECRET_KEY no está definida, los pagos quedan DESACTIVADOS (el resto
// del bot funciona igual) y los endpoints responden 503.
// ============================================================================
const ServidorConfig = require('../models/ServidorConfig.js');
const soporte = require('./soporte.js');

let _stripe = null;
let _intentado = false;

// Inicializa Stripe perezosamente. Devuelve null si no hay clave configurada.
function getStripe() {
    if (_intentado) return _stripe;
    _intentado = true;
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
        console.warn('⚠️  STRIPE_SECRET_KEY no definida: los pagos están desactivados.');
        return null;
    }
    try {
        _stripe = require('stripe')(key);
    } catch (e) {
        console.error('🔴 No se pudo iniciar Stripe:', e.message);
        _stripe = null;
    }
    return _stripe;
}

const PLANES_VALIDOS = ['pro', 'agency'];
const INTERVALOS_VALIDOS = ['month', 'year', 'lifetime'];

// Mapa plan + intervalo -> price ID (se lee en cada llamada por si cambia el .env).
function precioId(plan, intervalo) {
    const tabla = {
        pro: {
            month: process.env.STRIPE_PRICE_PRO_MONTH,
            year: process.env.STRIPE_PRICE_PRO_YEAR,
            lifetime: process.env.STRIPE_PRICE_PRO_LIFETIME,
        },
        agency: {
            month: process.env.STRIPE_PRICE_AGENCY_MONTH,
            year: process.env.STRIPE_PRICE_AGENCY_YEAR,
            lifetime: process.env.STRIPE_PRICE_AGENCY_LIFETIME,
        },
    };
    return (tabla[plan] && tabla[plan][intervalo]) || null;
}

// ¿Este servidor tiene un plan de pago ACTIVO (no caducado)?
function premiumActivo(cfg) {
    if (!cfg) return false;
    if (!cfg.esPremium && (!cfg.plan || cfg.plan === 'free')) return false;
    if (cfg.premiumHasta && cfg.premiumHasta.getTime() < Date.now()) return false;
    return true;
}

// Tramo efectivo del servidor: 'free' | 'pro' | 'agency' (respeta la caducidad).
function nivel(cfg) {
    // 2.5.6: los servidores de pruebas (utils/servidorPruebas.js) tienen Pro para probarlo todo.
    if (cfg && require('./servidorPruebas.js').esPruebas(cfg.guildId) && cfg.plan !== 'agency') return 'pro';
    if (!premiumActivo(cfg)) return 'free';
    return cfg.plan === 'agency' ? 'agency' : 'pro';
}

// ¿Tiene un plan de pago (Pro o Agencia)? Es el gate de la mayoría de funciones premium.
function esPro(cfg) {
    const n = nivel(cfg);
    return n === 'pro' || n === 'agency';
}

// ¿Es del tramo Agencia? (multi-servidor, bot personalizado, marca 100% blanca).
function esAgency(cfg) {
    return nivel(cfg) === 'agency';
}

// --- CUOTA DE IA por servidor y mes (evita sorpresas de coste) ---
const CUOTA_IA = { free: 5, pro: 150, agency: 1500 };
const mesActual = () => new Date().toISOString().slice(0, 7); // 'YYYY-MM'

function cuotaIA(cfg) {
    return CUOTA_IA[nivel(cfg)] || 0;
}

// Estado del contador de IA (sin tocar nada). Reinicia virtualmente al cambiar de mes.
function estadoIA(cfg) {
    const cuota = cuotaIA(cfg);
    const usos = (cfg && cfg.iaMesRef === mesActual()) ? (cfg.iaUsos || 0) : 0;
    return { cuota, usos, restantes: Math.max(0, cuota - usos), mes: mesActual() };
}

// Suma 1 uso de IA al servidor (tras una llamada con éxito). Devuelve el estado nuevo.
// Incremento ATÓMICO en la propia BD (pipeline de agregación): si varias llamadas de
// IA llegan a la vez (varios mensajes moderados en paralelo), Mongo serializa cada
// incremento en vez de perderlos por un leer-y-escribir en memoria.
async function consumirIA(guildId, cfg) {
    const cuota = cuotaIA(cfg);
    const mes = mesActual();
    const r = await ServidorConfig.findOneAndUpdate(
        { guildId },
        [{ $set: {
            iaUsos: { $cond: [{ $eq: ['$iaMesRef', mes] }, { $add: [{ $ifNull: ['$iaUsos', 0] }, 1] }, 1] },
            iaMesRef: mes,
        } }],
        { returnDocument: 'after', updatePipeline: true }, // Mongoose 9 exige permitir el pipeline
    );
    const usos = r.iaUsos;
    return { cuota, usos, restantes: Math.max(0, cuota - usos), mes };
}

// Activa / renueva un plan en la BD. `premiumHasta === null` = de por vida.
// 2.5.2: con `respetarDePorVida` (eventos de suscripción) no toca un servidor que ya es de por vida (antes una
// suscripción vieja que se renovaba le ponía fecha de caducidad al plan pagado para siempre).
// 2.6.3 (CAL-0008): con `soloSuscripcion: subId` (eventos de Stripe) solo se toca el servidor si no tiene suscripción
// guardada o si es ESA: una suscripción que no es la del servidor (p. ej. una segunda que se colara) ya no puede
// cambiarle el plan en cada renovación. Devuelve true si ha guardado algo.
const DE_POR_VIDA = { esPremium: true, premiumHasta: null, stripeSubscriptionId: null };
async function activarPlan(guildId, datos) {
    const set = { esPremium: true, plan: datos.plan || 'pro' };
    if (datos.premiumHasta !== undefined) set.premiumHasta = datos.premiumHasta;
    if (datos.stripeCustomerId) set.stripeCustomerId = datos.stripeCustomerId;
    if (datos.stripeSubscriptionId !== undefined) set.stripeSubscriptionId = datos.stripeSubscriptionId;
    if (datos.cancelaAlFinal !== undefined) set.premiumCancelaAlFinal = datos.cancelaAlFinal;
    if (datos.compradorId) set.soporteCompradorId = datos.compradorId;
    if (datos.respetarDePorVida || datos.soloSuscripcion) {
        const filtro = { guildId };
        if (datos.respetarDePorVida) filtro.$nor = [DE_POR_VIDA];
        if (datos.soloSuscripcion) filtro.$or = [{ stripeSubscriptionId: null }, { stripeSubscriptionId: datos.soloSuscripcion }];
        const hecho = await ServidorConfig.findOneAndUpdate(filtro, { $set: set });
        if (hecho) return true;
        if (await ServidorConfig.exists({ guildId })) {
            // Es de por vida o tiene otra suscripción: no se toca.
            if (datos.soloSuscripcion) console.warn(`💳 Stripe: la suscripción ${datos.soloSuscripcion} no es la del servidor ${guildId} (o es de por vida): no cambia el plan.`);
            return false;
        }
    }
    await ServidorConfig.findOneAndUpdate({ guildId }, { $set: set }, { upsert: true });
    return true;
}

// Devuelve el servidor a Free. `client` (opcional): si se pasa, además quita el
// acceso al servidor de soporte prioritario a quien lo compró.
// Con `subId` (eventos de Stripe) solo si el plan es de ESA suscripción: cancelar una suscripción vieja ya no le quita
// el plan a un servidor que después pagó otra o el de por vida. Sin suscripción guardada pero con fecha (datos viejos),
// también.
async function desactivarPlan(guildId, client = null, subId = undefined) {
    const filtro = subId === undefined ? { guildId }
        : { guildId, $or: [{ stripeSubscriptionId: subId }, { stripeSubscriptionId: null, premiumHasta: { $ne: null } }] };
    const cfg = await ServidorConfig.findOneAndUpdate(
        filtro,
        { $set: { esPremium: false, plan: 'free', premiumCancelaAlFinal: false, stripeSubscriptionId: null } },
    );
    // 2.6.3: si se acaba la suscripción del servidor pero le queda OTRA viva (dos pagos que se colaron a la vez), pasa a
    // esa en vez de quedarse en Free mientras la otra sigue cobrando.
    if (subId !== undefined && cfg && cfg.stripeSubscriptionId === subId) {
        const otra = await suscripcionesVivas(guildId, cfg, { buscar: true, excluir: subId })
            .then((v) => v[0] || null)
            .catch((e) => { console.error('💳 Stripe (buscar otra suscripción):', e.message); return null; });
        if (otra && await aplicarSuscripcion(guildId, otra, client)) return;
    }
    if (client && cfg && cfg.soporteCompradorId) {
        await soporte.revocarAcceso(client, cfg.soporteCompradorId).catch((e) => console.error('Soporte prioritario (revocar):', e.message));
    }
}

// ----------------------------------------------------------------------------
// 2.6.3 (CAL-0008) · Una sola suscripción por servidor y cambio de plan sin crear otra.
// ----------------------------------------------------------------------------
const ESTADOS_VIVOS = ['active', 'trialing', 'past_due'];
const RANGO = { free: 0, pro: 1, agency: 2 };
const noExiste = (e) => e?.code === 'resource_missing' || e?.statusCode === 404;
const idDe = (x) => (typeof x === 'string' ? x : x?.id || null);

// Error de cobro con código para el panel (`status` = respuesta HTTP que toca).
class ErrorCobro extends Error {
    constructor(codigo, mensaje, status = 409) {
        super(mensaje);
        this.codigo = codigo;
        this.status = status;
    }
}
const MENSAJES = {
    ya_suscrito: 'Este servidor ya tiene una suscripción. Cambia de plan desde «Mi plan» (no se cobra dos veces).',
    de_por_vida: 'Este servidor ya tiene un plan para siempre: no hace falta pagar otro.',
    sin_suscripcion: 'Este servidor no tiene una suscripción que cambiar.',
    mismo_plan: 'Ya tienes ese plan.',
    pago_unico: 'El pago único no se puede hacer desde una suscripción: cancélala primero en «Gestionar mi suscripción».',
    no_disponible: 'Ese plan o periodo no está disponible todavía',
    suscripcion_stripe: 'Este servidor paga una suscripción en Stripe: si le quitas el plan sin cancelarla, sigue cobrando y el plan vuelve en la próxima renovación.',
    cancelar_fallo: 'No se pudo cancelar la suscripción en Stripe: el plan no se ha quitado.',
    solo_quien_paga: 'Solo quien paga la suscripción, el dueño del servidor o un propietario del bot pueden cambiar el plan.',
    portal_sin_cambios: 'Para subir de plan hay que confirmar el cobro en Stripe, y su portal de facturación aún no deja cambiar de plan. Hazlo desde «Gestionar mi suscripción» o pide que se activen los cambios de plan en el portal de Stripe.',
};
const errorCobro = (codigo, status) => new ErrorCobro(codigo, MENSAJES[codigo], status);

// Plan e intervalo de un price ID de Stripe (según el .env). null si no es nuestro.
function planDePrecio(id) {
    if (!id) return null;
    for (const plan of PLANES_VALIDOS) {
        for (const intervalo of INTERVALOS_VALIDOS) if (precioId(plan, intervalo) === id) return { plan, intervalo };
    }
    return null;
}

// Plan que paga una suscripción: el de su PRECIO (si se cambia de plan desde el portal de Stripe, los metadatos
// siguen diciendo el de antes), y si no se reconoce, el de los metadatos.
function planDeSuscripcion(sub) {
    for (const item of sub?.items?.data || []) {
        const p = planDePrecio(item?.price?.id || item?.plan?.id);
        if (p) return p.plan;
    }
    const m = sub?.metadata?.plan;
    return PLANES_VALIDOS.includes(m) ? m : 'pro';
}

// Las suscripciones VIVAS de un servidor en Stripe (la guardada primero): la guardada y cualquier otra del mismo
// cliente que sea de este servidor; con `buscar`, también las de otros clientes (búsqueda por metadatos).
// Un cliente que ya no existe en Stripe («No such customer») = sin suscripciones, y se olvida su id. Si Stripe no
// responde, el error sube (mejor no cobrar que cobrar dos veces).
async function suscripcionesVivas(guildId, cfg, { buscar = false, excluir = null } = {}) {
    const stripe = getStripe();
    if (!stripe || !cfg) return [];
    const vistas = [];
    if (cfg.stripeSubscriptionId && cfg.stripeSubscriptionId !== excluir) {
        try { vistas.push(await stripe.subscriptions.retrieve(cfg.stripeSubscriptionId)); }
        catch (e) { if (!noExiste(e)) throw e; }
    }
    if (cfg.stripeCustomerId) {
        try {
            const lista = await stripe.subscriptions.list({ customer: cfg.stripeCustomerId, status: 'all', limit: 100 });
            vistas.push(...(lista?.data || []).filter((s) => s?.metadata?.guildId === guildId));
        } catch (e) {
            if (!noExiste(e)) throw e;
            const malo = cfg.stripeCustomerId;
            console.warn(`💳 Stripe: el cliente ${malo} del servidor ${guildId} ya no existe; se olvida.`);
            await ServidorConfig.updateOne({ guildId, stripeCustomerId: malo }, { $set: { stripeCustomerId: null } });
            cfg.stripeCustomerId = null;
        }
    }
    if (buscar && /^[A-Za-z0-9_-]{1,40}$/.test(String(guildId))) { // ids de Discord (sin comillas: va dentro de la consulta)
        try {
            const r = await stripe.subscriptions.search({ query: `metadata['guildId']:'${guildId}'`, limit: 100 });
            vistas.push(...(r?.data || []).filter((s) => s?.metadata?.guildId === guildId));
        } catch (e) { console.warn('💳 Stripe (búsqueda de suscripciones):', e.message); }
    }
    const vivas = new Map();
    for (const s of vistas) if (s && s.id !== excluir && ESTADOS_VIVOS.includes(s.status) && !vivas.has(s.id)) vivas.set(s.id, s);
    return [...vivas.values()].sort((a, b) => Number(b.id === cfg.stripeSubscriptionId) - Number(a.id === cfg.stripeSubscriptionId));
}
async function suscripcionViva(guildId, cfg) {
    return (await suscripcionesVivas(guildId, cfg))[0] || null;
}

// Para «Mi plan»: ¿el servidor paga ya una suscripción? Pregunta a Stripe (solo si hay cliente guardado), con un
// tiempo máximo y 30 s de memoria; si Stripe no responde, lo deduce de lo guardado. Nunca lanza.
const cacheEstado = new Map();
async function suscripcionActivaEstado(guildId, cfg, { ms = 3000 } = {}) {
    const deducido = !!(cfg && cfg.stripeSubscriptionId) && premiumActivo(cfg);
    if (!cfg || !cfg.stripeCustomerId || !getStripe()) return deducido;
    const hay = cacheEstado.get(guildId);
    if (hay && Date.now() - hay.t < 30000) return hay.valor;
    let reloj;
    try {
        const tiempo = new Promise((_, no) => { reloj = setTimeout(() => no(new Error('Stripe tarda demasiado')), ms); reloj.unref?.(); });
        const valor = !!(await Promise.race([suscripcionViva(guildId, cfg), tiempo]));
        cacheEstado.set(guildId, { t: Date.now(), valor });
        return valor;
    } catch (e) {
        console.warn('💳 Stripe (estado de la suscripción):', e.message);
        return deducido;
    } finally { clearTimeout(reloj); }
}

// ¿Se puede abrir un pago nuevo en este servidor? Lanza `ErrorCobro` si no:
//   · ya tiene una suscripción viva → 409 (salvo un pago único con la suscripción ya cancelada al final del periodo);
//   · ya tiene un plan de por vida igual o mejor (o pide una suscripción teniendo uno de por vida) → 409.
// Devuelve la config (con el cliente de Stripe olvidado si ya no existía).
async function comprobarCheckout(guildId, plan, intervalo) {
    const cfg = await ServidorConfig.findOne({ guildId });
    if (!cfg) return null;
    if (premiumActivo(cfg) && !cfg.premiumHasta && cfg.plan && cfg.plan !== 'free') {
        if (intervalo !== 'lifetime' || (RANGO[cfg.plan] || 0) >= (RANGO[plan] || 0)) throw errorCobro('de_por_vida');
    }
    const viva = await suscripcionViva(guildId, cfg);
    if (viva && !(intervalo === 'lifetime' && viva.cancel_at_period_end)) throw errorCobro('ya_suscrito');
    // La guardada ya no está viva (se perdió el aviso de Stripe o caducó antes de 2.6.3): se olvida, porque si no
    // los eventos de la suscripción nueva no podrían activar el plan (`soloSuscripcion`).
    if (!viva && cfg.stripeSubscriptionId) {
        await ServidorConfig.updateOne({ guildId, stripeSubscriptionId: cfg.stripeSubscriptionId }, { $set: { stripeSubscriptionId: null } });
    }
    cacheEstado.delete(guildId);
    return cfg;
}

// ¿Quién puede cambiar el plan de la suscripción? Quien la paga, el dueño del servidor o un propietario del bot
// (`quien` = { id, owner, ownerServidor }, lo pone la ruta). Un moderador con el área «cuenta» no.
function puedeCambiarPlan(cfg, quien) {
    if (!quien) return false;
    if (quien.owner) return true;
    return !!quien.id && (quien.id === cfg?.soporteCompradorId || quien.id === quien.ownerServidor);
}

// Cambia el plan (o el periodo) de la suscripción que ya tiene el servidor, sin crear otra.
//   1) Portal de Stripe con la página de confirmar el cambio (enseña el precio y el prorrateo): devuelve { url }.
//   2) Si el portal no está configurado para cambios de plan: una BAJADA se hace con la API (lo pagado de más se
//      descuenta de las próximas facturas; nunca cobra) y devuelve { cambiado: true, plan }. Una SUBIDA cobra, así que
//      solo se hace con la confirmación de quien paga en Stripe: sin portal, `portal_sin_cambios` (409).
async function cambiarPlan({ guildId, plan, intervalo, retornoUrl, client = null, quien = null }) {
    const stripe = getStripe();
    if (!PLANES_VALIDOS.includes(plan)) throw errorCobro('no_disponible', 400);
    if (intervalo === 'lifetime') throw errorCobro('pago_unico', 400);
    const intv = intervalo === 'year' ? 'year' : 'month';
    const precio = precioId(plan, intv);
    if (!precio) throw errorCobro('no_disponible', 400);
    const cfg = await ServidorConfig.findOne({ guildId });
    if (!puedeCambiarPlan(cfg, quien)) throw errorCobro('solo_quien_paga', 403);
    const sub = await suscripcionViva(guildId, cfg);
    if (!sub) throw errorCobro('sin_suscripcion', 400);
    const item = (sub.items?.data || [])[0];
    if (!item) throw errorCobro('sin_suscripcion', 400);
    const precioActual = item.price?.id || item.plan?.id;
    if (precioActual === precio) throw errorCobro('mismo_plan');
    cacheEstado.delete(guildId);

    try {
        const sesion = await stripe.billingPortal.sessions.create({
            customer: idDe(sub.customer),
            return_url: retornoUrl,
            flow_data: {
                type: 'subscription_update_confirm',
                subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price: precio, quantity: item.quantity || 1 }] },
                after_completion: { type: 'redirect', redirect: { return_url: retornoUrl } },
            },
        });
        if (sesion?.url) return { url: sesion.url };
    } catch (e) {
        // Solo si Stripe rechaza la petición (portal sin cambios de plan activados); un fallo de red sube.
        if (e?.type !== 'StripeInvalidRequestError') throw e;
    }

    const actual = planDeSuscripcion(sub);
    const intvActual = planDePrecio(precioActual)?.intervalo || item.price?.recurring?.interval || 'month';
    const r = RANGO[plan] || 0; const ra = RANGO[actual] || 0;
    const baja = (r < ra && !(intv === 'year' && intvActual === 'month')) || (r === ra && intv === 'month' && intvActual === 'year');
    if (!baja) throw errorCobro('portal_sin_cambios');
    const nueva = await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price: precio, quantity: item.quantity || 1 }],
        proration_behavior: 'create_prorations',
    });
    await aplicarSuscripcion(guildId, nueva, client);
    return { cambiado: true, plan: planDeSuscripcion(nueva) };
}

// Aplica en la BD lo que dice una suscripción (eventos created/updated y tras cambiarla con la API).
async function aplicarSuscripcion(guildId, sub, client = null) {
    if (ESTADOS_VIVOS.includes(sub.status)) {
        // Solo renovación/actualización: NO se vuelve a mandar el invite (eso ya pasó en checkout.session.completed).
        return activarPlan(guildId, {
            plan: planDeSuscripcion(sub),
            premiumHasta: finPeriodo(sub) || undefined,
            stripeCustomerId: idDe(sub.customer),
            stripeSubscriptionId: sub.id,
            cancelaAlFinal: !!sub.cancel_at_period_end,
            compradorId: sub.metadata && sub.metadata.compradorId,
            respetarDePorVida: true, soloSuscripcion: sub.id,
        });
    }
    await desactivarPlan(guildId, client, sub.id);
    return false;
}

// 2.6.3: una suscripción NUEVA que no se ha podido aplicar porque el servidor ya tiene otra guardada.
//   · Si la guardada ya no está viva → se olvida y la nueva ocupa su sitio ('libre': quien llama vuelve a aplicarla).
//   · Si sigue viva → la nueva es un pago repetido (dos pestañas o dos personas a la vez): se cancela ya y se devuelve
//     lo cobrado ('repetida'). Queda en el registro de Seguridad del servidor.
//   · Sin otra guardada (p. ej. plan de por vida) → 'nada'.
async function resolverOtraSuscripcion(guildId, nuevaId, { factura = null, compradorId = null, client = null } = {}) {
    const stripe = getStripe();
    const cfg = await ServidorConfig.findOne({ guildId });
    const guardada = cfg && cfg.stripeSubscriptionId;
    if (!stripe || !guardada || guardada === nuevaId) return 'nada';
    let viva = false;
    try { viva = ESTADOS_VIVOS.includes((await stripe.subscriptions.retrieve(guardada)).status); }
    catch (e) { if (!noExiste(e)) throw e; } // Stripe caído: el webhook responde 500 y Stripe lo reintenta
    if (!viva) {
        await ServidorConfig.updateOne({ guildId, stripeSubscriptionId: guardada }, { $set: { stripeSubscriptionId: null } });
        return 'libre';
    }
    await devolverRepetida(guildId, nuevaId, { factura, compradorId, guardada, client });
    return 'repetida';
}

// Cancela una suscripción repetida y devuelve lo que se haya cobrado con ella (cada pago una vez: clave de idempotencia).
async function devolverRepetida(guildId, subId, { factura = null, compradorId = null, guardada = null, client = null } = {}) {
    const stripe = getStripe();
    const fallos = [];
    let devueltos = 0;
    try {
        const s = await stripe.subscriptions.retrieve(subId);
        if (!['canceled', 'incomplete_expired'].includes(s.status)) await stripe.subscriptions.cancel(subId);
    } catch (e) { if (!noExiste(e)) fallos.push(`cancelar: ${e.message}`); }

    // Pagos de sus facturas pagadas (la del checkout y las que haya).
    const facturas = new Map();
    if (factura) facturas.set(idDe(factura), null);
    try {
        const l = await stripe.invoices.list({ subscription: subId, status: 'paid', limit: 10 });
        for (const f of l?.data || []) facturas.set(f.id, f);
    } catch (e) { fallos.push(`facturas: ${e.message}`); }
    const pagos = new Map(); // clave → { payment_intent } | { charge }
    for (const [id, f] of facturas) {
        if (f && (f.payment_intent || f.charge)) { // API antigua de Stripe
            const pi = idDe(f.payment_intent); const ch = idDe(f.charge);
            pagos.set(pi || ch, pi ? { payment_intent: pi } : { charge: ch });
            continue;
        }
        try {
            const p = await stripe.invoicePayments.list({ invoice: id, status: 'paid' });
            for (const x of p?.data || []) {
                const pi = idDe(x.payment?.payment_intent); const ch = idDe(x.payment?.charge);
                if (pi || ch) pagos.set(pi || ch, pi ? { payment_intent: pi } : { charge: ch });
            }
        } catch (e) { fallos.push(`pagos de ${id}: ${e.message}`); }
    }
    for (const [clave, datos] of pagos) {
        try { await stripe.refunds.create(datos, { idempotencyKey: `sokyo-repetida-${clave}` }); devueltos++; }
        catch (e) { if (e?.code === 'charge_already_refunded') devueltos++; else fallos.push(`devolver ${clave}: ${e.message}`); }
    }

    const resumen = `suscripción ${subId} (la del servidor es ${guardada}): cancelada y ${devueltos} pago(s) devuelto(s)`;
    if (fallos.length) console.error(`💳 Pago repetido en ${guildId}, ${resumen}. Fallos: ${fallos.join(' · ')}`);
    else console.warn(`💳 Pago repetido en ${guildId}, ${resumen}.`);
    await require('./accesoPanel.js').alertaSeguridad(client, guildId, {
        accion: ['💳 Pago repetido cancelado', '💳 Duplicate payment cancelled'],
        usuario: compradorId || '—',
        detalles: [
            `Se pagó una segunda suscripción para este servidor (${subId}) mientras ya tenía otra (${guardada}). Se ha cancelado y se ${fallos.length ? 'ha intentado devolver' : 'ha devuelto'} lo cobrado (${devueltos} pago(s)).${fallos.length ? ' ⚠️ Algo falló: revísalo en Stripe.' : ''}`,
            `A second subscription was paid for this server (${subId}) while it already had one (${guardada}). It has been cancelled and the charge ${fallos.length ? 'was attempted to be' : 'was'} refunded (${devueltos} payment(s)).${fallos.length ? ' ⚠️ Something failed: check it in Stripe.' : ''}`,
        ],
        color: fallos.length ? '#ef4444' : '#f59e0b',
    }).catch(() => {});
    return { devueltos, fallos };
}

// CAL-0027: el propietario quita el plan a mano. Si el servidor paga una suscripción viva en Stripe, quitarle el
// plan sin cancelarla no sirve (sigue cobrando y la renovación lo devuelve): sin `cancelarStripe` lanza un
// `ErrorCobro` 409 (`suscripcion_stripe`) para que el panel lo pregunte; con él, las cancela YA en Stripe y después
// quita el plan. Si una cancelación falla, no quita nada. Si Stripe no responde, lo quita igual y devuelve
// { aviso: 'stripe_sin_respuesta' } (el panel avisa de que una suscripción, si la hay, seguiría cobrando).
async function quitarPlanAMano(guildId, client = null, { cancelarStripe = false } = {}) {
    const stripe = getStripe();
    let aviso = null;
    if (stripe) {
        const cfg = await ServidorConfig.findOne({ guildId });
        let vivas = [];
        try { vivas = await suscripcionesVivas(guildId, cfg, { buscar: true }); }
        catch (e) { console.error('💳 Stripe no responde al quitar el plan a mano:', e.message); aviso = 'stripe_sin_respuesta'; }
        if (vivas.length && !cancelarStripe) throw errorCobro('suscripcion_stripe');
        for (const viva of vivas) {
            try { await stripe.subscriptions.cancel(viva.id); }
            catch (e) {
                if (!noExiste(e)) {
                    console.error('💳 No se pudo cancelar la suscripción en Stripe:', e.message);
                    throw errorCobro('cancelar_fallo', 502);
                }
            }
        }
    }
    cacheEstado.delete(guildId);
    await desactivarPlan(guildId, client);
    return aviso ? { aviso } : { ok: true };
}

// Crea una sesión de Checkout (la página de pago de Stripe). Devuelve la sesión (.url).
// `compradorId` (Discord ID de quien paga) viaja en los metadatos para poder darle
// después acceso al servidor de soporte prioritario (Premium).
// 2.6.3 (CAL-0008): si el servidor ya tiene una suscripción viva, NO se crea otra (seguiría cobrando la primera y
// las dos se pisarían el plan en cada renovación): lanza un `ErrorCobro` 409 y el cambio va por `cambiarPlan`.
async function crearSesionCheckout({ guildId, plan, intervalo, precio, compradorId, clienteExistenteId, exitoUrl, cancelUrl }) {
    const stripe = getStripe();
    const cfg = await comprobarCheckout(guildId, plan, intervalo);
    // Si el cliente guardado ya no existía en Stripe, se ha olvidado: el pago crea uno nuevo.
    if (cfg && clienteExistenteId && cfg.stripeCustomerId !== clienteExistenteId) clienteExistenteId = null;
    const modo = intervalo === 'lifetime' ? 'payment' : 'subscription';
    const metadata = { guildId, plan, ...(compradorId ? { compradorId } : {}) };
    const params = {
        mode: modo,
        line_items: [{ price: precio, quantity: 1 }],
        success_url: exitoUrl,
        cancel_url: cancelUrl,
        allow_promotion_codes: true,
        metadata,
    };
    if (clienteExistenteId) params.customer = clienteExistenteId;
    if (modo === 'subscription') params.subscription_data = { metadata };
    else params.payment_intent_data = { metadata };
    return stripe.checkout.sessions.create(params);
}

// Crea una sesión del Portal de Cliente de Stripe (para cancelar / cambiar tarjeta).
async function crearSesionPortal({ clienteId, retornoUrl }) {
    const stripe = getStripe();
    return stripe.billingPortal.sessions.create({ customer: clienteId, return_url: retornoUrl });
}

// Verifica la firma del webhook y reconstruye el evento.
function construirEvento(rawBody, signature) {
    const stripe = getStripe();
    return stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET);
}

// Fin del periodo pagado de una suscripción. 2.0.1: en la API actual de Stripe (desde 2025) ya no está en
// la suscripción sino en cada línea (items.data[].current_period_end); antes se leía de la suscripción, salía
// vacío y una suscripción MENSUAL se guardaba como «de por vida». Devuelve Date o null si no se sabe.
function finPeriodo(sub) {
    const s = sub?.current_period_end || Math.max(0, ...((sub?.items?.data || []).map((i) => i?.current_period_end || 0)));
    return s ? new Date(s * 1000) : null;
}

// Procesa un evento de Stripe ya verificado y actualiza la BD.
// `client` (opcional): si se pasa, sincroniza el acceso al servidor de soporte
// prioritario (lo concede en el primer pago, lo revoca al cancelar/caducar).
async function procesarEvento(event, client = null) {
    const stripe = getStripe();
    const obj = event.data.object;

    switch (event.type) {
        case 'checkout.session.async_payment_succeeded':
        case 'checkout.session.completed': {
            const guildId = obj.metadata && obj.metadata.guildId;
            const plan = (obj.metadata && obj.metadata.plan) || 'pro';
            const compradorId = obj.metadata && obj.metadata.compradorId;
            if (!guildId) break;
            // Pagos que aún no se han cobrado (transferencia, SEPA…): se activa al llegar «async_payment_succeeded».
            if (obj.payment_status && !['paid', 'no_payment_required'].includes(obj.payment_status)) break;
            if (obj.mode === 'payment') {
                // Pago único (lifetime): premium de por vida.
                await activarPlan(guildId, {
                    plan, premiumHasta: null, stripeCustomerId: obj.customer,
                    stripeSubscriptionId: null, cancelaAlFinal: false, compradorId,
                });
            } else {
                let hasta;
                let planSub = plan;
                const subId = idDe(obj.subscription);
                if (subId) {
                    const sub = await stripe.subscriptions.retrieve(subId);
                    if (!ESTADOS_VIVOS.includes(sub.status) && sub.status) break; // ya cancelada (p. ej. por repetida)
                    // Si no se sabe la fecha, un mes de margen (el webhook de la suscripción la pondrá bien):
                    // nunca «de por vida» por una suscripción.
                    hasta = finPeriodo(sub) || new Date(Date.now() + 32 * 86400000);
                    planSub = planDeSuscripcion({ ...sub, metadata: { plan, ...(sub.metadata || {}) } });
                }
                // 2.6.3: si el servidor ya tiene OTRA suscripción guardada, esta no le cambia el plan: si la otra sigue
                // viva, esta es un pago repetido y se cancela y devuelve; si no, esta ocupa su sitio.
                const datos = {
                    plan: planSub, premiumHasta: hasta, stripeCustomerId: idDe(obj.customer),
                    stripeSubscriptionId: subId, cancelaAlFinal: false, compradorId, respetarDePorVida: true,
                    ...(subId ? { soloSuscripcion: subId } : {}),
                };
                let hecho = await activarPlan(guildId, datos);
                if (!hecho && subId) {
                    const r = await resolverOtraSuscripcion(guildId, subId, { factura: obj.invoice, compradorId, client });
                    if (r === 'libre') hecho = await activarPlan(guildId, datos);
                }
                if (!hecho) break; // sin plan nuevo, tampoco acceso al soporte
            }
            // Primer pago confirmado: le mandamos el acceso al soporte prioritario.
            if (client && compradorId) {
                await soporte.otorgarAcceso(client, compradorId).catch((e) => console.error('Soporte prioritario (otorgar):', e.message));
            }
            break;
        }
        case 'customer.subscription.created':
        case 'customer.subscription.updated': {
            const guildId = obj.metadata && obj.metadata.guildId;
            if (!guildId) break;
            // 2.6.3: el plan sale del precio (cambios desde el portal) y solo cuenta la suscripción del servidor.
            const hecho = await aplicarSuscripcion(guildId, obj, client);
            // Una suscripción NUEVA que no entra: repetida (se cancela y devuelve) o la guardada ya no vale (ocupa su sitio).
            if (!hecho && event.type === 'customer.subscription.created' && ESTADOS_VIVOS.includes(obj.status)) {
                const r = await resolverOtraSuscripcion(guildId, obj.id, { compradorId: obj.metadata.compradorId, client });
                if (r === 'libre') await aplicarSuscripcion(guildId, obj, client);
            }
            break;
        }
        case 'customer.subscription.deleted': {
            const guildId = obj.metadata && obj.metadata.guildId;
            if (guildId) await desactivarPlan(guildId, client, obj.id);
            break;
        }
        default:
            break;
    }
}

// Devuelve a Free los servidores cuyo periodo pagado ya venció (red de seguridad
// además de los webhooks). Los planes de por vida (premiumHasta = null) se respetan.
// `client` (opcional): si se pasa, también revoca el acceso al soporte prioritario
// de quien compró cada uno de esos servidores.
async function barrerPremiumCaducado(client = null) {
    const filtro = { esPremium: true, premiumHasta: { $ne: null, $lt: new Date() } };
    const caducados = client ? await ServidorConfig.find(filtro).select('soporteCompradorId') : [];
    const res = await ServidorConfig.updateMany(
        filtro,
        // 2.6.3: también se olvida la suscripción (si el aviso de Stripe se perdió, ya no está viva); si renueva tarde,
        // su evento vuelve a activar el plan porque el servidor ya no tiene otra guardada.
        { $set: { esPremium: false, plan: 'free', premiumCancelaAlFinal: false, stripeSubscriptionId: null } },
    );
    if (client) {
        for (const cfg of caducados) {
            if (cfg.soporteCompradorId) {
                await soporte.revocarAcceso(client, cfg.soporteCompradorId).catch((e) => console.error('Soporte prioritario (revocar por caducidad):', e.message));
            }
        }
    }
    return res.modifiedCount || 0;
}

module.exports = { finPeriodo,
    getStripe, precioId, premiumActivo, nivel, esPro, esAgency,
    cuotaIA, estadoIA, consumirIA,
    PLANES_VALIDOS, INTERVALOS_VALIDOS,
    activarPlan, desactivarPlan,
    crearSesionCheckout, crearSesionPortal,
    ErrorCobro, MENSAJES_COBRO: MENSAJES, planDePrecio, planDeSuscripcion, suscripcionViva, suscripcionesVivas, comprobarCheckout,
    suscripcionActivaEstado, puedeCambiarPlan, cambiarPlan, aplicarSuscripcion, resolverOtraSuscripcion, devolverRepetida, quitarPlanAMano,
    construirEvento, procesarEvento, barrerPremiumCaducado,
};
