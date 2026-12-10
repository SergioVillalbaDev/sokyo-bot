// Seguridad · Backup — exporta la configuración del servidor a un archivo JSON
// y restáurala importándolo, o cópiala directamente a otro de tus servidores
// (los canales y roles se buscan allí por su nombre).
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload, Info, Check, AlertTriangle, Copy, Loader2, Crown } from 'lucide-react';
import { apiFetch } from '../../../lib/api';

const card = 'rounded-3xl border border-line bg-card p-5 shadow-soft';

export default function BackupView({ dash }) {
  const { t } = useTranslation();
  const { configServidor, exportarConfig, importarConfig, servidores = [], guildId, esPremium, setActiveTab } = dash;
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
      setPregunta({ tipo: 'importar', objeto });
    } catch {
      setError('');
      setEstado('error');
    }
    e.target.value = '';
  };
  const importar = async (objeto) => {
    setPregunta(null);
    const r = await importarConfig(objeto);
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
          {pregunta?.tipo === 'importar' && confirmar(t('dashboard.backup_v.confirm'), () => importar(pregunta.objeto))}
        </div>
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
