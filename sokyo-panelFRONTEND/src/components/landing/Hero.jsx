// Portada: bloque carbón con una lluvia de dígitos muy tenue, el titular en
// blanco y el botón de añadir el bot. Sobre su borde de abajo se montan cuatro
// tarjetas blancas, a alturas distintas, que llevan a cada parte de la página.
// Sin imágenes grandes: lo primero que se pinta es el titular (LCP).
// Textos vía i18n (landing.hero, landing.zonas).
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';

// Logo de Discord (para el botón de añadir el bot).
export function LogoDiscord({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.44.87-.61 1.25a18.27 18.27 0 0 0-5.49 0 12.6 12.6 0 0 0-.62-1.25.08.08 0 0 0-.08-.04 19.74 19.74 0 0 0-4.88 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-1.99a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.89.08.08 0 0 1 0-.13l.37-.29a.07.07 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08.01l.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.89a.08.08 0 0 0-.04.11c.36.7.78 1.36 1.23 1.99a.08.08 0 0 0 .08.03 19.84 19.84 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.67-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.09-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.15-1.09-2.15-2.42 0-1.33.95-2.42 2.15-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.33-.95 2.42-2.16 2.42Z" />
    </svg>
  );
}

// Iconos de línea de las tarjetas (trazo fino, como un dibujo técnico).
const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONOS = {
  // Escudo con una marca: moderación.
  moderacion: (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true" {...trazo}>
      <path d="M27 6 44 12v13c0 11-7.4 19-17 23C17.4 44 10 36 10 25V12Z" />
      <path d="M19.5 26.5 25 32l10-11" />
    </svg>
  ),
  // Dos bocadillos: la comunidad hablando.
  comunidad: (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true" {...trazo}>
      <rect x="6" y="9" width="28" height="19" rx="6" />
      <path d="M13 28v7l7-7" />
      <path d="M38 19h4a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-1v6l-6-6h-8a6 6 0 0 1-6-6v-1" />
    </svg>
  ),
  // Una carta del juego, algo girada.
  juegos: (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true" {...trazo}>
      <rect x="14" y="7" width="26" height="38" rx="4" transform="rotate(8 27 26)" />
      <path d="M27 19.5 29.6 25l5.9.6-4.4 4 1.2 5.8-5.3-3-5.2 3 1.1-5.8-4.4-4 5.9-.6Z" transform="rotate(8 27 26)" />
    </svg>
  ),
  // La pantalla del panel.
  panel: (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true" {...trazo}>
      <rect x="6" y="10" width="42" height="28" rx="3.5" />
      <path d="M22 46h10M27 38v8M6 32h42" />
      <path d="M12 17h9M12 22h6M26 17h16v10H26Z" />
    </svg>
  ),
};

// Cada tarjeta lleva a su parte de la página.
const ZONAS = [
  { id: 'moderacion', href: '#features' },
  { id: 'comunidad', href: '#mi-cuenta' },
  { id: 'juegos', href: '#juegos' },
  { id: 'panel', href: '#panel' },
];

export default function Hero() {
  const { t } = useTranslation();

  return (
    <section id="top" className="sl-portada">
      <div className="sl-oscuro sl-sobre-oscuro sl-portada-bloque">
        <div className="sl-lluvia" aria-hidden="true"><i /></div>
        <div className="sl-lluvia sl-lluvia-2" aria-hidden="true"><i /></div>
        <div className="sl-caja relative text-center">
          <p className="sl-rotulo">{t('landing.hero.kicker')}</p>
          {/* Sin animación de entrada: el titular es lo primero que se pinta (LCP). */}
          <h1 className="sl-titular mx-auto mt-5 max-w-[15ch] text-[clamp(2.35rem,6.4vw,4.9rem)]">{t('landing.hero.title')}</h1>
          <p className="sl-texto mx-auto mt-6 max-w-[38rem] text-[16px] sm:text-[17px]">{t('landing.hero.subtitle')}</p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn sl-btn-claro"><LogoDiscord /> {t('landing.hero.cta')}</a>
            <a href="#panel" className="sl-btn sl-btn-borde">{t('landing.hero.see')} <ArrowDown size={16} /></a>
          </div>
          <p className="sl-mono mt-6 text-[#9d9da1]">{t('landing.hero.note')}</p>
        </div>
      </div>

      <div className="sl-caja">
        <nav aria-label={t('landing.zonas.label')} className="sl-zonas">
          {ZONAS.map((z) => (
            <a key={z.id} href={z.href} className="sl-zona">
              <span className="sl-zona-nombre">{t(`landing.zonas.${z.id}`)}</span>
              {ICONOS[z.id]}
            </a>
          ))}
        </nav>
        <p className="mt-12 text-center text-[15px] sm:mt-14">
          <span className="sl-gris">{t('landing.hero.member')}</span>{' '}
          <a href={URL_CUENTA} className="sl-enlace whitespace-nowrap font-semibold">{t('landing.hero.memberCta')} <ArrowRight size={14} className="inline align-[-2px]" /></a>
        </p>
      </div>
    </section>
  );
}
