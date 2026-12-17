// Mi Plan — superficie de venta dentro del panel: muestra el plan actual y deja
// subir a Pro / Agencia (Stripe Checkout) o gestionar la suscripción (Portal).
// 2.6.3 (CAL-0008): con una suscripción ya pagada, elegir otro plan NO abre otro pago (se cobrarían
// dos): cambia el de la suscripción que hay (POST /api/billing/cambiar-plan), con confirmación antes.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown, Check, Sparkles, ExternalLink, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { getStaffSession, apiFetch } from '../../../lib/api';
import i18nPanel from '../../../i18n';
import InvitaYGana from './InvitaYGana';

// Precios de ESCAPARATE (deben coincidir con los precios que crees en Stripe).
const PRECIO = {
  free: { month: '0€', year: '0€' },
  pro: { month: '7€', year: '70€' },
  agency: { month: '25€', year: '250€' },
};

// Agencia ya no se vende (no tenía nada propio): solo se enseña a quien ya la tiene o se la dio el propietario.
const ORDEN_VENTA = [
  { id: 'free', destacado: false },
  { id: 'pro', destacado: true },
];
const ORDEN_CON_AGENCIA = [...ORDEN_VENTA, { id: 'agency', destacado: false }];
const RANGO = { free: 0, pro: 1, agency: 2 };

