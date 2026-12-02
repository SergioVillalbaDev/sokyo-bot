// Seguridad · Verificación → opciones de la verificación (1.9.15), para la normal y la
// doble bienvenida: requisitos (edad de la cuenta, foto, espera), normas que hay que
// aceptar, el captcha (letras, intentos, tiempo y qué pasa al fallar), lo que pasa al
// verificarse (roles de más, rol «Sin verificar», mensaje y privado), quien no se
// verifica (recordatorio y expulsión) y el canal del registro. Cada bloque se abre y
// se cierra, con un resumen en la cabecera. Se guarda solo (`opcionesEntrada`).
// Bot: utils/puertaEntrada.js. El estado y el guardado: hooks/useOpcionesEntrada.js (2.6.0: cada
// parte va en su propio bloque de la página de Verificación, `parte`).
import { X, Info, Lock, AlertTriangle } from 'lucide-react';
import { Toggle } from '../../ui/primitives';
import TextareaCanales from '../TextareaCanales';
import VistaDiscord from '../VistaDiscord';
import { OpcionCrear } from '../CrearAlVuelo';

const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';
const etiqueta = 'mb-1.5 block text-sm font-semibold text-fg';
const ayuda = 'mt-1 block text-xs text-muted';

const EDADES = [0, 1, 3, 7, 14, 30, 90];
const ESPERAS = [0, 1, 2, 5, 10, 30, 60];
const MINUTOS = [1, 2, 3, 5, 10, 15, 30];
const EXPULSAR = [0, 1, 6, 12, 24, 48, 72, 168];
const FALLOS = ['esperar', 'aislar', 'expulsar'];
// Las opciones de un desplegable, con el valor guardado aunque no sea de la lista.
const conValor = (lista, v) => (lista.includes(Number(v)) ? lista : [...lista, Number(v)].sort((a, b) => a - b));

