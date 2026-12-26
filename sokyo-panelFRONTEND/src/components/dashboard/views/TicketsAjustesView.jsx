// Ajustes de Tickets — TODA la configuración del sistema de tickets en un solo
// sitio, por secciones: Panel, Reglas, Al cerrar, Notificaciones, Urgencias y
// motivos, y Respuestas rápidas. Antes estaba repartida en Comportamiento,
// Reglas y control, Textos y Respuestas rápidas. Reutiliza los handlers del hook
// (auto-guardado por campo donde ya lo había; botón Guardar donde hacía falta).
import { useState } from 'react';
import Plegable from '../Plegable';
import { nombrePrioridad } from '../../../lib/prioridad';
import { useTranslation } from 'react-i18next';
import {
  Save, Pencil, Eye, ShieldCheck, FolderTree, Hash, Clock, UserCheck, Info,
  Star, FileText, MessageSquareWarning, BellRing, Gauge, Tags, Zap, X, Plus,
  Hourglass, Lightbulb, Sparkles, Mail, Archive, Loader2, Send, CheckCircle2, Copy,
} from 'lucide-react';
import BotonGuardar from '../BotonGuardar';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { useAutoguardado } from '../../../hooks/useAutoguardado';
import { Card, Toggle } from '../../ui/primitives';
import { OpcionCrear } from '../CrearAlVuelo';

const field = 'w-full rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none transition-shadow focus:ring-2 focus:ring-brand/40';
const labelCls = 'text-xs font-bold uppercase tracking-wide text-muted';
const select = 'w-full min-w-[200px] rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none focus:ring-2 focus:ring-brand/40';
const num = 'w-28 rounded-xl border border-line bg-bg px-4 py-3 text-sm text-fg outline-none focus:ring-2 focus:ring-brand/40';
const smallInput = 'rounded-lg border border-line bg-card px-3 py-2.5 text-sm text-fg outline-none focus:ring-2 focus:ring-brand/40';

