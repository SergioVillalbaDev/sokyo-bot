// «Lo que te quita de encima»: lo que hace Sokyo por quien lleva el servidor,
// como lista con números grandes en oro (nada de tarjetas), y debajo el índice real
// del menú del panel (Mapa.jsx). Textos vía i18n (landing.features).
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { APK_URL, APK_MB } from '../../lib/appMovil';
import { URL_CUENTA } from '../../lib/landingConfig';
import Mapa from './Mapa';

// id: ancla para enlaces antiguos (#mi-cuenta, #app). enlace: el que va bajo el texto.
const PUNTOS = [
  { id: 'tickets' },
  { id: 'moderacion' },
  { id: 'entrada' },
  { id: 'staff' },
  { id: 'cuenta', ancla: 'mi-cuenta', enlace: URL_CUENTA },
  { id: 'movil', ancla: 'app', enlace: APK_URL, descarga: true },
];

export default function Funciones() {
  const { t, i18n } = useTranslation();
  const mb = APK_MB.toLocaleString(i18n.language?.startsWith('en') ? 'en' : 'es');
  return (
    <section id="features" className="sl-diferido sl-seccion sl-banda-2">
      <div className="sl-caja grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-28">
            <p className="sl-indice sl-mono"><i className="sl-rombo text-[10px]" /><b>02</b> {t('landing.features.eyebrow')}</p>
            <h2 className="sl-titular mt-5 text-[clamp(2rem,4vw,3.1rem)]">{t('landing.features.title')}</h2>
            <p className="sl-texto mt-5 max-w-sm">{t('landing.features.subtitle')}</p>
          </div>
        </div>

        <ol className="sl-lista lg:col-span-8">
          {PUNTOS.map((p, i) => {
            const x = t(`landing.features.items.${p.id}`, { returnObjects: true, mb }) || {};
            return (
              <li key={p.id} id={p.ancla} className="grid scroll-mt-24 gap-4 py-8 sm:grid-cols-[4.5rem_1fr] sm:gap-6 lg:py-10">
                <span className="sl-num">{String(i + 1).padStart(2, '0')}</span>
                <div className="grid gap-3 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-10">
                  <h3 className="sl-titular text-[21px] leading-[1.2]">{x.title}</h3>
                  <div>
                    <p className="sl-texto text-[16px]">{x.desc}</p>
                    {x.detail && <p className="sl-mono sl-hielo mt-3">{x.detail}</p>}
                    {p.enlace && x.link && (
                      <a href={p.enlace} {...(p.descarga ? { download: true } : {})} className="sl-enlace mt-3 inline-flex items-center gap-1 text-[15px] font-semibold">
                        {x.link} <ArrowRight size={14} />
                      </a>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <Mapa />
    </section>
  );
}
