// El perfil a lo ancho (2.9.25, la maqueta de PC de la propietaria): la página entera /cuenta en el
// ordenador. Arriba la portada con la burbuja, la foto montada a la izquierda, el nombre, las
// etiquetas en fila, la cápsula del servidor y el lápiz. Abajo a la izquierda, la tarjeta de la
// recompensa diaria, las cifras y «Mis servidores»; a la derecha, los botones-widget y el visor.
// La versión estrecha (TarjetaPerfil) sigue en el móvil y en la ventanita del panel.
// 2.9.33: todo cabe en el alto de la ventana (100dvh), sin bajar: la portada y la foto se encogen con
// el alto disponible y los bloques de abajo ocupan lo que queda; solo se desplazan por dentro la lista
// de servidores, la columna de widgets (si ni apretados caben) y el visor.
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, HardDrive, HelpCircle, Loader2, Mic, Crown, Gift } from 'lucide-react';
import { WIDGETS, ESTADOS_ACTIVOS, estiloNombre, fondoAvatar, cabeEnVisor, leerWidgetVisor, guardarWidgetVisor } from './perfilDatos';
import { Foto, Inicial } from './TarjetaPerfil';
import VisorWidget from './VisorWidget';
import useDiario from './useDiario';
import IconoWidget from './IconoWidget';
import OtrasSecciones from './OtrasSecciones';
import useNochePerfil from './nochePerfil';
import InterruptorNoche from '../landing/InterruptorNoche';
import { fmtCorto, fmtEspera } from '../portal/portalUtils';

