// «Todo lo que hace»: las tarjetas lavanda de la maqueta, rellenas con las
// funciones de verdad (moderación y tickets, comunidad y juegos, panel web y
// Mi cuenta), cada una con algo que se ve: un chat, los dibujos del propio bot
// o la captura real del panel. Debajo, cómo se empieza en 3 pasos.
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Gamepad2, LayoutDashboard, CircleUserRound, Check, ArrowRight, Ticket, ShoppingBag, Music, IdCard, Coins } from 'lucide-react';
import { URL_CUENTA } from '../../lib/landingConfig';
import { Adorno, Bocadillo, Chibi } from './piezas';
import Revelar from './Revelar';

// Va en la dirección de las imágenes del bot (public/juegos) y de la captura (public/landing).
const VERSION = 1;
const idioma = (lng) => (String(lng || '').startsWith('en') ? 'en' : 'es');

const TARJETAS = [
  { id: 'moderation', Icono: ShieldCheck, color: 'lp-color-lavanda', bola: '#7d8be0' },
  { id: 'community', Icono: Gamepad2, color: 'lp-color-lila', bola: '#a07fe6' },
  { id: 'panel', Icono: LayoutDashboard, color: 'lp-color-hielo', bola: '#5aa6e6' },
  { id: 'account', Icono: CircleUserRound, color: 'lp-color-rosa', bola: '#e277b6' },
];
const PASOS = ['#a690e2', '#f08cc6', '#7fb6ea'];

// Lo que se ve en cada tarjeta.
function Muestra({ id, textos, lng }) {
  if (id === 'moderation') {
    const chat = Array.isArray(textos.chat) ? textos.chat : [];
    return (
      <div className="lp-chat" aria-hidden="true">
        {chat.map((m, i) => (
          <p key={m.n} className={`lp-msg ${i % 2 ? 'lp-msg-staff' : ''}`}><b>{m.n}</b>{m.t}</p>
        ))}
        {textos.alert && (
          <p className="mt-2 inline-flex items-center gap-2 self-start rounded-full bg-[#fde2e2] px-3.5 py-2 text-[13px] font-semibold text-[#a63b3b]">
            <ShieldCheck size={16} /> {textos.alert}
          </p>
        )}
      </div>
    );
  }
  if (id === 'community') {
    return (
      <div className="flex items-end justify-center gap-3">
        <img src={`/juegos/${lng}-carta.webp?v=${VERSION}`} alt={textos.cardAlt} width="450" height="675" loading="lazy" decoding="async" className="lp-foto lp-ladeada w-[30%] max-w-[130px]" style={{ '--giro': '-6deg' }} />
        <img src={`/juegos/${lng}-mascota.webp?v=${VERSION}`} alt={textos.petAlt} width="760" height="380" loading="lazy" decoding="async" className="lp-foto lp-ladeada w-[62%] max-w-[280px]" style={{ '--giro': '3deg' }} />
      </div>
    );
  }
  if (id === 'panel') {
    const base = `/landing/${lng}-inicio`;
    return (
      <img
        src={`${base}-640.webp?v=${VERSION}`} srcSet={`${base}-640.webp?v=${VERSION} 640w, ${base}-960.webp?v=${VERSION} 960w`}
        sizes="(min-width: 1024px) 480px, 90vw" alt={textos.shotAlt} width="1800" height="1125" loading="lazy" decoding="async"
        className="lp-foto lp-ladeada" style={{ '--giro': '-1.5deg' }}
      />
    );
  }
  // Mi cuenta: una ficha de ejemplo como la que ve cada miembro, y el enlace para entrar.
  const mock = textos.mock || {};
  const ICONOS_CUENTA = [Ticket, ShoppingBag, Music, IdCard];
  return (
    <div className="flex flex-col gap-4">
      <div className="lp-tarjeta p-4" aria-hidden="true">
        <div className="flex items-center gap-3">
          <span className="lp-bola h-11 w-11 text-lg font-bold">L</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{mock.hello}</p>
            <p className="lp-suave text-xs">{mock.level} · {mock.streak}</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3c4] px-3 py-1 text-sm font-semibold text-[#8a6100]"><Coins size={15} /> {mock.gold}</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Array.isArray(mock.tiles) ? mock.tiles : []).map((n, i) => {
            const Icono = ICONOS_CUENTA[i % ICONOS_CUENTA.length];
            return (
              <span key={n} className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--lp-lila-claro)] px-2 py-2.5 text-center text-xs font-semibold">
                <Icono size={18} className="text-[#d0589c]" /> {n}
              </span>
            );
          })}
        </div>
      </div>
      <a href={URL_CUENTA} className="lp-btn lp-btn-oscuro self-start">{textos.link} <ArrowRight size={17} /></a>
    </div>
  );
}

export default function Funciones() {
  const { t, i18n } = useTranslation();
  const lng = idioma(i18n.language);
  const pasos = t('landing.steps.items', { returnObjects: true });

  return (
    <section id="funciones" className="lp-diferido mx-auto max-w-6xl px-3 py-12 sm:px-5 sm:py-16">
      <span id="features" className="block" aria-hidden="true" />
      <div className="flex flex-col items-center gap-4 text-center md:flex-row md:justify-between md:text-left">
        <h2 className="lp-h2">{t('landing.features.title')}</h2>
        <div className="flex items-end gap-1">
          <Bocadillo pico="der" className="mb-10 max-w-[230px] text-left">{t('landing.features.bubble')}</Bocadillo>
          <Chibi ancho={110} corazones={false} />
        </div>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {TARJETAS.map(({ id, Icono, color, bola }, i) => {
          const textos = t(`landing.features.cards.${id}`, { returnObjects: true }) || {};
          return (
            <Revelar key={id} retraso={(i % 2) * 0.1} className={`lp-tarjeta ${color} flex flex-col gap-5 p-6 sm:p-7`} style={{ '--bola': bola }}>
              <div className="flex items-center gap-3">
                <span className="lp-bola"><Icono size={22} strokeWidth={2.3} /></span>
                <h3 className="lp-titulo text-2xl">{textos.title}</h3>
              </div>
              <ul className="flex flex-col gap-2.5">
                {(Array.isArray(textos.points) ? textos.points : []).map((p) => (
                  <li key={p} className="lp-punto"><Check size={17} strokeWidth={3} />{p}</li>
                ))}
              </ul>
              <div className="mt-auto flex flex-col"><Muestra id={id} textos={textos} lng={lng} /></div>
            </Revelar>
          );
        })}
      </div>

      {/* Cómo se empieza */}
      <div className="lp-tarjeta lp-color-lila relative mt-10 overflow-hidden p-6 sm:p-8">
        <Adorno tam={18} color="#ffffff" style={{ top: 18, right: 24, '--d': '.5s' }} />
        <Adorno forma="estrella" tam={14} color="#f5a6d4" style={{ bottom: 18, right: 60, '--d': '1.4s' }} />
        <h3 className="lp-titulo text-center text-3xl md:text-left">{t('landing.steps.title')}</h3>
        <ol className="mt-6 grid gap-5 md:grid-cols-3">
          {(Array.isArray(pasos) ? pasos : []).map((p, i) => (
            <li key={p.t} className="flex items-start gap-3.5">
              <span className="lp-numero" style={{ '--bola': PASOS[i % PASOS.length] }}>{i + 1}</span>
              <span>
                <span className="block font-semibold">{p.t}</span>
                <span className="lp-suave block text-sm">{p.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
