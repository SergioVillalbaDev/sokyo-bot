// Bajo un botón que sale gris («Crear», «Lanzar»…): qué falta para poder pulsarlo (2.8.2).
// <QueFalta campos={[[!nombre, t('…name')], [!canalId, t('…channel')]]} />
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';

export default function QueFalta({ campos = [], className = '' }) {
  const { t } = useTranslation();
  const faltan = campos.filter(([falta]) => falta).map(([, nombre]) => nombre);
  if (!faltan.length) return null;
  return (
    <p data-que-falta className={`flex w-full items-start gap-1.5 text-xs text-muted ${className}`}>
      <Info size={13} className="mt-0.5 shrink-0" />
      <span>{t('dashboard.queFalta', { lista: faltan.join(', ') })}</span>
    </p>
  );
}
