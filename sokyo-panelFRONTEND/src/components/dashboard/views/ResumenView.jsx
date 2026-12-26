// Parte diario del servidor (Pro) — estadísticas (crecimiento, actividad,
// tickets, moderación, niveles e ideas de crecimiento) por MD al dueño o al
// destinatario configurado (+ canal opcional) a la hora elegida.
// Tanda 5: en bloques (CAL-0056) y el destinatario se elige de la lista del staff (CAL-0113).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, Send, Save, Check, AlertTriangle, Loader2, Info } from 'lucide-react';
import Plegable from '../Plegable';
import { apiFetch, procesarRespuesta } from '../../../lib/api';
import { Toggle } from '../../ui/primitives';
import { useAutoguardado, seGuardaSolo } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { OpcionCrear } from '../CrearAlVuelo';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import VistaDiscord from '../VistaDiscord';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';

export default function ResumenView({ dash }) {
  const { t } = useTranslation();
  const { configServidor, canales, guardarResumen, probarResumen, guildId } = dash;
  // Quién puede recibirlo: el staff con acceso al panel (GET …/acceso/miembros). Si no se puede ver
  // (falta el área de Configuración), queda el campo para pegar el ID como antes.
  const [staff, setStaff] = useState(null);
  useEffect(() => {
    if (!guildId) return undefined;
    let vivo = true;
    apiFetch(`/api/config/${guildId}/acceso/miembros`).then(procesarRespuesta)
      .then((d) => { if (vivo) setStaff(Array.isArray(d?.miembros) ? d.miembros : []); })
      .catch(() => { if (vivo) setStaff([]); });
    return () => { vivo = false; };
  }, [guildId]);

  const [activo, setActivo] = useState(false);
  const [hora, setHora] = useState(9);
  const [canalId, setCanalId] = useState('');
  const [destinatario, setDestinatario] = useState('');
  const [estado, setEstado] = useState(''); // '', 'guardado', 'error'
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');

  // Carga inicial desde la config del servidor.
  useDesdeServidor(configServidor, () => {
    const rd = (configServidor && configServidor.resumenDiario) || {};
    setActivo(!!rd.activo);
    setHora(typeof rd.hora === 'number' ? rd.hora : 9);
    setCanalId(rd.canalId || '');
    setDestinatario(rd.destinatarioId || '');
  });

  const guardar = async () => {
    setEstado(''); setAviso('');
    const r = await guardarResumen({ activo, hora, canalId: canalId || null, destinatarioId: destinatario.trim() || null });
    setEstado(r.ok ? 'guardado' : 'error');
    if (r.error) setAviso(r.error);
    return r.ok;
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado([activo, hora, canalId, destinatario], guardar, {
    listo: !!configServidor, borrador: 'resumen',
    restaurar: ([a, h, c, dst]) => { setActivo(a); setHora(h); setCanalId(c); setDestinatario(dst); },
  });

  if (!configServidor) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;

  const probar = async () => {
    setAviso(''); setEnviando(true);
    const r = await probarResumen();
    setEnviando(false);
    setAviso(r.ok ? t('dashboard.resumen_v.sent') : (r.error || t('dashboard.resumen_v.sendError')));
  };

  const field = 'rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:ring-2 focus:ring-brand/40';
  const canalesTexto = canales || [];

  const lista = staff || [];
  const dst = destinatario.trim();
  const enLista = !dst || lista.some((m) => m.id === dst);
  const nombreDestino = dst ? (lista.find((m) => m.id === dst)?.nombre || dst) : t('dashboard.resumen_v.owner');
  const canalNombre = canalesTexto.find((c) => c.id === canalId);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.resumen_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.resumen_v.note')}</p>
      </div>

      {/* 1. Lo básico: encenderlo y a qué hora */}
      <Plegable id="resumen-basico" emoji="📬" abierto titulo={t('dashboard.resumen_v.title')} sub={t('dashboard.resumen_v.bloqueBasicoSub')}
        resumen={activo ? t('dashboard.resumen_v.resumenHora', { hora: `${String(hora).padStart(2, '0')}:00 UTC` }) : t('dashboard.resumen_v.apagado')} estado={activo ? 'on' : 'off'}>
        <div className={card}>
          <div data-help="resumen-toggle" className="flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-bold text-fg"><Mail size={18} className="text-brand" /> {t('dashboard.resumen_v.title')}</h3>
            <Toggle checked={activo} onChange={setActivo} etiqueta={t('dashboard.resumen_v.title')} />
          </div>
          <div data-help="resumen-cuando" className="mt-5 flex max-w-xs flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted" htmlFor="resumen-hora">{t('dashboard.resumen_v.hour')}</label>
            <select id="resumen-hora" value={hora} onChange={(e) => setHora(parseInt(e.target.value, 10))} className={field}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00 UTC</option>)}
            </select>
            <p className="text-xs text-muted">{t('dashboard.resumen_v.periodo')}</p>
          </div>
        </div>
      </Plegable>

      {/* 2. A quién le llega */}
      <Plegable id="resumen-destino" emoji="📨" abierto titulo={t('dashboard.resumen_v.bloqueDestino')} sub={t('dashboard.resumen_v.bloqueDestinoSub')}
        resumen={canalNombre ? `${nombreDestino} · #${canalNombre.nombre || canalNombre.name}` : nombreDestino} estado={activo ? 'on' : 'off'}>
        <div className={`${card} grid gap-4 sm:grid-cols-2`}>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted" htmlFor="resumen-destinatario">{t('dashboard.resumen_v.recipient')}</label>
            {staff && staff.length > 0 ? (
              <select id="resumen-destinatario" value={dst} onChange={(e) => setDestinatario(e.target.value)} className={field}>
                <option value="">{t('dashboard.resumen_v.owner')}</option>
                {lista.map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.usuario && m.usuario !== m.nombre ? ` (@${m.usuario})` : ''}</option>)}
                {!enLista && <option value={dst}>{t('dashboard.resumen_v.otroId', { id: dst })}</option>}
              </select>
            ) : (
              <input id="resumen-destinatario" type="text" inputMode="numeric" value={destinatario} onChange={(e) => setDestinatario(e.target.value.replace(/\D/g, ''))} placeholder={t('dashboard.resumen_v.recipientPh')} className={field} />
            )}
            <p className="text-xs text-muted">{staff && staff.length > 0 ? t('dashboard.resumen_v.recipientListHint') : t('dashboard.resumen_v.recipientHint')}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted" htmlFor="resumen-canal">{t('dashboard.resumen_v.channel')}</label>
            <select id="resumen-canal" value={canalId} onChange={(e) => setCanalId(e.target.value)} className={field}>
              <option value="">{t('dashboard.resumen_v.dmOnly')}</option>
              {canalesTexto.map((c) => <option key={c.id} value={c.id}># {c.nombre || c.name}</option>)}
              <OpcionCrear tipo="canal" />
            </select>
          </div>
        </div>
      </Plegable>

      {/* 3. Guardar y probar */}
      <div data-help="resumen-acciones" className="flex flex-wrap items-center gap-2.5">
        {!seGuardaSolo(autoguardado) && (
          <button type="button" onClick={guardar}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90">
            <Save size={16} /> {t('dashboard.resumen_v.save')}
          </button>
        )}
        <EstadoAutoguardado estado={autoguardado} />
        <button type="button" onClick={probar} disabled={enviando}
          className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:opacity-50">
          {enviando ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {t('dashboard.resumen_v.test')}
        </button>
        {estado === 'guardado' && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.resumen_v.saved')}</span>}
      </div>
      {aviso && <p role="status" className="flex items-center gap-1.5 text-sm font-semibold text-fg"><AlertTriangle size={15} className="text-warning" /> {aviso}</p>}

      {/* 4. Cómo es el parte (utils/resumenDiario.js: construirEmbed), con cifras de ejemplo */}
      <Plegable id="resumen-previa" emoji="👀" titulo={t('dashboard.resumen_v.prevTitle')} sub={t('dashboard.resumen_v.prevHint')}>
        <div data-help="resumen-previa" className={card}>
          <VistaDiscord embed={{
            titulo: `📊 ${t('dashboard.resumen_v.prevName')}`, descripcion: t('dashboard.resumen_v.prevDesc'), color: configServidor?.colorEmbed || '#5865F2',
            campos: ['Members', 'Growth', 'Activity', 'Voice', 'Tickets', 'Mod', 'Levels'].map((k) => ({ nombre: t(`dashboard.resumen_v.prev${k}`), valor: t(`dashboard.resumen_v.prev${k}Val`), inline: true }))
              .concat([{ nombre: t('dashboard.resumen_v.prevTips'), valor: t('dashboard.resumen_v.prevTipsVal') }]),
          }} />
        </div>
      </Plegable>
    </div>
  );
}
