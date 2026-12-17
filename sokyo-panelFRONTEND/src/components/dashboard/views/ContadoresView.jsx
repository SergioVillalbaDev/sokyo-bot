// Crecimiento · Contadores en canales — canales de voz cerrados arriba del todo con
// una cifra en el nombre («👥 Miembros: 1.234») que el bot mantiene al día cada 10
// minutos (Discord no deja renombrar más a menudo). Lógica del bot en utils/contadoresCanal.js.
import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Hash, Plus, Trash2, Loader2, Save, AlertTriangle, Volume2 } from 'lucide-react';
import { tarjeta, campo, CabeceraTarjeta, Campo, Aviso } from './crecimientoShared';
import { Vacio } from './modulosShared';
import { irA } from '../../../lib/irA';
import { preguntar } from '../../../lib/preguntar';

// Cifras de ejemplo para la vista previa de cada tipo de contador.
const MUESTRA = { miembros: 1280, personas: 1243, bots: 37, enVoz: 12, boosts: 14, canales: 48, roles: 23, tickets: 5 };

// El canal de voz cerrado con su nombre, como se verá en la lista de canales de Discord
// (utils/contadoresCanal.js: nombreCanal; la cifra se escribe con el formato del idioma).
function PreviaCanal({ t, plantilla, tipo, idioma }) {
  const n = (MUESTRA[tipo] ?? 1280).toLocaleString(idioma?.startsWith('es') ? 'es-ES' : 'en-US');
  const nombre = String(plantilla || '{n}').replace(/\{n\}/g, n).slice(0, 100);
  return (
    <div className="mt-2" aria-label={t('dashboard.contadores_v.prevLabel')}>
      <div className="flex items-center gap-2 rounded-lg bg-[#2b2d31] px-3 py-1.5 text-sm text-[#949ba4]" title={t('dashboard.contadores_v.prevLabel')}>
        <Volume2 size={16} className="shrink-0" /> <span className="min-w-0 truncate">{nombre}</span>
      </div>
    </div>
  );
}

