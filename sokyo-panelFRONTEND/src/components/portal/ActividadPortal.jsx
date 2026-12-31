// «Actividad» de «Mi cuenta» (2.9.28): la gráfica de tus mensajes de los últimos 14 días y tu nivel en
// cada servidor. Antes iba fija en el inicio del móvil; ahora es un widget opcional del perfil (se
// añade con «Widgets») y se ve en el visor o, en el móvil, como pantalla propia (#actividad).
import { useTranslation } from 'react-i18next';
import { Activity, AlertTriangle, TrendingUp, TrendingDown, Sparkles, Server, Trophy, MessageSquare, UserPlus } from 'lucide-react';
import { Tarjeta, TituloVista } from './glass';
import GraficaActividad from './GraficaActividad';
import { fmtNum } from './portalUtils';
import { useCompacto } from './compacto';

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

function Servidores({ servidores = [], idioma, compacto }) {
  const { t } = useTranslation();
  return (
    <Tarjeta className={compacto ? 'p-4' : 'p-5 sm:p-6'}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-fg"><Server size={18} className="text-brand" /> {t('portal.home.serversTitle')}</h2>
      <p className="text-xs text-muted">{t('portal.home.serversSub')}</p>
      {servidores.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{t('portal.home.serversEmpty')}</p>
      ) : (
        <ul className={compacto ? 'mt-4 grid grid-cols-1 gap-2.5' : 'mt-4 grid grid-cols-1 gap-2.5 lg:grid-cols-2'}>
          {servidores.map((s) => {
            const pct = s.xpNecesaria ? Math.min(100, Math.round((s.xpActual / s.xpNecesaria) * 100)) : 0;
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-[rgb(var(--gx-tinta)/.03)] p-3">
                {s.icono
                  ? <img src={s.icono} alt="" width="40" height="40" className="h-10 w-10 shrink-0 rounded-xl object-cover" loading="lazy" />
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

// `resumen`: el de /api/portal/resumen (actividad y servidores). Mientras llega, un hueco que late;
// si falla (`error`), el aviso con «Reintentar».
export default function ActividadPortal({ resumen, error, onReintentar }) {
  const { t, i18n } = useTranslation();
  const compacto = useCompacto();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const act = resumen?.actividad || {};

  return (
    <div>
      <TituloVista icono={Activity} color="#8b5cf6" titulo={t('portal.home.activityTitle')} subtitulo={t('portal.home.activitySub')} />
      {!resumen && error ? (
        <Tarjeta className="flex flex-col items-center gap-3 p-8 text-center">
          <AlertTriangle size={24} className="text-danger" />
          <p className="text-sm text-fg">{error}</p>
          {onReintentar && <button type="button" onClick={onReintentar} className="gx-btn">{t('portal.login.retry')}</button>}
        </Tarjeta>
      ) : !resumen ? <div className="gx-card h-[340px] animate-pulse" aria-busy="true" /> : (
        <div className={compacto ? 'flex flex-col gap-4' : 'flex flex-col gap-5'}>
          <Tarjeta brillo className={compacto ? 'p-4' : 'p-5 sm:p-6'}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-extrabold tracking-tight text-fg">{fmtNum(act.semana, idioma)}</span>
                <span className="text-sm text-muted">{t('portal.home.thisWeek', { count: act.semana || 0 })}</span>
              </div>
              <Cambio valor={act.cambio} />
            </div>
            <div className="mt-2">
              {(act.serie || []).some((d) => d.mensajes > 0)
                ? <GraficaActividad serie={act.serie} />
                : (
                  <div className="flex h-[190px] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line px-3 text-center">
                    <MessageSquare size={22} className="text-muted" />
                    <p className="text-sm font-semibold text-fg">{t('portal.home.noActivityTitle')}</p>
                    <p className="max-w-xs text-xs text-muted">{t('portal.home.noActivityDesc')}</p>
                  </div>
                )}
            </div>
          </Tarjeta>
          <Servidores servidores={resumen.servidores} idioma={idioma} compacto={compacto} />
        </div>
      )}
    </div>
  );
}
