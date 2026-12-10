// Revisión total (2.6.3): cobros y referidos.
//   · CAL-0008: con una suscripción viva no se abre otro pago (409); el cambio de plan modifica la que hay (portal de
//     Stripe o, si no está configurado, la API con prorrateo); los eventos de una suscripción que no es la del
//     servidor no le cambian el plan; el plan sale del PRECIO de la suscripción.
//   · CAL-0027: quitar el plan a mano a un servidor que paga en Stripe pide confirmar y cancela allí la suscripción.
//   · CAL-0009: referidos solo con personas (no bots) de cuentas de 30+ días, dueño con cuenta de 30+ días y como
//     mucho 2 premios de Premium al mes por persona.
// Sin llamadas reales a Stripe ni a MongoDB: el cliente de Stripe y los modelos se sustituyen.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { SnowflakeUtil } = require('discord.js');

process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || 'sk_test_simulado';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_prueba_cobros';
process.env.STRIPE_PRICE_PRO_MONTH = 'price_pro_m';
process.env.STRIPE_PRICE_PRO_YEAR = 'price_pro_y';
process.env.STRIPE_PRICE_AGENCY_MONTH = 'price_ag_m';
process.env.STRIPE_PRICE_AGENCY_YEAR = 'price_ag_y';
process.env.STRIPE_PRICE_AGENCY_LIFETIME = 'price_ag_life';

