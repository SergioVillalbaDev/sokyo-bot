// Comunidad · Dinámicas — mini-juegos automáticos para mantener vivo el servidor.
// Una tarjeta plegable por dinámica; cada una guarda su trozo de config por su
// cuenta (dash.guardarDinamicas({ [clave]: {...} })). De momento se muestra solo
// la recompensa en XP (el oro está cableado en el backend pero oculto aquí).
import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Info, Plus, Trash2, Sparkles, ListPlus,
} from 'lucide-react';
import { SubirImagen } from './comunidadShared.jsx';
import { OpcionCrear } from '../CrearAlVuelo';
import Plegable from '../Plegable';
import VistaDiscord from '../VistaDiscord';
import { API_URL } from '../../../lib/api';
import { useAutoguardado } from '../../../hooks/useAutoguardado';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import EstadoAutoguardado from '../EstadoAutoguardado';

const card = 'rounded-3xl border border-line bg-card shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';
const label = 'mb-1.5 block text-sm font-semibold text-fg';

// Valores por defecto (espejo del esquema) para tener inputs controlados aunque
// el servidor aún no tenga la dinámica guardada.
const m = (texto = '') => ({ texto, imagen: null });
const DEFAULTS = {
  qotd: { activo: false, canalId: '', hora: 12, xp: 50, mencionRolId: '', preguntas: [], mensajes: { pregunta: m(), acierto: m('⭐ {user} was the first to answer! +{xp} XP 🎉') } },
  gota: { activo: false, canalId: '', cadaMin: 120, ventanaSeg: 60, xp: 75, emoji: '🪙', mensajes: { anuncio: m('React with {emoji} to grab **{xp} XP**!\nOnly the first one gets it. Quick! ⚡'), acierto: m('{emoji} {user} grabbed the drop and wins **{xp} XP**! 🎉'), fallo: m('Nobody grabbed it in time… 😢') } },
  contador: { activo: false, canalId: '', repetirUsuario: false, xp: 1, borrarErrores: true, mensajes: { acierto: m(''), fallo: m('💥 The count broke! The correct number was **{number}**. Start over from **1**!') } },
  trivia: { activo: false, canalId: '', hora: 18, xp: 30, segundos: 30, mensajes: { pregunta: m(), acierto: m('✅ Correct! +{xp} XP'), fallo: m('❌ Wrong answer. Better luck next time!') } },
  reto: { activo: false, canalId: '', objetivo: 20, xp: 40, avisarCanalId: '', mensajes: { acierto: m('🎯 {user} completed the daily challenge! +{xp} XP · Streak 🔥 **{streak}** day(s).') } },
  tesoro: { activo: false, canalId: '', palabra: '', xp: 60, unaVez: true, encontrada: false, mensajes: { acierto: m('🏆 {user} found the secret word!') } },
  miembroSemana: { activo: false, canalId: '', rolId: '', dia: 1, hora: 12, xp: 200, mensajes: { anuncio: m('Congrats {user}! You were the most active member of the week with **{messages}** messages.') } },
  logros: { activo: false, canalId: '', hitosMiembros: [100, 250, 500, 1000, 5000], hitosNivel: [10, 25, 50, 100], mensajes: { miembros: m('We’re now **{members}** members in **{server}**! Thanks for being here 💜'), nivel: m('{user} is the first to reach **level {level}**! 🚀') } },
};

// Slots de mensaje por dinámica y placeholders disponibles en cada uno.
const SLOTS_POR_DIN = {
  qotd: ['pregunta', 'acierto'],
  gota: ['anuncio', 'acierto', 'fallo'],
  contador: ['acierto', 'fallo'],
  trivia: ['pregunta', 'acierto', 'fallo'],
  reto: ['acierto'],
  tesoro: ['acierto'],
  miembroSemana: ['anuncio'],
  logros: ['miembros', 'nivel'],
};
const VARS = {
  qotd: { pregunta: [], acierto: ['user', 'xp'] },
  gota: { anuncio: ['emoji', 'xp'], acierto: ['user', 'xp', 'emoji'], fallo: ['emoji'] },
  contador: { acierto: ['user', 'numero'], fallo: ['user', 'numero'] },
  trivia: { pregunta: [], acierto: ['user', 'xp'], fallo: ['user'] },
  reto: { acierto: ['user', 'xp', 'racha'] },
  tesoro: { acierto: ['user', 'palabra'] },
  miembroSemana: { anuncio: ['user', 'xp', 'mensajes'] },
  logros: { miembros: ['miembros', 'servidor'], nivel: ['user', 'nivel'] },
};