function CabeceraAncha({ datos, onEditar, onTutorial, noche, onNoche }) {
  const { t } = useTranslation();
  const { perfil, discord, servidorActual } = datos;
  const avatar = perfil.avatar?.url ? perfil.avatar : { url: discord.avatar || '/assets/logo-160.webp', x: 50, y: 50, zoom: 1 };
  const estado = perfil.estado || {};
  const hayEstado = !!(estado.texto || estado.emoji || estado.imagen);
  const nombre = perfil.nombre?.texto || discord.nombre;
  const editar = (tab) => () => onEditar?.(tab);

  return (
    <div className="relative">
      <div className="relative" data-tuto="portada">
        <div className="pf-portada h-[clamp(96px,min(17vw,calc(40dvh-165px)),270px)] w-full" style={perfil.portada?.url ? undefined : { background: 'linear-gradient(135deg, #3d355e 0%, #4a3f78 55%, #5b4b94 100%)' }}>
          <Foto img={perfil.portada} />
        </div>
        {onTutorial && (
          <button type="button" onClick={onTutorial} className="pf-foco absolute right-3.5 top-3.5 grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white transition-transform hover:scale-110" aria-label={t('perfil.tutorial.ver')} title={t('perfil.tutorial.ver')}>
            <HelpCircle size={19} />
          </button>
        )}
        {/* Burbuja de estado a la izquierda de la foto, con las bolitas hacia ella (apagada si !ESTADOS_ACTIVOS) */}
        {ESTADOS_ACTIVOS && <button
          type="button" onClick={editar('estado')} data-tuto="estado"
          className="pf-burbuja pf-foco bottom-[30%] left-[clamp(16px,2.5vw,40px)] !max-w-[min(210px,calc(var(--pf-col)-24px))]"
          aria-label={t('perfil.estado.editar')} title={estado.texto || undefined}
        >
          {estado.imagen ? <img src={estado.imagen} alt="" className="pf-mini" loading="lazy" /> : estado.emoji ? <span className="pf-emoji">{estado.emoji}</span> : null}
          <span className={`min-w-0 truncate ${hayEstado ? '' : 'text-[#9b87e0]'}`}>{estado.texto || (hayEstado ? '' : t('perfil.estado.vacio'))}</span>
        </button>}
      </div>

      {/* Fila de debajo: cápsula | foto (montada sobre la portada) | nombre y etiquetas | lápiz */}
      <div className="grid grid-cols-[var(--pf-col)_var(--pf-foto)_minmax(0,1fr)_auto] items-start gap-x-5 px-1">
        <div className="min-w-0 pt-3" data-tuto="servidor">
          {servidorActual ? (
            <span className="pf-capsula !py-2 !text-[13px]" title={servidorActual.enVoz ? t('perfil.servidor.enVoz', { nombre: servidorActual.nombre }) : t('perfil.servidor.ahora', { nombre: servidorActual.nombre })}>
              {servidorActual.icono ? <img src={servidorActual.icono} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" /> : <Inicial nombre={servidorActual.nombre} className="h-7 w-7" />}
              <span className="min-w-0 truncate">{servidorActual.nombre}</span>
              {servidorActual.enVoz && <Mic size={13} className="shrink-0 text-[#fcd34d]" />}
            </span>
          ) : <span className="pf-capsula !py-2 opacity-70"><Inicial nombre="?" className="h-7 w-7" /><span className="truncate">{t('perfil.servidor.ninguno')}</span></span>}
        </div>

        <div className="relative z-10 -mt-[calc(var(--pf-foto)*0.62)]" data-tuto="foto">
          <div className="pf-avatar h-[var(--pf-foto)] w-[var(--pf-foto)]" style={fondoAvatar(perfil.fondoAvatar)}>
            <Foto img={avatar} alt={nombre} />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 pt-2.5">
          <div className="min-w-0 max-w-full">
            <h2 className="pf-titulo text-[clamp(24px,2.3vw,32px)] leading-tight [overflow-wrap:anywhere]"><span style={estiloNombre(perfil.nombre, noche)}>{nombre}</span></h2>
            <p className="text-sm font-medium text-[#6b6390]">@{discord.usuario}</p>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" data-tuto="etiquetas">
            {datos.etiquetas.map((e, i) => (
              <span key={`${e.origen}:${e.id || e.texto}:${i}`} className="pf-etiqueta" style={{ animationDelay: `${0.25 + i * 0.04}s` }}>
                {e.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: e.color }} />}
                <span className="min-w-0 truncate">{e.texto}</span>
              </span>
            ))}
            <button type="button" onClick={editar('etiquetas')} className="pf-etiqueta pf-foco !bg-transparent !text-[#6b5bb3] ring-2 ring-[#c9bdf3]" aria-label={t('perfil.etiquetas.anadir')}>
              <Plus size={12} /> {datos.etiquetas.length ? '' : t('perfil.etiquetas.anadir')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 pt-3">
          <InterruptorNoche noche={noche} onCambiar={onNoche} className="mr-2" />
          <button type="button" onClick={editar('fotos')} className="pf-boton-oscuro pf-foco !h-12 !min-w-[64px]" aria-label={t('perfil.editar')} title={t('perfil.editar')} data-tuto="editar">
            <span className="pf-ico pf-ico-escribir"><Pencil size={20} /></span>
          </button>
        </div>
      </div>
    </div>
  );
}

