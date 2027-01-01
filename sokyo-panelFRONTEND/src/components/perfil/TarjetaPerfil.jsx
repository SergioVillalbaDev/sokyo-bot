// La tarjeta del perfil (la maqueta de la propietaria): portada con la burbuja de estado, la foto
// montada encima, la cápsula del servidor y el lápiz; el nombre con su letra y las etiquetas; y abajo
// la tarjeta morada con nivel, oro, mensajes, la recompensa diaria, «Mis servidores» y los widgets.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, HardDrive, HelpCircle, Loader2, Mic, Crown } from 'lucide-react';
import { WIDGETS, ESTADOS_ACTIVOS, estiloFoto, estiloNombre, fondoAvatar, esVideoPerfil } from './perfilDatos';
import { fmtCorto, fmtEspera } from '../portal/portalUtils';
import useDiario from './useDiario';
import IconoWidget from './IconoWidget';
import OtrasSecciones from './OtrasSecciones';
import useNochePerfil from './nochePerfil';
import InterruptorNoche from '../landing/InterruptorNoche';

// Vídeo como foto (2.9.29): sin sonido, en bucle y con el mismo encuadre y zoom. 2.9.30: se mueve
// SIEMPRE, también con «reducir movimiento» o el ahorro de datos (lo eligió la persona, no es un adorno;
// antes se quedaba en el primer fotograma y parecía roto). Si el navegador no lo deja arrancar solo
// (p. ej. el ahorro de batería del iPhone), se vuelve a intentar al tocar la página o al volver a ella.
// 2.9.31: con `inicio`/`fin` (vídeo guardado entero) solo se ve ese tramo, en bucle. `onDuracion`: avisa
// de lo que dura el archivo (el editor lo usa para la barra del tramo).
function VideoFoto({ img, alt, className, onDuracion }) {
  const ref = useRef(null);
  const inicio = Number.isFinite(img.inicio) ? img.inicio : null;
  const fin = Number.isFinite(img.fin) ? img.fin : null;
  useEffect(() => {
    const v = ref.current;
    if (!v || (inicio === null && fin === null)) return undefined;
    const desde = inicio ?? 0;
    const volver = () => {
      if (v.readyState < 1) return;
      if (v.currentTime < desde - 0.15 || (fin !== null && v.currentTime >= fin - 0.03) || v.ended) {
        try { v.currentTime = desde; } catch { /* aún sin cargar */ }
        if (v.paused) v.play?.()?.catch?.(() => {});
      }
    };
    // En cada fotograma si el navegador lo permite (corte limpio); si no, con timeupdate (~4 por segundo).
    let id = null;
    const cuadro = () => { volver(); id = v.requestVideoFrameCallback(cuadro); };
    if (v.requestVideoFrameCallback) id = v.requestVideoFrameCallback(cuadro);
    v.addEventListener('timeupdate', volver);
    v.addEventListener('loadedmetadata', volver);
    v.addEventListener('ended', volver);
    volver();
    return () => {
      if (id !== null) v.cancelVideoFrameCallback?.(id);
      v.removeEventListener('timeupdate', volver);
      v.removeEventListener('loadedmetadata', volver);
      v.removeEventListener('ended', volver);
    };
  }, [img.url, inicio, fin]);
  useEffect(() => {
    const v = ref.current;
    if (!v) return undefined;
    v.muted = true; // React no siempre pone el atributo y, sin él, el móvil no lo arranca solo
    v.defaultMuted = true;
    const arrancar = () => { if (v.paused && document.visibilityState !== 'hidden') v.play?.()?.catch?.(() => {}); };
    arrancar();
    const eventos = ['pointerdown', 'keydown', 'touchstart'];
    eventos.forEach((e) => window.addEventListener(e, arrancar, { passive: true }));
    document.addEventListener('visibilitychange', arrancar);
    v.addEventListener('canplay', arrancar);
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, arrancar));
      document.removeEventListener('visibilitychange', arrancar);
      v.removeEventListener('canplay', arrancar);
    };
  }, [img.url]);
  return (
    <video
      ref={ref} src={img.url} className={`pf-img ${className}`} style={estiloFoto(img)} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
      autoPlay muted loop playsInline preload="auto" disablePictureInPicture disableRemotePlayback draggable="false"
      onLoadedMetadata={onDuracion ? (e) => onDuracion(e.currentTarget.duration) : undefined}
      onError={onDuracion ? () => onDuracion(null) : undefined}
    />
  );
}

// `img.video`: es un vídeo aunque la dirección no lo diga (el archivo elegido, antes de subirlo).
export function Foto({ img, alt = '', className = '', onDuracion }) {
  if (!img?.url) return null;
  if (img.video || esVideoPerfil(img.url)) return <VideoFoto img={img} alt={alt} className={className} onDuracion={onDuracion} />;
  return <img src={img.url} alt={alt} className={`pf-img ${className}`} style={estiloFoto(img)} draggable="false" />;
}