const ORDEN = ['qotd', 'gota', 'contador', 'trivia', 'reto', 'tesoro', 'miembroSemana', 'logros'];
// Las que funcionan solas en casi cualquier servidor (sin preparar preguntas ni palabras). El contador NO:
// convierte su canal en «solo números» (borra lo demás), así que necesita un canal propio.
const RECOMENDADAS = ['gota', 'reto', 'logros'];
const CANAL_PROPIO = new Set(['contador']);
const EMOJI = { qotd: '❓', gota: '🪙', contador: '🔢', trivia: '🧠', reto: '⚡', tesoro: '🗝️', miembroSemana: '🌟', logros: '🏅' };

// --- Campos reutilizables ---
function Toggle({ checked, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded accent-brand" />
      <span className="text-sm text-fg">{children}</span>
    </label>
  );
}

function CanalSelect({ value, onChange, canales, placeholder, allowAny }) {
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)} className={input}>
      <option value="">{allowAny ? placeholder : `— ${placeholder} —`}</option>
      {canales.map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
      <OpcionCrear tipo="canal" />
    </select>
  );
}

export default function DinamicasView({ dash }) {
  const { t } = useTranslation();
  const { configServidor, canales = [], roles = [], guardarDinamicas, subirImagen } = dash;

  const [form, setForm] = useState({});
  // 2.8.2: se guarda solo, como el resto del panel. `guardado` = cómo está cada dinámica en el servidor
  // (JSON), para mandar solo las que han cambiado.
  const guardado = useRef({});

  // Copia lo del servidor al formulario (sin pisar lo escrito: hooks/useDesdeServidor.js).
  useDesdeServidor(configServidor, () => {
    const d = configServidor?.dinamicas || {};
    const next = {};
    for (const k of ORDEN) next[k] = { ...DEFAULTS[k], ...(d[k] || {}) };
    guardado.current = Object.fromEntries(ORDEN.map((k) => [k, JSON.stringify(next[k])]));
    setForm(next);
  });

  const set = (dyn, campo, valor) => setForm((f) => ({ ...f, [dyn]: { ...f[dyn], [campo]: valor } }));
  // Setter para un campo (texto/imagen) de un mensaje concreto de la dinámica.
  const setMsg = (dyn, slot, campo, valor) => {
    setForm((f) => ({
      ...f,
      [dyn]: { ...f[dyn], mensajes: { ...f[dyn].mensajes, [slot]: { ...(f[dyn].mensajes?.[slot] || {}), [campo]: valor } } },
    }));
  };
  const [errorGuardar, setErrorGuardar] = useState('');

  const guardar = async () => {
    const cambiadas = ORDEN.filter((k) => form[k] && JSON.stringify(form[k]) !== guardado.current[k]);
    if (!cambiadas.length) return true;
    const enviado = Object.fromEntries(cambiadas.map((k) => [k, form[k]]));
    const r = await guardarDinamicas(enviado);
    if (r === true) {
      for (const k of cambiadas) guardado.current[k] = JSON.stringify(enviado[k]);
      setErrorGuardar('');
      return true;
    }
    setErrorGuardar(r?.error || t('dashboard.dinamicas_v.error'));
    return false;
  };
  // Borrador en este dispositivo y autoguardado (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado(form, guardar, { listo: !!form.qotd, borrador: 'dinamicas', restaurar: setForm });

  // «Encender las recomendadas»: las 3 que funcionan solas en casi cualquier servidor, en un mismo canal.
  const [canalComun, setCanalComun] = useState('');
  const encenderRecomendadas = () => {
    if (!canalComun) return;
    setForm((f) => {
      const n = { ...f };
      for (const k of RECOMENDADAS) n[k] = { ...n[k], activo: true, canalId: n[k].canalId || canalComun };
      return n;
    });
  };
  const ponerCanalATodas = () => {
    if (!canalComun) return;
    setForm((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, CANAL_PROPIO.has(k) ? v : { ...v, canalId: canalComun }])));
  };

  const dias = t('dashboard.dinamicas_v.days', { returnObjects: true });

  if (!form.qotd) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;

  // Cuerpo de cada dinámica (campos propios). Devuelve JSX.
  const cuerpos = {
    qotd: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('qotd', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.hour')}</span><input type="number" min={0} max={23} value={f.hora} onChange={(e) => set('qotd', 'hora', e.target.value)} className={input} /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('qotd', 'xp', e.target.value)} className={input} /></div>
          <div>
            <span className={label}>{t('dashboard.dinamicas_v.qotdMention')}</span>
            <select value={f.mencionRolId || ''} onChange={(e) => set('qotd', 'mencionRolId', e.target.value)} className={input}>
              <option value="">{t('dashboard.dinamicas_v.roleNone')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
          </div>
        </div>
        <div>
          <span className={label}>{t('dashboard.dinamicas_v.qotdQuestions')}</span>
          <textarea
            rows={5}
            value={(f.preguntas || []).join('\n')}
            onChange={(e) => set('qotd', 'preguntas', e.target.value.split('\n'))}
            className={input}
            placeholder={t('dashboard.dinamicas_v.qotdQuestionsPh')}
          />
          <p className="mt-1 text-xs text-muted">{t('dashboard.dinamicas_v.qotdQuestionsHint', { n: (f.preguntas || []).filter((q) => q.trim()).length })}</p>
        </div>
      </div>
    ),
    gota: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('gota', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.gotaEmoji')}</span><input value={f.emoji} onChange={(e) => set('gota', 'emoji', e.target.value)} className={input} maxLength={8} /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><span className={label}>{t('dashboard.dinamicas_v.gotaEvery')}</span><input type="number" min={1} value={f.cadaMin} onChange={(e) => set('gota', 'cadaMin', e.target.value)} className={input} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.gotaWindow')}</span><input type="number" min={5} value={f.ventanaSeg} onChange={(e) => set('gota', 'ventanaSeg', e.target.value)} className={input} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('gota', 'xp', e.target.value)} className={input} /></div>
        </div>
      </div>
    ),
    contador: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('contador', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('contador', 'xp', e.target.value)} className={input} /></div>
        </div>
        <div className="space-y-2">
          <Toggle checked={f.repetirUsuario} onChange={(v) => set('contador', 'repetirUsuario', v)}>{t('dashboard.dinamicas_v.contadorRepeat')}</Toggle>
          <Toggle checked={f.borrarErrores} onChange={(v) => set('contador', 'borrarErrores', v)}>{t('dashboard.dinamicas_v.contadorDelete')}</Toggle>
        </div>
      </div>
    ),
    trivia: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('trivia', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.hour')}</span><input type="number" min={0} max={23} value={f.hora} onChange={(e) => set('trivia', 'hora', e.target.value)} className={input} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('trivia', 'xp', e.target.value)} className={input} /></div>
        </div>
        <div><span className={label}>{t('dashboard.dinamicas_v.triviaSeconds')}</span><input type="number" min={5} value={f.segundos} onChange={(e) => set('trivia', 'segundos', e.target.value)} className={`${input} sm:max-w-[200px]`} /></div>
        <TriviaBanco dash={dash} />
      </div>
    ),
    reto: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.retoChannel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('reto', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.anyChannel')} allowAny /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.retoGoal')}</span><input type="number" min={1} value={f.objetivo} onChange={(e) => set('reto', 'objetivo', e.target.value)} className={input} /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('reto', 'xp', e.target.value)} className={input} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.retoNotify')}</span><CanalSelect value={f.avisarCanalId} onChange={(v) => set('reto', 'avisarCanalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.retoNotifyPh')} allowAny /></div>
        </div>
      </div>
    ),
    tesoro: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.tesoroWord')}</span><input value={f.palabra} onChange={(e) => set('tesoro', 'palabra', e.target.value)} className={input} placeholder={t('dashboard.dinamicas_v.tesoroWordPh')} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.tesoroChannel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('tesoro', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.anyChannel')} allowAny /></div>
        </div>
        <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('tesoro', 'xp', e.target.value)} className={`${input} sm:max-w-[200px]`} /></div>
        <Toggle checked={f.unaVez} onChange={(v) => set('tesoro', 'unaVez', v)}>{t('dashboard.dinamicas_v.tesoroOnce')}</Toggle>
        {f.encontrada && <p className="text-xs text-warning">{t('dashboard.dinamicas_v.tesoroFound')}</p>}
      </div>
    ),
    miembroSemana: (f) => (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('miembroSemana', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <div>
            <span className={label}>{t('dashboard.dinamicas_v.msRole')}</span>
            <select value={f.rolId || ''} onChange={(e) => set('miembroSemana', 'rolId', e.target.value)} className={input}>
              <option value="">{t('dashboard.dinamicas_v.roleNone')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <span className={label}>{t('dashboard.dinamicas_v.msDay')}</span>
            <select value={f.dia} onChange={(e) => set('miembroSemana', 'dia', parseInt(e.target.value, 10))} className={input}>
              {Array.isArray(dias) && dias.map((d, i) => <option key={i} value={i}>{d}</option>)}
            </select>
          </div>
          <div><span className={label}>{t('dashboard.dinamicas_v.hour')}</span><input type="number" min={0} max={23} value={f.hora} onChange={(e) => set('miembroSemana', 'hora', e.target.value)} className={input} /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.xp')}</span><input type="number" min={0} value={f.xp} onChange={(e) => set('miembroSemana', 'xp', e.target.value)} className={input} /></div>
        </div>
      </div>
    ),
    logros: (f) => (
      <div className="space-y-4">
        <div><span className={label}>{t('dashboard.dinamicas_v.channel')}</span><CanalSelect value={f.canalId} onChange={(v) => set('logros', 'canalId', v)} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><span className={label}>{t('dashboard.dinamicas_v.logrosMembers')}</span><input value={(f.hitosMiembros || []).join(', ')} onChange={(e) => set('logros', 'hitosMiembros', parseNums(e.target.value))} className={input} placeholder="100, 250, 500" /></div>
          <div><span className={label}>{t('dashboard.dinamicas_v.logrosLevels')}</span><input value={(f.hitosNivel || []).join(', ')} onChange={(e) => set('logros', 'hitosNivel', parseNums(e.target.value))} className={input} placeholder="10, 25, 50" /></div>
        </div>
        <p className="text-xs text-muted">{t('dashboard.dinamicas_v.logrosHint')}</p>
      </div>
    ),
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.dinamicas_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.dinamicas_v.note')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <EstadoAutoguardado estado={autoguardado} />
        {errorGuardar && <span role="alert" className="text-sm font-semibold text-danger">{errorGuardar}</span>}
      </div>

      {/* 2.8.2: un canal para todas y «Encender las recomendadas» */}
      <div data-help="dinamicas-rapido" className={`${card} space-y-3 p-4 sm:p-5`}>
        <div>
          <p className="font-bold text-fg">{t('dashboard.dinamicas_v.rapido.titulo')}</p>
          <p className="text-xs text-muted">{t('dashboard.dinamicas_v.rapido.sub', { lista: RECOMENDADAS.map((k) => t(`dashboard.dinamicas_v.items.${k}.name`)).join(', ') })}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="sm:w-64"><CanalSelect value={canalComun} onChange={setCanalComun} canales={canales} placeholder={t('dashboard.dinamicas_v.channelPh')} /></div>
          <button type="button" onClick={encenderRecomendadas} disabled={!canalComun} className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-soft disabled:opacity-50">
            <Sparkles size={15} /> {t('dashboard.dinamicas_v.rapido.encender')}
          </button>
          <button type="button" onClick={ponerCanalATodas} disabled={!canalComun} className="rounded-2xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-fg hover:border-brand disabled:opacity-50">
            {t('dashboard.dinamicas_v.rapido.canalTodas')}
          </button>
        </div>
        {!canalComun && <p className="text-xs text-muted">{t('dashboard.dinamicas_v.rapido.falta')}</p>}
      </div>

      {/* CAL-0056: cada dinámica en su bloque (<Plegable>), con su estado en la cabecera y en «En esta sección». */}
      <div data-help="dinamicas-lista" className="space-y-3">
        {ORDEN.map((dyn) => {
          const f = form[dyn];
          return (
            <Plegable key={dyn} id={`dinamica-${dyn}`} emoji={EMOJI[dyn]} abierto={dyn === 'qotd'}
              titulo={t(`dashboard.dinamicas_v.items.${dyn}.name`)} sub={t(`dashboard.dinamicas_v.items.${dyn}.desc`)}
              resumen={f.activo ? t('dashboard.dinamicas_v.on') : t('dashboard.dinamicas_v.off')} estado={f.activo ? 'on' : 'off'}>
              <div className={`${card} p-4 sm:p-5`}>
                <div className="mb-4">
                  <Toggle checked={f.activo} onChange={(v) => set(dyn, 'activo', v)}>
                    <span className="font-semibold">{t('dashboard.dinamicas_v.active')}</span>
                  </Toggle>
                </div>

                {cuerpos[dyn](f)}

                <MensajesSection dyn={dyn} f={f} setMsg={setMsg} subirImagen={subirImagen} t={t} />

              </div>
            </Plegable>
          );
        })}
      </div>
    </div>
  );
}

