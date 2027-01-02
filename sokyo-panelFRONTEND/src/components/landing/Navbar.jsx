// Barra de arriba en cápsula lila (vídeo de una propietaria, 2.9.34), con el interruptor de modo noche a la
// izquierda y lo demás repartido a lo ancho.
// - Con sesión (la del panel o la de Mi cuenta): Precios, Preguntas, «Panel de control» destacado (con sus
//   rombos que se mueven), Ayuda y el botón oscuro de tu perfil (/cuenta).
// - Sin sesión: Precios, Preguntas, «Añadir a Discord», Ayuda e «Iniciar sesión».
// En el móvil caben todas: «Añadir» y «Panel» se acortan, Ayuda se esconde por debajo de 420 px (Preguntas, de 360) y el botón
// de entrar queda en icono.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import InterruptorNoche from './InterruptorNoche';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { sesionVigente } from '../../lib/sesionStaff';
import { EnlacePanel, Idiomas } from './piezas';
import { irASeccion } from './saltos';

// ¿Hay sesión en este navegador (la del panel y la de Mi cuenta, cada una por su lado)? Se mira al montar la
// landing (al volver del panel se monta otra vez). Cerrar sesión en el panel o en Mi cuenta quita las dos.
const leerSesiones = () => {
  try {
    const leer = (clave) => localStorage.getItem(clave);
    return { panel: sesionVigente([leer('sokyoStaffToken')]), cuenta: sesionVigente([leer('portalToken'), leer('sokyo_token')]) };
  } catch {
    return { panel: false, cuenta: false }; // sin almacenamiento
  }
};

// Persona en línea fina (cabeza y cuerpo en cuenco), como en el vídeo.
function IconoPerfil() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="7.5" r="3.6" />
      <path d="M5.2 14.2h13.6a6.8 5.6 0 0 1-13.6 0z" />
    </svg>
  );
}

export default function Navbar({ onEnterDashboard, noche, cambiarNoche }) {
  const { t, i18n } = useTranslation();
  const [flotante, setFlotante] = useState(false);
  const [sesiones] = useState(leerSesiones);
  const conSesion = sesiones.panel || sesiones.cuenta;
  // Solo con la sesión del panel: se pide la de Mi cuenta con ella (como «Mi cuenta» del panel) y se abre /cuenta.
  const irAPerfil = (e) => {
    if (sesiones.cuenta || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    import('../../lib/miCuenta').then((m) => m.abrirMiCuenta()).catch(() => { window.location.href = URL_CUENTA; });
  };
  useEffect(() => {
    const alMover = () => setFlotante(window.scrollY > 8);
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);
  const ayuda = i18n.language?.startsWith('en') ? '/ayuda?lang=en' : '/ayuda';

  return (
    <header className="sticky top-0 z-50 px-2.5 pt-2.5 sm:px-5 sm:pt-4">
      <nav className={`lp-barra lp-barra-cabecera mx-auto max-w-4xl ${flotante ? 'lp-barra-flotante' : ''}`}>
        <div className="flex items-center gap-0.5 sm:gap-2">
          <InterruptorNoche noche={noche} onCambiar={cambiarNoche} className="ml-0.5 sm:mr-2" />
          {!conSesion && (
            <a href="#top" onClick={(e) => irASeccion(e, '#top')} aria-label={t('landing.nav.home')} className="hidden items-center gap-2 pl-1 pr-1 lg:flex">
              <span className="lp-titulo text-lg font-semibold">Sokyo</span>
            </a>
          )}
          <a href="#pricing" onClick={(e) => irASeccion(e, '#pricing')} className="lp-enlace">{t('landing.nav.pricing')}</a>
          <a href="#faq" onClick={(e) => irASeccion(e, '#faq')} className="lp-enlace max-[359px]:hidden">{t('landing.nav.faq')}</a>
        </div>

        {conSesion ? (
          <EnlacePanel onEnterDashboard={onEnterDashboard} title={t('landing.nav.panel')} className="lp-btn lp-btn-panel">
            <span className="lp-rombos" aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="sm:hidden">{t('landing.nav.panelShort')}</span><span className="max-sm:hidden">{t('landing.nav.panel')}</span>
          </EnlacePanel>
        ) : (
          <a href={inviteUrl} target="_blank" rel="noreferrer" className="lp-btn lp-btn-discord lp-btn-chico sm:px-5 sm:text-[14.5px]">
            <Plus size={15} strokeWidth={2.6} className="hidden sm:block" />
            <span className="sm:hidden">{t('landing.nav.addShort')}</span><span className="hidden sm:inline">{t('landing.nav.add')}</span>
          </a>
        )}

        <a href={ayuda} className="lp-enlace max-[419px]:hidden">{t('landing.nav.help')}</a>

        <div className="flex items-center gap-1 sm:gap-2">
          {!conSesion && <Idiomas className="hidden lg:flex" />}
          {conSesion ? (
            <a href={URL_CUENTA} onClick={irAPerfil} aria-label={t('landing.nav.profile')} title={t('landing.nav.profile')} className="lp-btn lp-btn-perfil">
              <IconoPerfil />
            </a>
          ) : (
            <EnlacePanel
              onEnterDashboard={onEnterDashboard} aria-label={t('landing.nav.login')} title={t('landing.nav.login')}
              className="lp-btn lp-btn-perfil sm:px-4 sm:text-[14.5px]"
            >
              <IconoPerfil /> <span className="hidden sm:inline">{t('landing.nav.login')}</span>
            </EnlacePanel>
          )}
        </div>
      </nav>
    </header>
  );
}