const billing = require('../utils/billing.js');
const referidos = require('../utils/referidos.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Referido = require('../models/Referido.js');
const economia = require('../utils/economia.js');
const { EN } = require('../utils/erroresApi.js');

const DIA = 86400000;
const fin = Math.floor(Date.now() / 1000) + 30 * 86400;

// --- Base de datos en memoria (solo lo que usan billing.js y referidos.js) ---
let docs = {};
function encaja(doc, f) {
    for (const [k, v] of Object.entries(f)) {
        if (k === '$or') { if (!v.some((x) => encaja(doc, x))) return false; continue; }
        if (k === '$nor') { if (v.some((x) => encaja(doc, x))) return false; continue; }
        const val = doc[k];
        if (v && typeof v === 'object' && !(v instanceof Date) && '$ne' in v) { if ((val ?? null) === v.$ne) return false; continue; }
        if (v === null) { if (val != null) return false; continue; }
        if (val !== v) return false;
    }
    return true;
}
const busca = (f) => Object.values(docs).find((d) => encaja(d, f)) || null;
const orig = {};
function montarBD() {
    Object.assign(orig, {
        findOne: ServidorConfig.findOne, fou: ServidorConfig.findOneAndUpdate, exists: ServidorConfig.exists, updateOne: ServidorConfig.updateOne,
    });
    ServidorConfig.findOne = async (f) => { const d = busca(f); return d ? { ...d } : null; };
    ServidorConfig.exists = async (f) => (busca(f) ? { _id: 'x' } : null);
    ServidorConfig.findOneAndUpdate = async (f, upd, opts = {}) => {
        let d = busca(f);
        if (!d && opts.upsert) { d = { guildId: f.guildId }; docs[f.guildId] = d; }
        if (!d) return null;
        const antes = { ...d };
        Object.assign(d, upd.$set || {});
        return antes;
    };
    ServidorConfig.updateOne = async (f, upd) => { const d = busca(f); if (d) Object.assign(d, upd.$set || {}); return { modifiedCount: d ? 1 : 0 }; };
}
function desmontarBD() {
    ServidorConfig.findOne = orig.findOne; ServidorConfig.findOneAndUpdate = orig.fou;
    ServidorConfig.exists = orig.exists; ServidorConfig.updateOne = orig.updateOne;
}

// --- Cliente de Stripe simulado (los métodos que se usan) ---
const stripe = billing.getStripe();
let subs = {}; let llamadas = {}; let portal = null;
let facturas = {}; let pagosFactura = {}; let devoluciones = []; let alertas = []; let fallaLista = null; let cuelga = false;
const accesoPanel = require('../utils/accesoPanel.js');
const origStripe = {
    retrieve: stripe.subscriptions.retrieve, list: stripe.subscriptions.list, update: stripe.subscriptions.update, cancel: stripe.subscriptions.cancel,
    search: stripe.subscriptions.search, invoices: stripe.invoices.list, pagos: stripe.invoicePayments.list, refunds: stripe.refunds.create,
    checkout: stripe.checkout.sessions.create, portal: stripe.billingPortal.sessions.create, alerta: accesoPanel.alertaSeguridad,
};
function montarStripe() {
    stripe.subscriptions.search = async ({ query }) => {
        const g = /'(\d+|G\d)'/.exec(query)?.[1];
        return { data: Object.values(subs).filter((x) => x.metadata?.guildId === g) };
    };
    stripe.invoices.list = async ({ subscription }) => ({ data: facturas[subscription] || [] });
    stripe.invoicePayments.list = async ({ invoice }) => ({ data: pagosFactura[invoice] || [] });
    stripe.refunds.create = async (datos, opciones) => { devoluciones.push({ datos, opciones }); return { id: 're_1' }; };
    accesoPanel.alertaSeguridad = async (client, guildId, datos) => { alertas.push({ guildId, ...datos }); };
    stripe.subscriptions.retrieve = async (id) => {
        if (!subs[id]) { const e = new Error('No such subscription'); e.code = 'resource_missing'; e.statusCode = 404; throw e; }
        return subs[id];
    };
    stripe.subscriptions.list = async ({ customer }) => {
        if (cuelga) return new Promise(() => {});
        if (fallaLista) throw fallaLista;
        return { data: Object.values(subs).filter((x) => x.customer === customer) };
    };
    stripe.subscriptions.update = async (id, params) => {
        llamadas.update = { id, params };
        const s = subs[id];
        s.items.data[0].price = { id: params.items[0].price };
        return s;
    };
    stripe.subscriptions.cancel = async (id) => { llamadas.cancel = id; if (portal === 'cancel-falla') throw new Error('Stripe caído'); subs[id].status = 'canceled'; return subs[id]; };
    stripe.checkout.sessions.create = async (params) => { llamadas.checkout = params; return { url: 'https://checkout.stripe.test/s' }; };
    stripe.billingPortal.sessions.create = async (params) => {
        llamadas.portal = params;
        if (portal === 'sin-config') { const e = new Error('No configuration'); e.type = 'StripeInvalidRequestError'; throw e; }
        return { url: 'https://billing.stripe.test/p' };
    };
}
function desmontarStripe() {
    stripe.subscriptions.retrieve = origStripe.retrieve; stripe.subscriptions.list = origStripe.list;
    stripe.subscriptions.update = origStripe.update; stripe.subscriptions.cancel = origStripe.cancel;
    stripe.checkout.sessions.create = origStripe.checkout; stripe.billingPortal.sessions.create = origStripe.portal;
    stripe.subscriptions.search = origStripe.search; stripe.invoices.list = origStripe.invoices;
    stripe.invoicePayments.list = origStripe.pagos; stripe.refunds.create = origStripe.refunds; accesoPanel.alertaSeguridad = origStripe.alerta;
}
const limpiar = () => {
    docs = {}; subs = {}; llamadas = {}; portal = null;
    facturas = {}; pagosFactura = {}; devoluciones = []; alertas = []; fallaLista = null; cuelga = false;
};
// Quién pide el cambio de plan (lo pone la ruta): por defecto, quien pagó.
const PAGADOR = { id: 'U1', owner: false, ownerServidor: 'DUENO' };

const sub = (id, precio, extra = {}) => ({
    id, status: 'active', customer: 'cus_1', cancel_at_period_end: false,
    items: { data: [{ id: `si_${id}`, quantity: 1, price: { id: precio }, current_period_end: fin }] },
    metadata: { guildId: 'G1', plan: precio.startsWith('price_ag') ? 'agency' : 'pro' }, ...extra,
});
const conPro = (extra = {}) => ({
    guildId: 'G1', esPremium: true, plan: 'pro', premiumHasta: new Date(fin * 1000),
    stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_A', soporteCompradorId: 'U1', ...extra,
});
// Evento firmado de verdad con el secreto del webhook (como los manda Stripe).
function eventoFirmado(type, object) {
    const cuerpo = JSON.stringify({ id: `evt_${Math.random().toString(36).slice(2)}`, type, data: { object } });
    const firma = stripe.webhooks.generateTestHeaderString({ payload: cuerpo, secret: process.env.STRIPE_WEBHOOK_SECRET });
    return billing.construirEvento(Buffer.from(cuerpo), firma);
}
const checkout = (extra = {}) => billing.crearSesionCheckout({
    guildId: 'G1', plan: 'agency', intervalo: 'month', precio: 'price_ag_m', compradorId: 'U1',
    clienteExistenteId: 'cus_1', exitoUrl: 'https://x/ok', cancelUrl: 'https://x/no', ...extra,
});

describe('CAL-0008 · una sola suscripción por servidor', () => {
    before(() => { montarBD(); montarStripe(); });
    after(() => { desmontarBD(); desmontarStripe(); });
    beforeEach(limpiar);

    it('con una suscripción viva, «elegir otro plan» NO crea otro pago (409)', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await assert.rejects(checkout(), (e) => e instanceof billing.ErrorCobro && e.codigo === 'ya_suscrito' && e.status === 409);
        assert.strictEqual(llamadas.checkout, undefined, 'no se abre la página de pago');
    });

    it('también la encuentra si no está guardada (otra suscripción viva del mismo cliente para este servidor)', async () => {
        docs.G1 = conPro({ stripeSubscriptionId: null });
        subs.sub_X = sub('sub_X', 'price_pro_m');
        subs.sub_OTRO = { ...sub('sub_OTRO', 'price_pro_m'), metadata: { guildId: 'G2' } };
        await assert.rejects(checkout(), { codigo: 'ya_suscrito' });
    });

    it('si la guardada ya no está viva, deja pagar y la olvida (si no, los eventos de la nueva no valdrían)', async () => {
        docs.G1 = conPro({ esPremium: false, plan: 'free' });
        subs.sub_A = { ...sub('sub_A', 'price_pro_m'), status: 'canceled' };
        const s = await checkout();
        assert.strictEqual(s.url, 'https://checkout.stripe.test/s');
        assert.strictEqual(docs.G1.stripeSubscriptionId, null);
    });

    it('plan de por vida: no se vende una suscripción ni el mismo pago único; sí subir a Agencia para siempre', async () => {
        docs.G1 = { guildId: 'G1', esPremium: true, plan: 'pro', premiumHasta: null, stripeSubscriptionId: null };
        await assert.rejects(checkout(), { codigo: 'de_por_vida' });
        await assert.rejects(checkout({ plan: 'pro', intervalo: 'lifetime', precio: 'price_pro_life' }), { codigo: 'de_por_vida' });
        await checkout({ intervalo: 'lifetime', precio: 'price_ag_life' });
        assert.strictEqual(llamadas.checkout.mode, 'payment');
    });

    it('un pago único se puede comprar si la suscripción ya se cancela al final del periodo', async () => {
        docs.G1 = conPro({ premiumCancelaAlFinal: true });
        subs.sub_A = sub('sub_A', 'price_pro_m', { cancel_at_period_end: true });
        await checkout({ intervalo: 'lifetime', precio: 'price_ag_life' });
        assert.ok(llamadas.checkout);
    });

    it('los eventos de OTRA suscripción no cambian el plan del servidor (no alterna Pro ↔ Agencia)', async () => {
        docs.G1 = conPro({ plan: 'agency' });
        subs.sub_A = sub('sub_A', 'price_ag_m'); // la del servidor, viva
        const ev = eventoFirmado('customer.subscription.updated', sub('sub_B', 'price_pro_m'));
        await billing.procesarEvento(ev);
        assert.strictEqual(docs.G1.plan, 'agency');
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_A');
        // checkout.session.completed de una segunda suscripción: tampoco.
        subs.sub_B = sub('sub_B', 'price_pro_m');
        await billing.procesarEvento(eventoFirmado('checkout.session.completed', {
            mode: 'subscription', payment_status: 'paid', subscription: 'sub_B', customer: 'cus_1', metadata: { guildId: 'G1', plan: 'pro' },
        }));
        assert.strictEqual(docs.G1.plan, 'agency');
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_A');
    });

    it('la suscripción del servidor sí renueva, y el plan sale de su PRECIO (cambio hecho en el portal)', async () => {
        docs.G1 = conPro();
        // Los metadatos siguen diciendo «pro», pero el precio ya es el de Agencia.
        await billing.procesarEvento(eventoFirmado('customer.subscription.updated', { ...sub('sub_A', 'price_ag_m'), metadata: { guildId: 'G1', plan: 'pro' } }));
        assert.strictEqual(docs.G1.plan, 'agency');
        assert.strictEqual(Math.round(docs.G1.premiumHasta.getTime() / 1000), fin);
    });

    it('un servidor sin suscripción guardada acepta la primera', async () => {
        docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free', premiumHasta: null, stripeSubscriptionId: null };
        await billing.procesarEvento(eventoFirmado('customer.subscription.created', sub('sub_N', 'price_pro_y')));
        assert.strictEqual(docs.G1.plan, 'pro');
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_N');
    });

    it('cancelar una suscripción que no es la del servidor no le quita el plan', async () => {
        docs.G1 = conPro();
        await billing.procesarEvento(eventoFirmado('customer.subscription.deleted', { ...sub('sub_B', 'price_pro_m'), status: 'canceled' }));
        assert.strictEqual(docs.G1.plan, 'pro');
        assert.strictEqual(docs.G1.esPremium, true);
    });

    it('cambiar de plan abre el portal de Stripe para confirmar el cambio de la suscripción que hay', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        const r = await billing.cambiarPlan({ guildId: 'G1', plan: 'agency', intervalo: 'month', retornoUrl: 'https://x/?pago=cambio', quien: PAGADOR });
        assert.strictEqual(r.url, 'https://billing.stripe.test/p');
        const flujo = llamadas.portal.flow_data;
        assert.strictEqual(flujo.type, 'subscription_update_confirm');
        assert.strictEqual(flujo.subscription_update_confirm.subscription, 'sub_A');
        assert.deepStrictEqual(flujo.subscription_update_confirm.items, [{ id: 'si_sub_A', price: 'price_ag_m', quantity: 1 }]);
        assert.strictEqual(llamadas.checkout, undefined, 'no se crea otra suscripción');
        assert.strictEqual(llamadas.update, undefined);
    });

    it('sin portal configurado, una SUBIDA no se cobra por la API (sin la confirmación de quien paga): portal_sin_cambios', async () => {
        portal = 'sin-config';
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await assert.rejects(billing.cambiarPlan({ guildId: 'G1', plan: 'agency', intervalo: 'month', retornoUrl: 'https://x/', quien: PAGADOR }),
            { codigo: 'portal_sin_cambios', status: 409 });
        // Agencia mensual → Pro anual también cobra (un año entero): tampoco.
        docs.G1 = conPro({ plan: 'agency' });
        subs.sub_A = sub('sub_A', 'price_ag_m');
        await assert.rejects(billing.cambiarPlan({ guildId: 'G1', plan: 'pro', intervalo: 'year', retornoUrl: 'https://x/', quien: PAGADOR }),
            { codigo: 'portal_sin_cambios' });
        assert.strictEqual(llamadas.update, undefined, 'no se toca la suscripción');
        assert.strictEqual(docs.G1.plan, 'agency');
    });

    it('solo quien paga, el dueño del servidor o un propietario del bot pueden cambiar el plan', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        const pedir = (quien) => billing.cambiarPlan({ guildId: 'G1', plan: 'agency', intervalo: 'year', retornoUrl: 'https://x/', quien });
        await assert.rejects(pedir({ id: 'MODERADOR', owner: false, ownerServidor: 'DUENO' }), { codigo: 'solo_quien_paga', status: 403 });
        await assert.rejects(pedir(null), { codigo: 'solo_quien_paga' });
        assert.strictEqual(llamadas.portal, undefined, 'ni se abre el portal');
        assert.ok((await pedir(PAGADOR)).url);
        assert.ok((await pedir({ id: 'DUENO', owner: false, ownerServidor: 'DUENO' })).url);
        assert.ok((await pedir({ id: 'PROPIETARIO', owner: true })).url);
    });

    it('bajar de Agencia a Pro: prorrateo en la próxima factura', async () => {
        portal = 'sin-config';
        docs.G1 = conPro({ plan: 'agency' });
        subs.sub_A = sub('sub_A', 'price_ag_m');
        await billing.cambiarPlan({ guildId: 'G1', plan: 'pro', intervalo: 'month', retornoUrl: 'https://x/', quien: PAGADOR });
        assert.strictEqual(llamadas.update.params.proration_behavior, 'create_prorations');
        assert.strictEqual(llamadas.update.params.payment_behavior, undefined);
        assert.strictEqual(docs.G1.plan, 'pro');
    });

    it('cambiar de plan sin suscripción, al mismo plan o a un pago único se niega', async () => {
        docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free', stripeCustomerId: 'cus_1', stripeSubscriptionId: null, soporteCompradorId: 'U1' };
        await assert.rejects(billing.cambiarPlan({ guildId: 'G1', plan: 'pro', intervalo: 'month', quien: PAGADOR }), { codigo: 'sin_suscripcion', status: 400 });
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await assert.rejects(billing.cambiarPlan({ guildId: 'G1', plan: 'pro', intervalo: 'month', quien: PAGADOR }), { codigo: 'mismo_plan' });
        await assert.rejects(billing.cambiarPlan({ guildId: 'G1', plan: 'agency', intervalo: 'lifetime', quien: PAGADOR }), { codigo: 'pago_unico' });
    });
});

