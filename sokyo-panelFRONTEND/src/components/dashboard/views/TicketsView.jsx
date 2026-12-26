// Vista de gestión de tickets — grid avanzado de tarjetas tipo Kanban.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { MessageSquare, Lock, Unlock, EyeOff, ShieldCheck, Tag, Inbox, Hourglass, CalendarDays, CheckSquare, Square, Loader2, Send } from 'lucide-react';
import { Avatar, Badge, Stars, Card } from '../../ui/primitives';
import { cn } from '../../../lib/cn';
import { nombrePrioridad } from '../../../lib/prioridad';
import FichaRapida from '../FichaRapida';
import CajaBusqueda from '../../ui/CajaBusqueda';
import { coincide } from '../../../lib/busqueda';
import { apiFetch } from '../../../lib/api';

// 2.9.5: responder desde la tarjeta con una respuesta rápida, sin abrir la conversación. Se elige y luego «Enviar».
function RespuestaRapida({ ticket, macros, onEnviada }) {
  const { t } = useTranslation();
  const [elegida, setElegida] = useState('');
  const [estado, setEstado] = useState(null); // null | 'enviando' | 'ok' | 'error'
  const [motivo, setMotivo] = useState(''); // el error que da la API (p. ej. sesión caducada)
  const macro = elegida === '' ? null : macros[Number(elegida)];
  const enviar = async () => {
    if (!macro) return;
    setEstado('enviando');
    try {
      const res = await apiFetch(`/api/mensajes/${ticket.canalId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'Sokyo', contenido: macro.contenido }) });
      const datos = await res.json().catch(() => ({}));
      if (!res.ok || !datos.success) { setMotivo(datos.error || ''); setEstado('error'); return; }
      setEstado('ok'); setElegida('');
      onEnviada?.();
      setTimeout(() => setEstado((e) => (e === 'ok' ? null : e)), 3000);
    } catch { setMotivo(''); setEstado('error'); }
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <select value={elegida} onChange={(e) => { setElegida(e.target.value); setEstado(null); }} aria-label={t('dashboard.tickets_v.rapida')}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2.5 py-2 text-sm text-fg outline-none focus:border-brand">
          <option value="">{t('dashboard.tickets_v.rapida')}</option>
          {macros.map((m, i) => <option key={i} value={i}>{m.titulo || String(m.contenido || '').slice(0, 40)}</option>)}
        </select>
        {macro && (
          <button type="button" onClick={enviar} disabled={estado === 'enviando'}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-brand/50 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand/10 disabled:opacity-50">
            {estado === 'enviando' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {t('dashboard.tickets_v.rapidaEnviar')}
          </button>
        )}
      </div>
      {macro && <p className="line-clamp-2 text-xs text-muted">{macro.contenido}</p>}
      {estado === 'ok' && <p role="status" className="text-xs font-semibold text-success">{t('dashboard.tickets_v.rapidaOk')}</p>}
      {estado === 'error' && <p role="status" className="text-xs font-semibold text-danger">{motivo || t('dashboard.tickets_v.rapidaError')}</p>}
    </div>
  );
}

// ¿Esperando respuesta del staff? Lo último lo escribió quien abrió el ticket.
const sinResponder = (tk) => tk.estado !== 'Cerrado' && tk.esperaRespuesta && tk.ultimoMensajeUsuario;
// «hace 3 h» en el idioma del panel.
function hace(fecha, lng) {
  const min = Math.round((new Date(fecha).getTime() - Date.now()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' });
  if (Math.abs(min) < 60) return rtf.format(min, 'minute');
  if (Math.abs(min) < 60 * 24) return rtf.format(Math.round(min / 60), 'hour');
  return rtf.format(Math.round(min / 1440), 'day');
}

// Fecha corta de un ticket: «5 nov, 18:24» (y el año si no es este).
function fechaTicket(d, idioma) {
  const f = new Date(d);
  if (Number.isNaN(f.getTime())) return '';
  const otroAno = f.getFullYear() !== new Date().getFullYear();
  return f.toLocaleString(idioma, { day: 'numeric', month: 'short', ...(otroAno ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' });
}

export default function TicketsView({ dash }) {
  const { t, i18n } = useTranslation();
  const {
    getTicketsOrdenados, getColorUrgencia, verMensajes,
    handleCerrarTicket, handleReabrirTicket, handleOcultarTicket, ticketsEnLote, query, setQuery, configServidor, cargarTickets,
  } = dash;
  // Solo las que se pueden mandar tal cual (con texto y dentro del límite de la API, 1.900 caracteres).
  const macros = ((configServidor && configServidor.respuestasRapidas) || []).filter((m) => String(m?.contenido || '').trim() && String(m.contenido).length <= 1900);
  // 2.8.3: elegir varios tickets y cerrarlos u ocultarlos de una vez.
  const [marcando, setMarcando] = useState(false);
  const [marcados, setMarcados] = useState(() => new Set());
  const [enLote, setEnLote] = useState(false);
  const [avisoLote, setAvisoLote] = useState('');
  const alternarMarcado = (id) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const salirDeMarcar = () => { setMarcando(false); setMarcados(new Set()); };

  const [tagFiltro, setTagFiltro] = useState(null);
  const [soloSinResponder, setSoloSinResponder] = useState(false);

  // 2.8.2: buscador a la vista (antes `query` no tenía caja); «Ver sus tickets» de Usuarios lo rellena.
  const ordenados = getTicketsOrdenados().filter((tk) => coincide(query, tk.titulo, tk.motivo, tk.creadorNombre, tk.creadorId));

  // Todas las etiquetas existentes (para la barra de filtro)
  const allTags = [...new Set(ordenados.flatMap((tk) => tk.etiquetas || []))];
  const porEtiqueta = tagFiltro ? ordenados.filter((tk) => (tk.etiquetas || []).includes(tagFiltro)) : ordenados;
  const pendientes = porEtiqueta.filter(sinResponder);
  const tickets = soloSinResponder ? pendientes : porEtiqueta;
  const elegidos = tickets.filter((tk) => marcados.has(tk.canalId));
  const todosElegidos = tickets.length > 0 && elegidos.length === tickets.length;
  const loteAccion = async (accion) => {
    const ids = (accion === 'cerrar' ? elegidos.filter((tk) => tk.estado !== 'Cerrado') : elegidos).map((tk) => tk.canalId);
    setEnLote(true); setAvisoLote('');
    const fallos = await ticketsEnLote(ids, accion);
    setEnLote(false);
    if (fallos === null) return; // ha dicho que no
    salirDeMarcar();
    setAvisoLote(fallos ? t('dashboard.tickets_v.loteFallos', { count: fallos }) : t(accion === 'cerrar' ? 'dashboard.tickets_v.loteCerrados' : 'dashboard.tickets_v.loteOcultos', { count: ids.length }));
  };
  const nAbiertosElegidos = elegidos.filter((tk) => tk.estado !== 'Cerrado').length;

  return (
    <div className="flex flex-col gap-5">
      <CajaBusqueda valor={query || ''} onCambio={setQuery} texto={t('dashboard.buscar.tickets')} className="sm:max-w-md" />
      {/* Los que esperan respuesta del staff: a la vista y con un clic para verlos solos */}
      {(pendientes.length > 0 || soloSinResponder) && (
        <button onClick={() => setSoloSinResponder((v) => !v)} aria-pressed={soloSinResponder}
          className={cn('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors sm:w-auto',
            soloSinResponder ? 'border-warning bg-warning/15 text-fg' : 'border-warning/40 bg-warning/10 text-fg hover:border-warning')}>
          <Hourglass size={17} className="shrink-0 text-warning" />
          <span className="min-w-0 flex-1 font-semibold">{t('dashboard.tickets_v.sinResponder', { count: pendientes.length })}</span>
          <span className="shrink-0 text-xs font-semibold text-muted">{soloSinResponder ? t('dashboard.tickets_v.verTodos') : t('dashboard.tickets_v.verSolo')}</span>
        </button>
      )}

      {/* Barra de filtro por etiqueta */}
      {allTags.length > 0 && (
        <div data-help="tickets-filtro" className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setTagFiltro(null)}
            className={cn('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
              !tagFiltro ? 'bg-gradient-brand text-on-brand' : 'border border-line bg-card text-muted hover:text-fg')}
          >
            <Tag size={12} /> {t('dashboard.tickets_v.allTags')}
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setTagFiltro(tag)}
              className={cn('rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                tagFiltro === tag ? 'bg-gradient-brand text-on-brand' : 'border border-line bg-card text-muted hover:text-fg')}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {(marcando || tickets.length > 1) && (marcando ? (
        <div data-pegado-movil className="sk-flotante sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2.5 shadow-lg">
          <button type="button" onClick={() => setMarcados(todosElegidos ? new Set() : new Set(tickets.map((tk) => tk.canalId)))} className="sk-foco rounded-lg px-2 py-1.5 text-xs font-semibold text-brand">
            {t(todosElegidos ? 'dashboard.tickets_v.loteNinguno' : 'dashboard.tickets_v.loteTodos')}
          </button>
          <span className="text-xs text-muted">{t('dashboard.tickets_v.loteN', { count: elegidos.length })}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {enLote && <Loader2 size={16} className="animate-spin text-muted" />}
            <button type="button" onClick={() => loteAccion('cerrar')} disabled={!nAbiertosElegidos || enLote} className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fg hover:border-danger hover:text-danger disabled:opacity-40">
              <Lock size={13} /> {t('dashboard.tickets_v.loteCerrar', { count: nAbiertosElegidos })}
            </button>
            <button type="button" onClick={() => loteAccion('ocultar')} disabled={!elegidos.length || enLote} className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fg hover:border-brand disabled:opacity-40">
              <EyeOff size={13} /> {t('dashboard.tickets_v.loteOcultar', { count: elegidos.length })}
            </button>
            <button type="button" onClick={salirDeMarcar} disabled={enLote} className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted hover:text-fg">{t('dashboard.tickets_v.loteCancelar')}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setMarcando(true); setAvisoLote(''); }} className="sk-foco flex items-center gap-1.5 self-start rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fg hover:border-brand">
          <CheckSquare size={13} /> {t('dashboard.tickets_v.loteElegir')}
        </button>
      ))}
      {avisoLote && <p role="status" className="rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-semibold text-fg">{avisoLote}</p>}

      {tickets.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-24 text-center">
          <Inbox size={48} className="text-muted/50" />
          <p className="mt-4 text-lg font-semibold text-fg">{t('dashboard.tickets_v.empty')}</p>
          <p className="mt-1 text-sm text-muted">{t('dashboard.tickets_v.emptyDesc')}</p>
        </div>
      ) : (
      <div data-help="tickets-grid" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {tickets.map((ticket, index) => {
        const color = getColorUrgencia(ticket.prioridad);
        const cerrado = ticket.estado === 'Cerrado';
        return (
          <motion.div
            key={ticket.canalId || index}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.4) }}
          >
            <Card className={cn('group relative flex h-full flex-col overflow-hidden p-5 transition-all hover:-translate-y-1 hover:shadow-xl hover:shadow-black/20', marcando && marcados.has(ticket.canalId) && 'ring-2 ring-brand')}>
              {/* Franja de color de urgencia */}
              <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: color }} />
              {marcando && (
                <button type="button" onClick={() => alternarMarcado(ticket.canalId)} aria-pressed={marcados.has(ticket.canalId)}
                  aria-label={t('dashboard.tickets_v.loteMarcar')}
                  className="sk-foco absolute inset-0 z-10 flex items-start justify-end bg-transparent p-3 text-brand">
                  {marcados.has(ticket.canalId) ? <CheckSquare size={22} /> : <Square size={22} className="text-muted" />}
                </button>
              )}

              <div className={cn('flex items-start justify-between gap-2', marcando && 'pr-8')}>
                <h3 className="font-bold leading-tight text-fg">
                  {ticket.titulo || ticket.motivo || t('dashboard.tickets_v.untitled', 'Ticket')}
                </h3>
                <Badge color={color}>{nombrePrioridad(t, ticket.prioridad || 'Normal')}</Badge>
              </div>
              {sinResponder(ticket) && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <Hourglass size={13} /> {t('dashboard.tickets_v.esperando', { cuando: hace(ticket.ultimoMensajeUsuario, i18n.language) })}
                </p>
              )}

              {/* Creador + motivo */}
              <div className="mt-3 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <Avatar src={ticket.creadorAvatar} name={ticket.creadorNombre} size={22} />
                  <FichaRapida userId={ticket.creadorId} guildId={dash.guildId}><span className="font-semibold text-fg">{ticket.creadorNombre}</span></FichaRapida>
                </div>
                <span className="flex items-center gap-1 text-xs italic text-muted">
                  <Tag size={12} /> {ticket.motivo}
                </span>
              </div>

              {/* Cuándo se abrió (y, si está cerrado, cuándo se cerró) */}
              {ticket.fechaCreacion && (
                <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted" title={new Date(ticket.fechaCreacion).toLocaleString(i18n.language)}>
                  <CalendarDays size={13} /> {t('dashboard.tickets_v.openedOn', { fecha: fechaTicket(ticket.fechaCreacion, i18n.language) })}
                  {ticket.fechaCierre && <span>· {t('dashboard.tickets_v.closedOn', { fecha: fechaTicket(ticket.fechaCierre, i18n.language) })}</span>}
                </p>
              )}

              {/* Asignación */}
              <div className="mt-3 flex items-center gap-1.5 border-b border-dashed border-line pb-3 text-xs text-muted">
                <ShieldCheck size={13} /> {t('dashboard.tickets_v.attendedBy')}{' '}
                {ticket.asignadoNombre
                  ? <span className="font-semibold text-brand">{ticket.asignadoNombre}</span>
                  : <span className="italic opacity-70">{t('dashboard.tickets_v.unclaimed')}</span>}
              </div>

              {ticket.etiquetas && ticket.etiquetas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ticket.etiquetas.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand">
                      <Tag size={10} /> {tag}
                    </span>
                  ))}
                </div>
              )}

              {ticket.descripcion && (
                <p
                  className="mt-3 rounded-lg bg-bg px-3 py-2 text-sm italic text-muted"
                  style={{ borderLeft: `3px solid ${color}` }}
                >
                  "{ticket.descripcion.substring(0, 60)}..."
                </p>
              )}

              {cerrado && (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2">
                  <span className="text-xs font-bold text-amber-400">{t('dashboard.tickets_v.rating')}</span>
                  <Stars value={ticket.valoracionCSAT} />
                </div>
              )}

              {/* Acciones */}
              <div className="mt-auto flex flex-col gap-2 pt-4">
                {!cerrado && macros.length > 0 && <RespuestaRapida ticket={ticket} macros={macros} onEnviada={cargarTickets} />}
                <button
                  onClick={() => verMensajes(ticket)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-brand py-2 text-sm font-semibold text-on-brand transition-transform hover:scale-[1.02]"
                >
                  <MessageSquare size={15} /> {t('dashboard.tickets_v.view')}
                </button>
                <div className="flex gap-2">
                  {!cerrado ? (
                    <button
                      onClick={(e) => handleCerrarTicket(ticket.canalId, e)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-danger/15 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger/25"
                    >
                      <Lock size={14} /> {t('dashboard.tickets_v.close')}
                    </button>
                  ) : (
                    <button
                      onClick={(e) => handleReabrirTicket(ticket.canalId, e)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ok/15 py-2 text-sm font-semibold text-ok transition-colors hover:bg-ok/25"
                    >
                      <Unlock size={14} /> {t('dashboard.tickets_v.reopen')}
                    </button>
                  )}
                  <button
                    onClick={(e) => handleOcultarTicket(ticket.canalId, e)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-elevated py-2 text-sm font-semibold text-muted transition-colors hover:text-fg"
                  >
                    <EyeOff size={14} /> {t('dashboard.tickets_v.hide')}
                  </button>
                </div>
              </div>
            </Card>
          </motion.div>
        );
      })}
      </div>
      )}
    </div>
  );
}