// Iniciales cuando un servidor no tiene icono.
export const Inicial = ({ nombre, className = '' }) => (
  <span className={`grid shrink-0 place-items-center rounded-full bg-[#9b87e0] text-[10px] font-bold text-white ${className}`}>{(nombre || '?').slice(0, 2).toUpperCase()}</span>
);

// `onFoto`: la foto es un botón que lleva a la página entera (en la ventanita del panel).
// `compacto`: la ventanita del panel (2.9.28), más pequeña: portada más baja, foto y letras menores.
export function CabeceraPerfil({ datos, onEditar, onTutorial, onFoto, noche = false, onNoche, vista = false, compacto = false }) {
  const { t } = useTranslation();
  const { perfil, discord, servidorActual } = datos;
  const avatar = perfil.avatar?.url ? perfil.avatar : { url: discord.avatar || '/assets/logo-160.webp', x: 50, y: 50, zoom: 1 };
  const estado = perfil.estado || {};
  const hayEstado = !!(estado.texto || estado.emoji || estado.imagen);
  const nombre = perfil.nombre?.texto || discord.nombre;
  const editar = (tab) => () => onEditar?.(tab);
  const tamFoto = compacto ? 'h-[76px] w-[76px]' : 'h-[104px] w-[104px] sm:h-[112px] sm:w-[112px]';

  return (
    <div>
      <div className="relative" data-tuto="portada">
        <div className={`pf-portada w-full ${compacto ? 'aspect-[3/1]' : 'aspect-[5/2]'}`} style={perfil.portada?.url ? undefined : { background: 'linear-gradient(135deg, #3d355e 0%, #4a3f78 55%, #5b4b94 100%)' }}>
          <Foto img={perfil.portada} />
        </div>
        {onTutorial && (
          <button type="button" onClick={onTutorial} className={`pf-foco absolute grid place-items-center rounded-full bg-white/20 text-white transition-transform hover:scale-110 ${compacto ? 'right-2 top-2 h-7 w-7' : 'right-2.5 top-2.5 h-9 w-9'}`} aria-label={t('perfil.tutorial.ver')} title={t('perfil.tutorial.ver')} data-sin-minimo>
            <HelpCircle size={compacto ? 15 : 18} />
          </button>
        )}
        {/* Burbuja de estado, como un pensamiento que sale de la foto (apagada si !ESTADOS_ACTIVOS) */}
        {ESTADOS_ACTIVOS && <button
          type="button" onClick={vista ? undefined : editar('estado')} tabIndex={vista ? -1 : 0} data-tuto="estado"
          className={`pf-burbuja pf-foco ${compacto ? 'bottom-[22%] right-[calc(50%+40px)] !max-w-[calc(50%-50px)]' : 'bottom-[24%] right-[calc(50%+46px)] !max-w-[calc(50%-58px)] sm:right-[calc(50%+52px)] sm:!max-w-[calc(50%-64px)]'}`}
          aria-label={t('perfil.estado.editar')} title={estado.texto || undefined}
        >
          {estado.imagen ? <img src={estado.imagen} alt="" className="pf-mini" loading="lazy" /> : estado.emoji ? <span className="pf-emoji">{estado.emoji}</span> : null}
          <span className={`min-w-0 truncate ${hayEstado ? '' : 'text-[#9b87e0]'}`}>{estado.texto || (hayEstado ? '' : t('perfil.estado.vacio'))}</span>
        </button>}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[52%]" data-tuto="foto">
          {onFoto ? (
            <button type="button" onClick={onFoto} className="pf-foto-enlace pf-foco block" title={t('perfil.ventana.fotoCompleto')} aria-label={t('perfil.ventana.fotoCompleto')}>
              <span className={`pf-avatar block ${tamFoto}`} style={fondoAvatar(perfil.fondoAvatar)}>
                <Foto img={avatar} alt="" />
              </span>
            </button>
          ) : (
            <div className={`pf-avatar ${tamFoto}`} style={fondoAvatar(perfil.fondoAvatar)}>
              <Foto img={avatar} alt={nombre} />
            </div>
          )}
        </div>
      </div>

      <div className={`flex items-center justify-between gap-2 ${compacto ? 'mt-1.5' : 'mt-2'}`}>
        <div className={`min-w-0 ${compacto ? 'max-w-[calc(50%-44px)]' : 'max-w-[calc(50%-62px)]'}`} data-tuto="servidor">
          {servidorActual ? (
            <span className="pf-capsula" title={servidorActual.enVoz ? t('perfil.servidor.enVoz', { nombre: servidorActual.nombre }) : t('perfil.servidor.ahora', { nombre: servidorActual.nombre })}>
              {servidorActual.icono ? <img src={servidorActual.icono} alt="" className={`shrink-0 rounded-full object-cover ${compacto ? 'h-5 w-5' : 'h-6 w-6'}`} /> : <Inicial nombre={servidorActual.nombre} className={compacto ? 'h-5 w-5' : 'h-6 w-6'} />}
              <span className="min-w-0 truncate">{servidorActual.nombre}</span>
              {servidorActual.enVoz && <Mic size={12} className="shrink-0 text-[#fcd34d]" />}
            </span>
          ) : <span className="pf-capsula opacity-70"><Inicial nombre="?" className={compacto ? 'h-5 w-5' : 'h-6 w-6'} /><span className="truncate">{t('perfil.servidor.ninguno')}</span></span>}
        </div>
        {!vista && (
          <div className="flex shrink-0 items-center">
            {onNoche && <InterruptorNoche noche={noche} onCambiar={onNoche} className="mr-1.5" />}
            <button type="button" onClick={editar('fotos')} className="pf-boton-oscuro pf-foco" aria-label={t('perfil.editar')} title={t('perfil.editar')} data-tuto="editar">
              <span className="pf-ico pf-ico-escribir"><Pencil size={compacto ? 15 : 17} /></span>
            </button>
          </div>
        )}
      </div>

      <div className={`text-center ${compacto ? 'pf-c-nombre mt-3' : 'mt-6 sm:mt-7'}`}>
        <h2 className={`pf-titulo leading-tight [overflow-wrap:anywhere] ${compacto ? 'text-[18px]' : 'text-[22px]'}`}><span style={estiloNombre(perfil.nombre, noche)}>{nombre}</span></h2>
        <p className={`font-medium text-[#6b6390] ${compacto ? 'text-[11px]' : 'text-xs'}`}>@{discord.usuario}</p>
      </div>

      <div className={`flex flex-wrap justify-center ${compacto ? 'mt-2 gap-1' : 'mt-2.5 gap-1.5'}`} data-tuto="etiquetas">
        {datos.etiquetas.map((e, i) => (
          <span key={`${e.origen}:${e.id || e.texto}:${i}`} className="pf-etiqueta" style={{ animationDelay: `${0.25 + i * 0.04}s` }}>
            {e.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: e.color }} />}
            <span className="min-w-0 truncate">{e.texto}</span>
          </span>
        ))}
        {!vista && (
          <button type="button" onClick={editar('etiquetas')} className="pf-etiqueta pf-foco !bg-transparent !text-[#6b5bb3] ring-2 ring-[#c9bdf3]" aria-label={t('perfil.etiquetas.anadir')}>
            <Plus size={12} /> {datos.etiquetas.length ? '' : t('perfil.etiquetas.anadir')}
          </button>
        )}
      </div>
    </div>
  );
}
// `avisos`: números para la bolita de un widget (p. ej. { tickets: 2 } respuestas nuevas).
// `compacto`: la ventanita del panel de control (2.9.28), del tamaño del panel de usuario de Discord:
// los widgets van debajo en dos columnas en vez de en una columna alta a la derecha.
export default function TarjetaPerfil({ datos, resumen, onEditar, onWidget, onDaily, onTutorial, onElegirServidor, onFoto, avisos = {}, compacto = false }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const { espera, disponible, reclamando, reclamar, bloqueado } = useDiario(resumen, onDaily);
  const [noche, setNoche] = useNochePerfil();
  const servidores = datos.servidores || [];
  const widgets = (datos.perfil.widgets || []).filter((id) => WIDGETS[id]);

  const cifras = [
    { valor: resumen ? resumen.totales?.nivelMax ?? 0 : '…', etiqueta: t('portal.home.statLevel') },
    { valor: resumen ? fmtCorto(resumen.oro, idioma) : '…', etiqueta: t('portal.home.statGold') },
    { valor: resumen ? fmtCorto(resumen.totales?.mensajes, idioma) : '…', etiqueta: t('portal.home.statMessages') },
  ];

  const datosYServidores = (
    <div className={`flex min-w-0 flex-col ${compacto ? 'gap-2' : 'gap-2.5'}`}>
      <div className="pf-datos grid grid-cols-3 text-center" data-tuto="datos">
        {cifras.map((c) => (
          <div key={c.etiqueta} className="min-w-0">
            <div className={`pf-titulo truncate font-bold leading-tight ${compacto ? 'text-[15px]' : 'text-[17px] sm:text-[19px]'}`}>{c.valor}</div>
            <div className={`truncate font-medium text-white/85 ${compacto ? 'text-[10px]' : 'text-[10.5px]'}`}>{c.etiqueta}</div>
          </div>
        ))}
      </div>

      <button type="button" onClick={reclamar} disabled={bloqueado} className={`pf-diario pf-foco flex items-center justify-center gap-2 text-center leading-tight ${compacto ? 'min-h-[34px] px-3 py-1 text-[12px]' : 'min-h-[44px] px-3 py-1.5 text-[13px]'}`} data-tuto="diario" data-sin-minimo={compacto || undefined}>
        {reclamando && <Loader2 size={15} className="animate-spin" />}
        <span className="min-w-0">{!resumen || disponible ? t('portal.home.claimDaily') : t('portal.home.nextDaily', { time: fmtEspera(espera, t) })}</span>
      </button>

      <div className="pf-servidores" data-tuto="servidores">
        <p className={`flex items-center gap-1.5 px-1.5 font-semibold ${compacto ? 'pb-1 text-[11.5px]' : 'pb-1.5 text-[12.5px]'}`}><HardDrive size={compacto ? 13 : 14} /> {t('perfil.servidores.titulo')}</p>
        {servidores.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-[#6b6390]">{t('perfil.servidores.vacio')}</p>
        ) : (
          <ul className={`flex flex-col overflow-y-auto overscroll-contain pr-0.5 ${compacto ? 'pf-c-lista max-h-[86px] gap-1' : 'max-h-[172px] gap-1.5'}`}>
            {servidores.map((s, i) => {
              const elegido = resumen?.servidorOro === s.id;
              return (
                <li key={s.id} style={{ animationDelay: `${0.3 + i * 0.05}s` }} className="pf-servidor">
                  <button type="button" onClick={() => onElegirServidor?.(s.id)} disabled={!onElegirServidor} className="pf-foco flex min-w-0 flex-1 items-center gap-2 rounded-full text-left" title={t('perfil.servidores.elegir')} aria-pressed={elegido}>
                    {s.icono ? <img src={s.icono} alt="" className={`shrink-0 rounded-full object-cover ${compacto ? 'h-6 w-6' : 'h-7 w-7'}`} loading="lazy" /> : <Inicial nombre={s.nombre} className={compacto ? 'h-6 w-6' : 'h-7 w-7'} />}
                    <span className="min-w-0 flex-1 truncate">{s.nombre}</span>
                    {s.tuyo && <Crown size={12} className="shrink-0 text-[#fcd34d]" aria-label={t('perfil.servidores.tuyo')} />}
                    {elegido && <span className="shrink-0 rounded-full bg-[#9b87e0] px-1.5 text-[10px]">🪙</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  const botonesWidget = (
    <div className={compacto ? 'grid grid-cols-2 gap-1.5' : 'flex w-[112px] flex-col gap-2 sm:w-[128px]'} data-tuto="widgets">
      {widgets.map((id, i) => (
        <button key={id} type="button" onClick={() => onWidget?.(id)} className="pf-widget pf-foco relative" style={{ animationDelay: `${0.2 + i * 0.06}s` }} data-sin-minimo={compacto || undefined}>
          <IconoWidget id={id} size={compacto ? 16 : 18} retraso={i * 0.35} />
          <span className={compacto ? 'min-w-0 truncate' : 'min-w-0'}>{t(WIDGETS[id].clave)}</span>
          {avisos[id] > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#fb923c] px-1 text-[10px] font-bold text-white ring-2 ring-[#3d355e]" aria-label={t('perfil.widgets.nuevos', { count: avisos[id] })}>{avisos[id] > 9 ? '9+' : avisos[id]}</span>}
        </button>
      ))}
      <button type="button" onClick={() => onEditar?.('widgets')} className="pf-widget pf-widget-mas pf-foco" aria-label={t('perfil.widgets.anadir')} title={t('perfil.widgets.anadir')} style={{ animationDelay: `${0.2 + widgets.length * 0.06}s` }} data-sin-minimo={compacto || undefined}>
        <Plus size={compacto ? 14 : 16} /> <span className={compacto ? 'text-[11px]' : 'text-[11.5px]'}>{t('perfil.widgets.editar')}</span>
      </button>
    </div>
  );

  return (
    <div className={`pf pf-hoja ${compacto ? 'pf-compacto p-2.5' : 'p-3 sm:p-4'} ${noche ? 'pf-noche' : ''}`}>
      <CabeceraPerfil datos={datos} onEditar={onEditar} onTutorial={onTutorial} onFoto={onFoto} noche={noche} onNoche={setNoche} compacto={compacto} />

      {compacto ? (
        <div className="pf-c-panel pf-panel pf-sube mt-3 flex flex-col gap-2" style={{ animationDelay: '.15s' }}>
          {datosYServidores}
          {botonesWidget}
        </div>
      ) : (
        <div className="pf-panel pf-sube mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5" style={{ animationDelay: '.15s' }}>
          {datosYServidores}
          {botonesWidget}
        </div>
      )}
      {!compacto && <OtrasSecciones widgets={widgets} onAbrir={onWidget} className="mt-3 justify-center" />}
    </div>
  );
}
