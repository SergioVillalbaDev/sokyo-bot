// 🤝 «Invita y gana Pro» (2.7.0): tu código de referidos en el panel, con los pasos en corto y un botón para copiarlo.
// Antes solo existía con /referidos en Discord y casi nadie lo encontraba.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gift, Copy, Check } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

export default function InvitaYGana() {
  const { t } = useTranslation();
  const [d, setD] = useState(null);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    let vivo = true;
    apiFetch('/api/referidos/mio').then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo) setD(j); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  if (!d || !d.codigo) return null;
  const copiar = () => {
    navigator.clipboard?.writeText(d.codigo).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); }).catch(() => {});
  };
  return (
    <section className="rounded-3xl border border-brand/40 bg-card p-5 shadow-soft" aria-labelledby="invita-titulo">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h3 id="invita-titulo" className="flex items-center gap-2 font-bold text-fg"><Gift size={18} className="text-brand" /> {t('dashboard.invita.titulo', { dias: d.diasPremium })}</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>{t('dashboard.invita.paso1')}</li>
            <li>{t('dashboard.invita.paso2', { dias: d.diasCanje })}</li>
            <li>{t('dashboard.invita.paso3', { dias: d.diasEspera, min: d.miembrosMin, premio: d.diasPremium })}</li>
          </ol>
          {(d.pendientes > 0 || d.premiados > 0) && (
            <p className="mt-2 text-xs font-semibold text-fg">{t('dashboard.invita.estado', { pend: d.pendientes, ok: d.premiados })}</p>
          )}
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:min-w-44">
          <span className="text-xs font-semibold text-muted">{t('dashboard.invita.tuCodigo')}</span>
          <button type="button" onClick={copiar} className="sk-foco flex items-center justify-center gap-2 rounded-2xl border border-line bg-bg px-4 py-2.5 font-mono text-lg font-bold tracking-widest text-fg transition-colors hover:border-brand" aria-label={t('dashboard.invita.copiar')}>
            {d.codigo} {copiado ? <Check size={16} className="text-success" /> : <Copy size={16} className="text-muted" />}
          </button>
          <span className="text-center text-[11px] text-muted" aria-live="polite">{copiado ? t('dashboard.invita.copiado') : t('dashboard.invita.copiar')}</span>
        </div>
      </div>
    </section>
  );
}
