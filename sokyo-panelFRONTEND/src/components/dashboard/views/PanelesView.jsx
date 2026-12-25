// Vista de Paneles de autoasignación de roles.
// Lista de paneles + editor completo (tipo, apariencia, opciones y roles).
import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  MousePointerClick, List, Smile, ShieldCheck, Plus, Pencil, Trash2, X, Send, Hash, Info, GripVertical, Upload, Copy, Loader2,
} from 'lucide-react';
import { normalizarBusqueda } from '../../../lib/busqueda';
import { Toggle } from '../../ui/primitives';
import { EmojiPicker } from '../../ui/EmojiPicker';
import { API_URL } from '../../../lib/api';
import { OpcionCrear } from '../CrearAlVuelo';
import VistaDiscord from '../VistaDiscord';
import EstadoSubida from '../EstadoSubida';
import { useSubidaImagen, resolverEnlaceImagen, ACEPTA_IMAGEN } from '../../../hooks/useSubidaImagen';
import { useAutoguardado, borrarBorrador } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { preguntar, avisar } from '../../../lib/preguntar';
import Plegable from '../Plegable';
import { useCerrarConEscape } from '../../../hooks/useCerrarConEscape';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const inputCls = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand';

const TIPOS = [
  { id: 'boton', icon: MousePointerClick },
  { id: 'menu', icon: List },
  { id: 'reaccion', icon: Smile },
  { id: 'verificacion', icon: ShieldCheck },
];
const ESTILOS_BTN = ['primary', 'secondary', 'success', 'danger'];
const COLOR_DEFECTO = '#5865F2';
// 2.8.3: plantillas. Los roles que falten se crean al elegirla (si ya hay uno con ese nombre, se usa ese).
// Nombres y textos en paneles_v.pl.<id>; `roles`: [clave, color, emoji].
const PLANTILLAS = [
  { id: 'colores', tipo: 'boton', exclusivo: true, roles: [['rojo', '#ef4444', '🔴'], ['azul', '#3b82f6', '🔵'], ['verde', '#22c55e', '🟢'], ['amarillo', '#eab308', '🟡'], ['morado', '#a855f7', '🟣'], ['rosa', '#ec4899', '🌸']] },
  { id: 'avisos', tipo: 'boton', exclusivo: false, roles: [['anuncios', '#5865F2', '📢'], ['eventos', '#f59e0b', '🎉'], ['sorteos', '#22c55e', '🎁'], ['directos', '#ef4444', '🔴']] },
  { id: 'edad', tipo: 'menu', exclusivo: true, roles: [['menor', '#99AAB5', '🧒'], ['mayor', '#99AAB5', '🧑']] },
  { id: 'pronombres', tipo: 'menu', exclusivo: false, roles: [['el', '#99AAB5', '🔹'], ['ella', '#99AAB5', '🔸'], ['elle', '#99AAB5', '🔺']] },
];