function parseNums(str) {
  return String(str).split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n) && n > 0);
}

// Cómo sale cada mensaje en Discord (utils/dinamicas.js): unos van en un embed con su título
// y otros como texto suelto (o con la imagen dentro de un embed: payloadMensaje).
function PreviaSlot({ dyn, slot, msg, f, t }) {
  const d = (k, o) => t(`dashboard.dinamicas_v.${k}`, o);
  const xp = f.xp ?? 50;
  const emoji = f.emoji || '🪙';
  const variables = {
    user: '@Alex', xp, emoji, numero: 42, number: 42, racha: 3, streak: 3, palabra: f.palabra || d('prevWord'), word: f.palabra || d('prevWord'),
    mensajes: 412, messages: 412, miembros: 1000, members: 1000, servidor: 'Nébula Gaming', server: 'Nébula Gaming', nivel: 25, level: 25,
  };
  const texto = msg.texto || '';
  const imagen = msg.imagen ? (msg.imagen.startsWith('/uploads/') ? `${API_URL}${msg.imagen}` : msg.imagen) : '';
  const color = '#5865F2';
  const clave = `${dyn}.${slot}`;
  const embeds = {
    'qotd.pregunta': { titulo: d('prevQotdTitle'), descripcion: `${texto ? `${texto}\n\n` : ''}${d('prevQotdSample')}`, pie: d('prevQotdFooter', { xp }) },
    'gota.anuncio': { titulo: `${emoji} ${d('prevGoldTitle')}`, descripcion: texto },
    'gota.fallo': { titulo: `${emoji} ${d('prevGoldTitle')}`, descripcion: texto, color: '#95a5a6' },
    'trivia.pregunta': { titulo: d('prevTriviaTitle'), descripcion: `${texto ? `${texto}\n\n` : ''}${d('prevTriviaSample')}`, pie: d('prevTriviaFooter', { seg: f.segundos ?? 30, xp }) },
    'miembroSemana.anuncio': { titulo: d('prevWeekTitle'), descripcion: texto },
    'logros.miembros': { titulo: d('prevMilestoneTitle'), descripcion: texto },
    'logros.nivel': { titulo: d('prevLevelTitle'), descripcion: texto },
  }[clave];
  const sinNada = !texto && !imagen && !embeds?.titulo;
  const vacio = clave === 'contador.acierto' ? d('prevNothing') : d('prevEmpty');
  let props;
  if (embeds) {
    props = { embed: { color, imagen, ...embeds }, texto: clave === 'miembroSemana.anuncio' ? '@Alex' : '',
      botones: clave === 'trivia.pregunta' ? [].concat(d('prevTriviaOptions', { returnObjects: true })).filter((o) => typeof o === 'string').map((o) => ({ texto: o, estilo: 'gris' })) : [] };
  } else if (imagen) {
    props = { embed: { descripcion: texto, color, imagen } };
  } else {
    props = { texto };
  }
  return <VistaDiscord className="mt-2" variables={variables} vacio={sinNada || (!texto && !imagen) ? vacio : ''} {...props} />;
}

