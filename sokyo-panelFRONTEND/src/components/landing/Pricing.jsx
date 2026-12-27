// Precios: el título y las dos cosas que más se preguntan (los juegos y
// cancelar) a la izquierda; los dos planes a la derecha, Free en blanco y Pro en
// carbón, a distinta altura.
// Textos vía i18n (landing.pricing).
import { useTranslation } from 'react-i18next';
import { inviteUrl } from '../../lib/landingConfig';

const PLANES = ['free', 'pro'];

export default function Pricing() {
  const { t } = useTranslation();
  const planes = t('landing.pricing.tiers', { returnObjects: true }) || {};
  const notas = t('landing.pricing.notes', { returnObjects: true });

  return (
    <section id="pricing" className="sl-diferido sl-seccion">
      <div className="sl-caja grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4">
          <p className="sl-rotulo">{t('landing.pricing.eyebrow')}</p>
          <h2 className="sl-titular mt-4 text-[clamp(2.1rem,4.2vw,3.2rem)]">{t('landing.pricing.title')}</h2>
          <p className="sl-texto mt-5 max-w-sm">{t('landing.pricing.subtitle')}</p>
          <ul className="sl-rayas mt-10 hidden gap-4 text-[14px] lg:grid">
            {(Array.isArray(notas) ? notas : []).map((n) => <li key={n} className="sl-texto">{n}</li>)}
          </ul>
        </div>

        <div className="grid gap-6 md:grid-cols-2 md:items-start lg:col-span-8">
          {PLANES.map((id) => {
            const p = planes[id] || { features: [] };
            const pro = id === 'pro';
            return (
              <div key={id} className={`sl-plan flex flex-col p-7 sm:p-9 ${pro ? 'sl-plan-pro md:-mt-6 md:mb-6' : 'md:mt-6'}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="sl-titular text-[26px]">{p.name}</h3>
                  {p.tag && <span className="sl-etiqueta sl-mono">{p.tag}</span>}
                </div>
                <p className="sl-texto mt-2 text-[15px]">{p.desc}</p>
                <p className="mt-8 flex items-baseline gap-2">
                  <span className="sl-precio text-[56px]">{p.price}</span>
                  <span className="sl-gris text-[15px]">{p.period}</span>
                </p>
                <p className="sl-mono sl-gris mt-2 min-h-[1.2em]">{p.yearly}</p>
                <ul className="sl-rayas mt-8 grid flex-1 content-start gap-3 text-[15px]">
                  {(p.features || []).map((f) => <li key={f}>{f}</li>)}
                </ul>
                <a href={inviteUrl} target="_blank" rel="noreferrer" className={`sl-btn mt-10 w-full ${pro ? 'sl-btn-claro' : ''}`}>{p.cta}</a>
              </div>
            );
          })}
        </div>

        <ul className="sl-rayas grid gap-4 text-[15px] lg:hidden">
          {(Array.isArray(notas) ? notas : []).map((n) => <li key={n} className="sl-texto">{n}</li>)}
        </ul>
      </div>
    </section>
  );
}