export default function PanelesView({ dash }) {
  const { t } = useTranslation();
  const { paneles, canales, emojisServidor, rolesDetalle, crearPanel, editarPanel, publicarPanel, eliminarPanel, subirImagenPanel, crearRol } = dash;
  const [editando, setEditando] = useState(null); // null | {} (nuevo) | panel (editar)
  const [preparando, setPreparando] = useState(null); // id de la plantilla que está creando sus roles
  const [falloPlantilla, setFalloPlantilla] = useState('');

  const usarPlantilla = async (pl) => {
    setPreparando(pl.id); setFalloPlantilla('');
    const items = [];
    let creados = 0; let fallos = 0;
    for (const [clave, color, emoji] of pl.roles) {
      const nombre = t(`dashboard.paneles_v.pl.${pl.id}.roles.${clave}`);
      const existe = rolesDetalle.find((r) => normalizarBusqueda(r.nombre) === normalizarBusqueda(nombre));
      let id = existe?.gestionable ? existe.id : null;
      if (existe && !existe.gestionable) fallos += 1; // ya existe, pero está por encima del bot
      if (!existe) {
        const r = await crearRol({ nombre, color }, { recargar: false });
        if (r?.ok && r.rol?.id) { id = r.rol.id; creados += 1; } else fallos += 1;
      }
      if (id) items.push({ roleId: id, emoji, label: nombre, descripcion: '', duracionMin: 0, estilo: 'secondary' });
    }
    if (creados) await dash.cargarRolesDetalle?.();
    setPreparando(null);
    if (!items.length) { setFalloPlantilla(t('dashboard.paneles_v.plFallo')); return; }
    if (fallos) setFalloPlantilla(t('dashboard.paneles_v.plParcial', { count: fallos }));
    borrarBorrador('paneles:nuevo'); // que un borrador viejo no pise la plantilla
    setEditando({ tipo: pl.tipo, exclusivo: pl.exclusivo, titulo: t(`dashboard.paneles_v.pl.${pl.id}.titulo`), descripcion: t(`dashboard.paneles_v.pl.${pl.id}.descripcion`), items });
  };
  // «Duplicar»: el editor de crear con todo copiado, como borrador nuevo (sin publicar ni mensaje).
  const duplicar = (p) => {
    const { _id, messageId, ...resto } = p;
    void _id; void messageId;
    borrarBorrador('paneles:nuevo');
    setEditando({ ...resto, titulo: t('dashboard.paneles_v.tituloCopia', { name: p.titulo || t('dashboard.paneles_v.untitled') }).slice(0, 256), items: (p.items || []).map((i) => ({ ...i })) });
  };

  const nombreCanal = (id) => canales.find((c) => c.id === id)?.nombre;
  const hayBloqueados = rolesDetalle.some((r) => !r.gestionable);

  // Una ficha por panel (con publicar, editar y borrar).
  const fichas = (lista) => (
    <div className="space-y-3">{lista.map((p) => {
            const TipoIcon = (TIPOS.find((x) => x.id === p.tipo) || TIPOS[0]).icon;
            return (
              <div key={p._id} className={`${card} flex items-center gap-4`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand"><TipoIcon size={18} /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold text-fg">{p.titulo || t('dashboard.paneles_v.untitled')}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span>{t(`dashboard.paneles_v.types.${p.tipo}`)}</span>
                    <span>· {t('dashboard.paneles_v.roleCount', { count: p.items?.length || 0 })}</span>
                    {p.channelId && <span>· <Hash size={11} className="inline" />{nombreCanal(p.channelId) || '—'}</span>}
                    {p.exclusivo && <span>· {t('dashboard.paneles_v.exclusiveTag')}</span>}
                    {p.messageId ? <span className="text-success">· {t('dashboard.paneles_v.published')}</span> : <span className="text-warning">· {t('dashboard.paneles_v.draft')}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button onClick={() => publicarPanel(p._id, p.channelId)} disabled={!p.channelId} className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-muted transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-40" title={t('dashboard.paneles_v.publish')}>
                    <Send size={14} /> {p.messageId ? t('dashboard.paneles_v.republish') : t('dashboard.paneles_v.publish')}
                  </button>
                  <button onClick={() => setEditando(p)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-fg" title={t('dashboard.paneles_v.edit')} aria-label={t('dashboard.paneles_v.edit')}><Pencil size={15} /></button>
                  <button onClick={() => duplicar(p)} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-fg" title={t('dashboard.duplicar.boton')} aria-label={t('dashboard.duplicar.boton')}><Copy size={15} /></button>
                  <button onClick={async () => { if (await preguntar(t('dashboard.paneles_v.confirmDelete'))) await eliminarPanel(p._id); }} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:border-danger/40 hover:text-danger" title={t('dashboard.paneles_v.delete')}><Trash2 size={15} /></button>
                </div>
              </div>
            );
    })}</div>
  );
  const publicados = paneles.filter((p) => p.messageId);
  const borradores = paneles.filter((p) => !p.messageId);

  return (
    <div className="space-y-5">
      <div data-help="paneles-crear" className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{t('dashboard.paneles_v.intro')}</p>
        <button
          onClick={() => setEditando({})}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90"
        >
          <Plus size={16} /> {t('dashboard.paneles_v.create')}
        </button>
      </div>

      {hayBloqueados && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
          <Info size={16} className="mt-0.5 shrink-0 text-brand" />
          <p className="text-xs text-muted">{t('dashboard.roles_v.hierarchyHint')}</p>
        </div>
      )}

      {/* 2.8.3: plantillas que crean los roles que falten */}
      <div className="rounded-2xl border border-line bg-card p-4">
        <p className="text-sm font-semibold text-fg">{t('dashboard.paneles_v.plTitulo')}</p>
        <p className="mb-3 text-xs text-muted">{t('dashboard.paneles_v.plSub')}</p>
        <div className="flex flex-wrap gap-2">
          {PLANTILLAS.map((pl) => (
            <button key={pl.id} type="button" onClick={() => usarPlantilla(pl)} disabled={!!preparando}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg hover:border-brand disabled:opacity-50">
              {preparando === pl.id && <Loader2 size={13} className="animate-spin" />} {t(`dashboard.paneles_v.pl.${pl.id}.boton`)}
            </button>
          ))}
        </div>
        {falloPlantilla && <p role="alert" className="mt-2 text-xs font-semibold text-warning">{falloPlantilla}</p>}
      </div>

      {/* CAL-0056: los paneles en bloques: primero los que ya están en Discord y luego los borradores. */}
      {paneles.length === 0 ? (
        <div className={`${card} flex flex-col items-center gap-2 py-12 text-center`}>
          <MousePointerClick size={32} className="text-muted" />
          <p className="text-sm italic text-muted">{t('dashboard.paneles_v.empty')}</p>
        </div>
      ) : (
        <div data-help="paneles-lista" className="space-y-5">
          <Plegable id="paneles-publicados" emoji="📌" abierto titulo={t('dashboard.paneles_v.bloquePublicados')} sub={t('dashboard.paneles_v.bloquePublicadosSub')}
            resumen={t('dashboard.paneles_v.nPaneles', { count: publicados.length })} estado={publicados.length ? 'on' : 'off'}>
            {publicados.length ? fichas(publicados) : <p className="text-sm text-muted">{t('dashboard.paneles_v.ningunoPublicado')}</p>}
          </Plegable>
          {borradores.length > 0 && (
            <Plegable id="paneles-borradores" emoji="📝" abierto titulo={t('dashboard.paneles_v.bloqueBorradores')} sub={t('dashboard.paneles_v.bloqueBorradoresSub')}
              resumen={t('dashboard.paneles_v.nPaneles', { count: borradores.length })} estado="aviso">
              {fichas(borradores)}
            </Plegable>
          )}
        </div>
      )}

      <AnimatePresence>
        {editando && (
          <PanelModal
            panel={editando}
            canales={canales}
            emojis={emojisServidor}
            subirImagen={subirImagenPanel}
            roles={rolesDetalle.filter((r) => r.gestionable)}
            onClose={() => setEditando(null)}
            onGuardar={async (datos) => {
              const res = editando._id ? await editarPanel(editando._id, datos) : await crearPanel(datos);
              if (res?.aviso) await avisar(res.aviso);
              if (res) { borrarBorrador(`paneles:${editando._id || 'nuevo'}`); setEditando(null); }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Modal editor de panel ---
function PanelModal({ panel, canales, emojis, subirImagen, roles, onClose, onGuardar }) {
  const { t } = useTranslation();
  const editando = !!panel._id;

  const [tipo, setTipo] = useState(panel.tipo || 'boton');
  const [titulo, setTitulo] = useState(() => panel.titulo ?? t('dashboard.paneles_v.defTitulo'));
  const [descripcion, setDescripcion] = useState(() => panel.descripcion ?? t('dashboard.paneles_v.defDescripcion'));
  const [color, setColor] = useState(panel.color || COLOR_DEFECTO);
  const [imagen, setImagen] = useState(panel.imagen || '');
  const [imagenArchivo, setImagenArchivo] = useState(panel.imagenArchivo || '');
  const sub = useSubidaImagen(); // GIF grandes, WebP animados, vídeos → GIF (lib/imagenes.js)
  const [avisoEnlace, setAvisoEnlace] = useState('');
  const turnoEnlace = useRef(0);   // una respuesta de Tenor tardía no pisa lo hecho después
  const ultimoEnlace = useRef(''); // el mismo enlace no se pide dos veces (pegar + salir)
  const [channelId, setChannelId] = useState(panel.channelId || '');
  const [exclusivo, setExclusivo] = useState(!!panel.exclusivo);
  const [maxRoles, setMaxRoles] = useState(panel.maxRoles || 0);
  const [permitirQuitar, setPermitirQuitar] = useState(panel.permitirQuitar !== false);
  const [items, setItems] = useState(panel.items?.length ? panel.items.map((i) => ({ ...i })) : [{ roleId: '', emoji: '', label: '', descripcion: '', duracionMin: 0, estilo: 'secondary' }]);
  const [guardando, setGuardando] = useState(false);

  // Borrador de este panel en este dispositivo (useAutoguardado sin guardar): si se
  // recarga o se cierra la ventana sin guardar, al volver a abrirlo sigue como estaba.
  const borrador = useAutoguardado({ tipo, titulo, descripcion, color, imagen, imagenArchivo, channelId, exclusivo, maxRoles, permitirQuitar, items }, null, {
    borrador: `paneles:${panel._id || 'nuevo'}`,
    restaurar: (v) => {
      setTipo(v.tipo || 'boton'); setTitulo(v.titulo ?? ''); setDescripcion(v.descripcion ?? ''); setColor(v.color || COLOR_DEFECTO);
      setImagen(v.imagen || ''); setImagenArchivo(v.imagenArchivo || ''); setChannelId(v.channelId || ''); setExclusivo(!!v.exclusivo);
      setMaxRoles(v.maxRoles || 0); setPermitirQuitar(v.permitirQuitar !== false); if (Array.isArray(v.items) && v.items.length) setItems(v.items);
    },
  });

  // Cerrar (X, fuera o «Cancelar») descarta: si hay cambios sin guardar se pregunta antes,
  // y el borrador se quita (si no, al volver a abrirlo volvían los cambios descartados).
  // El borrador queda solo para una recarga o un cierre del navegador sin querer.
  const cerrar = async () => {
    if (borrador === 'borrador' && !await preguntar(t('dashboard.paneles_v.discardConfirm'))) return;
    borrarBorrador(`paneles:${panel._id || 'nuevo'}`);
    onClose();
  };

  const esVerif = tipo === 'verificacion';

  // Vista previa: la imagen subida (servida por la API) o la URL externa.
  const preview = imagenArchivo ? `${API_URL}/uploads/${imagenArchivo}` : (imagen.trim() || '');

  // Sube un archivo elegido por el usuario (lo lee como base64 y lo manda a la API).
  const onSubirArchivo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite re-elegir el mismo archivo
    if (!file) return;
    turnoEnlace.current++;
    setAvisoEnlace('');
    const r = await sub.preparar(file);
    if (!r) return;
    const res = await sub.subir(subirImagen, r.archivo);
    if (res?.archivo) { setImagenArchivo(res.archivo); setImagen(''); }
  };
  // Enlace de la página de Tenor/Giphy → el GIF de verdad (Discord no enseña la página).
  const revisarEnlace = async (valor) => {
    const limpio = String(valor || '').trim();
    if (!limpio || limpio === ultimoEnlace.current) return;
    ultimoEnlace.current = limpio;
    const mio = ++turnoEnlace.current;
    const r = await resolverEnlaceImagen(limpio);
    if (mio !== turnoEnlace.current) return;
    if (r.error) setAvisoEnlace(`error:${t('dashboard.imagen.enlace.tenorFallo')}`);
    else if (r.origen && r.url !== String(valor).trim()) { setImagen(r.url); setImagenArchivo(''); setAvisoEnlace(t(`dashboard.imagen.enlace.${r.origen}`)); }
  };

  const setItem = (idx, campo, valor) => setItems(items.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it)));
  const addItem = () => setItems([...items, { roleId: '', emoji: '', label: '', descripcion: '', duracionMin: 0, estilo: 'secondary' }]);
  const removeItem = (idx) => setItems(items.filter((_, i) => i !== idx));

  const guardar = async () => {
    setGuardando(true);
    // En verificación solo cuenta el primer rol.
    const itemsLimpios = (esVerif ? items.slice(0, 1) : items).filter((it) => it.roleId);
    await onGuardar({ tipo, titulo, descripcion, color, imagen: imagen.trim() || null, imagenArchivo: imagenArchivo || null, channelId: channelId || null, exclusivo, maxRoles, permitirQuitar, items: itemsLimpios });
    setGuardando(false);
  };

  useCerrarConEscape(cerrar);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={cerrar}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }} transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-line bg-card p-6 shadow-soft"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-fg">{editando ? t('dashboard.paneles_v.editTitle') : t('dashboard.paneles_v.createTitle')}</h2>
          <button onClick={cerrar} className="text-muted transition-colors hover:text-fg"><X size={20} /></button>
        </div>

        {/* Tipo de panel */}
        <label className="mb-2 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldType')}</label>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIPOS.map((x) => (
            <button
              key={x.id} onClick={() => setTipo(x.id)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-semibold transition-colors ${tipo === x.id ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}
            >
              <x.icon size={18} /> {t(`dashboard.paneles_v.types.${x.id}`)}
            </button>
          ))}
        </div>

        {/* Apariencia */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldChannel')}</label>
            <select value={channelId} onChange={(e) => setChannelId(e.target.value)} className={inputCls}>
              <option value="">{t('dashboard.paneles_v.noChannel')}</option>
              {canales.map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldColor')}</label>
            <div className="flex items-center gap-2">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-bg" />
              <span className="rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs text-fg">{color}</span>
            </div>
          </div>
        </div>

        <label className="mb-1.5 mt-3 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldTitle')}</label>
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={inputCls} />

        <label className="mb-1.5 mt-3 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldDesc')}</label>
        <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} rows={2} className={`${inputCls} resize-none`} />

        {/* Imagen / GIF del panel: subir un archivo o pegar una URL */}
        <label className="mb-1.5 mt-3 block text-xs font-semibold text-muted">{t('dashboard.paneles_v.fieldImage')}</label>
        <div className="flex gap-2">
          <input value={imagen} onChange={(e) => { turnoEnlace.current++; ultimoEnlace.current = ''; setImagen(e.target.value); setAvisoEnlace(''); if (e.target.value) setImagenArchivo(''); }}
            onBlur={(e) => e.target.value && revisarEnlace(e.target.value)}
            onPaste={(e) => { const v = e.clipboardData.getData('text'); setTimeout(() => revisarEnlace(v), 0); }}
            placeholder={t('dashboard.paneles_v.imagePh')} className={inputCls} />
          <label className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-line bg-bg px-3.5 text-sm font-semibold text-muted transition-colors hover:text-fg ${sub.ocupado ? 'pointer-events-none opacity-60' : ''}`}>
            <Upload size={15} /> {sub.ocupado ? t('dashboard.paneles_v.uploading') : t('dashboard.paneles_v.upload')}
            <input type="file" accept={ACEPTA_IMAGEN} className="hidden" onChange={onSubirArchivo} disabled={sub.ocupado} />
          </label>
        </div>
        <EstadoSubida sub={sub} className="mt-1.5" />
        {avisoEnlace && (avisoEnlace.startsWith('error:')
          ? <p role="alert" className="mt-1.5 text-xs text-danger">{avisoEnlace.slice(6)}</p>
          : <p className="mt-1.5 text-xs text-success">{avisoEnlace}</p>)}
        {preview && (
          <div className="relative mt-2 inline-block">
            <img src={preview} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="max-h-40 rounded-xl border border-line object-contain" />
            <button onClick={() => { setImagen(''); setImagenArchivo(''); }} className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80" title={t('dashboard.paneles_v.removeImage')}><X size={13} /></button>
          </div>
        )}

        {/* Opciones de comportamiento (no aplican a verificación) */}
        {!esVerif && (
          <div className="mt-4 space-y-3 rounded-2xl border border-line bg-bg p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-fg">{t('dashboard.paneles_v.exclusive')}</p>
                <p className="text-xs text-muted">{t('dashboard.paneles_v.exclusiveDesc')}</p>
              </div>
              <Toggle checked={exclusivo} onChange={setExclusivo} />
            </div>
            {!exclusivo && (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-fg">{t('dashboard.paneles_v.maxRoles')}</p>
                  <p className="text-xs text-muted">{t('dashboard.paneles_v.maxRolesDesc')}</p>
                </div>
                <input type="number" min={0} value={maxRoles} onChange={(e) => setMaxRoles(Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-20 rounded-xl border border-line bg-card px-3 py-2 text-sm text-fg outline-none focus:border-brand" />
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-fg">{t('dashboard.paneles_v.allowRemove')}</p>
                <p className="text-xs text-muted">{t('dashboard.paneles_v.allowRemoveDesc')}</p>
              </div>
              <Toggle checked={permitirQuitar} onChange={setPermitirQuitar} />
            </div>
          </div>
        )}

        {/* Roles del panel */}
        <div className="mt-5 flex items-center justify-between">
          <label className="text-xs font-semibold text-muted">{esVerif ? t('dashboard.paneles_v.verifyRole') : t('dashboard.paneles_v.fieldRoles')}</label>
          {!esVerif && <button onClick={addItem} className="flex items-center gap-1 text-xs font-semibold text-brand hover:opacity-80"><Plus size={13} /> {t('dashboard.paneles_v.addRole')}</button>}
        </div>

        <div className="mt-2 space-y-2">
          {(esVerif ? items.slice(0, 1) : items).map((it, idx) => (
            <div key={idx} className="rounded-2xl border border-line bg-bg p-3">
              <div className="flex items-center gap-2">
                {!esVerif && <GripVertical size={15} className="shrink-0 text-muted" />}
                <select value={it.roleId} onChange={(e) => setItem(idx, 'roleId', e.target.value)} className={`${inputCls} flex-1`}>
                  <option value="">{t('dashboard.paneles_v.pickRole')}</option>
                  {roles.map((r) => {
                    // Deshabilita un rol si ya está elegido en OTRA fila (evita duplicados).
                    const usadoEnOtra = items.some((otro, j) => j !== idx && otro.roleId === r.id);
                    return <option key={r.id} value={r.id} disabled={usadoEnOtra}>{r.nombre}{usadoEnOtra ? ' ✓' : ''}</option>;
                  })}
                </select>
                {!esVerif && items.length > 1 && (
                  <button onClick={() => removeItem(idx)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:border-danger/40 hover:text-danger"><X size={14} /></button>
                )}
              </div>

              {/* Campos por rol según el tipo de panel */}
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(tipo === 'reaccion' || tipo === 'boton' || tipo === 'menu') && (
                  <EmojiPicker value={it.emoji || ''} onChange={(v) => setItem(idx, 'emoji', v)} personalizados={emojis} />
                )}
                {(tipo === 'boton' || tipo === 'menu' || tipo === 'reaccion' || esVerif) && (
                  <input value={it.label || ''} onChange={(e) => setItem(idx, 'label', e.target.value)} placeholder={t(tipo === 'reaccion' ? 'dashboard.paneles_v.legendPh' : 'dashboard.paneles_v.labelPh')} className={inputCls} />
                )}
                {tipo === 'menu' && (
                  <input value={it.descripcion || ''} onChange={(e) => setItem(idx, 'descripcion', e.target.value)} placeholder={t('dashboard.paneles_v.itemDescPh')} className={inputCls} />
                )}
                {tipo === 'boton' && (
                  <select value={it.estilo || 'secondary'} onChange={(e) => setItem(idx, 'estilo', e.target.value)} className={inputCls}>
                    {ESTILOS_BTN.map((s) => <option key={s} value={s}>{t(`dashboard.paneles_v.styles.${s}`)}</option>)}
                  </select>
                )}
                {!esVerif && (
                  <label className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs text-muted" title={t('dashboard.paneles_v.durationTip')}>
                    <span className="shrink-0">⏱ {t('dashboard.paneles_v.durationLabel')}</span>
                    <input type="number" min={0} value={it.duracionMin || 0} onChange={(e) => setItem(idx, 'duracionMin', Math.max(0, parseInt(e.target.value, 10) || 0))} className="w-full min-w-0 bg-transparent text-sm text-fg outline-none" />
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Cómo queda el panel (utils/rolePanelManager.js: construirMensaje) */}
        {(() => {
          const nombreRol = (id) => (roles.find((x) => x.id === id) || {}).nombre;
          const BOTON = { primary: 'azul', secondary: 'gris', success: 'verde', danger: 'rojo' };
          const etiqueta = (it) => it.label || nombreRol(it.roleId) || t('dashboard.paneles_v.prevRole');
          const lineas = tipo === 'reaccion' ? items.map((it) => `${it.emoji || '•'} — ${etiqueta(it)}`).join('\n') : '';
          return (
            <div className="mt-5">
              <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.paneles_v.prevTitle')}</p>
              <VistaDiscord
                embed={{ titulo: titulo || '🎭 Roles', descripcion: `${descripcion || ''}${lineas ? `${descripcion ? '\n\n' : ''}${lineas}` : ''}`, color: color || COLOR_DEFECTO, imagen: preview }}
                botones={tipo === 'boton'
                  ? items.map((it) => ({ texto: `${it.emoji ? `${it.emoji} ` : ''}${etiqueta(it)}`, estilo: BOTON[it.estilo] || 'gris' }))
                  : esVerif ? [{ texto: `${items[0]?.emoji ? `${items[0].emoji} ` : ''}${items[0]?.label || t('dashboard.paneles_v.prevVerify')}`, estilo: 'verde' }] : []}
                menu={tipo === 'menu' ? { placeholder: t('dashboard.paneles_v.prevMenuPh') } : null} />
            </div>
          );
        })()}

        {/* Acciones */}
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={cerrar} className="rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-fg">{t('dashboard.paneles_v.cancel')}</button>
          <EstadoAutoguardado estado={borrador} />
          <button onClick={guardar} disabled={guardando} className="rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:opacity-50">
            {guardando ? t('dashboard.paneles_v.saving') : t('dashboard.paneles_v.save')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
