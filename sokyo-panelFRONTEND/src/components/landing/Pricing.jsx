// Precios: los dos planes uno al lado del otro, Free en noche y Pro en hielo.
// Debajo, las dos cosas que más se preguntan (los juegos y cancelar).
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
      <div className="sl-caja">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="sl-indice sl-mono"><i className="sl-rombo text-[10px]" /><b>04</b> {t('landing.pricing.eyebrow')}</p>
            <h2 className="sl-titular mt-5 text-[clamp(2rem,4vw,3.1rem)]">{t('landing.pricing.title')}</h2>
          </div>
          <p className="sl-texto lg:col-span-5 lg:col-start-8 lg:self-end">{t('landing.pricing.subtitle')}</p>
        </div>

        <div className="mt-14 grid gap-8 md:grid-cols-2 md:gap-10">
          {PLANES.map((id) => {
            const p = planes[id] || { features: [] };
            const pro = id === 'pro';
            return (
              <div key={id} className={`sl-plan flex flex-col p-7 sm:p-10 ${pro ? 'sl-plan-pro' : ''}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="sl-titular text-[28px]">{p.name}</h3>
                  {p.tag && <span className="sl-etiqueta sl-mono">{p.tag}</span>}
                </div>
                <p className="sl-texto mt-2 text-[15px]">{p.desc}</p>
                <p className="mt-8 flex items-baseline gap-2">
                  <span className="sl-precio text-[60px]">{p.price}</span>
                  <span className="sl-gris text-[15px]">{p.period}</span>
                </p>
                <p className="sl-mono sl-gris mt-2 min-h-[1.2em]">{p.yearly}</p>
                <ul className="sl-rombos mt-8 grid flex-1 content-start gap-3 text-[15px]">
                  {(p.features || []).map((f) => <li key={f}>{f}</li>)}
                </ul>
                <a href={inviteUrl} target="_blank" rel="noreferrer" className={`sl-btn mt-10 w-full ${pro ? '' : 'sl-btn-borde'}`}>{p.cta}</a>
              </div>
            );
          })}
        </div>

        <ul className="sl-rombos mt-12 grid gap-4 text-[15px] md:grid-cols-2 md:gap-10">
          {(Array.isArray(notas) ? notas : []).map((n) => <li key={n} className="sl-texto">{n}</li>)}
        </ul>
      </div>
    </section>
  );
}
