// Productividad · Auto-respuestas / triggers — si alguien escribe X, el bot
// responde Y. CRUD de reglas guardadas en la config del servidor.
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Toggle } from '../../ui/primitives';
import { MessagesSquare, Plus, Trash2, Save, Check, Info, Copy, Upload } from 'lucide-react';
import VistaDiscord from '../VistaDiscord';
import Plegable from '../Plegable';
import { pieConMarca, textoConMarca } from '../../../lib/pieMarca';
import { PasosMensaje } from './CrearMensajeView';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
const input = 'w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-fg focus:border-brand focus:outline-none';

const REGLA_VACIA = { activo: true, nombre: '', patron: '', tipo: 'contiene', respuesta: '', comoEmbed: false, eliminarMensaje: false };
// 2.8.3: reglas de ejemplo (textos en autoresp_v.pl.<id>) e importar varias pegando «palabra = respuesta» por línea.
const PLANTILLAS = ['normas', 'ticket', 'invitacion', 'hola'];
function leerReglasPegadas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => {
    const m = l.match(/^(.+?)\s*(?:=|→|->)\s*(.+)$/);
    if (!m) return null;
    const patron = m[1].trim().slice(0, 200);
    const respuesta = m[2].trim().replace(/\\n/g, '\n').slice(0, 2000);
    return patron && respuesta ? { ...REGLA_VACIA, nombre: patron.slice(0, 80), patron, respuesta } : null;
  }).filter(Boolean);
}

// Una tarjeta de regla (a nivel de módulo para cumplir react-hooks).
function ReglaCard({ regla, onSet, onDelete, onDuplicar, t, esPremium }) {
  return (
    <div className="rounded-2xl border border-line bg-bg p-4">
      <div className="flex items-center justify-between gap-3">
        <input
          value={regla.nombre}
          onChange={(e) => onSet('nombre', e.target.value)}
          className={input + ' max-w-xs font-semibold'}
          placeholder={t('dashboard.autoresp_v.namePh')}
          maxLength={80}
        />
        <div className="flex items-center gap-3">
          <Toggle checked={regla.activo} onChange={(v) => onSet('activo', v)} />
          <button type="button" onClick={onDuplicar} className="rounded-xl border border-line px-2 py-2 text-muted transition-colors hover:text-brand" aria-label={t('dashboard.duplicar.boton')} title={t('dashboard.duplicar.boton')}><Copy size={15} /></button>
          <button type="button" onClick={onDelete} className="rounded-xl border border-line px-2 py-2 text-muted transition-colors hover:text-danger" aria-label={t('dashboard.autoresp_v.borrar')} title={t('dashboard.autoresp_v.borrar')}><Trash2 size={15} /></button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.autoresp_v.trigger')}</span>
          <input value={regla.patron} onChange={(e) => onSet('patron', e.target.value)} className={input} placeholder={t('dashboard.autoresp_v.triggerPh')} maxLength={200} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.autoresp_v.matchType')}</span>
          <select value={regla.tipo} onChange={(e) => onSet('tipo', e.target.value)} className={input}>
            <option value="contiene">{t('dashboard.autoresp_v.type.contiene')}</option>
            <option value="exacto">{t('dashboard.autoresp_v.type.exacto')}</option>
            <option value="empieza">{t('dashboard.autoresp_v.type.empieza')}</option>
          </select>
        </label>
      </div>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.autoresp_v.reply')}</span>
        <textarea value={regla.respuesta} onChange={(e) => onSet('respuesta', e.target.value)} rows={2} className={input} placeholder={t('dashboard.autoresp_v.replyPh')} maxLength={2000} />
      </label>
      {regla.respuesta && (
        <VistaDiscord className="mt-3" texto={regla.comoEmbed ? '' : textoConMarca(regla.respuesta, esPremium)} embed={regla.comoEmbed ? { descripcion: regla.respuesta, color: '#5865F2', pie: pieConMarca('', esPremium) } : null} />
      )}

      <div className="mt-3 flex flex-wrap gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
          <input type="checkbox" checked={regla.comoEmbed} onChange={(e) => onSet('comoEmbed', e.target.checked)} className="h-4 w-4 cursor-pointer" />
          {t('dashboard.autoresp_v.asEmbed')}
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-fg">
          <input type="checkbox" checked={regla.eliminarMensaje} onChange={(e) => onSet('eliminarMensaje', e.target.checked)} className="h-4 w-4 cursor-pointer" />
          {t('dashboard.autoresp_v.deleteTrigger')}
        </label>
      </div>
    </div>
  );
}

