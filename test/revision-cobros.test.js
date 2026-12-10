// Revisión total: cobros y referidos (CAL-0008, CAL-0009 y CAL-0027).
//   · CAL-0008: con una suscripción viva no se abre otro pago (409); el cambio de plan modifica la que hay en el portal
//     de Stripe (todo lo que cobra se confirma allí); los avisos de una suscripción que no es la del servidor no le
//     cambian el plan; el plan sale del PRECIO; una repetida reciente se cancela y se devuelve; nada sigue cobrando
//     junto a un plan de por vida.
//   · CAL-0027: quitar el plan (o dar días) a mano a un servidor que paga en Stripe pide confirmar y la cancela allí; dar
//     uno de por vida hace que deje de renovarse. Las suscripciones anuladas ya no tocan el plan.
//   · CAL-0009: referidos solo con personas (no bots) de cuentas de 30+ días, dueño con cuenta de 30+ días y como
//     mucho 2 premios de Premium al mes por persona.
// Sin red ni MongoDB: Stripe es un objeto falso en memoria (se cambian los métodos del cliente) y los modelos se
// sustituyen por mapas. Todo termina solo (nada de promesas que no se resuelven).
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { SnowflakeUtil } = require('discord.js');

process.env.STRIPE_SECRET_KEY = 'sk_test_simulado';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_prueba_cobros';
process.env.STRIPE_PRICE_PRO_MONTH = 'price_pro_m';
process.env.STRIPE_PRICE_PRO_YEAR = 'price_pro_y';
process.env.STRIPE_PRICE_AGENCY_MONTH = 'price_ag_m';
process.env.STRIPE_PRICE_AGENCY_YEAR = 'price_ag_y';
process.env.STRIPE_PRICE_PRO_LIFETIME = 'price_pro_life';
process.env.STRIPE_PRICE_AGENCY_LIFETIME = 'price_ag_life';

const billing = require('../utils/billing.js');
const referidos = require('../utils/referidos.js');
const ServidorConfig = require('../models/ServidorConfig.js');
const Referido = require('../models/Referido.js');
const economia = require('../utils/economia.js');
const accesoPanel = require('../utils/accesoPanel.js');
const { EN } = require('../utils/erroresApi.js');

const DIA = 86400000;
const ahoraS = () => Math.floor(Date.now() / 1000);
const fin = ahoraS() + 30 * 86400;

// Una promesa con los encadenados de Mongoose que se usan (.lean, .limit, .select).
function q(valor) {
    const p = Promise.resolve(valor);
    p.lean = () => p; p.limit = () => p; p.select = () => p; p.sort = () => p;
    return p;
}
const guardados = [];
function sustituir(obj, nombre, fn) { guardados.push([obj, nombre, obj[nombre]]); obj[nombre] = fn; }
function restaurar() { while (guardados.length) { const [o, n, f] = guardados.pop(); o[n] = f; } }

// --- ServidorConfig en memoria ---
let docs = {};
function encaja(doc, f) {
    for (const [k, v] of Object.entries(f)) {
        if (k === '$or') { if (!v.some((x) => encaja(doc, x))) return false; continue; }
        if (k === '$nor') { if (v.some((x) => encaja(doc, x))) return false; continue; }
        const val = doc[k] ?? null;
        if (v && typeof v === 'object' && !(v instanceof Date)) {
            if ('$ne' in v && val === v.$ne) return false;
            continue;
        }
        if (v === null ? val !== null : val !== v) return false;
    }
    return true;
}
const busca = (f) => Object.values(docs).find((d) => encaja(d, f)) || null;
function montarBD() {
    sustituir(ServidorConfig, 'findOne', (f) => { const d = busca(f); return q(d ? { ...d } : null); });
    sustituir(ServidorConfig, 'exists', (f) => q(busca(f) ? { _id: 'x' } : null));
    sustituir(ServidorConfig, 'findOneAndUpdate', (f, upd, opts = {}) => {
        let d = busca(f);
        if (!d && opts.upsert) { d = { guildId: f.guildId }; docs[f.guildId] = d; }
        if (!d) return q(null);
        const antes = { ...d };
        Object.assign(d, upd.$set || {});
        return q(antes);
    });
    sustituir(ServidorConfig, 'updateOne', (f, upd) => { const d = busca(f); if (d) Object.assign(d, upd.$set || {}); return q({ modifiedCount: d ? 1 : 0 }); });
}

