// La tarjeta del perfil (la maqueta de la propietaria): portada con la burbuja de estado, la foto
// montada encima, la cápsula del servidor y el lápiz; el nombre con su letra y las etiquetas; y abajo
// la tarjeta morada con nivel, oro, mensajes, la recompensa diaria, «Mis servidores» y los widgets.
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, HardDrive, HelpCircle, Loader2, Mic, Crown } from 'lucide-react';
import { WIDGETS, estiloFoto, estiloNombre, fondoAvatar } from './perfilDatos';
import { fmtCorto, fmtEspera } from '../portal/portalUtils';
import useDiario from './useDiario';
import IconoWidget from './IconoWidget';
import OtrasSecciones from './OtrasSecciones';
import useNochePerfil from './nochePerfil';
import InterruptorNoche from '../landing/InterruptorNoche';

export function Foto({ img, alt = '', className = '' }) {
  if (!img?.url) return null;
  return <img src={img.url} alt={alt} className={`pf-img ${className}`} style={estiloFoto(img)} draggable="false" />;
}

// Iniciales cuando un servidor no tiene icono.
export const Inicial = ({ nombre, className = '' }) => (
  <span className={`grid shrink-0 place-items-center rounded-full bg-[#9b87e0] text-[10px] font-bold text-white ${className}`}>{(nombre || '?').slice(0, 2).toUpperCase()}</span>
);

