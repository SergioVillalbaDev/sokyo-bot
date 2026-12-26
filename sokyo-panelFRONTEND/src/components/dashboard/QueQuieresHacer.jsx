// «¿Qué quieres hacer?» (2.7.7): lo primero que ve el admin en Inicio. Ocho objetivos con palabras de la calle; cada
// tarjeta lleva directo a sus 2-3 secciones de arranque y «Ver todo» deja el menú lateral solo con lo de ese objetivo
// (evento `sokyo:objetivo`, lo escucha Sidebar.jsx). Las secciones a las que no se tiene acceso no salen.
import { useTranslation } from 'react-i18next';
import { ChevronRight, ListFilter } from 'lucide-react';
import { OBJETIVOS, ubicacion, itemVisible } from './navConfig';

const elegirObjetivoMenu = (id) => window.dispatchEvent(new CustomEvent('sokyo:objetivo', { detail: id }));

export default function QueQuieresHacer({ permisos, irA, onAbrirMenu }) {
  const { t } = useTranslation();
  const visibles = (tabs) => tabs.filter((tab) => { const u = ubicacion(tab); return u && itemVisible(u.item, permisos); });
  const objetivos = Object.entries(OBJETIVOS)
    .map(([id, o]) => ({ id, ...o, inicio: visibles(o.destacados), total: visibles(o.tabs).length }))
    .filter((o) => o.inicio.length > 0);
  if (!objetivos.length) return null;

  const verTodo = (id) => {
    elegirObjetivoMenu(id);
    if (window.innerWidth < 1024) onAbrirMenu?.();
  };

  return (
    <section data-tour="objetivos" aria-labelledby="sk-objetivos-tit" className="rounded-3xl border border-line bg-card p-4 shadow-soft sm:p-5">
      <h2 id="sk-objetivos-tit" className="text-lg font-extrabold text-fg">🎯 {t('dashboard.objetivos.titulo')}</h2>
      <p className="mt-0.5 hidden text-sm text-muted sm:block">{t('dashboard.objetivos.sub')}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        {objetivos.map((o) => {
          const Icono = ubicacion(o.inicio[0])?.item.icon;
          return (
            <div key={o.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-bg/40 p-3 transition-colors sm:p-3.5 hover:border-brand/40"
              style={{ boxShadow: `inset 3px 0 0 ${o.color}` }}>
              <button type="button" onClick={() => irA(o.inicio[0])} className="sk-foco group flex items-start gap-3 rounded-xl text-left">
                <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-xl sm:grid" style={{ background: `${o.color}22` }} aria-hidden>{o.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[14px] font-extrabold leading-tight text-fg sm:text-base">
                    <span className="shrink-0 sm:hidden" aria-hidden>{o.emoji}</span>
                    <span className="min-w-0">{t(`dashboard.objetivos.${o.id}`)}</span>
                    <ChevronRight size={15} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                  {/* 2.9.5: en el móvil, solo el título (las 8 tarjetas abiertas hacían Inicio larguísimo). */}
                  <span className="mt-0.5 hidden text-[13px] leading-snug text-muted sm:block">{t(`dashboard.objetivos.desc.${o.id}`)}</span>
                </span>
              </button>
              <div className="mt-3 hidden flex-wrap gap-1.5 sm:flex">
                {o.inicio.map((tab, i) => {
                  const I = i === 0 ? Icono : ubicacion(tab)?.item.icon;
                  return (
                    <button key={tab} type="button" onClick={() => irA(tab)}
                      className="sk-foco inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12px] font-bold text-fg hover:border-brand/60">
                      {I && <I size={13} className="shrink-0" style={{ color: o.color }} aria-hidden />}
                      <span className="truncate">{t(`dashboard.nav.items.${tab}`)}</span>
                    </button>
                  );
                })}
                {o.total > o.inicio.length && (
                  <button type="button" onClick={() => verTodo(o.id)} title={t('dashboard.objetivos.sub')}
                    className="sk-foco inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-bold text-muted hover:text-fg">
                    <ListFilter size={13} aria-hidden /> {t('dashboard.objetivos.verTodo')} ({o.total})
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
