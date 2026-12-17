// Portada: qué es Sokyo en una frase y el botón de añadirlo, con su ficha de
// personaje al lado (la chica del logo saliendo de una losa de hielo, como en
// una pantalla de elegir personaje). Debajo, el panel de verdad en grande con
// «Mi cuenta» en el móvil delante. Textos vía i18n (landing.hero).
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { Movil } from './Marcos';
import { captura, capturaMovil, ANCHO, ALTO } from './capturas';

// Logo de Discord (para el botón de añadir el bot).
export function LogoDiscord({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.44.87-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.88 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1 0-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

// Ficha de Sokyo (el recorte del logo: public/assets/sokyo-recorte.webp). Es
// adorno: el nombre ya va en la cabecera, así que la imagen no lleva alt.
export function FichaSokyo({ className = '' }) {
  const { t } = useTranslation();
  return (
    <div className={`sl-ficha ${className}`} aria-hidden="true">
      <div className="sl-ficha-fondo" />
      <div className="sl-ficha-pj">
        <img src="/assets/sokyo-recorte.webp" alt="" width="337" height="357" decoding="async" />
      </div>
      <p className="sl-ficha-nombre">
        <span className="sl-titular text-[22px] lg:text-[26px]">Sokyo</span>
        <span className="sl-mono uppercase">{t('landing.hero.badge')}</span>
      </p>
      <i className="sl-chispa -left-4 top-[22%]" />
      <i className="sl-chispa sl-chispa-hielo -right-3 top-[8%] h-[10px] w-[10px]" />
      <i className="sl-chispa -right-6 top-[40%] h-[8px] w-[8px]" />
    </div>
  );
}

export default function Hero() {
  const { t, i18n } = useTranslation();
  const panel = captura(i18n.language, 'inicio');

  return (
    <section id="top" className="sl-portada pb-20 lg:pb-24">
      <div className="sl-caja relative grid gap-10 pt-10 sm:pt-14 lg:grid-cols-12 lg:items-center lg:gap-8 lg:pt-16">
        <div className="lg:col-span-7">
          <p className="sl-chip sl-mono"><i className="sl-rombo sl-rombo-oro" /> {t('landing.hero.kicker')}</p>
          {/* Sin animación de entrada: el titular es lo primero que se pinta (LCP). */}
          <h1 className="sl-titular mt-6 text-[clamp(2.3rem,5.2vw,4.1rem)]">
            {t('landing.hero.title1')} <span className="sl-marca">{t('landing.hero.titleMark')}</span>{t('landing.hero.title2')}
          </h1>
          <p className="sl-texto mt-6 max-w-[36rem] text-[17px] sm:text-lg">{t('landing.hero.subtitle')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-4">
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn"><LogoDiscord /> {t('landing.hero.cta')}</a>
            <a href="#panel" className="sl-btn sl-btn-borde">{t('landing.hero.see')} <ArrowDown size={16} /></a>
          </div>
          <p className="sl-mono mt-5 flex items-center gap-2 text-[var(--oro)]"><i className="sl-rombo sl-rombo-oro text-[10px]" /> {t('landing.hero.note')}</p>
        </div>
        <div className="hidden lg:col-span-4 lg:col-start-9 lg:block">
          <FichaSokyo className="mx-auto w-full max-w-[340px]" />
        </div>
      </div>

      <div className="sl-caja relative mt-14 lg:mt-20">
        {/* En el móvil, Sokyo asoma por encima de la captura. */}
        <FichaSokyo className="sl-ficha-movil absolute -top-[92px] right-6 z-10 w-[132px] sm:-top-[120px] sm:w-[170px] lg:hidden" />
        <figure className="relative sm:ml-[12%] lg:-mr-[6%] lg:ml-[18%]">
          <div className="sl-losa">
            <div className="sl-figura">
              <img src={panel.src} srcSet={panel.srcSet} sizes="(min-width: 1024px) 1080px, (min-width: 640px) 80vw, 92vw"
                width={ANCHO} height={ALTO} alt={t('landing.hero.alt')} fetchPriority="high" decoding="async" />
            </div>
          </div>
          <figcaption className="sl-mono sl-pie-foto mt-7">{t('landing.hero.caption')}</figcaption>
        </figure>
        <Movil imagen={capturaMovil(i18n.language, 'cuenta')} sizes="(min-width: 1024px) 220px, 26vw" alt={t('landing.hero.altPhone')}
          className="absolute bottom-12 left-5 hidden w-[24%] max-w-[230px] sm:left-8 sm:block lg:left-12" />
      </div>

      <div className="sl-caja mt-10 sm:mt-12">
        <p className="text-[15px]">
          <span className="sl-gris">{t('landing.hero.member')}</span>{' '}
          <a href={URL_CUENTA} className="sl-enlace whitespace-nowrap font-semibold">{t('landing.hero.memberCta')} <ArrowRight size={14} className="inline align-[-2px]" /></a>
        </p>
      </div>
    </section>
  );
}
