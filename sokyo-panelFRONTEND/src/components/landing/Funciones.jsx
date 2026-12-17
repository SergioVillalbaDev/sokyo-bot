// «Lo que te quita de encima»: seis funciones para quien lleva el servidor. A un lado el
// selector (nombre y una línea); al otro, el producto de verdad en grande (vídeos y capturas
// reales) que cambia al elegir o pasar el ratón. En el móvil, textos deslizables y debajo la
// frase. Debajo, el índice real del menú (Mapa.jsx). Textos vía i18n (landing.features).
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { APK_URL, APK_MB } from '../../lib/appMovil';
import { URL_CUENTA } from '../../lib/landingConfig';
import { captura, capturaMovil, ANCHO, ALTO, ANCHO_MOVIL, ALTO_MOVIL } from './capturas';
import VideoDemo from '../VideoDemo';
import Mapa from './Mapa';

// video: public/videos/<idioma>-<video>.mp4. ancla: enlaces antiguos (#mi-cuenta, #app).
const PUNTOS = [
  { id: 'tickets', video: 'tickets' },
  { id: 'moderacion', video: 'automod' },
  { id: 'entrada', video: 'bienvenidas' },
  { id: 'staff', captura: 'acceso' },
  { id: 'cuenta', video: 'micuenta', movil: 'cuenta', ancla: 'mi-cuenta', enlace: URL_CUENTA },
  { id: 'movil', moviles: ['inicio', 'cuenta'], ancla: 'app', enlace: APK_URL, descarga: true },
];

const desdeHash = () => {
  const h = typeof window === 'undefined' ? '' : window.location.hash.replace('#', '');
  const i = PUNTOS.findIndex((p) => p.ancla === h);
  return i < 0 ? 0 : i;
};

// Lo que se ve de cada función: vídeo, captura o móviles.
function Escena({ p, alt, lng }) {
  if (p.moviles) {
    return (
      <div className="sl-losa"><div className="sl-figura sl-escena sl-escena-moviles">
        {p.moviles.map((n, k) => {
          const m = capturaMovil(lng, n);
          return (
            <div key={n} className={`sl-movil sl-movil-escena ${k ? 'sl-movil-2' : ''}`}>
              <img src={m.src} srcSet={m.srcSet} sizes="(min-width: 1024px) 220px, 40vw" alt={k ? '' : alt} width={ANCHO_MOVIL} height={ALTO_MOVIL} loading="lazy" decoding="async" />
            </div>
          );
        })}
      </div></div>
    );
  }
  if (p.captura) {
    const c = captura(lng, p.captura);
    return (
      <div className="sl-losa sl-losa-oro"><div className="sl-figura sl-escena">
        <img src={c.src} srcSet={c.srcSet} sizes="(min-width: 1024px) 760px, 92vw" alt={alt} width={ANCHO} height={ALTO} loading="lazy" decoding="async" />
      </div></div>
    );
  }
  const m = p.movil && capturaMovil(lng, p.movil);
  return (
    <div className={`sl-losa sl-losa-oro relative ${m ? 'mb-8' : ''}`}>
      <div className="sl-figura sl-escena"><VideoDemo key={`${p.video}-${lng}`} id={p.video} alt={alt} /></div>
      {m && (
        <div className="sl-movil sl-movil-encima">
          <img src={m.src} srcSet={m.srcSet} sizes="(min-width: 1024px) 150px, 90px" alt="" width={ANCHO_MOVIL} height={ALTO_MOVIL} loading="lazy" decoding="async" />
        </div>
      )}
    </div>
  );
}

export default function Funciones() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const mb = APK_MB.toLocaleString(lng?.startsWith('en') ? 'en' : 'es');
  const [activa, setActiva] = useState(desdeHash);
  const botones = useRef([]);
  const p = PUNTOS[activa];
  const x = t(`landing.features.items.${p.id}`, { returnObjects: true, mb }) || {};

  // Un enlace antiguo (#mi-cuenta, #app) abre su función.
  useEffect(() => {
    const alHash = () => setActiva(desdeHash());
    window.addEventListener('hashchange', alHash);
    return () => window.removeEventListener('hashchange', alHash);
  }, []);

  // Flechas del teclado entre funciones (patrón de pestañas accesibles).
  const alTeclado = (e) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const destino = e.key === 'Home' ? 0 : e.key === 'End' ? PUNTOS.length - 1 : paso ? (activa + paso + PUNTOS.length) % PUNTOS.length : null;
    if (destino === null) return;
    e.preventDefault();
    setActiva(destino);
    botones.current[destino]?.focus();
  };

  const enlace = p.enlace && x.link && (
    <a href={p.enlace} {...(p.descarga ? { download: true } : {})} className="sl-enlace inline-flex items-center gap-1 text-[15px] font-semibold">
      {x.link} <ArrowRight size={14} />
    </a>
  );

  return (
    <section id="features" className="sl-diferido sl-seccion sl-banda-2 sl-seccion-mapa">
      <div className="sl-caja">
        <div className="grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div className="lg:col-span-7">
            <p className="sl-indice sl-mono"><i className="sl-rombo text-[10px]" /><b>02</b> {t('landing.features.eyebrow')}</p>
            <h2 className="sl-titular mt-5 text-[clamp(2rem,4vw,3.1rem)]">{t('landing.features.title')}</h2>
          </div>
          <p className="sl-texto max-w-md lg:col-span-5">{t('landing.features.subtitle')}</p>
        </div>

        <div className="mt-10 grid gap-8 lg:mt-14 lg:grid-cols-12 lg:gap-14">
          <div className="min-w-0 lg:order-2 lg:col-span-5">
            <div role="tablist" aria-label={t('landing.features.eyebrow')} onKeyDown={alTeclado}
              className="sl-deslizable -mx-5 flex gap-5 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:pb-0">
              {PUNTOS.map((q, i) => {
                const y = t(`landing.features.items.${q.id}`, { returnObjects: true, mb }) || {};
                return (
                  <button
                    key={q.id} ref={(el) => { botones.current[i] = el; }} type="button" role="tab" id={`func-tab-${q.id}`}
                    aria-selected={i === activa} aria-controls="func-panel" tabIndex={i === activa ? 0 : -1}
                    onClick={() => setActiva(i)}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActiva(i); }}
                    className="sl-func"
                  >
                    <span className="sl-func-n sl-mono max-lg:hidden">{String(i + 1).padStart(2, '0')}</span>
                    <span className="min-w-0">
                      <span className="sl-func-t">{y.title}</span>
                      <span className="sl-func-d max-lg:hidden">{y.desc}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div id="func-panel" role="tabpanel" aria-labelledby={`func-tab-${p.id}`} className="min-w-0 lg:order-1 lg:col-span-7">
            <span id="mi-cuenta" className="relative -top-24 block h-0" aria-hidden="true" /><span id="app" className="relative -top-24 block h-0" aria-hidden="true" />
            <Escena key={`${p.id}-${lng}`} p={p} alt={x.alt || ''} lng={lng} />
            <div className={`mt-6 flex flex-col gap-3 ${x.detail || enlace ? 'lg:mt-10' : 'lg:mt-0'}`}>
              <h3 className="sl-titular text-[22px] leading-[1.15] lg:hidden">{x.title}</h3>
              <p className="sl-texto text-[16px] lg:hidden">{x.desc}</p>
              {x.detail && <p className="sl-mono sl-hielo">{x.detail}</p>}
              {enlace}
            </div>
          </div>
        </div>
      </div>
      <Mapa />
    </section>
  );
}
