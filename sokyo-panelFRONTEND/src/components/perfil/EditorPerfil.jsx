// «Editar perfil»: una ventana con la vista previa en vivo y cinco pestañas (fotos, nombre, estado,
// etiquetas y widgets). Las fotos se suben al momento; lo demás se guarda con «Guardar».
// Esc cierra (si hay cambios, pregunta antes); el foco se queda dentro mientras está abierta.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Upload, Trash2, ArrowUp, ArrowDown, Plus, Loader2, Check, Move, Link2 } from 'lucide-react';
import { CabeceraPerfil, Foto } from './TarjetaPerfil';
import TramoVideo from './TramoVideo';
import { ESTADOS_ACTIVOS, FUENTES, WIDGETS, COLORES, EMOJIS, PRONOMBRES, estiloNombre, fondoAvatar, leerArchivo, esVideoPerfil, esArchivoVideo, leerDuracion } from './perfilDatos';

const PESTANAS = ['fotos', 'nombre', 'estado', 'etiquetas', 'widgets'].filter((p) => ESTADOS_ACTIVOS || p !== 'estado');
const EDITABLES = ['avatar', 'portada', 'fondoAvatar', 'nombre', 'estado', 'servidorFijo', 'roles', 'etiquetas', 'widgets'];
const copia = (perfil) => JSON.parse(JSON.stringify(Object.fromEntries(EDITABLES.map((k) => [k, perfil[k]]))));
// Para saber si hay cambios sin guardar: las fotos subidas ya están guardadas (no cuentan).
const firma = (b) => JSON.stringify({ ...b, avatar: { ...b.avatar, url: null, inicio: null, fin: null }, portada: { ...b.portada, url: null, inicio: null, fin: null } });

// Lo mismo que etiquetasDePerfil (utils/perfilUsuario.js), para la vista previa.
function etiquetasDe(roles, borrador) {
  const fuera = new Set(borrador.roles?.ocultos || []);
  const cambio = new Map((borrador.roles?.cambios || []).map((c) => [c.id, c]));
  return [
    ...roles.filter((r) => !fuera.has(r.id)).map((r) => ({ origen: 'rol', id: r.id, texto: cambio.get(r.id)?.texto || r.nombre, color: cambio.get(r.id)?.color || r.color })),
    ...(borrador.etiquetas || []).filter((e) => e.texto).map((e) => ({ origen: 'propia', texto: e.texto, color: e.color })),
  ];
}

function Seccion({ titulo, children, nota }) {
  return (
    <section className="rounded-[22px] bg-white/70 p-3.5 ring-1 ring-[#e4dcfb]">
      <h3 className="pf-titulo text-[15px] font-semibold text-[#3d355e]">{titulo}</h3>
      {nota && <p className="mt-0.5 text-xs text-[#6b6390]">{nota}</p>}
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function Deslizador({ etiqueta, valor, min, max, paso = 1, onChange }) {
  return (
    <label className="flex items-center gap-3 text-xs font-semibold text-[#3d355e]">
      <span className="w-20 shrink-0">{etiqueta}</span>
      <input type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[#9b87e0]" />
    </label>
  );
}

function ElegirColor({ valor, onChange, etiqueta }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={etiqueta}>
      {COLORES.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} aria-pressed={valor === c} aria-label={c} data-sin-minimo
          className="pf-foco h-8 w-8 rounded-full shadow-[inset_0_0_0_1px_rgba(61,53,94,.18)] ring-2 ring-offset-2 transition-transform hover:scale-110"
          style={{ background: c, '--tw-ring-color': valor === c ? '#3d355e' : 'transparent' }} />
      ))}
      <label className="pf-foco relative h-8 w-8 overflow-hidden rounded-full ring-2 ring-[#d8cff7]" title={etiqueta}>
        <span className="absolute inset-0" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }} />
        <input type="color" value={valor || '#9b87e0'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={etiqueta} />
      </label>
    </div>
  );
}

// Errores de «Pegar enlace» que la web traduce (los demás llegan ya escritos del servidor).
const ERRORES_ENLACE = ['noEnlace', 'noHttps', 'noPermitido', 'noImagen', 'grande', 'noAbre', 'pinSinImagen', 'muchos'];

