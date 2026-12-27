// Parte de abajo de la landing (del recorrido por el panel al final) y el pie.
// Va en una descarga aparte que llega después de pintar la portada: así el
// móvil la enseña antes. Textos vía i18n.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Cinta from './Cinta';
import Tour from './Tour';
import Funciones from './Funciones';
import Juegos from './Juegos';
import Pricing from './Pricing';
import Faq from './Faq';
import { EnlacePanel } from './Marcos';
import { LogoDiscord } from './Hero';
import { inviteUrl } from '../../lib/landingConfig';

export { default as Pie } from './Footer';

// alCargar: avisa a Landing de que las secciones ya existen (enlace directo a una de ellas).
export default function LandingResto({ onEnterDashboard, alCargar }) {
  const { t } = useTranslation();
  useEffect(() => { alCargar?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Cinta />
      <Tour onEnterDashboard={onEnterDashboard} />
      <Funciones />
      <Juegos />
      <Pricing />
      <Faq />

      {/* Final: añadirlo. Bloque de hielo con Sokyo asomando por la esquina. */}
      <section className="sl-diferido pb-20 pt-4 lg:pb-28">
        <div className="sl-caja">
          <div className="sl-final">
            <div className="relative z-[1] px-6 pb-56 pt-12 sm:px-12 sm:pb-60 sm:pt-16 lg:max-w-[46rem] lg:px-16 lg:py-20">
              <p className="sl-indice sl-mono !text-[#1f4664]"><i className="sl-rombo !bg-[var(--tinta)] text-[10px]" /><b className="!text-[var(--tinta)]">06</b> {t('landing.finalCta.eyebrow')}</p>
              <h2 className="sl-titular mt-5 text-[clamp(2.3rem,5.4vw,4.4rem)]">{t('landing.finalCta.title')}</h2>
              <p className="sl-texto mt-5 max-w-lg text-lg">{t('landing.finalCta.subtitle')}</p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn sl-btn-oscuro"><LogoDiscord /> {t('landing.finalCta.primary')}</a>
                <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-enlace text-[15px] font-semibold !decoration-[var(--tinta)]">{t('landing.finalCta.secondary')}</EnlacePanel>
              </div>
            </div>
            <img src="/assets/sokyo-recorte.webp" alt="" width="337" height="357" loading="lazy" decoding="async" className="sl-final-pj" />
          </div>
        </div>
      </section>
    </>
  );
}