// --- Stripe falso ---
const stripe = billing.getStripe();
let subs; let llamadas; let portal; let facturas; let pagosFactura; let devoluciones; let alertas; let falla;
const noExiste = (que) => { const e = new Error(`No such ${que}`); e.code = 'resource_missing'; e.statusCode = 404; return e; };
function montarStripe() {
    const S = stripe.subscriptions;
    sustituir(S, 'retrieve', async (id) => { if (!subs[id]) throw noExiste('subscription'); return structuredClone(subs[id]); });
    sustituir(S, 'list', async ({ customer }) => {
        if (falla.lista) throw falla.lista;
        if (falla.lenta) await new Promise((r) => setTimeout(r, 120));
        return { data: Object.values(subs).filter((x) => x.customer === customer).map((x) => structuredClone(x)) };
    });
    sustituir(S, 'search', async ({ query }) => {
        const g = /'([^']+)'\s*$/.exec(query)?.[1];
        return { data: Object.values(subs).filter((x) => x.metadata?.guildId === g).map((x) => structuredClone(x)) };
    });
    sustituir(S, 'update', async (id, params) => {
        (llamadas.update ||= []).push({ id, params });
        const s = subs[id];
        if (s.status === 'canceled') throw Object.assign(new Error('No se puede actualizar una cancelada'), { type: 'StripeInvalidRequestError' });
        if (params.metadata) s.metadata = { ...s.metadata, ...params.metadata };
        if (params.cancel_at_period_end !== undefined) s.cancel_at_period_end = params.cancel_at_period_end;
        if (params.items) s.items.data[0].price = { id: params.items[0].price };
        return structuredClone(s);
    });
    sustituir(S, 'cancel', async (id) => {
        (llamadas.cancel ||= []).push(id);
        if (falla.cancelar) throw new Error('Stripe caído');
        subs[id].status = 'canceled';
        return structuredClone(subs[id]);
    });
    sustituir(stripe.invoices, 'list', async ({ subscription }) => ({ data: facturas[subscription] || [] }));
    sustituir(stripe.invoicePayments, 'list', async ({ invoice }) => ({ data: pagosFactura[invoice] || [] }));
    sustituir(stripe.refunds, 'create', async (datos, opciones) => {
        if (falla.devolver) throw new Error('refund rechazado');
        devoluciones.push({ datos, opciones }); return { id: `re_${devoluciones.length}` };
    });
    sustituir(stripe.checkout.sessions, 'create', async (params) => { llamadas.checkout = params; return { url: 'https://checkout.stripe.test/s' }; });
    sustituir(stripe.billingPortal.sessions, 'create', async (params) => {
        llamadas.portal = params;
        if (portal === 'sin-config') throw Object.assign(new Error('No configuration'), { type: 'StripeInvalidRequestError' });
        return { url: 'https://billing.stripe.test/p' };
    });
    sustituir(accesoPanel, 'alertaSeguridad', async (client, guildId, datos) => { alertas.push({ guildId, ...datos }); });
}
function limpiar() {
    docs = {}; subs = {}; llamadas = {}; portal = null; facturas = {}; pagosFactura = {};
    devoluciones = []; alertas = []; falla = {};
}
// Quien pide el cambio de plan (lo pone la ruta): por defecto, quien pagó.
const PAGADOR = { id: 'U1', owner: false, ownerServidor: 'DUENO' };

const nuevaSub = (id, precio, extra = {}) => {
    subs[id] = {
        id, status: 'active', customer: 'cus_1', cancel_at_period_end: false, created: ahoraS() - 40 * 86400,
        items: { data: [{ id: `si_${id}`, quantity: 1, price: { id: precio }, current_period_end: fin }] },
        metadata: { guildId: 'G1', plan: precio.startsWith('price_ag') ? 'agency' : 'pro', compradorId: 'U1' }, ...extra,
    };
    return subs[id];
};
const conPro = (extra = {}) => {
    docs.G1 = {
        guildId: 'G1', esPremium: true, plan: 'pro', premiumHasta: new Date(fin * 1000),
        stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_A', soporteCompradorId: 'U1', ...extra,
    };
    return docs.G1;
};
const dePorVida = (plan = 'pro') => { docs.G1 = { guildId: 'G1', esPremium: true, plan, premiumHasta: null, stripeCustomerId: 'cus_1', stripeSubscriptionId: null }; };

