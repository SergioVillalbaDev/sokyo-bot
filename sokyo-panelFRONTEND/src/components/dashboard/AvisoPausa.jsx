// «En pausa» (2.7.27): la sección es de una función que los propietarios del bot han puesto en pausa en todo
// Sokyo (utils/funciones.js). La sección se sigue viendo con todo lo guardado; solo se avisa de que ahora no
// funciona en Discord y de que guardar cambios espera a que vuelva. Se mira al abrir y cada minuto.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PauseCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';

const CADA_MS = 60 * 1000;

export default function AvisoPausa({ tab, guildId }) {
  const { t, i18n } = useTranslation();
  const [pausadas, setPausadas] = useState([]);

  useEffect(() => {
    if (!guildId) return undefined;
    let vivo = true;
    const leer = () => apiFetch(`/api/funciones/pausadas?guildId=${encodeURIComponent(guildId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d && Array.isArray(d.pausadas)) setPausadas(d.pausadas); })
      .catch(() => {});
    leer();
    const id = setInterval(leer, CADA_MS);
    return () => { vivo = false; clearInterval(id); };
  }, [guildId]);

  const aqui = pausadas.filter((p) => (p.tabs || []).includes(tab));
  if (!aqui.length) return null;
  const en = String(i18n.language || '').startsWith('en');
  const nombres = aqui.map((p) => `${p.emoji} ${en ? p.en : p.es}`).join(' · ');
  const motivo = aqui.map((p) => p.motivo).filter(Boolean)[0];

  return (
    <div role="status" data-aviso-pausa className="sk-aparece mb-5 flex items-start gap-3 rounded-2xl border border-warning/50 bg-warning/10 px-4 py-3.5">
      <PauseCircle size={22} className="mt-0.5 shrink-0 text-warning" />
      <div className="min-w-0">
        <p className="text-sm font-bold text-fg">{t('dashboard.pausa.titulo', { n: nombres })}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{t('dashboard.pausa.desc')}</p>
        {motivo && <p className="mt-1 text-xs text-muted"><span className="font-semibold text-fg">{t('dashboard.pausa.motivo')}</span> {motivo}</p>}
      </div>
    </div>
  );
}