export default function ContadoresView({ dash }) {
  const { t, i18n } = useTranslation();
  const idiomaPanel = i18n.language;
  const { categorias = [], configServidor, cargarModulo, accionModulo } = dash;
  // La cifra lleva el formato del idioma del servidor (como la escribe el bot), no el del panel.
  const idiomaServidor = configServidor?.idioma || i18n.language;
  const [datos, setDatos] = useState(null);
  const [nuevo, setNuevo] = useState({ tipo: 'miembros', plantilla: '', categoriaId: '' });
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [plantillas, setPlantillas] = useState({});

  const cargar = useCallback(async () => {
    const r = await cargarModulo('contadores');
    setDatos(r);
    // Con el idioma nuevo se vuelve a pedir (los errores de la API vienen en el idioma del panel).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idiomaPanel]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { cargar(); }, [cargar]);

  if (!datos) return <p className="text-sm text-muted">{t('dashboard.loading')}</p>;
  if (datos.error) return <Aviso tipo="alerta">{datos.error}</Aviso>;

  const es = i18n.language?.startsWith('es');
  const tipoTexto = (id) => { const x = datos.tipos.find((y) => y.id === id); return x ? (es ? x.es : x.en) : id; };
  const plantillaDe = (id) => tipoTexto(id);
  const crear = async () => {
    setOcupado('nuevo'); setError('');
    const r = await accionModulo('contadores', 'POST', { tipo: nuevo.tipo, plantilla: nuevo.plantilla || plantillaDe(nuevo.tipo), categoriaId: nuevo.categoriaId || null });
    setOcupado('');
    if (r.error) { setError(r.error); return; }
    setDatos((d) => ({ ...d, contadores: r.contadores }));
    setNuevo({ tipo: 'miembros', plantilla: '', categoriaId: '' });
  };
  // Plantilla de un clic: los 3 contadores que casi todos los servidores quieren (los que aún no existen).
  const crearTipicos = async () => {
    setOcupado('tipicos'); setError('');
    let lista = datos.contadores;
    try {
      for (const tipo of ['miembros', 'enVoz', 'boosts']) {
        if (lista.some((c) => c.tipo === tipo)) continue;
        if (lista.length >= datos.max) { setError(t('dashboard.contadores_v.tipicosSinHueco')); break; }
        const r = await accionModulo('contadores', 'POST', { tipo, plantilla: plantillaDe(tipo), categoriaId: nuevo.categoriaId || null });
        if (r.error) { setError(r.error); break; }
        lista = r.contadores;
      }
    } catch { setError(t('dashboard.contadores_v.tipicosFallo')); }
    setOcupado('');
    setDatos((d) => ({ ...d, contadores: lista }));
  };
  const guardarPlantilla = async (c) => {
    setOcupado(c.canalId); setError('');
    const r = await accionModulo(`contadores/${c.canalId}`, 'PUT', { plantilla: plantillas[c.canalId] });
    setOcupado('');
    if (r.error) { setError(r.error); return; }
    setDatos((d) => ({ ...d, contadores: r.contadores }));
    setPlantillas((p) => { const q = { ...p }; delete q[c.canalId]; return q; });
  };
  const borrar = async (c) => {
    const borrarCanal = await preguntar(t('dashboard.contadores_v.confirmDelete'), { si: t('dashboard.contadores_v.borrarCanal'), no: t('dashboard.contadores_v.dejarCanal') });
    const r = await accionModulo(`contadores/${c.canalId}${borrarCanal ? '?borrarCanal=1' : ''}`, 'DELETE');
    if (!r.error) setDatos((d) => ({ ...d, contadores: r.contadores }));
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">{t('dashboard.contadores_v.intro')}</p>
      <Aviso>{t('dashboard.contadores_v.limit')}</Aviso>
      {error && <Aviso tipo="alerta">{error}</Aviso>}

      {datos.contadores.length < datos.max && !['miembros', 'enVoz', 'boosts'].every((x) => datos.contadores.some((c) => c.tipo === x)) && (
        <div className={`${tarjeta} flex flex-wrap items-center gap-3`}>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-fg">✨ {t('dashboard.contadores_v.tipicosTitle')}</p>
            <p className="text-xs text-muted">{t('dashboard.contadores_v.tipicosSub')}</p>
          </div>
          <button type="button" onClick={crearTipicos} disabled={ocupado === 'tipicos'}
            className="flex items-center gap-2 rounded-2xl bg-gradient-brand px-4 py-2 text-sm font-bold text-on-brand shadow-soft hover:opacity-90 disabled:opacity-50">
            {ocupado === 'tipicos' ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {t('dashboard.contadores_v.tipicosBtn')}
          </button>
        </div>
      )}

      <div data-help="contadores-lista" className={tarjeta}>
        <CabeceraTarjeta icono={Hash} titulo={t('dashboard.contadores_v.title', { n: datos.contadores.length, max: datos.max })} />
        {datos.contadores.length === 0 ? (
          <Vacio icono={Hash} titulo={t('dashboard.contadores_v.emptyTitle')} sub={t('dashboard.contadores_v.emptySub')} accion={{ texto: t('dashboard.contadores_v.emptyBtn'), onClick: () => irA('contadores-nuevo') }} />
        ) : (
          <ul className="mt-4 space-y-2">
            {datos.contadores.map((c) => (
              <li key={c.canalId} className="rounded-2xl border border-line bg-bg p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-elevated px-2.5 py-1 text-xs font-semibold text-muted">{tipoTexto(c.tipo).replace(/:?\s*\{n\}/, '')}</span>
                  {c.existe
                    ? <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{c.nombre}</span>
                    : <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-danger"><AlertTriangle size={14} /> {t('dashboard.contadores_v.gone')}</span>}
                  <button type="button" onClick={() => borrar(c)} className="shrink-0 rounded-xl border border-line p-2 text-muted hover:text-danger" aria-label={t('dashboard.contadores_v.delete')} title={t('dashboard.contadores_v.delete')}><Trash2 size={14} /></button>
                </div>
                <div className="mt-2 flex gap-2">
                  <input maxLength={90} value={plantillas[c.canalId] ?? c.plantilla} onChange={(e) => setPlantillas((p) => ({ ...p, [c.canalId]: e.target.value }))} className={campo} aria-label={t('dashboard.contadores_v.template')} />
                  {plantillas[c.canalId] !== undefined && plantillas[c.canalId] !== c.plantilla && (
                    <button type="button" onClick={() => guardarPlantilla(c)} disabled={ocupado === c.canalId} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-brand px-3 text-xs font-bold text-on-brand disabled:opacity-50">
                      {ocupado === c.canalId ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} {t('dashboard.contadores_v.save')}
                    </button>
                  )}
                </div>
                <PreviaCanal t={t} plantilla={plantillas[c.canalId] ?? c.plantilla} tipo={c.tipo} idioma={idiomaServidor} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {datos.contadores.length < datos.max && (
        <div data-help="contadores-nuevo" className={tarjeta}>
          <CabeceraTarjeta icono={Plus} titulo={t('dashboard.contadores_v.newTitle')} />
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Campo etiqueta={t('dashboard.contadores_v.type')}>
              <select value={nuevo.tipo} onChange={(e) => setNuevo((n) => ({ ...n, tipo: e.target.value, plantilla: '' }))} className={campo}>
                {datos.tipos.map((x) => <option key={x.id} value={x.id}>{(es ? x.es : x.en).replace(/:?\s*\{n\}/, '')}</option>)}
              </select>
            </Campo>
            <Campo etiqueta={t('dashboard.contadores_v.template')} ayuda={t('dashboard.contadores_v.templateHint')}>
              <input maxLength={90} value={nuevo.plantilla} placeholder={plantillaDe(nuevo.tipo)} onChange={(e) => setNuevo((n) => ({ ...n, plantilla: e.target.value }))} className={campo} />
            </Campo>
            <Campo etiqueta={t('dashboard.contadores_v.category')}>
              <select value={nuevo.categoriaId} onChange={(e) => setNuevo((n) => ({ ...n, categoriaId: e.target.value }))} className={campo}>
                <option value="">{t('dashboard.contadores_v.top')}</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </Campo>
          </div>
          <PreviaCanal t={t} plantilla={nuevo.plantilla || plantillaDe(nuevo.tipo)} tipo={nuevo.tipo} idioma={idiomaServidor} />
          <button type="button" onClick={crear} disabled={ocupado === 'nuevo'}
            className="mt-5 flex items-center gap-2 rounded-2xl bg-gradient-brand px-5 py-2.5 text-sm font-bold text-on-brand shadow-soft hover:opacity-90 disabled:opacity-50">
            {ocupado === 'nuevo' ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} {t('dashboard.contadores_v.create')}
          </button>
          <p className="mt-2 text-xs text-muted">{t('dashboard.contadores_v.createHint')}</p>
        </div>
      )}
    </div>
  );
}
