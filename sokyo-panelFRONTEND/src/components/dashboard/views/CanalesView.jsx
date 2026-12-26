// Vista de Categorías y canales — crea/edita/elimina categorías y canales de
// texto, voz, anuncios, foro y escenario con todas las opciones de Discord
// (tema, NSFW, modo lento, bitrate, límite de usuarios, permisos por rol...).
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import {
  FolderTree, FolderPlus, Plus, Pencil, Trash2, X, ChevronDown,
  Hash, Volume2, Megaphone, MessagesSquare, Radio, Check, Minus, Search, Move, CheckCircle2, Info, Lock, ChevronsDownUp, ChevronsUpDown, Copy,
} from 'lucide-react';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import OrdenarCanales from './OrdenarCanales';
import { Toggle, Avatar } from '../../ui/primitives';
import { ESTILOS_FUENTE, aplicarEstilo } from '../../../lib/fancyText';
import { useModoPermisos } from '../../../lib/modoPermisos';
import SelectorModoPermisos from '../SelectorModoPermisos';
import { preguntar } from '../../../lib/preguntar';
import { useCerrarConEscape } from '../../../hooks/useCerrarConEscape';

const card = 'rounded-3xl border border-line bg-card shadow-soft';
const ICONO_TIPO = { texto: Hash, voz: Volume2, anuncios: Megaphone, foro: MessagesSquare, escenario: Radio };
const COLOR_DEFECTO = '#99AAB5';
// Tipos que Discord solo deja crear en servidores con la Comunidad activada.
const SOLO_COMUNIDAD = new Set(['anuncios', 'escenario']);
const colorVisible = (c) => (!c || c === '#000000' ? COLOR_DEFECTO : c);

