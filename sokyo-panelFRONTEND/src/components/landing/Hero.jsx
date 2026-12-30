// Portada, como en la maqueta: banner lila con Sokyo en su aro rosa y «SOKYO BOT»
// en letras gordas azul hielo; la fila de iconos redondos (saltan y cambian de
// icono); el titular; el dibujo de Discord en pastel y la chibi con su bocadillo.
// En el ordenador, titular y botones a la izquierda y el dibujo a la derecha.
import { useTranslation } from 'react-i18next';
import { Ticket, ShieldCheck, Music, Headphones, Users, Gamepad2, UserRound, Coins, Gem, Crown, Plus, LogIn } from 'lucide-react';
import { inviteUrl, URL_CUENTA } from '../../lib/landingConfig';
import { Adorno, Bocadillo, Chibi, EnlacePanel, Imagen } from './piezas';
import { irASeccion } from './saltos';

// Cada círculo: su texto, los dos iconos que alterna y a qué sección lleva.
const ICONOS = [
  { id: 'tickets', A: Ticket, B: ShieldCheck, href: '#funciones' },
  { id: 'music', A: Music, B: Headphones, href: '#musica' },
  { id: 'community', A: Users, B: Gamepad2, href: '#funciones' },
  { id: 'account', A: UserRound, B: Coins, href: URL_CUENTA },
  { id: 'pro', A: Gem, B: Crown, href: '#pricing' },
];

// Destellos del banner (posición en %, tamaño y retraso).
const DESTELLOS = [
  { top: '12%', left: '36%', tam: 14, d: '0s' }, { top: '70%', left: '40%', tam: 18, d: '.7s' },
  { top: '78%', left: '62%', tam: 12, d: '1.3s' }, { top: '18%', left: '93%', tam: 16, d: '.4s' },
  { top: '84%', left: '90%', tam: 13, d: '1.9s' }, { top: '52%', left: '55%', tam: 10, d: '2.3s' },
];

export default function Hero({ onEnterDashboard }) {
  const { t } = useTranslation();

  return (
    <section id="top" className="mx-auto max-w-6xl px-3 pt-4 sm:px-5 sm:pt-6">
      {/* Banner */}
      <div className="lp-banner sk-entra" style={{ '--i': 0 }}>
        <span className="lp-banner-foto">
          <span className="lp-aro">
            <Imagen nombre="sokyo" sizes="(min-width: 1024px) 270px, 30vw" cargar="eager" alt={t('landing.hero.logoAlt')} />
          </span>
        </span>
        <div className="lp-logo" role="img" aria-label="Sokyo Bot">
          <span className="lp-logo-borde" aria-hidden="true"><b>SOKYO</b><b>BOT</b></span>
          <span className="lp-logo-relleno" aria-hidden="true"><b>SOKYO</b><b>BOT</b></span>
        </div>
        {DESTELLOS.map((s) => (
          <Adorno key={s.top + s.left} tam={s.tam} style={{ top: s.top, left: s.left, '--d': s.d }} />
        ))}
      </div>

      {/* Iconos redondos */}
      <nav aria-label={t('landing.features.title')} className="lp-iconos mt-5 sm:mt-7">
        {ICONOS.map(({ id, A, B, href }, i) => (
          <a key={id} href={href} onClick={(e) => href.startsWith('#') && irASeccion(e, href)} className="lp-icono sk-entra" style={{ '--i': i + 1 }}>
            <span className="lp-icono-bola" style={{ '--i': i }}>
              <A className="lp-icono-a" strokeWidth={2.2} aria-hidden="true" />
              <B className="lp-icono-b" strokeWidth={2.2} aria-hidden="true" />
            </span>
            {t(`landing.hero.icons.${id}`)}
          </a>
        ))}
      </nav>

      <div className="mt-10 grid items-center gap-x-10 gap-y-8 lg:mt-14 lg:grid-cols-[1fr_1.05fr]">
        {/* Titular y botones */}
        <div className="text-center lg:text-left">
          <h1 className="lp-h1 sk-entra-suave">
            {t('landing.hero.title1')} <span className="lp-marca">{t('landing.hero.titleBrand')}</span>
            <br />{t('landing.hero.title2')}
          </h1>
          <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <a href={inviteUrl} target="_blank" rel="noreferrer" className="lp-btn lp-btn-discord lp-btn-grande">
              <Plus size={18} strokeWidth={2.6} /> {t('landing.hero.cta')}
            </a>
            <EnlacePanel onEnterDashboard={onEnterDashboard} className="lp-btn lp-btn-claro lp-btn-grande">
              <LogIn size={18} /> {t('landing.hero.login')}
            </EnlacePanel>
          </div>
          <p className="lp-suave mt-4 text-sm">{t('landing.hero.trust')}</p>
        </div>

        {/* Dibujo de Discord, flotando, con notas y corazones alrededor */}
        <div className="lp-ilustracion mx-auto w-full max-w-[560px] lg:row-span-2">
          <div className="lp-flota" style={{ '--alto': '-12px' }}>
            <Imagen nombre="discord" sizes="(min-width: 1024px) 540px, 92vw" cargar="eager" prioridad="high" alt={t('landing.hero.illustrationAlt')} />
          </div>
          <Adorno forma="nota" color="#a690e2" tam={22} className="lp-flota" style={{ top: '2%', left: '4%', '--d': '.6s' }} />
          <Adorno forma="corazon" color="#f5a6d4" tam={18} className="lp-flota" style={{ top: '6%', right: '6%', '--d': '1.2s', '--alto': '-14px' }} />
          <Adorno forma="estrella" color="#a9d1f5" tam={16} style={{ bottom: '6%', left: '8%', '--d': '.3s' }} />
          <Adorno forma="destello" color="#f5a6d4" tam={14} style={{ bottom: '16%', right: '2%', '--d': '1.6s' }} />
        </div>

        {/* La chibi con su bocadillo */}
        <div className="flex items-end justify-end gap-1 lg:justify-start">
          <Bocadillo pico="der" className="lp-aparece mb-14" >{t('landing.hero.bubble')}</Bocadillo>
          <Chibi ancho={140} />
        </div>
      </div>
    </section>
  );
}
