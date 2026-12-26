// Vista del Automoderador — filtros automáticos de mensajes + defensa de
// entradas (anti-raid, cuentas nuevas) + anti-estafas, todo con presets.
import { useState } from 'react';
import { apiFetch, procesarRespuesta } from '../../../lib/api';
import Plegable from '../Plegable';
import EnVistazo from '../EnVistazo';
import { useTranslation } from 'react-i18next';
import {
  Save, Check, Info, Power, MessageSquareWarning, Link2, Link,
  Repeat2, AtSign, CaseUpper, ShieldOff, Hash, Banknote, Siren, UserPlus,
  Sparkles, Crown,
} from 'lucide-react';
import { PRESETS } from '../../../automodPresets';
import { useAutoguardado, seGuardaSolo } from '../../../hooks/useAutoguardado';
import EstadoAutoguardado from '../EstadoAutoguardado';
import { useDesdeServidor } from '../../../hooks/useDesdeServidor';
import VistaDiscord from '../VistaDiscord';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const colorVisible = (c) => (!c || c === '#000000' ? '#99AAB5' : c);

// Conjuntos de acciones según el contexto.
const ACC_MSG = ['borrar', 'aviso', 'timeout', 'expulsion', 'ban'];   // filtros de mensajes
const ACC_RAID = ['kick', 'ban', 'timeout'];                          // raiders
const ACC_MIEMBRO = ['alerta', 'timeout', 'kick', 'ban'];             // cuentas nuevas

// Estructura por defecto (refleja los defaults del modelo ServidorConfig.automod).
const POR_DEFECTO = {
  activo: false, preset: '', avisarEnCanal: true, canalAlertasId: null,
  rolesExentos: [], canalesExentos: [],
  ia: {
    activo: false, accion: 'borrar', timeoutMin: 10, sensibilidad: 'media', minLongitud: 12,
    categorias: { toxicidad: true, acoso: true, amenazas: true, nsfw: true, autolesion: true },
  },
  palabras: { activo: false, lista: [], accion: 'borrar', timeoutMin: 10 },
  invitaciones: { activo: false, accion: 'borrar', timeoutMin: 10 },
  enlaces: { activo: false, accion: 'borrar', timeoutMin: 10, listaBlanca: [] },
  spam: { activo: false, accion: 'timeout', timeoutMin: 5, maxMensajes: 5, enSegundos: 5, repetidos: true },
  menciones: { activo: false, accion: 'borrar', timeoutMin: 10, max: 5, bloquearEveryone: true },
  mayusculas: { activo: false, accion: 'borrar', timeoutMin: 5, porcentaje: 70, minLongitud: 10 },
  estafas: { activo: false, accion: 'ban', timeoutMin: 60, palabrasClave: [], conEnlace: true, conImagen: true, nitroFalso: true, borrarHoras: 1 },
  antiRaid: { activo: false, uniones: 8, enSegundos: 10, accion: 'kick', timeoutMin: 60, edadMinHoras: 0, lockdownMin: 10 },
  cuentasNuevas: { activo: false, edadMinHoras: 72, sinAvatar: true, accion: 'alerta', timeoutMin: 60, asignarRolId: null },
};

const MODULOS = ['ia', 'palabras', 'invitaciones', 'enlaces', 'spam', 'menciones', 'mayusculas', 'estafas', 'antiRaid', 'cuentasNuevas'];

// Combina los valores guardados (o un preset) con los defaults.
function fusionar(guardado) {
  const g = guardado || {};
  const out = { ...POR_DEFECTO, ...g };
  for (const k of MODULOS) out[k] = { ...POR_DEFECTO[k], ...(g[k] || {}) };
  // La IA lleva un objeto anidado (categorias): hay que fusionarlo aparte.
  out.ia.categorias = { ...POR_DEFECTO.ia.categorias, ...((g.ia && g.ia.categorias) || {}) };
  out.rolesExentos = g.rolesExentos || [];
  out.canalesExentos = g.canalesExentos || [];
  return out;
}

// Categorías de moderación por IA (clave -> orden de aparición en la tarjeta).
const CATEGORIAS_IA = ['toxicidad', 'acoso', 'amenazas', 'nsfw', 'autolesion'];
const SENSIBILIDADES = ['baja', 'media', 'alta'];

// --- Subcomponentes reutilizables (a nivel de módulo por react-hooks v7) ---

