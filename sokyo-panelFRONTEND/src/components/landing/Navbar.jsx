// Cabecera de la landing: tres cápsulas que flotan arriba. A la izquierda el
// logo; en el centro, la cápsula blanca con los enlaces a las partes de la
// página, «Mi cuenta» y el idioma (ES / EN); a la derecha, «Entrar al panel» y
// «Añadir a Discord». En el móvil, todo menos el logo y el botón de añadir va en
// el menú. Textos vía i18n (landing.nav).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Menu, X } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { IDIOMAS, cambiarIdioma } from '../../i18n';
import { EnlacePanel } from './Marcos';
import { LogoDiscord } from './Hero';

const LINKS = [
  { key: 'features', href: '#features' },
  { key: 'panel', href: '#panel' },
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
              className={`min-h-8 px-1 ${activo ? 'font-semibold text-[var(--texto)]' : 'sl-gris hover:text-[var(--texto)]'}`}>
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
  const [abierto, setAbierto] = useState(false);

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
    <header className="sl-nav">
      <nav className="sl-caja flex items-center justify-between gap-3">
        <a href="#top" onClick={(e) => irA(e, { href: '#top' })} className="sl-capsula shrink-0 gap-2 py-1 pl-1.5 pr-1.5 min-[400px]:pr-4">
          <img src="/assets/logo-96.webp" alt="" width="32" height="32" className="h-8 w-8 rounded-full object-cover" />
          <span className="sl-titular text-[17px] max-[399px]:sr-only">Sokyo</span>
        </a>

        <div className="sl-capsula hidden gap-0.5 px-2 lg:flex">
          {LINKS.filter((l) => !l.menu).map((l) => (
            <a key={l.key} href={hrefDe(l)} onClick={(e) => irA(e, l)} className="sl-nav-enlace">{t(`landing.nav.links.${l.key}`)}</a>
          ))}
          <span className="mx-1 hidden h-5 w-px bg-[var(--linea)] xl:block" aria-hidden="true" />
          <a href={URL_CUENTA} className="sl-nav-enlace hidden xl:inline">{t('landing.nav.accountBtn')}</a>
          <span className="mx-1 h-5 w-px bg-[var(--linea)]" aria-hidden="true" />
          <Idiomas className="pr-2" />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-capsula hidden px-5 text-[14px] font-semibold lg:flex">{t('landing.nav.panelBtn')}</EnlacePanel>
          <a href={inviteUrl} target="_blank" rel="noreferrer" className="sl-capsula sl-nav-oscuro gap-2 whitespace-nowrap px-4 text-[14px] font-semibold">
            <LogoDiscord size={16} /> <span>{t('landing.nav.cta')}</span>
          </a>
          <button type="button" onClick={() => setAbierto((v) => !v)} aria-label={t('landing.nav.menu')} aria-expanded={abierto}
            className="sl-capsula w-11 justify-center lg:hidden">
            {abierto ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </nav>

      {/* Menú del móvil: siempre montado y plegado con CSS; cerrado es inerte. */}
      <div className={`sk-plegable sl-caja lg:hidden ${abierto ? 'sk-abierto' : ''}`} inert={!abierto}>
        <div>
          <div className="sl-menu-movil px-5 pb-5 pt-2">
            <ul className="sl-lista">
              {LINKS.map((l) => (
                <li key={l.key} className="first:!border-t-0"><a href={hrefDe(l)} onClick={(e) => irA(e, l)} className="block py-3 text-[16px] font-medium">{t(`landing.nav.links.${l.key}`)}</a></li>
              ))}
            </ul>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <EnlacePanel onEnterDashboard={onEnterDashboard} onClick={() => setAbierto(false)} className="sl-btn sl-btn-chico">{t('landing.nav.panelBtn')}</EnlacePanel>
              <a href={URL_CUENTA} className="sl-btn sl-btn-borde sl-btn-chico">{t('landing.nav.accountBtn')}</a>
            </div>
            <Idiomas className="mt-4" />
          </div>
        </div>
      </div>
    </header>
  );
}
