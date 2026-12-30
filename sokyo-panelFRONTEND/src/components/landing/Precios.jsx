// Precios: Free y Pro en tarjetas pastel; Pro con aro rosa, «Recomendado» y la
// chibi asomando. Los botones llevan a añadir el bot, como antes: el pago se hace
// después, desde el panel (Plan y facturación). Textos en landing.pricing.
import { useTranslation } from 'react-i18next';
import { Check, Gem, Sparkles, Heart } from 'lucide-react';
import { inviteUrl } from '../../lib/landingConfig';
import { Adorno, Chibi } from './piezas';
import Revelar from './Revelar';

const ORDEN = [
  { id: 'free', Icono: Heart, bola: '#7fb6ea' },
  { id: 'pro', Icono: Gem, bola: '#d46aa9', pro: true },
];

export default function Precios() {
  const { t } = useTranslation();
  const tiers = t('landing.pricing.tiers', { returnObjects: true }) || {};

  return (
    <section id="pricing" className="lp-diferido mx-auto max-w-6xl px-3 py-12 sm:px-5 sm:py-16">
      <div className="text-center">
        <h2 className="lp-h2">{t('landing.pricing.title')}</h2>
        <p className="lp-suave mt-2 text-lg">{t('landing.pricing.subtitle')}</p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[var(--lp-lila-claro)] px-4 py-2 text-sm font-semibold">
          <Sparkles size={16} className="text-[#b5579a]" aria-hidden="true" /> {t('landing.pricing.trial')}
        </p>
      </div>

      <div className="mx-auto mt-12 grid max-w-4xl items-stretch gap-x-6 gap-y-16 md:grid-cols-2">
        {ORDEN.map(({ id, Icono, bola, pro }, i) => {
          const tier = tiers[id] || { features: [] };
          return (
            <Revelar key={id} retraso={i * 0.1} className="flex">
              <div className={`lp-tarjeta relative flex flex-1 flex-col p-7 sm:p-8 ${pro ? 'lp-pro' : ''}`} style={{ '--bola': bola }}>
                {pro && (
                  <>
                    <span className="lp-pastilla absolute -top-4 left-7"><Sparkles size={14} aria-hidden="true" /> {t('landing.pricing.recommended')}</span>
                    <Chibi ancho={92} className="absolute -top-16 right-3" corazones={false} />
                    <Adorno forma="corazon" color="#f5a6d4" tam={16} className="lp-flota" style={{ bottom: 24, right: 24, '--d': '.9s' }} />
                  </>
                )}
                <div className="flex items-center gap-3">
                  <span className="lp-bola"><Icono size={22} strokeWidth={2.3} /></span>
                  <h3 className="lp-titulo text-2xl">{tier.name}</h3>
                </div>
                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="lp-titulo text-5xl font-semibold">{tier.price}</span>
                  <span className="lp-suave text-sm">{tier.period}</span>
                </p>
                {tier.yearly && <p className="mt-1 text-sm font-semibold text-[#8a4fb0] [.lp-noche_&]:text-[#e3b6ff]">{tier.yearly}</p>}
                <ul className="mt-6 flex flex-1 flex-col gap-2.5">
                  {(tier.features || []).map((f) => (
                    <li key={f} className="lp-punto"><Check size={17} strokeWidth={3} />{f}</li>
                  ))}
                </ul>
                <a href={inviteUrl} target="_blank" rel="noreferrer" className={`lp-btn lp-btn-grande mt-8 ${pro ? 'lp-btn-discord' : 'lp-btn-claro'}`}>{tier.cta}</a>
              </div>
            </Revelar>
          );
        })}
      </div>

      <p className="lp-suave mx-auto mt-8 max-w-xl text-center text-sm">{t('landing.pricing.note')}</p>
    </section>
  );
}