describe('CAL-0027 · quitar el plan a mano a un servidor que paga en Stripe', () => {
    before(() => { montarBD(); montarStripe(); });
    after(() => { desmontarBD(); desmontarStripe(); });
    beforeEach(limpiar);

    it('sin confirmar, no quita nada y avisa (409)', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await assert.rejects(billing.quitarPlanAMano('G1'), { codigo: 'suscripcion_stripe', status: 409 });
        assert.strictEqual(docs.G1.plan, 'pro');
        assert.strictEqual(llamadas.cancel, undefined);
    });

    it('confirmando, cancela la suscripción en Stripe y quita el plan; su renovación ya no lo devuelve', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await billing.quitarPlanAMano('G1', null, { cancelarStripe: true });
        assert.strictEqual(llamadas.cancel, 'sub_A');
        assert.strictEqual(docs.G1.plan, 'free');
        assert.strictEqual(docs.G1.stripeSubscriptionId, null);
        await billing.procesarEvento(eventoFirmado('customer.subscription.deleted', subs.sub_A));
        assert.strictEqual(docs.G1.plan, 'free');
    });

    it('si Stripe no deja cancelarla, el plan se queda como estaba', async () => {
        portal = 'cancel-falla';
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        await assert.rejects(billing.quitarPlanAMano('G1', null, { cancelarStripe: true }), { codigo: 'cancelar_fallo' });
        assert.strictEqual(docs.G1.plan, 'pro');
    });

    it('sin suscripción viva (plan dado a mano), se quita sin preguntar', async () => {
        docs.G1 = conPro({ stripeSubscriptionId: null, stripeCustomerId: null });
        await billing.quitarPlanAMano('G1');
        assert.strictEqual(docs.G1.plan, 'free');
    });

    it('todos los avisos de cobro tienen su traducción al inglés', () => {
        for (const m of Object.values(billing.MENSAJES_COBRO)) assert.ok(EN[m], `Falta en utils/erroresApi.js: ${m}`);
    });
});