// `ctx`: lo que necesitan las pantallas del visor (ver VisorWidget). `onGrande(id)`: abrirla entera.
export default function PerfilAncho({ datos, resumen, onEditar, onDaily, onTutorial, onElegirServidor, onGrande, ctx, avisos = {} }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const { espera, disponible, reclamando, reclamar, bloqueado } = useDiario(resumen, onDaily);
  const servidores = datos.servidores || [];
  const widgets = (datos.perfil.widgets || []).filter((id) => WIDGETS[id]);
  const [elegido, setElegido] = useState(leerWidgetVisor);
  const botones = useRef({});
  const raiz = useRef(null);
  const [noche, setNoche] = useNochePerfil();
  // Alto: lo que queda de la ventana por debajo de donde empieza el perfil (la barra de arriba cambia con
  // el ancho), menos un margen abajo. offsetTop no cuenta la animación de entrada (transform).
  useLayoutEffect(() => {
    const medir = () => {
      let arriba = 0;
      for (let el = raiz.current; el; el = el.offsetParent) arriba += el.offsetTop;
      raiz.current?.style.setProperty('--pf-arriba', `${arriba + 12}px`);
    };
    medir();
    // También si cambia lo de arriba sin cambiar la ventana (llegan las letras, los avisos de la barra…).
    const obs = new ResizeObserver(medir);
    obs.observe(document.documentElement);
    document.fonts?.ready.then(medir).catch(() => {});
    window.addEventListener('resize', medir);
    return () => { obs.disconnect(); window.removeEventListener('resize', medir); };
  }, []);
  // El primero viene abierto; luego, el último elegido (si sigue entre tus widgets).
  const activo = widgets.includes(elegido) ? elegido : widgets[0];

  const elegir = (id, foco = false) => {
    setElegido(id);
    guardarWidgetVisor(id);
    if (foco) botones.current[id]?.focus();
  };
  const pulsar = (id) => (cabeEnVisor(id, ctx) ? elegir(id) : onGrande?.(id));
  // Pestañas en vertical: flechas arriba y abajo, Inicio y Fin.
  const tecla = (e) => {
    const enFoco = widgets.findIndex((id) => botones.current[id] === document.activeElement);
    const i = enFoco >= 0 ? enFoco : widgets.indexOf(activo);
    const destino = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: widgets.length - 1 }[e.key];
    if (destino == null) return;
    e.preventDefault();
    elegir(widgets[(destino + widgets.length) % widgets.length], true);
  };

  const cifras = [
    { valor: resumen ? resumen.totales?.nivelMax ?? 0 : '…', etiqueta: t('portal.home.statLevel') },
    { valor: resumen ? fmtCorto(resumen.oro, idioma) : '…', etiqueta: t('portal.home.statGold') },
    { valor: resumen ? fmtCorto(resumen.totales?.mensajes, idioma) : '…', etiqueta: t('portal.home.statMessages') },
  ];

  return (
    <div
      ref={raiz} className={`pf pf-hoja pf-ancho flex min-h-[540px] flex-col p-4 xl:p-5 ${noche ? 'pf-noche' : ''}`}
      style={{ '--pf-col': 'clamp(170px, 15vw, 230px)', '--pf-foto': 'clamp(120px, min(13vw, 19dvh), 190px)', height: 'calc(100dvh - var(--pf-arriba, 110px))' }}
    >
      <CabeceraAncha datos={datos} onEditar={onEditar} onTutorial={onTutorial} noche={noche} onNoche={setNoche} />

      <div className="mt-[clamp(12px,2.4dvh,24px)] grid min-h-0 flex-1 grid-cols-[minmax(300px,5fr)_minmax(0,8fr)] grid-rows-[minmax(0,1fr)] gap-5 xl:gap-7">
        {/* Izquierda: recompensa, cifras y servidores */}
        <div className="pf-panel pf-sube flex min-h-0 min-w-0 flex-col p-[clamp(10px,1.7dvh,16px)] gap-[clamp(8px,1.3dvh,12px)] overflow-y-auto overscroll-contain" style={{ animationDelay: '.12s' }}>
          <button type="button" onClick={reclamar} disabled={bloqueado} className="pf-diario pf-foco flex min-h-[clamp(46px,6.8dvh,64px)] shrink-0 items-center justify-center gap-3 px-4 py-2 text-center text-[clamp(15px,1.35vw,19px)] leading-tight" data-tuto="diario">
            {reclamando ? <Loader2 size={22} className="shrink-0 animate-spin" /> : <span className="pf-ico pf-ico-mecer"><Gift size={26} /></span>}
            <span className="min-w-0">{!resumen || disponible ? t('portal.home.claimDaily') : t('portal.home.nextDaily', { time: fmtEspera(espera, t) })}</span>
          </button>

          <div className="pf-datos grid shrink-0 grid-cols-3 text-center" data-tuto="datos">
            {cifras.map((c) => (
              <div key={c.etiqueta} className="min-w-0">
                <div className="pf-titulo truncate text-[24px] font-bold leading-tight">{c.valor}</div>
                <div className="truncate text-xs font-medium text-white/90">{c.etiqueta}</div>
              </div>
            ))}
          </div>

          <div className="pf-servidores mt-[clamp(0px,0.8dvh,8px)] flex min-h-[110px] flex-1 flex-col" data-tuto="servidores">
            <p className="pf-titulo flex shrink-0 items-center justify-center gap-2.5 pb-[clamp(4px,1dvh,10px)] text-[20px] font-medium"><HardDrive size={24} strokeWidth={1.6} /> {t('perfil.servidores.titulo')}</p>
            {servidores.length === 0 ? (
              <p className="px-2 py-4 text-center text-sm text-[#6b6390]">{t('perfil.servidores.vacio')}</p>
            ) : (
              <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pr-0.5">
                {servidores.map((s, i) => {
                  const suyo = resumen?.servidorOro === s.id;
                  return (
                    <li key={s.id} style={{ animationDelay: `${0.3 + i * 0.05}s` }} className="pf-servidor">
                      <button type="button" onClick={() => onElegirServidor?.(s.id)} disabled={!onElegirServidor} className="pf-foco flex min-w-0 flex-1 items-center gap-2.5 rounded-full text-left" title={t('perfil.servidores.elegir')} aria-pressed={suyo}>
                        {s.icono ? <img src={s.icono} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" loading="lazy" /> : <Inicial nombre={s.nombre} className="h-8 w-8" />}
                        <span className="min-w-0 flex-1 truncate">{s.nombre}</span>
                        {s.tuyo && <Crown size={13} className="shrink-0 text-[#fcd34d]" aria-label={t('perfil.servidores.tuyo')} />}
                        {suyo && <span className="shrink-0 rounded-full bg-[#9b87e0] px-2 text-[11px]">🪙</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Derecha: botones-widget y el visor */}
        {/* Alto: el que queda hasta abajo de la ventana; el visor tiene su propio scroll y los botones se aprietan */}
        <div className="pf-panel pf-sube grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] p-[clamp(10px,1.7dvh,16px)] grid-cols-[clamp(150px,13vw,200px)_minmax(0,1fr)] gap-4" style={{ animationDelay: '.2s' }}>
          <div className="-m-1 flex min-h-0 flex-col gap-[clamp(4px,0.7dvh,10px)] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]" data-tuto="widgets">
            <div role="tablist" aria-orientation="vertical" aria-label={t('perfil.visor.lista')} className="flex flex-1 flex-col gap-[clamp(4px,0.7dvh,10px)]" onKeyDown={tecla}>
              {widgets.map((id, i) => {
                const w = WIDGETS[id];
                const sel = id === activo;
                return (
                  <button
                    key={id} ref={(el) => { botones.current[id] = el; }} type="button" role="tab" id={`pf-tab-${id}`}
                    aria-selected={sel} aria-controls="pf-visor" tabIndex={sel ? 0 : -1}
                    onClick={() => pulsar(id)} className="pf-widget-alto pf-foco max-h-16 min-h-[30px] flex-1 py-1" style={{ animationDelay: `${0.2 + i * 0.06}s` }}
                  >
                    <IconoWidget id={id} size={24} retraso={i * 0.35} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{t(w.clave)}</span>
                    {avisos[id] > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#fb923c] px-1 text-[10px] font-bold text-white ring-2 ring-[#3d355e]" aria-label={t('perfil.widgets.nuevos', { count: avisos[id] })}>{avisos[id] > 9 ? '9+' : avisos[id]}</span>}
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => onEditar?.('widgets')} className="pf-widget pf-widget-mas pf-foco mt-auto min-h-[30px] shrink-0 py-1" aria-label={t('perfil.widgets.anadir')} title={t('perfil.widgets.anadir')}>
              <Plus size={16} /> <span className="text-[12.5px]">{t('perfil.widgets.editar')}</span>
            </button>
          </div>

          {activo ? (
            <VisorWidget
              widget={activo} ctx={ctx} onGrande={onGrande}
              id="pf-visor" role="tabpanel" aria-labelledby={`pf-tab-${activo}`} tabIndex={0}
            />
          ) : (
            <div className="pf-visor grid place-items-center p-6 text-center">
              <div className="flex flex-col items-center gap-3 text-[#3d355e]">
                <p className="text-sm">{t('perfil.widgets.ninguno')}</p>
                <button type="button" onClick={() => onEditar?.('widgets')} className="pf-boton pf-foco"><Plus size={16} /> {t('perfil.widgets.anadir')}</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <OtrasSecciones widgets={widgets} onAbrir={onGrande} className="mt-3 shrink-0" />
    </div>
  );
}
