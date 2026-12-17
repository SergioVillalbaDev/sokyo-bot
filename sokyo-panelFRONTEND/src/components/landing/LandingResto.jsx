// Parte de abajo de la landing (del recorrido por el panel al final) y el pie.
// Va en una descarga aparte que llega después de pintar la portada: así el
// móvil la enseña antes. Textos vía i18n.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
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
      <Tour onEnterDashboard={onEnterDashboard} />
      <Funciones />
      <Juegos />
      <Pricing />
      <Faq />

      {/* Final: añadirlo. Sin adornos: una frase, el botón y la salida al panel. */}
      <section className="sl-diferido sl-filete">
        <div className="sl-caja grid gap-10 py-24 lg:grid-cols-12 lg:items-end lg:py-32">
          <div className="lg:col-span-8">
            <p className="sl-indice sl-mono"><b>06</b> {t('landing.finalCta.eyebrow')}</p>
            <h2 className="sl-titular mt-5 text-[clamp(2.6rem,6.4vw,5.2rem)]">{t('landing.finalCta.title')}</h2>
            <p className="sl-texto mt-6 max-w-xl text-lg">{t('landing.finalCta.subtitle')}</p>
          </div>
          <div className="flex flex-col items-start gap-4 lg:col-span-4 lg:items-end">
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn"><LogoDiscord /> {t('landing.finalCta.primary')}</a>
            <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-enlace text-[15px] font-medium">{t('landing.finalCta.secondary')}</EnlacePanel>
          </div>
        </div>
      </section>
    </>
  );
}
