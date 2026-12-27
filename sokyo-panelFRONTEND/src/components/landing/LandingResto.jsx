// Parte de abajo de la landing (de «Lo que te quita de encima» al final) y el
// pie. Va en una descarga aparte que llega después de pintar la portada: así el
// móvil la enseña antes. Textos vía i18n.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Funciones from './Funciones';
import Tour from './Tour';
import Juegos from './Juegos';
import Pricing from './Pricing';
import Faq from './Faq';
import { EnlacePanel, Movil } from './Marcos';
import { LogoDiscord } from './Hero';
import { capturaMovil } from './capturas';
import { inviteUrl } from '../../lib/landingConfig';

export { default as Pie } from './Footer';

// alCargar: avisa a Landing de que las secciones ya existen (enlace directo a una de ellas).
export default function LandingResto({ onEnterDashboard, alCargar }) {
  const { t, i18n } = useTranslation();
  useEffect(() => { alCargar?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Funciones onEnterDashboard={onEnterDashboard} />
      <Tour onEnterDashboard={onEnterDashboard} />
      <Juegos />
      <Pricing />
      <Faq />

      {/* Final: añadirlo. Bloque carbón con la lluvia de dígitos y «Mi cuenta» en un móvil. */}
      <section className="sl-diferido pb-10 pt-16 lg:pb-16 lg:pt-24">
        <div className="sl-oscuro sl-sobre-oscuro sl-final sm:mx-[10px]">
          <div className="sl-lluvia" aria-hidden="true"><i /></div>
          <div className="sl-caja relative grid py-16 sm:py-20 md:grid-cols-12 lg:py-28">
            <div className="md:col-span-7">
              <p className="sl-rotulo">{t('landing.finalCta.eyebrow')}</p>
              <h2 className="sl-titular mt-4 text-[clamp(2.3rem,5.2vw,4.2rem)]">{t('landing.finalCta.title')}</h2>
              <p className="sl-texto mt-5 max-w-lg text-[17px]">{t('landing.finalCta.subtitle')}</p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn sl-btn-claro"><LogoDiscord /> {t('landing.finalCta.primary')}</a>
                <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-enlace text-[15px] font-semibold">{t('landing.finalCta.secondary')}</EnlacePanel>
              </div>
            </div>
          </div>
          <Movil imagen={capturaMovil(i18n.language, 'cuenta')} sizes="250px" alt="" className="sl-final-movil hidden md:block" />
        </div>
      </section>
    </>
  );
}
