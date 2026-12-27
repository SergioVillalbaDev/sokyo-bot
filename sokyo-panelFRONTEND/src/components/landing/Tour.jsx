// «Así es por dentro»: el panel en vídeos reales (en bucle, como un GIF), uno
// por parte. A la izquierda la lista de partes; a la derecha el vídeo dentro de
// una ventana de navegador, qué se hace ahí y dónde está en el menú. Textos vía i18n (landing.tour); vídeos en
// public/videos (lib/videos.js).
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EnlacePanel } from './Marcos';
import VideoDemo from '../VideoDemo';

// video = public/videos/<idioma>-<video>.mp4
const PESTANAS = [
  { id: 'inicio', video: 'inicio' },
  { id: 'tickets', video: 'tickets' },
  { id: 'moderacion', video: 'automod' },
  { id: 'bienvenidas', video: 'bienvenidas' },
  { id: 'niveles', video: 'niveles' },
  { id: 'sorteos', video: 'sorteos' },
  { id: 'solicitudes', video: 'solicitudes' },
  { id: 'reportes', video: 'reportes' },
  { id: 'sugerencias', video: 'sugerencias' },
  { id: 'encuestas', video: 'encuestas' },
  { id: 'confesiones', video: 'confesiones' },
  { id: 'canales', video: 'canales' },
  { id: 'micuenta', video: 'micuenta' },
  { id: 'analitica', video: 'analitica', pro: true },
  { id: 'buscador', video: 'buscador' },
];

export default function Tour({ onEnterDashboard }) {
  const { t, i18n } = useTranslation();
  const [activa, setActiva] = useState(0);
  const botones = useRef([]);
  const p = PESTANAS[activa];
  const textos = t(`landing.tour.tabs.${p.id}`, { returnObjects: true }) || {};

  // Flechas del teclado entre pestañas (patrón de pestañas accesibles).
  const alTeclado = (e) => {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const destino = e.key === 'Home' ? 0 : e.key === 'End' ? PESTANAS.length - 1 : paso ? (activa + paso + PESTANAS.length) % PESTANAS.length : null;
    if (destino === null) return;
    e.preventDefault();
    setActiva(destino);
    botones.current[destino]?.focus();
  };

  return (
    <section id="panel" className="sl-diferido sl-seccion sl-niebla">
      <div className="sl-caja grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-4">
          <p className="sl-rotulo">{t('landing.tour.eyebrow')}</p>
          <h2 className="sl-titular mt-4 text-[clamp(2.1rem,4.2vw,3.2rem)]">{t('landing.tour.title')}</h2>
          <p className="sl-texto mt-5 max-w-md">{t('landing.tour.subtitle')}</p>

          <div role="tablist" aria-label={t('landing.tour.eyebrow')} onKeyDown={alTeclado}
            className="sl-deslizable -mx-5 mt-8 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:mt-10 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0">
            {PESTANAS.map((pe, i) => (
              <button
                key={pe.id} ref={(el) => { botones.current[i] = el; }} type="button" role="tab" id={`tour-tab-${pe.id}`}
                aria-selected={i === activa} aria-controls="tour-panel" tabIndex={i === activa ? 0 : -1}
                onClick={() => setActiva(i)} className="sl-pestana"
              >
                <span className="sl-mono hidden w-6 shrink-0 opacity-70 lg:inline">{String(i + 1).padStart(2, '0')}</span>
                <span>{t(`landing.tour.tabs.${pe.id}.label`)}</span>
                {pe.pro && <span className="sl-pro">PRO</span>}
              </button>
            ))}
          </div>
        </div>

        <div id="tour-panel" role="tabpanel" aria-labelledby={`tour-tab-${p.id}`} className="min-w-0 lg:col-span-8 lg:pt-2">
          <div className="sl-ventana">
            <div className="sl-ventana-barra" aria-hidden="true"><i /><i /><i /><span>dashboard.sokyo.studio/panel</span></div>
            {/* La key cambia con la pestaña (y el idioma): cada vídeo empieza desde el principio. */}
            <VideoDemo key={`${p.video}-${i18n.language}`} id={p.video} alt={textos.alt || ''} />
          </div>
          <p className="sl-mono sl-gris mt-5">{t('landing.tour.where')} {textos.where}</p>

          <div className="mt-8 grid gap-6 md:grid-cols-[1fr_1fr] md:gap-10">
            <h3 className="sl-titular text-[24px] leading-[1.15]">{textos.title}</h3>
            <ul className="sl-rayas grid gap-3 text-[15px]">
              {(Array.isArray(textos.points) ? textos.points : []).map((txt) => <li key={txt}>{txt}</li>)}
            </ul>
          </div>
          <EnlacePanel onEnterDashboard={onEnterDashboard} className="sl-btn sl-btn-chico mt-9">{t('landing.tour.cta')}</EnlacePanel>
        </div>
      </div>
    </section>
  );
}