// El contenido de una parte (`parte`: requisitos, normas, captcha, al, tarde, registro).
export default function OpcionesEntrada({ op, parte }) {
  const { t, form, cambiar, configServidor, roles, canales, variables, dias, horas, extras, nombreRol, sel, modo, rolAccesoId } = op;
  return (
    <div className="space-y-4">
      {parte === 'requisitos' && (<>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.age')}</span>
            <select value={form.edadMinDias} onChange={sel('edadMinDias')} className={input}>
              {conValor(EDADES, form.edadMinDias).map((n) => <option key={n} value={n}>{dias(n)}</option>)}
            </select>
            <span className={ayuda}>{t('dashboard.verif_v.op.ageDesc')}</span>
          </label>
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.wait')}</span>
            <select value={form.esperaMinutos} onChange={sel('esperaMinutos')} className={input}>
              {conValor(ESPERAS, form.esperaMinutos).map((n) => <option key={n} value={n}>{n ? t('dashboard.verif_v.op.waitMin', { n }) : t('dashboard.verif_v.op.waitNone')}</option>)}
            </select>
            <span className={ayuda}>{t('dashboard.verif_v.op.waitDesc')}</span>
          </label>
        </div>
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0"><span className="block text-sm font-semibold text-fg">{t('dashboard.verif_v.op.avatar')}</span><span className="block text-xs text-muted">{t('dashboard.verif_v.op.avatarDesc')}</span></span>
          <Toggle checked={form.exigirAvatar} onChange={(v) => cambiar({ exigirAvatar: v })} />
        </div>
      </>)}
      {parte === 'normas' && (<>
        {modo === 'ab' ? (
          <p className="flex items-start gap-2 text-sm text-muted"><Info size={15} className="mt-0.5 shrink-0 text-brand" /> {t('dashboard.verif_v.op.rulesAb')}</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-fg">{t('dashboard.verif_v.op.rulesTitle')}</span>
              <Toggle checked={form.normasActivo} onChange={(v) => cambiar({ normasActivo: v })} />
            </div>
            {form.normasActivo && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="block">
                    <span className={etiqueta}>{t('dashboard.verif_v.op.rulesText')}</span>
                    <TextareaCanales canales={canales} value={form.normasTexto} onChange={(ev) => cambiar({ normasTexto: ev.target.value })} onValor={(val) => cambiar({ normasTexto: val })}
                      rows={6} maxLength={4000} placeholder={t('dashboard.verif_v.op.rulesPh')} className={`${input} resize-y`} />
                  </label>
                  <label className="block">
                    <span className={etiqueta}>{t('dashboard.verif_v.op.rulesButton')}</span>
                    <input value={form.normasBoton} maxLength={80} onChange={(ev) => cambiar({ normasBoton: ev.target.value })} placeholder={t('dashboard.verif_v.op.rulesButtonPh')} className={input} />
                  </label>
                </div>
                {/* Así lo ve (utils/puertaEntrada.js: pantallaNormas) */}
                <VistaDiscord embed={{ titulo: t('dashboard.verif_v.op.prevRulesTitle'), descripcion: `${form.normasTexto.trim() || t('dashboard.verif_v.op.rulesPh')}\n\n-# ${t('dashboard.verif_v.op.prevRulesFoot')}`, color: configServidor?.colorEmbed || '#5865F2' }}
                  botones={[{ texto: form.normasBoton.trim() || t('dashboard.verif_v.op.rulesButtonPh'), estilo: 'verde' }]} />
              </div>
            )}
          </>
        )}
      </>)}
      {parte === 'captcha' && (<>
        {modo !== 'captcha' && <p className="flex items-start gap-2 text-xs text-muted"><Info size={14} className="mt-0.5 shrink-0 text-brand" /> {t('dashboard.verif_v.op.capOnly')}</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.capLength')}</span>
            <select value={form.captchaLongitud} onChange={sel('captchaLongitud')} className={input}>{[4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.capTries')}</span>
            <select value={form.captchaIntentos} onChange={sel('captchaIntentos')} className={input}>{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.capMinutes')}</span>
            <select value={form.captchaMinutos} onChange={sel('captchaMinutos')} className={input}>{conValor(MINUTOS, form.captchaMinutos).map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
        <div>
          <p className={etiqueta} id="op-fallo">{t('dashboard.verif_v.op.capFail')}</p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="op-fallo">
            {FALLOS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={form.captchaFallo === f} onClick={() => cambiar({ captchaFallo: f })}
                className={`rounded-2xl border p-3 text-left transition-colors ${form.captchaFallo === f ? 'border-brand bg-brand/10' : 'border-line bg-bg hover:border-brand/50'}`}>
                <span className="block text-sm font-semibold text-fg">{t(`dashboard.verif_v.op.fail_${f}`)}</span>
                <span className="text-xs text-muted">{t(`dashboard.verif_v.op.fail_${f}Desc`)}</span>
              </button>
            ))}
          </div>
        </div>
      </>)}
      {parte === 'al' && (<>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className={etiqueta}>{t('dashboard.verif_v.op.extraRoles')}</span>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {rolAccesoId ? (
                <span title={t('dashboard.verif_v.op.accessRoleTip')} className="flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-xs font-semibold text-fg">
                  <Lock size={11} className="text-success" />@{nombreRol(rolAccesoId)}
                  <span className="font-normal text-muted">· {t('dashboard.verif_v.op.accessRole')}</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 text-xs font-semibold text-warn">
                  <AlertTriangle size={11} />{t('dashboard.verif_v.op.noAccessRole')}
                </span>
              )}
                {extras.map((id) => (
                  <span key={id} className="flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-semibold text-fg">
                    @{nombreRol(id)}
                    <button type="button" onClick={() => cambiar({ rolesExtra: extras.filter((x) => x !== id) })} className="text-muted hover:text-danger" aria-label={`× @${nombreRol(id)}`}><X size={12} /></button>
                  </span>
                ))}
            </div>
            {extras.length < 10 && (
              <select value="" onChange={(ev) => { if (ev.target.value) cambiar({ rolesExtra: [...extras, ev.target.value] }); }} className={input}>
                <option value="">{t('dashboard.verif_v.op.extraRolesPh')}</option>
                {roles.filter((r) => r.id !== rolAccesoId && !extras.includes(r.id)).map((r) => <option key={r.id} value={r.id}>@{r.nombre}</option>)}
                <OpcionCrear tipo="rol" />
              </select>
            )}
            <span className={ayuda}>{t('dashboard.verif_v.op.extraRolesDesc')}</span>
          </div>
          <label className="block">
            <span className={etiqueta}>{t('dashboard.verif_v.op.unverified')}</span>
            <select value={form.rolNoVerificadoId} onChange={(ev) => cambiar({ rolNoVerificadoId: ev.target.value })} className={input}>
              <option value="">{t('dashboard.verif_v.op.unverifiedPh')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>@{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
            <span className={ayuda}>{t('dashboard.verif_v.op.unverifiedDesc')}</span>
          </label>
        </div>
        <label className="block">
          <span className={etiqueta}>{t('dashboard.verif_v.op.success')}</span>
          <textarea value={form.mensajeExito} onChange={(ev) => cambiar({ mensajeExito: ev.target.value })} rows={2} maxLength={1500} placeholder={t('dashboard.verif_v.op.successPh')} className={`${input} resize-y`} />
          <span className={ayuda}>{t('dashboard.verif_v.op.successDesc')}</span>
        </label>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-fg">{t('dashboard.verif_v.op.dm')}</span>
          <Toggle checked={form.dmActivo} onChange={(v) => cambiar({ dmActivo: v })} />
        </div>
        {form.dmActivo && (
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="block">
              <textarea value={form.mensajeDM} onChange={(ev) => cambiar({ mensajeDM: ev.target.value })} rows={3} maxLength={1500} placeholder={t('dashboard.verif_v.op.dmPh')} className={`${input} resize-y`} aria-label={t('dashboard.verif_v.op.dm')} />
              <span className={ayuda}>{t('dashboard.verif_v.op.dmDesc')}</span>
            </label>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t('dashboard.verif_v.op.prevDm')}</p>
              <VistaDiscord texto={form.mensajeDM.trim() || t('dashboard.verif_v.op.dmPh')} variables={variables} />
            </div>
          </div>
        )}
      </>)}

      {parte === 'tarde' && (<>
        <label className="block max-w-sm">
          <span className={etiqueta}>{t('dashboard.verif_v.op.kick')}</span>
          <select value={form.expulsarHoras} onChange={sel('expulsarHoras')} className={input}>
            {conValor(EXPULSAR, form.expulsarHoras).map((n) => <option key={n} value={n}>{horas(n)}</option>)}
          </select>
        </label>
        {form.expulsarHoras > 0 && (
          <>
            <p className="flex items-start gap-2 rounded-xl border border-line bg-elevated px-3 py-2 text-xs text-muted"><Info size={14} className="mt-0.5 shrink-0 text-brand" /> {t('dashboard.verif_v.op.kickNote')}</p>
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0"><span className="block text-sm font-semibold text-fg">{t('dashboard.verif_v.op.reminder')}</span><span className="block text-xs text-muted">{t('dashboard.verif_v.op.reminderDesc')}</span></span>
              <Toggle checked={form.recordatorio} onChange={(v) => cambiar({ recordatorio: v })} />
            </div>
            <label className="block">
              <span className={etiqueta}>{t('dashboard.verif_v.op.kickMsg')}</span>
              <textarea value={form.mensajeExpulsion} onChange={(ev) => cambiar({ mensajeExpulsion: ev.target.value })} rows={3} maxLength={1500} placeholder={t('dashboard.verif_v.op.kickMsgPh')} className={`${input} resize-y`} />
              <span className={ayuda}>{t('dashboard.verif_v.op.kickMsgDesc')}</span>
            </label>
          </>
        )}
      </>)}

      {parte === 'registro' && (<>
        <label className="block max-w-sm">
          <select value={form.canalRegistroId} onChange={(ev) => cambiar({ canalRegistroId: ev.target.value })} className={input} aria-label={t('dashboard.verif_v.op.logTitle')}>
            <option value="">{t('dashboard.verif_v.op.logPh')}</option>
            {canales.map((c) => <option key={c.id} value={c.id}>#{c.nombre}</option>)}
            <OpcionCrear tipo="canal" />
          </select>
        </label>
      </>)}

    </div>
  );
}
