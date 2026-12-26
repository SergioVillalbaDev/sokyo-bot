// Registro de moderación — auditoría completa de todas las sanciones, con
// filtros, pruebas y revocación. Arriba, el ajuste del canal de mod-logs.
import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { History, Hash, Check, Undo2, Clock, MessageSquare, Download, Loader2 } from 'lucide-react';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import { inicioPeriodo } from '../../../lib/fechas';
import { descargarCsv } from '../../../lib/csv';
import { Avatar, Badge, Toggle } from '../../ui/primitives';
import { ACCIONES, accionMeta, textoDuracion, yaTerminada } from '../../../lib/sanciones';
import { API_URL } from '../../../lib/api';
import FichaRapida from '../FichaRapida';
import { OpcionCrear } from '../CrearAlVuelo';
import { preguntar } from '../../../lib/preguntar';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const inputCls = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand';
const srcPrueba = (p) => (/^https?:\/\//i.test(p) ? p : `${API_URL}${p}`);

// Cuenta atrás en vivo hasta `expiraEn` (se refresca cada segundo).
function CuentaAtras({ expiraEn }) {
  const { t } = useTranslation();
  const [ms, setMs] = useState(null);

  useEffect(() => {
    const tick = () => setMs(Math.max(0, new Date(expiraEn).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiraEn]);

  if (ms === null) return null; // primer render, antes del primer tick
  if (ms <= 0) {
    return <span className="flex items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-muted"><Clock size={11} /> {t('dashboard.mod_v.ended')}</span>;
  }

  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  const texto = d > 0 ? `${d}d ${p2(h)}:${p2(m)}:${p2(seg)}` : h > 0 ? `${h}:${p2(m)}:${p2(seg)}` : `${m}:${p2(seg)}`;

  return (
    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
      <Clock size={11} /> {t('dashboard.mod_v.remaining')} {texto}
    </span>
  );
}

export default function RegistroSancionesView({ dash }) {
  const { t, i18n } = useTranslation();
  const { sanciones, canales, configServidor, guardarModLog, revocarSancion, cargarSanciones } = dash;

  // Ajustes de moderación (canal de registro + aviso por MD). 2.8.5: se guardan solos al cambiarlos (como el resto del
  // panel), sin un botón «Guardar» suelto entre secciones.
  const [canalSel, setCanalSel] = useState(null);
  const [dmOverride, setDmOverride] = useState(null);
  const [estadoGuardado, setEstadoGuardado] = useState(null); // null | 'guardando' | 'ok' | 'error'
  const canalActual = configServidor?.canalModLogId || '';
  const canalValor = canalSel === null ? canalActual : canalSel;
  const dmActual = configServidor?.dmSancion !== false; // por defecto true
  const dmValor = dmOverride === null ? dmActual : dmOverride;
  // Un cambio rápido tras otro: se espera un momento y solo vale la respuesta del último.
  const ultimo = useRef(0);
  const espera = useRef(null);
  const guardarAjuste = (canal, dm) => {
    setEstadoGuardado('guardando');
    clearTimeout(espera.current);
    espera.current = setTimeout(async () => {
      const n = ++ultimo.current;
      const ok = await guardarModLog({ canalModLogId: canal || null, dmSancion: dm });
      if (n === ultimo.current) setEstadoGuardado(ok ? 'ok' : 'error');
    }, 500);
  };
  useEffect(() => () => clearTimeout(espera.current), []);

  // Filtros del registro.
  const [filtroAccion, setFiltroAccion] = useState('todos');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [periodo, setPeriodo] = useState('todo');
  const [moderador, setModerador] = useState('');
  const [estado, setEstado] = useState('todas');
  const [verMas, setVerMas] = useState(40);
  const [ahora] = useState(() => Date.now()); // para no ofrecer «Revocar» en lo que ya terminó
  const moderadores = [...new Set(sanciones.map((s) => s.moderadorTag).filter(Boolean))].sort();
  const desde = periodo === 'todo' ? 0 : inicioPeriodo({ hoy: 1, semana: 7, mes: 30 }[periodo]);

  const lista = sanciones.filter((s) => {
    if (filtroAccion !== 'todos' && s.accion !== filtroAccion) return false;
    if (desde && new Date(s.fecha).getTime() < desde) return false;
    if (moderador && s.moderadorTag !== moderador) return false;
    if (estado === 'activas' && s.revocada) return false;
    if (estado === 'revocadas' && !s.revocada) return false;
    return coincide(filtroTexto, s.usuarioTag, s.usuarioId, s.motivo, s.tipoNombre);
  });
  const exportar = () => descargarCsv('sanciones', [['fecha', 'tipo', 'accion', 'usuario', 'usuarioId', 'motivo', 'moderador', 'revocada']]
    .concat(lista.map((s) => [new Date(s.fecha).toLocaleString(i18n.language), s.tipoNombre || '', s.accion, s.usuarioTag, s.usuarioId, s.motivo || '', s.moderadorTag || '', s.revocada ? 'sí' : ''])));
  const selCls = 'rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-brand';

  return (
    <div className="space-y-5">
      {/* Canal de registro */}
      <div data-help="modreg-canal" className={card}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><Hash size={18} className="text-brand" /> {t('dashboard.mod_v.modLogChannel')}</h3>
        <p className="mb-3 text-xs text-muted">{t('dashboard.mod_v.modLogHint')}</p>
        <select value={canalValor} onChange={(e) => { setCanalSel(e.target.value); guardarAjuste(e.target.value, dmValor); }} className={inputCls}>
          <option value="">{t('dashboard.mod_v.modLogNone')}</option>
          {canales.map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
          <OpcionCrear tipo="canal" />
        </select>

        {/* Aviso por MD al usuario sancionado */}
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-bg p-3">
          <div className="flex items-start gap-2.5">
            <MessageSquare size={16} className="mt-0.5 shrink-0 text-brand" />
            <div>
              <p className="text-sm font-semibold text-fg">{t('dashboard.mod_v.dmTitle')}</p>
              <p className="text-xs text-muted">{t('dashboard.mod_v.dmHint')}</p>
            </div>
          </div>
          <Toggle checked={dmValor} onChange={(v) => { setDmOverride(v); guardarAjuste(canalValor, v); }} />
        </div>
        {estadoGuardado && (
          <p role="status" className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${estadoGuardado === 'error' ? 'text-danger' : estadoGuardado === 'ok' ? 'text-success' : 'text-muted'}`}>
            {estadoGuardado === 'guardando' ? <Loader2 size={13} className="animate-spin" /> : estadoGuardado === 'ok' ? <Check size={13} /> : null}
            {t(`dashboard.mod_v.ajuste_${estadoGuardado}`)}
          </p>
        )}
      </div>

      {/* Filtros */}
      <div data-help="modreg-filtros" className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={filtroAccion === 'todos'} onClick={() => setFiltroAccion('todos')} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${filtroAccion === 'todos' ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}>{t('dashboard.mod_v.filterAll')}</button>
        {ACCIONES.map((a) => (
          <button key={a.id} type="button" aria-pressed={filtroAccion === a.id} onClick={() => setFiltroAccion(a.id)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${filtroAccion === a.id ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}>
            <a.icon size={13} style={{ color: a.color }} /> {t(`dashboard.mod_v.actions.${a.id}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[200px] flex-1"><CajaBusqueda valor={filtroTexto} onCambio={(v) => { setFiltroTexto(v); setVerMas(40); }} texto={t('dashboard.mod_v.filterUserPh')} /></div>
        <select aria-label={t('dashboard.mod_v.fPeriodo')} value={periodo} onChange={(e) => { setPeriodo(e.target.value); setVerMas(40); }} className={selCls}>
          {['todo', 'hoy', 'semana', 'mes'].map((p) => <option key={p} value={p}>{t(`dashboard.mod_v.periodo_${p}`)}</option>)}
        </select>
        {moderadores.length > 1 && (
          <select aria-label={t('dashboard.mod_v.fModerador')} value={moderador} onChange={(e) => { setModerador(e.target.value); setVerMas(40); }} className={selCls}>
            <option value="">{t('dashboard.mod_v.todosModeradores')}</option>
            {moderadores.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        )}
        <select aria-label={t('dashboard.mod_v.fEstado')} value={estado} onChange={(e) => { setEstado(e.target.value); setVerMas(40); }} className={selCls}>
          {['todas', 'activas', 'revocadas'].map((p) => <option key={p} value={p}>{t(`dashboard.mod_v.estado_${p}`)}</option>)}
        </select>
        {lista.length > 0 && (
          <button type="button" onClick={exportar} className="sk-foco flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-sm font-semibold text-fg hover:border-brand">
            <Download size={14} /> {t('dashboard.mod_v.exportar')}
          </button>
        )}
      </div>

      {/* Lista */}
      {lista.length === 0 ? (
        <div className={`${card} flex flex-col items-center gap-2 py-12 text-center`}>
          <History size={32} className="text-muted" />
          <p className="text-sm italic text-muted">{t('dashboard.mod_v.regEmpty')}</p>
        </div>
      ) : (
        <div data-help="modreg-lista" className="space-y-2.5">
          {lista.slice(0, verMas).map((s, i) => {
            const meta = accionMeta(s.accion);
            return (
              <motion.div key={s._id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className={`${card} flex gap-4`} style={{ borderLeft: `4px solid ${meta.color}` }}>
                <Avatar src={s.usuarioAvatar} name={s.usuarioTag} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <meta.icon size={15} style={{ color: meta.color }} />
                    <span className="font-bold text-fg">{s.tipoNombre || t(`dashboard.mod_v.actions.${s.accion}`)}</span>
                    {/* 2.9.4: la etiqueta solo si el tipo se llama distinto de la acción (antes: «Aviso [Aviso]»). */}
                    {s.tipoNombre && s.tipoNombre.trim().toLowerCase() !== t(`dashboard.mod_v.actions.${s.accion}`).toLowerCase() && <Badge color={meta.color}>{t(`dashboard.mod_v.actions.${s.accion}`)}</Badge>}
                    {s.duracionMin > 0 && <span className="text-xs text-muted">{textoDuracion(s.duracionMin, t)}</span>}
                    {!s.revocada && s.expiraEn && <CuentaAtras expiraEn={s.expiraEn} />}
                    {s.revocada && <Badge>{t('dashboard.mod_v.revoked')}</Badge>}
                    <span className="ml-auto text-xs text-muted">{new Date(s.fecha).toLocaleString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="mt-1 text-sm text-fg"><FichaRapida userId={s.usuarioId} guildId={dash.guildId}><span>{s.usuarioTag}</span></FichaRapida> <span className="font-mono text-[11px] text-muted" title={s.usuarioId}>· …{String(s.usuarioId || '').slice(-4)}</span></p>
                  {s.motivo && <p className="mt-1 text-sm text-muted">{s.motivo}</p>}
                  <p className="mt-1 text-[11px] text-muted">{t('dashboard.mod_v.by')} {s.moderadorTag}{s.revocada ? ` · ${t('dashboard.mod_v.revoked')} ${s.revocadaPor || ''}` : ''}</p>
                  {s.pruebas?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.pruebas.map((p, j) => <a key={j} href={srcPrueba(p)} target="_blank" rel="noreferrer"><img src={srcPrueba(p)} alt="" className="h-12 w-12 rounded-lg border border-line object-cover" /></a>)}
                    </div>
                  )}
                </div>
                {!s.revocada && (s.accion === 'ban' || s.accion === 'timeout') && !yaTerminada(s, ahora) && (
                  <button onClick={async () => { if (await preguntar(t('dashboard.mod_v.confirmRevoke'))) { await revocarSancion(s._id); cargarSanciones(); } }} className="flex h-9 shrink-0 items-center gap-1.5 self-start rounded-xl border border-line px-3 text-xs font-semibold text-muted transition-colors hover:border-brand/40 hover:text-fg" title={t('dashboard.mod_v.revoke')}>
                    <Undo2 size={14} /> {t('dashboard.mod_v.revoke')}
                  </button>
                )}
              </motion.div>
            );
          })}
          {lista.length > verMas && (
            <button type="button" onClick={() => setVerMas((n) => n + 40)} className="sk-foco w-full rounded-2xl border border-line bg-card py-3 text-sm font-semibold text-fg hover:border-brand">
              {t('dashboard.mod_v.verMas', { n: lista.length - verMas })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