export default function CanalesView({ dash }) {
  const { t } = useTranslation();
  const {
    estructuraCanales, permisosCanalCatalogo, roles, guildId, buscarMiembros,
    crearCategoriaCanal, editarCategoriaCanal, eliminarCategoriaCanal,
    crearCanalServidor, editarCanalServidor, copiarPermisosCanales, eliminarCanalServidor, reordenarCanales,
  } = dash;
  // Modo "Mover y ordenar" (arrastrar y soltar) y aviso tras guardar algo:
  // { tipo: 'ok' | 'info', texto }.
  // false = lista normal · { foco, compacto } = modo ordenar (foco: categoría a
  // la que llevar la vista; compacto: solo las categorías, sin sus canales).
  const [ordenando, setOrdenando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const avisoRef = useRef(null);
  useEffect(() => { if (aviso && aviso.tipo !== 'ok') avisoRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [aviso]);
  const avisar = (tipo, texto) => { setAviso({ tipo, texto }); setTimeout(() => setAviso((a) => (a?.texto === texto ? null : a)), tipo === 'ok' ? 3500 : Math.max(9000, texto.length * 70)); };
  // Tras guardar en un modal: se cierra y se cuenta qué ha pasado (o el error se
  // queda en el modal para corregir y reintentar).
  const trasGuardar = (r, cerrar) => {
    if (!r.ok) return mensajeDeError(r);
    cerrar();
    if (r.aviso === 'limite_nombre') avisar('info', t('dashboard.canales_v.renameLimit', { min: r.minutos }));
    else if (r.aviso === 'en_cola') avisar('info', t('dashboard.canales_v.saveQueued'));
    else avisar('ok', t('dashboard.canales_v.savedOk'));
    return null;
  };

  // Qué ha fallado, con lo que hay que hacer (lo dice la API en `codigo`).
  const nombrePermiso = (flag) => t(`dashboard.canales_v.perms.${flag}`, { defaultValue: t(`dashboard.roles_v.perms.${flag}`, flag) });
  const mensajeDeError = ({ error, codigo, canales: nombres = [], permisos = [], detalle = '' }) => {
    const c = (k, extra) => t(`dashboard.canales_v.${k}`, extra);
    const lista = (xs) => xs.map((x) => `«${x}»`).join(', ');
    if (error === 'tiempo') return c('saveTimeout');
    if (codigo === 'requiere_comunidad') return c('errCommunity');
    if (codigo === 'sin_permiso_servidor') return c('orderNoPermServer');
    if (codigo === 'sin_permiso' && nombres.length) return c('errPermChannels', { lista: lista(nombres) });
    if (codigo === 'sin_permiso') return c('orderNoPerm');
    if (codigo === 'permisos_bot') return c('errPermBot', { lista: lista(permisos.map(nombrePermiso)) });
    if (codigo === 'persona_sin_gestionar_roles') return c('errPersonaGestionarRoles');
    if (codigo === 'permisos_persona') return c('errPermPersona', { lista: lista(permisos.map(nombrePermiso)) });
    if (codigo === 'no_miembro') return c('errNoMiembro');
    if (codigo === 'max_canales') return c('errMax');
    if (codigo === 'limite') return c('orderRateLimit');
    if (codigo === 'discord' && detalle) return c('errDiscord', { detalle });
    return c('saveError');
  };

  const { categorias = [], sinCategoria = [], comunidad = true, permisosBot = null, ordenSinMover = [] } = estructuraCanales || {};
  // Categorías plegadas en la lista (para ver muchas de un vistazo).
  const [plegadas, setPlegadas] = useState(() => new Set());
  const todasPlegadas = categorias.length > 0 && categorias.every((c) => plegadas.has(c.id));
  const alternarPlegada = (id) => setPlegadas((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Modal de categoría: null = cerrado · {} = creando · {categoria} = editando.
  const [editandoCategoria, setEditandoCategoria] = useState(null);
  // Modal de canal: null = cerrado · {categoriaId} = creando dentro de esa categoría · {canal} = editando.
  const [editandoCanal, setEditandoCanal] = useState(null);
  // 2.8.3: buscar canal. Si la categoría coincide salen todos sus canales; si no, solo los que coinciden.
  const [filtro, setFiltro] = useState('');
  const catsVisibles = filtro
    ? categorias.map((c) => (coincide(filtro, c.nombre) ? c : { ...c, canales: c.canales.filter((x) => coincide(filtro, x.nombre)) }))
      .filter((c) => c.canales.length || coincide(filtro, c.nombre))
    : categorias;
  const sueltosVisibles = sinCategoria.filter((x) => coincide(filtro, x.nombre));
  const duplicarCanal = (canal) => setEditandoCanal({ copiaDe: canal });

  if (ordenando) {
    return (
      <OrdenarCanales
        estructura={estructuraCanales || { categorias: [], sinCategoria: [] }}
        foco={ordenando.foco || null} compactoInicial={!!ordenando.compacto}
        onGuardar={reordenarCanales}
        onCerrar={(r) => {
          setOrdenando(false);
          if (!r) return;
          // Canales que ya no existían (una sala de voz temporal, un ticket borrado…): se saltaron.
          const saltados = r.ignorados ? ` ${t('dashboard.canales_v.orderSkipped', { count: r.ignorados })}` : '';
          // Lo que el bot no ha podido mover (permisos): el resto ya está guardado.
          const lista = (r.noMovidos || []).map((n) => `«${n}»`).join(', ');
          const sinMover = lista ? ` ${t('dashboard.canales_v.orderPartial', { lista, count: r.noMovidos.length })}` : '';
          if (r.aviso === 'incompleto') {
            const corte = r.codigo === 'limite' ? t('dashboard.canales_v.orderIncomplete', { segundos: r.segundos || 60 })
              : t('dashboard.canales_v.orderIncompleteOther');
            avisar('info', corte + sinMover + saltados);
          }
          else if (sinMover) avisar('info', t('dashboard.canales_v.orderSavedExcept') + sinMover + saltados);
          else if (r.aviso === 'en_cola') avisar('info', t('dashboard.canales_v.orderQueued') + saltados);
          else avisar(saltados ? 'info' : 'ok', t('dashboard.canales_v.orderSaved') + saltados);
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.canales_v.intro')}</p>
      {/* Siempre a la vista al bajar por la lista: no hay que volver arriba para mover o crear. */}
      <div data-pegado-movil className="sk-flotante sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2.5 shadow-lg">
        {categorias.length > 0 && (
          <button
            onClick={() => setPlegadas(todasPlegadas ? new Set() : new Set(categorias.map((c) => c.id)))}
            className="flex items-center gap-2 rounded-2xl border border-line px-3.5 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-brand"
          >
            {todasPlegadas ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}
            <span className="hidden sm:inline">{t(todasPlegadas ? 'dashboard.canales_v.expandAll' : 'dashboard.canales_v.collapseAll')}</span>
          </button>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            onClick={() => setOrdenando({})}
            disabled={categorias.length === 0 && sinCategoria.length === 0}
            className="flex items-center gap-2 rounded-2xl border border-brand/40 bg-brand/10 px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:opacity-40"
          >
            <Move size={16} className="text-brand" /> {t('dashboard.canales_v.reorder')}
          </button>
          <button
            onClick={() => setEditandoCanal({ categoriaId: null })}
            className="flex items-center gap-2 rounded-2xl border border-line px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand"
          >
            <Plus size={16} /> {t('dashboard.canales_v.addChannel')}
          </button>
          <button
            onClick={() => setEditandoCategoria({})}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90"
          >
            <FolderPlus size={16} /> {t('dashboard.canales_v.createCategory')}
          </button>
        </div>
      </div>

      {/* Orden aplicado en segundo plano («en cola»): lo que Discord no dejó mover después. */}
      {ordenSinMover.length > 0 && (
        <p role="status" className="flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-sm font-medium text-fg">
          <Info size={16} className="mt-0.5 shrink-0 text-amber-400" />
          {t('dashboard.canales_v.orderPartial', { lista: ordenSinMover.map((n) => `«${n}»`).join(', '), count: ordenSinMover.length })}
        </p>
      )}
      <AnimatePresence>
        {aviso && (
          <motion.p
            key={aviso.texto} role="status"
            // Los avisos que piden hacer algo se traen a la vista (al volver de «Mover y ordenar» la página puede estar abajo).
            ref={avisoRef}
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={aviso.tipo === 'ok'
              ? 'flex items-center gap-2 rounded-2xl border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success'
              : 'flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-sm font-medium text-fg'}
          >
            {aviso.tipo === 'ok' ? <CheckCircle2 size={16} /> : <Info size={16} className="mt-0.5 shrink-0 text-amber-400" />} {aviso.texto}
          </motion.p>
        )}
      </AnimatePresence>

      {(categorias.length + sinCategoria.length) > 4 && (
        <CajaBusqueda valor={filtro} onCambio={setFiltro} texto={t('dashboard.canales_v.buscar')} />
      )}
      {filtro && !catsVisibles.length && !sueltosVisibles.length && (
        <p className="py-6 text-center text-sm text-muted">{t('dashboard.canales_v.sinResultados')}</p>
      )}

      {categorias.length === 0 && sinCategoria.length === 0 ? (
        <div className={`${card} flex flex-col items-center gap-2 p-12 text-center`}>
          <FolderTree size={32} className="text-muted" />
          <p className="text-sm italic text-muted">{t('dashboard.canales_v.noCategories')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {catsVisibles.map((cat, i) => (
            <CategoriaRow
              key={cat.id} categoria={cat} index={Math.min(i, 10)}
              abierto={!!filtro || !plegadas.has(cat.id)} onAlternar={() => alternarPlegada(cat.id)}
              onDuplicarCanal={duplicarCanal}
              onMover={() => setOrdenando({ foco: cat.id, compacto: true })}
              onEditar={() => setEditandoCategoria(cat)}
              onEliminar={async () => { if (await preguntar(t('dashboard.canales_v.confirmDeleteCategory', { name: cat.nombre }))) await eliminarCategoriaCanal(cat.id); }}
              onAddCanal={() => setEditandoCanal({ categoriaId: cat.id })}
              onEditarCanal={(canal) => setEditandoCanal({ canal })}
              onEliminarCanal={async (canal) => { if (await preguntar(t('dashboard.canales_v.confirmDeleteChannel', { name: canal.nombre }))) await eliminarCanalServidor(canal.id); }}
            />
          ))}

          {sueltosVisibles.length > 0 && (
            <div className={card}>
              <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
                <FolderTree size={16} className="text-muted" />
                <span className="text-sm font-bold text-fg">{t('dashboard.canales_v.uncategorized')}</span>
              </div>
              <div className="space-y-1.5 p-3">
                {sueltosVisibles.map((canal) => (
                  <CanalRow
                    key={canal.id} canal={canal}
                    onEditar={() => setEditandoCanal({ canal })} onDuplicar={() => duplicarCanal(canal)}
                    onEliminar={async () => { if (await preguntar(t('dashboard.canales_v.confirmDeleteChannel', { name: canal.nombre }))) await eliminarCanalServidor(canal.id); }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {editandoCategoria && (
          <CategoriaModal
            categoria={editandoCategoria}
            roles={roles} catalogo={permisosCanalCatalogo} permisosBot={permisosBot} guildId={guildId} buscarMiembros={buscarMiembros}
            onClose={() => setEditandoCategoria(null)}
            onGuardar={async (datos) => trasGuardar(
              editandoCategoria.id ? await editarCategoriaCanal(editandoCategoria.id, datos) : await crearCategoriaCanal(datos),
              () => setEditandoCategoria(null),
            )}
          />
        )}
        {editandoCanal && (
          <CanalModal
            estado={editandoCanal}
            categorias={categorias} roles={roles} catalogo={permisosCanalCatalogo} permisosBot={permisosBot} comunidad={comunidad} guildId={guildId} buscarMiembros={buscarMiembros}
            sinCategoria={sinCategoria}
            onCopiarPermisos={copiarPermisosCanales ? async (ids, ows) => {
              // Se JUNTAN con los de cada canal: los roles de arriba ponen sus permisos y los demás roles del
              // destino se quedan como estaban (así no se abre un canal privado ni se quita el rol del bot).
              const todos = [...categorias.flatMap((c) => c.canales || []), ...sinCategoria];
              const deRol = (lista) => (lista || []).filter((o) => (o.tipo || 'rol') !== 'miembro').map(({ id, allow, deny }) => ({ id, allow, deny, tipo: 'rol' }));
              const origen = deRol(ows);
              const ids0 = new Set(origen.map((o) => o.id));
              const destinos = ids.map((id) => ({ id, overwrites: [...deRol(todos.find((x) => x.id === id)?.overwrites).filter((o) => !ids0.has(o.id)), ...origen] }));
              const r = await copiarPermisosCanales(destinos);
              if (!r.fallidos.length) avisar('ok', t('dashboard.canales_v.copiar.ok', { count: r.hechos }));
              else avisar('info', t('dashboard.canales_v.copiar.parcial', { hechos: r.hechos, count: r.fallidos.length }));
              return r;
            } : null}
            onClose={() => setEditandoCanal(null)}
            onGuardar={async (datos) => trasGuardar(
              editandoCanal.canal ? await editarCanalServidor(editandoCanal.canal.id, datos) : await crearCanalServidor(datos),
              () => setEditandoCanal(null),
            )}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Fila de categoría (desplegable con sus canales dentro) ---
function CategoriaRow({ categoria, index, abierto, onAlternar, onMover, onEditar, onEliminar, onAddCanal, onEditarCanal, onEliminarCanal, onDuplicarCanal }) {
  const { t } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, delay: index * 0.03 }}
      className={card}
    >
      {/* En el móvil, si el nombre no cabe junto a los 4 botones, los botones bajan a otra línea
          (antes el nombre quedaba en 2-3 letras: «Tic…», «SO…»). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
        <button onClick={onAlternar} aria-expanded={abierto} className="flex min-w-[10rem] flex-1 items-center gap-3 text-left">
          <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${abierto ? 'rotate-180' : ''}`} />
          <FolderTree size={16} className="shrink-0 text-brand" />
          <span className="min-w-0 font-bold text-fg [overflow-wrap:anywhere] sm:truncate" title={categoria.nombre}>{categoria.nombre}</span>
          <span className="ml-1 shrink-0 text-xs text-muted">{categoria.canales.length}</span>
        </button>
        <div className="ml-auto flex shrink-0 gap-2">
          <button onClick={onMover} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:border-brand hover:text-brand" title={t('dashboard.canales_v.moveThis')} aria-label={t('dashboard.canales_v.moveThis')}>
            <Move size={15} />
          </button>
          <button onClick={onAddCanal} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-fg" title={t('dashboard.canales_v.addChannel')} aria-label={t('dashboard.canales_v.addChannel')}>
            <Plus size={15} />
          </button>
          <button onClick={onEditar} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:text-fg" title={t('dashboard.canales_v.edit')} aria-label={t('dashboard.canales_v.edit')}>
            <Pencil size={15} />
          </button>
          <button onClick={onEliminar} className="flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-colors hover:border-danger/40 hover:text-danger" title={t('dashboard.canales_v.delete')} aria-label={t('dashboard.canales_v.delete')}>
            <Trash2 size={15} />
          </button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {abierto && categoria.canales.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }} className="overflow-hidden"
          >
            <div className="space-y-1.5 border-t border-line p-3">
              {categoria.canales.map((canal) => (
                <CanalRow key={canal.id} canal={canal} onEditar={() => onEditarCanal(canal)} onEliminar={() => onEliminarCanal(canal)} onDuplicar={() => onDuplicarCanal(canal)} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// --- Fila de un canal individual ---
function CanalRow({ canal, onEditar, onEliminar, onDuplicar }) {
  const { t } = useTranslation();
  const Icono = ICONO_TIPO[canal.tipo] || Hash;
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line bg-bg px-3.5 py-2.5">
      <Icono size={15} className="shrink-0 text-muted" />
      {/* 2.9.5: en el móvil el nombre entero (puede ocupar dos líneas) y sin la palabra del tipo, que ya dice el icono
          (antes: «# 📋・regis…»). */}
      <span className="min-w-0 flex-1 text-sm text-fg [overflow-wrap:anywhere] sm:truncate" title={canal.nombre}>{canal.nombre}</span>
      {canal.nsfw && <span className="shrink-0 rounded-md bg-danger/10 px-1.5 py-0.5 text-[10px] font-bold text-danger">NSFW</span>}
      <span className="hidden shrink-0 text-xs text-muted sm:inline">{t(`dashboard.canales_v.types.${canal.tipo}`)}</span>
      <button onClick={onEditar} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-fg" title={t('dashboard.canales_v.edit')} aria-label={t('dashboard.canales_v.edit')}>
        <Pencil size={13} />
      </button>
      {onDuplicar && (
        <button onClick={onDuplicar} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-fg" title={t('dashboard.canales_v.duplicar')} aria-label={t('dashboard.canales_v.duplicar')}>
          <Copy size={13} />
        </button>
      )}
      <button onClick={onEliminar} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-danger" title={t('dashboard.canales_v.delete')} aria-label={t('dashboard.canales_v.delete')}>
        <X size={14} />
      </button>
    </div>
  );
}

// --- Editor de permisos (overwrites), reutilizado en ambos modales ---
// `permisosBot`: los que el bot puede dar (null = no se sabe, se deja todo).
// Modo simple: permisos por ROL (incluido @everyone). Modo avanzado: además los de
// MIEMBROS concretos y botones para permitir/denegar/restablecer todo de golpe.
function EditorPermisos({ overwrites, setOverwrites, roles, catalogo, permisosBot, modo, guildId, buscarMiembros }) {
  const { t } = useTranslation();
  const avanzado = modo === 'avanzado';
  const etiquetaPermiso = (flag) => t(`dashboard.canales_v.perms.${flag}`, { defaultValue: t(`dashboard.roles_v.perms.${flag}`, flag) });
  const bloqueado = (flag) => Array.isArray(permisosBot) && !permisosBot.includes(flag);
  const [busqueda, setBusqueda] = useState('');
  const [busquedaMiembro, setBusquedaMiembro] = useState('');
  const [miembrosEncontrados, setMiembrosEncontrados] = useState([]);
  const todosLosFlags = (catalogo || []).flatMap((g) => g.permisos);

  const colorDe = (id) => colorVisible((roles || []).find((r) => r.id === id)?.color);
  const esMiembro = (o) => o.tipo === 'miembro';
  const visibles = overwrites.filter((o) => avanzado || !esMiembro(o));

  // @everyone (el id del servidor) también se puede añadir: es lo que hace privado un canal.
  const everyone = guildId ? [{ id: guildId, nombre: '@everyone', color: null }] : [];
  const disponibles = [...everyone, ...(roles || [])]
    .filter((r) => !overwrites.some((o) => o.id === r.id))
    .filter((r) => !busqueda.trim() || r.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()));

  // Clic directo en un rol de la lista: se añade al instante (sin desplegable ni botón aparte).
  const añadir = (rolId) => {
    const rol = [...everyone, ...(roles || [])].find((r) => r.id === rolId);
    setOverwrites([...overwrites, { id: rolId, nombre: rol?.nombre || rolId, tipo: 'rol', allow: [], deny: [] }]);
  };
  const añadirMiembro = (m) => {
    if (overwrites.some((o) => o.id === m.id)) return;
    setOverwrites([...overwrites, { id: m.id, nombre: m.displayName, avatar: m.avatar, tipo: 'miembro', allow: [], deny: [] }]);
    setBusquedaMiembro(''); setMiembrosEncontrados([]);
  };
  const buscarMiembro = async (q) => {
    setBusquedaMiembro(q);
    if (!buscarMiembros) return;
    const encontrados = await buscarMiembros(q);
    setMiembrosEncontrados((encontrados || []).filter((m) => !overwrites.some((o) => o.id === m.id)).slice(0, 8));
  };

  const quitar = (id) => setOverwrites(overwrites.filter((o) => o.id !== id));

  // Ciclo: heredar -> permitir -> denegar -> heredar. Uno que el bot no tiene solo
  // se puede quitar (Discord no le deja darlo).
  const ciclar = (id, flag) => {
    setOverwrites(overwrites.map((o) => {
      if (o.id !== id) return o;
      const enAllow = o.allow.includes(flag);
      const enDeny = o.deny.includes(flag);
      if (bloqueado(flag)) return { ...o, allow: o.allow.filter((f) => f !== flag), deny: o.deny.filter((f) => f !== flag) };
      if (enAllow) return { ...o, allow: o.allow.filter((f) => f !== flag), deny: [...o.deny, flag] };
      if (enDeny) return { ...o, deny: o.deny.filter((f) => f !== flag) };
      return { ...o, allow: [...o.allow, flag] };
    }));
  };
  // Todo de golpe (modo avanzado). Lo que el bot no tiene no se puede dar: se queda en «heredar».
  const ponerTodo = (id, estado) => {
    const posibles = todosLosFlags.filter((f) => !bloqueado(f));
    setOverwrites(overwrites.map((o) => {
      if (o.id !== id) return o;
      if (estado === 'allow') return { ...o, allow: posibles, deny: [] };
      if (estado === 'deny') return { ...o, allow: [], deny: posibles };
      return { ...o, allow: [], deny: [] };
    }));
  };

  return (
    <div>
      <label className="mb-2 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldPerms')}</label>

      {visibles.length === 0 ? (
        <p className="mb-2 text-sm italic text-muted">{t('dashboard.canales_v.noOverwrites')}</p>
      ) : (
        <p className="mb-2 text-xs text-muted">{t('dashboard.canales_v.permsHelp')}</p>
      )}

      <div className="space-y-3">
        {visibles.map((o) => (
          <div key={o.id} className="rounded-2xl border border-line bg-bg p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-bold text-fg">
                {esMiembro(o)
                  ? <Avatar src={o.avatar} name={o.nombre} size={20} />
                  : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.id === guildId ? COLOR_DEFECTO : colorDe(o.id) }} />}
                <span className="truncate">{o.nombre}</span>
                {esMiembro(o) && <span className="shrink-0 rounded-md border border-line px-1.5 py-0.5 text-[10px] font-semibold text-muted">{t('dashboard.canales_v.memberTag')}</span>}
              </span>
              <button onClick={() => quitar(o.id)} className="shrink-0 text-muted transition-colors hover:text-danger" title={t('dashboard.canales_v.removeOverwrite')}><X size={15} /></button>
            </div>
            {avanzado && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => ponerTodo(o.id, 'allow')} className="rounded-lg border border-success/40 px-2 py-1 text-[11px] font-semibold text-success">{t('dashboard.canales_v.allowAll')}</button>
                <button type="button" onClick={() => ponerTodo(o.id, 'deny')} className="rounded-lg border border-danger/40 px-2 py-1 text-[11px] font-semibold text-danger">{t('dashboard.canales_v.denyAll')}</button>
                <button type="button" onClick={() => ponerTodo(o.id, 'neutral')} className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-muted">{t('dashboard.canales_v.resetAll')}</button>
              </div>
            )}
            <div className="space-y-2.5">
              {(catalogo || []).map((grupo) => (
                <div key={grupo.grupo}>
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">{t(`dashboard.canales_v.groups.${grupo.grupo}`, grupo.grupo)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {grupo.permisos.map((flag) => {
                      const estado = o.allow.includes(flag) ? 'allow' : o.deny.includes(flag) ? 'deny' : 'neutral';
                      const sinPermiso = bloqueado(flag);
                      const desc = t(`dashboard.roles_v.permsDesc.${flag}`, '');
                      const titulo = sinPermiso ? t('dashboard.canales_v.permLocked') : `${estado === 'allow' ? t('dashboard.canales_v.permAllow') : estado === 'deny' ? t('dashboard.canales_v.permDeny') : t('dashboard.canales_v.permNeutral')}${desc ? ` · ${desc}` : ''}`;
                      const estilos = {
                        allow: 'border-success/40 bg-success/10 text-success',
                        deny: 'border-danger/40 bg-danger/10 text-danger',
                        neutral: 'border-line text-muted',
                      };
                      const Icono = sinPermiso && estado === 'neutral' ? Lock : estado === 'allow' ? Check : estado === 'deny' ? X : Minus;
                      return (
                        <button
                          key={flag} type="button" onClick={() => ciclar(o.id, flag)}
                          disabled={sinPermiso && estado === 'neutral'}
                          className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${estilos[estado]}`}
                          title={titulo} aria-label={`${etiquetaPermiso(flag)}: ${titulo}`}
                        >
                          <Icono size={11} /> {etiquetaPermiso(flag)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {disponibles.length + (roles || []).length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.canales_v.addOverwrite')}</p>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
              placeholder={t('dashboard.canales_v.searchRolePlaceholder')}
              className="w-full rounded-xl border border-line bg-bg py-2.5 pl-9 pr-3 text-sm text-fg outline-none focus:border-brand"
            />
          </div>
          <div className="mt-2 max-h-40 space-y-0.5 overflow-y-auto rounded-xl border border-line p-1.5">
            {disponibles.length === 0 ? (
              <p className="px-2.5 py-2 text-xs italic text-muted">{t('dashboard.canales_v.noMoreRoles')}</p>
            ) : disponibles.map((r) => (
              <button
                key={r.id} onClick={() => añadir(r.id)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-elevated"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorVisible(r.color) }} />
                <span className="min-w-0 flex-1 truncate text-fg">{r.nombre}</span>
                {r.id === guildId && <span className="shrink-0 text-xs text-muted">{t('dashboard.canales_v.everyoneHint')}</span>}
                {typeof r.miembros === 'number' && (
                  <span className="shrink-0 text-xs text-muted">{t('dashboard.roles_v.memberCount', { count: r.miembros })}</span>
                )}
                <Plus size={14} className="shrink-0 text-muted" />
              </button>
            ))}
          </div>
        </div>
      )}

      {avanzado && buscarMiembros && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.canales_v.addMember')}</p>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={busquedaMiembro} onChange={(e) => buscarMiembro(e.target.value)}
              onFocus={() => { if (!miembrosEncontrados.length) buscarMiembro(busquedaMiembro); }}
              placeholder={t('dashboard.canales_v.searchMemberPlaceholder')}
              className="w-full rounded-xl border border-line bg-bg py-2.5 pl-9 pr-3 text-sm text-fg outline-none focus:border-brand"
            />
          </div>
          {miembrosEncontrados.length > 0 && (
            <div className="mt-2 max-h-40 space-y-0.5 overflow-y-auto rounded-xl border border-line p-1.5">
              {miembrosEncontrados.map((m) => (
                <button key={m.id} onClick={() => añadirMiembro(m)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-elevated">
                  <Avatar src={m.avatar} name={m.displayName} size={22} />
                  <span className="min-w-0 flex-1 truncate text-fg">{m.displayName}</span>
                  <Plus size={14} className="shrink-0 text-muted" />
                </button>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-[11px] leading-snug text-muted">{t('dashboard.canales_v.memberNote')}</p>
        </div>
      )}
    </div>
  );
}

// Lista de permisos para mandar a la API: en modo simple solo los de rol (los de miembro
// no se tocan); en avanzado también los de miembro y los que se han quitado a mano.
function permisosParaGuardar(overwrites, originales, modo) {
  const avanzado = modo === 'avanzado';
  const lista = overwrites
    .filter((o) => avanzado || o.tipo !== 'miembro')
    .map(({ id, allow, deny, tipo }) => ({ id, allow, deny, tipo: tipo || 'rol' }));
  const quedan = new Set(overwrites.map((o) => o.id));
  const quitarMiembros = avanzado ? originales.filter((o) => o.tipo === 'miembro' && !quedan.has(o.id)).map((o) => o.id) : [];
  return { overwrites: lista, quitarMiembros };
}

// --- Modal de crear / editar CATEGORÍA ---
function CategoriaModal({ categoria, roles, catalogo, permisosBot, guildId, buscarMiembros, onClose, onGuardar }) {
  const { t } = useTranslation();
  const editando = !!categoria.id;
  const [modo, setModo] = useModoPermisos();

  const [nombre, setNombre] = useState(categoria.nombre || '');
  const [estiloFuente, setEstiloFuente] = useState('normal');
  const [overwrites, setOverwrites] = useState(categoria.overwrites || []);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  const nombreFinal = aplicarEstilo(nombre.trim(), estiloFuente);

  const guardar = async () => {
    if (!nombre.trim()) return;
    setGuardando(true); setError(null);
    const fallo = await onGuardar({ nombre: nombreFinal, ...permisosParaGuardar(overwrites, categoria.overwrites || [], modo) });
    setGuardando(false);
    if (fallo) setError(fallo);
  };

  useCerrarConEscape(onClose);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2 }} onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-card p-6 shadow-soft"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-fg">{editando ? t('dashboard.canales_v.categoryModal.editTitle') : t('dashboard.canales_v.categoryModal.createTitle')}</h2>
          <button onClick={onClose} className="text-muted transition-colors hover:text-fg"><X size={20} /></button>
        </div>

        <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldName')}</label>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t('dashboard.canales_v.fieldNamePh')} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />

        <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldFont')}</label>
        <select value={estiloFuente} onChange={(e) => setEstiloFuente(e.target.value)} className="mb-2 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand">
          {ESTILOS_FUENTE.map((id) => <option key={id} value={id}>{t(`dashboard.roles_v.fonts.${id}`)} · {aplicarEstilo('Abc', id)}</option>)}
        </select>
        {estiloFuente !== 'normal' && nombre.trim() && (
          <p className="mb-4 text-sm text-muted">{t('dashboard.canales_v.fontPreview')}: <span className="font-semibold text-fg">{nombreFinal}</span></p>
        )}

        <div className="mb-2">
          <SelectorModoPermisos modo={modo} setModo={setModo} className="mb-3" />
          <EditorPermisos overwrites={overwrites} setOverwrites={setOverwrites} roles={roles} catalogo={catalogo} permisosBot={permisosBot} modo={modo} guildId={guildId} buscarMiembros={buscarMiembros} />
        </div>

        {error && <p role="alert" className="mt-5 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-fg">{t('dashboard.canales_v.cancel')}</button>
          <button onClick={guardar} disabled={guardando || !nombre.trim()} className="rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
            {guardando ? t('dashboard.canales_v.saving') : t('dashboard.canales_v.save')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// --- Modal de crear / editar CANAL ---
// 2.9.8: copiar los permisos de rol del canal que se edita a otros canales, eligiéndolos de la lista.
function CopiarPermisos({ canalId, categorias, sinCategoria, overwrites, onCopiar }) {
  const { t } = useTranslation();
  const [abierto, setAbierto] = useState(false);
  const [elegidos, setElegidos] = useState(() => new Set());
  const [copiando, setCopiando] = useState(false);
  const grupos = [
    ...categorias.map((c) => ({ id: c.id, nombre: c.nombre, canales: (c.canales || []).filter((x) => x.id !== canalId) })),
    { id: 'sueltos', nombre: t('dashboard.canales_v.fieldNoCategory'), canales: (sinCategoria || []).filter((x) => x.id !== canalId) },
  ].filter((g) => g.canales.length);
  const alternar = (id) => setElegidos((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const copiar = async () => {
    setCopiando(true);
    const r = await onCopiar([...elegidos], overwrites);
    setCopiando(false);
    setElegidos(new Set(r?.fallidos || []));
    if (!r?.fallidos?.length) setAbierto(false);
  };
  // Sin permisos de rol que copiar no se ofrece (copiar «nada» borraría los de los otros canales).
  if (!grupos.length || !overwrites.some((o) => (o.tipo || 'rol') !== 'miembro')) return null;
  return (
    <div className="mt-3 rounded-2xl border border-line p-3">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
        className="sk-foco flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-fg">
        <span className="flex items-center gap-2"><Copy size={15} className="text-brand" /> {t('dashboard.canales_v.copiar.titulo')}</span>
        <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="mt-2">
          <p className="mb-2 text-xs text-muted">{t('dashboard.canales_v.copiar.sub')}</p>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {grupos.map((g) => (
              <div key={g.id}>
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">{g.nombre}</p>
                {g.canales.map((x) => (
                  <label key={x.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-fg hover:bg-elevated">
                    <input type="checkbox" checked={elegidos.has(x.id)} onChange={() => alternar(x.id)} className="h-4 w-4 accent-[var(--accent-color)]" />
                    <span className="min-w-0 truncate">{x.nombre}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <button type="button" onClick={copiar} disabled={!elegidos.size || copiando}
            className="mt-3 w-full rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-soft disabled:cursor-not-allowed disabled:opacity-50">
            {copiando ? t('dashboard.canales_v.saving') : t('dashboard.canales_v.copiar.boton', { count: elegidos.size })}
          </button>
        </div>
      )}
    </div>
  );
}

function CanalModal({ estado, categorias, sinCategoria = [], roles, catalogo, permisosBot, comunidad = true, onClose, onGuardar, onCopiarPermisos, guildId, buscarMiembros }) {
  const [modo, setModo] = useModoPermisos();
  const { t } = useTranslation();
  const canal = estado.canal || null;
  const editando = !!canal;
  // 2.8.3: «Duplicar» abre el de crear con todo copiado del original (permisos incluidos).
  const base = canal || estado.copiaDe || null;

  const [tipo, setTipo] = useState(base?.tipo || 'texto');
  const [nombre, setNombre] = useState(canal?.nombre || (base ? t('dashboard.canales_v.nombreCopia', { name: base.nombre }).slice(0, 100) : ''));
  const [estiloFuente, setEstiloFuente] = useState('normal');
  const [categoriaId, setCategoriaId] = useState(base?.categoriaId || estado.categoriaId || '');
  const [topic, setTopic] = useState(base?.topic || '');
  const [nsfw, setNsfw] = useState(!!base?.nsfw);
  const [slowmode, setSlowmode] = useState(base?.slowmode || 0);
  const [bitrate, setBitrate] = useState(base?.bitrate ? Math.round(base.bitrate / 1000) : 64);
  const [userLimit, setUserLimit] = useState(base?.userLimit || 0);
  const [overwrites, setOverwrites] = useState(base?.overwrites || []);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  const esTexto = ['texto', 'anuncios', 'foro'].includes(tipo);
  const conModoLento = tipo !== 'anuncios'; // Discord no lo admite en los de anuncios
  const faltaComunidad = !editando && !comunidad && SOLO_COMUNIDAD.has(tipo);
  const esVoz = ['voz', 'escenario'].includes(tipo);
  const nombreFinal = aplicarEstilo(nombre.trim(), estiloFuente);

  const guardar = async () => {
    if (!nombre.trim()) return;
    setGuardando(true); setError(null);
    const datos = {
      nombre: nombreFinal, categoriaId: categoriaId || null,
      ...permisosParaGuardar(overwrites, canal?.overwrites || [], modo),
    };
    if (!editando) datos.tipo = tipo;
    if (esTexto) { datos.topic = topic; datos.nsfw = nsfw; if (conModoLento) datos.slowmode = slowmode; }
    if (esVoz) { datos.bitrate = bitrate * 1000; datos.userLimit = userLimit; }
    const fallo = await onGuardar(datos);
    setGuardando(false);
    if (fallo) setError(fallo);
  };

  useCerrarConEscape(onClose);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2 }} onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-card p-6 shadow-soft"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-fg">{editando ? t('dashboard.canales_v.channelModal.editTitle') : t('dashboard.canales_v.channelModal.createTitle')}</h2>
          <button onClick={onClose} className="text-muted transition-colors hover:text-fg"><X size={20} /></button>
        </div>

        {!editando && (
          <>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldType')}</label>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand">
              {Object.keys(ICONO_TIPO).map((id) => (
                <option key={id} value={id} disabled={!comunidad && SOLO_COMUNIDAD.has(id)}>
                  {t(`dashboard.canales_v.types.${id}`)}{!comunidad && SOLO_COMUNIDAD.has(id) ? ` (${t('dashboard.canales_v.needsCommunity')})` : ''}
                </option>
              ))}
            </select>
            {!comunidad && (
              <p className="-mt-2 mb-4 flex items-start gap-2 text-xs text-muted"><Info size={14} className="mt-px shrink-0 text-brand" /> {t('dashboard.canales_v.communityNote')}</p>
            )}
          </>
        )}

        <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldName')}</label>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t('dashboard.canales_v.fieldNamePh')} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />

        <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldFont')}</label>
        <select value={estiloFuente} onChange={(e) => setEstiloFuente(e.target.value)} className="mb-2 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand">
          {ESTILOS_FUENTE.map((id) => <option key={id} value={id}>{t(`dashboard.roles_v.fonts.${id}`)} · {aplicarEstilo('Abc', id)}</option>)}
        </select>
        {estiloFuente !== 'normal' && nombre.trim() && (
          <p className="mb-4 text-sm text-muted">{t('dashboard.canales_v.fontPreview')}: <span className="font-semibold text-fg">{nombreFinal}</span></p>
        )}

        <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldCategory')}</label>
        <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand">
          <option value="">{t('dashboard.canales_v.fieldNoCategory')}</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>

        {esTexto && (
          <>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldTopic')}</label>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t('dashboard.canales_v.fieldTopicPh')} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />

            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm text-fg">{t('dashboard.canales_v.fieldNsfw')}</span>
              <Toggle checked={nsfw} onChange={() => setNsfw((v) => !v)} />
            </div>

            {conModoLento && (
              <>
                <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldSlowmode')}</label>
                <input type="number" min={0} max={21600} value={slowmode} onChange={(e) => setSlowmode(Math.max(0, parseInt(e.target.value, 10) || 0))} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />
              </>
            )}
          </>
        )}

        {esVoz && (
          <>
            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldBitrate')}</label>
            <input type="number" min={8} max={384} value={bitrate} onChange={(e) => setBitrate(Math.max(8, parseInt(e.target.value, 10) || 64))} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />

            <label className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.canales_v.fieldUserLimit')}</label>
            <input type="number" min={0} max={99} value={userLimit} onChange={(e) => setUserLimit(Math.max(0, parseInt(e.target.value, 10) || 0))} className="mb-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand" />
          </>
        )}

        <div className="mb-2">
          <SelectorModoPermisos modo={modo} setModo={setModo} className="mb-3" />
          <EditorPermisos overwrites={overwrites} setOverwrites={setOverwrites} roles={roles} catalogo={catalogo} permisosBot={permisosBot} modo={modo} guildId={guildId} buscarMiembros={buscarMiembros} />
          {editando && onCopiarPermisos && (
            <CopiarPermisos canalId={canal.id} categorias={categorias} sinCategoria={sinCategoria} overwrites={overwrites} onCopiar={onCopiarPermisos} />
          )}
        </div>

        {error && <p role="alert" className="mt-5 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} className="rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-fg">{t('dashboard.canales_v.cancel')}</button>
          <button onClick={guardar} disabled={guardando || !nombre.trim() || faltaComunidad} className="rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
            {guardando ? t('dashboard.canales_v.saving') : t('dashboard.canales_v.save')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
