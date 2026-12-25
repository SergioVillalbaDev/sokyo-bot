// Comunidad · Sugerencias — buzón de ideas de los miembros con votos y gestión de estado.
import {useState } from 'react';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import { useTranslation } from 'react-i18next';
import { ThumbsUp, ThumbsDown, Trash2, Info, Check, X, Clock, Eye, CheckSquare, Square, Loader2 } from 'lucide-react';
import { useAutoguardado } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { OpcionCrear } from '../CrearAlVuelo';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import VistaDiscord from '../VistaDiscord';
import VentanaDiscord from '../VentanaDiscord';
import Plegable from '../Plegable';
import EditorMensajePanel from '../EditorMensajePanel';
import { PANEL_VACIO, panelDesde } from '../../../lib/panelMensaje';
import EnVistazo from '../EnVistazo';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';

const ESTADO_CONFIG = {
  pendiente:  { color: 'text-muted bg-elevated', Icon: Clock },
  revision:   { color: 'text-warning bg-warning/10', Icon: Eye },
  aceptada:   { color: 'text-success bg-success/10', Icon: Check },
  rechazada:  { color: 'text-danger bg-danger/10', Icon: X },
};

const ESTADOS = Object.keys(ESTADO_CONFIG);

export default function SugerenciasView({ dash }) {
  const { t } = useTranslation();
  const { canales, configServidor, sugerencias = [], actualizarSugerencia, eliminarSugerencia, guardarConfigSugerencias } = dash;

  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [busqueda, setBusqueda] = useState(''); // 2.8.2
  const [canalSugs, setCanalSugs] = useState('');
  const [modo, setModo] = useState('mensaje');
  const [plantilla, setPlantilla] = useState('');
  const [minLong, setMinLong] = useState(0);
  // Cómo es el mensaje con el botón «Nueva sugerencia» (modo formulario, 1.9.14)
  const [panel, setPanel] = useState(PANEL_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [guardadoOk, setGuardadoOk] = useState(false);

  useDesdeServidor(configServidor, () => {
    if (configServidor?.canalSugerencias) setCanalSugs(configServidor.canalSugerencias);
    if (configServidor?.sugerenciasModo) setModo(configServidor.sugerenciasModo);
    if (configServidor?.sugerenciasPlantilla) setPlantilla(configServidor.sugerenciasPlantilla);
    if (configServidor?.sugerenciasMinLong != null) setMinLong(configServidor.sugerenciasMinLong);
    if (configServidor) setPanel(panelDesde(configServidor.sugerenciasPanel));
  });

  const sugsOrdenadas = [...sugerencias].sort(
    (a, b) => (b.votos_pos - b.votos_neg) - (a.votos_pos - a.votos_neg),
  );
  const filtradas = (filtroEstado === 'todos'
    ? sugsOrdenadas
    : sugsOrdenadas.filter((s) => s.estado === filtroEstado)).filter((s) => coincide(busqueda, s.texto, s.autor, s.respuesta));

  const guardar = async () => {
    setGuardando(true);
    const ok = await guardarConfigSugerencias({
      canalSugerencias: canalSugs,
      sugerenciasModo: modo,
      sugerenciasPlantilla: plantilla,
      sugerenciasMinLong: Number(minLong) || 0,
      panel,
    });
    setGuardadoOk(!!ok);
    setGuardando(false);
    if (ok) setTimeout(() => setGuardadoOk(false), 2500);
    return ok; // el autoguardado reintenta si falla
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado([canalSugs, modo, plantilla, minLong, panel], guardar, {
    listo: !!configServidor, borrador: 'sugerencias',
    restaurar: ([c, m, p, n, pn = PANEL_VACIO]) => { setCanalSugs(c); setModo(m); setPlantilla(p); setMinLong(n); setPanel(panelDesde(pn)); },
  });

  const cambiarEstado = (id, nuevoEstado) => actualizarSugerencia(id, { estado: nuevoEstado });
  // 2.8.3: elegir varias y cambiarles el estado de una vez.
  const [marcando, setMarcando] = useState(false);
  const [marcadas, setMarcadas] = useState(() => new Set());
  const [enLote, setEnLote] = useState(false);
  const [avisoLote, setAvisoLote] = useState('');
  const alternarMarcada = (id) => setMarcadas((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const salirDeMarcar = () => { setMarcando(false); setMarcadas(new Set()); };
  const visiblesMarcadas = filtradas.filter((s) => marcadas.has(s._id));
  const todasMarcadas = filtradas.length > 0 && visiblesMarcadas.length === filtradas.length;
  const cambiarEstadoVarias = async (est) => {
    const ids = visiblesMarcadas.filter((s) => s.estado !== est).map((s) => s._id);
    setEnLote(true); setAvisoLote('');
    let fallos = 0;
    for (const id of ids) { if (!(await actualizarSugerencia(id, { estado: est }, { recargar: false }))) fallos += 1; }
    await dash.cargarSugerencias?.();
    setEnLote(false); salirDeMarcar();
    setAvisoLote(fallos ? t('dashboard.sugerencias_v.loteFallos', { count: fallos }) : t('dashboard.sugerencias_v.loteHecho', { count: ids.length, estado: t(`dashboard.sugerencias_v.estados.${est}`) }));
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.sugerencias_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.sugerencias_v.note')}</p>
      </div>

      {/* Config canal */}
      <div data-help="sugerencias-config" className={card}>
        {/* CAL-0056: cada tarjeta sale en «En esta sección» */}
        <EnVistazo titulo={t('dashboard.sugerencias_v.config')} emoji="⚙️" />
        <h3 className="mb-3 font-bold text-fg">{t('dashboard.sugerencias_v.config')}</h3>
        <p className="mb-3 text-xs text-muted">{t('dashboard.sugerencias_v.configNote')}</p>
        <select value={canalSugs} onChange={(e) => setCanalSugs(e.target.value)} className={`${input} mb-3`}>
          <option value="">{t('dashboard.sugerencias_v.channelPh')}</option>
          {canales.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          <OpcionCrear tipo="canal" />
        </select>

        {/* Modo de envío */}
        <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sugerencias_v.howSent')}</span>
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => setModo('mensaje')}
            className={`rounded-2xl border p-3 text-left transition-colors ${modo === 'mensaje' ? 'border-brand bg-brand/10' : 'border-line hover:border-brand/50'}`}>
            <p className="text-sm font-semibold text-fg">{t('dashboard.sugerencias_v.modeMessage')}</p>
            <p className="mt-0.5 text-xs text-muted">{t('dashboard.sugerencias_v.modeMessageDesc')}</p>
          </button>
          <button type="button" onClick={() => setModo('formulario')}
            className={`rounded-2xl border p-3 text-left transition-colors ${modo === 'formulario' ? 'border-brand bg-brand/10' : 'border-line hover:border-brand/50'}`}>
            <p className="text-sm font-semibold text-fg">{t('dashboard.sugerencias_v.modeForm')}</p>
            <p className="mt-0.5 text-xs text-muted">{t('dashboard.sugerencias_v.modeFormDesc')}</p>
          </button>
        </div>

        {/* 2.5.3: el mensaje con botón solo existe en «Solo formulario»; que se sepa dónde se personaliza */}
        {modo === 'mensaje' && (
          <p className="mb-3 rounded-xl border border-line bg-elevated/60 px-3 py-2 text-xs text-muted">
            {t('dashboard.sugerencias_v.modeMessageHint')}{' '}
            <button type="button" onClick={() => setModo('formulario')} className="font-semibold text-brand hover:underline">{t('dashboard.sugerencias_v.modeMessageHintCta')}</button>
          </p>
        )}

        {modo === 'formulario' && (
          <label className="mb-3 block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sugerencias_v.formTemplate')}</span>
            <textarea value={plantilla} onChange={(e) => setPlantilla(e.target.value)} rows={3} maxLength={1000}
              className={`${input} resize-none`} placeholder={'Example:\nWhat you propose: \nWhy it would help: '} />
            <span className="mt-1 block text-xs text-muted">{t('dashboard.sugerencias_v.formTemplateNote')}</span>
          </label>
        )}

        <label className="mb-3 block">
          <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.sugerencias_v.minLength')}</span>
          <input type="number" min={0} max={500} value={minLong} onChange={(e) => setMinLong(e.target.value)} className={input} placeholder={t('dashboard.sugerencias_v.minLengthPh')} />
        </label>

        <button
          type="button"
          onClick={guardar}
          disabled={guardando}
          className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-4 py-2 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {guardando ? '...' : t('dashboard.sugerencias_v.save')}
        </button>
        <EstadoAutoguardado estado={autoguardado} />
        {guardadoOk && <p className="mt-2 text-xs font-semibold text-success">{t('dashboard.sugerencias_v.savedOk')}</p>}
      </div>

      {/* El mensaje con el botón «Nueva sugerencia» (solo en modo formulario; utils/comunidad.js: contenidoPanelSugerencias) */}
      {modo === 'formulario' && (
        <Plegable id="sugerencias-panelmsg" emoji="🖌️" titulo={t('dashboard.panelMsg.titulo')} sub={t('dashboard.panelMsg.plegableSub')}
          resumen={configServidor?.sugerenciasPanel?.pendiente ? t('dashboard.panelMsg.resPendiente') : configServidor?.sugerenciasPanel?.mensajeId ? t('dashboard.panelMsg.resPublicado') : t('dashboard.panelMsg.resSinPublicar')}
          estado={configServidor?.sugerenciasPanel?.pendiente ? 'aviso' : configServidor?.sugerenciasPanel?.mensajeId ? 'on' : 'off'}>
        <EditorMensajePanel dash={dash} tipo="sugerencias" valor={panel} onCambio={(parche) => setPanel((pn) => ({ ...pn, ...parche }))}
          publicado={configServidor?.sugerenciasModo === 'formulario' && configServidor?.sugerenciasPanel?.mensajeId ? { canalId: configServidor.canalSugerencias, mensajeId: configServidor.sugerenciasPanel.mensajeId } : null}
          pendiente={!!configServidor?.sugerenciasPanel?.pendiente} />
        </Plegable>
      )}

      {/* Cómo lo ve la gente en Discord (utils/comunidad.js: abrirModalSugerencia, construirEmbedSugerencia) */}
      <div data-help="sugerencias-previa" className={card}>
        <EnVistazo titulo={t('dashboard.sugerencias_v.prevTitle')} icono={Eye} />
        <h3 className="font-bold text-fg">{t('dashboard.sugerencias_v.prevTitle')}</h3>
        <p className="mb-3 mt-0.5 text-xs text-muted">{t('dashboard.sugerencias_v.prevHint')}</p>
        <div className="space-y-4">
          {modo === 'formulario' && (
            <>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.sugerencias_v.prevStepWindow')}</p>
                <VentanaDiscord titulo={t('dashboard.sugerencias_v.prevModalTitle')} campos={[{ etiqueta: t('dashboard.sugerencias_v.prevField'), valor: plantilla.slice(0, 1000), parrafo: true, obligatorio: true }]} />
              </div>
            </>
          )}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted">{t('dashboard.sugerencias_v.prevStepPost')}</p>
            <VistaDiscord
              embed={{
                autor: t('dashboard.sugerencias_v.prevAuthor'), color: configServidor?.colorEmbed || '#5865F2',
                descripcion: modo === 'formulario' && plantilla ? plantilla.slice(0, 1000) : t('dashboard.sugerencias_v.prevSample'),
                campos: [{ nombre: t('dashboard.sugerencias_v.prevVotes'), valor: t('dashboard.sugerencias_v.prevVotesVal'), inline: true }, { nombre: t('dashboard.sugerencias_v.prevStatus'), valor: t('dashboard.sugerencias_v.prevPending'), inline: true }],
              }}
              botones={[{ texto: '👍', estilo: 'verde' }, { texto: '👎', estilo: 'rojo' }]} />
          </div>
        </div>
      </div>

      {/* Filtros de estado y buscador (2.8.2) */}
      {(sugerencias.length > 3 || busqueda) && <CajaBusqueda valor={busqueda} onCambio={setBusqueda} texto={t('dashboard.sugerencias_v.buscar')} className="sm:max-w-md" />}
      <div className="flex flex-wrap gap-2">
        {['todos', ...ESTADOS].map((est) => (
          <button
            key={est}
            type="button"
            onClick={() => setFiltroEstado(est)}
            className={`rounded-2xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              filtroEstado === est
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-line bg-card text-muted hover:border-brand/50 hover:text-fg'
            }`}
          >
            {t(`dashboard.sugerencias_v.estados.${est}`)}
            {est !== 'todos' && (
              <span className="ml-1.5 opacity-60">
                ({sugerencias.filter((s) => s.estado === est).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Lista */}
      <div data-help="sugerencias-lista" className={card}>
        <EnVistazo titulo={t('dashboard.sugerencias_v.list')} icono={ThumbsUp} />
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-fg">
            {t('dashboard.sugerencias_v.list')}
            <span className="ml-2 text-sm font-normal text-muted">({filtradas.length})</span>
          </h3>
          {filtradas.length > 1 && (marcando ? (
            <button type="button" onClick={salirDeMarcar} disabled={enLote} className="sk-foco rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fg hover:border-brand">{t('dashboard.sugerencias_v.loteCancelar')}</button>
          ) : (
            <button type="button" onClick={() => { setMarcando(true); setAvisoLote(''); }} className="sk-foco flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fg hover:border-brand">
              <CheckSquare size={13} /> {t('dashboard.sugerencias_v.loteElegir')}
            </button>
          ))}
        </div>
        {avisoLote && <p role="status" className="mb-3 rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-semibold text-fg">{avisoLote}</p>}
        {marcando && (
          <div data-pegado-movil className="sk-flotante sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2.5">
            <button type="button" onClick={() => setMarcadas(todasMarcadas ? new Set() : new Set(filtradas.map((s) => s._id)))} className="sk-foco rounded-lg px-2 py-1.5 text-xs font-semibold text-brand">
              {t(todasMarcadas ? 'dashboard.sugerencias_v.loteNinguna' : 'dashboard.sugerencias_v.loteTodas')}
            </button>
            <span className="text-xs text-muted">{t('dashboard.sugerencias_v.loteN', { count: visiblesMarcadas.length })}</span>
            <div className="ml-auto flex flex-wrap gap-1.5">
              {enLote && <Loader2 size={16} className="animate-spin self-center text-muted" />}
              {ESTADOS.map((est) => (
                <button key={est} type="button" disabled={!visiblesMarcadas.length || enLote} onClick={() => cambiarEstadoVarias(est)}
                  className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-brand hover:text-brand disabled:opacity-40">
                  → {t(`dashboard.sugerencias_v.estados.${est}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        {filtradas.length === 0 ? (
          <p className="py-6 text-center text-sm italic text-muted">{t('dashboard.sugerencias_v.empty')}</p>
        ) : (
          <div className="space-y-3">
            {filtradas.map((s) => {
              const neto = (s.votos_pos || 0) - (s.votos_neg || 0);
              const estadoCfg = ESTADO_CONFIG[s.estado] || ESTADO_CONFIG.pendiente;
              const { Icon: EstadoIcon, color } = estadoCfg;
              return (
                <div key={s._id} className={`rounded-2xl border bg-bg p-4 ${marcando && marcadas.has(s._id) ? 'border-brand ring-2 ring-brand/20' : 'border-line'}`}>
                  <div className="flex items-start gap-4">
                    {marcando && (
                      <button type="button" onClick={() => alternarMarcada(s._id)} aria-pressed={marcadas.has(s._id)} aria-label={t('dashboard.sugerencias_v.loteMarcar')}
                        className="sk-foco -m-1 shrink-0 p-1 text-brand">
                        {marcadas.has(s._id) ? <CheckSquare size={20} /> : <Square size={20} className="text-muted" />}
                      </button>
                    )}
                    {/* Puntuación neta */}
                    <div className="flex shrink-0 flex-col items-center gap-0.5 pt-0.5" style={{ minWidth: 36 }}>
                      <ThumbsUp size={13} className="text-success" />
                      <span className={`text-base font-bold leading-tight ${neto >= 0 ? 'text-success' : 'text-danger'}`}>
                        {neto >= 0 ? '+' : ''}{neto}
                      </span>
                      <ThumbsDown size={13} className="text-danger" />
                    </div>

                    {/* Contenido */}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-fg">{s.texto}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>
                          <EstadoIcon size={10} /> {t(`dashboard.sugerencias_v.estados.${s.estado}`)}
                        </span>
                        <span className="text-xs text-muted">
                          👍 {s.votos_pos || 0} · 👎 {s.votos_neg || 0}
                        </span>
                        {s.autor && <span className="text-xs text-muted">@{s.autor}</span>}
                      </div>

                      {/* Botones de acción */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {ESTADOS.filter((e) => e !== s.estado).map((est) => (
                          <button
                            key={est}
                            type="button"
                            onClick={() => cambiarEstado(s._id, est)}
                            className="rounded-lg border border-line px-2 py-1 text-xs text-muted transition-colors hover:border-brand hover:text-brand"
                          >
                            → {t(`dashboard.sugerencias_v.estados.${est}`)}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => eliminarSugerencia(s._id)}
                          aria-label={t('dashboard.sugerencias_v.borrar')} title={t('dashboard.sugerencias_v.borrar')}
                          className="ml-auto rounded-lg border border-line px-2 py-1 text-xs text-muted transition-colors hover:text-danger"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
