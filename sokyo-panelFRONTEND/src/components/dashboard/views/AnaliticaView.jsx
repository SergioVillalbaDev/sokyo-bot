// Analítica (Pro) — radiografía completa del servidor con gráficas SVG (sin
// dependencias) + insights de crecimiento. Candado con CTA a Pro para Free.
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Crown, Lock, Users, UserPlus, MessageSquare, Activity, Ticket, Star, Shield,
  TrendingUp, BarChart3, Clock, Lightbulb, AlertTriangle, CheckCircle2, Flag,
  Mic, Gauge, Trash2, UserCog, Sparkles, Loader2, X, FlaskConical, Trophy, Download, ChevronDown,
} from 'lucide-react';
import { nombrePrioridad } from '../../../lib/prioridad';
import EnVistazo from '../EnVistazo';
import { descargarCsv } from '../../../lib/csv';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';

// Gráfica de líneas (una o varias series). Módulo (regla react-hooks).
// `ajustada`: el eje empieza cerca del valor más bajo y no en 0 (miembros: si no,
// un servidor de miles que crece un 20 % sale como una línea plana). Los días sin
// dato (null: antes del primer recuento de miembros) no se dibujan.
const hayDato = (v) => v !== null && v !== undefined;
function LineaChart({ serie, lineas, ajustada = false }) {
  const W = 720, H = 170, pad = 22;
  const pts = serie || [];
  const valores = pts.flatMap((d) => lineas.map((l) => d[l.key]).filter(hayDato));
  const max = Math.max(1, ...valores);
  const min = ajustada && valores.length ? Math.max(0, Math.min(...valores) - (max - Math.min(...valores)) * 0.15) : 0;
  const rango = Math.max(1, max - min);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, pts.length - 1);
  const y = (v) => H - pad - (((v || 0) - min) * (H - pad * 2)) / rango;
  // Tras un hueco, la línea vuelve a empezar (M) en el siguiente día con dato.
  const path = (key) => pts.map((d, i) => {
    if (!hayDato(d[key])) return '';
    const sigue = i > 0 && hayDato(pts[i - 1][key]);
    return `${sigue ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: 170 }}>
      {[0, 0.5, 1].map((f) => <line key={f} x1={pad} x2={W - pad} y1={y(min + rango * f)} y2={y(min + rango * f)} stroke="var(--border-color)" strokeWidth="1" />)}
      {lineas.map((l) => pts.length > 1 && <path key={l.key} d={path(l.key)} fill="none" stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash || '0'} />)}
    </svg>
  );
}

// Barras horizontales (distribuciones, rankings).
function Barras({ data, sufijo }) {
  const items = data || [];
  const max = Math.max(1, ...items.map((d) => d.n));
  return (
    <div className="flex flex-col gap-2.5">
      {items.length === 0 && <p className="text-sm italic text-muted">—</p>}
      {items.map((d) => (
        <div key={d.nombre} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-xs text-muted" title={d.nombre}>{d.nombre}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-elevated">
            <div className="h-full rounded-full bg-gradient-brand" style={{ width: `${(d.n / max) * 100}%` }} />
          </div>
          <span className="w-12 shrink-0 text-right text-xs font-bold text-fg">{d.n}{sufijo || ''}</span>
        </div>
      ))}
    </div>
  );
}

// Columnas verticales (24 horas del día).
function Columnas({ data }) {
  const items = data || [];
  const max = Math.max(1, ...items.map((d) => d.n));
  return (
    <div className="flex h-28 items-end gap-[2px]">
      {items.map((d, i) => (
        <div key={i} className="flex-1 rounded-t bg-gradient-brand transition-all" title={`${d.label}: ${d.n}`} style={{ height: `${Math.max(2, (d.n / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, color }) {
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-muted">
        <Icon size={16} style={{ color }} /> <span className="text-xs font-semibold">{label}</span>
      </div>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-fg">{value}</p>
      {sub != null && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

// ¿Pantalla de 640 px o más? (lo mismo que `sm:` de Tailwind)
const ANCHA = '(min-width: 640px)';
const suscribirAncho = (avisar) => { const m = window.matchMedia(ANCHA); m.addEventListener('change', avisar); return () => m.removeEventListener('change', avisar); };
const useAncha = () => useSyncExternalStore(suscribirAncho, () => window.matchMedia(ANCHA).matches, () => true);

// 2.9.5: en el móvil cada gráfica sale recogida (la página medía 6.000 px): se abre al tocar su título o desde
// «En esta sección». En pantallas anchas, siempre abierta y con su título normal.
function Seccion({ icon: Icon, titulo, children, right }) {
  const ancha = useAncha();
  const [abierta, setAbierta] = useState(false);
  const abrir = useCallback(() => setAbierta(true), []);
  const vista = ancha || abierta;
  return (
    <div className={card}>
      {/* CAL-0056: cada gráfica sale en «En esta sección» */}
      <EnVistazo titulo={typeof titulo === 'string' ? titulo : ''} icono={Icon} resumen={null} abrir={abrir} />
      <div className={`flex items-center justify-between gap-3 ${vista ? 'mb-4' : ''}`}>
        {ancha ? (
          <h3 className="flex items-center gap-2 font-bold text-fg"><Icon size={18} className="text-brand" /> {titulo}</h3>
        ) : (
          <h3 className="min-w-0 flex-1 font-bold text-fg">
            <button type="button" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} data-sin-gesto className="flex w-full items-center gap-2 text-left">
              <Icon size={18} className="shrink-0 text-brand" /> <span className="min-w-0 flex-1">{titulo}</span>
              <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${abierta ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          </h3>
        )}
        {vista && right}
      </div>
      {vista && children}
    </div>
  );
}

const ICONO_INSIGHT = { ok: CheckCircle2, warn: AlertTriangle, tip: Lightbulb };
const COLOR_INSIGHT = { ok: 'var(--success)', warn: 'var(--warning)', tip: 'var(--accent-color)' };

// Una métrica del embudo (porcentaje grande con su etiqueta).
function MetricaEmbudo({ label, value, sufijo }) {
  return (
    <div className="rounded-2xl border border-line bg-bg p-3 text-center">
      <p className="text-[11px] font-semibold text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-fg">{value == null ? '—' : `${value}${sufijo || ''}`}</p>
    </div>
  );
}

// Tarjeta de una variante del Test A/B (con distintivo si es la ganadora).
function VarianteEmbudo({ v, esGanadora, t }) {
  return (
    <div className={`rounded-3xl border p-4 ${esGanadora ? 'border-brand bg-brand/5' : 'border-line bg-card'}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 font-bold text-fg">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-brand text-xs font-extrabold text-on-brand">{v.clave}</span>
          {v.nombre}
        </h4>
        {esGanadora && (
          <span className="flex items-center gap-1 rounded-full bg-gradient-brand px-2.5 py-1 text-[11px] font-bold text-on-brand">
            <Trophy size={12} /> {t('dashboard.analitica_v.embudoWinner')}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MetricaEmbudo label={t('dashboard.analitica_v.embudoNuevos')} value={v.asignados} />
        <MetricaEmbudo label={t('dashboard.analitica_v.embudoVerif')} value={v.tasaVerificacion} sufijo="%" />
        <MetricaEmbudo label={t('dashboard.analitica_v.embudoPart')} value={v.tasaParticipacion} sufijo="%" />
        <MetricaEmbudo label={t('dashboard.analitica_v.embudoRet')} value={v.tasaRetencion} sufijo="%" />
      </div>
      <p className="mt-2 text-center text-[11px] text-muted">{t('dashboard.analitica_v.embudoSample', { n: v.maduros })}</p>
    </div>
  );
}

// Cifra clave con su comparativa frente a los mismos días de antes («↑ 12 % frente a los 30 días anteriores»).
// `antes` null = no hay con qué comparar (los mensajes solo se guardan 90 días).
function CifraClave({ emoji, label, valor, antes, dias, signo }) {
  const { t } = useTranslation();
  let chip = null;
  if (antes != null && valor != null) {
    const dif = valor - antes;
    const pct = antes !== 0 ? Math.round((dif / Math.abs(antes)) * 100) : null;
    const tono = dif > 0 ? 'bg-success/15 text-success' : dif < 0 ? 'bg-danger/15 text-danger' : 'bg-elevated text-muted';
    const txt = dif === 0 ? t('dashboard.analitica_v.cmpIgual')
      : `${dif > 0 ? '↑' : '↓'} ${pct != null ? `${Math.abs(pct)} %` : Math.abs(dif)}`;
    chip = <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tono}`}>{txt}</span>;
  }
  const mostrar = valor == null ? '—' : (signo && valor > 0 ? `+${valor}` : valor);
  return (
    <div className="rounded-3xl border border-line bg-card p-5 shadow-soft">
      <p className="flex items-center gap-2 text-sm font-semibold text-muted"><span aria-hidden="true">{emoji}</span> {label}</p>
      <p className="mt-1 text-4xl font-extrabold tracking-tight text-fg">{mostrar}</p>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        {chip}
        <span>{antes != null ? t('dashboard.analitica_v.cmpVs', { dias, n: signo && antes > 0 ? `+${antes}` : antes }) : t('dashboard.analitica_v.cmpSin')}</span>
      </p>
    </div>
  );
}

export default function AnaliticaView({ dash }) {
  const { t, i18n } = useTranslation();
  const { analitica, setActiveTab, cargarAnalitica, informeIA } = dash;
  const [dias, setDias] = useState(30);
  const [informe, setInforme] = useState('');
  const [informeCargando, setInformeCargando] = useState(false);
  const [informeError, setInformeError] = useState('');
  const generarInforme = async () => {
    setInformeError(''); setInformeCargando(true);
    const r = await informeIA(dias);
    setInformeCargando(false);
    if (r.error) { setInformeError(r.error); return; }
    setInforme(r.texto);
  };

  if (!analitica) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;

  // Candado para Free.
  if (!analitica.esPro) {
    return (
      <div className="relative">
        <div className="pointer-events-none select-none opacity-40 blur-[3px]">
          <div className="grid gap-4 sm:grid-cols-4">{[1, 2, 3, 4].map((i) => <div key={i} className={card}><div className="h-16" /></div>)}</div>
          <div className={`${card} mt-4`}><div className="h-44" /></div>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-brand text-on-brand"><Lock size={26} /></span>
          <h3 className="text-lg font-bold text-fg">{t('dashboard.analitica_v.lockedTitle')}</h3>
          <p className="max-w-md text-sm text-muted">{t('dashboard.analitica_v.lockedDesc')}</p>
          <button type="button" onClick={() => setActiveTab('cuenta-plan')} className="mt-1 flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-transform hover:scale-[1.02]">
            <Crown size={16} /> {t('dashboard.analitica_v.lockedCta')}
          </button>
        </div>
      </div>
    );
  }

  const a = analitica;
  const r = a.resumen || {};
  const sv = a.servidor || {};
  const v = (n) => (n == null ? '—' : n);
  const cambiarDias = (d) => { setDias(d); cargarAnalitica(d); };
  // 2.9.0: el periodo elegido, día a día, para abrirlo en Excel.
  const exportar = () => {
    const dia = (s) => Object.fromEntries((s || []).map((p) => [p.fecha, p]));
    const m = dia(a.comunidad?.serieMiembros); const c = dia(a.comunidad?.serie); const ac = dia(a.actividad?.serie);
    const sa = dia(a.salud?.serie); const mo = dia(a.moderacion?.serie); const tk = dia(a.tickets?.serie);
    const fechas = (a.comunidad?.serie || a.actividad?.serie || []).map((p) => p.fecha);
    const k = (x) => t(`dashboard.analitica_v.csv.${x}`);
    descargarCsv(`analitica-${a.dias}d`, [
      [k('fecha'), k('miembros'), k('entradas'), k('salidas'), k('mensajes'), k('borrados'), k('editados'), k('sanciones'), k('ticketsCreados'), k('ticketsCerrados')],
      ...fechas.map((f) => [f, m[f]?.miembros ?? '', c[f]?.entradas ?? 0, c[f]?.salidas ?? 0, ac[f]?.n ?? 0, sa[f]?.borrados ?? 0, sa[f]?.editados ?? 0, mo[f]?.n ?? 0, tk[f]?.creados ?? 0, tk[f]?.cerrados ?? 0]),
    ]);
  };

  return (
    <div className="space-y-5">
      {/* Cabecera + selector de periodo */}
      <div data-help="analitica-periodo" className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t('dashboard.analitica_v.intro', { dias: a.dias })}</p>
        <div className="flex items-center gap-2">
          {a.iaActiva && (
            <button type="button" onClick={generarInforme} disabled={informeCargando}
              className="flex items-center gap-1.5 rounded-2xl bg-gradient-brand px-4 py-2 text-xs font-bold text-on-brand shadow-soft transition-transform hover:scale-[1.02] disabled:opacity-50">
              {informeCargando ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {t('dashboard.analitica_v.aiReport')}
            </button>
          )}
          <button type="button" onClick={exportar} title={t('dashboard.analitica_v.exportarAyuda')}
            className="flex items-center gap-1.5 rounded-2xl border border-line bg-elevated px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-brand">
            <Download size={14} /> {t('dashboard.analitica_v.exportar')}
          </button>
          <div className="flex items-center gap-1 rounded-2xl border border-line bg-elevated p-1">
            {[7, 30, 90].map((d) => (
              <button key={d} type="button" onClick={() => cambiarDias(d)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${dias === d ? 'bg-gradient-brand text-on-brand' : 'text-muted hover:text-fg'}`}>
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {informeError && <p className="text-sm font-semibold text-danger">{informeError}</p>}
      {informe && (
        <div className={`${card} border-brand/40`}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-bold text-brand"><Sparkles size={18} /> {t('dashboard.analitica_v.aiReportTitle')}</h3>
            <button type="button" onClick={() => setInforme('')} className="text-muted transition-opacity hover:opacity-70" aria-label={t('dashboard.comun.cerrar')}><X size={16} /></button>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{informe}</p>
        </div>
      )}

      {/* Las 3 cifras que importan, comparadas con el periodo anterior */}
      <div data-help="analitica-clave">
        <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">{t('dashboard.analitica_v.claveTitulo')}</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <CifraClave emoji="👋" label={t('dashboard.analitica_v.claveEntradas')} valor={r.entradas} antes={r.anterior?.entradas} dias={a.dias} />
          <CifraClave emoji="📈" label={t('dashboard.analitica_v.claveNeto')} valor={r.crecimientoNeto} antes={r.anterior?.crecimientoNeto} dias={a.dias} signo />
          <CifraClave emoji="💬" label={t('dashboard.analitica_v.claveMensajes')} valor={r.mensajes} antes={r.anterior?.mensajes} dias={a.dias} />
        </div>
      </div>

      {/* KPIs */}
      <div>
      <h3 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-muted">{t('dashboard.analitica_v.masCifras')}</h3>
      <div data-help="analitica-kpis" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label={t('dashboard.analitica_v.members')} value={v(r.miembros)} sub={sv.boosts != null ? t('dashboard.analitica_v.boosts', { n: sv.boosts }) : null} color="var(--accent-color)" />
        <Stat icon={MessageSquare} label={t('dashboard.analitica_v.activos')} value={v(r.activos)} sub={r.pctActivos != null ? t('dashboard.analitica_v.activePct', { pct: r.pctActivos }) : null} color="#8ab4ff" />
        <Stat icon={Star} label={t('dashboard.analitica_v.csat')} value={r.csat != null ? `${r.csat}★` : '—'} sub={t('dashboard.analitica_v.ticketsN', { n: r.ticketsTotales || 0 })} color="#f59e0b" />
        <Stat icon={Gauge} label={t('dashboard.analitica_v.msgsPerActive')} value={v(r.mensajesPorActivo)} color="var(--accent-color)" />
        <Stat icon={Mic} label={t('dashboard.analitica_v.voiceActive')} value={v(r.vozActivos)} color="#a78bfa" />
      </div>
      </div>

      {/* Insights de crecimiento */}
      <Seccion icon={Lightbulb} titulo={t('dashboard.analitica_v.insightsTitle')}>
        <div className="grid gap-3 md:grid-cols-2">
          {(a.insights || []).map((ins, i) => {
            const Icon = ICONO_INSIGHT[ins.tipo] || Lightbulb;
            const color = COLOR_INSIGHT[ins.tipo] || 'var(--accent-color)';
            return (
              <div key={i} className="flex gap-3 rounded-2xl border border-line bg-bg p-3.5" style={{ borderLeft: `4px solid ${color}` }}>
                <Icon size={18} className="mt-0.5 shrink-0" style={{ color }} />
                <div>
                  <p className="text-sm font-bold text-fg">{ins.titulo}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{ins.texto}</p>
                </div>
              </div>
            );
          })}
        </div>
      </Seccion>

      {/* Crecimiento de miembros (histórico real) */}
      <Seccion icon={TrendingUp} titulo={t('dashboard.analitica_v.memberTrend')}>
        {a.comunidad.hayMiembros
          ? <LineaChart serie={a.comunidad.serieMiembros} lineas={[{ key: 'miembros', color: 'var(--accent-color)' }]} ajustada />
          : <p className="py-6 text-center text-sm italic text-muted">{t('dashboard.analitica_v.memberTrendNote')}</p>}
      </Seccion>

      {/* Comunidad */}
      <Seccion icon={UserPlus} titulo={t('dashboard.analitica_v.secCommunity')}
        right={<div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-2.5 w-4 rounded-full" style={{ background: 'var(--success)' }} /> {t('dashboard.analitica_v.joins')} ({a.comunidad.totalEntradas})</span>
          <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-2.5 w-4 rounded-full" style={{ background: 'var(--danger)' }} /> {t('dashboard.analitica_v.leaves')} ({a.comunidad.totalSalidas})</span>
        </div>}>
        <LineaChart serie={a.comunidad.serie} lineas={[{ key: 'entradas', color: 'var(--success)' }, { key: 'salidas', color: 'var(--danger)', dash: '4 3' }]} />
      </Seccion>

      {/* Embudo de bienvenida · Test A/B de retención */}
      {a.embudo && (
        <Seccion icon={FlaskConical} titulo={t('dashboard.analitica_v.secEmbudo')}
          right={a.embudo.ganadora && (
            <span className={`text-xs font-semibold ${a.embudo.confianza === 'alta' ? 'text-success' : 'text-muted'}`}>
              {a.embudo.confianza === 'alta' ? t('dashboard.analitica_v.embudoConfHigh') : t('dashboard.analitica_v.embudoConfLow')}
            </span>
          )}>
          {!a.embudo.activo && !a.embudo.hayDatos ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted">{t('dashboard.analitica_v.embudoOff')}</p>
              <button type="button" onClick={() => setActiveTab('seg-verificacion')}
                className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-4 py-2 text-xs font-bold text-on-brand shadow-soft transition-transform hover:scale-[1.02]">
                <FlaskConical size={14} /> {t('dashboard.analitica_v.embudoConfig')}
              </button>
            </div>
          ) : !a.embudo.hayDatos ? (
            <p className="py-4 text-center text-sm italic text-muted">{t('dashboard.analitica_v.embudoEmpty')}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <VarianteEmbudo v={a.embudo.variantes.A} esGanadora={a.embudo.ganadora === 'A'} t={t} />
              <VarianteEmbudo v={a.embudo.variantes.B} esGanadora={a.embudo.ganadora === 'B'} t={t} />
            </div>
          )}
        </Seccion>
      )}

      {/* Actividad */}
      <div data-help="analitica-graficas" className="grid gap-4 lg:grid-cols-2">
        <Seccion icon={Activity} titulo={t('dashboard.analitica_v.msgsPerDay')}>
          <LineaChart serie={a.actividad.serie} lineas={[{ key: 'n', color: 'var(--accent-color)' }]} />
        </Seccion>
        <Seccion icon={Clock} titulo={t('dashboard.analitica_v.byHour')} right={<span className="text-xs text-muted">{t('dashboard.analitica_v.peak')}: {a.actividad.horaPico}</span>}>
          <Columnas data={a.actividad.porHora} />
          <div className="mt-1 flex justify-between text-[10px] text-muted"><span>0h</span><span>12h</span><span>23h</span></div>
        </Seccion>
        <Seccion icon={BarChart3} titulo={t('dashboard.analitica_v.topChannels')}>
          <Barras data={a.actividad.topCanales} />
        </Seccion>
        <Seccion icon={Users} titulo={t('dashboard.analitica_v.topUsers')}>
          <Barras data={a.actividad.topUsuarios} />
        </Seccion>
      </div>

      {/* Salud del chat */}
      <Seccion icon={Trash2} titulo={t('dashboard.analitica_v.secHealth')}
        right={<div className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-2.5 w-4 rounded-full" style={{ background: 'var(--danger)' }} /> {t('dashboard.analitica_v.deleted')} ({a.salud.totalBorrados})</span>
          <span className="flex items-center gap-1.5 text-muted"><span className="inline-block h-2.5 w-4 rounded-full" style={{ background: 'var(--warning)' }} /> {t('dashboard.analitica_v.edited')} ({a.salud.totalEditados})</span>
        </div>}>
        <LineaChart serie={a.salud.serie} lineas={[{ key: 'borrados', color: 'var(--danger)' }, { key: 'editados', color: 'var(--warning)', dash: '4 3' }]} />
      </Seccion>

      {/* Niveles */}
      <Seccion icon={TrendingUp} titulo={t('dashboard.analitica_v.secLevels')}
        right={<span className="text-xs text-muted">{t('dashboard.analitica_v.withXp', { n: a.niveles.conXp })} · {t('dashboard.analitica_v.avgLevel', { n: a.niveles.nivelMedio })}</span>}>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.analitica_v.levelDist')}</p>
            <Barras data={a.niveles.distribucion} />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.analitica_v.topLevels')}</p>
            <div className="flex flex-col gap-2">
              {(a.niveles.top || []).length === 0 && <p className="text-sm italic text-muted">—</p>}
              {(a.niveles.top || []).map((u, i) => (
                <div key={i} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2">
                  <span className="truncate text-xs font-semibold text-fg">{i + 1}. {u.nombre}</span>
                  <span className="shrink-0 text-xs text-muted">{t('dashboard.analitica_v.lvl')} {u.nivel} · {Number(u.xp || 0).toLocaleString(i18n.language)} XP</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Seccion>

      {/* Moderación */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Seccion icon={Shield} titulo={t('dashboard.analitica_v.secMod')} right={<span className="text-xs text-muted">{t('dashboard.analitica_v.total')}: {a.moderacion.total}</span>}>
            <LineaChart serie={a.moderacion.serie} lineas={[{ key: 'n', color: 'var(--warning)' }]} />
          </Seccion>
        </div>
        <Seccion icon={Shield} titulo={t('dashboard.analitica_v.byType')}>
          <Barras data={(a.moderacion.porTipo || []).map((x) => ({ ...x, nombre: t(`dashboard.ficha.accion.${x.nombre}`, { defaultValue: x.nombre === 'otro' ? t('dashboard.analitica_v.otroTipo') : x.nombre }) }))} />
          {(a.moderacion.topSancionados || []).length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.analitica_v.topSanctioned')}</p>
              <Barras data={a.moderacion.topSancionados} />
            </div>
          )}
          <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs text-muted">
            <p>🤖 {t('dashboard.analitica_v.automod')}: <b className="text-fg">{a.moderacion.automod}</b></p>
            <p className="flex items-center gap-1.5"><Flag size={13} /> {t('dashboard.analitica_v.reportsPending')}: <b className="text-fg">{a.moderacion.reportesPendientes}</b></p>
          </div>
        </Seccion>
      </div>

      {/* Rendimiento del equipo */}
      <Seccion icon={UserCog} titulo={t('dashboard.analitica_v.secTeam')}>
        {(a.equipo.agentes || []).length === 0 ? (
          <p className="py-4 text-center text-sm italic text-muted">{t('dashboard.analitica_v.noTeam')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="pb-2 font-semibold">{t('dashboard.analitica_v.agent')}</th>
                  <th className="pb-2 text-right font-semibold">{t('dashboard.analitica_v.handled')}</th>
                  <th className="pb-2 text-right font-semibold">{t('dashboard.analitica_v.agentClose')}</th>
                  <th className="pb-2 text-right font-semibold">{t('dashboard.analitica_v.agentCsat')}</th>
                </tr>
              </thead>
              <tbody>
                {a.equipo.agentes.map((ag, i) => (
                  <tr key={i} className="border-b border-line/50">
                    <td className="py-2 font-semibold text-fg">{ag.nombre}</td>
                    <td className="py-2 text-right text-fg">{ag.tickets}</td>
                    <td className="py-2 text-right text-muted">{ag.cierreMedioH != null ? `${ag.cierreMedioH}h` : '—'}</td>
                    <td className="py-2 text-right text-muted">{ag.csat != null ? `${ag.csat}★` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Seccion>

      {/* Tickets */}
      <Seccion icon={Ticket} titulo={t('dashboard.analitica_v.secTickets')}
        right={<span className="text-xs text-muted">
          {t('dashboard.analitica_v.open')}: {a.tickets.totales.abiertos} · {t('dashboard.analitica_v.closed')}: {a.tickets.totales.cerrados}
          {a.tickets.totales.tiempoMedioCierreH != null && ` · ${t('dashboard.analitica_v.avgClose', { h: a.tickets.totales.tiempoMedioCierreH })}`}
        </span>}>
        <LineaChart serie={a.tickets.serie} lineas={[{ key: 'creados', color: 'var(--accent-color)' }, { key: 'cerrados', color: 'var(--success)', dash: '4 3' }]} />
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.analitica_v.byUrgency')}</p>
            <Barras data={(a.tickets.urgencias || []).map((u) => ({ ...u, nombre: nombrePrioridad(t, u.nombre) }))} />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.analitica_v.topReasons')}</p>
            <Barras data={a.tickets.topMotivos} />
          </div>
        </div>
      </Seccion>
    </div>
  );
}