// Ajustar una foto: arrastrarla para encuadrar y el zoom con la barra. Se sube un archivo o se pega
// un enlace (2.9.29: p. ej. un GIF de Pinterest que se baja como JPG).
// 2.9.31: al elegir un vídeo, antes de subirlo se elige el tramo (15 s como mucho) con la vista previa
// en bucle; el de un vídeo ya subido se cambia debajo y se guarda al momento.
function AjusteFoto({ tipo, img, discordUrl, limites = {}, onSubir, onVideo, onTramo, onEnlace, onQuitar, onCambio, avisar }) {
  const { t } = useTranslation();
  const [subiendo, setSubiendo] = useState(false);
  const [enlace, setEnlace] = useState('');
  const [pendiente, setPendiente] = useState(null); // vídeo elegido sin subir: { archivo, url, duracion, tramo }
  const [duracion, setDuracion] = useState(null);   // { url, segundos } del vídeo ya subido
  const [cambioTramo, setCambioTramo] = useState(null); // { url, tramo } que se está moviendo
  const arrastre = useRef(null);
  const entrada = useRef(null);
  const url = img?.url || (tipo === 'avatar' ? discordUrl : null);
  const redonda = tipo === 'avatar';
  const maxTramo = limites.tramo || 15;
  const videoGuardado = !!img?.url && esVideoPerfil(img.url);
  const segundos = videoGuardado && duracion?.url === img.url ? duracion.segundos : null;
  const tramoGuardado = segundos ? { inicio: img.inicio ?? 0, fin: img.fin ?? Math.min(segundos, maxTramo) } : null;
  const tramoMovido = cambioTramo?.url === img?.url ? cambioTramo.tramo : null;
  const tramoVisto = tramoMovido || tramoGuardado;

  // El enlace local del vídeo elegido se suelta al cambiarlo, al subirlo y al cerrar.
  const pendienteRef = useRef(null);
  useEffect(() => { pendienteRef.current = pendiente; }, [pendiente]);
  useEffect(() => () => { if (pendienteRef.current) URL.revokeObjectURL(pendienteRef.current.url); }, []);
  const soltarPendiente = () => { if (pendiente) URL.revokeObjectURL(pendiente.url); setPendiente(null); };

  const elegirVideo = async (archivo) => {
    const local = URL.createObjectURL(archivo);
    const segs = await leerDuracion(local);
    if (!segs) { URL.revokeObjectURL(local); avisar(t('perfil.tramo.noSeVe'), 'error'); return; }
    if (pendiente) URL.revokeObjectURL(pendiente.url);
    setPendiente({ archivo, url: local, duracion: segs, tramo: { inicio: 0, fin: Math.round(Math.min(segs, maxTramo) * 10) / 10 } });
  };
  const subirPendiente = async () => {
    if (!pendiente || subiendo) return;
    setSubiendo(true);
    try {
      const r = await onVideo(tipo, pendiente.archivo, pendiente.tramo);
      if (r.ok) soltarPendiente();
      else avisar(r.error || t(r.codigo === 'grande' ? 'perfil.fotos.videoGrande' : 'perfil.fotos.error'), 'error');
    } finally { setSubiendo(false); }
  };
  const guardarTramo = async () => {
    if (!tramoMovido || subiendo) return;
    setSubiendo(true);
    try {
      const r = await onTramo(tipo, tramoMovido);
      if (r.ok) { setCambioTramo(null); avisar(t('perfil.tramo.guardado')); } else avisar(r.error || t('perfil.fotos.error'), 'error');
    } finally { setSubiendo(false); }
  };

  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (esArchivoVideo(archivo)) { await elegirVideo(archivo); return; }
    soltarPendiente();
    setSubiendo(true);
    try {
      const datos = await leerArchivo(archivo, limites);
      const r = await onSubir(tipo, datos);
      if (!r.ok) avisar(r.error || t('perfil.fotos.error'), 'error');
    } catch (err) {
      const clave = { gifGrande: 'gifGrande', grande: 'grande', videoGrande: 'videoGrande' }[err.message] || 'error';
      avisar(t(`perfil.fotos.${clave}`), 'error');
    } finally { setSubiendo(false); }
  };

  const usarEnlace = async (e) => {
    e.preventDefault();
    const texto = enlace.trim();
    if (!texto || subiendo) return;
    setSubiendo(true);
    try {
      const r = await onEnlace(tipo, texto);
      if (r.ok) setEnlace('');
      else avisar(ERRORES_ENLACE.includes(r.codigo) ? t(`perfil.fotos.enlace_${r.codigo}`) : r.error || t('perfil.fotos.error'), 'error');
    } finally { setSubiendo(false); }
  };

  const empezar = (e) => {
    if (!url || pendiente) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const caja = e.currentTarget.getBoundingClientRect();
    arrastre.current = { x: e.clientX, y: e.clientY, ox: img?.x ?? 50, oy: img?.y ?? 50, ancho: caja.width, alto: caja.height };
  };
  const mover = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const z = img?.zoom || 1;
    const x = Math.min(100, Math.max(0, a.ox - ((e.clientX - a.x) / a.ancho) * 100 / z));
    const y = Math.min(100, Math.max(0, a.oy - ((e.clientY - a.y) / a.alto) * 100 / z));
    onCambio({ x: Math.round(x), y: Math.round(y) });
  };
  const soltar = () => { arrastre.current = null; };
  const teclas = (e) => {
    const paso = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (!paso) return;
    e.preventDefault();
    onCambio({ x: Math.min(100, Math.max(0, (img?.x ?? 50) + paso[0])), y: Math.min(100, Math.max(0, (img?.y ?? 50) + paso[1])) });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="slider" tabIndex={url ? 0 : -1} aria-label={t('perfil.fotos.encuadre')} aria-valuetext={`${img?.x ?? 50} / ${img?.y ?? 50}`}
        onPointerDown={empezar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onKeyDown={teclas} data-sin-gesto
        className={`pf-foco relative mx-auto touch-none select-none overflow-hidden bg-[#3d355e] ${url ? 'cursor-grab active:cursor-grabbing' : ''} ${redonda ? 'h-32 w-32 rounded-full' : 'aspect-[5/2] w-full rounded-[20px]'}`}
      >
        {pendiente ? <Foto key={pendiente.url} img={{ url: pendiente.url, video: true, x: 50, y: 50, zoom: 1, ...pendiente.tramo }} />
          : url && <Foto img={img?.url ? { ...img, ...(tramoMovido || {}) } : { url, x: 50, y: 50, zoom: 1 }} onDuracion={videoGuardado ? (s) => setDuracion({ url: img.url, segundos: Number.isFinite(s) && s > 0 ? s : null }) : undefined} />}
      </div>
      {pendiente && (
        <TramoVideo
          tramo={pendiente.tramo} duracion={pendiente.duracion} max={maxTramo} tamano={pendiente.archivo.size} limites={limites} ocupado={subiendo}
          onCambio={(tramo) => setPendiente((p) => ({ ...p, tramo }))} onAceptar={subirPendiente} onCancelar={soltarPendiente}
        />
      )}
      {url && !pendiente && <p className="flex items-center justify-center gap-1 text-[11px] font-semibold text-[#6b6390]"><Move size={12} /> {t('perfil.fotos.arrastra')}</p>}
      {!pendiente && videoGuardado && tramoVisto && segundos > 0.6 && (
        <TramoVideo
          tramo={tramoVisto} duracion={segundos} max={maxTramo} limites={limites} ocupado={subiendo || !tramoMovido} textoAceptar={t('perfil.tramo.guardar')}
          onCambio={(tramo) => setCambioTramo({ url: img.url, tramo })} onAceptar={guardarTramo} onCancelar={tramoMovido ? () => setCambioTramo(null) : null}
        />
      )}
      {img?.url && !pendiente && (
        <Deslizador etiqueta={t('perfil.fotos.zoom')} valor={img.zoom || 1} min={1} max={3} paso={0.05} onChange={(zoom) => onCambio({ zoom })} />
      )}
      <div className="flex flex-wrap gap-2">
        <input ref={entrada} type="file" accept="image/png,image/jpeg,image/gif,image/webp,.gif,.webp,.apng,video/mp4,video/webm,.mp4,.m4v,.webm" onChange={elegir} className="hidden" />
        <button type="button" onClick={() => entrada.current?.click()} disabled={subiendo} className="pf-boton pf-foco flex-1">
          {subiendo ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} {t('perfil.fotos.subir')}
        </button>
        {img?.url && (
          <button type="button" onClick={() => onQuitar(tipo)} className="pf-boton pf-boton-suave pf-foco">
            <Trash2 size={16} /> {redonda ? t('perfil.fotos.usarDiscord') : t('perfil.fotos.quitar')}
          </button>
        )}
      </div>
      <form onSubmit={usarEnlace} className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t('perfil.fotos.enlace')}</span>
          <Link2 size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9b87e0]" aria-hidden="true" />
          <input
            type="url" inputMode="url" autoComplete="off" spellCheck={false} maxLength={2000} value={enlace} onChange={(e) => setEnlace(e.target.value)}
            placeholder={t('perfil.fotos.enlace')} className="pf-campo w-full pl-9" data-enlace-foto={tipo}
          />
        </label>
        <button type="submit" disabled={subiendo || !enlace.trim()} className="pf-boton pf-foco shrink-0 disabled:opacity-50">
          {subiendo ? <Loader2 size={16} className="animate-spin" /> : null} {t('perfil.fotos.usar')}
        </button>
      </form>
      <p className="text-[11px] text-[#6b6390]">{t('perfil.fotos.limites')}</p>
      <p className="text-[11px] text-[#6b6390]">{t('perfil.fotos.enlaceNota')}</p>
    </div>
  );
}