// Evento firmado de verdad con el secreto del webhook (como los manda Stripe) y procesado.
function evento(type, object) {
    const cuerpo = JSON.stringify({ id: `evt_${Math.random().toString(36).slice(2)}`, type, data: { object } });
    const firma = stripe.webhooks.generateTestHeaderString({ payload: cuerpo, secret: process.env.STRIPE_WEBHOOK_SECRET });
    return billing.procesarEvento(billing.construirEvento(Buffer.from(cuerpo), firma), null);
}
const checkout = (extra = {}) => billing.crearSesionCheckout({
    guildId: 'G1', plan: 'agency', intervalo: 'month', precio: 'price_ag_m', compradorId: 'U1',
    clienteExistenteId: 'cus_1', exitoUrl: 'https://x/ok', cancelUrl: 'https://x/no', ...extra,
});
const codigoDe = async (p) => { try { await p; return null; } catch (e) { assert.ok(e instanceof billing.ErrorCobro, e.message); return e.codigo; } };

describe('Cobros', () => {
    before(() => { limpiar(); montarBD(); montarStripe(); });
    after(restaurar);
    beforeEach(limpiar);

    describe('CAL-0008 · una sola suscripción por servidor', () => {
        it('con una suscripción viva, elegir otro plan NO abre otro pago (409 ya_suscrito)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(checkout()), 'ya_suscrito');
            assert.strictEqual(llamadas.checkout, undefined);
        });

        it('la encuentra aunque no esté guardada (otra viva del mismo cliente para este servidor)', async () => {
            conPro({ stripeSubscriptionId: null }); nuevaSub('sub_X', 'price_pro_y');
            assert.strictEqual(await codigoDe(checkout()), 'ya_suscrito');
        });

        it('si la guardada ya no está viva, deja pagar y la olvida', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m', { status: 'canceled' });
            assert.strictEqual(await codigoDe(checkout()), null);
            assert.ok(llamadas.checkout);
            assert.strictEqual(docs.G1.stripeSubscriptionId, null);
        });

        it('pago único: con una suscripción que sigue renovándose se niega (pago_unico); si ya se cancela al final, se deja', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(checkout({ intervalo: 'lifetime', precio: 'price_ag_life' })), 'pago_unico');
            subs.sub_A.cancel_at_period_end = true;
            assert.strictEqual(await codigoDe(checkout({ intervalo: 'lifetime', precio: 'price_ag_life' })), null);
        });

        it('con un plan de por vida no se vende una suscripción ni el mismo pago; sí subir a Agencia para siempre', async () => {
            dePorVida('pro');
            assert.strictEqual(await codigoDe(checkout()), 'de_por_vida');
            assert.strictEqual(await codigoDe(checkout({ plan: 'pro', intervalo: 'lifetime', precio: 'price_pro_life' })), 'de_por_vida');
            assert.strictEqual(await codigoDe(checkout({ intervalo: 'lifetime', precio: 'price_ag_life' })), null);
        });

        it('el plan sale del PRECIO y se pregunta a Stripe cómo está la suscripción AHORA (avisos desordenados)', async () => {
            conPro(); nuevaSub('sub_A', 'price_ag_m');
            // El aviso trae el estado viejo (precio de Pro); Stripe ya dice Agencia.
            const viejo = structuredClone(subs.sub_A); viejo.items.data[0].price = { id: 'price_pro_m' };
            await evento('customer.subscription.updated', viejo);
            assert.strictEqual(docs.G1.plan, 'agency');
        });

        it('los avisos de una suscripción vieja que NO es la del servidor no le cambian el plan (no alterna Pro ↔ Agencia)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m'); nuevaSub('sub_B', 'price_ag_m');
            await evento('customer.subscription.updated', subs.sub_B);
            assert.strictEqual(docs.G1.plan, 'pro');
            assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_A');
            // Antigua (de antes del arreglo): no se cancela ni se devuelve sola; se avisa para revisarla.
            assert.strictEqual(subs.sub_B.status, 'active');
            assert.strictEqual(devoluciones.length, 0);
            assert.ok(alertas.some((a) => /Dos cobros/.test(a.accion[0])));
        });

        it('una repetida RECIENTE (dos pestañas) se cancela, se marca y se devuelve lo cobrado', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            nuevaSub('sub_B', 'price_ag_m', { created: ahoraS() - 60 });
            facturas.sub_B = [{ id: 'in_B1' }];
            pagosFactura.in_B1 = [{ payment: { type: 'payment_intent', payment_intent: 'pi_B1' } }];
            await evento('customer.subscription.created', subs.sub_B);
            assert.strictEqual(subs.sub_B.status, 'canceled');
            assert.strictEqual(subs.sub_B.metadata.sokyoAnulada, '1');
            assert.deepStrictEqual(devoluciones.map((d) => d.datos), [{ payment_intent: 'pi_B1' }]);
            assert.strictEqual(devoluciones[0].opciones.idempotencyKey, 'sokyo-repetida-pi_B1');
            assert.strictEqual(docs.G1.plan, 'pro');
            assert.strictEqual(subs.sub_A.status, 'active');

            // Llega después su checkout: no activa nada y repite la devolución con la MISMA clave (Stripe no devuelve dos veces).
            await evento('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', customer: 'cus_1', subscription: 'sub_B', invoice: 'in_B1', metadata: { guildId: 'G1', plan: 'agency', compradorId: 'U2' } });
            assert.strictEqual(docs.G1.plan, 'pro');
            assert.ok(devoluciones.every((d) => d.opciones.idempotencyKey === 'sokyo-repetida-pi_B1'));
        });

        it('la repetida también se detecta al completarse su checkout (si llega antes que su aviso)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            nuevaSub('sub_B', 'price_ag_m', { created: ahoraS() - 60 });
            pagosFactura.in_B1 = [{ payment: { type: 'payment_intent', payment_intent: 'pi_B1' } }];
            await evento('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', customer: 'cus_1', subscription: 'sub_B', invoice: 'in_B1', metadata: { guildId: 'G1', plan: 'agency' } });
            assert.strictEqual(subs.sub_B.status, 'canceled');
            assert.strictEqual(devoluciones.length, 1);
            assert.strictEqual(docs.G1.plan, 'pro');
        });

        it('si la devolución falla, la repetida queda cancelada igual y se avisa en rojo', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            nuevaSub('sub_B', 'price_ag_m', { created: ahoraS() - 60 });
            pagosFactura.in_B1 = [{ payment: { payment_intent: 'pi_B1' } }];
            falla.devolver = true;
            await evento('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', customer: 'cus_1', subscription: 'sub_B', invoice: 'in_B1', metadata: { guildId: 'G1', plan: 'agency' } });
            assert.strictEqual(subs.sub_B.status, 'canceled');
            assert.ok(alertas.some((a) => a.color === '#ef4444'));
        });

        it('si la guardada ya no está viva, la nueva ocupa su sitio (no se cancela)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m', { status: 'canceled' });
            nuevaSub('sub_B', 'price_ag_m', { created: ahoraS() - 60 });
            await evento('customer.subscription.created', subs.sub_B);
            assert.strictEqual(subs.sub_B.status, 'active');
            assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_B');
            assert.strictEqual(docs.G1.plan, 'agency');
        });

        it('al acabarse la guardada, si le queda OTRA viva (de otro cliente), pasa a esa en vez de bajar a Free', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m', { status: 'canceled' });
            nuevaSub('sub_C', 'price_ag_y', { customer: 'cus_2' });
            await evento('customer.subscription.deleted', subs.sub_A);
            assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_C');
            assert.strictEqual(docs.G1.plan, 'agency');
        });

        it('un servidor sin suscripción guardada acepta la primera y le da el plan de su precio', async () => {
            docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free' };
            nuevaSub('sub_A', 'price_ag_m', { created: ahoraS() - 60 });
            await evento('customer.subscription.created', subs.sub_A);
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.strictEqual(docs.G1.stripeSubscriptionId, 'sub_A');
        });
    });

    describe('CAL-0008 · nada cobra junto a un plan de por vida', () => {
        it('al pagar el de por vida, la suscripción viva deja de renovarse (sin perder lo pagado) y sus avisos ya no tocan el plan', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            await evento('checkout.session.completed', { mode: 'payment', payment_status: 'paid', customer: 'cus_1', metadata: { guildId: 'G1', plan: 'agency' } });
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.strictEqual(docs.G1.premiumHasta, null);
            assert.strictEqual(subs.sub_A.cancel_at_period_end, true);
            assert.strictEqual(subs.sub_A.status, 'active');
            assert.strictEqual(subs.sub_A.metadata.sokyoAnulada, '1');
            // Su aviso, y después su final, no cambian nada.
            await evento('customer.subscription.updated', subs.sub_A);
            subs.sub_A.status = 'canceled';
            await evento('customer.subscription.deleted', subs.sub_A);
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.strictEqual(docs.G1.esPremium, true);
            assert.strictEqual(docs.G1.premiumHasta, null);
        });

        it('si alguien la reactiva en el portal, se vuelve a dejar sin renovar', async () => {
            dePorVida('pro');
            nuevaSub('sub_A', 'price_pro_m', { metadata: { guildId: 'G1', plan: 'pro', sokyoAnulada: '1' } });
            await evento('customer.subscription.updated', subs.sub_A);
            assert.strictEqual(subs.sub_A.cancel_at_period_end, true);
            assert.strictEqual(docs.G1.premiumHasta, null);
        });

        it('una suscripción RECIENTE que se cuela teniendo ya uno de por vida se cancela y se devuelve', async () => {
            dePorVida('pro');
            nuevaSub('sub_B', 'price_pro_m', { created: ahoraS() - 60 });
            pagosFactura.in_B1 = [{ payment: { payment_intent: 'pi_B1' } }];
            await evento('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', customer: 'cus_1', subscription: 'sub_B', invoice: 'in_B1', metadata: { guildId: 'G1', plan: 'pro' } });
            assert.strictEqual(subs.sub_B.status, 'canceled');
            assert.strictEqual(devoluciones.length, 1);
            assert.strictEqual(docs.G1.premiumHasta, null);
        });

        it('una suscripción ANTIGUA junto a uno de por vida deja de renovarse (sin devolver meses)', async () => {
            dePorVida('pro');
            nuevaSub('sub_B', 'price_pro_m');
            await evento('customer.subscription.updated', subs.sub_B);
            assert.strictEqual(subs.sub_B.cancel_at_period_end, true);
            assert.strictEqual(subs.sub_B.status, 'active');
            assert.strictEqual(devoluciones.length, 0);
            assert.strictEqual(docs.G1.premiumHasta, null);
        });
    });

    describe('CAL-0008 · cambiar de plan', () => {
        const cambiar = (extra = {}) => billing.cambiarPlan({ guildId: 'G1', plan: 'agency', intervalo: 'month', retornoUrl: 'https://x/', quien: PAGADOR, ...extra });

        it('abre el portal de Stripe para confirmar el cambio de la suscripción que hay (no crea otra)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            const r = await cambiar();
            assert.strictEqual(r.url, 'https://billing.stripe.test/p');
            const f = llamadas.portal.flow_data;
            assert.strictEqual(f.type, 'subscription_update_confirm');
            assert.deepStrictEqual(f.subscription_update_confirm.items, [{ id: 'si_sub_A', price: 'price_ag_m', quantity: 1 }]);
            assert.strictEqual(llamadas.checkout, undefined);
            assert.strictEqual(llamadas.update, undefined);
        });

        it('sin portal configurado, nada que cobre se hace por la API: subir o cambiar de periodo → portal_sin_cambios', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_y'); portal = 'sin-config';
            assert.strictEqual(await codigoDe(cambiar()), 'portal_sin_cambios'); // subir
            assert.strictEqual(await codigoDe(cambiar({ plan: 'pro', intervalo: 'month' })), 'portal_sin_cambios'); // anual → mensual
            subs.sub_A.items.data[0].price = { id: 'price_ag_y' };
            assert.strictEqual(await codigoDe(cambiar({ plan: 'pro', intervalo: 'month' })), 'portal_sin_cambios'); // bajar y cambiar de periodo
            assert.strictEqual(llamadas.update, undefined);
        });

        it('sin portal, bajar de plan en el MISMO periodo se hace con prorrateo en las próximas facturas', async () => {
            conPro({ plan: 'agency' }); nuevaSub('sub_A', 'price_ag_m'); portal = 'sin-config';
            const r = await cambiar({ plan: 'pro' });
            assert.deepStrictEqual(r, { cambiado: true, plan: 'pro' });
            assert.strictEqual(llamadas.update[0].params.proration_behavior, 'create_prorations');
            assert.strictEqual(docs.G1.plan, 'pro');
        });

        it('solo quien paga, el dueño del servidor o un propietario del bot', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(cambiar({ quien: { id: 'MOD', owner: false, ownerServidor: 'DUENO' } })), 'solo_quien_paga');
            assert.strictEqual(await codigoDe(cambiar({ quien: { id: 'DUENO', owner: false, ownerServidor: 'DUENO' } })), null);
            assert.strictEqual(await codigoDe(cambiar({ quien: { id: 'X', owner: true } })), null);
            assert.strictEqual(billing.puedeCambiarPlan(docs.G1, null), false);
        });

        it('se niega sin suscripción, al mismo plan, a un pago único o si ya se cancela al final', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(cambiar({ plan: 'pro' })), 'mismo_plan');
            assert.strictEqual(await codigoDe(cambiar({ intervalo: 'lifetime' })), 'pago_unico');
            subs.sub_A.cancel_at_period_end = true;
            assert.strictEqual(await codigoDe(cambiar()), 'cancela_al_final');
            subs.sub_A.status = 'canceled';
            assert.strictEqual(await codigoDe(cambiar()), 'sin_suscripcion');
        });

        it('«Mi plan» sabe si paga una suscripción; si Stripe tarda, lo deduce de lo guardado sin fallar', async () => {
            conPro({ stripeSubscriptionId: null }); nuevaSub('sub_X', 'price_pro_m');
            assert.strictEqual(await billing.suscripcionActivaEstado('G1', { ...docs.G1 }), true);
            docs.G2 = { guildId: 'G2', esPremium: true, plan: 'pro', premiumHasta: new Date(fin * 1000), stripeCustomerId: 'cus_9', stripeSubscriptionId: 'sub_Z' };
            falla.lenta = true;
            assert.strictEqual(await billing.suscripcionActivaEstado('G2', { ...docs.G2 }, { ms: 20 }), true);
            falla.lenta = false; falla.lista = new Error('Stripe caído');
            docs.G3 = { guildId: 'G3', plan: 'free', stripeCustomerId: 'cus_8' };
            assert.strictEqual(await billing.suscripcionActivaEstado('G3', { ...docs.G3 }), false);
        });
    });

    describe('2.6.5 · revisión de cobros', () => {
        it('de por vida pagado a la vez que una mensual de hoy: la mensual se cancela y se devuelve', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m', { created: ahoraS() - 600 });
            facturas.sub_A = [{ id: 'in_1', payment_intent: 'pi_1' }];
            await evento('checkout.session.completed', { mode: 'payment', payment_status: 'paid', customer: 'cus_1', metadata: { guildId: 'G1', plan: 'pro' } });
            assert.strictEqual(subs.sub_A.status, 'canceled');
            assert.strictEqual(devoluciones.length, 1);
            assert.strictEqual(docs.G1.premiumHasta, null);
        });

        it('si no se puede cancelar la repetida, no se devuelve nada y el aviso falla (Stripe lo reintenta)', async () => {
            nuevaSub('sub_B', 'price_pro_m', { created: ahoraS() - 600 });
            facturas.sub_B = [{ id: 'in_2', payment_intent: 'pi_2' }];
            falla.cancelar = true;
            await assert.rejects(billing.devolverRepetida('G1', 'sub_B', {}));
            assert.strictEqual(devoluciones.length, 0);
        });

        it('días negativos al dar un plan a mano: error, sin tocar nada', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(billing.darPlanAMano('G1', { plan: 'pro', dias: -30 })), 'dias_invalidos');
            assert.strictEqual(subs.sub_A.cancel_at_period_end, false);
            assert.strictEqual(docs.G1.premiumHasta.getTime(), fin * 1000);
        });

        it('dar días a mano deja el servidor sin suscripción guardada (su aviso tardío ya no los borra)', async () => {
            docs.G1 = { guildId: 'G1', esPremium: false, plan: 'free', premiumHasta: null, stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_X' };
            await billing.darPlanAMano('G1', { plan: 'pro', dias: 30 });
            assert.strictEqual(docs.G1.stripeSubscriptionId, null);
            await evento('customer.subscription.deleted', { id: 'sub_X', status: 'canceled', customer: 'cus_1', metadata: { guildId: 'G1' } });
            assert.strictEqual(docs.G1.plan, 'pro');
        });
    });

    describe('CAL-0027 · quitar o dar un plan a mano', () => {
        it('quitar sin confirmar: no toca nada y avisa (409)', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(billing.quitarPlanAMano('G1')), 'suscripcion_stripe');
            assert.strictEqual(docs.G1.plan, 'pro');
            assert.strictEqual(subs.sub_A.status, 'active');
        });

        it('quitar confirmando: la cancela ya en Stripe y quita el plan; sus avisos ya no lo devuelven', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.deepStrictEqual(await billing.quitarPlanAMano('G1', null, { cancelarStripe: true }), { ok: true });
            assert.strictEqual(subs.sub_A.status, 'canceled');
            assert.strictEqual(docs.G1.plan, 'free');
            await evento('customer.subscription.updated', subs.sub_A);
            await evento('customer.subscription.deleted', subs.sub_A);
            assert.strictEqual(docs.G1.plan, 'free');
        });

        it('si Stripe no deja cancelarla, el plan se queda como estaba', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m'); falla.cancelar = true;
            assert.strictEqual(await codigoDe(billing.quitarPlanAMano('G1', null, { cancelarStripe: true })), 'cancelar_fallo');
            assert.strictEqual(docs.G1.plan, 'pro');
        });

        it('si Stripe no responde, se quita igual y lo avisa; sin suscripción viva, sin preguntar', async () => {
            conPro(); falla.lista = new Error('Stripe caído');
            // La lista de suscripciones del cliente falla: aviso.
            assert.deepStrictEqual(await billing.quitarPlanAMano('G1'), { aviso: 'stripe_sin_respuesta' });
            assert.strictEqual(docs.G1.plan, 'free');
            limpiar(); docs.G1 = { guildId: 'G1', esPremium: true, plan: 'pro', premiumHasta: null };
            assert.deepStrictEqual(await billing.quitarPlanAMano('G1'), { ok: true });
            assert.strictEqual(docs.G1.plan, 'free');
        });

        it('dar uno de por vida: la suscripción deja de renovarse y su renovación ya no lo pisa', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.deepStrictEqual(await billing.darPlanAMano('G1', { plan: 'agency', dias: 0 }), { aviso: 'renovacion_cancelada' });
            assert.strictEqual(subs.sub_A.cancel_at_period_end, true);
            assert.strictEqual(docs.G1.premiumHasta, null);
            assert.strictEqual(docs.G1.stripeSubscriptionId, null);
            await evento('customer.subscription.updated', subs.sub_A);
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.strictEqual(docs.G1.premiumHasta, null);
        });

        it('dar días con una suscripción viva pide confirmar; confirmando, la cancela ya y su final no quita los días', async () => {
            conPro(); nuevaSub('sub_A', 'price_pro_m');
            assert.strictEqual(await codigoDe(billing.darPlanAMano('G1', { plan: 'agency', dias: 10 })), 'suscripcion_stripe_dias');
            assert.strictEqual(docs.G1.plan, 'pro');
            await billing.darPlanAMano('G1', { plan: 'agency', dias: 10 }, null, { cancelarStripe: true });
            assert.strictEqual(subs.sub_A.status, 'canceled');
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.ok(docs.G1.premiumHasta.getTime() > Date.now() + 9 * DIA);
            await evento('customer.subscription.deleted', subs.sub_A);
            assert.strictEqual(docs.G1.plan, 'agency');
            assert.strictEqual(docs.G1.esPremium, true);
        });

        it('todos los avisos de cobro tienen su traducción al inglés', () => {
            for (const texto of Object.values(billing.MENSAJES_COBRO)) assert.ok(EN[texto], `Falta en erroresApi: ${texto}`);
        });
    });
});

