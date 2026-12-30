// Llamada final: banner lila como el de arriba, con Sokyo y la chibi despidiéndose.
import { useTranslation } from 'react-i18next';
import { Plus, LogIn, CircleUserRound } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { Adorno, Bocadillo, Chibi, EnlacePanel, Imagen } from './piezas';

export default function Final({ onEnterDashboard }) {
  const { t } = useTranslation();
  return (
    <section className="lp-diferido mx-auto max-w-6xl px-3 pb-16 pt-6 sm:px-5 sm:pb-20">
      <div className="lp-banner flex-col gap-6 px-5 py-10 text-center sm:px-10 md:flex-row md:text-left">
        <Adorno tam={18} style={{ top: '12%', left: '6%', '--d': '.2s' }} />
        <Adorno tam={14} style={{ bottom: '14%', left: '40%', '--d': '1s' }} />
        <Adorno forma="corazon" color="#f7b6dc" tam={16} className="lp-flota" style={{ top: '16%', right: '8%', '--d': '.6s' }} />
        <span className="lp-aro w-32 shrink-0 sm:w-40"><Imagen nombre="sokyo" sizes="160px" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="lp-h2">{t('landing.final.title')}</h2>
          <p className="mt-2 text-lg">{t('landing.final.text')}</p>
          <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center md:justify-start">
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="lp-btn lp-btn-discord lp-btn-grande"><Plus size={18} strokeWidth={2.6} /> {t('landing.final.cta')}</a>
            <EnlacePanel onEnterDashboard={onEnterDashboard} className="lp-btn lp-btn-claro lp-btn-grande"><LogIn size={18} /> {t('landing.final.login')}</EnlacePanel>
          </div>
          <a href={URL_CUENTA} className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline">
            <CircleUserRound size={16} aria-hidden="true" /> {t('landing.final.account')}
          </a>
        </div>
        <div className="hidden shrink-0 flex-col items-center lg:flex">
          <Bocadillo pico="abajo" className="mb-3 max-w-[200px]">{t('landing.final.bubble')}</Bocadillo>
          <Chibi ancho={130} />
        </div>
      </div>
    </section>
  );
}
