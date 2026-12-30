// Pie de página: enlaces útiles, idioma y lo legal. Textos en landing.footer.
import { useTranslation } from 'react-i18next';
import { inviteUrl } from '../../lib/landingConfig';
import { APK_URL } from '../../lib/appMovil';
import { EnlacePanel, Idiomas, Imagen } from './piezas';
import { irASeccion } from './saltos';

export default function Pie({ onEnterDashboard }) {
  const { t } = useTranslation();
  const columnas = t('landing.footer.columns', { returnObjects: true });

  // Enlaces especiales: INVITE (añadir el bot), DASHBOARD (iniciar sesión), APK
  // (app de Android) y anclas de esta página; el resto, rutas o mailto:.
  const enlace = ({ label, href }) => {
    const cls = 'lp-suave inline-flex min-h-[36px] items-center text-sm';
    if (href === 'INVITE') return <a href={inviteUrl} target="_blank" rel="noreferrer" className={cls}>{label}</a>;
    if (href === 'DASHBOARD') return <EnlacePanel onEnterDashboard={onEnterDashboard} className={cls}>{label}</EnlacePanel>;
    if (href === 'APK') return <a href={APK_URL} download className={cls}>{label}</a>;
    if (/^#[a-z]/.test(href) && !href.startsWith('#legal')) return <a href={href} onClick={(e) => irASeccion(e, href)} className={cls}>{label}</a>;
    return <a href={href} className={cls}>{label}</a>;
  };

  return (
    <footer className="lp-pie lp-diferido">
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-12">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-5">
          <div className="col-span-2">
            <div className="flex items-center gap-3">
              <span className="lp-aro w-12 p-[3px]"><Imagen nombre="sokyo" sizes="48px" /></span>
              <span className="lp-titulo text-xl">{t('landing.nav.brand')}</span>
            </div>
            <p className="lp-suave mt-4 max-w-xs text-sm">{t('landing.footer.brandDesc')}</p>
            <Idiomas className="mt-5" />
          </div>
          {(Array.isArray(columnas) ? columnas : []).map((col) => (
            <div key={col.title}>
              <h3 className="font-semibold">{col.title}</h3>
              <ul className="mt-3 flex flex-col">
                {col.links.map((l) => <li key={l.label}>{enlace(l)}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="lp-suave mt-10 border-t border-[var(--lp-borde)] pt-6 text-sm">© {new Date().getFullYear()} {t('landing.footer.copyright')}</p>
      </div>
    </footer>
  );
}
