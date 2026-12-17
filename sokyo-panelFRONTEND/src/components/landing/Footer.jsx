// Pie de página en noche cerrada: marca, columnas de enlaces y la línea legal.
// Textos vía i18n (landing.footer).
import { useTranslation } from 'react-i18next';
import { inviteUrl, redes } from '../../lib/landingConfig';
import { APK_URL } from '../../lib/appMovil';
import { EnlacePanel } from './Marcos';

export default function Footer({ onEnterDashboard }) {
  const { t } = useTranslation();
  const columnas = t('landing.footer.columns', { returnObjects: true });

  // Un enlace del pie. Resuelve los especiales: INVITE (invitar el bot, en
  // pestaña nueva), DASHBOARD (abrir el panel) y APK (la app de Android).
  const Enlace = ({ label, href }) => {
    const cls = 'sl-gris hover:text-[var(--hielo)]';
    if (href === 'INVITE') return <a href={inviteUrl} target="_blank" rel="noreferrer" className={cls}>{label}</a>;
    if (href === 'DASHBOARD') return <EnlacePanel onEnterDashboard={onEnterDashboard} className={cls}>{label}</EnlacePanel>;
    if (href === 'APK') return <a href={APK_URL} download className={cls}>{label}</a>;
    return <a href={href} className={cls}>{label}</a>;
  };

  return (
    <footer className="sl-diferido sl-pie">
      <div className="sl-caja pb-10 pt-16">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="flex items-center gap-2.5">
              <img src="/assets/logo-96.webp" alt="" width="30" height="30" loading="lazy" className="h-[30px] w-[30px] rounded-full object-cover" />
              <span className="sl-titular text-[21px]">Sokyo</span>
            </p>
            <p className="sl-texto mt-4 max-w-xs text-[14px]">{t('landing.footer.brandDesc')}</p>
            {redes.length > 0 && (
              <p className="mt-4 flex gap-4 text-[14px]">
                {redes.map((r) => <a key={r.href} href={r.href} target="_blank" rel="noreferrer" className="sl-gris hover:text-[var(--hielo)]">{r.label}</a>)}
              </p>
            )}
          </div>
          {(Array.isArray(columnas) ? columnas : []).map((col) => (
            <div key={col.title} className="md:col-span-2 md:last:col-span-2">
              <p className="sl-mono sl-hielo uppercase tracking-[.12em]">{col.title}</p>
              <ul className="mt-4 flex flex-col gap-2.5 text-[14px]">
                {col.links.map((l) => <li key={l.label}><Enlace label={l.label} href={l.href} /></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="sl-filete sl-mono sl-gris mt-14 flex flex-col justify-between gap-2 pt-6 sm:flex-row">
          <p>© {new Date().getFullYear()} Sokyo</p>
          <a href="mailto:soporte@sokyo.studio" className="hover:text-[var(--hielo)]">soporte@sokyo.studio</a>
        </div>
      </div>
    </footer>
  );
}
