// Panel → Propietario → «Interruptores de funciones» (2.7.27, solo propietarios del bot).
// Pausar una función en TODO Sokyo sin desplegar (utils/funciones.js): «Activa», «Solo servidores de prueba»
// o «Apagada», con su motivo y quién y cuándo la cambió. Pausar pide confirmar. Nunca se borra nada: al volver
// a activarla, todo sigue como estaba. Surte efecto en unos segundos.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleRight, Loader2, Search, History, Check, X, FlaskConical, PauseCircle, PlayCircle } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import Plegable from '../Plegable';

const inputCls = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-fg outline-none focus:border-brand';
const ESTADOS = ['activa', 'pruebas', 'apagada'];
const ICONO = { activa: PlayCircle, pruebas: FlaskConical, apagada: PauseCircle };
const COLOR = { activa: 'text-success', pruebas: 'text-brand', apagada: 'text-warning' };
const CHIP = { activa: 'bg-success/10 text-success', pruebas: 'bg-brand/10 text-brand', apagada: 'bg-warning/15 text-warning' };

async function llamar(ruta, opciones) {
  try {
    const r = await apiFetch(ruta, opciones);
    const datos = await r.json().catch(() => ({}));
    return { ok: r.ok, datos };
  } catch { return { ok: false, datos: {} }; }
}
const normal = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Un grupo de funciones: plegable normalmente; mientras se busca, abierto y sin plegar (los resultados siempre a la vista).
function Bloque({ buscando, emoji, titulo, cuenta, children, ...resto }) {
  if (!buscando) return <Plegable emoji={emoji} titulo={titulo} cuenta={cuenta} {...resto}>{children}</Plegable>;
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 px-1 text-sm font-bold text-fg"><span aria-hidden>{emoji}</span> {titulo} <span className="text-xs font-semibold text-muted">{cuenta}</span></h3>
      {children}
    </section>
  );
}

