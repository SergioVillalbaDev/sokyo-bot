// Comunidad · Sorteos — crea y gestiona sorteos en tu servidor de Discord.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gift, Trash2, Info, Trophy, Clock, RefreshCw, Play, Users, ShieldCheck, Sparkles, Plus, X, Send, ArrowRight, Pencil, Copy } from 'lucide-react';
import { CierrePicker, SubirImagen } from './comunidadShared.jsx';
import { OpcionCrear } from '../CrearAlVuelo';
import VistaDiscord from '../VistaDiscord';
import { API_URL } from '../../../lib/api';
import { useRelativo } from '../../../hooks/useModulo';
import { useBorrador } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import EnVistazo from '../EnVistazo';
import QueFalta from '../QueFalta';
import { yaPaso } from '../../../lib/fechas';
import { preguntar } from '../../../lib/preguntar';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';

function tiempoRestante(fechaFin) {
  const diff = new Date(fechaFin) - Date.now();
  if (diff <= 0) return null;
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h > 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// Fecha de cierre a N días (fuera del componente: Date.now() en el render no lo deja el linter).
const dentroDeDias = (d) => new Date(Date.now() + d * 86400000).toISOString();
// Plantillas de sorteo (2.7.7): textos en dashboard.sorteos_v.pl.<id>.
const PLANTILLAS_SORTEO = [
  { id: 'nitro', emoji: '💎', ganadores: 1, dias: 3 },
  { id: 'vip', emoji: '👑', ganadores: 3, dias: 1, nivelMin: 5 },
  { id: 'invitar', emoji: '📨', ganadores: 1, dias: 7, porInvitacion: 1 },
  { id: 'activos', emoji: '🔥', ganadores: 2, dias: 7, nivelMin: 10 },
];

export default function SorteosView({ dash }) {
  const { t } = useTranslation();
  const relativo = useRelativo();
  const { canales, roles, sorteos = [], crearSorteo, terminarSorteo, rerollSorteo, eliminarSorteo, subirImagen, cargarParticipantesSorteo, configServidor, setActiveTab, editarCreado } = dash;
  const [editando, setEditando] = useState(null); // id del sorteo que se edita (1.9.12)
  const invitacionesActivas = !!(configServidor && configServidor.crecimiento && configServidor.crecimiento.invitaciones && configServidor.crecimiento.invitaciones.activo);

  const [partLista, setPartLista] = useState({}); // id -> array (cargado) | null (cargando) | undefined (oculto)
  const verParticipantes = async (id) => {
    if (partLista[id] !== undefined) { setPartLista((p) => { const n = { ...p }; delete n[id]; return n; }); return; }
    setPartLista((p) => ({ ...p, [id]: null }));
    const lista = await cargarParticipantesSorteo(id);
    setPartLista((p) => ({ ...p, [id]: lista }));
  };

  const [nombre, setNombre] = useState('');
  const [premio, setPremio] = useState('');
  const [canalId, setCanalId] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [ganadores, setGanadores] = useState(1);
  const [nivelMin, setNivelMin] = useState(0);
  const [rolRequerido, setRolRequerido] = useState('');
  const [imagen, setImagen] = useState('');
  const [multiplicadores, setMultiplicadores] = useState([]);
  // Invitaciones (Crecimiento): mínimo para participar y papeletas extra por persona invitada.
  const [invitacionesMin, setInvitacionesMin] = useState(0);
  const [entradasPorInvitacion, setEntradasPorInvitacion] = useState(0);
  const [maxEntradasExtra, setMaxEntradasExtra] = useState(10);
  const [estado, setEstado] = useState('');
  const [plUsada, setPlUsada] = useState(null); // plantilla elegida: se marca y se confirma debajo

  const [masOpciones, setMasOpciones] = useState(false);
  const conExtras = multiplicadores.length > 0 || Number(invitacionesMin) > 0 || Number(entradasPorInvitacion) > 0;
  // Una vez abierto (a mano o porque traía algo), se queda abierto aunque se vacíen los campos al escribir.
  if (conExtras && !masOpciones) setMasOpciones(true);
  const verExtras = masOpciones;
  const addMulti = () => setMultiplicadores((p) => [...p, { rolId: '', multiplicador: 2 }]);
  const setMulti = (i, k, v) => setMultiplicadores((p) => p.map((m, idx) => (idx === i ? { ...m, [k]: v } : m)));
  const delMulti = (i) => setMultiplicadores((p) => p.filter((_, idx) => idx !== i));

  const activos = sorteos.filter((s) => s.activo);
  const terminados = sorteos.filter((s) => !s.activo);

  // Borrador: lo que se está escribiendo vuelve tras recargar (useBorrador).
  const borrador = useBorrador('sorteos', { nombre, premio, canalId, fechaFin, ganadores, nivelMin, rolRequerido, imagen, multiplicadores, invitacionesMin, entradasPorInvitacion, maxEntradasExtra },
    !nombre.trim() && !premio.trim() && !imagen,
    (v) => {
      setNombre(v?.nombre || ''); setPremio(v?.premio || ''); setCanalId(v?.canalId || ''); setFechaFin(v?.fechaFin || '');
      setGanadores(v?.ganadores ?? 1); setNivelMin(v?.nivelMin ?? 0); setRolRequerido(v?.rolRequerido || ''); setImagen(v?.imagen || '');
      setMultiplicadores(Array.isArray(v?.multiplicadores) ? v.multiplicadores : []); setInvitacionesMin(v?.invitacionesMin ?? 0);
      setEntradasPorInvitacion(v?.entradasPorInvitacion ?? 0); setMaxEntradasExtra(v?.maxEntradasExtra ?? 10);
    });

  const vaciar = () => {
    setNombre(''); setPremio(''); setCanalId(''); setFechaFin('');
    setGanadores(1); setNivelMin(0); setRolRequerido(''); setImagen(''); setMultiplicadores([]); setMasOpciones(false);
    setInvitacionesMin(0); setEntradasPorInvitacion(0); setMaxEntradasExtra(10); setEditando(null); setPlUsada(null);
  };
  // «Editar» un sorteo en marcha: vuelve al formulario (su mensaje se actualiza al guardar).
  const editar = (s) => {
    setEstado(''); setEditando(s._id);
    setNombre(s.nombre || ''); setPremio(s.premio || ''); setCanalId(s.canalId); setFechaFin(s.fechaFin);
    setGanadores(s.ganadores ?? 1); setNivelMin(s.nivelMin ?? 0); setRolRequerido(s.rolRequerido || ''); setImagen(s.imagen || '');
    setMultiplicadores(Array.isArray(s.multiplicadores) ? s.multiplicadores.map((m) => ({ rolId: m.rolId, multiplicador: m.multiplicador })) : []);
    setInvitacionesMin(s.invitacionesMin ?? 0); setEntradasPorInvitacion(s.entradasPorInvitacion ?? 0); setMaxEntradasExtra(s.maxEntradasExtra ?? 10);
    document.querySelector('[data-help="sorteos-crear"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // 2.8.2: «Duplicar» (también uno terminado): al formulario, como uno nuevo.
  const duplicar = (s) => {
    editar(s); setEditando(null);
    if (yaPaso(s.fechaFin)) setFechaFin(dentroDeDias(7));
    setEstado('copiado');
  };
  const usarPlantilla = (p) => {
    setEstado(''); setPlUsada(p);
    setNombre(t(`dashboard.sorteos_v.pl.${p.id}.nombre`)); setPremio(t(`dashboard.sorteos_v.pl.${p.id}.premio`));
    setGanadores(p.ganadores); setFechaFin(dentroDeDias(p.dias));
    setNivelMin(p.nivelMin || 0); setInvitacionesMin(0);
    setEntradasPorInvitacion(p.porInvitacion || 0); setMaxEntradasExtra(p.porInvitacion ? 10 : maxEntradasExtra);
    document.querySelector('[data-help="sorteos-previa"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const crear = async () => {
    setEstado('creando');
    const enviar = editando ? (datos) => editarCreado('sorteos', editando, datos) : crearSorteo;
    const r = await enviar({
      nombre, premio, canalId,
      fechaFin,
      ganadores: Number(ganadores),
      nivelMin: Number(nivelMin),
      rolRequerido: rolRequerido || null,
      imagen: imagen || null,
      multiplicadores: multiplicadores.filter((m) => m.rolId).map((m) => ({ rolId: m.rolId, multiplicador: Number(m.multiplicador) || 2 })),
      invitacionesMin: Number(invitacionesMin) || 0,
      entradasPorInvitacion: Number(entradasPorInvitacion) || 0,
      maxEntradasExtra: Number(maxEntradasExtra) || 10,
    });
    setEstado(r?.error ? `error:${r.error}` : editando ? (r.enDiscord === false ? 'editado-sin-discord' : 'editado') : 'ok');
    if (!r?.error) vaciar();
  };

  // «Repetir sorteo»: pregunta antes y dice qué ha pasado (los que ya ganaron no vuelven a salir).
  const [repetido, setRepetido] = useState({ id: null, texto: '', error: false });
  const repetir = async (s) => {
    if (!await preguntar(t('dashboard.sorteos_v.confirmReroll', { nombre: s.nombre }))) return;
    setRepetido({ id: s._id, texto: '', error: false });
    const r = await rerollSorteo(s._id);
    setRepetido(r?.error
      ? { id: s._id, texto: r.error, error: true }
      : { id: s._id, texto: t('dashboard.sorteos_v.rerollOk'), error: false });
  };

  const nombreCanal = (id) => (canales.find((c) => c.id === id) || {}).nombre || id;
  const nombreRol = (id) => (roles.find((r) => r.id === id) || {}).nombre || id;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.sorteos_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.sorteos_v.note')}</p>
      </div>

      {/* Sorteos activos */}
      <div data-help="sorteos-activos" className={card}>
        {/* CAL-0056: cada tarjeta sale en «En esta sección» */}
        <EnVistazo titulo={t('dashboard.sorteos_v.active')} icono={Gift} estado={activos.length ? 'on' : null} resumen={t('dashboard.vistazo.lista', { count: activos.length })} />
        <h3 className="mb-3 font-bold text-fg">{t('dashboard.sorteos_v.active')}</h3>
        {activos.length === 0 ? (
          <p className="py-6 text-center text-sm italic text-muted">{t('dashboard.sorteos_v.emptyActive')}</p>
        ) : (
          <div className="space-y-3">
            {activos.map((s) => {
              const restante = tiempoRestante(s.fechaFin);
              return (
                <div key={s._id} className="rounded-2xl border border-line bg-bg p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold text-fg">
                        <Gift size={15} className="shrink-0 text-brand" />
                        {s.nombre}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">#{nombreCanal(s.canalId)}</p>
                      <p className="mt-1 text-sm text-muted">
                        {t('dashboard.sorteos_v.prize')}:{' '}
                        <span className="font-medium text-fg">{s.premio}</span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">
                          <Trophy size={10} /> {s.ganadores} {t('dashboard.sorteos_v.winners')}
                        </span>
                        <span className="flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-xs text-muted">
                          <Users size={10} /> {s.participantes?.length || 0} {t('dashboard.sorteos_v.entries')}
                        </span>
                        {restante && (
                          <span className="flex items-center gap-1 rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-semibold text-warning">
                            <Clock size={10} /> {restante}
                          </span>
                        )}
                        {s.nivelMin > 0 && (
                          <span className="flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-xs text-muted">
                            <ShieldCheck size={10} /> {t('dashboard.sorteos_v.levelShort')} {s.nivelMin}+
                          </span>
                        )}
                        {s.rolRequerido && (
                          <span className="flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-xs text-muted">
                            @{nombreRol(s.rolRequerido)}
                          </span>
                        )}
                        {s.invitacionesMin > 0 && (
                          <span className="flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-xs text-muted">
                            <Send size={10} /> {t('dashboard.sorteos_v.invitesBadge', { n: s.invitacionesMin })}
                          </span>
                        )}
                        {s.entradasPorInvitacion > 0 && (
                          <span className="flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">
                            🎟️ {t('dashboard.sorteos_v.perInviteBadge', { n: s.entradasPorInvitacion })}
                          </span>
                        )}
                      </div>

                      {/* Participantes */}
                      {s.participantes?.length > 0 && (
                        <button type="button" onClick={() => verParticipantes(s._id)}
                          className="mt-2 text-xs font-semibold text-brand transition-opacity hover:opacity-80">
                          {partLista[s._id] !== undefined ? '▲ Ocultar' : '▼ Ver'} participantes ({s.participantes.length})
                        </button>
                      )}
                      {partLista[s._id] === null && <p className="mt-1 text-xs text-muted">{t('dashboard.sorteos_v.loading')}</p>}
                      {Array.isArray(partLista[s._id]) && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {partLista[s._id].length === 0
                            ? <span className="text-xs italic text-muted">{t('dashboard.sorteos_v.noParticipants')}</span>
                            : partLista[s._id].map((p) => (
                                <span key={p.id} className="flex items-center gap-1.5 rounded-full bg-elevated px-2 py-1 text-xs text-fg">
                                  {p.avatar && <img src={p.avatar} alt="" className="h-4 w-4 rounded-full" />}
                                  {p.tag}
                                </span>
                              ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={async () => { if (await preguntar(t('dashboard.sorteos_v.confirmEnd', { nombre: s.nombre }))) terminarSorteo(s._id); }}
                        title={t('dashboard.sorteos_v.endNow')}
                        className="rounded-xl border border-line px-2.5 py-2 text-brand transition-colors hover:bg-brand/10"
                      >
                        <Play size={14} />
                      </button>
                      <button type="button" onClick={() => duplicar(s)} className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-brand" aria-label={`${t('dashboard.duplicar.boton')} · ${s.nombre}`} title={t('dashboard.duplicar.boton')}><Copy size={14} /></button>
                      <button type="button" onClick={() => editar(s)} className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-brand" aria-label={t('dashboard.editar.edit')} title={t('dashboard.editar.edit')}><Pencil size={14} /></button>
                      <button
                        type="button"
                        aria-label={`${t('dashboard.sorteos_v.borrar')} · ${s.nombre}`} title={t('dashboard.sorteos_v.borrar')}
                        onClick={() => { if (editando === s._id) vaciar(); eliminarSorteo(s._id); }}
                        className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-danger"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sorteos terminados */}
      {terminados.length > 0 && (
        <div className={card}>
          <h3 className="mb-3 font-bold text-muted">{t('dashboard.sorteos_v.finished')}</h3>
          <EnVistazo titulo={t('dashboard.sorteos_v.finished')} icono={Trophy} resumen={t('dashboard.vistazo.lista', { count: terminados.length })} />
          <div className="space-y-3">
            {terminados.slice(0, 5).map((s) => (
              <div key={s._id} className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-bg p-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-muted">
                    <Gift size={13} className="shrink-0 opacity-50" /> {s.nombre}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{t('dashboard.sorteos_v.prize')}: {s.premio}</p>
                  {repetido.id === s._id && repetido.texto && (
                    <p role="status" className={`mt-1 text-xs font-semibold ${repetido.error ? 'text-danger' : 'text-success'}`}>{repetido.texto}</p>
                  )}
                  {s.ganadoresSeleccionados?.length > 0 && (
                    <p className="mt-1 text-xs font-semibold text-success">
                      <Trophy size={11} className="mr-1 inline" />
                      {s.ganadoresSeleccionados.map((g) => `@${g.tag || g.id}`).join(', ')}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => repetir(s)}
                    title={t('dashboard.sorteos_v.reroll')}
                    className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-brand"
                  >
                    <RefreshCw size={14} />
                  </button>
                  <button type="button" onClick={() => duplicar(s)} className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-brand" aria-label={`${t('dashboard.duplicar.boton')} · ${s.nombre}`} title={t('dashboard.duplicar.boton')}><Copy size={14} /></button>
                  <button
                    type="button"
                    aria-label={`${t('dashboard.sorteos_v.borrar')} · ${s.nombre}`} title={t('dashboard.sorteos_v.borrar')}
                    onClick={() => eliminarSorteo(s._id)}
                    className="rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Crear sorteo */}
      <div data-help="sorteos-crear" className={card}>
        <EnVistazo titulo={t('dashboard.sorteos_v.createTitle')} icono={Plus} resumen={t('dashboard.vistazo.nuevo')} />
        <h3 className="mb-4 font-bold text-fg">{editando ? t('dashboard.editar.edit') : t('dashboard.sorteos_v.createTitle')}</h3>
        {editando && <p className="mb-4 rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-semibold text-fg">{t('dashboard.editar.editing', { n: nombre })} {t('dashboard.editar.channelLocked')}</p>}
        {/* 2.7.7: plantillas de un clic (rellenan el formulario; la vista previa de abajo enseña cómo queda) */}
        {!editando && (
          <div className="mb-4">
            <p className="mb-1.5 text-sm font-semibold text-fg">{t('dashboard.sorteos_v.plantillas')}</p>
            <div className="flex flex-wrap gap-2">
              {PLANTILLAS_SORTEO.map((p) => (
                <button key={p.id} type="button" aria-pressed={plUsada?.id === p.id} onClick={() => usarPlantilla(p)}
                  className={`sk-foco rounded-xl border px-3 py-1.5 text-left text-xs font-bold text-fg transition-colors hover:border-brand/60 ${plUsada?.id === p.id ? 'border-brand bg-brand/10' : 'border-line'}`}>
                  {p.emoji} {t(`dashboard.sorteos_v.pl.${p.id}.boton`)}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{t('dashboard.sorteos_v.plantillasAyuda')}</p>
            {plUsada && <p role="status" className="mt-1.5 text-xs font-semibold text-success">✓ {t('dashboard.sorteos_v.plAplicada', { nombre: t(`dashboard.sorteos_v.pl.${plUsada.id}.boton`), count: plUsada.dias })}</p>}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.name')}</span>
            <input
              value={nombre}
              onChange={(e) => { setEstado(''); setNombre(e.target.value); }}
              className={input}
              maxLength={100}
              placeholder={t('dashboard.sorteos_v.namePh')}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.prize')}</span>
            <input
              value={premio}
              onChange={(e) => { setEstado(''); setPremio(e.target.value); }}
              className={input}
              maxLength={200}
              placeholder={t('dashboard.sorteos_v.prizePh')}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.channel')}</span>
            <select value={canalId} disabled={!!editando} onChange={(e) => { setEstado(''); setCanalId(e.target.value); }} className={`${input} disabled:opacity-60`}>
              <option value="">{t('dashboard.sorteos_v.channelPh')}</option>
              {canales.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
          </label>
          <div className="block">
            <CierrePicker value={fechaFin} onChange={(v) => { setEstado(''); setFechaFin(v); }} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.winnersLabel')}</span>
            <input
              type="number"
              min={1}
              max={20}
              value={ganadores}
              onChange={(e) => setGanadores(e.target.value)}
              className={input}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.minLevel')}</span>
            <input
              type="number"
              min={0}
              max={999}
              value={nivelMin}
              onChange={(e) => setNivelMin(e.target.value)}
              className={input}
              placeholder="0"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sorteos_v.roleReq')}</span>
            <select value={rolRequerido} onChange={(e) => setRolRequerido(e.target.value)} className={input}>
              <option value="">{t('dashboard.sorteos_v.roleReqNone')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
          </label>

          <div className="block sm:col-span-2">
            <SubirImagen value={imagen} onChange={setImagen} subirImagen={subirImagen} titulo={t('dashboard.sorteos_v.imageTitle')} />
          </div>

          {/* 2.9.7: multiplicadores e invitaciones bajo «Más opciones» (casi nunca hacen falta y alargaban mucho el formulario).
              Se abren solos si ya tienen algo (al duplicar o al recuperar un borrador). */}
          {!verExtras && (
            <button type="button" onClick={() => setMasOpciones(true)} aria-expanded={false}
              className="sk-foco flex items-center gap-1.5 justify-self-start rounded-xl border border-line px-3 py-2 text-left text-sm font-semibold text-muted hover:text-fg sm:col-span-2">
              <Plus size={14} /> {t('dashboard.sorteos_v.masOpciones')}
            </button>
          )}
          {verExtras && <>
          {/* Multiplicadores de roles */}
          <div className="block sm:col-span-2">
            <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-fg">
              <Sparkles size={14} className="text-brand" /> {t('dashboard.sorteos_v.multipliers')}
            </span>
            <p className="mb-2 text-xs text-muted">{t('dashboard.sorteos_v.multipliersDesc')}</p>
            <div className="space-y-2">
              {multiplicadores.map((m, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select value={m.rolId} onChange={(e) => setMulti(i, 'rolId', e.target.value)} className={`${input} flex-1`}>
                    <option value="">{t('dashboard.sorteos_v.pickRole')}</option>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                    <OpcionCrear tipo="rol" />
                  </select>
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-muted">×</span>
                    <input type="number" min={2} max={100} value={m.multiplicador}
                      onChange={(e) => setMulti(i, 'multiplicador', e.target.value)} className="w-16 rounded-xl border border-line bg-bg px-2 py-2 text-sm text-fg focus:border-brand focus:outline-none" />
                  </div>
                  <button type="button" onClick={() => delMulti(i)} className="shrink-0 rounded-xl border border-line px-2.5 py-2 text-muted transition-colors hover:text-danger">
                    <X size={14} />
                  </button>
                </div>
              ))}
              <button type="button" onClick={addMulti} className="flex items-center gap-1.5 rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted transition-colors hover:border-brand hover:text-brand">
                <Plus size={14} /> {t('dashboard.sorteos_v.addMultiplier')}
              </button>
            </div>
          </div>

          {/* Invitaciones: mínimo para participar y papeletas extra por invitar */}
          <div className="block sm:col-span-2">
            <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-fg">
              <Send size={14} className="text-brand" /> {t('dashboard.sorteos_v.invitesTitle')}
            </span>
            <p className="mb-2 text-xs text-muted">{t('dashboard.sorteos_v.invitesDesc')}</p>
            {!invitacionesActivas && (
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-3 py-2">
                <span className="min-w-0 flex-1 text-xs text-fg">{t('dashboard.sorteos_v.invitesOff')}</span>
                <button type="button" onClick={() => setActiveTab('crec-invitaciones')}
                  className="flex items-center gap-1 rounded-xl border border-line bg-bg px-2.5 py-1 text-xs font-semibold text-fg transition-colors hover:border-brand">
                  {t('dashboard.sorteos_v.goInvites')} <ArrowRight size={12} />
                </button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">{t('dashboard.sorteos_v.invitesMin')}</span>
                <input type="number" min={0} max={100} value={invitacionesMin} onChange={(e) => setInvitacionesMin(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">{t('dashboard.sorteos_v.perInvite')}</span>
                <input type="number" min={0} max={10} value={entradasPorInvitacion} onChange={(e) => setEntradasPorInvitacion(e.target.value)} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">{t('dashboard.sorteos_v.maxExtra')}</span>
                <input type="number" min={1} max={100} value={maxEntradasExtra} disabled={!Number(entradasPorInvitacion)} onChange={(e) => setMaxEntradasExtra(e.target.value)} className={`${input} disabled:opacity-50`} />
              </label>
            </div>
          </div>
          </>}
        </div>

        {/* Cómo se publica en el canal (utils/comunidad.js: construirEmbedSorteo y filaSorteo) */}
        <div data-help="sorteos-previa" className="mt-4">
          <p className="mb-1.5 text-sm font-semibold text-fg">{t('dashboard.sorteos_v.prevTitle')}</p>
          <VistaDiscord
            embed={(() => {
              const reqs = [];
              if (Number(nivelMin) > 0) reqs.push(t('dashboard.sorteos_v.prevLevelReq', { n: Number(nivelMin) }));
              if (rolRequerido) reqs.push(t('dashboard.sorteos_v.prevRoleReq', { rol: nombreRol(rolRequerido) }));
              if (Number(invitacionesMin) > 0) reqs.push(t('dashboard.sorteos_v.prevInvitesReq', { n: Number(invitacionesMin) }));
              const mult = multiplicadores.filter((m) => m.rolId);
              const extra = Number(entradasPorInvitacion) > 0;
              return {
                titulo: nombre || t('dashboard.sorteos_v.prevNameSample'),
                descripcion: t('dashboard.sorteos_v.prevPrize', { premio: premio || t('dashboard.sorteos_v.prevPrizeSample') }),
                color: configServidor?.colorEmbed || '#5865F2',
                campos: [
                  { nombre: t('dashboard.sorteos_v.prevWinners'), valor: String(Number(ganadores) || 1), inline: true },
                  { nombre: t('dashboard.sorteos_v.prevParticipants'), valor: '0', inline: true },
                  ...(reqs.length ? [{ nombre: t('dashboard.sorteos_v.prevReqs'), valor: reqs.join(' · ') }] : []),
                  ...(mult.length ? [{ nombre: t('dashboard.sorteos_v.prevMult'), valor: mult.map((m) => `@${nombreRol(m.rolId)} ×${Number(m.multiplicador) || 2}`).join(' · ') }] : []),
                  ...(extra ? [{ nombre: t('dashboard.sorteos_v.prevExtra'), valor: t('dashboard.sorteos_v.prevExtraText', { n: Number(entradasPorInvitacion), max: Number(maxEntradasExtra) || 10 }) }] : []),
                  { nombre: t('dashboard.sorteos_v.prevEnds'), valor: relativo(fechaFin) || '—' },
                ],
                imagen: imagen ? (imagen.startsWith('/uploads/') ? `${API_URL}${imagen}` : imagen) : '',
              };
            })()}
            botones={[{ texto: t('dashboard.sorteos_v.prevJoin'), estilo: 'azul' }]} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={crear}
            disabled={estado === 'creando' || !nombre || !premio || !canalId || !fechaFin}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Gift size={16} />
            {estado === 'creando' ? t('dashboard.sorteos_v.creating') : editando ? t('dashboard.editar.save') : t('dashboard.sorteos_v.create')}
          </button>
          {editando && (
            <button type="button" onClick={() => { vaciar(); setEstado(''); }} className="flex items-center gap-1.5 rounded-2xl border border-line px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-fg">
              <X size={15} /> {t('dashboard.editar.cancel')}
            </button>
          )}
          {estado === 'editado' && <span className="text-sm font-semibold text-success">{t('dashboard.editar.savedDiscord')}</span>}
          {estado === 'editado-sin-discord' && <span className="text-sm font-semibold text-warning">{t('dashboard.editar.notInDiscord')}</span>}
          {(!estado || estado === 'copiado') && <EstadoAutoguardado estado={borrador} />}
          {estado === 'ok' && <span className="text-sm font-semibold text-success">{t('dashboard.sorteos_v.createOk')}</span>}
          {estado === 'copiado' && <span role="status" className="text-sm font-semibold text-fg">{t('dashboard.duplicar.copiado')}</span>}
          <QueFalta campos={[[!nombre, t('dashboard.queFaltaCampos.nombre')], [!premio, t('dashboard.queFaltaCampos.premio')], [!canalId, t('dashboard.queFaltaCampos.canal')], [!fechaFin, t('dashboard.queFaltaCampos.fin')]]} />
          {estado.startsWith('error:') && <span className="text-sm font-semibold text-danger">{estado.slice(6)}</span>}
        </div>
      </div>
    </div>
  );
}
