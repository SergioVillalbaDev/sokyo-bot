// «Lo que te quita de encima»: la escena de los arcos. Un arco oscuro entra por
// la izquierda con tres cuadros de cristal encima (los tres bloques del menú del
// panel, con cuántas secciones tiene cada uno: sale de navConfig) y un arco
// blanco con rayas a la derecha. Debajo, el panel de verdad en una pantalla y en
// un móvil, y una tarjeta blanca con lo esencial. Luego las funciones en lista y
// el índice del menú (Mapa.jsx). Al asomar, los cuadros bajan uno tras otro.
// Textos vía i18n (landing.features).
import { useTranslation } from 'react-i18next';
import { ArrowRight, Inbox, Users, SlidersHorizontal } from 'lucide-react';
import { APK_URL, APK_MB } from '../../lib/appMovil';
import { URL_CUENTA } from '../../lib/landingConfig';
import { navSections } from '../dashboard/navConfig';
import { captura, capturaMovil } from './capturas';
import { EnlacePanel, Monitor, Movil } from './Marcos';
import { seccionesDe, useEscenaViva } from './utiles';
import Mapa from './Mapa';

// De abajo a la izquierda hacia arriba a la derecha, siguiendo el arco.
const ICONOS = { diario: Inbox, comunidad: Users, admin: SlidersHorizontal };

// Funciones de la lista (la de la app lleva el enlace de descarga; Mi cuenta ya va en la tarjeta).
const PUNTOS = [
  { id: 'tickets' },
  { id: 'moderacion' },
  { id: 'entrada' },
  { id: 'staff' },
  { id: 'cuenta' },
  { id: 'movil', enlace: APK_URL, descarga: true },
];

export default function Funciones({ onEnterDashboard }) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const mb = APK_MB.toLocaleString(lng?.startsWith('en') ? 'en' : 'es');
  const escena = useEscenaViva();

  return (
    <section id="features" className="sl-diferido pt-24 lg:pt-32">
      <div className="sl-caja grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-12">
        <div className="lg:col-span-7">
          <p className="sl-rotulo">{t('landing.features.eyebrow')}</p>
          <h2 className="sl-titular mt-4 text-[clamp(2.1rem,4.6vw,3.6rem)]">{t('landing.features.title')}</h2>
        </div>
        <p className="sl-texto max-w-md lg:col-span-5 lg:pb-2">{t('landing.features.subtitle')}</p>
      </div>

      <div ref={escena} className="sl-escenario sl-escena-viva mt-12 lg:mt-16">
        <div className="sl-arco" aria-hidden="true" />
        <div className="sl-arco-blanco" aria-hidden="true" />

        {/* Los tres bloques del menú del panel, en cristal. */}
        <ul className="sl-vidrios sl-caja" aria-label={t('landing.features.blocks')}>
          {navSections.map((sec) => {
            const Icono = ICONOS[sec.id] || Inbox;
            const n = seccionesDe(sec);
            return (
              <li key={sec.id} className="sl-vidrio-sitio">
                <span className="sl-vidrio-etiqueta">{t(`landing.map.sections.${sec.id}`)}</span>
                <div className="sl-vidrio">
                  <Icono size={22} strokeWidth={1.4} aria-hidden="true" />
                  <p className="sl-vidrio-n">{n}<small>{t('landing.features.count', { count: n })}</small></p>
                </div>
              </li>
            );
          })}
        </ul>

        {/* El panel de verdad y la tarjeta blanca. */}
        <div className="sl-caja relative grid gap-10 pb-20 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pb-28">
          <div className="sl-aparece lg:col-span-7">
            <div className="sl-aparatos">
              <Monitor imagen={captura(lng, 'inicio')} sizes="(min-width: 1024px) 640px, 80vw" alt={t('landing.hero.alt')} />
              <Movil imagen={capturaMovil(lng, 'cuenta')} sizes="(min-width: 1024px) 170px, 24vw" alt={t('landing.hero.altPhone')} />
            </div>
          </div>
          <div id="mi-cuenta" className="sl-aparece sl-papel scroll-mt-28 p-7 sm:p-9 lg:col-span-5 lg:p-10">
            <p className="sl-rotulo">{t('landing.features.card.kicker')}</p>
            <h3 className="sl-titular mt-4 text-[26px] leading-[1.15] sm:text-[30px]">{t('landing.features.card.title')}</h3>
            <p className="sl-texto mt-4 text-[15px]">{t('landing.features.card.text')}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-btn sl-btn-chico">{t('landing.nav.panelBtn')}</EnlacePanel>
              <a href={URL_CUENTA} className="sl-enlace text-[14px] font-semibold">{t('landing.features.items.cuenta.link')}</a>
            </div>
          </div>
        </div>
      </div>

      {/* Las funciones, en lista con filetes. */}
      <div className="sl-caja pt-4">
        <span id="app" className="relative -top-28 block h-0" aria-hidden="true" />
        <ul className="sl-funciones">
          {PUNTOS.map((p, i) => {
            const x = t(`landing.features.items.${p.id}`, { returnObjects: true, mb }) || {};
            return (
              <li key={p.id}>
                <p className="flex items-baseline gap-3">
                  <span className="sl-mono sl-gris">{String(i + 1).padStart(2, '0')}</span>
                  <span className="sl-titular text-[19px] leading-tight">{x.title}</span>
                </p>
                <p className="sl-texto mt-2 pl-8 text-[15px]">{x.desc}</p>
                {x.detail && <p className="sl-mono sl-gris mt-2 pl-8">{x.detail}</p>}
                {p.enlace && x.link && (
                  <a href={p.enlace} {...(p.descarga ? { download: true } : {})} className="sl-enlace ml-8 mt-3 inline-flex items-center gap-1 text-[14px] font-semibold">
                    {x.link} <ArrowRight size={14} />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <Mapa />
    </section>
  );
}
