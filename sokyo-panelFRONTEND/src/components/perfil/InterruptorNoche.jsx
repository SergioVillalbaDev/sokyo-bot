// Interruptor de modo día / modo noche del perfil (maqueta de la propietaria): en reposo es un
// punto verde; al pasar el ratón, con el foco o al tocarlo se despliega en un interruptor con su
// bolita. Solo se anima transform y opacity (quieto con «reducir movimiento», en perfil.css).
import { useTranslation } from 'react-i18next';
import { Moon, Sun } from 'lucide-react';

export default function InterruptorNoche({ noche, onCambiar }) {
  const { t } = useTranslation();
  return (
    <button
      type="button" role="switch" aria-checked={noche} onClick={() => onCambiar(!noche)}
      className="pf-noche-boton pf-foco" aria-label={t('perfil.noche')} title={t('perfil.noche')} data-sin-minimo
    >
      <span className="pf-noche-punto" aria-hidden="true" />
      <span className="pf-noche-pista" aria-hidden="true">
        <span className="pf-noche-bola">{noche ? <Moon size={11} /> : <Sun size={11} />}</span>
      </span>
    </button>
  );
}