describe('Revisión de cobros (2.ª pasada)', () => {
    before(() => { montarBD(); });
    after(() => { desmontarBD(); desmontarStripe(); });
    beforeEach(() => { limpiar(); montarStripe(); }); // algunas pruebas cambian un método de Stripe
    const noCliente = () => Object.assign(new Error('No such customer: cus_1'), { code: 'resource_missing', statusCode: 404, type: 'StripeInvalidRequestError' });

    it('1 · un cliente borrado en Stripe = sin suscripción: se olvida y el pago crea un cliente nuevo', async () => {
        docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free', stripeCustomerId: 'cus_1', stripeSubscriptionId: null };
        fallaLista = noCliente();
        await checkout();
        assert.strictEqual(llamadas.checkout.customer, undefined, 'no se manda el cliente que ya no existe');
        assert.strictEqual(docs.G1.stripeCustomerId, null);
    });

    it('1 · si Stripe no responde, el propietario puede quitar el plan igual y recibe un aviso', async () => {
        docs.G1 = conPro();
        fallaLista = Object.assign(new Error('Stripe caído'), { type: 'StripeConnectionError' });
        const r = await billing.quitarPlanAMano('G1');
        assert.deepStrictEqual(r, { aviso: 'stripe_sin_respuesta' });
        assert.strictEqual(docs.G1.plan, 'free');
        // Al pagar, en cambio, mejor no cobrar: el error sube.
        docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free', stripeCustomerId: 'cus_1', stripeSubscriptionId: null };
        await assert.rejects(checkout(), /Stripe caído/);
        assert.strictEqual(llamadas.checkout, undefined);
    });

    it('3 · una segunda suscripción que se cuela se cancela y se devuelve lo cobrado (evento created)', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        subs.sub_B = sub('sub_B', 'price_ag_m', { customer: 'cus_2' });
        facturas.sub_B = [{ id: 'in_B1' }];
        pagosFactura.in_B1 = [{ payment: { type: 'payment_intent', payment_intent: 'pi_B1' } }];
        await billing.procesarEvento(eventoFirmado('customer.subscription.created', subs.sub_B));
        assert.strictEqual(llamadas.cancel, 'sub_B');
        assert.deepStrictEqual(devoluciones.map((d) => d.datos), [{ payment_intent: 'pi_B1' }]);
        assert.strictEqual(devoluciones[0].opciones.idempotencyKey, 'sokyo-repetida-pi_B1', 'cada pago se devuelve una sola vez');
        assert.strictEqual(docs.G1.plan, 'pro');
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_A');
        assert.strictEqual(alertas.length, 1);
        assert.strictEqual(alertas[0].guildId, 'G1');
    });

    it('3 · también al completarse su checkout (devuelve la factura del pago)', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        subs.sub_B = sub('sub_B', 'price_ag_m', { customer: 'cus_2' });
        pagosFactura.in_B1 = [{ payment: { type: 'charge', charge: 'ch_B1' } }];
        await billing.procesarEvento(eventoFirmado('checkout.session.completed', {
            mode: 'subscription', payment_status: 'paid', subscription: 'sub_B', invoice: 'in_B1', customer: 'cus_2', metadata: { guildId: 'G1', plan: 'agency', compradorId: 'U2' },
        }));
        assert.strictEqual(llamadas.cancel, 'sub_B');
        assert.deepStrictEqual(devoluciones.map((d) => d.datos), [{ charge: 'ch_B1' }]);
        assert.strictEqual(docs.G1.plan, 'pro');
    });

    it('3 · si el reembolso falla, la repetida queda cancelada igual y se apunta', async () => {
        docs.G1 = conPro();
        subs.sub_A = sub('sub_A', 'price_pro_m');
        subs.sub_B = sub('sub_B', 'price_ag_m', { customer: 'cus_2' });
        facturas.sub_B = [{ id: 'in_B1' }];
        pagosFactura.in_B1 = [{ payment: { payment_intent: 'pi_B1' } }];
        stripe.refunds.create = async () => { throw new Error('refund rechazado'); };
        await billing.procesarEvento(eventoFirmado('customer.subscription.created', subs.sub_B));
        assert.strictEqual(subs.sub_B.status, 'canceled');
        assert.strictEqual(alertas.length, 1);
        assert.ok(/revísalo en Stripe/.test(alertas[0].detalles[0]));
    });

    it('3 · si la guardada ya no está viva, la nueva ocupa su sitio (no se cancela)', async () => {
        docs.G1 = conPro({ esPremium: false, plan: 'free' });
        subs.sub_A = { ...sub('sub_A', 'price_pro_m'), status: 'canceled' };
        subs.sub_B = sub('sub_B', 'price_ag_m');
        await billing.procesarEvento(eventoFirmado('customer.subscription.created', subs.sub_B));
        assert.strictEqual(llamadas.cancel, undefined);
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_B');
        assert.strictEqual(docs.G1.plan, 'agency');
    });

    it('3 · al acabarse la guardada, si le queda OTRA viva (de otro cliente), pasa a esa en vez de bajar a Free', async () => {
        docs.G1 = conPro();
        subs.sub_A = { ...sub('sub_A', 'price_pro_m'), status: 'canceled' };
        subs.sub_B = sub('sub_B', 'price_ag_y', { customer: 'cus_2' });
        await billing.procesarEvento(eventoFirmado('customer.subscription.deleted', subs.sub_A));
        assert.strictEqual(docs.G1.plan, 'agency');
        assert.strictEqual(docs.G1.esPremium, true);
        assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_B');
        // Sin otra viva: a Free como siempre.
        docs.G1 = conPro();
        delete subs.sub_B;
        await billing.procesarEvento(eventoFirmado('customer.subscription.deleted', subs.sub_A));
        assert.strictEqual(docs.G1.plan, 'free');
    });

    it('4 · «Mi plan» pregunta a Stripe si paga una suscripción aunque el id guardado se borrara', async () => {
        docs.G1 = conPro({ stripeSubscriptionId: null });
        subs.sub_X = sub('sub_X', 'price_pro_m');
        assert.strictEqual(await billing.suscripcionActivaEstado('G1', docs.G1), true);
        // Sin cliente de Stripe: ni se le pregunta.
        let preguntado = false;
        stripe.subscriptions.list = async () => { preguntado = true; return { data: [] }; };
        assert.strictEqual(await billing.suscripcionActivaEstado('G9', { guildId: 'G9', esPremium: false, plan: 'free' }), false);
        assert.strictEqual(preguntado, false);
    });

    it('4 · si Stripe tarda o falla, /estado no falla: lo deduce de lo guardado', async () => {
        cuelga = true;
        const cfg = conPro({ guildId: 'G7' });
        const antes = Date.now();
        assert.strictEqual(await billing.suscripcionActivaEstado('G7', cfg, { ms: 50 }), true);
        assert.ok(Date.now() - antes < 2000);
        cuelga = false;
        fallaLista = new Error('Stripe caído');
        assert.strictEqual(await billing.suscripcionActivaEstado('G8', { ...cfg, guildId: 'G8', stripeSubscriptionId: null }), false);
    });
});