export default function OwnerFuncionesView() {
  const { t, i18n } = useTranslation();
  const en = String(i18n.language || '').startsWith('en');
  const L = (o) => (o ? (en ? o.en : o.es) : '');
  const [datos, setDatos] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [pendiente, setPendiente] = useState(null); // { id, estado } esperando confirmar
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [historial, setHistorial] = useState(null); // id con el historial abierto

  useEffect(() => {
    let vivo = true;
    llamar('/api/owner/funciones').then(({ ok, datos: d }) => {
      if (!vivo) return;
      if (!ok) { setErrorCarga(d.error || ''); return; }
      setDatos(d);
    });
    return () => { vivo = false; };
  }, []);

  const grupos = useMemo(() => {
    if (!datos) return [];
    const q = normal(buscar.trim());
    return Object.entries(datos.grupos).map(([id, g]) => ({
      id, g,
      funciones: datos.funciones.filter((f) => f.grupo === id && (!q || normal(`${f.es} ${f.en} ${f.frase.es} ${f.frase.en}`).includes(q))),
    })).filter((x) => x.funciones.length);
  }, [datos, buscar]);

  if (!datos) {
    return (
      <div className="flex items-center gap-2 rounded-3xl border border-line bg-card p-6 text-sm text-muted">
        {errorCarga !== null ? <span className="text-danger">{errorCarga || t('dashboard.ownerFunciones.loadErr')}</span> : <><Loader2 size={16} className="animate-spin" /> {t('dashboard.ownerFunciones.loading')}</>}
      </div>
    );
  }

  const pausadas = datos.funciones.filter((f) => f.estado !== 'activa');
  const nombrePruebas = datos.pruebas.map((p) => p.nombre || p.id).join(', ');
  const fecha = (f) => (f ? new Date(f).toLocaleString(en ? 'en-GB' : 'es-ES', { dateStyle: 'medium', timeStyle: 'short' }) : '');

  const guardar = async (id, estado, texto) => {
    setOcupado(id);
    const { ok, datos: d } = await llamar(`/api/owner/funciones/${encodeURIComponent(id)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado, motivo: texto }),
    });
    setOcupado(null);
    if (!ok) { setAviso({ tipo: 'error', texto: d.error || t('dashboard.ownerFunciones.saveErr') }); return; }
    const c = d.cambio;
    setDatos((x) => ({ ...x, funciones: x.funciones.map((f) => (f.id === id ? { ...f, estado, motivo: c.motivo, porNombre: c.porNombre, fecha: c.fecha, historial: [c, ...f.historial].slice(0, 30) } : f)) }));
    const f = datos.funciones.find((x) => x.id === id);
    setAviso({ tipo: 'ok', texto: t('dashboard.ownerFunciones.saved', { n: L(f), e: t(`dashboard.ownerFunciones.estados.${estado}`) }) });
    setPendiente(null); setMotivo('');
  };
  // Activar se hace al momento; pausar (solo pruebas o apagada) pide confirmar, con el motivo.
  const elegir = (f, estado) => {
    setAviso(null);
    if (estado === f.estado) { setPendiente(null); return; }
    if (estado === 'activa') { guardar(f.id, estado, ''); return; }
    setPendiente({ id: f.id, estado }); setMotivo(f.motivo || '');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <ToggleRight size={18} className="mt-0.5 shrink-0 text-brand" />
        <div className="space-y-1 text-xs leading-relaxed text-muted">
          <p>{t('dashboard.ownerFunciones.intro')}</p>
          <p><span className="font-semibold text-success">{t('dashboard.ownerFunciones.estados.activa')}</span>: {t('dashboard.ownerFunciones.descActiva')} · <span className="font-semibold text-brand">{t('dashboard.ownerFunciones.estados.pruebas')}</span>: {t('dashboard.ownerFunciones.descPruebas', { s: nombrePruebas || '—' })} · <span className="font-semibold text-warning">{t('dashboard.ownerFunciones.estados.apagada')}</span>: {t('dashboard.ownerFunciones.descApagada')}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p role="status" className={`flex-1 text-sm font-semibold ${pausadas.length ? 'text-warning' : 'text-success'}`}>
          {pausadas.length ? t('dashboard.ownerFunciones.pausadas', { count: pausadas.length, n: pausadas.map((f) => L(f)).join(', ') }) : t('dashboard.ownerFunciones.todoActivo')}
        </p>
        <label className="relative block sm:w-72">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={t('dashboard.ownerFunciones.buscar')} aria-label={t('dashboard.ownerFunciones.buscar')} className={`${inputCls} pl-9`} />
        </label>
      </div>

      {aviso && (
        <p role="status" className={`rounded-2xl border px-4 py-2.5 text-sm ${aviso.tipo === 'ok' ? 'border-success/40 bg-success/10 text-success' : 'border-danger/40 bg-danger/10 text-danger'}`}>{aviso.texto}</p>
      )}

      {!grupos.length && <p className="text-sm text-muted">{t('dashboard.ownerFunciones.nada')}</p>}

      {grupos.map(({ id, g, funciones }) => {
        const enPausa = funciones.filter((f) => f.estado !== 'activa').length;
        return (
          // 2.9.5: recogido salvo que tenga algo en pausa (con todo abierto eran 9.300 px); al buscar, todo a la vista.
          <Bloque key={`${id}-${buscar ? 'b' : 'n'}`} buscando={!!buscar} id={`owner-funciones-${id}`} abierto={enPausa > 0} emoji={g.emoji} titulo={L(g)} cuenta={funciones.length}
            resumen={enPausa ? t('dashboard.ownerFunciones.resumenPausa', { count: enPausa }) : t('dashboard.ownerFunciones.resumenOk')} estado={enPausa ? 'aviso' : 'on'}>
            <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
              {funciones.map((f) => {
                const Icono = ICONO[f.estado];
                const conf = pendiente && pendiente.id === f.id ? pendiente : null;
                return (
                  <li key={f.id} data-funcion={f.id} className="px-4 py-4 sm:px-5">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className="text-xl leading-none" aria-hidden>{f.emoji}</span>
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-fg">
                            {L(f)}
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${CHIP[f.estado]}`}><Icono size={12} /> {t(`dashboard.ownerFunciones.estados.${f.estado}`)}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-muted">{L(f.frase)}</p>
                          {f.estado !== 'activa' && f.motivo && <p className="mt-1 text-xs text-fg"><span className="font-semibold">{t('dashboard.ownerFunciones.motivo')}:</span> {f.motivo}</p>}
                          {f.fecha && (
                            <button type="button" onClick={() => setHistorial(historial === f.id ? null : f.id)} aria-expanded={historial === f.id}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-fg">
                              <History size={12} /> {t('dashboard.ownerFunciones.ultimo', { p: f.porNombre || '?', f: fecha(f.fecha) })}
                            </button>
                          )}
                        </div>
                      </div>
                      <div role="radiogroup" aria-label={t('dashboard.ownerFunciones.estadoDe', { n: L(f) })} className="flex shrink-0 gap-1 self-start rounded-2xl border border-line bg-bg p-1">
                        {ESTADOS.map((e) => {
                          const I = ICONO[e];
                          const marcado = (conf ? conf.estado : f.estado) === e;
                          return (
                            <button key={e} type="button" role="radio" aria-checked={marcado} disabled={ocupado === f.id} onClick={() => elegir(f, e)}
                              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-50 ${marcado ? `bg-elevated ${COLOR[e]} shadow-soft` : 'text-muted hover:text-fg'}`}>
                              {ocupado === f.id && marcado ? <Loader2 size={13} className="animate-spin" /> : <I size={13} />}
                              <span>{t(`dashboard.ownerFunciones.corto.${e}`)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {conf && (
                      <div className="mt-3 space-y-3 rounded-2xl border border-warning/50 bg-warning/10 p-4">
                        <p className="text-sm font-semibold text-fg">{t(conf.estado === 'apagada' ? 'dashboard.ownerFunciones.confApagar' : 'dashboard.ownerFunciones.confPruebas', { n: L(f) })}</p>
                        <p className="text-xs text-muted">{t('dashboard.ownerFunciones.confDesc')}</p>
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-muted">{t('dashboard.ownerFunciones.motivoOpc')}</span>
                          <input value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} placeholder={t('dashboard.ownerFunciones.motivoEj')} className={inputCls} />
                        </label>
                        <div className="flex flex-wrap justify-end gap-2">
                          <button type="button" onClick={() => { setPendiente(null); setMotivo(''); }} className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted hover:text-fg">
                            <X size={13} /> {t('dashboard.ownerFunciones.cancelar')}
                          </button>
                          <button type="button" disabled={ocupado === f.id} onClick={() => guardar(f.id, conf.estado, motivo)} className="inline-flex items-center gap-1.5 rounded-xl bg-warning px-3.5 py-2 text-xs font-bold text-bg disabled:opacity-50">
                            {ocupado === f.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} {t(conf.estado === 'apagada' ? 'dashboard.ownerFunciones.siApagar' : 'dashboard.ownerFunciones.siPruebas')}
                          </button>
                        </div>
                      </div>
                    )}

                    {historial === f.id && (
                      <ol className="mt-3 space-y-1.5 border-l-2 border-line pl-3">
                        {f.historial.map((h, i) => (
                          <li key={`${h.fecha}-${i}`} className="text-xs text-muted">
                            <span className={`font-semibold ${COLOR[h.estado]}`}>{t(`dashboard.ownerFunciones.estados.${h.estado}`)}</span>
                            {' · '}{h.porNombre || '?'}{' · '}{fecha(h.fecha)}{h.motivo ? ` · «${h.motivo}»` : ''}
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ul>
          </Bloque>
        );
      })}
    </div>
  );
}
