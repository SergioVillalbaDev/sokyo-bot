// «Sokyo Music»: un reproductor de verdad para enseñar la música del bot.
// Carátula (Sokyo con cascos), título y artista, ecualizador, barra de avance
// que se puede mover, botones y la cola. Las canciones son de ejemplo y no suenan:
// solo corre el tiempo. Empieza sola al verse (salvo con «reducir movimiento») y
// se para si sale de la pantalla. Textos en landing.music.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, SkipBack, SkipForward, Heart, Repeat, Music, Crown } from 'lucide-react';
import { Adorno, Imagen } from './piezas';

// Alturas de las barras del ecualizador (en %), como la onda de la maqueta.
const ONDA = [22, 30, 18, 40, 26, 55, 34, 78, 48, 92, 60, 36, 70, 100, 64, 44, 82, 58, 30, 66, 88, 52, 74, 40, 28, 46, 24, 34];
// Color de la miniatura de cada canción de la cola.
const COLORES = ['#a690e2', '#f08cc6', '#7fb6ea', '#b89cf0', '#e7a0d0'];

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sinMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Musica() {
  const { t } = useTranslation();
  const lista = t('landing.music.songs', { returnObjects: true });
  const canciones = Array.isArray(lista) && lista.length ? lista : [{ t: 'Sokyo', a: 'Sokyo', d: 180 }];

  const [actual, setActual] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const [sonando, setSonando] = useState(false);
  const [visible, setVisible] = useState(false);
  const [meGusta, setMeGusta] = useState(false);
  const [repetir, setRepetir] = useState(false);
  // Al cambiar de canción o mover la barra a mano, la barra salta sin animarse.
  const [salto, setSalto] = useState(0);
  const caja = useRef(null);
  const yaEmpezo = useRef(false);
  // Copia de `segundos` para el reloj (se apunta siempre a la vez que el estado).
  const reloj = useRef(0);
  const ponerSegundos = (s) => { reloj.current = s; setSegundos(s); };

  const cancion = canciones[actual % canciones.length];
  const duracion = cancion.d;

  // Se ve / no se ve: el tiempo solo corre en pantalla; la primera vez, empieza sola.
  useEffect(() => {
    const el = caja.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    // Por lo que se ve en píxeles, no en proporción: en el móvil tumbado la caja es
    // mucho más alta que la pantalla y nunca llegaría a verse «un 35 %».
    const obs = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      const bastante = e.intersectionRect.height >= Math.min(220, window.innerHeight * 0.4);
      if (bastante && !yaEmpezo.current) {
        yaEmpezo.current = true;
        if (!sinMovimiento()) setSonando(true);
      }
    }, { threshold: [0, 0.05, 0.1, 0.2, 0.3, 0.5] });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const ir = (i) => { setActual((i + canciones.length) % canciones.length); ponerSegundos(0); setSalto((n) => n + 1); };

  // El reloj: un segundo cada segundo mientras suena y se ve. Al acabar, la siguiente (o la misma, con «Repetir»).
  useEffect(() => {
    if (!sonando || !visible) return undefined;
    const id = setInterval(() => {
      const s = reloj.current + 1;
      reloj.current = s < duracion ? s : 0;
      setSegundos(reloj.current);
      if (s < duracion) return;
      setSalto((n) => n + 1);
      if (!repetir) setActual((a) => (a + 1) % canciones.length);
    }, 1000);
    return () => clearInterval(id);
  }, [sonando, visible, duracion, repetir, canciones.length]);

  const avance = Math.min(1, segundos / duracion);
  const enMarcha = sonando && visible;

  return (
    <section id="musica" className="lp-diferido mx-auto max-w-6xl px-3 py-14 sm:px-5 sm:py-20">
      <div ref={caja} className={`lp-musica ${enMarcha ? 'lp-sonando' : ''}`}>
        <Adorno forma="nota" color="#ffffff" tam={26} className="lp-flota" style={{ top: 22, right: 26, '--d': '.4s' }} />
        <Adorno forma="destello" color="#ffffff" tam={16} style={{ top: 70, right: 80, '--d': '1.1s' }} />
        <Adorno forma="corazon" color="#f7b6dc" tam={16} className="lp-flota" style={{ top: 18, left: '46%', '--d': '1.8s' }} />

        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 className="lp-musica-titulo">{t('landing.music.title')}</h2>
          <div className="max-w-md md:text-right">
            <p className="text-[15px] leading-relaxed">{t('landing.music.text')}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold"><Crown size={15} className="text-[#c0529a]" aria-hidden="true" /> {t('landing.music.pro')}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_320px]">
          {/* Reproductor */}
          <div className="lp-musica-panel flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="lp-portada">
                <span className="lp-onda" />
                <span className="lp-onda" style={{ '--d': '1.1s' }} />
                <span className="lp-aro"><Imagen nombre="cascos" sizes="(min-width: 768px) 230px, 32vw" alt={t('landing.music.coverAlt')} /></span>
                <span className="lp-notas" aria-hidden="true">
                  <Adorno forma="nota" tam={18} className="lp-nota" style={{ top: '4%', right: '0%', '--d': '0s' }} />
                  <Adorno forma="nota" tam={14} className="lp-nota" style={{ top: '30%', left: '-4%', '--d': '1s', '--x': '-10px' }} />
                  <Adorno forma="corazon" color="#f7b6dc" tam={14} className="lp-nota" style={{ top: '0%', left: '30%', '--d': '2s' }} />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="lp-musica-suave text-xs font-semibold uppercase tracking-wider">{t('landing.music.nowPlaying')}</p>
                <p className="lp-titulo mt-1 truncate text-2xl sm:text-3xl">{cancion.t}</p>
                <p className="lp-musica-suave truncate text-sm">{cancion.a}</p>
                <div className="lp-eq mt-3 hidden sm:flex" aria-hidden="true">
                  {ONDA.map((h, i) => <i key={i} style={{ '--h': `${h}%`, '--d': `${-(i % 7) * 0.13}s`, '--v': `${0.55 + (i % 5) * 0.12}s` }} />)}
                </div>
              </div>
            </div>
            <div className="lp-eq sm:hidden" aria-hidden="true">
              {ONDA.map((h, i) => <i key={i} style={{ '--h': `${h}%`, '--d': `${-(i % 7) * 0.13}s`, '--v': `${0.55 + (i % 5) * 0.12}s` }} />)}
            </div>

            {/* Barra de avance (se puede arrastrar o mover con las flechas) */}
            <div>
              <div className="lp-progreso-zona">
                <div className="lp-progreso">
                  <span key={salto} className={`lp-progreso-lleno ${enMarcha ? 'lp-corre' : ''}`} style={{ transform: `scaleX(${avance})` }} />
                </div>
                <input
                  type="range" min={0} max={duracion} step={1} value={segundos} aria-label={t('landing.music.progress')} aria-valuetext={`${mmss(segundos)} / ${mmss(duracion)}`}
                  onChange={(e) => { ponerSegundos(Number(e.target.value)); setSalto((n) => n + 1); }}
                />
              </div>
              <div className="lp-musica-suave -mt-2 flex justify-between text-xs font-semibold tabular-nums"><span>{mmss(segundos)}</span><span>{mmss(duracion)}</span></div>
            </div>

            <div className="flex items-center justify-center gap-2 sm:gap-4">
              <button type="button" onClick={() => setMeGusta((v) => !v)} aria-pressed={meGusta} aria-label={t('landing.music.like')} className={`lp-ctrl ${meGusta ? 'lp-ctrl-on' : ''}`}>
                <Heart size={21} fill={meGusta ? 'currentColor' : 'none'} />
              </button>
              <button type="button" onClick={() => ir(actual - 1)} aria-label={t('landing.music.prev')} className="lp-ctrl"><SkipBack size={24} fill="currentColor" /></button>
              <button type="button" onClick={() => setSonando((v) => !v)} aria-label={sonando ? t('landing.music.pause') : t('landing.music.play')} className="lp-ctrl lp-play">
                {sonando ? <Pause size={28} fill="currentColor" /> : <Play size={28} fill="currentColor" className="ml-1" />}
              </button>
              <button type="button" onClick={() => ir(actual + 1)} aria-label={t('landing.music.next')} className="lp-ctrl"><SkipForward size={24} fill="currentColor" /></button>
              <button type="button" onClick={() => setRepetir((v) => !v)} aria-pressed={repetir} aria-label={t('landing.music.repeat')} className={`lp-ctrl ${repetir ? 'lp-ctrl-on' : ''}`}>
                <Repeat size={21} />
              </button>
            </div>
          </div>

          {/* Cola */}
          <div className="lp-musica-panel p-3 sm:p-4">
            <p className="lp-titulo px-2 pb-2 pt-1 text-xl">{t('landing.music.queue')}</p>
            <ol className="lp-cola flex flex-col gap-1">
              {canciones.map((c, i) => {
                const esta = i === actual % canciones.length;
                return (
                  <li key={c.t}>
                    <button type="button" onClick={() => { ir(i); setSonando(true); }} aria-current={esta ? 'true' : undefined} className={esta ? 'lp-actual' : ''}>
                      <span className="lp-mini" style={{ '--bola': COLORES[i % COLORES.length] }}>
                        {esta && enMarcha
                          ? <span className="lp-mini-eq" aria-hidden="true"><i /><i style={{ '--d': '-.3s' }} /><i style={{ '--d': '-.55s' }} /></span>
                          : <Music size={17} aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{c.t}</span>
                        <span className="lp-musica-suave block truncate text-xs">{c.a}</span>
                      </span>
                      <span className="lp-musica-suave text-xs font-semibold tabular-nums">{mmss(c.d)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="lp-musica-suave px-2 pt-3 text-xs">{t('landing.music.sample')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