// `onFoto`: la foto es un botón que lleva a la página entera (en la ventanita del panel).
export function CabeceraPerfil({ datos, onEditar, onTutorial, onFoto, noche = false, onNoche, vista = false }) {
  const { t } = useTranslation();
  const { perfil, discord, servidorActual } = datos;
  const avatar = perfil.avatar?.url ? perfil.avatar : { url: discord.avatar || '/assets/logo-160.webp', x: 50, y: 50, zoom: 1 };
  const estado = perfil.estado || {};
  const hayEstado = !!(estado.texto || estado.emoji || estado.imagen);
  const nombre = perfil.nombre?.texto || discord.nombre;
  const editar = (tab) => () => onEditar?.(tab);

  return (
    <div>
      <div className="relative" data-tuto="portada">
        <div className="pf-portada aspect-[5/2] w-full" style={perfil.portada?.url ? undefined : { background: 'linear-gradient(135deg, #3d355e 0%, #4a3f78 55%, #5b4b94 100%)' }}>
          <Foto img={perfil.portada} />
        </div>
        {onTutorial && (
          <button type="button" onClick={onTutorial} className="pf-foco absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white transition-transform hover:scale-110" aria-label={t('perfil.tutorial.ver')} title={t('perfil.tutorial.ver')} data-sin-minimo>
            <HelpCircle size={18} />
          </button>
        )}
        {/* Burbuja de estado, como un pensamiento que sale de la foto */}
        <button
          type="button" onClick={vista ? undefined : editar('estado')} tabIndex={vista ? -1 : 0} data-tuto="estado"
          className="pf-burbuja pf-foco bottom-[24%] right-[calc(50%+46px)] !max-w-[calc(50%-58px)] sm:right-[calc(50%+52px)] sm:!max-w-[calc(50%-64px)]"
          aria-label={t('perfil.estado.editar')} title={estado.texto || undefined}
        >
          {estado.imagen ? <img src={estado.imagen} alt="" className="pf-mini" loading="lazy" /> : estado.emoji ? <span className="pf-emoji">{estado.emoji}</span> : null}
          <span className={`min-w-0 truncate ${hayEstado ? '' : 'text-[#9b87e0]'}`}>{estado.texto || (hayEstado ? '' : t('perfil.estado.vacio'))}</span>
        </button>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[52%]" data-tuto="foto">
          {onFoto ? (
            <button type="button" onClick={onFoto} className="pf-foto-enlace pf-foco block" title={t('perfil.ventana.fotoCompleto')} aria-label={t('perfil.ventana.fotoCompleto')}>
              <span className="pf-avatar block h-[104px] w-[104px] sm:h-[112px] sm:w-[112px]" style={fondoAvatar(perfil.fondoAvatar)}>
                <Foto img={avatar} alt="" />
              </span>
            </button>
          ) : (
            <div className="pf-avatar h-[104px] w-[104px] sm:h-[112px] sm:w-[112px]" style={fondoAvatar(perfil.fondoAvatar)}>
              <Foto img={avatar} alt={nombre} />
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0 max-w-[calc(50%-62px)]" data-tuto="servidor">
          {servidorActual ? (
            <span className="pf-capsula" title={servidorActual.enVoz ? t('perfil.servidor.enVoz', { nombre: servidorActual.nombre }) : t('perfil.servidor.ahora', { nombre: servidorActual.nombre })}>
              {servidorActual.icono ? <img src={servidorActual.icono} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" /> : <Inicial nombre={servidorActual.nombre} className="h-6 w-6" />}
              <span className="min-w-0 truncate">{servidorActual.nombre}</span>
              {servidorActual.enVoz && <Mic size={12} className="shrink-0 text-[#fcd34d]" />}
            </span>
          ) : <span className="pf-capsula opacity-70"><Inicial nombre="?" className="h-6 w-6" /><span className="truncate">{t('perfil.servidor.ninguno')}</span></span>}
        </div>
        {!vista && (
          <div className="flex shrink-0 items-center">
            {onNoche && <InterruptorNoche noche={noche} onCambiar={onNoche} className="mr-1.5" />}
            <button type="button" onClick={editar('fotos')} className="pf-boton-oscuro pf-foco" aria-label={t('perfil.editar')} title={t('perfil.editar')} data-tuto="editar">
              <span className="pf-ico pf-ico-escribir"><Pencil size={17} /></span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 text-center sm:mt-7">
        <h2 className="pf-titulo text-[22px] leading-tight [overflow-wrap:anywhere]"><span style={estiloNombre(perfil.nombre, noche)}>{nombre}</span></h2>
        <p className="text-xs font-medium text-[#6b6390]">@{discord.usuario}</p>
      </div>

      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5" data-tuto="etiquetas">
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
export default function TarjetaPerfil({ datos, resumen, onEditar, onWidget, onDaily, onTutorial, onElegirServidor, onFoto, avisos = {}, compacto = false }) {
  const { t, i18n } = useTranslation();
  const idioma = i18n.language === 'en' ? 'en' : 'es';
  const { espera, disponible, reclamando, reclamar, bloqueado } = useDiario(resumen, onDaily);
  const [noche, setNoche] = useNochePerfil();
  const servidores = datos.servidores || [];
  const widgets = datos.perfil.widgets || [];

  const cifras = [
    { valor: resumen ? resumen.totales?.nivelMax ?? 0 : '…', etiqueta: t('portal.home.statLevel') },
    { valor: resumen ? fmtCorto(resumen.oro, idioma) : '…', etiqueta: t('portal.home.statGold') },
    { valor: resumen ? fmtCorto(resumen.totales?.mensajes, idioma) : '…', etiqueta: t('portal.home.statMessages') },
  ];

  return (
    <div className={`pf pf-hoja ${compacto ? 'p-3' : 'p-3 sm:p-4'} ${noche ? 'pf-noche' : ''}`}>
      <CabeceraPerfil datos={datos} onEditar={onEditar} onTutorial={onTutorial} onFoto={onFoto} noche={noche} onNoche={setNoche} />

      <div className="pf-panel pf-sube mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5" style={{ animationDelay: '.15s' }}>
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className="pf-datos grid grid-cols-3 text-center" data-tuto="datos">
            {cifras.map((c) => (
              <div key={c.etiqueta} className="min-w-0">
                <div className="pf-titulo truncate text-[17px] font-bold leading-tight sm:text-[19px]">{c.valor}</div>
                <div className="truncate text-[10.5px] font-medium text-white/85">{c.etiqueta}</div>
              </div>
            ))}
          </div>

          <button type="button" onClick={reclamar} disabled={bloqueado} className="pf-diario pf-foco flex min-h-[44px] items-center justify-center gap-2 px-3 py-1.5 text-center text-[13px] leading-tight" data-tuto="diario">
            {reclamando && <Loader2 size={15} className="animate-spin" />}
            <span className="min-w-0">{!resumen || disponible ? t('portal.home.claimDaily') : t('portal.home.nextDaily', { time: fmtEspera(espera, t) })}</span>
          </button>

          <div className="pf-servidores" data-tuto="servidores">
            <p className="flex items-center gap-1.5 px-1.5 pb-1.5 text-[12.5px] font-semibold"><HardDrive size={14} /> {t('perfil.servidores.titulo')}</p>
            {servidores.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-[#6b6390]">{t('perfil.servidores.vacio')}</p>
            ) : (
              <ul className={`flex flex-col gap-1.5 overflow-y-auto overscroll-contain pr-0.5 ${compacto ? 'max-h-[128px]' : 'max-h-[172px]'}`}>
                {servidores.map((s, i) => {
                  const elegido = resumen?.servidorOro === s.id;
                  return (
                    <li key={s.id} style={{ animationDelay: `${0.3 + i * 0.05}s` }} className="pf-servidor">
                      <button type="button" onClick={() => onElegirServidor?.(s.id)} disabled={!onElegirServidor} className="pf-foco flex min-w-0 flex-1 items-center gap-2 rounded-full text-left" title={t('perfil.servidores.elegir')} aria-pressed={elegido}>
                        {s.icono ? <img src={s.icono} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" loading="lazy" /> : <Inicial nombre={s.nombre} className="h-7 w-7" />}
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

        <div className={`flex flex-col gap-2 ${compacto ? 'w-[112px]' : 'w-[112px] sm:w-[128px]'}`} data-tuto="widgets">
          {widgets.map((id, i) => {
            const w = WIDGETS[id];
            if (!w) return null;
            return (
              <button key={id} type="button" onClick={() => onWidget?.(id)} className="pf-widget pf-foco relative" style={{ animationDelay: `${0.2 + i * 0.06}s` }}>
                <IconoWidget id={id} size={18} retraso={i * 0.35} />
                <span className="min-w-0">{t(w.clave)}</span>
                {avisos[id] > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#fb923c] px-1 text-[10px] font-bold text-white ring-2 ring-[#3d355e]" aria-label={t('perfil.widgets.nuevos', { count: avisos[id] })}>{avisos[id] > 9 ? '9+' : avisos[id]}</span>}
              </button>
            );
          })}
          <button type="button" onClick={() => onEditar?.('widgets')} className="pf-widget pf-widget-mas pf-foco" aria-label={t('perfil.widgets.anadir')} title={t('perfil.widgets.anadir')} style={{ animationDelay: `${0.2 + widgets.length * 0.06}s` }}>
            <Plus size={16} /> <span className="text-[11.5px]">{t('perfil.widgets.editar')}</span>
          </button>
        </div>
      </div>
      {!compacto && <OtrasSecciones widgets={widgets} onAbrir={onWidget} className="mt-3 justify-center" />}
    </div>
  );
}