describe('CAL-0009 · referidos sin trampas', () => {
    const idDeHace = (dias) => String(SnowflakeUtil.generate({ timestamp: Date.now() - dias * DIA }));
    const viejo = () => idDeHace(400);
    const nuevo = () => idDeHace(2);

    it('el dueño del servidor nuevo necesita una cuenta de 30+ días', () => {
        const base = {
            codigoDoc: { referidorId: 'R1', codigo: 'ABC' },
            member: { id: 'M1', permissions: { has: () => true } },
            yaCanjeado: false,
        };
        const guild = (ownerId) => ({ id: 'G9', ownerId, joinedTimestamp: Date.now() - DIA });
        assert.strictEqual(referidos.errorCanje({ ...base, guild: guild(nuevo()) }), 'cuenta_nueva');
        assert.strictEqual(referidos.errorCanje({ ...base, guild: guild(viejo()) }), null);
    });

    it('solo cuentan personas (no bots) con cuentas de 30+ días', () => {
        const miembros = [
            { user: { id: viejo(), bot: false } },
            { user: { id: viejo(), bot: true } },
            { user: { id: nuevo(), bot: false } },
            { user: { id: viejo(), bot: false, createdTimestamp: Date.now() - 5 * DIA } },
            { user: { id: viejo(), bot: false } },
        ];
        assert.strictEqual(referidos.contarValidos(miembros), 2);
    });

    describe('al resolver', () => {
        let canjes; let codigos; let oro;
        before(() => {
            sustituir(Referido, 'find', () => q(canjes.filter((c) => c.estado === 'pendiente')));
            sustituir(Referido, 'countDocuments', (f) => q(canjes.filter((c) => c.estado === 'premiado' && c.referidorId === f.referidorId && (!f.premio || f.premio.test(c.premio || ''))).length));
            sustituir(Referido, 'findOneAndUpdate', (f, upd) => {
                const c = canjes.find((x) => x._id === f._id && x.estado === f.estado);
                if (c) Object.assign(c, upd.$set);
                return q(c || null);
            });
            sustituir(Referido, 'updateOne', (f, upd) => {
                const c = canjes.find((x) => x._id === f._id && (!f.estado || x.estado === f.estado));
                if (c) Object.assign(c, upd.$set);
                return q({});
            });
            sustituir(Referido, 'findOne', (f) => q(codigos.find((x) => x.codigo === f.codigo) || null));
            sustituir(economia, 'en', (guildId) => ({ darOro: async (userId, n) => { oro.push({ guildId, userId, n }); } }));
        });
        after(restaurar);
        beforeEach(() => {
            limpiar(); montarBD();
            canjes = [{ _id: 'c1', tipo: 'canje', codigo: 'ABC', referidorId: 'R1', guildId: 'G9', estado: 'pendiente', fecha: new Date(Date.now() - 8 * DIA) }];
            codigos = [{ tipo: 'codigo', codigo: 'ABC', referidorId: 'R1', destinoGuildId: 'D1' }];
            oro = [];
        });
        const cliente = (miembros, ownerId = viejo()) => {
            const cache = new Map(miembros.map((m, i) => [String(i), m]));
            const guild = { id: 'G9', name: 'Nuevo', ownerId, memberCount: miembros.length, members: { cache, fetch: async () => cache } };
            const destino = { id: 'D1', name: 'Mío' };
            return {
                guilds: { cache: new Map([['G9', guild], ['D1', destino]]) },
                users: { fetch: async () => null }, // sin privados en la prueba
            };
        };
        const personas = (n) => Array.from({ length: n }, () => ({ user: { id: viejo(), bot: false } }));
        const bots = (n) => Array.from({ length: n }, () => ({ user: { id: viejo(), bot: true } }));

        it('Sokyo + 9 bots + 1 persona NO da premio (los bots no cuentan)', async () => {
            await referidos.barrerReferidos(cliente([...bots(10), ...personas(1)]), { forzar: true });
            assert.strictEqual(canjes[0].estado, 'pendiente');
            assert.strictEqual(oro.length, 0);
            assert.strictEqual(docs.D1, undefined);
        });

        it('si el dueño tiene una cuenta nueva, se anula', async () => {
            await referidos.barrerReferidos(cliente(personas(12), nuevo()), { forzar: true });
            assert.strictEqual(canjes[0].estado, 'anulado');
        });

        it('con 10 personas de verdad, días de Premium al servidor elegido', async () => {
            await referidos.barrerReferidos(cliente(personas(10)), { forzar: true });
            assert.strictEqual(canjes[0].estado, 'premiado');
            assert.match(canjes[0].premio, /^7 días Premium/);
            assert.strictEqual(docs.D1.plan, 'pro');
            assert.ok(docs.D1.premiumHasta.getTime() > Date.now() + 6 * DIA);
        });

        it('a partir del 2.º premio de Premium del mes, oro en vez de Premium', async () => {
            canjes.push(
                { _id: 'p1', tipo: 'canje', referidorId: 'R1', estado: 'premiado', premio: '7 días Premium en Mío', resueltoEn: new Date() },
                { _id: 'p2', tipo: 'canje', referidorId: 'R1', estado: 'premiado', premio: '7 días Premium en Mío', resueltoEn: new Date() },
            );
            await referidos.barrerReferidos(cliente(personas(10)), { forzar: true });
            assert.strictEqual(canjes[0].estado, 'premiado');
            assert.deepStrictEqual(oro, [{ guildId: 'G9', userId: 'R1', n: referidos.ORO_EN_VEZ }]);
            assert.strictEqual(docs.D1, undefined);
        });
    });
});
