// Juegos: una losa carbón con rayas difuminadas. Cada juego, como sale en Discord:
// la imagen REAL que dibuja el bot (public/juegos, scripts/landing/generarJuegos.js)
// dentro de un mensaje con su texto y sus botones de verdad. Textos vía i18n (landing.games).
import { useTranslation } from 'react-i18next';

// Va en la dirección de cada imagen: si se rehacen, súbela.
const VERSION = 2;
// Retícula asimétrica: el combate ancho arriba con la carta (vertical) al lado; debajo, mascota y casa.
const JUEGOS = [
  { id: 'combate', ancho: 720, alto: 400, col: 'lg:col-span-7' },
  { id: 'carta', ancho: 450, alto: 675, vertical: true, col: 'lg:col-span-5' },
  { id: 'mascota', ancho: 760, alto: 380, col: 'lg:col-span-6' },
  { id: 'casa', ancho: 760, alto: 440, col: 'lg:col-span-6' },
];

// «**negrita**» y «@mención» del texto de Discord.
function Texto({ s }) {
  return s.split('\n').map((linea, i) => (
    <p key={i}>
      {linea.split(/(\*\*[^*]+\*\*|@\w+)/).map((p, j) => (p.startsWith('**') ? <strong key={j}>{p.slice(2, -2)}</strong> : p.startsWith('@') ? <span key={j} className="sl-dc-mencion">{p}</span> : p))}
    </p>
  ));
}

function MensajeDiscord({ juego, textos, lng, hoy }) {
  const { id, ancho, alto, vertical } = juego;
  return (
    <div className="sl-dc" role="img" aria-label={textos.alt}>
      <img src="/assets/logo-96.webp" alt="" width="40" height="40" loading="lazy" decoding="async" className="sl-dc-avatar" />
      <div className="min-w-0 flex-1">
        <p className="sl-dc-cabecera"><b className="font-semibold">Sokyo</b> <span className="sl-dc-app">APP</span> <span className="sl-dc-hora">{hoy}</span></p>
        <div className="sl-dc-texto"><Texto s={textos.text || ''} /></div>
        <img
          src={`/juegos/${lng}-${id}.webp?v=${VERSION}`} alt="" width={ancho} height={alto} loading="lazy" decoding="async"
          className={`sl-dc-imagen ${vertical ? 'sl-dc-vertical' : ''}`}
        />
        <div className="sl-dc-botones" aria-hidden="true">
          {(Array.isArray(textos.botones) ? textos.botones : []).map(([emoji, etiqueta, estilo]) => (
            <span key={etiqueta} className={`sl-dc-boton sl-dc-${estilo}`}>{emoji} {etiqueta}{estilo === 'menu' ? ' ▾' : ''}</span>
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
    <section id="juegos" className="sl-diferido sl-losa-oscura sl-sobre-oscuro my-10 py-20 lg:my-16 lg:py-28">
      <div className="sl-caja relative">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="sl-rotulo">{t('landing.games.eyebrow')}</p>
            <h2 className="sl-titular mt-4 text-[clamp(2.1rem,4.4vw,3.4rem)]">{t('landing.games.title')}</h2>
          </div>
          <p className="sl-texto lg:col-span-4 lg:col-start-9 lg:self-end">{t('landing.games.subtitle')}</p>
        </div>

        <div className="mt-14 grid gap-x-8 gap-y-14 lg:mt-20 lg:grid-cols-12">
          {JUEGOS.map((j, i) => {
            const textos = t(`landing.games.items.${j.id}`, { returnObjects: true }) || {};
            return (
              <article key={j.id} className={`flex min-w-0 flex-col ${j.col}`}>
                <div className="flex items-baseline gap-3">
                  <span className="sl-mono text-[#9d9da1]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="sl-titular text-[22px] leading-tight">{textos.title}</h3>
                </div>
                <p className="sl-texto mt-2 max-w-xl text-[15px]">{textos.line}</p>
                <div className="sl-juego mt-5"><MensajeDiscord juego={j} textos={textos} lng={lng} hoy={t('landing.games.today')} /></div>
                {textos.caption && <p className="sl-mono mt-3 text-[#9d9da1]">{textos.caption}</p>}
              </article>
            );
          })}
        </div>

        <p className="sl-cristal mt-16 max-w-3xl px-6 py-5 text-[15px] leading-relaxed text-[#e4e4e2] sm:px-8 sm:py-6 lg:mt-20">{t('landing.games.casino')}</p>
      </div>
    </section>
  );
}
