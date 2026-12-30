// Barra de arriba en cápsula lila (como en la maqueta): interruptor de modo
// noche, Precios, Preguntas, «Añadir a Discord», Ayuda e «Iniciar sesión».
// En el móvil caben todas: «Añadir» se acorta e «Iniciar sesión» queda en icono.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sun, Moon, Plus, UserRound } from 'lucide-react';
import { inviteUrl } from '../../lib/landingConfig';
import { EnlacePanel, Idiomas } from './piezas';
import { irASeccion } from './saltos';

export default function Navbar({ onEnterDashboard, noche, cambiarNoche }) {
  const { t, i18n } = useTranslation();
  const [flotante, setFlotante] = useState(false);
  useEffect(() => {
    const alMover = () => setFlotante(window.scrollY > 8);
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);
  const ayuda = i18n.language?.startsWith('en') ? '/ayuda?lang=en' : '/ayuda';

  return (
    <header className="sticky top-0 z-50 px-2.5 pt-2.5 sm:px-5 sm:pt-4">
      <nav className={`lp-barra mx-auto max-w-6xl ${flotante ? 'lp-barra-flotante' : ''}`}>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button" role="switch" aria-checked={noche} aria-label={t('landing.nav.night')} title={t('landing.nav.night')}
            onClick={cambiarNoche} className="lp-interruptor ml-1"
          >
            <span className="lp-interruptor-bola">{noche ? <Moon size={14} strokeWidth={2.5} /> : <Sun size={14} strokeWidth={2.5} />}</span>
          </button>
          <a href="#top" onClick={(e) => irASeccion(e, '#top')} aria-label={t('landing.nav.home')} className="hidden items-center gap-2 pl-2 pr-1 md:flex">
            <span className="lp-titulo text-lg font-semibold">Sokyo</span>
          </a>
        </div>

        <div className="flex min-w-0 items-center">
          <a href="#pricing" onClick={(e) => irASeccion(e, '#pricing')} className="lp-enlace">{t('landing.nav.pricing')}</a>
          <a href="#faq" onClick={(e) => irASeccion(e, '#faq')} className="lp-enlace">{t('landing.nav.faq')}</a>
        </div>

        <a href={inviteUrl} target="_blank" rel="noreferrer" className="lp-btn lp-btn-discord lp-btn-chico sm:px-5 sm:text-[14.5px]">
          <Plus size={15} strokeWidth={2.6} className="hidden sm:block" />
          <span className="sm:hidden">{t('landing.nav.addShort')}</span><span className="hidden sm:inline">{t('landing.nav.add')}</span>
        </a>

        <div className="flex items-center gap-1 sm:gap-2">
          <a href={ayuda} className="lp-enlace max-[419px]:hidden">{t('landing.nav.help')}</a>
          <Idiomas className="hidden lg:flex" />
          <EnlacePanel
            onEnterDashboard={onEnterDashboard} aria-label={t('landing.nav.login')} title={t('landing.nav.login')}
            className="lp-btn lp-btn-oscuro w-11 px-0 sm:w-auto sm:px-5 sm:text-[14.5px]"
          >
            <UserRound size={17} strokeWidth={2.4} /> <span className="hidden sm:inline">{t('landing.nav.login')}</span>
          </EnlacePanel>
        </div>
      </nav>
    </header>
  );
}
