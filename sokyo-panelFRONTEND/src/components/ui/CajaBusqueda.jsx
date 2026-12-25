// Caja de búsqueda común de las listas del panel (2.8.2): lupa, «×» para vaciar y Escape para borrar.
// <CajaBusqueda valor={q} onCambio={setQ} texto={t('…')} />. Para filtrar: coincide() de lib/busqueda.js.
import { Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function CajaBusqueda({ valor, onCambio, texto, className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search" value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={texto} aria-label={texto}
        onKeyDown={(e) => { if (e.key === 'Escape' && valor) { e.stopPropagation(); onCambio(''); } }}
        className="w-full rounded-xl border border-line bg-bg py-2.5 pl-9 pr-9 text-sm text-fg outline-none focus:border-brand [&::-webkit-search-cancel-button]:hidden"
      />
      {valor && (
        <button type="button" onClick={() => onCambio('')} aria-label={t('dashboard.buscar.vaciar')} title={t('dashboard.buscar.vaciar')}
          className="sk-foco absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-fg">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
