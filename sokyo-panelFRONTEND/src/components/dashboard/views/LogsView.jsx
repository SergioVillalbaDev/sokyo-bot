// Vista de logs — timeline con filtro por "pills" e indicador de capacidad del plan.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Inbox, Crown, ScrollText, Hash, Save, Check, Download } from 'lucide-react';
import { Card, Toggle } from '../../ui/primitives';
import { cn } from '../../../lib/cn';
import { OpcionCrear } from '../CrearAlVuelo';
import VistaDiscord from '../VistaDiscord';
import Plegable from '../Plegable';
import { apiFetch } from '../../../lib/api';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import { inicioPeriodo } from '../../../lib/fechas';

// 2.8.3: el registro se enseña de POR_PAGINA en POR_PAGINA, con buscador, filtro de fecha y exportar a CSV.
const POR_PAGINA = 40;
const PERIODOS = { todo: 0, hoy: 1, semana: 7, mes: 30 };
// Lo que empieza por = + - @ (o tabulador) se marca con ' para que Excel no lo ejecute como fórmula.
const celdaCsv = (v) => {
  const x = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""')}"`;
};
function exportarCsv(logs, idioma) {
  const filas = [['fecha', 'categoria', 'accion', 'usuario', 'detalles']]
    .concat(logs.map((l) => [new Date(l.fecha).toLocaleString(idioma), l.categoria, l.accion, l.usuario, l.detalles]));
  const blob = new Blob(['\ufeff' + filas.map((f) => f.map(celdaCsv).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `registro-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pills = [
  { tab: 'logs-todos', key: 'todos' },
  { tab: 'logs-tickets', key: 'tickets' },
  { tab: 'logs-borrados', key: 'borrados' },
  { tab: 'logs-editados', key: 'editados' },
  { tab: 'logs-entradas', key: 'entradas' },
  { tab: 'logs-salidas', key: 'salidas' },
  // CAL-0089: también lo de seguridad (accesos al panel, roles que dan acceso), moderación y configuración.
  { tab: 'logs-seguridad', key: 'seguridad' },
  { tab: 'logs-moderacion', key: 'moderacion' },
  { tab: 'logs-config', key: 'config' },
];

// Qué eventos registra el bot (antes vivía en "Comportamiento").
const LOG_ROWS = [
  { k: 'tickets', titleKey: 'logTickets', descKey: 'logTicketsDesc' },
  { k: 'entradas', titleKey: 'logEntradas', descKey: 'logEntradasDesc' },
  { k: 'salidas', titleKey: 'logSalidas', descKey: 'logSalidasDesc' },
  { k: 'mensajesBorrados', titleKey: 'logBorrados', descKey: 'logBorradosDesc' },
  { k: 'mensajesEditados', titleKey: 'logEditados', descKey: 'logEditadosDesc' },
];

// Panel de ajustes de logs (qué se registra + canal de Discord). Vive en la
// propia categoría Logs.
function AjustesLogs({ dash }) {
  const { t } = useTranslation();
  const { configServidor, guardarComportamiento, canales } = dash;
  const [canalSel, setCanalSel] = useState('');
  const [guardado, setGuardado] = useState(false);
  if (!configServidor) return null;
  const b = (k) => t(`dashboard.behavior_v.${k}`);
  const logsActivos = configServidor.logsActivos || {};
  const val = (v, def = true) => (v === undefined || v === null ? def : v);
  const canalActual = configServidor.canalLogsId || '';
  const canalValor = canalSel || canalActual;

  const guardarCanal = async () => {
    const ok = await guardarComportamiento({ canalLogsId: canalValor || null });
    setGuardado(!!ok);
  };

  const nActivos = LOG_ROWS.filter((it) => val(logsActivos[it.k])).length;
  const canalNombre = (canales || []).find((c) => c.id === canalActual)?.nombre;
  return (
    <Plegable id="logs-ajustes" emoji="⚙️" titulo={b('logsTitle')} sub={b('logsSub')}
      resumen={`${t('dashboard.logs_v.nActivos', { n: nActivos, total: LOG_ROWS.length })}${canalNombre ? ` · #${canalNombre}` : ''}`} estado={nActivos ? 'on' : 'off'}>
    <Card data-help="logs-comportamiento" className="p-6 shadow-soft">
      <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><ScrollText size={18} className="text-brand" /> {b('logsTitle')}</h3>
      <p className="mb-2 text-xs text-muted">{b('logsSub')}</p>
      <div className="divide-y divide-line">
        {LOG_ROWS.map((it) => (
          <div key={it.k} className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-muted"><ScrollText size={18} /></span>
              <div>
                <p className="text-sm font-semibold text-fg">{b(it.titleKey)}</p>
                <p className="text-xs text-muted">{b(it.descKey)}</p>
              </div>
            </div>
            <Toggle checked={val(logsActivos[it.k])} onChange={(v) => guardarComportamiento({ logsActivos: { [it.k]: v } })} />
          </div>
        ))}
      </div>

      {/* Canal de Discord donde se publican los logs */}
      <div className="mt-4 rounded-2xl border border-line bg-bg p-4">
        <h4 className="mb-1 flex items-center gap-2 text-sm font-bold text-fg"><Hash size={16} className="text-brand" /> {b('logsChannel')}</h4>
        <p className="mb-3 text-xs text-muted">{b('logsChannelHint')}</p>
        <select
          value={canalValor}
          onChange={(e) => { setCanalSel(e.target.value); setGuardado(false); }}
          className="w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand"
        >
          <option value="">{b('logsChannelNone')}</option>
          {(canales || []).map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
          <OpcionCrear tipo="canal" />
        </select>
        {/* Cómo sale cada registro (utils/logsManager.js: enviarLogADiscord) */}
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.logs_v.prevTitle')}</p>
          <VistaDiscord embed={{ autor: `${t('dashboard.logs_v.prevAction')} · ${t('dashboard.logs_v.prevCategory')}`, descripcion: t('dashboard.logs_v.prevDetails'), color: '#3498db', campos: [{ nombre: 'User', valor: 'alex' }] }} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button onClick={guardarCanal} className="flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand transition-opacity hover:opacity-90">
            <Save size={15} /> {t('dashboard.mod_v.save')}
          </button>
          {guardado && <span className="flex items-center gap-1.5 text-xs font-semibold text-success"><Check size={14} /> {t('dashboard.mod_v.saved')}</span>}
        </div>
      </div>
    </Card>
    </Plegable>
  );
}

// 2.5.5: las copias de las imágenes de mensajes borrados las sirve la API con la sesión (área de registros), así que se
// piden con apiFetch y se enseñan como blob. Las de antes (enlaces de Discord) se enseñan tal cual.
function ImagenLog({ url, t }) {
  const protegida = String(url).startsWith('/api/');
  const [src, setSrc] = useState(protegida ? null : url);
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    if (!protegida) return undefined;
    let vivo = true; let blobUrl = null;
    apiFetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('no')))).then((b) => {
      blobUrl = URL.createObjectURL(b);
      if (vivo) setSrc(blobUrl); else URL.revokeObjectURL(blobUrl);
    }).catch(() => { if (vivo) setFalla(true); });
    return () => { vivo = false; if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [url, protegida]);
  if (falla) return <span className="grid h-20 w-20 place-items-center rounded-lg border border-line px-1 text-center text-[10px] text-muted">{t('dashboard.logs_v.imagenCaducada')}</span>;
  if (!src) return <span className="block h-20 w-20 animate-pulse rounded-lg border border-line bg-card" />;
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={t('dashboard.logs_v.imagenBorrada')} className="h-20 w-20 rounded-lg border border-line object-cover" />
    </a>
  );
}

export default function LogsView({ dash }) {
  const { t, i18n } = useTranslation();
  const { obtenerLogsFiltrados, limiteLogs, esPremium, activeTab, setActiveTab } = dash;
  const logsCategoria = obtenerLogsFiltrados();
  const [busqueda, setBusqueda] = useState('');
  const [periodo, setPeriodo] = useState('todo');
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const logs = useMemo(() => {
    const dias = PERIODOS[periodo] || 0;
    const desde = inicioPeriodo(dias);
    return logsCategoria.filter((l) => (!desde || new Date(l.fecha).getTime() >= desde)
      && coincide(busqueda, l.accion, l.usuario, l.detalles, l.categoria));
  }, [logsCategoria, busqueda, periodo]);
  const filtrando = !!busqueda || periodo !== 'todo';
  const visibles = logs.slice(0, mostrar);
  const cambiarBusqueda = (v) => { setBusqueda(v); setMostrar(POR_PAGINA); };

  // CAL-0056: «Qué se registra» (ajustes) y «Eventos» en bloques. CAL-0089: ya no sale «Capacidad 50/50» (parecía
  // que el registro estaba lleno): es cuántos de los últimos eventos se enseñan aquí según el plan.
  return (
    <div className="space-y-5">
    {activeTab === 'logs-todos' && <AjustesLogs dash={dash} />}
    <Plegable id="logs-eventos" emoji="📜" abierto titulo={t('dashboard.logs_v.title')} sub={t('dashboard.logs_v.subtitle')}
      resumen={t('dashboard.logs_v.nEventos', { count: logs.length })} estado={logs.length ? 'on' : 'off'}>
    <Card className="p-6">
      {/* Cabecera con capacidad del plan */}
      <div data-help="logs-capacidad" className="border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">{t('dashboard.logs_v.ultimos', { n: limiteLogs })}</span>
            {esPremium === null ? null : esPremium ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-bold text-amber-400">
                <Crown size={12} /> {t('dashboard.plan.premiumShort')}
              </span>
            ) : (
              <span className="rounded-full bg-elevated px-2 py-0.5 text-xs font-semibold text-muted">{t('dashboard.plan.freeShort')}</span>
            )}
          </div>
        </div>
      </div>

      {/* Pills de filtrado */}
      <div data-help="logs-filtros" className="flex flex-wrap gap-2 py-5">
        {pills.map((p) => {
          const active = activeTab === p.tab;
          return (
            <button
              key={p.tab}
              onClick={() => { setActiveTab(p.tab); setMostrar(POR_PAGINA); }}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-semibold transition-colors',
                active ? 'bg-gradient-brand text-on-brand shadow-md shadow-brand/20' : 'border border-line bg-bg text-muted hover:text-fg'
              )}
            >
              {t(`dashboard.logs_v.pills.${p.key}`)}
            </button>
          );
        })}
      </div>

      {/* 2.8.3: buscar, elegir fechas y exportar */}
      {logsCategoria.length > 0 && (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <CajaBusqueda valor={busqueda} onCambio={cambiarBusqueda} texto={t('dashboard.logs_v.buscar')} className="flex-1" />
          <div className="flex gap-2">
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value); setMostrar(POR_PAGINA); }} aria-label={t('dashboard.logs_v.periodo')}
              className="min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm text-fg outline-none focus:border-brand sm:flex-none">
              {Object.keys(PERIODOS).map((k) => <option key={k} value={k}>{t(`dashboard.logs_v.periodos.${k}`)}</option>)}
            </select>
            <button type="button" onClick={() => exportarCsv(logs, i18n.language)} disabled={!logs.length}
              className="sk-foco flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm font-semibold text-fg hover:border-brand disabled:opacity-50">
              <Download size={15} /> {t('dashboard.logs_v.exportar')}
            </button>
          </div>
        </div>
      )}

      {/* Timeline */}
      {logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Inbox size={44} className="text-muted/50" />
          <p className="mt-3 text-sm text-muted">{t(filtrando && logsCategoria.length ? 'dashboard.logs_v.sinResultados' : 'dashboard.logs_v.empty')}</p>
          {filtrando && logsCategoria.length > 0 && (
            <button type="button" onClick={() => { cambiarBusqueda(''); setPeriodo('todo'); }} className="sk-foco mt-3 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-fg hover:border-brand">
              {t('dashboard.logs_v.quitarFiltros')}
            </button>
          )}
        </div>
      ) : (
        <div data-help="logs-timeline" className="relative ml-2 border-l-2 border-line pl-6">
          {visibles.map((log, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.4) }}
              className="relative mb-4 last:mb-0"
            >
              {/* Punto del timeline */}
              <span
                className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full ring-4 ring-bg"
                style={{ backgroundColor: log.color || '#3498db' }}
              />
              <div className="rounded-xl border border-line bg-bg p-4" style={{ borderLeft: `3px solid ${log.color || '#3498db'}` }}>
                <div className="flex items-start justify-between gap-3">
                  <strong className="text-[0.95rem]" style={{ color: log.color || 'var(--text-primary)' }}>{log.accion}</strong>
                  <span className="shrink-0 text-xs text-muted">{new Date(log.fecha).toLocaleString(i18n.language)}</span>
                </div>
                <div className="mt-1 text-sm text-fg">👤 {t('dashboard.logs_v.involvedUser')} <strong>{log.usuario}</strong></div>
                {log.detalles && (
                  <div className="mt-2 whitespace-pre-wrap rounded-lg bg-card px-3 py-2 text-sm italic text-muted">{log.detalles}</div>
                )}
                {log.imagenes?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {log.imagenes.map((url, j) => <ImagenLog key={j} url={url} t={t} />)}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          {logs.length > visibles.length && (
            <button type="button" onClick={() => setMostrar((n) => n + POR_PAGINA)}
              className="sk-foco mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm font-semibold text-fg hover:border-brand">
              {t('dashboard.logs_v.verMas', { n: visibles.length, total: logs.length })}
            </button>
          )}
        </div>
      )}
    </Card>
    </Plegable>
    </div>
  );
}