// CAL-0142: con `etiqueta`, el lector de pantalla dice de qué es el interruptor.
function Toggle({ on, onChange, etiqueta }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      role="switch"
      aria-checked={on}
      aria-label={etiqueta}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-brand' : 'bg-line'}`}
    >
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}

function NumField({ label, value, onChange, min = 1, max }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          let n = parseInt(e.target.value, 10);
          if (!Number.isFinite(n)) n = min;
          n = Math.max(min, max != null ? Math.min(max, n) : n);
          onChange(n);
        }}
        className="w-20 rounded-xl border border-line bg-bg px-2.5 py-1.5 text-sm text-fg focus:border-brand focus:outline-none"
      />
    </label>
  );
}

function ToggleRow({ label, on, onChange }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted">{label}</span>
      <Toggle on={on} onChange={onChange} etiqueta={typeof label === 'string' ? label : undefined} />
    </label>
  );
}

// Selector de acción + (si es timeout) minutos de aislamiento.
function AccionSelect({ opciones, accion, timeoutMin, onAccion, onTimeout }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-muted">
        <span>{t('dashboard.automod_v.action')}</span>
        <select
          value={accion}
          onChange={(e) => onAccion(e.target.value)}
          className="rounded-xl border border-line bg-bg px-2.5 py-1.5 text-sm font-semibold text-fg focus:border-brand focus:outline-none"
        >
          {opciones.map((a) => <option key={a} value={a}>{t(`dashboard.automod_v.acc.${a}`)}</option>)}
        </select>
      </label>
      {accion === 'timeout' && (
        <NumField label={t('dashboard.automod_v.timeoutMin')} value={timeoutMin} onChange={onTimeout} />
      )}
    </div>
  );
}

// Tarjeta de un módulo: cabecera con toggle + (si activo) extras y acción.
// «Esto se bloquearía: …» (siempre visible, para entender la regla de un vistazo) y, con el filtro encendido,
// el aviso tal como sale en Discord (el texto es el de utils/automod.js). Las reglas de entrada (anti-raid,
// cuentas nuevas) no mandan aviso al canal: solo llevan el ejemplo.
function EjemploRegla({ regla, activo, avisar, palabra }) {
  const { t } = useTranslation();
  const k = `dashboard.automod_v.ej.${regla}`;
  const p = palabra || t(`${k}.palabra`, { defaultValue: '' });
  const aviso = t(`${k}.aviso`, { palabra: p, defaultValue: '' });
  return (
    <div className="mt-3 space-y-2">
      <div className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-danger">🚫 {t('dashboard.automod_v.ejTitulo')}</p>
        <p className="mt-1 break-words text-sm text-fg">
          {aviso && <span className="mr-1.5 font-semibold text-muted">{t('dashboard.automod_v.ejUsuario')}:</span>}
          {t(`${k}.msg`, { palabra: p })}
        </p>
      </div>
      {activo && aviso && (avisar ? (
        <div>
          <p className="mb-1.5 text-xs text-muted">{t('dashboard.automod_v.ejAviso')}</p>
          <VistaDiscord texto={`**@${t('dashboard.automod_v.ejUsuario')}** ⚠️ ${aviso}.`} />
        </div>
      ) : <p className="text-xs text-muted">{t('dashboard.automod_v.ejSinAviso')}</p>)}
    </div>
  );
}

