// Interruptor día / noche de la landing (bola verde con el sol que rueda hasta la luna). Lo usan la
// barra de la landing y, desde 2.9.25, «Mi cuenta» (/cuenta, el perfil y su ventanita del panel).
// El estado sale de `noche` (aria-checked), no solo de .lp-noche: así vale fuera de la landing.
import { useTranslation } from 'react-i18next';
import { Sun, Moon } from 'lucide-react';
import '../../landing.css';

export default function InterruptorNoche({ noche, onCambiar, className = '' }) {
  const { t } = useTranslation();
  return (
    <button
      type="button" role="switch" aria-checked={noche} aria-label={t('landing.nav.night')} title={t('landing.nav.night')}
      onClick={() => onCambiar(!noche)} className={`lp-interruptor ${className}`}
    >
      <span className="lp-interruptor-bola">{noche ? <Moon size={14} strokeWidth={2.5} /> : <Sun size={14} strokeWidth={2.5} />}</span>
    </button>
  );
}
