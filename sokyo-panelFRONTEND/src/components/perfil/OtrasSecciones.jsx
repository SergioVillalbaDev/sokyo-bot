// Atajos a las secciones de «Mi cuenta» que no están entre tus widgets (2.9.27). Desde que no hay
// barra de abajo, los widgets son la puerta a todo: si quitas alguno, su sección sigue aquí.
import { useTranslation } from 'react-i18next';
import { WIDGETS } from './perfilDatos';

const SECCIONES = ['tarjeta', 'tienda', 'tickets', 'cartas', 'musica', 'ajustes', 'actividad'];

export default function OtrasSecciones({ widgets = [], onAbrir, className = '' }) {
  const { t } = useTranslation();
  const faltan = SECCIONES.filter((id) => !widgets.includes(id));
  if (!faltan.length || !onAbrir) return null;
  return (
    <nav aria-label={t('perfil.widgets.otras')} className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-[12.5px] font-semibold text-[#6b6390]">{t('perfil.widgets.otras')}</span>
      {faltan.map((id) => (
        <button key={id} type="button" onClick={() => onAbrir(id)} className="lp-btn lp-btn-claro lp-btn-chico">{t(WIDGETS[id].clave)}</button>
      ))}
    </nav>
  );
}