function ModuloCard({ icon: Icon, titulo, desc, modulo, onChange, accionOpciones, children, danger, ejemplo }) {
  return (
    <div className={card}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-fg">
            <Icon size={18} className={danger ? 'text-danger' : 'text-brand'} /> {titulo}
          </h3>
          <p className="mt-0.5 text-xs text-muted">{desc}</p>
        </div>
        <Toggle on={modulo.activo} onChange={(v) => onChange({ ...modulo, activo: v })} etiqueta={typeof titulo === 'string' ? titulo : undefined} />
      </div>
      {ejemplo}
      {modulo.activo && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          {children}
          {accionOpciones && (
            <AccionSelect
              opciones={accionOpciones}
              accion={modulo.accion}
              timeoutMin={modulo.timeoutMin}
              onAccion={(v) => onChange({ ...modulo, accion: v })}
              onTimeout={(v) => onChange({ ...modulo, timeoutMin: v })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SelectorRoles({ roles, seleccion, onToggle, vacio }) {
  if (roles.length === 0) return <p className="text-sm italic text-muted">{vacio}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {roles.map((rol) => {
        const activo = seleccion.includes(rol.id);
        return (
          <button
            key={rol.id}
            type="button"
            onClick={() => onToggle(rol.id)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${activo ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorVisible(rol.color) }} />
            {rol.nombre}
            {activo && <Check size={14} className="text-brand" />}
          </button>
        );
      })}
    </div>
  );
}

function SelectorCanales({ canales, seleccion, onToggle, vacio }) {
  if (canales.length === 0) return <p className="text-sm italic text-muted">{vacio}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {canales.map((c) => {
        const activo = seleccion.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onToggle(c.id)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${activo ? 'sk-chip-activo' : 'border-line bg-bg text-muted hover:text-fg'}`}
          >
            <Hash size={13} className="opacity-70" />
            {c.nombre}
            {activo && <Check size={14} className="text-brand" />}
          </button>
        );
      })}
    </div>
  );
}

// Desplegable de selección única (canal o rol). value = id | null.
function SelectUno({ label, items, value, onChange, placeholder }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span>{label}</span>
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="max-w-[220px] rounded-xl border border-line bg-bg px-2.5 py-1.5 text-sm font-semibold text-fg focus:border-brand focus:outline-none"
      >
        <option value="">{placeholder}</option>
        {items.map((it) => <option key={it.id} value={it.id}>{it.nombre}</option>)}
      </select>
    </label>
  );
}

export default function AutomodView({ dash }) {
  const { t } = useTranslation();
  const { roles, canales, configServidor, guardarAutomod, esPremium, guildId } = dash;

  const [am, setAm] = useState(POR_DEFECTO);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  useDesdeServidor(configServidor, () => {
    if (configServidor) setAm(fusionar(configServidor.automod));
  });

  // Edita una clave de primer nivel. Al editar a mano se deselecciona el preset.
  const set = (clave, valor) => {
    setGuardado(false);
    setAm((prev) => ({ ...prev, [clave]: valor, preset: clave === 'preset' ? valor : '' }));
  };

  const aplicarPreset = (p) => {
    setGuardado(false);
    setAm(fusionar({ ...p.config, preset: p.id }));
  };

  const toggleEn = (clave) => (id) => {
    setGuardado(false);
    setAm((prev) => {
      const lista = prev[clave] || [];
      return { ...prev, preset: '', [clave]: lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id] };
    });
  };

  const guardar = async () => {
    setGuardando(true);
    const ok = await guardarAutomod(am);
    setGuardando(false);
    setGuardado(ok);
    return ok;
  };
  // Se guarda solo al dejar de tocar algo (hooks/useAutoguardado.js).
  const autoguardado = useAutoguardado(am, guardar, { listo: !!configServidor, borrador: 'automod', restaurar: setAm });

  const textoLista = (arr) => (arr || []).join('\n');
  const parseLista = (txt) => txt.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.automod_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.automod_v.note')}</p>
      </div>

      {/* Interruptor general + ajustes globales */}
      <div data-help="automod-master" className={card}>
        <div className="flex items-center justify-between gap-3">
          <EnVistazo titulo={t('dashboard.automod_v.masterTitle')} icono={Power} estado={am.activo ? 'on' : 'off'} nivel={2} />
          <h3 className="flex items-center gap-2 font-bold text-fg"><Power size={18} className="text-brand" /> {t('dashboard.automod_v.masterTitle')}</h3>
          <Toggle on={am.activo} onChange={(v) => set('activo', v)} etiqueta={t('dashboard.automod_v.masterTitle')} />
        </div>
        <p className="mt-1 text-xs text-muted">{t('dashboard.automod_v.masterDesc')}</p>
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <ToggleRow label={t('dashboard.automod_v.warnInChannel')} on={am.avisarEnCanal} onChange={(v) => set('avisarEnCanal', v)} />
          <SelectUno
            label={t('dashboard.automod_v.alertChannel')}
            items={canales}
            value={am.canalAlertasId}
            onChange={(v) => set('canalAlertasId', v)}
            placeholder={t('dashboard.automod_v.alertChannelNone')}
          />
          <p className="text-xs text-muted">{t('dashboard.automod_v.alertChannelHint')}</p>
        </div>
      </div>

      {/* Presets */}
      <div data-help="automod-presets" className={card}>
        <EnVistazo titulo={t('dashboard.automod_v.presetsTitle')} emoji="🎚️" resumen={am.preset ? t(`dashboard.automod_v.presets.${am.preset}.name`, { defaultValue: '' }) || null : null} />
        <h3 className="mb-1 font-bold text-fg">{t('dashboard.automod_v.presetsTitle')}</h3>
        <p className="mb-4 text-xs text-muted">{t('dashboard.automod_v.presetsDesc')}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map((p) => {
            const activo = am.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => aplicarPreset(p)}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${activo ? 'border-brand bg-brand/10' : 'border-line bg-bg hover:border-brand/50'}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{p.emoji}</span>
                  <span className="font-semibold text-fg">{t(`dashboard.automod_v.presets.${p.id}.name`)}</span>
                  {activo && <Check size={15} className="ml-auto text-brand" />}
                </div>
                <p className="mt-1 text-xs text-muted">{t(`dashboard.automod_v.presets.${p.id}.desc`)}</p>
              </button>
            );
          })}
        </div>
      </div>

      <Plegable id="automod-exentos" emoji="🙈" titulo={t('dashboard.automod_v.exemptTitle')} sub={t('dashboard.automod_v.exemptDesc')}>
      {/* Exenciones */}
      <div className={card}>
        <h3 className="mb-1 flex items-center gap-2 font-bold text-fg"><ShieldOff size={18} className="text-brand" /> {t('dashboard.automod_v.exemptTitle')}</h3>
        <p className="mb-4 text-xs text-muted">{t('dashboard.automod_v.exemptDesc')}</p>
        <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.automod_v.exemptRoles')}</p>
        <SelectorRoles roles={roles} seleccion={am.rolesExentos} onToggle={toggleEn('rolesExentos')} vacio={t('dashboard.automod_v.noRoles')} />
        <p className="mb-2 mt-4 text-sm font-semibold text-fg">{t('dashboard.automod_v.exemptChannels')}</p>
        <SelectorCanales canales={canales} seleccion={am.canalesExentos} onToggle={toggleEn('canalesExentos')} vacio={t('dashboard.automod_v.noChannels')} />
      </div>

      </Plegable>

      <Plegable id="automod-entradas" emoji="🚪" titulo={t('dashboard.automod_v.groupGuard')} sub={t('dashboard.plegable.entradasSub')}>
      {/* === DEFENSA DE ENTRADAS === */}
      <h4 data-help="automod-entradas" className="px-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted">{t('dashboard.automod_v.groupGuard')}</h4>

      <ModuloCard icon={Siren} danger titulo={t('dashboard.automod_v.raidTitle')} desc={t('dashboard.automod_v.raidDesc')} modulo={am.antiRaid} onChange={(m) => set('antiRaid', m)} ejemplo={<EjemploRegla regla="antiRaid" activo={am.antiRaid.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_RAID}>
        <div className="flex flex-wrap gap-4">
          <NumField label={t('dashboard.automod_v.raidJoins')} value={am.antiRaid.uniones} min={2} onChange={(v) => set('antiRaid', { ...am.antiRaid, uniones: v })} />
          <NumField label={t('dashboard.automod_v.raidSeconds')} value={am.antiRaid.enSegundos} onChange={(v) => set('antiRaid', { ...am.antiRaid, enSegundos: v })} />
          <NumField label={t('dashboard.automod_v.raidLockdown')} value={am.antiRaid.lockdownMin} onChange={(v) => set('antiRaid', { ...am.antiRaid, lockdownMin: v })} />
          <NumField label={t('dashboard.automod_v.raidAgeHours')} value={am.antiRaid.edadMinHoras} min={0} onChange={(v) => set('antiRaid', { ...am.antiRaid, edadMinHoras: v })} />
        </div>
        <p className="text-xs text-muted">{t('dashboard.automod_v.raidHint')}</p>
      </ModuloCard>

      <ModuloCard icon={UserPlus} titulo={t('dashboard.automod_v.newTitle')} desc={t('dashboard.automod_v.newDesc')} modulo={am.cuentasNuevas} onChange={(m) => set('cuentasNuevas', m)} ejemplo={<EjemploRegla regla="cuentasNuevas" activo={am.cuentasNuevas.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MIEMBRO}>
        <NumField label={t('dashboard.automod_v.newAgeHours')} value={am.cuentasNuevas.edadMinHoras} onChange={(v) => set('cuentasNuevas', { ...am.cuentasNuevas, edadMinHoras: v })} />
        <ToggleRow label={t('dashboard.automod_v.newNoAvatar')} on={am.cuentasNuevas.sinAvatar} onChange={(v) => set('cuentasNuevas', { ...am.cuentasNuevas, sinAvatar: v })} />
        <SelectUno
          label={t('dashboard.automod_v.newQuarantineRole')}
          items={roles}
          value={am.cuentasNuevas.asignarRolId}
          onChange={(v) => set('cuentasNuevas', { ...am.cuentasNuevas, asignarRolId: v })}
          placeholder={t('dashboard.automod_v.newNoRole')}
        />
        <p className="text-xs text-muted">{t('dashboard.automod_v.newHint')}</p>
      </ModuloCard>

      </Plegable>

      <Plegable id="automod-mensajes" emoji="💬" titulo={t('dashboard.automod_v.groupMessages')} sub={t('dashboard.plegable.mensajesSub')}>
      {/* === FILTROS DE MENSAJES === */}
      <h4 data-help="automod-mensajes" className="px-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted">{t('dashboard.automod_v.groupMessages')}</h4>

      {/* Moderación por IA (Pro): oculta mientras la IA esté apagada (utils/ia.js IA_ACTIVA). */}
      {configServidor && configServidor.iaActiva && (
      <div className="rounded-3xl border border-brand/40 bg-card p-5 shadow-soft ring-1 ring-brand/10">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex flex-wrap items-center gap-2 font-bold text-fg">
              <Sparkles size={18} className="text-brand" /> {t('dashboard.automod_v.ia.title')}
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-2 py-0.5 text-[10px] font-bold text-on-brand">
                <Crown size={10} /> Pro
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-muted">{t('dashboard.automod_v.ia.desc')}</p>
          </div>
          <Toggle on={am.ia.activo} onChange={(v) => set('ia', { ...am.ia, activo: v })} etiqueta={t('dashboard.automod_v.ia.title')} />
        </div>

        {esPremium === false && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-brand/30 bg-brand/5 px-3 py-2">
            <Crown size={14} className="mt-0.5 shrink-0 text-amber-400" />
            <p className="text-xs text-muted">{t('dashboard.automod_v.ia.proNote')}</p>
          </div>
        )}

        {am.ia.activo && (
          <div className="mt-4 space-y-4 border-t border-line pt-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-fg">{t('dashboard.automod_v.ia.categories')}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {CATEGORIAS_IA.map((c) => (
                  <ToggleRow
                    key={c}
                    label={t(`dashboard.automod_v.ia.cat.${c}`)}
                    on={!!am.ia.categorias[c]}
                    onChange={(v) => set('ia', { ...am.ia, categorias: { ...am.ia.categorias, [c]: v } })}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-muted">
              <span>{t('dashboard.automod_v.ia.sensitivity')}</span>
              <select
                value={am.ia.sensibilidad}
                onChange={(e) => set('ia', { ...am.ia, sensibilidad: e.target.value })}
                className="rounded-xl border border-line bg-bg px-2.5 py-1.5 text-sm font-semibold text-fg focus:border-brand focus:outline-none"
              >
                {SENSIBILIDADES.map((s) => <option key={s} value={s}>{t(`dashboard.automod_v.ia.sens.${s}`)}</option>)}
              </select>
            </label>

            <AccionSelect
              opciones={ACC_MSG}
              accion={am.ia.accion}
              timeoutMin={am.ia.timeoutMin}
              onAccion={(v) => set('ia', { ...am.ia, accion: v })}
              onTimeout={(v) => set('ia', { ...am.ia, timeoutMin: v })}
            />

            <p className="flex items-start gap-2 text-xs text-muted">
              <Info size={14} className="mt-0.5 shrink-0 text-brand" /> {t('dashboard.automod_v.ia.quotaHint')}
            </p>
          </div>
        )}
      </div>
      )}

      <ModuloCard icon={Banknote} danger titulo={t('dashboard.automod_v.scamTitle')} desc={t('dashboard.automod_v.scamDesc')} modulo={am.estafas} onChange={(m) => set('estafas', m)} ejemplo={<EjemploRegla regla="estafas" activo={am.estafas.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG}>
        <ToggleRow label={t('dashboard.automod_v.scamNitro')} on={am.estafas.nitroFalso} onChange={(v) => set('estafas', { ...am.estafas, nitroFalso: v })} />
        <ToggleRow label={t('dashboard.automod_v.scamLinkOnly')} on={am.estafas.conEnlace} onChange={(v) => set('estafas', { ...am.estafas, conEnlace: v })} />
        <ToggleRow label={t('dashboard.automod_v.scamImage')} on={am.estafas.conImagen} onChange={(v) => set('estafas', { ...am.estafas, conImagen: v })} />
        {am.estafas.accion === 'ban' && (
          <NumField label={t('dashboard.automod_v.scamDeleteHours')} value={am.estafas.borrarHoras} min={0} max={168} onChange={(v) => set('estafas', { ...am.estafas, borrarHoras: v })} />
        )}
        <p className="text-sm font-semibold text-fg">{t('dashboard.automod_v.scamKeywords')}</p>
        <textarea
          value={textoLista(am.estafas.palabrasClave)}
          onChange={(e) => set('estafas', { ...am.estafas, palabrasClave: parseLista(e.target.value) })}
          rows={3}
          placeholder={t('dashboard.automod_v.scamKeywordsPh')}
          className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none"
        />
        <p className="text-xs text-muted">{t('dashboard.automod_v.scamKeywordsHint')}</p>
      </ModuloCard>

      <ModuloCard icon={MessageSquareWarning} titulo={t('dashboard.automod_v.wordsTitle')} desc={t('dashboard.automod_v.wordsDesc')} modulo={am.palabras} onChange={(m) => set('palabras', m)} ejemplo={<EjemploRegla regla="palabras" activo={am.palabras.activo} avisar={am.avisarEnCanal} palabra={am.palabras.lista?.[0]} />} accionOpciones={ACC_MSG}>
        <textarea
          value={textoLista(am.palabras.lista)}
          onChange={(e) => set('palabras', { ...am.palabras, lista: parseLista(e.target.value) })}
          rows={4}
          placeholder={t('dashboard.automod_v.wordsPlaceholder')}
          className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none"
        />
        <p className="text-xs text-muted">{t('dashboard.automod_v.wordsHint')}</p>
      </ModuloCard>

      <ModuloCard icon={Link2} titulo={t('dashboard.automod_v.invitesTitle')} desc={t('dashboard.automod_v.invitesDesc')} modulo={am.invitaciones} onChange={(m) => set('invitaciones', m)} ejemplo={<EjemploRegla regla="invitaciones" activo={am.invitaciones.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG} />

      <ModuloCard icon={Link} titulo={t('dashboard.automod_v.linksTitle')} desc={t('dashboard.automod_v.linksDesc')} modulo={am.enlaces} onChange={(m) => set('enlaces', m)} ejemplo={<EjemploRegla regla="enlaces" activo={am.enlaces.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG}>
        <p className="text-sm font-semibold text-fg">{t('dashboard.automod_v.whitelist')}</p>
        <textarea
          value={textoLista(am.enlaces.listaBlanca)}
          onChange={(e) => set('enlaces', { ...am.enlaces, listaBlanca: parseLista(e.target.value) })}
          rows={2}
          placeholder="youtube.com, twitch.tv, tenor.com"
          className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none"
        />
        <p className="text-xs text-muted">{t('dashboard.automod_v.whitelistHint')}</p>
      </ModuloCard>

      <ModuloCard icon={Repeat2} titulo={t('dashboard.automod_v.spamTitle')} desc={t('dashboard.automod_v.spamDesc')} modulo={am.spam} onChange={(m) => set('spam', m)} ejemplo={<EjemploRegla regla="spam" activo={am.spam.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG}>
        <div className="flex flex-wrap gap-4">
          <NumField label={t('dashboard.automod_v.spamMax')} value={am.spam.maxMensajes} min={2} onChange={(v) => set('spam', { ...am.spam, maxMensajes: v })} />
          <NumField label={t('dashboard.automod_v.spamSeconds')} value={am.spam.enSegundos} onChange={(v) => set('spam', { ...am.spam, enSegundos: v })} />
        </div>
        <ToggleRow label={t('dashboard.automod_v.spamRepeated')} on={am.spam.repetidos} onChange={(v) => set('spam', { ...am.spam, repetidos: v })} />
      </ModuloCard>

      <ModuloCard icon={AtSign} titulo={t('dashboard.automod_v.mentionsTitle')} desc={t('dashboard.automod_v.mentionsDesc')} modulo={am.menciones} onChange={(m) => set('menciones', m)} ejemplo={<EjemploRegla regla="menciones" activo={am.menciones.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG}>
        <NumField label={t('dashboard.automod_v.mentionsMax')} value={am.menciones.max} onChange={(v) => set('menciones', { ...am.menciones, max: v })} />
        <ToggleRow label={t('dashboard.automod_v.mentionsEveryone')} on={am.menciones.bloquearEveryone} onChange={(v) => set('menciones', { ...am.menciones, bloquearEveryone: v })} />
      </ModuloCard>

      <ModuloCard icon={CaseUpper} titulo={t('dashboard.automod_v.capsTitle')} desc={t('dashboard.automod_v.capsDesc')} modulo={am.mayusculas} onChange={(m) => set('mayusculas', m)} ejemplo={<EjemploRegla regla="mayusculas" activo={am.mayusculas.activo} avisar={am.avisarEnCanal} />} accionOpciones={ACC_MSG}>
        <div className="flex flex-wrap gap-4">
          <NumField label={t('dashboard.automod_v.capsPercent')} value={am.mayusculas.porcentaje} max={100} onChange={(v) => set('mayusculas', { ...am.mayusculas, porcentaje: v })} />
          <NumField label={t('dashboard.automod_v.capsMinLen')} value={am.mayusculas.minLongitud} onChange={(v) => set('mayusculas', { ...am.mayusculas, minLongitud: v })} />
        </div>
      </ModuloCard>

      </Plegable>

      <Plegable id="automod-probar" emoji="🧪" titulo={t('dashboard.automod_v.probar.titulo')} sub={t('dashboard.automod_v.probar.sub')}>
        <ProbarMensaje guildId={guildId} antes={() => guardarAutomod(am)} />
      </Plegable>

      {/* Guardar */}
      {/* 2.8.5: se guarda solo; en el móvil la barra ya no se queda pegada tapando campos. */}
      <div data-help="automod-guardar" className="sticky bottom-0 flex items-center gap-3 rounded-2xl bg-bg/80 py-3 backdrop-blur">
        {!seGuardaSolo(autoguardado) && (
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || !configServidor}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={16} /> {guardando ? t('dashboard.automod_v.saving') : t('dashboard.automod_v.save')}
          </button>
        )}
        <EstadoAutoguardado estado={autoguardado} />
        {guardado && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.automod_v.saved')}</span>}
      </div>
    </div>
  );
}

// 2.8.9: «¿Lo bloquearía?»: escribe un mensaje y mira qué regla salta (sin castigar a nadie). Guarda antes lo que
// haya en el formulario para probar justo lo que se ve.
function ProbarMensaje({ guildId, antes }) {
  const { t, i18n } = useTranslation();
  const [texto, setTexto] = useState('');
  const [res, setRes] = useState(null);
  const [cargando, setCargando] = useState(false);
  const probar = async () => {
    if (!texto.trim() || cargando) return;
    setCargando(true);
    try {
      if ((await antes()) === false) { setRes({ error: t('dashboard.automod_v.probar.sinGuardar') }); return; }
      const r = await apiFetch(`/api/config/${guildId}/automod/probar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, idioma: i18n.language?.startsWith('en') ? 'en' : 'es' }) }).then(procesarRespuesta);
      setRes(r);
    } catch (e) {
      setRes({ error: e.message });
    } finally { setCargando(false); }
  };
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-card p-4">
      <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setRes(null); }} rows={3} maxLength={2000}
        placeholder={t('dashboard.automod_v.probar.ph')} aria-label={t('dashboard.automod_v.probar.titulo')}
        className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={probar} disabled={!texto.trim() || cargando} className="sk-foco rounded-xl bg-brand px-4 py-2 text-sm font-bold text-on-brand disabled:opacity-50">
          {cargando ? t('dashboard.automod_v.probar.probando') : t('dashboard.automod_v.probar.boton')}
        </button>
        {res && (
          <p role="status" className={`text-sm font-semibold ${res.error ? 'text-danger' : res.bloquea ? 'text-warning' : 'text-success'}`}>
            {res.error ? res.error : res.apagado ? t('dashboard.automod_v.probar.apagado') : res.bloquea ? t('dashboard.automod_v.probar.si', { motivo: res.motivo }) : t('dashboard.automod_v.probar.no')}
          </p>
        )}
      </div>
    </div>
  );
}