// Tarjeta de un plan. A nivel de módulo por la regla react-hooks (v7).
function TierCard({ id, destacado, t, intervalo, planActual, dePorVida, pagosActivos, cargando, onAccion }) {
  const tier = t(`dashboard.planes_v.tiers.${id}`, { returnObjects: true });
  const esActual = planActual === id;
  const precio = id === 'free' ? '0€' : PRECIO[id][intervalo];
  const periodo = id === 'free'
    ? t('dashboard.planes_v.forever')
    : intervalo === 'year' ? t('dashboard.planes_v.perYear') : t('dashboard.planes_v.perMonth');

  // Subir o bajar según el plan que se tiene (antes, en Agencia, la tarjeta de Pro decía «Subir ahora»).
  let etiquetaBtn = t('dashboard.planes_v.cta.choose');
  if (esActual) etiquetaBtn = t('dashboard.planes_v.cta.current');
  else if (RANGO[id] > RANGO[planActual]) etiquetaBtn = t('dashboard.planes_v.cta.upgradeTo', { name: tier.name });
  else if (RANGO[id] < RANGO[planActual]) etiquetaBtn = t('dashboard.planes_v.cta.downgradeTo', { name: tier.name });

  // Free no se «compra» (se cancela en el portal) y con un plan de por vida no hace falta una suscripción.
  const deshabilitado = !planActual || id === 'free' || esActual || dePorVida || !pagosActivos || cargando;

  return (
    <div className={`relative flex flex-col rounded-3xl border p-6 ${destacado ? 'border-brand/50 bg-card shadow-soft' : 'border-line bg-card/60'}`}>
      {destacado && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-bold text-on-brand shadow-lg">
            <Sparkles size={13} /> {t('dashboard.planes_v.recommended')}
          </span>
        </div>
      )}
      <h3 className="text-lg font-bold text-fg">{tier.name}</h3>
      <p className="mt-1 text-sm text-muted">{tier.desc}</p>
      <div className="mt-5 flex items-baseline gap-1">
        <span className="text-4xl font-extrabold tracking-tight text-fg">{precio}</span>
        <span className="text-sm text-muted">{periodo}</span>
      </div>

      <ul className="mt-6 flex flex-1 flex-col gap-2.5">
        {tier.features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-fg/90">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${destacado ? 'bg-gradient-brand text-on-brand' : 'bg-elevated text-brand'}`}>
              <Check size={13} strokeWidth={3} />
            </span>
            {f}
          </li>
        ))}
      </ul>

      <button
        type="button"
        disabled={deshabilitado}
        onClick={() => onAccion(id, intervalo)}
        className={`mt-6 flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold transition-opacity ${
          destacado ? 'bg-gradient-brand text-on-brand' : 'border border-line bg-elevated text-fg'
        } hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {cargando && <Loader2 size={16} className="animate-spin" />}
        {etiquetaBtn}
      </button>
    </div>
  );
}

export default function PlanesView({ dash }) {
  const { t } = useTranslation();
  const { billing, abrirPortalPago, ownerCambiarPlan, cargarEstadoBilling, servidores, guildId } = dash;

  const [intervalo, setIntervalo] = useState('month'); // 'month' | 'year'
  const [cargandoId, setCargandoId] = useState(''); // qué botón está en marcha
  const [error, setError] = useState('');

  // Control SOLO para los dueños del bot (OWNER_IDS): conceder Pro/Agencia a mano.
  const esOwner = !!getStaffSession()?.owner;
  const [ownerCargando, setOwnerCargando] = useState('');
  const [ownerMsg, setOwnerMsg] = useState(null);
  // CAL-0095: el plan del servidor sale del estado de cobros (el que vale ahora); mientras carga, «…» (no «Free»).
  const planServidor = billing ? ((billing.esPremium && billing.plan) || 'free') : null;
  const nombreServidor = servidores?.find((s) => s.id === guildId)?.nombre || guildId || t('dashboard.planes_v.thisServer');

  // CAL-0027: quitar el plan con una suscripción viva en Stripe pide confirmar que se cancele allí también (409
  // `suscripcion_stripe`); dar uno de por vida hace que la suscripción deje de renovarse (`aviso`).
  const [ownerStripe, setOwnerStripe] = useState(false); // pide confirmar cancelar también en Stripe
  const ownerAccion = async (plan, cancelarStripe = false) => {
    setOwnerCargando(plan);
    setOwnerMsg(null);
    const r = await ownerCambiarPlan(plan, { cancelarStripe });
    setOwnerCargando('');
    if (r.codigo === 'suscripcion_stripe') { setOwnerStripe(true); return; }
    setOwnerStripe(false);
    if (r.ok) await cargarEstadoBilling();
    setOwnerMsg(!r.ok ? { tipo: 'err', texto: r.error || t('dashboard.ownersubs_v.stripe.error') }
      : r.aviso === 'stripe_sin_respuesta' ? { tipo: 'err', texto: t('dashboard.ownersubs_v.stripe.sinRespuesta') }
        : r.aviso === 'renovacion_cancelada' ? { tipo: 'ok', texto: t('dashboard.ownersubs_v.stripe.renovacionCancelada') }
          : { tipo: 'ok', texto: t('dashboard.planes_v.owner.hecho', { plan: t(`dashboard.planes_v.tiers.${plan}.name`), server: nombreServidor }) });
    setTimeout(() => setOwnerMsg(null), r.aviso ? 12000 : 4000);
  };

  // Aviso de vuelta del pago (?pago=ok | ?pago=cancelado).
  const [aviso] = useState(() => new URLSearchParams(window.location.search).get('pago') || '');

  // El plan que vale AHORA (uno caducado ya es Free). Sin respuesta aún = null: no se dice «Free» a un servidor Pro.
  const planActual = billing ? ((billing.esPremium && billing.plan) || 'free') : null;
  const pagosActivos = !!(billing && billing.pagosActivos);
  const tieneSuscripcion = !!(billing && billing.tieneSuscripcion);
  const dePorVida = !!planActual && planActual !== 'free' && !(billing && billing.premiumHasta);
  // ¿Paga ya una suscripción? (la API lo dice en `suscripcionActiva`; si aún no, se deduce: cliente de Stripe y
  // plan con fecha). Entonces elegir otro plan cambia esa suscripción en vez de abrir otro pago.
  const suscripcionActiva = billing && billing.suscripcionActiva !== undefined
    ? !!billing.suscripcionActiva
    : tieneSuscripcion && !!planActual && planActual !== 'free' && !dePorVida;
  const [confirmar, setConfirmar] = useState(null); // { id, intervalo } del cambio que se está confirmando
  const [hecho, setHecho] = useState('');

  const fecha = billing && billing.premiumHasta
    ? new Date(billing.premiumHasta).toLocaleDateString(i18nPanel.language)
    : null;

  // Abre la página de pago de Stripe. Si la API dice que el servidor YA paga una suscripción (`ya_suscrito`,
  // aunque el panel no lo supiera), se pasa al cambio de plan en vez de quedarse sin salida.
  const pagar = async (id, iv, { desdeCambio = false } = {}) => {
    setCargandoId(id);
    try {
      const res = await apiFetch('/api/billing/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, plan: id, intervalo: iv }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.url) { window.location.href = data.url; return; }
      setCargandoId('');
      if (data.codigo === 'ya_suscrito' && !desdeCambio) { setConfirmar({ id, intervalo: iv }); return; }
      setError(data.error || t('dashboard.planes_v.error'));
    } catch {
      setCargandoId('');
      setError(t('dashboard.planes_v.error'));
    }
  };

  const accion = async (id) => {
    setError('');
    setHecho('');
    if (suscripcionActiva) { setConfirmar({ id, intervalo }); return; }
    await pagar(id, intervalo);
  };

  // Cambia el plan de la suscripción que ya hay (sin crear otra).
  const cambiarPlan = async () => {
    if (!confirmar) return;
    const { id, intervalo: iv } = confirmar;
    setError('');
    setCargandoId(id);
    try {
      const res = await apiFetch('/api/billing/cambiar-plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, plan: id, intervalo: iv }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.url) { window.location.href = data.url; return; } // página de Stripe para confirmar el cambio
      setConfirmar(null);
      setCargandoId('');
      if (res.ok && data.cambiado) { setHecho(t('dashboard.planes_v.cambio.hecho')); await cargarEstadoBilling(); return; }
      if (res.ok && data.pendiente) { setError(t('dashboard.planes_v.cambio.pendiente')); await cargarEstadoBilling(); return; }
      if (data.codigo === 'sin_suscripcion') { await pagar(id, iv, { desdeCambio: true }); return; } // ya no tiene: pago nuevo
      setError(data.error || t('dashboard.planes_v.cambio.error'));
    } catch {
      setConfirmar(null);
      setCargandoId('');
      setError(t('dashboard.planes_v.cambio.error'));
    }
  };

  const gestionar = async () => {
    setError('');
    setCargandoId('portal');
    const r = await abrirPortalPago();
    if (r && r.error) { setError(r.error); setCargandoId(''); }
  };

  return (
    <div className="space-y-6">
      {/* Avisos de retorno del pago */}
      {aviso === 'ok' && (
        <div className="flex items-center gap-2 rounded-2xl border border-success/40 bg-success/10 px-4 py-3 text-sm font-semibold text-success">
          {t('dashboard.planes_v.payOk')}
        </div>
      )}
      {aviso === 'cambio' && (
        <div className="flex items-center gap-2 rounded-2xl border border-line bg-elevated px-4 py-3 text-sm font-semibold text-fg">
          {t('dashboard.planes_v.cambio.vuelta')}
        </div>
      )}
      {hecho && (
        <div className="flex items-center gap-2 rounded-2xl border border-success/40 bg-success/10 px-4 py-3 text-sm font-semibold text-success">
          {hecho}
        </div>
      )}
      {aviso === 'cancelado' && (
        <div className="flex items-center gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm font-semibold text-warning">
          {t('dashboard.planes_v.payCancel')}
        </div>
      )}

      {/* Cabecera: plan actual */}
      <div data-help="planes-actual" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-card p-5 shadow-soft">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-brand text-on-brand">
            <Crown size={22} />
          </span>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">{t('dashboard.planes_v.currentPlan')}</p>
            <p className="text-lg font-bold text-fg">{planActual ? t(`dashboard.planes_v.tiers.${planActual}.name`) : '…'}</p>
            {billing && billing.iaActiva && billing.iaCuota != null && (
              <p className="mt-0.5 text-xs text-muted">{t('dashboard.planes_v.aiQuota', { usos: billing.iaUsos || 0, cuota: billing.iaCuota })}</p>
            )}
          </div>
        </div>
        {planActual && planActual !== 'free' && (
          <p className="text-sm text-muted">
            {!fecha ? t('dashboard.planes_v.lifetime')
              : billing.cancelaAlFinal ? t('dashboard.planes_v.cancels', { date: fecha })
                : t('dashboard.planes_v.renews', { date: fecha })}
          </p>
        )}
      </div>

      {/* Panel del PROPIETARIO (OWNER_IDS): activar Pro/Agencia a mano en este servidor.
          Solo visible para los dueños del bot; el backend lo refuerza con 403. */}
      {esOwner && (
        <div className="rounded-3xl border border-brand/40 bg-card p-5 shadow-soft">
          <div className="mb-1 flex items-center gap-2 font-bold text-fg">
            <ShieldCheck size={18} className="text-brand" /> {t('dashboard.planes_v.owner.titulo')}
          </div>
          <p className="mb-3 text-sm text-muted">
            {t('dashboard.planes_v.owner.desc', { server: nombreServidor })}{' '}
            {t('dashboard.planes_v.owner.actual')} <strong>{planServidor ? t(`dashboard.planes_v.tiers.${planServidor}.name`) : '…'}</strong>.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => ownerAccion('pro')} disabled={!!ownerCargando}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:opacity-90 disabled:opacity-50">
              {ownerCargando === 'pro' ? <Loader2 size={15} className="animate-spin" /> : <Crown size={15} />} {t('dashboard.planes_v.owner.pro')}
            </button>
            <button onClick={() => ownerAccion('agency')} disabled={!!ownerCargando}
              className="flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-fg hover:bg-elevated disabled:opacity-50">
              {ownerCargando === 'agency' ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {t('dashboard.planes_v.owner.agency')}
            </button>
            <button onClick={() => ownerAccion('free')} disabled={!!ownerCargando}
              className="flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50">
              {t('dashboard.planes_v.owner.quitar')}
            </button>
            {ownerMsg && (
              <span className={`text-sm font-semibold ${ownerMsg.tipo === 'ok' ? 'text-green-400' : 'text-red-400'}`}>{ownerMsg.texto}</span>
            )}
          </div>
          {ownerStripe && (
            <div role="alert" className="mt-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-fg">
              <p className="flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0 text-warning" /> {t('dashboard.ownersubs_v.stripe.aviso')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => ownerAccion('free', true)} disabled={!!ownerCargando}
                  className="flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50">
                  {ownerCargando === 'free' && <Loader2 size={15} className="animate-spin" />} {t('dashboard.ownersubs_v.stripe.cancelar')}
                </button>
                <button type="button" onClick={() => setOwnerStripe(false)}
                  className="rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-fg hover:bg-elevated">
                  {t('dashboard.ownersubs_v.stripe.no')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="text-sm text-muted">{t('dashboard.planes_v.intro')}</p>
      <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-fg"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" /> <span>{t('dashboard.planes_v.promesa')}</span></div>

      {/* Conmutador mensual / anual */}
      <div data-help="planes-intervalo" className="flex items-center justify-center gap-1 rounded-2xl border border-line bg-elevated p-1 w-fit mx-auto">
        {['month', 'year'].map((iv) => (
          <button
            key={iv}
            type="button"
            onClick={() => setIntervalo(iv)}
            aria-pressed={intervalo === iv}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              intervalo === iv ? 'bg-gradient-brand text-on-brand' : 'text-muted hover:text-fg'
            }`}
          >
            {t(`dashboard.planes_v.billing.${iv}`)}
            {iv === 'year' && (
              <span className="rounded-full bg-success/20 px-2 py-0.5 text-[10px] font-bold text-success">
                {t('dashboard.planes_v.billing.saveBadge')}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tarjetas de los planes */}
      <div data-help="planes-tarjetas" className={`mx-auto grid gap-5 ${planActual === 'agency' ? 'md:grid-cols-3' : 'max-w-4xl md:grid-cols-2'}`}>
        {(planActual === 'agency' ? ORDEN_CON_AGENCIA : ORDEN_VENTA).map((o) => (
          <TierCard
            key={o.id}
            id={o.id}
            destacado={o.destacado}
            t={t}
            intervalo={intervalo}
            planActual={planActual}
            dePorVida={dePorVida}
            pagosActivos={pagosActivos}
            cargando={cargandoId === o.id}
            onAccion={accion}
          />
        ))}
      </div>

      {/* Confirmar el cambio de plan de una suscripción que ya se paga */}
      {confirmar && (
        <div role="alertdialog" aria-labelledby="planes-cambio-titulo" ref={(el) => el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })} className="rounded-3xl border border-brand/40 bg-card p-5 shadow-soft">
          <h3 id="planes-cambio-titulo" className="font-bold text-fg">{t('dashboard.planes_v.cambio.titulo')}</h3>
          <p className="mt-2 text-sm text-fg/90">
            {t('dashboard.planes_v.cambio.texto', {
              de: t(`dashboard.planes_v.tiers.${planActual}.name`),
              a: t(`dashboard.planes_v.tiers.${confirmar.id}.name`),
              precio: PRECIO[confirmar.id][confirmar.intervalo],
              periodo: confirmar.intervalo === 'year' ? t('dashboard.planes_v.perYear') : t('dashboard.planes_v.perMonth'),
            })}
          </p>
          <p className="mt-1 text-xs text-muted">
            {RANGO[confirmar.id] > RANGO[planActual] ? t('dashboard.planes_v.cambio.subir')
              : RANGO[confirmar.id] < RANGO[planActual] ? `${t('dashboard.planes_v.cambio.bajar')} ${t('dashboard.planes_v.cambio.periodo')}`
                : t('dashboard.planes_v.cambio.periodo')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={cambiarPlan} disabled={!!cargandoId}
              className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:opacity-90 disabled:opacity-50">
              {cargandoId && <Loader2 size={16} className="animate-spin" />} {t('dashboard.planes_v.cambio.confirmar')}
            </button>
            <button type="button" onClick={() => setConfirmar(null)} disabled={!!cargandoId}
              className="rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg hover:bg-elevated disabled:opacity-50">
              {t('dashboard.planes_v.cambio.cancelar')}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
          <AlertCircle size={16} /> {error}
        </p>
      )}

      {/* Pagos no configurados todavía */}
      {billing && !pagosActivos && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-muted" />
          <p className="text-xs text-muted">{t('dashboard.planes_v.notConfigured')}</p>
        </div>
      )}

      <InvitaYGana />

      {/* Gestionar suscripción (si ya hay cliente en Stripe) */}
      {tieneSuscripcion && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-card p-5 shadow-soft">
          <div>
            <h3 className="font-bold text-fg">{t('dashboard.planes_v.manageTitle')}</h3>
            <p className="mt-1 text-xs text-muted">{t('dashboard.planes_v.manageDesc')}</p>
          </div>
          <button
            type="button"
            disabled={cargandoId === 'portal'}
            onClick={gestionar}
            className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:opacity-50"
          >
            {cargandoId === 'portal' ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
            {t('dashboard.planes_v.manageBtn')}
          </button>
        </div>
      )}
    </div>
  );
}
