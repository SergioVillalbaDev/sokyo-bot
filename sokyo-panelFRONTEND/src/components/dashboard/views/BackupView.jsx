// Seguridad · Backup — exporta la configuración del servidor a un archivo JSON
// y restáurala importándolo, o cópiala directamente a otro de tus servidores
// (los canales y roles se buscan allí por su nombre).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload, Info, Check, AlertTriangle, Copy, Loader2, Crown, CalendarClock, RotateCcw } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';
// Secciones que se pueden elegir al importar (las áreas de utils/areasConfig.js; sus nombres, los de «Acceso al panel»).
const AREAS = ['tickets', 'moderacion', 'entrada', 'roles', 'comunidad', 'crecimiento', 'musica', 'mensajes', 'datos', 'logs', 'config'];

export default function BackupView({ dash }) {
  const { t, i18n } = useTranslation();
  const { configServidor, exportarConfig, importarConfig, verImportacion, servidores = [], guildId, esPremium, setActiveTab } = dash;
  // PRB-0118: en Free los botones no hacen nada en silencio: explican que es de Pro y llevan a «Mi plan».
  const esFree = esPremium === false;
  const [avisoPro, setAvisoPro] = useState(false);
  const refAviso = useRef(null);
  const pedirPro = () => { setAvisoPro(true); refAviso.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); };
  const fileRef = useRef(null);
  const [estado, setEstado] = useState(''); // '', 'export-ok', 'import-ok', 'error'
  const [error, setError] = useState(''); // texto del error de la API (p. ej. «es una función Pro»)
  const [omitidas, setOmitidas] = useState([]); // áreas que no tienes: esas secciones no se importan
  const [rolesQuitados, setRolesQuitados] = useState([]); // CAL-0143: roles con permisos de staff que no se han importado
  // CAL-0093: confirmar dentro de la página (antes, window.confirm). { tipo: 'importar', objeto } | { tipo: 'copiar' }
  const [pregunta, setPregunta] = useState(null);
  const otros = servidores.filter((s) => s.id !== guildId);
  const [destino, setDestino] = useState('');
  const [copiando, setCopiando] = useState(false);
  const [copia, setCopia] = useState(null); // { ok, nombre, faltan, error }

  // Importar solo algunas secciones: las que trae la copia (`areas`, 2.7.9; los archivos viejos no lo dicen: todas).
  const [elegidas, setElegidas] = useState([]);
  const areasDe = (objeto) => (Array.isArray(objeto?.areas) ? AREAS.filter((a) => objeto.areas.includes(a)) : AREAS);
  const preguntarImportar = (objeto) => { setElegidas(areasDe(objeto)); olvidarPrevia(); setPregunta({ tipo: 'importar', objeto }); };
  // 2.9.0: «Ver qué cambiará»: cuántos ajustes cambian en cada sección (null = sin mirar; 'cargando').
  const [previa, setPrevia] = useState(null);
  const paraImportar = (objeto) => (elegidas.length === areasDe(objeto).length ? objeto : { ...objeto, soloAreas: elegidas });
  const turnoPrevia = useRef(0); // una respuesta que llega tarde (si cambias lo elegido mientras) no pisa nada
  const mirarPrevia = async (objeto) => {
    const turno = ++turnoPrevia.current;
    setPrevia('cargando');
    const r = await verImportacion(paraImportar(objeto));
    if (turno === turnoPrevia.current) setPrevia(r);
  };
  const olvidarPrevia = () => { turnoPrevia.current += 1; setPrevia(null); };

  // Copias automáticas (una por semana, las 4 últimas). null = cargando.
  const [copias, setCopias] = useState(null);
  const cargarCopias = useCallback(async () => {
    if (!guildId || esPremium !== true) return;
    try {
      const res = await apiFetch(`/api/config/${guildId}/copias`);
      const d = await res.json().catch(() => ({}));
      setCopias(res.ok ? d.copias || [] : []);
    } catch { setCopias([]); }
  }, [guildId, esPremium]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de la lista de copias
  useEffect(() => { cargarCopias(); }, [cargarCopias]);
  const leerCopia = async (id) => {
    const res = await apiFetch(`/api/config/${guildId}/copias/${id}`);
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.config) { setError(d?.error || ''); setEstado('error'); return null; }
    return d;
  };
  const descargarCopia = async (c) => {
    const d = await leerCopia(c.id); if (!d) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `sokyo-copia-${String(c.fecha).slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restaurarCopia = async (c) => {
    const d = await leerCopia(c.id); if (!d) return;
    preguntarImportar(d);
    refImportar.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };
  const refImportar = useRef(null);
  const fecha = (f) => new Date(f).toLocaleString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  const nombreDestino = otros.find((s) => s.id === destino)?.nombre || '';
  const copiar = async () => {
    setPregunta(null);
    if (!destino) return;
    setCopiando(true); setCopia(null);
    try {
      const res = await apiFetch(`/api/config/${guildId}/copiar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ destino }) });
      const d = await res.json().catch(() => ({}));
      setCopia(res.ok && d.success ? { ok: true, nombre: d.destino?.nombre || nombreDestino, faltan: d.faltan || [], omitidas: d.omitidas || [], rolesQuitados: d.rolesQuitados || [] } : { ok: false, error: d.error || '' });
    } catch { setCopia({ ok: false, error: '' }); }
    setCopiando(false);
  };

  const exportar = async () => {
    if (esFree) { pedirPro(); return; }
    const r = await exportarConfig();
    setError(r?.error || '');
    setEstado(r?.ok ? 'export-ok' : 'error');
  };

  const elegirArchivo = () => { if (esFree) { pedirPro(); return; } if (fileRef.current) fileRef.current.click(); };

  const alSubir = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const texto = await file.text();
      const objeto = JSON.parse(texto);
      preguntarImportar(objeto);
    } catch {
      setError('');
      setEstado('error');
    }
    e.target.value = '';
  };
  const importar = async (objeto) => {
    setPregunta(null);
    const r = await importarConfig(paraImportar(objeto));
    setOmitidas(r?.omitidas || []);
    setRolesQuitados(r?.rolesQuitados || []);
    setError(r?.error || '');
    setEstado(r?.ok ? 'import-ok' : 'error');
  };

  // Aviso para confirmar (importar o copiar), dentro de la tarjeta.
  const confirmar = (texto, onSi) => (
    <div role="alertdialog" aria-label={texto} className="mt-3 rounded-2xl border border-warning/40 bg-warning/10 p-3">
      <p className="flex items-start gap-2 text-xs text-fg"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-warning" /> {texto}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={onSi} className="rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:opacity-90">{t('dashboard.backup_v.si')}</button>
        <button type="button" onClick={() => setPregunta(null)} className="rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-semibold text-fg hover:bg-elevated">{t('dashboard.backup_v.no')}</button>
      </div>
    </div>
  );
  const avisoRoles = (lista) => lista.length > 0 && (
    <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
      {t('dashboard.backup_v.rolesQuitados', { lista: lista.map((n) => `@${n}`).join(', ') })}
    </p>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.backup_v.intro')}</p>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-elevated px-4 py-3">
        <Info size={16} className="mt-0.5 shrink-0 text-brand" />
        <p className="text-xs text-muted">{t('dashboard.backup_v.note')}</p>
      </div>

      {esFree && (
        <div ref={refAviso} role={avisoPro ? 'alert' : undefined} className={`flex flex-wrap items-center gap-2.5 rounded-2xl border px-4 py-3 ${avisoPro ? 'border-amber-400/60 bg-amber-400/10' : 'border-brand/30 bg-brand/5'}`}>
          <Crown size={16} className="shrink-0 text-amber-400" />
          <p className="min-w-0 flex-1 text-xs text-muted">{t('dashboard.backup_v.soloPro')}</p>
          {setActiveTab && (
            <button type="button" onClick={() => setActiveTab('cuenta-plan')} className="rounded-xl bg-gradient-brand px-3 py-1.5 text-xs font-bold text-on-brand">
              {t('dashboard.backup_v.verPlanes')}
            </button>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Exportar */}
        <div data-help="backup-exportar" className={card}>
          <h3 className="flex items-center gap-2 font-bold text-fg"><Download size={18} className="text-brand" /> {t('dashboard.backup_v.exportTitle')}</h3>
          <p className="mt-1 mb-4 text-xs text-muted">{t('dashboard.backup_v.exportDesc')}</p>
          <button
            type="button"
            onClick={exportar}
            disabled={!configServidor}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={16} /> {t('dashboard.backup_v.exportBtn')}
          </button>
        </div>

        {/* Importar */}
        <div data-help="backup-importar" className={card}>
          <h3 className="flex items-center gap-2 font-bold text-fg"><Upload size={18} className="text-brand" /> {t('dashboard.backup_v.importTitle')}</h3>
          <p className="mt-1 mb-3 text-xs text-muted">{t('dashboard.backup_v.importDesc')}</p>
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warning" />
            <p className="text-xs text-warning">{t('dashboard.backup_v.importWarn')}</p>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={alSubir} className="hidden" />
          <button
            type="button"
            onClick={elegirArchivo}
            disabled={!configServidor}
            className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-5 py-2.5 text-sm font-bold text-fg transition-colors hover:border-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload size={16} /> {t('dashboard.backup_v.importBtn')}
          </button>
          {pregunta?.tipo === 'importar' && (
            <div ref={refImportar}>
              <fieldset className="mt-3 rounded-2xl border border-line bg-bg p-3">
                <legend className="px-1 text-xs font-bold text-fg">{t('dashboard.backup_v.partesTitulo')}</legend>
                <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
                  {areasDe(pregunta.objeto).map((a) => (
                    <label key={a} className="flex min-w-0 items-center gap-2 text-xs text-fg">
                      <input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--accent-color)]" checked={elegidas.includes(a)}
                        onChange={(e) => { olvidarPrevia(); setElegidas((l) => (e.target.checked ? [...l, a] : l.filter((x) => x !== a))); }} />
                      <span className="min-w-0">{t(`dashboard.acceso_v.areaNames.${a}`, { defaultValue: a })}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted">{t('dashboard.backup_v.partesAyuda')}</p>
              </fieldset>
              {elegidas.length > 0 && (
                <div className="mt-3 rounded-2xl border border-line bg-bg p-3 text-xs">
                  {previa === null && (
                    <button type="button" onClick={() => mirarPrevia(pregunta.objeto)} className="rounded-xl border border-line px-3 py-1.5 font-semibold text-fg hover:border-brand">
                      {t('dashboard.backup_v.previa.boton')}
                    </button>
                  )}
                  {previa === 'cargando' && <p className="flex items-center gap-1.5 text-muted"><Loader2 size={14} className="animate-spin" /> {t('dashboard.backup_v.previa.cargando')}</p>}
                  {previa && previa !== 'cargando' && (previa.error !== undefined
                    ? <p className="font-semibold text-danger">{previa.error || t('dashboard.backup_v.previa.error')}</p>
                    : previa.total === 0
                      ? <p className="text-muted">{t('dashboard.backup_v.previa.nada')}</p>
                      : (
                        <>
                          <p className="font-semibold text-fg">{t('dashboard.backup_v.previa.titulo', { count: previa.total })}</p>
                          <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">
                            {Object.entries(previa.porArea || {}).map(([a, n]) => (
                              <li key={a} className="flex justify-between gap-2 text-fg"><span>{t(`dashboard.acceso_v.areaNames.${a}`, { defaultValue: a })}</span><span className="text-muted">{t('dashboard.backup_v.previa.ajustes', { count: n })}</span></li>
                            ))}
                          </ul>
                          {(previa.omitidas || []).length > 0 && <p className="mt-1.5 text-warning">{t('dashboard.backup_v.previa.omitidas', { lista: previa.omitidas.map((a) => t(`dashboard.acceso_v.areaNames.${a}`, { defaultValue: a })).join(', ') })}</p>}
                        </>
                      ))}
                </div>
              )}
              {elegidas.length > 0
                ? confirmar(t('dashboard.backup_v.confirm'), () => importar(pregunta.objeto))
                : <p className="mt-2 text-xs font-semibold text-warning">{t('dashboard.backup_v.partesNinguna')}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Copias automáticas (Pro): una por semana, las 4 últimas */}
      <div data-help="backup-auto" className={card}>
        <h3 className="flex items-center gap-2 font-bold text-fg"><CalendarClock size={18} className="text-brand" /> {t('dashboard.backup_v.autoTitulo')}</h3>
        <p className="mt-1 mb-3 text-xs text-muted">{t('dashboard.backup_v.autoDesc')}</p>
        {esPremium !== true ? (
          <button type="button" onClick={pedirPro} className="flex items-center gap-2 rounded-2xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-fg hover:border-brand">
            <Crown size={15} className="text-amber-400" /> {t('dashboard.backup_v.autoPro')}
          </button>
        ) : copias === null ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" /> {t('dashboard.loading')}</p>
        ) : copias.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-bg px-4 py-4 text-center">
            <p className="text-sm font-semibold text-fg">🗓️ {t('dashboard.backup_v.autoVacioTitulo')}</p>
            <p className="mt-1 text-xs text-muted">{t('dashboard.backup_v.autoVacio')}</p>
            <button type="button" onClick={exportar} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2 text-xs font-bold text-on-brand">
              <Download size={14} /> {t('dashboard.backup_v.autoVacioBtn')}
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {copias.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-bg px-3 py-2.5">
                <span className="min-w-0 flex-1 text-sm text-fg">
                  <span className="font-semibold first-letter:uppercase">{fecha(c.fecha)}</span>
                  {i === 0 && <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success">{t('dashboard.backup_v.autoUltima')}</span>}
                </span>
                <button type="button" onClick={() => descargarCopia(c)} className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-fg hover:border-brand">
                  <Download size={13} /> {t('dashboard.backup_v.autoDescargar')}
                </button>
                <button type="button" onClick={() => restaurarCopia(c)} className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-fg hover:border-brand">
                  <RotateCcw size={13} /> {t('dashboard.backup_v.autoRestaurar')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Copiar a otro servidor (solo si gestiona más de uno) */}
      {otros.length > 0 && (
        <div data-help="backup-copiar" className={card}>
          <h3 className="flex items-center gap-2 font-bold text-fg"><Copy size={18} className="text-brand" /> {t('dashboard.backup_v.copyTitle')}</h3>
          <p className="mt-1 mb-4 text-xs text-muted">{t('dashboard.backup_v.copyDesc')}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select value={destino} onChange={(e) => setDestino(e.target.value)} aria-label={t('dashboard.backup_v.copyPick')}
              className="min-w-0 flex-1 rounded-2xl border border-line bg-bg px-3 py-2.5 text-sm text-fg outline-none focus:border-brand">
              <option value="">{t('dashboard.backup_v.copyPick')}</option>
              {otros.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
            <button type="button" onClick={() => (esFree ? pedirPro() : setPregunta({ tipo: 'copiar' }))} disabled={!destino || copiando || !configServidor}
              className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
              {copiando ? <Loader2 size={16} className="animate-spin" /> : <Copy size={16} />} {t('dashboard.backup_v.copyBtn')}
            </button>
          </div>
          {pregunta?.tipo === 'copiar' && destino && confirmar(t('dashboard.backup_v.copyConfirm', { server: nombreDestino }), copiar)}
          {copia?.ok && (
            <div className="mt-3 space-y-1.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.backup_v.copied', { server: copia.nombre })}</p>
              {copia.omitidas.length > 0 && (
                <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                  {t('dashboard.backup_v.omitted', { lista: copia.omitidas.map((a) => t(`dashboard.acceso_v.areaNames.${a}`, { defaultValue: a })).join(', ') })}
                </p>
              )}
              {avisoRoles(copia.rolesQuitados)}
              {copia.faltan.length > 0 && (
                <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                  {t('dashboard.backup_v.copyMissing', { lista: copia.faltan.map((f) => (f.tipo === 'canal' ? `#${f.nombre}` : `@${f.nombre}`)).join(', ') })}
                </p>
              )}
            </div>
          )}
          {copia && !copia.ok && <p className="mt-3 text-sm font-semibold text-danger">{copia.error || t('dashboard.backup_v.error')}</p>}
        </div>
      )}

      {estado === 'export-ok' && <p className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.backup_v.exported')}</p>}
      {estado === 'import-ok' && <p className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> {t('dashboard.backup_v.imported')}</p>}
      {(estado === 'import-ok' || estado === 'error') && omitidas.length > 0 && (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          {t('dashboard.backup_v.omitted', { lista: omitidas.map((a) => t(`dashboard.acceso_v.areaNames.${a}`, { defaultValue: a })).join(', ') })}
        </p>
      )}
      {estado === 'import-ok' && avisoRoles(rolesQuitados)}
      {estado === 'error' && <p role="alert" className="text-sm font-semibold text-danger">{error || t('dashboard.backup_v.error')}</p>}
    </div>
  );
}
