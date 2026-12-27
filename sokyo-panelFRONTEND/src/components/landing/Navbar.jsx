// Cabecera de la landing: logo, cuatro enlaces a las partes de la página, el
// idioma (ES / EN, en texto), las dos entradas (panel y «Mi cuenta») y el botón
// de añadir el bot. En el móvil, todo menos el logo y el botón va en el menú.
// Textos vía i18n (landing.nav).
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Menu, X } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { IDIOMAS, cambiarIdioma } from '../../i18n';
import { EnlacePanel } from './Marcos';

const LINKS = [
  { key: 'panel', href: '#panel' },
  { key: 'features', href: '#features' },
  { key: 'games', href: '#juegos' },
  { key: 'pricing', href: '#pricing' },
  { key: 'faq', href: '#faq' },
  { key: 'help', href: '/ayuda', menu: true },
  { key: 'servers', href: '/servidores', menu: true },
];

function Idiomas({ className = '' }) {
  const { i18n } = useTranslation();
  return (
    <div className={`sl-mono flex items-center gap-1 ${className}`}>
      {IDIOMAS.map((idioma, i) => {
        const activo = i18n.language?.startsWith(idioma.code);
        return (
          <span key={idioma.code} className="flex items-center gap-1">
            {i > 0 && <span className="sl-gris" aria-hidden="true">/</span>}
            <button type="button" onClick={() => cambiarIdioma(idioma.code)} aria-pressed={activo} title={idioma.label}
              className={activo ? 'font-semibold' : 'sl-gris hover:text-[var(--texto)]'}>
              {idioma.code.toUpperCase()}
            </button>
          </span>
        );
      })}
    </div>
  );
}

export default function Navbar({ onEnterDashboard }) {
  const { t, i18n } = useTranslation();
  const [filete, setFilete] = useState(false);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    const alMover = () => setFilete(window.scrollY > 8);
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);

  // Salto a una sección: con el menú del móvil abierto, primero se cierra
  // (cambia la altura de la cabecera) y luego se desplaza, a mano.
  const hrefDe = (l) => (l.key === 'help' && i18n.language?.startsWith('en') ? `${l.href}?lang=en` : l.href);
  const irA = (e, link) => {
    if (!link.href.startsWith('#')) { setAbierto(false); return; }
    const destino = document.querySelector(link.href);
    if (!destino) { setAbierto(false); return; }
    e.preventDefault();
    const estaba = abierto;
    setAbierto(false);
    setTimeout(() => {
      destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', link.href);
    }, estaba ? 200 : 0);
  };

  return (
    <header className={`sl-cabecera ${filete || abierto ? 'sl-con-filete' : ''}`}>
      <nav className="sl-caja flex h-16 items-center justify-between gap-4">
        <a href="#top" onClick={(e) => irA(e, { href: '#top' })} className="flex shrink-0 items-center gap-2.5">
          <img src="/assets/logo-96.webp" alt="" width="30" height="30" className="h-[30px] w-[30px] rounded-full object-cover" />
          <span className="sl-titular text-[21px] tracking-[-.02em]">Sokyo</span>
        </a>

        <div className="hidden items-center gap-7 lg:flex">
          {LINKS.filter((l) => !l.menu).map((l) => (
            <a key={l.key} href={hrefDe(l)} onClick={(e) => irA(e, l)} className="sl-nav-enlace">{t(`landing.nav.links.${l.key}`)}</a>
          ))}
        </div>

        <div className="flex items-center gap-5">
          <Idiomas className="hidden lg:flex" />
          <a href={URL_CUENTA} className="sl-nav-enlace hidden lg:inline">{t('landing.nav.accountBtn')}</a>
          <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-nav-enlace hidden lg:inline">{t('landing.nav.panelBtn')}</EnlacePanel>
          <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-btn sl-btn-chico">{t('landing.nav.cta')}</a>
          <button type="button" onClick={() => setAbierto((v) => !v)} aria-label={t('landing.nav.menu')} aria-expanded={abierto}
            className="-mr-2 grid h-10 w-10 place-items-center lg:hidden">
            {abierto ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {/* Menú del móvil: siempre montado y plegado con CSS; cerrado es inerte. */}
      <div className={`sk-plegable lg:hidden ${abierto ? 'sk-abierto' : ''}`} inert={!abierto}>
        <div>
          <div className="sl-caja pb-6">
            <ul className="sl-lista">
              {LINKS.map((l) => (
                <li key={l.key}><a href={hrefDe(l)} onClick={(e) => irA(e, l)} className="block py-3 text-[17px]">{t(`landing.nav.links.${l.key}`)}</a></li>
              ))}
            </ul>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <EnlacePanel onEnterDashboard={onEnterDashboard} onClick={() => setAbierto(false)} className="sl-btn sl-btn-borde sl-btn-chico">{t('landing.nav.panelBtn')}</EnlacePanel>
              <a href={URL_CUENTA} className="sl-btn sl-btn-borde sl-btn-chico">{t('landing.nav.accountBtn')}</a>
            </div>
            <Idiomas className="mt-5" />
          </div>
        </div>
      </div>
    </header>
  );
}