// Sección "Mensajes": un editor (texto + imagen/GIF por link o PC) por cada slot
// que tiene la dinámica (acierto, fallo, anuncio…).
function MensajesSection({ dyn, f, setMsg, subirImagen, t }) {
  const slots = SLOTS_POR_DIN[dyn] || [];
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h4 className="mb-3 text-sm font-bold text-fg">{t('dashboard.dinamicas_v.msgSection')}</h4>
      <div className="space-y-3">
        {slots.map((slot) => {
          const msg = f.mensajes?.[slot] || {};
          const vars = VARS[dyn]?.[slot] || [];
          const esContadorAcierto = dyn === 'contador' && slot === 'acierto';
          return (
            <div key={slot} className="rounded-xl border border-line bg-bg p-3">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="text-xs font-semibold text-fg">{t(`dashboard.dinamicas_v.slots.${slot}`)}</span>
                {vars.length > 0 && (
                  <span className="text-[10px] text-muted">{t('dashboard.dinamicas_v.msgVars')}: {vars.map((v) => `{${v}}`).join(' ')}</span>
                )}
              </div>
              <textarea
                rows={2}
                value={msg.texto || ''}
                onChange={(e) => setMsg(dyn, slot, 'texto', e.target.value)}
                className={input}
                maxLength={1000}
                placeholder={esContadorAcierto ? t('dashboard.dinamicas_v.contadorAciertoHint') : t('dashboard.dinamicas_v.msgTextPh')}
              />
              <div className="mt-2">
                <SubirImagen value={msg.imagen || ''} onChange={(v) => setMsg(dyn, slot, 'imagen', v)} subirImagen={subirImagen} titulo={t('dashboard.dinamicas_v.msgImage')} />
              </div>
              <PreviaSlot dyn={dyn} slot={slot} msg={msg} f={f} t={t} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Sub-bloque: banco de preguntas de la trivia (crear / borrar).
function TriviaBanco({ dash }) {
  const { t } = useTranslation();
  const { trivia = [], crearTrivia, eliminarTrivia } = dash;
  const [pregunta, setPregunta] = useState('');
  const [opciones, setOpciones] = useState(['', '']);
  const [correcta, setCorrecta] = useState(0);
  const [estado, setEstado] = useState('');

  const setOp = (i, v) => setOpciones((o) => o.map((x, idx) => (idx === i ? v : x)));
  const addOp = () => setOpciones((o) => (o.length < 4 ? [...o, ''] : o));
  const delOp = (i) => setOpciones((o) => o.filter((_, idx) => idx !== i));

  // 2.8.2: muchas de golpe, una por línea: «pregunta | correcta | falsa | falsa».
  const [lote, setLote] = useState(null); // null = cerrado; texto si está abierto
  const [resLote, setResLote] = useState('');
  const lineasLote = (lote || '').split('\n').map((l) => l.split('|').map((x) => x.trim()).filter(Boolean)).filter((p) => p.length);
  const anadirLote = async () => {
    setEstado('saving');
    let hechas = 0; const malas = [];
    for (const partes of lineasLote) {
      const [preg, ...resp] = partes;
      // La correcta es la primera que se escribe: se barajan para que no salga siempre en el primer botón.
      const ops = resp.slice(0, 4).map((x) => x.slice(0, 100));
      const barajadas = [...ops].sort(() => Math.random() - 0.5);
      const r = ops.length >= 2 ? await crearTrivia({ pregunta: preg.slice(0, 300), opciones: barajadas, correcta: barajadas.indexOf(ops[0]) }) : { error: true };
      if (r?.error) malas.push(partes.join(' | ')); else hechas++;
    }
    setEstado('');
    setLote(malas.length ? malas.join('\n') : null);
    setResLote([hechas ? t('dashboard.dinamicas_v.lote.hechas', { n: hechas }) : '', malas.length ? t('dashboard.dinamicas_v.lote.fallos', { n: malas.length }) : ''].filter(Boolean).join(' '));
  };

  const crear = async () => {
    setEstado('saving');
    const ops = opciones.map((o) => o.trim()).filter(Boolean);
    const r = await crearTrivia({ pregunta, opciones: ops, correcta: Math.min(correcta, ops.length - 1) });
    if (r?.error) { setEstado(`error:${r.error}`); return; }
    setPregunta(''); setOpciones(['', '']); setCorrecta(0); setEstado('');
  };

  return (
    <div className="rounded-2xl border border-line bg-bg p-4">
      <h4 className="mb-3 font-bold text-fg">{t('dashboard.dinamicas_v.triviaBank')}</h4>

      {trivia.length === 0 ? (
        <p className="py-3 text-center text-sm italic text-muted">{t('dashboard.dinamicas_v.triviaEmpty')}</p>
      ) : (
        <div className="mb-4 space-y-2">
          {trivia.map((q) => (
            <div key={q._id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm text-fg">{q.pregunta}</p>
                <p className="truncate text-xs text-muted">{q.opciones?.[q.correcta]} ✓</p>
              </div>
              <button type="button" onClick={() => eliminarTrivia(q._id)} aria-label={t('dashboard.dinamicas_v.triviaDelete')} title={t('dashboard.dinamicas_v.triviaDelete')} className="shrink-0 rounded-lg p-1.5 text-muted transition-colors hover:text-danger"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <input value={pregunta} onChange={(e) => setPregunta(e.target.value)} className={input} placeholder={t('dashboard.dinamicas_v.triviaQuestionPh')} maxLength={300} />
        {opciones.map((op, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name="trivia-correcta" checked={correcta === i} onChange={() => setCorrecta(i)} className="h-4 w-4 accent-brand" title={t('dashboard.dinamicas_v.triviaCorrect')} />
            <input value={op} onChange={(e) => setOp(i, e.target.value)} className={input} placeholder={`${t('dashboard.dinamicas_v.triviaOption')} ${i + 1}`} maxLength={100} />
            {opciones.length > 2 && <button type="button" onClick={() => delOp(i)} className="shrink-0 rounded-xl border border-line px-2.5 py-2 text-muted hover:text-danger"><Trash2 size={13} /></button>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          {opciones.length < 4 && (
            <button type="button" onClick={addOp} className="flex items-center gap-1.5 rounded-xl border border-dashed border-line px-3 py-1.5 text-xs text-muted hover:border-brand hover:text-brand">
              <Plus size={13} /> {t('dashboard.dinamicas_v.triviaAddOption')}
            </button>
          )}
          <button
            type="button"
            onClick={crear}
            disabled={estado === 'saving' || !pregunta.trim() || opciones.filter((o) => o.trim()).length < 2}
            className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-on-brand disabled:opacity-50"
          >
            <Plus size={13} /> {t('dashboard.dinamicas_v.triviaAdd')}
          </button>
          {estado.startsWith('error:') && <span className="text-xs font-semibold text-danger">{estado.slice(6)}</span>}
          {lote === null && (
            <button type="button" onClick={() => { setLote(''); setResLote(''); }} className="ml-auto flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:border-brand hover:text-brand">
              <ListPlus size={13} /> {t('dashboard.dinamicas_v.lote.abrir')}
            </button>
          )}
        </div>
        {resLote && <p role="status" className="text-xs font-semibold text-fg">{resLote}</p>}
        {lote !== null && (
          <div className="mt-2 space-y-2 rounded-xl border border-line bg-card p-3">
            <p className="text-sm font-bold text-fg">{t('dashboard.dinamicas_v.lote.titulo')}</p>
            <p className="text-xs text-muted">{t('dashboard.dinamicas_v.lote.ayuda')}</p>
            <textarea rows={5} value={lote} onChange={(e) => setLote(e.target.value)} className={input} aria-label={t('dashboard.dinamicas_v.lote.titulo')} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={anadirLote} disabled={estado === 'saving' || !lineasLote.length} className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-on-brand disabled:opacity-50">
                <Plus size={13} /> {t('dashboard.dinamicas_v.lote.boton', { n: lineasLote.length })}
              </button>
              <button type="button" onClick={() => setLote(null)} className="rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-fg">{t('dashboard.dinamicas_v.lote.cerrar')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
