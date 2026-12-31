// Inicio de "Mi cuenta". En el PC (2.9.25) es el perfil a lo ancho, con el visor de widgets
// (components/perfil/PerfilAncho.jsx): todo lo demás se abre desde ahí o desde la barra de abajo.
// En el móvil, el perfil estrecho (2.9.24) y, debajo, la actividad, tus servidores y los tickets.
import { useTranslation } from 'react-i18next';
import {
  Ticket as TicketIcon, TrendingUp, TrendingDown, Sparkles, Server, Trophy, MessageSquare, UserPlus, ChevronRight, Zap,
} from 'lucide-react';
import { Tarjeta, Vacio } from './glass';
import PerfilCompleto from '../perfil/PerfilCompleto';
import { WIDGETS } from '../perfil/perfilDatos';
import GraficaActividad from './GraficaActividad';
import { fmtNum } from './portalUtils';
import usePc from '../perfil/usePc';

// `visor`: lo que necesitan las pantallas del visor del PC (ver components/perfil/VisorWidget.jsx).
export default function InicioPortal({ resumen, usuario, error, onReintentar, irA, onDaily, nuevas, onCambiarServidor, portalFetch, avisar, visor }) {
  const { t, i18n } = useTranslation();
  const pc = usePc();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const act = resumen?.actividad || {};
  const vistaDe = (id) => WIDGETS[id]?.vista || id;

  if (pc) {
    return (
      <div className="gx-sube">
        {usuario && portalFetch ? (
          <>
            <PerfilCompleto
              ancho portalFetch={portalFetch} resumen={resumen} avisar={avisar} avisos={{ tickets: nuevas }} onDaily={onDaily} onElegirServidor={onCambiarServidor}
              ctx={{ ...visor, portalFetch, usuario, avisar, resumen, onCambiarServidor }} onGrande={(id) => irA(vistaDe(id))}
            />
            {!resumen && error && (
              <p className="mt-3 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
                {error} <button onClick={onReintentar} className="gx-btn px-3 py-1.5">{t('portal.login.retry')}</button>
              </p>
            )}
          </>
        ) : <div className="gx-card h-[640px] animate-pulse" aria-busy="true" />}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* 2.9.24: el perfil (la maqueta de la propietaria) es el inicio de «Mi cuenta» */}
      <div className="gx-sube mx-auto w-full max-w-[480px] lg:col-span-5 lg:max-w-none xl:col-span-4">
        {usuario && portalFetch
          ? <PerfilCompleto portalFetch={portalFetch} resumen={resumen} avisar={avisar} avisos={{ tickets: nuevas }} onDaily={onDaily} onElegirServidor={onCambiarServidor} onWidget={(id) => irA(vistaDe(id))} />
          : <div className="gx-card h-[520px] animate-pulse" aria-busy="true" />}
      </div>

      <div className="flex min-w-0 flex-col gap-5 lg:col-span-7 xl:col-span-8">
        {!resumen ? (
          error ? (
            <Vacio icono={Zap} titulo={t('portal.home.errorTitle')} texto={error}>
              <button onClick={onReintentar} className="gx-btn mt-3">{t('portal.login.retry')}</button>
            </Vacio>
          ) : <div className="gx-card h-[340px] animate-pulse" aria-busy="true" />
        ) : (
          <>
            <Tarjeta brillo className="gx-sube p-5 sm:p-6" style={{ animationDelay: '.06s' }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-fg">{t('portal.home.activityTitle')}</h2>
                  <p className="text-xs text-muted">{t('portal.home.activitySub')}</p>
                </div>
                <Cambio valor={act.cambio} />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold tracking-tight text-fg">{fmtNum(act.semana, idioma)}</span>
                <span className="text-sm text-muted">{t('portal.home.thisWeek', { count: act.semana || 0 })}</span>
              </div>
              <div className="mt-2">
                {(act.serie || []).some((d) => d.mensajes > 0)
                  ? <GraficaActividad serie={act.serie} />
                  : (
                    <div className="flex h-[190px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line text-center">
                      <MessageSquare size={22} className="text-muted" />
                      <p className="text-sm font-semibold text-fg">{t('portal.home.noActivityTitle')}</p>
                      <p className="max-w-xs text-xs text-muted">{t('portal.home.noActivityDesc')}</p>
                    </div>
                  )}
              </div>
            </Tarjeta>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <Servidores servidores={resumen.servidores} idioma={idioma} className="gx-sube" />
              <Extras resumen={resumen} idioma={idioma} irA={irA} nuevas={nuevas} className="gx-sube" />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Subida o bajada de esta semana frente a la anterior.
function Cambio({ valor }) {
  const { t } = useTranslation();
  if (valor == null) return <span className="gx-chip"><Sparkles size={12} className="text-brand" /> {t('portal.home.newChip')}</span>;
  const sube = valor >= 0;
  const Icono = sube ? TrendingUp : TrendingDown;
  return (
    <span className="gx-chip text-sm" style={{ color: sube ? 'var(--success)' : 'var(--danger)', borderColor: sube ? 'rgba(74,222,128,.35)' : 'rgba(251,113,133,.35)' }}>
      <Icono size={14} /> {sube ? '+' : ''}{valor}%
    </span>
  );
}

function Servidores({ servidores = [], idioma, className = '' }) {
  const { t } = useTranslation();
  return (
    <Tarjeta className={`p-5 sm:p-6 ${className}`} style={{ animationDelay: '.26s' }}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-fg"><Server size={18} className="text-brand" /> {t('portal.home.serversTitle')}</h2>
      <p className="text-xs text-muted">{t('portal.home.serversSub')}</p>
      {servidores.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{t('portal.home.serversEmpty')}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2.5">
          {servidores.map((s) => {
            const pct = s.xpNecesaria ? Math.min(100, Math.round((s.xpActual / s.xpNecesaria) * 100)) : 0;
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-[rgb(var(--gx-tinta)/.03)] p-3">
                {s.icono
                  ? <img src={s.icono} alt="" width="40" height="40" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                  : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgb(var(--gx-tinta)/.1)] text-sm font-bold text-fg">{(s.nombre || '?').slice(0, 2).toUpperCase()}</span>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-fg">{s.nombre}</span>
                    {s.niveles && <span className="gx-chip shrink-0">{t('portal.home.levelShort', { n: s.nivel })}</span>}
                  </div>
                  {s.niveles ? (
                    <>
                      <div className="gx-barra mt-2" title={`${fmtNum(s.xpActual, idioma)} / ${fmtNum(s.xpNecesaria, idioma)} XP`}><span style={{ width: `${pct}%` }} /></div>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                        {s.puesto && <span className="flex items-center gap-1"><Trophy size={11} /> #{fmtNum(s.puesto, idioma)}</span>}
                        <span className="flex items-center gap-1"><MessageSquare size={11} /> {fmtNum(s.mensajes, idioma)}</span>
                        {s.invitaciones != null && <span className="flex items-center gap-1"><UserPlus size={11} /> {fmtNum(s.invitaciones, idioma)}</span>}
                        <span>{fmtNum(s.xpActual, idioma)} / {fmtNum(s.xpNecesaria, idioma)} XP</span>
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted">
                      <span className="flex items-center gap-1"><MessageSquare size={11} /> {fmtNum(s.mensajes, idioma)}</span>
                      {s.invitaciones != null && <span className="flex items-center gap-1"><UserPlus size={11} /> {fmtNum(s.invitaciones, idioma)}</span>}
                      <span>{t('portal.home.levelsOff')}</span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}

// Columna lateral: oro de este servidor y tickets abiertos.
function Extras({ resumen, idioma, irA, className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`flex flex-col gap-4 ${className}`} style={{ animationDelay: '.3s' }}>
      <Tarjeta className="p-5">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t('portal.home.walletTitle')}</h2>
        <div className="mt-2 flex items-center gap-3">
          <span className="gx-orbe h-11 w-11 text-lg" style={{ '--orbe': '#f59e0b' }}>🪙</span>
          <div>
            <div className="text-2xl font-extrabold text-fg">{fmtNum(resumen.oro, idioma)}</div>
            <div className="text-xs text-muted">{t('portal.home.goldHere')}</div>
          </div>
        </div>
        <button onClick={() => irA('tienda')} className="gx-btn mt-3 w-full">{t('portal.home.openBag')}</button>
      </Tarjeta>

      <Tarjeta className="p-5">
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t('portal.home.openTickets')}</h2>
        {resumen.tickets.recientes.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t('portal.home.noOpenTickets')}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {resumen.tickets.recientes.slice(0, 4).map((tk) => (
              <li key={tk.canalId}>
                <button onClick={() => irA('tickets', tk.canalId)} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[rgb(var(--gx-tinta)/.06)]">
                  <TicketIcon size={15} className="shrink-0 text-blue-300" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{tk.titulo}</span>
                    {tk.servidor && <span className="block truncate text-[11px] text-muted">{tk.servidor}</span>}
                  </span>
                  <ChevronRight size={15} className="shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