export default function EditorPerfil({ datos, pestanaInicial = 'fotos', perfil: api, portalFetch, onCerrar, avisar }) {
  const { t } = useTranslation();
  const [pestana, setPestana] = useState(PESTANAS.includes(pestanaInicial) ? pestanaInicial : 'fotos');
  const [borrador, setBorrador] = useState(() => copia(datos.perfil));
  const [original] = useState(() => firma(copia(datos.perfil)));
  const [guardando, setGuardando] = useState(false);
  const [salir, setSalir] = useState(false);
  const [emojisServidor, setEmojisServidor] = useState(null);
  const [nuevaEtiqueta, setNuevaEtiqueta] = useState('');
  const caja = useRef(null);
  const cambiado = firma(borrador) !== original;

  // Las fotos se suben al momento: su dirección entra también en el borrador.
  const nueva = (r) => ({ url: r.url, x: 50, y: 50, zoom: 1, inicio: r.inicio ?? null, fin: r.fin ?? null });
  const subir = async (tipo, datosUrl) => {
    const r = await api.subir(tipo, datosUrl);
    if (r.ok) setBorrador((b) => ({ ...b, [tipo]: nueva(r) }));
    return r;
  };
  const subirEnlace = async (tipo, enlace) => {
    const r = await api.subirEnlace(tipo, enlace);
    if (r.ok) setBorrador((b) => ({ ...b, [tipo]: nueva(r) }));
    return r;
  };
  const subirVideo = async (tipo, archivo, tramo) => {
    const r = await api.subirVideo(tipo, archivo, tramo);
    if (r.ok) setBorrador((b) => ({ ...b, [tipo]: nueva(r) }));
    return r;
  };
  const guardarTramo = async (tipo, tramo) => {
    const r = await api.guardarTramo(tipo, tramo);
    if (r.ok) setBorrador((b) => ({ ...b, [tipo]: { ...b[tipo], url: r.url, inicio: r.inicio ?? null, fin: r.fin ?? null } }));
    return r;
  };
  const quitar = async (tipo) => {
    const r = await api.quitar(tipo);
    if (r.ok) setBorrador((b) => ({ ...b, [tipo]: { ...b[tipo], url: null } }));
    else avisar(t('perfil.fotos.error'), 'error');
  };
  const poner = (clave, cambios) => setBorrador((b) => ({ ...b, [clave]: { ...b[clave], ...cambios } }));

  const cerrar = () => { if (cambiado && !salir) setSalir(true); else onCerrar(); };
  const cerrarRef = useRef(cerrar);
  useEffect(() => { cerrarRef.current = cerrar; });

  // Esc cierra y Tab no sale de la ventana. El foco vuelve a donde estaba al cerrar.
  useEffect(() => {
    const antes = document.activeElement;
    caja.current?.querySelector('[data-primero]')?.focus();
    const tecla = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrarRef.current(); return; }
      if (e.key !== 'Tab' || !caja.current) return;
      const focos = [...caja.current.querySelectorAll('button:not([disabled]), input:not([disabled]):not(.hidden), select, [tabindex="0"]')].filter((el) => el.offsetParent !== null);
      if (!focos.length) return;
      const [primero, ultimo] = [focos[0], focos[focos.length - 1]];
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); } else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener('keydown', tecla, true);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla, true); document.body.style.overflow = scroll; antes?.focus?.(); };
  }, []);

  // Emojis y stickers de sus servidores: se piden al abrir la pestaña «Estado».
  useEffect(() => {
    if (pestana !== 'estado' || emojisServidor) return undefined;
    let vivo = true;
    portalFetch('/api/portal/perfil/emojis').then((r) => (r.ok ? r.json() : [])).catch(() => [])
      .then((l) => { if (vivo) setEmojisServidor(Array.isArray(l) ? l : []); });
    return () => { vivo = false; };
  }, [pestana, emojisServidor, portalFetch]);

  const guardar = async () => {
    setGuardando(true);
    const r = await api.guardar(borrador);
    setGuardando(false);
    if (r.ok) { avisar(t('perfil.guardado')); onCerrar(); } else avisar(r.error || t('perfil.errorGuardar'), 'error');
  };

  // Cambiar de qué servidor salen los roles: se guarda ya, para traer los roles de ese servidor.
  const cambiarServidorRoles = async (guildId) => {
    poner('roles', { guildId: guildId || null });
    const r = await api.guardar({ roles: { guildId: guildId || null } });
    if (!r.ok) avisar(t('perfil.errorGuardar'), 'error');
  };

  const roles = useMemo(() => datos.rolesServidor?.roles || [], [datos]);
  const vistaPrevia = useMemo(() => ({ ...datos, perfil: { ...datos.perfil, ...borrador }, etiquetas: etiquetasDe(roles, borrador) }), [datos, borrador, roles]);
  const nombreDiscord = datos.discord.nombre;
  const disponibles = datos.widgetsDisponibles || Object.keys(WIDGETS).filter((w) => w !== 'mascotas');
  const widgets = borrador.widgets || [];
  const moverWidget = (i, d) => setBorrador((b) => { const l = [...b.widgets]; [l[i], l[i + d]] = [l[i + d], l[i]]; return { ...b, widgets: l }; });
  const propias = borrador.etiquetas || [];
  const anadirEtiqueta = (texto) => {
    const limpio = texto.trim().slice(0, 24);
    if (!limpio || propias.length >= 8) return;
    setBorrador((b) => ({ ...b, etiquetas: [...(b.etiquetas || []), { texto: limpio, color: '' }] }));
    setNuevaEtiqueta('');
  };

  return (
    <div data-pf-capa className="pf-velo flex items-end justify-center sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <div ref={caja} role="dialog" aria-modal="true" aria-labelledby="pf-editor-titulo"
        className="pf pf-dialogo flex h-[94dvh] w-full sm:h-[min(860px,94dvh)] max-w-[980px] flex-col overflow-hidden rounded-t-[30px] bg-[#f7f4ff] shadow-2xl sm:rounded-[30px]">
        <div className="flex items-center justify-between gap-3 border-b border-[#e4dcfb] px-4 py-3 sm:px-5">
          <h2 id="pf-editor-titulo" className="pf-titulo text-xl font-semibold text-[#3d355e]">{t('perfil.editar')}</h2>
          <button type="button" onClick={cerrar} className="pf-boton-oscuro pf-foco !h-10 !min-w-10 !px-0" aria-label={t('perfil.cerrar')} data-primero><X size={18} /></button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto overscroll-contain md:grid-cols-[minmax(0,380px)_minmax(0,1fr)] md:overflow-hidden">
          {/* Vista previa en vivo */}
          <div className="border-b border-[#e4dcfb] p-4 md:overflow-y-auto md:border-b-0 md:border-r">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#9b87e0]">{t('perfil.vistaPrevia')}</p>
            <CabeceraPerfil datos={vistaPrevia} vista />
          </div>

          <div className="flex min-w-0 flex-col md:overflow-hidden">
            <div role="tablist" aria-label={t('perfil.editar')} className="sticky top-0 z-10 flex gap-1 overflow-x-auto bg-[#f7f4ff] px-3 pb-1.5 pt-3 sm:gap-1.5 sm:px-4 md:static" data-sin-gesto>
              {PESTANAS.map((p) => (
                <button key={p} type="button" role="tab" aria-selected={pestana === p} onClick={() => setPestana(p)} className="pf-pestana pf-foco">{t(`perfil.pestanas.${p}`)}</button>
              ))}
            </div>

            <div className="flex flex-col gap-3 p-4 md:overflow-y-auto" role="tabpanel">
              {pestana === 'fotos' && (
                <>
                  <Seccion titulo={t('perfil.fotos.perfil')} nota={t('perfil.fotos.perfilNota')}>
                    <AjusteFoto tipo="avatar" img={borrador.avatar} discordUrl={datos.discord.avatar} limites={datos.limites} onSubir={subir} onVideo={subirVideo} onTramo={guardarTramo} onEnlace={subirEnlace} onQuitar={quitar} onCambio={(c) => poner('avatar', c)} avisar={avisar} />
                  </Seccion>
                  <Seccion titulo={t('perfil.fotos.fondo')} nota={t('perfil.fotos.fondoNota')}>
                    <div className="flex flex-wrap gap-2">
                      {['ninguno', 'solido', 'degradado'].map((tipo) => (
                        <button key={tipo} type="button" aria-pressed={borrador.fondoAvatar?.tipo === tipo} onClick={() => poner('fondoAvatar', { tipo })} className="pf-opcion pf-foco flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#3d355e]">
                          <span className="h-6 w-6 rounded-full ring-1 ring-[#d8cff7]" style={fondoAvatar({ ...borrador.fondoAvatar, tipo }) || { background: '#9b87e0' }} />
                          {t(`perfil.fotos.fondo_${tipo}`)}
                        </button>
                      ))}
                    </div>
                    {borrador.fondoAvatar?.tipo !== 'ninguno' && (
                      <div className="mt-3 flex flex-col gap-2.5">
                        <ElegirColor etiqueta={t('perfil.color1')} valor={borrador.fondoAvatar?.c1} onChange={(c1) => poner('fondoAvatar', { c1 })} />
                        {borrador.fondoAvatar?.tipo === 'degradado' && <ElegirColor etiqueta={t('perfil.color2')} valor={borrador.fondoAvatar?.c2} onChange={(c2) => poner('fondoAvatar', { c2 })} />}
                      </div>
                    )}
                  </Seccion>
                  <Seccion titulo={t('perfil.fotos.portada')} nota={t('perfil.fotos.portadaNota')}>
                    <AjusteFoto tipo="portada" img={borrador.portada} limites={datos.limites} onSubir={subir} onVideo={subirVideo} onTramo={guardarTramo} onEnlace={subirEnlace} onQuitar={quitar} onCambio={(c) => poner('portada', c)} avisar={avisar} />
                  </Seccion>
                </>
              )}

              {pestana === 'nombre' && (
                <>
                  <Seccion titulo={t('perfil.nombre.titulo')} nota={t('perfil.nombre.nota')}>
                    <input className="pf-campo" maxLength={32} value={borrador.nombre?.texto || ''} placeholder={nombreDiscord} onChange={(e) => poner('nombre', { texto: e.target.value })} aria-label={t('perfil.nombre.titulo')} />
                  </Seccion>
                  <Seccion titulo={t('perfil.nombre.letra')}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {FUENTES.map((f) => (
                        <button key={f.id} type="button" aria-pressed={(borrador.nombre?.fuente || 'normal') === f.id} onClick={() => poner('nombre', { fuente: f.id })} className="pf-opcion pf-foco min-w-0">
                          <span className="block truncate text-[17px] leading-snug text-[#3d355e]" style={estiloNombre({ fuente: f.id, c1: '#3d355e' })}>{borrador.nombre?.texto || nombreDiscord}</span>
                          <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-[#9b87e0]">{f.nombre}</span>
                        </button>
                      ))}
                    </div>
                  </Seccion>
                  <Seccion titulo={t('perfil.nombre.color')}>
                    <div className="mb-3 flex gap-2">
                      {['solido', 'degradado'].map((tipo) => (
                        <button key={tipo} type="button" aria-pressed={(borrador.nombre?.tipo || 'solido') === tipo} onClick={() => poner('nombre', { tipo })} className="pf-opcion pf-foco min-h-[44px] flex-1 text-sm font-semibold text-[#3d355e]">{t(`perfil.nombre.${tipo}`)}</button>
                      ))}
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <ElegirColor etiqueta={t('perfil.color1')} valor={borrador.nombre?.c1} onChange={(c1) => poner('nombre', { c1 })} />
                      {borrador.nombre?.tipo === 'degradado' && <ElegirColor etiqueta={t('perfil.color2')} valor={borrador.nombre?.c2} onChange={(c2) => poner('nombre', { c2 })} />}
                    </div>
                  </Seccion>
                </>
              )}

              {pestana === 'estado' && (
                <>
                  <Seccion titulo={t('perfil.estado.titulo')} nota={t('perfil.estado.nota')}>
                    <input className="pf-campo" maxLength={60} value={borrador.estado?.texto || ''} placeholder={t('perfil.estado.vacio')} onChange={(e) => poner('estado', { texto: e.target.value })} aria-label={t('perfil.estado.titulo')} />
                  </Seccion>
                  <Seccion titulo={t('perfil.estado.emoji')}>
                    <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
                      {EMOJIS.map((em) => (
                        <button key={em} type="button" aria-pressed={borrador.estado?.emoji === em && !borrador.estado?.imagen} onClick={() => poner('estado', { emoji: em, imagen: '' })} data-sin-minimo
                          className="pf-foco grid aspect-square place-items-center rounded-xl text-xl transition-transform hover:scale-110 aria-pressed:bg-[#e6dfff]">{em}</button>
                      ))}
                    </div>
                    {(borrador.estado?.emoji || borrador.estado?.imagen) && (
                      <button type="button" onClick={() => poner('estado', { emoji: '', imagen: '' })} className="pf-boton pf-boton-suave pf-foco mt-2.5"><Trash2 size={15} /> {t('perfil.estado.sinEmoji')}</button>
                    )}
                  </Seccion>
                  <Seccion titulo={t('perfil.estado.deServidores')} nota={t('perfil.estado.pequenos')}>
                    {!emojisServidor ? <Loader2 size={18} className="animate-spin text-[#9b87e0]" /> : emojisServidor.length === 0 ? (
                      <p className="text-xs text-[#6b6390]">{t('perfil.estado.sinServidores')}</p>
                    ) : emojisServidor.map((s) => (
                      <div key={s.id} className="mb-3 last:mb-0">
                        <p className="mb-1.5 truncate text-xs font-bold text-[#3d355e]">{s.nombre}</p>
                        <div className="flex flex-wrap gap-1">
                          {[...s.emojis, ...s.stickers].map((e) => (
                            <button key={e.url} type="button" title={e.nombre} aria-label={e.nombre} aria-pressed={borrador.estado?.imagen === e.url} onClick={() => poner('estado', { imagen: e.url, emoji: '' })} data-sin-minimo
                              className="pf-foco grid h-11 w-11 place-items-center rounded-xl transition-transform hover:scale-110 aria-pressed:bg-[#e6dfff]">
                              <img src={e.url} alt="" loading="lazy" className="h-8 w-8 object-contain" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </Seccion>
                </>
              )}

              {pestana === 'etiquetas' && (
                <>
                  <Seccion titulo={t('perfil.servidor.titulo')} nota={t('perfil.servidor.nota')}>
                    <select className="pf-campo" value={borrador.servidorFijo || ''} onChange={(e) => setBorrador((b) => ({ ...b, servidorFijo: e.target.value || null }))} aria-label={t('perfil.servidor.titulo')}>
                      <option value="">{t('perfil.servidor.auto')}</option>
                      {datos.servidores.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                    </select>
                  </Seccion>
                  <Seccion titulo={t('perfil.etiquetas.roles')} nota={t('perfil.etiquetas.rolesNota')}>
                    <select className="pf-campo mb-2.5" value={borrador.roles?.guildId || ''} onChange={(e) => cambiarServidorRoles(e.target.value)} aria-label={t('perfil.etiquetas.deServidor')}>
                      <option value="">{t('perfil.etiquetas.mismoServidor')}</option>
                      {datos.servidores.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                    </select>
                    {roles.length === 0 ? <p className="text-xs text-[#6b6390]">{t('perfil.etiquetas.sinRoles')}</p> : (
                      <ul className="flex flex-col gap-2">
                        {roles.map((r) => {
                          const oculto = (borrador.roles?.ocultos || []).includes(r.id);
                          const cambio = (borrador.roles?.cambios || []).find((c) => c.id === r.id);
                          const alternar = () => setBorrador((b) => { const o = new Set(b.roles?.ocultos || []); if (o.has(r.id)) o.delete(r.id); else o.add(r.id); return { ...b, roles: { ...b.roles, ocultos: [...o] } }; });
                          const renombrar = (texto) => setBorrador((b) => ({ ...b, roles: { ...b.roles, cambios: [...(b.roles?.cambios || []).filter((c) => c.id !== r.id), ...(texto ? [{ id: r.id, texto, color: cambio?.color || '' }] : [])] } }));
                          return (
                            <li key={r.id} className="flex items-center gap-2">
                              <button type="button" onClick={alternar} aria-pressed={!oculto} className="pf-foco grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-[#d8cff7]" aria-label={oculto ? t('perfil.etiquetas.mostrar', { rol: r.nombre }) : t('perfil.etiquetas.ocultar', { rol: r.nombre })}>
                                {!oculto && <Check size={17} className="text-[#3d355e]" />}
                              </button>
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color || '#9b87e0' }} />
                              <input className={`pf-campo ${oculto ? 'opacity-50' : ''}`} maxLength={24} value={cambio?.texto ?? ''} placeholder={r.nombre} onChange={(e) => renombrar(e.target.value)} aria-label={t('perfil.etiquetas.renombrar', { rol: r.nombre })} />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Seccion>
                  <Seccion titulo={t('perfil.etiquetas.propias')} nota={t('perfil.etiquetas.propiasNota')}>
                    <ul className="flex flex-col gap-2">
                      {propias.map((e, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-2">
                          <input className="pf-campo min-w-0 flex-1" maxLength={24} value={e.texto} onChange={(ev) => setBorrador((b) => ({ ...b, etiquetas: b.etiquetas.map((x, j) => (j === i ? { ...x, texto: ev.target.value } : x)) }))} aria-label={t('perfil.etiquetas.texto')} />
                          <button type="button" onClick={() => setBorrador((b) => ({ ...b, etiquetas: b.etiquetas.filter((_, j) => j !== i) }))} className="pf-boton pf-boton-suave pf-foco !px-3" aria-label={t('perfil.etiquetas.quitar', { texto: e.texto })}><Trash2 size={15} /></button>
                          <div className="w-full"><ElegirColor etiqueta={t('perfil.color1')} valor={e.color} onChange={(color) => setBorrador((b) => ({ ...b, etiquetas: b.etiquetas.map((x, j) => (j === i ? { ...x, color } : x)) }))} /></div>
                        </li>
                      ))}
                    </ul>
                    {propias.length < 8 && (
                      <>
                        <form className="mt-2.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); anadirEtiqueta(nuevaEtiqueta); }}>
                          <input className="pf-campo min-w-0 flex-1" maxLength={24} value={nuevaEtiqueta} onChange={(e) => setNuevaEtiqueta(e.target.value)} placeholder={t('perfil.etiquetas.nueva')} aria-label={t('perfil.etiquetas.nueva')} />
                          <button type="submit" className="pf-boton pf-foco !px-4" disabled={!nuevaEtiqueta.trim()} aria-label={t('perfil.etiquetas.anadir')}><Plus size={16} /></button>
                        </form>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {PRONOMBRES.filter((p) => !propias.some((e) => e.texto === p)).map((p) => (
                            <button key={p} type="button" onClick={() => anadirEtiqueta(p)} className="pf-etiqueta pf-foco min-h-[36px] !bg-[#e6dfff] !text-[#3d355e]"><Plus size={11} /> {p}</button>
                          ))}
                        </div>
                      </>
                    )}
                  </Seccion>
                </>
              )}

              {pestana === 'widgets' && (
                <>
                  <Seccion titulo={t('perfil.widgets.puestos')} nota={t('perfil.widgets.puestosNota')}>
                    {widgets.length === 0 ? <p className="text-xs text-[#6b6390]">{t('perfil.widgets.ninguno')}</p> : (
                      <ul className="flex flex-col gap-2">
                        {widgets.map((id, i) => {
                          const w = WIDGETS[id];
                          if (!w) return null;
                          const Icono = w.icono;
                          return (
                            <li key={id} className="flex items-center gap-2 rounded-2xl bg-[#9b87e0] p-1.5 pl-3 text-white">
                              <Icono size={17} className="shrink-0" />
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t(w.clave)}</span>
                              <button type="button" disabled={i === 0} onClick={() => moverWidget(i, -1)} className="pf-foco grid h-10 w-10 place-items-center rounded-xl bg-white/20 disabled:opacity-35" aria-label={t('perfil.widgets.subir', { nombre: t(w.clave) })}><ArrowUp size={16} /></button>
                              <button type="button" disabled={i === widgets.length - 1} onClick={() => moverWidget(i, 1)} className="pf-foco grid h-10 w-10 place-items-center rounded-xl bg-white/20 disabled:opacity-35" aria-label={t('perfil.widgets.bajar', { nombre: t(w.clave) })}><ArrowDown size={16} /></button>
                              <button type="button" onClick={() => setBorrador((b) => ({ ...b, widgets: b.widgets.filter((x) => x !== id) }))} className="pf-foco grid h-10 w-10 place-items-center rounded-xl bg-[#3d355e]/40" aria-label={t('perfil.widgets.quitar', { nombre: t(w.clave) })}><X size={16} /></button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Seccion>
                  <Seccion titulo={t('perfil.widgets.anadir')}>
                    {disponibles.filter((id) => !widgets.includes(id)).length === 0 ? <p className="text-xs text-[#6b6390]">{t('perfil.widgets.todos')}</p> : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {disponibles.filter((id) => !widgets.includes(id) && WIDGETS[id]).map((id) => {
                          const Icono = WIDGETS[id].icono;
                          return (
                            <button key={id} type="button" onClick={() => setBorrador((b) => ({ ...b, widgets: [...(b.widgets || []), id] }))} className="pf-opcion pf-foco flex min-h-[48px] items-center gap-2.5 text-sm font-semibold text-[#3d355e]">
                              <Icono size={17} className="shrink-0 text-[#9b87e0]" />
                              <span className="min-w-0 flex-1">
                                <span className="block">{t(WIDGETS[id].clave)}</span>
                                <span className="block text-[11px] font-normal text-[#6b6390]">{t(`perfil.widgets.desc_${id}`)}</span>
                              </span>
                              <Plus size={16} className="shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </Seccion>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e4dcfb] px-4 py-3 sm:px-5" data-pegado-movil>
          {salir ? (
            <>
              <span className="mr-auto text-sm font-semibold text-[#3d355e]">{t('perfil.salirSinGuardar')}</span>
              <button type="button" onClick={() => setSalir(false)} className="pf-boton pf-boton-suave pf-foco">{t('perfil.seguir')}</button>
              <button type="button" onClick={onCerrar} className="pf-boton pf-foco">{t('perfil.salir')}</button>
            </>
          ) : (
            <>
              <button type="button" onClick={cerrar} className="pf-boton pf-boton-suave pf-foco">{t('perfil.cancelar')}</button>
              <button type="button" onClick={guardar} disabled={!cambiado || guardando} className="pf-boton pf-foco min-w-[120px]">
                {guardando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {t('perfil.guardar')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
