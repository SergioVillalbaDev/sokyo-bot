// Música y voz · Bot que habla (2.9.22): lee en voz alta lo que se escribe en el chat de una llamada.
// Ajustes en /api/config/:g/modulos/voz (api/routes/voz.js, se guardan solos); lógica del bot en utils/vozHablada.js.
// Abajo, las voces (Sokyo y los bots ayudantes) con el botón «Invitar» para los que faltan en este servidor.
import { useTranslation } from 'react-i18next';
import { Volume2, MessageSquareText, Users, Bot, ExternalLink, Mic2 } from 'lucide-react';
import Plegable from '../Plegable';
import { Avatar, Toggle } from '../../ui/primitives';
import { tarjeta, campo, CabeceraTarjeta, Aviso, BotonGuardar } from './crecimientoShared';
import { FilaInterruptor } from './modulosShared';
import { OpcionCrear } from '../CrearAlVuelo';
import { useModulo } from '../../../hooks/useModulo';
import { puedeVerPropietario } from '../navConfig';

const NOMBRE_IDIOMA = { es: 'Español', en: 'English', pt: 'Português', fr: 'Français', it: 'Italiano', de: 'Deutsch' };

export default function VozHabladaView({ dash }) {
  const { t } = useTranslation();
  const { canalesVoz = [], roles = [], setActiveTab } = dash;
  const { datos, form, set, guardar, estado, autoguardado } = useModulo(dash, 'voz');

  if (!datos) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  if (datos.error) return <Aviso tipo="alerta">{datos.error}</Aviso>;
  if (!form) return null;

  const voces = datos.voces?.[form.idioma] || [];
  const limites = datos.limites || { maxCaracteres: [20, 500], minutosSalir: [1, 60] };
  const soloAlgunos = (form.canales || []).length > 0;
  const enCurso = datos.enCurso || [];
  const ayudantes = datos.ayudantes || [];
  const enServidor = ayudantes.filter((a) => a.enServidor).length;
  const numero = (k) => (e) => set(k)(e.target.value === '' ? '' : Number(e.target.value));
  const cambiarIdioma = (idioma) => { set('idioma')(idioma); set('voz')(datos.voces?.[idioma]?.[0]?.id || null); };
  const alternarCanal = (id) => set('canales')((form.canales || []).includes(id) ? form.canales.filter((x) => x !== id) : [...(form.canales || []), id]);
  const leyendoEn = (vozId) => enCurso.find((s) => s.vozId === vozId);

  // Una voz (Sokyo o un ayudante) con su estado en este servidor.
  const filaVoz = ({ id, nombre, avatar, principal, conectado = true, dentro = true, invitar }) => {
    const leyendo = leyendoEn(id);
    let chip;
    if (leyendo) chip = <span className="rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-bold text-success">{t('dashboard.vozHablada_v.leyendoEn', { canal: leyendo.canal })}</span>;
    else if (!conectado) chip = <span className="rounded-full bg-warn/10 px-2.5 py-1 text-[11px] font-bold text-warn">{t('dashboard.vozHablada_v.apagadoBot')}</span>;
    else if (!dentro) chip = <span className="rounded-full bg-elevated px-2.5 py-1 text-[11px] font-bold text-muted">{t('dashboard.vozHablada_v.faltaInvitar')}</span>;
    else chip = <span className="rounded-full bg-elevated px-2.5 py-1 text-[11px] font-bold text-muted">{t('dashboard.vozHablada_v.libre')}</span>;
    return (
      <li key={id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-bg px-3 py-2.5">
        <Avatar src={avatar} name={nombre} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-fg">{nombre}</span>
          <span className="block text-xs text-muted">{principal ? t('dashboard.vozHablada_v.principal') : t('dashboard.vozHablada_v.ayudante')}</span>
        </span>
        {chip}
        {!dentro && invitar && (
          <a href={invitar} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-3 py-2 text-xs font-bold text-on-brand">
            <ExternalLink size={14} /> {t('dashboard.vozHablada_v.invitar')}
          </a>
        )}
      </li>
    );
  };

  const resumenDonde = soloAlgunos ? t('dashboard.vozHablada_v.resumenAlgunos', { count: form.canales.length }) : t('dashboard.vozHablada_v.resumenTodos');

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.vozHablada_v.intro')}</p>

      <div data-help="voz-encender" className={tarjeta}>
        <CabeceraTarjeta icono={Volume2} titulo={t('dashboard.vozHablada_v.title')} activo={!!form.activo} onActivo={set('activo')} />
        <ol className="mt-4 space-y-1.5 text-sm text-fg/90">
          <li>1. {t('dashboard.vozHablada_v.paso1')}</li>
          <li>2. {t('dashboard.vozHablada_v.paso2')}</li>
          <li>3. {t('dashboard.vozHablada_v.paso3')}</li>
        </ol>
        <div className="mt-5"><BotonGuardar estado={estado} onClick={guardar} autoguardado={autoguardado} /></div>
      </div>

      <Plegable id="voz-sonido" emoji="🗣️" abierto titulo={t('dashboard.vozHablada_v.bloqueVoz')} sub={t('dashboard.vozHablada_v.bloqueVozSub')}
        resumen={`${NOMBRE_IDIOMA[form.idioma] || form.idioma} · ${voces.find((v) => v.id === form.voz)?.nombre || ''}`} estado={form.activo ? 'on' : 'off'}>
        <div className={`${tarjeta} space-y-4`} data-help="voz-idioma">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.idioma')}</span>
            <select value={form.idioma} onChange={(e) => cambiarIdioma(e.target.value)} className={campo}>
              {(datos.idiomas || ['es', 'en']).map((l) => <option key={l} value={l}>{NOMBRE_IDIOMA[l] || l}</option>)}
            </select>
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.voz')}</span>
            <div role="radiogroup" aria-label={t('dashboard.vozHablada_v.voz')} className="grid gap-2 sm:grid-cols-2">
              {voces.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={form.voz === v.id} onClick={() => set('voz')(v.id)}
                  className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-sm ${form.voz === v.id ? 'border-brand bg-brand/10 text-fg' : 'border-line bg-bg text-muted hover:text-fg'}`}>
                  <Mic2 size={16} className="shrink-0 text-brand" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{v.nombre}</span>
                    <span className="block text-xs text-muted">{t(v.genero === 'f' ? 'dashboard.vozHablada_v.mujer' : 'dashboard.vozHablada_v.hombre')} · {v.zona}</span></span>
                </button>
              ))}
            </div>
          </div>
          <FilaInterruptor titulo={t('dashboard.vozHablada_v.leerNombre')} desc={t('dashboard.vozHablada_v.leerNombreDesc')}>
            <Toggle checked={!!form.leerNombre} onChange={set('leerNombre')} />
          </FilaInterruptor>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.maxCaracteres')}</span>
              <input type="number" inputMode="numeric" min={limites.maxCaracteres[0]} max={limites.maxCaracteres[1]} value={form.maxCaracteres} onChange={numero('maxCaracteres')} className={campo} />
              <span className="mt-1 block text-xs text-muted">{t('dashboard.vozHablada_v.maxCaracteresDesc', { min: limites.maxCaracteres[0], max: limites.maxCaracteres[1] })}</span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.minutosSalir')}</span>
              <input type="number" inputMode="numeric" min={limites.minutosSalir[0]} max={limites.minutosSalir[1]} value={form.minutosSalir} onChange={numero('minutosSalir')} className={campo} />
              <span className="mt-1 block text-xs text-muted">{t('dashboard.vozHablada_v.minutosSalirDesc')}</span>
            </label>
          </div>
        </div>
      </Plegable>

      <Plegable id="voz-donde" emoji="🔊" titulo={t('dashboard.vozHablada_v.bloqueDonde')} sub={t('dashboard.vozHablada_v.bloqueDondeSub')}
        resumen={form.rolId ? `${resumenDonde} · ${t('dashboard.vozHablada_v.resumenRol')}` : resumenDonde} estado={form.activo ? 'on' : 'off'}>
        <div className={`${tarjeta} space-y-4`} data-help="voz-canales">
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.canales')}</span>
            <div role="radiogroup" aria-label={t('dashboard.vozHablada_v.canales')} className="flex flex-wrap gap-2">
              <button type="button" role="radio" aria-checked={!soloAlgunos} onClick={() => set('canales')([])}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold ${!soloAlgunos ? 'border-brand bg-brand/10 text-fg' : 'border-line text-muted'}`}>{t('dashboard.vozHablada_v.todos')}</button>
              <button type="button" role="radio" aria-checked={soloAlgunos} disabled={!canalesVoz.length} onClick={() => { if (!soloAlgunos && canalesVoz[0]) set('canales')([canalesVoz[0].id]); }}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50 ${soloAlgunos ? 'border-brand bg-brand/10 text-fg' : 'border-line text-muted'}`}>{t('dashboard.vozHablada_v.soloEstos')}</button>
            </div>
            {soloAlgunos && (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {canalesVoz.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg">
                      <input type="checkbox" checked={form.canales.includes(c.id)} onChange={() => alternarCanal(c.id)} className="h-4 w-4 accent-[var(--color-brand)]" />
                      <Volume2 size={14} className="shrink-0 text-muted" /> <span className="truncate">{c.nombre}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-fg">{t('dashboard.vozHablada_v.quien')}</span>
            <select value={form.rolId || ''} onChange={(e) => set('rolId')(e.target.value || null)} className={campo}>
              <option value="">{t('dashboard.vozHablada_v.todosPueden')}</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              <OpcionCrear tipo="rol" />
            </select>
            <span className="mt-1 block text-xs text-muted">{t('dashboard.vozHablada_v.quienDesc')}</span>
          </label>
        </div>
      </Plegable>

      <Plegable id="voz-bots" emoji="🤖" titulo={t('dashboard.vozHablada_v.bloqueBots')} sub={t('dashboard.vozHablada_v.bloqueBotsSub')}
        cuenta={1 + ayudantes.length} resumen={t('dashboard.vozHablada_v.resumenBots', { count: 1 + enServidor })} estado={ayudantes.some((a) => !a.enServidor) ? 'aviso' : 'on'}>
        <div className={tarjeta} data-help="voz-bots">
          <CabeceraTarjeta icono={Bot} titulo={t('dashboard.vozHablada_v.voces')} />
          <p className="mt-1 text-xs text-muted">{t('dashboard.vozHablada_v.vocesDesc')}</p>
          <ul className="mt-4 space-y-2">
            {datos.principal && filaVoz({ ...datos.principal, principal: true })}
            {ayudantes.map((a) => filaVoz({ id: a.id, nombre: a.nombre, avatar: a.avatar, conectado: a.conectado, dentro: a.enServidor, invitar: a.invitar }))}
          </ul>
          {!ayudantes.length && <p className="mt-3 text-sm text-muted">{t('dashboard.vozHablada_v.sinAyudantes')}</p>}
          {puedeVerPropietario() ? (
            <button type="button" onClick={() => setActiveTab?.('owner-voces')} className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-bold text-fg hover:border-brand">
              <Users size={14} /> {t('dashboard.vozHablada_v.gestionar')}
            </button>
          ) : (
            <p className="mt-3 text-xs text-muted">{t('dashboard.vozHablada_v.soloPropietarios')}</p>
          )}
        </div>
      </Plegable>

      <Plegable id="voz-musica" emoji="🎵" titulo={t('dashboard.vozHablada_v.bloqueMusica')} sub={t('dashboard.vozHablada_v.bloqueMusicaSub')}>
        <div className={tarjeta} data-help="voz-musica">
          <CabeceraTarjeta icono={MessageSquareText} titulo={t('dashboard.vozHablada_v.comoConvive')} />
          <ul className="mt-3 space-y-1.5 text-sm text-fg/90">
            <li>· {t('dashboard.vozHablada_v.convive1')}</li>
            <li>· {t('dashboard.vozHablada_v.convive2')}</li>
            <li>· {t('dashboard.vozHablada_v.convive3')}</li>
          </ul>
        </div>
      </Plegable>
    </div>
  );
}