describe('CAL-0009 · referidos sin trampas', () => {
    const ahora = Date.now();
    const idDe = (diasAtras) => String(SnowflakeUtil.generate({ timestamp: ahora - diasAtras * DIA }));
    const admin = { id: 'ADMIN', permissions: { has: () => true } };
    const codigo = { referidorId: 'AMIGO', destinoGuildId: 'OTRO' };
    const err = (guild) => referidos.errorCanje({ codigoDoc: codigo, guild, member: admin, yaCanjeado: false, ahora });

    it('el dueño del servidor nuevo necesita una cuenta de 30+ días', () => {
        const guild = { id: 'G', joinedTimestamp: ahora - DIA };
        assert.strictEqual(err({ ...guild, ownerId: idDe(5) }), 'cuenta_nueva');
        assert.strictEqual(err({ ...guild, ownerId: idDe(400) }), null);
        assert.ok(referidos.textoError('es', 'cuenta_nueva').includes('30'));
    });

    it('solo cuentan personas (no bots) con cuentas de 30+ días', () => {
        const m = (bot, dias) => ({ user: { bot, createdTimestamp: ahora - dias * DIA } });
        const lista = [m(true, 900), m(true, 900), m(false, 3), m(false, 29), m(false, 31), m(false, 900)];
        assert.strictEqual(referidos.contarValidos(lista, ahora), 2);
    });

    describe('al resolver', () => {
        let premios; let oro; let avisos; let o;
        const canje = { _id: 'c1', tipo: 'canje', codigo: 'ABC', referidorId: 'AMIGO', guildId: 'NUEVO', fecha: new Date(ahora - 8 * DIA) };
        const miembros = (humanos, bots) => new Map([
            ...Array.from({ length: humanos }, (_, i) => [`h${i}`, { user: { bot: false, createdTimestamp: ahora - 400 * DIA } }]),
            ...Array.from({ length: bots }, (_, i) => [`b${i}`, { user: { bot: true, createdTimestamp: ahora - 400 * DIA } }]),
        ]);
        const cliente = (guild) => ({
            guilds: { cache: new Map([[guild.id, guild], ['OTRO', { id: 'OTRO', name: 'Mi servidor' }]]) },
            users: { fetch: async () => null },
        });
        const guildCon = (humanos, bots, ownerDias = 400) => {
            const cache = miembros(humanos, bots);
            return { id: 'NUEVO', name: 'Nuevo', ownerId: idDe(ownerDias), memberCount: humanos + bots, members: { cache, fetch: async () => cache } };
        };
        let conPremium = 0;
        before(() => {
            o = {
                find: Referido.find, count: Referido.countDocuments, fou: Referido.findOneAndUpdate, findOne: Referido.findOne,
                updateOne: Referido.updateOne, en: economia.en, cfgFindOne: ServidorConfig.findOne, activar: billing.activarPlan,
            };
            Referido.find = () => ({ limit: async () => [canje] });
            Referido.countDocuments = async (f) => (f.premio ? conPremium : conPremium);
            Referido.findOneAndUpdate = async (f, upd) => { premios.push(['reservado', upd.$set.estado]); return { _id: f._id }; };
            Referido.findOne = () => ({ lean: async () => codigo });
            Referido.updateOne = async (f, upd) => { premios.push(['set', upd.$set]); return {}; };
            economia.en = (g) => ({ darOro: async (id, n) => { oro.push([g, id, n]); } });
            ServidorConfig.findOne = async () => ({ esPremium: false, plan: 'free', premiumHasta: null });
            billing.activarPlan = async (gid, datos) => { avisos.push([gid, datos.plan]); return true; };
        });
        after(() => {
            Object.assign(Referido, { find: o.find, countDocuments: o.count, findOneAndUpdate: o.fou, findOne: o.findOne, updateOne: o.updateOne });
            economia.en = o.en; ServidorConfig.findOne = o.cfgFindOne; billing.activarPlan = o.activar;
        });
        beforeEach(() => { premios = []; oro = []; avisos = []; conPremium = 0; });

        it('Sokyo + 9 bots + 1 persona NO da premio (los bots no cuentan)', async () => {
            await referidos.barrerReferidos(cliente(guildCon(1, 9)), { forzar: true });
            assert.deepStrictEqual(premios, []);
            assert.deepStrictEqual(avisos, []);
        });

        it('si el dueño tiene una cuenta nueva, se anula', async () => {
            await referidos.barrerReferidos(cliente(guildCon(12, 0, 3)), { forzar: true });
            assert.strictEqual(premios[0][0], 'set');
            assert.strictEqual(premios[0][1].estado, 'anulado');
            assert.deepStrictEqual(avisos, []);
        });

        it('con 10 personas de verdad, días de Premium al servidor elegido', async () => {
            await referidos.barrerReferidos(cliente(guildCon(10, 3)), { forzar: true });
            assert.deepStrictEqual(avisos, [['OTRO', 'pro']]);
            assert.ok(/^7 días Premium/.test(premios.find((p) => p[0] === 'set')[1].premio));
        });

        it('a partir del 2.º premio de Premium del mes, oro en vez de Premium', async () => {
            conPremium = referidos.MAX_PREMIUM_30D;
            await referidos.barrerReferidos(cliente(guildCon(10, 0)), { forzar: true });
            assert.deepStrictEqual(avisos, [], 'sin días de Premium');
            assert.deepStrictEqual(oro, [['NUEVO', 'AMIGO', referidos.ORO_EN_VEZ]]);
            assert.strictEqual(referidos.MAX_PREMIUM_30D, 2);
        });
    });
});