export default function AutoRespuestasView({ dash }) {
  const { t } = useTranslation();
  const { configServidor, guardarAutoRespuestas, esPremium } = dash;

  const [lista, setLista] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [falloGuardar, setFalloGuardar] = useState('');

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (configServidor) setLista(Array.isArray(configServidor.autoRespuestas) ? configServidor.autoRespuestas.map((a) => ({ ...REGLA_VACIA, ...a })) : []);
  }, [configServidor]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const setRegla = (i, k, v) => { setGuardado(false); setLista((prev) => prev.map((r, idx) => (idx === i ? { ...r, [k]: v } : r))); };
  const addRegla = () => { setGuardado(false); setLista((prev) => [...prev, { ...REGLA_VACIA }]); };
  const delRegla = (i) => { setGuardado(false); setLista((prev) => prev.filter((_, idx) => idx !== i)); };
  const dupRegla = (i) => { setGuardado(false); setLista((prev) => [...prev.slice(0, i + 1), { ...prev[i], nombre: t('dashboard.autoresp_v.nombreCopia', { name: prev[i].nombre || prev[i].patron }).slice(0, 80) }, ...prev.slice(i + 1)]); };
  const addPlantilla = (id) => {
    setGuardado(false);
    setLista((prev) => [...prev, { ...REGLA_VACIA, nombre: t(`dashboard.autoresp_v.pl.${id}.nombre`), patron: t(`dashboard.autoresp_v.pl.${id}.patron`), respuesta: t(`dashboard.autoresp_v.pl.${id}.respuesta`) }]);
  };
  const [pegando, setPegando] = useState(false);
  const [pegado, setPegado] = useState('');
  const leidas = leerReglasPegadas(pegado);
  const importar = () => { setGuardado(false); setLista((prev) => [...prev, ...leidas]); setPegado(''); setPegando(false); };

  const guardar = async () => {
    setGuardando(true);
    const validas = lista.filter((r) => r.patron.trim() && r.respuesta.trim());
    const ok = await guardarAutoRespuestas(validas);
    setGuardando(false);
    setGuardado(ok);
    setFalloGuardar(ok ? '' : t(esPremium === false && validas.length > 5 ? 'dashboard.autoresp_v.errorLimite' : 'dashboard.autoresp_v.errorGuardar'));
  };

  return (
    <div className="space-y-5">
      <PasosMensaje actual="prod-autorespuestas" dash={dash} />
      <p className="text-sm text-muted">{t('dashboard.autoresp_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.autoresp_v.note')}</p>
      </div>

      <div data-help="autoresp-reglas" className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-bold text-fg"><MessagesSquare size={18} className="text-brand" /> {t('dashboard.autoresp_v.rules')} ({lista.length})</h3>
        <button type="button" onClick={addRegla} className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-sm font-semibold text-fg transition-colors hover:border-brand">
          <Plus size={15} /> {t('dashboard.autoresp_v.add')}
        </button>
      </div>

      {/* 2.8.3: ejemplos de un toque e importar varias de golpe */}
      <div className="rounded-2xl border border-line bg-card p-4">
        <p className="mb-2 text-xs font-semibold text-muted">{t('dashboard.autoresp_v.plantillas')}</p>
        <div className="flex flex-wrap gap-2">
          {PLANTILLAS.map((id) => (
            <button key={id} type="button" onClick={() => addPlantilla(id)} className="rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg hover:border-brand">
              + {t(`dashboard.autoresp_v.pl.${id}.boton`)}
            </button>
          ))}
          <button type="button" onClick={() => setPegando((v) => !v)} aria-expanded={pegando} className="flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-semibold text-fg hover:border-brand">
            <Upload size={13} /> {t('dashboard.autoresp_v.importar')}
          </button>
        </div>
        {pegando && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs text-muted">{t('dashboard.autoresp_v.importarAyuda')}</p>
            <textarea rows={5} value={pegado} onChange={(e) => setPegado(e.target.value)} className={input + ' resize-y font-mono text-xs'} placeholder={t('dashboard.autoresp_v.importarPh')} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={importar} disabled={!leidas.length} className="rounded-xl bg-gradient-brand px-4 py-2 text-xs font-bold text-on-brand disabled:opacity-50">
                {t('dashboard.autoresp_v.importarBoton', { count: leidas.length })}
              </button>
              {pegado.trim() && !leidas.length && <span className="text-xs font-semibold text-warning">{t('dashboard.autoresp_v.importarNada')}</span>}
            </div>
          </div>
        )}
      </div>

      {lista.length === 0 ? (
        <div className={card + ' text-center'}>
          <p className="text-2xl" aria-hidden="true">💬</p>
          <p className="mt-1 text-sm font-semibold text-fg">{t('dashboard.autoresp_v.empty')}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">{t('dashboard.autoresp_v.emptySub')}</p>
          <button type="button" onClick={addRegla} className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-xs font-bold text-on-brand"><Plus size={14} /> {t('dashboard.autoresp_v.add')}</button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* 2.6.x: una regla por bloque (resumen = qué la dispara), las nuevas abiertas. */}
          {lista.map((regla, i) => (
            <Plegable
              key={i}
              id={`autoresp-${i}`}
              emoji={regla.comoEmbed ? '🧾' : '💬'}
              abierto={!regla.patron.trim() || !regla.respuesta.trim()}
              titulo={regla.nombre.trim() || regla.patron.trim() || t('dashboard.autoresp_v.sinNombre', { n: i + 1 })}
              sub={regla.patron.trim() ? `${t(`dashboard.autoresp_v.type.${regla.tipo}`)}: «${regla.patron.trim()}»` : t('dashboard.autoresp_v.aMedias')}
              resumen={!regla.patron.trim() || !regla.respuesta.trim() ? t('dashboard.autoresp_v.incompleta') : regla.activo ? t('dashboard.autoresp_v.activa') : t('dashboard.autoresp_v.pausada')}
              estado={!regla.patron.trim() || !regla.respuesta.trim() ? 'aviso' : regla.activo ? 'on' : 'off'}
            >
              <ReglaCard regla={regla} onSet={(k, v) => setRegla(i, k, v)} onDelete={() => delRegla(i)} onDuplicar={() => dupRegla(i)} t={t} esPremium={esPremium} />
            </Plegable>
          ))}
        </div>
      )}

      <div data-help="autoresp-guardar" className="flex items-center gap-3">
        <button
          type="button"
          onClick={guardar}
          disabled={guardando || !configServidor}
          className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save size={16} /> {guardando ? t('dashboard.autoresp_v.saving') : t('dashboard.autoresp_v.save')}
        </button>
        {guardado && <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.autoresp_v.saved')}</span>}
        {falloGuardar && <span role="alert" className="text-xs font-semibold text-danger">{falloGuardar}</span>}
        {!falloGuardar && !guardado && !guardando && configServidor && JSON.stringify(lista) !== JSON.stringify((configServidor.autoRespuestas || []).map((a) => ({ ...REGLA_VACIA, ...a }))) && (
          <span className="text-xs font-semibold text-warning">{t('dashboard.autoresp_v.sinGuardar')}</span>
        )}
      </div>
    </div>
  );
}
