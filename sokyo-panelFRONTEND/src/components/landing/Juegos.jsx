// Juegos — «tal como sale en Discord»: cada juego con la imagen REAL que dibuja el
// bot (public/juegos, sacadas con scripts/landing/generarJuegos.js) dentro de un
// mensaje de Discord con su texto y sus botones de verdad. Textos vía i18n (landing.games).
import { useTranslation } from 'react-i18next';
import { Swords, Layers, PawPrint, Home, Dices, ArrowRight } from 'lucide-react';
import Revelar from './Revelar';

// Va en la dirección de cada imagen: si se rehacen, súbela.
const VERSION = 1;
const JUEGOS = [
  { id: 'combate', Icono: Swords, color: '#f87171', ancho: 720, alto: 400 },
  { id: 'carta', Icono: Layers, color: '#a78bfa', ancho: 450, alto: 675, vertical: true },
  { id: 'mascota', Icono: PawPrint, color: '#34d399', ancho: 760, alto: 380 },
  { id: 'casa', Icono: Home, color: '#fbbf24', ancho: 760, alto: 440 },
];

// «**negrita**» y «@mención» del texto de Discord.
function Texto({ s }) {
  return s.split('\n').map((linea, i) => (
    <p key={i}>
      {linea.split(/(\*\*[^*]+\*\*|@\w+)/).map((p, j) => (p.startsWith('**') ? <strong key={j}>{p.slice(2, -2)}</strong> : p.startsWith('@') ? <span key={j} className="lx-dc-mencion">{p}</span> : p))}
    </p>
  ));
}

function MensajeDiscord({ juego, textos, lng }) {
  const { id, ancho, alto, vertical } = juego;
  return (
    <div className="lx-dc" role="img" aria-label={textos.alt}>
      <img src="/assets/logo-96.webp" alt="" width="40" height="40" loading="lazy" decoding="async" className="lx-dc-avatar" />
      <div className="min-w-0 flex-1">
        <p className="lx-dc-cabecera"><b>Sokyo</b> <span className="lx-dc-app">APP</span></p>
        <div className="lx-dc-texto"><Texto s={textos.text || ''} /></div>
        <img
          src={`/juegos/${lng}-${id}.webp?v=${VERSION}`} alt="" width={ancho} height={alto} loading="lazy" decoding="async"
          className={`lx-dc-imagen ${vertical ? 'lx-dc-vertical' : ''}`}
        />
        <div className="lx-dc-botones" aria-hidden="true">
          {(Array.isArray(textos.botones) ? textos.botones : []).map(([emoji, etiqueta, estilo]) => (
            <span key={etiqueta} className={`lx-dc-boton lx-dc-${estilo}`}>{emoji} {etiqueta}{estilo === 'menu' ? ' ▾' : ''}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Juegos() {
  const { t, i18n } = useTranslation();
  const lng = String(i18n.language || '').startsWith('en') ? 'en' : 'es';
  return (
    <section id="juegos" className="lx-diferido relative mx-auto max-w-7xl px-5 py-24 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <span className="lx-etiqueta">{t('landing.games.eyebrow')}</span>
        <h2 className="mt-5 text-4xl font-extrabold tracking-tight text-fg sm:text-5xl">
          {t('landing.games.title')} <span className="lx-texto">{t('landing.games.titleHighlight')}</span>
        </h2>
        <p className="mt-4 text-lg text-muted">{t('landing.games.subtitle')}</p>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-2">
        {JUEGOS.map((j, i) => {
          const textos = t(`landing.games.items.${j.id}`, { returnObjects: true }) || {};
          return (
            <Revelar key={j.id} retraso={(i % 2) * 0.08} className="flex">
              <article className="lx-card flex w-full flex-col gap-4 p-4 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="lx-orbe h-11 w-11 rounded-2xl" style={{ '--orbe': j.color }}><j.Icono size={20} /></span>
                  <div className="min-w-0">
                    <h3 className="text-xl font-extrabold text-fg">{textos.title}</h3>
                    <p className="mt-1 text-sm text-muted">{textos.line}</p>
                  </div>
                </div>
                <div className="mt-auto"><MensajeDiscord juego={j} textos={textos} lng={lng} /></div>
              </article>
            </Revelar>
          );
        })}
      </div>

      <p className="mx-auto mt-8 flex max-w-2xl items-center justify-center gap-2 text-center text-sm text-muted">
        <Dices size={16} className="shrink-0 text-amber-300" /> {t('landing.games.casino')}
      </p>
      <a href="#features" className="mx-auto mt-4 flex w-fit items-center gap-1.5 text-sm font-bold text-sky-300 hover:underline">{t('landing.games.cta')} <ArrowRight size={15} /></a>
    </section>
  );
}