// Fila genérica con interruptor.
function Row({ icon: Icon, title, desc, checked, onChange, accent = 'text-brand', dataHelp }) {
  return (
    <div data-help={dataHelp} className="flex items-center justify-between gap-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 ${accent}`}><Icon size={18} /></span>
        <div>
          <p className="text-sm font-semibold text-fg">{title}</p>
          <p className="text-xs text-muted">{desc}</p>
        </div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

export default function TicketsAjustesView({ dash }) {
  const { t } = useTranslation();
  const {
    configServidor, roles, categorias, esPremium,
    // Panel (textos de marca blanca del ticket)
    tituloMensaje, setTituloMensaje, descripcionMensaje, setDescripcionMensaje,
    footerMensaje, setFooterMensaje, colorEmbed, setColorEmbed, textoBoton, setTextoBoton,
    mensajeBienvenida, setMensajeBienvenida, prefijo,
    categoriaArchivados, setCategoriaArchivados, guardarTextosConfig,
    // Reglas y comportamiento
    guardarReglas, guardarComportamiento, ordenarTickets, publicarPanelTickets, canales = [], guildId,
    // Urgencias y motivos
    urgencias, nuevaUrgNombre, setNuevaUrgNombre, nuevaUrgColor, setNuevaUrgColor,
    nuevaUrgNivel, setNuevaUrgNivel, agregarUrgencia, eliminarUrgencia,
    motivos, nuevoMotivo, setNuevoMotivo, nuevaUrgencia, setNuevaUrgencia,
    agregarMotivo, eliminarMotivo, editarMotivo, anadirMotivos, getColorUrgencia, guardarCambiosConfig, setMotivos, setUrgencias,
    // Respuestas rápidas
    guardarMacros,
  } = dash;

  const [canalPanel, setCanalPanel] = useState(''); // canal elegido para publicar el panel (vacío = donde ya está)
  const [publicando, setPublicando] = useState(null); // null | 'enviando' | { ok, texto, url }
  const [orden, setOrden] = useState(null); // «Ordenar tickets»: null | { cargando } | { texto } | { error }
  const [motivoEd, setMotivoEd] = useState(null); // { i, nombre, urgencia }: motivo que se edita
  const [macroEd, setMacroEd] = useState(null);   // índice de la respuesta rápida que se edita
  const [macroTitulo, setMacroTitulo] = useState('');
  const [macroContenido, setMacroContenido] = useState('');
  const [errorStaff, setErrorStaff] = useState(null); // motivo si no se pudo cambiar el rol de soporte (solo admins)
  const [avisoPlantilla, setAvisoPlantilla] = useState(null); // { zona, texto, error }
  // 2.8.7: los textos del panel y las urgencias/motivos también se guardan solos (como el resto de la sección);
  // el botón «Guardar» sigue para quien tenga el autoguardado apagado.
  const estadoTextos = useAutoguardado([tituloMensaje, descripcionMensaje, footerMensaje, colorEmbed, textoBoton, mensajeBienvenida, categoriaArchivados], guardarTextosConfig, {
    listo: !!configServidor, borrador: 'tickets-textos',
    restaurar: ([a, b, c2, d, e, f, g]) => { setTituloMensaje(a); setDescripcionMensaje(b); setFooterMensaje(c2); setColorEmbed(d); setTextoBoton(e); setMensajeBienvenida(f); setCategoriaArchivados(g); },
  });
  const estadoMotivos = useAutoguardado([urgencias, motivos], guardarCambiosConfig, {
    listo: !!configServidor, borrador: 'tickets-motivos', restaurar: ([u, m]) => { setUrgencias(u); setMotivos(m); },
  });

  if (!configServidor) {
    return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  }

  const c = configServidor;
  const val = (v, def = true) => (v === undefined || v === null ? def : v);
  const guardarNumero = (campo, valor) => guardarReglas({ [campo]: Math.max(0, parseInt(valor, 10) || 0) });
  const urgenciasOrdenadas = [...urgencias].sort((a, b) => b.nivel - a.nivel);
  const macros = c.respuestasRapidas || [];

  const añadirMacro = () => {
    if (!macroTitulo.trim() || !macroContenido.trim()) return;
    const nueva = { titulo: macroTitulo.trim(), contenido: macroContenido.trim() };
    // Editando (1.9.12): se cambia en su sitio; si no, se añade al final.
    guardarMacros(macroEd !== null ? macros.map((m, i) => (i === macroEd ? nueva : m)) : [...macros, nueva]);
    setMacroTitulo(''); setMacroContenido(''); setMacroEd(null);
  };
  const editarMacro = (i) => { setMacroEd(i); setMacroTitulo(macros[i].titulo); setMacroContenido(macros[i].contenido); };
  const eliminarMacro = (i) => { if (macroEd === i) { setMacroEd(null); setMacroTitulo(''); setMacroContenido(''); } guardarMacros(macros.filter((_, idx) => idx !== i)); };

  // 2.8.5: plantillas de motivos y de respuestas rápidas, de un clic (solo se añaden las que faltan).
  const PLANTILLA_MOTIVOS = [['soporte', 'Normal'], ['reportar', 'High'], ['dudas', 'Low'], ['apelar', 'Normal'], ['compra', 'High']];
  const urgenciaQueHay = (u) => (urgencias.some((x) => x.nombre === u) ? u : (urgencias.find((x) => x.nombre === 'Normal') || urgencias[0] || { nombre: 'Normal' }).nombre);
  const ponerMotivosEjemplo = async () => {
    const r = await anadirMotivos(PLANTILLA_MOTIVOS.map(([k, u]) => ({ nombre: t(`dashboard.tickets_set.plant.motivo_${k}`), urgencia: urgenciaQueHay(u) })));
    setAvisoPlantilla({ zona: 'motivos', error: r === false, texto: r === false ? t('dashboard.tickets_set.plant.error') : r ? t('dashboard.tickets_set.plant.anadidos', { count: r }) : t('dashboard.tickets_set.plant.yaEstan') });
  };
  const PLANTILLA_MACROS = ['hola', 'datos', 'resuelto', 'inactivo'];
  const ponerMacrosEjemplo = async () => {
    const titulos = new Set(macros.map((m) => m.titulo.toLowerCase()));
    const extra = PLANTILLA_MACROS.map((k) => ({ titulo: t(`dashboard.tickets_set.plant.macro_${k}_t`), contenido: t(`dashboard.tickets_set.plant.macro_${k}_c`) }))
      .filter((m) => !titulos.has(m.titulo.toLowerCase()));
    if (!extra.length) { setAvisoPlantilla({ zona: 'macros', texto: t('dashboard.tickets_set.plant.yaEstan') }); return; }
    const ok = await guardarMacros([...macros, ...extra]);
    setAvisoPlantilla({ zona: 'macros', error: ok === false, texto: ok === false ? t('dashboard.tickets_set.plant.error') : t('dashboard.tickets_set.plant.anadidos', { count: extra.length }) });
  };
  const duplicarMacro = (i) => { setMacroEd(null); setMacroTitulo(t('dashboard.tickets_set.plant.copia', { n: macros[i].titulo }).slice(0, 100)); setMacroContenido(macros[i].contenido); document.getElementById('macro-titulo')?.focus(); };
  const avisoDe = (zona) => avisoPlantilla?.zona === zona && (
    <p role="status" className={`text-xs font-semibold ${avisoPlantilla.error ? 'text-danger' : 'text-success'}`}>{avisoPlantilla.texto}</p>
  );


  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-card px-4 py-3 text-xs text-muted shadow-soft">
        <Info size={15} className="text-brand" /> {t('dashboard.behavior_v.autosave')}
      </div>

      {/* Orden (2.6.0) = la vida de un ticket: el mensaje para abrirlo → quién y cómo se abre → ayuda
          antes de abrirlo → motivos y urgencias → avisos al staff → respuestas rápidas → al cerrar. */}
      <Plegable id="tickets-panel" emoji="📨" titulo={t('dashboard.tickets_set.b.panel')} sub={t('dashboard.tickets_set.b.panelSub')} abierto resumen={c.panelTickets?.mensajeId ? `#${canales.find((x) => x.id === c.panelTickets.canalId)?.nombre || '?'}` : t('dashboard.tickets_set.b.sinPublicar')} estado={c.panelTickets?.mensajeId ? 'on' : 'aviso'}>
        {/* ───────── PANEL DEL TICKET ───────── */}
        <Card className="flex flex-col items-start justify-between gap-4 p-6 shadow-soft sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-fg"><Pencil size={18} className="text-brand" /> {t('dashboard.tickets_set.panelTitle')}</h2>
            <p className="mt-1 text-sm text-muted">{t('dashboard.tickets_set.panelDesc')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3"><EstadoAutoguardado estado={estadoTextos} /><BotonGuardar onGuardar={guardarTextosConfig} autoguardado={estadoTextos}>{t('dashboard.texts_v.save')}</BotonGuardar></div>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-5 p-6 shadow-soft">
            <div className="flex flex-col gap-2">
              <label className={labelCls}>{t('dashboard.texts_v.msgTitle')}</label>
              <input type="text" value={tituloMensaje} onChange={(e) => setTituloMensaje(e.target.value)} placeholder="🎫 Support is open" className={field} />
            </div>
            <div className="flex flex-col gap-2">
              <label className={labelCls}>{t('dashboard.texts_v.msgDesc')}</label>
              <textarea value={descripcionMensaje} onChange={(e) => setDescripcionMensaje(e.target.value)} className={`${field} min-h-[100px] resize-y`} />
            </div>
            <div className="flex flex-col gap-2">
              <label className={labelCls}>{t('dashboard.texts_v.footer')}</label>
              <input type="text" value={footerMensaje} onChange={(e) => setFooterMensaje(e.target.value)} className={field} />
              {esPremium !== null && <p className={`text-xs ${esPremium ? 'text-success' : 'text-muted'}`}>{esPremium ? t('dashboard.texts_v.wlPro') : t('dashboard.texts_v.wlFree')}</p>}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className={labelCls}>{t('dashboard.texts_v.color')}</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={colorEmbed} onChange={(e) => setColorEmbed(e.target.value)} className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                  <input type="text" value={colorEmbed} onChange={(e) => setColorEmbed(e.target.value)} className={field} />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className={labelCls}>{t('dashboard.texts_v.btnText')}</label>
                <input type="text" value={textoBoton} onChange={(e) => setTextoBoton(e.target.value)} placeholder="📩 Open a ticket" className={field} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className={labelCls}>{t('dashboard.texts_v.welcome')}</label>
              <input type="text" value={mensajeBienvenida} onChange={(e) => setMensajeBienvenida(e.target.value)} className={field} />
            </div>
            <div className="flex flex-col gap-2">
              <label className={labelCls}>{t('dashboard.texts_v.archiveCat')}</label>
              <input type="text" value={categoriaArchivados} onChange={(e) => setCategoriaArchivados(e.target.value)} placeholder="🗄️ Tickets Archivados" className={field} />
              <p className="text-xs text-muted">{t('dashboard.texts_v.archiveHint')}</p>
            </div>
          </Card>

          {/* Vista previa estilo Discord */}
          <Card className="flex flex-col p-6 shadow-soft">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-fg"><Eye size={17} className="text-brand" /> {t('dashboard.texts_v.preview')}</h3>
            <div className="rounded bg-[#2f3136] p-4 text-[#dcddde] shadow-xl" style={{ borderLeft: `4px solid ${colorEmbed || '#5865F2'}` }}>
              <div className="mb-2 text-[1.05rem] font-bold text-white">{tituloMensaje || t('dashboard.texts_v.previewTitle')}</div>
              <div className="mb-3 whitespace-pre-wrap text-sm text-[#b9bbbe]">{descripcionMensaje || t('dashboard.texts_v.previewDesc')}</div>
              <div className="text-xs text-[#72767d]">{footerMensaje || t('dashboard.texts_v.previewFooter')}</div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <div className="w-fit select-none rounded px-4 py-2.5 text-sm font-semibold text-white shadow-md" style={{ backgroundColor: colorEmbed || '#5865F2' }}>
                {textoBoton || '📩 Open a ticket'}
              </div>
              <div className="w-fit select-none rounded bg-[#4e5058] px-4 py-2.5 text-sm font-semibold text-white shadow-md">
                {t('dashboard.texts_v.previewMine')}
              </div>
            </div>
            <p className="mt-4 text-xs italic text-muted">{t('dashboard.texts_v.previewNote', { prefix: prefijo || '!' })}</p>
          </Card>
        </div>

        {/* Publicar el panel en un canal desde aquí (antes solo con !sokyo en Discord) */}
        <Card data-help="tickets-publicar" className="p-6 shadow-soft">
          <h3 className="flex items-center gap-2 font-bold text-fg"><Send size={17} className="text-brand" /> {t('dashboard.tickets_set.publishTitle')}</h3>
          <p className="mt-1 text-sm text-muted">{t('dashboard.tickets_set.publishDesc')}</p>
          {c.panelTickets?.mensajeId && (
            <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-sm font-semibold text-fg">
              <CheckCircle2 size={15} className="text-success" /> {t('dashboard.tickets_set.publishedIn', { canal: canales.find((x) => x.id === c.panelTickets.canalId)?.nombre || '?' })}
              {guildId && <a href={`https://discord.com/channels/${guildId}/${c.panelTickets.canalId}/${c.panelTickets.mensajeId}`} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand hover:underline">{t('dashboard.tickets_set.viewInDiscord')}</a>}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <select value={canalPanel || c.panelTickets?.canalId || ''} onChange={(e) => { setCanalPanel(e.target.value); setPublicando(null); }} className={select} style={{ maxWidth: 280 }}>
              <option value="">{t('dashboard.tickets_set.publishChannelPh')}</option>
              {canales.map((ch) => <option key={ch.id} value={ch.id}>#{ch.nombre}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
            <button type="button" disabled={publicando === 'enviando'} onClick={async () => {
              const canalId = canalPanel || c.panelTickets?.canalId || '';
              if (!canalId) { setPublicando({ ok: false, texto: t('dashboard.tickets_set.publishPick') }); return; }
              setPublicando('enviando');
              const r = await publicarPanelTickets(canalId);
              const clave = { canal: 'publishPick', sin_permiso: 'publishPerm', guardar: 'publishSaveErr' }[r.codigo] || 'publishErr';
              setPublicando(r.ok ? { ok: true, texto: t(r.actualizado ? 'dashboard.tickets_set.publishUpdated' : 'dashboard.tickets_set.publishOk'), url: r.url } : { ok: false, texto: t(`dashboard.tickets_set.${clave}`) });
            }} className="flex items-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand disabled:opacity-60">
              {publicando === 'enviando' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              {(canalPanel || c.panelTickets?.canalId) === c.panelTickets?.canalId && c.panelTickets?.mensajeId ? t('dashboard.tickets_set.publishUpdate') : t('dashboard.tickets_set.publishBtn')}
            </button>
            {publicando && publicando !== 'enviando' && (
              <span role="status" className={`text-sm font-semibold ${publicando.ok ? 'text-success' : 'text-danger'}`}>
                {publicando.texto} {publicando.url && <a href={publicando.url} target="_blank" rel="noreferrer" className="underline">{t('dashboard.tickets_set.viewInDiscord')}</a>}
              </span>
            )}
          </div>
        </Card>
      </Plegable>

      <Plegable id="tickets-reglas" emoji="🛡️" titulo={t('dashboard.tickets_set.b.reglas')} sub={t('dashboard.tickets_set.b.reglasSub')}>
        {/* ───────── REGLAS Y CONTROL ───────── */}
        <Card className="p-6 shadow-soft">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-fg"><ShieldCheck size={18} className="text-brand" /> {t('dashboard.tickets_set.rulesTitle')}</h3>
          <div className="divide-y divide-line">
            <div data-help="reglas-staff" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><ShieldCheck size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.staff')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.staffDesc')}</p></div>
              </div>
              <select value={c.rolStaffId || ''} onChange={async (e) => { const r = await guardarReglas({ rolStaffId: e.target.value || null }); setErrorStaff(r && r.error ? r.error : null); }} className={select} style={{ maxWidth: 260 }}>
                <option value="">{t('dashboard.rules_v.onlyAdmins')}</option>
                {roles.map((rol) => <option key={rol.id} value={rol.id}>{rol.nombre}</option>)}
              </select>
              {errorStaff && <p role="alert" className="w-full text-xs font-semibold text-danger">{errorStaff}</p>}
            </div>
            <div data-help="reglas-categoria" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><FolderTree size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.category')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.categoryDesc')}</p></div>
              </div>
              <select value={c.categoriaTicketsId || ''} onChange={(e) => guardarReglas({ categoriaTicketsId: e.target.value || null })} className={select} style={{ maxWidth: 260 }}>
                <option value="">{t('dashboard.rules_v.noCategory')}</option>
                {categorias.map((cat) => <option key={cat.id} value={cat.id}>{cat.nombre}</option>)}
              </select>
            </div>
            {/* Cerrados: una categoría concreta o, si no, la del nombre de «Textos» (1.9.12) */}
            <div data-help="reglas-cerrados" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><Archive size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.closedCategory')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.closedCategoryDesc')}</p></div>
              </div>
              <select value={c.categoriaArchivadosId || ''} onChange={(e) => guardarReglas({ categoriaArchivadosId: e.target.value || null })} className={select} style={{ maxWidth: 260 }}>
                <option value="">{t('dashboard.rules_v.closedByName', { n: categoriaArchivados || '🗄️' })}</option>
                {categorias.map((cat) => <option key={cat.id} value={cat.id}>{cat.nombre}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><FolderTree size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.sortTitle')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.sortDesc')}</p></div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {orden && <span className={`text-xs font-semibold ${orden.error ? 'text-danger' : 'text-success'}`}>{orden.error ? t('dashboard.rules_v.sortErr') : orden.texto}</span>}
                <button type="button" disabled={orden?.cargando} onClick={async () => {
                  setOrden({ cargando: true });
                  const r = await ordenarTickets();
                  setOrden(r.error ? { error: true } : { texto: t('dashboard.rules_v.sortOk', { a: r.abiertos || 0, c: r.cerrados || 0 }) });
                }} className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-4 py-2 text-sm font-bold text-fg transition-colors hover:border-brand disabled:opacity-50">
                  {orden?.cargando ? <Loader2 size={15} className="animate-spin" /> : <FolderTree size={15} />} {t('dashboard.rules_v.sortBtn')}
                </button>
              </div>
            </div>
            <div data-help="reglas-limite" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><Hash size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.limit')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.limitDesc')}</p></div>
              </div>
              <input type="number" min="0" defaultValue={c.maxTicketsAbiertos ?? 0} onBlur={(e) => guardarNumero('maxTicketsAbiertos', e.target.value)} className={num} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-brand"><Clock size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.autoclose')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.autocloseDesc')}</p></div>
              </div>
              <div className="flex items-center gap-2">
                <input type="number" min="0" defaultValue={c.autoCierreDias ?? 0} onBlur={(e) => guardarNumero('autoCierreDias', e.target.value)} className={num} />
                <span className="text-sm text-muted">{t('dashboard.rules_v.days')}</span>
              </div>
            </div>
            <Row icon={UserCheck} title={t('dashboard.rules_v.autoAssign')} desc={t('dashboard.rules_v.autoAssignDesc')} checked={!!c.autoAsignar} onChange={(v) => guardarReglas({ autoAsignar: v })} dataHelp="reglas-autoasignar" />
            <div data-help="reglas-sinrespuesta" className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 text-warning"><Hourglass size={18} /></span>
                <div><p className="text-sm font-semibold text-fg">{t('dashboard.rules_v.sinRespuesta')}</p><p className="text-xs text-muted">{t('dashboard.rules_v.sinRespuestaDesc')}</p></div>
              </div>
              <select value={String(c.avisoSinRespuestaHoras ?? 0)} onChange={(e) => guardarReglas({ avisoSinRespuestaHoras: Number(e.target.value) })} className={select} style={{ maxWidth: 260 }}>
                {[0, 1, 2, 4, 8, 12, 24, 48].map((h) => <option key={h} value={h}>{h ? t('dashboard.rules_v.horas', { count: h }) : t('dashboard.rules_v.nunca')}</option>)}
              </select>
            </div>
          </div>
          {roles.length === 0 && <p className="mt-2 text-xs italic text-muted">{t('dashboard.rules_v.noRoles')}</p>}
        </Card>
      </Plegable>

      <Plegable id="tickets-ayuda" emoji="💡" titulo={t('dashboard.tickets_set.b.ayuda')} sub={t('dashboard.tickets_set.b.ayudaSub')} resumen={[c.ayudaPrevia?.activo && t('dashboard.tickets_set.b.ayudaOn'), c.ticketsPrivado?.activo && t('dashboard.tickets_set.b.privadoOn')].filter(Boolean).join(' · ') || t('dashboard.vistazo.off')} estado={c.ayudaPrevia?.activo || c.ticketsPrivado?.activo ? 'on' : 'off'}>
        {/* ───────── AYUDA ANTES DEL TICKET Y TICKETS POR PRIVADO (1.9.0) ───────── */}
        <Card data-help="tickets-ayuda" className="p-6 shadow-soft">
          <div className="divide-y divide-line">
            <Row icon={Lightbulb} accent="text-amber-400" title={t('dashboard.tickets_set.ayudaTitle')} desc={t('dashboard.tickets_set.ayudaDesc')} checked={!!c.ayudaPrevia?.activo} onChange={(v) => guardarComportamiento({ ayudaPrevia: { activo: v } })} />
            {c.ayudaPrevia?.activo && (
              <>
                {c.iaActiva && (<Row icon={Sparkles} title={t('dashboard.tickets_set.ayudaIA')} desc={t('dashboard.tickets_set.ayudaIADesc')} checked={c.ayudaPrevia?.usarIA !== false} onChange={(v) => guardarComportamiento({ ayudaPrevia: { usarIA: v } })} />)}
                {!(c.autoRespuestas || []).some((a) => a && a.activo !== false && a.patron && a.respuesta)
                  ? <p className="py-3 text-xs font-semibold text-warning">{t('dashboard.tickets_set.ayudaSinFaq')}</p>
                  : (c.ayudaPrevia?.resueltas > 0 && <p className="py-3 text-xs font-semibold text-success">✅ {t('dashboard.tickets_set.ayudaResueltas', { count: c.ayudaPrevia.resueltas })}</p>)}
              </>
            )}
            <Row icon={Mail} title={t('dashboard.tickets_set.privadoTitle')} desc={t('dashboard.tickets_set.privadoDesc')} checked={!!c.ticketsPrivado?.activo} onChange={(v) => guardarComportamiento({ ticketsPrivado: { activo: v } })} />
          </div>
        </Card>
      </Plegable>

      <Plegable id="tickets-motivos" emoji="🏷️" titulo={t('dashboard.tickets_set.b.motivos')} sub={t('dashboard.tickets_set.b.motivosSub')} resumen={String(motivos.length)}>
        {/* ───────── URGENCIAS Y MOTIVOS ───────── */}
        <Card data-help="incidents-guardar" className="flex flex-col items-start justify-between gap-4 p-6 shadow-soft sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-fg"><Gauge size={18} className="text-brand" /> {t('dashboard.incidents_v.title')}</h2>
            <p className="mt-1 text-sm text-muted">{t('dashboard.incidents_v.subtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3"><EstadoAutoguardado estado={estadoMotivos} /><BotonGuardar onGuardar={guardarCambiosConfig} autoguardado={estadoMotivos}>{t('dashboard.incidents_v.save')}</BotonGuardar></div>
        </Card>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card data-help="incidents-urgencias" className="flex flex-col p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-fg"><Gauge size={18} className="text-brand" /> {t('dashboard.incidents_v.sla')}</h3>
            <ul className="mb-5 flex max-h-[340px] flex-col gap-2.5 overflow-y-auto">
              {urgenciasOrdenadas.map((u, i) => (
                <li key={i} className="flex items-center justify-between rounded-xl bg-bg px-4 py-3" style={{ border: `1px solid ${u.color}40`, borderLeft: `4px solid ${u.color}` }}>
                  <div className="flex items-center gap-3">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: u.color, boxShadow: `0 0 8px ${u.color}` }} />
                    <strong className="text-fg">{nombrePrioridad(t, u.nombre)}</strong>
                    <span className="rounded-full border border-line bg-card px-2 py-0.5 text-xs text-muted">{t('dashboard.incidents_v.level', { n: u.nivel })}</span>
                  </div>
                  <button onClick={() => eliminarUrgencia(u.nombre)} className="text-muted transition-colors hover:text-danger"><X size={16} /></button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-dashed border-line bg-bg p-4">
              <input type="color" value={nuevaUrgColor} onChange={(e) => setNuevaUrgColor(e.target.value)} className="h-10 w-10 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
              <input type="text" value={nuevaUrgNombre} onChange={(e) => setNuevaUrgNombre(e.target.value)} placeholder={t('dashboard.incidents_v.urgPlaceholder')} className={`${smallInput} min-w-[120px] flex-1`} />
              <input type="number" value={nuevaUrgNivel} onChange={(e) => setNuevaUrgNivel(e.target.value)} min="1" max="1000" className={`${smallInput} w-20`} />
              <button onClick={agregarUrgencia} className="flex items-center gap-1.5 rounded-lg bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand transition-transform hover:scale-[1.03]"><Plus size={15} /> {t('dashboard.incidents_v.add')}</button>
            </div>
          </Card>
          <Card data-help="incidents-categorias" className="flex flex-col p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold text-fg"><Tags size={18} className="text-brand" /> {t('dashboard.incidents_v.categories')}</h3>
            <ul className="mb-5 flex max-h-[340px] flex-col gap-2.5 overflow-y-auto">
              {motivos.map((motivo, index) => {
                const nombre = typeof motivo === 'string' ? motivo : motivo.nombre;
                const urgencia = typeof motivo === 'string' ? 'Normal' : motivo.urgencia;
                const colorUrg = getColorUrgencia(urgencia);
                return (
                  <li key={index} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-4 py-3">
                    {motivoEd?.i === index ? (
                      <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={(ev) => { ev.preventDefault(); if (editarMotivo(index, motivoEd.nombre, motivoEd.urgencia)) setMotivoEd(null); }}>
                        <input autoFocus value={motivoEd.nombre} onChange={(ev) => setMotivoEd({ ...motivoEd, nombre: ev.target.value })} maxLength={100} className={`${smallInput} min-w-[120px] flex-1`} />
                        <select value={motivoEd.urgencia} onChange={(ev) => setMotivoEd({ ...motivoEd, urgencia: ev.target.value })} className={`${smallInput} cursor-pointer`}>
                          {urgencias.map((u, i) => <option key={i} value={u.nombre}>{nombrePrioridad(t, u.nombre)}</option>)}
                        </select>
                        <button type="submit" className="rounded-lg bg-gradient-brand px-3 py-2 text-xs font-bold text-on-brand">{t('dashboard.editar.save')}</button>
                        <button type="button" onClick={() => setMotivoEd(null)} className="text-muted hover:text-fg" aria-label={t('dashboard.editar.cancel')}><X size={15} /></button>
                      </form>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <strong className="text-fg">{nombre}</strong>
                          <span className="rounded px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: colorUrg }}>{nombrePrioridad(t, urgencia)}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button onClick={() => setMotivoEd({ i: index, nombre, urgencia })} className="text-muted transition-colors hover:text-brand" aria-label={t('dashboard.editar.edit')} title={t('dashboard.editar.edit')}><Pencil size={15} /></button>
                          <button onClick={() => eliminarMotivo(motivo)} className="text-muted transition-colors hover:text-danger"><X size={16} /></button>
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-dashed border-line bg-bg p-4">
              <input type="text" value={nuevoMotivo} onChange={(e) => setNuevoMotivo(e.target.value)} placeholder={t('dashboard.incidents_v.motivoPlaceholder')} className={`${smallInput} min-w-[150px] flex-1`} />
              <select value={nuevaUrgencia} onChange={(e) => setNuevaUrgencia(e.target.value)} className={`${smallInput} cursor-pointer`}>
                {urgencias.map((u, i) => <option key={i} value={u.nombre}>{nombrePrioridad(t, u.nombre)}</option>)}
              </select>
              <button onClick={agregarMotivo} className="flex items-center gap-1.5 rounded-lg bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand transition-transform hover:scale-[1.03]"><Plus size={15} /> {t('dashboard.incidents_v.add')}</button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={ponerMotivosEjemplo} className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg hover:border-brand"><Sparkles size={14} className="text-brand" /> {t('dashboard.tickets_set.plant.motivosBtn')}</button>
              {avisoDe('motivos')}
            </div>
          </Card>
        </div>
      </Plegable>

      <Plegable id="tickets-avisos" emoji="🔔" titulo={t('dashboard.tickets_set.b.avisos')} sub={t('dashboard.tickets_set.b.avisosSub')} resumen={val(c.pingSoporte, false) ? t('dashboard.vistazo.on') : t('dashboard.vistazo.off')} estado={val(c.pingSoporte, false) ? 'on' : 'off'}>
        {/* ───────── NOTIFICACIONES ───────── */}
        <Card data-help="comp-notif" className="p-6 shadow-soft">
          <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><BellRing size={18} className="text-brand" /> {t('dashboard.behavior_v.notifications')}</h3>
          <div className="divide-y divide-line">
            <Row icon={BellRing} title={t('dashboard.behavior_v.pingTeam')} desc={t('dashboard.behavior_v.pingTeamDesc')} checked={val(c.pingSoporte, false)} onChange={(v) => guardarComportamiento({ pingSoporte: v })} />
            {val(c.pingSoporte, false) && (
              <div className="flex items-center justify-between gap-4 py-3.5">
                <p className="text-sm text-muted">{t('dashboard.behavior_v.roleToMention')}</p>
                <select value={c.rolSoporteId || ''} onChange={(e) => guardarComportamiento({ rolSoporteId: e.target.value || null })} className="min-w-[180px] rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:ring-2 focus:ring-brand/40">
                  <option value="">{t('dashboard.behavior_v.selectRole')}</option>
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                  <OpcionCrear tipo="rol" />
                </select>
              </div>
            )}
          </div>
          {val(c.pingSoporte, false) && roles.length === 0 && <p className="mt-2 text-xs italic text-muted">{t('dashboard.behavior_v.noRoles')}</p>}
        </Card>
      </Plegable>

      <Plegable id="tickets-macros" emoji="⚡" titulo={t('dashboard.tickets_set.b.macros')} sub={t('dashboard.tickets_set.b.macrosSub')} resumen={String(macros.length)}>
        {/* ───────── RESPUESTAS RÁPIDAS ───────── */}
        <Card data-help="macros-crear" className="flex flex-col gap-3 p-6 shadow-soft">
          <h3 className="flex items-center gap-2 font-bold text-fg"><Zap size={18} className="text-brand" /> {t('dashboard.macros_v.title')}</h3>
          <p className="-mt-1 text-sm text-muted">{t('dashboard.macros_v.subtitle')}</p>
          <p className="flex items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs text-muted"><Info size={14} className="text-brand" /> {t('dashboard.macros_v.hint')}</p>
          <input id="macro-titulo" type="text" value={macroTitulo} onChange={(e) => setMacroTitulo(e.target.value)} placeholder={t('dashboard.macros_v.newTitle')} maxLength={100} className={field} />
          <textarea value={macroContenido} onChange={(e) => setMacroContenido(e.target.value)} placeholder={t('dashboard.macros_v.newContent')} maxLength={2000} className={`${field} min-h-[90px] resize-y`} />
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={añadirMacro} className="flex w-fit items-center gap-1.5 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand transition-transform hover:scale-[1.03]">{macroEd !== null ? <><Save size={15} /> {t('dashboard.editar.save')}</> : <><Plus size={15} /> {t('dashboard.macros_v.add')}</>}</button>
            {macroEd !== null && <button type="button" onClick={() => { setMacroEd(null); setMacroTitulo(''); setMacroContenido(''); }} className="rounded-xl px-3 py-2 text-sm text-muted hover:text-fg">{t('dashboard.editar.cancel')}</button>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={ponerMacrosEjemplo} className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg hover:border-brand"><Sparkles size={14} className="text-brand" /> {t('dashboard.tickets_set.plant.macrosBtn')}</button>
            {avisoDe('macros')}
          </div>
          {macros.length === 0 ? (
            <p className="py-2 text-center text-sm italic text-muted">{t('dashboard.macros_v.empty')}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {macros.map((m, i) => (
                <div key={i} className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-bg p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-fg">{m.titulo}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{m.contenido}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button onClick={() => editarMacro(i)} className="text-muted transition-colors hover:text-brand" aria-label={t('dashboard.editar.edit')} title={t('dashboard.editar.edit')}><Pencil size={16} /></button>
                    <button onClick={() => duplicarMacro(i)} className="text-muted transition-colors hover:text-brand" aria-label={t('dashboard.tickets_set.plant.duplicar')} title={t('dashboard.tickets_set.plant.duplicar')}><Copy size={16} /></button>
                    <button onClick={() => eliminarMacro(i)} className="text-muted transition-colors hover:text-danger" aria-label={t('dashboard.comun.eliminar')}><X size={18} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </Plegable>

      <Plegable id="tickets-cerrar" emoji="🔒" titulo={t('dashboard.tickets_set.b.cerrar')} sub={t('dashboard.tickets_set.b.cerrarSub')} resumen={[val(c.ratingActivo) && '⭐', val(c.enviarTranscript) && '📄', val(c.avisoCierreCanal) && '💬'].filter(Boolean).join(' ') || t('dashboard.vistazo.off')} estado={val(c.ratingActivo) || val(c.enviarTranscript) || val(c.avisoCierreCanal) ? 'on' : 'off'}>
        {/* ───────── AL CERRAR ───────── */}
        <Card data-help="comp-cierre" className="p-6 shadow-soft">
          <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><FileText size={18} className="text-brand" /> {t('dashboard.behavior_v.onClose')}</h3>
          <div className="divide-y divide-line">
            <Row icon={Star} accent="text-amber-400" title={t('dashboard.behavior_v.csat')} desc={t('dashboard.behavior_v.csatDesc')} checked={val(c.ratingActivo)} onChange={(v) => guardarComportamiento({ ratingActivo: v })} />
            <Row icon={FileText} accent="text-emerald-400" title={t('dashboard.behavior_v.transcript')} desc={t('dashboard.behavior_v.transcriptDesc')} checked={val(c.enviarTranscript)} onChange={(v) => guardarComportamiento({ enviarTranscript: v })} />
            <Row icon={MessageSquareWarning} title={t('dashboard.behavior_v.closeNotice')} desc={t('dashboard.behavior_v.closeNoticeDesc')} checked={val(c.avisoCierreCanal)} onChange={(v) => guardarComportamiento({ avisoCierreCanal: v })} />
          </div>
        </Card>
      </Plegable>

    </div>
  );
}
