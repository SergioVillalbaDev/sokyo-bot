// «De un vistazo» (2.6.0): arriba de cada sección, todas sus partes en fichas con su estado
// (lib/bloques.js las recoge de los <Plegable> de la vista). Pulsar una la abre y baja hasta ella.
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { suscribirBloques, fotoBloques } from '../../lib/bloques';

const PUNTO = { on: 'bg-success', aviso: 'bg-warn', off: 'bg-muted/40' };

export default function DeUnVistazo() {
  const { t } = useTranslation();
  const lista = useSyncExternalStore(suscribirBloques, fotoBloques, fotoBloques);
  if (lista.length < 3) return null;
  const ir = (b) => { b.abrir?.(); requestAnimationFrame(() => b.el?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  return (
    <nav aria-label={t('dashboard.vistazo.titulo')} className="mb-5 rounded-3xl border border-line bg-card p-3 shadow-soft sm:p-4">
      <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wide text-muted">{t('dashboard.vistazo.titulo')}</p>
      {/* CAL-0131: más hueco entre columnas para que el punto de estado no quede pegado a la ficha de al lado */}
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((b) => (
          <li key={b.id}>
            <button type="button" onClick={() => ir(b)} title={t('dashboard.vistazo.ir')}
              className="sk-foco flex w-full items-center gap-2.5 rounded-2xl border border-line/60 bg-bg/40 px-2.5 py-2 text-left transition-colors hover:border-line hover:bg-elevated">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-elevated text-base" aria-hidden>{b.Icono ? <b.Icono size={16} className="text-brand" /> : b.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-fg">{b.titulo}</span>
                {b.resumen && <span className="block truncate text-xs text-muted">{b.resumen}</span>}
              </span>
              {b.estado && <span role="img" className={`mr-1 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[b.estado] || PUNTO.off}`} aria-label={t(`dashboard.vistazo.${b.estado}`)} />}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
