// Índice del panel: los tres bloques del menú con sus grupos y secciones, en
// texto, como el índice de un libro. La estructura sale de navConfig (la misma
// del menú, así no se queda desfasada); los nombres, de landing.map (iguales
// que los del menú).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { navSections, navGroups } from '../dashboard/navConfig';

const GRUPOS = Object.fromEntries(navGroups.filter((g) => !g.owner).map((g) => [g.id, g]));
const MAYOR = navSections.reduce((a, b) => (b.groups.length > a.groups.length ? b : a));
// En el móvil, en el orden del menú (la columna de la izquierda es «contents»).
const ORDEN = ['order-1', 'order-2', 'order-3'];

// Un bloque del menú (Día a día, Tu comunidad, Administración) con sus grupos.
function Bloque({ sec, ancho = false }) {
  const { t } = useTranslation();
  return (
    <div className={`sl-filete pt-4 ${ORDEN[navSections.indexOf(sec)] || ''} lg:order-none ${ancho ? 'lg:col-span-2' : ''}`}>
      <p className="sl-mono sl-hielo uppercase tracking-[.12em]">{t(`landing.map.sections.${sec.id}`)}</p>
      <div className={ancho ? 'sm:columns-2 sm:gap-10' : ''}>
        {sec.groups.filter((id) => GRUPOS[id]).map((id) => (
          <div key={id} className="break-inside-avoid pt-5">
            <p className="text-[15px] font-semibold">{t(`landing.map.groups.${id}`)}</p>
            <ul className="sl-gris mt-1 text-[14px] leading-[1.75]">
              {GRUPOS[id].items.filter((it) => !it.soloOwner).map((it) => (
                <li key={it.tab}>
                  {t(`landing.map.items.${it.tab}`)}
                  {it.premium && <span className="sl-mono ml-1.5 text-[10px] text-[var(--oro)]">PRO</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Mapa() {
  const { t } = useTranslation();
  // El índice va plegado (en móvil y en escritorio) tras un solo botón, para que la página no parezca acabar aquí.
  const [abierto, setAbierto] = useState(false);
  const total = Object.values(GRUPOS).reduce((n, g) => n + g.items.filter((it) => !it.soloOwner).length, 0);
  return (
    <div id="mapa" className="sl-caja scroll-mt-24 pt-10 lg:pt-14">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-controls="mapa-indice"
        className="sl-btn sl-btn-borde sl-btn-chico">
        {t(abierto ? 'landing.map.hide' : 'landing.map.show', { n: total })}
        <ChevronDown size={16} className={`sl-mapa-flecha ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div id="mapa-indice" hidden={!abierto} className="sl-mapa-panel">
        <div className="grid gap-6 pt-12 lg:grid-cols-12">
          <h3 className="sl-titular text-[26px] leading-tight lg:col-span-4">{t('landing.map.title')}</h3>
          <p className="sl-texto lg:col-span-6 lg:col-start-5">{t('landing.map.subtitle')}</p>
        </div>
        {/* El bloque con más grupos ocupa dos columnas (con sus grupos en dos
            columnas de texto); los otros dos, apilados en la primera. */}
        <div className="mt-10 grid gap-x-10 gap-y-10 lg:grid-cols-3">
          <div className="contents lg:flex lg:flex-col lg:gap-10">
            {navSections.filter((sec) => sec !== MAYOR).map((sec) => <Bloque key={sec.id} sec={sec} />)}
          </div>
          <Bloque sec={MAYOR} ancho />
        </div>
      </div>
    </div>
  );
}
